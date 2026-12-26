// Порт Tween Godot 4 (scene/animation/tween.cpp): шаги, параллельность, петли, твинеры свойства/метода/вызова/паузы,
// уравнения смягчения (easing_equations.h) — побитово по формулам Godot, чтобы анимации совпадали по времени и форме.
import { Signal } from '../core/signal.js';
import { Color } from '../core/color.js';
import { Vector2 } from './math.js';

export const TRANS_LINEAR = 0, TRANS_SINE = 1, TRANS_QUINT = 2, TRANS_QUART = 3, TRANS_QUAD = 4, TRANS_EXPO = 5,
  TRANS_ELASTIC = 6, TRANS_CUBIC = 7, TRANS_CIRC = 8, TRANS_BOUNCE = 9, TRANS_BACK = 10, TRANS_SPRING = 11;
export const EASE_IN = 0, EASE_OUT = 1, EASE_IN_OUT = 2, EASE_OUT_IN = 3;
export const TWEEN_PAUSE_BOUND = 0, TWEEN_PAUSE_STOP = 1, TWEEN_PAUSE_PROCESS = 2;
export const TWEEN_PROCESS_PHYSICS = 0, TWEEN_PROCESS_IDLE = 1;

const PI = Math.PI;
// Нормированные (b = 0, c = 1, d = 1) уравнения Godot: in(t), out(t).
const sine = { in: (t) => -Math.cos(t * (PI / 2)) + 1, out: (t) => Math.sin(t * (PI / 2)), in_out: (t) => -0.5 * (Math.cos(PI * t) - 1) };
const quint = { in: (t) => Math.pow(t, 5), out: (t) => Math.pow(t - 1, 5) + 1,
  in_out: (t) => { t *= 2; return t < 1 ? 0.5 * Math.pow(t, 5) : 0.5 * (Math.pow(t - 2, 5) + 2); } };
const quart = { in: (t) => Math.pow(t, 4), out: (t) => -(Math.pow(t - 1, 4) - 1),
  in_out: (t) => { t *= 2; return t < 1 ? 0.5 * Math.pow(t, 4) : -0.5 * (Math.pow(t - 2, 4) - 2); } };
const quad = { in: (t) => t * t, out: (t) => -t * (t - 2),
  in_out: (t) => { t *= 2; return t < 1 ? 0.5 * t * t : -0.5 * ((t - 1) * (t - 3) - 1); } };
const expo = {
  in: (t) => (t === 0 ? 0 : Math.pow(2, 10 * (t - 1)) - 0.001),
  out: (t) => (t === 1 ? 1 : 1.001 * (-Math.pow(2, -10 * t) + 1)),
  in_out: (t) => {
    if (t === 0) return 0; if (t === 1) return 1;
    t *= 2;
    return t < 1 ? 0.5 * Math.pow(2, 10 * (t - 1)) - 0.0005 : 0.5 * 1.0005 * (-Math.pow(2, -10 * (t - 1)) + 2);
  },
};
const elastic = {
  in: (t) => {
    if (t === 0) return 0; if (t === 1) return 1;
    const p = 0.3, s = p / 4; t -= 1;
    return -(Math.pow(2, 10 * t) * Math.sin((t - s) * (2 * PI) / p));
  },
  out: (t) => {
    if (t === 0) return 0; if (t === 1) return 1;
    const p = 0.3, s = p / 4;
    return Math.pow(2, -10 * t) * Math.sin((t - s) * (2 * PI) / p) + 1;
  },
  in_out: (t) => {
    if (t === 0) return 0;
    t *= 2; if (t === 2) return 1;
    const p = 0.3 * 1.5, s = p / 4;
    if (t < 1) { t -= 1; return -0.5 * (Math.pow(2, 10 * t) * Math.sin((t - s) * (2 * PI) / p)); }
    t -= 1;
    return Math.pow(2, -10 * t) * Math.sin((t - s) * (2 * PI) / p) * 0.5 + 1;
  },
};
const cubic = { in: (t) => t * t * t, out: (t) => { t -= 1; return t * t * t + 1; },
  in_out: (t) => { t *= 2; if (t < 1) return 0.5 * t * t * t; t -= 2; return 0.5 * (t * t * t + 2); } };
const circ = { in: (t) => -(Math.sqrt(1 - t * t) - 1), out: (t) => { t -= 1; return Math.sqrt(1 - t * t); },
  in_out: (t) => { t *= 2; if (t < 1) return -0.5 * (Math.sqrt(1 - t * t) - 1); t -= 2; return 0.5 * (Math.sqrt(1 - t * t) + 1); } };
const bounceOut = (t) => {
  if (t < 1 / 2.75) return 7.5625 * t * t;
  if (t < 2 / 2.75) { t -= 1.5 / 2.75; return 7.5625 * t * t + 0.75; }
  if (t < 2.5 / 2.75) { t -= 2.25 / 2.75; return 7.5625 * t * t + 0.9375; }
  t -= 2.625 / 2.75; return 7.5625 * t * t + 0.984375;
};
const bounce = { in: (t) => 1 - bounceOut(1 - t), out: bounceOut,
  in_out: (t) => (t < 0.5 ? (1 - bounceOut(1 - t * 2)) * 0.5 : bounceOut(t * 2 - 1) * 0.5 + 0.5) };
const back = {
  in: (t) => { const s = 1.70158; return t * t * ((s + 1) * t - s); },
  out: (t) => { const s = 1.70158; t -= 1; return t * t * ((s + 1) * t + s) + 1; },
  in_out: (t) => {
    const s = 1.70158 * 1.525; t *= 2;
    if (t < 1) return 0.5 * (t * t * ((s + 1) * t - s));
    t -= 2; return 0.5 * (t * t * ((s + 1) * t + s) + 2);
  },
};
const springOut = (t) => { const s = 1 - t; t = (Math.sin(t * PI * (0.2 + 2.5 * t * t * t)) * Math.pow(s, 2.2) + t) * (1 + 1.2 * s); return t; };
const spring = { in: (t) => 1 - springOut(1 - t), out: springOut,
  in_out: (t) => (t < 0.5 ? (1 - springOut(1 - t * 2)) * 0.5 : springOut(t * 2 - 1) * 0.5 + 0.5) };
const linear = { in: (t) => t, out: (t) => t, in_out: (t) => t };
const EQ = [linear, sine, quint, quart, quad, expo, elastic, cubic, circ, bounce, back, spring];

// Tween::run_equation(trans, ease, t, b, c, d)
export function run_equation(trans, ease, t, b, c, d) {
  const e = EQ[trans] || linear;
  const x = d === 0 ? 1 : t / d;
  let y;
  switch (ease) {
    case EASE_IN: y = e.in(x); break;
    case EASE_OUT: y = e.out(x); break;
    case EASE_IN_OUT: y = e.in_out(x); break;
    case EASE_OUT_IN: y = x < 0.5 ? e.out(x * 2) * 0.5 : e.in(x * 2 - 1) * 0.5 + 0.5; break;
    default: y = x;
  }
  return b + c * y;
}

// Интерполяция Variant: число, Vector2, Color, массив чисел.
function addV(a, b) {
  if (typeof a === 'number') return a + b;
  if (a instanceof Vector2) return new Vector2(a.x + b.x, a.y + b.y);
  if (a instanceof Color) return new Color(a.r + b.r, a.g + b.g, a.b + b.b, a.a + b.a);
  if (Array.isArray(a)) return a.map((v, i) => v + b[i]);
  if (a && typeof a === 'object' && 'x' in a) return { x: a.x + b.x, y: a.y + b.y };
  return b;
}
function subV(a, b) {
  if (typeof a === 'number') return a - b;
  if (a instanceof Vector2) return new Vector2(a.x - b.x, a.y - b.y);
  if (a instanceof Color) return new Color(a.r - b.r, a.g - b.g, a.b - b.b, a.a - b.a);
  if (Array.isArray(a)) return a.map((v, i) => v - b[i]);
  if (a && typeof a === 'object' && 'x' in a) return { x: a.x - b.x, y: a.y - b.y };
  return a;
}
export function interpolate_variant(init, delta, t, d, trans, ease) {
  if (typeof init === 'number') return run_equation(trans, ease, t, init, delta, d);
  if (typeof init === 'boolean') return run_equation(trans, ease, t, 0, 1, d) >= 0.5 ? init !== !!delta : init;
  if (init instanceof Vector2) return new Vector2(run_equation(trans, ease, t, init.x, delta.x, d), run_equation(trans, ease, t, init.y, delta.y, d));
  if (init instanceof Color) {
    return new Color(run_equation(trans, ease, t, init.r, delta.r, d), run_equation(trans, ease, t, init.g, delta.g, d),
      run_equation(trans, ease, t, init.b, delta.b, d), run_equation(trans, ease, t, init.a, delta.a, d));
  }
  if (Array.isArray(init)) return init.map((v, i) => run_equation(trans, ease, t, v, delta[i], d));
  if (init && typeof init === 'object' && 'x' in init) return { x: run_equation(trans, ease, t, init.x, delta.x, d), y: run_equation(trans, ease, t, init.y, delta.y, d) };
  return init;
}
const cloneV = (v) => (v && typeof v.clone === 'function' ? v.clone() : Array.isArray(v) ? v.slice() : v);

// get_indexed / set_indexed: "position", "position:x", "modulate:a", "shader_parameter/foo", "scale".
export function getIndexed(obj, path) {
  const parts = path.split(':');
  let v = getProp(obj, parts[0]);
  for (let i = 1; i < parts.length; i++) v = v[parts[i]];
  return cloneV(v);
}
export function setIndexed(obj, path, val) {
  const parts = path.split(':');
  if (parts.length === 1) { setProp(obj, path, cloneV(val)); return; }
  const root = cloneV(getProp(obj, parts[0]));
  let o = root;
  for (let i = 1; i < parts.length - 1; i++) o = o[parts[i]];
  o[parts[parts.length - 1]] = val;
  setProp(obj, parts[0], root);
}
function getProp(obj, name) {
  if (name.startsWith('shader_parameter/')) return obj.get_shader_parameter(name.slice(17));
  if (typeof obj.get === 'function' && obj._gdGet) return obj.get(name);
  return obj[name];
}
function setProp(obj, name, v) {
  if (name.startsWith('shader_parameter/')) { obj.set_shader_parameter(name.slice(17), v); return; }
  obj[name] = v;
}

class Tweener {
  constructor() { this.tween = null; this.elapsed = 0; this.finished = false; this.delay = 0; this.finished_sig = new Signal(); }
  get finished_signal() { return this.finished_sig; }
  start() { this.elapsed = 0; this.finished = false; }
  set_delay(d) { this.delay = d; return this; }
  _finish() { this.finished = true; this.finished_sig.emit(); }
}

export class PropertyTweener extends Tweener {
  constructor(target, prop, to, dur) {
    super();
    this.target = target; this.prop = prop; this.base_final = cloneV(to); this.final = cloneV(to); this.duration = dur;
    this.trans = null; this.ease = null; this.do_continue = true; this.do_continue_delayed = false; this.relative = false;
    this.initial = null; this.delta = null; this.custom = null;
  }
  from(v) { this.initial = cloneV(v); this.do_continue = false; return this; }
  from_current() { this.do_continue = false; this.initial = getIndexed(this.target, this.prop); return this; }
  as_relative() { this.relative = true; return this; }
  set_trans(t) { this.trans = t; return this; }
  set_ease(e) { this.ease = e; return this; }
  set_custom_interpolator(fn) { this.custom = fn; return this; }
  start() {
    super.start();
    if (!alive(this.target)) { this._finish(); return; }
    if (this.do_continue) {
      if (this.delay === 0) this.initial = getIndexed(this.target, this.prop); else this.do_continue_delayed = true;
    }
    if (this.do_continue_delayed) return; // начальное значение и delta — по истечении задержки (step), как в Godot
    if (this.relative) this.final = addV(this.initial, this.base_final);
    this.delta = subV(this.final, this.initial);
  }
  step(r) {
    if (this.finished) return false;
    if (!alive(this.target)) { this._finish(); return false; }
    this.elapsed += r.d;
    if (this.elapsed < this.delay) { r.d = 0; return true; }
    if (this.do_continue_delayed && this.delay !== 0) {
      this.initial = getIndexed(this.target, this.prop);
      if (this.relative) this.final = addV(this.initial, this.base_final);
      this.delta = subV(this.final, this.initial);
      this.do_continue_delayed = false;
    }
    const time = Math.min(this.elapsed - this.delay, this.duration);
    if (time < this.duration) {
      const tr = this.trans != null ? this.trans : this.tween.default_trans;
      const ea = this.ease != null ? this.ease : this.tween.default_ease;
      let v;
      if (this.custom) {
        const k = this.custom(time / this.duration);
        v = interpolate_variant(this.initial, this.delta, k, 1, TRANS_LINEAR, EASE_IN);
      } else v = interpolate_variant(this.initial, this.delta, time, this.duration, tr, ea);
      setIndexed(this.target, this.prop, v);
      r.d = 0;
      return true;
    }
    setIndexed(this.target, this.prop, this.final);
    r.d = this.elapsed - this.delay - this.duration;
    this._finish();
    return false;
  }
}

export class MethodTweener extends Tweener {
  constructor(fn, from, to, dur) {
    super();
    this.fn = fn; this.initial = cloneV(from); this.final = cloneV(to); this.duration = dur; this.trans = null; this.ease = null;
    this.delta = subV(this.final, this.initial);
  }
  set_trans(t) { this.trans = t; return this; }
  set_ease(e) { this.ease = e; return this; }
  step(r) {
    if (this.finished) return false;
    this.elapsed += r.d;
    if (this.elapsed < this.delay) { r.d = 0; return true; }
    const time = Math.min(this.elapsed - this.delay, this.duration);
    if (time < this.duration) {
      const tr = this.trans != null ? this.trans : this.tween.default_trans;
      const ea = this.ease != null ? this.ease : this.tween.default_ease;
      this.fn(interpolate_variant(this.initial, this.delta, time, this.duration, tr, ea));
      r.d = 0;
      return true;
    }
    this.fn(cloneV(this.final));
    r.d = this.elapsed - this.delay - this.duration;
    this._finish();
    return false;
  }
}

export class CallbackTweener extends Tweener {
  constructor(fn) { super(); this.fn = fn; }
  step(r) {
    if (this.finished) return false;
    this.elapsed += r.d;
    if (this.elapsed < this.delay) { r.d = 0; return true; }
    this.fn();
    r.d = this.elapsed - this.delay;
    this._finish();
    return false;
  }
}

export class IntervalTweener extends Tweener {
  constructor(t) { super(); this.duration = t; }
  step(r) {
    if (this.finished) return false;
    this.elapsed += r.d;
    if (this.elapsed < this.duration) { r.d = 0; return true; }
    r.d = this.elapsed - this.duration;
    this._finish();
    return false;
  }
}

// Цель жива: узел не освобождён (у не-узлов — всегда).
function alive(o) { return !(o && o._freed); }

// Все живые твины: SceneTree.process_tweens.
export const Tweens = { list: [] };

export class Tween {
  constructor(bound = null) {
    this.steps = []; this.current_step = -1; this.parallel_enabled = false; this.default_parallel = false;
    this.loops = 1; this.loops_done = 0; this.speed_scale = 1; this.ignore_time_scale = false;
    this.pause_mode = TWEEN_PAUSE_BOUND; this.process_mode = TWEEN_PROCESS_IDLE;
    this.default_trans = TRANS_LINEAR; this.default_ease = EASE_IN_OUT;
    this.running = true; this.started = false; this.dead = false; this.valid = true; this.total_time = 0;
    this.bound = bound; this.is_bound = !!bound;
    this.finished = new Signal(); this.step_finished = new Signal(); this.loop_finished = new Signal();
    Tweens.list.push(this);
  }
  _append(tw) {
    tw.tween = this;
    if (this.parallel_enabled) this.current_step = Math.max(this.current_step, 0); else this.current_step++;
    this.parallel_enabled = this.default_parallel;
    while (this.steps.length < this.current_step + 1) this.steps.push([]);
    this.steps[this.current_step].push(tw);
    return tw;
  }
  tween_property(obj, prop, to, dur) { return this._append(new PropertyTweener(obj, prop, to, dur)); }
  tween_method(fn, from, to, dur) { return this._append(new MethodTweener(fn, from, to, dur)); }
  tween_callback(fn) { return this._append(new CallbackTweener(fn)); }
  tween_interval(t) { return this._append(new IntervalTweener(t)); }
  set_parallel(p = true) { this.default_parallel = this.parallel_enabled = p; return this; }
  parallel() { this.parallel_enabled = true; return this; }
  chain() { this.parallel_enabled = false; return this; }
  set_loops(n = 0) { this.loops = n; return this; }
  get_loops_left() { return this.loops <= 0 ? -1 : this.loops - this.loops_done; }
  set_speed_scale(s) { this.speed_scale = s; return this; }
  set_trans(t) { this.default_trans = t; return this; }
  set_ease(e) { this.default_ease = e; return this; }
  set_pause_mode(m) { this.pause_mode = m; return this; }
  set_process_mode(m) { this.process_mode = m; return this; }
  set_ignore_time_scale(v = true) { this.ignore_time_scale = v; return this; }
  bind_node(n) { this.bound = n; this.is_bound = true; return this; }
  kill() { this.running = false; this.dead = true; }
  stop() { this.started = false; this.running = false; }
  pause() { this.running = false; }
  play() { this.running = true; }
  is_running() { return this.running; }
  is_valid() { return this.valid && !this.dead; }
  get_total_elapsed_time() { return this.total_time; }
  _start_tweeners() {
    const s = this.steps[this.current_step];
    if (!s || !s.length) return;
    for (const t of s) t.start();
  }
  // Можно ли идти сейчас (дерево на паузе — по режиму паузы и process_mode узла).
  can_process(tree_paused) {
    if (this.is_bound && this.pause_mode === TWEEN_PAUSE_BOUND) {
      const n = this.bound;
      if (!n || n._freed) return true; // step() сам убьёт
      return n.can_process ? n.can_process() : !tree_paused;
    }
    if (this.pause_mode === TWEEN_PAUSE_PROCESS) return true;
    return !tree_paused;
  }
  custom_step(dt) {
    const r = this.running; this.running = true;
    const ok = this.step(dt);
    this.running = r && ok;
    return ok;
  }
  // false — твин закончен и удаляется.
  step(delta) {
    if (this.dead) return false;
    if (this.is_bound) {
      const n = this.bound;
      if (!n || n._freed) return false;
      if (!n.is_inside_tree()) return true;
    }
    if (!this.running) return true;
    if (!this.started) {
      if (!this.steps.length) { console.error('Tween without commands, aborting.'); return false; }
      this.current_step = 0; this.loops_done = 0; this.total_time = 0;
      this._start_tweeners();
      this.started = true;
    }
    let rem = delta * this.speed_scale;
    this.total_time += rem;
    let initial_delta = rem; let potential_infinite = false;
    while (rem > 0 && this.running) {
      let step_delta = rem;
      let active = false;
      for (const tw of this.steps[this.current_step]) {
        const r = { d: rem };
        active = tw.step(r) || active;
        step_delta = Math.min(r.d, step_delta);
      }
      rem = step_delta;
      if (!active) {
        this.step_finished.emit(this.current_step);
        this.current_step++;
        if (this.current_step === this.steps.length) {
          this.loops_done++;
          if (this.loops_done === this.loops) {
            this.running = false; this.dead = true;
            this.finished.emit();
            break;
          }
          this.loop_finished.emit(this.loops_done);
          this.current_step = 0;
          this._start_tweeners();
          if (potential_infinite && rem === initial_delta) { this.kill(); console.error('Infinite loop detected in Tween'); break; }
          potential_infinite = true; initial_delta = rem;
        } else this._start_tweeners();
      }
    }
    return true;
  }
}

// SceneTree::process_tweens(delta, physics=false); real_dt — без time_scale (ignore_time_scale).
export function process_tweens(delta, real_dt, paused) {
  const list = Tweens.list;
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    if (t.dead) continue;
    if (!t.can_process(paused)) continue;
    if (!t.step(t.ignore_time_scale ? real_dt : delta)) t.kill();
  }
  if (list.some((t) => t.dead)) Tweens.list = list.filter((t) => { if (t.dead) t.valid = false; return !t.dead; });
}
