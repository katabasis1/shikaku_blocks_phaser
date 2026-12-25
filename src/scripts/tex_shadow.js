// Порт scripts/tex_shadow.gd (class_name TexShadow extends ColorRect): мягкая тень по форме картинки-родителя
// (альфа его текстуры, размытая и сдвинутая — shaders/tex_shadow.gdshader). Звезда счёта, звёзды победы.
// Внутренний узел за родителем (show_behind_parent). Родитель рисует текстуру на весь прямоугольник (SCALE).
// Качество: на низком — 9 отсчётов вместо 49 (LOW_REACH, LOW_STEP, mip выше на log2(blur) + LOW_LOD_SHIFT).
import { ColorRect, TextureRect, MOUSE_FILTER_IGNORE } from '../gd/control.js';
import { INTERNAL_MODE_FRONT } from '../gd/node.js';
import { ShaderMaterial, preload } from '../gd/resources.js';
import { register_script } from '../gd/scene.js';
import { Vector2 } from '../gd/math.js';
import { Color } from '../core/color.js';
import { Quality, LOW } from '../autoload/quality.js';

let _shader = null;
const SHADER = () => _shader || (_shader = preload('res://shaders/tex_shadow.gdshader'));
const REACH = 3, STEP = 0.75, LOW_REACH = 1, LOW_STEP = 1.25, LOW_LOD_SHIFT = -0.5;

export class TexShadow extends ColorRect {
  static _gd_class = 'ColorRect';
  static REACH = REACH; static STEP = STEP; static LOW_REACH = LOW_REACH; static LOW_STEP = LOW_STEP; static LOW_LOD_SHIFT = LOW_LOD_SHIFT;

  static attach(parent, offset_, blur_, shade, strength) {
    const s = new TexShadow();
    s.name = 'Shadow';
    s.offset = Vector2.from(offset_);
    s.blur = blur_;
    s._mat.set_shader_parameter('shade', shade);
    s._mat.set_shader_parameter('strength', strength);
    parent.add_child(s, false, INTERNAL_MODE_FRONT);
    parent.resized.connect(() => s.refresh(), s);
    s.refresh();
    return s;
  }

  constructor() {
    super();
    this.offset = new Vector2(0, 0);
    this.blur = 0.0;
    this._reach = REACH;
    this.show_behind_parent = true;
    this.mouse_filter = MOUSE_FILTER_IGNORE;
    this.color = new Color(1, 1, 1, 1);
    this._mat = new ShaderMaterial();
    this._mat.shader = SHADER();
    this.material = this._mat;
  }

  _ready() { Quality.changed.connect(() => this._apply_quality(), this); }

  get_strength() { return Number(this._mat.get_shader_parameter('strength')); }
  samples() { return (2 * this._reach + 1) * (2 * this._reach + 1); }

  refresh() {
    const p = this.get_parent();
    if (!(p instanceof TextureRect)) return;
    const o = this.offset;
    const m = new Vector2(Math.ceil(this.blur * 3.0 + Math.abs(o.x)), Math.ceil(this.blur * 3.0 + Math.abs(o.y)));
    this.position = new Vector2(-m.x, -m.y);
    this.size = new Vector2(p.size.x + m.x * 2.0, p.size.y + m.y * 2.0);
    this._mat.set_shader_parameter('src', p.texture);
    this._mat.set_shader_parameter('rect_size', this.size.clone());
    this._mat.set_shader_parameter('tex_lo', m);
    this._mat.set_shader_parameter('tex_size', p.size.clone());
    this._mat.set_shader_parameter('offset', o.clone());
    this._mat.set_shader_parameter('blur', this.blur);
    this._apply_quality();
  }

  _apply_quality() {
    const low = Quality.level === LOW;
    this._reach = low ? LOW_REACH : REACH;
    this._mat.set_shader_parameter('reach', this._reach);
    this._mat.set_shader_parameter('step_k', low ? LOW_STEP : STEP);
    this._mat.set_shader_parameter('lod_bias', low ? Math.max(Math.log2(Math.max(this.blur, 1.0)) + LOW_LOD_SHIFT, 0.0) : 0.0);
  }
}
register_script('res://scripts/tex_shadow.gd', TexShadow);
