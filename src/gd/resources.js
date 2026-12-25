// Ресурсы Godot для порта: Resource, Font (FontFile), Texture2D (кадр атласа icons), CanvasTexture2D (холст 2D),
// StyleBoxFlat/StyleBoxEmpty, Theme, Shader/ShaderMaterial, Gradient/GradientTexture2D, реестр load()/preload().
// Отрисовка (StyleBoxFlat, текст, градиенты) делается на canvas 2D и кешируется — см. render.js / text.js.
import { Color } from '../core/color.js';
import { Vector2, Rect2 } from './math.js';
import { Signal } from '../core/signal.js';

let _rid = 1;
export class Resource {
  constructor() { this._rid = _rid++; this.resource_local_to_scene = false; this.resource_name = ''; this.resource_path = ''; this._ver = 0; }
  get changed() { return this._s_changed || (this._s_changed = new Signal()); }
  emit_changed() { this._ver++; this._s_changed && this._s_changed.emit(); }
  duplicate(_deep = false) {
    const o = Object.create(Object.getPrototypeOf(this));
    for (const k of Object.keys(this)) {
      const v = this[k];
      o[k] = v instanceof Color || v instanceof Vector2 || v instanceof Rect2 ? v.clone() : v instanceof Map ? new Map(v) : Array.isArray(v) ? v.slice() : v;
    }
    o._rid = _rid++; o._ver = 0; o._s_changed = null;
    return o;
  }
  get_rid() { return this._rid; }
  get_class() { return this.constructor._gd_class || this.constructor.name; }
}

// ---------------------------------------------------------------------------------------------------- Font
// Метрики Nunito (hhea): ascent 1.011 em, descent 0.353 em — как у FontFile Godot для этих ttf.
const _mctx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
const _wcache = new Map();
export class Font extends Resource {
  constructor(family = '"Nunito ExtraBold"', weight = 'normal') {
    super(); this.family = family; this.weight = weight; this.ascent = 1.011; this.descent = 0.353;
  }
  css(size) { return `${this.weight} ${size}px ${this.family}`; }
  // Ширина строки (одна строка, без переносов).
  width(text, size) {
    if (!text) return 0;
    const k = this.family + '|' + size + '|' + text;
    let w = _wcache.get(k);
    if (w === undefined) {
      if (_mctx) { _mctx.font = this.css(size); w = _mctx.measureText(text).width; } else w = text.length * size * 0.55;
      if (_wcache.size > 4000) _wcache.clear();
      _wcache.set(k, w);
    }
    return w;
  }
  get_height(size = 16) { return Math.round(this.ascent * size) + Math.round(this.descent * size); }
  get_ascent(size = 16) { return Math.round(this.ascent * size); }
  get_descent(size = 16) { return Math.round(this.descent * size); }
  get_string_size(text, _align = 0, _width = -1, size = 16) { return new Vector2(Math.ceil(this.width(String(text), size)), this.get_height(size)); }
  get_multiline_string_size(text, align = 0, width = -1, size = 16) {
    const lines = String(text).split('\n');
    let w = 0; for (const l of lines) w = Math.max(w, this.width(l, size));
    return new Vector2(Math.ceil(w), lines.length * this.get_height(size));
  }
}
export const FONTS = {
  extrabold: new Font('"Nunito ExtraBold"'), // имена @font-face из public/index.html
  black: new Font('"Nunito Black"'),
};
FONTS.extrabold.resource_path = 'res://assets/fonts/nunito_extrabold.ttf';
FONTS.black.resource_path = 'res://assets/fonts/nunito_black.ttf';

// ---------------------------------------------------------------------------------------------------- Textures
export class Texture2D extends Resource {
  constructor(key = '', frame = null, w = 0, h = 0) { super(); this.key = key; this.frame = frame; this._w = w; this._h = h; }
  get_width() { return this._w; }
  get_height() { return this._h; }
  get_size() { return new Vector2(this._w, this._h); }
}
// Текстура на холсте 2D (ImageTexture из Image, GradientTexture2D, запечённые тени). render.js заливает её
// в Phaser по ключу this.key при первом использовании и после изменения (_ver).
export class CanvasTexture2D extends Texture2D {
  constructor(w = 1, h = 1) {
    super('', null, w, h);
    this.canvas = typeof document !== 'undefined' ? document.createElement('canvas') : { width: w, height: h, getContext: () => null };
    this.canvas.width = Math.max(1, w); this.canvas.height = Math.max(1, h);
    this.key = '__ct' + this._rid;
  }
  get ctx() { return this.canvas.getContext('2d'); }
}
// Image Godot (только то, что нужно проекту: create, set_pixel, fill) -> ImageTexture.create_from_image.
export class Image extends Resource {
  static FORMAT_RGBA8 = 5;
  static create(w, h, _mip = false, _fmt = 5) { const im = new Image(); im.w = w; im.h = h; im.data = new Uint8ClampedArray(w * h * 4); return im; }
  static create_empty(w, h, m, f) { return Image.create(w, h, m, f); }
  get_width() { return this.w; }
  get_height() { return this.h; }
  set_pixel(x, y, c) {
    const i = (y * this.w + x) * 4, d = this.data;
    d[i] = c.r * 255; d[i + 1] = c.g * 255; d[i + 2] = c.b * 255; d[i + 3] = c.a * 255;
  }
  get_pixel(x, y) { const i = (y * this.w + x) * 4, d = this.data; return new Color(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, d[i + 3] / 255); }
  fill(c) { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) this.set_pixel(x, y, c); }
}
export class ImageTexture extends CanvasTexture2D {
  static create_from_image(img) { const t = new ImageTexture(img.w, img.h); t.set_image(img); return t; }
  set_image(img) {
    const ctx = this.ctx;
    if (ctx) ctx.putImageData(new ImageData(img.data, img.w, img.h), 0, 0);
    this.emit_changed();
  }
  update(img) { this.set_image(img); }
}

export class Gradient extends Resource {
  constructor() { super(); this.offsets = [0, 1]; this.colors = [new Color(0, 0, 0, 1), new Color(1, 1, 1, 1)]; this.interpolation_mode = 0; }
  sample(t) {
    const o = this.offsets, c = this.colors;
    if (!o.length) return new Color(0, 0, 0, 1);
    if (t <= o[0]) return c[0].clone();
    for (let i = 1; i < o.length; i++) {
      if (t <= o[i]) {
        if (this.interpolation_mode === 1) return c[i - 1].clone(); // CONSTANT
        const k = (t - o[i - 1]) / Math.max(1e-6, o[i] - o[i - 1]);
        return c[i - 1].lerp(c[i], k);
      }
    }
    return c[c.length - 1].clone();
  }
  add_point(off, col) {
    let i = 0; while (i < this.offsets.length && this.offsets[i] < off) i++;
    this.offsets.splice(i, 0, off); this.colors.splice(i, 0, col);
  }
  set_color(i, c) { this.colors[i] = c; this.emit_changed(); }
  set_offset(i, o) { this.offsets[i] = o; this.emit_changed(); }
  get_point_count() { return this.offsets.length; }
}
// GradientTexture2D: fill LINEAR(0)/RADIAL(1)/SQUARE(2), fill_from/fill_to в долях; рисуется попиксельно один раз.
export class GradientTexture2D extends CanvasTexture2D {
  constructor() { super(64, 64); this.gradient = null; this.fill = 0; this.fill_from = new Vector2(0, 0); this.fill_to = new Vector2(1, 0); this._width = 64; this._height = 64; this._built = -1; }
  get width() { return this._width; } set width(v) { this._width = v; this._w = v; }
  get height() { return this._height; } set height(v) { this._height = v; this._h = v; }
  _build() {
    const g = this.gradient; if (!g) return;
    const ver = g._ver * 1000 + this._ver;
    if (this._built === ver) return;
    this._built = ver;
    const w = this._width, h = this._height;
    this.canvas.width = w; this.canvas.height = h; this._w = w; this._h = h;
    const ctx = this.ctx; if (!ctx) return;
    const im = ctx.createImageData(w, h), d = im.data;
    const fx = this.fill_from.x, fy = this.fill_from.y, tx = this.fill_to.x, ty = this.fill_to.y;
    const dx = tx - fx, dy = ty - fy, l2 = dx * dx + dy * dy || 1, rad = Math.sqrt(l2);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w, v = (y + 0.5) / h;
      let t;
      if (this.fill === 1) t = Math.hypot(u - fx, v - fy) / rad;
      else if (this.fill === 2) t = Math.max(Math.abs(u - fx), Math.abs(v - fy)) / rad;
      else t = ((u - fx) * dx + (v - fy) * dy) / l2;
      const c = g.sample(Math.min(1, Math.max(0, t)));
      const i = (y * w + x) * 4;
      d[i] = c.r * 255; d[i + 1] = c.g * 255; d[i + 2] = c.b * 255; d[i + 3] = c.a * 255;
    }
    ctx.putImageData(im, 0, 0);
    this.emit_changed();
  }
}

// ---------------------------------------------------------------------------------------------------- StyleBox
export const SIDE_LEFT = 0, SIDE_TOP = 1, SIDE_RIGHT = 2, SIDE_BOTTOM = 3;
export class StyleBox extends Resource {
  constructor() { super(); this.content_margin_left = -1; this.content_margin_top = -1; this.content_margin_right = -1; this.content_margin_bottom = -1; }
  _style_margin(_side) { return 0; }
  get_margin(side) {
    const v = [this.content_margin_left, this.content_margin_top, this.content_margin_right, this.content_margin_bottom][side];
    return v >= 0 ? v : this._style_margin(side);
  }
  get_content_margin(side) { return this.get_margin(side); }
  set_content_margin(side, v) { this[['content_margin_left', 'content_margin_top', 'content_margin_right', 'content_margin_bottom'][side]] = v; this.emit_changed(); }
  set_content_margin_all(v) { this.content_margin_left = this.content_margin_top = this.content_margin_right = this.content_margin_bottom = v; this.emit_changed(); }
  get_minimum_size() { return new Vector2(this.get_margin(0) + this.get_margin(2), this.get_margin(1) + this.get_margin(3)); }
  get_offset() { return new Vector2(this.get_margin(0), this.get_margin(1)); }
  is_empty() { return true; }
}
export class StyleBoxEmpty extends StyleBox {}
export class StyleBoxFlat extends StyleBox {
  constructor() {
    super();
    this.bg_color = new Color(0.6, 0.6, 0.6, 1);
    this.draw_center = true;
    this.border_width_left = 0; this.border_width_top = 0; this.border_width_right = 0; this.border_width_bottom = 0;
    this.border_color = new Color(0.8, 0.8, 0.8, 1); this.border_blend = false;
    this.corner_radius_top_left = 0; this.corner_radius_top_right = 0; this.corner_radius_bottom_right = 0; this.corner_radius_bottom_left = 0;
    this.corner_detail = 8;
    this.expand_margin_left = 0; this.expand_margin_top = 0; this.expand_margin_right = 0; this.expand_margin_bottom = 0;
    this.shadow_color = new Color(0, 0, 0, 0.6); this.shadow_size = 0; this.shadow_offset = new Vector2(0, 0);
    this.anti_aliasing = true; this.anti_aliasing_size = 1;
    this.skew = new Vector2(0, 0);
  }
  _style_margin(side) { return [this.border_width_left, this.border_width_top, this.border_width_right, this.border_width_bottom][side]; }
  is_empty() { return false; }
  set_corner_radius_all(r) { this.corner_radius_top_left = this.corner_radius_top_right = this.corner_radius_bottom_right = this.corner_radius_bottom_left = r; this.emit_changed(); }
  set_border_width_all(w) { this.border_width_left = this.border_width_top = this.border_width_right = this.border_width_bottom = w; this.emit_changed(); }
  set_expand_margin_all(m) { this.expand_margin_left = this.expand_margin_top = this.expand_margin_right = this.expand_margin_bottom = m; this.emit_changed(); }
  set_border_width(side, w) { this[['border_width_left', 'border_width_top', 'border_width_right', 'border_width_bottom'][side]] = w; this.emit_changed(); }
  set_corner_radius(c, r) { this[['corner_radius_top_left', 'corner_radius_top_right', 'corner_radius_bottom_right', 'corner_radius_bottom_left'][c]] = r; this.emit_changed(); }
  // Ключ кеша растеризации (render.js): все поля, влияющие на вид.
  _key() {
    const c = (x) => `${x.r.toFixed(3)},${x.g.toFixed(3)},${x.b.toFixed(3)},${x.a.toFixed(3)}`;
    return [c(this.bg_color), this.draw_center ? 1 : 0, this.border_width_left, this.border_width_top, this.border_width_right, this.border_width_bottom,
      c(this.border_color), this.border_blend ? 1 : 0, this.corner_radius_top_left, this.corner_radius_top_right, this.corner_radius_bottom_right,
      this.corner_radius_bottom_left, this.expand_margin_left, this.expand_margin_top, this.expand_margin_right, this.expand_margin_bottom,
      c(this.shadow_color), this.shadow_size, this.shadow_offset.x, this.shadow_offset.y, this.skew.x, this.skew.y].join('|');
  }
}

// ---------------------------------------------------------------------------------------------------- Theme
export class Theme extends Resource {
  constructor() { super(); this.items = new Map(); this.default_font = null; this.default_font_size = -1; this.default_base_scale = 0; }
  // kind: colors|constants|font_sizes|fonts|styles|icons
  get_item(kind, name, type) { return this.items.get(`${type}/${kind}/${name}`); }
  has_item(kind, name, type) { return this.items.has(`${type}/${kind}/${name}`); }
  set_item(kind, name, type, v) { this.items.set(`${type}/${kind}/${name}`, v); this.emit_changed(); }
  get_type_variation_base(type) { const b = this.items.get(`${type}/base_type`); return b || ''; }
  set_color(n, t, v) { this.set_item('colors', n, t, v); }
  set_constant(n, t, v) { this.set_item('constants', n, t, v); }
  set_font_size(n, t, v) { this.set_item('font_sizes', n, t, v); }
  set_font(n, t, v) { this.set_item('fonts', n, t, v); }
  set_stylebox(n, t, v) { this.set_item('styles', n, t, v); }
  get_color(n, t) { return this.get_item('colors', n, t); }
  get_constant(n, t) { return this.get_item('constants', n, t); }
  get_stylebox(n, t) { return this.get_item('styles', n, t); }
  has_color(n, t) { return this.has_item('colors', n, t); }
}

// ---------------------------------------------------------------------------------------------------- Shaders
// Shader: GLSL-модуль из src/shaders/<имя>.js — { frag: 'GLSL ES 1.0', uniforms: {имя: [тип, значение по умолчанию]},
// texture: bool (нужен TEXTURE), time: bool, screen: bool }. render.js создаёт по нему Phaser Shader.
export class Shader extends Resource {
  constructor(def = null, path = '') { super(); this.def = def; this.resource_path = path; }
  get code() { return this.def ? this.def.frag : ''; }
}
export class ShaderMaterial extends Resource {
  constructor() { super(); this._shader = null; this.params = new Map(); }
  get shader() { return this._shader; }
  set shader(s) { this._shader = s; this.emit_changed(); }
  set_shader_parameter(name, v) { this.params.set(name, v); }
  get_shader_parameter(name) {
    if (this.params.has(name)) return this.params.get(name);
    const u = this._shader && this._shader.def && this._shader.def.uniforms[name];
    return u ? u[1] : null;
  }
  duplicate(deep = false) { const m = super.duplicate(deep); m.params = new Map(this.params); return m; }
}
export class CanvasItemMaterial extends Resource {
  constructor() { super(); this.blend_mode = 0; this.light_mode = 0; }
}

// ---------------------------------------------------------------------------------------------------- load()
// Реестр res:// -> ресурс. Заполняется в src/res_index.js (сгенерированный список сцен, шейдеров, иконок).
const _registry = new Map();
const _cache = new Map();
export function register_res(path, factory) { _registry.set(path, factory); }
export function load(path) {
  if (_cache.has(path)) return _cache.get(path);
  const f = _registry.get(path);
  if (!f) { console.error('load: unknown resource ' + path); return null; }
  const r = f();
  if (r && typeof r === 'object' && 'resource_path' in r && !r.resource_path) r.resource_path = path;
  _cache.set(path, r);
  return r;
}
export const preload = load;
export function res_exists(path) { return _registry.has(path); }
