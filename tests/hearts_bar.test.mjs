// HeartsBar (scenes/game/hearts_bar.gd): числа JuiceConfig «Сердца», биение и рост с дожимом, иконки и контур тени,
// урок сердец, сгорание (трещина, «пуф», раздувание), биение последнего, возрождение, «Заново» посреди сгорания —
// с «Меньше движения» и без; без эффектов. Ожидания — selftest._test_hearts_bar и _hearts_bar_run.
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB } from '../src/gd/control.js';
import { Vector2, Vector3 } from '../src/gd/math.js';
import { GameState } from '../src/autoload/game_state.js';
import { HeartsBar } from '../src/scenes/game/hearts_bar.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } };
const approx = (a, b) => Math.abs(a - b) < 1e-5;
const root = new Window(); SceneTree.root = root; root._inside = true;
ThemeDB.project = load('res://theme/main_theme.tres');
GameState.init();
const MISTAKE_WARN = 0.45; // Game.MISTAKE_WARN (scenes/game/game.gd)
const REST = new Vector3(1, 1, 0);

const c = HeartsBar.cfg();
check(approx(c.heart_burn_delay, MISTAKE_WARN) && c.heart_crack_time > 0 && c.heart_puff_scale > 1 && c.heart_puff_time > 0
  && c.heart_puff_sparks > 0 && c.heart_beat > 0 && c.heart_beat <= 0.3 && c.heart_pop_time > 0
  && c.heart_beat_period >= HeartsBar.BEAT_AT.at(-1) + HeartsBar.BEAT_LEN + 0.2, 'JuiceConfig «Сердца»: числа вне смысла');
check(HeartsBar.BEAT_AT.length === HeartsBar.BEAT_POWER.length
  && approx(HeartsBar.beat_shape(HeartsBar.BEAT_AT[0] + HeartsBar.BEAT_LEN * 0.5, 1.0), HeartsBar.BEAT_POWER[0])
  && approx(HeartsBar.beat_shape(HeartsBar.BEAT_AT.at(-1) + HeartsBar.BEAT_LEN + 0.01, 1.0), 0)
  && approx(HeartsBar.beat_shape(0.3, 0.0), 0) && approx(HeartsBar.back_out(1.0), 1.0)
  && approx(HeartsBar.back_out(0.0), 0) && HeartsBar.back_out(0.7) > 1.0, 'биение / рост с дожимом');
check(HeartsBar.row_size(3).equals(new Vector2(188, 56)) && HeartsBar.row_size(0).equals(new Vector2(0, 0)), 'row_size');

function run(rm) {
  const tag = rm ? 'сердца, «Меньше движения»' : 'сердца';
  const dt = 1 / 60;
  const bar = new HeartsBar();
  bar.size = new Vector2(300, 96);
  if (!rm) {
    check(HeartsBar.TEX && HeartsBar.TEX_EMPTY && HeartsBar.TEX.get_width() === 128 && HeartsBar.TEX_EMPTY.get_width() === 128,
      'иконки heart.png и heart_empty.png по 128 px');
    const sp = HeartsBar.shape_points(new Vector2(0, 0), 100);
    let lo = new Vector2(Infinity, Infinity), hi = new Vector2(-Infinity, -Infinity);
    for (const q of sp) { lo = lo.min(q); hi = hi.max(q); }
    check(sp.length === 40 && Math.abs(hi.x - lo.x - 100) < 2 && Math.abs(lo.x + hi.x) < 1 && Math.abs(sp[0].x) < 0.5
      && sp[0].y > lo.y + 5 && Math.abs(sp[20].x) < 0.5 && Math.abs(sp[20].y - hi.y) < 0.5, 'контур тени');
  }
  bar.show_hearts(3, 3);
  check(!bar.is_processing() && !bar.is_burning() && bar.heart_state(0).equals(REST) && bar.heart_state(2).equals(REST), `${tag}: новый уровень — сразу целые`);
  // Урок сердец.
  bar.greet();
  const peaks = [1, 1, 1], peak_at = [0, 0, 0];
  let tg = 0;
  while (bar.is_greeting() && tg < 3) {
    bar._process(dt); tg += dt;
    for (let k = 0; k < 3; k++) if (bar.heart_scale(k) > peaks[k]) { peaks[k] = bar.heart_scale(k); peak_at[k] = tg; }
  }
  if (rm) check(approx(tg, 0) && !bar.is_processing(), `${tag}: урок сердец — подскоки при «Меньше движения»`);
  else {
    const top = 1 + HeartsBar.GREET * 0.95;
    check(peaks.every((p) => p >= top) && peak_at[0] < peak_at[1] && peak_at[1] < peak_at[2] && tg <= HeartsBar.greet_time(3) + dt * 1.5,
      `${tag}: урок сердец ${peaks} в ${peak_at}, ${tg.toFixed(2)} с`);
  }
  check(!bar.is_greeting() && !bar.is_processing() && bar.heart_state(0).equals(REST) && bar.heart_state(2).equals(REST), `${tag}: после урока в покое`);
  const puffs = []; let beats = 0;
  bar.puffed.connect((k) => puffs.push(k));
  bar.last_heart.connect(() => beats++);
  // Первое сгорание.
  bar.show_hearts(2, 3);
  let t = 0, crack_from = -1, crack_full = -1, puff_at = -1, max_scale = 1, alpha_up = false, prev_alpha = 1;
  while (bar.is_burning() && t < 3) {
    bar._process(dt); t += dt;
    const st = bar.heart_state(2);
    if (st.z > 0 && crack_from < 0) crack_from = t;
    if (st.z >= 0.999 && crack_full < 0) crack_full = t;
    if (puffs.length && puff_at < 0) puff_at = t;
    max_scale = Math.max(max_scale, st.x);
    alpha_up = alpha_up || st.y > prev_alpha + 0.001;
    prev_alpha = st.y;
  }
  const crack_end = c.heart_burn_delay + (rm ? 0 : c.heart_crack_time);
  check(crack_from >= c.heart_burn_delay - dt * 1.5 && crack_from <= c.heart_burn_delay + dt * 1.5 && crack_full <= crack_end + dt * 1.5,
    `${tag}: трещина с ${crack_from.toFixed(2)} до ${crack_full.toFixed(2)}`);
  const puff_want = c.heart_burn_delay + c.heart_crack_time;
  check(puffs.join() === '2' && puff_at >= puff_want - dt * 1.5 && puff_at <= puff_want + dt * 1.5 && bar.puffs === 1,
    `${tag}: «пуф» ${puffs} через ${puff_at.toFixed(2)}`);
  const grow_ok = rm ? approx(max_scale, 1) : max_scale >= 1 + (c.heart_puff_scale - 1) * 0.9;
  check(grow_ok && !alpha_up && approx(bar.heart_state(2).y, 0) && t <= puff_want + c.heart_puff_time + dt * 2,
    `${tag}: «пуф» до ×${max_scale.toFixed(2)}, светлело ${alpha_up}, ${t.toFixed(2)} с`);
  check(beats === 0 && !bar.is_beating() && !bar.is_processing() && bar.heart_state(0).equals(REST), `${tag}: из двух сердец бьётся какое-то`);
  // Второе: пока горит, последнее не бьётся; догорело — бьётся.
  bar.show_hearts(1, 3);
  let beat_early = false; t = 0;
  while (bar.is_burning() && t < 3) { bar._process(dt); t += dt; beat_early = beat_early || (bar.is_burning() && bar.is_beating()); }
  let max_beat = 1;
  for (let i = 0; i < Math.trunc(c.heart_beat_period / dt) + 2; i++) {
    if (bar.is_processing()) bar._process(dt);
    max_beat = Math.max(max_beat, bar.heart_scale(0));
  }
  check(!beat_early && beats === 1 && bar.is_beating() && puffs.join() === '2,1', `${tag}: последнее бьётся рано ${beat_early}, сигналов ${beats}, «пуфы» ${puffs}`);
  const beat_ok = rm ? approx(max_beat, 1) && !bar.is_processing() : Math.abs(max_beat - (1 + c.heart_beat)) < c.heart_beat * 0.1 && bar.is_processing();
  check(beat_ok, `${tag}: бьётся до ×${max_beat.toFixed(3)}, кадры ${bar.is_processing()}`);
  // Последнее сгорает; возрождение.
  bar.show_hearts(0, 3);
  check(!bar.is_beating() && bar.is_burning(0), `${tag}: последнее сгорает, а бьётся`);
  while (bar.is_burning() && t < 6) { bar._process(dt); t += dt; }
  bar.show_hearts(1, 3);
  bar.pop();
  const first = bar.heart_state(0);
  let max_pop = 0, min_alpha = 1;
  for (let i = 0; i < Math.trunc(c.heart_pop_time / dt) + 2; i++) {
    bar._process(dt);
    const st = bar.heart_state(0), e = (i + 1) * dt;
    if (!rm && e < c.heart_pop_time) max_pop = Math.max(max_pop, st.x / (1 + c.heart_beat * HeartsBar.beat_shape(e, c.heart_beat_period)));
    min_alpha = Math.min(min_alpha, st.y);
  }
  const pop_ok = rm ? approx(first.y, 0) && approx(first.x, 1) && approx(bar.heart_state(0).y, 1)
    : first.x < 0.05 && approx(first.y, 1) && max_pop > 1.02 && approx(min_alpha, 1);
  check(pop_ok && puffs.join() === '2,1,0' && beats === 2, `${tag}: возрождение — начало ${first}, рост ×${max_pop.toFixed(2)}, «пуфы» ${puffs}, биений ${beats}`);
  // «Заново» посреди сгорания.
  bar.show_hearts(0, 3);
  bar._process(dt);
  bar.show_hearts(3, 3);
  for (let i = 0; i < 60; i++) if (bar.is_processing()) bar._process(dt);
  check(puffs.length === 3 && !bar.is_burning() && !bar.is_beating() && !bar.is_processing() && bar.heart_state(0).equals(REST),
    `${tag}: «Заново» посреди сгорания — «пуфы» ${puffs}`);
  bar.free();
}
const saved_rm = GameState.reduce_motion;
for (const rm of [false, true]) { GameState.reduce_motion = rm; run(rm); }
GameState.reduce_motion = false;

// Без эффектов: «пуф» в первый кадр, сердца не видны, последнее не бьётся.
c.set_effects_off(true);
{
  const bar = new HeartsBar();
  bar.size = new Vector2(300, 96);
  bar.show_hearts(3, 3);
  const got = [];
  bar.puffed.connect((k) => got.push(k));
  bar.show_hearts(1, 3);
  bar._process(1 / 60);
  check(got.sort().join() === '1,2', `без эффектов: «пуф» ${got}`);
  check(!bar.is_burning() && approx(bar.heart_state(1).y, 0) && approx(bar.heart_state(2).y, 0) && approx(bar.heart_scale(0), 1) && !bar.is_processing(),
    'без эффектов: горят / видны / бьётся');
  bar.free();
}
c.set_effects_off(false);
GameState.reduce_motion = saved_rm;

// В дереве: размеры, ряд не шире row_max, рисование и искры через узел группы 'juice'.
{
  const bar = new HeartsBar();
  root.add_child(bar);
  bar.size = new Vector2(300, 96);
  bar.show_hearts(3, 3);
  check(!bar.is_processing() && bar.mouse_filter === 2, 'в дереве: покой, нажатия не ловит');
  check(approx(bar.heart_size(), HeartsBar.HEART) && bar.heart_rect(1).position.equals(new Vector2(66, 20)), `сердце ${bar.heart_size()}`);
  bar.row_max = 100;
  check(approx(bar.heart_size(), (100 - 2 * HeartsBar.GAP) / 3), `row_max: сердце ${bar.heart_size()}`);
  bar.row_max = 0;
  const bursts = [];
  const juice = { burst: (kind, at, color, n) => bursts.push([kind, at, color, n]) };
  const orig = SceneTree.get_first_node_in_group;
  SceneTree.get_first_node_in_group = (g) => (g === 'juice' ? juice : orig.call(SceneTree, g));
  bar.show_hearts(2, 3);
  for (let i = 0; i < 60; i++) if (bar.is_processing()) bar._process(1 / 60);
  check(bursts.length === 1 && bursts[0][0] === 'sparks' && bursts[0][3] === c.heart_puff_sparks
    && bursts[0][1].equals(bar.get_global_transform().xform(bar.heart_rect(2).get_center())), `искры «пуфа»: ${bursts.length}`);
  SceneTree.get_first_node_in_group = orig;
  bar._cmds = []; bar._draw();
  const kinds = bar._cmds.map((x) => x.k);
  check(kinds.filter((k) => k === 'tex').length === 3 && kinds.filter((k) => k === 'poly').length === 6, `рисование: ${kinds}`);
  check(HeartsBar.crack_part(HeartsBar.CRACK[0], 1, 10).length === 5 && HeartsBar.crack_part(HeartsBar.CRACK[0], 0, 10).length === 0
    && HeartsBar.crack_part(HeartsBar.CRACK[2], 0.5, 100)[1].is_equal_approx(HeartsBar.CRACK[2][0].lerp(HeartsBar.CRACK[2][1], 0.5).mul(100)), 'crack_part');
  bar.queue_free();
}

console.log(`hearts_bar: ok ${ok}, bad ${bad}`);
process.exit(bad ? 1 : 0);
