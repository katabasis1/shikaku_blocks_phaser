// Сессия 39 (21.7, только порт — в Godot нет): окно магазина. Сцена — рукописная scenes_data/scenes_ui_shop_panel.js.
// Карточка CandyCard с фиолетовой шапкой «МАГАЗИН»; под ней — строка на товар каталога (Shop.items(), порядок Shop.ORDER):
// иконка (ad с чертой / hint / heart), название и описание — наши переводы (i18n/port_texts.js, а не названия из консоли
// Яндекса: все 7 языков под нашим контролем), «В запасе: N» у расходуемых; справа — кнопка цены PriceButton (сумма +
// значок валюты из SDK) или «КУПЛЕНО» у купленного «Без рекламы». Ниже — итог оплаты («Спасибо за покупку!» / «Покупка
// не прошла») и «ГОТОВО». Пока ждём оплату (Shop.pending), кнопки цен выключены; «ГОТОВО» и Esc закрывают окно всегда:
// итог засчитает Shop и без окна. Окно открывает меню (кнопка «МАГАЗИН», видна только при Shop.is_open()).
import { Control, PanelContainer, HBoxContainer, VBoxContainer, TextureRect, Label, MOUSE_FILTER_IGNORE, MOUSE_FILTER_PASS,
  SIZE_EXPAND_FILL, SIZE_SHRINK_CENTER, HORIZONTAL_ALIGNMENT_LEFT, HORIZONTAL_ALIGNMENT_CENTER, VERTICAL_ALIGNMENT_CENTER,
  EXPAND_IGNORE_SIZE, STRETCH_KEEP_ASPECT_CENTERED, FOCUS_NONE } from '../../gd/control.js';
import { NOTIFICATION_TRANSLATION_CHANGED } from '../../gd/node.js';
import { StyleBoxFlat, FONTS, load } from '../../gd/resources.js';
import { register_script } from '../../gd/scene.js';
import { Vector2 } from '../../gd/math.js';
import { TRANS_BACK, EASE_OUT } from '../../gd/tween.js';
import { Signal } from '../../core/signal.js';
import { Color } from '../../core/color.js';
import { TranslationServer, tr, fmt } from '../../core/i18n.js';
import { GameState } from '../../autoload/game_state.js';
import { Audio } from '../../autoload/audio.js';
import { Analytics } from '../../autoload/analytics.js';
import { Shop } from '../../autoload/shop.js';
import { PriceButton } from '../../scripts/price_button.js';
import { SettingsPanel } from './settings_panel.js';

const TEXTURE_FILTER_LINEAR_WITH_MIPMAPS = 4;
// Строки товаров: иконка (кадр атласа icons), черта поверх (у «Без рекламы»), название (msgid, %d — набор) и описание.
const ROWS = {
  no_ads: { icon: 'ad', slash: true, title: 'БЕЗ РЕКЛАМЫ', text: 'Никакой рекламы между уровнями' },
  hints_10: { icon: 'hint', slash: false, title: '+%d ПОДСКАЗОК', text: 'Подсказки без рекламы' },
  hearts_5: { icon: 'heart', slash: false, title: '+%d СЕРДЕЦ', text: 'Продолжай уровень без рекламы' },
};
const TITLE = 'МАГАЗИН'; // msgid
const NOTE_OK = 'Спасибо за покупку!'; // msgid
const NOTE_FAILED = 'Покупка не прошла'; // msgid
const OWNED = 'КУПЛЕНО'; // msgid
const STOCK = 'В запасе: %d'; // msgid
// Карточка 640 (поля CandyCard по 40 -> 560 внутри); строка: поля ROW_PAD, иконка ICON, кнопка цены PRICE_SIZE,
// зазоры ROW_SEP -> колонке текста остаётся TEXT_W. Название ужимается от TITLE_FONT до TITLE_MIN шагом 2.
const INNER_W = 560;
const ROW_PAD = new Vector2(18, 16);
const ROW_SEP = 14;
const ROW_RADIUS = 30;
const ICON = 72;
const PRICE_SIZE = new Vector2(168, 84);
const PRICE_FONT = 38;
const TEXT_W = INNER_W - 2 * ROW_PAD.x - ICON - PRICE_SIZE.x - 2 * ROW_SEP;
const TITLE_FONT = 30;
const TITLE_MIN = 20;
const TEXT_FONT = 22;
const STOCK_FONT = 22;
const OWNED_FONT = 26;
// «КУПЛЕНО» ужимается шагом 2 до OWNED_MIN, пока не влезет в PRICE_SIZE.x минус OWNED_PAD с каждой стороны
// (сессия 40: «ACQUISTATO» при 26 упиралось в рамку).
const OWNED_MIN = 18;
const OWNED_PAD = 14;
const ROW_BG = Color.html('#F3EFFF');
const TITLE_COLOR = Color.html('#4B2EA8');
const STOCK_COLOR = Color.html('#6A42E4');
const OWNED_BG = Color.html('#DDF8E8');
const OWNED_LINE = Color.html('#2FCF78');
const OK_COLOR = Color.html('#12733F');
const FAILED_COLOR = Color.html('#A3163A');
// Запас после покупки «подпрыгивает»: масштаб и время (без «Меньше движения»).
const PULSE_SCALE = 1.3;
const PULSE_TIME = 0.35;

export class ShopPanel extends Control {
  static _gd_class = 'Control';
  static ROWS = ROWS; static TITLE = TITLE; static NOTE_OK = NOTE_OK; static NOTE_FAILED = NOTE_FAILED;
  static OWNED_FONT = OWNED_FONT; static OWNED_MIN = OWNED_MIN; static OWNED_PAD = OWNED_PAD;
  static OWNED = OWNED; static STOCK = STOCK; static TEXT_W = TEXT_W; static ICON = ICON;
  static PRICE_SIZE = PRICE_SIZE; static PRICE_FONT = PRICE_FONT; static TITLE_FONT = TITLE_FONT; static TITLE_MIN = TITLE_MIN;
  static INNER_W = INNER_W; static PULSE_SCALE = PULSE_SCALE; static PULSE_TIME = PULSE_TIME;
  static OK_COLOR = OK_COLOR; static FAILED_COLOR = FAILED_COLOR;

  constructor() {
    super();
    this.closed = new Signal();
    this.note = ''; // итог оплаты (msgid; '' — нет)
    this.rows = new Map(); // id -> { row, title, text, stock, price, owned }
  }

  _ready() {
    const n = (p) => this.get_node(p);
    this.anim = n('AnimationPlayer');
    this.card = n('%Card');
    this.title_label = n('%Title');
    this.rows_box = n('%Rows');
    this.note_label = n('%Note');
    this.done_button = n('%DoneButton');
    this.hide();
    for (const id of Shop.ORDER) this.rows.set(id, this._make_row(id));
    this.done_button.pressed.connect(() => this._on_done_pressed(), this);
    this.card.resized.connect(() => this._on_card_resized(), this);
    Shop.changed.connect(() => this._on_shop_changed(), this);
    Shop.purchase_finished.connect((id, result) => this._on_purchase_finished(id, result), this);
    GameState.progress_changed.connect(() => this._on_shop_changed(), this);
    TranslationServer.changed.connect(() => this._notification(NOTIFICATION_TRANSLATION_CHANGED), this);
  }

  _make_row(id) {
    const spec = ROWS[id];
    const row = new PanelContainer();
    row.name = 'Row_' + id;
    row.mouse_filter = MOUSE_FILTER_PASS;
    const sb = new StyleBoxFlat();
    sb.bg_color = ROW_BG;
    sb.set_corner_radius_all(ROW_RADIUS);
    sb.content_margin_left = sb.content_margin_right = ROW_PAD.x;
    sb.content_margin_top = sb.content_margin_bottom = ROW_PAD.y;
    row.add_theme_stylebox_override('panel', sb);
    const hb = new HBoxContainer();
    hb.name = 'Line';
    hb.add_theme_constant_override('separation', ROW_SEP);
    hb.mouse_filter = MOUSE_FILTER_IGNORE;
    row.add_child(hb);

    const icon_box = new Control();
    icon_box.name = 'Icon';
    icon_box.custom_minimum_size = new Vector2(ICON, ICON);
    icon_box.size_flags_vertical = SIZE_SHRINK_CENTER;
    icon_box.mouse_filter = MOUSE_FILTER_IGNORE;
    hb.add_child(icon_box);
    const pic = (name) => {
      const t = new TextureRect();
      t.name = name;
      t.texture = load(`res://assets/icons/${name}.png`);
      t.expand_mode = EXPAND_IGNORE_SIZE;
      t.stretch_mode = STRETCH_KEEP_ASPECT_CENTERED;
      t.texture_filter = TEXTURE_FILTER_LINEAR_WITH_MIPMAPS;
      t.mouse_filter = MOUSE_FILTER_IGNORE;
      t.size = new Vector2(ICON, ICON);
      icon_box.add_child(t);
      return t;
    };
    pic(spec.icon);
    if (spec.slash) pic('slash');

    const texts = new VBoxContainer();
    texts.name = 'Texts';
    texts.size_flags_horizontal = SIZE_EXPAND_FILL;
    texts.size_flags_vertical = SIZE_SHRINK_CENTER;
    texts.add_theme_constant_override('separation', 2);
    texts.mouse_filter = MOUSE_FILTER_IGNORE;
    hb.add_child(texts);
    const label = (name, font, fs, color) => {
      const l = new Label();
      l.name = name;
      l.auto_translate = false; // переводит окно (tr / fmt)
      l.custom_minimum_size = new Vector2(TEXT_W, 0);
      if (font) l.add_theme_font_override('font', font);
      l.add_theme_font_size_override('font_size', fs);
      l.add_theme_color_override('font_color', color);
      l.add_theme_constant_override('outline_size', 0);
      l.add_theme_color_override('font_shadow_color', new Color(0, 0, 0, 0));
      texts.add_child(l);
      return l;
    };
    const title = label('Title', FONTS.black, TITLE_FONT, TITLE_COLOR);
    const text = label('Text', null, TEXT_FONT, Color.html('#8573C4'));
    text.theme_type_variation = 'CardText';
    text.autowrap_mode = 3; // AUTOWRAP_WORD_SMART
    const stock = label('Stock', FONTS.black, STOCK_FONT, STOCK_COLOR);
    stock.visible = Shop.kind_of(id) !== 'no_ads';

    const price = new PriceButton();
    price.name = 'Price';
    price.custom_minimum_size = PRICE_SIZE.clone();
    price.size_flags_vertical = SIZE_SHRINK_CENTER;
    price.focus_mode = FOCUS_NONE;
    price.add_theme_font_size_override('font_size', PRICE_FONT);
    price.pressed.connect(() => this._on_buy_pressed(id), this);
    hb.add_child(price);

    const owned = new Label();
    owned.name = 'Owned';
    owned.auto_translate = false;
    owned.visible = false;
    owned.custom_minimum_size = PRICE_SIZE.clone();
    owned.size_flags_vertical = SIZE_SHRINK_CENTER;
    owned.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER;
    owned.vertical_alignment = VERTICAL_ALIGNMENT_CENTER;
    const ob = new StyleBoxFlat();
    ob.bg_color = OWNED_BG;
    ob.border_color = OWNED_LINE;
    ob.set_border_width_all(4);
    ob.set_corner_radius_all(Math.round(PRICE_SIZE.y * 0.5));
    owned.add_theme_stylebox_override('normal', ob);
    owned.add_theme_font_override('font', FONTS.black);
    owned.add_theme_font_size_override('font_size', OWNED_FONT);
    owned.add_theme_color_override('font_color', OK_COLOR);
    owned.add_theme_constant_override('outline_size', 0);
    owned.add_theme_color_override('font_shadow_color', new Color(0, 0, 0, 0));
    hb.add_child(owned);

    this.rows_box.add_child(row);
    return { row, title, text, stock, price, owned };
  }

  // Размер названия: TITLE_FONT, а не влезает в TEXT_W — меньше шагом 2, не меньше TITLE_MIN.
  static title_size(font, s) {
    let fs = TITLE_FONT;
    while (fs - 2 >= TITLE_MIN && font.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x > TEXT_W) fs -= 2;
    return fs;
  }

  // Размер «КУПЛЕНО»: OWNED_FONT, а не влезает в рамку (PRICE_SIZE.x − 2·OWNED_PAD) — меньше шагом 2, не меньше OWNED_MIN.
  static owned_size(font, s) {
    let fs = OWNED_FONT;
    while (fs - 2 >= OWNED_MIN && font.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x > PRICE_SIZE.x - 2 * OWNED_PAD) fs -= 2;
    return fs;
  }
  static row_title(id) { return ROWS[id] ? fmt(tr(ROWS[id].title), Shop.amount_of(id)) : ''; }

  open() {
    this.note = '';
    this._sync();
    this.show();
    this._on_card_resized();
    this.anim.play('show');
    Analytics.shop('open');
  }

  close() {
    if (!this.visible) return;
    this.hide();
    this.closed.emit();
  }

  set_note(msgid) { this.note = msgid; this._sync(); }

  // Строки — по каталогу и сохранению: видна, если товар в каталоге; цена или «КУПЛЕНО»; запас; кнопки — Shop.can_buy.
  _sync() {
    const title = tr(TITLE);
    this.title_label.text = title;
    this.title_label.add_theme_font_size_override('font_size', SettingsPanel.title_size(this.title_label.get_theme_font('font'), title));
    for (const [id, r] of this.rows) {
      const item = Shop.catalog.get(id) || null;
      r.row.visible = item !== null;
      if (!item) continue;
      const t = ShopPanel.row_title(id);
      r.title.text = t;
      r.title.add_theme_font_size_override('font_size', ShopPanel.title_size(FONTS.black, t));
      r.text.text = tr(ROWS[id].text);
      const kind = Shop.kind_of(id);
      if (kind !== 'no_ads') r.stock.text = fmt(tr(STOCK), GameState.stock_left(kind));
      const owned = Shop.owned(id);
      r.owned.visible = owned;
      r.owned.text = tr(OWNED);
      r.owned.add_theme_font_size_override('font_size', ShopPanel.owned_size(FONTS.black, r.owned.text));
      r.price.visible = !owned;
      r.price.set_item(item);
      r.price.disabled = !Shop.can_buy(id);
    }
    this.note_label.visible = this.note !== '';
    this.note_label.text = this.note !== '' ? tr(this.note) : '';
    this.note_label.add_theme_color_override('font_color', this.note === NOTE_OK ? OK_COLOR : FAILED_COLOR);
  }

  _on_shop_changed() {
    if (!this.visible) return;
    if (!Shop.is_open()) { this.close(); return; }
    this._sync();
  }

  _on_buy_pressed(id) {
    if (!this.visible || !Shop.can_buy(id)) return;
    Audio.play(Audio.CLICK);
    this.note = '';
    Shop.buy(id); // changed -> _sync: кнопки выключены, пока ждём оплату
    this._sync();
  }

  _on_purchase_finished(id, result) {
    if (!this.visible) return;
    const ok = result === 'ok';
    this.note = ok ? NOTE_OK : NOTE_FAILED;
    this._sync();
    if (!ok) return;
    Audio.play(Audio.STAR);
    const r = this.rows.get(id);
    if (r) this._pulse(Shop.kind_of(id) === 'no_ads' ? r.owned : r.stock);
  }

  // «Подпрыгнуть»: запас или «КУПЛЕНО» после оплаты (с «Меньше движения» — нет).
  _pulse(c) {
    if (GameState.reduce_motion || !c.is_inside_tree()) return;
    c.pivot_offset = c.size.mul(0.5);
    c.scale = new Vector2(PULSE_SCALE, PULSE_SCALE);
    c.create_tween().tween_property(c, 'scale', new Vector2(1, 1), PULSE_TIME).set_trans(TRANS_BACK).set_ease(EASE_OUT);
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

register_script('res://scenes/ui/shop_panel.gd', ShopPanel);
