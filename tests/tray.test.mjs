// Tray и DragController (scenes/game/tray.gd, drag_controller.gd) из настоящей сцены игры (game.tscn; лоток переносим в свой узел, игра — заглушка с board/tray/drag_layer/can_play). Ожидания — selftest:
// _test_shelf / _shelf_problem (униформы полки, пустые гнёзда, масштаб блока в гнезде), _breath_run /
// _tray_at_rest (дыхание: сила, размах, сдвиг фаз, середина гнезда, гаснет от касания, стоит, пока блок держат),
// Tray.is_activity (_test_juice_intro), _test_juice (возврат по дуге, _arc_normal, пружина и наклон несомого
// блока, «Меньше движения»). Сверх selftest — сам перетаскивание: порог, подъём, магнит (честный — только к
// единственному месту), бросок на место (dropped), промах (returned + refuse), поворот в лотке и на лету, cancel.
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load, preload } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB, Control } from '../src/gd/control.js';
import { Vector2, Rect2 } from '../src/gd/math.js';
import {
  InputEventMouseButton, InputEventMouseMotion, InputEventKey, InputEventScreenDrag,
  MOUSE_BUTTON_LEFT, MOUSE_BUTTON_RIGHT, KEY_R,
} from '../src/gd/input.js';
import { Time } from '../src/core/env.js';
import { GameState } from '../src/autoload/game_state.js';
import { Audio } from '../src/autoload/audio.js';
import { JUICE } from '../src/scripts/juice_config.js';
import { GameLayout } from '../src/scripts/game_layout.js';
import { LevelPack } from '../src/scripts/level_pack.js';
import { Tutorial } from '../src/scripts/tutorial.js';
import { Block } from '../src/scenes/game/block.js';
import { Board } from '../src/scenes/game/board.js';
import { Juice } from '../src/scenes/game/juice.js';
import { Tray } from '../src/scenes/game/tray.js';
import { DragController } from '../src/scenes/game/drag_controller.js';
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
let clock = 1e6;
Time.get_ticks_usec = () => Math.floor(clock);
Time.get_ticks_msec = () => Math.floor(clock / 1000);
const DT = 1 / 60;
const tick = (dt = DT) => { clock += dt * 1e6; SceneTree.frame(dt); };
const run = (sec, fn = null) => { const n = Math.ceil(sec / DT); for (let i = 0; i < n; i++) { tick(); if (fn) fn(i * DT); } };
GameState.init();
GameState.reduce_motion = false;
const sounds = [];
Audio.play = (s) => { sounds.push(s); };
const cfg = JUICE;
const mouse_at = (p) => { root._mouse = p.clone(); };
const press = (pressed, button = MOUSE_BUTTON_LEFT) => {
  const e = new InputEventMouseButton(); e.button_index = button; e.pressed = pressed; e.position = root._mouse.clone();
  e.global_position = root._mouse.clone(); return e;
};
const motion = (mask = 1) => { const e = new InputEventMouseMotion(); e.button_mask = mask; e.position = root._mouse.clone(); return e; };
const key = (code, echo = false) => { const e = new InputEventKey(); e.keycode = code; e.pressed = true; e.echo = echo; return e; };

// Juice в дереве — твины эффектов идут через него.
const content = new Control(); content.name = 'Content'; root.add_child(content);
const fxl = new Control(); fxl.name = 'FxLayer'; root.add_child(fxl);
const juice = new Juice(); juice.name = 'Juice'; root.add_child(juice); juice.setup(content, fxl);

// Лоток — из game.tscn, в свой узел (портретная раскладка, как GameLayout).
const game_scene = load('res://scenes/game/game.tscn').instantiate();
root.add_child(game_scene);
tick();
const tray = game_scene.get_node('Content/Tray');
check(tray instanceof Tray, 'скрипт лотка подключён');
tray.get_parent().remove_child(tray);
game_scene.queue_free();
const holder = new Control(); holder.name = 'Holder'; root.add_child(holder);
holder.size = new Vector2(1080, 1920);
holder.add_child(tray);
tray.position = new Vector2(24, 1600);
tray.size = new Vector2(1032, 232);
tray.arrange(false, new Vector2(216, 232), 12, GameLayout.TRAY_SCALE_PORTRAIT, GameLayout.SHELF_PAD_PORTRAIT);
tick();

// Поле с уровнем 12 выше лотка.
const data = LevelPack.get_level(12);
const board = preload('res://scenes/game/board.tscn').instantiate();
const area = new Control(); area.position = new Vector2(24, 300); area.size = new Vector2(1032, 1200); holder.add_child(area);
area.add_child(board);
board.setup(data);
board.fit_in(area.size);
const drag_layer = new Control(); drag_layer.name = 'DragLayer'; root.add_child(drag_layer);
tick();

// --- 1. Полка (_test_shelf)
function shelf_problem() {
  const mat = tray.material;
  const r = tray.shelf_rect();
  const sz = mat.get_shader_parameter('shelf_size');
  if (!sz.is_equal_approx(r.size)) return `shelf_size ${sz}, корпус ${r.size}`;
  if (!near(Number(mat.get_shader_parameter('outer')), Tray.SHELF_OUTER)) return 'outer';
  const empty = mat.get_shader_parameter('well_empty');
  for (let i = 0; i < tray.slots.length; i++) {
    const s = tray.slots[i];
    const w = mat.get_shader_parameter(`well${i}`);
    const want = [s.position.x - r.position.x, s.position.y - r.position.y, s.size.x, s.size.y];
    if (!w || w.some((v, k) => !near(v, want[k], 1e-4))) return `гнездо ${i} ${w}, слот ${want}`;
    const b = tray.blocks[i];
    const is_empty = b == null || b.get_parent() !== s;
    if ((empty[['x', 'y', 'z'][i]] > 0.5) !== is_empty) return `гнездо ${i}: на полке ${empty[['x', 'y', 'z'][i]]}, а оно ${is_empty ? 'пустое' : 'с блоком'}`;
  }
  return '';
}
function tray_at_rest() {
  for (let i = 0; i < tray.blocks.length; i++) {
    const b = tray.blocks[i];
    if (b == null || b.get_parent() !== tray.slots[i]) continue;
    const slot = tray.slots[i];
    const k = Math.min(tray.block_scale, Math.min((slot.size.x - Tray.SLOT_MARGIN) / b.size.x, (slot.size.y - Tray.SLOT_MARGIN) / b.size.y));
    if (!near(b.scale.x, k, 1e-5) || !b.position.is_equal_approx(slot.size.sub(b.size.mul(k)).mul(0.5))) return `гнездо ${i}: ×${b.scale.x} вместо ×${k}, место ${b.position}`;
  }
  return '';
}
{
  const mat = tray.material;
  check(mat && mat.shader && mat.shader.resource_path === 'res://shaders/shelf.gdshader', 'у лотка нет материала с shelf.gdshader');
  for (const s of tray.slots) {
    const sb = s.get_theme_stylebox('panel');
    check(sb && sb.constructor.name === 'StyleBoxEmpty', `у слота ${s.name} своя рамка (${sb && sb.constructor.name})`);
  }
  check(shelf_problem() === '' && tray.slots.every((_, i) => tray.is_slot_empty(i)), 'пустой лоток: ' + shelf_problem());
  check(tray.slide_dir().equals(new Vector2(0, 1)), 'портрет: блоки выезжают снизу');
  tray.setup(data.pieces);
  run(0.6);
  check(shelf_problem() === '', 'полка после выдачи: ' + shelf_problem());
  const full = tray.slots.filter((_, i) => !tray.is_slot_empty(i)).length;
  check(full === Math.min(3, data.pieces.length), `уровень 12: полных гнёзд ${full}`);
  check(tray.queue.length === Math.max(0, data.pieces.length - 3), `очередь ${tray.queue.length}`);
  check(tray.remaining_count() === data.pieces.length && tray.remaining_cells().length === data.pieces.length, 'remaining');
  check(tray_at_rest() === '', 'масштаб блоков в лотке: ' + tray_at_rest());
  check(near(tray.block_scale, GameLayout.TRAY_SCALE_PORTRAIT), 'клетка лотка');
  const sliding_at_06 = tray.blocks.filter((b) => b && b.is_sliding()).length;
  run(cfg.intro_block_start + 2 * cfg.intro_block_step + cfg.intro_block_time);
  check(tray.blocks.every((b) => !b || !b.is_sliding()) && tray_at_rest() === '', `выезд кончился (на 0,6 с ещё ехали ${sliding_at_06})`);
  check(!tray.is_stuck(board), 'на пустом поле лоток не в тупике');
}

// --- 2. Tray.is_activity
{
  const drag_ev = new InputEventScreenDrag();
  check(Tray.is_activity(press(true)) && !Tray.is_activity(press(false)) && !Tray.is_activity(motion(0))
    && Tray.is_activity(motion(1)) && Tray.is_activity(key(KEY_R)) && !Tray.is_activity(key(KEY_R, true)) && Tray.is_activity(drag_ev),
    'Tray.is_activity: нажатие и ведение с кнопкой — да; отпускание, ход курсора, автоповтор — нет');
}

// --- 3. Дыхание (_breath_run)
const used = tray.blocks.map((b, i) => (b ? i : -1)).filter((i) => i >= 0);
{
  run(0.5, () => tray.breathe(DT, true));
  check(!tray.is_breathing() && tray.idle_time > 0 && tray.idle_time < cfg.idle_after, `до простоя лоток дышит (${tray.idle_time})`);
  tray.idle_time = cfg.idle_after;
  run(cfg.idle_rise + 0.15, () => tray.breathe(DT, true));
  check(used.every((i) => near(tray.breath_level(i), 1.0)), 'сила не дошла до 1');
  const dev = [0, 0, 0];
  let gap = 0, place_bad = '';
  run(cfg.idle_period * 0.5 + 0.1, () => {
    tray.breathe(DT, true);
    for (const i of used) {
      dev[i] = Math.max(dev[i], Math.abs(tray.breath_scale(i) - 1));
      const b = tray.blocks[i], slot = tray.slots[i];
      const mid = b.position.add(b.size.mul(b.scale).mul(0.5));
      if (mid.distance_to(slot.size.mul(0.5)) > 0.5) place_bad = `гнездо ${i}: середина ${mid}`;
      const br = new Rect2(b.position, b.size.mul(b.scale));
      if (!new Rect2(new Vector2(0, 0), slot.size).grow(0.5).encloses(br)) place_bad = `гнездо ${i}: блок вылез из гнезда`;
    }
    gap = Math.max(gap, Math.abs(tray.breath_scale(used[0]) - tray.breath_scale(used[1])));
  });
  check(used.every((i) => dev[i] >= cfg.idle_breath * 0.9 && dev[i] <= cfg.idle_breath + 0.0005), `размах ${dev} (ждали ±${cfg.idle_breath})`);
  check(gap > cfg.idle_breath * 0.3, `гнёзда дышат в такт (${gap})`);
  check(place_bad === '', 'дыхание: ' + place_bad);
  tray.wake();
  run(cfg.idle_fade + 0.1, () => tray.breathe(DT, true));
  check(!tray.is_breathing() && tray_at_rest() === '' && tray.idle_time < cfg.idle_after, 'после касания не погасло: ' + tray_at_rest());
  tray.idle_time = cfg.idle_after;
  run(cfg.idle_rise * 0.5, () => tray.breathe(DT, false));
  check(!tray.is_breathing() && tray.idle_time === 0, 'дыхание, когда нельзя');
  GameState.reduce_motion = true;
  tray.idle_time = cfg.idle_after;
  run(cfg.idle_rise, () => tray.breathe(DT, true));
  check(!tray.is_breathing() && tray_at_rest() === '', '«Меньше движения» — без дыхания');
  GameState.reduce_motion = false;
}

// --- 4. Поворот в лотке
{
  const rs = tray.blocks.findIndex((b) => b && b.cells.x !== b.cells.y);
  if (check(rs >= 0, 'нет прямоугольного блока')) {
    const b = tray.blocks[rs], c0 = b.cells.clone();
    tray.rotate_slot(rs);
    check(b.cells.x === c0.y && b.cells.y === c0.x && tray_at_rest() === '', 'поворот в лотке: размер и место');
    run(cfg.rotate_time + 0.12);
    tray.rotate_slot(rs);
    run(cfg.rotate_time + 0.12);
    check(b.cells.equals(c0), 'повернули обратно');
  }
}

// --- 5. Дуга возврата (_test_juice)
{
  const b = tray.blocks[used[0]];
  check(tray._arc_normal(b, new Vector2(0, 0), new Vector2(200, 0)).is_equal_approx(new Vector2(0, -1))
    && Math.abs(tray._arc_normal(b, new Vector2(0, -600), new Vector2(0, 0)).x) > 0.99, 'дуга: вбок — вверх, отвесно — вбок');
  // Отвесный путь — в сторону от середины экрана: блок левее середины — дуга влево.
  const left = tray.blocks[0];
  if (left) check(tray._arc_normal(left, new Vector2(0, -600), new Vector2(0, 0)).x < 0, 'левый блок: дуга влево');
}

// --- 6. Перетаскивание
const log = [];
const game = {
  board, tray, drag_layer, level: 12, _play: true,
  can_play() { return this._play; }, flush_mistake() { log.push(['flush']); }, leads_to_dead_end: () => false,
};
const drag = new DragController(); drag.name = 'Drag'; root.add_child(drag);
drag.setup(game);
drag.pressed.connect(() => log.push(['pressed']));
drag.dropped.connect((b, s, r) => log.push(['dropped', b, s, r]));
drag.returned.connect((s, i, v) => log.push(['returned', s, i, v]));
drag.hover_changed.connect((i, v) => log.push(['hover', i, v]));
drag.rotated.connect(() => log.push(['rotated']));
const has = (k) => log.some((e) => e[0] === k);
const last = (k) => [...log].reverse().find((e) => e[0] === k);
const slot_center = (i) => tray.slots[i].get_global_transform().xform(tray.slots[i].size.mul(0.5));
// Точка указателя, при которой блок b (поднятый) встанет ровно на r: обратная к _update_drag (мышь — не тач).
const pointer_for = (b, r) => board.cell_center_global(r);

{
  const m = tray.find_move(data.solution, board);
  check(m.slot !== undefined, 'уровень 12: нет хода по решению');
  const slot = m.slot, r = m.rect, b = tray.blocks[slot];
  if (b.cells.x !== r.w) { tray.rotate_slot(slot); run(cfg.rotate_time + 0.05); }
  // Нажатие и короткое движение — порог не пройден, блок в гнезде.
  mouse_at(slot_center(slot));
  tray.slots[slot].gui_input.emit(press(true));
  check(drag.is_busy() && !drag.is_dragging() && has('pressed') && has('flush'), 'нажатие на слот: держим, но не несём');
  mouse_at(slot_center(slot).add(new Vector2(DragController.DRAG_THRESHOLD - 2, 0)));
  drag.handle_input(motion());
  check(!drag.is_dragging(), 'до порога блок не поднят');
  // Тап — поворот в лотке.
  const c0 = b.cells.clone();
  drag.handle_input(press(false));
  check(!drag.is_busy() && (c0.x === c0.y || (b.cells.x === c0.y && has('rotated'))), 'тап по слоту — поворот');
  if (c0.x !== c0.y) { tray.rotate_slot(slot); run(cfg.rotate_time + 0.05); }
  log.length = 0;
  // Нажатие, движение за порог — блок поднят на слой перетаскивания.
  mouse_at(slot_center(slot));
  tray.slots[slot].gui_input.emit(press(true));
  mouse_at(slot_center(slot).add(new Vector2(0, -40)));
  drag.handle_input(motion());
  check(drag.is_dragging() && b.get_parent() === drag_layer && b.lifted && tray.is_slot_empty(slot), 'блок поднят на слой перетаскивания');
  check(sounds[sounds.length - 1] === Audio.PICK, `взяли блок — звук ${sounds[sounds.length - 1]}`);
  tick(); tick();
  check(shelf_problem() === '', 'несут блок — гнездо пустое на полке: ' + shelf_problem());
  run(DragController.LIFT_TIME + 0.05, () => drag.follow_pointer());
  const want_scale = board.get_global_transform().get_scale().x * Block.LIFT_SCALE;
  check(near(b.scale.x, want_scale, 1e-3), `масштаб поднятого ${b.scale.x}, ждали ${want_scale}`);
  // Над точным местом — призрак «можно», hover OK.
  mouse_at(pointer_for(b, r));
  run(0.3, () => drag.follow_pointer());
  const hv = last('hover');
  check(hv && hv[1] === Tutorial.Issue.OK && drag._target_fit === DragController.Fit.OK, `над местом: hover ${hv}`);
  check(drag._target.x === r.x && drag._target.y === r.y, 'цель — место из решения');
  // Пружина довела блок почти до места (магнит тянет к центру места).
  const want_pos = board.cell_center_global(r).sub(b.size.mul(b.scale).mul(0.5));
  check(b.global_position.distance_to(want_pos) < 2.0, `блок у места: ${b.global_position} vs ${want_pos}`);
  // Отпустили — dropped с этим блоком, слотом и местом.
  drag.handle_input(press(false));
  const d = last('dropped');
  check(d && d[1] === b && d[2] === slot && d[3].x === r.x && d[3].y === r.y && d[3].w === r.w && d[3].h === r.h, 'dropped на место');
  check(!drag.is_busy(), 'после броска рука свободна');
  // Ход делает Game: здесь — как Game.commit_place в простом виде.
  tray.clear_slot(slot);
  board.place_block(b, r);
  tray.fill_slot(slot, 0.0);
  run(0.6);
  check(shelf_problem() === '', 'после хода: ' + shelf_problem());
}

// --- 7. Промах: вне поля — returned OUTSIDE без refuse, на занятом — BAD, refuse и возврат по дуге
{
  log.length = 0;
  const slot = tray.blocks.findIndex((b) => b);
  const b = tray.blocks[slot];
  mouse_at(slot_center(slot));
  tray.slots[slot].gui_input.emit(press(true));
  mouse_at(slot_center(slot).add(new Vector2(30, -30)));
  drag.handle_input(motion());
  run(0.1, () => drag.follow_pointer());
  drag.handle_input(press(false));
  const rt = last('returned');
  check(rt && rt[1] === slot && rt[2] === Tutorial.Issue.OUTSIDE && rt[3] === 0, `вне поля: returned ${rt}`);
  check(b.get_parent() === tray.slots[slot] && tray.blocks[slot] === b && !b.lifted && b.is_moving(), 'возврат в слот по дуге');
  const p0 = b.position.clone();
  const path = [];
  run(cfg.return_time + 0.15, () => path.push(b.position.clone()));
  check(tray_at_rest() === '' && !b.is_moving(), 'вернулся в гнездо: ' + tray_at_rest());
  const chord = b.position.sub(p0);
  let arc = 0;
  if (chord.length() > 1) for (const p of path) arc = Math.max(arc, Math.abs(chord.cross(p.sub(p0))) / chord.length());
  check(chord.length() <= 1 || arc >= cfg.return_arc_min * 0.5, `возврат не по дуге: ${arc}`);
  // На уже поставленный блок (занято) — BAD: «блюк», refuse, returned с причиной.
  log.length = 0;
  const placed = [...board._blocks.entries()][0];
  const pr = placed[1];
  mouse_at(slot_center(slot));
  tray.slots[slot].gui_input.emit(press(true));
  mouse_at(slot_center(slot).add(new Vector2(0, -50)));
  drag.handle_input(motion());
  // Место внутри поля, где блок не встаёт и магнит не тянет (рядом нет единственного допустимого места).
  drag._eval_cache.clear();
  let target = { x: pr.x, y: pr.y, w: b.cells.x, h: b.cells.y };
  for (let y = 0; y + b.cells.y <= board.rows; y++) for (let x = 0; x + b.cells.x <= board.cols; x++) {
    const r = { x, y, w: b.cells.x, h: b.cells.y };
    const sn = drag.snap_target(new Vector2(x, y), new Vector2(x, y), b.cells);
    if (drag._evaluate(r) === DragController.Fit.BAD && sn.w === 0) { target = r; y = board.rows; break; }
  }
  mouse_at(board.cell_center_global(target));
  run(0.2, () => drag.follow_pointer());
  const fit = drag._target_fit;
  drag.handle_input(press(false));
  const rt2 = last('returned');
  if (fit === DragController.Fit.BAD) {
    check(rt2 && rt2[2] !== Tutorial.Issue.OK && rt2[2] !== Tutorial.Issue.OUTSIDE, `занятое место: причина ${rt2}`);
    check(b._fx_tween && b._fx_tween.is_valid(), 'промах: блок «мотает головой» (refuse)');
    check(sounds[sounds.length - 1] === Audio.MISS, `промах — звук ${sounds[sounds.length - 1]}`);
  } else {
    check(false, `не нашлось места BAD без магнита: fit ${fit}`);
  }
  run(cfg.return_time + cfg.miss_time + 0.2);
  check(tray_at_rest() === '' || has('dropped'), 'после промаха блок в гнезде');
}

// --- 8. Магнит честный: snap_target
{
  const slot = tray.blocks.findIndex((b) => b);
  const b = tray.blocks[slot];
  drag._dragging = b; drag._eval_cache.clear();
  const dims = b.cells;
  // Все допустимые места поля для dims.
  const okr = [];
  for (let y = 0; y < board.rows; y++) for (let x = 0; x < board.cols; x++) {
    const r = { x, y, w: dims.x, h: dims.y };
    if (drag._evaluate(r) === DragController.Fit.OK) okr.push(r);
  }
  let single = 0, multi = 0, wrong = 0;
  for (let y = -1; y <= board.rows; y++) for (let x = -1; x <= board.cols; x++) {
    const fcell = new Vector2(x + 0.3, y - 0.2), base = new Vector2(Math.round(fcell.x), Math.round(fcell.y));
    const near_ok = okr.filter((r) => !(r.x === base.x && r.y === base.y) && Math.abs(r.x - base.x) <= 1 && Math.abs(r.y - base.y) <= 1
      && fcell.distance_to(new Vector2(r.x, r.y)) <= DragController.SNAP_RADIUS + 0.001);
    const s = drag.snap_target(fcell, base, dims);
    if (near_ok.length === 1) { single++; if (!(s.x === near_ok[0].x && s.y === near_ok[0].y && s.w === dims.x)) wrong++; }
    else { if (near_ok.length > 1) multi++; if (s.w !== 0 || s.h !== 0) wrong++; }
  }
  check(wrong === 0 && single > 0, `магнит: ошибок ${wrong} (одно место рядом — ${single}, несколько — ${multi})`);
  drag._dragging = null;
}

// --- 9. Поворот на лету, кулдаун, пружина и наклон, «Меньше движения», cancel
{
  log.length = 0;
  const slot = tray.blocks.findIndex((b) => b && b.cells.x !== b.cells.y);
  if (check(slot >= 0, 'нет прямоугольного блока для поворота на лету')) {
    const b = tray.blocks[slot], c0 = b.cells.clone();
    mouse_at(slot_center(slot));
    tray.slots[slot].gui_input.emit(press(true));
    mouse_at(slot_center(slot).add(new Vector2(0, -60)));
    drag.handle_input(motion());
    clock += 1e6;
    drag.handle_input(key(KEY_R));
    check(b.cells.x === c0.y && has('rotated') && root._handled && sounds[sounds.length - 1] === Audio.ROTATE, 'R на лету — поворот со звуком, событие поглощено');
    drag.handle_input(press(true, MOUSE_BUTTON_RIGHT));
    check(b.cells.x === c0.y, `кулдаун ${DragController.ROTATE_COOLDOWN_MS} мс: второй поворот сразу не проходит`);
    clock += 200e3;
    drag.handle_input(press(true, MOUSE_BUTTON_RIGHT));
    check(b.cells.equals(c0), 'ПКМ после кулдауна — поворот обратно');
    // Пружина: 1 с вправо на 1000 px/с — отставание ≈ 2ζv/ω, наклон в сторону движения не больше tilt_max.
    const start = b.global_position.clone();
    drag._pos = start.clone(); drag._vel = new Vector2(0, 0); b.tilt = 0;
    let want = start, tilt_peak = 0;
    for (let k = 0; k < 60; k++) { want = start.add(new Vector2(1000 * DT * (k + 1), 0)); drag._move_block(b, want, DT); tilt_peak = Math.max(tilt_peak, b.tilt); }
    const lag = want.x - b.global_position.x, lag_want = 2 * cfg.carry_damping * 1000 / cfg.carry_stiffness;
    check(lag > lag_want * 0.6 && lag < lag_want * 1.4, `пружина: отставание ${lag.toFixed(1)} (ждали ≈ ${lag_want.toFixed(1)})`);
    check(tilt_peak > 0 && tilt_peak <= cfg.tilt_max * Math.PI / 180 + 1e-4, `наклон ${tilt_peak}`);
    for (let k = 0; k < 90; k++) drag._move_block(b, want, DT);
    check(b.global_position.distance_to(want) < 1 && Math.abs(b.tilt) < 0.2 * Math.PI / 180, 'пружина в покое');
    GameState.reduce_motion = true;
    drag._move_block(b, want.add(new Vector2(300, 0)), DT);
    check(b.global_position.is_equal_approx(want.add(new Vector2(300, 0))) && b.tilt === 0, '«Меньше движения»: без пружины и наклона');
    GameState.reduce_motion = false;
    log.length = 0;
    drag.cancel();
    check(!drag.is_busy() && has('hover') && last('hover')[1] === Tutorial.Issue.OUTSIDE, 'cancel: рука свободна, hover OUTSIDE');
    run(Math.max(cfg.return_time, cfg.tilt_return) + 0.15);
    check(b.get_parent() === tray.slots[slot] && Math.abs(b.tilt) < 1e-4 && tray_at_rest() === '', 'после cancel блок в слоте без наклона');
  }
  // Нельзя играть — нажатие на слот не берёт блок.
  game._play = false;
  const s0 = tray.blocks.findIndex((b) => b);
  tray.slots[s0].gui_input.emit(press(true));
  check(!drag.is_busy(), 'can_play() = false: слот не берётся');
  game._play = true;
  // Ход по ПКМ по слоту — поворот в лотке.
  log.length = 0;
  const rs = tray.blocks.findIndex((b) => b && b.cells.x !== b.cells.y);
  if (rs >= 0) {
    tray.slots[rs].gui_input.emit(press(true, MOUSE_BUTTON_RIGHT));
    check(has('rotated') && !drag.is_busy(), 'ПКМ по слоту — поворот, блок не взят');
  }
}

// --- 10. put_back и альбом
{
  const slot = tray.blocks.findIndex((b) => b);
  const b = tray.blocks[slot];
  const qlen = tray.queue.length;
  // Блок сняли с поля и в слот уже выдан новый (drawn): новый — в начало очереди.
  const pb = [...board._blocks.keys()][0];
  const pr = board._blocks.get(pb);
  board.remove_block(pb);
  tray.put_back(pb, slot, true);
  check(tray.blocks[slot] === pb && tray.queue.length === qlen + 1 && tray.queue[0].x === b.cells.x && tray.queue[0].y === b.cells.y
    && b.is_queued_for_deletion() !== undefined, 'put_back(drawn): новый блок в начало очереди');
  run(cfg.return_time + 0.6);
  check(pb.get_parent() === tray.slots[slot] && tray_at_rest() === '', 'put_back: блок в гнезде');
  tray.arrange(true, new Vector2(232, 216), 12, GameLayout.TRAY_SCALE_LANDSCAPE, GameLayout.SHELF_PAD_LANDSCAPE);
  tray.size = new Vector2(232, 672);
  tick(); tick();
  check(tray.vertical && tray.slide_dir().equals(new Vector2(1, 0)) && near(tray.block_scale, GameLayout.TRAY_SCALE_LANDSCAPE), 'альбом: столбик, выезд справа');
  check(tray_at_rest() === '' && shelf_problem() === '', `альбом: ${tray_at_rest()} ${shelf_problem()}`);
  void pr;
}

console.log(`tray: ok ${ok}, bad ${bad}`);
process.exit(bad ? 1 : 0);
