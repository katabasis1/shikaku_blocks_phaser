// Порт scripts/pill_label.gd (class_name PillLabel extends Label): подпись на «таблетке» (shaders/pill.gdshader) —
// ширина по тексту + PAD_X с боков, высота HEIGHT_K·размер шрифта, по центру метки; подгонка после каждой перерисовки.
import { Label, ColorRect, MOUSE_FILTER_IGNORE, HORIZONTAL_ALIGNMENT_LEFT } from '../gd/control.js';
import { INTERNAL_MODE_FRONT } from '../gd/node.js';
import { ShaderMaterial, preload } from '../gd/resources.js';
import { register_script } from '../gd/scene.js';
import { Vector2, Rect2 } from '../gd/math.js';
import { Color } from '../core/color.js';

let _shader = null;
const SHADER = () => _shader || (_shader = preload('res://shaders/pill.gdshader'));

export class PillLabel extends Label {
  static _gd_class = 'Label';
  static PAD_X = 24.0;
  static HEIGHT_K = 1.9;
  static TEXT_RISE = 1.0;
  constructor() { super(); this.pill = null; this._mat = null; this._fit_queued = false; }
  _ready() {
    const pill = new ColorRect();
    this.pill = pill;
    pill.name = 'Pill';
    pill.show_behind_parent = true;
    pill.mouse_filter = MOUSE_FILTER_IGNORE;
    pill.color = Color.WHITE;
    this._mat = new ShaderMaterial();
    this._mat.shader = SHADER();
    pill.material = this._mat;
    this.add_child(pill, false, INTERNAL_MODE_FRONT);
    this.draw.connect(() => this._queue_fit(), this);
    this.fit();
  }
  pill_rect() {
    const P = PillLabel;
    const fs = this.get_theme_font_size('font_size');
    const tw = this.get_theme_font('font').get_string_size(this.text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x;
    const s = new Vector2(Math.ceil(tw + P.PAD_X * 2.0), Math.round(fs * P.HEIGHT_K));
    const p = this.size.sub(s).mul(0.5).add(new Vector2(0.0, P.TEXT_RISE)).round();
    return new Rect2(p.x, p.y, s.x, s.y);
  }
  fit() {
    this._fit_queued = false;
    if (this.pill == null) return;
    const r = this.pill_rect();
    this.pill.position = r.position.clone();
    this.pill.size = r.size.clone();
    this.pill.visible = this.text !== '';
    this._mat.set_shader_parameter('rect_size', r.size.clone());
  }
  _queue_fit() {
    if (!this._fit_queued) { this._fit_queued = true; this.call_deferred(() => this.fit()); }
  }
}
register_script('res://scripts/pill_label.gd', PillLabel);
