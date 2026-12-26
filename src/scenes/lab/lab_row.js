// Порт scenes/lab/lab_row.gd (class_name LabRow extends Control): ряд уровней одной механики на экране «Лаборатории»
// (этап 19.3b, docs/STYLE.md, раздел 11.5): count кружков-«конфет» в строку на всю ширину, как на карте уровней
// (MapPath: картинка листа 6, тень, число с обводкой). Не пройден в этом запуске — фиолетовый (цвет шапки карточки),
// пройден — зелёный, под ним три звезды (лучший результат, LabLevels.stars_of). Все уровни открыты. Касание:
// отпускание на том же кружке, что и нажатие, — level_pressed; наведение мышью — ×MapPath.HOVER_SCALE и курсор-«рука».
// Рисуется в _draw, без узлов-детей.
// Отличия от GDScript: _init -> constructor; texture_filter — число (4 = TEXTURE_FILTER_LINEAR_WITH_MIPMAPS).
import { Control, MOUSE_FILTER_STOP, CURSOR_ARROW, CURSOR_POINTING_HAND, HORIZONTAL_ALIGNMENT_LEFT } from '../../gd/control.js';
import { preload } from '../../gd/resources.js';
import { NOTIFICATION_MOUSE_EXIT, NOTIFICATION_RESIZED } from '../../gd/node.js';
import { register_script } from '../../gd/scene.js';
import { InputEventMouseButton, InputEventMouseMotion, MOUSE_BUTTON_LEFT } from '../../gd/input.js';
import { Vector2, Rect2, clampi, gdRound } from '../../gd/math.js';
import { Color } from '../../core/color.js';
import { Signal } from '../../core/signal.js';
import { Palette } from '../../scripts/palette.js';
import { LabLevels } from '../../scripts/lab_levels.js';
import { MapPath } from '../map/map_path.js';

// Диаметр кружка (шаг — ширина ряда / count), центр по высоте, высота ряда (кружок, губа, звёзды).
const NODE_D = 52.0, NODE_Y = 30.0, ROW_H = 76.0;
// Цвета (от них обводка числа): не пройден — фиолетовый шапки карточки, пройден — зелёный главного действия.
const OPEN_COLOR = Color.html('#8B6CF6'), DONE_COLOR = Color.html('#2FCF78');
// Звёзды под кружком: размер, шаг по x, подъём средней (как MapPath, мельче).
const STAR_SIZE = 18.0, STAR_DX = 17.0, STAR_LIFT = 4.0;
const TEXTURE_FILTER_LINEAR_WITH_MIPMAPS = 4;

let _open = null, _done = null;

export class LabRow extends Control {
  static _gd_class = 'Control';
  static NODE_D = NODE_D; static NODE_Y = NODE_Y; static ROW_H = ROW_H; static OPEN_COLOR = OPEN_COLOR;
  static DONE_COLOR = DONE_COLOR; static STAR_SIZE = STAR_SIZE; static STAR_DX = STAR_DX; static STAR_LIFT = STAR_LIFT;
  static get OPEN_TEX() { return _open || (_open = preload('res://assets/icons/node_violet.png')); }
  static get DONE_TEX() { return _done || (_done = preload('res://assets/icons/node_green.png')); }

  constructor() {
    super();
    this.level_pressed = new Signal();
    this.mechanic = '';
    this.count = 0;
    // Звёзды уровней 1..count (0 — не пройден).
    this.stars = [];
    this.hovered = 0;
    this._press_index = 0;
    this.custom_minimum_size = new Vector2(0.0, ROW_H);
    this.mouse_filter = MOUSE_FILTER_STOP;
    // Кружок 192 px и звёзды 256 px рисуются в 18–55 px: без mipmaps края рябят.
    this.texture_filter = TEXTURE_FILTER_LINEAR_WITH_MIPMAPS;
  }

  setup(mechanic_) {
    this.mechanic = mechanic_;
    this.count = LabLevels.count(this.mechanic);
    this.refresh();
  }

  // Перечитать отметки LabLevels.
  refresh() {
    this.stars = [];
    for (let i = 1; i <= this.count; i++) this.stars.push(LabLevels.stars_of(this.mechanic, i));
    this.queue_redraw();
  }

  // Шаг между центрами кружков.
  pitch() { return this.size.x / Math.max(1, this.count); }

  // Центр кружка уровня index (1..count).
  node_pos(index) { return new Vector2(this.pitch() * (index - 0.5), NODE_Y); }

  // Уровень под точкой p (координаты ряда) или 0: попадание — в полосу шага по x и в высоту ряда.
  index_at(p) {
    if (this.count <= 0 || p.x < 0.0 || p.x >= this.size.x || p.y < 0.0 || p.y > this.size.y) return 0;
    return clampi(Math.floor(p.x / this.pitch()) + 1, 1, this.count);
  }

  _notification(what) {
    if (what === NOTIFICATION_MOUSE_EXIT) this.set_hovered(0);
    else if (what === NOTIFICATION_RESIZED) this.queue_redraw();
  }

  _gui_input(event) {
    if (event instanceof InputEventMouseButton && event.button_index === MOUSE_BUTTON_LEFT) {
      if (event.pressed) {
        this._press_index = this.index_at(event.position);
      } else {
        const i = this.index_at(event.position);
        if (i > 0 && i === this._press_index) {
          this.accept_event();
          this.level_pressed.emit(i);
        }
        this._press_index = 0;
      }
      return;
    }
    if (event instanceof InputEventMouseMotion) this.set_hovered(this.index_at(event.position));
  }

  set_hovered(index) {
    if (index === this.hovered) return;
    this.hovered = index;
    this.mouse_default_cursor_shape = index > 0 ? CURSOR_POINTING_HAND : CURSOR_ARROW;
    this.queue_redraw();
  }

  _draw() {
    for (let i = 1; i <= this.count; i++) this._draw_node(i);
  }

  _draw_node(index) {
    const got = index - 1 < this.stars.length ? this.stars[index - 1] : 0;
    const d = NODE_D * (index === this.hovered ? MapPath.HOVER_SCALE : 1.0);
    const rad = d * 0.5;
    const c = this.node_pos(index);
    const col = got > 0 ? DONE_COLOR : OPEN_COLOR;
    this.draw_circle(new Vector2(c.x, c.y + d * MapPath.SHADOW_K), rad, Palette.SHADE);
    MapPath.draw_node_png(this, got > 0 ? LabRow.DONE_TEX : LabRow.OPEN_TEX, c, d);
    this._draw_number(index, new Vector2(c.x, c.y - d * MapPath.FACE_Y_K), d, col.darkened(0.45));
    if (got > 0) {
      for (let k = 0; k < 3; k++) {
        const x = c.x + (k - 1) * STAR_DX - STAR_SIZE * 0.5;
        const y = c.y + rad + MapPath.STAR_DROP * STAR_SIZE - (k === 1 ? STAR_LIFT : 0.0);
        this.draw_texture_rect(k < got ? MapPath.STAR_ON : MapPath.STAR_OFF, new Rect2(x, y, STAR_SIZE, STAR_SIZE), false);
      }
    }
  }

  _draw_number(n, at, d, ink) {
    const font = MapPath.FONT;
    const text = String(n);
    let fs = gdRound(d * MapPath.DIGIT_K);
    let tw = font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x;
    if (tw > d * MapPath.DIGIT_ROOM_K) {
      fs = Math.floor(fs * d * MapPath.DIGIT_ROOM_K / tw);
      tw = font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x;
    }
    const base = new Vector2(at.x - tw * 0.5, at.y + fs * MapPath.DIGIT_BASE_K);
    this.draw_string_outline(font, base, text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, gdRound(fs * MapPath.DIGIT_OUTLINE_K), ink);
    this.draw_string(font, base, text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, Color.WHITE);
  }
}
register_script('res://scenes/lab/lab_row.gd', LabRow);
