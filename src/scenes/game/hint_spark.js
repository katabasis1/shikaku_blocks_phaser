// Порт scenes/game/hint_spark.gd (class_name HintSpark extends Node2D): искра подсказки (14.6g; 12.10 — летит
// вместе с блоком). Светящаяся точка-звезда со следом летит из from в to (глобальные координаты) за time, с
// (TRANS_SINE, EASE_IN_OUT); arc — дуга (квадратичная Безье, вершина выше середины пути на arc его длины), 0 — по
// прямой. HintController._place пускает её по прямой из середины блока в середину места за hint_float_time — тем
// же ходом, что и блок: ядро всё время под блоком, виден золотой след. Долетела — вспышка искр Juice (SPARKS) в
// точке места, узел удаляется. alive() — ход ещё в силе; отменили ход или сменился уровень — искра тает без вспышки.
// Твин обычный, не Juice: hit-stop его не держит. Рисует себя сама (_draw), в FxLayer: над полем и лотком, под
// летящим блоком. Качество (14.7): точек следа — TRAIL × Quality.particles(), не меньше TRAIL_MIN.
// Отличие от GDScript: alive — функция или null (вместо Callable(); пустой — всегда в силе).
import { Node2D } from '../../gd/node.js';
import { CanvasItemMaterial } from '../../gd/resources.js';
import { register_script } from '../../gd/scene.js';
import { Vector2, Rect2, gdRound } from '../../gd/math.js';
import { TRANS_SINE, EASE_IN_OUT } from '../../gd/tween.js';
import { Color } from '../../core/color.js';
import { Quality } from '../../autoload/quality.js';
import { Board } from './board.js';
import { Juice } from './juice.js';

const GROUP = 'hint_spark';
const COLOR = new Color(1.0, 0.9, 0.5);
const CORE = new Color(1.0, 0.99, 0.92);
const CORE_R = 7.0, GLOW_R = 24.0, STAR_SIZE = 30.0, STAR_SPIN = 7.0;
const TRAIL = 12, TRAIL_MIN = 3, TRAIL_R = 6.0, FADE_TIME = 0.12;
const BURST_COLOR = new Color(1.0, 0.92, 0.55); // как искры линии (Juice.LINE_SPARK)
const BLEND_MODE_ADD = 1;
const with_a = (c, a) => new Color(c.r, c.g, c.b, a);

export class HintSpark extends Node2D {
  static _gd_class = 'Node2D';
  static GROUP = GROUP; static COLOR = COLOR; static CORE = CORE; static CORE_R = CORE_R; static GLOW_R = GLOW_R;
  static STAR_SIZE = STAR_SIZE; static STAR_SPIN = STAR_SPIN; static TRAIL = TRAIL; static TRAIL_MIN = TRAIL_MIN;
  static TRAIL_R = TRAIL_R; static FADE_TIME = FADE_TIME; static BURST_COLOR = BURST_COLOR;

  constructor() {
    super();
    this._p0 = new Vector2(0, 0); this._p1 = new Vector2(0, 0); this._p2 = new Vector2(0, 0);
    this._u = 0.0;
    this._age = 0.0;
    this._trail = [];
    this._trail_len = TRAIL;
    this._alive = null;
    this._juice = null;
    this._tween = null;
    this._fading = false;
  }

  // Запускает искру в слое layer (FxLayer): из from в to за time, с; arc — высота дуги, доля пути; juice — для
  // вспышки в конце (null — без неё); alive — () => bool, пока ход в силе (null — всегда в силе).
  static fly(layer, from, to, time, arc, juice, alive = null) {
    const s = new HintSpark();
    layer.add_child(s);
    s.setup(from, to, time, arc, juice, alive);
    return s;
  }

  setup(from, to, time, arc, juice, alive = null) {
    this.add_to_group(GROUP);
    this.z_index = Board.FLOAT_Z - 1; // над полем и лотком (FxLayer выше них), под летящим блоком (FLOAT_Z)
    const mat = new CanvasItemMaterial();
    mat.blend_mode = BLEND_MODE_ADD; // свет, а не краска: на фиолетовом — тёплое свечение
    this.material = mat;
    this._juice = juice;
    this._alive = alive;
    this._trail_len = Math.max(TRAIL_MIN, gdRound(TRAIL * Quality.particles()));
    this._p0 = from.clone();
    this._p2 = to.clone();
    // Вершина квадратичной Безье в середине хода — (p0 + 2·p1 + p2) / 4: контрольная точка вдвое выше вершины.
    this._p1 = from.add(to).mul(0.5).add(new Vector2(0, -2.0 * arc * from.distance_to(to)));
    this._trail = [from.clone()];
    const t = this._tween = this.create_tween();
    t.tween_method((u) => this._step(u), 0.0, 1.0, Math.max(time, 0.01)).set_trans(TRANS_SINE).set_ease(EASE_IN_OUT);
    t.tween_callback(() => this._arrive());
    this.queue_redraw();
  }

  // Точка дуги при ходе u (0…1), глобальные координаты.
  point_at(u) {
    const v = 1.0 - u;
    return this._p0.mul(v * v).add(this._p1.mul(2.0 * u * v)).add(this._p2.mul(u * u));
  }

  progress() { return this._u; }            // ход полёта 0…1 (selftest)
  head() { return this.point_at(this._u); } // где сейчас ядро (selftest)
  target() { return this._p2; }             // куда летит (selftest)
  trail_length() { return this._trail_len; } // наибольшая длина следа, точек (selftest)
  is_fading() { return this._fading; }

  _is_alive() { return this._alive == null || !!this._alive(); }

  _step(u) {
    if (this._fading) return;
    if (!this._is_alive()) {
      this._fade_out();
      return;
    }
    this._u = u;
    this._trail.unshift(this.point_at(u));
    if (this._trail.length > this._trail_len) this._trail.length = this._trail_len;
    this.queue_redraw();
  }

  _arrive() {
    if (this._fading) return;
    if (!this._is_alive()) {
      this._fade_out();
      return;
    }
    if (this._juice != null && this._juice.is_inside_tree() && !this._juice.is_queued_for_deletion()) {
      this._juice.burst(Juice.SPARKS, this._p2, BURST_COLOR);
    }
    this.queue_free();
  }

  // Ход отменили посреди полёта: искра тает на месте, без вспышки.
  _fade_out() {
    this._fading = true;
    if (this._tween && this._tween.is_valid()) this._tween.kill();
    const t = this._tween = this.create_tween();
    t.tween_property(this, 'modulate:a', 0.0, FADE_TIME);
    t.tween_callback(() => this.queue_free());
  }

  _process(delta) {
    this._age += delta;
    this.queue_redraw();
  }

  _draw() {
    if (this._trail.length === 0) return;
    const inv = this.get_global_transform().affine_inverse();
    // След: от хвоста к голове — мельче и прозрачнее к хвосту.
    const n = this._trail.length;
    for (let k = n - 1; k > 0; k--) {
      const f = 1.0 - k / this._trail_len;
      this.draw_circle(inv.xform(this._trail[k]), TRAIL_R * (0.35 + 0.65 * f), with_a(COLOR, 0.5 * f * f));
    }
    const p = inv.xform(this._trail[0]);
    this.draw_circle(p, GLOW_R, with_a(COLOR, 0.16));
    this.draw_circle(p, GLOW_R * 0.55, with_a(COLOR, 0.3));
    this.draw_circle(p, CORE_R, CORE);
    const tex = Juice.STAR_TEXTURE;
    if (tex != null) {
      this.draw_set_transform(p, this._age * STAR_SPIN, new Vector2(1, 1));
      this.draw_texture_rect(tex, new Rect2(-STAR_SIZE * 0.5, -STAR_SIZE * 0.5, STAR_SIZE, STAR_SIZE), false, CORE);
      this.draw_set_transform(new Vector2(0, 0), 0.0, new Vector2(1, 1));
    }
  }
}

register_script('res://scenes/game/hint_spark.gd', HintSpark);
