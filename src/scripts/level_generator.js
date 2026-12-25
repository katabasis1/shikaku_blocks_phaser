// Перенос scripts/level_generator.gd. Уровни шикаку: generate() берёт заготовку из LevelPack; процедурный
// генератор — запасной. Rng — xorshift32 (как в Godot, побитово тот же результат).
import { LevelPack } from './level_pack.js';
import { rect, idiv } from '../core/geom.js';

// Детерминированный ГПСЧ xorshift32 (класс Rng в level_generator.gd).
export class Rng {
  constructor(seed_value) {
    this.state = seed_value >>> 0;
    if (this.state === 0) this.state = 0x9E3779B9;
  }
  next_u32() {
    let x = this.state;
    x ^= x << 13; x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5; x >>>= 0;
    this.state = x;
    return x;
  }
  // Число из [0, 1).
  next_float() { return this.next_u32() / 4294967296.0; }
  // Целое из [from, to] включительно.
  range_int(from, to) { return from + (this.next_u32() % (to - from + 1)); }
  // Умножение по модулю 2^32.
  static mul32(a, b) { return Math.imul(a >>> 0, b >>> 0) >>> 0; }
  // murmur3 fmix32; v — любое целое (берутся младшие 32 бита, как v & MASK в Godot).
  static mix32(v) {
    let h = v >>> 0;
    h ^= h >>> 16;
    h = Rng.mul32(h, 0x85EBCA6B);
    h ^= h >>> 13;
    h = Rng.mul32(h, 0xC2B2AE35);
    h ^= h >>> 16;
    return h >>> 0;
  }
  // Младшие 32 бита выражения n * k + add (в GDScript — int64, тут без потери точности).
  static lin32(n, k, add) { return (Math.imul(n | 0, k | 0) + (add | 0)) >>> 0; }
}

export const LevelGenerator = {
  GENERATOR_VERSION: 2,
  MAX_SIDE: 4,
  CANDIDATES: 8,
  MAX_ATTEMPTS: 400,
  Rng,

  grid_size(level) {
    if (level <= 2) return { x: 4, y: 4 };
    if (level <= 6) return { x: 5, y: 5 };
    if (level <= 12) return { x: 5, y: 6 };
    if (level <= 20) return { x: 6, y: 6 };
    if (level <= 32) return { x: 6, y: 7 };
    if (level <= 48) return { x: 7, y: 7 };
    return { x: 7, y: 8 };
  },

  max_area(level) {
    if (level <= 3) return 4;
    if (level <= 10) return 6;
    if (level <= 25) return 8;
    return 9;
  },

  // {cols, rows, solution: [Rect], numbers: [{pos, value}], pieces: [{x,y}]}
  generate(level) {
    const d = LevelPack.get_level(level);
    if (d) return d;
    console.warn('Список уровней недоступен, уровень %d создан процедурно', level);
    return LevelGenerator.generate_procedural(level);
  },

  generate_procedural(level) {
    const G = LevelGenerator;
    const rng = new Rng(G.level_seed(level));
    const size = G.grid_size(level);
    const limit = G.max_area(level);
    let best = [];
    let best_score = -1.0e9;
    let found = 0;
    for (let attempt = 0; attempt < G.MAX_ATTEMPTS; attempt++) {
      const rects = G._partition(size, limit, rng);
      if (rects.length === 0) continue;
      const score = G._score(rects, rng);
      if (score > best_score) { best_score = score; best = rects; }
      found += 1;
      if (found >= G.CANDIDATES) break;
    }
    if (best.length === 0) best = G._fallback(size);
    const numbers = [];
    for (const r of best) {
      const pos = { x: r.x + rng.range_int(0, r.w - 1), y: r.y + rng.range_int(0, r.h - 1) };
      numbers.push({ pos, value: r.w * r.h });
    }
    const pieces = [];
    for (const r of best) {
      let p = { x: r.w, y: r.h };
      if (rng.next_float() < 0.5) p = { x: p.y, y: p.x };
      pieces.push(p);
    }
    for (let i = pieces.length - 1; i > 0; i--) {
      const j = rng.range_int(0, i);
      const tmp = pieces[i]; pieces[i] = pieces[j]; pieces[j] = tmp;
    }
    return { cols: size.x, rows: size.y, solution: best, numbers, pieces };
  },

  // Зерно уровня: murmur3 fmix32 от номера и версии генератора.
  level_seed(level) {
    return Rng.mix32(Rng.lin32(level, 2654435761, LevelGenerator.GENERATOR_VERSION * 97531));
  },

  _partition(size, limit, rng) {
    const G = LevelGenerator;
    const cols = size.x, rows = size.y;
    const used = new Uint8Array(cols * rows);
    const rects = [];
    for (let i = 0; i < cols * rows; i++) {
      if (used[i] === 1) continue;
      const x = i % cols;
      const y = idiv(i, cols);
      let max_w = 0;
      while (x + max_w < cols && max_w < G.MAX_SIDE && used[y * cols + x + max_w] === 0) max_w += 1;
      const options = [];
      const weights = [];
      for (let w = 1; w <= max_w; w++) {
        for (let h = 1; h <= G.MAX_SIDE; h++) {
          if (y + h > rows) break;
          let row_free = true;
          for (let xx = x; xx < x + w; xx++) {
            if (used[(y + h - 1) * cols + xx] === 1) { row_free = false; break; }
          }
          if (!row_free) break;
          const a = w * h;
          if (a < 2 || a > limit) continue;
          options.push({ x: w, y: h });
          weights.push(G._weight(w, h));
        }
      }
      if (options.length === 0) return [];
      const pick = options[G._weighted_index(weights, rng)];
      for (let yy = y; yy < y + pick.y; yy++) for (let xx = x; xx < x + pick.x; xx++) used[yy * cols + xx] = 1;
      rects.push(rect(x, y, pick.x, pick.y));
    }
    return rects;
  },

  _weight(w, h) {
    const a = w * h;
    let wgt = 1.0;
    switch (a) {
      case 2: wgt = 1.0; break;
      case 3: wgt = 2.2; break;
      case 4: wgt = 2.6; break;
      case 5: wgt = 1.6; break;
      case 6: wgt = 2.4; break;
      case 8: wgt = 1.8; break;
      case 9: wgt = 1.4; break;
    }
    if (Math.min(w, h) === 1 && Math.max(w, h) === 4) wgt *= 0.6;
    return wgt;
  },

  _weighted_index(weights, rng) {
    let total = 0.0;
    for (const v of weights) total += v;
    let roll = rng.next_float() * total;
    for (let i = 0; i < weights.length; i++) {
      roll -= weights[i];
      if (roll <= 0.0) return i;
    }
    return weights.length - 1;
  },

  _score(rects, rng) {
    const areas = new Set();
    let twos = 0;
    for (const r of rects) {
      const a = r.w * r.h;
      areas.add(a);
      if (a === 2) twos += 1;
    }
    return areas.size * 2.0 - twos * 0.7 + rng.next_float();
  },

  _fallback(size) {
    const rects = [];
    for (let y = 0; y < size.y; y++) {
      let x = 0;
      while (x < size.x) {
        const left = size.x - x;
        let w = (left === 3 || left > 4) ? 3 : 2;
        w = Math.min(w, left);
        rects.push(rect(x, y, w, 1));
        x += w;
      }
    }
    return rects;
  },
};
