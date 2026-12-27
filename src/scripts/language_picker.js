// Сессия 34 (нет в Godot-оригинале): ручной выбор языка в настройках — выпадающий список в стиле игры.
// LanguagePicker — светлая таблетка PillButton (Tone.LIGHT, 400×80, как «Меньше движения»): слева глобус, по центру —
// название текущего языка НА САМОМ ЭТОМ ЯЗЫКЕ (GameState.LANGUAGE_NAMES, не переводится), справа стрелка вниз.
// Касание — над окном настроек открывается LanguageList: белая карточка со скруглением и мягкой тенью, по строке на язык;
// текущий язык — фиолетовая плашка и галочка. Касание строки — GameState.choose_language(code) и список закрывается;
// касание мимо списка или Esc (SettingsPanel._unhandled_input) — закрывается без выбора.
// Значки таблетки — кадры атласа icons (сессия 43, art/icons, рисует tools/make_port_icons.py): globe — глобус-сетка
// (кольцо, меридианы, экватор, параллели; вектор — art/icons/globe.svg), chevron — стрелка вниз с круглыми концами; оба
// цветом INK, с mipmap. Галочка в списке — уголок из двух сторон рамки StyleBoxFlat, повёрнутый на 45° (сглаженные края;
// обычные линии в рантайме рисуются без сглаживания — их не используем).
import { Control, Label, TextureRect, MOUSE_FILTER_IGNORE, MOUSE_FILTER_STOP, HORIZONTAL_ALIGNMENT_LEFT, VERTICAL_ALIGNMENT_CENTER,
  EXPAND_IGNORE_SIZE, STRETCH_KEEP_ASPECT_CENTERED } from '../gd/control.js';
import { StyleBoxFlat, load } from '../gd/resources.js';
import { Rect2, Vector2 } from '../gd/math.js';
import { TRANS_BACK, TRANS_QUAD, EASE_OUT } from '../gd/tween.js';
import { InputEventMouseButton, MOUSE_BUTTON_LEFT } from '../gd/input.js';
import { Color } from '../core/color.js';
import { TranslationServer } from '../core/i18n.js';
import { GameState } from '../autoload/game_state.js';
import { Audio } from '../autoload/audio.js';
import { PillButton, Tone } from './pill_button.js';

const INK = Color.html('#6A42E4');      // «чернила» светлой таблетки (PillButton.TONES[LIGHT])
const ROW_TEXT = Color.html('#4D3F9E'); // текст строк (как SecondaryButton)
const HOVER_BG = Color.html('#F1ECFF');
const CARD_BG = new Color(1, 1, 1, 1);
const CARD_BORDER = Color.html('#E4DAFF');
const CARD_SHADOW = new Color(0.16, 0.07, 0.45, 0.28);

function flat({ bg = null, border = 0, border_color = INK, radius = 0, sides = null, shadow = 0, shadow_offset = null } = {}) {
  const sb = new StyleBoxFlat();
  sb.draw_center = bg !== null;
  if (bg) sb.bg_color = bg;
  const s = sides || { l: border, t: border, r: border, b: border };
  sb.border_width_left = s.l | 0; sb.border_width_top = s.t | 0; sb.border_width_right = s.r | 0; sb.border_width_bottom = s.b | 0;
  sb.border_color = border_color;
  sb.corner_radius_top_left = sb.corner_radius_top_right = sb.corner_radius_bottom_right = sb.corner_radius_bottom_left = radius;
  sb.corner_detail = 12;
  if (shadow > 0) { sb.shadow_size = shadow; sb.shadow_color = CARD_SHADOW; if (shadow_offset) sb.shadow_offset = shadow_offset; }
  return sb;
}

const TEXTURE_FILTER_LINEAR_WITH_MIPMAPS = 4;

// Значок-картинка из атласа icons, d×d (кадр квадратный).
export function atlas_icon(name, d) {
  const t = new TextureRect();
  t.name = name;
  t.texture = load(`res://assets/icons/${name}.png`);
  t.expand_mode = EXPAND_IGNORE_SIZE;
  t.stretch_mode = STRETCH_KEEP_ASPECT_CENTERED;
  t.texture_filter = TEXTURE_FILTER_LINEAR_WITH_MIPMAPS;
  t.mouse_filter = MOUSE_FILTER_IGNORE;
  t.size = new Vector2(d, d);
  return t;
}

// Уголок: две стороны рамки (правая и нижняя), повёрнутые на 45° вокруг центра. kind 'check' — галочка строки списка
// (узкий высокий уголок, как CSS-галочка); 'down' — стрелка ▾ (была на таблетке до сессии 43, теперь там chevron).
export class CornerIcon extends Control {
  constructor(kind = 'down', color = INK, s = 16, w = 5) {
    super();
    this.mouse_filter = MOUSE_FILTER_IGNORE;
    this.kind = kind; this.color = color; this.w = w;
    this.size = kind === 'check' ? new Vector2(Math.round(s * 0.55), s) : new Vector2(s, s);
    this.pivot_offset = this.size.mul(0.5);
    this.rotation_degrees = 45;
  }
  _draw() {
    const sb = flat({ sides: { r: this.w, b: this.w }, border_color: this.color, radius: Math.ceil(this.w / 2) });
    this.draw_style_box(sb, new Rect2(0, 0, this.size.x, this.size.y));
  }
}

// Выпадающий список. Слой на всё окно-хозяина (host): ловит касание мимо списка — закрывает.
export class LanguageList extends Control {
  static ROW_H = 64;
  static PAD = 12;
  static GAP = 14;      // зазор между таблеткой и списком
  static MARGIN = 24;   // отступ списка от краёв окна
  static FONT_SIZE = 30;
  static OPEN_TIME = 0.14;

  constructor(picker) {
    super();
    this.name = 'LanguageList';
    this.picker = picker;
    this.mouse_filter = MOUSE_FILTER_STOP;
    this.rows = [];
    this._press_row = -1;
    this._tween = null;
    const L = LanguageList;
    const card = new Control();
    card.name = 'Card';
    card.mouse_filter = MOUSE_FILTER_STOP;
    card._draw = () => card.draw_style_box(flat({ bg: CARD_BG, border: 4, border_color: CARD_BORDER, radius: 28, shadow: 24,
      shadow_offset: new Vector2(0, 8) }), new Rect2(0, 0, card.size.x, card.size.y));
    this.card = card;
    this.add_child(card);
    const font = picker.get_theme_font('font');
    GameState.LANGUAGES.forEach((code, i) => {
      const row = new Control();
      row.name = 'Row_' + code;
      row.mouse_filter = MOUSE_FILTER_STOP;
      row.position = new Vector2(L.PAD, L.PAD + i * L.ROW_H);
      row.code = code;
      row.hover = false;
      row._draw = () => {
        const cur = code === GameState.current_language();
        if (!cur && !row.hover) return;
        row.draw_style_box(flat({ bg: cur ? INK : HOVER_BG, radius: 20 }), new Rect2(0, 4, row.size.x, L.ROW_H - 8));
      };
      const label = new Label();
      label.name = 'Name';
      label.mouse_filter = MOUSE_FILTER_IGNORE;
      label.auto_translate = false; // название языка — на нём самом
      label.text = GameState.LANGUAGE_NAMES[code];
      label.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT;
      label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER;
      if (font) label.add_theme_font_override('font', font);
      label.add_theme_font_size_override('font_size', L.FONT_SIZE);
      label.add_theme_constant_override('outline_size', 0);
      label.add_theme_color_override('font_shadow_color', new Color(0, 0, 0, 0));
      label.position = new Vector2(28, 0);
      row.add_child(label);
      const check = new CornerIcon('check', new Color(1, 1, 1, 1), 26, 5);
      check.name = 'Check';
      row.add_child(check);
      row.label = label; row.check = check;
      row.mouse_entered.connect(() => { row.hover = true; row.queue_redraw(); }, this);
      row.mouse_exited.connect(() => { row.hover = false; row.queue_redraw(); }, this);
      row.gui_input.connect((ev) => this._on_row_input(i, ev), this);
      card.add_child(row);
      this.rows.push(row);
    });
    this.refresh();
  }

  list_size() {
    const L = LanguageList;
    return new Vector2(Math.max(this.picker.size.x, 360), 2 * L.PAD + this.rows.length * L.ROW_H);
  }

  // Строки: подсветка текущего языка, цвет текста, галочка; размеры — от ширины списка.
  refresh() {
    const L = LanguageList, sz = this.list_size();
    this.card.size = sz;
    const cur = GameState.current_language();
    for (const row of this.rows) {
      const on = row.code === cur;
      row.size = new Vector2(sz.x - 2 * L.PAD, L.ROW_H);
      row.label.size = new Vector2(row.size.x - 90, L.ROW_H);
      row.label.add_theme_color_override('font_color', on ? new Color(1, 1, 1, 1) : ROW_TEXT);
      row.check.visible = on;
      row.check.position = new Vector2(row.size.x - 46, (L.ROW_H - row.check.size.y) / 2 - 3);
      row.queue_redraw();
    }
  }

  // Ставит список под таблеткой (а не влезает — над ней; в крайнем случае — прижат к краю окна), по центру таблетки.
  place() {
    const L = LanguageList, host = this.get_parent(), sz = this.card.size;
    const to_host = host.get_global_transform().affine_inverse().mul(this.picker.get_global_transform());
    const top = to_host.xform(new Vector2(0, 0)), bottom = to_host.xform(this.picker.size);
    const hs = host.size;
    const cx = (top.x + bottom.x) / 2;
    let y = bottom.y + L.GAP, from_top = true;
    if (y + sz.y > hs.y - L.MARGIN) { y = top.y - L.GAP - sz.y; from_top = false; }
    y = Math.max(L.MARGIN, Math.min(y, hs.y - L.MARGIN - sz.y));
    const x = Math.max(L.MARGIN, Math.min(cx - sz.x / 2, hs.x - L.MARGIN - sz.x));
    this.card.position = new Vector2(Math.round(x), Math.round(y));
    this.card.pivot_offset = new Vector2(sz.x / 2, from_top ? 0 : sz.y);
    this.below = from_top;
  }

  appear(instant = false) {
    if (this._tween && this._tween.is_valid()) this._tween.kill();
    if (instant || GameState.reduce_motion || !this.is_inside_tree()) { this.card.scale = new Vector2(1, 1); this.card.modulate = new Color(1, 1, 1, 1); return; }
    this.card.scale = new Vector2(0.92, 0.92);
    this.card.modulate = new Color(1, 1, 1, 0);
    this._tween = this.create_tween().set_parallel();
    this._tween.tween_property(this.card, 'scale', new Vector2(1, 1), LanguageList.OPEN_TIME).set_trans(TRANS_BACK).set_ease(EASE_OUT);
    this._tween.tween_property(this.card, 'modulate', new Color(1, 1, 1, 1), LanguageList.OPEN_TIME).set_trans(TRANS_QUAD).set_ease(EASE_OUT);
  }

  _resized_internal() { if (this.picker && this.picker.is_inside_tree()) this.place(); }

  // Касание мимо списка — закрыть.
  _gui_input(ev) {
    if (ev instanceof InputEventMouseButton && ev.button_index === MOUSE_BUTTON_LEFT && ev.pressed) {
      this.accept_event();
      this.picker.close_list();
    }
  }

  // Строка выбирается отпусканием на ней же (как у кнопок): палец можно увести и передумать.
  _on_row_input(i, ev) {
    if (!(ev instanceof InputEventMouseButton) || ev.button_index !== MOUSE_BUTTON_LEFT) return;
    this.accept_event();
    if (ev.pressed) { this._press_row = i; return; }
    const was = this._press_row;
    this._press_row = -1;
    if (was === i && this.rows[i].has_point(ev.position)) this.picker.pick(this.rows[i].code);
  }
}

export class LanguagePicker extends PillButton {
  static W = 400;
  static H = 80;
  static FONT_SIZE = 30;
  static ICON_PAD = 22; // отступ значков от краёв таблетки
  static GLOBE = 36;    // сторона значка-глобуса (кольцо — почти во всю сторону: поле 3/128)
  static ARROW = 26;    // сторона кадра стрелки (сама стрелка — 0.79 ширины кадра, по центру)

  constructor() {
    super();
    this.name = 'LanguagePicker';
    this.tone = Tone.LIGHT;
    this.auto_translate = false; // название языка не переводится
    this.custom_minimum_size = new Vector2(LanguagePicker.W, LanguagePicker.H);
    this.size_flags_horizontal = 4; // SIZE_SHRINK_CENTER, как MotionButton
    this.focus_mode = 0;
    this.add_theme_font_size_override('font_size', LanguagePicker.FONT_SIZE);
    this.host = null;  // кому добавлять список (окно настроек); null — родитель таблетки
    this.list = null;
    this.text = GameState.LANGUAGE_NAMES[GameState.current_language()] || '';
    this.globe = atlas_icon('globe', LanguagePicker.GLOBE);
    this.globe.name = 'Globe';
    this.arrow = atlas_icon('chevron', LanguagePicker.ARROW);
    this.arrow.name = 'Arrow';
    this.face.add_child(this.globe);
    this.face.add_child(this.arrow);
  }

  _ready() {
    super._ready();
    this.pressed.connect(() => this._on_pressed(), this);
    GameState.settings_changed.connect(() => this.sync(), this);
    TranslationServer.changed.connect(() => this.sync(), this);
    this.sync();
  }

  // Название текущего языка на таблетке; открытый список — заново подсвечен.
  sync() {
    const name = GameState.LANGUAGE_NAMES[GameState.current_language()] || '';
    if (this.text !== name) this.text = name;
    if (this.is_node_ready()) this._sync_caption();
    if (this.list) this.list.refresh();
  }

  refresh() {
    super.refresh();
    if (!this.globe) return;
    const L = LanguagePicker, P = PillButton, h = this.size.y, fh = h * (1.0 - P.DEPTH_K);
    this.globe.position = new Vector2(L.ICON_PAD, Math.round((fh - L.GLOBE) / 2));
    // Стрелка: видимый правый край — на том же отступе от края, что левый край глобуса (поле кадра chevron — 0.105).
    this.arrow.position = new Vector2(Math.round(this.size.x - L.ICON_PAD - L.ARROW * 0.895), Math.round((fh - L.ARROW) / 2));
  }

  is_open() { return this.list != null; }

  _on_pressed() {
    Audio.play(Audio.CLICK);
    if (this.is_open()) this.close_list(); else this.open_list();
  }

  open_list() {
    if (this.list) return;
    const host = this.host || this.get_parent();
    const list = new LanguageList(this);
    this.list = list;
    host.add_child(list);
    list.position = new Vector2(0, 0);
    list.size = host.size.clone();
    list.place();
    list.appear();
  }

  close_list() {
    if (!this.list) return;
    const l = this.list;
    this.list = null;
    if (l.get_parent()) l.get_parent().remove_child(l);
    l.queue_free();
  }

  // Выбор строки: язык меняется сразу, список закрывается.
  pick(code) {
    Audio.play(Audio.CLICK);
    this.close_list();
    GameState.choose_language(code);
    this.sync();
  }

  _exit_tree() { this.close_list(); }
}
