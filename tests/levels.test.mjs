// Сверка логики уровней с эталоном Godot/Python: tests/expected_levels.txt из исходника.
// Запуск: node tests/levels.test.mjs [/tmp/src/shikaku_blocks-main/tests/expected_levels.txt]
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { LevelGenerator } from '../src/scripts/level_generator.js';
import { ShikakuSolver } from '../src/scripts/shikaku_solver.js';

const path = process.argv[2] || '/tmp/src/shikaku_blocks-main/tests/expected_levels.txt';
const lines = readFileSync(path, 'utf8').split('\n').filter((l) => l && !l.startsWith('#'));

function canonical(d) {
  const sol = d.solution.map((r) => `${r.x},${r.y},${r.w},${r.h}`).join(';');
  const nums = d.numbers.map((n) => `${n.pos.x},${n.pos.y},${n.value}`).join(';');
  const pcs = d.pieces.map((p) => `${p.x},${p.y}`).join(';');
  let out = `${d.cols}x${d.rows}|S:${sol}|N:${nums}|P:${pcs}`;
  const mods = [...(d.holes || []).map((c) => `h${c.x},${c.y}`), ...(d.pinned || []).map((r) => `p${r.x},${r.y},${r.w},${r.h}`),
    ...(d.tints || []).map((t) => `t${t.pos.x},${t.pos.y},${t.value}`)];
  return out + (mods.length ? '|M:' + mods.join(';') : '');
}
const md5 = (d) => createHash('md5').update(canonical(d)).digest('hex').slice(0, 12);
const key = (p) => `${Math.min(p.x, p.y)},${Math.max(p.x, p.y)}`;

function firstMoves(d) {
  const all = new Set(d.numbers.map((n) => `${n.pos.x},${n.pos.y}`));
  const shapes = new Map();
  for (const p of d.pieces) shapes.set(key(p), (shapes.get(key(p)) || 0) + 1);
  const out = [];
  for (const { pos: p, value: v } of d.numbers) {
    for (let w = 1; w <= v; w++) {
      if (v % w) continue;
      const h = v / w;
      if (w > d.cols || h > d.rows || !shapes.get(key({ x: w, y: h }))) continue;
      for (let y0 = Math.max(0, p.y - h + 1); y0 <= Math.min(p.y, d.rows - h); y0++)
        for (let x0 = Math.max(0, p.x - w + 1); x0 <= Math.min(p.x, d.cols - w); x0++) {
          let foreign = false;
          for (let yy = y0; yy < y0 + h; yy++) for (let xx = x0; xx < x0 + w; xx++)
            if (all.has(`${xx},${yy}`) && (xx !== p.x || yy !== p.y)) foreign = true;
          if (!foreign) out.push({ x: x0, y: y0, w, h });
        }
    }
  }
  return out;
}

let ok = 0, bad = 0;
const t0 = performance.now();
for (const line of lines) {
  const [kind, lvlS, hash, st, why] = line.split(' ');
  const lvl = +lvlS;
  const d = kind === 'L' ? LevelGenerator.generate(lvl) : LevelGenerator.generate_procedural(lvl);
  const errs = [];
  if (md5(d) !== hash) errs.push(`md5 ${md5(d)} != ${hash}`);
  if (kind === 'L' && st && st !== '-') {
    let sts = '', whys = [];
    for (const r of firstMoves(d)) {
      const pieces = d.pieces.slice();
      const i = pieces.findIndex((p) => key(p) === key({ x: r.w, y: r.h }));
      pieces.splice(i, 1);
      const s = ShikakuSolver.run(d.cols, d.rows, d.numbers, [r], pieces);
      sts += String(s.status);
      if (s.status !== ShikakuSolver.UNSOLVABLE) whys.push('.');
      else whys.push(s.dead.length ? s.dead.map((p) => `${p.x},${p.y}`).join('+') : '?');
    }
    if (sts !== st) errs.push(`statuses ${sts} != ${st}`);
    if (whys.join('/') !== why) errs.push(`dead ${whys.join('/')} != ${why}`);
  }
  if (errs.length) { bad++; if (bad < 10) console.log(kind, lvl, errs.join('; ')); } else ok++;
}
console.log(`levels: ok ${ok}, bad ${bad}, ${(performance.now() - t0).toFixed(0)} ms`);
process.exit(bad ? 1 : 0);
