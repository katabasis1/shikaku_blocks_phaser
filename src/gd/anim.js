// AnimationPlayer / Animation / AnimationLibrary — только value-треки (всё, что есть в проекте), интерполяция
// NEAREST/LINEAR/CUBIC (Barry-Goldman, как Animation::_interpolate), transitions через ease(), loop none/linear/pingpong.
import { Node } from './node.js';
import { Signal } from '../core/signal.js';
import { Resource } from './resources.js';
import { getIndexed, setIndexed } from './tween.js';
import { ease } from './math.js';
import { Vector2 } from './math.js';
import { Color } from '../core/color.js';

export const LOOP_NONE = 0, LOOP_LINEAR = 1, LOOP_PINGPONG = 2;
export const INTERPOLATION_NEAREST = 0, INTERPOLATION_LINEAR = 1, INTERPOLATION_CUBIC = 2;

const lerpv = (a, b, t) => {
  if (typeof a === 'number') return a + (b - a) * t;
  if (a instanceof Vector2) return new Vector2(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
  if (a instanceof Color) return new Color(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t, a.a + (b.a - a.a) * t);
  return t < 0.5 ? a : b;
};
function cubic1(from, to, pre, post, w, to_t, pre_t, post_t) {
  const L = (a, b, t) => a + (b - a) * t;
  const t = L(0, to_t, w);
  const a1 = L(pre, from, pre_t === 0 ? 0 : (t - pre_t) / -pre_t);
  const a2 = L(from, to, to_t === 0 ? 0.5 : t / to_t);
  const a3 = L(to, post, post_t - to_t === 0 ? 1 : (t - to_t) / (post_t - to_t));
  const b1 = L(a1, a2, to_t - pre_t === 0 ? 0 : (t - pre_t) / (to_t - pre_t));
  const b2 = L(a2, a3, post_t === 0 ? 1 : t / post_t);
  return L(b1, b2, to_t === 0 ? 0.5 : t / to_t);
}
function cubicv(a, b, pre, post, w, to_t, pre_t, post_t) {
  if (typeof a === 'number') return cubic1(a, b, pre, post, w, to_t, pre_t, post_t);
  if (a instanceof Vector2) return new Vector2(cubic1(a.x, b.x, pre.x, post.x, w, to_t, pre_t, post_t), cubic1(a.y, b.y, pre.y, post.y, w, to_t, pre_t, post_t));
  if (a instanceof Color) return new Color(...['r', 'g', 'b', 'a'].map((k) => cubic1(a[k], b[k], pre[k], post[k], w, to_t, pre_t, post_t)));
  return lerpv(a, b, w);
}

export class Animation extends Resource {
  constructor() { super(); this.length = 1; this.loop_mode = LOOP_NONE; this.step = 0.1; this.tracks = []; }
  from_data(props, V) {
    for (const [k, raw] of Object.entries(props)) {
      const m = /^tracks\/(\d+)\/(.+)$/.exec(k);
      if (!m) { this[k] = V(raw); continue; }
      const i = +m[1]; const t = this.tracks[i] || (this.tracks[i] = { type: 'value', path: '', interp: 1, loop_wrap: true, enabled: true, keys: null });
      t[m[2]] = V(raw);
    }
    for (const t of this.tracks) {
      const kk = t.keys || { times: [], transitions: [], values: [], update: 0 };
      const ci = t.path.lastIndexOf(':') >= 0 ? t.path.indexOf(':') : -1;
      t.node = ci >= 0 ? t.path.slice(0, ci) : t.path; t.prop = ci >= 0 ? t.path.slice(ci + 1) : '';
      t.times = kk.times; t.trans = kk.transitions || kk.times.map(() => 1); t.values = kk.values; t.update = kk.update || 0;
    }
  }
  get_length() { return this.length; }
  track_get_key_count(i) { return this.tracks[i].times.length; }
  // Значение трека в момент time.
  _sample(t, time) {
    const T = t.times, n = T.length;
    if (!n) return undefined;
    if (n === 1 || time <= T[0]) {
      if (n > 1 && time < T[0] && this.loop_mode === LOOP_LINEAR && t.loop_wrap) return this._wrap(t, time, n - 1, 0, T[n - 1] - this.length, T[0]);
      return t.values[0];
    }
    if (time >= T[n - 1]) {
      if (this.loop_mode === LOOP_LINEAR && t.loop_wrap && T[n - 1] < this.length) return this._wrap(t, time, n - 1, 0, T[n - 1], T[0] + this.length);
      return t.values[n - 1];
    }
    let i = 0; while (i < n - 2 && T[i + 1] <= time) i++;
    return this._between(t, i, i + 1, time, T[i], T[i + 1]);
  }
  _wrap(t, time, ia, ib, ta, tb) { return this._between(t, ia, ib, time < ta ? time + this.length : time, ta, tb); }
  _between(t, ia, ib, time, ta, tb) {
    const a = t.values[ia], b = t.values[ib];
    if (t.update === 1 || t.interp === INTERPOLATION_NEAREST) return a; // UPDATE_DISCRETE
    const span = tb - ta;
    let w = span > 0 ? (time - ta) / span : 0;
    w = ease(w, t.trans[ia] === undefined ? 1 : t.trans[ia]);
    if (t.interp === INTERPOLATION_CUBIC && (typeof a === 'number' || a instanceof Vector2 || a instanceof Color)) {
      const n = t.values.length;
      const ip = ia > 0 ? ia - 1 : ia, inx = ib < n - 1 ? ib + 1 : ib;
      const pre_t = t.times[ip] - ta, post_t = t.times[inx] - ta;
      return cubicv(a, b, t.values[ip], t.values[inx], w, span, pre_t, post_t);
    }
    return lerpv(a, b, w);
  }
}
export class AnimationLibrary extends Resource {
  constructor() { super(); this.anims = new Map(); }
  from_data(props, V) { const d = V(props._data || {}); for (const [k, a] of Object.entries(d)) this.anims.set(k, a); }
  get_animation(n) { return this.anims.get(n) || null; }
  has_animation(n) { return this.anims.has(n); }
  get_animation_list() { return [...this.anims.keys()]; }
}

export class AnimationPlayer extends Node {
  static _gd_class = 'AnimationPlayer';
  constructor() {
    super();
    this.libs = new Map(); this.root_node = '..'; this.autoplay = ''; this.speed_scale = 1; this.playback_default_blend_time = 0;
    this._cur = ''; this._anim = null; this._pos = 0; this._playing = false; this._speed = 1;
    this.animation_finished = new Signal(); this.animation_started = new Signal(); this.animation_changed = new Signal(); this.current_animation_changed = new Signal();
  }
  add_animation_library(name, lib) { this.libs.set(name, lib); }
  get_animation_library(name) { return this.libs.get(name) || null; }
  _find(name) {
    const i = name.indexOf('/');
    const lib = i >= 0 ? this.libs.get(name.slice(0, i)) : this.libs.get('');
    return lib ? lib.get_animation(i >= 0 ? name.slice(i + 1) : name) : null;
  }
  has_animation(name) { return !!this._find(name); }
  get_animation(name) { return this._find(name); }
  get_animation_list() { const out = []; for (const [ln, l] of this.libs) for (const a of l.get_animation_list()) out.push(ln ? ln + '/' + a : a); return out; }
  get current_animation() { return this._playing ? this._cur : ''; }
  set current_animation(n) { if (!n) this.stop(); else this.play(n); }
  get assigned_animation() { return this._cur; }
  get current_animation_position() { return this._pos; }
  get current_animation_length() { return this._anim ? this._anim.length : 0; }
  is_playing() { return this._playing; }
  _ready_internal() {}
  play(name = '', _blend = -1, custom_speed = 1, from_end = false) {
    if (!name) name = this._cur;
    const a = this._find(name);
    if (!a) { console.error('AnimationPlayer: no animation ' + name); return; }
    const same = name === this._cur && this._anim === a;
    this._speed = custom_speed;
    if (!same || !this._playing) {
      if (!same || this._pos >= a.length || this._pos <= 0 || !this._paused) this._pos = from_end ? a.length : 0;
    }
    this._cur = name; this._anim = a; this._playing = true; this._paused = false;
    this._apply();
    this.animation_started.emit(name);
  }
  play_backwards(name = '', blend = -1) { this.play(name, blend, -1, true); }
  pause() { this._playing = false; this._paused = true; }
  stop(keep_state = false) { this._playing = false; this._paused = false; if (!keep_state) this._pos = 0; }
  seek(t, update = false) { this._pos = t; if (update && this._anim) this._apply(); }
  advance(d) { this._step(d); }
  _apply() {
    const a = this._anim; if (!a) return;
    const root = this.get_node_or_null(this.root_node);
    if (!root) return;
    for (const t of a.tracks) {
      if (!t.enabled || t.type !== 'value') continue;
      const n = root.get_node_or_null(t.node); if (!n) continue;
      const v = a._sample(t, this._pos);
      if (v !== undefined) setIndexed(n, t.prop, v);
    }
  }
  _step(delta) {
    const a = this._anim; if (!a || !this._playing) return;
    const sp = this.speed_scale * this._speed;
    this._pos += delta * sp;
    let done = false;
    if (a.loop_mode === LOOP_LINEAR) { if (a.length > 0) this._pos = ((this._pos % a.length) + a.length) % a.length; }
    else if (a.loop_mode === LOOP_PINGPONG) {
      if (this._pos > a.length) { this._pos = 2 * a.length - this._pos; this._speed = -this._speed; }
      else if (this._pos < 0) { this._pos = -this._pos; this._speed = -this._speed; }
    } else if (this._pos >= a.length) { this._pos = a.length; done = sp > 0; }
    else if (this._pos <= 0 && sp < 0) { this._pos = 0; done = true; }
    this._apply();
    if (done) { this._playing = false; this.animation_finished.emit(this._cur); }
  }
  _process_internal(delta) { this._step(delta); }
  _enter_tree_internal() {
    if (this.autoplay && !this._autoplayed) { this._autoplayed = true; const n = this.autoplay; queueMicrotask(() => { if (!this._playing && this._inside) this.play(n); }); }
  }
}
void getIndexed;
