// Тесселяция команд рисования CanvasItem (node.js _cmd) в треугольники — как это делает Godot.
// Вершина: x y u v tu tv r g b a (локальные координаты узла; u,v — UV Godot 0..1 по прямоугольнику команды;
// tu,tv — координаты в GL-текстуре; цвет без премультипликации). Кусок: { tex, v: number[], i: number[] }.
// StyleBoxFlat — порт style_box_flat.cpp (Godot 4.x): adapt_values, draw_rounded_rectangle, сглаживание кольцами.

const F = 10;

export class Piece {
  constructor(tex) { this.tex = tex; this.v = []; this.i = []; this.n = 0; }
  vert(x, y, u, v, tu, tv, c, a = 1) { this.v.push(x, y, u, v, tu, tv, c.r, c.g, c.b, c.a * a); return this.n++; }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  xform(m) { // применить draw_set_transform
    if (!m) return this;
    const v = this.v;
    for (let k = 0; k < v.length; k += F) {
      const x = v[k], y = v[k + 1];
      v[k] = m.a * x + m.c * y + m.tx; v[k + 1] = m.b * x + m.d * y + m.ty;
    }
    return this;
  }
}

// --- прямоугольник/полилиния/круг/многоугольник
export function rect_piece(r, c, filled, w, px) {
  const p = new Piece(null);
  const x0 = r.position.x, y0 = r.position.y, x1 = x0 + r.size.x, y1 = y0 + r.size.y;
  if (filled) {
    const a = p.vert(x0, y0, 0, 0, 0, 0, c), b = p.vert(x1, y0, 1, 0, 0, 0, c), d = p.vert(x1, y1, 1, 1, 0, 0, c), e = p.vert(x0, y1, 0, 1, 0, 0, c);
    p.quad(a, b, d, e);
    return p;
  }
  // Контур: Godot рисует полосу шириной w (по половине наружу и внутрь); w < 0 — линия в 1 px.
  const hw = (w > 0 ? w : px) / 2;
  const ring = (ox0, oy0, ox1, oy1, ix0, iy0, ix1, iy1) => {
    const o = [[ox0, oy0], [ox1, oy0], [ox1, oy1], [ox0, oy1]], ii = [[ix0, iy0], [ix1, iy0], [ix1, iy1], [ix0, iy1]];
    const idx = [];
    for (let k = 0; k < 4; k++) {
      idx.push(p.vert(o[k][0], o[k][1], 0, 0, 0, 0, c), p.vert(ii[k][0], ii[k][1], 0, 0, 0, 0, c));
    }
    for (let k = 0; k < 4; k++) {
      const a = idx[k * 2], b = idx[k * 2 + 1], a2 = idx[((k + 1) % 4) * 2], b2 = idx[((k + 1) % 4) * 2 + 1];
      p.quad(a, a2, b2, b);
    }
  };
  ring(x0 - hw, y0 - hw, x1 + hw, y1 + hw, x0 + hw, y0 + hw, x1 - hw, y1 - hw);
  return p;
}

export function polyline_piece(pts, c, w, px, colors = null) {
  const p = new Piece(null);
  const n = pts.length;
  if (n < 2) return p;
  const hw = (w > 0 ? w : px) / 2;
  let prev = -1;
  for (let k = 0; k < n; k++) {
    // Нормаль вершины — средняя нормалей соседних отрезков (как canvas_item_add_polyline Godot).
    let tx = 0, ty = 0;
    if (k > 0) { const dx = pts[k].x - pts[k - 1].x, dy = pts[k].y - pts[k - 1].y, l = Math.hypot(dx, dy) || 1; tx += dx / l; ty += dy / l; }
    if (k < n - 1) { const dx = pts[k + 1].x - pts[k].x, dy = pts[k + 1].y - pts[k].y, l = Math.hypot(dx, dy) || 1; tx += dx / l; ty += dy / l; }
    const l = Math.hypot(tx, ty) || 1;
    const nx = -ty / l * hw, ny = tx / l * hw;
    const cc = colors ? colors[Math.min(k, colors.length - 1)] : c;
    const a = p.vert(pts[k].x + nx, pts[k].y + ny, k / (n - 1), 0, 0, 0, cc), b = p.vert(pts[k].x - nx, pts[k].y - ny, k / (n - 1), 1, 0, 0, cc);
    if (prev >= 0) p.quad(prev, a, b, prev + 1);
    prev = a;
  }
  return p;
}

export function circle_piece(pos, rad, c, filled, w, px) {
  const N = 64; // Godot: 64 сегмента
  if (!filled) {
    const pts = [];
    for (let k = 0; k <= N; k++) { const t = (k / N) * Math.PI * 2; pts.push({ x: pos.x + Math.cos(t) * rad, y: pos.y + Math.sin(t) * rad }); }
    return polyline_piece(pts, c, w, px);
  }
  const p = new Piece(null);
  const ctr = p.vert(pos.x, pos.y, 0.5, 0.5, 0, 0, c);
  for (let k = 0; k < N; k++) {
    const t = (k / N) * Math.PI * 2, cs = Math.cos(t), sn = Math.sin(t);
    p.vert(pos.x + cs * rad, pos.y + sn * rad, 0.5 + cs * 0.5, 0.5 + sn * 0.5, 0, 0, c);
  }
  for (let k = 0; k < N; k++) p.tri(ctr, ctr + 1 + k, ctr + 1 + ((k + 1) % N));
  return p;
}

export function arc_points(center, radius, a0, a1, count) {
  const pts = [];
  for (let k = 0; k < count; k++) {
    const t = a0 + (a1 - a0) * (count > 1 ? k / (count - 1) : 0);
    pts.push({ x: center.x + Math.cos(t) * radius, y: center.y + Math.sin(t) * radius });
  }
  return pts;
}

// Ушная триангуляция простого многоугольника (Geometry2D.triangulate_polygon).
export function triangulate(pts) {
  const n = pts.length;
  if (n < 3) return [];
  let area = 0;
  for (let k = 0; k < n; k++) { const a = pts[k], b = pts[(k + 1) % n]; area += a.x * b.y - b.x * a.y; }
  const idx = [];
  for (let k = 0; k < n; k++) idx.push(area > 0 ? k : n - 1 - k);
  const out = [];
  const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const inside = (p, a, b, c) => cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  let guard = 0;
  while (idx.length > 3 && guard++ < 10000) {
    let cut = false;
    for (let k = 0; k < idx.length; k++) {
      const i0 = idx[(k + idx.length - 1) % idx.length], i1 = idx[k], i2 = idx[(k + 1) % idx.length];
      const a = pts[i0], b = pts[i1], c = pts[i2];
      if (cross(a, b, c) <= 0) continue;
      let ok = true;
      for (const j of idx) { if (j === i0 || j === i1 || j === i2) continue; if (inside(pts[j], a, b, c)) { ok = false; break; } }
      if (!ok) continue;
      out.push(i0, i1, i2); idx.splice(k, 1); cut = true; break;
    }
    if (!cut) break; // вырожденный — веером
  }
  if (idx.length >= 3) for (let k = 1; k + 1 < idx.length; k++) out.push(idx[0], idx[k], idx[k + 1]);
  return out;
}

export function poly_piece(pts, c, colors = null, uvs = null) {
  const p = new Piece(null);
  if (pts.length < 3) return p;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of pts) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
  const w = x1 - x0 || 1, h = y1 - y0 || 1;
  for (let k = 0; k < pts.length; k++) {
    const q = pts[k];
    p.vert(q.x, q.y, uvs ? uvs[k].x : (q.x - x0) / w, uvs ? uvs[k].y : (q.y - y0) / h, 0, 0, colors ? colors[Math.min(k, colors.length - 1)] : c);
  }
  const t = triangulate(pts);
  for (let k = 0; k < t.length; k += 3) p.tri(t[k], t[k + 1], t[k + 2]);
  return p;
}

// --- текстура: rect (отрицательный размер — зеркало), src — область в пикселях текстуры, ti — {u0,v0,u1,v1,w,h}
export function tex_piece(tex, ti, r, src, c, tile, transpose) {
  const p = new Piece(tex);
  let x0 = r.position.x, y0 = r.position.y, x1 = x0 + r.size.x, y1 = y0 + r.size.y;
  const du = ti.u1 - ti.u0, dv = ti.v1 - ti.v0;
  let su0 = 0, sv0 = 0, su1 = 1, sv1 = 1;
  if (src) { su0 = src.position.x / ti.w; sv0 = src.position.y / ti.h; su1 = (src.position.x + src.size.x) / ti.w; sv1 = (src.position.y + src.size.y) / ti.h; }
  const emit = (ax, ay, bx, by, u0, v0, u1, v1) => {
    const T = (u, v) => [ti.u0 + du * u, ti.v0 + dv * v];
    const q = transpose ? [[u0, v0], [u0, v1], [u1, v1], [u1, v0]] : [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    const P = [[ax, ay], [bx, ay], [bx, by], [ax, by]];
    const U = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const ids = [];
    for (let k = 0; k < 4; k++) { const t = T(q[k][0], q[k][1]); ids.push(p.vert(P[k][0], P[k][1], U[k][0], U[k][1], t[0], t[1], c)); }
    p.quad(ids[0], ids[1], ids[2], ids[3]);
  };
  if (!tile) { emit(x0, y0, x1, y1, su0, sv0, su1, sv1); return p; }
  // Плитка: в атласе GL_REPEAT невозможен — режем на квадраты размера текстуры.
  if (x1 < x0) [x0, x1] = [x1, x0];
  if (y1 < y0) [y0, y1] = [y1, y0];
  const tw = ti.w || 1, th = ti.h || 1;
  for (let y = y0; y < y1 - 1e-6; y += th) for (let x = x0; x < x1 - 1e-6; x += tw) {
    const xe = Math.min(x + tw, x1), ye = Math.min(y + th, y1);
    emit(x, y, xe, ye, 0, 0, (xe - x) / tw, (ye - y) / th);
  }
  return p;
}

// --- StyleBoxFlat (style_box_flat.cpp)
function adapt_values(ia, ib, adapted, values, width, max_a, max_b) {
  if (values[ia] + values[ib] > width) {
    const factor = width / (values[ia] + values[ib]);
    let nv = values[ia] * factor; if (nv < adapted[ia]) adapted[ia] = nv;
    nv = values[ib] * factor; if (nv < adapted[ib]) adapted[ib] = nv;
  } else {
    adapted[ia] = Math.min(values[ia], adapted[ia]);
    adapted[ib] = Math.min(values[ib], adapted[ib]);
  }
  adapted[ia] = Math.min(max_a, adapted[ia]);
  adapted[ib] = Math.min(max_b, adapted[ib]);
}
const R = (x, y, w, h) => ({ x, y, w, h });
const grow_ind = (r, l, t, rr, b) => R(r.x - l, r.y - t, r.w + l + rr, r.h + t + b);
function inner_radius(style, inner, cr) {
  const bl = inner.x - style.x, bt = inner.y - style.y;
  const br = style.w - inner.w - bl, bb = style.h - inner.h - bt;
  return [Math.max(cr[0] - Math.min(bt, bl), 0), Math.max(cr[1] - Math.min(bt, br), 0), Math.max(cr[2] - Math.min(bb, br), 0), Math.max(cr[3] - Math.min(bb, bl), 0)];
}
function corner_pts(r, rad) {
  return [[r.x + rad[0], r.y + rad[0]], [r.x + r.w - rad[1], r.y + rad[1]], [r.x + r.w - rad[2], r.y + r.h - rad[2]], [r.x + rad[3], r.y + r.h - rad[3]]];
}
function draw_rr(p, style, cr, ring, inner, ic, oc, detail, skew, fill_center) {
  const off = p.n;
  const ad = cr[0] === 0 && cr[1] === 0 && cr[2] === 0 && cr[3] === 0 ? 1 : detail;
  const rr = inner_radius(style, ring, cr), ir = inner_radius(style, inner, cr);
  const op = corner_pts(ring, rr), ipt = corner_pts(inner, ir);
  const cx = ring.x + ring.w / 2, cy = ring.y + ring.h / 2;
  const layers = fill_center ? 1 : 2;
  for (let ci = 0; ci < 4; ci++) for (let d = 0; d <= ad; d++) for (let io = 0; io < layers; io++) {
    const rad = io === 0 ? ir[ci] : rr[ci], col = io === 0 ? ic : oc, pt = io === 0 ? ipt[ci] : op[ci];
    const ang = (ci + d / ad) * (Math.PI / 2) + Math.PI;
    const x = rad * Math.cos(ang) + pt[0], y = rad * Math.sin(ang) + pt[1];
    p.vert(x - skew.x * (y - cy), y - skew.y * (x - cx), 0, 0, 0, 0, col);
  }
  const cnt = p.n - off;
  if (!fill_center) {
    for (let i = 0; i < cnt; i++) p.tri(off + (i % cnt), off + ((i + 2) % cnt), off + ((i + 1) % cnt));
  } else {
    for (let i = 1; i + 1 < cnt; i++) p.tri(off, off + i, off + i + 1); // выпуклая фигура — веер
  }
}

// Сессия 57 (жалоба «рваная, шероховатая обводка у КУПЛЕНО»; в Godot этого нет):
//  - px — сколько единиц игры в пикселе экрана (Renderer._geometry: масштаб окна × масштаб узла; 0 — не учитывать).
//    Сглаживание — не уже 1 px экрана: anti_aliasing_size — в единицах игры, на окне 440 px (масштаб 0,61) край был
//    0,6 px, то есть почти без сглаживания. Но не шире самой тонкой рамки — иначе кольца сглаживания выворачиваются.
//  - Скругление — столько отрезков на четверть, чтобы хорда отходила от дуги на экране не больше SAG_PX (не меньше
//    corner_detail, не больше DETAIL_MAX): на телефоне (масштаб 1,5) пилюля радиусом 63 px из 8 отрезков — с гранями.
//  - Внешнее кольцо сглаживания рамки было вывернуто (непрозрачное снаружи, прозрачное внутри — не как в Godot):
//    жёсткий край снаружи и светлая полоска внутри рамки. Теперь цвета — как в style_box_flat.cpp.
//  - Радиусы колец — от самого прямоугольника (style), а не от сжатого на aa border_style_rect, как в Godot: там центры
//    скруглений уходят внутрь на aa, уголки на 45° — внутрь на 0,41·aa, а пилюля (радиус = половина высоты) получает
//    острые «носики» слева и справа. От style кольца — точные параллельные контуры: толщина и край ровные.
const SAG_PX = 0.1, DETAIL_MAX = 32;
export function corner_detail_for(base, radius_px) {
  if (!(radius_px > SAG_PX)) return base;
  const need = Math.ceil((Math.PI / 4) / Math.acos(1 - SAG_PX / radius_px));
  return Math.max(base, Math.min(DETAIL_MAX, need));
}
export function stylebox_piece(sb, rect, px = 0) {
  const p = new Piece(null);
  const bw = [sb.border_width_left, sb.border_width_top, sb.border_width_right, sb.border_width_bottom];
  const draw_border = bw[0] > 0 || bw[1] > 0 || bw[2] > 0 || bw[3] > 0;
  const draw_shadow = sb.shadow_size > 0;
  if (!draw_border && !sb.draw_center && !draw_shadow) return p;
  const style = grow_ind(R(rect.position.x, rect.position.y, rect.size.x, rect.size.y), sb.expand_margin_left, sb.expand_margin_top, sb.expand_margin_right, sb.expand_margin_bottom);
  if (Math.abs(style.w) < 1e-5 || Math.abs(style.h) < 1e-5) return p;
  const cr = [sb.corner_radius_top_left, sb.corner_radius_top_right, sb.corner_radius_bottom_right, sb.corner_radius_bottom_left];
  const skew = sb.skew || { x: 0, y: 0 };
  const rounded = cr[0] > 0 || cr[1] > 0 || cr[2] > 0 || cr[3] > 0;
  const aa_on = (rounded || Math.abs(skew.x) > 1e-5 || Math.abs(skew.y) > 1e-5) && sb.anti_aliasing;
  let aa = sb.anti_aliasing_size;
  if (px > 0 && Number.isFinite(px) && px > aa) {
    aa = px;
    if (draw_border) for (let i = 0; i < 4; i++) if (bw[i] > 0) aa = Math.min(aa, Math.max(sb.anti_aliasing_size, bw[i]));
  }
  const blend_on = sb.border_blend && draw_border;
  const bc = sb.border_color, bg = sb.bg_color;
  const bc_a = { r: bc.r, g: bc.g, b: bc.b, a: 0 };
  const bc_blend = sb.draw_center ? bg : bc_a;
  const bc_inner = blend_on ? bc_blend : bc;
  const width = Math.max(style.w, 0), height = Math.max(style.h, 0);
  const ab = [1e6, 1e6, 1e6, 1e6];
  adapt_values(1, 3, ab, bw, height, height, height);
  adapt_values(0, 2, ab, bw, width, width, width);
  const ac = [1e6, 1e6, 1e6, 1e6];
  adapt_values(1, 2, ac, cr, height, height - ab[3], height - ab[1]);
  adapt_values(0, 3, ac, cr, height, height - ab[3], height - ab[1]);
  adapt_values(0, 1, ac, cr, width, width - ab[2], width - ab[0]);
  adapt_values(3, 2, ac, cr, width, width - ab[2], width - ab[0]);
  const infill = grow_ind(style, -ab[0], -ab[1], -ab[2], -ab[3]);
  // border_style_rect из Godot (style, сжатый на aa) не нужен: радиусы колец — от style (см. выше, сессия 57).
  let det = sb.corner_detail;
  if (px > 0 && Number.isFinite(px) && rounded) det = corner_detail_for(det, (Math.max(ac[0], ac[1], ac[2], ac[3]) + (draw_shadow ? sb.shadow_size : 0)) / px);
  if (draw_shadow) {
    const so = sb.shadow_offset, sc = sb.shadow_color, ss = sb.shadow_size;
    const sin = R(style.x + so.x, style.y + so.y, style.w, style.h);
    const sr = R(style.x - ss + so.x, style.y - ss + so.y, style.w + 2 * ss, style.h + 2 * ss);
    const sct = { r: sc.r, g: sc.g, b: sc.b, a: 0 };
    draw_rr(p, sin, ac, sr, sin, sc, sct, det, skew, false);
    if (sb.draw_center) draw_rr(p, sin, ac, sin, sin, sc, sc, det, skew, true);
  }
  if (draw_border && !aa_on) draw_rr(p, style, ac, style, infill, bc_inner, bc, det, skew, false);
  if (sb.draw_center && (!aa_on || blend_on)) draw_rr(p, style, ac, infill, infill, bg, bg, det, skew, true);
  if (aa_on) {
    const abw = [0, 0, 0, 0], abh = [0, 0, 0, 0], afw = [0, 0, 0, 0], afh = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
      if (draw_border && bw[i] > 0) { abw[i] = aa; abh[i] = aa / 2; } else { afw[i] = aa; afh[i] = aa / 2; }
    }
    if (sb.draw_center) {
      const tr = grow_ind(infill, afh[0], afh[1], afh[2], afh[3]);
      const co = grow_ind(tr, -afw[0], -afw[1], -afw[2], -afw[3]);
      if (!blend_on) draw_rr(p, style, ac, co, co, bg, bg, det, skew, true);
      if (!blend_on || !draw_border) draw_rr(p, style, ac, tr, co, bg, { r: bg.r, g: bg.g, b: bg.b, a: 0 }, det, skew, false);
    }
    if (draw_border) {
      const ico = grow_ind(infill, abh[0], abh[1], abh[2], abh[3]);
      const itr = grow_ind(ico, -abw[0], -abw[1], -abw[2], -abw[3]);
      const str = grow_ind(style, abh[0], abh[1], abh[2], abh[3]);
      const sco = grow_ind(str, -abw[0], -abw[1], -abw[2], -abw[3]);
      // Цвета — как в Godot: (внутренний, внешний) край кольца; внешнее сглаживание — от цвета рамки к прозрачному наружу.
      draw_rr(p, style, ac, sco, blend_on ? infill : ico, bc_inner, bc, det, skew, false);
      if (!blend_on) draw_rr(p, style, ac, ico, itr, bc_blend, bc, det, skew, false);
      draw_rr(p, style, ac, str, sco, bc, bc_a, det, skew, false);
    }
  }
  // UV: относительно style_rect, расширенного на aa (как в Godot).
  const g = aa_on ? aa : 0, ux = style.x - g, uy = style.y - g, uw = style.w + 2 * g || 1, uh = style.h + 2 * g || 1;
  for (let k = 0; k < p.v.length; k += F) { p.v[k + 2] = (p.v[k] - ux) / uw; p.v[k + 3] = (p.v[k + 1] - uy) / uh; }
  return p;
}
