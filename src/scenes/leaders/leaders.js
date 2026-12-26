// Порт scenes/leaders/leaders.gd (class_name LeadersScreen extends Control): экран лидеров (этап 18.3,
// docs/STYLE.md, раздел 11.3). Колонна Content 720×1280 по центру экрана, как в меню: сверху вкладки «ОЧКИ» /
// «СЕРИЯ» (таблицы YSDK.LEADERBOARD_NAME и DAILY_LEADERBOARD_NAME; выбранная — зелёная), под ними карточка «ЛИДЕРЫ»
// со строками LeaderRows, ниже — строка состояния и «ВОЙТИ» у гостя. «Домой» — в левом верхнем углу экрана.
// Данные — YSDK.request_leaderboard (кэш 60 с) → LeaderboardData.rows. Вне Яндекс Игр и без сети в карточке одна своя
// строка с местным счётом (место «—») и пояснение. Esc — меню, ←/→ — вкладки.
// Отличия от GDScript: Tab — объект-перечисление; ответ — объект (пустой {} — ждём, как пустой словарь);
// перевод — через TranslationServer.changed; подписки на YSDK — с контекстом this (снимаются, когда экран освобождён).
import { Control } from '../../gd/control.js';
import { NOTIFICATION_TRANSLATION_CHANGED } from '../../gd/node.js';
import { register_script } from '../../gd/scene.js';
import { KEY_LEFT, KEY_RIGHT } from '../../gd/input.js';
import { TranslationServer, tr } from '../../core/i18n.js';
import { GameState } from '../../autoload/game_state.js';
import { Audio } from '../../autoload/audio.js';
import { YSDK } from '../../autoload/ysdk.js';
import { Transition } from '../../autoload/transition.js';
import { Desktop } from '../../scripts/desktop.js';
import { LeaderboardData } from '../../scripts/leaderboard_data.js';
import { Tone } from '../../scripts/pill_button.js';
import './leader_rows.js';

const MENU_SCENE = 'res://scenes/menu/menu.tscn';
const Tab = Object.freeze({ SCORE: 0, STREAK: 1 });
const LOADING = 'Загрузка…'; // msgid
const EMPTY = 'Пока пусто — будьте первым!'; // msgid

export class LeadersScreen extends Control {
  static _gd_class = 'Control';
  static MENU_SCENE = MENU_SCENE; static Tab = Tab; static LOADING = LOADING; static EMPTY = EMPTY;

  constructor() {
    super();
    this.tab = Tab.SCORE;
    // Последний ответ таблицы текущей вкладки ({} — ждём).
    this.data = {};
    // Строки, которые сейчас показаны.
    this.shown = [];
  }

  _ready() {
    const n = (p) => this.get_node(p);
    this.content = n('Content');
    this.home_button = n('%HomeButton');
    this.score_tab = n('%ScoreTab');
    this.streak_tab = n('%StreakTab');
    this.rows_view = n('%Rows');
    this.status_label = n('%StatusLabel');
    this.login_button = n('%LoginButton');

    this.home_button.pressed.connect(() => this.go_home(), this);
    this.score_tab.pressed.connect(() => this.select_tab(Tab.SCORE), this);
    this.streak_tab.pressed.connect(() => this.select_tab(Tab.STREAK), this);
    this.login_button.pressed.connect(() => this._on_login_pressed(), this);
    YSDK.leaderboard_loaded.connect((b, a) => this._on_leaderboard_loaded(b, a), this);
    YSDK.auth_changed.connect((v) => this._on_auth_changed(v), this);
    YSDK.leaderboard_changed.connect((b) => this._on_leaderboard_changed(b), this);
    YSDK.initialized.connect(() => this.reload(), this);
    YSDK.init_failed.connect(() => this.reload(), this);
    TranslationServer.changed.connect(() => this._notification(NOTIFICATION_TRANSLATION_CHANGED), this);
    Desktop.add_hover_all(this);
    this.select_tab(Tab.SCORE, false);
  }

  _unhandled_input(event) {
    if (event.is_action_pressed('ui_cancel')) {
      this.get_viewport().set_input_as_handled();
      this.go_home();
    } else if (Desktop.key_pressed(event, KEY_LEFT) || Desktop.key_pressed(event, KEY_RIGHT)) {
      this.get_viewport().set_input_as_handled();
      this.select_tab(this.tab === Tab.SCORE ? Tab.STREAK : Tab.SCORE);
    }
  }

  _notification(what) {
    if (what === NOTIFICATION_TRANSLATION_CHANGED && this.is_node_ready()) this._update_status();
  }

  // Имя таблицы вкладки.
  static board_name(t) { return t === Tab.STREAK ? YSDK.DAILY_LEADERBOARD_NAME : YSDK.LEADERBOARD_NAME; }

  // Переключить вкладку (выбранная — зелёная) и прочитать её таблицу.
  select_tab(t, sound = true) {
    if (sound && t !== this.tab) Audio.play(Audio.CLICK);
    this.tab = t;
    this.score_tab.tone = t === Tab.SCORE ? Tone.GREEN : Tone.LIGHT;
    this.streak_tab.tone = t === Tab.STREAK ? Tone.GREEN : Tone.LIGHT;
    this.reload();
  }

  // Прочитать таблицу текущей вкладки заново (из кэша YSDK, если ответ свежий). Пока SDK грузится или вход ещё
  // неизвестен — «Загрузка…» и ждём сигнала.
  reload() {
    this.data = {};
    this.shown = [];
    this.rows_view.set_message(LOADING);
    this._update_status();
    if (YSDK.sdk_pending || (YSDK.is_available && !YSDK.auth_known)) return;
    YSDK.request_leaderboard(LeadersScreen.board_name(this.tab));
  }

  // Местный результат текущей вкладки (своя строка вне Яндекса).
  local_score() { return this.tab === Tab.STREAK ? GameState.daily_current_streak() : GameState.total_score; }

  go_home() {
    if (Transition.is_busy()) return;
    Audio.play(Audio.CLICK);
    Transition.change_scene(MENU_SCENE);
  }

  _on_leaderboard_loaded(board, answer) {
    if (board !== LeadersScreen.board_name(this.tab)) return;
    this.data = answer || {};
    if (Object.prototype.hasOwnProperty.call(this.data, 'error')) this.shown = [LeaderboardData.local_row(this.local_score())];
    else this.shown = LeaderboardData.rows(this.data, YSDK.player_id);
    if (this.shown.length === 0) this.rows_view.set_message(EMPTY);
    else this.rows_view.set_rows(this.shown);
    this._update_status();
  }

  static _empty(d) { return !d || Object.keys(d).length === 0; }

  _on_auth_changed(_authorized) { this.reload(); }

  // Яндекс принял новый результат (после входа — очки и серия): прочитать таблицу вкладки ещё раз, не стирая строк.
  _on_leaderboard_changed(board) {
    if (board === LeadersScreen.board_name(this.tab) && !LeadersScreen._empty(this.data)) YSDK.request_leaderboard(board);
  }

  _on_login_pressed() {
    Audio.play(Audio.CLICK);
    YSDK.open_auth();
  }

  _update_status() {
    let text = '';
    if (!LeadersScreen._empty(this.data)) text = LeaderboardData.status_text(this.data, YSDK.is_authorized, this.shown, this.tab === Tab.STREAK);
    this.status_label.text = text !== '' ? tr(text) : '';
    this.login_button.visible = YSDK.is_available && YSDK.auth_known && !YSDK.is_authorized;
  }
}
register_script('res://scenes/leaders/leaders.gd', LeadersScreen);
