// Порт scenes/game/tutorial_coach.gd (class_name TutorialCoach extends Node): обучение по навыкам (данные —
// scripts/tutorial.gd): рука и подсказки в тот момент, когда навык впервые нужен. Обучение без текста (сессия 21,
// решение пользователя: игра понятна без знания языка): подписи над полем (CoachLabel), причин, почему блок не
// встаёт, сообщения урока сердец и правил механик в порте нет.
//   Уровень 1 (DRAG): рука показывает ход почти сразу; после Tutorial.DRAG_OWN_MOVES своих ходов больше не
//     появляется. Кто ходит сам, руку не видит.
//   Уровень 2 (ROTATE): рука с «нажатием» показывает поворот так же сразу (блок, который надо повернуть, — первый
//     в лотке), и сразу после неудачной попытки с ним. Навык пройден, когда игрок сам повернул блок и потом
//     поставил блок.
//   Уровень 3 (ONE_NUMBER): рука так же сразу показывает урок — блок на одно из двух одинаковых соседних чисел.
//     Когда игрок сам поставил такой блок, урок понят: дальше рука — только после долгого простоя.
//   Первая попытка с сердцами (HEARTS, 20.1d): через HEARTS_DELAY сердца по очереди подпрыгивают
//     (HeartsBar.greet), без сообщения. Навык пройден — первое сгоревшее сердце (on_mistake) или победа на уровне
//     с сердцами.
//   Долгий простой на уровнях Tutorial.HINT_FROM..HINT_TO (HINT): пульс кнопки подсказки, пока игрок ни разу ей
//     не воспользовался.
// Любое нажатие прячет руку и начинает отсчёт простоя заново. Ввод и кадры приходят из Game (on_input, tick),
// ходы — из Game и DragController.
// Отличия от GDScript: Rect2i -> {x, y, w, h} (как в Board / Tray), Vector2i -> Vector2; пустой Dictionary -> {}.
import { Node } from '../../gd/node.js';
import { register_script } from '../../gd/scene.js';
import { InputEventMouseButton, InputEventScreenTouch, InputEventKey } from '../../gd/input.js';
import { GameState } from '../../autoload/game_state.js';
import { Transition } from '../../autoload/transition.js';
import { Tutorial } from '../../scripts/tutorial.js';
import { ShikakuSolver } from '../../scripts/shikaku_solver.js';
import { Fx } from '../../scripts/fx.js';

const FIRST_DELAY = 1.2;   // уровни 1–3: через сколько секунд рука появляется впервые
const IDLE_DELAY = 3.5;    // уровни 1–3: через сколько секунд простоя рука показывает ход снова
const LONG_IDLE = 7.0;     // уровень 3 после урока (и всё, где рука не учит): рука только после долгого простоя
const TURN_DELAY = 0.35;   // уровень 2: пауза перед рукой после неудачной попытки с блоком, который надо повернуть
const RELAYOUT_DELAY = 0.3; // раскладка поменялась посреди жеста: через сколько секунд показать его заново
const HEARTS_DELAY = 0.6;  // урок сердец: через сколько секунд после старта попытки сердца подпрыгивают

const EMPTY_RECT = () => ({ x: 0, y: 0, w: 0, h: 0 });
const is_empty = (d) => d == null || Object.keys(d).length === 0;
const same_size = (r, v) => r.w === v.x && r.h === v.y;

export class TutorialCoach extends Node {
  static _gd_class = 'Node';
  static FIRST_DELAY = FIRST_DELAY; static IDLE_DELAY = IDLE_DELAY; static LONG_IDLE = LONG_IDLE;
  static TURN_DELAY = TURN_DELAY; static RELAYOUT_DELAY = RELAYOUT_DELAY;
  static HEARTS_DELAY = HEARTS_DELAY;

  constructor() {
    super();
    this.skill = 0;            // навык, которому учит рука на этом уровне (Tutorial.*; 0 — рука не нужна)
    this.countdown = 0.0;      // секунд до следующего показа руки
    this.target = EMPTY_RECT(); // куда рука ведёт блок сейчас
    this.preview_shown = false; // на поле подсвечено место, куда привела рука
    this.idle = 0.0;           // секунд без нажатий (для подсказки HINT)
    this.own_moves = 0;        // своих ходов на уровне (перетаскиванием; подсказки не в счёт)
    this.hint_offered = false; // кнопку подсказки на этом уровне уже предлагали
    this.hearts_lesson = -1.0; // урок сердец ждёт показа: секунд до него (< 0 — не ждёт)
    this.hearts_shown = false; // урок сердец на этой попытке уже показан
    this._rotated = false;
    this._pair_done = false;   // уровень 3: игрок сам поставил блок на одно из двух одинаковых соседних чисел
    this._focus_slot = -1;     // слот, чей ход рука покажет первым
    this._game = null;
    this._hand = null;
  }

  setup(game) {
    this._game = game;
    this._hand = game.tutorial_hand;
    this._hand.arrived.connect(() => this._on_hand_arrived(), this);
    this._hand.finished.connect(() => this._on_hand_finished(), this);
    game.drag.pressed.connect(() => this.postpone(), this);
    game.drag.returned.connect((slot, issue, value) => this._on_returned(slot, issue, value), this);
    game.drag.rotated.connect(() => this._on_rotated(), this);
    GameState.hint_used.connect((level) => this._on_hint_used(level), this);
  }

  // Новый уровень: навык уровня; первая попытка с сердцами — урок сердец (20.1d; Game уже сбросил сердца попытки).
  restart(level) {
    this.stop();
    this.skill = Tutorial.skill_for_level(level, GameState.tutorial);
    this.countdown = this._quick_hand() ? FIRST_DELAY : LONG_IDLE;
    this.idle = 0.0;
    this.own_moves = 0;
    this.hint_offered = false;
    this._rotated = false;
    this._pair_done = false;
    this._focus_slot = -1;
    this.hearts_shown = false;
    this.hearts_lesson = this._wants_hearts_lesson() ? HEARTS_DELAY : -1.0;
  }

  // Игрок что-то делает — спрятать руку и ждать простоя заново.
  postpone() {
    this.idle = 0.0;
    this.countdown = this._repeat_delay();
    this.stop();
  }

  // Прячет руку и подсветку места (игрок начал ход, пауза, новый уровень).
  stop() {
    if (this._hand.visible) this._hand.stop();
    this._clear_preview();
  }

  // Ввод из Game._input: любое нажатие — игрок не простаивает.
  on_input(event) {
    if (TutorialCoach._is_press(event)) this.postpone();
  }

  // Каждый кадр из Game._process.
  tick(delta) {
    const g = this._game;
    if (g.finished || g.paused || g.hints.ad_pending || Transition.is_busy()
        || GameState.is_audio_suspended()) { // реклама, скрытая вкладка, пауза платформы
      return;
    }
    if (this.hearts_lesson >= 0.0) {
      this.hearts_lesson -= delta;
      if (this.hearts_lesson <= 0.0) this._show_hearts_lesson();
    }
    if (g.drag.is_busy() || !g.can_play()) return;
    this.idle += delta;
    if (!this.hint_offered && this.idle >= Tutorial.HINT_IDLE && this._can_offer_hint()) this._offer_hint();
    if (this._hand.visible) return;
    if (this.skill !== 0) {
      this.countdown -= delta;
      if (this.countdown <= 0.0) this._show();
    }
  }

  // Игрок сам поставил блок на место r (перетаскиванием; Game._on_dropped).
  on_own_move(r = EMPTY_RECT()) {
    this.own_moves += 1;
    if (this.skill === Tutorial.DRAG && this.own_moves >= Tutorial.DRAG_OWN_MOVES) {
      this._learn_level_skill();
    } else if (this.skill === Tutorial.ROTATE && this._rotated) {
      this._learn_level_skill();
    } else if (this.skill === Tutorial.ONE_NUMBER && !this._pair_done && this._game.board.has_twin_next_to(r)) {
      this._pair_done = true;
      this.countdown = LONG_IDLE;
    }
  }

  // Уровень пройден: навык уровня засчитан, рука убрана; уровень с сердцами — урок сердец пройден.
  on_level_complete() {
    this.stop();
    if (this.skill !== 0) this._learn_level_skill();
    this._learn_hearts();
  }

  // Ошибка (Game._on_mistake): игрок что-то делает; на попытке с сердцами сердце сгорело — урок сердец пройден.
  on_mistake() {
    this.postpone();
    this._learn_hearts();
  }

  // Урок сердец нужен: на попытке есть сердца, а навыка HEARTS ещё нет.
  _wants_hearts_lesson() {
    return this._game.hearts.is_limited() && !GameState.has_skill(Tutorial.HEARTS);
  }

  // Урок сердец: сердца по очереди подпрыгивают (без сообщения). Уже не нужен (сердце сгорело раньше) — ничего.
  _show_hearts_lesson() {
    this.hearts_lesson = -1.0;
    const g = this._game;
    if (!this._wants_hearts_lesson() || g.has_mistake() || g.hearts.is_out()) return;
    this.hearts_shown = true;
    g.hearts_bar.greet();
  }

  // На попытке с сердцами — навык HEARTS пройден (урок больше не ждёт).
  _learn_hearts() {
    if (this._game.hearts.is_limited()) {
      this.hearts_lesson = -1.0;
      GameState.learn(Tutorial.HEARTS);
    }
  }

  // Верный ход для руки: {slot, rect} или {}. Сначала ход без поворота, а на уроке поворота (ROTATE) — блок,
  // который встанет только повёрнутым. Пока ошибочный блок на поле (20.1a) — хода нет.
  next_move() {
    const g = this._game;
    if (g.has_mistake()) return {};
    const s = g.solve(g.placed_rects(), g.remaining_pieces());
    if (s.status === ShikakuSolver.UNSOLVABLE) return {};
    let rects = s.solution;
    if (s.status !== ShikakuSolver.SOLVED) rects = g.level_data.solution; // решатель не уложился — эталон
    // Урок поворота: рука показывает блок, который встанет только повёрнутым (с «нажатием» — поворотом).
    if (this.skill === Tutorial.ROTATE) {
      const m = this._turn_move(rects);
      if (!is_empty(m)) return m;
    }
    return g.tray.find_move(rects, g.board, true);
  }

  // Ход блока из лотка, который по решению rects встанет только повёрнутым: {slot, rect} или {}.
  _turn_move(rects) {
    const g = this._game;
    for (let i = 0; i < g.tray.blocks.length; i++) {
      const b = g.tray.blocks[i];
      if (b == null) continue;
      const m = this._slot_move(i, rects);
      if (is_empty(m)) continue;
      if (!same_size(m.rect, b.cells)) return m;
    }
    return {};
  }

  _repeat_delay() { return this._quick_hand() ? IDLE_DELAY : LONG_IDLE; }

  // Рука показывает ход почти сразу и повторяет его часто: уровни 1 (DRAG), 2 (ROTATE) и 3 (ONE_NUMBER), пока
  // игрок сам не поставил блок на одно из двух одинаковых соседних чисел.
  _quick_hand() {
    const s = this.skill;
    return s === Tutorial.DRAG || s === Tutorial.ROTATE || (s === Tutorial.ONE_NUMBER && !this._pair_done);
  }

  // Game.apply_layout: поле и лоток переехали. Рука вела жест по старым местам — прячем её и показываем жест
  // заново по новым.
  on_layout_changed() {
    if (this._hand != null && this._hand.visible) {
      this.stop();
      this.countdown = RELAYOUT_DELAY;
    }
  }

  _learn_level_skill() {
    GameState.learn(this.skill);
    this.skill = 0;
    this._focus_slot = -1;
    this.stop();
  }

  _show() {
    this.countdown = this._repeat_delay();
    let m = {};
    if (this._focus_slot >= 0) {
      m = this._move_for_slot(this._focus_slot);
      this._focus_slot = -1;
    }
    if (is_empty(m)) m = this.next_move();
    if (is_empty(m)) return;
    const g = this._game;
    const i = m.slot, r = m.rect;
    const b = g.tray.blocks[i];
    this.target = { x: r.x, y: r.y, w: r.w, h: r.h };
    // Блок лежит не той стороной — рука сначала «нажимает» на него (поворот).
    const taps = same_size(r, b.cells) ? 0 : 1;
    this._hand.play(g.tray.slots[i].get_global_rect().get_center(), g.board.cell_center_global(r), taps);
  }

  // Ход для блока из слота i по решению от текущей расстановки: {slot, rect} или {}. Сначала место без поворота.
  _move_for_slot(i) {
    const g = this._game;
    if (g.tray.blocks[i] == null || g.has_mistake()) return {};
    const s = g.solve(g.placed_rects(), g.remaining_pieces());
    if (s.status !== ShikakuSolver.SOLVED) return {};
    return this._slot_move(i, s.solution);
  }

  // Место для блока из слота i среди прямоугольников rects: {slot, rect} или {}. Сначала место без поворота.
  _slot_move(i, rects) {
    const g = this._game;
    const b = g.tray.blocks[i];
    if (b == null) return {};
    for (const [dx, dy] of [[b.cells.x, b.cells.y], [b.cells.y, b.cells.x]]) {
      for (const r of rects) {
        if (r.w === dx && r.h === dy && g.board.check_rect(r)) return { slot: i, rect: { x: r.x, y: r.y, w: r.w, h: r.h } };
      }
    }
    return {};
  }

  // Блок из слота i встанет только повёрнутым.
  _needs_turn(i) {
    const m = this._move_for_slot(i);
    if (is_empty(m)) return false;
    return !same_size(m.rect, this._game.tray.blocks[i].cells);
  }

  // Блок вернулся в лоток (бросок мимо): на уроке поворота, если блок встанет только повёрнутым, — рука сразу
  // показывает поворот. Причину словами не объясняем.
  _on_returned(slot, _issue, _value) {
    if (this.skill === Tutorial.ROTATE && this._needs_turn(slot)) {
      this._focus_slot = slot;
      this.countdown = TURN_DELAY;
    }
  }

  _on_rotated() { this._rotated = true; }

  _on_hint_used(_level) { GameState.learn(Tutorial.HINT); }

  _can_offer_hint() {
    const g = this._game;
    return g.level >= Tutorial.HINT_FROM && g.level <= Tutorial.HINT_TO && !g.has_mistake() && !GameState.has_skill(Tutorial.HINT);
  }

  _offer_hint() {
    this.hint_offered = true;
    Fx.pulse(this._game.hint_button);
  }

  _on_hand_arrived() {
    if (!this._game.drag.is_dragging()) {
      this._game.board.show_preview(this.target, true);
      this.preview_shown = true;
    }
  }

  _on_hand_finished() { this._clear_preview(); }

  _clear_preview() {
    if (this.preview_shown) {
      this.preview_shown = false;
      if (!this._game.drag.is_dragging()) this._game.board.clear_preview();
    }
  }

  static _is_press(event) {
    if (event instanceof InputEventMouseButton || event instanceof InputEventScreenTouch || event instanceof InputEventKey) {
      return event.is_pressed() && !event.is_echo();
    }
    return false;
  }
}

register_script('res://scenes/game/tutorial_coach.gd', TutorialCoach);
