// Порт scenes/leaders/leader_rows.gd (class_name LeaderRows extends Control): строки таблицы лидеров (этап 18.3,
// docs/STYLE.md, раздел 11.3) — рисуются в _draw, без узла на строку. Строка: место (1–3 — медаль-кружок с белой
// цифрой, дальше — цифра INK 70 %, 0 — «—»), имя (Nunito 800, INK, длинное — с «…» по ширине) и очки справа (Nunito
// 1000, INK, с разрядами HudHeader.format_score). Своя строка — на жёлтой плашке (Palette.SCORE), разрыв между
// первыми местами и соседями игрока — «…». Вместо строк может стоять сообщение по центру (загрузка, «пока пусто»).
// Отличия от GDScript: TextLine с OVERRUN_TRIM_ELLIPSIS -> trim_ellipsis из gd/text.js и draw_string (верх строки
// текста — по высоте шрифта, как у TextLine); строки — объекты {rank, name, score, me, gap}.
import { Control, MOUSE_FILTER_IGNORE, HORIZONTAL_ALIGNMENT_CENTER, HORIZONTAL_ALIGNMENT_LEFT, HORIZONTAL_ALIGNMENT_RIGHT } from '../../gd/control.js';
import { StyleBoxFlat, preload } from '../../gd/resources.js';
import { NOTIFICATION_TRANSLATION_CHANGED, NOTIFICATION_RESIZED } from '../../gd/node.js';
import { register_script } from '../../gd/scene.js';
import { Vector2, Rect2, gdRound } from '../../gd/math.js';
import { trim_ellipsis } from '../../gd/text.js';
import { Color } from '../../core/color.js';
import { tr } from '../../core/i18n.js';
import { Palette } from '../../scripts/palette.js';
import { LeaderboardData } from '../../scripts/leaderboard_data.js';
import { HudHeader } from '../game/hud_header.js';

const ROW_H = 44.0;
// Отступ строк сверху и снизу внутри узла (поля по бокам даёт карточка).
const PAD_Y = 12.0;
const RANK_W = 60.0;
// Медаль: видимый диаметр (с белым кольцом, губой и обводкой; в PNG — 240 из 256).
const MEDAL_D = 42.0;
const SCORE_W = 170.0;
const NAME_GAP = 10.0;
const FONT_SIZE = 28;
const RANK_SIZE = 24;
// Медали 1–3 — картинки листа 5; цвета лиц — от них обводка номера (темнее на 0,45); лицо выше середины на MEDAL_FACE_Y.
const MEDAL_NAMES = ['medal_gold', 'medal_silver', 'medal_bronze'];
const MEDALS = [Color.html('#FFC83D'), Color.html('#AEBBD8'), Color.html('#E8955A')];
const MEDAL_FACE_Y = -0.02;
// Плашка своей строки: выходит за поля строк на ME_BLEED по бокам, радиус ME_RADIUS.
const ME_BLEED = 14.0;
const ME_RADIUS = 16.0;
// Больше строк карточка не вмещает (height_for(MAX_ROWS) = 640 px — высота Rows в leaders.tscn).
const MAX_ROWS = LeaderboardData.MAX_ROWS;
const MUTED_ALPHA = 0.55;

let _black = null, _bold = null, _medals = null;

export class LeaderRows extends Control {
  static _gd_class = 'Control';
  static ROW_H = ROW_H; static PAD_Y = PAD_Y; static RANK_W = RANK_W; static MEDAL_D = MEDAL_D; static SCORE_W = SCORE_W;
  static NAME_GAP = NAME_GAP; static FONT_SIZE = FONT_SIZE; static RANK_SIZE = RANK_SIZE; static MEDALS = MEDALS;
  static MEDAL_FACE_Y = MEDAL_FACE_Y; static ME_BLEED = ME_BLEED; static ME_RADIUS = ME_RADIUS; static MAX_ROWS = MAX_ROWS;
  static MUTED_ALPHA = MUTED_ALPHA;
  static get FONT_BLACK() { return _black || (_black = preload('res://assets/fonts/nunito_black.ttf')); }
  static get FONT_BOLD() { return _bold || (_bold = preload('res://assets/fonts/nunito_extrabold.ttf')); }
  static get MEDAL_TEX() { return _medals || (_medals = MEDAL_NAMES.map((n) => preload(`res://assets/icons/${n}.png`))); }

  constructor() {
    super();
    this.rows = [];
    // Сообщение по центру вместо строк (русский msgid, переводится при рисовании); '' — строки.
    this.message = '';
    this.mouse_filter = MOUSE_FILTER_IGNORE;
    this._me_box = new StyleBoxFlat();
    this._me_box.bg_color = Palette.SCORE;
    this._me_box.set_corner_radius_all(Math.trunc(ME_RADIUS));
    this._me_box.anti_aliasing = true;
  }

  _notification(what) {
    if (what === NOTIFICATION_TRANSLATION_CHANGED || what === NOTIFICATION_RESIZED) this.queue_redraw();
  }

  // Показать строки (LeaderboardData.rows / local_row); лишние сверх MAX_ROWS отбрасываются.
  set_rows(list) {
    this.rows = list.slice(0, MAX_ROWS);
    this.message = '';
    this.queue_redraw();
  }

  // Показать сообщение по центру (msgid).
  set_message(text) {
    this.rows = [];
    this.message = text;
    this.queue_redraw();
  }

  // Высота узла под n строк.
  static height_for(n) { return PAD_Y * 2.0 + ROW_H * n; }

  // Прямоугольник строки i (локально).
  row_rect(i) { return new Rect2(0.0, PAD_Y + ROW_H * i, this.size.x, ROW_H); }

  // Ширина под имя: всё между местом и очками.
  name_width() { return Math.max(0.0, this.size.x - RANK_W - NAME_GAP * 2.0 - SCORE_W); }

  // Имя строки, как его нарисует _draw: «Игрок» / «Вы» — переведены, длинное — с «…» по name_width().
  shown_name(row) {
    let name = String(row.name);
    if (name === LeaderboardData.ANON_NAME || name === LeaderboardData.LOCAL_NAME) name = tr(name);
    return trim_ellipsis(LeaderRows.FONT_BOLD, FONT_SIZE, name, this.name_width());
  }

  _draw() {
    const ink = Palette.INK;
    const muted = new Color(ink.r, ink.g, ink.b, MUTED_ALPHA);
    if (this.message !== '') {
      this._draw_centered(tr(this.message), LeaderRows.FONT_BOLD, FONT_SIZE, new Rect2(0, 0, this.size.x, this.size.y), muted);
      return;
    }
    const bold = LeaderRows.FONT_BOLD, black = LeaderRows.FONT_BLACK;
    for (let i = 0; i < this.rows.length; i++) {
      const row = this.rows[i];
      const rect = this.row_rect(i);
      if (row.gap) {
        this._draw_centered('…', black, FONT_SIZE, rect, muted);
        continue;
      }
      if (row.me) {
        this.draw_style_box(this._me_box, new Rect2(rect.position.x - ME_BLEED, rect.position.y + 2.0,
          rect.size.x + ME_BLEED * 2.0, rect.size.y - 4.0));
      }
      this._draw_rank(row.rank | 0, new Rect2(rect.position.x, rect.position.y, RANK_W, ROW_H));
      // TextLine: верх строки по центру ряда, базовая линия — на ascent ниже.
      const top = rect.position.y + (ROW_H - bold.get_height(FONT_SIZE)) * 0.5;
      this.draw_string(bold, new Vector2(rect.position.x + RANK_W + NAME_GAP, top + bold.get_ascent(FONT_SIZE)),
        this.shown_name(row), HORIZONTAL_ALIGNMENT_LEFT, -1, FONT_SIZE, ink);
      const score_rect = new Rect2(rect.position.x + rect.size.x - SCORE_W, rect.position.y, SCORE_W, ROW_H);
      this.draw_string(black, new Vector2(score_rect.position.x, LeaderRows._baseline(black, FONT_SIZE, score_rect)),
        HudHeader.format_score(row.score | 0), HORIZONTAL_ALIGNMENT_RIGHT, SCORE_W, FONT_SIZE, ink);
    }
  }

  _draw_rank(rank, box) {
    const text = rank > 0 ? String(rank) : '—';
    const black = LeaderRows.FONT_BLACK;
    if (rank >= 1 && rank <= MEDALS.length) {
      const c = box.get_center();
      const face = MEDALS[rank - 1];
      const side = MEDAL_D * 256.0 / 240.0;
      this.draw_texture_rect(LeaderRows.MEDAL_TEX[rank - 1], new Rect2(c.x - side * 0.5, c.y - side * 0.5, side, side), false);
      const y = LeaderRows._baseline(black, RANK_SIZE, box) + side * MEDAL_FACE_Y;
      this.draw_string_outline(black, new Vector2(box.position.x, y), text, HORIZONTAL_ALIGNMENT_CENTER, box.size.x,
        RANK_SIZE, 6, face.darkened(0.45));
      this.draw_string(black, new Vector2(box.position.x, y), text, HORIZONTAL_ALIGNMENT_CENTER, box.size.x, RANK_SIZE, Color.WHITE);
    } else {
      const ink = Palette.INK;
      this._draw_centered(text, black, RANK_SIZE, box, new Color(ink.r, ink.g, ink.b, 0.7));
    }
  }

  _draw_centered(text, font, fs, box, color) {
    this.draw_string(font, new Vector2(box.position.x, LeaderRows._baseline(font, fs, box)), text,
      HORIZONTAL_ALIGNMENT_CENTER, box.size.x, fs, color);
  }

  // Базовая линия текста, стоящего по центру box по высоте.
  static _baseline(font, fs, box) {
    return box.position.y + (box.size.y + font.get_ascent(fs) - font.get_descent(fs)) * 0.5;
  }
}
register_script('res://scenes/leaders/leader_rows.gd', LeaderRows);
