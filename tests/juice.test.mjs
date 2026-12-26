// Juice (scenes/game/juice.gd) и CPUParticles2D (gd/particles.js). Ожидания — selftest _test_juice (тряска, удары
// подряд, hit-stop твинов эффектов, пул частиц, «Меньше движения» и settings.cfg), часть _test_quality (доля частиц
// и предел на среднем/низком), формулы landed()/lines() (14.2, 14.4) и сам эмиттер (испускание, нормали, гашение).
// Сцены игры ещё нет: Content и FxLayer — простые Control в корне. Часы — подменные (Time.get_ticks_usec/msec
// идут вместе с кадрами), как реальное время у Godot.
import '../src/res_index.js';
import '../src/scripts_index.js';
import { SceneTree, Node } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { Control } from '../src/gd/control.js';
import { Vector2, Rect2 } from '../src/gd/math.js';
import { Color } from '../src/core/color.js';
import { Time } from '../src/core/env.js';
import { GameState } from '../src/autoload/game_state.js';
import { Quality } from '../src/autoload/quality.js';
import { Storage } from '../src/core/storage.js';
import { JUICE } from '../src/scripts/juice_config.js';
import { Juice } from '../src/scenes/game/juice.js';
import { CPUParticles2D } from '../src/gd/particles.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } return !!c; };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
const root = new Window(); SceneTree.root = root; root._inside = true;
let clock = 1e6;
Time.get_ticks_usec = () => Math.floor(clock);
Time.get_ticks_msec = () => Math.floor(clock / 1000);
const tick = (dt = 1 / 60) => { clock += dt * 1e6; SceneTree.frame(dt); };
GameState.init();
const cfg = JUICE;
const was_motion = GameState.reduce_motion;
GameState.reduce_motion = false;
const content = new Control(); content.name = 'Content'; content.position = new Vector2(10, 20); root.add_child(content);
const fx = new Control(); fx.name = 'FxLayer'; root.add_child(fx);
const juice = new Juice(); juice.name = 'Juice'; root.add_child(juice);
juice.setup(content, fx);
check(Juice.of(content) === juice && Juice.of(new Node()) === null && juice.target() === content, 'Juice.of / target');
check(Juice.shared_config() === cfg && juice.config === cfg, 'конфиг — общий theme/juice.tres');
const base = content.position.clone();

// --- Тряска
let fired = [];
juice.fired.connect((w) => fired.push(w));
const before = juice.counts.placed | 0;
juice.event('placed', new Vector2(360, 640));
check((juice.counts.placed | 0) === before + 1 && juice.trauma > 0.0 && fired.join() === 'placed', 'событие placed не дошло до тряски');
let peak = 0.0, frames = 0;
while (juice.trauma > 0.0 && frames < 90) { tick(); frames++; peak = Math.max(peak, content.position.sub(base).length()); }
const lim = cfg.shake_max * cfg.trauma_place * cfg.trauma_place * Math.SQRT2 + 0.01;
check(juice.trauma === 0.0 && content.position.equals(base), `после тряски Content не на месте: ${content.position} (было ${base})`);
check(peak > 0.0 && peak <= lim, `тряска поставки: ${peak.toFixed(2)} px (ждали 0 … ${lim.toFixed(2)})`);
check(near(frames / 60, cfg.trauma_place / cfg.shake_decay, 2 / 60), `травма спала за ${frames} кадров (ждали ${cfg.trauma_place / cfg.shake_decay} с)`);
juice.add_trauma(0.6); juice.add_trauma(0.75); juice.add_trauma(0.3);
check(near(juice.trauma, 0.75), `удары подряд: травма ${juice.trauma} (ждали большую — 0,75)`);
juice.add_trauma(5.0);
check(juice.trauma === 1.0, 'травма не больше 1');
juice.reset();
check(juice.trauma === 0.0 && content.position.equals(base), 'reset() не вернул Content на место');

// --- Hit-stop
const probe = new Node(); root.add_child(probe);
const fx_tw = juice.tween(probe); fx_tw.tween_interval(0.6);
const game_tw = probe.create_tween(); game_tw.tween_interval(0.6);
tick();
juice.hit_stop(cfg.hitstop_win);
juice.hit_stop(10.0);
check(juice.is_stopped() && !fx_tw.is_running() && game_tw.is_running(),
  `hit-stop: твин эффекта идёт (${fx_tw.is_running()}) или твин игры стоит (${!game_tw.is_running()})`);
const late = juice.tween(probe); late.tween_interval(0.1);
check(!late.is_running(), 'твин эффекта, созданный во время hit-stop, пошёл');
const t1 = Time.get_ticks_msec();
let n = 0;
while (juice.is_stopped() && n < 120) { tick(); n++; }
const stop_ms = Time.get_ticks_msec() - t1;
check(!juice.is_stopped() && fx_tw.is_running() && late.is_running(), 'hit-stop не снялся или твин эффекта не пошёл дальше');
check(stop_ms <= Math.trunc(cfg.hitstop_max * 1000) + 20 && stop_ms >= Math.trunc(cfg.hitstop_max * 1000) - 20,
  `hit-stop подряд длился ${stop_ms} мс (предел ${Math.trunc(cfg.hitstop_max * 1000)})`);
juice.hit_stop(0); check(!juice.is_stopped(), 'hit_stop(0) остановил эффекты');
probe.queue_free(); tick();

// --- Пул частиц
let shown = 0;
for (let i = 0; i < cfg.pool_size + 4; i++) if (juice.burst(Juice.SPARKS, new Vector2(360, 640)) != null) shown++;
check(shown > 0 && juice.pool_size() <= cfg.pool_size && juice.live_particles() <= cfg.particles_max,
  `пул: вспышек ${shown}, узлов ${juice.pool_size()} (предел ${cfg.pool_size}), частиц ${juice.live_particles()} (предел ${cfg.particles_max})`);
check(juice._pool.every((p) => p.get_parent() === fx && p.one_shot && p.explosiveness === 1 && !p.local_coords), 'эмиттеры — на FxLayer, one_shot, разом');
juice.reset();
check(juice.live_particles() === 0, 'reset() не погасил частицы');
// Вспышка во время hit-stop стоит, а потом живёт дольше на время паузы.
{
  const p = juice.burst(Juice.DUST, new Vector2(100, 100));
  const end0 = juice._ends.get(p);
  juice.hit_stop(cfg.hitstop_line);
  check(p.speed_scale === 0.0, 'hit-stop не остановил частицы');
  const pos0 = p.particles()[0].pos.clone();
  tick();
  check(p.particles()[0].pos.equals(pos0), 'частицы двигались в hit-stop');
  while (juice.is_stopped()) tick();
  check(p.speed_scale === 1.0 && juice._ends.get(p) > end0, 'после hit-stop вспышка не продлена');
  juice.reset();
}
// Вспышка не вылезает за предел: урезается, без места — пропускается.
{
  const big = juice.burst(Juice.DUST, new Vector2(0, 0), Color.WHITE, cfg.particles_max - 3);
  const cut = juice.burst(Juice.DUST, new Vector2(0, 0), Color.WHITE, 10);
  const none = juice.burst(Juice.DUST, new Vector2(0, 0), Color.WHITE, 10);
  check(big && big.amount === cfg.particles_max - 3 && cut && cut.amount === 3 && none === null && juice.live_particles() === cfg.particles_max,
    `урезание: ${big && big.amount}, ${cut && cut.amount}, ${none}`);
  juice.reset();
  check(juice.burst(Juice.DUST, new Vector2(0, 0), Color.WHITE, 1) === null, 'вспышка меньше 2 частиц показалась');
  const keep = juice._layer; juice._layer = null;
  check(juice.burst(Juice.DUST, new Vector2(0, 0)) === null, 'без FxLayer вспышка показалась'); juice._layer = keep;
}

// --- События: формулы
{
  juice.reset();
  fired = [];
  // Звёзды победы с 14.8e выключены (stars_amount = 0): из конфига вспышки нет, с явным числом — есть.
  check(cfg.stars_amount !== 0 || juice.burst(Juice.STARS, new Vector2(50, 60)) === null, 'звёзды при stars_amount = 0 показались');
  const p = juice.burst(Juice.STARS, new Vector2(50, 60), new Color(1, 0.89, 0.36), 12);
  check(p.amount === 12 && p.texture === Juice.STAR_TEXTURE && p.lifetime === cfg.stars_life
    && p.global_position.equals(new Vector2(50, 60)) && p.emitting, `звёзды: ${p.amount} ${p.lifetime}`);
  juice.reset();
  juice.event('win', new Vector2(360, 640));
  juice.event('line', new Vector2(360, 640));
  const warn = console.warn; console.warn = () => {};
  juice.event('boom', new Vector2());
  console.warn = warn;
  check(fired.join() === 'win,line' && !('boom' in juice.counts) && juice.counts.win === 1, `события: ${fired}`);
  juice.reset();
  // landed: пыль из-под краёв, частиц dust_amount + dust_per_cell·(w+h), светлый цвет площади, нормали наружу.
  const rect = new Rect2(100, 200, 160, 80), col = new Color(0.2, 0.4, 0.8);
  const placed0 = juice.counts.placed | 0;
  juice.landed(rect, { x: 2, y: 1 }, col);
  const d = juice._pool.find((q) => q.emitting);
  const want = cfg.dust_amount + cfg.dust_per_cell * 3;
  const pts_ok = d && d.emission_points.every((pt, i) => {
    const nrm = d.emission_normals[i];
    const on_edge = near(Math.abs(pt.x), 80, 1e-6) || near(Math.abs(pt.y), 40, 1e-6);
    return on_edge && near(nrm.length(), 1, 1e-6) && (pt.x * nrm.x + pt.y * nrm.y) > 0;
  });
  check(d && d.amount === want && d.emission_shape === CPUParticles2D.EMISSION_SHAPE_DIRECTED_POINTS && pts_ok
    && d.emission_points.length === d.emission_normals.length && d.color.equals(col.lerp(Color.WHITE, 0.65))
    && d.global_position.equals(rect.get_center()) && juice.counts.placed === placed0 + 1 && juice.trauma > 0,
    `landed: частиц ${d && d.amount} (ждали ${want}), точек ${d && d.emission_points.length}`);
  tick(); tick();
  const out = d.particles().filter((q) => { const lp = q.pos.sub(rect.get_center()); return Math.abs(lp.x) > 80 - 1e-6 || Math.abs(lp.y) > 40 - 1e-6; }).length;
  check(out === d.active_count() && out > 0, `пыль летит наружу: ${out} из ${d.active_count()}`);
  juice.reset();
  // lines: сила, цвет теплее, частиц по длине и силе, прямоугольник линии. lines() сначала ставит hit-stop, а в hit-stop
  // Juice берёт только новый узел пула (занятые не трогает — как в Godot), поэтому проверяем на свежем Juice.
  {
    juice.reset();
    const em_before = juice._pool.length;
    juice.lines([new Rect2(0, 0, 400, 50)], [8], 0);
    check(em_before === cfg.pool_size && juice._pool.every((q) => !q.emitting), 'полный пул в hit-stop: искры линии пропущены (как в Godot)');
    while (juice.is_stopped()) tick();
    juice.reset();
  }
  const old_juice = juice;
  for (const power of [0, 2, 99]) {
    const juice = new Juice(); root.add_child(juice); juice.setup(content, fx);
    const r = [new Rect2(0, 0, 400, 50), new Rect2(0, 100, 50, 400)];
    juice.lines(r, [8, 8], power);
    const em = juice._pool.filter((q) => q.emitting);
    const pw = Math.max(power, 0);
    const wa = Math.round((cfg.sparks_amount + cfg.line_sparks_per_cell * 8) * (1 + cfg.combo_sparks * pw));
    const wc = Juice.LINE_SPARK.lerp(Juice.LINE_SPARK_HOT, Math.min(pw / Math.max(cfg.combo_max, 1), 1));
    const capped = Math.min(wa, cfg.particles_max);
    check(juice.last_power === pw && em.length >= 1 && em[0].amount === capped && em[0].color.equals(wc)
      && em[0].emission_shape === CPUParticles2D.EMISSION_SHAPE_RECTANGLE && em[0].emission_rect_extents.equals(new Vector2(200, 25))
      && near(juice.trauma, Math.min(cfg.trauma_line + cfg.combo_trauma * pw, 1)), `lines(${power}): ${em.map((q) => q.amount)} (ждали ${wa})`);
    const stop = (juice._stop_until - juice._stop_started) / 1e6;
    check(near(stop, Math.min(cfg.hitstop_line + cfg.combo_hitstop * pw, cfg.hitstop_max), 1e-5), `lines(${power}): hit-stop ${stop}`);
    juice.reset();
    for (const q of juice._pool) q.queue_free();
    juice.queue_free();
    tick();
  }
  check(Juice.of(content) === old_juice || Juice.of(content) instanceof Juice, 'Juice.of после временных Juice');
  juice.lines([], [], -3);
  check(juice.last_power === 0, 'отрицательная сила — 0');
  juice.reset();
  while (juice.is_stopped()) tick();
}

// --- «Меньше движения» и settings.cfg
{
  GameState.set_reduce_motion(true);
  juice.add_trauma(1.0);
  check(juice.trauma === 0.0 && content.position.equals(base), '«Меньше движения»: тряска есть');
  const p = juice.burst(Juice.DUST, new Vector2(360, 640));
  const want = Math.round(cfg.dust_amount * cfg.reduced_particles);
  check(p != null && p.amount === want, `«Меньше движения»: частиц ${p ? p.amount : -1} (ждали ${want})`);
  const saved = Storage.load(GameState.SETTINGS_PATH);
  check(saved && saved.settings && saved.settings.reduce_motion === true, 'reduce_motion не записан в settings.cfg');
  GameState.reduce_motion = false;
  GameState.load_settings();
  check(GameState.reduce_motion, 'reduce_motion не читается из settings.cfg');
  // Включили во время тряски — Content сразу на место.
  GameState.set_reduce_motion(false);
  juice.add_trauma(0.8); tick(); tick();
  GameState.set_reduce_motion(true);
  check(juice.trauma === 0 && content.position.equals(base), 'включение «Меньше движения» не остановило тряску');
  GameState.set_reduce_motion(false);
  juice.reset();
}

// --- Качество (часть _test_quality): доля частиц и предел.
{
  const saved = [Quality.level, Quality.auto];
  for (const [lv, share] of [[0, cfg.quality_particles_low], [1, cfg.quality_particles_mid], [2, 1.0]]) {
    Quality.set_auto(false);
    Quality.set_level(lv);
    juice.reset();
    const p = juice.burst(Juice.SPARKS, new Vector2(0, 0));
    const want = Math.round(cfg.sparks_amount * share);
    check(near(juice.particle_share(), share) && juice.particles_cap() === Math.round(cfg.particles_max * share)
      && (want < 2 ? p === null : p && p.amount === want), `качество ${lv}: доля ${juice.particle_share()}, искр ${p && p.amount} (ждали ${want})`);
    GameState.reduce_motion = true;
    check(near(juice.particle_share(), share * cfg.reduced_particles), `качество ${lv} + «Меньше движения»: доля ${juice.particle_share()}`);
    GameState.reduce_motion = false;
  }
  Quality.set_level(saved[0]); Quality.set_auto(saved[1]);
  juice.reset();
}

// --- CPUParticles2D сам по себе
{
  const holder = new Control(); holder.position = new Vector2(100, 0); root.add_child(holder);
  const p = new CPUParticles2D();
  p.one_shot = true; p.explosiveness = 1.0; p.emitting = false; p.amount = 20; p.lifetime = 0.5;
  p.gravity = new Vector2(0, 0); p.direction = new Vector2(1, 0); p.spread = 0; p.initial_velocity_min = p.initial_velocity_max = 120;
  holder.add_child(p);
  let fin = 0; p.finished.connect(() => fin++);
  tick();
  check(p.active_count() === 0 && fin === 0, 'выключенный эмиттер испустил частицы или finished');
  p.restart();
  tick();
  const first = p.particles();
  check(first.length === 20 && first.every((q) => near(q.pos.x, 100 + 2, 1e-6) && near(q.pos.y, 0, 1e-9)), `разом 20 частиц у узла: ${first.length} ${first[0] && first[0].pos}`);
  holder.position = new Vector2(400, 0);
  tick();
  check(near(p.particles()[0].pos.x, 104, 1e-6), `local_coords=false: частицы не едут за узлом (${p.particles()[0].pos.x})`);
  // Затухание: скорость не уходит в минус. restart() посреди вспышки обрывает её без finished.
  p.damping_min = p.damping_max = 1e5; p.restart(); tick(); tick();
  check(p.particles().every((q) => q.vel.length() === 0), 'damping: частицы не встали');
  for (let i = 0; i < 40; i++) tick();
  check(p.active_count() === 0 && !p.emitting && fin === 1, `one_shot: живых ${p.active_count()}, emitting ${p.emitting}, finished ${fin}`);
  // Непрерывный поток: amount частиц за lifetime, ровно.
  const c = new CPUParticles2D(); c.amount = 6; c.lifetime = 1; c.gravity = new Vector2(); root.add_child(c);
  let mx = 0; for (let i = 0; i < 150; i++) { tick(); mx = Math.max(mx, c.active_count()); }
  check(mx === 6 && c.active_count() >= 5 && c.emitting, `поток: живых ${c.active_count()}, пик ${mx}`);
  // Сфера, прямоугольник, угол и вращение, рампа и рисование.
  const s = new CPUParticles2D(); s.one_shot = true; s.explosiveness = 1; s.emitting = false; s.amount = 50; s.lifetime = 1;
  s.gravity = new Vector2(); s.emission_shape = CPUParticles2D.EMISSION_SHAPE_SPHERE; s.emission_sphere_radius = 30;
  s.angle_min = 10; s.angle_max = 10; s.angular_velocity_min = s.angular_velocity_max = 90;
  root.add_child(s); s.restart(); tick();
  check(s.particles().every((q) => q.pos.length() <= 30 + 1e-6), 'сфера: частица вне радиуса');
  s.emission_shape = CPUParticles2D.EMISSION_SHAPE_RECTANGLE; s.emission_rect_extents = new Vector2(10, 5); s.restart(); tick();
  check(s.particles().every((q) => Math.abs(q.pos.x) <= 10 && Math.abs(q.pos.y) <= 5), 'прямоугольник: частица вне ±extents');
  s.color_ramp = juice._fade_ramp(); s.texture = juice._dot_texture();
  check(s.texture.get_width() === Juice.DOT_SIZE && near(s.color_ramp.sample(0.3).a, 1) && near(s.color_ramp.sample(0.8).a, 0.5), 'рампа: непрозрачна до 60 %, потом к нулю');
  s._cmds = []; s._draw();
  const cmds = s._cmds; s._cmds = null;
  check(Array.isArray(cmds) && cmds.length >= 50, `рисование: команд ${cmds.length}`);
  for (const q of [p, c, s, holder]) q.queue_free();
  tick();
}

juice.queue_free(); tick();
GameState.set_reduce_motion(was_motion);
console.log(`juice: ok ${ok}, bad ${bad}`);
if (bad) process.exit(1);
