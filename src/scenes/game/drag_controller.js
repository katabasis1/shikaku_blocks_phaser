// Порт scenes/game/drag_controller.gd (class_name DragController extends Node): перетаскивание блока из лотка на
// поле — нажатие на слот, «подъём» блока (×1,08, тень «поднят»), поворот на лету (ПКМ, колесо, R/пробел, второй
// палец), магнит к допустимому месту рядом и примерка каждой клетки (Fit). Магнит честный (20.1a): место за игрока
// он выбирает, только если рядом оно одно. Ход не делает сам: верное место отдаёт сигналом dropped, его ставит Game;
// о неудаче (returned), цели под блоком (hover_changed) и повороте (rotated) узнаёт TutorialCoach. На уровнях
// 1..Tutorial.GUARD_LEVELS тупиковое место — тоже красное. Ввод и кадры приходят из Game (handle_input,
// follow_pointer). Импакт (14.2): подскок при взятии, пружина за пальцем, наклон по скорости, притяжение к месту,
// «щелчок» нового места (Board.snap_preview); промах — Block.refuse. «Меньше движения» — без пружины и наклона.
// Отличия от GDScript: Rect2i — {x,y,w,h}, «пустой» Rect2i — {0,0,0,0}; кэш примерки — Map по строке "x,y,w,h".
import { Node } from '../../gd/node.js';
import { register_script } from '../../gd/scene.js';
import { Vector2, gdRound, clampf, lerpf, deg_to_rad } from '../../gd/math.js';
import { TRANS_QUAD, EASE_OUT } from '../../gd/tween.js';
import {
  InputEventMouseButton, InputEventMouseMotion, InputEventScreenTouch, InputEventKey,
  MOUSE_BUTTON_LEFT, MOUSE_BUTTON_RIGHT, MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_DOWN, KEY_R, KEY_SPACE,
  DEVICE_ID_EMULATION,
} from '../../gd/input.js';
import { Signal } from '../../core/signal.js';
import { Color } from '../../core/color.js';
import { Time } from '../../core/env.js';
import { GameState } from '../../autoload/game_state.js';
import { Audio } from '../../autoload/audio.js';
import { Desktop } from '../../scripts/desktop.js';
import { Tutorial } from '../../scripts/tutorial.js';
import { Block } from './block.js';
import { Board } from './board.js';
import { Juice } from './juice.js';

const DRAG_THRESHOLD = 10.0;
const TOUCH_LIFT = 60.0;     // на таче блок поднимается над пальцем, чтобы его было видно
const LIFT_TIME = 0.1;       // взять блок: ×Block.LIFT_SCALE за это время, тень — в «поднят»
const SNAP_RADIUS = 1.0;     // магнит: радиус в клетках (единственное допустимое место в нём, 20.1a)
const ROTATE_COOLDOWN_MS = 150;
const Fit = Object.freeze({ OUTSIDE: 0, BAD: 1, OK: 2, DEAD_END: 3 });
const R = (x = 0, y = 0, w = 0, h = 0) => ({ x, y, w, h });
const r_eq = (a, b) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
const r_key = (r) => `${r.x},${r.y},${r.w},${r.h}`;

export class DragController extends Node {
  static _gd_class = 'Node';
  static DRAG_THRESHOLD = DRAG_THRESHOLD; static TOUCH_LIFT = TOUCH_LIFT; static LIFT_TIME = LIFT_TIME;
  static SNAP_RADIUS = SNAP_RADIUS; static ROTATE_COOLDOWN_MS = ROTATE_COOLDOWN_MS; static Fit = Fit;

  constructor() {
    super();
    this.pressed = new Signal();       // () игрок нажал на блок в лотке
    this.dropped = new Signal();       // (block, slot, rect) блок отпущен на допустимое место: его ставит Game
    this.returned = new Signal();      // (slot, issue, value) блок отпущен мимо и вернулся в слот
    this.hover_changed = new Signal(); // (issue, value) цель под несомым блоком сменилась
    this.rotated = new Signal();       // () игрок сам повернул блок (не квадратный)
    this._game = null; this._board = null; this._tray = null; this._layer = null;
    this._press_slot = -1;
    this._press_pos = new Vector2(0, 0);
    this._dragging = null;
    this._target = R();
    this._target_fit = -1;
    this._target_issue = Tutorial.Issue.OUTSIDE;
    this._eval_cache = new Map();
    this._is_touch = false;
    this._last_rotate_ms = 0;
    this._cfg = null;
    this._pos = new Vector2(0, 0); // пружина: где блок сейчас (глобально) и его скорость, px/с
    this._vel = new Vector2(0, 0);
  }

  setup(game) {
    this._game = game;
    this._board = game.board;
    this._tray = game.tray;
    this._layer = game.drag_layer;
    this._cfg = Juice.shared_config();
    this._tray.slot_input.connect((event, i) => this._on_slot_input(event, i), this);
  }

  // Палец или кнопка мыши держит блок (ещё до начала перетаскивания).
  is_busy() { return this._dragging !== null || this._press_slot >= 0; }

  // Блок уже «поднят» и едет за пальцем.
  is_dragging() { return this._dragging !== null; }

  // Ввод из Game._input: поворот на лету, начало и конец перетаскивания.
  handle_input(event) {
    if (this._dragging !== null && this._is_rotate_event(event)) {
      this.get_viewport().set_input_as_handled();
      this._rotate_dragging();
      return;
    }
    if (this._press_slot < 0) return;
    if (event instanceof InputEventMouseMotion) {
      if (this._dragging === null && this._pointer().distance_to(this._press_pos) > DRAG_THRESHOLD) this._begin_drag();
    } else if (event instanceof InputEventMouseButton) {
      if (event.button_index === MOUSE_BUTTON_LEFT && !event.pressed) {
        if (this._dragging !== null) this._end_drag();
        else this._rotate_in_tray(this._press_slot);
        this._press_slot = -1;
      }
    }
  }

  // Каждый кадр из Game._process: блок едет за пальцем, подсветка цели.
  follow_pointer() {
    if (this._dragging !== null) this._update_drag(this.get_process_delta_time());
  }

  // Скорость несомого блока, px/с (пружина; для наклона и selftest).
  carry_velocity() { return this._vel; }

  // Бросить перетаскивание: блок возвращается в слот (новый уровень, пауза, потеря фокуса).
  cancel() {
    if (this._dragging !== null && this._press_slot >= 0) {
      this._dragging.modulate = Color.WHITE;
      this._dragging.settle_tilt(this._cfg.tilt_return);
      this._tray.return_block(this._dragging, this._press_slot); // там же тень снова «лежит»
    }
    if (this._dragging !== null) this.hover_changed.emit(Tutorial.Issue.OUTSIDE, 0);
    this._dragging = null;
    this._press_slot = -1;
    this._target_fit = -1;
    this._board.clear_preview();
    this._board.clear_emphasis();
  }

  _on_slot_input(event, i) {
    if (!this._game.can_play() || this.is_busy()) return;
    if (!(event instanceof InputEventMouseButton) || !event.pressed) return;
    // Ошибочный блок ещё трескается на поле (20.1a) — сразу в гнездо: ход игрока важнее эффекта.
    this._game.flush_mistake();
    if (!this._game.can_play() || this._tray.blocks[i] == null) return;
    this.pressed.emit();
    if (event.button_index === MOUSE_BUTTON_LEFT) {
      this._press_slot = i;
      this._press_pos = this._pointer();
      // Тач определяем по самому событию: касание эмулирует мышь с особым device.
      this._is_touch = event.device === DEVICE_ID_EMULATION;
    } else if (event.button_index === MOUSE_BUTTON_RIGHT) {
      this._rotate_in_tray(i);
    }
  }

  // Поворот блока в лотке (тап или ПКМ по слоту).
  _rotate_in_tray(i) {
    const b = this._tray.blocks[i];
    if (b == null) return;
    this._tray.rotate_slot(i);
    if (b.cells.x !== b.cells.y) this.rotated.emit();
  }

  _pointer() { return this._layer.get_global_mouse_position(); }

  _is_rotate_event(event) {
    if (event instanceof InputEventMouseButton) {
      return event.pressed && (event.button_index === MOUSE_BUTTON_RIGHT
        || event.button_index === MOUSE_BUTTON_WHEEL_UP || event.button_index === MOUSE_BUTTON_WHEEL_DOWN);
    }
    if (event instanceof InputEventScreenTouch) return event.pressed && event.index > 0;
    if (event instanceof InputEventKey) return Desktop.key_pressed(event, KEY_R) || Desktop.key_pressed(event, KEY_SPACE);
    return false;
  }

  _begin_drag() {
    const b = this._tray.blocks[this._press_slot];
    if (b == null) {
      this._press_slot = -1;
      return;
    }
    this._dragging = b;
    this._eval_cache.clear();
    this._target_fit = -1;
    Board.reparent_keep_global(b, this._layer);
    b.modulate = Color.WHITE;
    // Поднять: полевой масштаб ×LIFT_SCALE, тень одновременно переходит в «поднят».
    const t = b.new_move_tween();
    t.tween_property(b, 'scale', this._lifted_scale(), LIFT_TIME).set_trans(TRANS_QUAD).set_ease(EASE_OUT);
    b.set_lifted(true, LIFT_TIME);
    b.settle_tilt(0.0);
    b.hop();
    this._pos = b.global_position.clone();
    this._vel = new Vector2(0, 0);
    this._board.emphasize_area(b.area);
    Audio.play(Audio.PICK);
    this._update_drag();
  }

  _rotate_dragging() {
    const now = Time.get_ticks_msec();
    if (now - this._last_rotate_ms < ROTATE_COOLDOWN_MS) return;
    this._last_rotate_ms = now;
    const b = this._dragging;
    if (b.cells.x === b.cells.y) {
      b.pop(0.08);
      return;
    }
    b.rotate_cells();
    this._eval_cache.clear();
    this._target_fit = -1; // форма изменилась — пересчитать цель
    Audio.play(Audio.ROTATE);
    this.rotated.emit();
    this._update_drag();
  }

  // Масштаб поднятого блока: как на поле, ×Block.LIFT_SCALE.
  _lifted_scale() { return this._board.get_global_transform().get_scale().mul(Block.LIFT_SCALE); }

  _drag_offset(block_size) {
    const offset = block_size.mul(0.5);
    if (this._is_touch) offset.y = block_size.y + TOUCH_LIFT;
    return offset;
  }

  // Кадр перетаскивания: цель под пальцем, призрак, положение блока. dt — время кадра (0 — без шага пружины).
  _update_drag(dt = 0.0) {
    const b = this._dragging;
    const mouse = this._pointer();
    const current_size = b.size.mul(b.scale);
    let want = mouse.sub(this._drag_offset(current_size));
    // Привязку считаем по итоговому масштабу: центр поднятого блока совпадает с центром места на поле.
    const lifted_size = b.size.mul(this._lifted_scale());
    const final_size = b.size.mul(this._board.get_global_transform().get_scale());
    const center = mouse.sub(this._drag_offset(lifted_size)).add(lifted_size.mul(0.5));
    const fcell = this._board.global_to_cell_f(center.sub(final_size.mul(0.5)));
    const base = new Vector2(gdRound(fcell.x), gdRound(fcell.y));
    let r = R(base.x, base.y, b.cells.x, b.cells.y);
    let fit = this._evaluate(r);
    if (fit !== Fit.OK) {
      const snap = this.snap_target(fcell, base, b.cells);
      if (snap.w !== 0 || snap.h !== 0) {
        r = snap;
        fit = Fit.OK;
      }
    }
    if (!r_eq(r, this._target) || fit !== this._target_fit) {
      this._target = r;
      this._target_fit = fit;
      if (fit === Fit.OUTSIDE) {
        this._board.clear_preview();
      } else {
        this._board.show_preview(r, fit === Fit.OK, b.area);
        if (fit === Fit.OK) this._board.snap_preview(r, this._cfg.snap_hop, this._cfg.snap_time);
      }
      this._target_issue = this._issue_of(r, fit);
      this.hover_changed.emit(this._target_issue, this._board.number_in(r));
    }
    // Магнит: над допустимым местом блок смещается к нему на долю magnet_pull.
    if (fit === Fit.OK && this._cfg.magnet_pull > 0.0) {
      want = want.lerp(this._board.cell_center_global(r).sub(current_size.mul(0.5)), this._cfg.magnet_pull);
    }
    this._move_block(b, want, dt);
  }

  // Магнит (20.1a — честный): допустимое место в радиусе SNAP_RADIUS клеток от fcell (base — fcell, округлённая),
  // если оно там одно. Нет или их несколько — {0,0,0,0}: блок не тянется, отпущенный — в лоток.
  snap_target(fcell, base, dims) {
    let found = R();
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const cand = R(base.x + dx, base.y + dy, dims.x, dims.y);
        if (fcell.distance_to(new Vector2(cand.x, cand.y)) > SNAP_RADIUS + 0.001 || this._evaluate(cand) !== Fit.OK) continue;
        if (found.w !== 0 || found.h !== 0) return R(); // два места — выбирать за игрока нельзя
        found = cand;
      }
    }
    return found;
  }

  // Блок к точке want: пружина (вес, лёгкое отставание) и наклон по скорости; «Меньше движения» — сразу.
  _move_block(b, want, dt) {
    if (GameState.reduce_motion) {
      this._pos = want.clone();
      this._vel = new Vector2(0, 0);
      b.global_position = want;
      b.tilt = 0.0;
      return;
    }
    if (dt > 0.0) this._spring_step(want, dt);
    b.global_position = this._pos.clone();
    const c = this._cfg;
    const k = 1.0 - Math.exp(-dt * 3.0 / Math.max(c.tilt_return, 0.01)); // 95 % пути за tilt_return
    const aim = clampf(this._vel.x * c.tilt_per_speed, -c.tilt_max, c.tilt_max);
    b.tilt = lerpf(b.tilt, deg_to_rad(aim), k);
  }

  // Шаг пружины к want (полунеявный Эйлер, подшаги не длиннее 1/240 с; кадр длиннее 0,1 с — как 0,1 с).
  _spring_step(want, dt) {
    const w = this._cfg.carry_stiffness, z = this._cfg.carry_damping;
    const dtc = Math.min(dt, 0.1);
    const steps = Math.max(1, Math.ceil(dtc * 240.0));
    const h = dtc / steps;
    let px = this._pos.x, py = this._pos.y, vx = this._vel.x, vy = this._vel.y;
    for (let i = 0; i < steps; i++) {
      vx += ((want.x - px) * w * w - vx * 2.0 * z * w) * h;
      vy += ((want.y - py) * w * w - vy * 2.0 * z * w) * h;
      px += vx * h;
      py += vy * h;
    }
    this._pos = new Vector2(px, py);
    this._vel = new Vector2(vx, vy);
  }

  // Причина для подписи обучения: Tutorial.Issue по результату примерки.
  _issue_of(r, fit) {
    switch (fit) {
      case Fit.OK: return Tutorial.Issue.OK;
      case Fit.DEAD_END: return Tutorial.Issue.DEAD_END;
      case Fit.BAD: return this._board.rect_issue(r);
      default: return Tutorial.Issue.OUTSIDE;
    }
  }

  _evaluate(r) {
    const key = r_key(r);
    if (this._eval_cache.has(key)) return this._eval_cache.get(key);
    let fit = Fit.OK;
    if (!this._board.is_inside(r)) fit = Fit.OUTSIDE;
    else if (!this._board.check_rect(r)) fit = Fit.BAD;
    else if (this._game.level <= Tutorial.GUARD_LEVELS && this._game.leads_to_dead_end(r, this._dragging.cells)) fit = Fit.DEAD_END;
    this._eval_cache.set(key, fit);
    return fit;
  }

  _end_drag() {
    const b = this._dragging;
    const slot = this._press_slot;
    const fit = this._target_fit;
    const r = this._target;
    const issue = fit >= 0 ? this._target_issue : Tutorial.Issue.OUTSIDE;
    this._dragging = null;
    this._target_fit = -1;
    this._board.clear_preview();
    this._board.clear_emphasis();
    b.modulate = Color.WHITE;
    b.settle_tilt(this._cfg.tilt_return);
    if (fit === Fit.OK) {
      this.hover_changed.emit(Tutorial.Issue.OUTSIDE, 0);
      this.dropped.emit(b, slot, r);
      return;
    }
    if (fit === Fit.BAD || fit === Fit.DEAD_END) {
      Audio.play(Audio.MISS); // тихое «блюк» (15.1); «у-у» Error — только тупик
      b.refuse();             // «мотает головой» на пути в лоток
    }
    this._tray.return_block(b, slot);
    // Почему не встал, объясняет TutorialCoach.
    this.returned.emit(slot, issue, fit >= 0 ? this._board.number_in(r) : 0);
  }
}

register_script('res://scenes/game/drag_controller.gd', DragController);
