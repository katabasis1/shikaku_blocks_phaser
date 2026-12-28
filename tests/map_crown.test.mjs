// 22.4, сессия 61: корона коронного уровня на карте (MapPath.crown_rect) — маленькая, целиком над кружком и не
// задевает соседей. Проверка по контуру картинок из атласа public/assets/icons.png (альфа > ALPHA_MIN), а не по
// рамкам: кружок выше коронного сдвинут вбок на 50 или 120 px, и рамка звёзд у него всегда пересекает рамку короны.
//   — звёзды кружка выше (он пройден): зазор ≥ MIN_GAP px; под курсором (корона или кружок выше ×HOVER_SCALE) — не
//     касаются;
//   — плашка главы над последним уровнем главы (у текущего крупного кружка): низ тени плашки выше верха короны на
//     MIN_GAP px, под курсором — не касается;
//   — корона висит над кружком: низ выше его верхнего края на CROWN_LIFT px (просвет, не касается);
//   — у всех кружков один размер (и у крупного текущего), под курсором ×HOVER_SCALE; пропорции картинки.
import '../src/res_index.js';
import '../src/scripts_index.js';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { Vector2 } from '../src/gd/math.js';
import { Chapters } from '../src/scripts/chapters.js';
import { LevelPack } from '../src/scripts/level_pack.js';
import { MapPath } from '../src/scenes/map/map_path.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } return !!c; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIN_GAP = 3.0, ALPHA_MIN = 26, STEP_PX = 0.25;

// PNG RGBA 8 бит без чересстрочности (атлас собирается так) -> {w, h, data}.
function png_rgba(buf) {
  let p = 8, w = 0, h = 0, depth = 0, type = 0, lace = 0;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), kind = buf.toString('ascii', p + 4, p + 8), data = buf.subarray(p + 8, p + 8 + len);
    if (kind === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); depth = data[8]; type = data[9]; lace = data[12]; }
    else if (kind === 'IDAT') idat.push(data);
    else if (kind === 'IEND') break;
    p += 12 + len;
  }
  if (depth !== 8 || type !== 6 || lace !== 0) throw new Error(`атлас: PNG ${depth} бит, тип ${type}, чересстрочность ${lace}`);
  const raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * 4, out = new Uint8Array(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, row = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= 4 ? out[row + x - 4] : 0, b = y > 0 ? out[row - stride + x] : 0, c = x >= 4 && y > 0 ? out[row - stride + x - 4] : 0;
      let v = raw[src + x];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : (pb <= pc ? b : c); }
      out[row + x] = v & 255;
    }
  }
  return { w, h, data: out };
}
const atlas = png_rgba(fs.readFileSync(path.join(root, 'public/assets/icons.png')));
const frames = JSON.parse(fs.readFileSync(path.join(root, 'public/assets/icons.json'), 'utf8')).frames;
const alpha_at = (f, u, v) => atlas.data[((f.y + Math.min(f.h - 1, Math.floor(v))) * atlas.w + f.x + Math.min(f.w - 1, Math.floor(u))) * 4 + 3];

// Точки картинки name, растянутой на прямоугольник r: все непрозрачные и контур (у которых сосед прозрачный).
function shape(name, r) {
  const f = frames[name].frame, nx = Math.ceil(r.size.x / STEP_PX), ny = Math.ceil(r.size.y / STEP_PX);
  const solid = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && alpha_at(f, (i + 0.5) / nx * f.w, (j + 0.5) / ny * f.h) > ALPHA_MIN;
  const edge = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (solid(i, j) && !(solid(i - 1, j) && solid(i + 1, j) && solid(i, j - 1) && solid(i, j + 1))) {
      edge.push([r.position.x + (i + 0.5) * STEP_PX, r.position.y + (j + 0.5) * STEP_PX]);
    }
  }
  const inside = (x, y) => {
    const i = Math.floor((x - r.position.x) / STEP_PX), j = Math.floor((y - r.position.y) / STEP_PX);
    return solid(i, j);
  };
  return { edge, inside };
}
// Наименьшее расстояние между контурами; −1, если фигуры заходят друг на друга.
function gap(a, b) {
  if (a.edge.some(([x, y]) => b.inside(x, y)) || b.edge.some(([x, y]) => a.inside(x, y))) return -1;
  let best = Infinity;
  for (const [x, y] of a.edge) for (const [u, v] of b.edge) { const d = (x - u) * (x - u) + (y - v) * (y - v); if (d < best) best = d; }
  return Math.sqrt(best);
}
const stars = (c, rad) => [0, 1, 2].flatMap((i) => [shape('star', MapPath.star_rect(c, rad, i)), shape('star_empty', MapPath.star_rect(c, rad, i))]);
const crown = (c, d, s) => shape('crown', MapPath.crown_rect(c, d, s));
const min_gap = (a, list) => Math.min(...list.map((b) => gap(a, b)));

const W = 720, H = MapPath.total_height(LevelPack.count() + 200), HS = MapPath.HOVER_SCALE, D = MapPath.NODE_D;
check(frames.crown && frames.crown_locked && frames.star && frames.star_empty && frames.crown.frame.w === frames.crown_locked.frame.w,
  'корона: картинки crown, crown_locked, star, star_empty в атласе');

// Кружок выше коронного: сдвиги повторяются с периодом НОК(PERIOD, CROWN_EVERY) = 40 уровней.
{
  const seen = new Map();
  for (let n = Chapters.CROWN_EVERY; n <= 400; n += Chapters.CROWN_EVERY) {
    if (Chapters.is_start(n + 1)) continue; // над последним уровнем главы — плашка, кружок выше ещё дальше
    const c = MapPath.road_point(n, W, H), a = MapPath.road_point(n + 1, W, H), k = `${(a.x - c.x).toFixed(1)}:${(a.y - c.y).toFixed(1)}`;
    if (!seen.has(k)) seen.set(k, [c, a]);
  }
  check(seen.size === 4, `корона: сдвигов кружка выше ${seen.size} (${[...seen.keys()].join(' ')})`);
  for (const [k, [c, a]] of seen) {
    const g = min_gap(crown(c, D, 1.0), stars(a, D * 0.5));
    const g_hover = min_gap(crown(c, D * HS, HS), stars(a, D * 0.5));
    const g_above = min_gap(crown(c, D, 1.0), stars(a, D * HS * 0.5));
    check(g >= MIN_GAP && g_hover > 0.0 && g_above > 0.0,
      `корона и звёзды кружка выше (сдвиг ${k}): зазор ${g.toFixed(1)}, под курсором ${g_hover.toFixed(1)} / ${g_above.toFixed(1)}`);
  }
}

// Плашка главы над последним уровнем главы: тень плашки выше короны (худшее — крупный текущий кружок).
{
  let worst = Infinity, worst_hover = Infinity;
  for (const first of Chapters.FIRST) {
    if (first < 2) continue;
    const n = first - 1, c = MapPath.road_point(n, W, H);
    const by = H - MapPath.PAD_BOTTOM - (MapPath.rise(n) + MapPath.rise(first)) * 0.5;
    const low = by - MapPath.BANNER_H * 0.5 - MapPath.BANNER_DEPTH * 0.5 + MapPath.BANNER_H + MapPath.BANNER_DEPTH + MapPath.BANNER_SHADOW;
    for (const d of [D, MapPath.CURRENT_D]) {
      worst = Math.min(worst, MapPath.crown_rect(c, d, 1.0).position.y - low);
      worst_hover = Math.min(worst_hover, MapPath.crown_rect(c, d * HS, HS).position.y - low);
    }
  }
  check(worst >= MIN_GAP && worst_hover > 0.0, `корона и плашка главы: зазор ${worst.toFixed(1)}, под курсором ${worst_hover.toFixed(1)}`);
}

// Висит над кружком с просветом (не касается его); один размер у всех кружков; под курсором растёт вместе с кружком.
{
  const c = new Vector2(300, 900);
  let above = true;
  for (const [d, s] of [[D, 1.0], [MapPath.CURRENT_D, 1.0], [D * HS, HS], [MapPath.CURRENT_D * HS, HS]]) {
    const r = MapPath.crown_rect(c, d, s), bottom = r.position.y + r.size.y - c.y;
    above = above && Math.abs(r.position.x + r.size.x * 0.5 - c.x) < 1e-6 && Math.abs(bottom - (-d * 0.5 - MapPath.CROWN_LIFT * s)) < 1e-6;
  }
  // Нижний ряд картинки непрозрачен — просвет на экране равен CROWN_LIFT, а не больше из-за пустых полей.
  const f0 = frames.crown.frame;
  let low_row = 0;
  for (let u = 0; u < f0.w; u++) if (alpha_at(f0, u, f0.h - 1) > ALPHA_MIN) low_row++;
  check(above && MapPath.CROWN_LIFT >= 6.0 && low_row > 0, `корона над кружком с просветом ${MapPath.CROWN_LIFT} px`);
  const a = MapPath.crown_rect(c, D, 1.0), b = MapPath.crown_rect(c, MapPath.CURRENT_D, 1.0), h = MapPath.crown_rect(c, D * HS, HS);
  const f = frames.crown.frame;
  check(a.size.is_equal_approx(b.size) && Math.abs(h.size.x - a.size.x * HS) < 1e-6 && a.size.x <= D * 0.4
    && Math.abs(a.size.y / a.size.x - f.h / f.w) < 1e-6,
    `корона маленькая (${a.size.x}×${a.size.y.toFixed(1)} у кружка ${D}), у текущего та же, под курсором ×${HS}`);
}

console.log(`map_crown: ok ${ok}, bad ${bad}`);
if (bad) process.exitCode = 1;
