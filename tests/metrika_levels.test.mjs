// tools/metrika_levels.py (PLAN 21.1): разбор уровней по Метрике. Сам скрипт на Python — здесь только его selftest:
// медианы корзин времени, разбор ответа API, отчёт решателя Godot, CSV туда-обратно, модель игроков с тремя
// подложенными трудными уровнями (должны найтись первыми среди «неожиданно трудных»), пики по замыслу, текст отчёта.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const r = spawnSync('python3', [path.join(root, 'tools', 'metrika_levels.py'), 'selftest'], { encoding: 'utf8' });
if (r.error) { console.log(`metrika_levels: python3 не запустился (${r.error.message}) — bad 1`); process.exit(1); }
process.stdout.write(r.stdout);
if (r.status !== 0) { process.stderr.write(r.stderr); process.exit(1); }
