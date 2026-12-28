// Попытки уровней (сессия 25, «Заново» в шапке убрано): Hearts.to_record / restore / new_attempt и хранилище
// GameState.attempts — запись, чтение после «перезагрузки» (Storage), вытеснение старых, одна задача дня, сброс.
// Сессия 49: в записи и поле — moves (ходы [слот, x, y, w, h]) и sig (подпись уровня); битые ходы — пусто.
import '../src/res_index.js';
import '../src/scripts_index.js';
import { Hearts } from '../src/scripts/hearts.js';
import { GameState } from '../src/autoload/game_state.js';
import { Storage } from '../src/core/storage.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } return !!c; };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// --- Hearts: запись и возврат.
{
  const h = new Hearts(); h.reset(3);
  h.lose(); h.lose();
  const rec = h.to_record();
  check(eq(rec, { left: 1, mistakes: 2, revives: 0, free_used: false, on_stock: false }), `to_record ${JSON.stringify(rec)}`);
  const g = new Hearts(); g.reset(3); g.restore(rec);
  check(g.left === 1 && g.mistakes === 2 && g.revives === 0 && !g.free_used && g.stars(0) === 1, 'restore: не те сердца/ошибки');
  check(g.stars(1) === 1, 'restore + подсказка: звёзд не 1');
  // Предел сердец сменился флагами: сердец не больше нового предела; без сердец — 0, но ошибки помнятся.
  const s = new Hearts(); s.reset(2); s.restore({ left: 3, mistakes: 0, revives: 0, free_used: false });
  check(s.left === 2, `restore: сердец ${s.left} больше предела 2`);
  const u = new Hearts(); u.reset(0); u.restore({ left: 2, mistakes: 1, revives: 0, free_used: false });
  check(!u.is_limited() && u.left === 0 && u.mistakes === 1 && u.stars(0) === 2, 'restore без сердец: ошибки потерялись');
  // Сердца кончились, было возрождение: новая попытка — полные сердца, продолжения снова есть, ошибки остаются.
  const o = new Hearts(); o.reset(3); o.lose(); o.lose(); o.lose();
  o.try_revive(true, true, 1); o.lose();
  check(o.is_out() && o.revives === 1 && o.free_used, 'подготовка: сердца не кончились');
  o.new_attempt();
  check(o.left === 3 && o.revives === 0 && !o.free_used && o.mistakes === 4 && o.stars(0) === 1 && o.can_continue_free(true),
    `new_attempt: сердец ${o.left}, возрождений ${o.revives}, ошибок ${o.mistakes}, звёзд ${o.stars(0)}`);
}

// --- GameState.attempts.
GameState.init();
GameState.reset_progress();
check(GameState.attempts.size === 0 && GameState.attempt_of('l:5') === null, 'после reset_progress есть попытки');
const FIELD = [[0, 0, 0, 3, 1], [2, 3, 0, 1, 3]];
const REC5 = { left: 2, mistakes: 1, revives: 0, free_used: false, on_stock: false, hints: 1, moves: FIELD, sig: 'v1:0badf00d' };
GameState.save_attempt('l:5', REC5);
let r = GameState.attempt_of('l:5');
check(eq(r, REC5), `attempt_of ${JSON.stringify(r)}`);
r.left = 99; r.moves[0][1] = 7; r.moves.push([1, 1, 1, 1, 1]);
check(GameState.attempt_of('l:5').left === 2 && eq(GameState.attempt_of('l:5').moves, FIELD), 'attempt_of отдаёт не копию');
// Мусор в записи — нули, без поля; пустой ключ не пишется.
GameState.save_attempt('l:6', { left: -3, mistakes: 'x', hints: 2.7, free_used: 1, on_stock: 'да' });
check(eq(GameState.attempt_of('l:6'), { left: 0, mistakes: 0, revives: 0, free_used: false, on_stock: false, hints: 2, moves: [], sig: '' }),
  `мусор: ${JSON.stringify(GameState.attempt_of('l:6'))}`);
GameState.save_attempt('', { left: 1 });
check(!GameState.attempts.has(''), 'пустой ключ записан');
// Битые ходы — поле пустое целиком (ходы зависят друг от друга), остальное записи остаётся.
const broken = [
  [[0, 0, 0, 3, 1], [3, 0, 0, 1, 1]],     // слот 3
  [[0, 0, 0, 0, 1]],                       // ширина 0
  [[0, 0, 0, 3, 1], [0, 1, 1, 1]],         // 4 числа
  [[0, -1, 0, 1, 1]],                      // отрицательное
  [[0, 0.5, 0, 1, 1]],                     // дробное
  [[0, '1', 0, 1, 1]],                     // строка
  'ходы',
  new Array(GameState.ATTEMPT_MOVES_MAX + 1).fill([0, 0, 0, 1, 1]),
];
for (const moves of broken) {
  GameState.save_attempt('l:9', { left: 1, hints: 1, moves, sig: 'v1:1' });
  const b = GameState.attempt_of('l:9');
  check(b.moves.length === 0 && b.left === 1 && b.hints === 1, `битые ходы ${JSON.stringify(moves).slice(0, 40)}: ${JSON.stringify(b.moves).slice(0, 40)}`);
}
GameState.save_attempt('l:9', { left: 1, moves: FIELD, sig: 'x'.repeat(GameState.ATTEMPT_SIG_MAX + 1) });
check(GameState.attempt_of('l:9').sig === '' && GameState.attempt_of('l:9').moves.length === 2, 'длинная подпись не отброшена');
GameState.clear_attempt('l:9');
// «Перезагрузка»: из Storage — с полем.
GameState.attempts = new Map();
GameState.load_attempts();
check(eq(GameState.attempt_of('l:5'), REC5) && GameState.attempts.has('l:6'), 'после перезагрузки попытки (и поле) потерялись');
// Битые ключи и записи при чтении отбрасываются.
Storage.save(GameState.ATTEMPTS_PATH, { attempts: { 'l:7': { left: 1 }, 'x:1': { left: 1 }, 'l:abc': { left: 1 }, 'l:8': 5 } });
GameState.load_attempts();
check(eq([...GameState.attempts.keys()], ['l:7']), `чтение: ключи ${[...GameState.attempts.keys()]}`);
// Задача дня: хранится только последняя дата.
GameState.save_attempt('d:2026-12-25', { left: 1, hints: 0 });
GameState.save_attempt('d:2026-12-26', { left: 2, hints: 1 });
check(!GameState.attempts.has('d:2026-12-25') && GameState.attempt_of('d:2026-12-26').left === 2 && GameState.attempts.has('l:7'),
  `задача дня: ключи ${[...GameState.attempts.keys()]}`);
// Вытеснение: не больше ATTEMPTS_MAX, уходят самые старые; обновлённая запись — в конец.
for (let n = 100; n < 100 + GameState.ATTEMPTS_MAX; n++) {
  GameState.save_attempt(`l:${n}`, { left: 1, hints: 0 });
  if (n === 101) GameState.save_attempt('l:7', { left: 3, hints: 0 });
}
check(GameState.attempts.size === GameState.ATTEMPTS_MAX && GameState.attempts.has('l:7') && !GameState.attempts.has('d:2026-12-26')
  && !GameState.attempts.has('l:100') && GameState.attempts.has(`l:${100 + GameState.ATTEMPTS_MAX - 1}`),
  `вытеснение: ${GameState.attempts.size} записей, ${[...GameState.attempts.keys()].slice(0, 3)}`);
// clear_attempt и reset_progress.
GameState.clear_attempt('l:7');
check(!GameState.attempts.has('l:7'), 'clear_attempt не удалил');
GameState.attempts = new Map(); GameState.load_attempts();
check(!GameState.attempts.has('l:7'), 'clear_attempt не сохранил');
GameState.reset_progress();
GameState.load_attempts();
check(GameState.attempts.size === 0, 'reset_progress не стёр попытки в Storage');
// Попытки не попадают в облачное сохранение.
check(!('attempts' in GameState.get_save_data()), 'попытки в get_save_data');

console.log(`attempts: ok ${ok}, bad ${bad}`);
process.exit(bad ? 1 : 0);
