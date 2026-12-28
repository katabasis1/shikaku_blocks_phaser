// Game (scenes/game/game.gd) — настоящая сцена игры целиком (game.tscn со всеми компонентами). Ожидания — selftest:
// _test_game (уровень 1 на старте, лоток min(3, блоков), тупиковые ходы _test_dead_end, прохождение подсказками,
// уровень засчитан, переигровка не накручивает счёт), _test_win_flow (лучи и конфетти, окно победы, переезд поля,
// смена раскладки посреди победы, «Далее» ждёт рекламу и не даёт «Заново»/«Домой», панели возвращаются),
// _test_hearts_out (сердца кончились — окно, «Продолжить» бесплатно, звёзд 1, без межстраничной), _test_pause
// (Esc — пауза, после неё — окно сердец), _test_tutorial на настоящей игре (подписи над полем нет — поле во всё
// место BoardArea, сессия 21), _test_chapter_card (карточка главы один раз за сцену, касание её убирает), _test_daily_game,
// _test_lab_game (без сердец, «Далее» — следующий уровень механики), _test_game_layout (места GameLayout).
// Сессия 25: в шапке нет «Заново» (на её месте пустое место той же ширины), попытка уровня (сердца, ошибки,
// подсказки) живёт до победы — выход и возврат, перезагрузка и «Заново» в окне сердец её не обнуляют.
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB } from '../src/gd/control.js';
import { Vector2, Rect2 } from '../src/gd/math.js';
import { InputEventKey, InputEventMouseButton, KEY_ESCAPE, MOUSE_BUTTON_LEFT } from '../src/gd/input.js';
import { Time } from '../src/core/env.js';
import { tr, fmt } from '../src/core/i18n.js';
import { GameState } from '../src/autoload/game_state.js';
import { Audio } from '../src/autoload/audio.js';
import { YSDK } from '../src/autoload/ysdk.js';
import { Analytics } from '../src/autoload/analytics.js';
import { Transition } from '../src/autoload/transition.js';
import { Chapters } from '../src/scripts/chapters.js';
import { DailyChallenge } from '../src/scripts/daily_challenge.js';
import { LabLevels } from '../src/scripts/lab_levels.js';
import { Hearts } from '../src/scripts/hearts.js';
import { HeartsPanel } from '../src/scenes/ui/hearts_panel.js';
import { WinPanel } from '../src/scenes/ui/win_panel.js';
import { Game } from '../src/scenes/game/game.js';
import { ChapterCard } from '../src/scenes/game/chapter_card.js';
import { Block } from '../src/scenes/game/block.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } return !!c; };
const near = (a, b, e = 0.5) => Math.abs(a - b) <= e;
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
const sounds = [];
Audio.play = (s) => { sounds.push(s); };
Audio.play_pitched = () => {};
const scenes = [];
Transition.change_scene = (p) => { scenes.push(p); };
const runs = [];
const _run_end = Analytics.run_end.bind(Analytics);
Analytics.run_end = (reason, placed, total, extra = {}) => { if (Analytics.run_key !== '') runs.push([reason, extra]); _run_end(reason, placed, total, extra); };

// --- Сцена: уровень 1 на старте.
const game = load('res://scenes/game/game.tscn').instantiate();
root.add_child(game);
run(3 * DT);
check(game instanceof Game, 'корень game.tscn — не Game');
check(game.level === 1 && !game.finished && game.level_data.pieces.length > 0, `игра не запустила уровень 1 (уровень ${game.level})`);
check(game.chapter_card instanceof ChapterCard && game.chapter_card.get_parent() === game
  && game.chapter_card.get_index() < game.drag_layer.get_index(), 'карточка главы не под слоем перетаскивания');

// --- Шапка (сессия 25): «Пауза», заголовок, пустое место вместо «Заново»; заголовок по центру шапки.
{
  const tb = game.top_bar;
  const names = tb.get_children().map((c) => c.name);
  check(names.join(',') === 'PauseButton,Header,TopBarSpacer', `шапка: ${names}`);
  const sp = tb.get_node('TopBarSpacer');
  check(sp.custom_minimum_size.equals(game.pause_button.custom_minimum_size) && sp.mouse_filter === 2, 'место справа не как «Пауза»');
  const h = tb.get_node('Header');
  check(near(h.position.x + h.size.x / 2, tb.size.x / 2, 1.0), `заголовок не по центру шапки: ${h.position.x + h.size.x / 2} из ${tb.size.x}`);
  check(game.restart_button === undefined, 'у Game осталась restart_button');
}

// --- Места GameLayout (портрет, альбом, снова портрет).
const R2 = (r) => (r instanceof Rect2 ? r : new Rect2(r.x, r.y, r.w, r.h));
const same = (c, r) => c.position.distance_to(R2(r).position) < 0.5 && c.size.distance_to(R2(r).size) < 0.5;
function layout_matches(tag) {
  const L = game.layout;
  check(same(game.top_bar, L.top_bar) && same(game.actions_bar, L.actions) && same(game.tray, L.tray),
    `${tag}: шапка, кнопки или лоток не на местах GameLayout`);
  check(same(game.board_area, L.board), `${tag}: BoardArea ${game.board_area.position}/${game.board_area.size} не в layout.board`);
  check(same(game.remaining_label, game.remaining_rect()), `${tag}: «Осталось блоков» не на месте`);
  const fr = game.board.frame_rect_global();
  const ba = game.board_area.get_global_rect();
  check(fr.position.x >= ba.position.x - 0.5 && fr.end.x <= ba.end.x + 0.5 && fr.end.y <= ba.end.y + 0.5,
    `${tag}: рамка поля ${fr.position}/${fr.size} вылезла из BoardArea`);
}
layout_matches('портрет');
check(!game.landscape, '720×1280 — не портрет');
game.apply_layout(new Vector2(2276, 1280)); tick();
check(game.landscape, '2276×1280 — не альбом');
layout_matches('альбом 16:9');
game.apply_layout(root.size); tick();
check(!game.landscape, 'снова 720×1280 — не портрет');
layout_matches('снова портрет');

// --- Обучение на настоящей игре: уровень 1 — без подписи над полем (сессия 21), поле во всё место BoardArea.
check(game.get_node_or_null('Content/BoardArea/CoachLabel') === null && !('coach_label' in game), 'L1: подпись обучения над полем');
{
  game._layout_board();
  const y = game.board.position.y, s = game.board.scale.x;
  game.board.fit_in(game.board_area.size);
  check(Math.abs(game.board.position.y - y) < 0.5 && Math.abs(game.board.scale.x - s) < 1e-6,
    `L1: поле сдвинуто или уменьшено (y ${y} при ${game.board.position.y})`);
}
check(!game.toast.visible, 'L1: на старте обучения сообщение');

// --- Помощники: ход перетаскиванием, тупиковый ход, прохождение подсказками.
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
function solve_with_hints(lvl) {
  for (let i = 0; i < 60 && !game.finished; i++) {
    const before = game.moves.length;
    game.hints.give();
    if (!game.finished && game.moves.length === before) { run(0.5); if (game.moves.length === before) break; }
  }
  return check(game.finished && game.board.is_full(), `L${lvl}: подсказки не довели уровень до конца (ходов ${game.moves.length})`);
}
function dead_end_run(lvl) {
  const mv = find_dead_end();
  if (!mv) return false;
  const [slot, r] = mv;
  const b = game.tray.blocks[slot];
  const moves0 = game.moves.length, queue0 = game.tray.queue.length, left0 = game.hearts.left, mis0 = game.hearts.mistakes;
  drop(slot, r);
  check(game.has_mistake() && game.moves.length === moves0 && game.tray.blocks[slot] == null && game.tray.queue.length === queue0
    && b.get_parent() === game.board.blocks_root && !game.board.check_rect(r), `L${lvl}: тупиковый ход засчитан или блок не на поле`);
  const want_left = game.hearts.is_limited() ? Math.max(left0 - 1, 0) : 0;
  check(game.hearts.mistakes === mis0 + 1 && game.hearts.left === want_left,
    `L${lvl}: после ошибки сердец ${game.hearts.left} (ждали ${want_left}), ошибок ${game.hearts.mistakes}`);
  check(!game.toast.visible, `L${lvl}: после тупика сообщение словами (сессия 21 — без текста)`);
  // Через MISTAKE_WARN — трещина, через MISTAKE_RETURN — блок сам в гнезде.
  run(Game.MISTAKE_WARN + 0.05);
  check(b.cracked() > 0.0, `L${lvl}: неверный блок не треснул через MISTAKE_WARN`);
  run(Game.MISTAKE_RETURN - Game.MISTAKE_WARN + 0.05);
  check(!game.has_mistake() && game.tray.blocks[slot] === b && b.get_parent() === game.tray.slots[slot]
    && game.board.check_rect(r) && b.cracked() === 0 && game.moves.length === moves0,
    `L${lvl}: ошибочный блок не вернулся в гнездо ${slot} (трещина ${b.cracked()})`);
  // Ошибка и сразу подсказка: блок возвращается, подсказка ставит верный.
  const mv2 = find_dead_end();
  if (!check(mv2 != null, `L${lvl}: после возврата тупиковый ход пропал`)) return true;
  if (game.hearts.left <= 1 && game.hearts.is_limited()) return true;
  drop(mv2[0], mv2[1]);
  game.hints.give();
  check(!game.has_mistake() && game.moves.length === moves0 + 1 && game.can_play(),
    `L${lvl}: подсказка после ошибки не вернула блок или не поставила верный (ходов ${game.moves.length})`);
  tick();
  return true;
}

// --- Уровни: лоток, тупики, прохождение подсказками, уровень засчитан.
GameState.reset_progress();
let dead_tested = 0;
for (const lvl of [1, 4, 12, 61]) {
  GameState.level = Math.max(GameState.level, lvl);
  game.start_level(lvl);
  tick();
  const total = game.level_data.pieces.length;
  const in_tray = game.tray.blocks.filter((b) => b != null).length;
  check(in_tray === Math.min(3, total), `L${lvl}: в лотке ${in_tray} блоков`);
  check(game.remaining_label.text === fmt(tr('Осталось блоков: %d'), game.tray.remaining_count()), `L${lvl}: подпись «Осталось блоков»`);
  check(game.hearts.max_hearts === Hearts.max_for(lvl, false, false, YSDK.hearts(), YSDK.hearts_from_level(), YSDK.hearts_challenge()),
    `L${lvl}: сердец ${game.hearts.max_hearts}`);
  if (dead_tested < 3 && dead_end_run(lvl)) dead_tested += 1;
  if (!solve_with_hints(lvl)) continue;
  check(GameState.get_stars(lvl) >= 1 && GameState.get_best(lvl) > 0, `L${lvl}: уровень не засчитан`);
  check(game.hint_button.disabled && !game.hint_counter.visible, `L${lvl}: после победы подсказка включена`);
  run(Game.WIN_SHOW_AT + WinPanel.BUTTONS_DELAY + 0.5);
}
check(dead_tested > 0, 'не нашлось ни одного тупикового хода');

// --- Переигровка: общий счёт растёт только на прирост к рекорду.
{
  const lvl = 4;
  const total0 = GameState.total_score, best0 = GameState.get_best(lvl);
  game.start_level(lvl); tick();
  check(game.hud_score() === GameState.total_score, 'переигровка: счёт в HUD сразу вырос');
  if (solve_with_hints(lvl)) {
    check(GameState.total_score - total0 === GameState.get_best(lvl) - best0,
      `переигровка: счёт +${GameState.total_score - total0}, рекорд +${GameState.get_best(lvl) - best0}`);
  }
}

// --- Победа (_test_win_flow): лучи, окно, места, раскладка посреди победы, «Далее».
{
  const lvl = game.level;
  const wp = game.win_panel;
  run(0.05);
  check(!wp.visible && game.win_board_t === 0, 'победа: окно раньше WIN_SHOW_AT');
  run(game.win_at + 0.15);
  check(game.win_backdrop.visible, `L${lvl}: через 0,15 с после показа победы за полем нет лучей`);
  run(WinPanel.BUTTONS_DELAY + 0.25);
  if (check(wp.visible, `L${lvl}: окно победы не показалось`)) {
    check(!wp.next_button.disabled, '«Далее» не включилась');
    check(game.win_board_t === 1 && game.win_panels_t === 1, `победа: t поля ${game.win_board_t}, панелей ${game.win_panels_t}`);
    check(same(game.board_area, game.layout.win_board), 'победа: BoardArea не в layout.win_board');
    check(game.top_bar.modulate.a < 0.01 && game.tray.modulate.a < 0.01 && game.actions_bar.modulate.a < 0.01, 'победа: панели не погасли');
    check(near(game.top_bar.position.y, game.layout.top_bar.y - Game.WIN_SLIDE_TOP)
      && near(game.tray.position.y, game.layout.tray.y + Game.WIN_SLIDE_BOTTOM), 'победа: панели не уехали за край');
    check(game.background.is_win(), 'победа: свет фона не победный');
    game.apply_layout(new Vector2(2276, 1280)); run(2 * DT);
    check(game.landscape && same(game.board_area, game.layout.win_board)
      && near(game.tray.position.x, game.layout.tray.x + Game.WIN_SLIDE_SIDE), 'победа, альбом: места не те');
    game.apply_layout(root.size); run(2 * DT);
    check(!game.landscape && same(game.board_area, game.layout.win_board), 'победа, снова портрет: места не те');
    const next_level = GameState.level;
    wp.next_button.pressed.emit();
    check(wp.next_button.disabled && wp.visible && game._next_pending, '«Далее»: окно не ждёт рекламу');
    const s = game.session;
    game._on_restart_pressed();
    game._on_home_pressed();
    check(game.session === s && scenes.length === 0, '«Заново»/«Домой» сработали во время ожидания рекламы');
    run(2 * DT);
    check(game.level === next_level && !wp.visible, `«Далее» не открыл уровень ${next_level} (сейчас ${game.level})`);
    check(!game.win_backdrop.visible && game.win_board_t === 0 && !game.background.is_win(), 'новый уровень: победа не погасла');
    run(Game.WIN_RETURN_TIME + 0.15);
    check(game.win_panels_t === 0 && game.top_bar.modulate.a > 0.99 && game.tray.modulate.a > 0.99, 'новый уровень: панели не вернулись');
    layout_matches('после победы');
  }
}

// --- Сердца кончились (_test_hearts_out): окно, «Продолжить» бесплатно, звёзд 1, без межстраничной на «Далее».
{
  const lvl = 12;
  game.start_level(lvl); tick();
  if (check(game.hearts.is_limited(), `L${lvl}: без сердец`)) {
    let guard = 0;
    while (!game.hearts.is_out() && guard++ < 10) {
      const mv = find_dead_end();
      if (!mv) break;
      drop(mv[0], mv[1]);
      game.flush_mistake();
    }
    if (check(game.hearts.is_out(), `L${lvl}: сердца не кончились`)) {
      check(!game.can_play() && game.hint_button.disabled, 'сердца кончились: можно ходить или подсказка включена');
      check(game.hearts_panel.visible && game.hearts_panel.offer === HeartsPanel.Offer.FREE,
        `окно сердец: видно ${game.hearts_panel.visible}, предложение ${game.hearts_panel.offer}`);
      game._on_pause_pressed();
      check(!game.paused, 'пауза открылась поверх окна сердец');
      game._on_hearts_continue();
      check(game.hearts.left === 1 && !game.hearts_panel.visible && game.can_play(), 'бесплатное «Продолжить» не вернуло сердце');
      check(!game.wants_interstitial(), 'после возрождения на «Далее» будет межстраничная');
      run(0.3);
      if (solve_with_hints(lvl)) check(GameState.get_stars(lvl) === 1, `после возрождения звёзд ${GameState.get_stars(lvl)} (ждали 1)`);
    }
    game.start_level(lvl); tick();
    check(game.hearts.left === game.hearts.max_hearts && !game.hearts_panel.visible && game.wants_interstitial(), '«Заново»: сердца не полные');
  }
}

// --- Пауза (_test_pause): Esc — пауза; сердца кончились под паузой — окно после неё.
{
  const esc = new InputEventKey(); esc.keycode = KEY_ESCAPE; esc.physical_keycode = KEY_ESCAPE; esc.pressed = true;
  game._unhandled_input(esc);
  check(game.paused && game.pause_panel.visible, 'Esc не открыл паузу');
  game.pause_panel.closed.emit();
  check(!game.paused, 'пауза не закрылась');
  game.open_pause();
  game.hearts.left = 0;
  game.flush_mistake(); // нет ошибки — ничего
  game._on_hearts_out();
  check(!game.hearts_panel.visible, 'окно сердец открылось под паузой');
  game.pause_panel.closed.emit();
  check(game.hearts_panel.visible, 'после паузы окно сердец не открылось');
  game.start_level(game.level); tick();
}

// --- Ход игрока: «+очки», «Осталось блоков», счёт в HUD (обычный ход перетаскиванием).
{
  game.start_level(4); tick();
  const n0 = game.tray.remaining_count();
  let moved = false;
  for (let i = 0; i < game.tray.blocks.length && !moved; i++) {
    const b = game.tray.blocks[i];
    if (!b) continue;
    for (let y = 0; y + b.cells.y <= game.board.rows && !moved; y++) for (let x = 0; x + b.cells.x <= game.board.cols && !moved; x++) {
      const r = { x, y, w: b.cells.x, h: b.cells.y };
      if (game.board.check_rect(r) && !game.leads_to_dead_end(r, b.cells)) { drop(i, r); moved = true; }
    }
  }
  if (check(moved, 'L4: не нашлось верного хода')) {
    check(game.moves.length === 1 && game.level_score > 0 && game.tray.remaining_count() === n0 - 1 && !game.has_mistake(),
      `ход: ходов ${game.moves.length}, очков ${game.level_score}, осталось ${game.tray.remaining_count()} из ${n0}`);
    check(game.hud_score() === GameState.total_score + Math.max(0, game.level_score - GameState.get_best(4)), 'ход: счёт в HUD');
    game.undo_last();
    check(game.moves.length === 0 && game.level_score === 0 && game.tray.remaining_count() === n0, 'undo_last не снял ход');
  }
}

// --- Карточка главы (19.5d): начало главы 2, ещё не пройденное, — один раз за сцену; касание убирает.
{
  let first2 = 0;
  for (let n = 2; n < 400; n++) if (Chapters.is_start(n)) { first2 = n; break; }
  if (check(first2 > 0, 'нет начала главы 2')) {
    GameState.level = first2;
    game._card_level = 0;
    game.start_level(first2); tick();
    check(game.chapter_card.visible, `L${first2}: карточка главы не показалась`);
    run(ChapterCard.IN_DELAY + 0.4);
    const press = new InputEventMouseButton(); press.button_index = MOUSE_BUTTON_LEFT; press.pressed = true;
    game._input(press);
    check(!game.chapter_card.is_shown(), 'касание не убрало карточку главы');
    game.start_level(first2); tick();
    check(!game.chapter_card.visible, 'карточка главы второй раз за сцену');
  }
}

// --- Задача дня (_test_daily_game): шапка «ЗАДАЧА ДНЯ», победа — complete_daily, «Далее» — в меню.
{
  game.start_level(DailyChallenge.current_level(), true); tick();
  check(game.daily_mode && game.daily_date_key === DailyChallenge.current_date_key() && game.hearts.is_limited(), 'задача дня: режим, дата или сердца');
  if (solve_with_hints('D')) {
    check(GameState.daily_is_completed(game.daily_date_key), 'задача дня не засчитана');
    run(Game.WIN_SHOW_AT + WinPanel.BUTTONS_DELAY + 0.5);
    game.win_panel.next_pressed.emit();
    check(scenes[scenes.length - 1] === Game.MENU_SCENE, 'задача дня: «Далее» не в меню');
  }
}

// --- «Лаборатория» (_test_lab_game): без сердец, номер в шапке, «Далее» — следующий уровень механики.
{
  const m = LabLevels.mechanics()[0];
  game.start_lab(m, 1); tick();
  check(game.level === Game.LAB_LEVEL && game.lab_mechanic === m && game.lab_index === 1 && !game.hearts.is_limited(), '«Лаборатория»: запуск');
  if (solve_with_hints('Lab')) {
    run(Game.WIN_SHOW_AT + WinPanel.BUTTONS_DELAY + 0.5);
    game.win_panel.next_pressed.emit();
    const nx = LabLevels.next_after(m, 1);
    check(nx ? game.lab_index === nx.index && game.lab_mechanic === nx.mechanic : scenes[scenes.length - 1] === LabLevels.SCENE,
      '«Лаборатория»: «Далее» не на следующий уровень');
  }
  game._on_home_pressed();
  check(scenes[scenes.length - 1] === LabLevels.SCENE, '«Лаборатория»: «В меню» не на её экран');
}

// --- Попытка уровня (сессия 25, поле — сессия 49): ошибка, подсказка и каждый ход запоминаются; выход и возврат, новая
// сцена, перезагрузка — сердца, подсказки и поле (блоки на местах, лоток, очки, серия) как были, без звука и полёта;
// сердца кончились при непустом поле и ушёл — на возврате то же поле и снова окно сердец; «Заново» в окне: поле с нуля,
// сердца полные, ошибки и подсказки остаются, звёзд 1; сердца кончились при пустом поле — возврат с полными сердцами;
// подпись уровня другая или ход битый — поле с нуля, сердца и подсказки остаются; с восстановленного поля уровень
// проходится, победа стирает попытку, «Переиграть» — с нуля. Задача дня — по ключу даты.
const dims_key = (b) => (b == null ? '-' : `${Math.min(b.cells.x, b.cells.y)}x${Math.max(b.cells.x, b.cells.y)}`);
const field_snap = (g) => ({
  moves: JSON.stringify(g.moves.map((m) => [m.slot, m.rect.x, m.rect.y, m.rect.w, m.rect.h])),
  score: g.level_score, streak: g.line_streak, tray: g.tray.blocks.map(dims_key).join(','),
  queue: JSON.stringify(g.tray.queue.map((q) => [q.x, q.y])),
});
function same_field(tag, g, snap) {
  const now = field_snap(g);
  const on_board = g.moves.every((m) => g.board.holds(m.block, m.rect) && m.block.get_parent() === g.board.blocks_root
    && m.block.position.distance_to(new Vector2(m.rect.x * Block.CELL, m.rect.y * Block.CELL)) < 0.01
    && Math.abs(m.block.scale.x - 1) < 1e-6 && m.block.cells.x === m.rect.w && m.block.number_cell.x >= 0);
  const in_tray = g.tray.blocks.every((b, i) => b == null || b.get_parent() === g.tray.slots[i]);
  return check(now.moves === snap.moves && now.score === snap.score && now.streak === snap.streak && now.tray === snap.tray
    && now.queue === snap.queue && on_board && in_tray,
    `${tag}: поле ${now.moves} (было ${snap.moves}), очки ${now.score}/${snap.score}, лоток ${now.tray}/${snap.tray}, на поле ${on_board}`);
}
const own_move = (g = game) => {
  const m = g.tray.find_move(g.level_data.solution, g.board);
  if (m.slot === undefined) return false;
  drop(m.slot, m.rect); tick();
  return true;
};
const scene_at = (lvl) => {
  const g = load('res://scenes/game/game.tscn').instantiate();
  GameState.requested_level = lvl;
  root.add_child(g); run(3 * DT);
  return g;
};
{
  const lvl = 12, key = `l:${lvl}`;
  GameState.clear_attempt(key);
  game.start_level(lvl); tick();
  const max = game.hearts.max_hearts;
  const mv = find_dead_end();
  if (check(mv && game.hearts.is_limited() && max >= 2, `L${lvl}: нет сердец или тупика`)) {
    drop(mv[0], mv[1]); game.flush_mistake();
    game.hints.give(); run(0.5);
    check(own_move(), `L${lvl}: нет своего хода`);
    const placed = game.moves.length;
    const rec = GameState.attempt_of(key);
    check(rec && rec.left === max - 1 && rec.mistakes === 1 && rec.hints === 1 && placed >= 2 && rec.moves.length === placed
      && rec.sig === game.level_sig() && rec.sig !== '', `попытка: ${JSON.stringify(rec)}`);
    const snap = field_snap(game);
    check(snap.score > 0, 'очки уровня не набраны');
    const same_run = (tag, g = game) => check(g.level === lvl && g.hearts.left === max - 1
      && g.hearts.mistakes === 1 && g.hints.used === 1 && !g.hint_counter.visible && g.can_play() && !g.hearts_panel.visible,
      `${tag}: сердец ${g.hearts.left}/${max}, ошибок ${g.hearts.mistakes}, подсказок ${g.hints.used}`) && same_field(tag, g, snap);
    GameState.clear_attempt('l:4'); // уровень 4 трогали тесты выше — его поле тоже хранится
    game.start_level(4); tick();
    check(game.moves.length === 0, 'другой уровень: поле не с нуля');
    const s0 = sounds.length;
    game.start_level(lvl); tick();
    same_run('другой уровень и назад');
    run(1.0);
    check(!sounds.slice(s0).includes(Audio.PLACE), 'восстановление поля со звуком постановки');
    same_run('другой уровень и назад, через секунду');
    GameState.attempts = new Map(); GameState.load_attempts();
    game.start_level(lvl); tick();
    same_run('перезагрузка');
    // Выход в меню и возврат — новая сцена игры.
    const g2 = scene_at(lvl);
    same_run('новая сцена', g2);
    g2.queue_free(); run(2 * DT);
    // Сердца кончились при непустом поле: ушёл — на возврате то же поле и окно сердец; «Заново» в окне — поле с нуля.
    const burn = () => {
      let guard = 0;
      while (!game.hearts.is_out() && guard++ < 12) {
        const d = find_dead_end();
        if (!d) break;
        drop(d[0], d[1]); game.flush_mistake();
      }
      return game.hearts.is_out();
    };
    if (check(burn() && game.hearts_panel.visible && game.moves.length === placed, 'сердца не кончились или окна нет')) {
      const mis = game.hearts.mistakes;
      const out = GameState.attempt_of(key);
      check(out.left === 0 && out.moves.length === placed, `сердца кончились: попытка ${JSON.stringify(out)}`);
      game._on_home_pressed();
      game.start_level(4); tick();
      game.start_level(lvl); tick();
      check(game.hearts.is_out() && game.hearts_panel.visible && !game.can_play() && game.hearts.mistakes === mis,
        `возврат после «Сердца закончились»: сердец ${game.hearts.left}/${max}, окно ${game.hearts_panel.visible}`);
      same_field('возврат после «Сердца закончились»', game, snap);
      const g3 = scene_at(lvl);
      check(g3.hearts.is_out() && g3.hearts_panel.visible && !g3.can_play(), 'новая сцена после «Сердца закончились»: нет окна сердец');
      same_field('новая сцена после «Сердца закончились»', g3, snap);
      g3.queue_free(); run(2 * DT);
      game.hearts_panel.restart_pressed.emit(); tick();
      check(!game.hearts_panel.visible && game.hearts.left === max && game.hearts.mistakes === mis && game.hints.used === 1
        && game.hearts.revives === 0 && game.moves.length === 0 && game.can_play() && game.hearts.stars(game.hints.used) === 1
        && game.tray.remaining_count() === game.level_data.pieces.length && game.level_score === 0,
        `«Заново» в окне: сердец ${game.hearts.left}/${max}, ошибок ${game.hearts.mistakes} (было ${mis}), подсказок ${game.hints.used}, ходов ${game.moves.length}`);
      const after = GameState.attempt_of(key);
      check(after.left === max && after.moves.length === 0, `«Заново» в окне: попытка ${JSON.stringify(after)}`);
    }
    // Сердца кончились при пустом поле и «В меню»: на возврате — полные сердца, ошибки остаются.
    if (check(game.moves.length === 0 && burn(), 'второй раз сердца не кончились')) {
      const mis = game.hearts.mistakes;
      game._on_home_pressed();
      game.start_level(lvl); tick();
      check(game.hearts.left === max && game.hearts.mistakes === mis && !game.hearts_panel.visible && game.can_play()
        && game.moves.length === 0, `возврат после «Сердца закончились»: сердец ${game.hearts.left}/${max}, ошибок ${game.hearts.mistakes}`);
    }
    // Подпись уровня другая (игра обновилась, уровень собран иначе) или ход битый — поле с нуля, сердца и подсказки те же.
    if (check(own_move() && game.moves.length === 1 && GameState.attempt_of(key).moves.length === 1, 'свой ход не записан в попытку')) {
      const base = GameState.attempt_of(key);
      const left = game.hearts.left, hints = game.hints.used, mis = game.hearts.mistakes;
      const m0 = base.moves[0];
      const cases = [['подпись другая', { sig: 'v1:00000000' }], ['ход за край', { moves: [[m0[0], 0, 0, 30, 1]] }],
        ['ход на занятое', { moves: [m0, m0] }], ['поле полное', { moves: game.level_data.solution.map((r) => [0, r.x, r.y, r.w, r.h]) }]];
      for (const [tag, patch] of cases) {
        GameState.save_attempt(key, { ...base, ...patch });
        game.start_level(4); tick();
        game.start_level(lvl); tick();
        check(game.moves.length === 0 && game.level_score === 0 && game.level_data.solution.every((r) => game.board.is_free(r))
          && game.tray.remaining_count() === game.level_data.pieces.length && game.hearts.left === left
          && game.hearts.mistakes === mis && game.hints.used === hints && game.can_play() && !game.finished,
          `${tag}: ходов ${game.moves.length}, сердец ${game.hearts.left}/${left}, подсказок ${game.hints.used}/${hints}`);
        check(GameState.attempt_of(key).moves.length === 0, `${tag}: битое поле осталось в записи`);
      }
    }
    // С восстановленного поля уровень проходится до конца.
    check(own_move() && own_move(), 'свои ходы перед выходом');
    const snap2 = field_snap(game);
    game.start_level(4); tick();
    game.start_level(lvl); tick();
    same_field('перед прохождением', game, snap2);
    if (solve_with_hints(lvl)) {
      check(GameState.attempt_of(key) === null, 'победа не стёрла попытку');
      check(game.hearts.stars(game.hints.used) === 1, `звёзд за уровень ${game.hearts.stars(game.hints.used)} (ждали 1)`);
      run(Game.WIN_SHOW_AT + WinPanel.BUTTONS_DELAY + 0.5);
      game.win_panel.replay_pressed.emit(); tick();
      check(!game.finished && game.hearts.left === max && game.hearts.mistakes === 0 && game.hints.used === 0 && game.hint_counter.visible,
        `«Переиграть»: сердец ${game.hearts.left}/${max}, ошибок ${game.hearts.mistakes}, подсказок ${game.hints.used}`);
    }
  }
  // Задача дня: ключ d:<дата>.
  game.start_level(DailyChallenge.current_level(), true); tick();
  const dkey = `d:${game.daily_date_key}`;
  GameState.clear_attempt(dkey);
  game.start_level(DailyChallenge.current_level(), true); tick();
  const dmv = find_dead_end();
  if (check(dmv, 'задача дня: нет тупика')) {
    drop(dmv[0], dmv[1]); game.flush_mistake();
    check(own_move(), 'задача дня: нет своего хода');
    const left = game.hearts.left, dsnap = field_snap(game);
    game.start_level(4); tick();
    game.start_level(DailyChallenge.current_level(), true); tick();
    check(GameState.attempt_of(dkey) && game.hearts.left === left && game.hearts.mistakes === 1, `задача дня: сердец ${game.hearts.left} (ждали ${left})`);
    same_field('задача дня', game, dsnap);
  }
  GameState.clear_attempt(dkey);
  // «Лаборатория» попыток не хранит.
  const n0 = GameState.attempts.size;
  game.start_lab(LabLevels.mechanics()[0], 1); tick();
  game.hints.give(); tick();
  check(game.attempt_key() === '' && GameState.attempts.size === n0, '«Лаборатория»: попытка записана');
}

// --- Метрика: «Заново» в окне сердец — run_end restart с сердцами.
{
  Analytics.run_key = '';
  game.start_level(12); tick();
  runs.length = 0;
  game._on_restart_pressed();
  check(runs.length >= 1 && runs[0][0] === 'restart' && /^\d+\/\d+$/.test(runs[0][1].hearts || ''), `«Заново»: итог попытки ${JSON.stringify(runs[0])}`);
}

// --- 22.4 (сессия 59): победа на 10-м уровне — второй, золотой залп конфетти (crown), на 11-м — нет.
{
  const seen = [];
  const orig = game.win_backdrop.play;
  game.win_backdrop.play = function (c, s, crown = false) { seen.push(crown); return orig.call(this, c, s, crown); };
  for (const lvl of [10, 11]) {
    game.start_level(lvl); tick();
    if (solve_with_hints(lvl)) run(game.win_at + 0.2);
  }
  game.win_backdrop.play = orig;
  check(seen.join(',') === 'true,false', `корона на победе: ${seen.join(',')}`);
}

game.queue_free();
run(2 * DT);
console.log(`game: ok ${ok}, bad ${bad}`);
process.exit(bad ? 1 : 0);
