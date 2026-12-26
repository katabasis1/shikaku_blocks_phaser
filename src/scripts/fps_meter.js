// Порт scripts/fps_meter.gd (FpsMeter, 14.7d): счётчик кадров для проверки на телефоне — только в отладочной
// сборке (Quality.dev_tools). Слой 101 (выше шторки). «60 к/с · качество: высокое · частиц 34»; касание — уровень
// по кругу (Quality.cycle_level). Текст только по-русски, без перевода.
import { CanvasLayer, SceneTree } from '../gd/node.js';
import { Label, MOUSE_FILTER_STOP } from '../gd/control.js';
import { StyleBoxFlat } from '../gd/resources.js';
import { InputEventMouseButton, MOUSE_BUTTON_LEFT } from '../gd/input.js';
import { Vector2 } from '../gd/math.js';
import { Color } from '../core/color.js';
import { Tree } from '../core/tree.js';
import { JUICE } from './juice_config.js';

const LAYER = 101, UPDATE = 0.25, FONT_SIZE = 20;
const MARGIN = new Vector2(6.0, 6.0);
const BG = new Color(0.0, 0.0, 0.0, 0.55), FG = new Color(1.0, 1.0, 1.0);
// Quality импортирует FpsMeter — обратная ссылка ставится лениво (без цикла импортов при загрузке).
let Q = null;
export function _set_quality(q) { Q = q; }

export class FpsMeter extends CanvasLayer {
  static _gd_class = 'CanvasLayer';
  static LAYER = LAYER;
  constructor() {
    super();
    this.layer = LAYER;
    this.visible = false;
    this._t = 0.0;
    const label = new Label();
    this.label = label;
    label.name = 'Text';
    label.auto_translate_mode = 2; // AUTO_TRANSLATE_MODE_DISABLED
    label.mouse_filter = MOUSE_FILTER_STOP;
    label.position = MARGIN.clone();
    label.add_theme_font_size_override('font_size', FONT_SIZE);
    label.add_theme_color_override('font_color', FG);
    label.add_theme_constant_override('outline_size', 0);
    const sb = new StyleBoxFlat();
    sb.bg_color = BG;
    sb.set_corner_radius_all(8);
    sb.content_margin_left = 10.0; sb.content_margin_right = 10.0;
    sb.content_margin_top = 4.0; sb.content_margin_bottom = 4.0;
    label.add_theme_stylebox_override('normal', sb);
    this.add_child(label);
    label.gui_input.connect((e) => this._on_label_input(e), this);
  }
  set_shown(on) { this.visible = on; if (on) this.refresh(); }
  meter_text() { return this.label.text; }
  refresh() {
    this._t = 0.0;
    const manual = Q && Q.auto ? '' : ' (вручную)';
    const off = JUICE.effects_off() ? ' · эффекты: выкл.' : '';
    this.label.text = `${Math.round(Tree.fps)} к/с · качество: ${Q ? Q.level_name() : '?'}${manual} · частиц ${FpsMeter.live_particles()}${off}${FpsMeter.buffer_text()}`;
    this.label.reset_size();
  }
  // Буфер холста и его плотность (проверка потолка pixelRatio в public/index.html): « · 750×1270 ×2/3».
  static buffer_text() {
    const c = typeof document !== 'undefined' ? document.getElementById('canvas') : null;
    if (!c || !c.getBoundingClientRect) return '';
    const r = c.getBoundingClientRect();
    const k = r.width > 0 ? Math.round(c.width / r.width * 100) / 100 : 0;
    const real = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    return ` · ${c.width}×${c.height} ×${k}/${Math.round(real * 100) / 100}`;
  }
  // Частицы в воздухе: вспышки всех узлов Juice (группа juice) и кусочки конфетти (группа confetti).
  static live_particles() {
    let n = 0;
    for (const j of SceneTree.get_nodes_in_group('juice')) if (typeof j.live_particles === 'function') n += j.live_particles();
    for (const c of SceneTree.get_nodes_in_group('confetti')) if (c.parts) n += c.parts.length;
    return n;
  }
  _process(delta) {
    if (!this.visible) return;
    this._t += delta;
    if (this._t >= UPDATE) this.refresh();
  }
  _on_label_input(event) {
    if (!(event instanceof InputEventMouseButton) || !event.pressed || event.button_index !== MOUSE_BUTTON_LEFT) return;
    this.label.accept_event();
    if (Q) Q.cycle_level();
    this.refresh();
  }
}
