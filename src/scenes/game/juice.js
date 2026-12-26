// Порт scenes/game/juice.gd (class_name Juice, extends Node): импакт игры (этап 14; PLAN 4.4–4.5, docs/STYLE.md, разд. 12).
// Игра сообщает о событиях — event('placed' | 'line' | 'win', точка), — а Juice отвечает тряской, hit-stop и вспышкой
// частиц. Все числа — theme/juice.tres (JuiceConfig, здесь JUICE).
// Тряска — смещение Content (поле, HUD, лоток). «Травма» 0…1: смещение = shake_max · травма², спадает линейно
// (shake_decay в секунду). Удары подряд берут большую травму, а не сумму.
// Hit-stop — короткая пауза твинов эффектов (созданных через tween()) и частиц пула; логика, ввод, таймеры и твины игры
// идут как шли. Подряд — не дольше hitstop_max. Время — Time.get_ticks_usec (настоящее, как в Godot).
// Частицы — CPUParticles2D (gd/particles.js) из пула на FxLayer: не больше pool_size узлов и particles_max частиц
// сразу; вспышка, которой не хватает места, урезается, а совсем без места — пропускается.
// «Меньше движения»: тряски нет, частиц — доля reduced_particles. Качество (14.7): доля Quality.particles().
// landed() — удар блока о поле (пыль из-под краёв), lines() — закрытые линии (тряска/hit-stop по силе, искры).
// Отличия от GDScript: counts — обычный объект ({placed: 2}); _ends/_amounts — Map по узлу.
import { Node, SceneTree, is_instance_valid } from '../../gd/node.js';
import { preload, Image, ImageTexture, Gradient } from '../../gd/resources.js';
import { register_script } from '../../gd/scene.js';
import { Vector2, clampf, lerpf, TAU } from '../../gd/math.js';
import { CPUParticles2D } from '../../gd/particles.js';
import { Signal } from '../../core/signal.js';
import { Color } from '../../core/color.js';
import { Time } from '../../core/env.js';
import { GameState } from '../../autoload/game_state.js';
import { Quality } from '../../autoload/quality.js';
import { JUICE } from '../../scripts/juice_config.js';

const DUST = 'dust';
const SPARKS = 'sparks';
const STARS = 'stars';
let _star_tex = null;
// Размер точки-частицы (мягкий круг), px; масштаб частицы — доля от него.
const DOT_SIZE = 16;
const CONFIG_PATH = 'res://theme/juice.tres';
// Группа узла Juice: блоки и поле находят его через Juice.of(узел).
const GROUP = 'juice';
// Шаг точек пыли по краю блока, px экрана.
const DUST_STEP = 10.0;
// Искры линии: при силе хода 0 и при наибольшей (combo_max) — теплее.
const LINE_SPARK = new Color(1.0, 0.92, 0.55);
const LINE_SPARK_HOT = new Color(1.0, 0.72, 0.38);
const WIN_STAR = new Color(1.0, 0.89, 0.36);

export class Juice extends Node {
  static _gd_class = 'Node';
  static DUST = DUST; static SPARKS = SPARKS; static STARS = STARS;
  static DOT_SIZE = DOT_SIZE; static CONFIG_PATH = CONFIG_PATH; static GROUP = GROUP; static DUST_STEP = DUST_STEP;
  static LINE_SPARK = LINE_SPARK; static LINE_SPARK_HOT = LINE_SPARK_HOT;
  static get STAR_TEXTURE() { return _star_tex || (_star_tex = preload('res://assets/icons/star.png')); }

  constructor() {
    super();
    this.fired = new Signal();
    // Числа эффектов (theme/juice.tres). Тот же объект — у Block.cfg().
    this.config = Juice.shared_config();
    this.trauma = 0.0;       // текущая «травма» тряски, 0…1
    this.counts = {};        // сколько раз пришло каждое событие (для тестов)
    this.last_power = -1;    // сила последнего хода с линией (lines)
    this._target = null;
    this._layer = null;
    this._base = new Vector2();
    this._shake_t = 0.0;
    this._phase = new Vector2();
    this._stop_until = 0;
    this._stop_started = 0;
    this._tweens = [];
    this._stopped = [];
    this._pool = [];
    this._ends = new Map();     // CPUParticles2D -> конец вспышки, мкс
    this._amounts = new Map();  // CPUParticles2D -> частиц во вспышке
    this._dot = null;
    this._ramp = null;
  }

  _ready() {
    this.add_to_group(GROUP);
    GameState.settings_changed.connect(() => this._on_settings_changed(), this);
  }

  // Числа эффектов (theme/juice.tres; один и тот же объект).
  static shared_config() { return JUICE; }

  // Узел Juice сцены, где живёт node (null — вне игры).
  static of(node) {
    if (node == null || !node.is_inside_tree()) return null;
    const j = SceneTree.get_first_node_in_group(GROUP);
    return j instanceof Juice ? j : null;
  }

  // target — что трясти (Content игры), layer — куда класть частицы (FxLayer).
  setup(target, layer) {
    this._target = target;
    this._layer = layer;
    this._base = target.position.clone();
  }

  target() { return this._target; }

  _count(what) { this.counts[what] = (this.counts[what] | 0) + 1; }

  // Событие игры в точке at (глобальные координаты): «блок поставлен», «линия», «победа».
  event(what, at = Vector2.ZERO) {
    const c = this.config;
    switch (what) {
      case 'placed': this.add_trauma(c.trauma_place); this.hit_stop(c.hitstop_place); this.burst(DUST, at); break;
      case 'line': this.add_trauma(c.trauma_line); this.hit_stop(c.hitstop_line); this.burst(SPARKS, at, LINE_SPARK); break;
      case 'win': this.add_trauma(c.trauma_win); this.hit_stop(c.hitstop_win); this.burst(STARS, at, WIN_STAR); break;
      default:
        console.warn(`Juice: неизвестное событие ${what}`);
        return;
    }
    this._count(what);
    this.fired.emit(what);
  }

  // Блок лёг на поле: тряска и пыль из-под краёв rect (глобальные координаты), разлёт наружу; cells — размер блока
  // в клетках (частиц dust_amount + dust_per_cell · (w + h)), color — цвет площади (пыль — его светлый оттенок).
  landed(rect, cells, color) {
    const c = this.config;
    this.add_trauma(c.trauma_place);
    this.hit_stop(c.hitstop_place);
    const amount = c.dust_amount + c.dust_per_cell * (cells.x + cells.y);
    const p = this.burst(DUST, rect.get_center(), color.lerp(Color.WHITE, 0.65), amount);
    if (p != null) this._edge_points(p, rect.size.mul(0.5));
    this._count('placed');
    this.fired.emit('placed');
  }

  // Линии закрыты: тряска и hit-stop по силе хода power (+combo_trauma и +combo_hitstop на единицу), искры вдоль
  // каждой линии — rects (глобальные), lengths — длины в клетках: (sparks_amount + line_sparks_per_cell · длина) ·
  // (1 + combo_sparks · сила); с силой искры теплее.
  lines(rects, lengths, power) {
    const c = this.config;
    const p = Math.max(power | 0, 0);
    this.last_power = p;
    this.add_trauma(c.trauma_line + c.combo_trauma * p);
    this.hit_stop(c.hitstop_line + c.combo_hitstop * p);
    const color = LINE_SPARK.lerp(LINE_SPARK_HOT, clampf(p / Math.max(c.combo_max, 1.0), 0.0, 1.0));
    for (let k = 0; k < rects.length; k++) {
      const n = k < lengths.length ? lengths[k] : 0;
      const amount = Math.round((c.sparks_amount + c.line_sparks_per_cell * n) * (1.0 + c.combo_sparks * p));
      this.burst(SPARKS, rects[k].get_center(), color, amount, rects[k].size.mul(0.5));
    }
    this._count('line');
    this.fired.emit('line');
  }

  // Точки пыли по периметру ±half с нормалями наружу: частица летит от края, а не из середины.
  _edge_points(p, half) {
    const pts = [], normals = [];
    const nx = Math.max(2, Math.ceil(half.x * 2.0 / DUST_STEP));
    const ny = Math.max(2, Math.ceil(half.y * 2.0 / DUST_STEP));
    for (let k = 0; k <= nx; k++) {
      const x = lerpf(-half.x, half.x, k / nx);
      pts.push(new Vector2(x, -half.y)); normals.push(new Vector2(x / half.x * 0.3, -1.0).normalized());
      pts.push(new Vector2(x, half.y)); normals.push(new Vector2(x / half.x * 0.3, 1.0).normalized());
    }
    for (let k = 1; k < ny; k++) {
      const y = lerpf(-half.y, half.y, k / ny);
      pts.push(new Vector2(-half.x, y)); normals.push(new Vector2(-1.0, y / half.y * 0.3).normalized());
      pts.push(new Vector2(half.x, y)); normals.push(new Vector2(1.0, y / half.y * 0.3).normalized());
    }
    p.emission_shape = CPUParticles2D.EMISSION_SHAPE_DIRECTED_POINTS;
    p.emission_points = pts;
    p.emission_normals = normals;
    p.direction = Vector2.RIGHT; // вдоль нормали точки
    p.spread = 25.0;
    p.restart();
    p.emitting = true;
  }

  // Всё к покою: Content на место, hit-stop снят, частицы погашены.
  reset() {
    this._stop_shake();
    if (this._stop_until > 0) this._resume();
    for (const p of this._pool) {
      p.emitting = false;
      this._ends.set(p, 0);
    }
  }

  // --- Тряска
  add_trauma(amount) {
    if (amount <= 0.0 || this._target == null || GameState.reduce_motion) return;
    if (this.trauma <= 0.0) {
      this._base = this._target.position.clone();
      this._shake_t = 0.0;
      this._phase = new Vector2(Math.random() * TAU, Math.random() * TAU);
    }
    this.trauma = Math.max(this.trauma, Math.min(amount, 1.0));
  }

  // Смещение тряски сейчас, px.
  shake_offset() {
    const a = this.config.shake_max * this.trauma * this.trauma;
    const w = TAU * this.config.shake_freq * this._shake_t;
    return new Vector2(Math.sin(w + this._phase.x), Math.sin(w * 1.31 + this._phase.y)).mul(a);
  }

  _stop_shake() {
    if (this.trauma > 0.0 && is_instance_valid(this._target)) this._target.position = this._base.clone();
    this.trauma = 0.0;
  }

  // --- Hit-stop: пауза эффектов на sec секунд (подряд — не дольше hitstop_max от начала паузы).
  hit_stop(sec) {
    if (sec <= 0.0) return;
    const now = Time.get_ticks_usec();
    if (this._stop_until === 0) {
      this._stop_started = now;
      this._prune_tweens();
      for (const tw of this._tweens) {
        if (tw.is_running()) { tw.pause(); this._stopped.push(tw); }
      }
      for (const p of this._pool) p.speed_scale = 0.0;
    }
    const limit = this._stop_started + Math.trunc(this.config.hitstop_max * 1e6);
    this._stop_until = Math.min(Math.max(this._stop_until, now + Math.trunc(sec * 1e6)), limit);
  }

  is_stopped() { return this._stop_until > 0; }

  // Твин эффекта на узле node: его останавливает hit-stop (твины логики игры так не создавайте).
  tween(node) {
    const tw = node.create_tween();
    this._prune_tweens();
    this._tweens.push(tw);
    if (this._stop_until > 0) { tw.pause(); this._stopped.push(tw); }
    return tw;
  }

  _resume() {
    const paused_for = Time.get_ticks_usec() - this._stop_started;
    this._stop_until = 0;
    for (const tw of this._stopped) if (tw.is_valid()) tw.play();
    this._stopped.length = 0;
    for (const p of this._pool) {
      p.speed_scale = 1.0;
      const end = this._ends.get(p) || 0;
      if (end > this._stop_started) this._ends.set(p, end + paused_for); // вспышка стояла — живёт дольше
    }
  }

  _prune_tweens() {
    for (let k = this._tweens.length - 1; k >= 0; k--) if (!this._tweens[k].is_valid()) this._tweens.splice(k, 1);
  }

  // --- Частицы
  // Вспышка kind (DUST, SPARKS, STARS) в точке at; amount < 0 — из конфига; extents > 0 — из прямоугольника ±extents.
  burst(kind, at, color = Color.WHITE, amount = -1, extents = Vector2.ZERO) {
    if (this._layer == null) return null;
    if (amount < 0) amount = this._default_amount(kind);
    amount = Math.round(amount * this.particle_share());
    amount = Math.min(amount, this.particles_cap() - this.live_particles());
    if (amount < 2) return null;
    const p = this._free_emitter();
    if (p == null) return null;
    this._setup_emitter(p, kind, color, extents);
    p.amount = amount;
    p.global_position = at;
    p.speed_scale = this._stop_until > 0 ? 0.0 : 1.0;
    p.restart();
    p.emitting = true;
    this._amounts.set(p, amount);
    this._ends.set(p, Time.get_ticks_usec() + Math.trunc((p.lifetime + 0.05) * 1e6));
    return p;
  }

  // Доля частиц: Quality.particles() × reduced_particles при «Меньше движения».
  particle_share() {
    let k = Quality.particles();
    if (GameState.reduce_motion) k *= this.config.reduced_particles;
    return k;
  }

  // Предел частиц в воздухе: particles_max × Quality.particles().
  particles_cap() { return Math.round(this.config.particles_max * Quality.particles()); }

  // Сколько частиц сейчас в воздухе (по вспышкам пула).
  live_particles() {
    const now = this._stop_until > 0 ? this._stop_started : Time.get_ticks_usec();
    let n = 0;
    for (const p of this._pool) if ((this._ends.get(p) || 0) > now) n += this._amounts.get(p) || 0;
    return n;
  }

  pool_size() { return this._pool.length; }

  _default_amount(kind) {
    if (kind === STARS) return this.config.stars_amount;
    if (kind === SPARKS) return this.config.sparks_amount;
    return this.config.dust_amount;
  }

  _free_emitter() {
    const now = Time.get_ticks_usec();
    for (const p of this._pool) if ((this._ends.get(p) || 0) <= now && this._stop_until === 0) return p;
    if (this._pool.length >= this.config.pool_size) return null;
    const p = new CPUParticles2D();
    p.one_shot = true;
    p.explosiveness = 1.0;
    p.emitting = false;
    p.local_coords = false;
    this._layer.add_child(p);
    this._pool.push(p);
    return p;
  }

  _setup_emitter(p, kind, color, extents) {
    p.direction = Vector2.UP;
    p.spread = 180.0;
    p.color = color;
    p.color_ramp = this._fade_ramp();
    p.angle_min = 0.0; p.angle_max = 0.0;
    p.angular_velocity_min = 0.0; p.angular_velocity_max = 0.0;
    if (extents.x > 0.0 && extents.y > 0.0) {
      p.emission_shape = CPUParticles2D.EMISSION_SHAPE_RECTANGLE;
      p.emission_rect_extents = extents.clone();
    } else {
      p.emission_shape = CPUParticles2D.EMISSION_SHAPE_POINT;
    }
    const c = this.config;
    if (kind === STARS) {
      p.texture = Juice.STAR_TEXTURE;
      p.lifetime = c.stars_life;
      p.initial_velocity_min = 220.0; p.initial_velocity_max = 440.0;
      p.gravity = new Vector2(0.0, 520.0);
      p.damping_min = 20.0; p.damping_max = 40.0;
      p.scale_amount_min = 0.06; p.scale_amount_max = 0.1; // звезда 256 px -> 15–26 px
      p.angle_min = -30.0; p.angle_max = 30.0;
      p.angular_velocity_min = -240.0; p.angular_velocity_max = 240.0;
    } else if (kind === SPARKS) {
      p.texture = this._dot_texture();
      p.lifetime = c.sparks_life;
      p.initial_velocity_min = 160.0; p.initial_velocity_max = 340.0;
      p.gravity = new Vector2(0.0, 260.0);
      p.damping_min = 60.0; p.damping_max = 120.0;
      p.scale_amount_min = 0.25; p.scale_amount_max = 0.45; // 4–7 px
    } else {
      p.texture = this._dot_texture();
      p.lifetime = c.dust_life;
      p.initial_velocity_min = 50.0; p.initial_velocity_max = 120.0;
      p.gravity = new Vector2(0.0, 180.0);
      p.damping_min = 80.0; p.damping_max = 140.0;
      p.scale_amount_min = 0.3; p.scale_amount_max = 0.6; // 5–10 px
    }
  }

  // Мягкий белый круг DOT_SIZE×DOT_SIZE — частица пыли и искр (цвет — от вспышки).
  _dot_texture() {
    if (this._dot == null) {
      const img = Image.create(DOT_SIZE, DOT_SIZE, false, Image.FORMAT_RGBA8);
      const c = DOT_SIZE * 0.5;
      for (let y = 0; y < DOT_SIZE; y++) for (let x = 0; x < DOT_SIZE; x++) {
        const d = new Vector2(x + 0.5 - c, y + 0.5 - c).length() / c;
        img.set_pixel(x, y, new Color(1.0, 1.0, 1.0, clampf((1.0 - d) * 3.0, 0.0, 1.0)));
      }
      this._dot = ImageTexture.create_from_image(img);
    }
    return this._dot;
  }

  // Частица гаснет к концу жизни: непрозрачна до 60 %, потом линейно до нуля.
  _fade_ramp() {
    if (this._ramp == null) {
      this._ramp = new Gradient();
      this._ramp.set_color(0, new Color(1.0, 1.0, 1.0, 1.0));
      this._ramp.set_color(1, new Color(1.0, 1.0, 1.0, 0.0));
      this._ramp.add_point(0.6, new Color(1.0, 1.0, 1.0, 1.0));
    }
    return this._ramp;
  }

  // --- Кадр
  _process(delta) {
    if (this.trauma > 0.0) {
      this._shake_t += delta;
      this.trauma = Math.max(this.trauma - this.config.shake_decay * delta, 0.0);
      if (is_instance_valid(this._target)) {
        this._target.position = this.trauma > 0.0 ? this._base.add(this.shake_offset()) : this._base.clone();
      }
    }
    if (this._stop_until > 0 && Time.get_ticks_usec() >= this._stop_until) this._resume();
  }

  _on_settings_changed() {
    if (GameState.reduce_motion) this._stop_shake();
  }
}
register_script('res://scenes/game/juice.gd', Juice);
