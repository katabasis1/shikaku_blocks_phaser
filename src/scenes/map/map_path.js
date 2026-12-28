// Порт scenes/map/map_path.gd (class_name MapPath extends Control): дорожка карты уровней (этап 18.2, docs/STYLE.md,
// раздел 11.2). Уровни — кружки-«конфеты» волной снизу вверх: уровень 1 внизу, выше — следующие (ось — середина
// ширины, размах AMP, период PERIOD уровней, шаг STEP). Кружок — картинка листа 6 (assets/icons/node_*.png); тень,
// число, звёзды, кольцо и замок рисует код. Пройденные — цвет блока по номеру (PASSED_AREAS, без зелёного), число с
// обводкой, под кружком три звезды; текущий (GameState.level) — крупнее, зелёный, с расходящимся кольцом; закрытые —
// AHEAD уровней выше текущего, белые полупрозрачные с замком. Между кружками — дорога: пройденная часть ярче.
// Пропущенный за рекламу (21.3) — белая непрозрачная «конфета» с тенью, обводка числа SKIPPED_COLOR, три пустые звезды.
// Рисуется в _draw только видимое окно прокрутки (без узлов-детей).
// Касание: отпускание на том же кружке, а палец за всё нажатие не ушёл дальше TAP_SLOP от точки нажатия на экране
// (иначе это прокрутка) — level_pressed(n) у открытого, level_locked(n) у закрытого (он вздрагивает). Сдвиг меряется
// в координатах экрана (global_position). Наведение на компьютере — ×HOVER_SCALE и курсор-«рука». Мышью карту можно
// тянуть (на сенсорном экране тянет сам ScrollContainer). «Меньше движения»: кольцо не расходится, закрытый не
// вздрагивает. Главы (19.5c): перед первым уровнем главы дорога длиннее на CHAPTER_GAP, посреди зазора — плашка
// «ГЛАВА N · НАЗВАНИЕ» цвета темы главы (у главы 1 — под уровнем 1); плашка закрытой главы — полупрозрачная.
// 22.4 (сессия 59, только порт): у каждого Chapters.CROWN_EVERY-го уровня (10, 20, …) над кружком — корона
// (_draw_crown): картинка из атласа — crown у открытых, бледная crown_locked у закрытых (цель впереди видна).
// Сессия 60: нарисованная кодом корона заменена рисунком в стиле звезды (art/icons/crown*.png, 166×128).
// Сессия 61 (просьба владельца): корона маленькая и висит НАД кружком с просветом CROWN_LIFT, его не касается; размер
// у всех кружков один (CROWN_W), растёт только вместе с кружком под курсором. Чтобы она поместилась под звёздами
// кружка выше, дорога от коронного уровня до следующего длиннее на CROWN_GAP (rise).
// Отличия от GDScript: State — объект-перечисление; visible_range возвращает {x: нижний, y: верхний} (Vector2i);
// stars / skipped — Map (как GameState.level_stars / level_skipped); draw_style_box запоминает стиль по ссылке,
// поэтому у тени, губы и лица плашки — свои StyleBoxFlat на каждую плашку (_banner_boxes).
import { Control, ScrollContainer, MOUSE_FILTER_PASS, CURSOR_ARROW, CURSOR_POINTING_HAND, HORIZONTAL_ALIGNMENT_LEFT } from '../../gd/control.js';
import { StyleBoxFlat, preload } from '../../gd/resources.js';
import { register_script } from '../../gd/scene.js';
import { NOTIFICATION_MOUSE_EXIT } from '../../gd/node.js';
import { Signal } from '../../core/signal.js';
import { InputEventMouseButton, InputEventMouseMotion, MOUSE_BUTTON_LEFT, MOUSE_BUTTON_MASK_LEFT, DisplayServer } from '../../gd/input.js';
import { Vector2, Rect2, TAU, clampf, clampi, fposmod, gdRound } from '../../gd/math.js';
import { Color } from '../../core/color.js';
import { tr, fmt } from '../../core/i18n.js';
import { GameState } from '../../autoload/game_state.js';
import { Chapters } from '../../scripts/chapters.js';
import { Palette } from '../../scripts/palette.js';

const State = Object.freeze({ LOCKED: 0, PASSED: 1, CURRENT: 2 });
const TEXTURE_FILTER_LINEAR_WITH_MIPMAPS = 4;

// Шаг по высоте между уровнями, размах волны от оси, уровней на период волны.
const STEP = 150.0, AMP = 170.0, PERIOD = 8.0;
// Поля: над последним показанным уровнем и под первым.
const PAD_TOP = 260.0, PAD_BOTTOM = 230.0;
// Сколько закрытых уровней видно выше текущего.
const AHEAD = 12;
// Диаметры: обычный кружок и текущий.
const NODE_D = 104.0, CURRENT_D = 132.0;
// Диск с обводкой занимает 240/256 стороны PNG; лицо над губой выше середины на FACE_Y_K·Ø.
const NODE_PNG_K = 256.0 / 240.0, FACE_Y_K = 0.036;
// Тень: круг Ø кружка цветом Palette.SHADE, ниже на SHADOW_K·Ø.
const SHADOW_K = 0.07;
// Губа плашки главы (и карточки главы, ChapterCard): темнее цвета лица на LIP_DARK.
const LIP_DARK = 0.3;
// Число: размер (доля Ø), обводка (доля размера), базовая линия ниже центра на DIGIT_BASE_K·размер; не шире DIGIT_ROOM_K·Ø.
const DIGIT_K = 0.42, DIGIT_OUTLINE_K = 0.24, DIGIT_BASE_K = 0.36, DIGIT_ROOM_K = 0.78;
// Дорога: ширина, пройденная часть и та, что впереди; точек на шаг между уровнями.
const ROAD_W = 34.0, ROAD_DONE = new Color(1, 1, 1, 0.34), ROAD_AHEAD = new Color(1, 1, 1, 0.14), ROAD_SAMPLES = 10;
// Текущий — зелёный главного действия.
const CURRENT_COLOR = Color.html('#2FCF78');
// Пройденные — цвета блоков этих площадей по кругу; картинки — в том же порядке.
const PASSED_AREAS = [2, 3, 4, 6, 8, 12, 7];
const PASSED_NAMES = ['red', 'orange', 'yellow', 'sky', 'blue', 'pink', 'magenta'];
// Пропущенный (21.3) — белая непрозрачная картинка; цвет — для обводки числа.
const SKIPPED_COLOR = Color.html('#B7A6F2');
// Закрытый — белая картинка с непрозрачностью LOCKED_ALPHA, без тени.
const LOCKED_ALPHA = 0.5;
// Замок: высота LOCK_K диаметра кружка, непрозрачность LOCK_ALPHA.
const LOCK_K = 0.5, LOCK_ALPHA = 1.0;
// Главы: добавка к шагу перед первым уровнем главы; плашка. Сессия 61: CHAPTER_GAP 120 -> 130 — последний уровень
// главы коронный, его корона (с CROWN_GAP) должна пройти под плашкой и у крупного текущего кружка под курсором.
const CHAPTER_GAP = 130.0, BANNER_H = 60.0, BANNER_FONT = 28, BANNER_PAD = 34.0, BANNER_MIN_W = 300.0;
const BANNER_DEPTH = 6.0, BANNER_SHADOW = 5.0, BANNER_RIM = new Color(1, 1, 1, 0.6), BANNER_RIM_W = 3.0, BANNER_LOCKED_ALPHA = 0.55;
// Плашка главы 1 — ниже середины уровня 1 на столько px.
const FIRST_BANNER_DROP = 135.0;
// Звёзды под кружком: размер, шаг по x, подъём средней, верх ниже низа кружка на STAR_DROP·размер.
const STAR_SIZE = 34.0, STAR_DX = 32.0, STAR_LIFT = 6.0, STAR_DROP = -0.3;
// Кольцо текущего: на сколько px расходится за PULSE_TIME, толщина, непрозрачность в начале.
const PULSE_GROW = 24.0, PULSE_TIME = 1.6, PULSE_W = 6.0, PULSE_ALPHA = 0.55;
const HOVER_SCALE = 1.06;
// Касание: допуск сдвига (px) и запас вокруг кружка.
const TAP_SLOP = 24.0, HIT_PAD = 8.0;
// Закрытый уровень вздрагивает: время, размах.
const SHAKE_TIME = 0.35, SHAKE_PX = 9.0;
// Корона (22.4, сессия 61) — картинка 166×128 (art/icons/crown.png, crown_locked.png) над кружком: ширина CROWN_W px
// (у всех кружков, и у крупного текущего), высота по CROWN_ASPECT; низ выше верхнего края кружка на CROWN_LIFT px
// (просвет, корона не касается кружка); без тени, как звёзды. Дорога от коронного уровня до следующего длиннее на
// CROWN_GAP: кружок выше сдвинут вбок всего на 50 px, и без добавки корона упёрлась бы в его звёзды. Зазоры по
// контуру картинок (тест map_crown): до звёзд кружка выше ≥ 3 px, до тени плашки главы ≥ 3 px; под курсором
// (всё ×HOVER_SCALE) — не касаются.
const CROWN_W = 36.0, CROWN_ASPECT = 128.0 / 166.0, CROWN_LIFT = 8.0, CROWN_GAP = 14.0;

const _tex = new Map();
const icon = (name) => {
  let t = _tex.get(name);
  if (!t) { t = preload(`res://assets/icons/${name}.png`); _tex.set(name, t); }
  return t;
};
let _font = null;

export class MapPath extends Control {
  static _gd_class = 'Control';
  static State = State;
  static STEP = STEP; static AMP = AMP; static PERIOD = PERIOD; static PAD_TOP = PAD_TOP; static PAD_BOTTOM = PAD_BOTTOM;
  static AHEAD = AHEAD; static NODE_D = NODE_D; static CURRENT_D = CURRENT_D; static NODE_PNG_K = NODE_PNG_K;
  static FACE_Y_K = FACE_Y_K; static SHADOW_K = SHADOW_K; static LIP_DARK = LIP_DARK; static DIGIT_K = DIGIT_K;
  static DIGIT_OUTLINE_K = DIGIT_OUTLINE_K; static DIGIT_BASE_K = DIGIT_BASE_K; static DIGIT_ROOM_K = DIGIT_ROOM_K;
  static ROAD_W = ROAD_W; static ROAD_DONE = ROAD_DONE; static ROAD_AHEAD = ROAD_AHEAD; static ROAD_SAMPLES = ROAD_SAMPLES;
  static CURRENT_COLOR = CURRENT_COLOR; static PASSED_AREAS = PASSED_AREAS; static SKIPPED_COLOR = SKIPPED_COLOR;
  static LOCKED_ALPHA = LOCKED_ALPHA; static LOCK_K = LOCK_K; static LOCK_ALPHA = LOCK_ALPHA;
  static CHAPTER_GAP = CHAPTER_GAP; static BANNER_H = BANNER_H; static BANNER_FONT = BANNER_FONT; static BANNER_PAD = BANNER_PAD;
  static BANNER_MIN_W = BANNER_MIN_W; static BANNER_DEPTH = BANNER_DEPTH; static BANNER_SHADOW = BANNER_SHADOW;
  static BANNER_RIM = BANNER_RIM; static BANNER_RIM_W = BANNER_RIM_W; static BANNER_LOCKED_ALPHA = BANNER_LOCKED_ALPHA;
  static FIRST_BANNER_DROP = FIRST_BANNER_DROP; static STAR_SIZE = STAR_SIZE; static STAR_DX = STAR_DX;
  static STAR_LIFT = STAR_LIFT; static STAR_DROP = STAR_DROP; static PULSE_GROW = PULSE_GROW; static PULSE_TIME = PULSE_TIME;
  static PULSE_W = PULSE_W; static PULSE_ALPHA = PULSE_ALPHA; static HOVER_SCALE = HOVER_SCALE; static TAP_SLOP = TAP_SLOP;
  static HIT_PAD = HIT_PAD; static SHAKE_TIME = SHAKE_TIME; static SHAKE_PX = SHAKE_PX;
  static CROWN_W = CROWN_W; static CROWN_ASPECT = CROWN_ASPECT; static CROWN_LIFT = CROWN_LIFT; static CROWN_GAP = CROWN_GAP;
  static get FONT() { return _font || (_font = preload('res://assets/fonts/nunito_black.ttf')); }
  static get STAR_ON() { return icon('star'); }
  static get STAR_OFF() { return icon('star_empty'); }
  static get CURRENT_TEX() { return icon('node_green'); }
  static get PASSED_TEX() { return PASSED_NAMES.map((n) => icon('node_' + n)); }
  static get LOCKED_TEX() { return icon('node_white'); }
  static get LOCK_TEX() { return icon('lock'); }
  static get CROWN_TEX() { return icon('crown'); }
  static get CROWN_LOCKED_TEX() { return icon('crown_locked'); }

  constructor() {
    super();
    this.level_pressed = new Signal();
    this.level_locked = new Signal();
    // Первый непройденный уровень, последний показанный, лучшие звёзды (Map уровень -> 0..3).
    this.current = 1;
    this.count = 1 + AHEAD;
    this.stars = new Map();
    // Пропущенные за рекламу (21.3): Map уровень -> true; пройденный (звёзды есть) пропущенным не рисуется.
    this.skipped = new Map();
    this.hovered = 0; // уровень под мышью (0 — нет)
    this.pulse = 0.0; // фаза кольца текущего 0..1
    // Точка нажатия на экране и кружок под ней (0 — касание отменено: увели дальше TAP_SLOP).
    this._press_at = new Vector2();
    this._press_level = 0;
    this._shake_level = 0;
    this._shake = 0.0;
    this._shake_tween = null;
    this._banner_boxes = [];
  }

  _ready() {
    this.mouse_filter = MOUSE_FILTER_PASS;
    // Картинки 128–256 px рисуются в 34–140 px: без mipmaps края обводки и звёзд рябят.
    this.texture_filter = TEXTURE_FILTER_LINEAR_WITH_MIPMAPS;
    // ScrollContainer двигает карту (position) — видимое окно сменилось, перерисовать.
    this.item_rect_changed.connect(() => this.queue_redraw(), this);
  }

  // current_ — GameState.level, stars_ — GameState.level_stars, skipped_ — GameState.level_skipped.
  setup(current_, stars_, skipped_ = new Map()) {
    this.current = Math.max(1, current_);
    this.stars = stars_;
    this.skipped = skipped_;
    this.count = this.current + AHEAD;
    this.custom_minimum_size = new Vector2(0.0, MapPath.total_height(this.count));
    this.queue_redraw();
  }

  static total_height(n) {
    return PAD_TOP + PAD_BOTTOM + MapPath.rise(Math.max(1, n));
  }

  // Высота точки дороги t (в «уровнях», 1 — уровень 1) над уровнем 1: по STEP на уровень, CHAPTER_GAP перед
  // первым уровнем каждой главы и CROWN_GAP после каждого коронного (сессия 61; внутри отрезка добавка растёт
  // линейно — дорога непрерывна).
  static rise(t) {
    const whole = Math.floor(t);
    let gaps = Chapters.starts_upto(whole);
    let crowns = whole >= 1 ? Math.floor((whole - 1) / Chapters.CROWN_EVERY) : 0; // коронных уровней ниже whole
    if (t > whole && Chapters.is_start(whole + 1)) gaps += t - whole;
    if (t > whole && Chapters.has_crown(whole)) crowns += t - whole;
    return (t - 1.0) * STEP + gaps * CHAPTER_GAP + crowns * CROWN_GAP;
  }

  // Наибольший уровень 1..n_max, чей кружок не выше высоты h над уровнем 1; 1 — если ниже.
  static level_below(h, n_max) {
    let lo = 1, hi = Math.max(1, n_max);
    while (lo < hi) {
      const mid = Math.floor((lo + hi + 1) / 2);
      if (MapPath.rise(mid) <= h) lo = mid; else hi = mid - 1;
    }
    return lo;
  }

  // Точка дороги в «уровнях» t (1 — середина первого кружка) на карте ширины w и высоты h.
  static road_point(t, w, h) {
    const k = t - 1.0;
    return new Vector2(w * 0.5 + AMP * Math.sin(k * TAU / PERIOD), h - PAD_BOTTOM - MapPath.rise(t));
  }

  // Высота карты: по уровням или больше, если контейнер растянул её на высокий экран.
  map_height() { return Math.max(this.size.y, MapPath.total_height(this.count)); }

  // Середина кружка уровня n.
  node_pos(n) { return MapPath.road_point(n, this.size.x, this.map_height()); }

  state_of(n) {
    if (n === this.current) return State.CURRENT;
    return n < this.current ? State.PASSED : State.LOCKED;
  }

  _stars_of(n) { return (this.stars.get(n) | 0); }

  // Пройденный уровень n пропущен за рекламу (21.3) и звёзд у него нет.
  is_skipped(n) {
    return this.state_of(n) === State.PASSED && this.skipped.has(n) && this._stars_of(n) === 0;
  }

  diameter(n) { return n === this.current ? CURRENT_D : NODE_D; }

  // Цвет кружка (от него обводка числа).
  node_color(n) {
    switch (this.state_of(n)) {
      case State.CURRENT: return CURRENT_COLOR.clone();
      case State.PASSED:
        if (this.is_skipped(n)) return SKIPPED_COLOR.clone();
        return Palette.color_for(PASSED_AREAS[(n - 1) % PASSED_AREAS.length]);
    }
    return new Color(1.0, 1.0, 1.0, LOCKED_ALPHA);
  }

  // Картинка кружка: текущий — зелёная, пройденные — PASSED_TEX по кругу, закрытые и пропущенные — белая.
  node_texture(n) {
    switch (this.state_of(n)) {
      case State.CURRENT: return MapPath.CURRENT_TEX;
      case State.PASSED:
        return this.is_skipped(n) ? MapPath.LOCKED_TEX : icon('node_' + PASSED_NAMES[(n - 1) % PASSED_NAMES.length]);
    }
    return MapPath.LOCKED_TEX;
  }

  // Кружок-картинка Ø d с центром c на холсте ci (вызывать из его _draw): диск — 240/256 стороны PNG.
  static draw_node_png(ci, tex, c, d, alpha = 1.0) {
    const side = d * NODE_PNG_K;
    ci.draw_texture_rect(tex, new Rect2(c.x - side * 0.5, c.y - side * 0.5, side, side), false, new Color(1, 1, 1, alpha));
  }

  // Уровень под точкой p (координаты карты) или 0.
  level_at(p) {
    const guess = MapPath.level_below(this.map_height() - PAD_BOTTOM - p.y, this.count);
    for (let n = guess - 1; n < guess + 3; n++) {
      if (n >= 1 && n <= this.count && p.distance_to(this.node_pos(n)) <= this.diameter(n) * 0.5 + HIT_PAD) return n;
    }
    return 0;
  }

  // Уровни, видимые в полосе карты top…bottom (с запасом в кружок): {x: нижний, y: верхний}.
  visible_range(top, bottom) {
    const base = this.map_height() - PAD_BOTTOM;
    const hi = MapPath.level_below(base - top + CURRENT_D, this.count) + 1;
    const lo = MapPath.level_below(base - bottom - CURRENT_D, this.count);
    return { x: clampi(lo, 1, this.count), y: clampi(hi, 1, this.count) };
  }

  // Уровень, чей кружок ближе всех к высоте y карты (тема фона главы посреди экрана — LevelMap).
  level_near(y) {
    const h = this.map_height() - PAD_BOTTOM - y;
    let n = MapPath.level_below(h, this.count);
    if (n < this.count && Math.abs(MapPath.rise(n + 1) - h) < Math.abs(MapPath.rise(n) - h)) n += 1;
    return n;
  }

  // Прокрутка, при которой кружок n стоит на доле at высоты окна view_h.
  scroll_for(n, view_h, at) {
    return Math.max(0, gdRound(this.node_pos(n).y - view_h * at));
  }

  // Видимая полоса карты: Vector2(верх, низ) в её координатах. scroll_top — значение прокрутки, если известно.
  view_band(scroll_top = -1.0) {
    const top = scroll_top < 0.0 ? -this.position.y : scroll_top;
    return new Vector2(top, top + this.get_parent_area_size().y);
  }

  _process(delta) {
    if (GameState.reduce_motion) {
      if (this.pulse !== 0.0) {
        this.pulse = 0.0;
        this.queue_redraw();
      }
      return;
    }
    this.pulse = fposmod(this.pulse + delta / PULSE_TIME, 1.0);
    const band = this.view_band();
    const y = this.node_pos(this.current).y;
    if (y > band.x - CURRENT_D && y < band.y + CURRENT_D) this.queue_redraw();
  }

  _notification(what) {
    if (what === NOTIFICATION_MOUSE_EXIT) this.set_hovered(0);
  }

  _gui_input(event) {
    if (event instanceof InputEventMouseButton && event.button_index === MOUSE_BUTTON_LEFT) {
      if (event.pressed) {
        this._press_at = event.global_position.clone();
        this._press_level = this.level_at(event.position);
      } else {
        const n = this.level_at(event.position);
        if (n > 0 && n === this._press_level && event.global_position.distance_to(this._press_at) <= TAP_SLOP) this.tap(n);
        this._press_level = 0;
      }
      return;
    }
    if (!(event instanceof InputEventMouseMotion)) return;
    if ((event.button_mask & MOUSE_BUTTON_MASK_LEFT) !== 0) {
      // Увели дальше допуска — это прокрутка: касание отменено, даже если палец вернётся на кружок.
      if (this._press_level > 0 && event.global_position.distance_to(this._press_at) > TAP_SLOP) this._press_level = 0;
      // Тянуть мышью (на сенсорном экране прокручивает сам ScrollContainer — не вдвое).
      const sc = this.get_parent();
      if (sc instanceof ScrollContainer) {
        if (!DisplayServer.is_touchscreen_available()) sc.scroll_vertical -= gdRound(event.relative.y);
      }
      return;
    }
    this.set_hovered(this.level_at(event.position));
  }

  // Касание кружка n: открытый — level_pressed, закрытый вздрагивает — level_locked.
  tap(n) {
    if (n < 1 || n > this.count) return;
    if (this.state_of(n) === State.LOCKED) {
      this.shake(n);
      this.level_locked.emit(n);
    } else {
      this.level_pressed.emit(n);
    }
  }

  set_hovered(n) {
    if (n === this.hovered) return;
    this.hovered = n;
    const open = n > 0 && this.state_of(n) !== State.LOCKED;
    this.mouse_default_cursor_shape = open ? CURSOR_POINTING_HAND : CURSOR_ARROW;
    this.queue_redraw();
  }

  shake(n) {
    if (GameState.reduce_motion) return;
    this._shake_level = n;
    if (this._shake_tween && this._shake_tween.is_valid()) this._shake_tween.kill();
    this._shake_tween = this.create_tween();
    this._shake_tween.tween_method((t) => this._set_shake(t), 0.0, 1.0, SHAKE_TIME);
  }

  _set_shake(t) {
    this._shake = t < 1.0 ? t : 0.0;
    this.queue_redraw();
  }

  // --- Рисование ------------------------------------------------------------------

  _draw() {
    const band = this.view_band();
    const r = this.visible_range(band.x, band.y);
    this._banner_used = 0;
    this._draw_road(r);
    this._draw_banners(r);
    for (let n = r.y; n >= r.x; n--) this._draw_node(n);
  }

  _draw_road(r) {
    const a = Math.max(1, r.x - 1);
    const b = Math.min(this.count, r.y + 1);
    if (b <= a) return;
    const h = this.map_height();
    const done = [], ahead = [];
    const n = (b - a) * ROAD_SAMPLES + 1;
    for (let i = 0; i < n; i++) {
      const t = a + i / ROAD_SAMPLES;
      const p = MapPath.road_point(t, this.size.x, h);
      if (t <= this.current + 0.001) done.push(p);
      if (t >= this.current - 0.001) ahead.push(p);
    }
    if (done.length >= 2) this.draw_polyline(done, ROAD_DONE, ROAD_W, true);
    if (ahead.length >= 2) this.draw_polyline(ahead, ROAD_AHEAD, ROAD_W, true);
  }

  _draw_node(n) {
    const st = this.state_of(n);
    let d = this.diameter(n);
    const c = this.node_pos(n);
    if (n === this._shake_level && this._shake > 0.0) c.x += Math.sin(this._shake * TAU * 3.0) * SHAKE_PX * (1.0 - this._shake);
    if (n === this.hovered && st !== State.LOCKED) d *= HOVER_SCALE;
    const rad = d * 0.5;
    if (st === State.LOCKED) {
      MapPath.draw_node_png(this, MapPath.LOCKED_TEX, c, d, LOCKED_ALPHA);
      this._draw_lock(c, d);
      if (Chapters.has_crown(n)) this._draw_crown(c, d, true, 1.0);
      return;
    }
    if (st === State.CURRENT && this.pulse > 0.0) {
      this.draw_arc(c, rad + PULSE_GROW * this.pulse, 0.0, TAU, 64, new Color(1, 1, 1, PULSE_ALPHA * (1.0 - this.pulse)), PULSE_W, true);
    }
    const col = this.node_color(n);
    this.draw_circle(new Vector2(c.x, c.y + d * SHADOW_K), rad, Palette.SHADE);
    MapPath.draw_node_png(this, this.node_texture(n), c, d);
    this._draw_number(n, new Vector2(c.x, c.y - d * FACE_Y_K), d, col.darkened(0.45));
    if (st === State.PASSED) this._draw_stars(c, rad, this._stars_of(n));
    if (Chapters.has_crown(n)) this._draw_crown(c, d, false, n === this.hovered ? HOVER_SCALE : 1.0);
  }

  // Прямоугольник короны над кружком с центром c и диаметром d (уже с учётом наведения); s — множитель наведения
  // (1 или HOVER_SCALE): корона CROWN_W·s, низ на CROWN_LIFT·s выше верхнего края кружка (22.4, сессия 61).
  static crown_rect(c, d, s = 1.0) {
    const w = CROWN_W * s, h = w * CROWN_ASPECT;
    return new Rect2(c.x - w * 0.5, c.y - d * 0.5 - CROWN_LIFT * s - h, w, h);
  }

  // Корона уровня-«вызова» (22.4): картинка над кружком (у закрытого уровня — бледная).
  _draw_crown(c, d, locked, s = 1.0) {
    this.draw_texture_rect(locked ? MapPath.CROWN_LOCKED_TEX : MapPath.CROWN_TEX, MapPath.crown_rect(c, d, s), false);
  }

  _draw_number(n, at, d, ink) {
    const font = MapPath.FONT;
    const text = String(n);
    let fs = gdRound(d * DIGIT_K);
    let tw = font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x;
    if (tw > d * DIGIT_ROOM_K) {
      fs = Math.floor(fs * d * DIGIT_ROOM_K / tw);
      tw = font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x;
    }
    const base = new Vector2(at.x - tw * 0.5, at.y + fs * DIGIT_BASE_K);
    this.draw_string_outline(font, base, text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, gdRound(fs * DIGIT_OUTLINE_K), ink);
    this.draw_string(font, base, text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, Color.WHITE);
  }

  _draw_stars(c, rad, got) {
    for (let i = 0; i < 3; i++) this.draw_texture_rect(i < got ? MapPath.STAR_ON : MapPath.STAR_OFF, MapPath.star_rect(c, rad, i), false);
  }

  // Звезда i (0..2) под кружком с центром c и радиусом rad; средняя чуть выше (тест короны — map_crown).
  static star_rect(c, rad, i) {
    const x = c.x + (i - 1) * STAR_DX - STAR_SIZE * 0.5;
    const y = c.y + rad + STAR_DROP * STAR_SIZE - (i === 1 ? STAR_LIFT : 0.0);
    return new Rect2(x, y, STAR_SIZE, STAR_SIZE);
  }

  // Плашки глав, начинающихся в видимых уровнях r (и следующей за ними).
  _draw_banners(r) {
    const last = Math.min(this.count, r.y + 1);
    for (let n = r.x; n <= last; n++) {
      if (Chapters.is_start(n)) this._draw_banner(n);
    }
  }

  // Середина плашки главы, начинающейся с уровня n: посреди зазора перед ним, у главы 1 — под уровнем 1.
  banner_pos(n) {
    const h = this.map_height();
    if (n <= 1) return new Vector2(this.size.x * 0.5, h - PAD_BOTTOM + FIRST_BANNER_DROP);
    const y = h - PAD_BOTTOM - (MapPath.rise(n - 1) + MapPath.rise(n)) * 0.5;
    return new Vector2(this.size.x * 0.5, y);
  }

  // Текст плашки главы, начинающейся с уровня n: «ГЛАВА 4 · ЛУНА».
  banner_text(n) {
    return fmt(tr(Chapters.HEAD), Chapters.number_of(n), tr(Chapters.name_of(n)));
  }

  // Ширина плашки под текст: поля BANNER_PAD, не уже BANNER_MIN_W и не шире карты без полей.
  banner_width(text) {
    const tw = MapPath.FONT.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, BANNER_FONT).x;
    return clampf(tw + 2.0 * BANNER_PAD, BANNER_MIN_W, Math.max(BANNER_MIN_W, this.size.x - 40.0));
  }

  // Три стиля (тень, губа, лицо) для очередной плашки кадра: draw_style_box хранит стиль по ссылке.
  _boxes() {
    const i = this._banner_used++;
    if (!this._banner_boxes[i]) {
      const mk = () => { const b = new StyleBoxFlat(); b.set_corner_radius_all(gdRound(BANNER_H * 0.5)); b.anti_aliasing = true; return b; };
      this._banner_boxes[i] = [mk(), mk(), mk()];
    }
    return this._banner_boxes[i];
  }

  // Плашка-«конфета» главы: тень SHADE, губа темнее цвета на LIP_DARK, лицо — цвет «верх» темы главы, белая
  // рамка, белый текст с обводкой темнее(цвет, 0,45). Закрытая глава (n > current) — BANNER_LOCKED_ALPHA.
  _draw_banner(n) {
    const font = MapPath.FONT;
    const text = this.banner_text(n);
    const w = this.banner_width(text);
    const c = this.banner_pos(n);
    const col = Chapters.theme_of(n).top;
    const a = n > this.current ? BANNER_LOCKED_ALPHA : 1.0;
    const face = new Rect2(c.x - w * 0.5, c.y - BANNER_H * 0.5 - BANNER_DEPTH * 0.5, w, BANNER_H);
    const [shade, lip, box] = this._boxes();
    shade.set_border_width_all(0);
    shade.bg_color = new Color(Palette.SHADE.r, Palette.SHADE.g, Palette.SHADE.b, Palette.SHADE.a * a);
    this.draw_style_box(shade, new Rect2(face.position.x, face.position.y + BANNER_DEPTH + BANNER_SHADOW, face.size.x, face.size.y));
    const dark = col.darkened(LIP_DARK);
    lip.set_border_width_all(0);
    lip.bg_color = new Color(dark.r, dark.g, dark.b, a);
    this.draw_style_box(lip, new Rect2(face.position.x, face.position.y + BANNER_DEPTH, face.size.x, face.size.y));
    box.bg_color = new Color(col.r, col.g, col.b, a);
    box.border_color = new Color(BANNER_RIM.r, BANNER_RIM.g, BANNER_RIM.b, BANNER_RIM.a * a);
    box.set_border_width_all(gdRound(BANNER_RIM_W));
    this.draw_style_box(box, face);
    let tw = font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, BANNER_FONT).x;
    let fs = BANNER_FONT;
    if (tw > w - 2.0 * BANNER_PAD) {
      fs = Math.floor(BANNER_FONT * (w - 2.0 * BANNER_PAD) / tw);
      tw = font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x;
    }
    const fc = face.get_center();
    const base = new Vector2(fc.x - tw * 0.5, fc.y + fs * DIGIT_BASE_K);
    const ink = col.darkened(0.45);
    this.draw_string_outline(font, base, text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, gdRound(fs * DIGIT_OUTLINE_K),
      new Color(ink.r, ink.g, ink.b, a));
    this.draw_string(font, base, text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, new Color(1, 1, 1, a));
  }

  // Замок (картинка-«конфета» с обводкой) по центру закрытого кружка.
  _draw_lock(c, d) {
    const side = d * LOCK_K * 256.0 / 240.0;
    this.draw_texture_rect(MapPath.LOCK_TEX, new Rect2(c.x - side * 0.5, c.y - side * 0.5, side, side), false,
      new Color(1, 1, 1, LOCK_ALPHA));
  }
}

register_script('res://scenes/map/map_path.gd', MapPath);
