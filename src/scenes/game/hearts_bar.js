// Порт scenes/game/hearts_bar.gd (class_name HeartsBar extends Control): сердца попытки (20.1) — слева в полосе
// действий; ряд пустых сердец в окне «Сердца закончились» — тот же класс. Без предела (max 0) — пусто. Нажатия не ловит.
// Вид (20.1c): целое — heart.png (мягкая тень по контуру SHAPE, трещина), сгоревшее — гнездо heart_empty.png.
// Движение (JuiceConfig, группа «Сердца»): сгорание (ждёт heart_burn_delay, трещина heart_crack_time, «пуф» —
// сигнал puffed, раздувание ×heart_puff_scale и таяние за heart_puff_time, искры через Juice), биение последнего
// (BEAT_AT/BEAT_POWER, сигнал last_heart), возрождение pop (рост с дожимом), урок сердец greet (подскоки по очереди).
// «Меньше движения»: трещина сразу, без раздувания/искр/роста/биения/подскоков (звуки те же).
// Искры — через первый узел группы 'juice' с методом burst (Juice, scenes/game/juice.js; без импорта — как
// Block._effect_tween, чтобы полоса не тянула за собой частицы).
// Сессия 51 (порт): купленные сердца — мелкое «+N» справа сверху от последнего сердца (подпись stock_label, show_stock).
// Купленное сгорает раньше бесплатных (Game.lose_heart): «+5» чуть раздувается, в миг «пуфа» (тот же сигнал puffed с
// номером −1, те же искры и звук) становится «+4»; последнее купленное тает, как сердце. Покупка — «+N» вырастает.
// Пока купленные есть, последнее бесплатное не бьётся (оно не последнее). «Меньше движения» — без роста и раздувания.
import { Control, Label, MOUSE_FILTER_IGNORE } from '../../gd/control.js';
import { SceneTree } from '../../gd/node.js';
import { preload, FONTS } from '../../gd/resources.js';
import { register_script } from '../../gd/scene.js';
import { Vector2, Vector3, Rect2, clampf, lerpf, fposmod } from '../../gd/math.js';
import { Signal } from '../../core/signal.js';
import { Color } from '../../core/color.js';
import { GameState } from '../../autoload/game_state.js';
import { JUICE } from '../../scripts/juice_config.js';

const TEXTURE_FILTER_LINEAR_WITH_MIPMAPS = 4;
const HEART = 56.0;
const GAP = 10.0;
const COLOR = new Color(1.0, 0.302, 0.427);
const SHADOW = new Color(0.204, 0.086, 0.561, 0.15);
const SHADOW_Y = 0.06;
const SHADOW_GROW = [1.0, 1.06, 1.12];
const PNG_K = 256.0 / 240.0;
const V = (x, y) => new Vector2(x, y);
const CRACK = [
  [V(0.0, -0.24), V(-0.07, -0.11), V(0.06, 0.03), V(-0.04, 0.18), V(0.01, 0.34)],
  [V(-0.07, -0.11), V(-0.21, -0.05), V(-0.32, -0.1)],
  [V(0.06, 0.03), V(0.22, 0.09)],
];
const CRACK_DARK = 0.55;
const CRACK_W = 0.05;
const CRACK_MIN_W = 2.0;
const CRACK_LIGHT = new Color(1.0, 1.0, 1.0, 0.35);
const CRACK_LIT = 0.025;
const SPARK_LIGHT = 0.35;
const BEAT_AT = [0.0, 0.22];
const BEAT_POWER = [1.0, 0.6];
const BEAT_LEN = 0.16;
const GREET = 0.25;
const GREET_LEN = 0.32;
const GREET_STEP = 0.12;
// Контур сердца heart.png (доли ширины от середины; 40 точек от выемки против часовой) — для тени.
const SHAPE = [
  [0.000, -0.319], [-0.053, -0.362], [-0.117, -0.396], [-0.188, -0.410], [-0.262, -0.402],
  [-0.330, -0.379], [-0.391, -0.339], [-0.441, -0.284], [-0.475, -0.221], [-0.494, -0.151],
  [-0.498, -0.076], [-0.481, -0.005], [-0.455, 0.062], [-0.415, 0.122], [-0.369, 0.181],
  [-0.317, 0.235], [-0.261, 0.289], [-0.202, 0.332], [-0.140, 0.369], [-0.074, 0.398],
  [0.000, 0.410], [0.074, 0.398], [0.140, 0.369], [0.202, 0.332], [0.261, 0.289],
  [0.317, 0.235], [0.369, 0.181], [0.415, 0.122], [0.455, 0.062], [0.481, -0.005],
  [0.498, -0.076], [0.494, -0.151], [0.475, -0.221], [0.441, -0.284], [0.391, -0.339],
  [0.330, -0.379], [0.262, -0.402], [0.188, -0.410], [0.117, -0.396], [0.053, -0.362],
].map(([x, y]) => V(x, y));
// Juice.SPARKS (scenes/game/juice.gd).
const JUICE_SPARKS = 'sparks';
// «+N» купленных (сессия 51): кегль и обводка при сердце HEART (меньше сердце — меньше и они), цвет — как число на
// значке подсказки; левый край заходит на последнее сердце на STOCK_IN его стороны, середина по высоте — на STOCK_UP
// ниже его верха (справа сверху, как степень); раздувание перед «пуфом» — ×STOCK_SWELL.
const STOCK_FONT = 26;
const STOCK_OUTLINE_W = 7;
const STOCK_COLOR = new Color(1.0, 1.0, 1.0);
const STOCK_OUTLINE = new Color(0.639, 0.086, 0.227);
const STOCK_IN = 0.16;
const STOCK_UP = 0.06;
const STOCK_SWELL = 1.3;
// Сессия 52: справа «+N» не дальше stock_room (Game: до кнопки подсказки, в портрете — до плашки «Осталось блоков»).
// Не влезло — левее, но заходит на сердце не больше STOCK_IN_MAX его стороны; и так не влезло — мельче, до
// STOCK_FONT_MIN_K от своего кегля.
const STOCK_IN_MAX = 0.45;
const STOCK_FONT_MIN_K = 0.7;

let _tex = null, _tex_empty = null;

export class HeartsBar extends Control {
  static _gd_class = 'Control';
  static HEART = HEART; static GAP = GAP; static COLOR = COLOR; static SHADOW = SHADOW; static SHADOW_Y = SHADOW_Y;
  static SHADOW_GROW = SHADOW_GROW; static PNG_K = PNG_K; static CRACK = CRACK; static CRACK_DARK = CRACK_DARK;
  static CRACK_W = CRACK_W; static CRACK_MIN_W = CRACK_MIN_W; static CRACK_LIGHT = CRACK_LIGHT; static CRACK_LIT = CRACK_LIT;
  static SPARK_LIGHT = SPARK_LIGHT; static BEAT_AT = BEAT_AT; static BEAT_POWER = BEAT_POWER; static BEAT_LEN = BEAT_LEN;
  static GREET = GREET; static GREET_LEN = GREET_LEN; static GREET_STEP = GREET_STEP; static SHAPE = SHAPE;
  static STOCK_FONT = STOCK_FONT; static STOCK_IN = STOCK_IN; static STOCK_UP = STOCK_UP; static STOCK_SWELL = STOCK_SWELL;
  static STOCK_COLOR = STOCK_COLOR; static STOCK_OUTLINE = STOCK_OUTLINE;
  static STOCK_IN_MAX = STOCK_IN_MAX; static STOCK_FONT_MIN_K = STOCK_FONT_MIN_K;
  static get TEX() { return _tex || (_tex = preload('res://assets/icons/heart.png')); }
  static get TEX_EMPTY() { return _tex_empty || (_tex_empty = preload('res://assets/icons/heart_empty.png')); }

  constructor() {
    super();
    this.puffed = new Signal();     // (index) сердце догорело — «пуф»
    this.last_heart = new Signal(); // осталось последнее из нескольких — начало биться
    this.max_hearts = 0;
    this._row_max = 0.0;
    this.left = 0;
    this.puffs = 0;
    this._t = 0.0;
    this._burns = new Map();  // номер -> миг начала трещины по _t
    this._puffed = new Set();
    this._pop_k = -1;
    this._pop_from = 0.0;
    this._beat_from = -1.0;
    this._greet_from = -1.0;
    this.stock = 0;              // купленных сердец (сессия 51): «+N», 0 — подписи нет
    this.stock_puffs = 0;        // сколько купленных догорело («пуф»)
    this.stock_label = null;     // подпись «+N» (Label, создаётся в _ready)
    this._stock_old = 0;         // что видно до «пуфа» купленного
    this._stock_burn_from = -1.0;
    this._stock_puffed = false;
    this._stock_pop_from = -1.0;
    this._stock_room = 0.0;      // правый край «+N» не дальше, px от левого края полосы (0 — без предела)
  }

  // Ряд не шире row_max px (0 — вся ширина полосы).
  get row_max() { return this._row_max; }
  set row_max(v) { this._row_max = v; this._layout_stock(); this.queue_redraw(); }

  // Сессия 52: место «+N» справа — правый край подписи не дальше stock_room px от левого края полосы (0 — без предела).
  get stock_room() { return this._stock_room; }
  set stock_room(v) {
    v = Math.max(0.0, Number(v) || 0.0);
    if (v === this._stock_room) return;
    this._stock_room = v;
    this._layout_stock();
  }

  _ready() {
    this.mouse_filter = MOUSE_FILTER_IGNORE;
    this.texture_filter = TEXTURE_FILTER_LINEAR_WITH_MIPMAPS; // PNG 128 px -> сердце 28–60 px
    this.resized.connect(() => { this._layout_stock(); this.queue_redraw(); }, this);
    GameState.settings_changed.connect(() => this._on_settings_changed(), this);
    this._make_stock_label();
    this.set_process(false);
  }

  _make_stock_label() {
    if (this.stock_label) return this.stock_label;
    const l = (this.stock_label = new Label());
    l.name = 'Stock';
    l.auto_translate = false; // «+5» — без перевода
    l.mouse_filter = MOUSE_FILTER_IGNORE;
    l.visible = false;
    l.add_theme_font_override('font', FONTS.black);
    l.add_theme_color_override('font_color', STOCK_COLOR);
    l.add_theme_color_override('font_outline_color', STOCK_OUTLINE);
    l.add_theme_color_override('font_shadow_color', new Color(0, 0, 0, 0));
    this.add_child(l);
    return l;
  }

  // «Меньше движения» включили или выключили посреди уровня: биение — сразу по-новому.
  _on_settings_changed() {
    this.set_process(this._moving());
    this.queue_redraw();
  }

  // Game.update_hud: осталось n_left из n_max. Меньше — сгорают (разом); больше или другой предел — сразу.
  show_hearts(n_left, n_max) {
    if (n_left === this.left && n_max === this.max_hearts) return;
    if (n_max !== this.max_hearts || n_left > this.left) {
      this._burns.clear();
      this._puffed.clear();
      this._pop_k = -1;
      this._greet_from = -1.0;
    } else {
      const at = this._t + HeartsBar.cfg().heart_burn_delay;
      for (let k = n_left; k < this.left; k++) {
        this._burns.set(k, at);
        this._puffed.delete(k);
      }
    }
    this.left = n_left;
    this.max_hearts = n_max;
    this._update_beat();
    this.set_process(this._moving());
    this._sync_stock();
    this.queue_redraw();
  }

  // Game.update_hud (сессия 51): купленных сердец n. Меньше — купленное сгорает (как сердце: ждёт heart_burn_delay,
  // раздувается heart_crack_time, «пуф» — новое число или тает); больше (покупка) — «+N» вырастает. Без сердец уровня
  // (max 0) подписи нет. Сессия 57: quiet — меньше без сгорания (купленные перешли в сердца, Game.update_heart_stock):
  // новое число сразу, без «пуфа».
  show_stock(n, quiet = false) {
    n = Math.max(0, n | 0);
    if (n === this.stock) return;
    if (n < this.stock && quiet) {
      this._stock_burn_from = -1.0;
      this._stock_pop_from = -1.0;
    } else if (n < this.stock) {
      if (this._stock_burn_from < 0.0) this._stock_old = this.stock;
      this._stock_burn_from = this._t + HeartsBar.cfg().heart_burn_delay;
      this._stock_puffed = false;
      this._stock_pop_from = -1.0;
    } else {
      this._stock_burn_from = -1.0;
      this._stock_pop_from = this._t;
    }
    this.stock = n;
    this._update_beat();
    this.set_process(this._moving());
    this._sync_stock();
  }

  is_stock_burning() { return this._stock_burn_from >= 0.0; }

  // Подпись сейчас: x — число на ней (0 — не видна), y — масштаб, z — непрозрачность.
  stock_state() {
    const c = HeartsBar.cfg();
    const calm = GameState.reduce_motion;
    if (this.max_hearts <= 0) return new Vector3(0, 1.0, 1.0);
    if (this._stock_burn_from >= 0.0) {
      const p = this._t - this._stock_burn_from;
      if (p < 0.0) return new Vector3(this._stock_old, 1.0, 1.0);
      if (p < c.heart_crack_time) {
        return new Vector3(this._stock_old, calm ? 1.0 : lerpf(1.0, STOCK_SWELL, p / c.heart_crack_time), 1.0);
      }
      const q = c.heart_puff_time <= 0.0 ? 1.0 : clampf((p - c.heart_crack_time) / c.heart_puff_time, 0.0, 1.0);
      if (this.stock > 0) return new Vector3(this.stock, calm ? 1.0 : lerpf(STOCK_SWELL, 1.0, 1.0 - (1.0 - q) * (1.0 - q)), 1.0);
      // Последнее купленное тает, как сердце.
      return new Vector3(calm ? 0 : this._stock_old, calm ? 1.0 : lerpf(STOCK_SWELL, STOCK_SWELL * c.heart_puff_scale, q), 1.0 - q);
    }
    if (this.stock <= 0) return new Vector3(0, 1.0, 1.0);
    if (this._stock_pop_from >= 0.0) {
      const q = c.heart_pop_time <= 0.0 ? 1.0 : clampf((this._t - this._stock_pop_from) / c.heart_pop_time, 0.0, 1.0);
      return calm ? new Vector3(this.stock, 1.0, q) : new Vector3(this.stock, HeartsBar.back_out(q), 1.0);
    }
    return new Vector3(this.stock, 1.0, 1.0);
  }

  // Подпись — по stock_state: текст, место (справа сверху от последнего сердца), масштаб, прозрачность.
  _sync_stock() {
    const l = this.stock_label;
    if (l == null) return;
    const st = this.stock_state();
    const shown = st.x > 0 && st.z > 0.0 && this.heart_size() > 0.0;
    l.visible = shown;
    if (!shown) return;
    const text = `+${st.x}`;
    if (l.text !== text) { l.text = text; this._layout_stock(); }
    l.scale = new Vector2(st.y, st.y);
    l.modulate = new Color(1.0, 1.0, 1.0, st.z);
  }

  // Кегль и место «+N» по размеру сердца; рост и раздувание — от середины подписи. Сессия 52: справа — не дальше
  // stock_room (левее до STOCK_IN_MAX, потом мельче до STOCK_FONT_MIN_K).
  _layout_stock() {
    const l = this.stock_label;
    const s = this.heart_size();
    if (l == null || s <= 0.0) return;
    const k = s / HEART;
    const fs0 = Math.max(12, Math.round(STOCK_FONT * k));
    const fs_min = Math.max(12, Math.floor(fs0 * STOCK_FONT_MIN_K));
    l.add_theme_constant_override('outline_size', Math.max(2, Math.round(STOCK_OUTLINE_W * k)));
    const hr = this.heart_rect(this.max_hearts - 1);
    const room = this._stock_room > 0.0 ? this._stock_room : Infinity;
    const x_min = hr.end.x - STOCK_IN_MAX * s;
    let x = 0.0;
    for (let fs = fs0; ; fs--) {
      l.add_theme_font_size_override('font_size', fs);
      l.size = new Vector2(0, 0); // по тексту (минимальный размер)
      x = Math.min(hr.end.x - STOCK_IN * s, room - l.size.x);
      if (x >= x_min || fs <= fs_min) break;
    }
    l.position = new Vector2(Math.max(x, x_min), hr.position.y + STOCK_UP * s - l.size.y * 0.5);
    l.pivot_offset = l.size.mul(0.5);
  }

  // Середина «+N» в координатах экрана (искры «пуфа»).
  stock_center() {
    const l = this.stock_label;
    return l == null ? new Vector2(0, 0) : l.get_global_rect().get_center();
  }

  // Game.revive: сердце left − 1 только что вернулось — вырастает.
  pop() {
    if (this.left <= 0 || this.left > this.max_hearts) return;
    this._pop_k = this.left - 1;
    this._pop_from = this._t;
    this.set_process(true);
    this.queue_redraw();
  }

  // Урок сердец (TutorialCoach): целые сердца по очереди подпрыгивают.
  greet() {
    if (this.left <= 0 || GameState.reduce_motion) return;
    this._greet_from = this._t;
    this.set_process(true);
    this.queue_redraw();
  }

  is_greeting() { return this._greet_from >= 0.0; }
  is_burning(k = -1) { return k < 0 ? this._burns.size > 0 : this._burns.has(k); }
  is_beating() { return this._beat_from >= 0.0; }
  heart_scale(k) { return this.heart_state(k).x; }
  heart_crack(k) { return this.heart_state(k).z; }

  // Сердце k: x — масштаб, y — непрозрачность «конфеты» (0 — только лунка), z — трещина 0…1.
  heart_state(k) {
    const c = HeartsBar.cfg();
    const calm = GameState.reduce_motion;
    if (this._burns.has(k)) {
      const p = this._t - this._burns.get(k);
      if (p < 0.0) return new Vector3(1.0, 1.0, 0.0);
      if (p < c.heart_crack_time) return new Vector3(1.0, 1.0, calm ? 1.0 : p / c.heart_crack_time);
      const q = c.heart_puff_time <= 0.0 ? 1.0 : clampf((p - c.heart_crack_time) / c.heart_puff_time, 0.0, 1.0);
      const grow = calm ? 1.0 : lerpf(1.0, c.heart_puff_scale, 1.0 - (1.0 - q) * (1.0 - q));
      return new Vector3(grow, 1.0 - q, 1.0);
    }
    if (k >= this.left || k >= this.max_hearts) return new Vector3(1.0, 0.0, 0.0);
    let sc = 1.0;
    let alpha = 1.0;
    if (k === this._pop_k) {
      const q = c.heart_pop_time <= 0.0 ? 1.0 : clampf((this._t - this._pop_from) / c.heart_pop_time, 0.0, 1.0);
      if (calm) alpha = q;
      else sc = HeartsBar.back_out(q);
    }
    if (this._beat_from >= 0.0 && k === this.left - 1 && !calm) {
      sc *= 1.0 + c.heart_beat * HeartsBar.beat_shape(this._t - this._beat_from, c.heart_beat_period);
    }
    if (this._greet_from >= 0.0 && !calm) sc *= 1.0 + GREET * HeartsBar.greet_shape(this._t - this._greet_from - k * GREET_STEP);
    return new Vector3(sc, alpha, 0.0);
  }

  _process(delta) {
    this._t += delta;
    const c = HeartsBar.cfg();
    for (const k of [...this._burns.keys()]) {
      const p = this._t - this._burns.get(k);
      if (p >= c.heart_crack_time && !this._puffed.has(k)) {
        this._puffed.add(k);
        this._puff(k);
      }
      if (p >= c.heart_crack_time + c.heart_puff_time) this._burns.delete(k);
    }
    if (this._stock_burn_from >= 0.0) {
      const p = this._t - this._stock_burn_from;
      if (p >= c.heart_crack_time && !this._stock_puffed) {
        this._stock_puffed = true;
        this._puff_stock();
      }
      if (p >= c.heart_crack_time + c.heart_puff_time) this._stock_burn_from = -1.0;
    }
    if (this._stock_pop_from >= 0.0 && this._t - this._stock_pop_from >= c.heart_pop_time) this._stock_pop_from = -1.0;
    if (this._pop_k >= 0 && this._t - this._pop_from >= c.heart_pop_time) this._pop_k = -1;
    if (this._greet_from >= 0.0 && this._t - this._greet_from >= HeartsBar.greet_time(this.left)) this._greet_from = -1.0;
    this._update_beat();
    this.set_process(this._moving());
    this._sync_stock();
    this.queue_redraw();
  }

  // Juice.of(node): первый узел группы 'juice' в дереве (null вне дерева).
  static _juice_of(node) {
    if (node == null || !node.is_inside_tree()) return null;
    return SceneTree.get_first_node_in_group('juice');
  }

  // «Пуф» сердца k: искры (не при «Меньше движения»), счётчик и сигнал (звук — Game).
  _puff(k) {
    this.puffs += 1;
    const juice = HeartsBar._juice_of(this);
    if (juice != null && typeof juice.burst === 'function' && !GameState.reduce_motion && HeartsBar.cfg().heart_puff_sparks > 0) {
      const at = this.get_global_transform().xform(this.heart_rect(k).get_center());
      juice.burst(JUICE_SPARKS, at, COLOR.lightened(SPARK_LIGHT), HeartsBar.cfg().heart_puff_sparks);
    }
    this.puffed.emit(k);
  }

  // «Пуф» купленного сердца (сессия 51): искры у «+N», счётчик и тот же сигнал puffed с номером −1 (звук — Game).
  _puff_stock() {
    this.stock_puffs += 1;
    const juice = HeartsBar._juice_of(this);
    if (juice != null && typeof juice.burst === 'function' && !GameState.reduce_motion && HeartsBar.cfg().heart_puff_sparks > 0) {
      juice.burst(JUICE_SPARKS, this.stock_center(), COLOR.lightened(SPARK_LIGHT), HeartsBar.cfg().heart_puff_sparks);
    }
    this.puffed.emit(-1);
  }

  // Последнее из нескольких бьётся, когда ничего не горит; начало — сигнал last_heart (раз). Сессия 51: пока есть
  // купленные (или купленное догорает), бесплатное не последнее — не бьётся.
  _update_beat() {
    const spare = this.stock > 0 || this._stock_burn_from >= 0.0;
    const want = this.left === 1 && this.max_hearts > 1 && this._burns.size === 0 && !spare;
    if (want && this._beat_from < 0.0) {
      this._beat_from = this._t;
      this.last_heart.emit();
    } else if (!want && (spare || !(this.left === 1 && this.max_hearts > 1 && this._beat_from >= 0.0))) {
      this._beat_from = -1.0;
    }
  }

  // Нужны кадры: горит, растёт или бьётся.
  _moving() {
    if (this._burns.size > 0 || this._pop_k >= 0 || this._greet_from >= 0.0) return true;
    if (this._stock_burn_from >= 0.0 || this._stock_pop_from >= 0.0) return true;
    return this._beat_from >= 0.0 && !GameState.reduce_motion && HeartsBar.cfg().heart_beat > 0.0;
  }

  static cfg() { return JUICE; }

  // Биение: 0…1 в миг t от начала (цикл period с).
  static beat_shape(t, period) {
    if (period <= 0.0 || t < 0.0) return 0.0;
    const p = fposmod(t, period);
    let v = 0.0;
    for (let i = 0; i < BEAT_AT.length; i++) {
      const x = (p - BEAT_AT[i]) / BEAT_LEN;
      if (x > 0.0 && x < 1.0) v = Math.max(v, BEAT_POWER[i] * Math.sin(Math.PI * x));
    }
    return v;
  }

  static greet_shape(t) {
    const x = t / GREET_LEN;
    return x > 0.0 && x < 1.0 ? Math.sin(Math.PI * x) : 0.0;
  }

  static greet_time(n) { return GREET_LEN + GREET_STEP * Math.max(n - 1, 0); }

  // Рост с дожимом (как TRANS_BACK + EASE_OUT).
  static back_out(q) {
    const c1 = 1.70158;
    const x = q - 1.0;
    return 1.0 + (c1 + 1.0) * x * x * x + c1 * x * x;
  }

  // Размер ряда из n сердец полного размера, px.
  static row_size(n) {
    if (n <= 0) return new Vector2(0, 0);
    return new Vector2(HEART * n + GAP * (n - 1), HEART);
  }

  heart_size() {
    if (this.max_hearts <= 0) return 0.0;
    const sz = this.size;
    const w = this._row_max > 0.0 ? Math.min(sz.x, this._row_max) : sz.x;
    return Math.max(0.0, Math.min(HEART, Math.min(sz.y, (w - GAP * (this.max_hearts - 1)) / this.max_hearts)));
  }

  heart_rect(k) {
    const s = this.heart_size();
    return new Rect2(k * (s + GAP), (this.size.y - s) * 0.5, s, s);
  }

  static shape_points(c, s) { return SHAPE.map((p) => c.add(p.mul(s))); }

  static tex_rect(c, s) {
    const side = s * PNG_K;
    return new Rect2(c.x - side * 0.5, c.y - side * 0.5, side, side);
  }

  _draw() {
    const s = this.heart_size();
    if (s <= 0.0) return;
    for (let k = 0; k < this.max_hearts; k++) {
      const center = this.heart_rect(k).get_center();
      const st = this.heart_state(k);
      if (k >= this.left) this._draw_socket(center, s);
      if (st.y > 0.0) this._draw_candy(center, s, st.x, st.y, st.z);
    }
  }

  _draw_socket(c, s) { this.draw_texture_rect(HeartsBar.TEX_EMPTY, HeartsBar.tex_rect(c, s), false); }

  _draw_candy(c, s, sc, a, crack) {
    this.draw_set_transform(c, 0.0, new Vector2(sc, sc));
    const pts = HeartsBar.shape_points(new Vector2(0, 0), s);
    for (const g of SHADOW_GROW) this.draw_colored_polygon(HeartsBar._moved(pts, g, new Vector2(0.0, SHADOW_Y * s)), HeartsBar._fade(SHADOW, a));
    this.draw_texture_rect(HeartsBar.TEX, HeartsBar.tex_rect(new Vector2(0, 0), s), false, new Color(1.0, 1.0, 1.0, a));
    if (crack > 0.0) this._draw_crack(s, crack, a);
    this.draw_set_transform(new Vector2(0, 0));
  }

  _draw_crack(s, part, a) {
    const w = Math.max(CRACK_MIN_W, CRACK_W * s);
    const lit = new Vector2(0.0, Math.max(1.0, CRACK_LIT * s));
    const dark = COLOR.darkened(CRACK_DARK);
    for (const line of CRACK) {
      const pts = HeartsBar.crack_part(line, part, s);
      if (pts.length < 2) continue;
      this.draw_polyline(HeartsBar._moved(pts, 1.0, lit), HeartsBar._fade(CRACK_LIGHT, a), w, true);
      this.draw_polyline(pts, HeartsBar._fade(dark, a), w, true);
    }
  }

  // Начало ломаной line (точки — доли стороны s) длиной part от всей, px.
  static crack_part(line, part, s) {
    const out = [];
    if (line.length < 2 || part <= 0.0) return out;
    let total = 0.0;
    for (let i = 1; i < line.length; i++) total += line[i - 1].distance_to(line[i]);
    let want = total * clampf(part, 0.0, 1.0);
    out.push(line[0].mul(s));
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i];
      const d = b.sub(a).length();
      if (want >= d) { out.push(b.mul(s)); want -= d; continue; }
      if (want > 0.0) out.push(a.lerp(b, want / d).mul(s));
      break;
    }
    return out;
  }

  static _moved(pts, k, by) { return pts.map((p) => p.mul(k).add(by)); }
  static _fade(c, a) { return new Color(c.r, c.g, c.b, c.a * a); }
}

register_script('res://scenes/game/hearts_bar.gd', HeartsBar);
