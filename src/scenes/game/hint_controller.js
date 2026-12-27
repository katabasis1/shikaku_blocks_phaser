// Порт scenes/game/hint_controller.gd (class_name HintController extends Node): подсказка — FREE_PER_LEVEL
// бесплатно на уровень (YSDK может заменить число флагом), дальше — за rewarded-рекламу (только в Яндекс Играх).
// Ставит блок на место из решения от текущей расстановки. Тупика на поле не бывает (20.1a: ошибочный блок сам
// возвращается в лоток), поэтому откатывать нечего; ошибочный блок, который ещё трескается, подсказка сначала
// возвращает (Game.flush_mistake). Каждая подсказка — минус звезда, не ниже 1 (Hearts.stars).
// От Game нужны: can_play, paused, drag, session, finished, flush_mistake, solve, placed_rects, remaining_pieces,
// level_data, level, tray, board, commit_place, fx_layer, juice, hint_button, toast.
import { Node } from '../../gd/node.js';
import { register_script } from '../../gd/scene.js';
import { Vector2 } from '../../gd/math.js';
import { GameState } from '../../autoload/game_state.js';
import { Audio } from '../../autoload/audio.js';
import { YSDK } from '../../autoload/ysdk.js';
import { Analytics } from '../../autoload/analytics.js';
import { ShikakuSolver } from '../../scripts/shikaku_solver.js';
import { Fx } from '../../scripts/fx.js';
import { Block } from './block.js';
import { HintSpark } from './hint_spark.js';

const FREE_PER_LEVEL = 1;

export class HintController extends Node {
  static _gd_class = 'Node';
  static FREE_PER_LEVEL = FREE_PER_LEVEL;

  constructor() {
    super();
    this.used = 0;          // сколько подсказок взято на этом уровне
    this.ad_pending = false; // ждём ответа рекламы за подсказку
    this._paid = false;      // текущая подсказка дана за рекламу (give(true)) — для цели hint в Метрике
    this._game = null;
  }

  setup(game) { this._game = game; }

  // Новый уровень. Взятые подсказки незаконченной попытки Game возвращает сам (Game._restore_attempt, сессия 25).
  reset() {
    this.used = 0;
    this.ad_pending = false;
  }

  // Сколько бесплатных подсказок осталось на уровне (счётчик на кнопке, 13.2b).
  free_left() { return Math.max(0, YSDK.free_hints_per_level() - this.used); }

  // Следующая подсказка — только после рекламы (значок на кнопке): бесплатные кончились, купленного запаса нет.
  needs_ad() { return YSDK.is_rewarded_available() && this.used >= YSDK.free_hints_per_level() && GameState.stock_left('hints') === 0; }

  // 21.7: следующая подсказка — из купленного запаса (бесплатные кончились; вне Яндекса подсказки и так бесплатные).
  uses_stock() { return YSDK.is_rewarded_available() && this.used >= YSDK.free_hints_per_level() && GameState.stock_left('hints') > 0; }

  // Число на кнопке — сколько подсказок можно взять без рекламы: бесплатные уровня + купленный запас (запас — только
  // в Яндекс Играх, как в uses_stock; 0 — счётчика нет). Раньше было «бесплатные, а когда кончились — запас», и при
  // 1 бесплатной и 10 купленных кнопка показывала 1 вместо 11 (сессия 48). Каждая подсказка уменьшает число на 1:
  // сначала тратится бесплатная, потом запас.
  counter_value() {
    const free = this.free_left();
    return YSDK.is_rewarded_available() ? free + GameState.stock_left('hints') : free;
  }

  // Нажатие «Подсказки» сейчас сработает: уровень идёт и сердца не кончились (Game.can_play), не пауза, блок не
  // в руке, реклама не ждёт ответа. Эффекты ввод не держат (14.8c).
  can_request() {
    const g = this._game;
    return g.can_play() && !(g.paused || g.drag.is_busy() || this.ad_pending);
  }

  // Кнопка подсказки или клавиша H.
  request() {
    if (!this.can_request()) return;
    const g = this._game;
    if (this.needs_ad()) {
      this.ad_pending = true;
      const session = g.session;
      YSDK.show_rewarded((rewarded) => this._on_ad_finished(rewarded, session));
      return;
    }
    this.give(this.uses_stock() ? 'stock' : false);
  }

  // Подсказка без проверки рекламы: поставить верный блок. paid — true после рекламы за награду, 'stock' — из
  // купленного запаса (единица списывается, только когда блок поставлен — _use); Метрика, 16.1: цель hint.
  give(paid = false) {
    const g = this._game;
    if (g.drag.is_busy()) return;
    g.flush_mistake(); // ошибочный блок ещё на поле — сначала в гнездо
    if (!g.can_play()) return;
    this._paid = paid;
    const s = g.solve(g.placed_rects(), g.remaining_pieces());
    if (s.status === ShikakuSolver.SOLVED && this._place(s.solution)) return;
    // Решатель не уложился в лимит (на уровнях игры такого не бывает) — эталонное решение.
    if (this._place(g.level_data.solution)) return;
    Audio.play(Audio.MISS); // ставить нечего (поле разошлось с эталоном, а решатель не успел)
    Fx.hop(g.hint_button);
  }

  _on_ad_finished(rewarded, session) {
    if (session !== this._game.session) return; // уровень уже перезапущен или сменился
    this.ad_pending = false;
    if (this._game.finished) return;
    if (rewarded) this.give(true);
    else Fx.hop(this._game.hint_button); // реклама не досмотрена — кнопка подсказки подпрыгивает, без сообщения
  }

  // Ставит блок из лотка на его место в решении rects. false — подходящего нет. 14.6g, переделано 12.10: блок сразу
  // взлетает из гнезда и летит на место за hint_float_time; искра (HintSpark) летит вместе с ним из середины блока
  // в середину места, под блоком, и вспыхивает в миг касания. Ход засчитан сразу — ввод не ждёт. «Меньше движения»
  // и «без эффектов» (hint_float_time = 0) — без искры.
  _place(rects) {
    const g = this._game;
    const m = g.tray.find_move(rects, g.board);
    if (m.slot === undefined) return false;
    const i = m.slot, r = m.rect;
    const b = g.tray.blocks[i];
    this._use();
    Audio.play(Audio.HINT, 0.0); // перелив (15.1) — пока блок летит
    if (r.w !== b.cells.x || r.h !== b.cells.y) b.rotate_cells();
    // Середина блока в гнезде (уже повёрнутого) — отсюда вместе с ним летит искра.
    const from = b.get_global_transform().xform(new Vector2(b.cells.x, b.cells.y).mul(Block.CELL * 0.5));
    const ft = Block.cfg().hint_float_time;
    g.commit_place(b, i, r, ft);
    if (ft > 0.0 && !GameState.reduce_motion) {
      HintSpark.fly(g.fx_layer, from, g.board.cell_center_global(r), ft, 0.0, g.juice, () => g.board.holds(b, r));
    }
    return true;
  }

  _use() {
    this.used += 1;
    if (this._paid === 'stock') GameState.spend_stock('hints');
    if (this._game.save_attempt) this._game.save_attempt(); // сессия 25: подсказки уровня живут до победы
    Analytics.run_hint(this._paid);
    GameState.hint_used.emit(this._game.level);
  }
}

register_script('res://scenes/game/hint_controller.gd', HintController);
