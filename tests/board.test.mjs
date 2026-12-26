// Board, Cell, CellMark, LineFlash, WinWave (scenes/game/board.gd и соседи). Ожидания — selftest: _test_lab_board
// (механики 19.3 на поле), _test_board_rows (порядок блоков по рядам, цифра над числом, тень «лежит»), проверки
// магнита и «щелчка» (_test_juice: _magnet_problem, snap_preview), причины тупика (_test_dead_alarm: alarm_numbers),
// появления уровня (_test_juice_intro: числа после своих ячеек, по диагоналям), тупика (dim_flash), волн линии и
// победы (flash_line / celebrate: arrival, peak, reach) и раскладки (fit_in, frame_rect_global, global_to_cell).
// Экрана игры ещё нет: поле — в корне дерева, Juice — простой узел группы juice. Часы — подменные.
import '../src/res_index.js';
import '../src/scripts_index.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { Control } from '../src/gd/control.js';
import { preload } from '../src/gd/resources.js';
import { Vector2 } from '../src/gd/math.js';
import { Time } from '../src/core/env.js';
import { GameState } from '../src/autoload/game_state.js';
import { JUICE } from '../src/scripts/juice_config.js';
import { Palette } from '../src/scripts/palette.js';
import { LevelPack } from '../src/scripts/level_pack.js';
import { ShikakuSolver } from '../src/scripts/shikaku_solver.js';
import { Tutorial } from '../src/scripts/tutorial.js';
import { Block } from '../src/scenes/game/block.js';
import { Board } from '../src/scenes/game/board.js';
import { Cell } from '../src/scenes/game/cell.js';
import { CellMark } from '../src/scenes/game/cell_mark.js';
import { LineFlash } from '../src/scenes/game/line_flash.js';
import { WinWave } from '../src/scenes/game/win_wave.js';
import { Juice } from '../src/scenes/game/juice.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } return !!c; };
const near = (a, b, e = 1e-3) => Math.abs(a - b) <= e;
const root = new Window(); SceneTree.root = root; root._inside = true;
let clock = 1e6;
Time.get_ticks_usec = () => Math.floor(clock);
Time.get_ticks_msec = () => Math.floor(clock / 1000);
const DT = 1 / 60;
const tick = (dt = DT) => { clock += dt * 1e6; SceneTree.frame(dt); };
const run = (sec, fn = null) => { const n = Math.ceil(sec / DT); for (let i = 0; i < n; i++) { tick(); if (fn) fn(i * DT); } };
GameState.init();
GameState.reduce_motion = false;
const cfg = JUICE;
const R = (x, y, w, h) => ({ x, y, w, h });
const BOARD = preload('res://scenes/game/board.tscn');
const BLOCK = preload('res://scenes/game/block.tscn');
const LAB_SYN = '43:002200211221022112321132:22122111:h20p3012q12t114';
const new_board = (data) => { const b = BOARD.instantiate(); root.add_child(b); b.setup(data); return b; };
const new_block = (w, h) => { const b = BLOCK.instantiate(); root.add_child(b); b.cells = { x: w, y: h }; return b; };
const ring_of = (cell) => Number(cell.nest.material.get_shader_parameter('ring'));

// Как _magnet_problem selftest: ореол, масштаб и подъём гнезда, приглушение (bpx — px поля в px экрана).
function magnet_problem(board, area, bpx) {
  for (const cell of board.cells_root.get_children()) {
    if (!(cell instanceof Cell)) continue;
    const on = area > 0 && cell.value === area, dim = area > 0 && cell.value !== area;
    const want_y = on ? -Cell.MAGNET_LIFT * bpx : 0.0;
    if (Math.abs(ring_of(cell) - (on ? 1 : 0)) > 0.01) return `число ${cell.value}: ореол ${ring_of(cell)}`;
    if (Math.abs(cell.badge.scale.x - (on ? Cell.MAGNET_SCALE : 1.0)) > 0.01) return `число ${cell.value}: масштаб ${cell.badge.scale.x}`;
    if (Math.abs(cell.badge.position.y - want_y) > 0.5) return `число ${cell.value}: высота ${cell.badge.position.y}, нужно ${want_y}`;
    if (Math.abs(cell.badge.modulate.a - (dim ? Cell.DIM_COLOR.a : 1.0)) > 0.02) return `число ${cell.value}: прозрачность ${cell.badge.modulate.a}`;
  }
  return '';
}
// Тень блока «лежит» (как _shadow_problem selftest при lifted = false, без масштаба над полем).
function shadow_problem(b) {
  const mat = b.shape.material;
  if (!mat) return 'нет шейдера';
  const off = mat.get_shader_parameter('shadow_offset');
  if (!(Math.abs(off.x - Block.SHADOW_REST.x) < 1e-4 && Math.abs(off.y - Block.SHADOW_REST.y) < 1e-4)) return `смещение тени ${off}`;
  if (!near(Number(mat.get_shader_parameter('shadow_blur')), Block.BLUR_REST)) return 'размытие тени';
  if (!mat.get_shader_parameter('shadow_color').is_equal_approx(Palette.SHADE)) return 'цвет тени';
  return '';
}

// Juice в дереве — твины эффектов (появление, щелчок, волны) идут через него.
const content = new Control(); content.name = 'Content'; root.add_child(content);
const fxl = new Control(); fxl.name = 'FxLayer'; root.add_child(fxl);
const juice = new Juice(); juice.name = 'Juice'; root.add_child(juice); juice.setup(content, fxl);

// --- 1. Механики на поле (_test_lab_board)
{
  const data = LevelPack.decode(LAB_SYN);
  check(data && data.cols === 4, 'LAB_SYN не читается');
  const board = new_board(data);
  run(2 * DT);
  let holes = 0; const tint_areas = [];
  for (const n of board.cells_root.get_children()) {
    if (!(n instanceof CellMark)) continue;
    if (n.kind === CellMark.Kind.HOLE) holes++;
    else if (n.kind === CellMark.Kind.TINT) tint_areas.push(n.area);
  }
  const pins = board.pinned_blocks();
  let pin_ok = pins.length === 1;
  if (pin_ok) {
    const pb = pins[0];
    const rivets = pb.get_children().filter((n) => n instanceof CellMark && n.kind === CellMark.Kind.PIN).length;
    pin_ok = pb.cells.x === 1 && pb.cells.y === 2 && pb.position.x === 3 * Block.CELL && pb.position.y === 0 && !pb.show_number
      && pb.fixed_color === Palette.PINNED && rivets === 1;
  }
  check(holes === 1 && tint_areas.join() === '4' && pin_ok, `механики: препятствий ${holes}, цветные ${tint_areas}, закреплённый ${pin_ok}`);
  const q_cell = board._cells[2 * board.cols + 1], four = board._cells[0];
  check(q_cell && q_cell.number_label.text === '?' && q_cell.badge.visible, '«?» на поле');
  const I = Tutorial.Issue;
  const cases = [
    [R(0, 0, 2, 2), I.OK, '2×2 на 4 с цветной «4»'], [R(0, 0, 1, 2), I.WRONG_SIZE, '1×2 на 4'],
    [R(2, 0, 1, 2), I.BLOCKED, '1×2 на препятствие'], [R(3, 1, 1, 2), I.BLOCKED, '1×2 на закреплённый'],
    [R(1, 1, 1, 2), I.WRONG_COLOR, '1×2 на «?» через цветную «4»'], [R(1, 2, 1, 1), I.OK, '1×1 на «?»'],
    [R(0, 2, 2, 1), I.OK, '2×1 на «?»'], [R(2, 1, 1, 2), I.OK, '1×2 на 2'],
  ];
  const wrong = cases.filter(([r, want]) => board.rect_issue(r) !== want || board.check_rect(r) !== (want === I.OK))
    .map(([r, want, tag]) => `${tag}: ${board.rect_issue(r)} (ждали ${want})`);
  check(wrong.length === 0, `правила механик: ${wrong.join('; ')}`);
  check(board.is_blocked({ x: 2, y: 0 }) && board.is_blocked({ x: 3, y: 1 }) && !board.is_blocked({ x: 1, y: 1 })
    && !board.is_blocked({ x: 9, y: 9 }) && board.number_in(R(0, 2, 2, 1)) === ShikakuSolver.ANY
    && !board.can_fit_anywhere({ x: 4, y: 1 }) && board.can_fit_anywhere({ x: 2, y: 2 }), 'занятые клетки, «?», «4×1 некуда»');
  board.emphasize_area(3);
  check(q_cell._emphasis === Cell.EMPHASIS_MATCH && four._emphasis === Cell.EMPHASIS_DIM, 'блок 3 в руке: «?» — магнит, 4 — приглушено');
  board.clear_emphasis();
  for (const r of data.solution) { const b = new_block(r.w, r.h); board.place_block(b, r); }
  run(DT);
  check(board.is_full(), 'после решения поле с механиками не заполнено');
  board.queue_free(); run(DT);
}

// --- 2. Блоки по рядам (_test_board_rows) + посадка, landed, holds, линии, снятие
{
  const board = new_board({ cols: 2, rows: 3, numbers: [
    { pos: { x: 1, y: 0 }, value: 2 }, { pos: { x: 0, y: 1 }, value: 2 }, { pos: { x: 1, y: 2 }, value: 2 }] });
  const rects = [R(0, 2, 2, 1), R(0, 0, 2, 1), R(0, 1, 2, 1)];
  const want_cell = [{ x: 1, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 0 }];
  const blocks = [], landed = [];
  board.landed.connect((b, r) => landed.push([b, r]));
  for (const r of rects) {
    const b = new_block(2, 1); b.set_lifted(true, 0.0);
    board.place_block(b, r); blocks.push(b);
  }
  check(board.completed_lines(R(0, 1, 2, 1)).length === 3, `линии через ряд 2: ${board.completed_lines(R(0, 1, 2, 1)).length} (ждали ряд и 2 столбца)`);
  run(0.3);
  const order = blocks.map((b) => b.get_index());
  check(order[1] < order[2] && order[2] < order[0], `блоки не по рядам: ${order}`);
  for (let k = 0; k < 3; k++) {
    const b = blocks[k];
    check(b.number_cell.x === want_cell[k].x && b.number_cell.y === want_cell[k].y, `ряд ${rects[k].y + 1}: цифра на ${b.number_cell}`);
    check(b.number_label.position.x === want_cell[k].x * Block.CELL, `ряд ${rects[k].y + 1}: цифра не над числом`);
    check(!b.lifted && shadow_problem(b) === '', `ряд ${rects[k].y + 1}: тень ${shadow_problem(b)}`);
    check(b.get_parent() === board.blocks_root && b.position.x === 0 && b.position.y === rects[k].y * Block.CELL, `ряд ${rects[k].y + 1}: блок не на месте ${b.position}`);
  }
  check(board.is_full() && landed.length === 3 && landed.every(([b, r], k) => b === blocks[k] && r.y === rects[k].y), `landed: ${landed.length} раз`);
  check(board.holds(blocks[0], R(0, 2, 2, 1)) && !board.holds(blocks[0], R(0, 1, 2, 1)), 'holds');
  board.remove_block(blocks[2]);
  check(!board.is_full() && board.is_free(R(0, 1, 2, 1)) && !board.holds(blocks[2], R(0, 1, 2, 1)) && board.completed_lines(R(0, 0, 2, 1)).length === 1,
    'снятие блока не освободило клетки');
  // Подсказка: блок плывёт поднятым над остальными и ложится в конце (landed — после float_time).
  const hb = blocks[2]; let hint_landed = 0, lifted_mid = false, z_mid = 0;
  board.landed.connect((b) => { if (b === hb) hint_landed++; });
  landed.length = 0;
  board.place_block(hb, R(0, 1, 2, 1), 0.5);
  run(0.25, () => { lifted_mid = lifted_mid || hb.lifted; z_mid = Math.max(z_mid, hb.z_index); });
  check(lifted_mid && z_mid === Board.FLOAT_Z && hint_landed === 0, `подсказка: поднят ${lifted_mid}, z ${z_mid}, сел раньше ${hint_landed}`);
  run(0.4);
  check(hint_landed === 1 && hb.z_index === 0 && !hb.lifted && board.is_full(), `подсказка села ${hint_landed} раз, z ${hb.z_index}`);
  // Сняли посреди полёта — посадка не засчитана.
  board.remove_block(hb); hint_landed = 0;
  board.place_block(hb, R(0, 1, 2, 1), 0.5); run(0.2); board.remove_block(hb); run(0.5);
  check(hint_landed === 0 && hb.z_index === 0, 'снятый посреди полёта блок «сел»');
  board.queue_free(); run(DT);
}

// --- 3. Твин подряд и has_twin_next_to, раскладка
{
  const board = new_board({ cols: 3, rows: 2, numbers: [
    { pos: { x: 0, y: 0 }, value: 2 }, { pos: { x: 1, y: 0 }, value: 2 }, { pos: { x: 2, y: 1 }, value: 2 }] });
  check(board.has_twin_next_to(R(0, 0, 1, 2)) && board.has_twin_next_to(R(1, 0, 1, 2)), 'has_twin_next_to: рядом такое же число');
  check(!board.has_twin_next_to(R(2, 0, 1, 2)) && !board.has_twin_next_to(R(0, 1, 2, 1)) && !board.has_twin_next_to(R(0, 0, 2, 1)),
    'has_twin_next_to: нет двойника / нет числа / двойник внутри');
  board.fit_in(new Vector2(720, 600));
  const s = board.scale.x;
  check(near(s, Board.MAX_SCALE), `маленькое поле: масштаб ${s} (ждали предел ${Board.MAX_SCALE})`);
  board.fit_in(new Vector2(400, 1000));
  const s2 = board.scale.x;
  check(near(s2, (400 - Board.PAD * 2) / 300), `узкая область: масштаб ${s2}`);
  const fr = board.frame_rect_global();
  check(near(fr.position.x, 0, 0.01) && near(fr.size.x, 400, 0.01) && near(fr.position.y + fr.size.y * 0.5, 500, 0.01),
    `рамка поля ${fr.position} ${fr.size} не вписана в 400×1000 по центру`);
  check(near(board._px, 1 / s2) && near(board._cells[0]._px, 1 / s2) && near(Number(board.frame.material.get_shader_parameter('px')), 1 / s2), 'px поля, гнёзд и рамки');
  const c = board.cell_center_global(R(2, 1, 1, 1));
  const back = board.global_to_cell(c), backf = board.global_to_cell_f(c);
  check(back.x === 3 && back.y === 2, `global_to_cell середины (2,1): ${back.x},${back.y} (round от нуля, как в Godot: 2,5 → 3)`);
  check(near(backf.x, 2.5) && near(backf.y, 1.5), `global_to_cell_f: ${backf}`);
  // reparent_keep_global: блок с другого масштаба встаёт на поле без скачка на экране.
  const b = new_block(1, 2); b.position = new Vector2(30, 40); b.scale = new Vector2(0.5, 0.5);
  const gp = b.global_position.clone(), gs = b.get_global_transform().get_scale().x;
  Board.reparent_keep_global(b, board.blocks_root);
  check(b.get_parent() === board.blocks_root && b.global_position.distance_to(gp) < 0.01 && near(b.get_global_transform().get_scale().x, gs),
    `reparent_keep_global: ${b.global_position} (было ${gp})`);
  board.queue_free(); run(DT);
}

// --- 4. Магнит, «щелчок», пульс ореола (_test_juice)
{
  const board = new_board({ cols: 3, rows: 2, numbers: [
    { pos: { x: 0, y: 0 }, value: 2 }, { pos: { x: 2, y: 0 }, value: 4 }] });
  board.fit_in(new Vector2(500, 500));
  run(1.0);
  const bpx = 1.0 / board.scale.x;
  const r = R(0, 0, 1, 2), ncell = board._cells[0];
  board.emphasize_area(2);
  run(Cell.MAGNET_TIME + 0.1);
  check(magnet_problem(board, 2, bpx) === '', `магнит: ${magnet_problem(board, 2, bpx)}`);
  board.show_preview(r, true, 2);
  check(board.ghost.visible && board.ghost.color.is_equal_approx(Palette.color_for(2)) && Number(board.ghost.material.get_shader_parameter('bad')) === 0,
    'призрак допустимого места');
  const m = Board.GHOST_GLOW * bpx;
  check(near(board.ghost.position.x, -m) && near(board.ghost.size.y, 200 + 2 * m), `призрак: поля под свечение ${board.ghost.position} ${board.ghost.size}`);
  board.snap_preview(r, cfg.snap_hop, cfg.snap_time);
  check(board.ghost.scale.x > 1 + cfg.snap_hop * 0.5, `«щелчок»: призрак ×${board.ghost.scale.x}`);
  check(ncell.is_hopping(), '«щелчок»: гнездо не подпрыгнуло');
  let pulse_max = 0, hop_top = 0;
  run(0.45, () => { pulse_max = Math.max(pulse_max, ncell.pulse()); hop_top = Math.min(hop_top, ncell.badge.position.y); });
  check(board.ghost.scale.is_equal_approx(new Vector2(1, 1)) && !ncell.is_hopping(), `после «щелчка» призрак ×${board.ghost.scale.x}`);
  check(hop_top < -(Cell.MAGNET_LIFT + Cell.HOP_LIFT * 0.5) * bpx, `«щелчок»: гнездо поднялось до ${hop_top}`);
  check(magnet_problem(board, 2, bpx) === '', `после «щелчка» магнит: ${magnet_problem(board, 2, bpx)}`);
  check(cfg.pulse_freq <= 0 || pulse_max > 0.3, `ореол не пульсирует: ${pulse_max}`);
  board.show_preview(R(1, 0, 2, 2), false, 2);
  check(board.ghost.color.is_equal_approx(Palette.GHOST_BAD) && Number(board.ghost.material.get_shader_parameter('bad')) === 1, 'призрак «сюда нельзя»');
  board.show_preview(R(2, 1, 2, 2), true);
  check(!board.ghost.visible, 'призрак за полем виден');
  board.clear_preview(); board.clear_emphasis();
  run(Cell.MAGNET_TIME + 0.1);
  check(ncell.pulse() === 0 && !ncell.is_processing() && magnet_problem(board, 0, bpx) === '', `магнит не снят: пульс ${ncell.pulse()}`);
  GameState.reduce_motion = true;
  board.emphasize_area(2); run(0.35);
  check(ncell.pulse() === 0, '«Меньше движения»: ореол пульсирует');
  board.clear_emphasis(); run(Cell.MAGNET_TIME + 0.1);
  GameState.reduce_motion = false;
  // Занятое число не подсвечивается.
  const b = new_block(1, 2); board.place_block(b, r); run(0.3);
  board.emphasize_area(2); run(Cell.MAGNET_TIME + 0.05);
  check(ncell._emphasis === Cell.EMPHASIS_NONE && board._cells[2]._emphasis === Cell.EMPHASIS_DIM, 'занятое число стало магнитом');
  board.clear_emphasis();
  board.queue_free(); run(DT);
}

// --- 5. Причина тупика (_test_dead_alarm, без игры: время от вызова alarm_numbers)
for (const rm of [false, true]) {
  GameState.reduce_motion = rm;
  const tag = rm ? '«Меньше движения»' : 'обычно';
  const board = new_board({ cols: 3, rows: 2, numbers: [
    { pos: { x: 0, y: 0 }, value: 2 }, { pos: { x: 2, y: 0 }, value: 2 }, { pos: { x: 1, y: 1 }, value: 2 }] });
  run(1.0);
  const want = [{ x: 0, y: 0 }, { x: 2, y: 0 }];
  const cells = want.map((p) => board._cells[p.y * 3 + p.x]);
  check(board.alarmed_cells().length === 0, `${tag}: подсветка до вызова`);
  board.alarm_numbers([...want, { x: 9, y: 0 }, { x: 1, y: 0 }]);
  const lit = board.alarmed_cells();
  check(lit.length === 2 && lit[0].x === 0 && lit[1].x === 2, `${tag}: подсвечены ${JSON.stringify(lit)}`);
  check(cells[0].nest.material.get_shader_parameter('alarm_color').is_equal_approx(Palette.GHOST_BAD), `${tag}: цвет трубки`);
  let full_at = -1, off_at = -1, max_scale = 1, max_pulse = 0;
  const total = cfg.alarm_in + cfg.alarm_hold + cfg.alarm_out;
  run(total + 0.4, (t) => {
    if (full_at < 0 && cells[0].alarm_level() >= 0.999) full_at = t;
    if (off_at < 0 && board.alarmed_cells().length === 0) off_at = t;
    for (const c of cells) { max_scale = Math.max(max_scale, c.badge.scale.x); max_pulse = Math.max(max_pulse, c.alarm_pulse()); }
  });
  check(full_at >= 0 && full_at <= cfg.alarm_in + 0.1, `${tag}: подсветка целиком через ${full_at} с (ждали до ${cfg.alarm_in + 0.1})`);
  check(rm ? max_scale <= 1.001 && max_pulse <= 0.001 : max_scale >= 1 + cfg.alarm_pop * 0.6 && max_pulse >= 0.5,
    `${tag}: подскок ×${max_scale.toFixed(3)}, пульс ${max_pulse.toFixed(2)}`);
  check(off_at >= total - 0.1 && off_at <= total + 0.2, `${tag}: погасла через ${off_at} с (ждали ${total})`);
  check(cells[0].alarm_level() === 0 && near(cells[0].badge.scale.x, 1) && !cells[0].is_processing(), `${tag}: после подсветки не всё снято`);
  board.alarm_numbers(want); run(2 * DT);
  board.emphasize_area(2);
  check(board.alarmed_cells().length === 0 && cells[0].alarm_level() === 0 && near(cells[0].badge.scale.x, 1, 0.2), `${tag}: взятый блок не снял подсветку`);
  board.clear_emphasis(); run(Cell.MAGNET_TIME + 0.05);
  board.alarm_numbers(want); run(2 * DT);
  const b = new_block(1, 2); board.place_block(b, R(1, 0, 1, 2));
  check(board.alarmed_cells().length === 0, `${tag}: лёгший блок не снял подсветку`);
  board.remove_block(b); b.queue_free();
  board.alarm_numbers(want); run(2 * DT);
  board.setup({ cols: 2, rows: 1, numbers: [{ pos: { x: 0, y: 0 }, value: 2 }] });
  check(board.alarmed_cells().length === 0 && board._alarmed.length === 0, `${tag}: новый уровень оставил подсветку`);
  board.queue_free(); run(DT);
}
GameState.reduce_motion = false;

// --- 6. Появление уровня (_test_juice_intro: числа после своих ячеек, по диагоналям; рамка вырастает)
for (const rm of [false, true]) {
  GameState.reduce_motion = rm;
  const tag = rm ? '«Меньше движения»' : 'обычно';
  const nums = [{ pos: { x: 0, y: 0 }, value: 3 }, { pos: { x: 2, y: 1 }, value: 3 }, { pos: { x: 3, y: 2 }, value: 2 }, { pos: { x: 1, y: 2 }, value: 4 }];
  const board = new_board({ cols: 4, rows: 3, numbers: nums });
  const cells = board.cells_root.get_children().filter((c) => c instanceof Cell);
  check(cells.length === 4 && cells.every((c) => c.modulate.a === 0), `${tag}: числа видны до появления`);
  const start = cells.map(() => -1);
  let max_rise = 0, min_from = 1, t_end = 0, appear_max = 0;
  const mat = board.frame.material;
  run(3.0, (t) => {
    cells.forEach((c, k) => {
      if (start[k] < 0 && c.modulate.a > 0) start[k] = t;
      max_rise = Math.max(max_rise, c.rise()); min_from = Math.min(min_from, c.scale.x);
    });
    if (cells.some((c) => c.is_appearing())) t_end = t;
    const a = Number(mat.get_shader_parameter('appear'));
    if (a < 100) appear_max = Math.max(appear_max, a);
  });
  const diag = (c) => Math.round(c.position.x / Block.CELL) + Math.round(c.position.y / Block.CELL);
  const intro_end = cfg.intro_cell_step * (4 + 3) + cfg.intro_number_delay + cfg.intro_number_time;
  check(t_end <= intro_end + 0.1, `${tag}: числа доигрывают за ${t_end.toFixed(2)} с (ждали ≈ ${intro_end.toFixed(2)})`);
  if (rm) check(max_rise === 0 && min_from === 1, `${tag}: числа прыгали (${max_rise}, ×${min_from})`);
  else check(max_rise >= cfg.intro_number_rise * 0.95 && min_from <= cfg.intro_number_from + 0.02,
    `${tag}: подъём ${max_rise.toFixed(1)} из ${cfg.intro_number_rise}, ×${min_from.toFixed(2)} (ждали ×${cfg.intro_number_from})`);
  let diag_bad = '';
  for (let a = 0; a < cells.length; a++) {
    if (start[a] < cfg.intro_number_delay - 0.03) diag_bad = `число ${cells[a].value} раньше своей ячейки (${start[a]})`;
    for (let b = 0; b < cells.length; b++) {
      if (diag(cells[a]) + 2 <= diag(cells[b]) && start[a] > start[b] + 0.02) diag_bad = `число ${cells[a].value} позже ${cells[b].value}`;
    }
  }
  check(diag_bad === '', `${tag}: ${diag_bad}`);
  const rest_bad = cells.filter((c) => c.is_appearing() || c.rise() !== 0 || !c.scale.is_equal_approx(new Vector2(1, 1)) || c.modulate.a !== 1
    || !c.position.is_equal_approx(c._home) || c.position.x % Block.CELL !== 0 || c.position.y % Block.CELL !== 0);
  check(rest_bad.length === 0, `${tag}: не доиграло до места: ${rest_bad.map((c) => c.value)}`);
  check(Number(mat.get_shader_parameter('appear')) === 100 && appear_max >= cfg.intro_cell_step * 7,
    `${tag}: рамка: appear ${mat.get_shader_parameter('appear')}, до ${appear_max}`);
  // Повторное появление посреди подъёма — с того же места.
  if (!rm) {
    board.fit_in(new Vector2(600, 600));
    const c0 = cells[0]; c0.appear(0); run(0.05); c0.appear(0); run(1.0);
    check(c0.position.is_equal_approx(new Vector2(0, 0)) && c0.rise() === 0, `повторный appear сдвинул число: ${c0.position}`);
  }
  board.queue_free(); run(DT);
}
GameState.reduce_motion = false;

// --- 7. Тупик: поле темнеет и возвращается (dim_flash)
{
  const board = new_board({ cols: 2, rows: 1, numbers: [{ pos: { x: 0, y: 0 }, value: 2 }] });
  board.modulate = new (board.modulate.constructor)(0.5, 0.5, 0.5, 1);
  board.dim_flash();
  let max_dim = 0, layer_ok = true;
  run(cfg.dead_dim_in + cfg.dead_dim_hold + cfg.dead_dim_out + 0.2, () => {
    max_dim = Math.max(max_dim, board.dimmed());
    const k = 1 - board.dimmed();
    layer_ok = layer_ok && near(board.cells_root.modulate.r, k, 1e-4) && near(board.frame.modulate.b, Math.min(1, k + 0.35 * board.dimmed()), 1e-4);
  });
  check(max_dim >= cfg.dead_dim * 0.95 && max_dim <= cfg.dead_dim + 0.001 && board.dimmed() === 0, `тупик: темнее на ${max_dim} (ждали ${cfg.dead_dim})`);
  check(layer_ok && near(board.modulate.r, 0.5), 'тупик: темнеют слои поля, свой modulate поля не тронут');
  board.dim_flash(); run(0.05);
  board.setup({ cols: 2, rows: 1, numbers: [{ pos: { x: 0, y: 0 }, value: 2 }] });
  check(board.dimmed() === 0 && board.cells_root.modulate.r === 1, 'новый уровень оставил поле тёмным');
  board.queue_free(); run(DT);
}

// --- 8. Волна по линии (flash_line) и победы (celebrate)
for (const rm of [false, true]) {
  GameState.reduce_motion = rm;
  const tag = rm ? '«Меньше движения»' : 'обычно';
  const board = new_board({ cols: 3, rows: 2, numbers: [
    { pos: { x: 0, y: 0 }, value: 2 }, { pos: { x: 1, y: 0 }, value: 2 }, { pos: { x: 2, y: 0 }, value: 2 }] });
  run(1.0);
  const blocks = [0, 1, 2].map((x) => { const b = new_block(1, 2); board.place_block(b, R(x, 0, 1, 2)); return b; });
  run(0.5);
  check(board.is_full() && board.completed_lines(R(0, 0, 1, 2)).length === 3, `${tag}: линии полного поля`);
  const line = R(0, 0, 3, 1);
  const fx = board.flash_line(line, 0.0, R(0, 0, 1, 2), 1);
  const peak = Math.min(Math.max(cfg.line_wave_strength + cfg.combo_wave, 0), 1);
  check(fx instanceof LineFlash && fx.get_parent() === board.fx_root && fx.size.x === 300 && fx.size.y === 100, `${tag}: узел волны линии`);
  check(near(fx.arrival(new Vector2(50, 50)), 0) && near(fx.arrival(new Vector2(300, 50)), cfg.line_wave_time)
    && near(fx.peak, rm ? Math.min(peak, cfg.reduced_wave) : peak), `${tag}: волна из блока, до конца за line_wave_time, сила ${fx.peak}`);
  const parts = fx._mat.get_shader_parameter('parts');
  check(fx._mat.get_shader_parameter('part_count') === 3 && parts[1][0] === 100 && parts[1][3] === 200, `${tag}: свет только в блоках: ${JSON.stringify(parts)}`);
  const flash_at = blocks.map(() => -1);
  let strength_max = 0, front_max = 0;
  run(cfg.line_wave_time + cfg.line_fade + 0.2, (t) => {
    strength_max = Math.max(strength_max, fx.strength); front_max = Math.max(front_max, fx.front);
    blocks.forEach((b, k) => { if (flash_at[k] < 0 && Number(b.shape.material.get_shader_parameter('flash')) > 0) flash_at[k] = t; });
  });
  check(near(strength_max, fx.peak) && near(front_max, 250, 0.5) && !fx.is_playing() && fx._freed, `${tag}: волна линии: сила ${strength_max}, фронт ${front_max}, удалена ${fx._freed}`);
  check(flash_at[0] >= 0 && flash_at[0] <= flash_at[1] && flash_at[1] <= flash_at[2] && flash_at[2] <= cfg.line_wave_time + 0.05,
    `${tag}: блоки вспыхивают по ходу волны: ${flash_at.map((v) => v.toFixed(2))}`);
  const ww = board.celebrate(R(2, 0, 1, 2));
  check(ww instanceof WinWave && near(ww.reach(), new Vector2(250, 100).distance_to(new Vector2(0, 0)), 1e-6) && near(ww.arrival(new Vector2(250, 100)), 0),
    `${tag}: волна победы из последнего блока: reach ${ww.reach()}`);
  const wc = ww._mat.get_shader_parameter('cells'), grid = ww._mat.get_shader_parameter('grid');
  check(grid.x === 3 && grid.y === 2 && wc.length === WinWave.MAX_CELLS && wc[4].join() === '1,0,1,2' && wc[6].join() === '0,0,0,0', `${tag}: клетки блоков в шейдере победы`);
  check(near(ww.peak, rm ? Math.min(cfg.win_wave_strength, cfg.reduced_wave) : Math.min(cfg.win_wave_strength, 1)), `${tag}: сила волны победы ${ww.peak}`);
  let wfront = 0;
  run(cfg.win_wave_time + cfg.win_fade + 0.2, () => { wfront = Math.max(wfront, ww.front); });
  check(near(wfront, ww.reach(), 0.5) && ww._freed, `${tag}: волна победы дошла до угла (${wfront}) и удалилась`);
  board.queue_free(); run(DT);
}
GameState.reduce_motion = false;

// --- 9. Знаки механик рисуются (CellMark._draw): плитка, рамка цветной, заклёпки
{
  const hole = new CellMark(CellMark.Kind.HOLE), tint = new CellMark(CellMark.Kind.TINT, 4), pin = new CellMark(CellMark.Kind.PIN, 0, { x: 2, y: 1 });
  check(hole.size.x === Block.CELL && pin.size.x === 2 * Block.CELL && pin.size.y === Block.CELL && hole.mouse_filter === 2, 'размеры знаков');
  const ir = CellMark.icon_rect(new Vector2(50, 50), 92);
  check(near(ir.size.x, 92 / CellMark.ICON_FIT) && near(ir.position.x + ir.size.x / 2, 50), 'icon_rect: поля PNG вокруг видимой части');
  for (const m of [hole, tint, pin]) { root.add_child(m); }
  let drew = true;
  for (const m of [hole, tint, pin]) { try { m._cmds = []; m._draw(); } catch (e) { drew = false; console.log(e); } }
  check(drew, 'знаки механик не рисуются');
  for (const m of [hole, tint, pin]) m.queue_free();
  run(DT);
}

console.log(`board: ${ok} ok, ${bad} fail`);
if (bad) process.exit(1);
