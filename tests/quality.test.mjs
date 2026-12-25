// Решатель автоснижения (QualityGovernor) — 12 сценариев tools/quality_model.py с ожиданиями selftest.gd
// (_test_quality_governor). Шум — свой ГСЧ: ожидания от шума не зависят (как и в selftest).
import { QualityGovernor } from '../src/scripts/quality_governor.js';
import { JUICE } from '../src/scripts/juice_config.js';

function rng_new(seed) {
  let s = seed >>> 0;
  const next = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { randf_range: (a, b) => a + next() * (b - a) };
}
const fmod = (a, b) => a % b;
const snap = (v) => Math.round(v * 10) / 10;
function vsync(hz, cost, noise, rng) {
  const period = 1.0 / hz;
  const work = cost * (1.0 + rng.randf_range(-noise, noise));
  return Math.max(1.0, Math.ceil(work / period - 1e-9)) * period;
}
function qm_dt(name, t, lv, rng) {
  let costs;
  switch (name) {
    case 'ровные 60': costs = [0.006, 0.008, 0.010]; return vsync(60, costs[lv], 0.08, rng);
    case 'слабый': costs = [0.0150, 1 / 46, 1 / 36]; return vsync(60, costs[lv], 0.02, rng);
    case 'средний': costs = [0.010, 0.0140, 1 / 43]; return vsync(60, costs[lv], 0.03, rng);
    case 'потолок': return (1 / 30) * (1 + rng.randf_range(-0.01, 0.01));
    case 'рывки': if (fmod(t, 20) < 0.02) return 0.6; return fmod(t, 3) < 0.3 ? 0.050 : 1 / 60;
    case '120 Гц': costs = [0.007, 0.009, 0.012]; return vsync(120, costs[lv], 0.2, rng);
    case 'победы': { costs = [1 / 62, 1 / 55, 1 / 40]; const cost = fmod(t, 30) < 3 ? costs[lv] : 0.012; return Math.max(cost, 1 / 60); }
    case 'нагрев': if (t < 120) return 1 / 60; costs = [1 / 70, 1 / 61, 1 / 42]; return Math.max(costs[lv], 1 / 60);
    case 'без ступенек': costs = [1 / 58, 1 / 46, 1 / 38]; return costs[lv] * (1 + rng.randf_range(-0.03, 0.03));
    case 'почти не помогает': costs = [1 / 32, 1 / 31, 1 / 30]; return costs[lv];
  }
  return 1 / 60;
}
function run(name, seconds, start_level = 2, resets = []) {
  const rng = rng_new(1);
  const g = new QualityGovernor(JUICE, start_level);
  const pending = resets.slice();
  const ch = [];
  let t = 0;
  while (t < seconds) {
    while (pending.length && pending[0] <= t) { pending.shift(); g.reset(); }
    const dt = qm_dt(name, t, g.level, rng);
    t += dt;
    const lv = g.push(dt);
    if (lv >= 0) ch.push([snap(t), lv, snap(g.last_fps)]);
  }
  return [g, ch];
}
let bad = 0, ok = 0;
const check = (c, msg) => { if (c) ok++; else { bad++; console.log('FAIL', msg); } };
const S = (x) => JSON.stringify(x);
let [g, ch] = run('ровные 60', 300);
check(g.level === 2 && ch.length === 0, 'ровные 60: ' + S(ch));
[g, ch] = run('слабый', 300);
check(g.level === 0 && !g.locked, 'слабый: уровень ' + g.level + ' замок ' + g.locked);
check(ch.length >= 2 && ch[0][1] === 1 && ch[1][1] === 0, 'слабый: шаги ' + S(ch));
check(g.probed, 'слабый: пробы вверх не было');
const weak_t = ch.length >= 2 ? ch[1][0] : -1;
[g, ch] = run('средний', 300);
check(g.level === 1 && !g.locked, 'средний: ' + S(ch));
[g, ch] = run('потолок', 300);
check(g.level === 2 && g.locked, 'потолок: ' + S(ch));
check(S(ch.map((c) => c[1])) === S([1, 0, 2]), 'потолок: смены ' + S(ch));
[g, ch] = run('рывки', 300);
check(g.level === 2 && ch.length === 0, 'рывки: ' + S(ch));
[g, ch] = run('120 Гц', 300);
check(g.level === 2 && ch.length === 0, '120 Гц: ' + S(ch));
[g, ch] = run('победы', 300);
check(g.level >= 1, 'победы: ' + S(ch));
[g, ch] = run('нагрев', 300);
check(g.level === 1 && ch.length > 0 && ch[0][0] > 120, 'нагрев: ' + S(ch));
[g, ch] = run('потолок', 200, 2, [50, 100]);
check(g.level === 2 && g.locked && ch.length === 3, 'замок не пережил смену сцены: ' + S(ch));
[g, ch] = run('без ступенек', 300);
check(g.level === 0 && !g.locked, 'без ступенек: ' + S(ch));
[g, ch] = run('почти не помогает', 300);
check(g.level === 2 && g.locked, 'почти не помогает: ' + S(ch));
[g, ch] = run('ровные 60', 200, 1);
check(g.level === 2 && ch.length === 1, 'сохранён 1, проба вверх: ' + S(ch));
console.log(`quality: ok ${ok}, bad ${bad} (слабый -> низкое к ${weak_t} с)`);
if (bad) process.exit(1);
