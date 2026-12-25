// Перенос scripts/level_pack.gd. Заготовленные уровни (данные — level_pack_data.js).
// Строка: "CR:" + по 6 цифр на прямоугольник решения (x,y,w,h, клетка числа x,y) + ":" + по 2 цифры на блок
// (+ необязательная 4-я часть с механиками hXY, pXYWH, qXY, tXYA). get_level(n) — null, если строка испорчена
// (в Godot — пустой словарь).
import * as DATA from './level_pack_data.js';
import { Rng } from './level_generator.js';
import { rect, rhasPoint, idiv, clampi } from '../core/geom.js';

const ANY = -1; // ShikakuSolver.ANY

export const LevelPack = {
  DATA,
  PROBE_AFTER_LEVEL: 100,
  PROBE_EVERY: 5,
  MOD_LEN: { h: 3, p: 5, q: 3, t: 4 },

  count() { return DATA.LEVELS.length; },

  get_level(n) {
    const total = LevelPack.count();
    if (n < 1 || total === 0) return null;
    if (n <= total) return LevelPack.decode(DATA.LEVELS[n - 1]);
    const first = clampi(DATA.LOOP_FROM, 1, total);
    const span = total - first + 1;
    const k = n - total - 1;
    const base = LevelPack.decode(DATA.LEVELS[first - 1 + (k % span)]);
    if (!base) return null;
    const variant = 1 + (idiv(k, span) % 3);
    return LevelPack._mirror(base, n, variant);
  },

  is_probe_challenge(n) { return n > LevelPack.PROBE_AFTER_LEVEL && n % LevelPack.PROBE_EVERY === 0; },

  // "holes", "pinned", "tints", "unknown" или "" — классика.
  mechanic_of(data) {
    if ((data.holes || []).length) return 'holes';
    if ((data.pinned || []).length) return 'pinned';
    if ((data.tints || []).length) return 'tints';
    for (const nm of data.numbers || []) if (nm.value === ANY) return 'unknown';
    return '';
  },

  decode(s) {
    const parts = s.split(':');
    if ((parts.length !== 3 && parts.length !== 4) || parts[0].length !== 2) return null;
    const rs = parts[1], ps = parts[2];
    const mods = parts.length === 4 ? parts[3] : '';
    if (rs.length === 0 || rs.length % 6 !== 0 || ps.length * 3 !== rs.length) return null;
    if (!(LevelPack._all_digits(parts[0]) && LevelPack._all_digits(rs) && LevelPack._all_digits(ps))) return null;
    const D = LevelPack._digit;
    const cols = D(parts[0], 0), rows = D(parts[0], 1);
    if (cols < 2 || rows < 2) return null;
    const used = new Array(cols * rows).fill(false);
    const solution = [], numbers = [];
    for (let i = 0; i < rs.length; i += 6) {
      const r = rect(D(rs, i), D(rs, i + 1), D(rs, i + 2), D(rs, i + 3));
      const pos = { x: D(rs, i + 4), y: D(rs, i + 5) };
      if (!rhasPoint(r, pos) || !LevelPack._take(used, cols, rows, r)) return null;
      solution.push(r);
      numbers.push({ pos, value: r.w * r.h });
    }
    const pieces = [];
    for (let i = 0; i < ps.length; i += 2) pieces.push({ x: D(ps, i), y: D(ps, i + 1) });
    const data = { cols, rows, solution, numbers, pieces };
    if (mods.length && !LevelPack._decode_mods(mods, data, used)) return null;
    if (used.filter(Boolean).length !== cols * rows) return null;
    return data;
  },

  _decode_mods(mods, data, used) {
    const D = LevelPack._digit;
    const { cols, rows, numbers } = data;
    const holes = [], pinned = [], tints = [];
    let i = 0;
    while (i < mods.length) {
      const tag = mods.substr(i, 1);
      const n = LevelPack.MOD_LEN[tag] || 0;
      if (n === 0 || i + n > mods.length || !LevelPack._all_digits(mods.substr(i + 1, n - 1))) return false;
      const c = { x: D(mods, i + 1), y: D(mods, i + 2) };
      if (tag === 'h') {
        if (!LevelPack._take(used, cols, rows, rect(c.x, c.y, 1, 1))) return false;
        holes.push(c);
      } else if (tag === 'p') {
        const r = rect(c.x, c.y, D(mods, i + 3), D(mods, i + 4));
        if (!LevelPack._take(used, cols, rows, r)) return false;
        pinned.push(r);
      } else if (tag === 'q') {
        let hit = -1;
        for (let k = 0; k < numbers.length; k++) if (numbers[k].pos.x === c.x && numbers[k].pos.y === c.y) { hit = k; break; }
        if (hit < 0) return false;
        numbers[hit].value = ANY;
      } else {
        const area = D(mods, i + 3);
        if (c.x >= cols || c.y >= rows || area <= 0) return false;
        for (const nm of numbers) if (nm.pos.x === c.x && nm.pos.y === c.y) return false;
        tints.push({ pos: c, value: area });
      }
      i += n;
    }
    data.holes = holes; data.pinned = pinned; data.tints = tints;
    return true;
  },

  _take(used, cols, rows, r) {
    if (r.w < 1 || r.h < 1 || r.x < 0 || r.y < 0 || r.x + r.w > cols || r.y + r.h > rows) return false;
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      if (used[y * cols + x]) return false;
      used[y * cols + x] = true;
    }
    return true;
  },

  _mirror(base, n, variant) {
    const { cols, rows } = base;
    const solution = [], numbers = [];
    for (let i = 0; i < base.solution.length; i++) {
      const r = { ...base.solution[i] };
      const pos = { ...base.numbers[i].pos };
      if (variant & 1) { r.x = cols - r.x - r.w; pos.x = cols - 1 - pos.x; }
      if (variant & 2) { r.y = rows - r.y - r.h; pos.y = rows - 1 - pos.y; }
      solution.push(r);
      numbers.push({ pos, value: base.numbers[i].value });
    }
    const rng = new Rng(Rng.mix32(Rng.lin32(n, 2654435761, DATA.SEED_SALT + DATA.VERSION * 97531)));
    const pieces = [];
    for (const r of solution) {
      let p = { x: r.w, y: r.h };
      if (rng.next_float() < 0.5) p = { x: p.y, y: p.x };
      pieces.push(p);
    }
    for (let i = pieces.length - 1; i > 0; i--) {
      const j = rng.range_int(0, i);
      const tmp = pieces[i]; pieces[i] = pieces[j]; pieces[j] = tmp;
    }
    const data = { cols, rows, solution, numbers, pieces };
    if ('holes' in base) {
      data.holes = base.holes.map((c) => { const f = LevelPack._flip(rect(c.x, c.y, 1, 1), cols, rows, variant); return { x: f.x, y: f.y }; });
      data.pinned = base.pinned.map((r) => LevelPack._flip(r, cols, rows, variant));
      data.tints = base.tints.map((t) => { const f = LevelPack._flip(rect(t.pos.x, t.pos.y, 1, 1), cols, rows, variant); return { pos: { x: f.x, y: f.y }, value: t.value }; });
    }
    return data;
  },

  _flip(r0, cols, rows, variant) {
    const r = { ...r0 };
    if (variant & 1) r.x = cols - r.x - r.w;
    if (variant & 2) r.y = rows - r.y - r.h;
    return r;
  },

  _all_digits(s) {
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (c < 48 || c > 57) return false; }
    return true;
  },
  _digit(s, i) { return s.charCodeAt(i) - 48; },
};
