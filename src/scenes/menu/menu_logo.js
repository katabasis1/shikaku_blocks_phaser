// Порт scenes/menu/menu_logo.gd (class_name MenuLogo extends Control): логотип главного меню — только графика.
// Решённое мини-поле 4×3 из блоков игры (block.tscn): по краям тройки 1×3, внизу посередине четвёрка 2×2, двойка 2×1
// (hero) висит над своим местом, как блок в руке, — тень «поднят», наклон, масштаб Block.LIFT_SCALE. За полем —
// свечение и медленные лучи (win_rays.gdshader, узел Halo), вокруг — мерцающие искры (LogoSparkles).
// Жизнь: на входе блоки по одному падают сверху (Block.slide_in), свечение проявляется; двойка парит (BOB, SWAY);
// через HOVER_TIME с падает на место — сплющивание, волна «пульса» и вспышек по соседям, логотип вздрагивает, искры
// и свечение вспыхивают — через HOLD_TIME с снова поднимается. Касание — посадка сразу и со звуком постановки.
// «Меньше движения»: всё стоит, двойка над местом, лучи не вращаются; касание — только звук и вспышка.
// Блоки — в LogoBlocks (menu.tscn) в клетках Block.CELL; масштаб CELL / Block.CELL от левого верхнего угла.
import { Control, ColorRect, MOUSE_FILTER_IGNORE, MOUSE_FILTER_STOP, CURSOR_POINTING_HAND } from '../../gd/control.js';
import { ShaderMaterial, preload } from '../../gd/resources.js';
import { register_script } from '../../gd/scene.js';
import { Vector2, TAU, lerpf } from '../../gd/math.js';
import { EASE_IN, EASE_OUT, TRANS_BACK, TRANS_QUAD } from '../../gd/tween.js';
import { InputEventMouseButton, MOUSE_BUTTON_LEFT } from '../../gd/input.js';
import { Color } from '../../core/color.js';
import { GameState } from '../../autoload/game_state.js';
import { Audio } from '../../autoload/audio.js';
import { Block } from '../game/block.js';
import { LogoSparkles } from './logo_sparkles.js';

let _rays = null;
const RAYS_SHADER = () => _rays || (_rays = preload('res://shaders/win_rays.gdshader'));

// Клетка логотипа на экране, px, и поле в клетках: прямоугольник логотипа — GRID · CELL (480×360).
const CELL = 120.0;
const GRID = new Vector2(4, 3);
// Двойка над местом: выше на HOVER_UP px блока, наклон HOVER_TILT, масштаб Block.LIFT_SCALE (как в руке).
const HOVER_UP = 50.0;
const HOVER_TILT = 0.105; // 6°
// Парение: вверх-вниз на BOB px блока с периодом BOB_PERIOD с; покачивание ±SWAY рад — вдвое медленнее.
const BOB = 7.0;
const BOB_PERIOD = 2.4;
const SWAY = 0.026; // 1,5°
// Цикл: парит HOVER_TIME с (первый раз — FIRST_HOVER), падает за DROP_TIME, лежит HOLD_TIME, поднимается за LIFT_TIME.
const HOVER_TIME = 3.6;
const FIRST_HOVER = 2.2;
const DROP_TIME = 0.2;
const HOLD_TIME = 1.0;
const LIFT_TIME = 0.5;
// Посадка: вспышка двойки LAND_FLASH, соседи — «пульс» ×(1 + WAVE_POP) и вспышка WAVE_FLASH волной от двойки
// (четвёрка через WAVE_STEP с, тройки через 2·WAVE_STEP); логотип вздрагивает ×THUMP (0,07 с туда, 0,25 обратно).
const LAND_FLASH = 0.6;
const WAVE_POP = 0.07;
const WAVE_FLASH = 0.35;
const WAVE_STEP = 0.05;
const THUMP = 1.03;
// Всплеск искр и свечения при посадке: 1 → 0 за PULSE_TIME с.
const PULSE_TIME = 0.6;
// Вход: блоки падают сверху по одному — через INTRO_DELAY + INTRO_STEP · i с; свечение и искры — за INTRO_FADE с.
const INTRO_DELAY = 0.2;
const INTRO_STEP = 0.09;
const INTRO_FADE = 0.5;
// Свечение и лучи (Halo): квадрат 2·HALO_R с центром в середине логотипа + HALO_SHIFT; лучей HALO_RAYS, белые
// HALO_RAY_ALPHA; свечение — эллипс HALO_GLOW с размытием HALO_BLUR, цвет HALO_COLOR; поворот HALO_SPIN рад/с.
// Всплеск посадки — свечение ярче на HALO_PULSE своей альфы.
const HALO_R = 400.0;
const HALO_SHIFT = new Vector2(0.0, -20.0);
const HALO_RAYS = 14.0;
const HALO_RAY_ALPHA = 0.11;
const HALO_GLOW = new Vector2(300.0, 230.0);
const HALO_BLUR = 55.0;
const HALO_COLOR = new Color(1.0, 0.88, 1.0, 0.42);
const HALO_SPIN = 0.1047;
const HALO_PULSE = 0.5;

function kill(t) { if (t != null && t.is_valid()) t.kill(); }

export class MenuLogo extends Control {
  static _gd_class = 'Control';
  static get RAYS_SHADER() { return RAYS_SHADER(); }
  static CELL = CELL; static GRID = GRID; static HOVER_UP = HOVER_UP; static HOVER_TILT = HOVER_TILT;
  static BOB = BOB; static BOB_PERIOD = BOB_PERIOD; static SWAY = SWAY;
  static HOVER_TIME = HOVER_TIME; static FIRST_HOVER = FIRST_HOVER; static DROP_TIME = DROP_TIME;
  static HOLD_TIME = HOLD_TIME; static LIFT_TIME = LIFT_TIME;
  static LAND_FLASH = LAND_FLASH; static WAVE_POP = WAVE_POP; static WAVE_FLASH = WAVE_FLASH; static WAVE_STEP = WAVE_STEP;
  static THUMP = THUMP; static PULSE_TIME = PULSE_TIME;
  static INTRO_DELAY = INTRO_DELAY; static INTRO_STEP = INTRO_STEP; static INTRO_FADE = INTRO_FADE;
  static HALO_R = HALO_R; static HALO_SHIFT = HALO_SHIFT; static HALO_RAYS = HALO_RAYS; static HALO_RAY_ALPHA = HALO_RAY_ALPHA;
  static HALO_GLOW = HALO_GLOW; static HALO_BLUR = HALO_BLUR; static HALO_COLOR = HALO_COLOR; static HALO_SPIN = HALO_SPIN;
  static HALO_PULSE = HALO_PULSE;
  static _kill = kill;

  constructor() {
    super();
    this.blocks_root = null;
    this.block_left = null; this.hero = null; this.block_four = null; this.block_right = null;
    this.halo = null;
    this.sparkles = null;
    this.hover = 1.0;        // 1 — двойка над местом, 0 — на месте
    this.landed = false;     // двойка лежит на месте (ждёт подъёма)
    this._home = new Map();  // Block -> место (левый верх) в LogoBlocks
    this._clock = 0.0;       // часы парения, с
    this._wait = FIRST_HOVER; // до следующего шага цикла, с
    this._pulse = 0.0;
    this._still = false;     // «Меньше движения»: всё стоит
    this._tween = null;
    this._thump_tween = null;
  }

  _ready() {
    // @onready
    this.blocks_root = this.get_node('LogoBlocks');
    this.block_left = this.get_node('LogoBlocks/Block3L');
    this.hero = this.get_node('LogoBlocks/Block2');
    this.block_four = this.get_node('LogoBlocks/Block4');
    this.block_right = this.get_node('LogoBlocks/Block3R');

    this.pivot_offset = this.size.mul(0.5);
    this.blocks_root.pivot_offset = Vector2.ZERO;
    this.blocks_root.scale = Vector2.ONE.mul(CELL / Block.CELL);
    for (const b of this.blocks()) this._home.set(b, b.position.clone());
    this.hero.pivot_offset = this.hero.size.mul(0.5);
    this.hero.set_lifted(true, 0.0);
    this.halo = this._make_halo();
    this.add_child(this.halo);
    this.move_child(this.halo, 0);
    this.sparkles = new LogoSparkles();
    this.sparkles.name = 'Sparkles';
    this.sparkles.mouse_filter = MOUSE_FILTER_IGNORE;
    this.sparkles.size = this.size.clone();
    this.add_child(this.sparkles);
    this.mouse_filter = MOUSE_FILTER_STOP;
    this.mouse_default_cursor_shape = CURSOR_POINTING_HAND;
    this.gui_input.connect((ev) => this._on_gui_input(ev), this);
    this._still = GameState.reduce_motion;
    this._apply_still();
    this._place_hero();
    if (!this._still) this._intro();
  }

  // Блоки логотипа: тройка слева, двойка, четвёрка, тройка справа.
  blocks() { return [this.block_left, this.hero, this.block_four, this.block_right]; }

  // Место блока в LogoBlocks (левый верх, px блока): двойка в полёте стоит не на нём.
  home(b) { return this._home.has(b) ? this._home.get(b).clone() : b.position.clone(); }

  _make_halo() {
    const r = new ColorRect();
    r.name = 'Halo';
    r.mouse_filter = MOUSE_FILTER_IGNORE;
    // Узел — с запасом под лучи (HALO_R) и под размытый край свечения (HALO_GLOW + 2σ): края не видно.
    const half = new Vector2(Math.max(HALO_R, HALO_GLOW.x + 2.0 * HALO_BLUR), Math.max(HALO_R, HALO_GLOW.y + 2.0 * HALO_BLUR));
    r.size = half.mul(2.0);
    r.position = this.size.mul(0.5).add(HALO_SHIFT).sub(half);
    r.pivot_offset = half.clone();
    const m = new ShaderMaterial();
    m.shader = RAYS_SHADER();
    m.set_shader_parameter('rect_size', r.size.clone());
    m.set_shader_parameter('center', half.clone());
    m.set_shader_parameter('radius', HALO_R);
    m.set_shader_parameter('rays', HALO_RAYS);
    m.set_shader_parameter('ray_alpha', HALO_RAY_ALPHA);
    m.set_shader_parameter('glow_radius', HALO_GLOW.clone());
    m.set_shader_parameter('glow_blur', HALO_BLUR);
    m.set_shader_parameter('glow_color', HALO_COLOR.clone());
    // Прежний вид лучей и свечения (белые клинья по половине периода, свечение-эллипс): умолчания шейдера —
    // для экрана победы.
    m.set_shader_parameter('ray_color', new Color(1, 1, 1, 1));
    m.set_shader_parameter('ray_core', 0.25);
    m.set_shader_parameter('ray_soft', 0.0);
    m.set_shader_parameter('ray_alt', 1.0);
    m.set_shader_parameter('glow_corner', -1.0);
    r.material = m;
    return r;
  }

  _intro() {
    const order = [this.block_left, this.block_four, this.block_right, this.hero];
    for (let i = 0; i < order.length; i++) order[i].slide_in(INTRO_DELAY + INTRO_STEP * i, Vector2.UP);
    this.halo.modulate = this.halo.modulate.withAlpha(0.0);
    this.sparkles.modulate = this.sparkles.modulate.withAlpha(0.0);
    const t = this.create_tween().set_parallel();
    t.tween_property(this.halo, 'modulate:a', 1.0, INTRO_FADE).set_delay(INTRO_DELAY);
    t.tween_property(this.sparkles, 'modulate:a', 1.0, INTRO_FADE).set_delay(INTRO_DELAY + INTRO_STEP * order.length);
  }

  _process(delta) {
    if (GameState.reduce_motion !== this._still) {
      this._still = GameState.reduce_motion;
      this._apply_still();
    }
    if (this._still) return;
    this._clock += delta;
    if (this._pulse > 0.0) {
      this._pulse = Math.max(0.0, this._pulse - delta / PULSE_TIME);
      this._apply_pulse();
    }
    if (this._tween == null || !this._tween.is_running()) {
      this._wait -= delta;
      if (this._wait <= 0.0) {
        if (this.landed) this._lift();
        else this._drop(false);
      }
    }
    this._place_hero();
  }

  // «Меньше движения» включили или выключили: двойка над своим местом, без всплеска; лучи стоят или вращаются.
  _apply_still() {
    this.halo.material.set_shader_parameter('spin', this._still ? 0.0 : HALO_SPIN);
    this.sparkles.still = this._still;
    this.sparkles.queue_redraw();
    if (!this._still) return;
    kill(this._tween);
    kill(this._thump_tween);
    this.scale = Vector2.ONE;
    this.hover = 1.0;
    this.landed = false;
    this._wait = HOVER_TIME;
    this._pulse = 0.0;
    this._apply_pulse();
    this.hero.set_lifted(true, 0.0);
    this._place_hero();
  }

  // Двойка: место + подъём на HOVER_UP и парение (доля hover), наклон и масштаб «в руке».
  _place_hero() {
    let bob = 0.0, sway = 0.0;
    if (!this._still) {
      const ph = this._clock * TAU / BOB_PERIOD;
      bob = Math.sin(ph) * BOB;
      sway = Math.sin(ph * 0.5) * SWAY;
    }
    this.hero.position = this.home(this.hero).add(new Vector2(0.0, (bob - HOVER_UP) * this.hover));
    this.hero.tilt = (HOVER_TILT + sway) * this.hover;
    this.hero.scale = Vector2.ONE.mul(lerpf(1.0, Block.LIFT_SCALE, this.hover));
  }

  _set_hover(v) { this.hover = v; this._place_hero(); }

  // Посадка двойки: падает за DROP_TIME (с текущей высоты — быстрее), на месте — удар (_land).
  _drop(by_player) {
    kill(this._tween);
    this._tween = this.create_tween();
    this._tween.tween_method((v) => this._set_hover(v), this.hover, 0.0, Math.max(DROP_TIME * this.hover, 0.01))
      .set_trans(TRANS_QUAD).set_ease(EASE_IN);
    this._tween.tween_callback(() => this._land(by_player));
  }

  _land(by_player) {
    this.landed = true;
    this._wait = HOLD_TIME;
    this.hero.set_lifted(false, 0.08);
    this.hero.squash();
    this.hero.flash(0.0, LAND_FLASH);
    this.block_four.pop(WAVE_POP, WAVE_STEP);
    this.block_four.flash(WAVE_STEP, WAVE_FLASH);
    for (const b of [this.block_left, this.block_right]) {
      b.pop(WAVE_POP, WAVE_STEP * 2.0);
      b.flash(WAVE_STEP * 2.0, WAVE_FLASH);
    }
    this._pulse = 1.0;
    this._apply_pulse();
    kill(this._thump_tween);
    this._thump_tween = this.create_tween();
    this._thump_tween.tween_property(this, 'scale', Vector2.ONE.mul(THUMP), 0.07).set_trans(TRANS_QUAD).set_ease(EASE_OUT);
    this._thump_tween.tween_property(this, 'scale', Vector2.ONE, 0.25).set_trans(TRANS_BACK).set_ease(EASE_OUT);
    if (by_player) {
      Audio.play(Audio.PLACE, 0.08);
      Audio.play_pitched(Audio.NOTE, Audio.place_pitch(this.hero.area, 0));
    }
  }

  // Подъём: тень «поднят», «взять» (Block.hop) и вверх с перелётом за LIFT_TIME.
  _lift() {
    kill(this._tween);
    this.landed = false;
    this._wait = HOVER_TIME;
    this.hero.set_lifted(true, LIFT_TIME * 0.5);
    this.hero.hop();
    this._tween = this.create_tween();
    this._tween.tween_method((v) => this._set_hover(v), this.hover, 1.0, LIFT_TIME).set_trans(TRANS_BACK).set_ease(EASE_OUT);
  }

  // Всплеск посадки: искры крупнее и ярче, свечение ярче и чуть шире.
  _apply_pulse() {
    this.sparkles.burst = this._pulse;
    const k = 1.0 + HALO_PULSE * this._pulse;
    this.halo.material.set_shader_parameter('glow_color', HALO_COLOR.withAlpha(Math.min(1.0, HALO_COLOR.a * k)));
    this.halo.scale = Vector2.ONE.mul(1.0 + 0.05 * this._pulse);
  }

  _on_gui_input(event) {
    if (!(event instanceof InputEventMouseButton) || !event.pressed || event.button_index !== MOUSE_BUTTON_LEFT) return;
    this.accept_event();
    this.tap();
  }

  // Касание логотипа: посадка сразу (двойка уже на месте — ещё удар) со звуком постановки.
  tap() {
    if (this._still) {
      Audio.play_pitched(Audio.NOTE, Audio.place_pitch(this.hero.area, 0));
      for (const b of this.blocks()) b.flash(0.0, WAVE_FLASH);
      return;
    }
    if (this.landed) {
      kill(this._tween);
      this._land(true);
    } else {
      this._drop(true);
    }
  }
}
register_script('res://scenes/menu/menu_logo.gd', MenuLogo);
