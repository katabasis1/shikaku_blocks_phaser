// Vector2i / Rect2i Godot в виде простых объектов {x,y} и {x,y,w,h}.
export const v2 = (x, y) => ({ x, y });
export const veq = (a, b) => a.x === b.x && a.y === b.y;
// Ключ клетки для Map (Map сохраняет порядок вставки, как Dictionary Godot). Клетки поля неотрицательные.
export const vk = (x, y) => y * 4096 + x;
export const vkOf = (v) => v.y * 4096 + v.x;
export const vFromK = (k) => ({ x: k % 4096, y: Math.floor(k / 4096) });

export const rect = (x, y, w, h) => ({ x, y, w, h });
export const rclone = (r) => ({ x: r.x, y: r.y, w: r.w, h: r.h });
export const rend = (r) => ({ x: r.x + r.w, y: r.y + r.h });
export const req = (a, b) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
export const rhasPoint = (r, p) => p.x >= r.x && p.y >= r.y && p.x < r.x + r.w && p.y < r.y + r.h;
export const rarea = (r) => r.w * r.h;
export const rintersects = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
export const rencloses = (a, b) => b.x >= a.x && b.y >= a.y && b.x + b.w <= a.x + a.w && b.y + b.h <= a.y + a.h;

// Целочисленное деление и остаток как в GDScript (деление к нулю, остаток со знаком делимого).
export const idiv = (a, b) => Math.trunc(a / b);
export const clampi = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const clampf = clampi;
export const lerpf = (a, b, t) => a + (b - a) * t;
export const inverseLerp = (a, b, v) => (a === b ? 0 : (v - a) / (b - a));
export const remap = (v, a0, a1, b0, b1) => lerpf(b0, b1, inverseLerp(a0, a1, v));
export const smoothstep = (e0, e1, x) => {
  if (e0 === e1) return x < e0 ? 0 : 1;
  const t = clampf((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
export const moveToward = (from, to, delta) => (Math.abs(to - from) <= delta ? to : from + Math.sign(to - from) * delta);
export const posmod = (a, b) => { const m = a % b; return m < 0 ? m + b : m; };
export const fposmod = posmod;
export const snappedf = (v, step) => (step === 0 ? v : Math.floor(v / step + 0.5) * step);
export const DEG = Math.PI / 180;
