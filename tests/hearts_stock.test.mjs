// Сессия 53: купленные сердца (сессии 51–52) в настоящей сцене game.tscn. Купленные — запас сверх трёх бесплатных:
// мелкое «+N» справа сверху от последнего сердца, ошибка сжигает сперва купленное («+5» -> «+4», «пуф», звук, искры),
// бесплатные целы; запас кончился — горят бесплатные. Ошибки — настоящие тупиковые ходы (drag.dropped), покупка — в окне
// магазина на уровне (щелчок по цене, ответ Яндекса). Ещё: звёзды — по ошибкам; Метрика heart_lost 'stock'; пока купленные
// есть, последнее бесплатное не бьётся; без купленных подписи нет; уровень без сердец запас не тратит; «Сердца
// закончились» и вернулся с запасом — продолжить за купленное; «+N» влезает в место (Game.heart_stock_room: до подсказки,
// в портрете до плашки «Осталось блоков») в портрете и альбоме, длинный текст плашки — левее, потом мельче;
// «Меньше движения» — без роста и раздувания.
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB, HORIZONTAL_ALIGNMENT_LEFT } from '../src/gd/control.js';
import { Vector2 } from '../src/gd/math.js';
import { InputEventMouseButton, MOUSE_BUTTON_LEFT, Viewport } from '../src/gd/input.js';
import { Time } from '../src/core/env.js';
import { GameState } from '../src/autoload/game_state.js';
import { Audio } from '../src/autoload/audio.js';
import { YSDK } from '../src/autoload/ysdk.js';
import { Analytics } from '../src/autoload/analytics.js';
import { Shop } from '../src/autoload/shop.js';
import { Transition } from '../src/autoload/transition.js';
import { Game } from '../src/scenes/game/game.js';
import { HeartsBar } from '../src/scenes/game/hearts_bar.js';
import { HeartsPanel } from '../src/scenes/ui/hearts_panel.js';
import { PillButton } from '../src/scripts/pill_button.js';
import { TranslationServer, tr } from '../src/core/i18n.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } return !!c; };
const root = new Window(); SceneTree.root = root; root._inside = true;
ThemeDB.project = load('res://theme/main_theme.tres');
let clock = 1e6;
Time.get_ticks_usec = () => Math.floor(clock);
Time.get_ticks_msec = () => Math.floor(clock / 1000);
const DT = 1 / 60;
const tick = (dt = DT) => { clock += dt * 1e6; SceneTree.frame(dt); };
const run = (sec) => { const n = Math.ceil(sec / DT); for (let i = 0; i < n; i++) tick(); };
GameState.init();
GameState.reset_progress();
for (let l = 1; l <= 3; l++) GameState.complete_level(l, 3, 300); // сессия 55: магазин — после обучения
GameState.reduce_motion = false;
GameState.learn(0x7fffffff);
const sounds = [];
Audio.play = (s) => { sounds.push(s); };
Audio.play_pitched = () => {};
Transition.change_scene = () => {};

const calls = [];
const br = new Proxy({ calls, poll: () => '[]' }, {
  get(o, k) { if (k in o) return o[k]; if (typeof k !== 'string') return undefined; return (...a) => { calls.push([k, ...a]); }; },
});
const CATALOG = [
  { id: 'no_ads', title: 'Без рекламы', price: '99 RUB', value: '99', currency: 'RUB' },
  { id: 'hints_10', title: '10 подсказок', price: '49 RUB', value: '49', currency: 'RUB' },
  { id: 'hearts_5', title: '5 сердец', price: '30 RUB', value: '30', currency: 'RUB' },
];
const center = (c) => { const r = c.get_global_rect(); return new Vector2(r.position.x + r.size.x / 2, r.position.y + r.size.y / 2); };
const click = (c) => {
  const p = center(c);
  for (const down of [true, false]) {
    const e = new InputEventMouseButton(); e.button_index = MOUSE_BUTTON_LEFT; e.pressed = down;
    e.position = p.clone(); e.global_position = p.clone(); Viewport.push_input(e);
    tick();
  }
  run(3 * DT);
};

Shop._bridge = null; Shop.ready = false; Shop.error = ''; Shop.catalog = new Map(); Shop.pending = '';
YSDK._bridge = br; YSDK.is_available = true; YSDK._free_hints = 1;
Shop.attach(br);
Shop.on_catalog(CATALOG);
root.size = new Vector2(720, 1280);
const game = load('res://scenes/game/game.tscn').instantiate();
root.add_child(game);
run(3 * DT);
check(game instanceof Game, 'корень game.tscn — Game');
let lvl = 12;
for (; lvl < 60; lvl++) {
  GameState.clear_attempt(`l:${lvl}`);
  game.start_level(lvl); tick();
  if (game.level_data.pieces.length >= 6 && game.hearts.is_limited() && game.hearts.max_hearts === 3) break;
}
run(0.5);
if (game.chapter_card.is_shown()) game.chapter_card.dismiss();
run(0.5);
const hb = game.hearts_bar, label = hb.stock_label, panel = game.shop_panel;
const MAX = game.hearts.max_hearts;
check(game.level === lvl && MAX === 3 && !game.landscape, `уровень L${lvl}: ${game.level_data.pieces.length} блоков, сердец ${MAX}, портрет`);

// Ход в тупик (как game.test.mjs): блок из гнезда — на место, после которого поле не заполнить.
const drop = (slot, r) => {
  const b = game.tray.blocks[slot];
  if (b.cells.x !== r.w || b.cells.y !== r.h) b.rotate_cells();
  game.drag.dropped.emit(b, slot, r);
};
function find_dead_end() {
  const board = game.board;
  for (let i = 0; i < game.tray.blocks.length; i++) {
    const b = game.tray.blocks[i];
    if (b == null) continue;
    const dl = [b.cells];
    if (b.cells.x !== b.cells.y) dl.push({ x: b.cells.y, y: b.cells.x });
    for (const d of dl) for (let y = 0; y + d.y <= board.rows; y++) for (let x = 0; x + d.x <= board.cols; x++) {
      const r = { x, y, w: d.x, h: d.y };
      if (board.check_rect(r) && game.leads_to_dead_end(r, d)) return [i, r];
    }
  }
  return null;
}
const ANIM = HeartsBar.cfg().heart_burn_delay + HeartsBar.cfg().heart_crack_time + HeartsBar.cfg().heart_puff_time + 0.3;
// Ошибка настоящим ходом; anim — дождаться «пуфа»; flush — блок сразу в гнездо.
function mistake(anim = true) {
  const mv = find_dead_end();
  if (!check(mv != null, 'нашёлся тупиковый ход')) return false;
  drop(mv[0], mv[1]);
  if (anim) run(ANIM);
  game.flush_mistake();
  tick();
  return true;
}
const lost_param = () => { const e = Analytics.last('heart_lost'); return e ? Object.values(e.params.heart_lost)[0] : undefined; };
const shown = () => label.visible && label.modulate.a > 0.0;
// «+N» — внутри места: правый край не правее stock_room (px от левого края полосы), на сердце не больше STOCK_IN_MAX.
function fits(tag) {
  const s = hb.heart_size(), hr = hb.heart_rect(hb.max_hearts - 1);
  const right = label.position.x + label.size.x, room = hb.stock_room;
  const into = (hr.end.x - label.position.x) / s;
  const cy = label.position.y + label.size.y * 0.5;
  return check(room > 0 && right <= room + 0.5 && into <= HeartsBar.STOCK_IN_MAX + 1e-6 && into >= HeartsBar.STOCK_IN - 1e-6
    && cy < hr.get_center().y && cy >= hr.position.y - 1,
  `${tag}: «${label.text}» x ${label.position.x.toFixed(1)}…${right.toFixed(1)} при месте ${room.toFixed(1)}, на сердце ${(into * 100).toFixed(0)}%, середина y ${cy.toFixed(1)} (сердце ${hr.position.y.toFixed(1)}…${hr.end.y.toFixed(1)})`);
}

// ---------- 1. Купленных нет — подписи нет ----------
check(GameState.stock_left('revives') === 0 && !label.visible && game.hearts.left === MAX, 'купленных нет: «+N» не видно, сердец 3');

// ---------- 2. Купил 5 сердец в окне магазина на уровне — «+5» сразу ----------
click(game.shop_button);
check(panel.visible && game.paused, 'окно магазина открыто');
click(panel.rows.get('hearts_5').price);
check(Shop.pending === 'hearts_5', 'кнопка цены — покупка hearts_5');
Shop.on_purchase({ id: 'hearts_5', ok: true, token: 'hs1' });
tick();
check(GameState.stock_left('revives') === 5 && label.visible && label.text === '+5' && hb.stock === 5,
  `куплено — «+5» появилось сразу (${label.visible ? label.text : 'не видно'}), запас ${GameState.stock_left('revives')}`);
check(label.scale.x < 1.0, `«+5» вырастает (масштаб ${label.scale.x.toFixed(2)})`);
run(1.0);
check(Math.abs(label.scale.x - 1.0) < 1e-6 && label.modulate.a === 1.0, 'выросло до ×1');
click(panel.done_button);
check(!panel.visible && !game.paused, '«ГОТОВО» — окно закрыто');
check(game.hearts.left === MAX && hb.left === MAX && hb.max_hearts === MAX, 'бесплатных по-прежнему 3 из 3');
check(label.get_parent() === hb && label.mouse_filter === 2 && label.auto_translate === false, 'подпись — в полосе сердец, мышь не ловит, без перевода');
fits('портрет, «+5»');

// ---------- 3. Ошибка — сгорает купленное, бесплатные целы ----------
sounds.length = 0; Analytics.journal.length = 0;
{
  const mv = find_dead_end();
  drop(mv[0], mv[1]);
  check(game.hearts.mistakes === 1 && game.hearts.left === MAX && GameState.stock_left('revives') === 4,
    `ошибка: ошибок 1, бесплатных ${game.hearts.left}/${MAX}, запас ${GameState.stock_left('revives')} (ждали 4)`);
  check(lost_param() === 'stock' && Analytics.count('heart_lost') === 1 && Analytics.count('hearts_out') === 0, `Метрика: heart_lost ${lost_param()}`);
  check(label.text === '+5' && hb.is_stock_burning() && hb._burns.size === 0, 'сразу после ошибки ещё «+5», горит купленное, не сердце');
  run(HeartsBar.cfg().heart_burn_delay + HeartsBar.cfg().heart_crack_time * 0.6);
  check(label.text === '+5' && label.scale.x > 1.05, `перед «пуфом» «+5» раздувается (×${label.scale.x.toFixed(2)})`);
  run(HeartsBar.cfg().heart_crack_time * 0.5);
  check(label.text === '+4' && hb.stock_puffs === 1 && sounds.filter((s) => s === Audio.PUFF).length === 1,
    `«пуф»: «+4», звук PUFF один раз (${label.text}, пуфов ${hb.stock_puffs})`);
  run(1.0);
  check(!hb.is_stock_burning() && Math.abs(label.scale.x - 1.0) < 1e-6 && label.text === '+4' && hb.left === MAX,
    'догорело: «+4» ×1, сердец на полосе 3');
  game.flush_mistake(); tick();
}
check(game.hearts.stars(0) === 2, `звёзды по ошибкам: 1 ошибка — ${game.hearts.stars(0)} (ждали 2)`);

// ---------- 4. Запас догорает до конца — потом горят бесплатные ----------
for (let k = 0; k < 4; k++) mistake();
check(GameState.stock_left('revives') === 0 && game.hearts.left === MAX && game.hearts.mistakes === 5 && hb.stock_puffs === 5,
  `ещё 4 ошибки — запас 0, бесплатных ${game.hearts.left}, ошибок ${game.hearts.mistakes}, пуфов ${hb.stock_puffs}`);
check(!label.visible && hb.stock === 0, 'последнее купленное растаяло — «+N» нет');
Analytics.journal.length = 0;
mistake();
check(game.hearts.left === MAX - 1 && GameState.stock_left('revives') === 0 && lost_param() === MAX - 1,
  `запас кончился — сгорело бесплатное: ${game.hearts.left}/${MAX}, heart_lost ${lost_param()}`);
check(game.hearts.stars(0) === 1, 'звёзды: 6 ошибок — 1');

// ---------- 5. Последнее бесплатное бьётся, но не пока есть купленные ----------
sounds.length = 0;
mistake();
check(game.hearts.left === 1 && hb._beat_from >= 0.0 && sounds.includes(Audio.HEARTBEAT), 'осталось одно — бьётся, звук удара');
click(game.shop_button);
click(panel.rows.get('hearts_5').price);
Shop.on_purchase({ id: 'hearts_5', ok: true, token: 'hs2' });
run(1.0);
click(panel.done_button);
// Сессия 57: в полосе все жизни — 1 бесплатное + 5 купленных = 6: 3 сердца и «+3» (Game.heart_view).
check(label.visible && label.text === '+3' && hb.left === MAX && hb._beat_from < 0.0 && !hb.is_stock_burning(),
  `купил при одном сердце — 3 сердца и «+3» (${hb.left}, «${label.text}»), последнее не бьётся (${hb._beat_from})`);
fits('портрет, «+3» при одном сердце');
sounds.length = 0;
mistake();
check(game.hearts.left === 1 && GameState.stock_left('revives') === 4 && label.text === '+2' && hb.left === MAX && hb._beat_from < 0.0
  && !sounds.includes(Audio.HEARTBEAT), `ошибка при одном сердце и запасе — сгорело купленное: 3 сердца и «+2», не бьётся`);
{
  const seen = [];
  for (let k = 0; k < 4; k++) { mistake(); seen.push(`${hb.left}${label.visible ? label.text : ''}`); }
  check(seen.join(' ') === '3+1 3 2 1', `дальше каждая ошибка гасит одну видимую жизнь: «+N», потом сердца (${seen.join(' ')})`);
}
check(GameState.stock_left('revives') === 0 && game.hearts.left === 1 && !label.visible && hb._beat_from >= 0.0 && sounds.includes(Audio.HEARTBEAT),
  'запас кончился — последнее бесплатное снова бьётся');

// ---------- 6. Последнее бесплатное — «Сердца закончились»; запаса нет — купленное не предлагают ----------
game.hints.give(); run(1.0); // блок на поле — уйдёшь и вернёшься, попытка та же (сессия 49)
check(game.placed_rects().length >= 1, 'подсказка поставила блок');
mistake();
run(0.5);
check(game.hearts.is_out() && game.hearts_panel.visible && game.hearts_panel.offer !== HeartsPanel.Offer.STOCK,
  `сердца кончились — окно, предложение не «из запаса» (${game.hearts_panel.offer})`);

// ---------- 7. Ушёл, купил в меню, вернулся — продолжить за купленное ----------
game.hearts_panel.close(); tick();
GameState.add_stock('revives', 5, 'hs-menu');
game.start_level(lvl); run(0.5);
check(game.hearts.is_out() && game.hearts_panel.visible && game.hearts_panel.offer === HeartsPanel.Offer.STOCK && label.text === '+5' && hb.left === 0,
  `вернулся с запасом — окно предлагает купленное (${game.hearts_panel.offer}), пустая полоса и «+5»`);
// Сессия 57: продолжил — купленные не списываются и в бесплатные не переносятся (Hearts.on_stock); в полосе 5 жизней —
// 3 сердца и «+2», купленные не «сгорают» (без раздувания и «пуфа»).
sounds.length = 0;
game.hearts_panel.continue_pressed.emit();
check(hb.left === MAX && label.text === '+2' && !hb.is_stock_burning(), `продолжил — сразу 3 сердца и «+2» без сгорания (${hb.left}, «${label.text}»)`);
run(1.0);
check(!game.hearts_panel.visible && game.hearts.left === 0 && game.hearts.on_stock && GameState.stock_left('revives') === 5
  && label.text === '+2' && hb.left === MAX && game.can_play() && !sounds.includes(Audio.PUFF),
  `продолжил: бесплатных ${game.hearts.left}, запас ${GameState.stock_left('revives')} (цел), 3 сердца и «${label.text}», без «пуфа»`);
mistake();
check(game.hearts.left === 0 && GameState.stock_left('revives') === 4 && label.text === '+1' && hb.left === MAX, 'и дальше сперва гаснет «+N»');

// ---------- 8. Место «+N»: длинный текст плашки — левее, потом мельче; альбом — до подсказки ----------
{
  const fs_of = () => label.get_theme_font_size('font_size');
  const k = hb.heart_size() / HeartsBar.HEART, fs0 = Math.max(12, Math.round(HeartsBar.STOCK_FONT * k));
  GameState.add_stock('revives', 9, 'hs-10'); game.update_hud(); run(1.0); // на купленных: 4 + 9 = 13 — 3 сердца и «+10»
  check(label.text === '+10', `запас 10 — «${label.text}»`);
  fits('портрет, «+10»');
  const room0 = hb.stock_room, x0 = label.position.x;
  const pill_left = () => game.remaining_label.get_global_rect().position.x + game.remaining_label.pill_rect().position.x;
  const bar_left = hb.get_global_rect().position.x;
  check(Math.abs(room0 - (Math.min(pill_left(), game.hint_button.get_global_rect().position.x) - bar_left - Game.HEART_STOCK_GAP)) < 1.0,
    `место — до плашки «Осталось блоков» минус ${Game.HEART_STOCK_GAP}: ${room0.toFixed(1)}`);
  // Длинная подпись плашки (как es/pt с двузначным числом и длиннее) — плашка шире, «+N» левее.
  const real = game.tray.remaining_count;
  const txt = game.remaining_label.text;
  game.remaining_label.text = txt + ' ' + 'W'.repeat(6); game.update_heart_stock(); tick();
  const room1 = hb.stock_room;
  check(room1 < room0 && label.position.x <= x0, `плашка шире — места меньше (${room0.toFixed(1)} -> ${room1.toFixed(1)}), «+N» не правее`);
  fits('портрет, плашка шире');
  // Шире, пока «+N» не станет мельче (сдвиг до STOCK_IN_MAX уже исчерпан), — и всё равно влезает.
  let w = 6;
  while (fs_of() >= fs0 && w < 30) { w += 1; game.remaining_label.text = txt + ' ' + 'W'.repeat(w); game.update_heart_stock(); tick(); }
  fits(`портрет, плашка ещё шире (+${w} W)`);
  const shrunk = fs_of();
  check(shrunk < fs0 && shrunk >= Math.floor(fs0 * HeartsBar.STOCK_FONT_MIN_K),
    `левее некуда — мельче: кегль ${shrunk} из ${fs0} (не меньше ${Math.floor(fs0 * HeartsBar.STOCK_FONT_MIN_K)})`);
  game.remaining_label.text = 'W'.repeat(40); game.update_heart_stock(); tick();
  check(fs_of() === Math.max(12, Math.floor(fs0 * HeartsBar.STOCK_FONT_MIN_K))
    && Math.abs((hb.heart_rect(hb.max_hearts - 1).end.x - label.position.x) / hb.heart_size() - HeartsBar.STOCK_IN_MAX) < 1e-6,
  `совсем нет места — не мельче ${Math.floor(fs0 * HeartsBar.STOCK_FONT_MIN_K)} и не дальше ${HeartsBar.STOCK_IN_MAX} на сердце (кегль ${fs_of()})`);
  game.update_hud(); tick();
  check(game.remaining_label.text === txt && fs_of() === fs0 && Math.abs(label.position.x - x0) < 0.5, 'плашка как была — «+N» на прежнем месте, кегль свой');
  void real;
  // Альбом: место — до кнопки подсказки, плашка в другом ряду.
  game.apply_layout(new Vector2(1920, 1080)); run(0.5);
  check(game.landscape, 'альбом');
  const bar_left2 = hb.get_global_rect().position.x;
  check(Math.abs(hb.stock_room - (game.hint_button.get_global_rect().position.x - bar_left2 - Game.HEART_STOCK_GAP)) < 1.0,
    `альбом: место — до подсказки минус ${Game.HEART_STOCK_GAP}: ${hb.stock_room.toFixed(1)}`);
  fits('альбом, «+10»');
  GameState.add_stock('revives', 90, 'hs-100'); game.update_hud(); run(1.0);
  check(label.text === '+100', `«${label.text}»`);
  fits('альбом, «+100»');
  game.apply_layout(root.size); run(0.5);
  check(!game.landscape, 'снова портрет');
  fits('портрет, «+100»');
}

// ---------- 9. «Меньше движения»: без роста и раздувания ----------
{
  GameState.reduce_motion = true;
  const n = GameState.stock_left('revives'), plus = game.heart_view()[1];
  mistake(false);
  let max_scale = 0;
  for (let i = 0; i < Math.ceil(ANIM / DT); i++) { tick(); max_scale = Math.max(max_scale, label.scale.x); }
  check(GameState.stock_left('revives') === n - 1 && label.text === `+${plus - 1}` && max_scale === 1.0, `«Меньше движения»: «+${plus - 1}», масштаб не больше 1 (${max_scale})`);
  GameState.add_stock('revives', 5, 'hs-calm');
  game.update_hud(); tick();
  check(label.scale.x === 1.0 && label.modulate.a < 1.0, `покупка без роста — проявляется (масштаб ${label.scale.x}, α ${label.modulate.a.toFixed(2)})`);
  run(1.0);
  check(label.modulate.a === 1.0, 'проявилось');
  GameState.reduce_motion = false;
}

// ---------- 10. Уровень без сердец: подписи нет, запас не тратится ----------
{
  const n = GameState.stock_left('revives');
  let l0 = 1;
  for (; l0 < 12; l0++) { GameState.clear_attempt(`l:${l0}`); game.start_level(l0); tick(); if (!game.hearts.is_limited()) break; }
  run(0.5);
  if (game.chapter_card.is_shown()) game.chapter_card.dismiss();
  check(!game.hearts.is_limited() && !label.visible, `L${l0} без сердец: «+N» нет`);
  const mv = find_dead_end();
  if (mv) {
    drop(mv[0], mv[1]); run(ANIM); game.flush_mistake();
    check(GameState.stock_left('revives') === n && !label.visible, `ошибка на уровне без сердец — запас цел (${GameState.stock_left('revives')}/${n})`);
  } else check(true, 'тупикового хода нет');
  game.start_level(lvl); run(0.5);
  check(game.hearts.is_limited() && label.visible && GameState.stock_left('revives') === n && label.text === `+${game.heart_view()[1]}`,
    `снова L${lvl}: «${label.text}», запас ${n}`);
}

// ---------- 11. Сессия 55: «КУПИТЬ СЕРДЦА» в окне «Сердца закончились» ----------
// Кнопка — сразу под «Продолжить», когда продолжить можно только за рекламу (AD) или никак (NO_AD) и магазин с сердцами
// показан (обучение пройдено, hearts_5 в каталоге). Ведёт в окно магазина поверх уровня; купил и закрыл — уровень
// продолжается сам за купленное (без второго окна); не купил — снова окно сердец.
{
  const hp = game.hearts_panel, bb = hp.buy_button, O = HeartsPanel.Offer;
  const fresh_out = () => {
    while (GameState.spend_stock('revives')) { /* запас — в ноль */ }
    GameState.clear_attempt(`l:${lvl}`);
    game.start_level(lvl); run(0.5);
    if (game.chapter_card.is_shown()) game.chapter_card.dismiss();
    run(0.3);
    for (let k = 0; k < MAX && !game.hearts.is_out(); k++) mistake();
    run(0.5);
  };
  // Когда кнопка видна (HeartsPanel.shop_offered).
  check(HeartsPanel.shop_offered(true, O.AD) && HeartsPanel.shop_offered(true, O.NO_AD) && !HeartsPanel.shop_offered(true, O.FREE)
    && !HeartsPanel.shop_offered(true, O.STOCK) && !HeartsPanel.shop_offered(true, O.LIMIT) && !HeartsPanel.shop_offered(false, O.AD)
    && !HeartsPanel.shop_offered(false, O.NO_AD), 'shop_offered: только AD / NO_AD и магазин с сердцами');
  fresh_out();
  check(game.hearts.is_out() && hp.visible && (hp.offer === O.AD || hp.offer === O.NO_AD) && GameState.stock_left('revives') === 0,
    `сердца кончились, запаса нет — окно, предложение ${HeartsPanel.OFFER_KEYS[hp.offer]}`);
  check(bb.visible && !bb.disabled && bb.text === HeartsPanel.BUY && bb.get_parent() === hp.continue_button.get_parent()
    && bb.get_index() === hp.continue_button.get_index() + 1 && hp.buy_badge.texture === load(HeartsPanel.BUY_ICON),
  '«КУПИТЬ СЕРДЦА» видна, сразу под «Продолжить», значок тележки');
  {
    const c = hp.continue_button.get_global_rect(), b = bb.get_global_rect(), r = hp.restart_button.get_global_rect(), card = hp.card.get_global_rect();
    check(b.position.y >= c.end.y && r.position.y >= b.end.y && card.encloses(b) && b.size.x === HeartsPanel.RESTART_MINOR.x,
      `кнопки не налезают: продолжить …${c.end.y.toFixed(0)}, купить ${b.position.y.toFixed(0)}…${b.end.y.toFixed(0)}, заново ${r.position.y.toFixed(0)}…; окно ${card.position.y.toFixed(0)}…${card.end.y.toFixed(0)}`);
    check(card.position.y >= 0 && card.end.y <= game.size.y, `окно в экране: ${card.position.y.toFixed(0)}…${card.end.y.toFixed(0)} из ${game.size.y}`);
  }
  // Нажал — окно сердец ушло, поверх поля окно магазина, Метрика shop: hearts_out.
  sounds.length = 0; Analytics.journal.length = 0;
  click(bb);
  check(!hp.visible && panel.visible && game.paused && sounds.includes(Audio.CLICK)
    && Analytics.journal.some((e) => e.goal === 'shop' && e.params.shop === 'hearts_out') && panel.rows.get('hearts_5').row.visible,
  '«КУПИТЬ СЕРДЦА» — окно магазина поверх уровня (видны сердца), Метрика shop: hearts_out');
  // Не купил — снова окно сердец, как было.
  const offer0 = hp.offer;
  click(panel.done_button); run(0.5);
  check(!panel.visible && hp.visible && hp.offer === offer0 && bb.visible && game.hearts.is_out() && !game.can_play(),
    'закрыл магазин без покупки — снова «Сердца закончились» с той же кнопкой');
  // Купил — закрыл — уровень продолжается сам за купленное.
  click(bb);
  click(panel.rows.get('hearts_5').price);
  Shop.on_purchase({ id: 'hearts_5', ok: true, token: 'hs-out' });
  run(0.5);
  check(panel.visible && !hp.visible && GameState.stock_left('revives') === 5, 'купил в окне — окно магазина ещё открыто, запас 5');
  click(panel.done_button); run(1.0);
  check(!panel.visible && !hp.visible && !game.paused && game.hearts.left === 0 && game.hearts.on_stock && GameState.stock_left('revives') === 5
    && hb.left === MAX && label.visible && label.text === '+2' && game.can_play(),
  `купил 5 и закрыл — продолжил сам: 3 сердца и «${label.text}» (запас ${GameState.stock_left('revives')}), окна сердец нет`);
  mistake();
  check(game.hearts.left === 0 && GameState.stock_left('revives') === 4 && label.text === '+1', 'дальше сперва гаснет «+N»');
  // Запас пришёл из облака, пока окно открыто, — окно сразу предлагает купленное, кнопки покупки нет.
  fresh_out();
  check(hp.visible && bb.visible, 'снова кончились — окно с кнопкой покупки');
  GameState.add_stock('revives', 5, 'hs-cloud'); tick();
  check(hp.visible && hp.offer === O.STOCK && !bb.visible && label.text === '+5', `запас пришёл при открытом окне — STOCK (${HeartsPanel.OFFER_KEYS[hp.offer]}), «КУПИТЬ» скрыта`);
  hp.continue_pressed.emit(); run(1.0);
  check(!hp.visible && game.hearts.on_stock && GameState.stock_left('revives') === 5 && label.text === '+2' && game.can_play(),
    'продолжил за купленное из облака: 3 сердца и «+2»');
  // Магазин скрыт (прогресс снова на обучении) или в каталоге нет сердец — кнопки нет.
  fresh_out();
  GameState.level = 1; GameState.progress_changed.emit(); tick();
  check(hp.visible && !bb.visible && !game.can_offer_shop(), 'прогресс на обучении — «КУПИТЬ СЕРДЦА» скрыта');
  GameState.level = 4; GameState.progress_changed.emit(); tick();
  check(hp.visible && bb.visible, 'обучение пройдено — снова видна');
  Shop.on_catalog(CATALOG.filter((c) => c.id !== 'hearts_5')); tick();
  check(Shop.is_shown() && !game.can_offer_shop() && !bb.visible, 'в каталоге нет сердец — кнопки нет');
  Shop.on_catalog(CATALOG); tick();
  check(bb.visible, 'сердца в каталоге вернулись — кнопка есть');
  // Пока ждём рекламу — кнопка выключена; скрытую не нажать.
  hp.set_busy(true);
  check(bb.disabled, 'реклама идёт — «КУПИТЬ СЕРДЦА» выключена');
  hp.set_busy(false);
  // Переводы: подпись переведена на 7 языков и влезает.
  {
    const saved = TranslationServer.get_locale();
    const font = bb.get_theme_font('font');
    for (const loc of ['ru', 'en', 'tr', 'es', 'pt', 'fr', 'de', 'it']) {
      TranslationServer.set_locale(loc); tick(); tick();
      const t = bb.caption.text, fs = bb.get_theme_font_size('font_size');
      const lfs = PillButton.caption_size(font, t, fs, true, bb.size);
      const lw = font.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, lfs).x;
      const room = bb.size.x - 2.0 * PillButton.FIT_PAD_K * bb.size.y;
      check(t === tr(HeartsPanel.BUY) && (loc === 'ru' || t !== HeartsPanel.BUY) && lw <= room + 0.5 && lfs >= Math.floor(fs * PillButton.MIN_FONT_K),
        `${loc}: «${t}» ${lw.toFixed(0)} px при ${lfs}/${fs} (место ${room.toFixed(0)})`);
      if (lfs !== fs) console.log(`  note ${loc}: «${t}» ужата ${fs} -> ${lfs}`);
    }
    TranslationServer.set_locale(saved); tick();
  }
  hp.close(); tick();
}

// ---------- 12. Сессия 57: купленные не пропадают — купил 5, продолжил, без ошибок прошёл: дальше 3 + 5 ----------
// Раньше продолжение переносило одно купленное в бесплатные сердца уровня (1 и «+4»); прошёл без ошибок — на новом
// уровне бесплатных снова 3, а перенесённое пропадало: 3 и «+4» вместо 3 и «+5».
{
  const hp = game.hearts_panel;
  while (GameState.spend_stock('revives')) { /* запас — в ноль */ }
  GameState.clear_attempt(`l:${lvl}`);
  game.start_level(lvl); run(0.5);
  if (game.chapter_card.is_shown()) game.chapter_card.dismiss();
  run(0.3);
  for (let k = 0; k < MAX && !game.hearts.is_out(); k++) mistake();
  run(0.5);
  check(game.hearts.is_out() && hp.visible && GameState.stock_left('revives') === 0, 'сердца кончились, запаса нет');
  GameState.add_stock('revives', 5, 'hs-eco'); tick();
  check(hp.offer === HeartsPanel.Offer.STOCK && hb.left === 0 && label.text === '+5', `купил 5 — окно предлагает купленное, пустая полоса и «${label.text}»`);
  hp.continue_pressed.emit(); run(1.0);
  check(!hp.visible && hb.left === MAX && label.text === '+2' && GameState.stock_left('revives') === 5, `продолжил — 3 сердца и «${label.text}», запас 5`);
  // Ушёл и вернулся (попытка сохранена): всё так же живёт на купленных.
  game.start_level(lvl); run(0.5);
  check(!game.hearts.is_out() && game.hearts.on_stock && !hp.visible && hb.left === MAX && label.text === '+2' && game.can_play(),
    `вернулся на уровень — 3 сердца и «${label.text}», окна нет`);
  for (let i = 0; i < 60 && !game.finished; i++) {
    const before = game.moves.length;
    game.hints.give();
    if (!game.finished && game.moves.length === before) { run(0.5); if (game.moves.length === before) break; }
  }
  check(game.finished && game.hearts.stars(game.hints.used) === 1, `прошёл без ошибок — продолжение было, звезда одна (${game.hearts.stars(game.hints.used)})`);
  check(GameState.stock_left('revives') === 5, `уровень пройден — все 5 купленных на месте (${GameState.stock_left('revives')})`);
  let next = lvl + 1;
  for (; next < lvl + 10; next++) { GameState.clear_attempt(`l:${next}`); game.start_level(next); tick(); if (game.hearts.is_limited()) break; }
  run(0.5);
  if (game.chapter_card.is_shown()) game.chapter_card.dismiss();
  run(0.3);
  check(game.hearts.left === MAX && !game.hearts.on_stock && GameState.stock_left('revives') === 5 && hb.left === MAX && label.text === '+5',
    `следующий уровень (L${next}) — 3 бесплатных и «${label.text}»: 3 + 5`);
  mistake();
  check(game.hearts.left === MAX && GameState.stock_left('revives') === 4 && label.text === '+4', 'ошибка — сперва купленное: «+4»');
  // Запас кончился не ошибкой (облако), пока жил на купленных, — сердца кончились, окно.
  while (GameState.spend_stock('revives')) { /* в ноль */ }
  for (let k = 0; k < MAX && !game.hearts.is_out(); k++) mistake();
  run(0.5);
  GameState.add_stock('revives', 2, 'hs-eco2'); tick();
  hp.continue_pressed.emit(); run(1.0);
  check(game.hearts.on_stock && hb.left === 2 && !label.visible, `на 2 купленных — 2 сердца без «+N» (${hb.left})`);
  GameState.shop_spent.revives += 2; GameState.shop_changed.emit(); run(0.5);
  check(game.hearts.is_out() && !game.hearts.on_stock && hp.visible && !game.can_play(), 'купленные пропали из облака — сердца кончились, окно');
  hp.close(); tick();
  GameState.clear_attempt(`l:${next}`);
}

console.log(`hearts_stock: ok ${ok}, bad ${bad}`);
if (bad) process.exit(1);
