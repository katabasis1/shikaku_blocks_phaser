// HintController, HintSpark (scenes/game/hint_controller.gd, hint_spark.gd), Fx (scripts/fx.gd) и FloatingText
// (scenes/ui/floating_text.gd) в настоящей сцене игры (game.tscn; игра здесь заглушка
// с теми полями и методами Game, которые нужны подсказке: commit_place / undo_last / удар — как в game.gd, без
// линий, звука и победы). Ожидания — selftest: _test_juice_dead_hint (hint_float_time), _hint_run (обычно и
// «Меньше движения»), _hint_sliding_run, _hint_undo_run, след искры по качеству (_test_quality), _test_stale_ads,
// цели hint free/ad (_test_analytics), подсказка в паузе (_test_tutorial_pause), штамп текста комбо и его остановка
// hit-stop-ом (_test_juice_lines). Сверх selftest — счётчик/реклама (free_left, needs_ad, can_request, request),
// отказ от рекламы (подскок кнопки, без сообщения — сессия 21), «ставить нечего» (MISS + подскок кнопки), Fx.pulse / hop, Fx.float_text.
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB, Control } from '../src/gd/control.js';
import { Vector2 } from '../src/gd/math.js';
import { Color } from '../src/core/color.js';
import { Time } from '../src/core/env.js';
import { tr } from '../src/core/i18n.js';
import { GameState } from '../src/autoload/game_state.js';
import { Audio } from '../src/autoload/audio.js';
import { YSDK } from '../src/autoload/ysdk.js';
import { Analytics } from '../src/autoload/analytics.js';
import { Quality } from '../src/autoload/quality.js';
import { JUICE } from '../src/scripts/juice_config.js';
import { GameLayout } from '../src/scripts/game_layout.js';
import { LevelPack } from '../src/scripts/level_pack.js';
import { Palette } from '../src/scripts/palette.js';
import { ShikakuSolver } from '../src/scripts/shikaku_solver.js';
import { Fx } from '../src/scripts/fx.js';
import { CandyButton } from '../src/scripts/candy_button.js';
import { Desktop } from '../src/scripts/desktop.js';
import { Block } from '../src/scenes/game/block.js';
import { Board } from '../src/scenes/game/board.js';
import { Juice } from '../src/scenes/game/juice.js';
import { Tray } from '../src/scenes/game/tray.js';
import { HintController } from '../src/scenes/game/hint_controller.js';
import { HintSpark } from '../src/scenes/game/hint_spark.js';
import { FloatingText } from '../src/scenes/ui/floating_text.js';
import { register_script as __reg } from '../src/gd/scene.js';
import { Control as __Control } from '../src/gd/control.js';
// game.gd уже перенесён (Game, tests/game.test.mjs), а здесь компоненты проверяются отдельно: корень game.tscn —
// пустой Control без скрипта игры, её место занимает заглушка ниже.
__reg('res://scenes/game/game.gd', class GameStub extends __Control { static _gd_class = 'Control'; });

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } return !!c; };
const near = (a, b, e = 1e-3) => Math.abs(a - b) <= e;
const root = new Window(); SceneTree.root = root; root._inside = true;
ThemeDB.project = load('res://theme/main_theme.tres');
let clock = 1e6;
Time.get_ticks_usec = () => Math.floor(clock);
Time.get_ticks_msec = () => Math.floor(clock / 1000);
const DT = 1 / 60;
const tick = (dt = DT) => { clock += dt * 1e6; SceneTree.frame(dt); };
const run = (sec, fn = null) => { const n = Math.ceil(sec / DT); for (let i = 0; i < n; i++) { tick(); if (fn) fn(i * DT); } };
GameState.init();
GameState.reduce_motion = false;
const sounds = [];
Audio.play = (s) => { sounds.push(s); };
Audio.play_pitched = () => {};
const cfg = JUICE;

// --- Сцена игры и раскладка (портрет 720×1280, как Game.apply_layout).
const scene = load('res://scenes/game/game.tscn').instantiate();
root.add_child(scene);
tick();
const $ = (p) => scene.get_node(p);
const content = $('Content');
const board_area = $('Content/BoardArea');
const board = $('Content/BoardArea/Board');
const tray = $('Content/Tray');
const fx_layer = $('FxLayer');
const juice = $('Juice');
const hints = $('HintController');
const hint_button = $('Content/ActionsBar/HintButton');
check(board instanceof Board && tray instanceof Tray && juice instanceof Juice && hints instanceof HintController
  && hint_button instanceof CandyButton, 'скрипты поля, лотка, Juice, подсказки и кнопки подключены');
juice.setup(content, fx_layer);
const layout = GameLayout.compute(root.size, false);
const place = (c, r) => { c.set_anchors_preset(Control.PRESET_TOP_LEFT); c.position = new Vector2(r.x, r.y); c.size = new Vector2(r.w, r.h); };
place(board_area, layout.board);
place($('Content/ActionsBar'), layout.actions);
tray.arrange(layout.vertical, new Vector2(layout.slot.x, layout.slot.y), layout.separation, layout.tray_scale, layout.shelf_pad);
place(tray, layout.tray);
tick();

// --- Заглушка Game: то, что зовёт HintController, — как в game.gd.
const toasts = [];
const G = {
  level: 12, level_data: null, session: 0, finished: false, paused: false, busy: false, moves: [],
  flushes: 0, playable: true,
  tray, board, fx_layer, juice, hint_button,
  drag: { is_busy: () => G.busy },
  toast: { show_text: (t, sec) => toasts.push([t, sec]) },
  can_play() { return G.playable && !G.finished; },
  flush_mistake() { G.flushes += 1; },
  solve(placed, pieces) { return ShikakuSolver.run_level(G.level_data, placed, pieces); },
  placed_rects() { return G.moves.map((m) => m.rect); },
  remaining_pieces() { return tray.remaining_cells(); },
  // Game.commit_place (без линий/серии/HUD): слот освобождается, блок — на поле (подсказка: плывёт float_time),
  // «+очки» сразу или (подсказка) в миг касания, новый блок в гнездо через 0,12 с.
  commit_place(b, i, r, float_time = 0.0) {
    tray.clear_slot(i);
    board.place_block(b, r, float_time);
    const points = b.area * 10;
    const floating = float_time > 0.0;
    if (!floating) Fx.float_text(fx_layer, `+${points}`, board.cell_center_global(r), Color.WHITE, 46);
    const drawn = tray.fill_slot(i, 0.12);
    G.moves.push({ slot: i, block: b, rect: r, drawn, points, late_text: floating });
    if (board.is_full()) G.finished = true;
  },
  undo_last() {
    const m = G.moves.pop();
    board.remove_block(m.block);
    m.block.clear_warn();
    tray.put_back(m.block, m.slot, m.drawn);
  },
  // Game._on_block_landed (без линий и победы): удар Juice, «+очки» подсказки — когда блок вплыл.
  _on_block_landed(b, r) {
    let m = null;
    for (let k = G.moves.length - 1; k >= 0; k--) if (G.moves[k].block === b) { m = G.moves[k]; break; }
    const gt = board.get_global_transform();
    const p = gt.xform(new Vector2(r.x * Block.CELL, r.y * Block.CELL));
    const e = gt.xform(new Vector2((r.x + r.w) * Block.CELL, (r.y + r.h) * Block.CELL));
    const rect = { position: p, size: e.sub(p), get_center: () => p.add(e).mul(0.5) };
    juice.landed(rect, { x: r.w, y: r.h }, Palette.color_for(b.area));
    if (m && m.late_text) Fx.float_text(fx_layer, `+${m.points}`, rect.get_center(), Color.WHITE, 46);
  },
  // Game.start_level (только поле, лоток, подсказки и Juice).
  start_level(lvl) {
    G.level = lvl;
    G.level_data = LevelPack.get_level(lvl);
    G.session += 1;
    G.finished = false;
    G.moves = [];
    board.setup(G.level_data);
    board.fit_in(board_area.size);
    tray.setup(G.level_data.pieces);
    hints.reset();
    juice.reset();
  },
};
board.landed.connect((b, r) => G._on_block_landed(b, r));
hints.setup(G);
Analytics.run_key = 'L12';
const intro_end = () => Math.max(cfg.intro_block_start + 2 * cfg.intro_block_step + cfg.intro_block_time,
  cfg.intro_cell_step * (board.cols + board.rows) + cfg.intro_number_delay + 0.4);

const live_sparks = () => SceneTree.get_nodes_in_group(HintSpark.GROUP).filter((n) => n instanceof HintSpark && !n.is_queued_for_deletion());
const score_texts = (before) => fx_layer.get_children().filter((n) => n instanceof FloatingText && !n.is_queued_for_deletion()
  && !before.includes(n) && n.text_label && String(n.text_label.text).startsWith('+'));
const block_center = (b) => b.get_global_transform().xform(new Vector2(b.cells.x, b.cells.y).mul(Block.CELL * 0.5));
const alive = (n) => n != null && !n._freed && !n.is_queued_for_deletion();
const tray_at_rest = () => {
  for (let i = 0; i < tray.blocks.length; i++) {
    const b = tray.blocks[i];
    if (b == null || b.get_parent() !== tray.slots[i]) continue;
    const slot = tray.slots[i];
    const k = Math.min(tray.block_scale, Math.min((slot.size.x - Tray.SLOT_MARGIN) / b.size.x, (slot.size.y - Tray.SLOT_MARGIN) / b.size.y));
    if (!near(b.scale.x, k, 1e-4) || !b.position.is_equal_approx(slot.size.sub(b.size.mul(k)).mul(0.5))) return `гнездо ${i}: ×${b.scale.x} вместо ×${k}, место ${b.position}`;
  }
  return '';
};
const board_rest = (b, r) => board.holds(b, r) && b.z_index === 0 && !b.lifted && !b.is_sliding()
  && b.position.is_equal_approx(new Vector2(r.x * Board.CELL, r.y * Board.CELL)) && b.scale.is_equal_approx(new Vector2(1, 1))
  && b.visual.modulate.a >= 0.999;

// --- 1. Настройка полёта (_test_juice_dead_hint).
check(cfg.hint_float_time > cfg.land_time && cfg.hint_float_time <= 0.4,
  `hint_float_time ${cfg.hint_float_time} (ждали > land_time ${cfg.land_time} и ≤ 0,4)`);

// --- 2. Подсказка (_hint_run): ход сразу, блок летит hint_float_time, искра с ним, «+очки» в миг касания.
function hint_run(rm) {
  const tag = `подсказка${rm ? ', «Меньше движения»' : ''}`;
  GameState.reduce_motion = rm;
  G.start_level(12);
  run(intro_end() + 0.1);
  const texts0 = score_texts([]);
  const placed0 = juice.counts.placed | 0;
  const live0 = juice.live_particles();
  hints.give();
  if (!check(G.moves.length === 1, `${tag}: ход не засчитан сразу`)) return;
  const m = G.moves[G.moves.length - 1];
  const b = m.block, r = m.rect, slot = m.slot;
  const to = board.cell_center_global(r);
  const start = b.global_position.clone();
  const from = block_center(b);
  const fly = cfg.hint_float_time;
  check(board.holds(b, r) && b.get_parent() === board.blocks_root && b.z_index === Board.FLOAT_Z,
    `${tag}: блок не на поле поверх лотка (z ${b.z_index})`);
  check(score_texts(texts0).length === 0, `${tag}: «+очки» раньше, чем блок долетел`);
  const sparks = live_sparks();
  let spark = null;
  if (rm) check(sparks.length === 0, '«Меньше движения»: у подсказки искра');
  else if (check(sparks.length === 1, `подсказка: искр ${sparks.length} (ждали 1)`)) {
    spark = sparks[0];
    check(spark.head().distance_to(from) < 1.0 && spark.target().distance_to(to) < 1.0,
      `искра летит из ${spark.head()} в ${spark.target()} (ждали из середины блока ${from} в середину места ${to})`);
    const mid = spark.point_at(0.5);
    check(mid.distance_to(from.add(to).mul(0.5)) < 1.0, `искра летит не по прямой: середина ${mid}`);
    check(spark.z_index < Board.FLOAT_Z, `искра над летящим блоком (z ${spark.z_index}, у блока ${Board.FLOAT_Z})`);
    check(spark.get_parent() === fx_layer && spark.material && spark.material.blend_mode === 1, 'искра не в FxLayer или не «свет» (BLEND_MODE_ADD)');
  }
  const new_b = tray.blocks[slot];
  const had_spark = spark != null;
  let t = 0, moved_at = -1, lifted_seen = false, landed_at = -1, spark_gone = -1, burst_ok = false;
  let prog_prev = 0, prog_bad = false, lag = 0, new_seen = -1;
  while (true) {
    tick(); t += DT;
    if (moved_at < 0 && b.global_position.distance_to(start) > 0.5) moved_at = t;
    lifted_seen = lifted_seen || b.lifted;
    if (had_spark && spark_gone < 0) {
      if (alive(spark)) {
        prog_bad = prog_bad || spark.progress() < prog_prev - 0.0001;
        prog_prev = spark.progress();
        if (landed_at < 0) lag = Math.max(lag, spark.head().distance_to(block_center(b)));
      } else {
        spark_gone = t;
        burst_ok = juice.live_particles() > live0;
      }
    }
    if (new_b != null && new_seen < 0 && new_b.visual.modulate.a > 0.0) new_seen = t;
    if (landed_at < 0 && (juice.counts.placed | 0) > placed0) landed_at = t;
    if (landed_at >= 0 && t > landed_at + 0.05 && (!had_spark || spark_gone >= 0)) break;
    if (t > fly + 1.0) break;
  }
  check(moved_at >= 0 && moved_at <= 0.1, `${tag}: блок тронулся через ${moved_at.toFixed(2)} с (ждали сразу)`);
  if (!rm) {
    check(spark_gone >= fly - 0.03 && spark_gone <= fly + 0.1 && burst_ok && !prog_bad,
      `подсказка: искра долетела через ${spark_gone.toFixed(2)} с (ждали ${fly}), вспышка ${burst_ok}, ход назад ${prog_bad}`);
    check(lag < 3.0, `подсказка: искра отстаёт от середины летящего блока на ${lag.toFixed(1)} px`);
  }
  check(landed_at >= fly - 0.03 && landed_at <= fly + 0.1 && lifted_seen,
    `${tag}: блок долетел через ${landed_at.toFixed(2)} с (ждали ${fly}), поднят в полёте ${lifted_seen}`);
  check(b.z_index === 0 && !b.lifted && b.position.is_equal_approx(new Vector2(r.x * Board.CELL, r.y * Board.CELL))
    && b.scale.is_equal_approx(new Vector2(1, 1)), `${tag}: блок встал не на место: z ${b.z_index}, поднят ${b.lifted}, ${b.position}, ×${b.scale}`);
  const texts = score_texts(texts0);
  check(texts.length === 1 && texts[0].text_label.text === `+${m.points}`, `${tag}: «+очки» в миг касания — ${texts.length} (ждали 1)`);
  if (new_b != null) check(new_seen >= 0.12 - 0.03, `${tag}: новый блок в гнезде через ${new_seen.toFixed(2)} с (ждали после 0,12)`);
  GameState.reduce_motion = false;
}
hint_run(false);
hint_run(true);

// --- 3. Подсказка, пока лоток выезжает (_hint_sliding_run): блок в полёте виден целиком и не выезжает.
function hint_sliding_run(rm) {
  const tag = `подсказка, пока лоток выезжает${rm ? ', «Меньше движения»' : ''}`;
  GameState.reduce_motion = rm;
  G.start_level(12);
  tick();
  const placed0 = juice.counts.placed | 0;
  hints.give();
  if (!check(G.moves.length === 1, `${tag}: подсказка не сделала ход`)) return;
  const m = G.moves[0];
  const b = m.block, r = m.rect;
  const sliding0 = b.is_sliding();
  const start = b.global_position.clone();
  let t = 0, moved = false, why = '';
  while (t < cfg.hint_float_time + 0.5) {
    tick(); t += DT;
    if (!moved && b.global_position.distance_to(start) <= 0.5) continue;
    moved = true;
    if (!b.is_moving()) break;
    if (b.is_sliding() || b.visual.modulate.a < 0.999 || b.visual.position.length() > 0.5) {
      why = `выезжает ${b.is_sliding()}, прозрачность ${b.visual.modulate.a.toFixed(2)}, сдвиг ${b.visual.position}`;
      break;
    }
  }
  check(moved && why === '', `${tag} (выезжал при подсказке: ${sliding0}): блок в полёте ${moved ? why : 'не тронулся'}`);
  run(0.15);
  check((juice.counts.placed | 0) === placed0 + 1 && board_rest(b, r), `${tag}: блок не лёг на место (ударов ${placed0} → ${juice.counts.placed | 0})`);
  GameState.reduce_motion = false;
}
hint_sliding_run(false);
hint_sliding_run(true);

// --- 4. Ход снят посреди полёта (_hint_undo_run): искра тает без вспышки, блок — в гнездо, на поле не ложится.
{
  const tag = 'подсказка, ход снят посреди полёта';
  G.start_level(12);
  run(intro_end() + 0.1);
  const placed0 = juice.counts.placed | 0;
  hints.give();
  if (check(G.moves.length === 1, `${tag}: подсказка не сделала ход`)) {
    const m = G.moves[0];
    const b = m.block, r = m.rect, slot = m.slot;
    run(cfg.hint_float_time * 0.5);
    const spark = live_sparks()[0];
    const live0 = juice.live_particles();
    G.undo_last();
    check(G.moves.length === 0 && !board.holds(b, r) && b.z_index === 0 && b.get_parent() === tray.slots[slot],
      `${tag}: ход не снят, z ${b.z_index}, блок не в гнезде`);
    tick();
    check(spark != null && (spark.is_fading() || !alive(spark)), `${tag}: искра не начала таять`);
    run(Math.max(cfg.return_time, cfg.hint_float_time) + 0.15);
    check((juice.counts.placed | 0) === placed0, `${tag}: блок всё равно лёг на поле`);
    check(live_sparks().length === 0 && juice.live_particles() <= live0,
      `${tag}: искра не растаяла (${live_sparks().length}) или вспыхнула (частиц ${live0} → ${juice.live_particles()})`);
    const rest = tray_at_rest();
    check(rest === '', `${tag}: лоток не в покое: ${rest}`);
  }
}

// --- 5. Искра сама по себе: дуга, время, тает без вспышки, без Juice — без вспышки.
{
  const from = new Vector2(100, 900), to = new Vector2(400, 500);
  const s = HintSpark.fly(fx_layer, from, to, 0.3, 0.3, null);
  const apex = s.point_at(0.5);
  const mid = from.add(to).mul(0.5);
  check(near(apex.x, mid.x, 1e-3) && near(mid.y - apex.y, 0.3 * from.distance_to(to), 1e-3),
    `дуга: вершина ${apex} (ждали на ${0.3 * from.distance_to(to)} px выше середины ${mid})`);
  check(s.point_at(0).distance_to(from) < 1e-6 && s.point_at(1).distance_to(to) < 1e-6 && s.head().distance_to(from) < 1e-6, 'дуга: концы не в from/to');
  const live0 = juice.live_particles();
  let n = 0;
  while (alive(s) && n < 60) { tick(); n++; }
  check(!alive(s) && near(n * DT, 0.3, 0.05) && juice.live_particles() === live0, `искра без Juice: жила ${(n * DT).toFixed(2)} с, частиц ${live0} → ${juice.live_particles()}`);
  // alive() вернул false посреди полёта — тает FADE_TIME, без вспышки.
  let ok_move = true;
  const s2 = HintSpark.fly(fx_layer, from, to, 0.3, 0.0, juice, () => ok_move);
  run(0.1);
  ok_move = false;
  const u = s2.progress();
  const live1 = juice.live_particles();
  tick();
  check(s2.is_fading() && s2.progress() === u, 'отменённая искра не тает или летит дальше');
  run(HintSpark.FADE_TIME + 0.05);
  check(!alive(s2) && juice.live_particles() <= live1, `отменённая искра: удалена ${!alive(s2)}, частиц ${live1} → ${juice.live_particles()}`);
  // Долетевшая с Juice — вспышка SPARKS в точке места.
  juice.reset();
  const s3 = HintSpark.fly(fx_layer, from, to, 0.2, 0.0, juice);
  const live2 = juice.live_particles();
  run(0.25);
  check(!alive(s3) && juice.live_particles() > live2, `долетевшая искра: удалена ${!alive(s3)}, вспышка ${live2} → ${juice.live_particles()}`);
  // Рисует: след из нескольких точек и ядро.
  const s4 = HintSpark.fly(fx_layer, from, to, 0.3, 0.0, null);
  run(0.1);
  check(s4._trail.length > 1 && s4._trail.length <= s4.trail_length(), `след искры ${s4._trail.length} точек из ${s4.trail_length()}`);
  s4.queue_free();
  juice.reset();
  tick();
}

// --- 6. След искры по качеству (_test_quality): TRAIL × доля частиц, не меньше TRAIL_MIN.
{
  const saved = [Quality.level, Quality.auto];
  Quality.set_auto(false);
  for (const lv of [Quality.LOW, Quality.MID, Quality.HIGH]) {
    Quality.set_level(lv);
    const k = Quality.particles();
    const s = HintSpark.fly(fx_layer, new Vector2(100, 900), new Vector2(400, 500), 0.3, 0.3, null);
    const want = Math.max(HintSpark.TRAIL_MIN, Math.round(HintSpark.TRAIL * k));
    check(s.trail_length() === want, `качество ${Quality.level_name(lv)}: след искры ${s.trail_length()} точек (ждали ${want})`);
    s.queue_free();
  }
  Quality.set_level(saved[0]); Quality.set_auto(saved[1]);
  tick();
}

// --- 7. Счётчик, реклама, когда подсказка доступна.
{
  const saved = [YSDK.is_available, YSDK._free_hints, YSDK.show_rewarded];
  let ad_cb = null, ads = 0;
  YSDK.show_rewarded = (cb) => { ads++; ad_cb = cb; };
  G.start_level(12);
  run(intro_end() + 0.1);
  YSDK.is_available = false;
  YSDK._free_hints = 1;
  check(hints.used === 0 && hints.free_left() === 1 && !hints.needs_ad() && hints.can_request(), 'новый уровень: 1 бесплатная, реклама не нужна');
  const j0 = Analytics.count('hint');
  let emitted = null;
  const on_used = (lvl) => { emitted = lvl; };
  GameState.hint_used.connect(on_used);
  hints.request();
  check(G.moves.length === 1 && hints.used === 1 && hints.free_left() === 0 && emitted === 12,
    `request: ходов ${G.moves.length}, used ${hints.used}, free_left ${hints.free_left()}, hint_used(${emitted})`);
  GameState.hint_used.disconnect(on_used);
  check(Analytics.count('hint') === j0 + 1 && JSON.stringify(Analytics.last('hint').params) === JSON.stringify({ hint: { L12: 'free' } }),
    `цель hint (бесплатная): ${JSON.stringify(Analytics.last('hint'))}`);
  check(sounds.includes(Audio.HINT), 'нет звука подсказки');
  run(cfg.hint_float_time + 0.2);
  // Вне Яндекса реклама недоступна — подсказки и дальше бесплатные (счётчик 0, значка нет).
  check(!hints.needs_ad(), 'без рекламы значок «за рекламу» не нужен');
  hints.request();
  check(G.moves.length === 2 && ads === 0, `без рекламы вторая подсказка не сработала (ходов ${G.moves.length}, реклам ${ads})`);
  run(cfg.hint_float_time + 0.2);
  // В Яндекс Играх: бесплатные кончились — реклама за награду.
  YSDK.is_available = true;
  check(hints.needs_ad(), 'бесплатные кончились, реклама есть — needs_ad');
  hints.request();
  check(ads === 1 && hints.ad_pending && G.moves.length === 2 && !hints.can_request(), 'request: реклама не показана или ход сделан без неё');
  hints.request();
  check(ads === 1, 'пока реклама идёт, вторая не запускается');
  // Отказ — кнопка подсказки подпрыгивает, сообщения нет, хода нет.
  toasts.length = 0;
  const hop0 = Fx.hop;
  const hopped = [];
  Fx.hop = (c) => hopped.push(c);
  ad_cb(false);
  Fx.hop = hop0;
  check(!hints.ad_pending && G.moves.length === 2 && toasts.length === 0 && hopped.length === 1 && hopped[0] === hint_button,
    `отказ от рекламы: сообщения ${JSON.stringify(toasts)}, подскоков ${hopped.length}, ходов ${G.moves.length}`);
  // Досмотрел — ход, цель hint «ad».
  hints.request();
  ad_cb(true);
  check(!hints.ad_pending && G.moves.length === 3 && hints.used === 3, `реклама досмотрена: ходов ${G.moves.length}, used ${hints.used}`);
  check(JSON.stringify(Analytics.last('hint').params) === JSON.stringify({ hint: { L12: 'ad' } }), `цель hint (за рекламу): ${JSON.stringify(Analytics.last('hint'))}`);
  run(cfg.hint_float_time + 0.2);
  // Устаревший ответ (_test_stale_ads): уровень перезапущен — ответ прошлого запуска ничего не делает.
  hints.request();
  const old_cb = ad_cb;
  G.start_level(12);
  run(intro_end() + 0.1);
  hints.ad_pending = true;
  old_cb(true);
  check(G.moves.length === 0 && hints.ad_pending, 'устаревший ответ рекламы за награду поставил подсказку или снял ожидание');
  hints.ad_pending = false;
  // Ответ пришёл, а уровень уже пройден — ничего.
  hints.ad_pending = true;
  G.finished = true;
  hints._on_ad_finished(true, G.session);
  check(!hints.ad_pending && G.moves.length === 0, 'ответ рекламы после победы поставил подсказку');
  G.finished = false;
  YSDK.is_available = saved[0]; YSDK._free_hints = saved[1]; YSDK.show_rewarded = saved[2];
  // Флаг free_hints_per_level меняет счётчик.
  YSDK._free_hints = 3;
  hints.reset();
  check(hints.free_left() === 3, `free_hints_per_level 3: free_left ${hints.free_left()}`);
  YSDK._free_hints = saved[1];
}

// --- 8. Когда подсказка не срабатывает: пауза, блок в руке, нельзя ходить, ставить нечего.
{
  G.start_level(12);
  run(intro_end() + 0.1);
  G.paused = true;
  hints.request();
  check(G.moves.length === 0 && !hints.can_request(), 'подсказка сработала во время паузы');
  G.paused = false;
  G.busy = true;
  hints.request();
  hints.give();
  check(G.moves.length === 0 && !hints.can_request(), 'подсказка сработала, пока блок в руке');
  G.busy = false;
  // give: сначала flush_mistake, потом проверка can_play (сердца кончились — хода нет).
  const f0 = G.flushes;
  G.playable = false;
  hints.give();
  check(G.flushes === f0 + 1 && G.moves.length === 0 && hints.used === 0, 'give: без flush_mistake или ход при can_play() = false');
  G.playable = true;
  // Ставить нечего (и решатель, и эталон не подходят к лотку): звук промаха и подскок кнопки.
  const saved_solve = G.solve, saved_sol = G.level_data.solution;
  G.solve = () => ({ status: ShikakuSolver.UNKNOWN, solution: [] });
  G.level_data = { ...G.level_data, solution: [] };
  sounds.length = 0;
  hints.give();
  check(G.moves.length === 0 && hints.used === 0 && sounds.includes(Audio.MISS), `ставить нечего: ходов ${G.moves.length}, звуки ${sounds}`);
  let peak = 0;
  run(cfg.dead_hop_time * 2 + 0.1, () => { peak = Math.max(peak, hint_button._hop); });
  check(near(peak, cfg.dead_hop, 0.5) && near(hint_button._hop, 0, 1e-3), `подскок кнопки до ${peak.toFixed(2)} px (ждали ${cfg.dead_hop}), в конце ${hint_button._hop}`);
  // Решатель не уложился — эталонное решение.
  G.level_data = { ...G.level_data, solution: saved_sol };
  hints.give();
  check(G.moves.length === 1 && saved_sol.some((r) => r.x === G.moves[0].rect.x && r.y === G.moves[0].rect.y && r.w === G.moves[0].rect.w && r.h === G.moves[0].rect.h),
    'решатель не уложился: блок не поставлен по эталону');
  G.solve = saved_solve;
  run(cfg.hint_float_time + 0.2);
}

// --- 8b. Поворот: блок в лотке лежит поперёк места из решения — подсказка его поворачивает (rotate_cells).
{
  let rotated = 0, wrong = '';
  for (let lvl = 12; lvl < 40 && rotated < 3; lvl++) {
    G.start_level(lvl);
    run(intro_end() + 0.1);
    const s = G.solve([], tray.remaining_cells());
    const sol = s.status === ShikakuSolver.SOLVED ? s.solution : G.level_data.solution;
    // Каждый продолговатый блок лотка — поперёк всех мест своей формы в решении (если таких нет в другой ориентации).
    for (let i = 0; i < tray.blocks.length; i++) {
      const b = tray.blocks[i];
      if (b == null || b.cells.x === b.cells.y) continue;
      const along = sol.some((r) => r.w === b.cells.x && r.h === b.cells.y);
      const across = sol.some((r) => r.w === b.cells.y && r.h === b.cells.x);
      if (along && !across) tray.rotate_slot(i);
    }
    run(0.3);
    const before = tray.blocks.map((b) => b && { x: b.cells.x, y: b.cells.y });
    hints.give();
    if (G.moves.length !== 1) { wrong = `уровень ${lvl}: подсказка не сделала ход`; break; }
    const m = G.moves[0];
    const was = before[m.slot];
    if (m.block.cells.x !== m.rect.w || m.block.cells.y !== m.rect.h) { wrong = `уровень ${lvl}: блок ${m.block.cells.x}×${m.block.cells.y} на месте ${m.rect.w}×${m.rect.h}`; break; }
    if (was.x !== m.block.cells.x) rotated++;
    run(cfg.hint_float_time + 0.2);
    if (!board_rest(m.block, m.rect)) { wrong = `уровень ${lvl}: повёрнутый блок не лёг на место`; break; }
  }
  check(wrong === '' && rotated >= 1, `поворот подсказкой: ${wrong || `повёрнуто ${rotated}`}`);
}

// --- 9. Fx.pulse / Fx.hop: пульс в 1,2 и обратно к масштабу «в покое», подскок лица CandyButton, «Меньше движения».
{
  const c = new Control(); c.size = new Vector2(100, 60); root.add_child(c);
  c.set_meta(Desktop.REST_META, 1.05);
  Fx.pulse(c);
  check(c.pivot_offset.equals(new Vector2(50, 30)) && near(c.scale.x, 1.05), 'pulse: середина и масштаб «в покое»');
  let peak = 0;
  run(0.7, () => { peak = Math.max(peak, c.scale.x); });
  check(near(peak, 1.05 * 1.2, 0.02) && near(c.scale.x, 1.05, 1e-3), `pulse: до ×${peak.toFixed(3)}, в конце ×${c.scale.x}`);
  Fx.pulse(c); run(0.05); Fx.pulse(c);
  check(near(c.scale.x, 1.05) && c.get_meta(Fx.PULSE_META).is_valid(), 'повторный pulse не начал заново');
  run(0.7);
  Fx.hop(c); // не CandyButton — pulse
  check(c.get_meta(Fx.PULSE_META, null) != null && c.get_meta(Fx.HOP_META, null) == null, 'hop не CandyButton — не pulse');
  run(0.7);
  c.queue_free();
  // «Меньше движения» — у CandyButton тоже pulse, лицо не прыгает.
  GameState.reduce_motion = true;
  let hp = 0;
  Fx.hop(hint_button);
  run(0.7, () => { hp = Math.max(hp, hint_button._hop); });
  check(hp === 0 && near(hint_button.scale.x, Number(hint_button.get_meta(Desktop.REST_META, 1.0)), 1e-3), `«Меньше движения»: кнопка прыгнула на ${hp}`);
  GameState.reduce_motion = false;
  // Второй прыжок — 55 % первого.
  const hops = [];
  let prev = 0, up = true;
  Fx.hop(hint_button);
  run(cfg.dead_hop_time * 2 + 0.1, () => {
    const h = hint_button._hop;
    if (up && h < prev) { hops.push(prev); up = false; } else if (!up && h > prev) up = true;
    prev = h;
  });
  check(hops.length === 2 && near(hops[1] / hops[0], 0.55, 0.06), `hop: прыжки ${hops.map((h) => h.toFixed(1))} (ждали ${cfg.dead_hop} и 55 %)`);
}

// --- 10. Fx.float_text: «+40» всплывает анимацией float и удаляется.
{
  const ft = Fx.float_text(fx_layer, '+40', new Vector2(300, 400), Color.WHITE, 46);
  check(ft instanceof FloatingText && ft.text_label.text === '+40' && ft.global_position.is_equal_approx(new Vector2(300, 400))
    && ft.text_label.get_theme_font_size('font_size') === 46 && ft.anim.is_playing(), 'float_text: текст, место, размер, анимация');
  const y0 = ft.text_label.position.y;
  run(0.3);
  check(ft.text_label.position.y < y0 || ft.position.y < 400, 'float_text: текст не всплывает');
  run(3.0);
  check(!alive(ft), 'float_text: не удалился после анимации');
}

// --- 11. Fx.combo_text: «штамп» (_test_juice_lines): размер шрифта, ×slam → ×SLAM_UNDER → ×1, тряска, hit-stop держит.
{
  for (const power of [0, 2]) {
    juice.reset();
    const ft = Fx.combo_text(fx_layer, 'Супер!', new Vector2(360, 600), Color.WHITE, power);
    const slam = cfg.combo_slam + cfg.combo_slam_grow * power;
    const lbl = ft.text_label;
    check(lbl.text === 'Супер!' && lbl.get_theme_font_size('font_size') === cfg.combo_text_size + cfg.combo_text_grow * power,
      `текст комбо ${lbl.get_theme_font_size('font_size')} px (ждали ${cfg.combo_text_size + cfg.combo_text_grow * power})`);
    let mx = 0, mn = 9, trauma = 0;
    let n = 0, end = 0;
    while (n < 20 / DT) {
      tick(); n++;
      mx = Math.max(mx, lbl.scale.x); mn = Math.min(mn, lbl.scale.x); trauma = Math.max(trauma, juice.trauma);
      if (n * DT > cfg.combo_slam_time + 0.25 && end === 0) end = lbl.scale.x;
      if (!alive(ft)) break;
    }
    check(mx >= 1.0 + (slam - 1.0) * 0.8 && mn <= FloatingText.SLAM_UNDER + 0.05 && near(end, 1.0, 1e-3),
      `штамп ${power}: ×${mx.toFixed(2)} → ×${mn.toFixed(2)} → ×${end} (ждали ×${slam} → ×${FloatingText.SLAM_UNDER} → ×1)`);
    check(trauma > 0 || cfg.combo_slam_trauma === 0, `штамп ${power}: нет тряски`);
    const want = cfg.combo_slam_time + 0.12 + FloatingText.SLAM_HOLD + FloatingText.SLAM_FLY;
    check(!alive(ft) && near(n * DT, want, 0.1), `штамп ${power}: удалён через ${(n * DT).toFixed(2)} с (ждали ≈ ${want.toFixed(2)})`);
  }
  // hit-stop останавливает штамп (твин через Juice).
  juice.reset();
  const ft = Fx.combo_text(fx_layer, 'x', new Vector2(360, 600), Color.WHITE, 0);
  tick();
  juice.hit_stop(0.05);
  check(juice.is_stopped() && ft.slam_tween != null && !ft.slam_tween.is_running(), 'hit-stop не остановил штамп текста (твин не через Juice)');
  juice.reset();
  run(2.0);
  check(!alive(ft), 'штамп после hit-stop не доиграл');
  // «Меньше движения» — без штампа: проявляется за 0,15 с при ×1, без тряски.
  GameState.reduce_motion = true;
  juice.reset();
  const calm = Fx.combo_text(fx_layer, 'x', new Vector2(360, 600), Color.WHITE, 3);
  let mx = 0, tr = 0;
  run(0.3, () => { mx = Math.max(mx, calm.text_label.scale.x); tr = Math.max(tr, juice.trauma); });
  check(near(mx, 1.0) && tr === 0 && near(calm.text_label.modulate.a, 1.0), `«Меньше движения»: штамп ×${mx}, тряска ${tr}`);
  GameState.reduce_motion = false;
  run(2.0);
  check(!alive(calm), '«Меньше движения»: текст комбо не удалился');
  // Вне игры (Juice нет в дереве) — обычный твин.
  const lone = new Control(); root.add_child(lone);
  juice.remove_from_group('juice');
  const ft2 = Fx.combo_text(lone, 'x', new Vector2(0, 0), Color.WHITE, 0);
  check(ft2.slam_tween != null && ft2.slam_tween.is_valid(), 'без Juice штамп не запустился');
  juice.add_to_group('juice');
  run(2.0);
  check(!alive(ft2), 'без Juice штамп не доиграл');
}

console.log(`hint: ok ${ok}, bad ${bad}`);
process.exit(bad ? 1 : 0);
