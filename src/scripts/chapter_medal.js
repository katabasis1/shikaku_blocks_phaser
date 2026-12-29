// Сессия 62 (22.3, только порт — в Godot нет): медальон главы — окно «Глава пройдена» (ChapterPanel) и альбом
// (AlbumPanel). Круглая «конфета», как плашки глав карты: тень Palette.SHADE, губа темнее цвета на LIP_DARK
// (MapPath.LIP_DARK), лицо с белой рамкой. Пройденная (State.DONE) — цвет «верх» темы главы, номер главы белым с
// обводкой, над кругом — корона карты (crown.png) с просветом; текущая (CURRENT) — лицо бледнее (цвет, осветлённый
// на PALE), вместо номера «k/длина» (пройдено в главе); закрытая (LOCKED) — белая полупрозрачная, как закрытые
// кружки карты, с замком. fresh — красная точка (badge.png) справа сверху: новое в альбоме, ещё не просмотренное.
// Размер: диаметр d; узел — d × height_for(d) (корона сверху, губа и тень снизу). Рисует себя в _draw;
// draw_style_box запоминает стиль по ссылке — у тени, губы и лица свои StyleBoxFlat.
import { Control, MOUSE_FILTER_IGNORE, HORIZONTAL_ALIGNMENT_LEFT } from '../gd/control.js';
import { StyleBoxFlat, preload } from '../gd/resources.js';
import { register_script } from '../gd/scene.js';
import { Vector2, Rect2, gdRound } from '../gd/math.js';
import { Color } from '../core/color.js';
import { Palette } from './palette.js';

export const MedalState = Object.freeze({ DONE: 0, CURRENT: 1, LOCKED: 2 });
// Доли диаметра: губа, тень под губой, рамка; корона — ширина, просвет до круга; номер и «k/длина» — размер шрифта,
// обводка (доля размера), базовая линия ниже центра (доля размера), не шире ROOM_K диаметра; замок — сторона.
const DEPTH_K = 0.06, SHADOW_K = 0.05, RIM_K = 0.03, CROWN_K = 0.46, CROWN_GAP_K = 0.05, CROWN_ASPECT = 128.0 / 166.0;
const DIGIT_K = 0.46, PROGRESS_K = 0.27, OUTLINE_K = 0.24, BASE_K = 0.36, ROOM_K = 0.78, LOCK_K = 0.5;
// Губа темнее лица, обводка текста темнее цвета главы на INK_DARK; бледность текущей.
const LIP_DARK = 0.3, INK_DARK = 0.45, PALE = 0.55;
// Закрытая — белая с непрозрачностью LOCKED_ALPHA (как MapPath.LOCKED_ALPHA), тень — ×LOCKED_SHADE.
const LOCKED_ALPHA = 0.5, LOCKED_SHADE = 0.5;
const RIM = new Color(1, 1, 1, 0.6);
// Красная точка: сторона (доля диаметра), центр — на окружности под 45° справа сверху.
const DOT_K = 0.3;

const _tex = new Map();
const icon = (name) => {
  let t = _tex.get(name);
  if (!t) { t = preload(`res://assets/icons/${name}.png`); _tex.set(name, t); }
  return t;
};
let _font = null;

export class ChapterMedal extends Control {
  static _gd_class = 'Control';
  static State = MedalState;
  static DEPTH_K = DEPTH_K; static SHADOW_K = SHADOW_K; static RIM_K = RIM_K; static CROWN_K = CROWN_K;
  static CROWN_GAP_K = CROWN_GAP_K; static CROWN_ASPECT = CROWN_ASPECT; static DIGIT_K = DIGIT_K;
  static PROGRESS_K = PROGRESS_K; static ROOM_K = ROOM_K; static LOCK_K = LOCK_K; static PALE = PALE;
  static LOCKED_ALPHA = LOCKED_ALPHA; static DOT_K = DOT_K;
  static get FONT() { return _font || (_font = preload('res://assets/fonts/nunito_black.ttf')); }

  // Высота короны над кругом (с просветом) и полная высота узла для диаметра d.
  static crown_room(d) { return d * CROWN_K * CROWN_ASPECT + d * CROWN_GAP_K; }
  static height_for(d) { return ChapterMedal.crown_room(d) + d * (1.0 + DEPTH_K + SHADOW_K); }

  constructor(d = 96.0) {
    super();
    this.chapter = 1;
    this.state = MedalState.LOCKED;
    this.color = new Color(1, 1, 1, 1);
    this.progress = ''; // «k/длина» текущей
    this.fresh = false;
    this.d = d;
    const box = () => { const b = new StyleBoxFlat(); b.anti_aliasing = true; return b; };
    this._shade_box = box();
    this._lip_box = box();
    this._box = box();
    this.mouse_filter = MOUSE_FILTER_IGNORE;
    this.set_diameter(d);
  }

  set_diameter(d) {
    this.d = d;
    this.custom_minimum_size = new Vector2(d, ChapterMedal.height_for(d));
    this.size = this.custom_minimum_size.clone();
    this.queue_redraw();
  }

  // Показать главу c: state — MedalState, color — цвет «верх» её темы, progress — «k/длина» (у текущей).
  set_chapter(c, state, color, progress = '', fresh = false) {
    this.chapter = c;
    this.state = state;
    this.color = color.clone();
    this.progress = progress;
    this.fresh = fresh;
    this.queue_redraw();
  }

  // Круг (без губы и тени) в координатах узла: по центру ширины, ниже короны.
  circle_rect() {
    const d = this.d;
    return new Rect2((this.size.x - d) * 0.5, ChapterMedal.crown_room(d), d, d);
  }

  // Цвет лица: пройденная — цвет главы, текущая — бледнее, закрытая — белая полупрозрачная.
  face_color() {
    if (this.state === MedalState.DONE) return this.color.clone();
    if (this.state === MedalState.CURRENT) return this.color.lightened(PALE);
    return new Color(1, 1, 1, LOCKED_ALPHA);
  }

  // Текст в круге: номер у пройденной, «k/длина» у текущей, у закрытой — нет (замок).
  label_text() {
    if (this.state === MedalState.DONE) return String(this.chapter);
    if (this.state === MedalState.CURRENT) return this.progress;
    return '';
  }

  // Размер шрифта текста: DIGIT_K / PROGRESS_K диаметра, не шире ROOM_K диаметра.
  font_size_for(text) {
    const d = this.d;
    let fs = Math.max(1, gdRound(d * (this.state === MedalState.DONE ? DIGIT_K : PROGRESS_K)));
    const tw = ChapterMedal.FONT.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x;
    if (tw > d * ROOM_K && tw > 0.0) fs = Math.max(1, Math.floor(fs * d * ROOM_K / tw));
    return fs;
  }

  // Прямоугольник короны (только у пройденной): по центру над кругом, с просветом CROWN_GAP_K·d.
  crown_rect() {
    const d = this.d, c = this.circle_rect();
    const cw = d * CROWN_K, ch = cw * CROWN_ASPECT;
    return new Rect2(c.get_center().x - cw * 0.5, c.position.y - d * CROWN_GAP_K - ch, cw, ch);
  }

  _draw() {
    const d = this.d;
    const c = this.circle_rect();
    const locked = this.state === MedalState.LOCKED;
    const rad = gdRound(d * 0.5);
    for (const b of [this._shade_box, this._lip_box, this._box]) b.set_corner_radius_all(rad);
    const depth = d * DEPTH_K, shadow = d * SHADOW_K;
    const sh = Palette.SHADE.clone();
    if (locked) sh.a *= LOCKED_SHADE;
    this._shade_box.set_border_width_all(0);
    this._shade_box.bg_color = sh;
    this.draw_style_box(this._shade_box, new Rect2(c.position.x, c.position.y + depth + shadow, d, d));
    const face = this.face_color();
    const lip = locked ? new Color(1, 1, 1, LOCKED_ALPHA * 0.8) : face.darkened(LIP_DARK);
    this._lip_box.set_border_width_all(0);
    this._lip_box.bg_color = lip;
    this.draw_style_box(this._lip_box, new Rect2(c.position.x, c.position.y + depth, d, d));
    this._box.bg_color = face;
    this._box.border_color = RIM.clone();
    this._box.set_border_width_all(Math.max(1, gdRound(d * RIM_K)));
    this.draw_style_box(this._box, c);
    const center = c.get_center();
    if (locked) {
      const side = d * LOCK_K * 256.0 / 240.0;
      this.draw_texture_rect(icon('lock'), new Rect2(center.x - side * 0.5, center.y - side * 0.5, side, side), false);
    } else {
      const text = this.label_text();
      const fs = this.font_size_for(text);
      const font = ChapterMedal.FONT;
      const tw = font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x;
      const base = new Vector2(center.x - tw * 0.5, center.y + fs * BASE_K);
      const ink = this.color.darkened(INK_DARK);
      this.draw_string_outline(font, base, text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, gdRound(fs * OUTLINE_K), ink);
      this.draw_string(font, base, text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, new Color(1, 1, 1, 1));
    }
    if (this.state === MedalState.DONE) this.draw_texture_rect(icon('crown'), this.crown_rect(), false);
    if (this.fresh) {
      const s = d * DOT_K, k = Math.SQRT1_2 * d * 0.5;
      this.draw_texture_rect(icon('badge'), new Rect2(center.x + k - s * 0.5, center.y - k - s * 0.5, s, s), false);
    }
  }
}

register_script('res://scripts/chapter_medal.gd', ChapterMedal);
