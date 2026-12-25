// Порт scenes/ui/background.gd (class_name Background extends ColorRect): фон меню и игры — «шёлковый вихрь»
// (shaders/background.gdshader): градиент, витки, пятно света, виньетка. rect_size — виртуальные px узла.
// Темп — униформа speed: SPEED, при «Меньше движения» — SPEED_CALM. Победа — свет ярче (set_win).
// Тема главы — set_chapter_theme (Chapters.theme_of), переход THEME_FADE.
// Качество (14.7): на среднем и низком шейдер считает внутренний SubViewport «Bake» в quality_bg_scale разрешения
// экрана, quality_bg_fps_mid / _low раз в секунду; узел лишь растягивает картинку (use_baked). Переход света/темы —
// каждый кадр. На картинку переходим со следующего кадра после первого Bake (без чёрной вспышки).
import { ColorRect, MOUSE_FILTER_IGNORE } from '../../gd/control.js';
import { INTERNAL_MODE_FRONT } from '../../gd/node.js';
import { SubViewport, UPDATE_ONCE } from '../../gd/viewport.js';
import { register_script } from '../../gd/scene.js';
import { Vector2 } from '../../gd/math.js';
import { Color } from '../../core/color.js';
import { Tree } from '../../core/tree.js';
import { GameState } from '../../autoload/game_state.js';
import { Quality, HIGH, LOW } from '../../autoload/quality.js';
import { JUICE } from '../../scripts/juice_config.js';
import { Chapters } from '../../scripts/chapters.js';

const clampf = (v, a, b) => Math.min(Math.max(v, a), b);
const THEME_FADE = 0.6;
const THEME_PARAMS = { top: 'top_color', mid: 'mid_color', bottom: 'bottom_color', vignette: 'vignette_color',
  deep: 'deep_color', cool: 'cool_color', warm: 'warm_color' };
const SPEED = 8.0, SPEED_CALM = 1.0;
const LIGHT = 48.0 / 255.0, LIGHT_WIN = 70.0 / 255.0, LIGHT_FADE = 0.4;

// Dictionary == GDScript: те же ключи и равные значения (Color — покомпонентно).
function theme_eq(a, b) {
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (const k of ka) {
    if (!(k in b)) return false;
    const x = a[k], y = b[k];
    if (x instanceof Color && y instanceof Color) { if (x.r !== y.r || x.g !== y.g || x.b !== y.b || x.a !== y.a) return false; }
    else if (x !== y) return false;
  }
  return true;
}

export class Background extends ColorRect {
  static _gd_class = 'ColorRect';
  static THEME_FADE = THEME_FADE; static THEME_PARAMS = THEME_PARAMS; static SPEED = SPEED; static SPEED_CALM = SPEED_CALM;
  static LIGHT = LIGHT; static LIGHT_WIN = LIGHT_WIN; static LIGHT_FADE = LIGHT_FADE;
  constructor() {
    super();
    this._mat = null;
    this._speed = -1.0;
    this._light_tween = null;
    this._win = false;
    this._theme_tween = null;
    this._theme_from = {};
    this._theme_to = {};
    this._cfg = null;
    this._bake = null; this._bake_rect = null; this._bake_mat = null;
    this._bake_t = 0.0; this._bake_ready = false; this._bake_since = 0; this._bake_frames = 0;
  }

  _ready() {
    this.mouse_filter = MOUSE_FILTER_IGNORE;
    this._cfg = JUICE;
    this._mat = this.material;
    this._mat.set_shader_parameter('light', LIGHT);
    this.set_chapter_theme(Chapters.theme_of(GameState.level), false);
    this._apply_speed();
    GameState.settings_changed.connect(() => this._apply_speed(), this);
    this.resized.connect(() => this._update_rect(), this);
    this.get_viewport().size_changed.connect(() => this._resize_bake(), this);
    Quality.changed.connect((lv) => this._on_quality_changed(lv), this);
    this.set_process(false);
    this._update_rect();
    this._apply_quality();
  }

  set_win(on, animate = true) {
    if (on === this._win && animate) return;
    if (this._light_tween && this._light_tween.is_valid()) this._light_tween.kill();
    this._win = on;
    const target = on ? LIGHT_WIN : LIGHT;
    if (!animate || !this.is_inside_tree()) { this._set_light(target); return; }
    this._light_tween = this.create_tween();
    this._light_tween.tween_method((v) => this._set_light(v), this.get_light(), target, LIGHT_FADE);
  }

  set_chapter_theme(chapter_theme, animate = true) {
    if (theme_eq(chapter_theme, this._theme_to)) return;
    if (this._theme_tween && this._theme_tween.is_valid()) this._theme_tween.kill();
    this._theme_from = this.theme_colors();
    this._theme_to = { ...chapter_theme };
    if (!animate || !this.is_inside_tree()) { this._apply_theme(1.0); return; }
    this._theme_tween = this.create_tween();
    this._theme_tween.tween_method((t) => this._apply_theme(t), 0.0, 1.0, THEME_FADE);
  }
  get_chapter_theme() { return this._theme_to; }
  theme_colors() {
    const out = {};
    for (const k in THEME_PARAMS) {
      const v = this._mat.get_shader_parameter(THEME_PARAMS[k]);
      if (v instanceof Color) out[k] = v;
    }
    return out;
  }
  _apply_theme(t) {
    for (const k in THEME_PARAMS) {
      if (!(k in this._theme_to)) continue;
      const to = this._theme_to[k];
      const from = this._theme_from[k] ?? to;
      this._set_param(THEME_PARAMS[k], from.lerp(to, t));
    }
    this._request_bake();
  }

  is_win() { return this._win; }
  get_light() { return Number(this._mat.get_shader_parameter('light')); }
  get_speed() { return Number(this._mat.get_shader_parameter('speed')); }
  get_rect_size() { return this._mat.get_shader_parameter('rect_size'); }
  is_baked() { return this._bake !== null && this._bake_ready; }
  bake_size() { return this._bake ? this._bake.size.clone() : new Vector2(0, 0); }
  bake_frames() { return this._bake_frames; }
  bake_fps() {
    if (!this._bake) return 0.0;
    return Quality.level === LOW ? this._cfg.quality_bg_fps_low : this._cfg.quality_bg_fps_mid;
  }

  _set_light(v) { this._set_param('light', v); this._request_bake(); }
  _apply_speed() {
    const want = GameState.reduce_motion ? SPEED_CALM : SPEED;
    if (want !== this._speed) { this._speed = want; this._set_param('speed', want); this._request_bake(); }
  }
  _update_rect() { this._set_param('rect_size', this.size.clone()); this._resize_bake(); }
  _set_param(param, value) {
    this._mat.set_shader_parameter(param, value);
    if (this._bake_mat) this._bake_mat.set_shader_parameter(param, value);
  }

  // --- Качество (14.7)
  _on_quality_changed(_level) { this._apply_quality(); }
  _apply_quality() {
    const want = Quality.level < HIGH;
    if (want && !this._bake) this._make_bake();
    else if (!want && this._bake) this._drop_bake();
    else if (this._bake) this._resize_bake();
  }
  _make_bake() {
    this._bake_mat = this._mat.duplicate();
    this._bake_mat.set_shader_parameter('use_baked', false);
    this._bake_mat.set_shader_parameter('baked', null);
    this._bake_mat.set_shader_parameter('light', this._mat.get_shader_parameter('light'));
    this._bake_mat.set_shader_parameter('rect_size', this.size.clone());
    const b = new SubViewport();
    b.name = 'Bake';
    b.disable_3d = true;
    b.transparent_bg = false;
    b.render_target_update_mode = UPDATE_ONCE;
    const r = new ColorRect();
    r.color = new Color(1, 1, 1, 1);
    r.mouse_filter = MOUSE_FILTER_IGNORE;
    r.material = this._bake_mat;
    b.add_child(r);
    this._bake = b; this._bake_rect = r;
    this.add_child(b, false, INTERNAL_MODE_FRONT);
    this._bake_ready = false;
    this._bake_frames = 0;
    this._bake_t = 0.0;
    this._bake_since = Tree.frames;
    this._resize_bake();
    this.set_process(true);
  }
  _use_bake() {
    this._bake_ready = true;
    this._bake_frames += 1;
    this._mat.set_shader_parameter('baked', this._bake.get_texture());
    this._mat.set_shader_parameter('use_baked', true);
  }
  _drop_bake() {
    this._mat.set_shader_parameter('use_baked', false);
    this._mat.set_shader_parameter('baked', null);
    this._bake.queue_free();
    this._bake = null; this._bake_rect = null; this._bake_mat = null;
    this._bake_ready = false;
    this.set_process(false);
  }
  _resize_bake() {
    if (!this._bake) return;
    const k = clampf(this._cfg.quality_bg_scale * this._screen_scale(), 0.1, 4.0);
    const n = new Vector2(Math.max(Math.ceil(this.size.x * k), 1), Math.max(Math.ceil(this.size.y * k), 1));
    if (this._bake.size.x !== n.x || this._bake.size.y !== n.y) this._bake.size = n;
    this._bake_rect.position = new Vector2(0, 0);
    this._bake_rect.size = n.clone();
    this._request_bake();
  }
  // Пикселей экрана на виртуальный px фона: растяжение окна (canvas_items) × масштаб холста узла.
  _screen_scale() {
    if (!this.is_inside_tree()) return 1.0;
    const s = this.get_viewport().get_final_transform().get_scale().x * this.get_global_transform_with_canvas().get_scale().x;
    return s > 0.0 ? s : 1.0;
  }
  _request_bake() {
    if (!this._bake) return;
    this._bake.render_target_update_mode = UPDATE_ONCE;
    if (this._bake_ready) this._bake_frames += 1;
  }
  _process(delta) {
    if (!this._bake) { this.set_process(false); return; }
    if (!this._bake_ready) {
      if (Tree.frames > this._bake_since) this._use_bake();
      return;
    }
    const fps = this.bake_fps();
    if (fps <= 0.0) return;
    this._bake_t += delta;
    if (this._bake_t >= 1.0 / fps) {
      this._bake_t = this._bake_t % (1.0 / fps);
      this._request_bake();
    }
  }
}
register_script('res://scenes/ui/background.gd', Background);
