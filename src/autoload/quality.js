// Порт autoload/quality.gd (автозагрузка Quality, 14.7): уровень качества эффектов 2 «высокое» / 1 «среднее» /
// 0 «низкое». Автоснижение — QualityGovernor (кормится длительностью кадров); старт — с сохранённого
// GameState.quality_level. Кто снижает своё — слушает changed и спрашивает level / particles(): Juice, Confetti,
// Background, TexShadow; разрешение 2D на низком (root.content_scale_mode VIEWPORT) меняет сам Quality.
// Кадры не в счёт: окно не в фокусе, пауза (_process стоит), шторка Transition, разогрев новой сцены.
// Счётчик кадров FpsMeter и клавиши F3 / F4 / F5 — только в отладочной сборке (dev_tools = OS.is_debug_build()).
// Фокус: Godot шлёт NOTIFICATION_APPLICATION_FOCUS_* — здесь слушаем DOM (blur/focus/visibilitychange/pagehide),
// как GameState.
import { Node, SceneTree } from '../gd/node.js';
import { CONTENT_SCALE_MODE_VIEWPORT, CONTENT_SCALE_MODE_CANVAS_ITEMS } from '../gd/scene.js';
import { KEY_F3, KEY_F4, KEY_F5 } from '../gd/input.js';
import { Signal } from '../core/signal.js';
import { OS } from '../core/env.js';
import { GameState } from './game_state.js';
import { Transition } from './transition.js';
import { JUICE } from '../scripts/juice_config.js';
import { Desktop } from '../scripts/desktop.js';
import { QualityGovernor } from '../scripts/quality_governor.js';
import { FpsMeter, _set_quality } from '../scripts/fps_meter.js';

const clampi = (v, a, b) => Math.min(Math.max(Math.trunc(v), a), b);
export const HIGH = 2, MID = 1, LOW = 0;
const NAMES = ['низкое', 'среднее', 'высокое'];

export class QualityNode extends Node {
  static _gd_class = 'Node';
  static HIGH = HIGH; static MID = MID; static LOW = LOW; static NAMES = NAMES;
  constructor() {
    super();
    this.name = 'Quality';
    this.HIGH = HIGH; this.MID = MID; this.LOW = LOW;
    this.changed = new Signal(); // (level)
    this.level = HIGH;
    this.auto = true;            // автоснижение включено (selftest и ручной выбор выключают)
    this.governor = null;
    this.meter = null;           // FpsMeter; в сборке для игроков — null
    this.dev_tools = OS.is_debug_build();
    this._cfg = null;
    this._scene_id = 0;
    this._focused = true;
    this._canvas_mode = CONTENT_SCALE_MODE_CANVAS_ITEMS;
    this._dom = false;
  }

  _ready() {
    this._cfg = JUICE;
    this._canvas_mode = SceneTree.root.content_scale_mode;
    this.level = clampi(GameState.quality_level, LOW, HIGH);
    this.governor = new QualityGovernor(this._cfg, this.level);
    this._apply_resolution();
    this._attach_focus();
    if (!this.dev_tools) {
      this.set_process_input(false); // сборка для игроков: ни счётчика, ни клавиш F3 / F4 / F5
      return;
    }
    this.meter = new FpsMeter();
    this.meter.name = 'FpsMeter';
    this.add_child(this.meter);
  }

  _attach_focus() {
    if (this._dom || typeof window === 'undefined') return;
    this._dom = true;
    const out = () => this._notification_focus(false), back = () => this._notification_focus(true);
    window.addEventListener('blur', out);
    window.addEventListener('pagehide', out);
    window.addEventListener('focus', back);
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => (document.hidden ? out() : back()));
  }

  // NOTIFICATION_APPLICATION_FOCUS_OUT/PAUSED (false) и FOCUS_IN/RESUMED (true).
  _notification_focus(on) {
    if (!on) { this._focused = false; return; }
    if (!this._focused && this.governor) this.governor.reset(); // после фона — разогрев заново
    this._focused = true;
  }

  _input(event) {
    if (!this.dev_tools) return;
    if (Desktop.key_pressed(event, KEY_F3)) {
      this.toggle_meter();
      SceneTree.root.set_input_as_handled();
    } else if (Desktop.key_pressed(event, KEY_F4) && this.meter && this.meter.visible) {
      this.cycle_level();
      this.meter.refresh();
      SceneTree.root.set_input_as_handled();
    } else if (Desktop.key_pressed(event, KEY_F5) && this.meter && this.meter.visible) {
      this.toggle_effects();
      this.meter.refresh();
      SceneTree.root.set_input_as_handled();
    }
  }

  toggle_meter() { if (this.dev_tools && this.meter) this.meter.set_shown(!this.meter.visible); }
  toggle_effects() { this._cfg.set_effects_off(!this._cfg.effects_off()); }
  cycle_level() { this.set_auto(false); this.set_level((this.level + 2) % 3); }

  // Доля частиц и конфетти на текущем уровне.
  particles() {
    if (this.level === LOW) return this._cfg ? this._cfg.quality_particles_low : JUICE.quality_particles_low;
    if (this.level === MID) return this._cfg ? this._cfg.quality_particles_mid : JUICE.quality_particles_mid;
    return 1.0;
  }
  level_name(lv = -1) { return NAMES[clampi(lv < 0 ? this.level : lv, LOW, HIGH)]; }

  set_level(value, by_auto = false) {
    const v = clampi(value, LOW, HIGH);
    if (!by_auto && this.governor) { this.governor.level = v; this.governor.reset(); }
    if (v === this.level) return;
    const was = this.level;
    this.level = v;
    GameState.set_quality_level(v);
    this._apply_resolution();
    console.log(`Качество: ${this.level_name(was)} → ${this.level_name(v)} (${Math.round(this.governor ? this.governor.last_fps : 0)} к/с)`);
    this.changed.emit(v);
  }

  set_auto(on) {
    this.auto = on;
    if (on && this.governor) { this.governor.level = this.level; this.governor.reset(); }
  }

  // Низкое (quality_low_res): весь 2D — в базовом разрешении проекта, иначе — как в настройках проекта.
  _apply_resolution() {
    const root = SceneTree.root;
    if (!root) return;
    const cfg = this._cfg || JUICE;
    const mode = this.level === LOW && cfg.quality_low_res ? CONTENT_SCALE_MODE_VIEWPORT : this._canvas_mode;
    if (root.content_scale_mode !== mode) root.content_scale_mode = mode;
  }

  _process(delta) {
    this._track_scene();
    if (!this.auto || !this.governor) return;
    if (!this._focused || Transition.is_busy()) { this.governor.skip(); return; }
    const lv = this.governor.push(delta);
    if (lv >= 0) this.set_level(lv, true);
  }

  _track_scene() {
    const sc = SceneTree.current_scene;
    const id = sc ? sc.get_instance_id() : 0;
    if (id !== this._scene_id) {
      this._scene_id = id;
      if (this.governor) this.governor.reset();
    }
  }
}
// Автозагрузка: один узел на игру (main.js кладёт его в корень после Transition).
export const Quality = new QualityNode();
_set_quality(Quality);
