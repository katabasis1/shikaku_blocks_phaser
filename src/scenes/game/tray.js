// Порт scenes/game/tray.gd (class_name Tray extends BoxContainer): лоток — три слота с блоками и очередь ещё не
// выданных блоков. В портрете слоты в ряд под полем, в альбоме — сверху вниз справа от поля (arrange зовёт
// Game.apply_layout, размеры — GameLayout). Сам ход не делает: нажатия на слоты отдаёт сигналом slot_input (их
// разбирает DragController), ставит блоки на поле Game.
// Полку (корпус, гнёзда, штриховка пустого гнезда; docs/STYLE.md, раздел 10) рисует сам Tray шейдером
// shaders/shelf.gdshader в _draw: корпус шире ряда гнёзд на shelf_pad с каждой стороны. Слоты — прозрачные Panel
// (стиль Slot пуст): их место на полке — гнёзда шейдера.
// Простой (14.6e): через idle_after с без ввода блоки в гнёздах едва «дышат» (breathe; Game зовёт его каждый кадр,
// а wake — на каждое нажатие). Дышит сам блок (scale и position вокруг середины гнезда), а не Visual.
// Отличия от GDScript: размеры блоков — {x,y} (Vector2i), Rect2i — {x,y,w,h}; униформы well0..2 (Vector4) —
// массивы [x, y, w, h], well_empty (Vector3) — Vector3.
import { BoxContainer } from '../../gd/control.js';
import { ShaderMaterial, preload } from '../../gd/resources.js';
import { register_script } from '../../gd/scene.js';
import { Vector2, Vector3, Rect2, TAU, move_toward, smoothstep, signf, clampf } from '../../gd/math.js';
import { TRANS_BACK, EASE_OUT } from '../../gd/tween.js';
import {
  InputEventMouseButton, InputEventMouseMotion, InputEventScreenTouch, InputEventScreenDrag, InputEventKey,
  InputEventJoypadButton,
} from '../../gd/input.js';
import { Signal } from '../../core/signal.js';
import { Color } from '../../core/color.js';
import { GameState } from '../../autoload/game_state.js';
import { Audio } from '../../autoload/audio.js';
import { Desktop } from '../../scripts/desktop.js';
import { GameLayout } from '../../scripts/game_layout.js';
import { Block } from './block.js';
import { Board } from './board.js';

const BLOCK_SCALE = GameLayout.TRAY_SCALE_PORTRAIT;
const SLOT_MARGIN = 12.0;
const SHELF_OUTER = 24.0;
const XYZ = ['x', 'y', 'z'];
let _block_scene = null, _shelf_shader = null;

export class Tray extends BoxContainer {
  static _gd_class = 'BoxContainer';
  static BLOCK_SCALE = BLOCK_SCALE; static SLOT_MARGIN = SLOT_MARGIN; static SHELF_OUTER = SHELF_OUTER;
  static get BLOCK_SCENE() { return _block_scene || (_block_scene = preload('res://scenes/game/block.tscn')); }
  static get SHELF_SHADER() { return _shelf_shader || (_shelf_shader = preload('res://shaders/shelf.gdshader')); }

  constructor() {
    super();
    this.slot_input = new Signal(); // (event, slot) нажатие или движение над слотом (gui_input слота)
    this.slots = [];
    this.blocks = [null, null, null]; // блок в каждом слоте или null
    this.queue = [];                  // размеры {x,y} блоков, которые ещё не выданы в лоток
    this.block_scale = BLOCK_SCALE;   // масштаб блока в лотке сейчас (arrange)
    this.shelf_pad = GameLayout.SHELF_PAD_PORTRAIT;
    this.shelf_material = null;
    this._shelf_dirty = false;
    this.idle_time = 0.0;             // простой, с (wake обнуляет)
    this._breath = [0.0, 0.0, 0.0];
    this._breath_block = [0, 0, 0];
    this._breath_applied = [false, false, false];
    this._breath_clock = 0.0;
  }

  _ready() {
    this.slots = [this.get_node('Slot0'), this.get_node('Slot1'), this.get_node('Slot2')];
    const m = this.shelf_material = new ShaderMaterial();
    m.shader = Tray.SHELF_SHADER;
    this.material = m;
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      s.gui_input.connect((event) => this._on_slot_gui_input(event, i), this);
      s.resized.connect(() => this._recenter(i), this);
      // Блок пришёл в гнездо или ушёл из него — гнездо на полке становится полным или пустым.
      s.child_entered_tree.connect(() => this._mark_shelf(), this);
      s.child_exiting_tree.connect(() => this._mark_shelf(), this);
      // Наведение мышью — только на слот с блоком.
      Desktop.add_hover(s, () => this.blocks[i] != null);
    }
    this.sort_children.connect(() => this._mark_shelf(), this);
    this.resized.connect(() => this._mark_shelf(), this);
    this._mark_shelf();
  }

  // Раскладка: слоты сверху вниз (vertical_) или в ряд, размер слота, зазор, масштаб блоков, отступ полки от гнёзд.
  arrange(vertical_, slot_size, separation, scale_, pad = GameLayout.SHELF_PAD_PORTRAIT) {
    this.vertical = vertical_;
    this.add_theme_constant_override('separation', separation);
    this.block_scale = scale_;
    this.shelf_pad = pad;
    for (let i = 0; i < this.slots.length; i++) {
      this.slots[i].custom_minimum_size = Vector2.from(slot_size);
      this._recenter(i);
    }
    this._mark_shelf();
  }

  // Корпус полки в координатах Tray: ряд гнёзд плюс shelf_pad со всех сторон.
  shelf_rect() {
    const p = this.shelf_pad, s = this.size;
    return new Rect2(-p, -p, s.x + 2.0 * p, s.y + 2.0 * p);
  }

  // Гнездо i пустое: блока нет или его сейчас несут (он на слое перетаскивания).
  is_slot_empty(i) {
    const b = this.blocks[i];
    return b == null || b.get_parent() !== this.slots[i] || b.is_queued_for_deletion();
  }

  // Униформы полки по нынешним слотам и блокам и перерисовка (отложенно, _mark_shelf).
  update_shelf() {
    this._shelf_dirty = false;
    const m = this.shelf_material;
    if (m == null) return;
    const r = this.shelf_rect();
    m.set_shader_parameter('shelf_size', r.size.clone());
    m.set_shader_parameter('outer', SHELF_OUTER);
    const empty = new Vector3(0, 0, 0);
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      m.set_shader_parameter(`well${i}`, [s.position.x - r.position.x, s.position.y - r.position.y, s.size.x, s.size.y]);
      empty[XYZ[i]] = this.is_slot_empty(i) ? 1.0 : 0.0;
    }
    m.set_shader_parameter('well_empty', empty);
    this.queue_redraw();
  }

  _mark_shelf() {
    if (this._shelf_dirty) return;
    this._shelf_dirty = true;
    this.call_deferred('update_shelf');
  }

  _draw() {
    this.draw_rect(this.shelf_rect().grow(SHELF_OUTER), Color.WHITE);
  }

  // Новый уровень: старые блоки убираются, очередь — pieces, слоты заполняются: блоки выезжают по одному
  // (14.6b: слот i — через intro_block_start + intro_block_step · i).
  setup(pieces) {
    for (let i = 0; i < this.blocks.length; i++) {
      if (this.blocks[i] != null) {
        this.blocks[i].queue_free();
        this.blocks[i] = null;
      }
    }
    this.queue = pieces.map((p) => ({ x: p.x, y: p.y }));
    this._reset_breath();
    const c = Block.cfg();
    for (let i = 0; i < this.blocks.length; i++) this.fill_slot(i, c.intro_block_start + i * c.intro_block_step);
  }

  // Откуда блоки выезжают в лоток (14.6b): в портрете — снизу, в альбоме — справа.
  slide_dir() {
    return this.vertical ? new Vector2(1, 0) : new Vector2(0, 1);
  }

  // Выдаёт в слот i следующий блок из очереди (выезжает через delay). false — очередь пуста, слот пустой.
  fill_slot(i, delay) {
    if (this.queue.length === 0) {
      this.blocks[i] = null;
      return false;
    }
    const b = Tray.BLOCK_SCENE.instantiate();
    this.slots[i].add_child(b);
    b.cells = this.queue.shift();
    this.blocks[i] = b;
    this._place_in_slot(b, i, false);
    b.slide_in(delay, this.slide_dir());
    return true;
  }

  // Блок из слота i поставлен на поле — слот освобождается (его заполнит fill_slot).
  clear_slot(i) {
    this.blocks[i] = null;
  }

  // Блок b возвращается в слот i (ошибочный ход 20.1a, снятый ход). drawn — после хода в слот был выдан новый
  // блок: он уходит обратно в начало очереди.
  put_back(b, i, drawn) {
    if (drawn) {
      const current = this.blocks[i];
      if (current != null) {
        this.queue.unshift({ x: current.cells.x, y: current.cells.y });
        current.vanish();
      }
    }
    this.blocks[i] = b;
    this.return_block(b, i);
  }

  // Блок, который несли или сняли с поля, возвращается в свой слот по дуге (14.2).
  return_block(b, i) {
    Board.reparent_keep_global(b, this.slots[i]);
    b.number_cell = new Vector2(-1, -1); // в лотке цифра по центру блока
    b.set_lifted(false, 0.2);
    this._place_in_slot(b, i, true);
  }

  // Поворот блока прямо в лотке (тап или ПКМ по слоту).
  rotate_slot(i) {
    const b = this.blocks[i];
    if (b == null) return;
    if (b.cells.x === b.cells.y) {
      b.pop(0.08); // квадрат поворачивать бессмысленно — лёгкий отклик без звука
      return;
    }
    b.rotate_cells();
    this._place_in_slot(b, i, false);
    Audio.play(Audio.ROTATE);
  }

  // Размеры всех ещё не поставленных блоков: очередь, затем лоток.
  remaining_cells() {
    const res = this.queue.map((q) => ({ x: q.x, y: q.y }));
    for (const b of this.blocks) if (b != null) res.push({ x: b.cells.x, y: b.cells.y });
    return res;
  }

  remaining_count() {
    let n = this.queue.length;
    for (const b of this.blocks) if (b != null) n += 1;
    return n;
  }

  // В лотке есть блоки, но ни один никуда на поле не встаёт.
  is_stuck(board) {
    let has_piece = false;
    for (const b of this.blocks) {
      if (b == null) continue;
      has_piece = true;
      if (board.can_fit_anywhere(b.cells)) return false;
    }
    return has_piece;
  }

  // Первый блок лотка, которому есть свободное место в решении rects: {slot, rect} или {} (пусто).
  // upright_first — сначала ходы без поворота (рука-обучение).
  find_move(rects, board, upright_first = false) {
    for (let pass_no = 0; pass_no < (upright_first ? 2 : 1); pass_no++) {
      const allow_rotated = !upright_first || pass_no === 1;
      for (let i = 0; i < this.blocks.length; i++) {
        const b = this.blocks[i];
        if (b == null) continue;
        for (const r of rects) {
          const fits = (r.w === b.cells.x && r.h === b.cells.y) || (allow_rotated && r.w === b.cells.y && r.h === b.cells.x);
          if (fits && board.check_rect(r)) return { slot: i, rect: { x: r.x, y: r.y, w: r.w, h: r.h } };
        }
      }
    }
    return {};
  }

  // Ввод, после которого лоток не «простаивает» (14.6e): нажатие (палец, кнопка мыши или колесо, клавиша, кнопка
  // геймпада) или ведение с нажатой кнопкой. Курсор, который просто ходит над игрой, — не ввод.
  static is_activity(event) {
    if (event instanceof InputEventMouseButton || event instanceof InputEventScreenTouch || event instanceof InputEventKey
        || event instanceof InputEventJoypadButton) {
      return event.is_pressed() && !event.is_echo();
    }
    if (event instanceof InputEventScreenDrag) return true;
    return event instanceof InputEventMouseMotion && event.button_mask !== 0;
  }

  // Игрок что-то сделал (Game._input, is_activity): простой — заново, дыхание мягко гаснет за idle_fade.
  wake() {
    this.idle_time = 0.0;
  }

  // Дыхание лотка в простое (14.6e). Каждый кадр из Game._process; allowed — дышать можно (Game._can_breathe).
  breathe(delta, allowed) {
    const c = Block.cfg();
    this.idle_time = allowed ? this.idle_time + delta : 0.0;
    const on = allowed && this.idle_time >= c.idle_after && !GameState.reduce_motion
      && c.idle_breath > 0.0 && c.idle_period > 0.0;
    let any = false;
    for (let i = 0; i < this.slots.length; i++) {
      const b = this.blocks[i];
      const id = b != null ? b.get_instance_id() : 0;
      if (id !== this._breath_block[i]) { // в гнезде другой блок — его дыхание с нуля
        this._breath_block[i] = id;
        this._breath[i] = 0.0;
        this._breath_applied[i] = false;
      }
      if (!this._is_calm(i)) {
        this._breath[i] = 0.0;
        this._breath_applied[i] = false;
        continue;
      }
      if (on) this._breath[i] = move_toward(this._breath[i], 1.0, delta / Math.max(c.idle_rise, 0.01));
      else this._breath[i] = move_toward(this._breath[i], 0.0, delta / Math.max(c.idle_fade, 0.01));
      if (this._breath[i] > 0.0) {
        any = true;
        const wave = Math.sin(TAU * (this._breath_clock - c.idle_phase * i) / c.idle_period);
        this._set_breath(b, i, 1.0 + c.idle_breath * smoothstep(0.0, 1.0, this._breath[i]) * wave);
        this._breath_applied[i] = true;
      } else if (this._breath_applied[i]) {
        this._breath_applied[i] = false;
        this._set_breath(b, i, 1.0);
      }
    }
    this._breath_clock = (any || on) ? this._breath_clock + delta : 0.0;
  }

  // Сила дыхания блока в гнезде i сейчас, 0…1 (selftest).
  breath_level(i) {
    return i >= 0 && i < this._breath.length ? this._breath[i] : 0.0;
  }

  // Масштаб блока гнезда i относительно масштаба гнезда сейчас (1 — не дышит; selftest).
  breath_scale(i) {
    const b = this.blocks[i];
    if (b == null || b.get_parent() !== this.slots[i]) return 1.0;
    const k = this._slot_scale(b, this.slots[i]);
    return k > 0.0 ? b.scale.x / k : 1.0;
  }

  // Хоть один блок лотка сейчас дышит (selftest).
  is_breathing() {
    return this._breath.some((v) => v > 0.0);
  }

  // Блок гнезда i лежит в покое: он в своём гнезде, не уходит, не едет (выезд, дуга возврата, подъём).
  _is_calm(i) {
    const b = this.blocks[i];
    return b != null && b.get_parent() === this.slots[i] && !b.is_queued_for_deletion()
      && !b.is_moving() && !b.is_sliding();
  }

  // Блок гнезда i — масштаб гнезда ×f, середина — в середине гнезда.
  _set_breath(b, i, f) {
    const slot = this.slots[i];
    const k = this._slot_scale(b, slot) * f;
    b.scale = new Vector2(k, k);
    b.position = slot.size.sub(b.size.mul(k)).mul(0.5);
  }

  // Новый уровень: простоя и дыхания нет.
  _reset_breath() {
    this.idle_time = 0.0;
    this._breath_clock = 0.0;
    for (let i = 0; i < this._breath.length; i++) {
      this._breath[i] = 0.0;
      this._breath_block[i] = 0;
      this._breath_applied[i] = false;
    }
  }

  _on_slot_gui_input(event, i) {
    this.slot_input.emit(event, i);
  }

  _place_in_slot(b, i, animate) {
    const slot = this.slots[i];
    const k = this._slot_scale(b, slot);
    const target_scale = new Vector2(k, k);
    const target_pos = slot.size.sub(b.size.mul(k)).mul(0.5);
    if (animate) {
      const c = Block.cfg();
      const from_pos = b.position.clone();
      const dist = from_pos.distance_to(target_pos);
      const lift = dist > 1.0 ? Math.max(dist * c.return_arc, c.return_arc_min) : 0.0;
      // Квадратичная кривая Безье: контрольная точка на 2·lift от середины поперёк пути — вершина дуги на lift.
      const ctrl = from_pos.add(target_pos).mul(0.5).add(this._arc_normal(b, from_pos, target_pos).mul(2.0 * lift));
      const s0 = b.scale.clone();
      const t = b.new_move_tween();
      t.tween_method((v) => this._arc_step(v, b, from_pos, ctrl, target_pos, s0, target_scale), 0.0, 1.0,
        c.return_time).set_trans(TRANS_BACK).set_ease(EASE_OUT);
    } else {
      b.new_move_tween().kill();
      b.scale = target_scale;
      b.position = target_pos;
    }
    // Блок выставлен заново — дыхание в гнезде начинается с нуля.
    if (i < this._breath.length) {
      this._breath[i] = 0.0;
      this._breath_applied[i] = false;
    }
  }

  // Куда выгибается дуга возврата (единичный вектор поперёк пути, координаты слота): вверх; путь почти отвесный
  // (меньше 30° от вертикали) — вбок, в сторону от середины экрана.
  _arc_normal(b, from_pos, to_pos) {
    const chord = to_pos.sub(from_pos);
    if (chord.length() < 1.0) return new Vector2(0, -1);
    let n = chord.orthogonal().normalized();
    if (n.y > 0.0) n = n.mul(-1);
    if (Math.abs(n.y) < 0.5) {
      const mid_x = this.is_inside_tree() ? this.get_viewport_rect().size.x * 0.5 : 0.0;
      let side = signf(b.get_global_transform().get_origin().x - mid_x);
      if (side === 0.0) side = 1.0;
      if (signf(n.x) !== side) n = n.mul(-1);
    }
    return n;
  }

  // Точка дуги возврата при t (TRANS_BACK заходит чуть за 1 — перелёт по касательной и обратно).
  _arc_step(t, b, p0, p1, p2, s0, s1) {
    const u = 1.0 - t;
    b.position = p0.mul(u * u).add(p1.mul(2.0 * u * t)).add(p2.mul(t * t));
    b.scale = s0.lerp(s1, clampf(t, 0.0, 1.0));
  }

  _slot_scale(b, slot) {
    let k = this.block_scale;
    if (slot.size.x > SLOT_MARGIN && b.size.x > 0.0) k = Math.min(k, (slot.size.x - SLOT_MARGIN) / b.size.x);
    if (slot.size.y > SLOT_MARGIN && b.size.y > 0.0) k = Math.min(k, (slot.size.y - SLOT_MARGIN) / b.size.y);
    return k;
  }

  // Слот поменял размер — блок заново по центру. Блок, который сейчас несут, не трогаем.
  _recenter(i) {
    const b = this.blocks[i];
    if (b != null && b.get_parent() === this.slots[i]) this._place_in_slot(b, i, false);
  }
}

register_script('res://scenes/game/tray.gd', Tray);
