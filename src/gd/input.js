// Ввод «как Godot 4» (Viewport::push_input): события браузера -> InputEvent* -> _input (обратный порядок дерева) ->
// GUI (_gui_input_event: захват мыши/касаний, _gui_call_input с всплытием по mouse_filter, наведение
// mouse_entered/exited по цепочке предков) -> _shortcut_input -> _unhandled_key_input -> _unhandled_input.
// Касание как в Input::_parse_input_event_impl с emulate_mouse_from_touch = true: сначала эмулированная мышь
// (device = DEVICE_ID_EMULATION, только первый палец), затем само InputEventScreenTouch/Drag.
// Источник событий — DOM холста (pointer/touch/wheel/key); Phaser Input для этого не нужен (меньше кода и
// без расхождений с порядком Godot).
import { Vector2, Transform2D } from './math.js';
import { Node, CanvasItem, CanvasLayer, SceneTree } from './node.js';
import { Control, BaseButton, ScrollContainer, MOUSE_FILTER_STOP, MOUSE_FILTER_IGNORE } from './control.js';

export const MOUSE_BUTTON_NONE = 0, MOUSE_BUTTON_LEFT = 1, MOUSE_BUTTON_RIGHT = 2, MOUSE_BUTTON_MIDDLE = 3,
  MOUSE_BUTTON_WHEEL_UP = 4, MOUSE_BUTTON_WHEEL_DOWN = 5, MOUSE_BUTTON_WHEEL_LEFT = 6, MOUSE_BUTTON_WHEEL_RIGHT = 7;
export const MOUSE_BUTTON_MASK_LEFT = 1, MOUSE_BUTTON_MASK_RIGHT = 2, MOUSE_BUTTON_MASK_MIDDLE = 4;
const mask_of = (b) => (b >= 1 ? 1 << (b - 1) : 0);

// Коды клавиш Godot 4 (core/os/keyboard.h): спецклавиши = (1 << 22) | n, печатные = Unicode верхнего регистра.
const SP = 1 << 22;
export const KEY_NONE = 0, KEY_SPECIAL = SP, KEY_ESCAPE = SP | 1, KEY_TAB = SP | 2, KEY_BACKTAB = SP | 3, KEY_BACKSPACE = SP | 4,
  KEY_ENTER = SP | 5, KEY_KP_ENTER = SP | 6, KEY_INSERT = SP | 7, KEY_DELETE = SP | 8, KEY_PAUSE = SP | 9, KEY_PRINT = SP | 10,
  KEY_HOME = SP | 13, KEY_END = SP | 14, KEY_LEFT = SP | 15, KEY_UP = SP | 16, KEY_RIGHT = SP | 17, KEY_DOWN = SP | 18,
  KEY_PAGEUP = SP | 19, KEY_PAGEDOWN = SP | 20, KEY_SHIFT = SP | 21, KEY_CTRL = SP | 22, KEY_META = SP | 23, KEY_ALT = SP | 24,
  KEY_CAPSLOCK = SP | 25, KEY_NUMLOCK = SP | 26, KEY_SCROLLLOCK = SP | 27, KEY_F1 = SP | 28,
  KEY_SPACE = 32, KEY_0 = 48, KEY_9 = 57, KEY_A = 65, KEY_H = 72, KEY_R = 82, KEY_Z = 90;
export const KEY_F2 = KEY_F1 + 1, KEY_F3 = KEY_F1 + 2, KEY_F4 = KEY_F1 + 3, KEY_F5 = KEY_F1 + 4, KEY_F6 = KEY_F1 + 5,
  KEY_F7 = KEY_F1 + 6, KEY_F8 = KEY_F1 + 7, KEY_F9 = KEY_F1 + 8, KEY_F10 = KEY_F1 + 9, KEY_F11 = KEY_F1 + 10, KEY_F12 = KEY_F1 + 11;
const DOM_SPECIAL = {
  Escape: KEY_ESCAPE, Tab: KEY_TAB, Backspace: KEY_BACKSPACE, Enter: KEY_ENTER, NumpadEnter: KEY_KP_ENTER, Insert: KEY_INSERT,
  Delete: KEY_DELETE, Pause: KEY_PAUSE, PrintScreen: KEY_PRINT, Home: KEY_HOME, End: KEY_END, ArrowLeft: KEY_LEFT, ArrowUp: KEY_UP,
  ArrowRight: KEY_RIGHT, ArrowDown: KEY_DOWN, PageUp: KEY_PAGEUP, PageDown: KEY_PAGEDOWN, ShiftLeft: KEY_SHIFT, ShiftRight: KEY_SHIFT,
  ControlLeft: KEY_CTRL, ControlRight: KEY_CTRL, MetaLeft: KEY_META, MetaRight: KEY_META, AltLeft: KEY_ALT, AltRight: KEY_ALT,
  CapsLock: KEY_CAPSLOCK, NumLock: KEY_NUMLOCK, ScrollLock: KEY_SCROLLLOCK, Space: KEY_SPACE,
  Shift: KEY_SHIFT, Control: KEY_CTRL, Meta: KEY_META, Alt: KEY_ALT, ' ': KEY_SPACE,
};
for (let i = 1; i <= 12; i++) DOM_SPECIAL['F' + i] = KEY_F1 + i - 1;
// KeyboardEvent.code -> physical_keycode (место клавиши в раскладке US, как у Godot web).
export function physical_from_code(code) {
  if (!code) return KEY_NONE;
  if (DOM_SPECIAL[code]) return DOM_SPECIAL[code];
  let m = /^Key([A-Z])$/.exec(code); if (m) return m[1].charCodeAt(0);
  m = /^(?:Digit|Numpad)([0-9])$/.exec(code); if (m) return 48 + +m[1];
  const P = { Minus: 45, Equal: 61, BracketLeft: 91, BracketRight: 93, Backslash: 92, Semicolon: 59, Quote: 39, Backquote: 96, Comma: 44, Period: 46, Slash: 47 };
  return P[code] || KEY_NONE;
}
// KeyboardEvent.key -> keycode (символ в текущей раскладке, верхний регистр).
export function keycode_from_key(key) {
  if (!key) return KEY_NONE;
  if (DOM_SPECIAL[key]) return DOM_SPECIAL[key];
  if ([...key].length === 1) return key.toUpperCase().codePointAt(0);
  return KEY_NONE;
}

export const DEVICE_ID_EMULATION = -1, DEVICE_ID_INTERNAL = -2;

// Действия InputMap по умолчанию (используются ui_cancel, ui_accept).
const ACTIONS = {
  ui_cancel: (e) => e instanceof InputEventKey && e.keycode === KEY_ESCAPE,
  ui_accept: (e) => e instanceof InputEventKey && (e.keycode === KEY_ENTER || e.keycode === KEY_KP_ENTER || e.keycode === KEY_SPACE),
  ui_left: (e) => e instanceof InputEventKey && e.keycode === KEY_LEFT,
  ui_right: (e) => e instanceof InputEventKey && e.keycode === KEY_RIGHT,
  ui_up: (e) => e instanceof InputEventKey && e.keycode === KEY_UP,
  ui_down: (e) => e instanceof InputEventKey && e.keycode === KEY_DOWN,
};

// ------------------------------------------------------------------------------------------------ события
export class InputEvent {
  constructor() { this.device = 0; }
  is_pressed() { return false; }
  is_released() { return !this.is_pressed(); }
  is_echo() { return false; }
  is_action(a) { const f = ACTIONS[a]; return !!f && f(this); }
  is_action_pressed(a, allow_echo = false) { return this.is_action(a) && this.is_pressed() && (allow_echo || !this.is_echo()); }
  is_action_released(a) { return this.is_action(a) && !this.is_pressed(); }
  is_canceled() { return !!this.canceled; }
  copy() { const o = Object.create(Object.getPrototypeOf(this)); Object.assign(o, this); for (const k of Object.keys(o)) if (o[k] instanceof Vector2) o[k] = o[k].clone(); return o; }
  // Как InputEvent::xformed_by: позиции — через xf, смещения — через базис.
  xformed_by(xf, local_ofs = null) {
    const o = this.copy();
    const ofs = local_ofs || new Vector2();
    if (o.position) o.position = xf.xform(o.position.add(ofs));
    if (o.relative) o.relative = xf.basis_xform(o.relative);
    if (o.velocity) o.velocity = xf.basis_xform(o.velocity);
    return o;
  }
  as_text() { return this.constructor.name; }
}
export class InputEventWithModifiers extends InputEvent {
  constructor() { super(); this.shift_pressed = false; this.ctrl_pressed = false; this.alt_pressed = false; this.meta_pressed = false; }
}
export class InputEventMouse extends InputEventWithModifiers {
  constructor() { super(); this.position = new Vector2(); this.global_position = new Vector2(); this.button_mask = 0; }
}
export class InputEventMouseButton extends InputEventMouse {
  constructor() { super(); this.button_index = 0; this.pressed = false; this.double_click = false; this.factor = 1; this.canceled = false; }
  is_pressed() { return this.pressed; }
  as_text() { return `InputEventMouseButton(button_index=${this.button_index}, pressed=${this.pressed}, position=${this.position})`; }
}
export class InputEventMouseMotion extends InputEventMouse {
  constructor() { super(); this.relative = new Vector2(); this.screen_relative = new Vector2(); this.velocity = new Vector2(); this.screen_velocity = new Vector2(); this.pressure = 0; this.pen_inverted = false; }
}
export class InputEventScreenTouch extends InputEvent {
  constructor() { super(); this.index = 0; this.position = new Vector2(); this.pressed = false; this.canceled = false; this.double_tap = false; }
  is_pressed() { return this.pressed; }
}
export class InputEventScreenDrag extends InputEvent {
  constructor() { super(); this.index = 0; this.position = new Vector2(); this.relative = new Vector2(); this.screen_relative = new Vector2(); this.velocity = new Vector2(); this.screen_velocity = new Vector2(); this.pressure = 0; }
}
export class InputEventKey extends InputEventWithModifiers {
  constructor() { super(); this.pressed = false; this.echo = false; this.keycode = 0; this.physical_keycode = 0; this.key_label = 0; this.unicode = 0; }
  is_pressed() { return this.pressed; }
  is_echo() { return this.echo; }
  get_keycode_with_modifiers() { return this.keycode; }
}
export class InputEventJoypadButton extends InputEvent {
  constructor() { super(); this.button_index = 0; this.pressed = false; }
  is_pressed() { return this.pressed; }
}

// ------------------------------------------------------------------------------------- Input (синглтон)
// Скорость указателя — как VelocityTrack Godot (сглаживание за окно 0,1 с).
class VelocityTrack {
  constructor() { this.reset(); }
  reset() { this.vel = new Vector2(); this.accum = new Vector2(); this.t = 0; this.last = 0; }
  update(rel, now) {
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
    this.last = now;
    this.accum = this.accum.add(rel); this.t += dt;
    if (this.t > 0.1 || (this.t > 0 && this.vel.x === 0 && this.vel.y === 0)) { this.vel = this.accum.div(this.t); this.accum = new Vector2(); this.t = 0; }
  }
}
export const Input = {
  emulate_mouse_from_touch: true,
  _buttons: 0, // маска кнопок мыши
  _keys: new Set(), _phys: new Set(),
  _touch: new Map(), // index -> позиция
  _mouse_from_touch: -1,
  _vel: new VelocityTrack(),
  is_mouse_button_pressed(b) { return (this._buttons & mask_of(b)) !== 0; },
  get_mouse_button_mask() { return this._buttons; },
  is_key_pressed(k) { return this._keys.has(k); },
  is_physical_key_pressed(k) { return this._phys.has(k); },
  is_action_pressed(a) { if (a === 'ui_cancel') return this._keys.has(KEY_ESCAPE); if (a === 'ui_accept') return this._keys.has(KEY_ENTER) || this._keys.has(KEY_SPACE); return false; },
  get_last_mouse_velocity() { return this._vel.vel.clone(); },
  get_last_mouse_screen_velocity() { return this._vel.vel.clone(); },
  vibrate_handheld(ms = 500, amplitude = -1) {
    try { if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(ms); } catch (_e) { /* iOS/запрещено политикой */ }
    void amplitude;
  },
  set_default_cursor_shape() {},
  set_mouse_mode() {},
  get_mouse_mode() { return 0; },
  action_press() {}, action_release() {},
  parse_input_event(ev) { Viewport.push_input(ev); },
  _release_all() { this._buttons = 0; this._keys.clear(); this._phys.clear(); this._touch.clear(); this._mouse_from_touch = -1; },
};

export const DisplayServer = {
  _touch: null,
  is_touchscreen_available() {
    if (this._touch === null) this._touch = typeof window !== 'undefined' && ('ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0);
    return this._touch;
  },
  screen_get_dpi() { return 96 * (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1); },
  screen_get_scale() { return typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1; },
  window_get_size() { return SceneTree.root ? SceneTree.root.size.clone() : new Vector2(720, 1280); },
  virtual_keyboard_show() {}, virtual_keyboard_hide() {},
  clipboard_set(t) { try { navigator.clipboard && navigator.clipboard.writeText(String(t)); } catch (_e) { /* нет доступа */ } },
  clipboard_get() { return ''; },
  cursor_set_shape(shape) { Viewport._set_cursor(shape); },
};

// ----------------------------------------------------------------------------------------- Viewport (GUI)
const CURSOR_CSS = ['default', 'text', 'pointer', 'crosshair', 'wait', 'progress', 'grab', 'grabbing', 'not-allowed', 'ns-resize',
  'ew-resize', 'nesw-resize', 'nwse-resize', 'move', 'col-resize', 'row-resize', 'help'];
// Слой холста, в котором лежит узел (null — основной холст), и его преобразование.
function canvas_of(n) { for (let p = n._parent; p; p = p._parent) if (p instanceof CanvasLayer) return p; return null; }
function canvas_xf(n) { const L = canvas_of(n); return L ? L.get_layer_transform() : new Transform2D(); }
function layer_visible(n) { for (let p = n._parent; p; p = p._parent) if (p instanceof CanvasLayer && !p._visible) return false; return true; }
// get_parent_item(): родитель-CanvasItem (null у top_level или если родитель — не CanvasItem).
function parent_item(ci) { if (ci.top_level) return null; const p = ci._parent; return p instanceof CanvasItem ? p : null; }
// Полное преобразование из координат узла в координаты окна (get_global_transform_with_canvas).
export function xf_with_canvas(ci) { return canvas_xf(ci).mul(ci.get_global_transform()); }

export const Viewport = {
  canvas: null,       // DOM-элемент для курсора
  mouse_focus: null, mouse_focus_mask: 0,
  touch_focus: new Map(),
  mouse_over: null, mouse_over_hierarchy: [],
  _last_mouse: new Vector2(-1e6, -1e6),
  _cursor: -1,
  _handled: false,
  // ----- корни GUI: Control без родителя-CanvasItem (или top_level), упорядочены как gui.roots в Godot:
  // по слою холста, затем в порядке дерева. Поиск — с конца (верхний первым).
  _roots() {
    const out = [];
    let ord = 0;
    // Внутри CanvasItem корнями бывают только top_level Control и Control под обычным Node.
    const walk_inner = (n, layer) => {
      for (const c of n._all_children()) {
        if (c instanceof CanvasLayer) { if (c._visible) walk_inner(c, c.layer); continue; }
        if (c instanceof Control && !parent_item(c)) out.push({ c, layer, o: ord++ });
        walk_inner(c, layer);
      }
    };
    const root = SceneTree.root;
    if (!root) return out;
    walk_inner(root, 0);
    out.sort((a, b) => a.layer - b.layer || a.o - b.o);
    return out.map((r) => r.c);
  },
  // Viewport::_gui_find_control_at_pos
  _find_at(ci, gpos, xf) {
    if (!ci._visible) return null;
    const m = xf.mul(ci.get_transform());
    const det = m.a * m.d - m.b * m.c;
    if (!Number.isFinite(det)) return null;
    const c = ci instanceof Control ? ci : null;
    if (!c || !c.clip_contents || c._has_point_any(m.affine_inverse().xform(gpos))) {
      const ch = ci._all_children();
      for (let i = ch.length - 1; i >= 0; i--) {
        const k = ch[i];
        if (!(k instanceof CanvasItem) || k.top_level) continue;
        const r = this._find_at(k, gpos, m);
        if (r) return r;
      }
    }
    if (!c || c.mouse_filter === MOUSE_FILTER_IGNORE) return null;
    if (!c._has_point_any(m.affine_inverse().xform(gpos))) return null;
    return c;
  },
  gui_find_control(gpos) {
    const roots = this._roots();
    for (let i = roots.length - 1; i >= 0; i--) {
      const r = roots[i];
      if (!r._visible || !layer_visible(r)) continue;
      const base = canvas_xf(r);
      // У корня родитель — не CanvasItem: его собственное преобразование = глобальное.
      const xf = r.top_level && r._parent instanceof CanvasItem ? base.mul(r._parent.get_global_transform()) : base;
      const found = this._find_at(r, gpos, xf);
      if (found) return found;
    }
    return null;
  },
  // Control::_call_gui_input: сигнал gui_input -> _gui_input скрипта -> встроенная обработка класса.
  _call_gui_input(c, ev) {
    const root = SceneTree.root;
    if (ev.device !== DEVICE_ID_INTERNAL && c._s_gui_input) c._s_gui_input.emit(ev);
    if (!c._inside || root._handled) return;
    if (c._gui_input) c._gui_input(ev);
    if (!c._inside || root._handled) return;
    builtin_gui_input(c, ev);
  },
  // Viewport::_gui_call_input: вверх по предкам; Control с STOP останавливает события указателя (колесо — только
  // принятое). Возвращает stopped.
  _gui_call_input(control, ev) {
    const root = SceneTree.root;
    const is_pointer = ev instanceof InputEventMouse || ev instanceof InputEventScreenDrag || ev instanceof InputEventScreenTouch;
    const is_scroll = ev instanceof InputEventMouseButton && ev.button_index >= MOUSE_BUTTON_WHEEL_UP && ev.button_index <= MOUSE_BUTTON_WHEEL_RIGHT;
    let ci = control;
    let stopped = false;
    while (ci) {
      if (ci instanceof Control) {
        if (ci.mouse_filter !== MOUSE_FILTER_IGNORE) this._call_gui_input(ci, ev);
        if (root._handled) { stopped = true; break; }
        if (!ci._inside || ci.top_level) break;
        if (is_pointer && ci.mouse_filter === MOUSE_FILTER_STOP) {
          if (!is_scroll || !ci.mouse_force_pass_scroll_events) { stopped = true; break; }
        }
      }
      if (ci.top_level) break;
      ev = ev.xformed_by(ci.get_transform());
      ci = parent_item(ci);
    }
    return stopped;
  },
  _focus_ok(c) { return c && !c._freed && c._inside && c.is_visible_in_tree() && layer_visible(c); },
  // Viewport::_drop_mouse_focus — отпускание для кнопок, если узел скрыли с зажатой кнопкой.
  _drop_mouse_focus() {
    const c = this.mouse_focus, mask = this.mouse_focus_mask;
    this.mouse_focus = null; this.mouse_focus_mask = 0;
    if (!c || c._freed || !c._inside) return;
    for (let i = 0; i < 3; i++) {
      if (!(mask & (1 << i))) continue;
      const mb = new InputEventMouseButton();
      const lp = c.get_local_mouse_position ? xf_with_canvas(c).affine_inverse().xform(this._last_mouse) : new Vector2();
      mb.position = lp; mb.global_position = lp.clone(); mb.button_index = i + 1; mb.pressed = false; mb.device = DEVICE_ID_INTERNAL;
      this._call_gui_input(c, mb);
    }
  },
  _check_focus() {
    if (this.mouse_focus && !this._focus_ok(this.mouse_focus)) {
      if (this.mouse_focus._freed || !this.mouse_focus._inside) { this.mouse_focus = null; this.mouse_focus_mask = 0; } else this._drop_mouse_focus();
    }
    for (const [i, c] of this.touch_focus) if (!c || c._freed || !c._inside) this.touch_focus.delete(i);
  },
  // Viewport::_update_mouse_over: mouse_entered/exited по цепочке (до первого STOP), пока не держат кнопку.
  _update_mouse_over(gpos) {
    if (this.mouse_focus_mask) return;
    const over = gpos ? this.gui_find_control(gpos) : null;
    const chain = [];
    for (let a = over; a;) {
      if (a instanceof Control) {
        if (a.mouse_filter !== MOUSE_FILTER_IGNORE) chain.push(a);
        if (a.mouse_filter === MOUSE_FILTER_STOP) break;
      }
      if (a.top_level) break;
      a = parent_item(a);
    }
    const old = this.mouse_over_hierarchy;
    // выход — от самого глубокого из ушедших; вход — от верхнего предка вниз (как Godot)
    for (const c of old) if (!chain.includes(c) && !c._freed && c._hovered) c._mouse_exit();
    for (let i = chain.length - 1; i >= 0; i--) { const c = chain[i]; if (!old.includes(c)) c._mouse_enter(); }
    this.mouse_over = over; this.mouse_over_hierarchy = chain;
    this._set_cursor(over ? over.mouse_default_cursor_shape : 0);
  },
  _drop_mouse_over() {
    for (const c of this.mouse_over_hierarchy) if (!c._freed && c._hovered) c._mouse_exit();
    this.mouse_over = null; this.mouse_over_hierarchy = [];
    this._set_cursor(0);
  },
  _set_cursor(shape) {
    if (shape === this._cursor || !this.canvas) return;
    this._cursor = shape;
    this.canvas.style.cursor = CURSOR_CSS[shape] || 'default';
  },
  _local(c, gpos) { return xf_with_canvas(c).affine_inverse().xform(gpos); },
  // Viewport::_gui_input_event
  _gui_input_event(ev) {
    this._check_focus();
    if (ev instanceof InputEventMouseButton) {
      const gpos = ev.position.clone();
      this._last_mouse = gpos.clone();
      if (ev.pressed) {
        if (!this.mouse_focus_mask) {
          this.mouse_focus = this.gui_find_control(gpos);
          if (!this.mouse_focus) return;
          this.mouse_focus_mask = mask_of(ev.button_index);
        } else this.mouse_focus_mask |= mask_of(ev.button_index);
        if (!this.mouse_focus) return;
        const mb = ev.copy();
        mb.global_position = gpos; mb.position = this._local(this.mouse_focus, gpos);
        const f = this.mouse_focus;
        const stopped = f.can_process() && this._gui_call_input(f, mb);
        if (stopped) SceneTree.root.set_input_as_handled();
      } else {
        this.mouse_focus_mask &= ~mask_of(ev.button_index);
        const f = this.mouse_focus;
        if (!f) return;
        if (!this.mouse_focus_mask) this.mouse_focus = null;
        const mb = ev.copy();
        mb.global_position = gpos; mb.position = this._local(f, gpos);
        const stopped = f.can_process() && this._gui_call_input(f, mb);
        if (stopped) SceneTree.root.set_input_as_handled();
        if (!this.mouse_focus_mask) this._update_mouse_over(ev.device === DEVICE_ID_EMULATION ? null : gpos);
      }
      return;
    }
    if (ev instanceof InputEventMouseMotion) {
      const gpos = ev.position.clone();
      this._last_mouse = gpos.clone();
      if (ev.device !== DEVICE_ID_EMULATION || this.mouse_focus) this._update_mouse_over(gpos);
      const over = this.mouse_focus || this.gui_find_control(gpos);
      if (!over || !over.can_process()) return;
      const mm = ev.copy();
      mm.global_position = gpos; mm.position = this._local(over, gpos);
      const inv = xf_with_canvas(over).affine_inverse();
      mm.relative = inv.basis_xform(ev.relative); mm.velocity = inv.basis_xform(ev.velocity);
      const stopped = this._gui_call_input(over, mm);
      if (stopped) SceneTree.root.set_input_as_handled();
      if (this.mouse_focus) this._set_cursor(this.mouse_focus.mouse_default_cursor_shape);
      return;
    }
    if (ev instanceof InputEventScreenTouch) {
      const gpos = ev.position.clone();
      if (ev.pressed) {
        const over = this.gui_find_control(gpos);
        if (!over) return;
        this.touch_focus.set(ev.index, over);
        if (over.can_process()) {
          const t = ev.copy(); t.position = this._local(over, gpos);
          if (this._gui_call_input(over, t)) SceneTree.root.set_input_as_handled();
        }
      } else {
        const over = this.touch_focus.get(ev.index);
        if (over && !over._freed && over._inside && over.can_process()) {
          const t = ev.copy(); t.position = this._local(over, gpos);
          if (this._gui_call_input(over, t)) SceneTree.root.set_input_as_handled();
        }
        this.touch_focus.delete(ev.index);
      }
      return;
    }
    if (ev instanceof InputEventScreenDrag) {
      const over = this.touch_focus.get(ev.index);
      if (!over || over._freed || !over._inside || !over.can_process()) return;
      const d = ev.copy(); d.position = this._local(over, ev.position);
      const inv = xf_with_canvas(over).affine_inverse();
      d.relative = inv.basis_xform(ev.relative); d.velocity = inv.basis_xform(ev.velocity);
      if (this._gui_call_input(over, d)) SceneTree.root.set_input_as_handled();
    }
    // Клавиши: фокуса клавиатуры в игре нет (focus_mode кнопок не используется) — сразу в unhandled.
  },
  // Обход узлов в обратном порядке дерева (как _call_input_pause для групп _vp_input / _vp_unhandled_input).
  _reverse_nodes(method) {
    const out = [];
    const walk = (n) => { if (typeof n[method] === 'function') out.push(n); for (const c of n._all_children()) walk(c); };
    if (SceneTree.root) walk(SceneTree.root);
    return out.reverse();
  },
  _call_nodes(method, ev, flag) {
    const root = SceneTree.root;
    for (const n of this._reverse_nodes(method)) {
      if (root._handled) return;
      if (n._freed || !n._inside || !n[flag] || !n.can_process()) continue;
      n[method](ev);
    }
  },
  // Viewport::push_input
  push_input(ev) {
    const root = SceneTree.root;
    if (!root) return;
    root._handled = false;
    if (ev instanceof InputEventMouse) root._mouse = ev.position.clone();
    else if ((ev instanceof InputEventScreenTouch || ev instanceof InputEventScreenDrag) && ev.index === 0 && !Input.emulate_mouse_from_touch) root._mouse = ev.position.clone();
    this._call_nodes('_input', ev, '_proc_in');
    if (!root._handled) this._gui_input_event(ev);
    if (!root._handled) this._call_nodes('_shortcut_input', ev, '_proc_unh');
    if (!root._handled && ev instanceof InputEventKey) this._call_nodes('_unhandled_key_input', ev, '_proc_unh');
    if (!root._handled) this._call_nodes('_unhandled_input', ev, '_proc_unh');
  },
};

// ---------------------------------------------------------------- встроенная обработка классов (C++ gui_input)
function builtin_gui_input(c, ev) {
  if (c instanceof BaseButton) button_gui_input(c, ev);
  else if (c instanceof ScrollContainer) scroll_gui_input(c, ev);
}
// BaseButton::gui_input (кнопка мыши по button_mask; движение — pressing_inside).
function button_gui_input(b, ev) {
  if (b._disabled) return;
  if (ev instanceof InputEventMouseButton) {
    if (!(b.button_mask & mask_of(ev.button_index))) return;
    const inside = b._has_point_any(ev.position);
    if (ev.pressed) { b._btn_input(true, inside); }
    else {
      if (!b._press_attempt) return;
      b._btn_input(false, b._pressing_inside);
    }
    // Godot: событие кнопки мыши кнопка принимает (accept_event в on_action_event не зовётся, но STOP остановит).
    return;
  }
  if (ev instanceof InputEventMouseMotion) {
    if (b._press_attempt) b._btn_motion(b._has_point_any(ev.position));
  }
}
// ScrollContainer::gui_input + NOTIFICATION_INTERNAL_PHYSICS_PROCESS (протаскивание на сенсорном экране, инерция).
function scroll_gui_input(s, ev) {
  const sv = s._sv, sh = s._sh;
  const h_on = s.horizontal_scroll_mode !== 0, v_on = s.vertical_scroll_mode !== 0;
  if (ev instanceof InputEventMouseButton) {
    if (ev.pressed) {
      let mod = false;
      const v_hidden = !s._vbar.visible && s.vertical_scroll_mode !== 3;
      const pv = s._size.y / 8 * ev.factor, ph = s._size.x / 8 * ev.factor;
      if (ev.button_index === MOUSE_BUTTON_WHEEL_UP) {
        if ((h_on && ev.shift_pressed) || (v_hidden && h_on && !v_on)) { s.scroll_horizontal = s._sh - ph; mod = true; } else if (v_on) { s.scroll_vertical = s._sv - pv; mod = true; }
      }
      if (ev.button_index === MOUSE_BUTTON_WHEEL_DOWN) {
        if ((h_on && ev.shift_pressed) || (v_hidden && h_on && !v_on)) { s.scroll_horizontal = s._sh + ph; mod = true; } else if (v_on) { s.scroll_vertical = s._sv + pv; mod = true; }
      }
      if (ev.button_index === MOUSE_BUTTON_WHEEL_LEFT && h_on) { s.scroll_horizontal = s._sh - ph; mod = true; }
      if (ev.button_index === MOUSE_BUTTON_WHEEL_RIGHT && h_on) { s.scroll_horizontal = s._sh + ph; mod = true; }
      if (mod && (s._sv !== sv || s._sh !== sh)) { s.accept_event(); return; }
    }
    if (!DisplayServer.is_touchscreen_available()) return;
    if (ev.button_index !== MOUSE_BUTTON_LEFT) return;
    const d = s._touch || (s._touch = { touching: false, deaccel: false, speed: new Vector2(), accum: new Vector2(), last_accum: new Vector2(), from: new Vector2(), beyond: false, since: 0 });
    if (ev.pressed) {
      d.speed = new Vector2(); d.accum = new Vector2(); d.last_accum = new Vector2(); d.from = new Vector2(s._sh, s._sv);
      d.touching = true; d.deaccel = false; d.beyond = false; d.since = 0;
    } else if (d.touching) {
      if (d.speed.x === 0 && d.speed.y === 0) { d.deaccel = false; d.touching = false; } else d.deaccel = true;
    }
    return;
  }
  if (ev instanceof InputEventMouseMotion) {
    const d = s._touch;
    if (d && d.touching && !d.deaccel) {
      const motion = ev.relative;
      d.accum = d.accum.sub(motion);
      const dz = s.scroll_deadzone;
      if (d.beyond || (h_on && Math.abs(d.accum.x) > dz) || (v_on && Math.abs(d.accum.y) > dz)) {
        if (!d.beyond) {
          s.propagate_notification(47); // NOTIFICATION_SCROLL_BEGIN
          s._s_scroll_started && s._s_scroll_started.emit();
          d.beyond = true;
          d.accum = motion.neg(); // без скачка на величину зоны
        }
        const diff = d.from.add(d.accum);
        if (h_on) s.scroll_horizontal = diff.x; else d.accum.x = 0;
        if (v_on) s.scroll_vertical = diff.y; else d.accum.y = 0;
        d.since = 0;
      }
    }
    if (s._sv !== sv || s._sh !== sh) s.accept_event();
  }
}
// Кадр ScrollContainer (зовёт control.js из _process_internal, если есть s._touch).
export function scroll_physics(s, dt) {
  const d = s._touch;
  if (!d || !d.touching || dt <= 0) return;
  if (d.deaccel) {
    let x = s._sh + d.speed.x * dt, y = s._sv + d.speed.y * dt;
    let off_h = false, off_v = false;
    const mh = s._max_h(), mv = s._max_v();
    if (x < 0) { x = 0; off_h = true; } if (x > mh) { x = mh; off_h = true; }
    if (y < 0) { y = 0; off_v = true; } if (y > mv) { y = mv; off_v = true; }
    if (s.horizontal_scroll_mode !== 0) s.scroll_horizontal = x;
    if (s.vertical_scroll_mode !== 0) s.scroll_vertical = y;
    const sx = d.speed.x < 0 ? -1 : 1, sy = d.speed.y < 0 ? -1 : 1;
    let vx = Math.abs(d.speed.x) - 1000 * dt, vy = Math.abs(d.speed.y) - 1000 * dt;
    if (vx < 0) { vx = 0; off_h = true; }
    if (vy < 0) { vy = 0; off_v = true; }
    d.speed = new Vector2(sx * vx, sy * vy);
    if (off_h && off_v) { d.touching = false; d.deaccel = false; }
  } else {
    if (d.since === 0 || d.since > 0.1) {
      const diff = d.accum.sub(d.last_accum);
      d.last_accum = d.accum.clone();
      d.speed = diff.div(dt);
    }
    d.since += dt;
  }
}

ScrollContainer._physics = scroll_physics;

// --------------------------------------------------------------------------------------- DOM -> InputEvent
// Координаты: CSS-пиксели относительно холста -> единицы игры (Window.zoom — пикселей буфера на единицу).
export function attach_dom(canvas, opts = {}) {
  Viewport.canvas = canvas;
  const dpr = () => (opts.dpr ? opts.dpr() : window.devicePixelRatio || 1);
  const to_game = (cx, cy) => {
    const r = canvas.getBoundingClientRect();
    const z = SceneTree.root ? SceneTree.root.zoom : 1;
    return new Vector2((cx - r.left) * dpr() / z, (cy - r.top) * dpr() / z);
  };
  const mods = (o, e) => { o.shift_pressed = !!e.shiftKey; o.ctrl_pressed = !!e.ctrlKey; o.alt_pressed = !!e.altKey; o.meta_pressed = !!e.metaKey; };
  const push = (ev) => { try { Viewport.push_input(ev); } catch (err) { console.error(err); if (opts.on_error) opts.on_error(err); } };
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  let last_mouse = null;
  let last_click = { t: 0, b: 0, p: new Vector2() };

  const mouse_button = (e, pressed) => {
    const b = e.button === 0 ? MOUSE_BUTTON_LEFT : e.button === 1 ? MOUSE_BUTTON_MIDDLE : e.button === 2 ? MOUSE_BUTTON_RIGHT : 0;
    if (!b) return;
    const p = to_game(e.clientX, e.clientY);
    if (pressed) Input._buttons |= mask_of(b); else Input._buttons &= ~mask_of(b);
    const ev = new InputEventMouseButton();
    mods(ev, e);
    ev.button_index = b; ev.pressed = pressed; ev.position = p; ev.global_position = p.clone(); ev.button_mask = Input._buttons;
    if (pressed) {
      const t = now();
      ev.double_click = t - last_click.t < 400 && last_click.b === b && last_click.p.distance_to(p) < 6;
      last_click = { t: ev.double_click ? 0 : t, b, p };
    }
    last_mouse = p;
    push(ev);
  };
  const mouse_motion = (e) => {
    const p = to_game(e.clientX, e.clientY);
    const rel = last_mouse ? p.sub(last_mouse) : new Vector2();
    last_mouse = p;
    Input._vel.update(rel, now());
    const ev = new InputEventMouseMotion();
    mods(ev, e);
    ev.position = p; ev.global_position = p.clone(); ev.relative = rel; ev.screen_relative = rel.clone();
    ev.velocity = Input._vel.vel.clone(); ev.screen_velocity = ev.velocity.clone(); ev.button_mask = Input._buttons;
    ev.pressure = e.pressure || 0;
    push(ev);
  };

  // Касания — через Pointer Events (pointerType touch/pen): индекс пальца — порядок нажатия, как у Godot.
  const fingers = new Map(); // pointerId -> {index, pos}
  const free_index = () => { let i = 0; const used = new Set([...fingers.values()].map((f) => f.index)); while (used.has(i)) i++; return i; };
  const tvel = new Map();
  const touch_press = (e, pressed, canceled = false) => {
    const p = to_game(e.clientX, e.clientY);
    let f = fingers.get(e.pointerId);
    if (pressed) { if (f) return; f = { index: free_index(), pos: p }; fingers.set(e.pointerId, f); tvel.set(f.index, new VelocityTrack()); }
    else { if (!f) return; fingers.delete(e.pointerId); }
    const idx = f.index;
    // эмуляция мыши (Input::_parse_input_event_impl): только первый палец
    if (Input.emulate_mouse_from_touch) {
      let tr = false;
      if (pressed) { if (Input._mouse_from_touch === -1) { tr = true; Input._mouse_from_touch = idx; } } else if (Input._mouse_from_touch === idx) { tr = true; Input._mouse_from_touch = -1; }
      if (tr) {
        if (pressed) Input._buttons |= MOUSE_BUTTON_MASK_LEFT; else Input._buttons &= ~MOUSE_BUTTON_MASK_LEFT;
        const mb = new InputEventMouseButton();
        mb.device = DEVICE_ID_EMULATION; mb.position = p.clone(); mb.global_position = p.clone(); mb.pressed = pressed;
        mb.button_index = MOUSE_BUTTON_LEFT; mb.button_mask = Input._buttons; mb.canceled = canceled;
        last_mouse = p;
        push(mb);
      }
    }
    if (pressed) Input._touch.set(idx, p); else Input._touch.delete(idx);
    const st = new InputEventScreenTouch();
    st.index = idx; st.position = p; st.pressed = pressed; st.canceled = canceled;
    push(st);
  };
  const touch_move = (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    const p = to_game(e.clientX, e.clientY);
    const rel = p.sub(f.pos);
    if (rel.x === 0 && rel.y === 0) return;
    f.pos = p;
    const vt = tvel.get(f.index); vt.update(rel, now());
    Input._touch.set(f.index, p);
    if (Input.emulate_mouse_from_touch && Input._mouse_from_touch === f.index) {
      Input._vel.update(rel, now());
      const mm = new InputEventMouseMotion();
      mm.device = DEVICE_ID_EMULATION; mm.position = p.clone(); mm.global_position = p.clone(); mm.relative = rel.clone(); mm.screen_relative = rel.clone();
      mm.velocity = vt.vel.clone(); mm.screen_velocity = vt.vel.clone(); mm.button_mask = MOUSE_BUTTON_MASK_LEFT; mm.pressure = e.pressure || 0;
      last_mouse = p;
      push(mm);
    }
    const sd = new InputEventScreenDrag();
    sd.index = f.index; sd.position = p; sd.relative = rel; sd.screen_relative = rel.clone(); sd.velocity = vt.vel.clone(); sd.screen_velocity = vt.vel.clone(); sd.pressure = e.pressure || 0;
    push(sd);
  };

  const is_touch = (e) => e.pointerType === 'touch' || e.pointerType === 'pen';
  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', (e) => {
    if (opts.on_gesture) opts.on_gesture();
    if (canvas.setPointerCapture) { try { canvas.setPointerCapture(e.pointerId); } catch (_x) { /* старые браузеры */ } }
    if (is_touch(e)) touch_press(e, true); else mouse_button(e, true);
    e.preventDefault();
    if (canvas.focus) canvas.focus({ preventScroll: true });
  });
  canvas.addEventListener('pointermove', (e) => {
    const list = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
    // Godot получает по событию на кадр браузера (accumulated input) — склеенные не разворачиваем.
    void list;
    if (is_touch(e)) touch_move(e); else mouse_motion(e);
  });
  const up = (e, canceled) => {
    if (is_touch(e)) touch_press(e, false, canceled);
    else if (canceled) { for (let b = 0; b < 3; b++) if (Input._buttons & (1 << b)) mouse_button({ button: b === 0 ? 0 : b === 1 ? 2 : 1, clientX: e.clientX, clientY: e.clientY }, false); }
    else mouse_button(e, false);
  };
  canvas.addEventListener('pointerup', (e) => { up(e, false); e.preventDefault(); });
  canvas.addEventListener('pointercancel', (e) => up(e, true));
  canvas.addEventListener('pointerleave', (e) => { if (!is_touch(e) && !Input._buttons) { Viewport._drop_mouse_over(); if (SceneTree.root) SceneTree.root._mouse = new Vector2(-1e6, -1e6); } });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const p = to_game(e.clientX, e.clientY);
    const send = (b, factor) => {
      for (const pressed of [true, false]) {
        const ev = new InputEventMouseButton();
        mods(ev, e);
        ev.button_index = b; ev.pressed = pressed; ev.position = p.clone(); ev.global_position = p.clone(); ev.factor = factor;
        ev.button_mask = Input._buttons | (pressed ? mask_of(b) : 0);
        push(ev);
      }
    };
    // Godot web: по одному щелчку колеса на событие (знак deltaY), factor = 1.
    if (e.deltaY < 0) send(MOUSE_BUTTON_WHEEL_UP, 1); else if (e.deltaY > 0) send(MOUSE_BUTTON_WHEEL_DOWN, 1);
    if (e.deltaX < 0) send(MOUSE_BUTTON_WHEEL_LEFT, 1); else if (e.deltaX > 0) send(MOUSE_BUTTON_WHEEL_RIGHT, 1);
  }, { passive: false });

  const key = (e, pressed) => {
    const ev = new InputEventKey();
    mods(ev, e);
    ev.pressed = pressed; ev.echo = !!e.repeat;
    ev.physical_keycode = physical_from_code(e.code);
    ev.keycode = keycode_from_key(e.key) || ev.physical_keycode;
    ev.key_label = ev.keycode;
    ev.unicode = e.key && [...e.key].length === 1 ? e.key.codePointAt(0) : 0;
    if (pressed) { Input._keys.add(ev.keycode); Input._phys.add(ev.physical_keycode); } else { Input._keys.delete(ev.keycode); Input._phys.delete(ev.physical_keycode); }
    // Не отдавать браузеру прокрутку страницы/перелистывание (как Godot web, который глотает клавиши холста).
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Backspace', 'F3', 'F4', 'F5'].includes(e.code)) e.preventDefault();
    if (pressed && opts.on_gesture) opts.on_gesture();
    push(ev);
  };
  window.addEventListener('keydown', (e) => key(e, true));
  window.addEventListener('keyup', (e) => key(e, false));
  // Потеря фокуса окна: все кнопки отпущены (Godot: Input::release_pressed_events на FOCUS_OUT).
  window.addEventListener('blur', () => {
    for (const k of [...Input._keys]) { const ev = new InputEventKey(); ev.keycode = k; ev.physical_keycode = k; ev.pressed = false; push(ev); }
    Input._keys.clear(); Input._phys.clear();
  });
}
