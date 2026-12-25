// Порт scripts/soft_shadow.gd (class_name SoftShadow extends ColorRect): мягкая тень под картинкой-родителем
// (shaders/soft_shadow.gdshader), за родителем (show_behind_parent), внутренний узел.
import { ColorRect, MOUSE_FILTER_IGNORE } from '../gd/control.js';
import { INTERNAL_MODE_FRONT } from '../gd/node.js';
import { ShaderMaterial, preload } from '../gd/resources.js';
import { register_script } from '../gd/scene.js';
import { Vector2 } from '../gd/math.js';
import { Color } from '../core/color.js';
import { Palette } from './palette.js';

let _shader = null;
const SHADER = () => _shader || (_shader = preload('res://shaders/soft_shadow.gdshader'));

export class SoftShadow extends ColorRect {
  static _gd_class = 'ColorRect';
  // Тень под parent (обычно TextureRect): внутренний узел, сразу на месте.
  static attach(parent, shape_, round_, offset_, blur_, strength) {
    const s = new SoftShadow();
    s.name = 'Shadow';
    s.shape = shape_;
    s.round_k = round_;
    s.offset = offset_;
    s.blur = blur_;
    s._mat.set_shader_parameter('strength', strength);
    parent.add_child(s, false, INTERNAL_MODE_FRONT);
    parent.resized.connect(() => s.refresh(), s);
    s.refresh();
    return s;
  }
  constructor() {
    super();
    this.shape = new Vector2(1, 1); // доли размера родителя, по центру
    this.round_k = 1.0;
    this.offset = new Vector2();
    this.blur = 0.0;
    this._near = 1.0;
    this.show_behind_parent = true;
    this.mouse_filter = MOUSE_FILTER_IGNORE;
    this.color = Color.WHITE;
    this._mat = new ShaderMaterial();
    this._mat.shader = SHADER();
    this._mat.set_shader_parameter('shade', Palette.SHADE);
    this.material = this._mat;
  }
  // Множитель смещения: 1 — обычная, 0,5 — нажатая кнопка. Твинится.
  get near() { return this._near; }
  set near(v) { this._near = v; if (this._mat) this._mat.set_shader_parameter('offset', this.offset.mul(v)); }
  get_strength() { return Number(this._mat.get_shader_parameter('strength')); }
  // Поставить узел и униформы по нынешнему размеру родителя.
  refresh() {
    const p = this.get_parent();
    if (!p || !('size' in p)) return;
    const ps = p.size;
    const m = new Vector2(Math.ceil(this.blur * 3 + Math.abs(this.offset.x)), Math.ceil(this.blur * 3 + Math.abs(this.offset.y)));
    this.position = m.mul(-1);
    this.size = ps.add(m.mul(2));
    const sz = new Vector2(ps.x * this.shape.x, ps.y * this.shape.y);
    const lo = m.add(ps.sub(sz).mul(0.5));
    this._mat.set_shader_parameter('rect_size', this.size);
    this._mat.set_shader_parameter('shape_lo', lo);
    this._mat.set_shader_parameter('shape_hi', lo.add(sz));
    this._mat.set_shader_parameter('radius', Math.min(sz.x, sz.y) * 0.5 * this.round_k);
    this._mat.set_shader_parameter('offset', this.offset.mul(this._near));
    this._mat.set_shader_parameter('blur', this.blur);
  }
}
register_script('res://scripts/soft_shadow.gd', SoftShadow);
