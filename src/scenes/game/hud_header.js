// Порт scenes/game/hud_header.gd (class_name HudHeader extends Control): середина шапки игры (STYLE 3 и 13) —
// «УРОВЕНЬ N» и счёт со звездой. Заголовок — Nunito 1000, белый, обводка INK 0,13·размер, тень DEEP 67 % вниз на
// 0,12·размер; счёт — #FFE45C, обводка INK 0,13·размер, тень DEEP 59 % вниз на 0,1·размер; слева звезда star.png
// (видимая ширина 1,05·размер, тень по форме — TexShadow), строка «звезда + число» по центру.
// Центры строк и размеры шрифта задаёт раскладка (configure из Game.apply_layout); длинный заголовок ужимается.
// Статические format_score / layout_score_row / style_label — общие: ими же оформлены меню и окно победы.
import { Control, HORIZONTAL_ALIGNMENT_LEFT } from '../../gd/control.js';
import { register_script } from '../../gd/scene.js';
import { Vector2, gdRound } from '../../gd/math.js';
import { Color } from '../../core/color.js';
import { TranslationServer, tr, fmt } from '../../core/i18n.js';
import { Palette } from '../../scripts/palette.js';
import { TexShadow } from '../../scripts/tex_shadow.js';

// Обводка и тень — доли размера шрифта.
const TITLE_OUTLINE = 0.13;
const TITLE_SHADOW = 0.12;
const TITLE_SHADOW_ALPHA = 0.67;
const SCORE_OUTLINE = 0.13;
const SCORE_SHADOW = 0.1;
const SCORE_SHADOW_ALPHA = 0.59;
// Заголовок не мельче этого при ужатии по ширине.
const TITLE_MIN_SIZE = 24;
// Звезда: видимая ширина — доля размера шрифта счёта; в star.png звезда занимает 240 из 256 px.
const STAR_W = 1.05;
const STAR_FIT = 240.0 / 256.0;
// Строка счёта (доли размера шрифта): квадрат PNG звезды — через STAR_X от левого края строки, число — через
// TEXT_X; середина звезды выше середины строки на STAR_RISE.
const STAR_X = 0.04;
const TEXT_X = 1.45;
const STAR_RISE = 0.105;
// Тень звезды (STYLE 7): вниз 0,14 R, размытие 0,18 R, #5A2A00 35 %; R = 0,6·размер шрифта.
const STAR_R = 0.6;
const STAR_SHADOW = new Color(0.353, 0.165, 0.0);
const STAR_SHADOW_ALPHA = 0.35;

export class HudHeader extends Control {
  static _gd_class = 'Control';
  static TITLE_OUTLINE = TITLE_OUTLINE; static TITLE_SHADOW = TITLE_SHADOW; static TITLE_SHADOW_ALPHA = TITLE_SHADOW_ALPHA;
  static SCORE_OUTLINE = SCORE_OUTLINE; static SCORE_SHADOW = SCORE_SHADOW; static SCORE_SHADOW_ALPHA = SCORE_SHADOW_ALPHA;
  static TITLE_MIN_SIZE = TITLE_MIN_SIZE; static STAR_W = STAR_W; static STAR_FIT = STAR_FIT;
  static STAR_X = STAR_X; static TEXT_X = TEXT_X; static STAR_RISE = STAR_RISE;
  static STAR_R = STAR_R; static STAR_SHADOW = STAR_SHADOW; static STAR_SHADOW_ALPHA = STAR_SHADOW_ALPHA;

  constructor() {
    super();
    this.level_label = null; this.star = null; this.score_label = null;
    // Размеры шрифта и центры строк по высоте (px от верха узла) — из раскладки.
    this.title_size = 50;
    this.score_size = 38;
    this.title_y = 34.0;
    this.score_y = 88.0;
    this.star_shadow = null;
  }

  _ready() {
    this.level_label = this.get_node('LevelLabel');
    this.star = this.get_node('StarIcon');
    this.score_label = this.get_node('ScoreLabel');
    this.star_shadow = TexShadow.attach(this.star, Vector2.ZERO, 0.0, STAR_SHADOW, STAR_SHADOW_ALPHA);
    this.resized.connect(() => this.relayout(), this);
    this.relayout();
  }

  // Размеры шрифтов и центры строк для раскладки (портрет / альбом).
  configure(title_size_, score_size_, title_y_, score_y_) {
    this.title_size = title_size_;
    this.score_size = score_size_;
    this.title_y = title_y_;
    this.score_y = score_y_;
    this.relayout();
  }

  // Номер уровня и счёт; title — свой заголовок вместо «УРОВЕНЬ N» (уже переведённый: ежедневная задача, 18.1f).
  show_values(level, score, title = '') {
    this.level_label.text = title !== '' ? title : fmt(tr('УРОВЕНЬ %d'), level);
    this.score_label.text = HudHeader.format_score(score);
    this.relayout();
  }

  // Счёт с разделителем разрядов, как в стиль-кадре («2 340»): по-русски неразрывный пробел, по-английски запятая,
  // по-турецки точка.
  static format_score(n) {
    n = Math.trunc(n);
    let digits = String(Math.abs(n));
    let sep = '\u00A0';
    const locale = TranslationServer.get_locale();
    if (locale.startsWith('en')) sep = ',';
    else if (['tr', 'es', 'pt', 'de', 'it'].some((l) => locale.startsWith(l))) sep = '.'; // сессия 26: es, pt — точка; fr — пробел; сессия 30: de, it — точка
    let out = '';
    while (digits.length > 3) {
      out = sep + digits.slice(-3) + out;
      digits = digits.slice(0, digits.length - 3);
    }
    return (n < 0 ? '-' : '') + digits + out;
  }

  // Размер шрифта заголовка: из раскладки или меньше, если текст с обводкой не влезает по ширине.
  fitted_title_size() {
    const font = this.level_label.get_theme_font('font');
    const tw = font.get_string_size(this.level_label.text, HORIZONTAL_ALIGNMENT_LEFT, -1, this.title_size).x;
    const room = this.size.x - 2.0 * TITLE_OUTLINE * this.title_size;
    if (tw <= room || tw <= 0.0) return this.title_size;
    return Math.max(TITLE_MIN_SIZE, Math.floor(this.title_size * room / tw));
  }

  // Расставить заголовок, звезду и число по нынешним тексту, размеру узла и раскладке.
  relayout() {
    if (!this.is_node_ready()) return;
    const w = this.size.x;
    const ts = this.fitted_title_size();
    HudHeader.style_label(this.level_label, ts, TITLE_OUTLINE, TITLE_SHADOW, TITLE_SHADOW_ALPHA);
    this.level_label.size = new Vector2(w, 0.0); // высота — наименьшая (строка шрифта)
    this.level_label.position = new Vector2(0.0, this.title_y - this.level_label.size.y * 0.5);
    HudHeader.layout_score_row(this.star, this.star_shadow, this.score_label, w, this.score_y, this.score_size);
  }

  // Строка счёта «звезда + число» по центру ширины w, середина строки — на высоте y (в координатах родителя звезды
  // и числа), размер шрифта ss. Ею же расставлен счёт в меню (STYLE 11.1).
  static layout_score_row(star_, shadow, label, w, y, ss) {
    HudHeader.style_label(label, ss, SCORE_OUTLINE, SCORE_SHADOW, SCORE_SHADOW_ALPHA);
    const font = label.get_theme_font('font');
    const tw = font.get_string_size(label.text, HORIZONTAL_ALIGNMENT_LEFT, -1, ss).x;
    const x0 = (w - (TEXT_X * ss + tw)) * 0.5;
    const box = STAR_W * ss / STAR_FIT;
    star_.size = new Vector2(box, box);
    star_.position = new Vector2(x0 + STAR_X * ss, y - STAR_RISE * ss - box * 0.5);
    const r = STAR_R * ss;
    shadow.offset = new Vector2(0.0, 0.14 * r);
    shadow.blur = 0.18 * r;
    shadow.refresh();
    label.size = new Vector2(Math.ceil(tw), 0.0);
    label.position = new Vector2(x0 + TEXT_X * ss, y - label.size.y * 0.5);
  }

  // Размер шрифта, обводка (полная толщина = 2·доля·размер) и тень (вниз доля·размер, DEEP с alpha; тень обведена
  // так же, как текст). Им же оформлен заголовок победы (WinPanel).
  static style_label(l, fs, outline, shadow, shadow_alpha) {
    const o = gdRound(2.0 * outline * fs);
    l.add_theme_font_size_override('font_size', fs);
    l.add_theme_constant_override('outline_size', o);
    l.add_theme_constant_override('shadow_outline_size', o);
    l.add_theme_constant_override('shadow_offset_x', 0);
    l.add_theme_constant_override('shadow_offset_y', gdRound(shadow * fs));
    l.add_theme_color_override('font_outline_color', Palette.INK);
    l.add_theme_color_override('font_shadow_color', Palette.DEEP.withAlpha(shadow_alpha));
  }
}
register_script('res://scenes/game/hud_header.gd', HudHeader);
