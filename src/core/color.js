// Аналог Godot Color: компоненты 0..1. Методы — как в Godot (darkened, lightened, lerp), чтобы переносить
// формулы цвета построчно.
export class Color {
  constructor(r = 0, g = 0, b = 0, a = 1) { this.r = r; this.g = g; this.b = b; this.a = a; }
  static hex(h, a = 1) { // 0xRRGGBB
    return new Color(((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255, a);
  }
  static html(s) { // "#RRGGBB" | "#RRGGBBAA" | "RRGGBB"
    s = s.replace('#', '');
    const n = (i) => parseInt(s.substr(i, 2), 16) / 255;
    return new Color(n(0), n(2), n(4), s.length >= 8 ? n(6) : 1);
  }
  clone() { return new Color(this.r, this.g, this.b, this.a); }
  withAlpha(a) { return new Color(this.r, this.g, this.b, a); }
  darkened(t) { return new Color(this.r * (1 - t), this.g * (1 - t), this.b * (1 - t), this.a); }
  lightened(t) { return new Color(this.r + (1 - this.r) * t, this.g + (1 - this.g) * t, this.b + (1 - this.b) * t, this.a); }
  lerp(c, t) {
    return new Color(this.r + (c.r - this.r) * t, this.g + (c.g - this.g) * t, this.b + (c.b - this.b) * t, this.a + (c.a - this.a) * t);
  }
  mul(c) { return new Color(this.r * c.r, this.g * c.g, this.b * c.b, this.a * c.a); }
  get luminance() { return 0.2126 * this.r + 0.7152 * this.g + 0.0722 * this.b; }
  // 0xRRGGBB для Phaser (tint, fillStyle)
  toInt() {
    const c = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
    return (c(this.r) << 16) | (c(this.g) << 8) | c(this.b);
  }
  toCss() {
    const c = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
    return `rgba(${c(this.r)},${c(this.g)},${c(this.b)},${+this.a.toFixed(4)})`;
  }
  toArray() { return [this.r, this.g, this.b, this.a]; }
  // --- дополнительно для порта сцен (Godot Color API)
  static from_hsv(h, s, v, a = 1) {
    h = ((h % 1) + 1) % 1;
    const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - s * f), t = v * (1 - s * (1 - f));
    const m = [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6];
    return new Color(m[0], m[1], m[2], a);
  }
  static from_rgba8(r, g, b, a = 255) { return new Color(r / 255, g / 255, b / 255, a / 255); }
  get h() {
    const mx = Math.max(this.r, this.g, this.b), mn = Math.min(this.r, this.g, this.b), d = mx - mn;
    if (d === 0) return 0;
    let h;
    if (this.r === mx) h = (this.g - this.b) / d; else if (this.g === mx) h = 2 + (this.b - this.r) / d; else h = 4 + (this.r - this.g) / d;
    h /= 6; if (h < 0) h += 1;
    return h;
  }
  get s() { const mx = Math.max(this.r, this.g, this.b), mn = Math.min(this.r, this.g, this.b); return mx === 0 ? 0 : (mx - mn) / mx; }
  get v() { return Math.max(this.r, this.g, this.b); }
  get r8() { return Math.round(this.r * 255); }
  get g8() { return Math.round(this.g * 255); }
  get b8() { return Math.round(this.b * 255); }
  get a8() { return Math.round(this.a * 255); }
  get_luminance() { return this.luminance; }
  inverted() { return new Color(1 - this.r, 1 - this.g, 1 - this.b, this.a); }
  // Наложение over поверх this (Color.blend Godot).
  blend(over) {
    const sa = 1 - over.a, a = this.a * sa + over.a;
    if (a === 0) return new Color(0, 0, 0, 0);
    return new Color((this.r * this.a * sa + over.r * over.a) / a, (this.g * this.a * sa + over.g * over.a) / a,
      (this.b * this.a * sa + over.b * over.a) / a, a);
  }
  add(c) { return new Color(this.r + c.r, this.g + c.g, this.b + c.b, this.a + c.a); }
  sub(c) { return new Color(this.r - c.r, this.g - c.g, this.b - c.b, this.a - c.a); }
  mulf(k) { return new Color(this.r * k, this.g * k, this.b * k, this.a * k); }
  equals(c) { return c != null && this.r === c.r && this.g === c.g && this.b === c.b && this.a === c.a; }
  is_equal_approx(c) { const e = (a, b) => Math.abs(a - b) < 1e-5; return e(this.r, c.r) && e(this.g, c.g) && e(this.b, c.b) && e(this.a, c.a); }
  to_html(alpha = true) {
    const h = (v) => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0');
    return h(this.r) + h(this.g) + h(this.b) + (alpha ? h(this.a) : '');
  }
  toString() { return `(${this.r}, ${this.g}, ${this.b}, ${this.a})`; }
}
Color.WHITE = new Color(1, 1, 1, 1);
Color.BLACK = new Color(0, 0, 0, 1);
Color.TRANSPARENT = new Color(1, 1, 1, 0);
