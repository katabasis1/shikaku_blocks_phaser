// Порт scenes/ui/tutorial_hand.gd (class_name TutorialHand extends Control): рука для обучения — жест «нажми»
// (поворот блока) и «перетащи» из точки from в точку to (play) или просто «нажми сюда» (tap). Ввод не ловит —
// игрок может сразу повторить ход. Когда и что показать, решает TutorialCoach (scenes/game/tutorial_coach.gd).
import { Control, MOUSE_FILTER_IGNORE } from '../../gd/control.js';
import { register_script } from '../../gd/scene.js';
import { Vector2 } from '../../gd/math.js';
import { TRANS_SINE, EASE_IN_OUT, EASE_OUT } from '../../gd/tween.js';
import { Signal } from '../../core/signal.js';

const FADE_TIME = 0.2, TAP_TIME = 0.12, TAP_PAUSE = 0.3, MOVE_TIME = 0.85, HOLD_TIME = 0.45;
const PRESS_SCALE = new Vector2(0.84, 0.84);
const set_alpha = (node, a) => { const m = node.modulate.clone(); m.a = a; node.modulate = m; };

export class TutorialHand extends Control {
  static _gd_class = 'Control';
  static FADE_TIME = FADE_TIME; static TAP_TIME = TAP_TIME; static TAP_PAUSE = TAP_PAUSE;
  static MOVE_TIME = MOVE_TIME; static HOLD_TIME = HOLD_TIME; static get PRESS_SCALE() { return PRESS_SCALE.clone(); }

  constructor() {
    super();
    this.arrived = new Signal();  // рука «донесла» блок до места — игра подсвечивает клетки
    this.finished = new Signal(); // жест показан до конца и рука исчезла
    this.hand = null;
    this.ring = null;
    this._tween = null;
    this._ring_tween = null;
  }

  _ready() {
    this.hand = this.get_node('%Hand');
    this.ring = this.get_node('%Ring');
    this.mouse_filter = MOUSE_FILTER_IGNORE;
    this.hide();
  }

  is_playing() { return this.visible && this._tween != null && this._tween.is_valid(); }

  // from и to — глобальные точки (кончик пальца). taps — сколько раз «нажать» в from перед перетаскиванием:
  // 1 — показать, что блок надо повернуть.
  play(from, to, taps = 0) {
    this.stop();
    this.position = this._to_local(from);
    set_alpha(this, 0.0);
    this.hand.scale = Vector2.ONE;
    this.show();
    const t = this._tween = this.create_tween();
    t.tween_property(this, 'modulate:a', 1.0, FADE_TIME);
    for (let k = 0; k < taps; k++) this._tap_steps(t);
    // Нажали — повели — отпустили.
    t.tween_property(this.hand, 'scale', PRESS_SCALE, TAP_TIME);
    t.tween_callback(() => this._ring_pulse());
    t.tween_property(this, 'position', this._to_local(to), MOVE_TIME).set_trans(TRANS_SINE).set_ease(EASE_IN_OUT);
    t.tween_callback(() => this.arrived.emit());
    t.tween_property(this.hand, 'scale', Vector2.ONE, TAP_TIME);
    t.tween_interval(HOLD_TIME);
    t.tween_property(this, 'modulate:a', 0.0, FADE_TIME * 1.25);
    t.tween_callback(() => this._on_done());
  }

  // Жест «нажми сюда» times раз в глобальной точке at (arrived не приходит).
  tap(at, times = 2) {
    this.stop();
    this.position = this._to_local(at);
    set_alpha(this, 0.0);
    this.hand.scale = Vector2.ONE;
    this.show();
    const t = this._tween = this.create_tween();
    t.tween_property(this, 'modulate:a', 1.0, FADE_TIME);
    for (let k = 0; k < times; k++) this._tap_steps(t);
    t.tween_property(this, 'modulate:a', 0.0, FADE_TIME * 1.25);
    t.tween_callback(() => this._on_done());
  }

  _tap_steps(t) {
    t.tween_property(this.hand, 'scale', PRESS_SCALE, TAP_TIME);
    t.tween_callback(() => this._ring_pulse());
    t.tween_property(this.hand, 'scale', Vector2.ONE, TAP_TIME);
    t.tween_interval(TAP_PAUSE);
  }

  // Прячет руку сразу (игрок начал ход, пауза, новый уровень). finished не приходит.
  stop() {
    if (this._tween && this._tween.is_valid()) this._tween.kill();
    if (this._ring_tween && this._ring_tween.is_valid()) this._ring_tween.kill();
    set_alpha(this.ring, 0.0);
    this.hide();
  }

  _on_done() {
    this.hide();
    this.finished.emit();
  }

  // Круг «касания» под пальцем.
  _ring_pulse() {
    if (this._ring_tween && this._ring_tween.is_valid()) this._ring_tween.kill();
    this.ring.scale = new Vector2(0.4, 0.4);
    set_alpha(this.ring, 0.9);
    const t = this._ring_tween = this.create_tween().set_parallel();
    t.tween_property(this.ring, 'scale', new Vector2(1.3, 1.3), 0.35).set_ease(EASE_OUT);
    t.tween_property(this.ring, 'modulate:a', 0.0, 0.35);
  }

  _to_local(global_point) {
    const parent = this.get_parent();
    if (parent == null || !parent.get_global_transform) return global_point.clone();
    return parent.get_global_transform().affine_inverse().xform(global_point);
  }
}

register_script('res://scenes/ui/tutorial_hand.gd', TutorialHand);
