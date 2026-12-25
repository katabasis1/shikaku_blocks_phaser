// Перенос scripts/shikaku_solver.gd. Решатель шикаку с учётом набора блоков (MRV-перебор).
// Маски клеток: в Godot — int64 (до 62 клеток); здесь — пара 32-битных половин (lo: клетки 0..31, hi: 32..61).
// Порядок перебора и результат совпадают с Godot (порядок ключей Map = порядок вставки, как у Dictionary).
import { rect } from '../core/geom.js';

const SOLVED = 0, UNSOLVABLE = 1, UNKNOWN = 2;

function maskOf(cols, r) { // -> [lo, hi]
  let lo = 0, hi = 0;
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
    const i = y * cols + x;
    if (i < 32) lo |= (1 << i); else hi |= (1 << (i - 32));
  }
  return [lo, hi];
}
const skey = (w, h) => (w < h ? w * 64 + h : h * 64 + w); // shape_key -> число
const ckey = (x, y) => y * 4096 + x;

export class ShikakuSolver {
  constructor() {
    this.status = UNKNOWN;
    this.solution = [];
    this.steps = 0;
    this.dead = [];
    this._olo = 0; this._ohi = 0;
    this._left = [];
    this._cand_lo = []; this._cand_hi = []; this._cand_keys = []; this._cand_rects = [];
    this._limit = ShikakuSolver.DEFAULT_STEP_LIMIT;
    this._aborted = false;
  }

  static run(cols, rows, numbers, placed, pieces, step_limit = ShikakuSolver.DEFAULT_STEP_LIMIT) {
    const s = new ShikakuSolver();
    s._solve(cols, rows, numbers, placed, pieces, step_limit, {});
    return s;
  }

  static run_level(data, placed, pieces, step_limit = ShikakuSolver.DEFAULT_STEP_LIMIT) {
    const s = new ShikakuSolver();
    s._solve(data.cols, data.rows, data.numbers, placed, pieces, step_limit, ShikakuSolver.rules_of(data));
    return s;
  }

  // {blocked: [{x,y}], tints: Map(ckey -> площадь)}
  static rules_of(data) {
    const blocked = [];
    for (const c of data.holes || []) blocked.push(c);
    for (const r of data.pinned || []) {
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) blocked.push({ x, y });
    }
    const tints = new Map();
    for (const t of data.tints || []) tints.set(ckey(t.pos.x, t.pos.y), t.value);
    return { blocked, tints };
  }

  // Короткая и длинная сторона.
  static shape_key(d) { return { x: Math.min(d.x, d.y), y: Math.max(d.x, d.y) }; }
  static rect_mask(cols, r) { return maskOf(cols, r); }

  _solve(cols, rows, numbers, placed, pieces, step_limit, rules) {
    this.status = UNKNOWN;
    this._limit = step_limit;
    if (cols * rows > ShikakuSolver.MAX_CELLS || cols <= 0 || rows <= 0) return;
    let olo = 0, ohi = 0;
    for (const r of placed) { const m = maskOf(cols, r); olo |= m[0]; ohi |= m[1]; }
    for (const c of rules.blocked || []) {
      const i = c.y * cols + c.x;
      if (i < 32) olo |= (1 << i); else ohi |= (1 << (i - 32));
    }
    this._olo = olo; this._ohi = ohi;
    const tints = rules.tints || new Map();

    // Формы оставшихся блоков -> индекс и количество (Map: порядок вставки).
    const key_index = new Map(); // skey -> {idx, k:{x,y}}
    this._left = [];
    for (const d of pieces) {
      const k = skey(d.x, d.y);
      if (!key_index.has(k)) { key_index.set(k, { idx: this._left.length, w: Math.min(d.x, d.y), h: Math.max(d.x, d.y) }); this._left.push(0); }
      this._left[key_index.get(k).idx] += 1;
    }
    const number_cells = new Set();
    for (const n of numbers) number_cells.add(ckey(n.pos.x, n.pos.y));

    this._cand_lo = []; this._cand_hi = []; this._cand_keys = []; this._cand_rects = [];
    this.dead = [];
    for (const n of numbers) {
      const p = n.pos;
      const pi = p.y * cols + p.x;
      const occupied = pi < 32 ? (olo >>> pi) & 1 : (ohi >>> (pi - 32)) & 1;
      if (occupied === 1) continue;
      const mlo = [], mhi = [], keys = [], rects = [];
      let free = 0;
      for (const dims of ShikakuSolver._shapes_for(n.value, key_index)) {
        const w = dims.x, h = dims.y;
        if (w > cols || h > rows) continue;
        const kidx = key_index.get(skey(w, h)).idx;
        for (let y0 = Math.max(0, p.y - h + 1); y0 <= Math.min(p.y, rows - h); y0++) {
          for (let x0 = Math.max(0, p.x - w + 1); x0 <= Math.min(p.x, cols - w); x0++) {
            const r = rect(x0, y0, w, h);
            if (ShikakuSolver._has_foreign_number(r, p, number_cells) || !ShikakuSolver.tint_ok(r, tints)) continue;
            const m = maskOf(cols, r);
            mlo.push(m[0]); mhi.push(m[1]); keys.push(kidx); rects.push(r);
            if ((m[0] & olo) === 0 && (m[1] & ohi) === 0) free += 1;
          }
        }
      }
      if (free === 0) this.dead.push(p);
      this._cand_lo.push(mlo); this._cand_hi.push(mhi); this._cand_keys.push(keys); this._cand_rects.push(rects);
    }
    if (this._cand_lo.length !== pieces.length) return;
    const todo = [];
    for (let i = 0; i < this._cand_lo.length; i++) todo.push(i);
    const out = [];
    this.steps = 0;
    this._aborted = false;
    const ok = this._search(todo, out);
    if (this._aborted) this.status = UNKNOWN;
    else if (ok) { this.status = SOLVED; this.solution = out; }
    else this.status = UNSOLVABLE;
  }

  // Размеры прямоугольников числа v: делители v; у «?» — обе ориентации каждой оставшейся формы.
  static _shapes_for(v, key_index) {
    const out = [];
    if (v === ShikakuSolver.ANY) {
      for (const k of key_index.values()) {
        out.push({ x: k.w, y: k.h });
        if (k.w !== k.h) out.push({ x: k.h, y: k.w });
      }
      return out;
    }
    for (let w = 1; w <= v; w++) {
      if (v % w !== 0) continue;
      const h = v / w;
      if (key_index.has(skey(w, h))) out.push({ x: w, y: h });
    }
    return out;
  }

  // tints: Map(ckey -> площадь) (или объект {pos,value}[] не поддерживается — передавайте Map из rules_of).
  static tint_ok(r, tints) {
    if (!tints || tints.size === 0) return true;
    const area = r.w * r.h;
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      const t = tints.get(ckey(x, y));
      if (t !== undefined && t !== area) return false;
    }
    return true;
  }

  static _has_foreign_number(r, own, number_cells) {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      if ((x !== own.x || y !== own.y) && number_cells.has(ckey(x, y))) return true;
    }
    return false;
  }

  _search(todo, out) {
    if (todo.length === 0) return true;
    this.steps += 1;
    if (this.steps > this._limit) { this._aborted = true; return false; }
    let best_t = -1, best_count = 0;
    const olo = this._olo, ohi = this._ohi, left = this._left;
    for (let t = 0; t < todo.length; t++) {
      const i = todo[t];
      const mlo = this._cand_lo[i], mhi = this._cand_hi[i], keys = this._cand_keys[i];
      let count = 0;
      for (let c = 0; c < mlo.length; c++) {
        if ((mlo[c] & olo) === 0 && (mhi[c] & ohi) === 0 && left[keys[c]] > 0) count += 1;
      }
      if (count === 0) return false;
      if (best_t < 0 || count < best_count) { best_t = t; best_count = count; }
    }
    const idx = todo[best_t];
    const rest = todo.slice();
    rest.splice(best_t, 1);
    const bl = this._cand_lo[idx], bh = this._cand_hi[idx], bk = this._cand_keys[idx], br = this._cand_rects[idx];
    for (let c = 0; c < bl.length; c++) {
      const ml = bl[c], mh = bh[c], k = bk[c];
      if ((ml & this._olo) !== 0 || (mh & this._ohi) !== 0 || this._left[k] <= 0) continue;
      this._left[k] -= 1;
      this._olo |= ml; this._ohi |= mh;
      out.push(br[c]);
      if (this._search(rest, out)) return true;
      out.pop();
      this._olo &= ~ml; this._ohi &= ~mh;
      this._left[k] += 1;
      if (this._aborted) return false;
    }
    return false;
  }
}
ShikakuSolver.SOLVED = SOLVED;
ShikakuSolver.UNSOLVABLE = UNSOLVABLE;
ShikakuSolver.UNKNOWN = UNKNOWN;
ShikakuSolver.DEFAULT_STEP_LIMIT = 4000;
ShikakuSolver.MAX_CELLS = 62;
ShikakuSolver.ANY = -1;
