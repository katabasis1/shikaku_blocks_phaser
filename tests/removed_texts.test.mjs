// Фразы, убранные из игры (сессия 21, tools/removed_texts.txt): их нет ни в коде и данных сцен (src/), ни в переводах
// (src/i18n/en.js, tr.js), а подсказок при наведении у кнопок «Настройки», «Лидеры» и «Пауза» нет.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import en from '../src/i18n/en.js';
import tr_ from '../src/i18n/tr.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } return !!c; };
const here = path.dirname(fileURLToPath(import.meta.url));
const removed = fs.readFileSync(path.join(here, '../tools/removed_texts.txt'), 'utf8').split('\n')
  .filter((l) => l.trim() !== '' && !l.startsWith('#'));
check(removed.length === 22, `список убранных фраз: ${removed.length}`);
for (const [name, dict] of [['en', en], ['tr', tr_]]) {
  const left = removed.filter((t) => Object.prototype.hasOwnProperty.call(dict, t));
  check(left.length === 0, `${name}: остались переводы ${JSON.stringify(left)}`);
}
// Код и данные сцен: ни одна убранная фраза (у фраз с %d — часть до %d) не встречается в src/ вне переводов.
const files = [];
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== 'i18n') walk(p); } else if (p.endsWith('.js')) files.push(p);
  }
};
walk(path.join(here, '../src'));
const src = files.map((f) => [path.relative(path.join(here, '..'), f), fs.readFileSync(f, 'utf8')]);
for (const t of removed) {
  const key = t.split('%d')[0].trim();
  // «Настройки», «Лидеры», «Пауза» — короткие слова: ищем их как подсказку кнопки и как tr('…').
  const needles = key.length < 12 ? [`"tooltip_text": "${key}"`, `tr('${key}')`, `tr("${key}")`] : [key];
  const hits = src.filter(([, s]) => needles.some((n) => s.includes(n))).map(([f]) => f);
  check(hits.length === 0, `«${t}» ещё в ${hits.join(', ')}`);
}
console.log(`removed_texts: ok ${ok}, bad ${bad}`);
process.exit(bad ? 1 : 0);
