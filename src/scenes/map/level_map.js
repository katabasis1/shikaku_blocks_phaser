// Порт scenes/map/level_map.gd (class_name LevelMap extends Control): карта уровней (этап 18.2, docs/STYLE.md,
// раздел 11.2). Фон игры, дорожка MapPath в ScrollContainer (тянется пальцем, колесом и мышью), сверху —
// затемнение-«потолок», по центру счёт со звездой (как в меню), в левом верхнем углу — «домой» (светлая CandyButton
// Ø 96, место паузы в игре). При входе текущий уровень стоит на FOCUS_AT высоты экрана. Касание открытого уровня —
// игра с этого уровня (GameState.requested_level: пройденные — переигровка, текущий — как «ИГРАТЬ»); закрытого —
// звук «мимо», кружок вздрагивает. Клавиатура: Enter — текущий уровень, Esc — меню.
// Главы (19.5c): фон — тема главы посреди экрана (update_theme), плашки глав рисует MapPath.
// Отличия от GDScript: _on_resized -> _on_map_resized (имя занято Control, как в menu.js);
// NOTIFICATION_TRANSLATION_CHANGED — через TranslationServer.changed; await process_frame -> SceneTree.next_frame().
import { Control } from '../../gd/control.js';
import { NOTIFICATION_TRANSLATION_CHANGED, SceneTree } from '../../gd/node.js';
import { register_script } from '../../gd/scene.js';
import { Vector2 } from '../../gd/math.js';
import { KEY_ENTER, KEY_KP_ENTER } from '../../gd/input.js';
import { TranslationServer } from '../../core/i18n.js';
import { GameState } from '../../autoload/game_state.js';
import { Audio } from '../../autoload/audio.js';
import { Transition } from '../../autoload/transition.js';
import { Desktop } from '../../scripts/desktop.js';
import { GameLayout } from '../../scripts/game_layout.js';
import { Chapters } from '../../scripts/chapters.js';
import { TexShadow } from '../../scripts/tex_shadow.js';
import { HudHeader } from '../game/hud_header.js';
import './map_path.js';

const MENU_SCENE = 'res://scenes/menu/menu.tscn';
const GAME_SCENE = 'res://scenes/game/game.tscn';
// Счёт в верхнем ряду — как в меню (STYLE 11.1).
const SCORE_SIZE = 44;
// Текущий уровень при входе — на этой доле высоты окна (ниже середины: впереди видно больше).
const FOCUS_AT = 0.6;

export class LevelMap extends Control {
  static _gd_class = 'Control';
  static MENU_SCENE = MENU_SCENE; static GAME_SCENE = GAME_SCENE; static SCORE_SIZE = SCORE_SIZE; static FOCUS_AT = FOCUS_AT;

  constructor() {
    super();
    this.star_shadow = null;
  }

  async _ready() {
    const n = (p) => this.get_node(p);
    this.scroll = n('%Scroll');
    this.path = n('%Path');
    this.score_row = n('%ScoreRow');
    this.star = n('%StarIcon');
    this.score_label = n('%ScoreLabel');
    this.home_button = n('%HomeButton');
    this.background = n('Background');

    this.star_shadow = TexShadow.attach(this.star, Vector2.ZERO, 0.0, HudHeader.STAR_SHADOW, HudHeader.STAR_SHADOW_ALPHA);
    this.path.setup(GameState.level, GameState.level_stars, GameState.level_skipped);
    this.path.level_pressed.connect((lv) => this.open_level(lv), this);
    this.path.level_locked.connect((lv) => this._on_locked(lv), this);
    this.home_button.pressed.connect(() => this.go_home(), this);
    this.score_row.resized.connect(() => this._layout_score(), this);
    this.resized.connect(() => this._on_map_resized(), this);
    TranslationServer.changed.connect(() => this._notification(NOTIFICATION_TRANSLATION_CHANGED), this);
    Desktop.add_hover_all(this);
    this._refresh();
    this._on_map_resized();
    // Прокрутка — после того как ScrollContainer разложит карту (иначе предел прокрутки ещё 0).
    await SceneTree.next_frame();
    if (!this.is_inside_tree()) return;
    this.focus_current();
    this.update_theme(false);
    this.scroll.get_v_scroll_bar().value_changed.connect((v) => this._on_scrolled(v), this);
  }

  _on_map_resized() {
    GameLayout.last_landscape = GameLayout.pick(this.size, GameLayout.last_landscape);
  }

  // Прокрутить так, чтобы текущий уровень стоял на FOCUS_AT высоты окна.
  focus_current() {
    this.scroll.scroll_vertical = this.path.scroll_for(this.path.current, this.scroll.size.y, FOCUS_AT);
  }

  // Тема фона — глава уровня посреди экрана (19.5c): прокрутили в другую главу — фон плавно меняется.
  // Полоса — по значению прокрутки, а не по position карты (ScrollContainer Godot переставляет карту в конце кадра).
  update_theme(animate) {
    const band = this.path.view_band(this.scroll.get_v_scroll_bar().value);
    this.background.set_chapter_theme(Chapters.theme_of(this.path.level_near((band.x + band.y) * 0.5)), animate);
  }

  _on_scrolled(_value) { this.update_theme(true); }

  _refresh() {
    this.score_label.text = HudHeader.format_score(GameState.total_score);
    this._layout_score();
  }

  _layout_score() {
    HudHeader.layout_score_row(this.star, this.star_shadow, this.score_label, this.score_row.size.x,
      this.score_row.size.y * 0.5, SCORE_SIZE);
  }

  _notification(what) {
    if (what === NOTIFICATION_TRANSLATION_CHANGED && this.is_node_ready()) this._refresh();
  }

  _unhandled_input(event) {
    if (event.is_action_pressed('ui_cancel')) {
      this.get_viewport().set_input_as_handled();
      this.go_home();
    } else if (Desktop.key_pressed(event, KEY_ENTER) || Desktop.key_pressed(event, KEY_KP_ENTER)) {
      this.get_viewport().set_input_as_handled();
      this.open_level(this.path.current);
    }
  }

  // Игра с уровня n (только открытые: 1…GameState.level).
  open_level(n) {
    if (Transition.is_busy() || n < 1 || n > GameState.level) return;
    Audio.play(Audio.CLICK);
    GameState.requested_level = n;
    Transition.change_scene(GAME_SCENE);
  }

  _on_locked(_n) { Audio.play(Audio.MISS); }

  go_home() {
    if (Transition.is_busy()) return;
    Audio.play(Audio.CLICK);
    Transition.change_scene(MENU_SCENE);
  }
}
register_script('res://scenes/map/level_map.gd', LevelMap);
