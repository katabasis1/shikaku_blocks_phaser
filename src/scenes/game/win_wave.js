// Порт scenes/game/win_wave.gd (class_name WinWave extends ColorRect): волна света по полю на победе (14.5).
// От последнего блока расходится кольцо света (shaders/win_wave.gdshader; с 20.8 — только в блоках): фронт доходит
// до дальнего угла поля за win_wave_time, замедляясь к концу (как EASE_OUT QUAD), за ним — след; дошёл — гаснет за
// win_fade. «Меньше движения» — сила не больше reduced_wave. Твины — через Juice. Узел — в Board/Fx, размер — всё поле.
import { ColorRect } from '../../gd/control.js';
import { ShaderMaterial, preload } from '../../gd/resources.js';
import { register_script } from '../../gd/scene.js';
import { Vector2, clampf } from '../../gd/math.js';
import { GameState } from '../../autoload/game_state.js';
import { Block } from './block.js';
import { Juice } from './juice.js';

const RADIUS = 24.0, MAX_CELLS = 81;
let _shader = null;

export class WinWave extends ColorRect {
  static _gd_class = 'ColorRect';
  static RADIUS = RADIUS; static MAX_CELLS = MAX_CELLS;
  static get SHADER() { return _shader || (_shader = preload('res://shaders/win_wave.gdshader')); }

  constructor() {
    super();
    this.strength = 0.0;
    this.front = 0.0;
    this.peak = 0.0;
    this._mat = null;
    this._origin = new Vector2(0, 0);
    this._reach = 1.0;
    this._tween = null;
  }

  // Запуск через delay, с: кольцо из origin (px узла). blocks — Rect2i {x,y,w,h} блоков поля в клетках (свет только
  // в них), grid — размер поля в клетках {x,y}; пусто — всё поле.
  play(delay, origin, blocks = [], grid = { x: 0, y: 0 }) {
    const c = Block.cfg();
    this._origin = Vector2.from(origin);
    const size = this.size;
    this._reach = 1.0;
    for (const corner of [new Vector2(0, 0), new Vector2(size.x, 0), new Vector2(0, size.y), size]) {
      this._reach = Math.max(this._reach, this._origin.distance_to(corner));
    }
    const m = this._mat = new ShaderMaterial();
    m.shader = WinWave.SHADER;
    this.material = m;
    m.set_shader_parameter('rect_size', size);
    m.set_shader_parameter('radius', RADIUS);
    m.set_shader_parameter('origin', this._origin.clone());
    m.set_shader_parameter('band', c.win_wave_width * Block.CELL);
    m.set_shader_parameter('trail', c.win_trail);
    this._set_cells(blocks, grid);
    this.peak = clampf(c.win_wave_strength, 0.0, 1.0);
    if (GameState.reduce_motion) this.peak = Math.min(this.peak, c.reduced_wave);
    this._set_strength(0.0);
    this._set_u(0.0);
    const j = Juice.of(this);
    const t = this._tween = j != null ? j.tween(this) : this.create_tween();
    if (delay > 0.0) t.tween_interval(delay);
    const peak = this.peak;
    t.tween_callback(() => this._set_strength(peak));
    t.tween_method((u) => this._set_u(u), 0.0, 1.0, Math.max(c.win_wave_time, 0.01));
    t.tween_method((v) => this._set_strength(v), peak, 0.0, Math.max(c.win_fade, 0.01));
    t.tween_callback(() => this.queue_free());
  }

  arrival(p) {
    const k = clampf(this._origin.distance_to(p) / this._reach, 0.0, 1.0);
    return Block.cfg().win_wave_time * (1.0 - Math.sqrt(1.0 - k));
  }

  reach() { return this._reach; }
  is_playing() { return this._tween != null && this._tween.is_valid(); }
  wave_tween() { return this._tween; }

  // Униформы cells / grid / cell: у каждой клетки поля — прямоугольник её блока (x, y, w, h в клетках). Поле больше
  // MAX_CELLS клеток или блоков нет — grid = 0: шейдер светит по всему полю.
  _set_cells(blocks, grid) {
    const cells = [];
    for (let i = 0; i < MAX_CELLS; i++) cells.push([0, 0, 0, 0]);
    let g = { x: grid.x, y: grid.y };
    const n = g.x * g.y;
    if (blocks.length === 0 || n <= 0 || n > MAX_CELLS) g = { x: 0, y: 0 };
    else {
      for (const r of blocks) {
        for (let y = Math.max(r.y, 0); y < Math.min(r.y + r.h, g.y); y++) {
          for (let x = Math.max(r.x, 0); x < Math.min(r.x + r.w, g.x); x++) cells[y * g.x + x] = [r.x, r.y, r.w, r.h];
        }
      }
    }
    this._mat.set_shader_parameter('cells', cells);
    this._mat.set_shader_parameter('grid', new Vector2(g.x, g.y));
    this._mat.set_shader_parameter('cell', Block.CELL);
  }

  _set_u(u) {
    this.front = this._reach * (1.0 - (1.0 - u) * (1.0 - u));
    if (this._mat) this._mat.set_shader_parameter('front', this.front);
  }
  _set_strength(v) {
    this.strength = v;
    if (this._mat) this._mat.set_shader_parameter('strength', v);
  }
}
register_script('res://scenes/game/win_wave.gd', WinWave);
