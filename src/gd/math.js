// Мини-рантайм «как Godot» поверх Phaser (src/gd): Vector2, Rect2, Transform2D и функции @GlobalScope.
// Vector2 — изменяемый класс (как значение в GDScript: присваивание копирует — в порте зовём .clone() там, где
// GDScript копировал бы значение и потом менял копию). Операции возвращают новые векторы.
export class Vector2 {
  constructor(x = 0, y = 0) { this.x = x; this.y = y; }
  static get ZERO() { return new Vector2(0, 0); }
  static get ONE() { return new Vector2(1, 1); }
  static get UP() { return new Vector2(0, -1); }
  static get DOWN() { return new Vector2(0, 1); }
  static get LEFT() { return new Vector2(-1, 0); }
  static get RIGHT() { return new Vector2(1, 0); }
  static from(o) { return o instanceof Vector2 ? o.clone() : new Vector2(o.x, o.y); }
  static from_angle(a) { return new Vector2(Math.cos(a), Math.sin(a)); }
  clone() { return new Vector2(this.x, this.y); }
  set(x, y) { this.x = x; this.y = y; return this; }
  copy(v) { this.x = v.x; this.y = v.y; return this; }
  add(v) { return typeof v === 'number' ? new Vector2(this.x + v, this.y + v) : new Vector2(this.x + v.x, this.y + v.y); }
  sub(v) { return typeof v === 'number' ? new Vector2(this.x - v, this.y - v) : new Vector2(this.x - v.x, this.y - v.y); }
  mul(v) { return typeof v === 'number' ? new Vector2(this.x * v, this.y * v) : new Vector2(this.x * v.x, this.y * v.y); }
  div(v) { return typeof v === 'number' ? new Vector2(this.x / v, this.y / v) : new Vector2(this.x / v.x, this.y / v.y); }
  neg() { return new Vector2(-this.x, -this.y); }
  dot(v) { return this.x * v.x + this.y * v.y; }
  cross(v) { return this.x * v.y - this.y * v.x; }
  length() { return Math.hypot(this.x, this.y); }
  length_squared() { return this.x * this.x + this.y * this.y; }
  normalized() { const l = this.length(); return l > 0 ? new Vector2(this.x / l, this.y / l) : new Vector2(); }
  distance_to(v) { return Math.hypot(v.x - this.x, v.y - this.y); }
  distance_squared_to(v) { const dx = v.x - this.x, dy = v.y - this.y; return dx * dx + dy * dy; }
  angle() { return Math.atan2(this.y, this.x); }
  angle_to_point(v) { return Math.atan2(v.y - this.y, v.x - this.x); }
  direction_to(v) { return v.sub(this).normalized(); }
  rotated(a) { const c = Math.cos(a), s = Math.sin(a); return new Vector2(this.x * c - this.y * s, this.x * s + this.y * c); }
  orthogonal() { return new Vector2(this.y, -this.x); }
  lerp(v, t) { return new Vector2(this.x + (v.x - this.x) * t, this.y + (v.y - this.y) * t); }
  abs() { return new Vector2(Math.abs(this.x), Math.abs(this.y)); }
  floor() { return new Vector2(Math.floor(this.x), Math.floor(this.y)); }
  ceil() { return new Vector2(Math.ceil(this.x), Math.ceil(this.y)); }
  round() { return new Vector2(gdRound(this.x), gdRound(this.y)); }
  sign() { return new Vector2(Math.sign(this.x), Math.sign(this.y)); }
  min(v) { return new Vector2(Math.min(this.x, v.x), Math.min(this.y, v.y)); }
  max(v) { return new Vector2(Math.max(this.x, v.x), Math.max(this.y, v.y)); }
  clamp(lo, hi) { return new Vector2(Math.min(Math.max(this.x, lo.x), hi.x), Math.min(Math.max(this.y, lo.y), hi.y)); }
  limit_length(l = 1) { const n = this.length(); return n > l && n > 0 ? this.mul(l / n) : this.clone(); }
  move_toward(to, d) { const v = to.sub(this), l = v.length(); return l <= d || l < 1e-5 ? to.clone() : this.add(v.mul(d / l)); }
  snapped(s) { return new Vector2(snapped(this.x, s.x), snapped(this.y, s.y)); }
  min_axis_index() { return this.x < this.y ? 0 : 1; }
  max_axis_index() { return this.x < this.y ? 1 : 0; }
  aspect() { return this.x / this.y; }
  equals(v) { return v != null && this.x === v.x && this.y === v.y; }
  is_equal_approx(v) { return is_equal_approx(this.x, v.x) && is_equal_approx(this.y, v.y); }
  is_zero_approx() { return is_zero_approx(this.x) && is_zero_approx(this.y); }
  toString() { return `(${this.x}, ${this.y})`; }
}
export const V = (x = 0, y = x) => new Vector2(x, y);

// Vector3 Godot — только хранение и сравнение (HeartsBar.heart_state и т.п.).
export class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  clone() { return new Vector3(this.x, this.y, this.z); }
  equals(v) { return v != null && this.x === v.x && this.y === v.y && this.z === v.z; }
  is_equal_approx(v) { return is_equal_approx(this.x, v.x) && is_equal_approx(this.y, v.y) && is_equal_approx(this.z, v.z); }
  toString() { return `(${this.x}, ${this.y}, ${this.z})`; }
}

export class Rect2 {
  constructor(x = 0, y = 0, w = 0, h = 0) {
    if (x instanceof Vector2) { this.position = x.clone(); this.size = y instanceof Vector2 ? y.clone() : new Vector2(); } else {
      this.position = new Vector2(x, y); this.size = new Vector2(w, h);
    }
  }
  clone() { return new Rect2(this.position.x, this.position.y, this.size.x, this.size.y); }
  get end() { return this.position.add(this.size); }
  set end(v) { this.size = v.sub(this.position); }
  get_center() { return this.position.add(this.size.mul(0.5)); }
  get_area() { return this.size.x * this.size.y; }
  has_point(p) {
    return p.x >= this.position.x && p.y >= this.position.y && p.x < this.position.x + this.size.x && p.y < this.position.y + this.size.y;
  }
  grow(d) { return new Rect2(this.position.x - d, this.position.y - d, this.size.x + 2 * d, this.size.y + 2 * d); }
  grow_individual(l, t, r, b) { return new Rect2(this.position.x - l, this.position.y - t, this.size.x + l + r, this.size.y + t + b); }
  intersects(r) {
    return this.position.x < r.position.x + r.size.x && r.position.x < this.position.x + this.size.x &&
      this.position.y < r.position.y + r.size.y && r.position.y < this.position.y + this.size.y;
  }
  intersection(r) {
    const x0 = Math.max(this.position.x, r.position.x), y0 = Math.max(this.position.y, r.position.y);
    const x1 = Math.min(this.position.x + this.size.x, r.position.x + r.size.x), y1 = Math.min(this.position.y + this.size.y, r.position.y + r.size.y);
    return x1 < x0 || y1 < y0 ? new Rect2() : new Rect2(x0, y0, x1 - x0, y1 - y0);
  }
  encloses(r) {
    return r.position.x >= this.position.x && r.position.y >= this.position.y &&
      r.position.x + r.size.x <= this.position.x + this.size.x && r.position.y + r.size.y <= this.position.y + this.size.y;
  }
  merge(r) {
    const x0 = Math.min(this.position.x, r.position.x), y0 = Math.min(this.position.y, r.position.y);
    const x1 = Math.max(this.position.x + this.size.x, r.position.x + r.size.x), y1 = Math.max(this.position.y + this.size.y, r.position.y + r.size.y);
    return new Rect2(x0, y0, x1 - x0, y1 - y0);
  }
  expand(p) { return this.merge(new Rect2(p.x, p.y, 0, 0)); }
  abs() {
    return new Rect2(Math.min(this.position.x, this.position.x + this.size.x), Math.min(this.position.y, this.position.y + this.size.y),
      Math.abs(this.size.x), Math.abs(this.size.y));
  }
  equals(r) { return r != null && this.position.equals(r.position) && this.size.equals(r.size); }
}

// Transform2D как в Godot: x = (a, b), y = (c, d), origin = (tx, ty); точка p -> (a*px + c*py + tx, b*px + d*py + ty).
export class Transform2D {
  constructor(a = 1, b = 0, c = 0, d = 1, tx = 0, ty = 0) { this.a = a; this.b = b; this.c = c; this.d = d; this.tx = tx; this.ty = ty; }
  static IDENTITY() { return new Transform2D(); }
  clone() { return new Transform2D(this.a, this.b, this.c, this.d, this.tx, this.ty); }
  // this * m (сначала m, потом this)
  mul(m) {
    return new Transform2D(this.a * m.a + this.c * m.b, this.b * m.a + this.d * m.b, this.a * m.c + this.c * m.d, this.b * m.c + this.d * m.d,
      this.a * m.tx + this.c * m.ty + this.tx, this.b * m.tx + this.d * m.ty + this.ty);
  }
  xform(p) { return new Vector2(this.a * p.x + this.c * p.y + this.tx, this.b * p.x + this.d * p.y + this.ty); }
  basis_xform(p) { return new Vector2(this.a * p.x + this.c * p.y, this.b * p.x + this.d * p.y); }
  affine_inverse() {
    const det = this.a * this.d - this.b * this.c;
    const id = det !== 0 ? 1 / det : 0;
    const a = this.d * id, b = -this.b * id, c = -this.c * id, d = this.a * id;
    return new Transform2D(a, b, c, d, -(a * this.tx + c * this.ty), -(b * this.tx + d * this.ty));
  }
  xform_inv(p) { return this.affine_inverse().xform(p); }
  get origin() { return new Vector2(this.tx, this.ty); }
  get_origin() { return new Vector2(this.tx, this.ty); }
  get_rotation() { return Math.atan2(this.b, this.a); }
  get_scale() {
    const det = this.a * this.d - this.b * this.c;
    const sx = Math.hypot(this.a, this.b);
    return new Vector2(sx, sx > 0 ? det / sx : Math.hypot(this.c, this.d));
  }
  // Control/Node2D: T(pos) * T(pivot) * R * S * T(-pivot)
  static compose(px, py, rot, sx, sy, pivx = 0, pivy = 0) {
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const a = cs * sx, b = sn * sx, c = -sn * sy, d = cs * sy;
    return new Transform2D(a, b, c, d, px + pivx - (a * pivx + c * pivy), py + pivy - (b * pivx + d * pivy));
  }
}

// --- @GlobalScope
export function gdRound(x) { return x < 0 ? -Math.round(-x) : Math.round(x); } // от нуля, как round() Godot
export const roundf = gdRound;
export function snapped(v, s) { return s === 0 ? v : Math.floor(v / s + 0.5) * s; }
export const is_equal_approx = (a, b) => a === b || Math.abs(a - b) < Math.max(1e-5 * Math.abs(a), 1e-5);
export const is_zero_approx = (a) => Math.abs(a) < 1e-5;
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const clampf = clamp;
export const clampi = clamp;
export const lerp = (a, b, t) => a + (b - a) * t;
export const lerpf = lerp;
export const inverse_lerp = (a, b, v) => (a === b ? 0 : (v - a) / (b - a));
export const remap = (v, a0, a1, b0, b1) => lerp(b0, b1, inverse_lerp(a0, a1, v));
export const smoothstep = (e0, e1, x) => {
  if (e0 === e1) return x < e0 ? 0 : 1;
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
export const move_toward = (f, t, d) => (Math.abs(t - f) <= d ? t : f + Math.sign(t - f) * d);
export const fposmod = (a, b) => { const m = a % b; return m < 0 ? m + b : m; };
export const posmod = fposmod;
export const wrapf = (v, lo, hi) => { const r = hi - lo; return r === 0 ? lo : lo + fposmod(v - lo, r); };
export const deg_to_rad = (d) => d * Math.PI / 180;
export const rad_to_deg = (r) => r * 180 / Math.PI;
export const TAU = Math.PI * 2;
export const PI = Math.PI;
export const signf = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
export const lerp_angle = (a, b, t) => { const d = fposmod(b - a + Math.PI, TAU) - Math.PI; return a + d * t; };
export const angle_difference = (a, b) => fposmod(b - a + Math.PI, TAU) - Math.PI;
export const ease = (x, c) => { // ease() Godot
  if (x < 0) x = 0; else if (x > 1) x = 1;
  if (c > 0) return c < 1 ? 1 - Math.pow(1 - x, 1 / c) : Math.pow(x, c);
  if (c < 0) return x < 0.5 ? Math.pow(x * 2, -c) * 0.5 : (1 - Math.pow(1 - (x - 0.5) * 2, -c)) * 0.5 + 0.5;
  return 0;
};
export const exp_decay = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
// Случайные числа @GlobalScope (randf, randi_range) — без зерна, как в Godot после randomize().
export const randf = () => Math.random();
export const randf_range = (a, b) => a + Math.random() * (b - a);
export const randi_range = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
export const randi = () => Math.floor(Math.random() * 4294967296);
