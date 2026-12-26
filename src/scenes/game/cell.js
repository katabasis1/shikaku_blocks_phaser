// Порт scenes/game/cell.gd (class_name Cell, сцена cell.tscn): число на поле — «гнездо» (STYLE, раздел 6).
// Вид — shaders/nest.gdshader в Badge/Nest, цифра — Badge/Number. Cell создаётся только на клетках с числом.
// 14.2: ореол магнита пульсирует (pulse_freq; «Меньше движения» — нет), на «щелчок» места гнездо подпрыгивает (hop).
// 14.6b: на появлении уровня число выпрыгивает снизу после своей ячейки (appear).
// 20.2: причина тупика (alarm): красная трубка вокруг сжатого гнезда, свечение пульсирует.
import { Control } from '../../gd/control.js';
import { register_script } from '../../gd/scene.js';
import { Vector2, TAU } from '../../gd/math.js';
import { EASE_IN, EASE_IN_OUT, EASE_OUT, TRANS_BACK, TRANS_QUAD, TRANS_SINE } from '../../gd/tween.js';
import { Color } from '../../core/color.js';
import { GameState } from '../../autoload/game_state.js';
import { Palette } from '../../scripts/palette.js';
import { ShikakuSolver } from '../../scripts/shikaku_solver.js';
import { Juice } from './juice.js';

const EMPHASIS_NONE = 0, EMPHASIS_MATCH = 1, EMPHASIS_DIM = 2;
const DIM_COLOR = () => new Color(1, 1, 1, 0.55);
const MAGNET_SCALE = 1.08, MAGNET_LIFT = 4.0, MAGNET_TIME = 0.12, DIGIT_OUTLINE = 7, HOP_LIFT = 6.0, ALARM_SETTLE = 0.22;
const ONE = (k = 1) => new Vector2(k, k);
const kill = (t) => { if (t && t.is_valid()) t.kill(); };
const running = (t) => t != null && t.is_running();

export class Cell extends Control {
  static _gd_class = 'Control';
  static EMPHASIS_NONE = EMPHASIS_NONE; static EMPHASIS_MATCH = EMPHASIS_MATCH; static EMPHASIS_DIM = EMPHASIS_DIM;
  static get DIM_COLOR() { return DIM_COLOR(); }
  static MAGNET_SCALE = MAGNET_SCALE; static MAGNET_LIFT = MAGNET_LIFT; static MAGNET_TIME = MAGNET_TIME;
  static DIGIT_OUTLINE = DIGIT_OUTLINE; static HOP_LIFT = HOP_LIFT; static ALARM_SETTLE = ALARM_SETTLE;

  constructor() {
    super();
    this.badge = null; this.nest = null; this.number_label = null;
    this.value = 0;
    this._emphasis = EMPHASIS_NONE;
    this._emphasis_tween = null;
    this._ring = 0.0;     // сила магнита в шейдере
    this._px = 1.0;       // локальных px поля в логическом px экрана
    this._hop_tween = null;
    this._pulse_t = 0.0; this._pulse_freq = 0.0; this._pulse = 0.0;
    this._appear_tween = null;
    this._home = new Vector2(0, 0);
    this._rise = 0.0;
    this._alarm = 0.0;
    this._alarm_tween = null; this._alarm_pop_tween = null;
    this._alarm_t = 0.0; this._alarm_freq = 0.0; this._alarm_pulse = 0.0;
  }

  get _mat() { return this.nest ? this.nest.material : null; }

  _ready() {
    this.badge = this.get_node('Badge');
    this.nest = this.get_node('Badge/Nest');
    this.number_label = this.get_node('Badge/Number');
    this.set_process(false);
  }

  // v > 0 — число, ShikakuSolver.ANY — «?», 0 — пусто.
  set_value(v) {
    this.value = v;
    this.badge.visible = v > 0 || v === ShikakuSolver.ANY;
    if (!this.badge.visible) return;
    const col = Palette.color_for(v);
    this.nest.color = col;
    const l = this.number_label;
    l.text = v === ShikakuSolver.ANY ? '?' : String(v);
    l.add_theme_color_override('font_color', col);
    l.add_theme_color_override('font_outline_color', Palette.nest_digit_outline(v));
    l.add_theme_color_override('font_shadow_color', Palette.nest_digit_shadow(v));
    l.add_theme_constant_override('outline_size', DIGIT_OUTLINE);
    l.add_theme_constant_override('shadow_outline_size', DIGIT_OUTLINE);
  }

  // px = 1 / масштаб поля: кант, тень, ореол и кольцо гнезда заданы в логических px.
  set_px(px) {
    this._px = px;
    if (this._rise !== 0.0) this._set_rise(this._rise);
    const mat = this._mat;
    if (mat) mat.set_shader_parameter('px', px);
    if (this._emphasis === EMPHASIS_MATCH && !running(this._emphasis_tween) && !this.is_hopping()) {
      this.badge.position = new Vector2(this.badge.position.x, -MAGNET_LIFT * this._px);
    }
  }

  set_emphasis(mode) {
    if (mode === this._emphasis) return;
    this._emphasis = mode;
    kill(this._emphasis_tween);
    kill(this._hop_tween);
    const on = mode === EMPHASIS_MATCH;
    this._pulse_t = 0.0;
    this._pulse_freq = on && !GameState.reduce_motion ? Juice.shared_config().pulse_freq : 0.0;
    this._update_process();
    const t = this._emphasis_tween = this.create_tween().set_parallel();
    t.tween_property(this.badge, 'scale', ONE(on ? MAGNET_SCALE : 1.0), MAGNET_TIME)
      .set_trans(on ? TRANS_BACK : TRANS_QUAD).set_ease(EASE_OUT);
    t.tween_property(this.badge, 'position:y', on ? -MAGNET_LIFT * this._px : 0.0, MAGNET_TIME)
      .set_trans(TRANS_QUAD).set_ease(EASE_OUT);
    t.tween_method((v) => this._set_ring(v), this._ring, on ? 1.0 : 0.0, MAGNET_TIME);
    t.tween_property(this.badge, 'modulate', mode === EMPHASIS_DIM ? DIM_COLOR() : new Color(1, 1, 1, 1), 0.15);
    if (this._pulse_freq <= 0.0 && this._pulse > 0.0) t.tween_method((v) => this._set_pulse(v), this._pulse, 0.0, MAGNET_TIME);
  }

  // «Щелчок» допустимого места (Board.snap_preview): гнездо-магнит подпрыгивает и пружинит обратно за time.
  hop(extra, time) {
    if (this._emphasis !== EMPHASIS_MATCH || running(this._emphasis_tween)) return;
    kill(this._hop_tween);
    const base_y = -MAGNET_LIFT * this._px;
    const t = this._hop_tween = this.create_tween().set_parallel();
    t.tween_property(this.badge, 'scale', ONE(MAGNET_SCALE * (1.0 + extra)), time * 0.35).set_trans(TRANS_QUAD).set_ease(EASE_OUT);
    t.tween_property(this.badge, 'position:y', base_y - HOP_LIFT * this._px, time * 0.35).set_trans(TRANS_QUAD).set_ease(EASE_OUT);
    t.chain().tween_property(this.badge, 'scale', ONE(MAGNET_SCALE), time * 0.65).set_trans(TRANS_BACK).set_ease(EASE_OUT);
    t.tween_property(this.badge, 'position:y', base_y, time * 0.65).set_trans(TRANS_QUAD).set_ease(EASE_IN);
  }

  is_hopping() { return running(this._hop_tween); }
  pulse() { return this._pulse; }

  _process(delta) {
    if (this._pulse_freq > 0.0) {
      this._pulse_t += delta;
      this._set_pulse(0.5 - 0.5 * Math.cos(TAU * this._pulse_freq * this._pulse_t));
    }
    if (this._alarm_freq > 0.0) {
      this._alarm_t += delta;
      this._set_alarm_pulse(0.5 - 0.5 * Math.cos(TAU * this._alarm_freq * this._alarm_t));
    }
  }

  _update_process() { this.set_process(this._pulse_freq > 0.0 || this._alarm_freq > 0.0); }
  _set_pulse(v) { this._pulse = v; const m = this._mat; if (m) m.set_shader_parameter('pulse', v); }
  _set_ring(v) { this._ring = v; const m = this._mat; if (m) m.set_shader_parameter('ring', v); }

  // Причина тупика (20.2, Board.alarm_numbers): красная трубка (Palette.GHOST_BAD), подскок, пульс свечения.
  // Обычные твины (не Juice): hit-stop объяснение не держит. Снимает сразу clear_alarm.
  alarm() {
    const c = Juice.shared_config();
    this._kill_alarm();
    const mat = this._mat;
    if (mat) mat.set_shader_parameter('alarm_color', Palette.GHOST_BAD);
    const reduced = GameState.reduce_motion;
    this._alarm_t = 0.0;
    this._alarm_freq = reduced ? 0.0 : c.alarm_pulse_freq;
    this._set_alarm_pulse(0.0);
    this._update_process();
    const t = this._alarm_tween = this.create_tween();
    t.tween_method((v) => this._set_alarm(v), this._alarm, 1.0, Math.max(c.alarm_in, 0.01)).set_trans(TRANS_QUAD).set_ease(EASE_OUT);
    if (c.alarm_hold > 0.0) t.tween_interval(c.alarm_hold);
    t.tween_method((v) => this._set_alarm(v), 1.0, 0.0, Math.max(c.alarm_out, 0.01)).set_trans(TRANS_SINE).set_ease(EASE_IN_OUT);
    t.tween_callback(() => this._stop_alarm_pulse());
    if (reduced || c.alarm_pop <= 0.0) return;
    const p = this._alarm_pop_tween = this.create_tween();
    p.tween_property(this.badge, 'scale', ONE(1.0 + c.alarm_pop), Math.max(c.alarm_in, 0.01)).set_trans(TRANS_QUAD).set_ease(EASE_OUT);
    p.tween_property(this.badge, 'scale', ONE(), ALARM_SETTLE).set_trans(TRANS_BACK).set_ease(EASE_OUT);
  }

  clear_alarm() {
    const popping = running(this._alarm_pop_tween);
    this._kill_alarm();
    if (popping) this.badge.scale = ONE();
    this._set_alarm(0.0);
    this._stop_alarm_pulse();
  }

  alarm_level() { return this._alarm; }
  is_alarmed() { return this._alarm > 0.0 || running(this._alarm_tween); }
  alarm_pulse() { return this._alarm_pulse; }

  _kill_alarm() {
    kill(this._alarm_tween); kill(this._alarm_pop_tween);
    this._alarm_tween = null; this._alarm_pop_tween = null;
  }
  _stop_alarm_pulse() { this._alarm_freq = 0.0; this._set_alarm_pulse(0.0); this._update_process(); }
  _set_alarm(v) { this._alarm = v; const m = this._mat; if (m) m.set_shader_parameter('alarm', v); }
  _set_alarm_pulse(v) { this._alarm_pulse = v; const m = this._mat; if (m) m.set_shader_parameter('alarm_pulse', v); }

  // Появление уровня (14.6b): Board зовёт с delay = intro_cell_step · (x + y) + intro_number_delay. Число выпрыгивает
  // снизу (подъём intro_number_rise px экрана, ×intro_number_from → 1, TRANS_BACK), проявляясь за первую треть.
  // «Меньше движения» — только проявление. Твин — через Juice (hit-stop его останавливает).
  appear(delay) {
    const c = Juice.shared_config();
    kill(this._appear_tween);
    this._home = this.position.sub(new Vector2(0.0, this._rise * this._px)); // повторный вызов посреди подъёма
    this._rise = 0.0;
    this.modulate.a = 0.0;
    const reduced = GameState.reduce_motion;
    const time = Math.max(c.intro_number_time, 0.01);
    this.scale = reduced ? ONE() : ONE(c.intro_number_from);
    this._set_rise(reduced ? 0.0 : c.intro_number_rise);
    const t = this._appear_tween = this._effect_tween().set_parallel();
    t.tween_property(this, 'modulate:a', 1.0, reduced ? time : time * 0.35).set_delay(delay);
    if (reduced) return;
    t.tween_property(this, 'scale', ONE(), time).set_delay(delay).set_trans(TRANS_BACK).set_ease(EASE_OUT);
    t.tween_method((v) => this._set_rise(v), c.intro_number_rise, 0.0, time).set_delay(delay).set_trans(TRANS_BACK).set_ease(EASE_OUT);
  }

  is_appearing() { return running(this._appear_tween); }
  rise() { return this._rise; }
  _set_rise(v) { this._rise = v; this.position = this._home.add(new Vector2(0.0, v * this._px)); }

  _effect_tween() {
    const j = Juice.of(this);
    return j != null ? j.tween(this) : this.create_tween();
  }
}
register_script('res://scenes/game/cell.gd', Cell);
