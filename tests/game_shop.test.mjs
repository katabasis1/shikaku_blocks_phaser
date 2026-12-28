// Сессия 50: магазин прямо с уровня (кнопка ShopButton справа в шапке, сессии 48–49) в настоящей сцене game.tscn и
// реклама за награду после «Без рекламы». Ввод — через Viewport.push_input (как из браузера), не через pressed.emit.
// Ожидания: магазина нет — кнопки нет; каталог пришёл посреди уровня — кнопка появилась; размер и место — как у паузы,
// зеркально; окно — поверх всего уровня; пока окно открыто, уровень на паузе (подсказка, пауза, H, касания под окном
// не действуют, GameplayAPI стоит); покупка подсказок в окне — число на кнопке сразу; «ГОТОВО» и Esc закрывают окно,
// уровень идёт дальше с того же поля (блоки, лоток, сердца, очки); Esc не открывает заодно паузу; платежи отвалились —
// окно закрыто, уровень идёт; при паузе, окне сердец, победе кнопка не действует; уровень сменился при открытом окне —
// окно убрано; вышел с уровня после магазина и вернулся — поле на месте. «Без рекламы» рекламу за подсказку не
// отключает: значок рекламы, showRewarded у Яндекса, подсказка только после rew_reward. Сессия 51: кнопки окна на уровне
// при наведении растут ×1,05 (курсор «рука»), как в меню; касание пальцем — не наведение.
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB } from '../src/gd/control.js';
import { Vector2 } from '../src/gd/math.js';
import { InputEventKey, InputEventMouseButton, InputEventMouseMotion, MOUSE_BUTTON_LEFT, KEY_ESCAPE, KEY_H, Viewport,
  DEVICE_ID_EMULATION } from '../src/gd/input.js';
import { CURSOR_POINTING_HAND } from '../src/gd/control.js';
import { Desktop } from '../src/scripts/desktop.js';
import { Time } from '../src/core/env.js';
import { GameState } from '../src/autoload/game_state.js';
import { Audio } from '../src/autoload/audio.js';
import { YSDK } from '../src/autoload/ysdk.js';
import { Analytics } from '../src/autoload/analytics.js';
import { Shop } from '../src/autoload/shop.js';
import { Transition } from '../src/autoload/transition.js';
import { Game } from '../src/scenes/game/game.js';
import { ShopPanel } from '../src/scenes/ui/shop_panel.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } return !!c; };
const J = (v) => JSON.stringify(v);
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
GameState.reduce_motion = false;
GameState.learn(0x7fffffff); // обучение пройдено — рука и подсказки не ждут
const sounds = [];
Audio.play = (s) => { sounds.push(s); };
Audio.play_pitched = () => {};
Transition.change_scene = () => {};

// Подделка моста Яндекса (и YSDK, и Shop): любой вызов — в журнал calls ([имя, ...аргументы]).
const calls = [];
const br = new Proxy({ calls, poll: () => '[]' }, {
  get(o, k) { if (k in o) return o[k]; if (typeof k !== 'string') return undefined; return (...a) => { calls.push([k, ...a]); }; },
});
const named = (name) => calls.filter((c) => c[0] === name);
const last_gameplay = () => { const g = named('gameplay'); return g.length ? g[g.length - 1][1] : null; };
const CATALOG = [
  { id: 'no_ads', title: 'Без рекламы', price: '99 RUB', value: '99', currency: 'RUB' },
  { id: 'hints_10', title: '10 подсказок', price: '49 RUB', value: '49', currency: 'RUB' },
  { id: 'hearts_5', title: '5 сердец', price: '30 RUB', value: '30', currency: 'RUB' },
];
// Ввод как из браузера: клавиша и щелчок мыши в точке экрана.
const key = (code) => {
  for (const down of [true, false]) {
    const e = new InputEventKey(); e.keycode = code; e.physical_keycode = code; e.pressed = down; Viewport.push_input(e);
  }
  tick();
};
const center = (c) => { const r = c.get_global_rect(); return new Vector2(r.position.x + r.size.x / 2, r.position.y + r.size.y / 2); };
const click_at = (p) => {
  for (const down of [true, false]) {
    const e = new InputEventMouseButton(); e.button_index = MOUSE_BUTTON_LEFT; e.pressed = down;
    e.position = p.clone(); e.global_position = p.clone(); Viewport.push_input(e);
    tick();
  }
  run(3 * DT);
};
const click = (c) => click_at(center(c));

// Яндекс есть, платежи ещё не ответили.
Shop._bridge = null; Shop.ready = false; Shop.error = ''; Shop.catalog = new Map(); Shop.pending = '';
YSDK._bridge = br; YSDK.is_available = true; YSDK._free_hints = 1;
const game = load('res://scenes/game/game.tscn').instantiate();
root.add_child(game);
run(3 * DT);
check(game instanceof Game, 'корень game.tscn — Game');
let lvl = 12;
for (; lvl < 60; lvl++) {
  GameState.clear_attempt(`l:${lvl}`);
  game.start_level(lvl); tick();
  if (game.level_data.pieces.length >= 6 && game.hearts.is_limited()) break;
}
run(0.5);
if (game.chapter_card.is_shown()) game.chapter_card.dismiss();
run(0.5);
check(game.level === lvl && game.tray.remaining_count() >= 6 && game.hearts.is_limited(), `уровень L${lvl}: ${game.level_data.pieces.length} блоков, сердца`);
const sbtn = game.shop_button, panel = game.shop_panel, H = game.hints;

// ---------- 1. Магазина нет — кнопки нет ----------
check(!sbtn.visible && !panel.visible, 'платежи не ответили — кнопки магазина нет');
game._on_shop_pressed();
check(!panel.visible && !game.paused, 'скрытая кнопка окно не открывает');

// ---------- 2. Каталог пришёл посреди уровня; сессия 55 — магазин только после обучения ----------
Shop.attach(br);
Shop.on_catalog(CATALOG);
run(2 * DT);
check(Shop.is_open() && !GameState.tutorial_done() && !Shop.is_shown() && !sbtn.visible,
  'сессия 55: обучение не пройдено (прогресс — уровень 1) — каталог есть, а кнопки магазина на уровне нет');
game._on_shop_pressed();
check(!panel.visible && !game.paused, 'до конца обучения окно магазина не открывается');
for (let l = 1; l <= 3; l++) GameState.complete_level(l, 3, 300);
game.start_level(lvl); run(0.5); // победа на уровне 3 -> следующий уровень: start_level сверяет магазин
if (game.chapter_card.is_shown()) game.chapter_card.dismiss();
run(0.5);
check(GameState.level === 4 && GameState.tutorial_done() && Shop.is_shown() && sbtn.visible, 'обучение пройдено (уровень 4) — кнопка магазина появилась');
GameState.level = 1; GameState.progress_changed.emit(); run(2 * DT); // сброс прогресса в настройках / облако
check(!sbtn.visible, 'прогресс снова на обучении — кнопка магазина скрыта сразу (progress_changed)');
GameState.level = 4; GameState.progress_changed.emit(); run(2 * DT);
check(Shop.is_open() && sbtn.visible, 'каталог пришёл посреди уровня, обучение пройдено — кнопка магазина есть');
{
  const pr = game.pause_button.get_global_rect(), sr = sbtn.get_global_rect(), W = game.size.x;
  check(sr.size.x === 96 && sr.size.equals(pr.size) && Math.abs(sr.position.y - pr.position.y) < 0.5
    && Math.abs((W - (sr.position.x + sr.size.x)) - pr.position.x) < 0.5,
  `кнопка магазина — как пауза, зеркально справа: пауза ${pr.position}+${pr.size}, магазин ${sr.position}+${sr.size}, ширина ${W}`);
  // CandyButton забирает icon в лицо Face (TextureRect), сам icon — null.
  check(sbtn.face && sbtn.face.texture && sbtn.face.texture === load('res://assets/icons/shop.png')
    && game.pause_button.face.texture === load('res://assets/icons/pause.png')
    && sbtn.theme_type_variation === game.pause_button.theme_type_variation && sbtn.face.size.equals(game.pause_button.face.size),
  'значок тележки, тот же стиль и размер лица, что у паузы');
  check(panel instanceof ShopPanel && panel.get_parent() === game && panel.get_index() === game.get_child_count() - 1
    && panel.get_index() > game.pause_panel.get_index() && panel.get_index() > game.hearts_panel.get_index(),
  'окно магазина — последний ребёнок уровня, поверх всего');
}

// ---------- 3. Открыть с поля, где уже стоят блоки ----------
H.give(); run(1.0);
H.give(); run(1.0);
const rem0 = game.tray.remaining_count(), placed0 = J(game.placed_rects()), hearts0 = game.hearts.left, score0 = game.level_score;
const tray0 = J(game.tray.blocks.map((b) => (b ? b.value : null)));
check(rem0 === game.level_data.pieces.length - 2 && game.placed_rects().length === 2, `на поле 2 блока: ${placed0}`);
check(last_gameplay() === true, 'уровень идёт — GameplayAPI start');
sounds.length = 0; Analytics.journal.length = 0;
click(sbtn);
check(panel.visible && game.paused && sounds.includes(Audio.CLICK), 'щелчок по кнопке — окно магазина, уровень на паузе, звук клика');
check(Analytics.count('shop') === 1 && Analytics.last('shop').params.shop === 'open', 'Метрика: shop open');
check(last_gameplay() === false, 'пока окно открыто — GameplayAPI stop');
check(panel.rows.get('hints_10').row.visible && panel.rows.get('no_ads').row.visible && panel.rows.get('hearts_5').row.visible, 'в окне все три товара');

// Под окном уровень не действует.
H.request(); run(1.0);
game._on_pause_pressed();
key(KEY_H); run(1.0);
click(game.hint_button);
click(game.pause_button);
check(game.tray.remaining_count() === rem0 && !game.pause_panel.visible && panel.visible && game.paused,
  `при открытом магазине подсказка/пауза/H/щелчки под окном не сработали: лоток ${game.tray.remaining_count()}/${rem0}, пауза ${game.pause_panel.visible}`);

// ---------- 4. Купить подсказки в окне — число на кнопке сразу ----------
const counter0 = H.counter_value();
check(counter0 === 0 && GameState.stock_left('hints') === 0, `до покупки: бесплатная потрачена, запаса нет (${counter0})`);
click(panel.rows.get('hints_10').price);
check(Shop.pending === 'hints_10' && named('purchase').length === 1 && named('purchase')[0][1] === 'hints_10', 'кнопка цены в окне — покупка hints_10');
Shop.on_purchase({ id: 'hints_10', ok: true, token: 'gs1' });
run(2 * DT);
check(GameState.stock_left('hints') === 10 && H.counter_value() === 10 && game.hint_counter.visible && game.hint_count.text === '10'
  && !game.hint_ad_badge.visible, `купил 10 в окне на уровне — на кнопке подсказки 10 (${game.hint_count.text}), значка рекламы нет`);
check(panel.visible && game.paused && game.tray.remaining_count() === rem0, 'после покупки окно открыто, уровень ждёт');

// ---------- 5. «ГОТОВО» — уровень с того же места ----------
click(panel.done_button);
check(!panel.visible && !game.paused && last_gameplay() === true, '«ГОТОВО»: окно закрыто, пауза снята, GameplayAPI start');
check(J(game.placed_rects()) === placed0 && game.tray.remaining_count() === rem0 && game.hearts.left === hearts0
  && game.level_score === score0 && J(game.tray.blocks.map((b) => (b ? b.value : null))) === tray0,
`после магазина поле, лоток, сердца и очки те же: ${J(game.placed_rects())} / ${placed0}`);
check(!game.pause_panel.visible && !game.hearts_panel.visible, 'других окон нет');
click(game.hint_button); run(1.0);
check(game.tray.remaining_count() === rem0 - 1 && GameState.stock_left('hints') === 9 && game.hint_count.text === '9',
  `подсказка после магазина — из купленных: запас 9, на кнопке ${game.hint_count.text}`);

// ---------- 6. Esc закрывает окно и не открывает паузу ----------
click(sbtn);
check(panel.visible && game.paused, 'окно снова открыто');
key(KEY_ESCAPE);
check(!panel.visible && !game.paused && !game.pause_panel.visible, `Esc закрыл магазин, пауза не открылась (${game.pause_panel.visible})`);
key(KEY_ESCAPE);
check(game.pause_panel.visible && game.paused, 'следующий Esc — пауза, как обычно');
game.pause_panel.close(); run(2 * DT);
check(!game.paused, 'пауза закрыта');

// ---------- 7. Платежи отвалились при открытом окне ----------
click(sbtn);
Shop.on_failed('UNAVAILABLE');
run(2 * DT);
check(!panel.visible && !sbtn.visible && !game.paused && last_gameplay() === true, 'платежи отвалились: окно закрыто, кнопки нет, уровень идёт');
Shop.on_catalog(CATALOG);
check(sbtn.visible, 'платежи вернулись — кнопка снова есть');

// ---------- 8. Когда кнопка не действует ----------
game.open_pause();
game._on_shop_pressed();
check(!panel.visible && game.pause_panel.visible, 'при паузе магазин не открывается');
game.pause_panel.close(); run(2 * DT);
game.finished = true;
game._on_shop_pressed();
check(!panel.visible, 'уровень пройден — магазин с уровня не открывается');
game.finished = false;
{
  const left = game.hearts.left;
  game.hearts.left = 0;
  game._on_hearts_out();
  game._on_shop_pressed();
  check(game.hearts_panel.visible && !panel.visible, 'окно «Сердца закончились» — магазин не открывается поверх');
  game.hearts_panel.close();
  game.hearts.left = left;
  game._on_resume();
}

// ---------- 9. Уровень сменился при открытом окне; вернулся — поле на месте ----------
const placed1 = J(game.placed_rects()), rem1 = game.tray.remaining_count();
click(sbtn);
check(panel.visible, 'окно открыто перед сменой уровня');
GameState.clear_attempt(`l:${lvl + 1}`);
game.start_level(lvl + 1); tick();
check(!panel.visible && !game.paused && game.level === lvl + 1, 'start_level при открытом магазине: окно убрано, пауза снята');
game.start_level(lvl); tick();
check(game.level === lvl && J(game.placed_rects()) === placed1 && game.tray.remaining_count() === rem1,
  `вернулся на уровень после магазина — поле на месте: ${J(game.placed_rects())} / ${placed1}`);

// ---------- 10. «Без рекламы» не отключает рекламу за подсказку ----------
Shop.buy('no_ads');
Shop.on_purchase({ id: 'no_ads', ok: true, token: 'gs-na' });
while (GameState.stock_left('hints') > 0) GameState.spend_stock('hints');
game.update_hud();
check(GameState.no_ads && YSDK.is_rewarded_available() && H.needs_ad() && game.hint_ad_badge.visible && !game.hint_counter.visible,
  '«Без рекламы» куплено, бесплатных и купленных нет — на кнопке значок рекламы');
{
  const rem = game.tray.remaining_count(), shows = named('showRewarded').length;
  click(game.hint_button);
  check(named('showRewarded').length === shows + 1 && H.ad_pending && game.tray.remaining_count() === rem,
    'нажатие — реклама за награду у Яндекса, подсказки до награды нет');
  YSDK._handle_event('rew_open', null);
  YSDK._handle_event('rew_close', null);
  run(1.0);
  check(!H.ad_pending && game.tray.remaining_count() === rem, 'реклама закрыта без награды — подсказки нет');
  click(game.hint_button);
  YSDK._handle_event('rew_open', null);
  YSDK._handle_event('rew_reward', null);
  YSDK._handle_event('rew_close', null);
  run(1.0);
  check(named('showRewarded').length === shows + 2 && game.tray.remaining_count() === rem - 1, 'досмотрел — подсказка поставлена');
  YSDK._ad_kind = YSDK.AD_NONE;
}

// ---------- 11. Сессия 51: наведение в окне магазина на уровне — как в меню (кнопки растут ×1,05, курсор-«рука») ----------
// Было: окно создавалось после Desktop.add_hover_all(this) — в меню кнопки росли, на уровне оставались статичными.
{
  const hover_to = (p) => {
    const e = new InputEventMouseMotion(); e.position = p.clone(); e.global_position = p.clone(); e.button_mask = 0;
    Viewport.push_input(e); run(0.3);
  };
  const away = new Vector2(4, 4);
  const buttons_of = (pn) => pn.find_children('*', 'BaseButton', true, false);
  const cursors = (pn) => buttons_of(pn).map((b) => b.mouse_default_cursor_shape);
  click(sbtn);
  check(panel.visible && game.paused, 'окно магазина открыто для проверки наведения');
  const btns = buttons_of(panel);
  check(btns.length >= 4 && btns.every((b) => b.gui_input.get_connections().length > 0 && b.mouse_exited.get_connections().length > 0),
    `у всех кнопок окна на уровне есть наведение: ${btns.map((b) => b.name)}`);
  check(cursors(panel).every((c) => c === CURSOR_POINTING_HAND), 'курсор над кнопками окна — «рука»');
  const price = panel.rows.get('hints_10').price, done = panel.done_button;
  check(Desktop.is_hovered(price) === false && price.scale.is_equal_approx(new Vector2(1, 1)), 'до наведения цена ×1');
  hover_to(center(price));
  check(Desktop.is_hovered(price) && price.scale.is_equal_approx(new Vector2(Desktop.HOVER_SCALE, Desktop.HOVER_SCALE)),
    `наведение на цену «10 подсказок» — растёт: ${price.scale}`);
  hover_to(center(done));
  check(!Desktop.is_hovered(price) && price.scale.is_equal_approx(new Vector2(1, 1)), `ушёл с цены — снова ×1: ${price.scale}`);
  check(Desktop.is_hovered(done) && done.scale.is_equal_approx(new Vector2(Desktop.HOVER_SCALE, Desktop.HOVER_SCALE)),
    `наведение на «ГОТОВО» — растёт: ${done.scale}`);
  hover_to(away);
  check(!Desktop.is_hovered(done) && done.scale.is_equal_approx(new Vector2(1, 1)), 'ушёл с окна — «ГОТОВО» ×1');
  // Касание (эмуляция мыши) — не наведение.
  { const e = new InputEventMouseMotion(); const p = center(price); e.position = p.clone(); e.global_position = p.clone();
    e.device = DEVICE_ID_EMULATION; Viewport.push_input(e); run(0.3); }
  check(!Desktop.is_hovered(price), 'касание пальцем — цена не растёт');
  hover_to(away);
  key(KEY_ESCAPE);
  check(!panel.visible && !game.paused, 'Esc — окно закрыто');
  // В меню — те же кнопки окна с наведением (окно то же, ShopPanel; меню собирает наведение до add_hover_all).
  const menu = load('res://scenes/menu/menu.tscn').instantiate();
  root.add_child(menu); run(3 * DT);
  const mb = buttons_of(menu.shop_panel);
  check(mb.length === btns.length && mb.every((b) => b.gui_input.get_connections().length > 0),
    `в меню у окна те же ${mb.length} кнопок с наведением`);
  menu.queue_free(); run(2 * DT);
}

YSDK.is_available = false;
console.log(`game_shop: ok ${ok}, bad ${bad}`);
process.exit(bad ? 1 : 0);
