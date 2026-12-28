// Порт scenes/game/board.gd (class_name Board, сцена board.tscn): поле клеток. Ячейки и рамку рисует шейдер Frame,
// гнёзда чисел — Cell (только на клетках с числом), блоки — дети Blocks, эффекты — Fx (волна линии, победы).
// Клетки — Vector2i {x, y}, прямоугольники в клетках — Rect2i {x, y, w, h} (src/core/geom.js).
// _occupant: null — свободно, HOLE — препятствие (19.3), Block — блок (закреплённый — из _pinned).
import { Control, MOUSE_FILTER_IGNORE } from '../../gd/control.js';
import { preload } from '../../gd/resources.js';
import { register_script } from '../../gd/scene.js';
import { Vector2, Rect2, gdRound, clampf } from '../../gd/math.js';
import { EASE_IN, EASE_IN_OUT, EASE_OUT, TRANS_BACK, TRANS_QUAD, TRANS_SINE } from '../../gd/tween.js';
import { is_instance_valid } from '../../gd/node.js';
import { Signal } from '../../core/signal.js';
import { Color } from '../../core/color.js';
import { GameState } from '../../autoload/game_state.js';
import { Palette } from '../../scripts/palette.js';
import { ShikakuSolver } from '../../scripts/shikaku_solver.js';
import { Tutorial } from '../../scripts/tutorial.js';
import { Block } from './block.js';
import { Cell } from './cell.js';
import { CellMark } from './cell_mark.js';
import { Juice } from './juice.js';
import { LineFlash } from './line_flash.js';
import { WinWave } from './win_wave.js';

const CELL = Block.CELL;
const PAD = 26.0, RIM = 15.0, FRAME_DEPTH = 12.0, FRAME_MARGIN = 72.0, GHOST_GLOW = 28.0, MAX_SCALE = 1.35, FLOAT_Z = 1;
const HOLE = 'hole';
const kill = (t) => { if (t && t.is_valid()) t.kill(); };
const ONE = (k = 1) => new Vector2(k, k);
const R = (x = 0, y = 0, w = 0, h = 0) => ({ x, y, w, h });
const has_area = (r) => r.w > 0 && r.h > 0;
const r_inter = (a, b) => {
  const x0 = Math.max(a.x, b.x), y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.w, b.x + b.w), y1 = Math.min(a.y + a.h, b.y + b.h);
  return x1 <= x0 || y1 <= y0 ? R() : R(x0, y0, x1 - x0, y1 - y0);
};
const r_has = (r, p) => p.x >= r.x && p.y >= r.y && p.x < r.x + r.w && p.y < r.y + r.h;
const r_eq = (a, b) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
const SCENES = {};
const scene = (n) => SCENES[n] || (SCENES[n] = preload(`res://scenes/game/${n}.tscn`));

export class Board extends Control {
  static _gd_class = 'Control';
  static CELL = CELL; static PAD = PAD; static RIM = RIM; static FRAME_DEPTH = FRAME_DEPTH; static FRAME_MARGIN = FRAME_MARGIN;
  static GHOST_GLOW = GHOST_GLOW; static MAX_SCALE = MAX_SCALE; static FLOAT_Z = FLOAT_Z; static HOLE = HOLE;
  static get CELL_SCENE() { return scene('cell'); }
  static get LINE_FLASH_SCENE() { return scene('line_flash'); }
  static get WIN_WAVE_SCENE() { return scene('win_wave'); }
  static get BLOCK_SCENE() { return scene('block'); }

  constructor() {
    super();
    this.landed = new Signal(); // (block, r) блок встал на место (после анимации посадки)
    this.frame = null; this.cells_root = null; this.ghost = null; this.blocks_root = null; this.fx_root = null;
    this.max_scale = MAX_SCALE;
    this.cols = 0;
    this.rows = 0;
    this._cells = [];
    this._values = [];
    this._occupant = [];
    this._blocks = new Map(); // Block -> Rect2i (порядок вставки, как Dictionary)
    this._tints = new Map();
    this._pinned = [];
    this._alarmed = [];
    this._px = 1.0;
    this._ghost_rect = R();
    this._appear_tween = null;
    this._dim_tween = null;
    this._dim = 0.0;
    this._snap_tween = null;
  }

  _ready() {
    this.frame = this.get_node('Frame');
    this.cells_root = this.get_node('Cells');
    this.ghost = this.get_node('Ghost');
    this.blocks_root = this.get_node('Blocks');
    this.fx_root = this.get_node('Fx');
  }

  setup(data) {
    kill(this._dim_tween);
    this._set_dim(0.0);
    for (const root of [this.cells_root, this.blocks_root, this.fx_root]) {
      for (const child of root.get_children()) {
        root.remove_child(child);
        child.queue_free();
      }
    }
    this._cells = [];
    this._blocks.clear();
    this._pinned = [];
    this._alarmed = []; // гнёзда уже удалены
    this.clear_preview();
    this.cols = data.cols;
    this.rows = data.rows;
    const cols = this.cols, rows = this.rows;
    this._values = new Array(cols * rows).fill(0);
    this._occupant = new Array(cols * rows).fill(null);
    for (const n of data.numbers) this._values[n.pos.y * cols + n.pos.x] = n.value;
    this._tints = ShikakuSolver.rules_of(data).tints;
    this._cells = new Array(cols * rows).fill(null);
    const c = Juice.shared_config();
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (this._values[y * cols + x] === 0) continue;
        const cell = Board.CELL_SCENE.instantiate();
        this.cells_root.add_child(cell);
        cell.position = new Vector2(x * CELL, y * CELL);
        this._cells[y * cols + x] = cell;
        cell.set_value(this._values[y * cols + x]);
      }
    }
    this._setup_mechanics(data);
    this._update_frame();
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const cell = this._cells[y * cols + x];
        if (cell != null) cell.appear(c.intro_cell_step * (x + y) + c.intro_number_delay);
      }
    }
    this._play_appear();
  }

  // Механики 19.3: препятствия и цветные клетки — знаки CellMark в Cells, закреплённые блоки — Block в Blocks.
  _setup_mechanics(data) {
    const c = Juice.shared_config();
    const cols = this.cols;
    const marks = [];
    for (const h of data.holes || []) {
      this._occupant[h.y * cols + h.x] = HOLE;
      const mark = new CellMark(CellMark.Kind.HOLE);
      mark.position = new Vector2(h.x * CELL, h.y * CELL);
      marks.push(mark);
    }
    for (const t of data.tints || []) {
      const mark = new CellMark(CellMark.Kind.TINT, Math.trunc(t.value));
      mark.position = new Vector2(t.pos.x * CELL, t.pos.y * CELL);
      marks.push(mark);
    }
    for (const mark of marks) {
      this.cells_root.add_child(mark);
      const at = { x: Math.trunc(mark.position.x / CELL), y: Math.trunc(mark.position.y / CELL) };
      mark.modulate.a = 0.0;
      mark.create_tween().tween_property(mark, 'modulate:a', 1.0, 0.2).set_delay(c.intro_cell_step * (at.x + at.y));
    }
    for (const r of data.pinned || []) {
      const b = Board.BLOCK_SCENE.instantiate();
      b.cells = { x: r.w, y: r.h };
      b.show_number = false;
      b.fixed_color = Palette.PINNED;
      b.mouse_filter = MOUSE_FILTER_IGNORE;
      this.blocks_root.add_child(b);
      b.position = new Vector2(r.x * CELL, r.y * CELL);
      b.add_child(new CellMark(CellMark.Kind.PIN, 0, { x: r.w, y: r.h }));
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) this._occupant[y * cols + x] = b;
      this._pinned.push(b);
      b.modulate.a = 0.0;
      b.create_tween().tween_property(b, 'modulate:a', 1.0, 0.25).set_delay(c.intro_cell_step * (r.x + r.y));
    }
  }

  // Клетка занята правилами механик (препятствие или закреплённый блок); за полем — false.
  is_blocked(c) {
    if (c.x < 0 || c.y < 0 || c.x >= this.cols || c.y >= this.rows) return false;
    const o = this._occupant[c.y * this.cols + c.x];
    return o === HOLE || (o instanceof Block && this._pinned.includes(o));
  }

  pinned_blocks() { return this._pinned; }

  // Тупик (14.6c): поле на миг темнеет (dead_dim) и возвращается.
  dim_flash() {
    const c = Block.cfg();
    kill(this._dim_tween);
    const t = this._dim_tween = this.create_tween();
    t.tween_method((v) => this._set_dim(v), this._dim, c.dead_dim, Math.max(c.dead_dim_in, 0.01)).set_trans(TRANS_QUAD).set_ease(EASE_OUT);
    if (c.dead_dim_hold > 0.0) t.tween_interval(c.dead_dim_hold);
    t.tween_method((v) => this._set_dim(v), c.dead_dim, 0.0, Math.max(c.dead_dim_out, 0.01)).set_trans(TRANS_SINE).set_ease(EASE_IN_OUT);
  }

  dimmed() { return this._dim; }

  _set_dim(v) {
    this._dim = v;
    const k = 1.0 - v;
    // Слои поля, а не само поле: board.modulate держит притушенное поле обучения (TutorialCoach).
    for (const layer of [this.frame, this.cells_root, this.blocks_root]) layer.modulate = new Color(k, k, Math.min(1.0, k + 0.35 * v));
  }

  _play_appear() {
    const mat = this.frame.material;
    if (mat == null) return;
    kill(this._appear_tween);
    const step = Juice.shared_config().intro_cell_step;
    const duration = step * (this.cols + this.rows) + 0.4;
    mat.set_shader_parameter('appear_step', step);
    mat.set_shader_parameter('appear', 0.0);
    const t = this._appear_tween = this.create_tween();
    t.tween_method((v) => mat.set_shader_parameter('appear', v), 0.0, duration, duration);
    t.tween_callback(() => mat.set_shader_parameter('appear', 100.0));
  }

  _update_frame() {
    const s = this.scale.x;
    this._px = s > 0.01 ? 1.0 / s : 1.0;
    const px = this._px;
    const grid = new Vector2(this.cols * CELL, this.rows * CELL);
    const m = (FRAME_MARGIN + PAD) * px;
    this.frame.position = new Vector2(-m, -m);
    this.frame.size = new Vector2(grid.x + 2.0 * m, grid.y + 2.0 * m + FRAME_DEPTH * px);
    const mat = this.frame.material;
    if (mat) {
      mat.set_shader_parameter('frame_size', this.frame.size);
      mat.set_shader_parameter('grid', new Vector2(this.cols, this.rows));
      mat.set_shader_parameter('px', px);
      mat.set_shader_parameter('margin', FRAME_MARGIN);
      mat.set_shader_parameter('pad', PAD);
      mat.set_shader_parameter('rim', RIM);
      mat.set_shader_parameter('lip', FRAME_DEPTH);
    }
    const gmat = this.ghost.material;
    if (gmat) gmat.set_shader_parameter('px', px);
    if (this.ghost.visible) this._place_ghost(); // поля под свечение — в логических px
    for (const cell of this._cells) if (cell != null) cell.set_px(px);
  }

  // Вписать поле в область area_size (px родителя): масштаб не больше max_scale, по центру, рамка влезает.
  fit_in(area_size) {
    if (this.cols === 0) return;
    const grid = new Vector2(this.cols * CELL, this.rows * CELL);
    const frame_add = new Vector2(PAD * 2.0, PAD * 2.0 + FRAME_DEPTH);
    const avail = area_size.sub(frame_add);
    let s = Math.min(Math.min(avail.x / grid.x, avail.y / grid.y), this.max_scale);
    s = Math.max(s, 0.05);
    this.scale = ONE(s);
    this.position = area_size.sub(grid.mul(s).add(frame_add)).mul(0.5).add(ONE(PAD));
    this._update_frame();
  }

  // Рамка поля на экране (глобальные px): сетка + PAD со всех сторон и FRAME_DEPTH снизу.
  frame_rect_global() {
    const gs = this.get_global_transform().get_scale().x;
    const k = gs * this._px;
    const grid = new Vector2(this.cols * CELL * gs, this.rows * CELL * gs);
    const gp = this.global_position;
    return new Rect2(gp.x - PAD * k, gp.y - PAD * k, grid.x + PAD * 2.0 * k, grid.y + (PAD * 2.0 + FRAME_DEPTH) * k);
  }

  global_to_cell(global_point) {
    const local = this.get_global_transform().affine_inverse().xform(global_point);
    return { x: gdRound(local.x / CELL), y: gdRound(local.y / CELL) };
  }

  global_to_cell_f(global_point) {
    return this.get_global_transform().affine_inverse().xform(global_point).div(CELL);
  }

  // Блок площади area в руке: числа той же площади (и «?») — магниты, остальные приглушены, занятые — как есть.
  emphasize_area(area) {
    this.clear_alarm();
    for (let i = 0; i < this._cells.length; i++) {
      const v = this._values[i];
      if (v === 0 || this._cells[i] == null) continue;
      if (this._occupant[i] != null) this._cells[i].set_emphasis(Cell.EMPHASIS_NONE);
      else if (v === area || v === ShikakuSolver.ANY) this._cells[i].set_emphasis(Cell.EMPHASIS_MATCH);
      else this._cells[i].set_emphasis(Cell.EMPHASIS_DIM);
    }
  }

  clear_emphasis() {
    for (const cell of this._cells) if (cell != null) cell.set_emphasis(Cell.EMPHASIS_NONE);
  }

  // Причина тупика (20.2): подсветить числа cells, которым больше негде встать (свободные, с гнездом).
  alarm_numbers(cells) {
    this.clear_alarm();
    for (const p of cells) {
      if (p.x < 0 || p.y < 0 || p.x >= this.cols || p.y >= this.rows) continue;
      const i = p.y * this.cols + p.x;
      if (this._cells[i] == null || this._occupant[i] != null) continue;
      this._cells[i].alarm();
      this._alarmed.push({ x: p.x, y: p.y });
    }
  }

  clear_alarm() {
    for (const p of this._alarmed) {
      const cell = this._cells[p.y * this.cols + p.x];
      if (cell != null) cell.clear_alarm();
    }
    this._alarmed = [];
  }

  alarmed_cells() {
    const res = [];
    for (const p of this._alarmed) {
      const cell = this._cells[p.y * this.cols + p.x];
      if (cell != null && cell.is_alarmed()) res.push({ x: p.x, y: p.y });
    }
    return res;
  }

  // Середина прямоугольника r (клетки) на экране, глобальные px.
  cell_center_global(r) {
    const local = new Vector2((r.x + r.w * 0.5) * CELL, (r.y + r.h * 0.5) * CELL);
    return this.get_global_transform().xform(local);
  }

  is_inside(r) { return r.x >= 0 && r.y >= 0 && r.x + r.w <= this.cols && r.y + r.h <= this.rows; }

  is_free(r) {
    if (!this.is_inside(r)) return false;
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (this._occupant[y * this.cols + x] != null) return false;
    return true;
  }

  // Можно ли поставить блок r: внутри, свободно, ровно одно число, площадь совпадает (или «?»), цветные клетки — его.
  check_rect(r) {
    if (!this.is_inside(r)) return false;
    let count = 0, found = 0;
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        const i = y * this.cols + x;
        if (this._occupant[i] != null) return false;
        if (this._values[i] !== 0) {
          count += 1;
          found = this._values[i];
          if (count > 1) return false;
        }
      }
    }
    return count === 1 && (found === r.w * r.h || found === ShikakuSolver.ANY) && ShikakuSolver.tint_ok(r, this._tints);
  }

  // Почему нельзя поставить r (Tutorial.Issue): то же, что check_rect, но с причиной.
  rect_issue(r) {
    const I = Tutorial.Issue;
    if (!this.is_inside(r)) return I.OUTSIDE;
    let count = 0, found = 0;
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        const i = y * this.cols + x;
        if (this._occupant[i] != null) return this.is_blocked({ x, y }) ? I.BLOCKED : I.OCCUPIED;
        if (this._values[i] !== 0) { count += 1; found = this._values[i]; }
      }
    }
    if (count === 0) return I.NO_NUMBER;
    if (count > 1) return I.MANY_NUMBERS;
    if (found !== r.w * r.h && found !== ShikakuSolver.ANY) return I.WRONG_SIZE;
    return ShikakuSolver.tint_ok(r, this._tints) ? I.OK : I.WRONG_COLOR;
  }

  // Первое число внутри r (0 — нет).
  number_in(r) {
    if (!this.is_inside(r)) return 0;
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      const v = this._values[y * this.cols + x];
      if (v !== 0) return v;
    }
    return 0;
  }

  // Рядом с числом в r (вне r) — такое же число.
  has_twin_next_to(r) {
    const at = this._number_cell_in(r);
    if (at.x < 0) return false;
    const c = { x: r.x + at.x, y: r.y + at.y };
    const v = this._values[c.y * this.cols + c.x];
    for (const d of [{ x: -1, y: 0 }, { x: 1, y: 0 }, { x: 0, y: -1 }, { x: 0, y: 1 }]) {
      const n = { x: c.x + d.x, y: c.y + d.y };
      if (n.x >= 0 && n.y >= 0 && n.x < this.cols && n.y < this.rows && !r_has(r, n) && this._values[n.y * this.cols + n.x] === v) return true;
    }
    return false;
  }

  // Блок dims (клетки {x, y}) встаёт хоть куда-то (в любом повороте).
  can_fit_anywhere(dims) {
    for (const d of [{ x: dims.x, y: dims.y }, { x: dims.y, y: dims.x }]) {
      for (let y = 0; y <= this.rows - d.y; y++) for (let x = 0; x <= this.cols - d.x; x++) {
        if (this.check_rect(R(x, y, d.x, d.y))) return true;
      }
    }
    return false;
  }

  // Призрак места: цвет площади (area > 0 — площадь блока в руке) или «сюда нельзя».
  show_preview(r, valid, area = -1) {
    if (!this.is_inside(r)) { this.clear_preview(); return; }
    const a = area > 0 ? area : r.w * r.h;
    this._ghost_rect = R(r.x, r.y, r.w, r.h);
    this.ghost.color = valid ? Palette.color_for(a) : Palette.GHOST_BAD;
    const mat = this.ghost.material;
    if (mat) mat.set_shader_parameter('bad', valid ? 0.0 : 1.0);
    this._place_ghost();
    this.ghost.visible = true;
  }

  _place_ghost() {
    const m = GHOST_GLOW * this._px;
    const g = this._ghost_rect;
    this.ghost.position = new Vector2(g.x * CELL - m, g.y * CELL - m);
    this.ghost.size = new Vector2(g.w * CELL + 2.0 * m, g.h * CELL + 2.0 * m);
    const mat = this.ghost.material;
    if (mat) {
      mat.set_shader_parameter('rect_size', new Vector2(g.w * CELL, g.h * CELL));
      mat.set_shader_parameter('margin', m);
      mat.set_shader_parameter('px', this._px);
    }
  }

  clear_preview() {
    this.ghost.visible = false;
    kill(this._snap_tween);
    this.ghost.scale = ONE();
  }

  // «Щелчок» места (14.2): призрак ×(1 + hop) и обратно за time, гнездо числа под ним подпрыгивает.
  snap_preview(r, hop, time) {
    if (!this.ghost.visible || hop <= 0.0 || time <= 0.0) return;
    kill(this._snap_tween);
    this.ghost.pivot_offset = this.ghost.size.mul(0.5);
    this.ghost.scale = ONE(1.0 + hop);
    const j = Juice.of(this);
    const t = this._snap_tween = j != null ? j.tween(this) : this.create_tween();
    t.tween_property(this.ghost, 'scale', ONE(), time).set_trans(TRANS_BACK).set_ease(EASE_OUT);
    const n = this._number_cell_in(r);
    if (n.x >= 0) {
      const cell = this._cells[(r.y + n.y) * this.cols + r.x + n.x];
      if (cell != null) cell.hop(hop, time);
    }
  }

  // Поставить блок в r. float_time > 0 — подсказка: блок плывёт поднятым (FLOAT_Z) и ложится в конце.
  place_block(block, r, float_time = 0.0) {
    r = R(r.x, r.y, r.w, r.h);
    this.clear_alarm(); // 20.2: поле изменилось — прежняя причина тупика больше не о нём
    Board.reparent_keep_global(block, this.blocks_root);
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) this._occupant[y * this.cols + x] = block;
    this._blocks.set(block, r);
    block.modulate = new Color(1, 1, 1, 1);
    this._sort_block(block, r);
    const n = this._number_cell_in(r);
    const to = new Vector2(r.x * CELL, r.y * CELL);
    if (float_time <= 0.0) {
      block.end_slide();
      block.number_cell = n;
      block.set_lifted(false, 0.12); // тень снова «лежит»
      const fly = Block.cfg().land_time;
      const t = block.new_move_tween().set_parallel();
      t.tween_property(block, 'position', to, fly).set_trans(TRANS_QUAD).set_ease(EASE_IN);
      t.tween_property(block, 'scale', ONE(), fly).set_trans(TRANS_QUAD).set_ease(EASE_OUT);
      t.chain().tween_callback(() => this._on_landed(block, r));
      return;
    }
    block.z_index = FLOAT_Z;
    const ft = block.new_move_tween();
    ft.tween_callback(() => this._float_start(block, n));
    ft.tween_property(block, 'position', to, float_time).set_trans(TRANS_SINE).set_ease(EASE_IN_OUT);
    ft.parallel().tween_property(block, 'scale', ONE(), float_time).set_trans(TRANS_SINE).set_ease(EASE_IN_OUT);
    ft.parallel().tween_callback(() => block.set_lifted(false, 0.12)).set_delay(Math.max(float_time - 0.12, 0.0));
    ft.tween_callback(() => this._float_landed(block, r));
  }

  // Сессия 49: блок сразу на месте r — без полёта, удара, звука и сигнала landed. Восстановление поля попытки при
  // возврате на уровень (Game._restore_field).
  place_block_now(block, r) {
    r = R(r.x, r.y, r.w, r.h);
    Board.reparent_keep_global(block, this.blocks_root);
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) this._occupant[y * this.cols + x] = block;
    this._blocks.set(block, r);
    block.modulate = new Color(1, 1, 1, 1);
    this._sort_block(block, r);
    block.end_slide();
    block.number_cell = this._number_cell_in(r);
    block.set_lifted(false, 0.0);
    block.z_index = 0;
    block.position = new Vector2(r.x * CELL, r.y * CELL);
    block.scale = ONE();
  }

  _float_start(block, number_cell) {
    block.end_slide();
    block.number_cell = number_cell;
    block.set_lifted(true, 0.12);
  }

  _float_landed(block, r) {
    block.z_index = 0;
    this._on_landed(block, r);
  }

  // Блок стоит на поле именно в r.
  holds(block, r) {
    return is_instance_valid(block) && this._blocks.has(block) && r_eq(this._blocks.get(block), r);
  }

  _on_landed(block, r) {
    const cur = this._blocks.get(block);
    if (!is_instance_valid(block) || cur == null || !r_eq(cur, r)) return;
    block.squash();
    block.close_number();
    this.landed.emit(block, r);
  }

  // Клетка числа внутри r относительно r.position; (-1, -1) — числа нет.
  _number_cell_in(r) {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      if (this.is_inside(R(x, y, 1, 1)) && this._values[y * this.cols + x] !== 0) return { x: x - r.x, y: y - r.y };
    }
    return { x: -1, y: -1 };
  }

  // Порядок детей Blocks — по рядам, затем по столбцам: нижние блоки рисуются поверх верхних (тень вниз).
  _sort_block(block, r) {
    for (const child of this.blocks_root.get_children()) {
      if (child === block || !this._blocks.has(child)) continue;
      const cr = this._blocks.get(child);
      if (cr.y > r.y || (cr.y === r.y && cr.x > r.x)) {
        this.blocks_root.move_child(block, child.get_index());
        return;
      }
    }
  }

  remove_block(block) {
    if (!this._blocks.has(block)) return;
    const r = this._blocks.get(block);
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) this._occupant[y * this.cols + x] = null;
    this._blocks.delete(block);
    block.unmerge();
    block.z_index = 0; // сняли посреди полёта подсказки
  }

  is_full() {
    for (const o of this._occupant) if (o == null) return false;
    return true;
  }

  // Ряды и столбцы через r, которые теперь заполнены целиком (Rect2i линий).
  completed_lines(r) {
    const lines = [];
    for (let y = r.y; y < r.y + r.h; y++) {
      let full = true;
      for (let x = 0; x < this.cols; x++) if (this._occupant[y * this.cols + x] == null) { full = false; break; }
      if (full) lines.push(R(0, y, this.cols, 1));
    }
    for (let x = r.x; x < r.x + r.w; x++) {
      let full = true;
      for (let y = 0; y < this.rows; y++) if (this._occupant[y * this.cols + x] == null) { full = false; break; }
      if (full) lines.push(R(x, 0, 1, this.rows));
    }
    return lines;
  }

  // Волна по закрытой линии (14.4) из блока from (его часть на линии), блоки линии вспыхивают, когда до них дошёл фронт.
  flash_line(line, delay, from = R(), power = 0) {
    const fx = Board.LINE_FLASH_SCENE.instantiate();
    this.fx_root.add_child(fx);
    fx.position = new Vector2(line.x * CELL, line.y * CELL);
    fx.size = new Vector2(line.w * CELL, line.h * CELL);
    const src = has_area(from) ? r_inter(from, line) : R();
    let origin = fx.size.mul(0.5);
    if (has_area(src)) origin = new Vector2((src.x - line.x + src.w * 0.5) * CELL, (src.y - line.y + src.h * 0.5) * CELL);
    const parts = [];
    for (const br of this._blocks.values()) {
      if (has_area(r_inter(br, line))) parts.push(new Rect2((br.x - line.x) * CELL, (br.y - line.y) * CELL, br.w * CELL, br.h * CELL));
    }
    fx.play(delay, origin, power, parts);
    const c = Block.cfg();
    let amount = c.line_block_flash + c.combo_flash * Math.max(power, 0);
    if (GameState.reduce_motion) amount = Math.min(amount, c.reduced_wave);
    for (const [b, br] of this._blocks) {
      const part = r_inter(br, line);
      if (has_area(part)) {
        const mid = new Vector2((part.x - line.x + part.w * 0.5) * CELL, (part.y - line.y + part.h * 0.5) * CELL);
        b.flash(delay + fx.arrival(mid), amount);
      }
    }
    return fx;
  }

  // Победа (14.5): кольцо света по полю из последнего блока from; блоки вспыхивают, подпрыгивают и сливаются (мозаика).
  celebrate(from = R()) {
    const fx = Board.WIN_WAVE_SCENE.instantiate();
    this.fx_root.add_child(fx);
    fx.position = new Vector2(0, 0);
    fx.size = new Vector2(this.cols * CELL, this.rows * CELL);
    let origin = fx.size.mul(0.5);
    if (has_area(from)) origin = new Vector2((from.x + from.w * 0.5) * CELL, (from.y + from.h * 0.5) * CELL);
    const rects = [...this._blocks.values()];
    fx.play(0.0, origin, rects, { x: this.cols, y: this.rows });
    const c = Block.cfg();
    let amount = c.win_block_flash;
    if (GameState.reduce_motion) amount = Math.min(amount, c.reduced_wave);
    for (const [block, br] of this._blocks) {
      const at = fx.arrival(new Vector2((br.x + br.w * 0.5) * CELL, (br.y + br.h * 0.5) * CELL));
      block.flash(at, amount);
      if (!r_eq(br, from) && !GameState.reduce_motion && c.win_block_pop > 0.0) block.pop(c.win_block_pop, at);
      if (c.win_mosaic) block.merge(at + c.win_merge_delay);
    }
    return fx;
  }

  // Перенести узел к новому родителю, сохранив место и масштаб на экране.
  static reparent_keep_global(node, new_parent) {
    const gpos = node.global_position;
    const gscale = node.get_global_transform().get_scale();
    if (node.get_parent()) node.get_parent().remove_child(node);
    new_parent.add_child(node);
    const pscale = new_parent.get_global_transform().get_scale();
    node.scale = gscale.div(pscale);
    node.global_position = gpos;
  }
}
register_script('res://scenes/game/board.gd', Board);
