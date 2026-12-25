#!/usr/bin/env python3
"""Конвертер текстовых ресурсов Godot (.tscn/.tres) в модули JS для мини-рантайма src/gd/scene.js.

Запуск: python3 tools/tscn2js.py <корень исходника Godot> <папка вывода src/scenes_data>
Для каждого .tscn/.tres пишет <путь с _ вместо />.js:
  export default { type: 'scene'|'resource', path: 'res://…', ext: {id: [type, path]}, sub: {id: [type, {props}]},
                   res: {props} (для .tres), nodes: [[name, type|null, parentPath|null, instanceExtId|null, {props}, groups]],
                   conn: [[signal, from, to, method, flags, binds]], editable: [...] }
Значения: числа/строки/массивы/объекты как есть; Vector2 -> V(x,y); Color -> C(r,g,b,a); Rect2 -> R(x,y,w,h);
ExtResource -> X("id"); SubResource -> S("id"); NodePath -> NP("…"); Packed*Array -> массивы
(PackedVector2Array -> [V..]); StringName &"x" -> "x".
"""
import os, re, sys, json

class P:
    def __init__(self, s): self.s = s; self.i = 0
    def ws(self):
        s = self.s
        while self.i < len(s):
            c = s[self.i]
            if c in ' \t\r\n': self.i += 1
            elif c == ';':  # комментарий
                while self.i < len(s) and s[self.i] != '\n': self.i += 1
            else: break
    def peek(self): self.ws(); return self.s[self.i] if self.i < len(self.s) else ''
    def eat(self, ch):
        self.ws()
        if not self.s.startswith(ch, self.i): raise SyntaxError(f'expected {ch!r} at {self.i}: {self.s[self.i:self.i+40]!r}')
        self.i += len(ch)
    def string(self):
        self.eat('"'); out = []; s = self.s
        while True:
            c = s[self.i]
            if c == '\\':
                n = s[self.i + 1]
                out.append({'n': '\n', 't': '\t', '"': '"', '\\': '\\', 'r': '\r'}.get(n, n)); self.i += 2
                if n == 'u':
                    out[-1] = chr(int(s[self.i:self.i + 4], 16)); self.i += 4
            elif c == '"': self.i += 1; break
            else: out.append(c); self.i += 1
        return ''.join(out)
    def ident(self):
        self.ws(); m = re.compile(r'[A-Za-z_][A-Za-z0-9_]*').match(self.s, self.i)
        if not m: raise SyntaxError(f'ident at {self.i}: {self.s[self.i:self.i+40]!r}')
        self.i = m.end(); return m.group(0)
    def value(self):
        c = self.peek(); s = self.s
        if c == '"': return self.string()
        if c == '&': self.i += 1; return self.string()
        if c == '^': self.i += 1; return ('NP', self.string())
        if c == '[':
            self.i += 1; arr = []
            while self.peek() != ']':
                arr.append(self.value())
                if self.peek() == ',': self.i += 1
            self.i += 1; return arr
        if c == '{':
            self.i += 1; d = {}
            while self.peek() != '}':
                k = self.value(); self.eat(':'); v = self.value(); d[k if isinstance(k, str) else json.dumps(k)] = v
                if self.peek() == ',': self.i += 1
            self.i += 1; return d
        m = re.compile(r'-?(\d+\.?\d*([eE][-+]?\d+)?|\.\d+)').match(s, self.i)
        if m:
            self.i = m.end(); t = m.group(0)
            return float(t) if ('.' in t or 'e' in t or 'E' in t) else int(t)
        name = self.ident()
        if name == 'true': return True
        if name == 'false': return False
        if name == 'null': return None
        if name in ('inf', 'inf_neg', 'nan'): return {'inf': 1e30, 'inf_neg': -1e30, 'nan': 0}[name]
        if self.peek() == '[':  # Array[Type](...)
            self.i += 1; depth = 1
            while depth:
                ch = s[self.i]; self.i += 1
                depth += (ch == '[') - (ch == ']')
            self.eat('('); v = self.value(); self.eat(')'); return v
        self.eat('('); args = []
        if name == 'Object':
            typ = self.ident(); d = {'$object': typ}
            while self.peek() == ',':
                self.i += 1; k = self.value(); self.eat(':'); d[k] = self.value()
            self.eat(')'); return d
        while self.peek() != ')':
            args.append(self.value())
            if self.peek() == ',': self.i += 1
        self.i += 1
        return (name, args)

def parse(text):
    p = P(text); sections = []
    while True:
        p.ws()
        if p.i >= len(p.s): break
        if p.s[p.i] == '[':
            p.i += 1; tag = p.ident(); attrs = {}
            while p.peek() != ']':
                k = p.ident(); p.eat('='); attrs[k] = p.value()
            p.i += 1; sections.append([tag, attrs, {}])
        else:
            m = re.compile(r'[A-Za-z0-9_/:.\-]+').match(p.s, p.i)
            k = m.group(0); p.i = m.end(); p.eat('='); sections[-1][2][k] = p.value()
    return sections

def js(v, ind=''):
    if v is None: return 'null'
    if v is True: return 'true'
    if v is False: return 'false'
    if isinstance(v, (int, float)):
        if isinstance(v, float) and v.is_integer() and abs(v) < 1e15: return str(int(v))
        return repr(v)
    if isinstance(v, str): return json.dumps(v, ensure_ascii=False)
    if isinstance(v, list): return '[' + ', '.join(js(x) for x in v) + ']'
    if isinstance(v, dict): return '{' + ', '.join(json.dumps(k, ensure_ascii=False) + ': ' + js(x) for k, x in v.items()) + '}'
    if isinstance(v, tuple):
        name, args = v
        if name == 'NP': return f'NP({json.dumps(args, ensure_ascii=False)})'
        if name in ('Vector2', 'Vector2i'): return f'V({js(args[0])}, {js(args[1])})'
        if name in ('Color',): return 'C(' + ', '.join(js(a) for a in args) + ')'
        if name in ('Rect2', 'Rect2i'): return 'R(' + ', '.join(js(a) for a in args) + ')'
        if name == 'ExtResource': return f'X({js(args[0])})'
        if name == 'SubResource': return f'S({js(args[0])})'
        if name == 'NodePath': return f'NP({js(args[0] if args else "")})'
        if name == 'StringName': return js(args[0])
        if name == 'PackedVector2Array': return '[' + ', '.join(f'V({js(args[i])}, {js(args[i+1])})' for i in range(0, len(args), 2)) + ']'
        if name == 'PackedColorArray': return '[' + ', '.join('C(' + ', '.join(js(a) for a in args[i:i+4]) + ')' for i in range(0, len(args), 4)) + ']'
        if name.startswith('Packed') and name.endswith('Array'): return '[' + ', '.join(js(a) for a in args) + ']'
        if name in ('Vector3', 'Vector3i', 'Vector4', 'Quaternion', 'Transform2D'): return f'[{", ".join(js(a) for a in args)}]'
        raise ValueError('unknown ctor ' + name)
    raise ValueError(repr(v))

def convert(path, rel):
    secs = parse(open(path, encoding='utf-8').read())
    ext, sub, nodes, conn, editable, res = {}, {}, [], [], [], None
    kind = 'scene' if secs[0][0] == 'gd_scene' else 'resource'
    for tag, a, props in secs:
        if tag == 'ext_resource': ext[a['id']] = [a['type'], a.get('path', '')]
        elif tag == 'sub_resource': sub[a['id']] = [a['type'], props]
        elif tag == 'node':
            inst = a.get('instance')
            groups = a.get('groups', [])
            nodes.append([a['name'], a.get('type'), a.get('parent'), inst, props, groups, a.get('index')])
        elif tag == 'connection':
            conn.append([a['signal'], a['from'], a['to'], a['method'], a.get('flags', 0), a.get('binds', [])])
        elif tag == 'editable': editable.append(a['path'])
        elif tag == 'resource': res = props
    out = ['// Сгенерировано tools/tscn2js.py из ' + rel + ' — не править руками.',
           "import { V, C, R, X, S, NP } from '../gd/scene_data.js';", 'export default {',
           f'  type: {js(kind)}, path: {js("res://" + rel)},']
    if kind == 'resource': out.append(f'  rtype: {js(secs[0][1].get("type", ""))},')
    out.append('  ext: {' + ', '.join(f'{json.dumps(k)}: {js(v)}' for k, v in ext.items()) + '},')
    out.append('  sub: {')
    for k, (t, p) in sub.items(): out.append(f'    {json.dumps(k)}: [{js(t)}, {js(p)}],')
    out.append('  },')
    if res is not None: out.append(f'  res: {js(res)},')
    if nodes:
        out.append('  nodes: [')
        for n in nodes:
            out.append('    [' + ', '.join(js(x) if not isinstance(x, tuple) else js(x) for x in n[:4]) + ', ' + js(n[4]) + ', ' + js(n[5]) + ', ' + js(n[6]) + '],')
        out.append('  ],')
    if conn: out.append('  conn: ' + js(conn) + ',')
    if editable: out.append('  editable: ' + js(editable) + ',')
    out.append('};')
    return '\n'.join(out) + '\n'

def main():
    src, dst = sys.argv[1], sys.argv[2]
    os.makedirs(dst, exist_ok=True)
    n = 0
    for root, _, files in os.walk(src):
        if '/tests' in root or '/.godot' in root or '/addons' in root: continue
        for f in files:
            if not (f.endswith('.tscn') or f.endswith('.tres')): continue
            full = os.path.join(root, f); rel = os.path.relpath(full, src).replace(os.sep, '/')
            name = re.sub(r'[^A-Za-z0-9_]', '_', rel.rsplit('.', 1)[0]) + '.js'
            code = convert(full, rel)
            old = open(os.path.join(dst, name), encoding='utf-8').read() if os.path.exists(os.path.join(dst, name)) else None
            if old != code:
                open(os.path.join(dst, name), 'w', encoding='utf-8').write(code)
            n += 1
    print('converted', n)

if __name__ == '__main__':
    main()
