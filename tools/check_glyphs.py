"""Сессия 26: все символы переводов (src/i18n/*.js) и русских msgid есть в шрифтах public/assets/fonts/*.woff.
Запуск: python3 tools/check_glyphs.py  (код выхода 1 — если чего-то не хватает)."""
import os, re, sys, json
from fontTools.ttLib import TTFont
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
chars = {}
for fn in sorted(os.listdir(os.path.join(ROOT, 'src/i18n'))):
    s = open(os.path.join(ROOT, 'src/i18n', fn), encoding='utf-8').read()
    body = s[s.index('{'):s.rindex('}') + 1]
    for k, v in json.loads(body).items():
        if isinstance(v, dict): v = ''.join(v.values())  # port_texts.js: {msgid: {язык: перевод}}
        for ch in k + v:
            chars.setdefault(ch, fn)
bad = 0
for f in ('nunito_black.woff', 'nunito_extrabold.woff'):
    cmap = TTFont(os.path.join(ROOT, 'public/assets/fonts', f)).getBestCmap()
    miss = sorted(c for c in chars if ord(c) not in cmap and c not in '\n\t')
    if miss:
        bad += 1
        print(f, 'НЕТ ГЛИФОВ:', ' '.join(f'{c!r}({chars[c]})' for c in miss))
    else:
        print(f, 'ok,', len(chars), 'символов')
sys.exit(1 if bad else 0)
