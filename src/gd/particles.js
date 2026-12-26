// CPUParticles2D Godot 4 (scene/2d/cpu_particles_2d.cpp) — то подмножество, что нужно проекту (Juice, WinPanel):
// amount, lifetime, one_shot, explosiveness, speed_scale, emitting, restart(); local_coords; direction + spread;
// initial_velocity, gravity, damping, angle, angular_velocity, scale_amount (min/max); color, color_ramp, texture;
// формы испускания POINT, SPHERE, SPHERE_SURFACE, RECTANGLE, POINTS, DIRECTED_POINTS. Сигнал finished.
// Порядок шага как в Godot: скорость += сила·dt; затухание (длина скорости − damping·dt, не ниже 0); угол = angle +
// возраст·angular_velocity; позиция += скорость·dt. Рисуется в порядке индексов (DRAW_ORDER_INDEX): текстура по центру
// частицы, размер текстуры × scale; без текстуры — квадрат 1×1. local_coords = false — частицы живут в глобальных
// координатах (место испускания — global_transform на миг рождения) и не ездят за узлом.
// Не перенесено (в проекте не используется): кривые параметров, hue/radial/tangential/orbit, fixed_fps,
// lifetime_randomness, preprocess, анимация кадров, draw_order LIFETIME.
import { Node2D } from './node.js';
import { Vector2, Rect2, Transform2D } from './math.js';
import { Color } from '../core/color.js';
import { Signal } from '../core/signal.js';
import { register_node_type } from './scene.js';

const D2R = Math.PI / 180;

export class CPUParticles2D extends Node2D {
  static EMISSION_SHAPE_POINT = 0;
  static EMISSION_SHAPE_SPHERE = 1;
  static EMISSION_SHAPE_SPHERE_SURFACE = 2;
  static EMISSION_SHAPE_RECTANGLE = 3;
  static EMISSION_SHAPE_POINTS = 4;
  static EMISSION_SHAPE_DIRECTED_POINTS = 5;

  constructor() {
    super();
    this._amount = 8;
    this.lifetime = 1.0;
    this.one_shot = false;
    this.explosiveness = 0.0;
    this.speed_scale = 1.0;
    this.local_coords = false;
    this.direction = new Vector2(1, 0);
    this.spread = 45.0;
    this.gravity = new Vector2(0, 980);
    this.initial_velocity_min = 0.0; this.initial_velocity_max = 0.0;
    this.damping_min = 0.0; this.damping_max = 0.0;
    this.angle_min = 0.0; this.angle_max = 0.0;
    this.angular_velocity_min = 0.0; this.angular_velocity_max = 0.0;
    this.scale_amount_min = 1.0; this.scale_amount_max = 1.0;
    this.color = new Color(1, 1, 1, 1);
    this.color_ramp = null;
    this.texture = null;
    this.emission_shape = 0;
    this.emission_sphere_radius = 1.0;
    this.emission_rect_extents = new Vector2(1, 1);
    this.emission_points = [];
    this.emission_normals = [];
    this.finished = new Signal();
    this._emitting = true;
    this._time = 0.0;      // время цикла испускания, с
    this._cycle = 0;
    this._parts = [];
    this._alive = 0;
    this._finished_sent = false;
    this._ran = false;
    this._skip_zero = false;
    this._resize();
  }

  get amount() { return this._amount; }
  set amount(v) { this._amount = Math.max(1, v | 0); this._resize(); }
  get emitting() { return this._emitting; }
  set emitting(v) {
    v = !!v;
    if (v === this._emitting) return;
    this._emitting = v;
    if (v) {
      this._finished_sent = false;
      if (this.one_shot && this._time >= this.lifetime) { this._time = 0; this._cycle = 0; }
    }
  }
  is_emitting() { return this._emitting; }

  // Все частицы гаснут, цикл — с начала, испускание включено (Godot 4: restart() ставит emitting = true).
  restart() {
    for (const p of this._parts) p.active = false;
    this._ran = false;
    this._alive = 0;
    this._time = 0.0;
    this._cycle = 0;
    this._emitting = false;
    this.emitting = true;
    // Как set_emitting в Godot 4 («first update before rendering»): частицы начала цикла — сразу, без кадра задержки.
    this._spawn_start();
    this.queue_redraw();
  }

  _spawn_start() {
    for (let i = 0; i < this._parts.length; i++) if (this._emit_time(i) === 0) this._spawn(this._parts[i], 0);
    this._skip_zero = true;
  }

  // Сколько частиц сейчас живо (для тестов; в Godot такого нет).
  active_count() { return this._alive; }
  particles() { return this._parts.filter((p) => p.active); }

  _resize() {
    const n = this._amount;
    while (this._parts.length < n) this._parts.push({ active: false });
    if (this._parts.length > n) this._parts.length = n;
    this._alive = this._parts.reduce((s, p) => s + (p.active ? 1 : 0), 0);
  }

  _emit_time(i) { return (i / this._amount) * this.lifetime * (1.0 - this.explosiveness); }

  _spawn(p, age) {
    const r = Math.random;
    const a = this.direction.angle() + (r() * 2 - 1) * this.spread * D2R;
    const sp = this.initial_velocity_min + (this.initial_velocity_max - this.initial_velocity_min) * r();
    let vel = new Vector2(Math.cos(a) * sp, Math.sin(a) * sp);
    let pos = new Vector2();
    switch (this.emission_shape) {
      case 1: { const t = Math.PI * 2 * r(), rad = this.emission_sphere_radius * Math.sqrt(r()); pos = new Vector2(Math.cos(t) * rad, Math.sin(t) * rad); break; }
      case 2: { const t = Math.PI * 2 * r(); pos = new Vector2(Math.cos(t), Math.sin(t)).mul(this.emission_sphere_radius); break; }
      case 3: pos = new Vector2((r() * 2 - 1) * this.emission_rect_extents.x, (r() * 2 - 1) * this.emission_rect_extents.y); break;
      case 4: case 5: {
        const pts = this.emission_points, pc = pts.length;
        if (pc === 0) break;
        const k = Math.floor(r() * pc) % pc;
        pos = Vector2.from(pts[k]);
        if (this.emission_shape === 5 && this.emission_normals.length === pc) {
          const nrm = Vector2.from(this.emission_normals[k]), o = nrm.orthogonal();
          vel = new Vector2(nrm.x * vel.x + o.x * vel.y, nrm.y * vel.x + o.y * vel.y);
        }
        break;
      }
      default: break;
    }
    if (!this.local_coords) {
      const xf = this.get_global_transform();
      pos = xf.xform(pos);
      vel = xf.basis_xform(vel);
    }
    if (p.active) this._alive--;
    p.active = true;
    p.age = 0;
    p.pos = pos; p.vel = vel;
    p.damp = this.damping_min + (this.damping_max - this.damping_min) * r();
    p.angle = this.angle_min + (this.angle_max - this.angle_min) * r();
    p.angvel = this.angular_velocity_min + (this.angular_velocity_max - this.angular_velocity_min) * r();
    p.scale = this.scale_amount_min + (this.scale_amount_max - this.scale_amount_min) * r();
    this._alive++;
    this._ran = true;
    if (age > 0) this._step(p, age);
  }

  _step(p, dt) {
    p.age += dt;
    if (p.age >= this.lifetime) { p.active = false; this._alive--; return; }
    p.vel = p.vel.add(this.gravity.mul(dt));
    if (p.damp > 0) {
      let v = p.vel.length() - p.damp * dt;
      p.vel = v <= 0 ? new Vector2() : p.vel.normalized().mul(v);
    }
    p.pos = p.pos.add(p.vel.mul(dt));
  }

  _process_internal(delta) {
    if (!this._emitting && this._alive === 0) {
      // finished — когда испускание кончилось и последняя частица погасла (только если что-то было выпущено).
      if (this._ran && !this._finished_sent) { this._finished_sent = true; this._ran = false; this.finished.emit(); }
      return;
    }
    const dt = delta * this.speed_scale;
    if (dt <= 0) return;
    for (const p of this._parts) if (p.active) this._step(p, dt);
    // Испускание: частица i рождается в миг _emit_time(i) цикла (explosiveness 1 — все в начале), полуинтервал [t0, t1).
    let t0 = this._time, rest = dt;
    while (rest > 1e-12 && this._emitting) {
      const span = Math.min(rest, this.lifetime - t0);
      const t1 = t0 + span;
      for (let i = 0; i < this._parts.length; i++) {
        const et = this._emit_time(i);
        if (et >= t0 && et < t1 && !(this._skip_zero && et === 0)) this._spawn(this._parts[i], t1 - et);
      }
      this._skip_zero = false;
      rest -= span;
      t0 = t1;
      if (t0 >= this.lifetime - 1e-9) {
        if (this.one_shot) { this._emitting = false; t0 = this.lifetime; }
        else { t0 = 0; this._cycle++; }
      }
    }
    this._time = t0;
    this.queue_redraw();
  }

  _draw() {
    if (this._alive === 0) return;
    const inv = this.local_coords ? null : this.get_global_transform().affine_inverse();
    const tex = this.texture;
    const tw = tex ? tex.get_width() : 1, th = tex ? tex.get_height() : 1;
    const rect = new Rect2(-tw * 0.5, -th * 0.5, tw, th);
    for (const p of this._parts) {
      if (!p.active) continue;
      let col = this.color;
      if (this.color_ramp) col = col.mul(this.color_ramp.sample(p.age / this.lifetime));
      const rot = (p.angle + p.age * p.angvel) * D2R;
      let m = Transform2D.compose(p.pos.x, p.pos.y, rot, p.scale, p.scale);
      if (inv) m = inv.mul(m);
      this.draw_set_transform_matrix(m);
      if (tex) this.draw_texture_rect(tex, rect, false, col);
      else this.draw_rect(rect, col);
    }
    this.draw_set_transform_matrix(null);
  }
}
register_node_type('CPUParticles2D', CPUParticles2D);
