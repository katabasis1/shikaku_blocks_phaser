// Порт scenes/game/line_flash.gd (class_name LineFlash extends ColorRect): волна света по закрытой линии (14.4).
// От блока, закрывшего линию, к обоим концам бежит светлая полоса (shaders/line_wave.gdshader), за ней — след; фронт
// замедляется к концу (как EASE_OUT QUAD), дошёл — гаснет за line_fade. Сила растёт с силой хода (combo_wave),
// «Меньше движения» — не больше reduced_wave. Твины — через Juice (hit-stop их останавливает). Узел — в Board/Fx,
// размер — вся линия; доиграл — удаляется. Свет — только в блоках линии (20.8): их прямоугольники передаёт play.
import { ColorRect } from '../../gd/control.js';
import { ShaderMaterial, preload } from '../../gd/resources.js';
import { register_script } from '../../gd/scene.js';
import { Vector2, clampf } from '../../gd/math.js';
import { GameState } from '../../autoload/game_state.js';
import { Block } from './block.js';
import { Juice } from './juice.js';

const RADIUS = 24.0, MAX_PARTS = 16;
let _shader = null;

export class LineFlash extends ColorRect {
  static _gd_class = 'ColorRect';
  static RADIUS = RADIUS; static MAX_PARTS = MAX_PARTS;
  static get SHADER() { return _shader || (_shader = preload('res://shaders/line_wave.gdshader')); }

  constructor() {
    super();
    this.strength = 0.0;  // сила волны сейчас (0 — не видна)
    this.front = 0.0;     // путь фронта от точки старта, px узла
    this.peak = 0.0;      // сила, до которой волна вспыхивает
    this._mat = null;
    this._origin = new Vector2(0, 0);
    this._reach = 1.0;
    this._tween = null;
  }

  // Запуск через delay, с: из точки origin (px узла), power — сила хода, parts — Rect2 блоков линии (px узла).
  play(delay, origin, power = 0, parts = []) {
    const c = Block.cfg();
    this._origin = Vector2.from(origin);
    const size = this.size;
    const horiz = size.x >= size.y;
    const along = horiz ? origin.x : origin.y;
    const span = horiz ? size.x : size.y;
    this._reach = Math.max(Math.max(along, span - along), 1.0);
    const m = this._mat = new ShaderMaterial();
    m.shader = LineFlash.SHADER;
    this.material = m;
    m.set_shader_parameter('rect_size', size);
    m.set_shader_parameter('radius', RADIUS);
    m.set_shader_parameter('origin', this._origin.clone());
    m.set_shader_parameter('band', c.line_wave_width * Block.CELL);
    m.set_shader_parameter('trail', c.line_trail);
    const rects = parts.slice(0, MAX_PARTS).map((r) => [r.position.x, r.position.y, r.size.x, r.size.y]);
    m.set_shader_parameter('parts', rects);
    m.set_shader_parameter('part_count', rects.length);
    this.peak = clampf(c.line_wave_strength + c.combo_wave * Math.max(power, 0), 0.0, 1.0);
    if (GameState.reduce_motion) this.peak = Math.min(this.peak, c.reduced_wave);
    this._set_strength(0.0);
    this._set_u(0.0);
    const j = Juice.of(this);
    const t = this._tween = j != null ? j.tween(this) : this.create_tween();
    if (delay > 0.0) t.tween_interval(delay);
    const peak = this.peak;
    t.tween_callback(() => this._set_strength(peak));
    t.tween_method((u) => this._set_u(u), 0.0, 1.0, Math.max(c.line_wave_time, 0.01));
    t.tween_method((v) => this._set_strength(v), peak, 0.0, Math.max(c.line_fade, 0.01));
    t.tween_callback(() => this.queue_free());
  }

  // Через сколько секунд после старта фронт дойдёт до точки p (px узла); после play.
  arrival(p) {
    const size = this.size;
    const d = size.x >= size.y ? Math.abs(p.x - this._origin.x) : Math.abs(p.y - this._origin.y);
    const k = clampf(d / this._reach, 0.0, 1.0);
    return Block.cfg().line_wave_time * (1.0 - Math.sqrt(1.0 - k));
  }

  is_playing() { return this._tween != null && this._tween.is_valid(); }
  wave_tween() { return this._tween; }

  // Доля пути u = 0…1 → путь, px: _reach · (1 − (1 − u)²).
  _set_u(u) {
    this.front = this._reach * (1.0 - (1.0 - u) * (1.0 - u));
    if (this._mat) this._mat.set_shader_parameter('front', this.front);
  }
  _set_strength(v) {
    this.strength = v;
    if (this._mat) this._mat.set_shader_parameter('strength', v);
  }
}
register_script('res://scenes/game/line_flash.gd', LineFlash);
