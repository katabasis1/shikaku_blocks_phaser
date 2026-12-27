# Точечная правка файла в Pod без смены objectId (перезапись тем же файлом, без mv):
#   python3 tools/pod_edit.py ФАЙЛ <<'X'
#   <<<
#   старый текст (ровно один раз в файле)
#   ===
#   новый текст
#   >>>
#   X
# Блоков <<< === >>> может быть несколько; если старый текст найден не ровно 1 раз — ничего не пишется.
import sys, re
path = sys.argv[1]
spec = sys.stdin.read()
pairs = re.findall(r'^<<<\n(.*?)\n===\n(.*?)\n>>>$', spec, re.S | re.M)
if not pairs: raise SystemExit('нет блоков <<< === >>>')
s = open(path, encoding='utf-8').read()
for old, new in pairs:
    n = s.count(old)
    if n != 1: raise SystemExit(f'{path}: старый текст найден {n} раз: {old[:70]!r}')
    s = s.replace(old, new)
with open(path, 'w', encoding='utf-8') as f: f.write(s)
print(f'ok {path}: {len(pairs)} правк(и)')
