// Порт scenes/game/win_backdrop.gd (class_name WinBackdrop extends Control): фон победы за полем (docs/STYLE.md,
// раздел 11; стиль-кадр A3B_win; 13.5b) — лучи и мягкое свечение от центра поля (Rays, shaders/win_rays.gdshader)
// и конфетти (Confetti). Узел game.tscn стоит сразу за Background — под Content (поле, HUD) и окном победы.
// Game: play(центр поля) при показе победы, set_center(…) при смене раскладки, stop() при новом уровне.
// 22.4 (сессия 59): коронный уровень (Chapters.has_crown) — через CROWN_DELAY с после первого залпа второй, золотой
// (CROWN_COLORS; кусочков столько же — с учётом качества и «Меньше движения»), поверх первого.
import { Control, ColorRect, MOUSE_FILTER_IGNORE, PRESET_FULL_RECT } from '../../gd/control.js';
import { ShaderMaterial, preload } from '../../gd/resources.js';
import { register_script } from '../../gd/scene.js';
import { Vector2 } from '../../gd/math.js';
import { Color } from '../../core/color.js';
import { Confetti } from '../../scripts/confetti.js';

let _shader = null;
// Проявление лучей и свечения, с; когда после play() стреляет конфетти, с.
const FADE_IN = 0.4, CONFETTI_DELAY = 0.1, CROWN_DELAY = 0.45;
const CROWN_COLORS = [Color.html('#FFC83D'), Color.html('#FFAE1F'), Color.html('#FFE08A'), Color.html('#FFF1B8')];
// Лучи в кадре — для поля 520 px (клетка 80 на 6×6): радиус лучей растёт вместе с большей стороной поля, но не
// меньше, чем в кадре. Свечение — по рамке поля: скруглённый прямоугольник на GLOW_MARGIN px шире её с каждой
// стороны, при любом размере поля; край, скругление и сила — в шейдере (20.8, П7).
const FRAME_BOARD = 520.0, RAYS_RADIUS = 600.0, GLOW_MARGIN = 70.0;

export class WinBackdrop extends Control {
  static _gd_class = 'Control';
  static get SHADER() { return _shader || (_shader = preload('res://shaders/win_rays.gdshader')); }
  static FADE_IN = FADE_IN; static CONFETTI_DELAY = CONFETTI_DELAY; static FRAME_BOARD = FRAME_BOARD;
  static RAYS_RADIUS = RAYS_RADIUS; static GLOW_MARGIN = GLOW_MARGIN;
  static CROWN_DELAY = CROWN_DELAY; static CROWN_COLORS = CROWN_COLORS;

  constructor() {
    super();
    this._tween = null;
    this._center = new Vector2(0, 0);
    this.mouse_filter = MOUSE_FILTER_IGNORE;
    this.visible = false;
    const rays = this.rays = new ColorRect();
    rays.name = 'Rays';
    rays.mouse_filter = MOUSE_FILTER_IGNORE;
    rays.color = new Color(1, 1, 1, 1);
    this._mat = new ShaderMaterial();
    this._mat.shader = WinBackdrop.SHADER;
    rays.material = this._mat;
    this.add_child(rays);
    rays.set_anchors_and_offsets_preset(PRESET_FULL_RECT);
    const confetti = this.confetti = new Confetti();
    confetti.name = 'Confetti';
    this.add_child(confetti);
    confetti.set_anchors_and_offsets_preset(PRESET_FULL_RECT);
    this.resized.connect(() => this._update_rect(), this);
  }

  // Показать фон победы вокруг поля: center — середина рамки поля, board_size — её размер (px узла).
  // crown — коронный уровень (второй, золотой залп).
  play(center, board_size, crown = false) {
    if (this._tween && this._tween.is_valid()) this._tween.kill();
    this.set_center(center, board_size);
    this.show();
    const m = this.rays.modulate.clone(); m.a = 0.0; this.rays.modulate = m;
    this.confetti.stop();
    const t = this._tween = this.create_tween();
    t.tween_property(this.rays, 'modulate:a', 1.0, FADE_IN);
    const c = center.clone();
    t.parallel().tween_callback(() => this.confetti.burst(c)).set_delay(CONFETTI_DELAY);
    if (crown) t.parallel().tween_callback(() => this.confetti.burst(c, -1, CROWN_COLORS, true)).set_delay(CONFETTI_DELAY + CROWN_DELAY);
  }

  // Центр лучей и свечения (и размер под поле) — после смены раскладки во время победы.
  set_center(center, board_size) {
    this._center = center.clone();
    const k = Math.max(1.0, Math.max(board_size.x, board_size.y) / FRAME_BOARD);
    this._mat.set_shader_parameter('center', center.clone());
    this._mat.set_shader_parameter('radius', RAYS_RADIUS * k);
    this._mat.set_shader_parameter('glow_radius', board_size.mul(0.5).add(new Vector2(GLOW_MARGIN, GLOW_MARGIN)));
    this._update_rect();
  }

  stop() {
    if (this._tween && this._tween.is_valid()) this._tween.kill();
    this.confetti.stop();
    this.hide();
  }

  get_center() { return this._center.clone(); }

  _update_rect() { this._mat.set_shader_parameter('rect_size', this.size.clone()); }
}

register_script('res://scenes/game/win_backdrop.gd', WinBackdrop);
