// Порт scenes/game/chapter_card.gd (class_name ChapterCard extends Control): карточка начала главы (19.5d,
// docs/STYLE.md 11.6). Первый уровень главы 2 и дальше, пока он не пройден (это текущий уровень игрока), — один раз
// за сцену игры (wanted): над серединой поля «конфета» цвета «верх» темы главы — «ГЛАВА N» мелко, название крупно
// и идея главы (Chapters.idea_of) строкой ниже, если она есть. Появляется толчком (×POP_FROM -> 1, прозрачность
// 0 -> 1), держится HOLD (с идеей — HOLD_IDEA), уходит вверх на RISE с растворением. Нажатий не ловит: любое
// нажатие убирает её раньше (Game._input -> dismiss). «Меньше движения» — только прозрачность. Рисует себя в _draw,
// как плашки глав MapPath (материал «конфеты», текст с обводкой).
// Отличия от GDScript: NOTIFICATION_TRANSLATION_CHANGED — через TranslationServer.changed (как в menu.js);
// MapPath ещё не перенесён — его LIP_DARK / DIGIT_OUTLINE_K / DIGIT_BASE_K повторены здесь (MAP_* ниже, сверить
// при переносе map_path.gd); draw_style_box запоминает стиль по ссылке, поэтому у тени, губы и лица — свои StyleBoxFlat.
import { Control, MOUSE_FILTER_IGNORE, HORIZONTAL_ALIGNMENT_LEFT } from '../../gd/control.js';
import { StyleBoxFlat, preload } from '../../gd/resources.js';
import { register_script } from '../../gd/scene.js';
import { NOTIFICATION_TRANSLATION_CHANGED } from '../../gd/node.js';
import { InputEventMouseButton, InputEventScreenTouch, InputEventKey } from '../../gd/input.js';
import { Vector2, Rect2, clampf, gdRound } from '../../gd/math.js';
import { TRANS_BACK, TRANS_QUAD, EASE_IN, EASE_OUT } from '../../gd/tween.js';
import { Color } from '../../core/color.js';
import { tr, fmt, TranslationServer } from '../../core/i18n.js';
import { GameState } from '../../autoload/game_state.js';
import { Chapters } from '../../scripts/chapters.js';
import { Palette } from '../../scripts/palette.js';

const HEAD = 'ГЛАВА %d'; // msgid
// Лицо: ширина (не шире места поля без SIDE с боков), поля текста, скругление, губа вниз (темнее цвета на
// MapPath.LIP_DARK), тень Palette.SHADE ниже губы ещё на SHADOW, белая рамка.
const W = 600.0, SIDE = 20.0, PAD = 24.0, RADIUS = 36.0, DEPTH = 8.0, SHADOW = 6.0;
const RIM = new Color(1, 1, 1, 0.6), RIM_W = 3.0;
// Шрифт Nunito 1000 (как числа и плашки карты): «ГЛАВА N» (белый HEAD_ALPHA), название, идея.
const HEAD_FONT = 28, NAME_FONT = 60, IDEA_FONT = 26, HEAD_ALPHA = 0.8;
// Ряды сверху вниз: поле TOP, «ГЛАВА N», GAP, название, (IDEA_GAP, идея), поле BOTTOM.
const TOP = 18.0, HEAD_ROW = 32.0, GAP = 4.0, NAME_ROW = 66.0, IDEA_GAP = 6.0, IDEA_ROW = 30.0, BOTTOM = 22.0;
// Движение, с: пауза после начала уровня, толчок, держится, уход.
const IN_DELAY = 0.2, POP_FROM = 0.7, POP_TIME = 0.35, FADE_IN = 0.15, HOLD = 1.8, HOLD_IDEA = 2.6, RISE = 40.0, FADE_OUT = 0.3;
// Из scenes/map/map_path.gd (ещё не перенесён).
const MAP_LIP_DARK = 0.3, MAP_DIGIT_OUTLINE_K = 0.24, MAP_DIGIT_BASE_K = 0.36;
let _font = null;

export class ChapterCard extends Control {
  static _gd_class = 'Control';
  static HEAD = HEAD; static W = W; static SIDE = SIDE; static PAD = PAD; static RADIUS = RADIUS; static DEPTH = DEPTH;
  static SHADOW = SHADOW; static RIM = RIM; static RIM_W = RIM_W; static HEAD_FONT = HEAD_FONT; static NAME_FONT = NAME_FONT;
  static IDEA_FONT = IDEA_FONT; static HEAD_ALPHA = HEAD_ALPHA; static TOP = TOP; static HEAD_ROW = HEAD_ROW; static GAP = GAP;
  static NAME_ROW = NAME_ROW; static IDEA_GAP = IDEA_GAP; static IDEA_ROW = IDEA_ROW; static BOTTOM = BOTTOM;
  static IN_DELAY = IN_DELAY; static POP_FROM = POP_FROM; static POP_TIME = POP_TIME; static FADE_IN = FADE_IN;
  static HOLD = HOLD; static HOLD_IDEA = HOLD_IDEA; static RISE = RISE; static FADE_OUT = FADE_OUT;
  static MAP_LIP_DARK = MAP_LIP_DARK; static MAP_DIGIT_OUTLINE_K = MAP_DIGIT_OUTLINE_K; static MAP_DIGIT_BASE_K = MAP_DIGIT_BASE_K;
  static get FONT() { return _font || (_font = preload('res://assets/fonts/nunito_black.ttf')); }

  constructor() {
    super();
    this.level = 0;
    this.head = '';
    this.title = '';
    this.idea = '';
    this.color = new Color(1, 1, 1, 1);
    this._area = new Rect2();
    this._lift = 0.0;
    this._tween = null;
    this._hiding = false;
    const box = () => { const b = new StyleBoxFlat(); b.set_corner_radius_all(gdRound(RADIUS)); b.anti_aliasing = true; return b; };
    this._shade_box = box();
    this._lip_box = box();
    this._box = box();
    this.mouse_filter = MOUSE_FILTER_IGNORE;
    this.visible = false;
    TranslationServer.changed.connect(() => this._notification(NOTIFICATION_TRANSLATION_CHANGED), this);
  }

  // Нужна ли карточка на уровне n: обычный уровень (own — не ежедневная и не «Лаборатория»), начало главы 2 и
  // дальше, ещё не пройден (n — текущий уровень игрока current) и в этой сцене для него карточки не было (shown —
  // последний уровень с карточкой). «Заново» и переигровка с карты карточку не повторяют.
  static wanted(n, current, own, shown) {
    return own && n > 1 && Chapters.is_start(n) && n === current && n !== shown;
  }

  // Нажатие (мышь, касание, клавиша) — карточка уходит раньше.
  static is_press(event) {
    if (event instanceof InputEventMouseButton || event instanceof InputEventScreenTouch || event instanceof InputEventKey) {
      return event.is_pressed() && !event.is_echo();
    }
    return false;
  }

  // Язык сменился, пока карточка видна, — тексты на новом языке.
  _notification(what) {
    if (what === NOTIFICATION_TRANSLATION_CHANGED && this.visible && this.level > 0) {
      this._set_texts(this.level);
      this._fit();
    }
  }

  // Место поля от раскладки: карточка — по его центру. r — Rect2 или прямоугольник GameLayout {x, y, w, h}.
  place(r) {
    this._area = r instanceof Rect2 ? r.clone() : new Rect2(r.x, r.y, r.w, r.h);
    this._fit();
  }

  card_width() {
    if (this._area.size.x <= 0.0) return W;
    return clampf(this._area.size.x - 2.0 * SIDE, 0.0, W);
  }

  // Высота лица (без губы и тени).
  card_height() {
    let h = TOP + HEAD_ROW + GAP + NAME_ROW + BOTTOM;
    if (this.idea !== '') h += IDEA_GAP + IDEA_ROW;
    return h;
  }

  hold_time() { return this.idea === '' ? HOLD : HOLD_IDEA; }

  // Сколько карточка на экране от начала уровня до конца ухода (без нажатий).
  total_time() { return IN_DELAY + Math.max(FADE_IN, POP_TIME) + this.hold_time() + FADE_OUT; }

  // Видна и ещё не уходит.
  is_shown() { return this.visible && !this._hiding; }

  // Показать карточку главы уровня n (тексты — на текущем языке).
  show_chapter(n) {
    this.clear();
    this.level = n;
    this._set_texts(n);
    this.color = Chapters.theme_of(n).top.clone();
    this._fit();
    this.visible = true;
    this._set_alpha(0.0);
    const calm = GameState.reduce_motion;
    this.scale = calm ? Vector2.ONE : new Vector2(POP_FROM, POP_FROM);
    this.queue_redraw();
    const t = this._tween = this.create_tween();
    t.tween_interval(IN_DELAY);
    t.tween_property(this, 'modulate:a', 1.0, FADE_IN);
    if (!calm) t.parallel().tween_property(this, 'scale', Vector2.ONE, POP_TIME).set_trans(TRANS_BACK).set_ease(EASE_OUT);
    t.tween_interval(this.hold_time());
    t.tween_callback(() => this._hide());
  }

  _set_texts(n) {
    this.head = fmt(tr(HEAD), Chapters.number_of(n));
    this.title = tr(Chapters.name_of(n));
    const id = Chapters.idea_of(n);
    this.idea = id ? tr(id) : '';
  }

  // Убрать раньше (нажатие игрока): уход вверх с растворением.
  dismiss() {
    if (!this.visible || this._hiding) return;
    if (this._tween && this._tween.is_valid()) this._tween.kill();
    this._hide();
  }

  // Сразу спрятать (новый уровень, победа).
  clear() {
    if (this._tween && this._tween.is_valid()) this._tween.kill();
    this._tween = null;
    this._on_hidden();
  }

  _hide() {
    this._hiding = true;
    this.scale = Vector2.ONE;
    const t = this._tween = this.create_tween().set_parallel();
    t.tween_property(this, 'modulate:a', 0.0, FADE_OUT);
    if (!GameState.reduce_motion) {
      t.tween_method((v) => this._set_lift(v), this._lift, RISE, FADE_OUT).set_trans(TRANS_QUAD).set_ease(EASE_IN);
    }
    t.chain().tween_callback(() => this._on_hidden());
  }

  _on_hidden() {
    this._hiding = false;
    this.visible = false;
    this._set_alpha(1.0);
    this.scale = Vector2.ONE;
    this._set_lift(0.0);
  }

  _set_alpha(a) { const m = this.modulate.clone(); m.a = a; this.modulate = m; }

  _set_lift(v) {
    this._lift = v;
    this._fit();
  }

  _fit() {
    const w = this.card_width(), h = this.card_height();
    this.size = new Vector2(w, h + DEPTH + SHADOW);
    this.pivot_offset = new Vector2(w, h).mul(0.5);
    const c = this._area.size.x > 0.0 ? this._area.get_center() : new Vector2(w, h).mul(0.5);
    this.position = c.sub(new Vector2(w, h + DEPTH).mul(0.5)).sub(new Vector2(0.0, this._lift));
    this.queue_redraw();
  }

  // Размер шрифта строки text: не шире лица без PAD с боков (иначе ужимается).
  font_size_for(text, fs) {
    const room = this.card_width() - 2.0 * PAD;
    const tw = ChapterCard.FONT.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x;
    if (tw > room && tw > 0.0) return Math.floor(fs * room / tw);
    return fs;
  }

  _draw() {
    const w = this.size.x;
    const face = new Rect2(0.0, 0.0, w, this.card_height());
    this._shade_box.set_border_width_all(0);
    this._shade_box.bg_color = Palette.SHADE.clone();
    this.draw_style_box(this._shade_box, new Rect2(new Vector2(0.0, DEPTH + SHADOW), face.size));
    this._lip_box.set_border_width_all(0);
    this._lip_box.bg_color = this.color.darkened(MAP_LIP_DARK);
    this.draw_style_box(this._lip_box, new Rect2(new Vector2(0.0, DEPTH), face.size));
    this._box.bg_color = this.color.clone();
    this._box.border_color = RIM.clone();
    this._box.set_border_width_all(gdRound(RIM_W));
    this.draw_style_box(this._box, face);
    const ink = this.color.darkened(0.45);
    let y = TOP;
    this._text(this.head, HEAD_FONT, y + HEAD_ROW * 0.5, new Color(1, 1, 1, HEAD_ALPHA), ink);
    y += HEAD_ROW + GAP;
    this._text(this.title, NAME_FONT, y + NAME_ROW * 0.5, new Color(1, 1, 1, 1), ink);
    if (this.idea !== '') {
      y += NAME_ROW + IDEA_GAP;
      this._text(this.idea, IDEA_FONT, y + IDEA_ROW * 0.5, new Color(1, 1, 1, 1), ink);
    }
  }

  // Строка по центру лица, середина заглавных — на высоте cy (как числа кружков карты), белая с обводкой ink.
  _text(text, fs0, cy, col, ink) {
    const font = ChapterCard.FONT;
    const fs = this.font_size_for(text, fs0);
    const tw = font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x;
    const base = new Vector2((this.size.x - tw) * 0.5, cy + fs * MAP_DIGIT_BASE_K);
    this.draw_string_outline(font, base, text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, gdRound(fs * MAP_DIGIT_OUTLINE_K),
      new Color(ink.r, ink.g, ink.b, col.a));
    this.draw_string(font, base, text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, col);
  }
}

register_script('res://scenes/game/chapter_card.gd', ChapterCard);
