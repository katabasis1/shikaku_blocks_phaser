#!/usr/bin/env python3
"""locale/*.po -> src/i18n/<lang>.js (ключ = msgid русского текста, как tr() в Godot). Многострочные msgid/msgstr склеиваются.
Фразы из tools/removed_texts.txt (убраны из игры) в переводы не попадают.
Запуск: python3 tools/convert_po.py /tmp/src/shikaku_blocks-main/locale src/i18n"""
import json, re, sys, os, ast
_here = os.path.dirname(os.path.abspath(__file__))
REMOVED = {l.rstrip('\n') for l in open(os.path.join(_here, 'removed_texts.txt'), encoding='utf8')
           if l.strip() and not l.startswith('#')}
def unq(s): return ast.literal_eval(s)  # "..." с \n, \" как в Python
for fn in sorted(os.listdir(sys.argv[1])):
    if not fn.endswith('.po'): continue
    lang = fn[:-3]; cur = None; mid = ''; mstr = ''; out = {}
    def flush():
        if mid and mstr and mid not in REMOVED: out[mid] = mstr
    for line in open(os.path.join(sys.argv[1], fn), encoding='utf8'):
        line = line.strip()
        if line.startswith('msgid '):
            flush(); mid = unq(line[6:]); mstr = ''; cur = 'id'
        elif line.startswith('msgstr '):
            mstr = unq(line[7:]); cur = 'str'
        elif line.startswith('"'):
            if cur == 'id': mid += unq(line)
            elif cur == 'str': mstr += unq(line)
    flush()
    with open(os.path.join(sys.argv[2], lang + '.js'), 'w', encoding='utf8') as f:
        f.write('// АВТОГЕНЕРАЦИЯ tools/convert_po.py из locale/%s.po — не править вручную.\nexport default ' % fn)
        f.write(json.dumps(out, ensure_ascii=False, indent=0))
        f.write(';\n')
    print(lang, len(out))
