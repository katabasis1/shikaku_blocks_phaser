// Порт scripts/desktop.gd (class_name Desktop): наведение мышью (×1,05, курсор-«рука»), клавиши по месту.
// Касание (мышь с device = DEVICE_ID_EMULATION) наведением не считается.
import { CURSOR_POINTING_HAND, CURSOR_ARROW, BaseButton } from '../gd/control.js';
import { InputEventKey, InputEventMouseMotion, KEY_NONE, DEVICE_ID_EMULATION } from '../gd/input.js';
import { TRANS_QUAD, EASE_OUT } from '../gd/tween.js';
import { Vector2, is_equal_approx } from '../gd/math.js';

const live = (t) => t != null && typeof t.is_valid === 'function' && t.is_valid();

export const Desktop = {
  HOVER_SCALE: 1.05,
  HOVER_TIME: 0.1,
  REST_META: 'rest_scale',
  TWEEN_META: 'hover_tween',
  PULSE_META: 'pulse_tween', // = Fx.PULSE_META (Fx ещё не перенесён — ключ общий)

  key_pressed(event, code) {
    if (!(event instanceof InputEventKey) || !event.pressed || event.echo) return false;
    if (event.physical_keycode !== KEY_NONE) return event.physical_keycode === code;
    return event.keycode === code;
  },
  // active — функция «наведение имеет смысл» (null — всегда).
  add_hover(c, active = null) {
    c.mouse_default_cursor_shape = CURSOR_POINTING_HAND;
    c.gui_input.connect((event) => Desktop._on_hover_input(c, event, active), c);
    c.mouse_exited.connect(() => Desktop.set_hovered(c, false), c);
  },
  add_hover_all(root, skip = []) {
    for (const b of root.find_children('*', 'BaseButton', true, false)) {
      if (skip.includes(b)) b.mouse_default_cursor_shape = CURSOR_POINTING_HAND;
      else Desktop.add_hover(b);
    }
  },
  set_hovered(c, on) {
    const rest = on ? Desktop.HOVER_SCALE : 1.0;
    if (is_equal_approx(Number(c.get_meta(Desktop.REST_META, 1.0)), rest)
        && (c.scale.is_equal_approx(new Vector2(rest, rest)) || Desktop._tweening(c))) return;
    c.set_meta(Desktop.REST_META, rest);
    if (!c.is_inside_tree()) { c.scale = new Vector2(rest, rest); return; }
    for (const key of [Desktop.TWEEN_META, Desktop.PULSE_META]) {
      const prev = c.get_meta(key, null);
      if (live(prev)) prev.kill();
    }
    c.pivot_offset = c.size.mul(0.5);
    const t = c.create_tween();
    c.set_meta(Desktop.TWEEN_META, t);
    t.tween_property(c, 'scale', new Vector2(rest, rest), Desktop.HOVER_TIME).set_trans(TRANS_QUAD).set_ease(EASE_OUT);
  },
  _tweening(c) {
    for (const key of [Desktop.TWEEN_META, Desktop.PULSE_META]) if (live(c.get_meta(key, null))) return true;
    return false;
  },
  is_hovered(c) { return Number(c.get_meta(Desktop.REST_META, 1.0)) > 1.0; },
  _on_hover_input(c, event, active) {
    if (!(event instanceof InputEventMouseMotion)) return;
    const ok = Desktop._is_active(c, active);
    c.mouse_default_cursor_shape = ok ? CURSOR_POINTING_HAND : CURSOR_ARROW;
    // С зажатой кнопкой — перетаскивание, а не наведение.
    Desktop.set_hovered(c, ok && event.device !== DEVICE_ID_EMULATION && event.button_mask === 0);
  },
  _is_active(c, active) {
    if (c instanceof BaseButton && c.disabled) return false;
    return !active || !!active();
  },
};
