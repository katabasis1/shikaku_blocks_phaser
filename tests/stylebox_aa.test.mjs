// Сессия 57: ровная обводка StyleBoxFlat (жалоба игрока: рамка «КУПЛЕНО» в магазине рваная, толщина скачет).
// Геометрия render_geom.stylebox_piece растеризуется здесь как видеочип — по центрам пикселей, без MSAA, смешиванием
// «поверх», — при масштабе окна игрока (0,611), телефона (1,5) и ПК (0,844), с долями пикселя в положении. Затем по
// нормалям к средней линии рамки (как tools/ring_measure.py на снимке) — видимая толщина и где внешний край.
// Проверки: толщина одна по всему контуру, внешний край на месте (уголки не «втянуты», у пилюли нет «носиков»),
// внешнее сглаживание — от цвета рамки к прозрачному наружу (было вывернуто), ширина сглаживания — 1 px экрана, но не
// шире рамки; px = 0 — как раньше (1 единица);
// отрезков на скругление — по радиусу на экране; узел пересобирает геометрию при смене масштаба (Renderer._geometry).
import { stylebox_piece, corner_detail_for } from '../src/gd/render_geom.js';
import { StyleBoxFlat } from '../src/gd/resources.js';
import { Vector2 } from '../src/gd/math.js';
import { Color } from '../src/core/color.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } };

const LINE = new Color(0.184, 0.812, 0.471, 1), FILL = new Color(0.867, 0.973, 0.91, 1), BG = [0.953, 0.937, 1];
function owned_box() { // как ShopPanel «КУПЛЕНО» (src/scenes/ui/shop_panel.js)
  const b = new StyleBoxFlat(); b.bg_color = FILL; b.border_color = LINE; b.set_border_width_all(4); b.set_corner_radius_all(42);
  return b;
}
const RECT = (x, y, w, h) => ({ position: new Vector2(x, y), size: new Vector2(w, h) });

// Растеризация: вершины (единицы) × k + (ox, oy) -> пиксели; пиксель закрашен, если его центр в треугольнике.
function raster(piece, k, ox, oy, W, H) {
  const img = new Float32Array(W * H * 3);
  for (let i = 0; i < W * H; i++) img.set(BG, i * 3);
  const v = piece.v, F = 10, I = piece.i;
  for (let t = 0; t < I.length; t += 3) {
    const P = [I[t], I[t + 1], I[t + 2]].map((n) => ({ x: v[n * F] * k + ox, y: v[n * F + 1] * k + oy, c: v.slice(n * F + 6, n * F + 10) }));
    const area = (P[1].x - P[0].x) * (P[2].y - P[0].y) - (P[2].x - P[0].x) * (P[1].y - P[0].y);
    if (Math.abs(area) < 1e-12) continue;
    const x0 = Math.max(0, Math.floor(Math.min(P[0].x, P[1].x, P[2].x))), x1 = Math.min(W - 1, Math.ceil(Math.max(P[0].x, P[1].x, P[2].x)));
    const y0 = Math.max(0, Math.floor(Math.min(P[0].y, P[1].y, P[2].y))), y1 = Math.min(H - 1, Math.ceil(Math.max(P[0].y, P[1].y, P[2].y)));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      const w0 = ((P[1].x - px) * (P[2].y - py) - (P[2].x - px) * (P[1].y - py)) / area;
      const w1 = ((P[2].x - px) * (P[0].y - py) - (P[0].x - px) * (P[2].y - py)) / area;
      const w2 = 1 - w0 - w1;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue; // доли пикселя на ребре — неважно для замера
      const c = [0, 1, 2, 3].map((j) => w0 * P[0].c[j] + w1 * P[1].c[j] + w2 * P[2].c[j]);
      const o = (y * W + x) * 3;
      for (let j = 0; j < 3; j++) img[o + j] = img[o + j] * (1 - c[3]) + c[j] * c[3];
    }
  }
  return img;
}
// Замер, как tools/ring_measure.py: толщина по нормалям средней линии рамки и отклонение внешнего края.
function measure(img, W, H, x, y, w, h, t) {
  const at = (xx, yy) => {
    const x0 = Math.floor(xx - 0.5), y0 = Math.floor(yy - 0.5), fx = xx - 0.5 - x0, fy = yy - 0.5 - y0;
    const g = (X, Y) => img[(Math.min(H - 1, Math.max(0, Y)) * W + Math.min(W - 1, Math.max(0, X))) * 3]; // красный
    return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy;
  };
  const cov = (r, bg) => Math.min(1, Math.max(0, (bg - r) / (bg - LINE.r)));
  const R = h / 2, rc = R - t / 2, cx0 = x + R, cx1 = x + w - R, cy = y + h / 2, L = cx1 - cx0, per = 2 * L + 2 * Math.PI * rc;
  const n = Math.floor(per * 2), th = [], edge = [];
  for (let i = 0; i < n; i++) {
    let s = (i * per) / n, p;
    if (s < L) p = [cx0 + s, cy - rc, 0, -1];
    else if ((s -= L) < Math.PI * rc) { const a = -Math.PI / 2 + s / rc; p = [cx1 + rc * Math.cos(a), cy + rc * Math.sin(a), Math.cos(a), Math.sin(a)]; }
    else if ((s -= Math.PI * rc) < L) p = [cx1 - s, cy + rc, 0, 1];
    else { s -= L; const a = Math.PI / 2 + s / rc; p = [cx0 + rc * Math.cos(a), cy + rc * Math.sin(a), Math.cos(a), Math.sin(a)]; }
    // Край — по площади: сколько рамки снаружи от средней линии (ровно t/2, если край на месте).
    let acc = 0, out = 0; const st = 0.05, span = t / 2 + 3;
    for (let d = -span; d <= span; d += st) {
      const c = cov(at(p[0] + p[2] * d, p[1] + p[3] * d), d > 0 ? BG[0] : FILL.r); acc += c * st;
      if (d > 0) out += c * st;
    }
    th.push(acc); edge.push(out - t / 2);
  }
  const mean = (a) => a.reduce((q, z) => q + z, 0) / a.length, sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((z) => (z - m) ** 2))); };
  return { t, mean: mean(th), min: Math.min(...th), max: Math.max(...th), sd: sd(th), esd: sd(edge), emax: Math.max(...edge.map((z) => Math.abs(z - mean(edge)))) };
}
const fmt = (m) => `видно ${m.mean.toFixed(2)} из ${m.t.toFixed(2)} px (${m.min.toFixed(2)}…${m.max.toFixed(2)}, σ ${m.sd.toFixed(3)}), край σ ${m.esd.toFixed(3)} макс ${m.emax.toFixed(2)}`;

// 1. Окно игрока (0,611), телефон (1,5), ПК (0,844); доли пикселя в положении.
for (const [name, k] of [['окно 440 px', 0.6111], ['телефон', 1.5], ['ПК', 0.8438]]) {
  for (const [fx, fy] of [[0.44, 0.92], [0, 0], [0.73, 0.31]]) {
    const piece = stylebox_piece(owned_box(), RECT(0, 0, 168, 84), 1 / k);
    const W = Math.ceil(168 * k + 8), H = Math.ceil(84 * k + 8), ox = 4 + fx, oy = 4 + fy;
    const m = measure(raster(piece, k, ox, oy, W, H), W, H, ox, oy, 168 * k, 84 * k, 4 * k);
    if (fx === 0.44) console.log(`  ${name}: ${fmt(m)}`);
    check(Math.abs(m.mean - 4 * k) < 0.15, `${name} ${fx}: толщина в среднем как задано — ${fmt(m)}`);
    check(m.sd < 0.12, `${name} ${fx}: толщина одна по контуру — ${fmt(m)}`);
    check(m.esd < 0.08 && m.emax < 0.2, `${name} ${fx}: внешний край ровный — ${fmt(m)}`);
  }
}

// 2. Внешнее сглаживание: самые внешние вершины прозрачны, на aa/2 внутрь от края — цвет рамки непрозрачный.
{
  const k = 0.6111, aa = 1 / k, p = stylebox_piece(owned_box(), RECT(0, 0, 168, 84), 1 / k);
  let minx = 1e9; for (let i = 0; i < p.v.length; i += 10) minx = Math.min(minx, p.v[i]);
  check(Math.abs(minx + aa / 2) < 1e-6, `сглаживание = 1 px экрана: внешний край на -aa/2 (${minx.toFixed(3)}, ждали ${(-aa / 2).toFixed(3)})`);
  let outer_a = 0, cnt = 0, colored = 0;
  for (let i = 0; i < p.v.length; i += 10) {
    if (Math.abs(p.v[i] - minx) < 1e-6) { outer_a = Math.max(outer_a, p.v[i + 9]); cnt++; }
    if (Math.abs(p.v[i] - aa / 2) < 1e-6 && Math.abs(p.v[i + 1] - 42) < 2 && p.v[i + 6] === LINE.r && p.v[i + 9] === 1) colored++;
  }
  check(cnt > 0 && outer_a === 0, `самые внешние вершины прозрачные (альфа ${outer_a}, вершин ${cnt})`);
  check(colored > 0, 'на aa/2 внутрь от края — непрозрачный цвет рамки');
}
// 3. px = 0 (без масштаба) — сглаживание 1 единица и 8 отрезков, как в Godot; крупно (px < 1) — тоже 1 единица.
{
  const n0 = stylebox_piece(owned_box(), RECT(0, 0, 168, 84)).n, n1 = stylebox_piece(owned_box(), RECT(0, 0, 168, 84), 0).n;
  check(n0 === n1, `px не задан = px 0 (${n0}, ${n1})`);
  let minx = 1e9; const p = stylebox_piece(owned_box(), RECT(0, 0, 168, 84), 1 / 1.5);
  for (let i = 0; i < p.v.length; i += 10) minx = Math.min(minx, p.v[i]);
  check(Math.abs(minx + 0.5) < 1e-6, `телефон (1,5): сглаживание 1 единица, как раньше (${minx.toFixed(3)})`);
  const b = owned_box(); const q = stylebox_piece(b, RECT(0, 0, 168, 84));
  // На уголок (detail+1) вершин: заливка (1 слой), её сглаживание и 3 кольца рамки (по 2 слоя) — 9 слоёв × 4 уголка.
  check(q.n === 36 * 9, `px 0: corner_detail 8 (${q.n} вершин)`);
}
// 4. Отрезков на скругление — по радиусу на экране: 25 px — 9, 63 px — 14, мелочь — corner_detail, предел 32.
check(corner_detail_for(8, 25.7) === 9, `радиус 25,7 px -> ${corner_detail_for(8, 25.7)}`);
check(corner_detail_for(8, 63) === 14, `радиус 63 px -> ${corner_detail_for(8, 63)}`);
check(corner_detail_for(8, 3) === 8 && corner_detail_for(12, 3) === 12, 'мелкий радиус — не меньше corner_detail');
check(corner_detail_for(8, 1e6) === 32, 'огромный — не больше 32');
{
  const p1 = stylebox_piece(owned_box(), RECT(0, 0, 168, 84), 1 / 1.5), p0 = stylebox_piece(owned_box(), RECT(0, 0, 168, 84));
  check(p1.n === 36 * 15, `телефон: 14 отрезков на четверть (${p1.n} вершин против ${p0.n})`);
}
// 5. Сглаживание не шире самой тонкой рамки: рамка 1 при масштабе 0,5 — 1 единица; рамка 2 — 2; без рамки — 2.
for (const [bw, want] of [[1, 1], [2, 2], [0, 2]]) {
  const b = owned_box(); b.set_border_width_all(bw);
  const p = stylebox_piece(b, RECT(0, 0, 168, 84), 2);
  let minx = 1e9; for (let i = 0; i < p.v.length; i += 10) minx = Math.min(minx, p.v[i]);
  check(Math.abs(minx + want / 2) < 1e-6, `рамка ${bw}, px 2: сглаживание ${(-2 * minx).toFixed(2)} (ждали ${want})`);
}
// 6. Крайности (узел почти схлопнут — px огромный; тень; без сглаживания) — без NaN.
{
  const b = owned_box(); b.shadow_size = 10; b.shadow_offset = new Vector2(0, 6);
  for (const px of [1e4, 1e-3, 0]) {
    const p = stylebox_piece(b, RECT(0, 0, 168, 84), px);
    check(p.v.every(Number.isFinite), `px ${px}: все числа конечны`);
  }
  b.anti_aliasing = false;
  const n = stylebox_piece(b, RECT(0, 0, 168, 84), 1 / 0.611).n;
  check(n > 0, 'без сглаживания — рисуется');
}
// 7. border_blend (как в Godot): рамка от цвета заливки внутри к цвету рамки снаружи, внутреннего кольца сглаживания нет.
{
  const b = owned_box(); b.border_blend = true;
  const p = stylebox_piece(b, RECT(0, 0, 168, 84), 0);
  let inner_fill = 0;
  for (let i = 0; i < p.v.length; i += 10) if (Math.abs(p.v[i] - 4) < 1e-6 && Math.abs(p.v[i + 1] - 42) < 2 && p.v[i + 6] === FILL.r) inner_fill++;
  check(inner_fill > 0, 'border_blend: на внутреннем краю рамки — цвет заливки');
}

console.log(`stylebox_aa: ok ${ok}, bad ${bad}`);
if (bad) process.exit(1);
