// Порт scenes/ui/streak_panel.gd (class_name StreakPanel extends Control): окно «Серия под угрозой» (21.4) —
// «заморозка» серии задачи дня за рекламу. Открывает меню по «ЗАДАЧА ДНЯ», когда пропущен ровно вчерашний день
// (GameState.freezable_streak, флаги streak_freeze / streak_freeze_min, реклама есть — Menu.freeze_offer).
// Вид — как HeartsPanel: CandyCard шириной SettingsPanel.CARD_W, заголовок ужимается (SettingsPanel.title_size),
// появление — «show». Кнопки: «СПАСТИ СЕРИЮ / СЕРИЯ N» (зелёная 400×110 со значком ad.png), «НАЧАТЬ НОВУЮ СЕРИЮ»
// (светлая 400×80; когда спасти нельзя — главная зелёная NEW_MAIN шрифтом MAIN_FONT), «Не сейчас» (CardLink; Esc — то же).
// Окно ничего не решает само: рекламу, GameState.freeze_streak и переход в задачу дня делает меню. Пока идёт реклама
// (set_busy) кнопки выключены, Esc не действует. Звук клика у кнопок играет окно.
import { Control } from '../../gd/control.js';
import { NOTIFICATION_TRANSLATION_CHANGED } from '../../gd/node.js';
import { register_script } from '../../gd/scene.js';
import { Vector2 } from '../../gd/math.js';
import { Signal } from '../../core/signal.js';
import { TranslationServer, tr, fmt } from '../../core/i18n.js';
import { Audio } from '../../autoload/audio.js';
import { SoftShadow } from '../../scripts/soft_shadow.js';
import { CandyButton } from '../../scripts/candy_button.js';
import { Tone } from '../../scripts/pill_button.js';
import { SettingsPanel } from './settings_panel.js';
import { HeartsPanel } from './hearts_panel.js';

const TEXTURE_FILTER_LINEAR_WITH_MIPMAPS = 4;
// Закрыл рекламу раньше награды. Не показалась — HeartsPanel.NOTE_FAILED (тот же текст).
const NOTE_CLOSED = 'Серия сохраняется, если досмотреть рекламу до конца'; // msgid
// Не показалась, и рекламы за награду больше нет.
const NOTE_NO_AD = 'Реклама сейчас недоступна. Можно начать новую серию'; // msgid
const TEXT = 'Вчера задача дня не решена. Посмотри рекламу — и серия продолжится'; // msgid
// «Начать новую серию»: второстепенная (спасти можно) и главная (нельзя) — размер и шрифт.
const NEW_MINOR = new Vector2(400.0, 80.0);
const NEW_MAIN = new Vector2(480.0, 110.0);
const MINOR_FONT = 30;
const MAIN_FONT = 36;

export class StreakPanel extends Control {
  static _gd_class = 'Control';
  static NOTE_CLOSED = NOTE_CLOSED; static NOTE_NO_AD = NOTE_NO_AD; static TEXT = TEXT;
  static NEW_MINOR = NEW_MINOR; static NEW_MAIN = NEW_MAIN; static MINOR_FONT = MINOR_FONT; static MAIN_FONT = MAIN_FONT;

  constructor() {
    super();
    this.save_pressed = new Signal();
    this.new_streak_pressed = new Signal();
    this.closed = new Signal();
    this.streak = 0;      // какую серию спасаем
    this.can_save = true; // кнопка «Спасти серию» есть (реклама есть)
    this.busy = false;    // ждём рекламу: кнопки выключены
    this.note = '';       // пояснение вместо обычного (msgid; '' — TEXT)
  }

  _ready() {
    const n = (p) => this.get_node(p);
    this.anim = n('AnimationPlayer');
    this.card = n('%Card');
    this.title_label = n('%Title');
    this.text_label = n('%Text');
    this.save_button = n('%SaveButton');
    this.ad_badge = n('%SaveAdBadge');
    this.new_button = n('%NewButton');
    this.later_button = n('%LaterButton');

    this.hide();
    this.save_button.pressed.connect(() => this._on_save_pressed(), this);
    this.new_button.pressed.connect(() => this._on_new_pressed(), this);
    this.later_button.pressed.connect(() => this._on_later_pressed(), this);
    this.card.resized.connect(() => this._on_card_resized(), this);
    this.ad_badge.texture_filter = TEXTURE_FILTER_LINEAR_WITH_MIPMAPS;
    SoftShadow.attach(this.ad_badge, HeartsPanel.BADGE_SHAPE, HeartsPanel.BADGE_ROUND,
      new Vector2(0.0, CandyButton.BADGE_SHADOW_OFFSET), CandyButton.BADGE_SHADOW_BLUR, CandyButton.BADGE_SHADOW_STRENGTH);
    TranslationServer.changed.connect(() => this._notification(NOTIFICATION_TRANSLATION_CHANGED), this);
  }

  // Показать окно: спасаем серию n дней.
  open(n) {
    this.streak = n | 0;
    this.busy = false;
    this.note = '';
    this.can_save = true;
    this._sync();
    this.show();
    this._on_card_resized();
    this.anim.play('show');
  }

  close() {
    this.busy = false;
    this.hide();
  }

  set_can_save(on) { this.can_save = !!on; this._sync(); }
  set_note(msgid) { this.note = msgid; this._sync(); }
  set_busy(on) { this.busy = !!on; this._sync(); }

  _sync() {
    const cs = this.can_save;
    this.save_button.visible = cs;
    this.ad_badge.visible = cs;
    this.new_button.tone = cs ? Tone.LIGHT : Tone.GREEN;
    this.new_button.custom_minimum_size = (cs ? NEW_MINOR : NEW_MAIN).clone();
    this.new_button.add_theme_font_size_override('font_size', cs ? MINOR_FONT : MAIN_FONT);
    this.save_button.disabled = this.busy;
    this.new_button.disabled = this.busy;
    this.later_button.disabled = this.busy;
    this._update_texts();
  }

  _update_texts() {
    const title = tr('СЕРИЯ ПОД УГРОЗОЙ');
    this.title_label.text = title;
    this.title_label.add_theme_font_size_override('font_size', SettingsPanel.title_size(this.title_label.get_theme_font('font'), title));
    this.save_button.subtitle = fmt(tr('СЕРИЯ %d'), this.streak);
    this.text_label.text = tr(this.note !== '' ? this.note : TEXT);
  }

  _unhandled_input(event) {
    // Esc — «Не сейчас»; пока идёт реклама — ничего, но и до меню не доходит.
    if (!this.is_visible_in_tree() || !event.is_action_pressed('ui_cancel')) return;
    this.get_viewport().set_input_as_handled();
    this._on_later_pressed();
  }

  _notification(what) {
    if (what === NOTIFICATION_TRANSLATION_CHANGED && this.is_node_ready() && this.visible) this._update_texts();
  }

  _on_save_pressed() {
    if (this.busy || !this.can_save) return;
    Audio.play(Audio.CLICK);
    this.save_pressed.emit();
  }

  _on_new_pressed() {
    if (this.busy) return;
    Audio.play(Audio.CLICK);
    this.new_streak_pressed.emit();
  }

  _on_later_pressed() {
    if (this.busy) return;
    Audio.play(Audio.CLICK);
    this.close();
    this.closed.emit();
  }

  _on_card_resized() { this.card.pivot_offset = this.card.size.mul(0.5); }
}

register_script('res://scenes/ui/streak_panel.gd', StreakPanel);
