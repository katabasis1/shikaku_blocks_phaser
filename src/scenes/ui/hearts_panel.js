// Порт scenes/ui/hearts_panel.gd (class_name HeartsPanel extends Control): окно «Сердца закончились» (20.1b).
// Карточка как у паузы (CandyCard с фиолетовой шапкой шириной SettingsPanel.CARD_W, заголовок ужимается —
// SettingsPanel.title_size; появление — AnimationPlayer «show»). Под шапкой — пустые сердца попытки (HeartsBar),
// пояснение и кнопки: «ПРОДОЛЖИТЬ / +1 СЕРДЦЕ» (за рекламу — со значком ad.png; за купленные — «СЕРДЕЦ: N»), «ЗАНОВО» (светлая 400×80 или
// главная зелёная 400×110, когда продолжить нельзя), «ПРОПУСТИТЬ УРОВЕНЬ» (21.3, только skip_offered), «⌂ В меню».
// Окно ничего не решает само: что предложить — offer_for, что делать после рекламы — after_ad (модель
// tools/hearts_model.py, строки W и D эталона tests/hearts_expected.txt). Сессия 58 (порт): предела продолжений нет —
// предложения LIMIT («Продолжений на этом уровне больше нет») больше нет, продолжить можно всегда (за рекламу, за
// купленные, бесплатно; без рекламы и бесплатного — NO_AD и «КУПИТЬ СЕРДЦА»). Пока идёт реклама (set_busy) кнопки
// выключены. Esc окно не закрывает. Звук клика у «Продолжить», «Пропустить уровень» и «В меню» — окно, у «Заново» — Game.
// Сессия 55 (порт, в Godot нет): «КУПИТЬ СЕРДЦА» (светлая 400×80 со значком тележки, создаётся в коде) — сразу под
// «Продолжить»; ведёт в магазин (shop_pressed — Game открывает окно магазина поверх уровня). Видна, когда магазин показан
// и в нём есть сердца (shop, open(…, can_shop)), а продолжить можно только за рекламу или нельзя никак (shop_offered:
// AD / NO_AD): бесплатное или из запаса — без покупки.
import { Control, TextureRect, MOUSE_FILTER_IGNORE, FOCUS_NONE, EXPAND_IGNORE_SIZE, STRETCH_KEEP_ASPECT_CENTERED } from '../../gd/control.js';
import { load } from '../../gd/resources.js';
import { NOTIFICATION_TRANSLATION_CHANGED } from '../../gd/node.js';
import { register_script } from '../../gd/scene.js';
import { Vector2 } from '../../gd/math.js';
import { Signal } from '../../core/signal.js';
import { TranslationServer, tr, fmt } from '../../core/i18n.js';
import { Audio } from '../../autoload/audio.js';
import { SoftShadow } from '../../scripts/soft_shadow.js';
import { CandyButton } from '../../scripts/candy_button.js';
import { PillButton, Tone } from '../../scripts/pill_button.js';
import { SettingsPanel } from './settings_panel.js';
import { HeartsBar } from '../game/hearts_bar.js';

const TEXTURE_FILTER_LINEAR_WITH_MIPMAPS = 4;
// Что предложить: AD — за рекламу; FREE — рекламы нет, бесплатное ещё можно; NO_AD — ни рекламы, ни бесплатного.
// STOCK (21.7) — сердце из купленного запаса (выбирает Game.hearts_offer вместо AD / NO_AD, модель offer_for не меняется).
// Сессия 58: LIMIT (возрождения исчерпаны) убрано вместе с пределом.
const Offer = { AD: 0, FREE: 1, NO_AD: 2, STOCK: 3 };
// После рекламы за сердце: REVIVE — награда пришла; NOTE_CLOSED — закрыл раньше; FREE — не показалась, бесплатное
// ещё можно; NOTE_FAILED — не показалась, бесплатное уже брали.
const After = { REVIVE: 0, NOTE_CLOSED: 1, FREE: 2, NOTE_FAILED: 3 };
const NOTE_CLOSED = 'Сердце дают, если досмотреть рекламу до конца'; // msgid
const NOTE_FAILED = 'Реклама не загрузилась. Попробуй ещё раз или начни заново'; // msgid
const NOTE_SKIP_CLOSED = 'Уровень пропускается, если досмотреть рекламу до конца'; // msgid
const BUY = 'КУПИТЬ СЕРДЦА'; // msgid (сессия 55)
// Сессия 57: продолжение за купленные запас не списывает — попытка живёт на всех купленных, поэтому у STOCK подпись
// «СЕРДЕЦ: N» (N — запас, set_stock; двоеточие — без форм множественного числа), а не «+1 СЕРДЦЕ».
const STOCK_SUB = 'СЕРДЕЦ: %d'; // msgid
const BUY_ICON = 'res://assets/icons/shop.png';
const RESTART_MINOR = new Vector2(400.0, 80.0);
const RESTART_MAIN = new Vector2(400.0, 110.0);
const MINOR_FONT = 30;
const BADGE_SHAPE = new Vector2(0.9375, 0.8984);
const BADGE_ROUND = 0.6;

export class HeartsPanel extends Control {
  static _gd_class = 'Control';
  static Offer = Offer; static After = After;
  // Имена значений (как Offer.keys() / After.keys() в Godot).
  static OFFER_KEYS = Object.keys(Offer); static AFTER_KEYS = Object.keys(After);
  static NOTE_CLOSED = NOTE_CLOSED; static NOTE_FAILED = NOTE_FAILED; static NOTE_SKIP_CLOSED = NOTE_SKIP_CLOSED;
  static BUY = BUY; static BUY_ICON = BUY_ICON;
  static RESTART_MINOR = RESTART_MINOR; static RESTART_MAIN = RESTART_MAIN; static MINOR_FONT = MINOR_FONT;
  static BADGE_SHAPE = BADGE_SHAPE; static BADGE_ROUND = BADGE_ROUND;

  constructor() {
    super();
    this.continue_pressed = new Signal();
    this.restart_pressed = new Signal();
    this.home_pressed = new Signal();
    this.skip_pressed = new Signal();
    this.shop_pressed = new Signal(); // «КУПИТЬ СЕРДЦА» (сессия 55)
    this.offer = Offer.AD;
    this.busy = false;  // ждём рекламу: кнопки выключены
    this.note = '';     // пояснение вместо обычного (msgid; '' — по предложению)
    this.skip = false;  // кнопка «Пропустить уровень» есть
    this.shop = false;  // магазин с сердцами есть: «КУПИТЬ СЕРДЦА» при AD / NO_AD (shop_offered)
    this.stock = 0;     // сессия 57: купленных сердец (подпись STOCK), задаёт Game — set_stock
  }

  _ready() {
    const n = (p) => this.get_node(p);
    this.anim = n('AnimationPlayer');
    this.card = n('%Card');
    this.title_label = n('%Title');
    this.hearts_row = n('%HeartsRow');
    this.text_label = n('%Text');
    this.continue_button = n('%ContinueButton');
    this.ad_badge = n('%ContinueAdBadge');
    this.restart_button = n('%RestartButton');
    this.skip_button = n('%SkipButton');
    this.skip_badge = n('%SkipAdBadge');
    this.home_button = n('%HomeButton');
    this.buy_button = this._make_buy_button();
    this.buy_badge = this.buy_button.get_node('BuyBadge');

    this.hide();
    this.continue_button.pressed.connect(() => this._on_continue_pressed(), this);
    this.restart_button.pressed.connect(() => this._on_restart_pressed(), this);
    this.home_button.pressed.connect(() => this._on_home_pressed(), this);
    this.skip_button.pressed.connect(() => this._on_skip_pressed(), this);
    this.buy_button.pressed.connect(() => this._on_buy_pressed(), this);
    this.card.resized.connect(() => this._on_card_resized(), this);
    for (const badge of [this.ad_badge, this.skip_badge, this.buy_badge]) {
      badge.texture_filter = TEXTURE_FILTER_LINEAR_WITH_MIPMAPS;
      SoftShadow.attach(badge, BADGE_SHAPE, BADGE_ROUND, new Vector2(0.0, CandyButton.BADGE_SHADOW_OFFSET),
        CandyButton.BADGE_SHADOW_BLUR, CandyButton.BADGE_SHADOW_STRENGTH);
    }
    TranslationServer.changed.connect(() => this._notification(NOTIFICATION_TRANSLATION_CHANGED), this);
  }

  // «КУПИТЬ СЕРДЦА» — сразу под «Продолжить», как «Заново» (светлая RESTART_MINOR, шрифт MINOR_FONT); в углу — значок
  // тележки (как значок рекламы у «Продолжить»): кнопка ведёт в магазин. Скрыта, пока не shop_offered.
  _make_buy_button() {
    const b = new PillButton();
    b.name = 'BuyButton';
    b.tone = Tone.LIGHT;
    b.focus_mode = FOCUS_NONE;
    b.custom_minimum_size = RESTART_MINOR.clone();
    b.size_flags_horizontal = this.restart_button.size_flags_horizontal;
    b.add_theme_font_size_override('font_size', MINOR_FONT);
    b.text = BUY;
    b.visible = false;
    const badge = new TextureRect();
    badge.name = 'BuyBadge';
    badge.mouse_filter = MOUSE_FILTER_IGNORE;
    badge.texture = load(BUY_ICON);
    badge.expand_mode = EXPAND_IGNORE_SIZE;
    badge.stretch_mode = STRETCH_KEEP_ASPECT_CENTERED;
    badge.anchor_left = 1; badge.anchor_right = 1;
    badge.offset_left = -30; badge.offset_top = -30; badge.offset_right = 30; badge.offset_bottom = 30;
    badge.grow_horizontal = 0;
    b.add_child(badge);
    const box = this.continue_button.get_parent();
    box.add_child(b);
    box.move_child(b, this.continue_button.get_index() + 1);
    return b;
  }

  // «КУПИТЬ СЕРДЦА» в окне (сессия 55): магазин с сердцами есть (shop_on), а продолжить можно только за рекламу (AD)
  // или нельзя никак (NO_AD). FREE и STOCK продолжают без покупки.
  static shop_offered(shop_on, as_offer) { return !!shop_on && (as_offer === Offer.AD || as_offer === Offer.NO_AD); }

  // Что предложить (модель — offer_for в tools/hearts_model.py; сессия 58 — без «можно возродиться»: предела нет).
  static offer_for(ad_available, can_free) {
    if (ad_available) return Offer.AD;
    return can_free ? Offer.FREE : Offer.NO_AD;
  }

  // Предлагать «Пропустить уровень» (21.3): флаг, новый уровень основного пути, outs ≥ max(after_outs, 1), реклама есть.
  static skip_offered(flag_on, frontier, outs, after_outs, ad_available) {
    return !!(flag_on && frontier && outs >= Math.max(after_outs, 1) && ad_available);
  }

  // Реклама за сердце закончилась (модель — after_ad в tools/hearts_model.py).
  static after_ad(rewarded, result, can_free) {
    if (rewarded) return After.REVIVE;
    if (result === 'closed') return After.NOTE_CLOSED;
    return can_free ? After.FREE : After.NOTE_FAILED;
  }

  // Пояснение под сердцами для предложения o (msgid).
  static offer_text(o) {
    switch (o) {
      case Offer.AD: return 'Посмотри рекламу и продолжи с того же места'; // msgid
      case Offer.FREE: return 'Держи ещё одно сердце и продолжай с того же места'; // msgid
      case Offer.STOCK: return 'Продолжай с того же места на купленных сердцах'; // msgid (сессия 57)
    }
    return 'Реклама сейчас недоступна. Начни заново — с полными сердцами'; // msgid (NO_AD)
  }

  // Показать окно: предложение as_offer, сердец на попытку n_hearts (все пустые); can_skip — есть «Пропустить уровень»;
  // can_shop — магазин с сердцами есть (сессия 55; кнопка — по shop_offered).
  open(as_offer, n_hearts, can_skip = false, can_shop = false) {
    this.busy = false;
    this.note = '';
    this.skip = !!can_skip;
    this.shop = !!can_shop;
    this.hearts_row.custom_minimum_size = HeartsBar.row_size(n_hearts);
    this.hearts_row.show_hearts(0, n_hearts);
    this.hearts_row.visible = n_hearts > 0;
    this.set_offer(as_offer);
    this.show();
    this._on_card_resized();
    this.anim.play('show');
  }

  close() {
    this.busy = false;
    this.hide();
  }

  set_offer(as_offer) { this.offer = as_offer; this._sync(); }
  set_skip(on) { this.skip = !!on; this._sync(); }
  set_shop(on) { this.shop = !!on; this._sync(); }
  set_stock(n) {
    n = Math.max(0, Math.trunc(n) || 0);
    if (n === this.stock) return;
    this.stock = n;
    if (this.is_node_ready()) this._update_texts();
  }
  buy_shown() { return HeartsPanel.shop_offered(this.shop, this.offer); }
  set_note(msgid) { this.note = msgid; this._sync(); }
  set_busy(on) { this.busy = !!on; this._sync(); }
  can_continue() { return this.offer === Offer.AD || this.offer === Offer.FREE || this.offer === Offer.STOCK; }

  _sync() {
    const cont = this.can_continue();
    this.continue_button.visible = cont;
    this.ad_badge.visible = this.offer === Offer.AD;
    this.restart_button.tone = cont ? Tone.LIGHT : Tone.GREEN;
    this.restart_button.custom_minimum_size = (cont ? RESTART_MINOR : RESTART_MAIN).clone();
    if (cont) this.restart_button.add_theme_font_size_override('font_size', MINOR_FONT);
    else this.restart_button.remove_theme_font_size_override('font_size');
    this.skip_button.visible = this.skip;
    this.buy_button.visible = this.buy_shown();
    this.buy_button.disabled = this.busy;
    this.continue_button.disabled = this.busy;
    this.restart_button.disabled = this.busy;
    this.skip_button.disabled = this.busy;
    this.home_button.disabled = this.busy;
    this._update_texts();
  }

  _update_texts() {
    const title = tr('СЕРДЦА ЗАКОНЧИЛИСЬ');
    this.title_label.text = title;
    this.title_label.add_theme_font_size_override('font_size', SettingsPanel.title_size(this.title_label.get_theme_font('font'), title));
    this.continue_button.subtitle = this.offer === Offer.STOCK ? fmt(tr(STOCK_SUB), this.stock) : tr('+1 СЕРДЦЕ');
    this.text_label.text = tr(this.note !== '' ? this.note : HeartsPanel.offer_text(this.offer));
  }

  _unhandled_input(event) {
    // Esc окно не закрывает, но и до игры не доходит: пауза под окном не открывается.
    if (this.is_visible_in_tree() && event.is_action_pressed('ui_cancel')) this.get_viewport().set_input_as_handled();
  }

  _notification(what) {
    if (what === NOTIFICATION_TRANSLATION_CHANGED && this.is_node_ready() && this.visible) this._update_texts();
  }

  _on_continue_pressed() {
    if (this.busy) return;
    Audio.play(Audio.CLICK);
    this.continue_pressed.emit();
  }

  _on_restart_pressed() {
    if (this.busy) return;
    this.restart_pressed.emit();
  }

  _on_home_pressed() {
    if (this.busy) return;
    Audio.play(Audio.CLICK);
    this.home_pressed.emit();
  }

  _on_skip_pressed() {
    if (this.busy || !this.skip) return;
    Audio.play(Audio.CLICK);
    this.skip_pressed.emit();
  }

  _on_buy_pressed() {
    if (this.busy || !this.buy_shown()) return;
    Audio.play(Audio.CLICK);
    this.shop_pressed.emit();
  }

  _on_card_resized() { this.card.pivot_offset = this.card.size.mul(0.5); }
}

register_script('res://scenes/ui/hearts_panel.gd', HeartsPanel);
