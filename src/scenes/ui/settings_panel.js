// Порт scenes/ui/settings_panel.gd (class_name SettingsPanel extends Control): окно настроек (меню) и паузы (игра).
// Переключатели музыка / звуки / вибрация (вибрация — где она есть, GameState.can_vibrate()), под ними — светлая
// таблетка «Меньше движения: выкл / вкл». В меню — ещё сброс прогресса с подтверждением, в паузе — «Продолжить» и
// «В меню». Вид (STYLE 11): карточка CandyCard с фиолетовой шапкой, заголовок ужимается под ширину (title_size),
// главная — зелёная PillButton 400×110 («ГОТОВО» / «ПРОДОЛЖИТЬ»), второстепенное — «Сбросить прогресс» (настройки)
// или ссылка «⌂ В меню» (пауза). Подтверждение сброса — в той же карточке. Появление — AnimationPlayer «show».
// Таблетки разработчика («Меньше движения», «Сбросить прогресс») — только при dev_tools (OS.is_debug_build()).
// Скрытое: METER_TAPS быстрых касаний заголовка — счётчик кадров (Quality.toggle_meter, только dev_tools).
// «Оценить игру» — золотая таблетка в настройках после обучения, пока YSDK.can_offer_review (rate_shown).
//   Отличие от Godot (сессия 22): дуга звёзд RateStars — часть таблетки, а не её сосед в RateBox. Звёзды лежат в
//   лице таблетки (PillButton.face) и вместе с ней растут при наведении (Desktop, ×1,05), сжимаются при нажатии,
//   отпрыгивают при отпускании и тускнеют, когда кнопка выключена; касание звезды — касание кнопки (_rate_has_point).
// Номер версии — мелко под карточкой («v» + Analytics.version()).
// Сессия 34 (нет в Godot): сразу под переключателями — выбор языка LanguagePicker (scripts/language_picker.js), и в
//   настройках, и в паузе. Создаётся в _ready (сцена settings_panel.tscn собирается из Godot-проекта и не меняется);
//   выпадающий список кладётся поверх окна (host = SettingsPanel), закрывается вместе с окном и по Esc.
import { Control, MOUSE_FILTER_PASS, HORIZONTAL_ALIGNMENT_LEFT } from '../../gd/control.js';
import { NOTIFICATION_TRANSLATION_CHANGED } from '../../gd/node.js';
import { preload } from '../../gd/resources.js';
import { register_script } from '../../gd/scene.js';
import { InputEventMouseButton, MOUSE_BUTTON_LEFT } from '../../gd/input.js';
import { Signal } from '../../core/signal.js';
import { TranslationServer, tr } from '../../core/i18n.js';
import { OS, Time } from '../../core/env.js';
import { GameState } from '../../autoload/game_state.js';
import { Audio } from '../../autoload/audio.js';
import { YSDK } from '../../autoload/ysdk.js';
import { Analytics } from '../../autoload/analytics.js';
import { Quality } from '../../autoload/quality.js';
import { LanguagePicker } from '../../scripts/language_picker.js';

const Mode = { SETTINGS: 0, PAUSE: 1 };
const ICONS = {};
const icon = (n) => ICONS[n] || (ICONS[n] = preload(`res://assets/icons/${n}.png`));
// Короткий толчок при включении вибрации — чтобы игрок сразу почувствовал.
const VIBRATION_PREVIEW_MS = 40;
// Ширина карточки; заголовок в шапке — от TITLE_SIZE (тип темы CardTitle) до TITLE_MIN_SIZE.
const CARD_W = 560.0;
const TITLE_SIZE = 42;
const TITLE_MIN_SIZE = 30;
// Поля карточки слева и справа (тип темы CandyCard) и полная толщина обводки CardTitle.
const CARD_PAD = 40.0;
const TITLE_OUTLINE = 10.0;
// Счётчик кадров: касаний заголовка подряд и наибольший промежуток между ними, с.
const METER_TAPS = 5;
const METER_TAP_GAP = 0.5;

export class SettingsPanel extends Control {
  static _gd_class = 'Control';
  static Mode = Mode;
  static get MUSIC_ON() { return icon('music_on'); } static get MUSIC_OFF() { return icon('music_off'); }
  static get SFX_ON() { return icon('sound_on'); } static get SFX_OFF() { return icon('sound_off'); }
  static get VIBRATION_ON() { return icon('vibration_on'); } static get VIBRATION_OFF() { return icon('vibration_off'); }
  static VIBRATION_PREVIEW_MS = VIBRATION_PREVIEW_MS;
  static CARD_W = CARD_W; static TITLE_SIZE = TITLE_SIZE; static TITLE_MIN_SIZE = TITLE_MIN_SIZE;
  static CARD_PAD = CARD_PAD; static TITLE_OUTLINE = TITLE_OUTLINE;
  static METER_TAPS = METER_TAPS; static METER_TAP_GAP = METER_TAP_GAP;
  // Показывать таблетки разработчика. По умолчанию — только в отладочной сборке; тесты подменяют.
  static dev_tools = OS.is_debug_build();

  constructor() {
    super();
    this.closed = new Signal();        // окно закрыто: «Готово» / «Продолжить» / Esc
    this.home_pressed = new Signal();  // «В меню» (только пауза); closed при этом не приходит
    this.progress_wiped = new Signal(); // прогресс сброшен (только настройки)
    this.mode = Mode.SETTINGS;
    this._taps = 0;
    this._tap_at = -100000;
  }

  _ready() {
    const n = (p) => this.get_node(p);
    this.anim = n('AnimationPlayer');
    this.card = n('%Card');
    this.main_box = n('%MainBox');
    this.confirm_box = n('%ConfirmBox');
    this.title_label = n('%Title');
    this.music_button = n('%MusicButton');
    this.sfx_button = n('%SfxButton');
    this.vibration_button = n('%VibrationButton');
    this.vibration_toggle = n('%VibrationToggle');
    this.motion_button = n('%MotionButton');
    this.rate_box = n('%RateBox');
    this.rate_button = n('%RateButton');
    this.rate_stars = this.rate_box.get_node('RateStars');
    this.home_button = n('%HomeButton');
    this.close_button = n('%CloseButton');
    this.reset_button = n('%ResetButton');
    this.cancel_reset_button = n('%CancelResetButton');
    this.confirm_reset_button = n('%ConfirmResetButton');
    this.version_label = n('%VersionLabel');
    // Выбор языка — сразу под строкой переключателей.
    this.language_picker = new LanguagePicker();
    this.language_picker.host = this;
    this.main_box.add_child(this.language_picker);
    this.main_box.move_child(this.language_picker, n('%MusicButton').get_parent().get_parent().get_index() + 1);

    this.hide();
    this.music_button.pressed.connect(() => this._on_music_pressed(), this);
    this.sfx_button.pressed.connect(() => this._on_sfx_pressed(), this);
    this.vibration_button.pressed.connect(() => this._on_vibration_pressed(), this);
    this.motion_button.pressed.connect(() => this._on_motion_pressed(), this);
    this.rate_button.pressed.connect(() => this._on_rate_pressed(), this);
    this._attach_rate_stars();
    this.home_button.pressed.connect(() => this._on_home_pressed(), this);
    this.close_button.pressed.connect(() => this._on_close_pressed(), this);
    this.reset_button.pressed.connect(() => this._on_reset_pressed(), this);
    this.cancel_reset_button.pressed.connect(() => this._on_cancel_reset_pressed(), this);
    this.confirm_reset_button.pressed.connect(() => this._on_confirm_reset_pressed(), this);
    GameState.settings_changed.connect(() => this._refresh(), this);
    YSDK.review_availability_changed.connect(() => this._update_rate(), this);
    this.card.resized.connect(() => this._on_card_resized(), this);
    this.title_label.mouse_filter = MOUSE_FILTER_PASS;
    this.title_label.gui_input.connect((ev) => this._on_title_input(ev), this);
    this.version_label.text = 'v' + Analytics.version();
    TranslationServer.changed.connect(() => this._notification(NOTIFICATION_TRANSLATION_CHANGED), this);
  }

  // Показывает окно в режиме Mode.SETTINGS или Mode.PAUSE.
  open(as_mode) {
    this.mode = as_mode;
    const pause = this.mode === Mode.PAUSE;
    this.home_button.visible = pause;
    this.reset_button.visible = SettingsPanel.dev_tools && !pause;
    this.motion_button.visible = SettingsPanel.dev_tools;
    this.vibration_toggle.visible = GameState.can_vibrate();
    this._update_rate();
    this.language_picker.close_list();
    this._show_confirm(false);
    this._refresh();
    this.show();
    this._on_card_resized();
    this.anim.play('show');
  }

  close() {
    if (!this.visible) return;
    this.language_picker.close_list();
    this.hide();
    this.closed.emit();
  }

  _unhandled_input(event) {
    // Esc (ui_cancel): из подтверждения — назад, иначе закрыть окно.
    if (!this.is_visible_in_tree() || !event.is_action_pressed('ui_cancel')) return;
    this.get_viewport().set_input_as_handled();
    if (this.language_picker.is_open()) this.language_picker.close_list();
    else if (this.confirm_box.visible) this._on_cancel_reset_pressed();
    else this._on_close_pressed();
  }

  _notification(what) {
    // Язык сменился, пока окно открыто, — перерисовать тексты, заданные из кода.
    if (what === NOTIFICATION_TRANSLATION_CHANGED && this.is_node_ready() && this.visible) {
      this._update_texts();
      this._refresh();
    }
  }

  // Заголовок в шапке и надпись главной кнопки — по режиму и виду (основной / подтверждение сброса).
  _update_texts() {
    const pause = this.mode === Mode.PAUSE;
    this.close_button.text = pause ? tr('ПРОДОЛЖИТЬ') : tr('ГОТОВО');
    let title = tr('НАСТРОЙКИ');
    if (this.confirm_box.visible) title = tr('СБРОСИТЬ ПРОГРЕСС?');
    else if (pause) title = tr('ПАУЗА');
    this.title_label.text = title;
    this.title_label.add_theme_font_size_override('font_size', SettingsPanel.title_size(this.title_label.get_theme_font('font'), title));
  }

  // Размер заголовка в шапке: TITLE_SIZE, а не влезает в карточку (без полей и обводки) — меньше, шагом 2, но не
  // меньше TITLE_MIN_SIZE.
  static title_size(font, text) {
    const room = CARD_W - 2.0 * CARD_PAD;
    let fs = TITLE_SIZE;
    while (fs > TITLE_MIN_SIZE && font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x + TITLE_OUTLINE > room) fs -= 2;
    return fs;
  }

  _on_card_resized() { this.card.pivot_offset = this.card.size.mul(0.5); }

  _refresh() {
    SettingsPanel._set_toggle(this.music_button, GameState.music_on, SettingsPanel.MUSIC_ON, SettingsPanel.MUSIC_OFF);
    SettingsPanel._set_toggle(this.sfx_button, GameState.sfx_on, SettingsPanel.SFX_ON, SettingsPanel.SFX_OFF);
    SettingsPanel._set_toggle(this.vibration_button, GameState.vibration_on, SettingsPanel.VIBRATION_ON, SettingsPanel.VIBRATION_OFF);
    this.motion_button.text = GameState.reduce_motion ? tr('Меньше движения: вкл') : tr('Меньше движения: выкл');
  }

  // Кнопки — CandyButton: картинка — лицо кнопки, «выключено» нарисовано на самой PNG (*_off.png).
  static _set_toggle(button, on, icon_on, icon_off) { button.set_face(on ? icon_on : icon_off); }

  _show_confirm(on) {
    this.main_box.visible = !on;
    this.confirm_box.visible = on;
    this._update_texts();
  }

  _on_music_pressed() { GameState.set_music(!GameState.music_on); Audio.play(Audio.CLICK); }
  _on_sfx_pressed() { GameState.set_sfx(!GameState.sfx_on); Audio.play(Audio.CLICK); } // при включении — сразу слышно
  _on_vibration_pressed() {
    GameState.set_vibration(!GameState.vibration_on);
    Audio.play(Audio.CLICK);
    if (GameState.vibration_on) Audio.vibrate(VIBRATION_PREVIEW_MS);
  }
  _on_motion_pressed() { GameState.set_reduce_motion(!GameState.reduce_motion); Audio.play(Audio.CLICK); }

  // «Оценить игру» видна: режим настроек (не пауза), обучение пройдено, оценку можно просить.
  static rate_shown(as_mode, tutorial_done, can_review) { return as_mode === Mode.SETTINGS && tutorial_done && can_review; }

  // Звёзды — в лицо таблетки, на прежнее место: над верхом кнопки на разницу высот RateBox и RateButton, по центру.
  _attach_rate_stars() {
    const b = this.rate_button, st = this.rate_stars;
    const lift = this.rate_box.custom_minimum_size.y - b.custom_minimum_size.y;
    st.get_parent().remove_child(st);
    b.face.add_child(st);
    st.offset_top = -lift;
    st.offset_bottom = -lift;
    b._has_point = (p) => this._rate_has_point(p);
  }

  // Точка p (в координатах кнопки) на таблетке или на одной из звёзд.
  _rate_has_point(p) {
    if (this.rate_button.has_point(p)) return true;
    const o = this.rate_button.face.position.add(this.rate_stars.position);
    return this.rate_stars.get_children().some((star) => {
      const r = star.get_rect();
      r.position = r.position.add(o);
      return r.has_point(p);
    });
  }

  _update_rate() { this.rate_box.visible = SettingsPanel.rate_shown(this.mode, GameState.tutorial_done(), YSDK.can_offer_review()); }

  _on_rate_pressed() {
    Audio.play(Audio.CLICK);
    YSDK.request_review_by_player();
    this._update_rate();
  }
  _on_close_pressed() { Audio.play(Audio.CLICK); this.close(); }
  _on_home_pressed() { Audio.play(Audio.CLICK); this.language_picker.close_list(); this.hide(); this.home_pressed.emit(); }
  _on_reset_pressed() { Audio.play(Audio.CLICK); this._show_confirm(true); }
  _on_cancel_reset_pressed() { Audio.play(Audio.CLICK); this._show_confirm(false); }
  _on_confirm_reset_pressed() {
    GameState.wipe_progress();
    Audio.play(Audio.UNDO);
    this._show_confirm(false);
    this.progress_wiped.emit();
    this.close();
  }

  // Касание заголовка: METER_TAPS подряд (промежутки не больше METER_TAP_GAP) — счётчик кадров.
  _on_title_input(event) {
    if (!(event instanceof InputEventMouseButton) || !event.pressed || event.button_index !== MOUSE_BUTTON_LEFT) return;
    if (this.count_tap(Time.get_ticks_msec())) Quality.toggle_meter();
  }

  // Учесть касание заголовка в момент now_ms; true — набралось METER_TAPS подряд (счёт начинается заново).
  count_tap(now_ms) {
    this._taps = now_ms - this._tap_at <= Math.trunc(METER_TAP_GAP * 1000.0) ? this._taps + 1 : 1;
    this._tap_at = now_ms;
    if (this._taps >= METER_TAPS) { this._taps = 0; return true; }
    return false;
  }
}
register_script('res://scenes/ui/settings_panel.gd', SettingsPanel);
