// Промо-съёмка в браузере (сессия 26): скриншоты (как tests/promo_shots.gd Godot-версии) и ролики игрового процесса
// (как tests/promo_video.gd) — та же игра, те же уровни, тайминги и указатель. Собирается только в отладочную
// промо-сборку: ENTRY=tools/promo/entry.js OUT_DIR=dist_promo bun tools/build.mjs --debug (в релиз не попадает).
// Ведёт съёмку tools/promo/run.mjs (headless Chromium по CDP): цикл Phaser остановлен, каждый кадр — ровно 1/30 с
// (game.step вручную), как --fixed-fps 30 у Godot; снимок кадра делает Chromium (Page.captureScreenshot).
import { SceneTree, Node2D, CanvasLayer } from '../../src/gd/node.js';
import { ColorRect, MOUSE_FILTER_IGNORE } from '../../src/gd/control.js';
import { Vector2 } from '../../src/gd/math.js';
import { Color } from '../../src/core/color.js';
import { Viewport, Input, InputEventMouseButton, InputEventMouseMotion, DEVICE_ID_EMULATION, MOUSE_BUTTON_LEFT,
  MOUSE_BUTTON_MASK_LEFT } from '../../src/gd/input.js';
import { load } from '../../src/gd/resources.js';
import { GameState } from '../../src/autoload/game_state.js';
import { TranslationServer } from '../../src/core/i18n.js';
import { Audio } from '../../src/autoload/audio.js';
import { Quality, HIGH } from '../../src/autoload/quality.js';
import { Transition } from '../../src/autoload/transition.js';
import { Tutorial } from '../../src/scripts/tutorial.js';
import { ShikakuSolver } from '../../src/scripts/shikaku_solver.js';
import { Block } from '../../src/scenes/game/block.js';
import { DragController } from '../../src/scenes/game/drag_controller.js';
import { TutorialHand } from '../../src/scenes/ui/tutorial_hand.js';

const GAME_SCENE = 'res://scenes/game/game.tscn';
const HAND_SCENE = 'res://scenes/ui/tutorial_hand.tscn';
const FPS = 30;
const SCORE_PER_LEVEL = 300;
// --- скриншоты (promo_shots.gd)
export const SHOTS = [
  { level: 24, placed: 0.5 },
  { level: 135, placed: 0.6 },
  { level: 275, placed: 0.45 },
  { level: 340, placed: 0.55 },
];
const SHOT_INTRO_WAIT = 2.6, SHOT_MOVE_GAP = 0.12, SHOT_SETTLE_WAIT = 3.0;
// --- ролик (promo_video.gd)
export const LEVELS = [28, 449];
const INTRO_WAIT = 1.5, POINTER_FADE = 0.2, REACH_TIME = 0.28, PRESS_TIME = 0.08, TAP_WAIT = 0.3, DRAG_TIME = 0.45;
const DROP_HOLD = 0.1, MOVE_GAP = 0.08, NEXT_AT = 3.0, END_HOLD = 3.8;
const FADE_OUT = 0.18, FADE_IN = 0.22;
const ARROW = [[0, 0], [0, 21], [5, 16.5], [8.6, 24.5], [12, 23], [8.6, 15.2], [15, 15.2]];
const ARROW_SCALE = 2.2;
const ARROW_PRESS = new Vector2(0.86, 0.86);

const set_alpha = (node, a) => { const m = node.modulate.clone(); m.a = a; node.modulate = m; };
const lerp = (a, b, k) => a + (b - a) * k;

// Стрелка мыши: тень, белая заливка, тёмный контур (кончик — в точке указателя).
class PromoArrow extends Node2D {
  _draw() {
    const pts = ARROW.map(([x, y]) => new Vector2(x * ARROW_SCALE, y * ARROW_SCALE));
    this.draw_colored_polygon(pts.map((p) => p.add(new Vector2(3, 4))), new Color(0, 0, 0, 0.28));
    this.draw_colored_polygon(pts, new Color(1, 1, 1, 1));
    this.draw_polyline([...pts, pts[0]], new Color(0.1, 0.08, 0.16, 1), 3.0, true);
  }
}

export const Promo = {
  fps: FPS,
  render_all: false,   // авто-режим: рисовать каждый кадр (иначе только логика, см. _step)
  auto: true,          // true — кадры гоняет сама страница (скриншоты); false — по одному из run.mjs (tick, ролик)
  frame_no: 0,         // записанных кадров ролика
  recording: false,
  events: [],
  log: [],
  busy: false, done: false, error: null, result: null,
  _waiter: null,
  _game_obj() { return window.__shikaku.game; },

  // Остановить цикл Phaser: дальше кадры только через _step (ровно 1/FPS с).
  manual() {
    const g = this._game_obj();
    if (!this._manual) { g.loop.sleep(); this._manual = true; this._t = g.loop.time || 0; }
    Quality.set_auto(false);
    Quality.set_level(HIGH);
    GameState.reduce_motion = false;
    if (!this._sound_hooked) {
      Audio.requested.connect((sound, pitch) => { if (this.recording) this.events.push([this.frame_no, sound, pitch]); });
      this._sound_hooked = true;
    }
    return true;
  },
  // render = false — только логика (SceneTree.frame, как MainScene.update): SwiftShader рисует кадр 1080p ~0,5 с,
  // скриншоту нужны лишь последние кадры (render_tail в shot).
  _step(render = true) {
    const g = this._game_obj();
    const ms = 1000 / this.fps;
    g.loop.rawDelta = ms; g.loop.delta = ms;
    this._t += ms; g.loop.time = this._t;
    if (render) { g.step(this._t, ms); return; }
    const sc = window.__shikaku.scene;
    sc._dt = 1 / this.fps;
    SceneTree.frame(1 / this.fps);
  },
  // Кадр: в авто-режиме — шаг игры и выход в цикл событий; иначе — ждать tick() от run.mjs.
  frame() {
    if (this.auto) { this._step(this.render_all); return new Promise((r) => setTimeout(r, 0)); }
    return new Promise((r) => { this._waiter = r; });
  },
  async wait(t) { for (let i = 0, n = Math.max(1, Math.round(t * this.fps)); i < n; i++) await this.frame(); },
  // run.mjs: продолжить сценарий до следующего кадра, нарисовать кадр. rec — этот кадр записать (номер idx).
  async tick() {
    const w = this._waiter; this._waiter = null;
    if (w) w();
    for (let i = 0; i < 200 && !this._waiter && !this.done; i++) await new Promise((r) => setTimeout(r, 0));
    if (this.done) return { done: true, error: this.error };
    const rec = this.recording, idx = this.frame_no;
    this._step();
    if (rec) this.frame_no += 1;
    return { done: false, rec, idx };
  },
  // Запустить сценарий (async-функцию) в фоне; run.mjs опрашивает done/error/result.
  start(fn) {
    this.busy = true; this.done = false; this.error = null; this.result = null;
    fn().then((r) => { this.result = r; }, (e) => { this.error = String(e && e.stack || e); })
      .finally(() => { this.done = true; this.busy = false; const w = this._waiter; this._waiter = null; if (w) w(); });
    return true;
  },

  set_progress(level) {
    GameState.reset_progress();
    for (let i = 1; i < level; i++) GameState.complete_level(i, 3, SCORE_PER_LEVEL);
    GameState.tutorial = Tutorial.ALL;
    GameState.save_game();
  },
  // Новая игра (уровень GameState.level) вместо текущей сцены — сразу, как promo_video._start_game.
  start_game() {
    const old = SceneTree.current_scene;
    if (old) old.free();
    const g = load(GAME_SCENE).instantiate();
    SceneTree.current_scene = g;
    SceneTree.root.add_child(g);
    SceneTree.root.move_child(g, 0);
    g.coach.countdown = 1.0e9;
    this.game = g;
    this.last_slot = -1;
    return g;
  },

  // --- Скриншот: уровень shot.level, часть блоков по решению; кадр снимает run.mjs после возврата.
  async shot(index, lang) {
    const shot = SHOTS[index];
    this.manual();
    this.set_progress(shot.level);
    GameState.set_language(lang);
    const game = this.start_game();
    await this.wait(SHOT_INTRO_WAIT);
    const want = Math.round(shot.placed * game.level_data.solution.length);
    let placed = 0;
    while (placed < want && !game.finished) {
      if (!this.solution_move(game)) break;
      placed += 1;
      await this.wait(SHOT_MOVE_GAP);
    }
    game.coach.countdown = 1.0e9;
    await this.wait(SHOT_SETTLE_WAIT - 4 / this.fps);
    for (let i = 0; i < 4; i++) { this._step(true); await new Promise((r) => setTimeout(r, 0)); }
    return { level: GameState.level, placed, want, total: game.level_data.solution.length, lang: TranslationServer.get_locale() }; // сессия 30: было GameState.language (нет такого поля -> undefined в логе)
  },
  solution_move(game) {
    const s = game.solve(game.placed_rects(), game.remaining_pieces());
    const rects = s.status === ShikakuSolver.SOLVED ? s.solution : game.level_data.solution;
    const m = game.tray.find_move(rects, game.board);
    if (!m || m.slot === undefined) return false;
    const b = game.tray.blocks[m.slot];
    if (m.rect.w !== b.cells.x || m.rect.h !== b.cells.y) b.rotate_cells();
    game.commit_place(b, m.slot, m.rect);
    return true;
  },

  // --- Ролик: fmt = {name, touch}. Кадры ведёт run.mjs (auto = false), он же пишет файлы.
  async video(fmt, lang) {
    this.manual();
    this.touch = !!fmt.touch;
    this.frame_no = 0; this.events = []; this.misses = 0; this.recording = false;
    GameState.set_language(lang);
    this.make_overlay();
    this.set_progress(LEVELS[0]);
    this.start_game();
    this.recording = true;
    let failed = '';
    for (let k = 0; k < LEVELS.length; k++) {
      if (k > 0) {
        await this.fade_to(1.0, FADE_OUT);
        this.set_progress(LEVELS[k]);
        this.start_game();
        await this.fade_to(0.0, FADE_IN);
      }
      const solved = await this.play_level(k === LEVELS.length - 1);
      if (!solved) { failed = `уровень ${LEVELS[k]} не решился`; break; }
    }
    this.recording = false;
    await this.frame();
    this.top.free(); this.top = null;
    return { frames: this.frame_no, misses: this.misses, failed, events: this.events.length };
  },
  make_overlay() {
    if (this.top) this.top.free();
    const size = SceneTree.root.size;
    const top = new CanvasLayer();
    top.layer = 120;
    SceneTree.root.add_child(top);
    const fade = new ColorRect();
    fade.color = Transition.constructor.COLOR || new Color(0.482, 0.325, 0.878, 1);
    fade.mouse_filter = MOUSE_FILTER_IGNORE;
    fade.size = new Vector2(Math.ceil(size.x) + 2, Math.ceil(size.y) + 2);
    set_alpha(fade, 0.0);
    top.add_child(fade);
    const hand = load(HAND_SCENE).instantiate();
    top.add_child(hand); // _ready прячет; круг «касания» — и для мыши
    hand.hand.visible = this.touch;
    const arrow = new PromoArrow();
    arrow.visible = false;
    top.add_child(arrow);
    this.top = top; this.fade = fade; this.hand = hand; this.arrow = arrow;
    this.pressed = false; this.last_slot = -1;
    this.ptr = new Vector2(size.x * 0.5, size.y * 0.5);
  },
  async play_level(last) {
    const game = this.game;
    await this.wait(INTRO_WAIT);
    let guard = 0;
    while (!game.finished) {
      guard += 1;
      const m = this.next_move();
      if (!m || guard > 40) { this.log.push(`нет хода на уровне ${GameState.level}`); return false; }
      if (!this.hand.visible) {
        const near = this.slot_center(m.slot);
        const mid = new Vector2(SceneTree.root.size.x * 0.5, SceneTree.root.size.y * 0.5);
        await this.show_pointer(new Vector2(lerp(near.x, mid.x, 0.25), lerp(near.y, mid.y, 0.25)));
      }
      await this.do_move(m);
      game.coach.countdown = 1.0e9;
    }
    if (last) {
      await this.hide_pointer();
      await this.wait(END_HOLD - POINTER_FADE);
      return true;
    }
    await this.wait(NEXT_AT - REACH_TIME * 1.5 - PRESS_TIME);
    await this.glide(this.center(game.win_panel.next_button), REACH_TIME * 1.5);
    await this.tap();
    return true;
  },
  // Ход по решению; слоты — по кругу после прошлого хода (указатель не ходит всё время к одному блоку).
  next_move() {
    const game = this.game;
    const s = game.solve(game.placed_rects(), game.remaining_pieces());
    const rects = s.status === ShikakuSolver.SOLVED ? s.solution : game.level_data.solution;
    const count = game.tray.blocks.length;
    for (let k = 0; k < count; k++) {
      const i = (this.last_slot + 1 + k) % count;
      const b = game.tray.blocks[i];
      if (b == null) continue;
      for (const r of rects) {
        const fits = (r.w === b.cells.x && r.h === b.cells.y) || (r.w === b.cells.y && r.h === b.cells.x);
        if (fits && game.board.check_rect(r)) { this.last_slot = i; return { slot: i, rect: r }; }
      }
    }
    return null;
  },
  async do_move(m) {
    const game = this.game;
    const b = game.tray.blocks[m.slot];
    await this.glide(this.slot_center(m.slot), REACH_TIME);
    if (m.rect.w !== b.cells.x || m.rect.h !== b.cells.y) {
      await this.tap();
      await this.wait(TAP_WAIT);
    }
    const before = game.moves.length;
    this.press(true);
    await this.wait(PRESS_TIME);
    await this.glide(this.drop_point(b, m.rect), DRAG_TIME);
    await this.wait(DROP_HOLD);
    this.press(false);
    await this.wait(MOVE_GAP);
    if (game.moves.length === before) { this.misses += 1; this.log.push(`блок не встал (кадр ${this.frame_no})`); }
  },
  // Середина поднятого блока — на середину места r (DragController: мышь держит за середину, палец — снизу).
  drop_point(b, r) {
    const board = this.game.board;
    const local = new Vector2((r.x + r.w * 0.5) * Block.CELL, (r.y + r.h * 0.5) * Block.CELL);
    const at = board.get_global_transform_with_canvas().xform(local);
    if (!this.touch) return at;
    const sc = board.get_global_transform().get_scale();
    const lifted_y = b.cells.y * Block.CELL * sc.y * Block.LIFT_SCALE;
    return new Vector2(at.x, at.y + lifted_y * 0.5 + DragController.TOUCH_LIFT);
  },
  slot_center(slot) { return this.center(this.game.tray.slots[slot]); },
  center(c) { return c.get_global_transform_with_canvas().xform(new Vector2(c.size.x * 0.5, c.size.y * 0.5)); },

  async show_pointer(at) {
    this.set_pointer(at);
    set_alpha(this.hand, 0.0);
    this.hand.show();
    set_alpha(this.arrow, 0.0);
    this.arrow.visible = !this.touch;
    await this.tween_alpha(1.0);
  },
  async hide_pointer() {
    await this.tween_alpha(0.0);
    this.hand.hide();
    this.arrow.visible = false;
  },
  async tween_alpha(a) {
    const from = this.hand.modulate.a;
    const n = Math.max(1, Math.round(POINTER_FADE * this.fps));
    for (let i = 0; i < n; i++) {
      await this.frame();
      const v = lerp(from, a, (i + 1) / n);
      set_alpha(this.hand, v); set_alpha(this.arrow, v);
    }
  },
  set_pointer(at) {
    this.ptr = at.clone();
    this.hand.position = at.clone();
    this.arrow.position = at.clone();
  },
  // Указатель плавно (smoothstep) в точку to за t с; каждый кадр — движение мыши (касание без нажатия не «водит»).
  async glide(to, t) {
    const from = this.ptr.clone();
    const n = Math.max(1, Math.round(t * this.fps));
    for (let i = 0; i < n; i++) {
      await this.frame();
      const k = (i + 1) / n, s = k * k * (3 - 2 * k);
      const prev = this.ptr.clone();
      this.set_pointer(new Vector2(lerp(from.x, to.x, s), lerp(from.y, to.y, s)));
      if (this.pressed || !this.touch) {
        const mm = new InputEventMouseMotion();
        mm.device = this.touch ? DEVICE_ID_EMULATION : 0;
        mm.button_mask = this.pressed ? MOUSE_BUTTON_MASK_LEFT : 0;
        mm.position = this.ptr.clone(); mm.global_position = this.ptr.clone();
        mm.relative = this.ptr.sub(prev); mm.screen_relative = mm.relative.clone();
        mm.velocity = mm.relative.mul(this.fps); mm.screen_velocity = mm.velocity.clone();
        Viewport.push_input(mm);
      }
    }
  },
  press(down) {
    this.pressed = down;
    if (down) Input._buttons |= MOUSE_BUTTON_MASK_LEFT; else Input._buttons &= ~MOUSE_BUTTON_MASK_LEFT;
    const ev = new InputEventMouseButton();
    ev.device = this.touch ? DEVICE_ID_EMULATION : 0;
    ev.button_index = MOUSE_BUTTON_LEFT;
    ev.button_mask = down ? MOUSE_BUTTON_MASK_LEFT : 0;
    ev.pressed = down;
    ev.position = this.ptr.clone(); ev.global_position = this.ptr.clone();
    Viewport.push_input(ev);
    const t = this.top.create_tween().set_parallel();
    t.tween_property(this.hand.hand, 'scale', down ? TutorialHand.PRESS_SCALE : Vector2.ONE, TutorialHand.TAP_TIME);
    t.tween_property(this.arrow, 'scale', down ? ARROW_PRESS : Vector2.ONE, TutorialHand.TAP_TIME);
    if (down) this.hand._ring_pulse();
  },
  async tap() {
    this.press(true);
    await this.wait(PRESS_TIME);
    this.press(false);
    await this.wait(TutorialHand.TAP_TIME);
  },
  async fade_to(a, t) {
    const from = this.fade.modulate.a;
    const ptr_from = this.hand.modulate.a;
    const n = Math.max(1, Math.round(t * this.fps));
    for (let i = 0; i < n; i++) {
      await this.frame();
      const k = (i + 1) / n;
      set_alpha(this.fade, lerp(from, a, k));
      if (a > 0.5 && this.hand.visible) {
        const v = lerp(ptr_from, 0.0, k);
        set_alpha(this.hand, v); set_alpha(this.arrow, v);
      }
    }
    if (a > 0.5) { this.hand.hide(); this.arrow.visible = false; }
  },
};
