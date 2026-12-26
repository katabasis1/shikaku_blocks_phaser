// TutorialCoach (scenes/game/tutorial_coach.gd) с TutorialHand, подписью CoachLabel, Toast, полем и лотком из
// настоящей сцены игры (game.tscn; игра здесь заглушка с полями и методами Game, которые
// зовёт тренер; DragController — заглушка с его сигналами). Ожидания — selftest._test_tutorial (навык, отсчёты,
// урок уровня 3 — пара чисел, подпись до GUARD_LEVELS), _test_hearts_lesson (текст, задержка, greet), причины
// rect_issue, уровень 2 (рука с «нажатием» — блок, который встанет только повёрнутым), on_layout_changed, HINT.
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB, Control, PRESET_TOP_LEFT } from '../src/gd/control.js';
import { InputEventMouseButton, InputEventMouseMotion, InputEventKey } from '../src/gd/input.js';
import { Vector2 } from '../src/gd/math.js';
import { Signal } from '../src/core/signal.js';
import { tr, fmt, TranslationServer } from '../src/core/i18n.js';
import { GameState } from '../src/autoload/game_state.js';
import { GameLayout } from '../src/scripts/game_layout.js';
import { LevelPack } from '../src/scripts/level_pack.js';
import { ShikakuSolver } from '../src/scripts/shikaku_solver.js';
import { Tutorial } from '../src/scripts/tutorial.js';
import { LabLevels } from '../src/scripts/lab_levels.js';
import { Fx } from '../src/scripts/fx.js';
import { TutorialCoach } from '../src/scenes/game/tutorial_coach.js';
import { TutorialHand } from '../src/scenes/ui/tutorial_hand.js';
import { register_script as __reg } from '../src/gd/scene.js';
import { Control as __Control } from '../src/gd/control.js';
// game.gd уже перенесён (Game, tests/game.test.mjs), а здесь компоненты проверяются отдельно: корень game.tscn —
// пустой Control без скрипта игры, её место занимает заглушка ниже.
__reg('res://scenes/game/game.gd', class GameStub extends __Control { static _gd_class = 'Control'; });

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } return !!c; };
const near = (a, b, e = 1e-3) => Math.abs(a - b) <= e;
const root = new Window(); SceneTree.root = root; root._inside = true;
ThemeDB.project = load('res://theme/main_theme.tres');
const DT = 1 / 60;
const tick = (dt = DT) => SceneTree.frame(dt);
GameState.init();
GameState.reduce_motion = false;

const scene = load('res://scenes/game/game.tscn').instantiate();
root.add_child(scene);
tick();
const $ = (p) => scene.get_node(p);
const board_area = $('Content/BoardArea'), board = $('Content/BoardArea/Board'), tray = $('Content/Tray');
const coach = $('TutorialCoach'), hand = scene.get_node('%TutorialHand'), label = scene.get_node('%CoachLabel');
const toast = scene.get_node('%Toast'), hint_button = $('Content/ActionsBar/HintButton');
check(coach instanceof TutorialCoach && hand instanceof TutorialHand, 'скрипты тренера и руки подключены');
const L = GameLayout.compute(root.size, false);
const place = (c, r) => { c.set_anchors_preset(PRESET_TOP_LEFT); c.position = new Vector2(r.x, r.y); c.size = new Vector2(r.w, r.h); };
place(board_area, L.board);
tray.arrange(L.vertical, new Vector2(L.slot.x, L.slot.y), L.separation, L.tray_scale, L.shelf_pad);
place(tray, L.tray);
toast.place(L.toast);
tick();

// 13.4: рука — hand.png, кончик пальца (36, 2) из 120×120 в начале координат руки.
const hr = hand.hand;
check(hr && hr.texture && String(hr.texture.resource_path).endsWith('hand.png') && hr.position.is_equal_approx(new Vector2(-36, -2))
  && hr.size.is_equal_approx(new Vector2(120, 120)) && hr.pivot_offset.is_equal_approx(new Vector2(36, 2)),
  `рука обучения: место ${hr && hr.position}, размер ${hr && hr.size}`);

// --- Заглушка Game.
const drag = { pressed: new Signal(), returned: new Signal(), hover_changed: new Signal(), rotated: new Signal(),
  busy: false, dragging: false, is_busy: () => drag.busy, is_dragging: () => drag.dragging };
let greets = 0;
const G = {
  level: 1, level_data: null, finished: false, paused: false, mistake: false, moves: [],
  tutorial_hand: hand, coach_label: label, toast, board, tray, drag, hint_button,
  hints: { ad_pending: false },
  hearts: { limited: false, max_hearts: 3, out: false, is_limited: () => G.hearts.limited, is_out: () => G.hearts.out },
  hearts_bar: { greet: () => { greets += 1; } },
  can_play() { return !G.finished; },
  has_mistake() { return G.mistake; },
  solve(placed, pieces) { return ShikakuSolver.run_level(G.level_data, placed, pieces); },
  placed_rects() { return G.moves.map((m) => m.rect); },
  remaining_pieces() { return tray.remaining_cells(); },
  start_level(n, hearts = false) {
    G.level = n; G.level_data = LevelPack.get_level(n); G.finished = false; G.mistake = false; G.moves = [];
    G.hearts.limited = hearts; G.hearts.out = false;
    board.setup(G.level_data);
    board.fit_in(board_area.size);
    tray.setup(G.level_data.pieces);
    coach.restart(n);
  },
};
coach.setup(G);
const settle = () => { for (let i = 0; i < 90; i++) tick(); }; // вылет блоков в гнёзда
const run = (sec) => { const n = Math.ceil(sec / DT); for (let i = 0; i < n; i++) { coach.tick(DT); tick(); } };
let arrived = 0;
hand.arrived.connect(() => arrived++);

// --- Старт уровней: навык, отсчёт до руки, подпись над полем.
GameState.reset_progress();
G.start_level(1);
check(coach.skill === Tutorial.DRAG && !hand.visible && near(coach.countdown, TutorialCoach.FIRST_DELAY), `L1: навык ${coach.skill}, отсчёт ${coach.countdown}`);
check(label.visible && label.text === coach.caption() && label.text === tr('Число — это размер блока. Перетащи блок на его число'), 'L1: подпись над полем');
settle();
run(TutorialCoach.FIRST_DELAY + DT);
check(hand.visible && hand.is_playing(), 'L1: рука появилась через FIRST_DELAY');
const m1 = coach.next_move();
check(m1.rect && coach.target.x === m1.rect.x && coach.target.y === m1.rect.y && coach.target.w === m1.rect.w, `L1: рука ведёт к ходу решения ${JSON.stringify(coach.target)}`);
check(m1.rect && board.check_rect(m1.rect) && G.level_data.solution.some((r) => r.x === m1.rect.x && r.y === m1.rect.y && r.w === m1.rect.w && r.h === m1.rect.h), 'L1: ход руки — из решения');
run(TutorialHand.FADE_TIME + TutorialHand.TAP_TIME + TutorialHand.MOVE_TIME + 0.05);
check(arrived === 1 && coach.preview_shown, `L1: рука донесла блок — место подсвечено (arrived ${arrived})`);
// Нажатие игрока прячет руку и подсветку, отсчёт — IDLE_DELAY.
const press = new InputEventMouseButton(); press.pressed = true; press.button_index = 1;
coach.on_input(press);
check(!hand.visible && !coach.preview_shown && near(coach.countdown, TutorialCoach.IDLE_DELAY), `L1: нажатие не спрятало руку (${coach.countdown})`);
const motion = new InputEventMouseMotion();
coach.countdown = 1.0; coach.on_input(motion);
check(near(coach.countdown, 1.0), 'движение мыши — не нажатие');
const key = new InputEventKey(); key.pressed = true; key.echo = true;
check(!TutorialCoach._is_press(key), 'повтор клавиши — не нажатие');
key.echo = false;
check(TutorialCoach._is_press(key), 'клавиша — нажатие');
// Пока несут блок — отсчёт стоит.
drag.busy = true; coach.countdown = 0.5; run(1.0); drag.busy = false;
check(near(coach.countdown, 0.5) && !hand.visible, 'L1: рука во время перетаскивания');
// Два своих хода — навык DRAG пройден.
coach.on_own_move(m1.rect);
check(coach.skill === Tutorial.DRAG, 'L1: после одного хода навык ещё учится');
coach.on_own_move(m1.rect);
check(coach.skill === 0 && GameState.has_skill(Tutorial.DRAG), 'L1: два своих хода — навык DRAG пройден');

// --- Уровень 2: рука сразу, первым — блок, который встанет только повёрнутым, с «нажатием».
G.start_level(2);
check(coach.skill === Tutorial.ROTATE && near(coach.countdown, TutorialCoach.FIRST_DELAY), `L2: навык ${coach.skill}, отсчёт ${coach.countdown}`);
coach.postpone();
check(near(coach.countdown, TutorialCoach.IDLE_DELAY), 'L2: после нажатия IDLE_DELAY');
settle();
const m2 = coach.next_move();
const b2 = m2.slot != null ? tray.blocks[m2.slot] : null;
check(b2 && !(m2.rect.w === b2.cells.x && m2.rect.h === b2.cells.y), `L2: рука показывает блок, который надо повернуть ${JSON.stringify(m2)}`);
// Неудачная попытка с этим блоком — рука через TURN_DELAY.
drag.returned.emit(m2.slot, Tutorial.Issue.WRONG_SIZE, 4);
check(near(coach.countdown, TutorialCoach.TURN_DELAY) && coach._focus_slot === m2.slot, 'L2: после неудачи рука через TURN_DELAY');
check(label.text === fmt(tr('Здесь нужен блок из %d клеток'), 4) && label.get_theme_color('font_color').is_equal_approx(TutorialCoach.REASON_COLOR), 'L2: причина в подписи');
run(TutorialCoach.TURN_DELAY + DT);
check(hand.visible && hand.is_playing(), 'L2: рука после неудачи');
run(TutorialCoach.REASON_HOLD);
check(label.text === coach.caption() && label.text === tr('Нажми на блок, чтобы повернуть его'), 'L2: подпись вернулась через REASON_HOLD');
// Поставил без поворота — навык не пройден; повернул и поставил — пройден.
coach.on_own_move(m2.rect);
check(coach.skill === Tutorial.ROTATE, 'L2: ход без поворота — навык не пройден');
drag.rotated.emit();
coach.on_own_move(m2.rect);
check(coach.skill === 0 && GameState.has_skill(Tutorial.ROTATE), 'L2: повернул и поставил — навык ROTATE');

// --- Уровень 3: первый ход руки — блок первого гнезда на одно из двух одинаковых соседних чисел.
const guard = Tutorial.GUARD_LEVELS;
G.start_level(guard);
settle();
check(coach.skill === Tutorial.ONE_NUMBER && label.visible && near(coach.countdown, TutorialCoach.FIRST_DELAY), `L${guard}: навык, подпись, отсчёт`);
const m3 = coach.next_move();
check(m3.slot === 0 && board.has_twin_next_to(m3.rect), `L${guard}: первый ход руки ${JSON.stringify(m3)}`);
const far = G.level_data.solution.find((r) => !board.has_twin_next_to(r));
coach.postpone(); coach.on_own_move(far);
check(far && near(coach.countdown, TutorialCoach.IDLE_DELAY), `L${guard}: ход не на пару — IDLE_DELAY`);
coach.postpone(); coach.on_own_move(m3.rect);
const after_pair = coach.countdown;
coach.postpone();
check(near(after_pair, TutorialCoach.LONG_IDLE) && near(coach.countdown, TutorialCoach.LONG_IDLE) && coach.skill === Tutorial.ONE_NUMBER,
  `L${guard}: после хода на пару ${after_pair}, после нажатия ${coach.countdown}`);
coach.on_level_complete();
check(coach.skill === 0 && GameState.has_skill(Tutorial.ONE_NUMBER), `L${guard}: победа — навык ONE_NUMBER`);
// Причины: у каждой красной причины есть текст; OK и OUTSIDE — без текста.
for (const [k, v] of Object.entries(Tutorial.Issue)) {
  const t = coach.reason_text(v, 5);
  check((v === Tutorial.Issue.OK || v === Tutorial.Issue.OUTSIDE) ? t === '' : t !== '', `причина ${k}: «${t}»`);
}
drag.hover_changed.emit(Tutorial.Issue.OCCUPIED, 0);
check(label.text === tr('Блоки не должны накладываться') && coach._reason_left === 0.0, 'наведение: причина держится, пока блок над местом');
drag.hover_changed.emit(Tutorial.Issue.OK, 0);
check(label.text === coach.caption(), 'наведение на верное место — подпись навыка');

// --- После обучения: без навыка и подписи; тупик без подписи — сообщение.
G.start_level(guard + 1);
check(coach.skill === 0 && !label.visible && near(coach.countdown, TutorialCoach.LONG_IDLE), `L${guard + 1}: навык ${coach.skill}, подпись ${label.visible}`);
check(coach.caption() === tr('Блок накрывает одно число, и его размер равен этому числу'), 'подпись без навыка — правило шикаку');
drag.returned.emit(0, Tutorial.Issue.DEAD_END, 0);
check(toast.is_shown() && toast.shown_text().replaceAll('\n', ' ') === tr('Так остальные блоки не поместятся'), 'тупик без подписи — сообщение');
toast.dismiss();
// «Лаборатория»: правило механики — подпись над полем.
coach.set_rule('holes');
check(label.visible && label.text === tr(LabLevels.rule('holes')) && label.text !== '', `правило механики: «${label.text}»`);
check(coach.rule_text('nope') === '', 'не механика — без правила');

// --- Подсказка HINT: на уровнях HINT_FROM..HINT_TO после HINT_IDLE простоя — пульс кнопки, один раз.
GameState.tutorial &= ~Tutorial.HINT;
G.start_level(5);
settle();
let pulses = 0;
const pulse0 = Fx.pulse;
Fx.pulse = (c) => { if (c === hint_button) pulses++; };
run(Tutorial.HINT_IDLE - 0.5);
check(pulses === 0 && !coach.hint_offered, 'кнопку подсказки предложили раньше HINT_IDLE');
run(1.0);
check(pulses === 1 && coach.hint_offered, `кнопку подсказки не предложили (${pulses})`);
run(Tutorial.HINT_IDLE + 1);
check(pulses === 1, 'кнопку подсказки предложили дважды');
GameState.hint_used.emit(5);
check(GameState.has_skill(Tutorial.HINT), 'подсказка взята — навык HINT');
G.start_level(5);
run(Tutorial.HINT_IDLE + 1);
check(pulses === 1, 'после навыка HINT кнопку всё ещё предлагают');
G.paused = true; const idle0 = coach.idle; run(1); G.paused = false;
check(coach.idle === idle0, 'в паузе простой идёт');
Fx.pulse = pulse0;

// --- Урок сердец: текст, задержка, greet; ошибка — навык пройден.
check(coach.hearts_text(1) === tr('У тебя одно сердце: ошибка сожжёт его')
  && coach.hearts_text(3) === fmt(tr('У тебя %d сердца: ошибка сжигает одно'), 3)
  && coach.hearts_text(5) === fmt(tr('У тебя %d сердец: ошибка сжигает одно'), 5), 'тексты урока сердец');
GameState.tutorial &= ~Tutorial.HEARTS;
G.start_level(4, false);
check(coach.hearts_lesson < 0, 'без сердец — без урока');
G.start_level(4, true);
check(near(coach.hearts_lesson, TutorialCoach.HEARTS_DELAY), `урок сердец ждёт HEARTS_DELAY (${coach.hearts_lesson})`);
run(TutorialCoach.HEARTS_DELAY + DT);
check(coach.hearts_shown && greets === 1 && toast.is_shown() && toast.shown_text().replaceAll('\n', ' ') === coach.hearts_text(3), 'урок сердец показан');
check(!GameState.has_skill(Tutorial.HEARTS), 'урок сердец показан — навык ещё не пройден');
coach.on_mistake();
check(GameState.has_skill(Tutorial.HEARTS), 'сгорело сердце — навык HEARTS');
G.start_level(4, true);
check(coach.hearts_lesson < 0, 'после навыка HEARTS урок не ждёт');
// Ошибка раньше урока — урока нет.
GameState.tutorial &= ~Tutorial.HEARTS;
G.start_level(4, true);
G.mistake = true;
run(TutorialCoach.HEARTS_DELAY + DT);
check(!coach.hearts_shown && greets === 1, 'урок сердец при ошибке на поле');

// --- Смена раскладки посреди жеста: рука прячется, жест заново через RELAYOUT_DELAY.
GameState.tutorial = 0;
G.start_level(1);
settle();
run(TutorialCoach.FIRST_DELAY + DT);
check(hand.visible, 'L1: рука для смены раскладки');
coach.on_layout_changed();
check(!hand.visible && near(coach.countdown, TutorialCoach.RELAYOUT_DELAY), `смена раскладки: рука ${hand.visible}, отсчёт ${coach.countdown}`);
coach.countdown = 2.0; coach.on_layout_changed();
check(near(coach.countdown, 2.0), 'смена раскладки без руки сбила отсчёт');
// Ошибочный блок на поле — хода для руки нет.
G.mistake = true;
check(Object.keys(coach.next_move()).length === 0, 'ошибочный блок на поле — рука всё равно показывает ход');
G.mistake = false;
// Язык: подпись переводится show_caption.
TranslationServer.set_locale('en');
coach.show_caption();
check(label.text === tr('Число — это размер блока. Перетащи блок на его число') && label.text !== 'Число — это размер блока. Перетащи блок на его число', `подпись на en: «${label.text}»`);
TranslationServer.set_locale('ru');

console.log(`coach: ok ${ok}, bad ${bad}`);
process.exit(bad ? 1 : 0);
