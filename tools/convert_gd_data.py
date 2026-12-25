#!/usr/bin/env python3
"""GDScript-файлы данных (только const с литералами) -> ES-модуль. Запуск:
python3 tools/convert_gd_data.py SRC/scripts/level_pack_data.gd src/scripts/level_pack_data.js"""
import re, sys
src, dst = sys.argv[1], sys.argv[2]
out = ['// АВТОГЕНЕРАЦИЯ tools/convert_gd_data.py из %s — не править вручную.' % src.split('shikaku_blocks-main/')[-1]]
for line in open(src, encoding='utf-8'):
    s = line.rstrip('\n')
    t = s.strip()
    if t.startswith('extends') or t.startswith('class_name') or t.startswith('@tool'):
        continue
    if t.startswith('##'):
        out.append('//' + t[2:]); continue
    m = re.match(r'^const\s+(\w+)\s*(?::\s*[\w\[\], ]+)?\s*:?=\s*(.*)$', s)
    if m:
        s = 'export const %s = %s' % (m.group(1), m.group(2))
    s = re.sub(r'\s+#\s.*$', '', s) if '"' not in s.split('#')[0][-1:] else s
    out.append(s)
open(dst, 'w', encoding='utf-8').write('\n'.join(out) + '\n')
