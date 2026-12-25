// Порт autoload/transition.gd (автозагрузка Transition, CanvasLayer слой 100): «шторка» между сценами.
// Обычно — клетки (shaders/transition.gdshader, времена и размеры — JuiceConfig curtain_*), при «Меньше движения» —
// затухание цветом фона. cover(action): закрыть -> action() -> со следующего кадра открыть. Узел добавляет в корень main.js.
import { CanvasLayer, SceneTree, PROCESS_MODE_ALWAYS } from '../gd/node.js';
import { ColorRect, PRESET_FULL_RECT, MOUSE_FILTER_IGNORE, MOUSE_FILTER_STOP } from '../gd/control.js';
import { ShaderMaterial, preload } from '../gd/resources.js';
import { Color } from '../core/color.js';
import { GameState } from './game_state.js';
import { JUICE } from '../scripts/juice_config.js';

const COLOR = new Color(0.482, 0.325, 0.878, 1);
const FADE_OUT = 0.18;
const FADE_IN = 0.22;
export const MODE_NONE = 0, MODE_CELLS = 1, MODE_FADE = 2;
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

// Поле режима — _tmode: Node._mode() уже занят (process_mode с наследованием).
export class TransitionLayer extends CanvasLayer {
  static _gd_class = 'CanvasLayer';
  static COLOR = COLOR;
  constructor() {
    super();
    this.name = 'Transition';
    this._curtain = null; this._material = null; this._tween = null;
    this._busy = false; this._tmode = MODE_NONE; this._progress = 0.0; this._opening = false;
  }
  _ready() {
    this.layer = 100; // поверх всех сцен и окон
    this.process_mode = PROCESS_MODE_ALWAYS;
    this._material = new ShaderMaterial();
    this._material.shader = preload('res://shaders/transition.gdshader');
    this._material.set_shader_parameter('color', COLOR);
    const c = new ColorRect();
    this._curtain = c;
    c.name = 'Curtain';
    c.color = COLOR;
    c.material = this._material;
    c.set_anchors_preset(PRESET_FULL_RECT);
    c.modulate = new Color(1, 1, 1, 0);
    c.mouse_filter = MOUSE_FILTER_IGNORE;
    c.visible = false;
    this.add_child(c);
  }
  is_busy() { return this._busy; }
  mode() { return this._tmode; }
  coverage() {
    if (!this._curtain || !this._curtain.visible) return 0.0;
    if (this._tmode === MODE_CELLS) return this._opening ? 1.0 - this._progress : this._progress;
    return this._curtain.modulate.a;
  }
  curtain() { return this._curtain; }
  change_scene(path) { this.cover(() => this._swap(path)); }
  change_scene_now(path) { if (this._busy) return; this._swap(path); }

  cover(action) {
    if (this._busy) return;
    this._busy = true;
    this._tmode = GameState.reduce_motion ? MODE_FADE : MODE_CELLS;
    this._curtain.visible = true;
    this._curtain.mouse_filter = MOUSE_FILTER_STOP;
    this._restart_tween();
    if (this._tmode === MODE_CELLS) {
      this._curtain.modulate = new Color(1, 1, 1, 1);
      this._set_cells(0.0, false);
      this._tween.tween_method((t) => this._set_cells(t, false), 0.0, 1.0, Math.max(JUICE.curtain_close, 0.01));
    } else {
      this._set_cells(1.0, false); // шейдер заливает всё, видимость ведёт прозрачность
      this._tween.tween_property(this._curtain, 'modulate:a', 1.0, FADE_OUT);
    }
    this._tween.tween_callback(() => this._covered(action));
  }
  async _covered(action) {
    action();
    // Новая сцена добавляется в конце кадра; открываем её со следующего.
    await SceneTree.process_frame.wait();
    this._restart_tween();
    if (this._tmode === MODE_CELLS) {
      this._set_cells(0.0, true);
      this._tween.tween_method((t) => this._set_cells(t, true), 0.0, 1.0, Math.max(JUICE.curtain_open, 0.01));
    } else {
      this._tween.tween_property(this._curtain, 'modulate:a', 0.0, FADE_IN);
    }
    this._tween.tween_callback(() => this._finish());
  }
  _swap(path) {
    const err = SceneTree.change_scene_to_file(path);
    if (err !== 0) console.warn(`Transition: не удалось открыть ${path} (${err})`);
  }
  _set_cells(t, opening) {
    this._progress = t;
    this._opening = opening;
    const c = JUICE;
    let screen = this._curtain.size;
    if (screen.x < 1.0 || screen.y < 1.0) screen = this._curtain.get_viewport_rect().size;
    this._material.set_shader_parameter('rect_size', screen.clone());
    this._material.set_shader_parameter('cell', Math.max(c.curtain_cell * Math.min(screen.x, screen.y), 8.0));
    this._material.set_shader_parameter('radius', clamp(c.curtain_radius, 0.0, 0.5));
    this._material.set_shader_parameter('spread', clamp(c.curtain_spread, 0.0, 0.95));
    this._material.set_shader_parameter('progress', t);
    this._material.set_shader_parameter('opening', opening);
  }
  _finish() {
    this._curtain.visible = false;
    this._curtain.modulate = new Color(1, 1, 1, 0);
    this._curtain.mouse_filter = MOUSE_FILTER_IGNORE;
    this._busy = false; this._tmode = MODE_NONE; this._progress = 0.0; this._opening = false;
  }
  _restart_tween() {
    if (this._tween && this._tween.is_valid()) this._tween.kill();
    this._tween = this.create_tween();
  }
}
// Автозагрузка: один узел на игру (main.js кладёт его в корень до главной сцены).
export const Transition = new TransitionLayer();
