// Порт scenes/game/game.gd (class_name Game extends Control): уровень — запуск, HUD, ходы, сердца и ошибки (20.1a),
// победа, навигация, пауза. Остальное — в компонентах (узлы game.tscn): Tray, DragController, HintController,
// TutorialCoach, Toast, WinPanel, WinBackdrop, Background. Ввод (_input) и кадры (_process) раздаёт Game: сначала
// рука, потом перетаскивание. Раскладка (портрет / альбом) — apply_layout по размеру экрана, расчёт в GameLayout.
// Сердца (20.1a): отмены хода нет. Перед каждым своим ходом ShikakuSolver проверяет, можно ли после него заполнить
// поле. Нельзя — ошибка: сердце сгорает сразу, блок встаёт на место, трескается и сам возвращается в гнездо
// (MISTAKE_RETURN). Сердца кончились — окно «Сердца закончились» (HeartsPanel): «Продолжить» за рекламу, бесплатно
// (раз за попытку), «Заново», «В меню», «Пропустить уровень» (21.3).
// Отличия от GDScript: прямоугольники GameLayout — простые {x,y,w,h} (здесь переводятся в Rect2: R2), Rect2i ходов —
// {x,y,w,h}, Vector2i — {x,y}; _on_resized -> _on_game_resized (имя занято Control); NOTIFICATION_TRANSLATION_CHANGED —
// через TranslationServer.changed; NOTIFICATION_APPLICATION_FOCUS_OUT — через blur окна браузера (как Quality);
// .bind(session) -> замыкания; Transform2D * Rect2 -> _global_rect (поле не поворачивается).
import { Control, PRESET_TOP_LEFT } from '../../gd/control.js';
import { NOTIFICATION_TRANSLATION_CHANGED, NOTIFICATION_APPLICATION_FOCUS_OUT, is_instance_valid } from '../../gd/node.js';
import { register_script } from '../../gd/scene.js';
import { Vector2, Rect2, lerpf } from '../../gd/math.js';
import { InputEventKey, KEY_H } from '../../gd/input.js';
import { TRANS_CUBIC, EASE_IN, EASE_OUT } from '../../gd/tween.js';
import { Color } from '../../core/color.js';
import { load } from '../../gd/resources.js';
import { TranslationServer, tr, fmt } from '../../core/i18n.js';
import { Time } from '../../core/env.js';
import { GameState } from '../../autoload/game_state.js';
import { Audio } from '../../autoload/audio.js';
import { YSDK } from '../../autoload/ysdk.js';
import { Analytics } from '../../autoload/analytics.js';
import { Transition } from '../../autoload/transition.js';
import { Chapters } from '../../scripts/chapters.js';
import { DailyChallenge } from '../../scripts/daily_challenge.js';
import { Desktop } from '../../scripts/desktop.js';
import { Fx } from '../../scripts/fx.js';
import { GameLayout } from '../../scripts/game_layout.js';
import { Hearts } from '../../scripts/hearts.js';
import { LabLevels } from '../../scripts/lab_levels.js';
import { LevelGenerator } from '../../scripts/level_generator.js';
import { Palette } from '../../scripts/palette.js';
import { ShikakuSolver } from '../../scripts/shikaku_solver.js';
import { Shop } from '../../autoload/shop.js';
import { HeartsPanel } from '../ui/hearts_panel.js';
import '../ui/shop_panel.js'; // регистрирует ShopPanel (res://scenes/ui/shop_panel.gd)
import '../ui/chapter_panel.js'; // регистрирует ChapterPanel (res://scenes/ui/chapter_panel.gd), сессия 62
import { SettingsPanel } from '../ui/settings_panel.js';
import { Block } from './block.js';
import { Tray } from './tray.js';
import { ChapterCard } from './chapter_card.js';

const MENU_SCENE = 'res://scenes/menu/menu.tscn';
const SHOP_SCENE = 'res://scenes/ui/shop_panel.tscn';
const CHAPTER_SCENE = 'res://scenes/ui/chapter_panel.tscn';
// level уровня «Лаборатории» (19.3): дальше всех уровней с обучением и страховкой.
const LAB_LEVEL = 100000;
const COMBO_WORDS = ['Отлично!', 'Супер!', 'Невероятно!'];
const COMBO_COLORS = [new Color(0.45, 1.0, 0.7), new Color(1.0, 0.85, 0.3), new Color(1.0, 0.5, 0.9)];
// Несколько линий за ход: волна по каждой следующей стартует на столько позже, с (14.4).
const LINE_STAGGER = 0.07;
// Победа (13.5b): поле переезжает в layout.win_board, шапка, кнопки, «Осталось блоков» и лоток уезжают за край и
// гаснут — в портрете шапка вверх, остальное вниз, в альбоме весь столбик вправо. На новом уровне поле сразу на
// своём месте, а панели возвращаются за WIN_RETURN_TIME.
const WIN_MOVE_TIME = 0.4, WIN_HIDE_TIME = 0.3, WIN_RETURN_TIME = 0.25;
const WIN_SLIDE_TOP = 180.0, WIN_SLIDE_BOTTOM = 420.0, WIN_SLIDE_SIDE = 160.0;
// Окно победы — через столько секунд после последнего хода (14.5).
const WIN_SHOW_AT = 1.15;
// Ошибка (20.1a): через MISTAKE_WARN с после хода неверный блок трескается (_play_dead_end).
const MISTAKE_WARN = 0.45;
// Неверный блок возвращается в гнездо через столько секунд после хода — после трещины.
const MISTAKE_RETURN = 0.9;
// «+N» купленных сердец (сессия 52) не ближе стольких px к кнопке подсказки и плашке «Осталось блоков».
const HEART_STOCK_GAP = 4.0;

// Прямоугольник GameLayout ({x,y,w,h}) или Rect2 -> Rect2.
const R2 = (r) => (r instanceof Rect2 ? r.clone() : new Rect2(r.x, r.y, r.w, r.h));

export class Game extends Control {
  static _gd_class = 'Control';
  static MENU_SCENE = MENU_SCENE; static LAB_LEVEL = LAB_LEVEL; static COMBO_WORDS = COMBO_WORDS;
  static COMBO_COLORS = COMBO_COLORS; static LINE_STAGGER = LINE_STAGGER;
  static WIN_MOVE_TIME = WIN_MOVE_TIME; static WIN_HIDE_TIME = WIN_HIDE_TIME; static WIN_RETURN_TIME = WIN_RETURN_TIME;
  static WIN_SLIDE_TOP = WIN_SLIDE_TOP; static WIN_SLIDE_BOTTOM = WIN_SLIDE_BOTTOM; static WIN_SLIDE_SIDE = WIN_SLIDE_SIDE;
  static WIN_SHOW_AT = WIN_SHOW_AT; static MISTAKE_WARN = MISTAKE_WARN; static MISTAKE_RETURN = MISTAKE_RETURN;
  static HEART_STOCK_GAP = HEART_STOCK_GAP;

  constructor() {
    super();
    this.level = 1;
    this.level_data = {};
    this.daily_mode = false;
    // «Лаборатория» (19.3): механика и номер уровня (LabLevels); '' — обычная игра.
    this.lab_mechanic = '';
    this.lab_index = 0;
    this.daily_date_key = '';
    // Сделанные ходы: {slot, block, rect, drawn, points, lines, line_rects, streak_before, power, late_text}.
    this.moves = [];
    this.line_streak = 0;
    this.note_streak = 0;
    this._last_note_ms = -1000000;
    this.level_score = 0;
    this.hearts = new Hearts();
    this.finished = false;
    this.paused = false;
    // Ошибочный ход (20.1a): {block, slot, rect, dead}; null — нет.
    this._mistake = null;
    this._losing = false; // сессия 57: lose_heart списывает купленное (см. _on_stock_changed)
    // Сессия 62 (22.3): глава пройдена этой победой — {chapter, level, reward} для окна «ГЛАВА N ПРОЙДЕНА!» на «ДАЛЕЕ»
    // (null — нет); _chapter_after_skip — окно открыто сразу после пропуска уровня за рекламу.
    this._chapter_pending = null;
    this._chapter_after_skip = false;
    // Номер запуска уровня: ответы рекламы от прежнего запуска игнорируются.
    this.session = 0;
    this.landscape = GameLayout.last_landscape;
    this.layout = {};
    // Победа: 0 — игровые места, 1 — победные (_apply_win).
    this.win_board_t = 0.0;
    this.win_panels_t = 0.0;
    this._win_tween = null;
    this.win_at = WIN_SHOW_AT;
    this._return_tween = null;
    this._next_pending = false;
    this._revive_pending = false;
    this._shop_from_hearts = false; // сессия 55: окно магазина открыто из «Сердца закончились» («КУПИТЬ СЕРДЦА»)
    this._started = false;
    this.chapter_card = null;
    this._card_level = 0;
    this._blur = null;
  }

  _ready() {
    const n = (p) => this.get_node(p);
    this.board = n('%Board');
    this.board_area = n('%BoardArea');
    this.top_bar = n('Content/TopBar');
    this.actions_bar = n('Content/ActionsBar');
    this.drag_layer = n('%DragLayer');
    this.fx_layer = n('%FxLayer');
    this.tray = n('%Tray');
    this.toast = n('%Toast');
    this.header = n('%Header');
    this.level_label = n('%LevelLabel');
    this.score_label = n('%ScoreLabel');
    this.remaining_label = n('%RemainingLabel');
    this.hearts_bar = n('%HeartsBar');
    this.hint_button = n('%HintButton');
    this.hint_ad_badge = n('%AdBadge');
    this.hint_counter = n('%HintCounter');
    this.hint_count = n('%HintCount');
    this.pause_button = n('%PauseButton');
    this.shop_button = n('%ShopButton'); // сессия 48: магазин прямо с уровня (справа в шапке, при Shop.is_open())
    this.win_panel = n('%WinPanel');
    this.win_backdrop = n('%WinBackdrop');
    this.background = n('%Background');
    this.pause_panel = n('%PausePanel');
    this.hearts_panel = n('%HeartsPanel');
    this.tutorial_hand = n('%TutorialHand');
    this.drag = n('DragController');
    this.hints = n('HintController');
    this.coach = n('TutorialCoach');
    this.juice = n('Juice');

    this.drag.setup(this);
    this.hints.setup(this);
    this.coach.setup(this);
    this.juice.setup(n('Content'), this.fx_layer);
    this.drag.dropped.connect((b, i, r) => this._on_dropped(b, i, r), this);
    this.board.landed.connect((b, r) => this._on_block_landed(b, r), this);
    this.board_area.resized.connect(() => this._layout_board(), this);
    this.hint_button.pressed.connect(() => this.hints.request(), this);
    // Покупка (в т.ч. в окне магазина на уровне), восстановленная или из облака: число на подсказке и «+N» у сердец.
    GameState.shop_changed.connect(() => this._on_stock_changed(), this);
    this.pause_button.pressed.connect(() => this._on_pause_pressed(), this);
    this.pause_panel.closed.connect(() => this._on_resume(), this);
    this.pause_panel.home_pressed.connect(() => this._on_home_pressed(), this);
    this.shop_button.pressed.connect(() => this._on_shop_pressed(), this);
    Shop.changed.connect(() => this._sync_shop(), this);
    GameState.progress_changed.connect(() => this._sync_shop(), this); // сессия 55: магазин — после обучения
    this.hearts_panel.continue_pressed.connect(() => this._on_hearts_continue(), this);
    this.hearts_panel.restart_pressed.connect(() => this._on_restart_pressed(), this);
    this.hearts_panel.home_pressed.connect(() => this._on_home_pressed(), this);
    this.hearts_panel.skip_pressed.connect(() => this._on_hearts_skip(), this);
    this.hearts_panel.shop_pressed.connect(() => this._on_hearts_shop(), this);
    this.hearts_bar.puffed.connect((i) => this._on_heart_puffed(i), this);
    this.hearts_bar.last_heart.connect(() => this._on_last_heart(), this);
    this.win_panel.next_pressed.connect(() => this._on_next_pressed(), this);
    this.win_panel.replay_pressed.connect(() => this._on_replay_pressed(), this);
    Desktop.add_hover_all(this);
    this.resized.connect(() => this._on_game_resized(), this);
    TranslationServer.changed.connect(() => this._notification(NOTIFICATION_TRANSLATION_CHANGED), this);
    if (typeof window !== 'undefined' && window.addEventListener) {
      this._blur = () => this._notification(NOTIFICATION_APPLICATION_FOCUS_OUT);
      window.addEventListener('blur', this._blur);
    }
    this.chapter_card = new ChapterCard();
    this.chapter_card.name = 'ChapterCard';
    this.add_child(this.chapter_card);
    this.move_child(this.chapter_card, this.drag_layer.get_index());
    // Сессия 62 (22.3): окно «ГЛАВА N ПРОЙДЕНА!» — поверх уровня, под окном магазина. Наведение кнопке — как магазину.
    this.chapter_panel = load(CHAPTER_SCENE).instantiate();
    this.chapter_panel.name = 'ChapterPanel';
    this.add_child(this.chapter_panel);
    Desktop.add_hover_all(this.chapter_panel);
    this.chapter_panel.next_pressed.connect(() => this._on_chapter_next(), this);
    // Окно магазина (сессия 48) — поверх всего уровня (последний ребёнок), ShopPanel следит за Shop сам.
    this.shop_panel = load(SHOP_SCENE).instantiate();
    this.shop_panel.name = 'ShopPanel';
    this.add_child(this.shop_panel);
    // Сессия 51: окно создаётся после Desktop.add_hover_all(this) выше — наведение его кнопкам (×1,05, «рука») даём
    // отдельно, как в меню (там окно создано до add_hover_all, и кнопки росли, а на уровне — нет).
    Desktop.add_hover_all(this.shop_panel);
    this.shop_panel.closed.connect(() => this._on_resume(), this);
    this._sync_shop();
    this.apply_layout(this.size);
    // Первый запуск нового игрока (20.6) приходит сюда мимо меню: игра загружена — LoadingAPI.ready и game_ready.
    YSDK.loading_ready();
    Analytics.game_ready();
    // Одноразовые запросы меню и карты уровней (18.1, 18.2): ежедневная задача или уровень с карты.
    const open_daily = GameState.daily_requested;
    const open_level = GameState.requested_level;
    GameState.daily_requested = false;
    GameState.requested_level = 0;
    // «Лаборатория» (19.3, только отладочная сборка): уровень механики с экрана scenes/lab.
    const open_lab = LabLevels.requested_mechanic;
    LabLevels.requested_mechanic = '';
    if (open_lab) this.start_lab(open_lab, LabLevels.requested_index);
    else if (open_daily) this.start_level(DailyChallenge.current_level(), true);
    else if (open_level >= 1 && open_level <= GameState.level) this.start_level(open_level);
    else this.start_level(GameState.level);
  }

  _exit_tree() {
    if (this._blur) { window.removeEventListener('blur', this._blur); this._blur = null; }
    YSDK.gameplay_stop();
    this._analytics_end('exit'); // ушёл посреди уровня; после победы — ничего
  }

  start_level(n, is_daily = false) {
    this._begin_level(n, is_daily, LevelGenerator.generate(n), '', 0);
  }

  // Уровень «Лаборатории» (19.3): index (1..10) механики mechanic. Нет такого — назад на экран «Лаборатории».
  start_lab(mechanic, index) {
    const data = LabLevels.get_level(mechanic, index);
    if (!data || Object.keys(data).length === 0) {
      Transition.change_scene(LabLevels.SCENE);
      return;
    }
    this._begin_level(LAB_LEVEL, false, data, mechanic, index);
  }

  // Запуск уровня n с данными data (LevelPack.decode): обычного, ежедневного или «Лаборатории» (mechanic не '').
  _begin_level(n, is_daily, data, mechanic, index) {
    // Метрика (16.1): прошлая попытка не закончилась — выход, пока её ходы на месте.
    this._analytics_end('exit');
    if (this._win_tween && this._win_tween.is_valid()) this._win_tween.kill();
    // Ежедневная задача: дата — та, чей это уровень. Рестарт после полуночи UTC — та же задача и та же дата (18.1f).
    if (!is_daily) this.daily_date_key = '';
    else if (!(this.daily_mode && n === this.level && DailyChallenge.is_valid_date(this.daily_date_key))) {
      this.daily_date_key = DailyChallenge.current_date_key();
    }
    this.level = n;
    this.daily_mode = is_daily;
    this.lab_mechanic = mechanic;
    this.lab_index = index;
    this.session += 1;
    this.finished = false;
    this._mistake = null;
    this.hints.reset();
    this.juice.reset();
    this._next_pending = false;
    this._revive_pending = false;
    this._shop_from_hearts = false;
    this.hearts_panel.close();
    // Сессия 62: окно главы — до следующего уровня. «Переиграть» последний уровень главы — окно ждёт следующего «ДАЛЕЕ».
    if (this.chapter_panel) this.chapter_panel.close();
    this._chapter_after_skip = false;
    const cp = this._chapter_pending;
    if (cp && (is_daily || mechanic !== '' || n !== cp.level)) this._chapter_pending = null;
    if (this.paused) {
      this.paused = false;
      this.pause_panel.hide();
      if (this.shop_panel) this.shop_panel.hide(); // сессия 50: уровень сменился при открытом магазине — окно убрать
    }
    this.drag.cancel();
    this.level_data = data;
    this.board.setup(this.level_data);
    this.moves = [];
    this.line_streak = 0;
    this._reset_note_streak();
    this.level_score = 0;
    // Сердца (20.1a): обычный уровень — с флага hearts_from_level, задача дня — всегда, «Лаборатория» — без предела.
    this.hearts.reset(Hearts.max_for(n, is_daily, mechanic !== '', YSDK.hearts(), YSDK.hearts_from_level(),
      YSDK.hearts_challenge()));
    const field = this._restore_attempt();
    this.toast.dismiss();
    this.chapter_card.clear();
    this.win_panel.hide();
    this._reset_win();
    this.tray.setup(this.level_data.pieces);
    this._restore_field(field); // сессия 49: поставленные блоки попытки — на свои места
    // Тема фона главы (19.5c): обычный уровень — его глава, ежедневная задача и «Лаборатория» — тема главы 1.
    const own_theme = !is_daily && mechanic === '';
    this.background.set_chapter_theme(Chapters.theme_of(own_theme ? n : 1), this._started);
    this._started = true;
    this.coach.restart(n);
    // Начало главы 2 и дальше, ещё не пройденное, — карточка главы над полем (19.5d), один раз за сцену.
    if (ChapterCard.wanted(n, GameState.level, own_theme, this._card_level)) {
      this._card_level = n;
      this.chapter_card.show_chapter(n);
    }
    this.update_hud();
    this._sync_shop(); // сессия 55: обучение пройдено (победа на уровне 3) — магазин с уровня 4
    this.call_deferred('_layout_board');
    // Сессия 49: ушёл с уровня, когда сердца кончились, — над тем же полем снова окно «Сердца закончились».
    if (this.hearts.is_out()) this._on_hearts_out();
    else YSDK.gameplay_start();
    // Метрика (16.1): попытка уровня или задачи дня; «Лаборатория» (отладка) не считается.
    if (mechanic === '') {
      const replay = is_daily ? GameState.daily_is_completed(this.daily_date_key) : n < GameState.level;
      Analytics.run_start(n, is_daily, replay);
    }
  }

  // --- Попытка уровня (сессия 25, поле — сессия 49) ------------------------------------
  // «Заново» в шапке нет. Сердца, ошибки, продолжения, взятые подсказки и поле (засчитанные ходы) уровня живут в
  // GameState.attempts до победы (или пропуска): выход в меню, в магазин, закрытие и перезагрузка игры ничего не
  // теряют — уровень продолжается с того же места. Сердца кончились и игрок ушёл — при возврате то же поле и снова
  // окно «Сердца закончились» (иначе выход в меню был бы бесплатным продолжением). «Заново» в этом окне — поле с нуля
  // и полные сердца (Hearts.new_attempt), ошибки и подсказки остаются — звёзд не прибавится. Сердца кончились при
  // пустом поле — возврат сразу с полными сердцами (то же, что «Заново»). «Переиграть» после победы — с нуля.

  // Ключ попытки: 'l:<уровень>', задача дня — 'd:<дата>'; «Лаборатория» (отладка) не хранится — ''.
  attempt_key() {
    if (this.lab_mechanic !== '') return '';
    return this.daily_mode ? `d:${this.daily_date_key}` : `l:${this.level}`;
  }

  // Запуск уровня (_begin_level): незаконченная попытка — её сердца, ошибки и подсказки. Возвращает ходы её поля
  // (для _restore_field после Tray.setup); подпись уровня другая — ходов нет, поле с нуля.
  _restore_attempt() {
    const rec = GameState.attempt_of(this.attempt_key());
    if (!rec) return [];
    this.hearts.restore(rec);
    this.hearts.sync_stock(GameState.stock_left('revives')); // сессия 57: жил на купленных, а их уже нет — сердца кончились
    this.hints.used = rec.hints;
    const field = rec.sig === this.level_sig() ? rec.moves : [];
    let dirty = field.length !== rec.moves.length; // подпись не та — старые ходы стираются из записи
    if (this.hearts.is_out() && field.length === 0) {
      this.hearts.new_attempt();
      dirty = true;
    }
    if (dirty) this.save_attempt();
    return field;
  }

  // Поле попытки (сессия 49): засчитанные ходы moves ([слот, x, y, w, h]) повторяются по порядку тихо — без полёта,
  // звука и эффектов; лоток, очки и серия линий выходят те же. Ход не встаёт (битое сохранение) — поле и лоток с нуля,
  // сердца и подсказки остаются.
  _restore_field(moves) {
    if (moves.length === 0) return;
    let fine = true;
    for (const [slot, x, y, w, h] of moves) {
      const b = this.tray.blocks[slot];
      const r = { x, y, w, h };
      const fits = b != null && ((b.cells.x === w && b.cells.y === h) || (b.cells.x === h && b.cells.y === w));
      if (!fits || !this.board.check_rect(r)) { fine = false; break; }
      if (b.cells.x !== w) b.cells = new Vector2(w, h);
      this.tray.clear_slot(slot);
      this.board.place_block_now(b, r);
      this._count_move(b, slot, r, false);
    }
    if (fine && !this.board.is_full()) return;
    this.board.setup(this.level_data);
    this.tray.setup(this.level_data.pieces);
    this.moves = [];
    this.level_score = 0;
    this.line_streak = 0;
    if (this.hearts.is_out()) this.hearts.new_attempt();
    this.save_attempt();
  }

  // Подпись уровня для поля попытки (сессия 49): FNV-1a его данных. Другая версия игры собрала уровень иначе —
  // подпись другая, старые ходы к нему не подходят.
  level_sig() {
    const s = JSON.stringify(this.level_data || {});
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
    return `v1:${h.toString(16).padStart(8, '0')}`;
  }

  // Запомнить попытку: после каждого засчитанного хода (поле, сессия 49), ошибки, возрождения и подсказки
  // (HintController._use).
  save_attempt() {
    const key = this.attempt_key();
    if (key === '' || this.finished) return;
    const rec = this.hearts.to_record();
    rec.hints = this.hints.used;
    rec.moves = this.moves.map((m) => [m.slot, m.rect.x, m.rect.y, m.rect.w, m.rect.h]);
    rec.sig = this.level_sig();
    GameState.save_attempt(key, rec);
  }

  // Попытка уровня закончилась без победы (16.1): reason — 'exit' или 'restart'.
  _analytics_end(reason) {
    Analytics.run_end(reason, this.moves.length, this._pieces_total(), this._analytics_extra());
  }

  // Параметры итога попытки для Метрики (20.1e): на уровне с сердцами — hearts «осталось/всего».
  _analytics_extra() {
    if (!this.hearts.is_limited()) return {};
    return { hearts: `${this.hearts.left}/${this.hearts.max_hearts}` };
  }

  _pieces_total() {
    const p = this.level_data && this.level_data.pieces;
    return p ? p.length : 0;
  }

  // Расставляет узлы под экран screen: портрет или альбом (GameLayout, гистерезис по ширина/высота).
  apply_layout(screen) {
    const was = this.landscape;
    this.landscape = GameLayout.pick(screen, this.landscape);
    GameLayout.last_landscape = this.landscape;
    const L = (this.layout = GameLayout.compute(screen, this.landscape));
    Game._place(this.top_bar, L.top_bar);
    Game._place(this.board_area, L.board);
    Game._place(this.actions_bar, L.actions);
    Game._place(this.remaining_label, this.remaining_rect());
    this.hearts_bar.row_max = L.hearts_row;
    this.remaining_label.add_theme_font_size_override('font_size', L.remaining_size);
    this.hearts_bar.stock_room = this.heart_stock_room(); // «+N» — до подсказки / плашки (сессия 52)
    this.header.configure(L.title_size, L.score_size, L.title_y, L.score_y);
    // Сначала гнёзда нового размера, потом рамка лотка.
    this.tray.arrange(L.vertical, new Vector2(L.slot.x, L.slot.y), L.separation, L.tray_scale, L.shelf_pad);
    Game._place(this.tray, L.tray);
    this.toast.place(L.toast); // по центру места, шириной по тексту
    this.chapter_card.place(R2(L.board)); // по центру места поля
    this.win_panel.arrange(L);
    this._apply_win(); // поле (max_scale, вписать) и, если идёт победа, сдвиг панелей
    if (this.landscape !== was) this.drag.cancel(); // лоток переехал — несомый блок вернётся в свой слот
    this.coach.on_layout_changed();
  }

  // Место плашки «Осталось блоков»: на уровне с сердцами — layout.remaining_hearts, без них — layout.remaining.
  remaining_rect() {
    return R2(this.hearts.is_limited() ? this.layout.remaining_hearts : this.layout.remaining);
  }

  _on_game_resized() {
    if (this.is_node_ready()) this.apply_layout(this.size);
  }

  // Узел c — ровно в прямоугольник r (координаты Content, он на весь экран).
  static _place(c, r) {
    const q = R2(r);
    c.set_anchors_preset(PRESET_TOP_LEFT);
    c.position = q.position;
    c.size = q.size;
  }

  // Поле — во всё место BoardArea (подписи обучения над полем в порте нет, сессия 21).
  _layout_board() {
    this.board.fit_in(this.board_area.size);
  }

  // Счёт в шапке: общий счёт и прирост к рекорду уровня (при переигровке — только он).
  hud_score() {
    if (this.daily_mode || this.lab_mechanic !== '') return GameState.total_score; // 18.1f, 19.3
    return GameState.total_score + Math.max(0, this.level_score - GameState.get_best(this.level));
  }

  update_hud() {
    if (this.lab_mechanic !== '') { // «Лаборатория» — отладочный экран, подпись без перевода
      this.header.show_values(this.lab_index, this.hud_score(), LabLevels.header(this.lab_mechanic, this.lab_index));
    } else {
      this.header.show_values(this.level, this.hud_score(), this.daily_mode ? tr('ЗАДАЧА ДНЯ') : '');
    }
    this.remaining_label.text = fmt(tr('Осталось блоков: %d'), this.tray.remaining_count());
    this.update_heart_stock();
    this.update_hint_badge();
  }

  // Купленные сердца (сессия 51): «+N» справа сверху от сердец (HeartsBar.show_stock). На уровне без сердец полоса пуста.
  // Сессия 57: полоса — все жизни попытки (heart_view): сердец и «+N» сразу. Жизней не убыло, а «+N» меньше — купленные
  // перешли в сердца (продолжил за купленное, купил при неполной полосе): без сгорания и «пуфа» (show_stock quiet).
  update_heart_stock() {
    const hb = this.hearts_bar;
    hb.stock_room = this.heart_stock_room();
    const [n, plus] = this.heart_view();
    const quiet = n + plus >= hb.left + hb.stock;
    hb.show_hearts(n, this.hearts.max_hearts);
    hb.show_stock(plus, quiet);
  }

  // Сессия 57: что видно в полосе — [сердец, «+N»]. Все жизни попытки — бесплатные (Hearts.left) и купленные (запас
  // 'revives'): до max_hearts — сердцами, остальное — «+N». Купил 5, когда сердца кончились, продолжил — 3 сердца и «+2»
  // (не 1 и «+4»); ошибка гасит «+N», потом сердца справа налево. Сердца кончились — пустая полоса и «+N» запаса.
  heart_view() {
    const h = this.hearts, stock = GameState.stock_left('revives');
    if (!h.is_limited() || h.is_out()) return [h.left, stock];
    const all = h.left + stock, n = Math.min(all, h.max_hearts);
    return [n, all - n];
  }

  // Сессия 52: место «+N» справа — px от левого края полосы сердец (она первая в полосе действий) до кнопки
  // подсказки, а если плашка «Осталось блоков» в том же ряду (портрет) — до её видимой «таблетки» (ширина по тексту:
  // язык и число), минус HEART_STOCK_GAP. Раскладки ещё нет — 0 (без предела).
  heart_stock_room() {
    const L = this.layout;
    if (!L || !L.actions) return 0.0;
    const a = L.actions;
    let right = a.x + a.w - this.hint_button.custom_minimum_size.x;
    const rem = this.remaining_rect();
    if (this.hearts.is_limited() && rem.position.y < a.y + a.h && rem.end.y > a.y) {
      right = Math.min(right, rem.position.x + this.remaining_label.pill_rect().position.x);
    }
    return Math.max(1.0, right - a.x - HEART_STOCK_GAP);
  }

  // Значок на подсказке (13.2b): число подсказок без рекламы, когда их нет — «реклама», вне Яндекса — ничего.
  // 21.7, сессия 48: число — бесплатные уровня + купленный запас (HintController.counter_value). Обновляется и по
  // GameState.shop_changed: покупка, восстановленная при запуске или пришедшая из облака, видна на кнопке сразу.
  update_hint_badge() {
    this.hint_button.disabled = this.finished || this.hearts.is_out();
    const n = this.hints.counter_value();
    this.hint_counter.visible = !this.finished && n > 0;
    this.hint_count.text = String(n);
    this.hint_ad_badge.visible = !this.finished && n === 0 && this.hints.needs_ad();
  }

  // --- Ввод ---------------------------------------------------------------------

  _input(event) {
    // Порядок важен: любое нажатие сначала прячет руку, потом идёт в перетаскивание.
    this.coach.on_input(event);
    if (this.chapter_card.is_shown() && ChapterCard.is_press(event)) this.chapter_card.dismiss();
    if (Tray.is_activity(event)) this.tray.wake(); // лоток перестаёт «дышать» (14.6e)
    this.drag.handle_input(event);
  }

  _unhandled_input(event) {
    if (!(event instanceof InputEventKey) || !event.pressed || event.echo || this.paused || this.hearts_panel.visible) return;
    // Esc — пауза. Открытое окно паузы само ловит Esc раньше и закрывается.
    if (event.is_action_pressed('ui_cancel')) {
      this.get_viewport().set_input_as_handled();
      this._on_pause_pressed();
    } else if (Desktop.key_pressed(event, KEY_H)) { // по месту на клавиатуре — в любой раскладке
      this.get_viewport().set_input_as_handled();
      this.hints.request();
    }
  }

  _notification(what) {
    // Окно потеряло фокус посреди перетаскивания — возвращаем блок на место.
    if (what === NOTIFICATION_APPLICATION_FOCUS_OUT && this.is_node_ready()) this.drag.cancel();
    // Язык сменился — перерисовать тексты, заданные из кода.
    else if (what === NOTIFICATION_TRANSLATION_CHANGED && this.is_node_ready() && this.level_data && this.level_data.pieces) {
      this.update_hud();
    }
  }

  _process(delta) {
    this.drag.follow_pointer();
    this.coach.tick(delta);
    this.tray.breathe(delta, this._can_breathe());
  }

  // Лотку можно «дышать» в простое (14.6e): уровень идёт, окон нет, ошибочный блок не возвращается, блок не держат,
  // рука не показывает ход, нет шторки, рекламы и скрытой вкладки.
  _can_breathe() {
    return this.can_play() && !this.paused && this._mistake == null && !this._next_pending && !this.drag.is_busy()
      && !this.hints.ad_pending && !this.tutorial_hand.visible && !Transition.is_busy()
      && !GameState.is_audio_suspended();
  }

  // --- Ходы -----------------------------------------------------------------------

  // Игрок сам поставил блок перетаскиванием (подсказка ставит через commit_place). Ход заводит в тупик — ошибка
  // (20.1a, _on_mistake): ход не засчитан, сердце сгорает.
  _on_dropped(b, i, r) {
    Analytics.run_move(); // первый свой ход попытки — first_move (16.1); подсказка сюда не идёт
    const after = this.solve_after(r, b.cells);
    if (after.status === ShikakuSolver.UNSOLVABLE) {
      this._on_mistake(b, i, r, after.dead || []); // 20.2: числа без места — причина тупика
      return;
    }
    this.commit_place(b, i, r);
    this.coach.on_own_move(r);
  }

  // Ставит блок b из слота i на место r (перетаскивание или подсказка). Подсказка (14.6g): float_time — полёт блока
  // из гнезда на место (Board.place_block); «+очки» — в миг касания.
  commit_place(b, i, r, float_time = 0.0) {
    this.coach.postpone();
    this.tray.clear_slot(i);
    this.board.place_block(b, r, float_time); // удар — когда блок долетит: _on_block_landed
    const floating = float_time > 0.0;
    const m = this._count_move(b, i, r, floating);
    if (!floating) Fx.float_text(this.fx_layer, `+${m.points}`, this.board.cell_center_global(r), Color.WHITE, 46);
    this.update_hud();
    if (this.board.is_full()) this._on_level_complete(floating ? Math.max(0.0, float_time - Block.cfg().land_time) : 0.0);
    else {
      this._after_move();
      this.save_attempt(); // сессия 49: поле в сохранении после каждого хода (и после снятого _after_move)
    }
  }

  // Засчитывает ход: блок b из слота i уже стоит в r — очки (площадь и закрытые линии), серия линий, новый блок в
  // слот, запись в moves. Общее для хода игрока, подсказки и восстановления поля (_restore_field).
  _count_move(b, i, r, late_text) {
    let points = b.area * 10;
    const lines = this.board.completed_lines(r);
    const streak_before = this.line_streak;
    this.line_streak = lines.length > 0 ? this.line_streak + 1 : 0;
    if (lines.length > 0) points += 40 * lines.length * lines.length; // серия — только в эффектах (14.4)
    this.level_score += points;
    const drawn = this.tray.fill_slot(i, 0.12);
    const m = { slot: i, block: b, rect: r, drawn, points, lines: lines.length, line_rects: lines,
      streak_before, power: Block.cfg().combo_power(lines.length, this.line_streak), late_text };
    this.moves.push(m);
    return m;
  }

  // Клетки r поля в глобальных координатах (Transform2D * Rect2: поле не поворачивается).
  _global_rect(r) {
    const gt = this.board.get_global_transform();
    const p = gt.xform(new Vector2(r.x * Block.CELL, r.y * Block.CELL));
    const e = gt.xform(new Vector2((r.x + r.w) * Block.CELL, (r.y + r.h) * Block.CELL));
    return new Rect2(Math.min(p.x, e.x), Math.min(p.y, e.y), Math.abs(e.x - p.x), Math.abs(e.y - p.y));
  }

  // Блок долетел до места (Board.landed, 14.2): удар — звук, тряска, пыль. Закрыл линии (14.4) — волна, искры, звук
  // линии, текст комбо. Последний блок уровня (14.5) — удар победы (_celebrate). Звук (15.1–15.3): у хода с линией
  // и у последнего блока ноты постановки нет (серия считается).
  _on_block_landed(b, r) {
    let m = {};
    for (let k = this.moves.length - 1; k >= 0; k--) {
      if (this.moves[k].block === b) { m = this.moves[k]; break; }
    }
    const rect = this._global_rect(r);
    const last = this.finished && this.moves.length > 0 && this.moves[this.moves.length - 1].block === b;
    const lines = m.line_rects || [];
    Audio.play(Audio.PLACE, 0.08);
    this._play_place_note(b.area, last || lines.length > 0);
    this.juice.landed(rect, { x: r.w, y: r.h }, Palette.color_for(b.area));
    if (m.late_text) Fx.float_text(this.fx_layer, `+${m.points | 0}`, rect.get_center(), Color.WHITE, 46);
    if (last) {
      this._celebrate(r, rect.get_center()); // последний блок: удар победы вместо удара линии (14.5)
      return;
    }
    if (lines.length === 0) return;
    const power = Math.max(m.power | 0, 0);
    Audio.play(Audio.LINE, 0.0, Block.cfg().combo_pitch(power));
    const rects = [];
    const lengths = [];
    for (let k = 0; k < lines.length; k++) {
      this.board.flash_line(lines[k], k * LINE_STAGGER, r, power);
      rects.push(this._global_rect(lines[k]));
      lengths.push(Math.max(lines[k].w, lines[k].h));
    }
    this.juice.lines(rects, lengths, power);
    const word = Math.min(power, COMBO_WORDS.length - 1);
    Fx.combo_text(this.fx_layer, tr(COMBO_WORDS[word]), this.board.cell_center_global(r).add(new Vector2(0, -70)),
      COMBO_COLORS[word], power);
  }

  // Нота постановки (15.2): высота — по площади блока и серии постановок (Audio.place_pitch). silent — только серия.
  _play_place_note(area, silent = false) {
    const now = Time.get_ticks_msec();
    if (now - this._last_note_ms <= Math.trunc(Audio.PLACE_STREAK_WINDOW * 1000.0)) this.note_streak += 1;
    else this.note_streak = 0;
    this._last_note_ms = now;
    if (!silent) Audio.play_pitched(Audio.NOTE, Audio.place_pitch(area, this.note_streak));
  }

  _reset_note_streak() {
    this.note_streak = 0;
    this._last_note_ms = -1000000;
  }

  // Снимает последний засчитанный ход: блок — в свой слот, вытянутый после него — в очередь (отмены у игрока нет).
  undo_last() {
    this.coach.postpone();
    this._reset_note_streak();
    const m = this.moves.pop();
    this.level_score = Math.max(0, this.level_score - (m.points | 0));
    const b = m.block;
    this.line_streak = m.streak_before | 0;
    this.board.remove_block(b);
    b.clear_warn();
    this.tray.put_back(b, m.slot | 0, !!m.drawn);
  }

  // Проверка после засчитанного хода: решатель не уложился в лимит и ни один блок лотка никуда не встаёт —
  // последний ход снимается, без сердца.
  _after_move() {
    const s = this.solve(this.placed_rects(), this.remaining_pieces());
    if (s.status === ShikakuSolver.UNKNOWN && this.tray.is_stuck(this.board)) {
      this.undo_last();
      Audio.play(Audio.MISS);
      this.update_hud();
    }
  }

  // --- Сердца и ошибки (20.1a) ------------------------------------------------------

  // Можно ходить: уровень идёт и сердца не кончились.
  can_play() { return !this.finished && !this.hearts.is_out(); }

  // Ошибочный блок ещё на поле — трескается и сейчас вернётся в гнездо.
  has_mistake() { return this._mistake != null; }

  // Ошибка стоит сердца (20.1a). Сессия 51: купленные сердца (запас 'revives', товар hearts_5) — сверх бесплатных и
  // сгорают ПЕРВЫМИ: «+5» -> «+4» …, бесплатные целы; запас кончился — горят бесплатные. Ошибка считается всегда
  // (звёзды — Hearts.stars). Метрика (20.1e): dead_end; на уровне с сердцами — heart_lost (сколько бесплатных осталось,
  // купленное — 'stock'), последнее — hearts_out (сразу, в кадре хода). true — сгорело купленное.
  lose_heart() {
    const from_stock = this.hearts.is_limited() && !this.hearts.is_out() && GameState.stock_left('revives') > 0;
    this.hearts.lose(from_stock);
    this._losing = true; // сессия 57: shop_changed от списания — окно сердец откроет ход (flush_mistake), не _on_stock_changed
    if (from_stock) GameState.spend_stock('revives');
    this._losing = false;
    this.hearts.sync_stock(GameState.stock_left('revives')); // сессия 57: жил на купленных — последнее сгорело, сердца кончились
    this.save_attempt();
    Analytics.run_dead_end();
    if (this.hearts.is_limited()) {
      Analytics.run_heart_lost(from_stock ? 'stock' : this.hearts.left);
      if (this.hearts.is_out()) {
        Analytics.run_hearts_out(this.moves.length, this._pieces_total());
        if (!this.daily_mode && this.lab_mechanic === '') GameState.note_hearts_out(this.level); // 21.3
      }
    }
    return from_stock;
  }

  // Ошибка (20.1a): блок b из гнезда i лёг на место r, после которого поле не заполнить. Сердце сгорает сразу; ход не
  // засчитан. Через MISTAKE_WARN — трещина (_play_dead_end), через MISTAKE_RETURN — обратно в гнездо. dead — числа,
  // которым больше негде встать: их подсвечивает поле (без сообщения словами, сессия 21).
  _on_mistake(b, i, r, dead = []) {
    this.coach.on_mistake(); // и урок сердец пройден (20.1d)
    this.flush_mistake();
    this.tray.clear_slot(i);
    this.board.place_block(b, r);
    this._mistake = { block: b, slot: i, rect: r, dead: dead.slice() };
    this.lose_heart();
    this._reset_note_streak();
    this.line_streak = 0;
    b.warn(MISTAKE_WARN);
    const s = this.session;
    const t = this.create_tween();
    t.tween_interval(MISTAKE_WARN);
    t.tween_callback(() => this._play_dead_end(b, s));
    t.tween_interval(Math.max(MISTAKE_RETURN - MISTAKE_WARN, 0.0));
    t.tween_callback(() => this._return_mistake(b, s));
    this.update_hud();
  }

  // Тупик (14.6g), в миг предупреждения неверного блока: звук ошибки, поле темнеет, блок трескается, числа без места
  // подсвечиваются. Блок уже вернулся или уровень сменился — ничего.
  _play_dead_end(placed, at_session) {
    if (at_session !== this.session || !this._mistake || this._mistake.block !== placed || !is_instance_valid(placed)
      || placed.get_parent() !== this.board.blocks_root) return;
    Audio.play(Audio.ERROR, 0.0, 1.0);
    this.board.dim_flash();
    placed.crack();
    this.board.alarm_numbers(this._mistake.dead || []);
  }

  // Таймер ошибки: блок placed всё ещё на поле — вернуть его в гнездо.
  _return_mistake(placed, at_session) {
    if (at_session === this.session && this._mistake && this._mistake.block === placed) this.flush_mistake();
  }

  // Ошибочный блок — сразу в своё гнездо. Сердца кончились — поле встаёт (_on_hearts_out).
  flush_mistake() {
    if (this._mistake == null) return;
    const { block: b, slot: i } = this._mistake;
    this._mistake = null;
    if (is_instance_valid(b)) {
      this.board.remove_block(b);
      b.clear_warn();
      this.tray.put_back(b, i, false);
    }
    this.update_hud();
    if (this.hearts.is_out()) this._on_hearts_out();
  }

  // Сердца кончились: окно «Сердца закончились» (20.1b). Открыта пауза — окно после паузы (_on_resume).
  _on_hearts_out() {
    this.drag.cancel();
    this.coach.postpone();
    this.update_hud();
    if (!this.paused) this.open_hearts_panel();
  }

  open_hearts_panel() {
    YSDK.gameplay_stop();
    this.hearts_panel.set_stock(GameState.stock_left('revives')); // сессия 57: подпись STOCK — «СЕРДЕЦ: N»
    this.hearts_panel.open(this.hearts_offer(), this.hearts.max_hearts, this.can_offer_skip(), this.can_offer_shop());
  }

  // Сессия 55: «КУПИТЬ СЕРДЦА» в окне — магазин показан (Shop.is_shown: открыт, обучение пройдено) и в нём есть сердца.
  // Когда именно кнопка видна (AD / NO_AD), решает окно (HeartsPanel.shop_offered).
  can_offer_shop() { return Shop.is_shown() && Shop.catalog.has('hearts_5'); }

  // «КУПИТЬ СЕРДЦА» (сессия 55): окно сердец уходит, поверх того же поля — окно магазина (open_shop: уровень на паузе).
  // Купил сердца и закрыл магазин — уровень продолжается сам, за купленное (_on_resume); не купил — снова окно сердец.
  // Метрика: shop = hearts_out (откуда открыли), дальше как обычно — shop = open, purchase.
  _on_hearts_shop() {
    if (this._revive_pending || this.finished || !this.hearts.is_out() || this.paused || !this.can_offer_shop()) return;
    this._shop_from_hearts = true;
    this.hearts_panel.close();
    Analytics.shop('hearts_out');
    this.open_shop();
  }

  // GameState.shop_changed: покупка (в т.ч. в окне магазина на уровне), восстановленная или из облака — число на
  // подсказке и «+N» у сердец сразу. Сессия 55: окно «Сердца закончились» открыто, а купленные сердца пришли (облако)
  // или кончились — предложение окна по новому запасу (STOCK / AD …), пояснение прежнего предложения — убрать.
  _on_stock_changed() {
    if (!this.level_data.pieces) return;
    // Сессия 57: жил на купленных (Hearts.on_stock), а их не стало не ошибкой (облако) — сердца кончились: окно.
    const was_out = this.hearts.is_out();
    if (!this._losing) this.hearts.sync_stock(GameState.stock_left('revives'));
    this.update_hint_badge();
    this.update_heart_stock();
    if (!was_out && this.hearts.is_out() && !this.finished && this._mistake == null) {
      this.save_attempt();
      this._on_hearts_out();
      return;
    }
    const hp = this.hearts_panel;
    hp.set_stock(GameState.stock_left('revives'));
    if (!hp.visible || hp.busy || this._revive_pending || this.finished || !this.hearts.is_out()) return;
    const o = this.hearts_offer();
    if (o === hp.offer) return;
    hp.note = '';
    hp.set_offer(o);
  }

  // Что предложить в окне (HeartsPanel.offer_for). Сессия 58: предела продолжений нет — продолжить можно всегда.
  hearts_offer() {
    const o = HeartsPanel.offer_for(YSDK.is_rewarded_available(), this.hearts.can_continue_free(YSDK.revive_free_on_fail()));
    // 21.7: вместо рекламы (или когда её нет) — сердце из купленного запаса; бесплатное остаётся бесплатным.
    // Сессия 51: купленные сгорают раньше бесплатных (lose_heart), так что к окну запас обычно пуст; здесь он бывает,
    // только если сердца купили, когда эти уже кончились (магазин в меню, вернулся на уровень) или пришли из облака.
    if ((o === HeartsPanel.Offer.AD || o === HeartsPanel.Offer.NO_AD) && GameState.stock_left('revives') > 0) return HeartsPanel.Offer.STOCK;
    return o;
  }

  // «Пропустить уровень» в окне (21.3, HeartsPanel.skip_offered).
  can_offer_skip() {
    const frontier = !this.daily_mode && this.lab_mechanic === '' && this.level === GameState.level;
    return HeartsPanel.skip_offered(YSDK.skip_level(), frontier, GameState.hearts_outs_of(this.level),
      YSDK.skip_after_outs(), YSDK.is_rewarded_available());
  }

  // «Продолжить» в окне: за рекламу — показать её (кнопки окна ждут ответа), без рекламы — бесплатно.
  _on_hearts_continue() {
    if (this._revive_pending || this.finished || !this.hearts.is_out()) return;
    if (this.hearts_panel.offer === HeartsPanel.Offer.AD) {
      this._revive_pending = true;
      this.hearts_panel.set_busy(true);
      const s = this.session;
      YSDK.show_rewarded((rewarded) => this._on_revive_ad(rewarded, s));
    } else if (this.hearts_panel.offer === HeartsPanel.Offer.FREE) {
      this._revive_from_panel(true);
    } else if (this.hearts_panel.offer === HeartsPanel.Offer.STOCK) {
      this._revive_from_panel(false, 'stock');
    }
  }

  // Реклама за сердце закончилась (HeartsPanel.after_ad).
  _on_revive_ad(rewarded, at_session) {
    if (at_session !== this.session) return; // уровень уже перезапущен или сменился
    this._revive_pending = false;
    this.hearts_panel.set_busy(false);
    if (this.finished || !this.hearts.is_out()) return;
    const A = HeartsPanel.After;
    const after = HeartsPanel.after_ad(rewarded, YSDK.last_ad_result, this.hearts.can_continue_free(YSDK.revive_free_on_fail()));
    if (after === A.REVIVE) this._revive_from_panel(false);
    else if (after === A.FREE) this._revive_from_panel(true);
    else {
      Analytics.run_revive(after === A.NOTE_CLOSED ? 'closed' : 'not_shown'); // 20.1e
      this.hearts_panel.set_offer(this.hearts_offer());
      this.hearts_panel.set_skip(this.can_offer_skip());
      if (this.hearts_panel.offer === HeartsPanel.Offer.AD) {
        this.hearts_panel.set_note(after === A.NOTE_CLOSED ? HeartsPanel.NOTE_CLOSED : HeartsPanel.NOTE_FAILED);
      }
    }
  }

  // «Пропустить уровень» в окне (21.3): реклама за награду, кнопки окна ждут ответа.
  _on_hearts_skip() {
    if (this._revive_pending || this.finished || !this.hearts.is_out() || !this.can_offer_skip()) return;
    this._revive_pending = true;
    this.hearts_panel.set_busy(true);
    const s = this.session;
    YSDK.show_rewarded((rewarded) => this._on_skip_ad(rewarded, s));
  }

  // Реклама за пропуск закончилась: досмотрел — уровень пропущен; иначе окно остаётся с пояснением.
  _on_skip_ad(rewarded, at_session) {
    if (at_session !== this.session) return;
    this._revive_pending = false;
    this.hearts_panel.set_busy(false);
    if (this.finished || !this.hearts.is_out()) return;
    if (rewarded && this.skip_level()) return;
    this.hearts_panel.set_skip(this.can_offer_skip());
    this.hearts_panel.set_note(YSDK.last_ad_result === 'closed' ? HeartsPanel.NOTE_SKIP_CLOSED : HeartsPanel.NOTE_FAILED);
  }

  // Пропуск уровня (21.3): только новый уровень основного пути; открыт следующий, туда и переход. false — нельзя.
  skip_level() {
    if (this.finished || this.daily_mode || this.lab_mechanic !== '' || this.level !== GameState.level) return false;
    const extra = this._analytics_extra();
    extra.outs = GameState.hearts_outs_of(this.level);
    Analytics.run_end('skip', this.moves.length, this._pieces_total(), extra);
    const ch = this._chapter_before();
    if (!GameState.skip_level(this.level)) return false;
    GameState.clear_attempt(this.attempt_key());
    this.hearts_panel.close();
    // Сессия 62: пропущен последний уровень главы — окно главы над этим полем, следующий уровень — после «ДАЛЕЕ»
    // (без межстраничной: только что была реклама за пропуск).
    const p = this._chapter_after(ch);
    if (p) {
      this._chapter_pending = p;
      this._open_chapter(true);
      return true;
    }
    this.start_level(GameState.level);
    return true;
  }

  // --- Конец главы (сессия 62, 22.3) ---------------------------------------------------

  // До complete_level / skip_level уровня this.level: его глава, была ли уже её награда, сколько глав пройдено.
  _chapter_before() {
    const c = Chapters.number_of(this.level);
    return { chapter: c, level: this.level, had: GameState.chapter_rewarded(c), done: GameState.chapters_done() };
  }

  // После: глава уровня пройдена сейчас (уровень игрока ушёл за её последний уровень) -> что показать в окне, иначе
  // null. reward — подсказок засчитано сейчас: 0, если они уже были (сброс прогресса) или журнал покупок полон.
  _chapter_after(b) {
    if (b.done >= b.chapter || GameState.chapters_done() < b.chapter) return null;
    const reward = !b.had && GameState.chapter_rewarded(b.chapter) ? GameState.CHAPTER_HINTS : 0;
    return { chapter: b.chapter, level: b.level, reward };
  }

  // Открыть окно главы по _chapter_pending. Окно победы прячется (под затемнением окна главы оно только мешает);
  // _next_pending — шапка, пауза и «Переиграть» ждут, пока окно не уведёт на следующий уровень.
  _open_chapter(after_skip) {
    const p = this._chapter_pending;
    if (!p) return false;
    this._chapter_pending = null;
    this._chapter_after_skip = after_skip;
    this._next_pending = true;
    this.drag.cancel();
    this.coach.postpone();
    this.win_panel.hide();
    this.chapter_panel.open(p.chapter, p.level, p.reward);
    return true;
  }

  // «ДАЛЕЕ» в окне главы: после победы — как «Далее» окна победы (межстраничная, следующий уровень), после пропуска —
  // сразу следующий уровень. Окно остаётся (кнопка погашена), пока start_level его не уберёт.
  _on_chapter_next() {
    if (!this.chapter_panel.visible) return;
    if (this._chapter_after_skip) {
      const s = this.session;
      this.call_deferred(() => this._go_to_next_level(s));
      return;
    }
    this._advance();
  }

  // Возрождение из окна: +1 сердце, окно закрывается. Не вышло — окно с новым предложением.
  _revive_from_panel(free, how = '') {
    if (!this.revive(free, how)) {
      this.hearts_panel.set_offer(this.hearts_offer());
      return;
    }
    this.hearts_panel.close();
    YSDK.gameplay_start();
  }

  // Возрождение: +1 сердце, поле как есть; звёзд за уровень — 1. Метрика — revive (rewarded / free, 20.1e).
  // how = 'stock' (21.7) — за купленные. Сессия 57: запас не списывается и в бесплатные не переносится — попытка
  // живёт на нём (Hearts.try_revive_stock, on_stock): купленные сгорают только от ошибок, несгоревшие — на следующие
  // уровни. В полосе — все жизни (heart_view): купил 5 — 3 сердца и «+2». Сессия 58: без предела продолжений (флага
  // revive_max нет).
  revive(free = false, how = '') {
    if (how === 'stock' && GameState.stock_left('revives') <= 0) return false;
    if (this.finished) return false;
    const ok = how === 'stock' ? this.hearts.try_revive_stock()
      : this.hearts.try_revive(free, YSDK.revive_free_on_fail());
    if (!ok) return false;
    this.save_attempt();
    Analytics.run_revive(how !== '' ? how : free ? 'free' : 'rewarded');
    this.toast.dismiss();
    this.update_hud();
    this.hearts_bar.pop();
    return true;
  }

  // Сердце на полосе догорело — «пуф» (HeartsBar.puffed, 20.1c; −1 — купленное «+N», сессия 51).
  _on_heart_puffed(_index) { Audio.play(Audio.PUFF); }

  // Осталось последнее сердце из нескольких — тихий удар сердца (HeartsBar.last_heart).
  _on_last_heart() { Audio.play(Audio.HEARTBEAT, 0.0); }

  // --- Решатель -------------------------------------------------------------------

  solve(placed, pieces) {
    return ShikakuSolver.run_level(this.level_data, placed, pieces); // механики 19.3 — правила из level_data
  }

  // Прямоугольники поставленных блоков (без последних skip_last ходов).
  placed_rects(skip_last = 0) {
    return this.moves.slice(0, Math.max(0, this.moves.length - skip_last)).map((m) => m.rect);
  }

  // Размеры ещё не поставленных блоков (очередь и лоток).
  remaining_pieces() { return this.tray.remaining_cells(); }

  // Ход «блок dims на место r» оставляет поле нерешаемым.
  leads_to_dead_end(r, dims) { return this.solve_after(r, dims).status === ShikakuSolver.UNSOLVABLE; }

  // Решатель после хода «блок dims на место r» (ход не делается): status и причина тупика dead (20.2).
  solve_after(r, dims) {
    const placed = this.placed_rects();
    placed.push(r);
    const pieces = this.remaining_pieces().slice();
    const key = ShikakuSolver.shape_key(dims);
    for (let k = 0; k < pieces.length; k++) {
      const pk = ShikakuSolver.shape_key(pieces[k]);
      if (pk.x === key.x && pk.y === key.y) { pieces.splice(k, 1); break; }
    }
    return this.solve(placed, pieces);
  }

  // --- Победа и навигация -----------------------------------------------------------

  // later — на сколько позже обычного окно победы (последний блок ставит подсказка: его ожидание и вплывание).
  _on_level_complete(later = 0.0) {
    this.finished = true;
    this.win_at = WIN_SHOW_AT + later;
    this.coach.on_level_complete();
    this._mistake = null;
    this.toast.dismiss();
    this.chapter_card.dismiss();
    YSDK.gameplay_stop();
    const stars = this.hearts.stars(this.hints.used); // 20.1a: 3 − ошибки − подсказки, не ниже 1
    GameState.clear_attempt(this.attempt_key()); // сессия 25: уровень пройден — «Переиграть» начнёт с нуля
    this.level_score += 50 * stars;
    const earned = this.level_score;
    // Уровень засчитывается сразу, а не после празднования (выход посреди празднования не теряет прогресс).
    // gain — на сколько вырос общий счёт (при переигровке только прирост к рекорду).
    let gain = -1;
    if (this.daily_mode) {
      GameState.complete_daily(this.daily_date_key, stars, earned);
      const extra = this._analytics_extra();
      extra.streak = GameState.daily_streak;
      Analytics.run_win(stars, extra);
    } else if (this.lab_mechanic !== '') {
      LabLevels.mark_done(this.lab_mechanic, this.lab_index, stars); // «Лаборатория»: только отметка на её экране
    } else {
      const ch = this._chapter_before();
      gain = GameState.complete_level(this.level, stars, earned);
      this._chapter_pending = this._chapter_after(ch) || this._chapter_pending;
      Analytics.run_win(stars, this._analytics_extra());
    }
    this.level_score = 0;
    this.update_hud();
    // Таймлайн празднования — твин узла (уход со сцены его гасит). Окно — по времени, а не по удару.
    const t = (this._win_tween = this.create_tween());
    t.tween_interval(this.win_at);
    t.tween_callback(() => this._show_win(stars, earned, gain));
    t.tween_method((v) => this._set_win_board_t(v), 0.0, 1.0, WIN_MOVE_TIME).set_trans(TRANS_CUBIC).set_ease(EASE_OUT);
    t.parallel().tween_method((v) => this._set_win_panels_t(v), 0.0, 1.0, WIN_HIDE_TIME).set_trans(TRANS_CUBIC).set_ease(EASE_IN);
  }

  // Удар победы (14.5) в миг касания последнего блока r (at — его середина на экране).
  _celebrate(r, at) {
    this.juice.event('win', at);
    this.board.celebrate(r);
    Audio.play(Audio.WIN, 0.0);
  }

  _show_win(stars, earned, gain) {
    if (this._return_tween && this._return_tween.is_valid()) this._return_tween.kill();
    if (this.daily_mode) this.win_panel.show_daily(stars, earned, GameState.daily_streak);
    else if (this.lab_mechanic !== '') this.win_panel.show_result(this.lab_index, stars, earned, GameState.total_score);
    else this.win_panel.show_result(this.level, stars, earned, GameState.total_score, gain, GameState.get_best(this.level));
    const fr = this._board_frame();
    // 22.4: коронный уровень основного пути — второй, золотой залп конфетти.
    const crown = !this.daily_mode && this.lab_mechanic === '' && Chapters.has_crown(this.level);
    this.win_backdrop.play(fr.get_center(), fr.size, crown);
    this.background.set_win(true);
  }

  _set_win_board_t(t) {
    this.win_board_t = t;
    this._apply_win();
  }

  _set_win_panels_t(t) {
    this.win_panels_t = t;
    this._apply_win();
  }

  // Места на время победы (и обычные при 0 / 0): BoardArea — между layout.board и layout.win_board, наибольший
  // масштаб поля — между board_scale и win_board_scale; панели уезжают и гаснут (win_panels_t).
  _apply_win() {
    const L = this.layout;
    const bt = this.win_board_t;
    const r0 = R2(L.board);
    const r1 = R2(L.win_board);
    Game._place(this.board_area, new Rect2(r0.position.lerp(r1.position, bt), r0.size.lerp(r1.size, bt)));
    this.board.max_scale = lerpf(L.board_scale, L.win_board_scale, bt);
    const pt = this.win_panels_t;
    const up = this.landscape ? new Vector2(WIN_SLIDE_SIDE, 0.0) : new Vector2(0.0, -WIN_SLIDE_TOP);
    const down = this.landscape ? new Vector2(WIN_SLIDE_SIDE, 0.0) : new Vector2(0.0, WIN_SLIDE_BOTTOM);
    const rem = this.remaining_rect();
    this.remaining_label.size = rem.size; // между уровнями с сердцами и без место плашки меняется
    const panels = [[this.top_bar, L.top_bar, up], [this.actions_bar, L.actions, down],
      [this.remaining_label, rem, down], [this.tray, L.tray, down]];
    for (const [c, r, shift] of panels) {
      c.position = R2(r).position.add(shift.mul(pt));
      c.modulate.a = 1.0 - pt;
    }
    this._layout_board();
    if (this.win_backdrop.visible) {
      const fr = this._board_frame();
      this.win_backdrop.set_center(fr.get_center(), fr.size);
    }
  }

  // Рамка поля в координатах WinBackdrop (он на весь экран Game).
  _board_frame() {
    const fr = this.board.frame_rect_global();
    fr.position = fr.position.sub(this.win_backdrop.global_position);
    return fr;
  }

  // Новый уровень: лучи и конфетти гаснут, свет фона — обычный, поле сразу на месте, панели возвращаются твином.
  _reset_win() {
    this.win_backdrop.stop();
    this.background.set_win(false);
    if (this._return_tween && this._return_tween.is_valid()) this._return_tween.kill();
    this.win_board_t = 0.0;
    if (this.win_panels_t > 0.0) {
      this._return_tween = this.create_tween();
      this._return_tween.tween_method((v) => this._set_win_panels_t(v), this.win_panels_t, 0.0, WIN_RETURN_TIME)
        .set_trans(TRANS_CUBIC).set_ease(EASE_OUT);
    }
    this._apply_win();
  }

  _on_next_pressed() {
    if (this._next_pending) return;
    if (this.daily_mode) {
      Audio.play(Audio.CLICK);
      Transition.change_scene(MENU_SCENE);
      return;
    }
    if (this.lab_mechanic !== '') { // «Лаборатория»: следующий её уровень без рекламы, после последнего — её экран
      Audio.play(Audio.CLICK);
      const nx = LabLevels.next_after(this.lab_mechanic, this.lab_index);
      if (!nx) Transition.change_scene(LabLevels.SCENE);
      else this.start_lab(nx.mechanic, nx.index);
      return;
    }
    // Сессия 62: последний уровень главы — сперва окно «ГЛАВА N ПРОЙДЕНА!»; реклама и следующий уровень — на его «ДАЛЕЕ».
    if (this._open_chapter(false)) return;
    this._advance();
  }

  // Межстраничная (если можно) и следующий уровень. Окно победы или главы остаётся (кнопки выключены) и закрывает поле.
  _advance() {
    this._next_pending = true;
    const s = this.session;
    // После возрождения на этом уровне (20.1b) межстраничной нет — сразу дальше.
    if (!this.wants_interstitial()) {
      this.call_deferred(() => this._go_to_next_level(s));
      return;
    }
    // Межстраничная реклама: YSDK сам решает, можно ли (20.5); вне Яндекса — сразу колбэк.
    YSDK.show_interstitial(() => this._go_to_next_level(s));
  }

  // Межстраничная на «Далее» после этой попытки: не после возрождения (20.1b).
  wants_interstitial() { return this.hearts.revives === 0; }

  _go_to_next_level(from_session) {
    if (from_session !== this.session || this._freed) return;
    this.start_level(GameState.level);
  }

  _on_replay_pressed() {
    if (this._next_pending) return;
    this._restart_same();
  }

  // «Заново» в окне «Сердца закончились» (кнопки в шапке нет, сессия 25): поле с нуля, сердца полные, ошибки и
  // подсказки уровня остаются (_restore_attempt).
  _on_restart_pressed() {
    if (this._next_pending) return;
    Audio.play(Audio.CLICK);
    this._analytics_end('restart'); // после победы попытки уже нет — ничего
    if (!this.finished) { // сессия 49: «Заново» — поле с нуля (ход за ходом сохранённое поле забывается)
      this.moves = [];
      this.save_attempt();
    }
    this._restart_same();
  }

  // Тот же уровень заново: обычный, ежедневный или «Лаборатории».
  _restart_same() {
    if (this.lab_mechanic === '') this.start_level(this.level, this.daily_mode);
    else this.start_lab(this.lab_mechanic, this.lab_index);
  }

  // «В меню» из окна паузы (звук клика играет само окно).
  _on_home_pressed() {
    if (this._next_pending) return;
    Transition.change_scene(this.lab_mechanic === '' ? MENU_SCENE : LabLevels.SCENE);
  }

  // --- Пауза ------------------------------------------------------------------------

  _on_pause_pressed() {
    if (this.finished || this.paused || this._next_pending || this.hearts_panel.visible) return;
    Audio.play(Audio.CLICK);
    this.open_pause();
  }

  // Магазин с уровня (сессия 48): круглая кнопка справа в шапке, на месте прежней «Заново». Видна, когда магазин
  // показан (Shop.is_shown: Яндекс Игры, платежи ответили, в каталоге есть наши товары, и — сессия 55 — обучение
  // пройдено: на уровнях 1–3 ни сердец, ни межстраничной рекламы); без неё место справа пустое, заголовок по центру.
  // Пока окно открыто, уровень на паузе (как с окном паузы): поле и прогресс не трогаются. Окно сердец открыто —
  // «КУПИТЬ СЕРДЦА» в нём тоже по магазину (set_shop).
  _sync_shop() {
    const on = Shop.is_shown();
    this.shop_button.visible = on;
    if (this.hearts_panel && this.hearts_panel.visible) this.hearts_panel.set_shop(this.can_offer_shop());
    if (!on && this.shop_panel && this.shop_panel.visible) this.shop_panel.close();
  }

  _on_shop_pressed() {
    if (this.finished || this.paused || this._next_pending || this.hearts_panel.visible || !Shop.is_shown()) return;
    Audio.play(Audio.CLICK);
    this.open_shop();
  }

  open_shop() {
    this.paused = true;
    this.drag.cancel();
    this.coach.postpone();
    YSDK.gameplay_stop();
    this.shop_panel.open();
  }

  // Окно паузы: настройки звука, «Продолжить», «В меню». GameplayAPI на это время стоит.
  open_pause() {
    this.paused = true;
    this.drag.cancel();
    this.coach.postpone();
    YSDK.gameplay_stop();
    this.pause_panel.open(SettingsPanel.Mode.PAUSE);
  }

  // Пауза или магазин закрыты. Сердца кончились, пока пауза была открыта, — окно сердец. Сессия 55: магазин открыт из
  // окна сердец («КУПИТЬ СЕРДЦА») и сердца куплены — сразу продолжить за купленное (сессия 57: запас не списывается,
  // попытка живёт на нём — купил 5: 3 сердца и «+2»), без второго окна «возьми из запаса»;
  // не купил (или продолжений больше нет) — снова окно сердец.
  _on_resume() {
    this.paused = false;
    const from_hearts = this._shop_from_hearts;
    this._shop_from_hearts = false;
    if (this.finished) return;
    if (this.hearts.is_out()) {
      if (from_hearts && this.hearts_offer() === HeartsPanel.Offer.STOCK && this.revive(false, 'stock')) YSDK.gameplay_start();
      else this.open_hearts_panel();
    } else YSDK.gameplay_start();
  }
}

register_script('res://scenes/game/game.gd', Game);
