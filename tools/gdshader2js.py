#!/usr/bin/env python3
"""Конвертер шейдеров Godot (shader_type canvas_item) -> src/shaders/<имя>.js для src/gd/render.js.

Запуск: python3 tools/gdshader2js.py /tmp/src/shikaku_blocks-main/shaders src/shaders
Выход: export default { name, frag (GLSL ES 3.00, тело main), uniforms: {имя: [тип, умолчание|null, размер_массива]},
        samplers: {имя: {mipmap, linear, repeat}}, time: bool }
Проверка: tools/check_shaders.sh (glslang из vendor/glslang-16.7.0-linux.tar.gz).

Обёртка (render.js, SHADER_PRELUDE) даёт: UV (0..1 по прямоугольнику рисования), COLOR (цвет вершины * modulate * текстура
без премультипликации), TEXTURE/TEXTURE_PIXEL_SIZE, TIME (сброс каждые 3600 с, как в Godot), SCREEN_PIXEL_SIZE, FRAGCOORD,
константы TAU/PI/E. Выход — премультиплицированный (смешивание ONE, ONE_MINUS_SRC_ALPHA = blend_mix Godot).
"""
import json, os, re, sys

SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)

def strip_comments(s):
    s = re.sub(r'/\*.*?\*/', '', s, flags=re.S)
    return re.sub(r'//[^\n]*', '', s)

def inline_includes(s):
    def rep(m):
        p = m.group(1).replace('res://shaders/', '')
        return open(os.path.join(SRC, p), encoding='utf-8').read()
    return re.sub(r'#include\s+"([^"]+)"', rep, s)

def parse_default(t, v):
    if v is None:
        return None
    v = v.strip()
    if t == 'bool':
        return v == 'true'
    if t in ('float', 'int'):
        return float(v) if t == 'float' else int(float(v))
    m = re.match(r'(vec[234]|ivec[234])\s*\((.*)\)$', v, re.S)
    if m:
        n = int(m.group(1)[-1])
        parts = [float(x) for x in m.group(2).split(',')]
        if len(parts) == 1:
            parts = parts * n
        return parts
    raise ValueError('default ' + t + ' ' + v)

UNI = re.compile(r'uniform\s+(\w+)\s+(\w+)\s*(\[\s*(\d+)\s*\])?\s*(:\s*([^=;]+))?\s*(=\s*([^;]+))?;')

def convert(path):
    name = os.path.basename(path).replace('.gdshader', '')
    src = strip_comments(inline_includes(open(path, encoding='utf-8').read()))
    src = re.sub(r'shader_type\s+\w+\s*;', '', src)
    rm = re.search(r'render_mode\s+([^;]+);', src)
    modes = [x.strip() for x in rm.group(1).split(',')] if rm else []
    src = re.sub(r'render_mode\s+[^;]+;', '', src)
    uniforms, samplers = {}, {}
    def urep(m):
        t, n, arr, hints, dv = m.group(1), m.group(2), m.group(4), (m.group(6) or ''), m.group(8)
        if t == 'sampler2D':
            h = [x.strip() for x in hints.split(',') if x.strip()]
            samplers[n] = {'mipmap': any('mipmap' in x for x in h), 'linear': not any(x.startswith('filter_nearest') for x in h),
                           'repeat': 'repeat_enable' in h}
            return 'uniform sampler2D %s;' % n
        uniforms[n] = [t, parse_default(t, dv), int(arr) if arr else 0]
        return 'uniform %s %s%s;' % (t, n, '[%s]' % arr if arr else '')
    src = UNI.sub(urep, src)
    # fragment() -> _gd_fragment(); тело main обёртки вызывает её с локальными UV/COLOR (через inout).
    m = re.search(r'void\s+fragment\s*\(\s*\)\s*\{', src)
    if not m:
        raise ValueError('no fragment() in ' + name)
    # Найти конец тела fragment() по скобкам.
    i, depth = m.end(), 1
    while depth:
        c = src[i]
        depth += c == '{'
        depth -= c == '}'
        i += 1
    body = src[m.end():i - 1]
    head = src[:m.start()]
    tail = src[i:]
    if re.search(r'void\s+vertex\s*\(', src):
        raise ValueError('vertex() не поддерживается: ' + name)
    uses_time = bool(re.search(r'\bTIME\b', body + head + tail))
    globals_ = (head + tail).strip()
    frag = globals_ + '\nvoid main() {\n  vec2 UV = v_uv;\n  vec4 COLOR = _gd_color();\n' + body.rstrip() + '\n  _gd_out(COLOR);\n}\n'
    frag = re.sub(r'\n\s*\n+', '\n', frag)
    # return внутри fragment() -> выход с текущим COLOR
    frag = re.sub(r'\breturn\s*;', '{ _gd_out(COLOR); return; }', frag)
    js = '// АВТОГЕН tools/gdshader2js.py из shaders/%s.gdshader — не править руками.\nexport default %s;\n' % (
        name, json.dumps({'name': name, 'frag': frag, 'uniforms': uniforms, 'samplers': samplers, 'time': uses_time,
                          'modes': modes}, ensure_ascii=False, indent=1))
    open(os.path.join(OUT, name + '.js'), 'w', encoding='utf-8').write(js)
    return name

names = sorted(convert(os.path.join(SRC, f)) for f in os.listdir(SRC) if f.endswith('.gdshader'))
idx = ''.join("import %s from './%s.js';\n" % (n, n) for n in names)
idx += 'export const SHADERS = { %s };\n' % ', '.join(names)
open(os.path.join(OUT, 'index.js'), 'w', encoding='utf-8').write('// АВТОГЕН tools/gdshader2js.py\n' + idx)
print('converted', len(names), names)
