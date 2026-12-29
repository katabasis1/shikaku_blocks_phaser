// Порт scenes/menu/menu.gd (extends Control, без class_name): главное меню (docs/STYLE.md, раздел 11.1).
// Колонна Content 720×1280 по центру экрана: логотип (MenuLogo), «ИГРАТЬ» (зелёная PillButton, вторая строка
// «УРОВЕНЬ N»), светлые «ЗАДАЧА ДНЯ» (вторая строка — живая серия) и «УРОВНИ». Сверху по центру — счёт со звездой
// (HudHeader.layout_score_row), справа — шестерёнка (SettingsPanel), слева — кубок (лидеры). В отладочной сборке под
// «УРОВНЯМИ» — «ЛАБОРАТОРИЯ» (создаётся в коде).
// Магазин (21.7, сессия 39; в Godot нет): светлая «МАГАЗИН» под «УРОВНЯМИ» (создаётся в коде) — только когда платежи
// подключены и в каталоге есть наши товары, а обучение пройдено (Shop.is_shown(), сессия 55); открывает ShopPanel (тоже
// из кода). Колонна кнопок
// (column_layout) остаётся на месте из menu.tscn, пока влезает выше COLUMN_BOTTOM, иначе поднимается целиком.
// Первый запуск (20.6): меню — первая сцена запуска, но игрок без прогресса его не видит — сразу уровень 1; в Яндекс
// Играх сначала ждём облако (не дольше FIRST_LAUNCH_CLOUD_WAIT_MS). Решает только меню — первая сцена запуска.
// «Заморозка» серии (21.4): пропущен ровно вчерашний день — «СЕРИЯ N · СПАСТИ», нажатие открывает StreakPanel;
// «Спасти серию» — реклама за награду, «Начать новую серию» — задача дня без спасения (_freeze_declined).
// Отличия от GDScript: static var -> статические поля Menu; _on_resized -> _on_menu_resized (имя занято Control —
// перекрытие ломало сигнал resized у самого меню); NOTIFICATION_TRANSLATION_CHANGED — через TranslationServer.changed;
// await process_frame -> SceneTree.next_frame().
import { Control, TextureRect, FOCUS_NONE, HORIZONTAL_ALIGNMENT_CENTER, EXPAND_IGNORE_SIZE, STRETCH_SCALE } from '../../gd/control.js';
import { NOTIFICATION_TRANSLATION_CHANGED, SceneTree } from '../../gd/node.js';
import { register_script } from '../../gd/scene.js';
import { Rect2, Vector2 } from '../../gd/math.js';
import { KEY_ENTER, KEY_KP_ENTER } from '../../gd/input.js';
import { TranslationServer, tr, fmt } from '../../core/i18n.js';
import { OS, Time } from '../../core/env.js';
import { GameState } from '../../autoload/game_state.js';
import { Audio } from '../../autoload/audio.js';
import { YSDK } from '../../autoload/ysdk.js';
import { Analytics } from '../../autoload/analytics.js';
import { Transition } from '../../autoload/transition.js';
import { Desktop } from '../../scripts/desktop.js';
import { Chapters } from '../../scripts/chapters.js';
import { DailyChallenge } from '../../scripts/daily_challenge.js';
import { GameLayout } from '../../scripts/game_layout.js';
import { LabLevels } from '../../scripts/lab_levels.js';
import { PillButton, Tone } from '../../scripts/pill_button.js';
import { TexShadow } from '../../scripts/tex_shadow.js';
import { HudHeader } from '../game/hud_header.js';
import { SettingsPanel } from '../ui/settings_panel.js';
import { StreakPanel } from '../ui/streak_panel.js';
import { HeartsPanel } from '../ui/hearts_panel.js';
import '../ui/shop_panel.js'; // регистрирует ShopPanel (res://scenes/ui/shop_panel.gd)
import '../ui/album_panel.js'; // регистрирует AlbumPanel (res://scenes/ui/album_panel.gd), сессия 62
import { CandyButton } from '../../scripts/candy_button.js';
import { Album } from '../../scripts/album.js';
import { Shop } from '../../autoload/shop.js';
import { load } from '../../gd/resources.js';
import { Color } from '../../core/color.js';
import './menu_logo.js';

const GAME_SCENE = 'res://scenes/game/game.tscn';
const MAP_SCENE = 'res://scenes/map/level_map.tscn';
const LEADERS_SCENE = 'res://scenes/leaders/leaders.tscn';
// Кнопка «Лаборатории» (только отладочная сборка): место в колонне под «УРОВНЯМИ», размер подписи.
const LAB_RECT = new Rect2(200.0, 1154.0, 320.0, 84.0);
const LAB_FONT = 34;
// Колонна кнопок (сессия 39): высоты и зазоры — как в menu.tscn («ИГРАТЬ» 140, «ЗАДАЧА ДНЯ» и «УРОВНИ» по 110, зазоры
// 24 и 20); «МАГАЗИН» — как «УРОВНИ» (SHOP_RECT: x и размер, y — от раскладки, шрифт 44), «ЛАБОРАТОРИЯ» — LAB_RECT.
// Верх — COLUMN_TOP (как в menu.tscn), пока низ колонны не ниже COLUMN_BOTTOM; иначе колонна поднимается целиком
// (магазин: на 14, в отладке с «Лабораторией» — на 118, до 22 под логотипом).
const COLUMN_TOP = 730.0;
const COLUMN_BOTTOM = 1250.0;
const COLUMN = [['play', 140.0, 0.0], ['daily', 110.0, 24.0], ['levels', 110.0, 20.0]];
const SHOP_RECT = new Rect2(140.0, 0.0, 440.0, 110.0);
const SHOP_FONT = 44;
const SHOP_GAP = 20.0;
const LAB_GAP = 20.0;
const SHOP_SCENE = 'res://scenes/ui/shop_panel.tscn';
// Сессия 62 (22.3): альбом — круглая кнопка с медалью под «Лидерами» (зазор ALBUM_GAP, тот же размер), красная точка
// (badge.png, диаметр ALBUM_DOT) — в альбоме есть новое, ещё не просмотренное (Album.has_new).
const ALBUM_SCENE = 'res://scenes/ui/album_panel.tscn';
const ALBUM_GAP = 16.0;
const ALBUM_DOT = 34.0;
// Появление «МАГАЗИНА» (каталог пришёл, пока меню на экране), с.
const SHOP_FADE = 0.25;
// Счёт в верхнем ряду — размер шрифта (у шапки игры 38: здесь он один в ряду).
const SCORE_SIZE = 44;
// Первый запуск (20.6): сколько ждать ответа облака, мс, и за сколько проявить меню, если прогресс пришёл, с.
const FIRST_LAUNCH_CLOUD_WAIT_MS = 1500;
const FIRST_LAUNCH_REVEAL = 0.25;

export class Menu extends Control {
  static _gd_class = 'Control';
  static GAME_SCENE = GAME_SCENE; static MAP_SCENE = MAP_SCENE; static LEADERS_SCENE = LEADERS_SCENE;
  static LAB_RECT = LAB_RECT; static LAB_FONT = LAB_FONT; static SCORE_SIZE = SCORE_SIZE;
  static COLUMN_TOP = COLUMN_TOP; static COLUMN_BOTTOM = COLUMN_BOTTOM; static SHOP_RECT = SHOP_RECT; static SHOP_FONT = SHOP_FONT;
  static SHOP_FADE = SHOP_FADE; static ALBUM_GAP = ALBUM_GAP;
  static FIRST_LAUNCH_CLOUD_WAIT_MS = FIRST_LAUNCH_CLOUD_WAIT_MS; static FIRST_LAUNCH_REVEAL = FIRST_LAUNCH_REVEAL;
  // Первая сцена этого запуска уже была (решение о первом запуске — один раз за запуск).
  static _launch_checked = false;
  // «Начать новую серию» (21.4): дата (UTC), на которую игрок отказался спасать серию.
  static _freeze_declined = '';

  constructor() {
    super();
    this.star_shadow = null;
    this.lab_button = null; // «ЛАБОРАТОРИЯ»; null — сборка не отладочная
    this.shop_button = null; // «МАГАЗИН» (виден при Shop.is_shown())
    this.shop_panel = null; // окно магазина (ShopPanel)
    this.album_button = null; // кнопка альбома (CandyButton), точка «новое» — album_dot; окно — album_panel (AlbumPanel)
    this.album_dot = null;
    this.album_panel = null;
    this.launching = false; // идёт первый запуск: меню скрыто, ждём облако
  }

  _ready() {
    const n = (p) => this.get_node(p);
    this.content = n('Content');
    this.logo = n('%Logo');
    this.score_row = n('%ScoreRow');
    this.star = n('%StarIcon');
    this.score_label = n('%ScoreLabel');
    this.play_button = n('%PlayButton');
    this.daily_button = n('%DailyButton');
    this.levels_button = n('%LevelsButton');
    this.settings_button = n('%SettingsButton');
    this.leaders_button = n('%LeadersButton');
    this.settings_panel = n('%SettingsPanel');
    this.streak_panel = n('%StreakPanel');
    this.anim = n('AnimationPlayer');

    this.star_shadow = TexShadow.attach(this.star, Vector2.ZERO, 0.0, HudHeader.STAR_SHADOW, HudHeader.STAR_SHADOW_ALPHA);
    this.play_button.pressed.connect(() => this._on_play_pressed(), this);
    this.daily_button.pressed.connect(() => this._on_daily_pressed(), this);
    this.levels_button.pressed.connect(() => this._on_levels_pressed(), this);
    this.settings_button.pressed.connect(() => this._on_settings_pressed(), this);
    this.leaders_button.pressed.connect(() => this._on_leaders_pressed(), this);
    this.streak_panel.save_pressed.connect(() => this._on_streak_save(), this);
    this.streak_panel.new_streak_pressed.connect(() => this._on_streak_new(), this);
    if (OS.is_debug_build()) this.lab_button = this.make_lab_button();
    this.shop_button = this.make_shop_button();
    this.shop_panel = this.make_shop_panel();
    this.album_button = this.make_album_button();
    this.album_panel = this.make_album_panel();
    this._sync_album_dot();
    // Наведение и курсор-«рука»; масштаб «Играть» ведёт дыхание (анимация idle) — ей только курсор.
    Desktop.add_hover_all(this, [this.play_button]);
    // Колонна одна в обеих раскладках, но режим помним: игра начнёт с него (гистерезис).
    this.resized.connect(() => this._on_menu_resized(), this);
    this._on_menu_resized();
    this.score_row.resized.connect(() => this._layout_score(), this);
    // Облачное сохранение или сброс в настройках меняют прогресс, пока открыто меню.
    GameState.progress_changed.connect(() => this._refresh(), this);
    TranslationServer.changed.connect(() => this._notification(NOTIFICATION_TRANSLATION_CHANGED), this);
    this._refresh();
    Shop.changed.connect(() => this._sync_shop(true), this);
    // Сессия 55: магазин — после обучения; облако его прошло или сброс в настройках вернул на уровень 1 — кнопка по ним.
    GameState.progress_changed.connect(() => this._sync_shop(true), this);
    this._sync_shop(false);
    this.anim.play('idle');
    if (this._claim_launch() && !GameState.has_progress()) {
      this._first_launch();
      return;
    }
    this._announce_ready();
  }

  // Меню на экране — игра загружена (Яндекс: LoadingAPI.ready; Метрика: game_ready один раз за запуск).
  _announce_ready() {
    YSDK.loading_ready();
    Analytics.game_ready();
  }

  // Меню — первая сцена этого запуска (20.6)? true — один раз за запуск: сцена запуска текущая и пришла не шторкой.
  _claim_launch() {
    const first = !Menu._launch_checked && this.get_tree().current_scene === this && !Transition.is_busy();
    Menu._launch_checked = true;
    return first;
  }

  // Первый запуск без прогресса (20.6): меню скрыто, ждём облако. Прогресса нет — сразу уровень; пришёл — проявляем.
  async _first_launch() {
    this.launching = true;
    this.set_ui_visible(false);
    const t0 = Time.get_ticks_msec();
    while (YSDK.cloud_pending() && Time.get_ticks_msec() - t0 < FIRST_LAUNCH_CLOUD_WAIT_MS) {
      await SceneTree.next_frame();
    }
    if (!this.is_inside_tree()) return;
    if (!GameState.has_progress()) {
      Transition.change_scene_now(GAME_SCENE);
      return;
    }
    this.launching = false;
    this.set_ui_visible(true);
    for (const c of this.ui_nodes()) {
      c.modulate.a = 0.0;
      this.create_tween().tween_property(c, 'modulate:a', 1.0, FIRST_LAUNCH_REVEAL);
    }
    this._announce_ready();
  }

  // Всё меню поверх фона: колонна, счёт, шестерёнка, кубок (первый запуск их прячет).
  ui_nodes() {
    return [this.content, this.score_row, this.settings_button, this.leaders_button, this.album_button].filter((x) => x);
  }

  set_ui_visible(on) {
    for (const c of this.ui_nodes()) c.visible = on;
  }

  _on_menu_resized() {
    GameLayout.last_landscape = GameLayout.pick(this.size, GameLayout.last_landscape);
  }

  // Enter — «Играть». Открытые настройки ловят ввод сами; в первый запуск меню скрыто — Enter не действует.
  _unhandled_input(event) {
    if (this.launching || this.streak_panel.visible || this.shop_panel.visible || this.album_panel.visible) return;
    if (Desktop.key_pressed(event, KEY_ENTER) || Desktop.key_pressed(event, KEY_KP_ENTER)) {
      this.get_viewport().set_input_as_handled();
      this._on_play_pressed();
    }
  }

  _notification(what) {
    if (what === NOTIFICATION_TRANSLATION_CHANGED && this.is_node_ready()) this._refresh();
  }

  // Уровень на кнопке, счёт (разряды — по языку).
  _refresh() {
    this.play_button.subtitle = fmt(tr('УРОВЕНЬ %d'), GameState.level);
    this.daily_button.subtitle = this.daily_subtitle();
    this.levels_button.subtitle = Menu.chapter_subtitle(GameState.level);
    this.score_label.text = HudHeader.format_score(GameState.total_score);
    this._layout_score();
    this._sync_album_dot();
  }

  // --- Альбом (сессия 62, 22.3) ---------------------------------------------------------

  // Кнопка под «Лидерами»: тот же размер, лицо — album.png; точка — значок CandyButton (meta badge_d).
  make_album_button() {
    const lb = this.leaders_button;
    const b = new CandyButton();
    b.name = 'AlbumButton';
    b.theme_type_variation = 'CandyButton';
    b.focus_mode = FOCUS_NONE;
    b.icon = load('res://assets/icons/album.png');
    b.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER;
    b.expand_icon = true;
    const dot = new TextureRect();
    dot.name = 'Dot';
    dot.texture = load('res://assets/icons/badge.png');
    dot.expand_mode = EXPAND_IGNORE_SIZE;
    dot.stretch_mode = STRETCH_SCALE;
    dot.set_meta('badge_d', ALBUM_DOT);
    dot.visible = false;
    b.add_child(dot);
    this.album_dot = dot;
    const h = lb.offset_bottom - lb.offset_top;
    b.offset_left = lb.offset_left;
    b.offset_right = lb.offset_right;
    b.offset_top = lb.offset_bottom + ALBUM_GAP;
    b.offset_bottom = lb.offset_bottom + ALBUM_GAP + h;
    b.pivot_offset = lb.pivot_offset.clone();
    this.add_child(b);
    this.move_child(b, lb.get_index() + 1);
    b.pressed.connect(() => this._on_album_pressed(), this);
    return b;
  }

  make_album_panel() {
    const p = load(ALBUM_SCENE).instantiate();
    p.name = 'AlbumPanel';
    this.add_child(p);
    p.seen.connect(() => this._sync_album_dot(), this);
    p.closed.connect(() => this._sync_album_dot(), this);
    return p;
  }

  _sync_album_dot() {
    if (this.album_dot) this.album_dot.visible = Album.has_new();
  }

  _on_album_pressed() {
    if (this._blocked()) return;
    Audio.play(Audio.CLICK);
    this.album_panel.open();
  }

  // Вторая строка «УРОВНЕЙ» (22.4, сессия 59): прогресс главы текущего уровня — «ГЛАВА 1 · 12/60».
  static chapter_subtitle(level) {
    return fmt(tr(Chapters.PROGRESS), Chapters.number_of(level), Chapters.done_in(level), Chapters.length_of(level));
  }

  // Вторая строка «ЗАДАЧИ ДНЯ»: живая серия, сегодня пройдена — «· ГОТОВО», можно спасти — «СЕРИЯ N · СПАСТИ».
  daily_subtitle() {
    const frozen = this.freeze_offer();
    if (frozen > 0) return fmt(tr('СЕРИЯ %d · СПАСТИ'), frozen);
    const streak = GameState.daily_current_streak();
    if (GameState.daily_is_completed()) return fmt(tr('СЕРИЯ %d · ГОТОВО'), streak);
    return fmt(tr('СЕРИЯ %d'), streak);
  }

  // Какую серию предложить спасти за рекламу (21.4); 0 — не предлагать.
  freeze_offer() {
    if (!YSDK.streak_freeze() || !YSDK.is_rewarded_available()) return 0;
    if (Menu._freeze_declined === DailyChallenge.current_date_key()) return 0;
    return GameState.freezable_streak('', YSDK.streak_freeze_min());
  }

  _layout_score() {
    HudHeader.layout_score_row(this.star, this.star_shadow, this.score_label, this.score_row.size.x,
      this.score_row.size.y * 0.5, SCORE_SIZE);
  }

  _blocked() {
    return this.settings_panel.visible || this.streak_panel.visible || this.shop_panel.visible
      || (this.album_panel !== null && this.album_panel.visible) || Transition.is_busy();
  }

  _on_play_pressed() {
    if (this._blocked()) return;
    Audio.play(Audio.CLICK);
    Transition.change_scene(GAME_SCENE);
  }

  // «ЗАДАЧА ДНЯ»: серию можно спасти — сначала окно «Серия под угрозой», иначе сразу задача.
  _on_daily_pressed() {
    if (this._blocked()) return;
    Audio.play(Audio.CLICK);
    const frozen = this.freeze_offer();
    if (frozen > 0) {
      this.streak_panel.open(frozen);
      Analytics.streak_freeze('offer', frozen);
      return;
    }
    this.start_daily();
  }

  start_daily() {
    GameState.daily_requested = true;
    Transition.change_scene(GAME_SCENE);
  }

  // «Спасти серию»: реклама за награду, кнопки окна ждут ответа.
  _on_streak_save() {
    if (this.streak_panel.busy || Transition.is_busy()) return;
    this.streak_panel.set_busy(true);
    YSDK.show_rewarded((rewarded) => this._on_streak_ad(rewarded));
  }

  _on_streak_ad(rewarded) {
    if (this.after_streak_ad(rewarded)) this.start_daily();
  }

  // Итог рекламы за серию без перехода: досмотрел — серия спасена, окно закрыто, true; иначе окно с пояснением, false.
  // Полночь UTC прошла, пока шла реклама, и спасать нечего — окно закрыто, false. Окна уже нет — false.
  after_streak_ad(rewarded) {
    const sp = this.streak_panel;
    if (!this.is_inside_tree() || !sp.visible) return false;
    sp.set_busy(false);
    const n = sp.streak;
    if (rewarded) {
      if (GameState.freeze_streak()) Analytics.streak_freeze('rewarded', n);
      sp.close();
      return true;
    }
    const closed = YSDK.last_ad_result === 'closed';
    Analytics.streak_freeze(closed ? 'closed' : 'not_shown', n);
    if (GameState.freezable_streak() === 0) {
      sp.close();
      this._refresh();
      return false;
    }
    sp.set_can_save(YSDK.is_rewarded_available());
    if (!YSDK.is_rewarded_available()) sp.set_note(StreakPanel.NOTE_NO_AD);
    else sp.set_note(closed ? StreakPanel.NOTE_CLOSED : HeartsPanel.NOTE_FAILED);
    return false;
  }

  // «Начать новую серию»: задача дня без спасения.
  _on_streak_new() {
    if (this.decline_streak()) this.start_daily();
  }

  // Отказ от спасения без перехода: цель declined, сегодня больше не предлагаем, окно закрыто — true.
  decline_streak() {
    if (this.streak_panel.busy || Transition.is_busy()) return false;
    Analytics.streak_freeze('declined', this.streak_panel.streak);
    Menu._freeze_declined = DailyChallenge.current_date_key();
    this.streak_panel.close();
    return true;
  }

  _on_levels_pressed() {
    if (this._blocked()) return;
    Audio.play(Audio.CLICK);
    Transition.change_scene(MAP_SCENE);
  }

  _on_leaders_pressed() {
    if (this._blocked()) return;
    Audio.play(Audio.CLICK);
    Transition.change_scene(LEADERS_SCENE);
  }

  // Таблетка «ЛАБОРАТОРИЯ» под «УРОВНЯМИ» (светлая, мельче; без перевода — экран только для разработки).
  make_lab_button() {
    const b = new PillButton();
    b.name = 'LabButton';
    b.tone = Tone.LIGHT;
    b.focus_mode = FOCUS_NONE;
    b.auto_translate_mode = 2; // AUTO_TRANSLATE_MODE_DISABLED
    b.text = LabLevels.NAME;
    b.add_theme_font_size_override('font_size', LAB_FONT);
    this.content.add_child(b);
    b.position = LAB_RECT.position.clone();
    b.size = LAB_RECT.size.clone();
    b.pivot_offset = LAB_RECT.size.mul(0.5);
    b.pressed.connect(() => this._on_lab_pressed(), this);
    return b;
  }

  // Верх каждой кнопки колонны: { play, daily, levels[, shop][, lab] } (см. COLUMN_TOP / COLUMN_BOTTOM).
  static column_layout(shop, lab) {
    const items = COLUMN.slice();
    if (shop) items.push(['shop', SHOP_RECT.size.y, SHOP_GAP]);
    if (lab) items.push(['lab', LAB_RECT.size.y, LAB_GAP]);
    let h = 0.0;
    for (const [, size, gap] of items) h += size + gap;
    let y = Math.min(COLUMN_TOP, COLUMN_BOTTOM - h);
    const out = {};
    for (const [key, size, gap] of items) { y += gap; out[key] = y; y += size; }
    return out;
  }

  _layout_column() {
    const tops = Menu.column_layout(this.shop_button.visible, this.lab_button !== null);
    const nodes = { play: this.play_button, daily: this.daily_button, levels: this.levels_button, shop: this.shop_button, lab: this.lab_button };
    for (const key in tops) nodes[key].position = new Vector2(nodes[key].position.x, tops[key]);
  }

  // Таблетка «МАГАЗИН» под «УРОВНЯМИ» (как «УРОВНИ»: светлая, 440×110, шрифт 44); скрыта, пока магазин закрыт.
  make_shop_button() {
    const b = new PillButton();
    b.name = 'ShopButton';
    b.tone = Tone.LIGHT;
    b.focus_mode = FOCUS_NONE;
    b.text = 'МАГАЗИН';
    b.add_theme_font_size_override('font_size', SHOP_FONT);
    b.visible = false;
    this.content.add_child(b);
    b.position = SHOP_RECT.position.clone();
    b.size = SHOP_RECT.size.clone();
    b.pivot_offset = SHOP_RECT.size.mul(0.5);
    b.pressed.connect(() => this._on_shop_pressed(), this);
    return b;
  }

  // Окно магазина — поверх меню (последний ребёнок); ShopPanel следит за Shop сам.
  make_shop_panel() {
    const p = load(SHOP_SCENE).instantiate();
    p.name = 'ShopPanel';
    this.add_child(p);
    return p;
  }

  // «МАГАЗИН» — по Shop.is_shown() (открыт и обучение пройдено, сессия 55), колонна — под него. animate: магазин
  // появился, пока меню на экране, — проявить.
  _sync_shop(animate) {
    const on = Shop.is_shown();
    const was = this.shop_button.visible;
    this.shop_button.visible = on;
    if (on !== was || !animate) this._layout_column();
    if (!on && this.shop_panel.visible) this.shop_panel.close();
    if (on && !was && animate && !GameState.reduce_motion && this.shop_button.is_inside_tree()) {
      this.shop_button.modulate = new Color(1, 1, 1, 0);
      this.shop_button.create_tween().tween_property(this.shop_button, 'modulate', new Color(1, 1, 1, 1), SHOP_FADE);
    }
  }

  _on_shop_pressed() {
    if (this._blocked() || !Shop.is_shown()) return;
    Audio.play(Audio.CLICK);
    this.shop_panel.open();
  }

  _on_lab_pressed() {
    if (this._blocked()) return;
    Audio.play(Audio.CLICK);
    Transition.change_scene(LabLevels.SCENE);
  }

  _on_settings_pressed() {
    Audio.play(Audio.CLICK);
    this.settings_panel.open(SettingsPanel.Mode.SETTINGS);
  }
}
register_script('res://scenes/menu/menu.gd', Menu);
