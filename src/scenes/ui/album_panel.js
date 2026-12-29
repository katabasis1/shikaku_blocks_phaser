// Сессия 62 (22.3, только порт — в Godot нет): окно альбома наград. Сцена — рукописная
// scenes_data/scenes_ui_album_panel.js. Карточка CandyCard с фиолетовой шапкой «АЛЬБОМ»; ниже — «ГЛАВЫ k/10» и
// медальоны глав (ChapterMedal) в два ряда по пять: пройденная — цвет главы, номер, корона; текущая — бледная,
// «k/длина»; закрытая — белая с замком. Под ними — строка выбранной главы «ГЛАВА N · НАЗВАНИЕ» её цветом (закрытая —
// бледно); выбранный медальон крупнее, выбрать — нажать на медальон, при открытии — текущая. Названия под каждым
// медальоном не влезали (ТУМАННОСТЬ, MITTERNACHT, ALACAKARANLIK — меньше 13 px). Дальше — «ДОСТИЖЕНИЯ k/6» и плитки в два ряда по
// три (столбец — вид: уровни, три звезды, серия задачи дня; см. scripts/album.js): иконка и цель, подпись (до двух
// строк, ужимается), полоска и «сделано/цель»; полученное — золотая плитка и полоска. Новое с прошлого открытия —
// красная точка (badge.png) на медальоне или плитке; открытие окна отмечает всё полученное просмотренным
// (Album.mark_seen) — сигнал seen, меню гасит точку на кнопке. «ГОТОВО» или Esc — закрыть (сигнал closed).
// Открывает меню (кнопка с медалью слева под лидерами).
import { Control, VBoxContainer, HBoxContainer, CenterContainer, PanelContainer, TextureRect, Label, ALIGNMENT_CENTER,
  MOUSE_FILTER_IGNORE, MOUSE_FILTER_STOP, SIZE_SHRINK_CENTER, HORIZONTAL_ALIGNMENT_CENTER, VERTICAL_ALIGNMENT_CENTER, EXPAND_IGNORE_SIZE,
  STRETCH_KEEP_ASPECT_CENTERED, PRESET_FULL_RECT } from '../../gd/control.js';
import { AUTOWRAP_WORD_SMART, wrap_lines } from '../../gd/text.js';
import { NOTIFICATION_TRANSLATION_CHANGED } from '../../gd/node.js';
import { InputEventMouseButton, MOUSE_BUTTON_LEFT } from '../../gd/input.js';
import { StyleBoxFlat, FONTS, load } from '../../gd/resources.js';
import { register_script } from '../../gd/scene.js';
import { Vector2, Rect2 } from '../../gd/math.js';
import { Signal } from '../../core/signal.js';
import { Color } from '../../core/color.js';
import { TranslationServer, tr, fmt } from '../../core/i18n.js';
import { GameState } from '../../autoload/game_state.js';
import { Audio } from '../../autoload/audio.js';
import { Chapters } from '../../scripts/chapters.js';
import { Album, ChapterState } from '../../scripts/album.js';
import { ChapterMedal } from '../../scripts/chapter_medal.js';
import { SettingsPanel } from './settings_panel.js';

const TEXTURE_FILTER_LINEAR_WITH_MIPMAPS = 4;
const TITLE = 'АЛЬБОМ'; // msgid
const CHAPTERS_HEAD = 'ГЛАВЫ %d/%d'; // msgid: пройдено глав / глав в альбоме
const ACHIEVEMENTS_HEAD = 'ДОСТИЖЕНИЯ %d/%d'; // msgid
// Главы: в ряду PER_ROW, ячейка CELL_W (5 × 108 + 4 × 5 = 560), медальон MEDAL_D, выбранный — SELECT_SCALE; строка
// выбранной главы — шрифт LINE_FONT, ужимается шагом 1 до LINE_MIN, чтобы влезть в LINE_W.
const PER_ROW = 5, CELL_W = 108, CELL_SEP = 5, MEDAL_D = 84, SELECT_SCALE = 1.14;
const LINE_W = 560, LINE_FONT = 28, LINE_MIN = 16;
// Достижения: в ряду TILE_PER_ROW, плитка TILE (3 × 180 + 2 × 10 = 560), поля TILE_PAD; иконка, цель, подпись
// (до CAPTION_LINES строк, шрифт CAPTION_FONT…CAPTION_MIN), полоска BAR, «сделано/цель» COUNT_FONT.
const TILE_PER_ROW = 3, TILE = new Vector2(180, 150), TILE_SEP = 10, TILE_PAD = 10, TILE_RADIUS = 26;
const ICON = 40, GOAL_FONT = 34, CAPTION_FONT = 18, CAPTION_MIN = 12, CAPTION_LINES = 2, CAPTION_H = 44;
const BAR = new Vector2(140, 12), COUNT_FONT = 18;
const DOT = 30; // красная точка «новое»
const INK = Color.html('#3B2C85'), GOLD_INK = Color.html('#B26B00'), LOCKED_NAME = Color.html('#B9B1D8');
const TILE_BG = Color.html('#F3F0FB'), TILE_LINE = Color.html('#DED7F2');
const GOLD_BG = Color.html('#FFF4CC'), GOLD_LINE = Color.html('#FFC83D');
const BAR_BG = Color.html('#E2DCF3'), BAR_FILL = Color.html('#2FCF78'), BAR_GOLD = Color.html('#FFAE1F');
const LOCKED_ICON_ALPHA = 0.5;

const _tex = new Map();
const icon_tex = (name) => {
  let t = _tex.get(name);
  if (!t) { t = load(`res://assets/icons/${name}.png`); _tex.set(name, t); }
  return t;
};
const flat = (bg, line = null, radius = 0, border = 0) => {
  const sb = new StyleBoxFlat();
  sb.bg_color = bg;
  if (line) { sb.border_color = line; sb.set_border_width_all(border); }
  sb.set_corner_radius_all(radius);
  return sb;
};
const plain = (l) => {
  l.auto_translate = false;
  l.mouse_filter = MOUSE_FILTER_IGNORE;
  l.add_theme_constant_override('outline_size', 0);
  l.add_theme_color_override('font_shadow_color', new Color(0, 0, 0, 0));
  return l;
};
const tex_rect = (tex, side) => {
  const t = new TextureRect();
  t.texture = tex;
  t.expand_mode = EXPAND_IGNORE_SIZE;
  t.stretch_mode = STRETCH_KEEP_ASPECT_CENTERED;
  t.texture_filter = TEXTURE_FILTER_LINEAR_WITH_MIPMAPS;
  t.mouse_filter = MOUSE_FILTER_IGNORE;
  t.custom_minimum_size = new Vector2(side, side);
  return t;
};

// Полоска прогресса достижения: фон и заливка k (0…1), полученное — золотая.
export class AlbumBar extends Control {
  static _gd_class = 'Control';
  constructor() {
    super();
    this.k = 0;
    this.gold = false;
    this.mouse_filter = MOUSE_FILTER_IGNORE;
    this.custom_minimum_size = BAR.clone();
    this._bg = flat(BAR_BG, null, BAR.y * 0.5);
    this._fill = flat(BAR_FILL, null, BAR.y * 0.5);
  }
  set_value(k, gold) {
    this.k = Math.max(0, Math.min(1, k));
    this.gold = gold;
    this._fill.bg_color = gold ? BAR_GOLD : BAR_FILL;
    this.queue_redraw();
  }
  _draw() {
    const w = this.size.x, h = this.size.y;
    this.draw_style_box(this._bg, new Rect2(0, 0, w, h));
    if (this.k > 0) this.draw_style_box(this._fill, new Rect2(0, 0, Math.max(h, w * this.k), h));
  }
}

export class AlbumPanel extends Control {
  static _gd_class = 'Control';
  static TITLE = TITLE; static CHAPTERS_HEAD = CHAPTERS_HEAD; static ACHIEVEMENTS_HEAD = ACHIEVEMENTS_HEAD;
  static CELL_W = CELL_W; static MEDAL_D = MEDAL_D; static TILE = TILE; static CAPTION_LINES = CAPTION_LINES;
  static SELECT_SCALE = SELECT_SCALE; static LINE_W = LINE_W;

  constructor() {
    super();
    this.closed = new Signal();
    this.seen = new Signal(); // открытие отметило новое просмотренным
    this.fresh = new Set(); // новое на момент открытия (красные точки в этот раз)
    this.cells = []; // { c, cell, medal }
    this.selected = 1; // глава в строке под медальонами
    this.tiles = []; // { a, tile, sb, icon, goal, caption, bar, count, dot }
  }

  _ready() {
    const n = (p) => this.get_node(p);
    this.anim = n('AnimationPlayer');
    this.card = n('%Card');
    this.title_label = n('%Title');
    this.title_label.auto_translate = false;
    this.chapters_head = n('%ChaptersHead');
    this.chapters_head.auto_translate = false;
    this.chapters_box = n('%Chapters');
    this.achievements_head = n('%AchievementsHead');
    this.achievements_head.auto_translate = false;
    this.achievements_box = n('%Achievements');
    this.done_button = n('%DoneButton');
    this.hide();

    let row = null;
    for (let c = 1; c <= Album.chapter_count(); c++) {
      if ((c - 1) % PER_ROW === 0) row = this._row(this.chapters_box, CELL_SEP);
      this.cells.push(this._make_cell(row, c));
    }
    const line = this.chapter_line = plain(new Label());
    line.name = 'ChapterLine';
    line.custom_minimum_size = new Vector2(LINE_W, 0);
    line.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER;
    line.add_theme_font_override('font', FONTS.black);
    const box = this.chapters_box.get_parent();
    box.add_child(line);
    box.move_child(line, this.chapters_box.get_index() + 1);
    Album.ACHIEVEMENTS.forEach((a, i) => {
      if (i % TILE_PER_ROW === 0) row = this._row(this.achievements_box, TILE_SEP);
      this.tiles.push(this._make_tile(row, a));
    });

    this.done_button.pressed.connect(() => this._on_done_pressed(), this);
    this.card.resized.connect(() => this._on_card_resized(), this);
    GameState.progress_changed.connect(() => { if (this.visible) this._sync(); }, this);
    TranslationServer.changed.connect(() => this._notification(NOTIFICATION_TRANSLATION_CHANGED), this);
  }

  _row(parent, sep) {
    const r = new HBoxContainer();
    r.name = 'Row' + parent.get_child_count();
    r.alignment = ALIGNMENT_CENTER;
    r.mouse_filter = MOUSE_FILTER_IGNORE;
    r.add_theme_constant_override('separation', sep);
    parent.add_child(r);
    return r;
  }

  // Ячейка главы: медальон по центру; нажатие — выбрать главу (строка под медальонами).
  _make_cell(row, c) {
    const cell = new CenterContainer();
    cell.name = 'Chapter' + c;
    cell.mouse_filter = MOUSE_FILTER_STOP;
    cell.custom_minimum_size = new Vector2(CELL_W, 0);
    row.add_child(cell);
    // Медальон — в простом Control: контейнер при раскладке сбрасывает масштаб детей (fit_child_in_rect), а
    // выбранный медальон крупнее.
    const holder = new Control();
    holder.name = 'Holder';
    holder.mouse_filter = MOUSE_FILTER_IGNORE;
    cell.add_child(holder);
    const medal = new ChapterMedal(MEDAL_D);
    medal.name = 'Medal';
    holder.add_child(medal);
    holder.custom_minimum_size = medal.custom_minimum_size.clone();
    medal.size = medal.custom_minimum_size.clone();
    cell.gui_input.connect((ev) => {
      if (!(ev instanceof InputEventMouseButton) || ev.button_index !== MOUSE_BUTTON_LEFT || !ev.pressed) return;
      this.accept_event();
      this.select(c, true);
    }, this);
    return { c, cell, medal };
  }

  // Выбрать главу c для строки под медальонами; sound — нажатием (щелчок).
  select(c, sound = false) {
    c = Math.max(1, Math.min(Album.chapter_count(), c | 0));
    if (sound && c !== this.selected) Audio.play(Audio.CLICK);
    this.selected = c;
    this._sync_chapters();
  }

  _make_tile(row, a) {
    const tile = new Control();
    tile.name = 'Tile_' + a.id;
    tile.mouse_filter = MOUSE_FILTER_IGNORE;
    tile.custom_minimum_size = TILE.clone();
    row.add_child(tile);
    const face = new PanelContainer();
    face.name = 'Face';
    face.mouse_filter = MOUSE_FILTER_IGNORE;
    const sb = flat(TILE_BG, TILE_LINE, TILE_RADIUS, 4);
    sb.content_margin_left = sb.content_margin_right = sb.content_margin_top = sb.content_margin_bottom = TILE_PAD;
    face.add_theme_stylebox_override('panel', sb);
    tile.add_child(face);
    face.set_anchors_and_offsets_preset(PRESET_FULL_RECT);
    const box = new VBoxContainer();
    box.name = 'Box';
    box.alignment = ALIGNMENT_CENTER;
    box.mouse_filter = MOUSE_FILTER_IGNORE;
    box.add_theme_constant_override('separation', 2);
    face.add_child(box);
    const head = new HBoxContainer();
    head.name = 'Head';
    head.alignment = ALIGNMENT_CENTER;
    head.mouse_filter = MOUSE_FILTER_IGNORE;
    head.add_theme_constant_override('separation', 6);
    box.add_child(head);
    const icon = tex_rect(icon_tex(Album.KINDS[a.kind].icon), ICON);
    icon.name = 'Icon';
    icon.size_flags_vertical = SIZE_SHRINK_CENTER;
    head.add_child(icon);
    const goal = plain(new Label());
    goal.name = 'Goal';
    goal.text = String(a.goal);
    goal.vertical_alignment = VERTICAL_ALIGNMENT_CENTER;
    goal.add_theme_font_override('font', FONTS.black);
    goal.add_theme_font_size_override('font_size', GOAL_FONT);
    head.add_child(goal);
    const caption = plain(new Label());
    caption.name = 'Caption';
    caption.theme_type_variation = 'CardText';
    caption.autowrap_mode = AUTOWRAP_WORD_SMART;
    caption.max_lines_visible = CAPTION_LINES;
    caption.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER;
    caption.vertical_alignment = VERTICAL_ALIGNMENT_CENTER;
    caption.custom_minimum_size = new Vector2(TILE.x - 2 * TILE_PAD, CAPTION_H);
    box.add_child(caption);
    const bar = new AlbumBar();
    bar.name = 'Bar';
    bar.size_flags_horizontal = SIZE_SHRINK_CENTER;
    box.add_child(bar);
    const count = plain(new Label());
    count.name = 'Count';
    count.theme_type_variation = 'CardText';
    count.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER;
    count.add_theme_font_size_override('font_size', COUNT_FONT);
    box.add_child(count);
    const dot = tex_rect(icon_tex('badge'), DOT);
    dot.name = 'Dot';
    dot.size = new Vector2(DOT, DOT);
    dot.position = new Vector2(TILE.x - DOT * 0.75, -DOT * 0.25);
    tile.add_child(dot);
    return { a, tile, sb, icon, goal, caption, bar, count, dot };
  }

  // Открыть: точки — на том, что получено с прошлого открытия; потом всё полученное — просмотрено.
  open() {
    this.fresh = new Set(Album.new_ids());
    this.selected = Math.min(Album.chapter_count(), Album.chapters_done_shown() + 1);
    this._sync();
    this.show();
    this._on_card_resized();
    this.anim.play('show');
    if (Album.mark_seen()) this.seen.emit();
  }

  close() {
    if (!this.visible) return;
    this.hide();
    this.closed.emit();
  }

  // Заголовки, медальоны и плитки — по прогрессу и языку.
  _sync() {
    const title = tr(TITLE);
    this.title_label.text = title;
    this.title_label.add_theme_font_size_override('font_size', SettingsPanel.title_size(this.title_label.get_theme_font('font'), title));
    this.chapters_head.text = fmt(tr(CHAPTERS_HEAD), Album.chapters_done_shown(), Album.chapter_count());
    this.achievements_head.text = fmt(tr(ACHIEVEMENTS_HEAD), Album.achievements_done(), Album.ACHIEVEMENTS.length);
    this._sync_chapters();
    for (const t of this.tiles) {
      const got = Album.is_unlocked(t.a), v = Album.progress(t.a);
      t.sb.bg_color = got ? GOLD_BG : TILE_BG;
      t.sb.border_color = got ? GOLD_LINE : TILE_LINE;
      t.tile.get_node('Face').queue_redraw();
      t.icon.modulate = new Color(1, 1, 1, got ? 1 : LOCKED_ICON_ALPHA);
      t.goal.add_theme_color_override('font_color', got ? GOLD_INK : INK);
      const s = tr(Album.KINDS[t.a.kind].caption);
      t.caption.text = s;
      t.caption.add_theme_font_size_override('font_size',
        AlbumPanel.caption_size(t.caption.get_theme_font('font'), s, TILE.x - 2 * TILE_PAD));
      t.bar.set_value(v / t.a.goal, got);
      t.count.text = `${v}/${t.a.goal}`;
      t.dot.visible = this.fresh.has(t.a.id);
    }
  }

  // Медальоны (выбранный крупнее) и строка выбранной главы.
  _sync_chapters() {
    const [k, len] = Album.chapter_progress();
    for (const { c, medal } of this.cells) {
      const first = Album.chapter_first(c);
      const st = Album.chapter_state(c);
      medal.set_chapter(c, st, Chapters.theme_of(first).top, st === ChapterState.CURRENT ? `${k}/${len}` : '',
        this.fresh.has(Album.CHAPTER_ID + c));
      medal.pivot_offset = medal.custom_minimum_size.mul(0.5);
      const s = c === this.selected ? SELECT_SCALE : 1;
      medal.scale = new Vector2(s, s);
    }
    const c = this.selected, first = Album.chapter_first(c), st = Album.chapter_state(c);
    const s = fmt(tr(Chapters.HEAD), c, tr(Chapters.name_of(first)));
    const line = this.chapter_line;
    line.text = s;
    line.add_theme_font_size_override('font_size', AlbumPanel.fit_size(FONTS.black, s, LINE_W, LINE_FONT, LINE_MIN));
    line.add_theme_color_override('font_color', st === ChapterState.LOCKED ? LOCKED_NAME : Chapters.theme_of(first).top);
  }

  // Шрифт строки s: start, а не влезает в w — меньше шагом 1, не меньше min.
  static fit_size(font, s, w, start, min) {
    let fs = start;
    while (fs > min && font.get_string_size(s, 0, -1, fs).x > w) fs -= 1;
    return fs;
  }

  // Шрифт подписи: CAPTION_FONT, а не влезает в CAPTION_LINES строк ширины w (или слово шире w) — меньше шагом 1.
  static caption_size(font, s, w) {
    let fs = CAPTION_FONT;
    const fits = (f) => wrap_lines(font, f, s, w, AUTOWRAP_WORD_SMART).length <= CAPTION_LINES
      && s.split(/\s+/).every((word) => font.get_string_size(word, 0, -1, f).x <= w);
    while (fs > CAPTION_MIN && !fits(fs)) fs -= 1;
    return fs;
  }

  _on_done_pressed() {
    Audio.play(Audio.CLICK);
    this.close();
  }

  _unhandled_input(event) {
    if (!this.is_visible_in_tree() || !event.is_action_pressed('ui_cancel')) return;
    this.get_viewport().set_input_as_handled();
    this._on_done_pressed();
  }

  _notification(what) {
    if (what === NOTIFICATION_TRANSLATION_CHANGED && this.is_node_ready() && this.visible) this._sync();
  }

  _on_card_resized() { this.card.pivot_offset = this.card.size.mul(0.5); }
}

register_script('res://scenes/ui/album_panel.gd', AlbumPanel);
