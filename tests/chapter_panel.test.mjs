// Сессия 62 (22.3): окно «ГЛАВА N ПРОЙДЕНА!» (scenes/ui/chapter_panel.js) в настоящей сцене game.tscn. Ожидания:
// победа на последнем уровне главы (новом) — +3 подсказки в запас сразу (GameState.complete_level), окно победы как
// обычно; его «ДАЛЕЕ» — окно победы прячется, поверх уровня окно главы (заголовок с номером, медальон в цвете главы,
// название, «+3 ПОДСКАЗКИ», «В запасе: N»), цель Метрики chapter_done { 1: reward }; уровень ещё тот же, межстраничной
// нет. «ДАЛЕЕ» окна главы (щелчок мышью через Viewport.push_input) — кнопка гаснет, межстраничная, следующий уровень,
// окно убрано. Enter — тоже «ДАЛЕЕ». Награда уже была (прогресс сброшен) — окно без плашки, chapter_done: again.
// «Переиграть» в окне победы — окна главы нет, оно ждёт следующего «ДАЛЕЕ». Переигровка давно пройденного последнего
// уровня — окна нет. Пропуск последнего уровня главы за рекламу — окно сразу над полем, «ДАЛЕЕ» — следующий уровень без
// межстраничной. Не последний уровень главы и задача дня — окна нет. Язык — заголовок и плашка переведены.
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB } from '../src/gd/control.js';
import { Vector2 } from '../src/gd/math.js';
import { InputEventKey, InputEventMouseButton, MOUSE_BUTTON_LEFT, KEY_ENTER, Viewport } from '../src/gd/input.js';
import { Time } from '../src/core/env.js';
import { tr, fmt } from '../src/core/i18n.js';
import { GameState } from '../src/autoload/game_state.js';
import { Audio } from '../src/autoload/audio.js';
import { YSDK } from '../src/autoload/ysdk.js';
import { Analytics } from '../src/autoload/analytics.js';
import { Transition } from '../src/autoload/transition.js';
import { Chapters } from '../src/scripts/chapters.js';
import { DailyChallenge } from '../src/scripts/daily_challenge.js';
import { MedalState } from '../src/scripts/chapter_medal.js';
import { WinPanel } from '../src/scenes/ui/win_panel.js';
import { ChapterPanel } from '../src/scenes/ui/chapter_panel.js';
import { Game } from '../src/scenes/game/game.js';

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
GameState.learn(0x7fffffff);
GameState.set_language('ru'); // тексты окна — по-русски (язык системы в node — английский)
Audio.play = () => {};
Audio.play_pitched = () => {};
Transition.change_scene = () => {};
// Межстраничная: в журнал, ответ сразу (как вне Яндекса).
let inter = 0;
YSDK.show_interstitial = (cb) => { inter++; cb(); };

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
const key = (code) => {
  for (const down of [true, false]) {
    const e = new InputEventKey(); e.keycode = code; e.physical_keycode = code; e.pressed = down; Viewport.push_input(e);
  }
  run(3 * DT);
};
const goals = () => Analytics.journal.filter((e) => e.goal === 'chapter_done').map((e) => e.params.chapter_done);

const game = load('res://scenes/game/game.tscn').instantiate();
root.add_child(game);
run(3 * DT);
const cp = game.chapter_panel;
check(cp instanceof ChapterPanel && cp.get_parent() === game && !cp.visible, 'окна главы нет в игре или оно видно на старте');
check(cp.get_index() < game.shop_panel.get_index() && cp.get_index() > game.win_panel.get_index(),
  'окно главы не между окном победы и магазином');

function solve(lvl) {
  for (let i = 0; i < 150 && !game.finished; i++) {
    const before = game.moves.length;
    game.hints.give();
    if (!game.finished && game.moves.length === before) { run(0.5); if (game.moves.length === before) break; }
  }
  return check(game.finished && game.board.is_full(), `L${lvl}: подсказки не довели уровень до конца`);
}
// Уровень lvl (игрок на frontier): пройти и дождаться кнопок окна победы.
function win(lvl, frontier = lvl) {
  GameState.level = frontier;
  game.start_level(lvl);
  run(3 * DT);
  if (!solve(lvl)) return false;
  run(Game.WIN_SHOW_AT + WinPanel.BUTTONS_DELAY + 0.6);
  return check(game.win_panel.visible && !game.win_panel.next_button.disabled, `L${lvl}: окно победы без «ДАЛЕЕ»`);
}

// --- 1. Последний уровень главы 1 (60), впервые: награда, окно после «ДАЛЕЕ» окна победы.
{
  const last = Chapters.FIRST[1] - 1;
  check(last === 60, `последний уровень главы 1 — ${last}`);
  const stock0 = GameState.stock_left('hints');
  check(!GameState.chapter_rewarded(1), 'награда главы 1 до прохождения');
  if (win(last)) {
    check(GameState.chapter_rewarded(1) && GameState.stock_left('hints') === stock0 + GameState.CHAPTER_HINTS,
      `победа: в запасе ${GameState.stock_left('hints')} (было ${stock0}), награда ${GameState.chapter_rewarded(1)}`);
    check(J(game._chapter_pending) === J({ chapter: 1, level: 60, reward: 3 }), `ждёт окно главы: ${J(game._chapter_pending)}`);
    check(!cp.visible && goals().length === 0, 'окно главы раньше «ДАЛЕЕ»');
    inter = 0;
    game.win_panel.next_button.pressed.emit();
    run(3 * DT);
    check(cp.visible && !game.win_panel.visible && game.level === 60 && inter === 0 && game._next_pending,
      `«ДАЛЕЕ»: окно главы ${cp.visible}, победы ${game.win_panel.visible}, уровень ${game.level}, межстраничных ${inter}`);
    check(cp.title_label.text === 'ГЛАВА 1 ПРОЙДЕНА!', `заголовок «${cp.title_label.text}»`);
    check(cp.name_label.text === tr(Chapters.name_of(60)), `название «${cp.name_label.text}»`);
    check(cp.medal.state === MedalState.DONE && cp.medal.chapter === 1, `медальон: глава ${cp.medal.chapter}, вид ${cp.medal.state}`);
    check(cp.reward_box.visible && cp.reward_label.text === '+3 ПОДСКАЗКИ', `плашка: ${cp.reward_box.visible} «${cp.reward_label.text}»`);
    check(cp.stock_label.visible && cp.stock_label.text === fmt(tr('В запасе: %d'), GameState.stock_left('hints')),
      `запас: «${cp.stock_label.text}»`);
    check(J(goals()) === J([{ 1: 'reward' }]), `Метрика chapter_done: ${J(goals())}`);
    // Пока открыто окно: пауза и «Переиграть» не действуют.
    const s = game.session;
    game._on_pause_pressed(); game._on_replay_pressed();
    check(!game.paused && game.session === s, 'при окне главы сработали пауза или «Переиграть»');
    run(0.4);
    check(cp.confetti.is_active(), 'нет конфетти');
    click(cp.next_button);
    check(inter === 1, `«ДАЛЕЕ» окна главы: межстраничных ${inter}`);
    run(3 * DT);
    check(game.level === 61 && !cp.visible && !game._next_pending && game._chapter_pending === null,
      `после «ДАЛЕЕ»: уровень ${game.level}, окно ${cp.visible}`);
    check(J(goals()) === J([{ 1: 'reward' }]), 'цель chapter_done повторилась');
  }
}

// --- 2. Не последний уровень главы — окна нет.
if (win(61)) {
  check(game._chapter_pending === null, 'L61: ждёт окно главы');
  game.win_panel.next_button.pressed.emit();
  run(3 * DT);
  check(!cp.visible && game.level === 62, `L61: окно главы ${cp.visible}, уровень ${game.level}`);
}

// --- 3. Переигровка давно пройденного последнего уровня главы — окна нет.
if (win(60, 80)) {
  check(game._chapter_pending === null, 'L60 при уровне 80: ждёт окно главы');
  game.win_panel.next_button.pressed.emit();
  run(3 * DT);
  check(!cp.visible && game.level === 80, `L60 при уровне 80: окно ${cp.visible}, уровень ${game.level}`);
}

// --- 4. Прогресс сброшен, глава 1 снова пройдена: окно без плашки (награда была), chapter_done: again;
// «Переиграть» в окне победы — окно ждёт следующего «ДАЛЕЕ»; Enter — «ДАЛЕЕ» окна главы.
{
  GameState.reset_progress();
  check(GameState.chapter_rewarded(1), 'сброс прогресса снял награду главы');
  const stock0 = GameState.stock_left('hints');
  if (win(60)) {
    check(GameState.stock_left('hints') === stock0 && J(game._chapter_pending) === J({ chapter: 1, level: 60, reward: 0 }),
      `повторно: запас ${GameState.stock_left('hints')} (было ${stock0}), ждёт ${J(game._chapter_pending)}`);
    game.win_panel.replay_button.pressed.emit();
    run(3 * DT);
    check(!cp.visible && game.level === 60 && !game.finished && game._chapter_pending !== null,
      `«Переиграть»: окно ${cp.visible}, уровень ${game.level}, ждёт ${J(game._chapter_pending)}`);
    if (solve(60)) {
      run(Game.WIN_SHOW_AT + WinPanel.BUTTONS_DELAY + 0.6);
      game.win_panel.next_button.pressed.emit();
      run(3 * DT);
      check(cp.visible && !cp.reward_box.visible && !cp.stock_label.visible, `после переигровки: окно ${cp.visible}, плашка ${cp.reward_box.visible}`);
      check(J(goals().slice(-1)) === J([{ 1: 'again' }]), `Метрика: ${J(goals())}`);
      inter = 0;
      key(KEY_ENTER);
      run(3 * DT);
      check(inter === 1 && game.level === 61 && !cp.visible, `Enter: межстраничных ${inter}, уровень ${game.level}`);
    }
  }
}

// --- 5. Пропуск последнего уровня главы 2 (100) за рекламу: окно сразу, «ДАЛЕЕ» — следующий уровень без межстраничной.
{
  GameState.level = 100;
  game.start_level(100);
  run(3 * DT);
  const stock0 = GameState.stock_left('hints');
  game._on_hearts_out();
  run(3 * DT);
  inter = 0;
  check(game.skip_level(), 'L100: пропуск не прошёл');
  run(3 * DT);
  check(cp.visible && game.level === 100 && GameState.level === 101 && !game.hearts_panel.visible,
    `пропуск: окно ${cp.visible}, уровень ${game.level}/${GameState.level}, окно сердец ${game.hearts_panel.visible}`);
  check(cp.title_label.text === 'ГЛАВА 2 ПРОЙДЕНА!' && cp.reward_box.visible
    && GameState.stock_left('hints') === stock0 + 3, `пропуск: «${cp.title_label.text}», запас ${GameState.stock_left('hints')}`);
  click(cp.next_button);
  run(3 * DT);
  check(game.level === 101 && !cp.visible && inter === 0, `пропуск, «ДАЛЕЕ»: уровень ${game.level}, межстраничных ${inter}`);
}

// --- 6. Задача дня — окна нет (и уровень игрока не меняется).
{
  game.start_level(DailyChallenge.current_level(), true);
  run(3 * DT);
  if (solve('D')) {
    check(game._chapter_pending === null, 'задача дня: ждёт окно главы');
  }
}

// --- 7. Язык: заголовок и плашка переведены, название главы — тоже.
{
  GameState.set_language('de');
  cp.open(3, 150, 3);
  run(3 * DT);
  check(cp.title_label.text === 'KAPITEL 3 GESCHAFFT!' && cp.reward_label.text === '+3 TIPPS',
    `de: «${cp.title_label.text}» «${cp.reward_label.text}»`);
  check(cp.name_label.text === tr(Chapters.name_of(150)) && cp.name_label.text !== Chapters.name_of(150), `de: название «${cp.name_label.text}»`);
  GameState.set_language('ru');
  run(DT);
  check(cp.title_label.text === 'ГЛАВА 3 ПРОЙДЕНА!', `ru снова: «${cp.title_label.text}»`);
  cp.close();
}

console.log(`chapter_panel: ok ${ok}, bad ${bad}`);
if (bad) process.exitCode = 1;
