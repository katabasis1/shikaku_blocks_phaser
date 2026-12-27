// Control Godot 4 (control.cpp): якоря + offsets, grow, минимальный размер, pivot/scale/rotation, тема (overrides ->
// темы предков -> тема проекта -> тема по умолчанию), mouse_filter. Контейнеры: Box/VBox/HBox, Margin, Panel(Container),
// Center, Scroll — раскладка отложенная (queue_sort -> call_deferred), как в Godot.
import { CanvasItem, SceneTree, NOTIFICATION_RESIZED, NOTIFICATION_THEME_CHANGED, NOTIFICATION_SORT_CHILDREN,
  NOTIFICATION_VISIBILITY_CHANGED, NOTIFICATION_MOUSE_ENTER, NOTIFICATION_MOUSE_EXIT } from './node.js';
import { Tree } from '../core/tree.js';
import { Color } from '../core/color.js';
import { Signal } from '../core/signal.js';
import { tr, TranslationServer } from '../core/i18n.js';
import { Vector2, Rect2, Transform2D } from './math.js';
import { Theme, StyleBoxEmpty, StyleBoxFlat, FONTS } from './resources.js';
import { wrap_lines, trim_ellipsis, AUTOWRAP_OFF, OVERRUN_NO_TRIMMING, OVERRUN_TRIM_ELLIPSIS, OVERRUN_TRIM_WORD_ELLIPSIS } from './text.js';

export const ANCHOR_BEGIN = 0, ANCHOR_END = 1;
export const PRESET_TOP_LEFT = 0, PRESET_TOP_RIGHT = 1, PRESET_BOTTOM_LEFT = 2, PRESET_BOTTOM_RIGHT = 3, PRESET_CENTER_LEFT = 4,
  PRESET_CENTER_TOP = 5, PRESET_CENTER_RIGHT = 6, PRESET_CENTER_BOTTOM = 7, PRESET_CENTER = 8, PRESET_LEFT_WIDE = 9,
  PRESET_TOP_WIDE = 10, PRESET_RIGHT_WIDE = 11, PRESET_BOTTOM_WIDE = 12, PRESET_VCENTER_WIDE = 13, PRESET_HCENTER_WIDE = 14,
  PRESET_FULL_RECT = 15;
export const PRESET_MODE_MINSIZE = 0, PRESET_MODE_KEEP_WIDTH = 1, PRESET_MODE_KEEP_HEIGHT = 2, PRESET_MODE_KEEP_SIZE = 3;
export const GROW_DIRECTION_BEGIN = 0, GROW_DIRECTION_END = 1, GROW_DIRECTION_BOTH = 2;
export const SIZE_SHRINK_BEGIN = 0, SIZE_FILL = 1, SIZE_EXPAND = 2, SIZE_EXPAND_FILL = 3, SIZE_SHRINK_CENTER = 4, SIZE_SHRINK_END = 8;
export const MOUSE_FILTER_STOP = 0, MOUSE_FILTER_PASS = 1, MOUSE_FILTER_IGNORE = 2;
export const FOCUS_NONE = 0, FOCUS_CLICK = 1, FOCUS_ALL = 2;
export const HORIZONTAL_ALIGNMENT_LEFT = 0, HORIZONTAL_ALIGNMENT_CENTER = 1, HORIZONTAL_ALIGNMENT_RIGHT = 2, HORIZONTAL_ALIGNMENT_FILL = 3;
export const VERTICAL_ALIGNMENT_TOP = 0, VERTICAL_ALIGNMENT_CENTER = 1, VERTICAL_ALIGNMENT_BOTTOM = 2, VERTICAL_ALIGNMENT_FILL = 3;
export const SIDE_LEFT = 0, SIDE_TOP = 1, SIDE_RIGHT = 2, SIDE_BOTTOM = 3;
export const CURSOR_ARROW = 0, CURSOR_POINTING_HAND = 2, CURSOR_DRAG = 6, CURSOR_MOVE = 13;

// ------------------------------------------------------------------------------------------- тема по умолчанию
const W = (r, g, b, a = 1) => new Color(r, g, b, a);
export const DefaultTheme = new Theme();
{
  const t = DefaultTheme, E = new StyleBoxEmpty();
  t.default_font = FONTS.extrabold; t.default_font_size = 16;
  for (const [k, v] of Object.entries({ font_color: W(1, 1, 1), font_shadow_color: W(0, 0, 0, 0), font_outline_color: W(0, 0, 0) })) t.set_color(k, 'Label', v);
  for (const [k, v] of Object.entries({ shadow_offset_x: 1, shadow_offset_y: 1, outline_size: 0, shadow_outline_size: 1, line_spacing: 3 })) t.set_constant(k, 'Label', v);
  t.set_stylebox('normal', 'Label', E);
  const fc = W(0.875, 0.875, 0.875);
  for (const [k, v] of Object.entries({ font_color: fc, font_hover_color: W(0.95, 0.95, 0.95), font_pressed_color: W(1, 1, 1), font_focus_color: W(0.95, 0.95, 0.95),
    font_hover_pressed_color: W(1, 1, 1), font_disabled_color: W(0.875, 0.875, 0.875, 0.5), font_outline_color: W(0, 0, 0), icon_normal_color: W(1, 1, 1),
    icon_hover_color: W(1, 1, 1), icon_pressed_color: W(1, 1, 1), icon_focus_color: W(1, 1, 1), icon_hover_pressed_color: W(1, 1, 1), icon_disabled_color: W(1, 1, 1, 0.4) })) t.set_color(k, 'Button', v);
  for (const [k, v] of Object.entries({ h_separation: 4, icon_max_width: 0, outline_size: 0, align_to_largest_stylebox: 0 })) t.set_constant(k, 'Button', v);
  const bsb = new StyleBoxFlat(); bsb.bg_color = W(0.1, 0.1, 0.1, 0.6); bsb.set_content_margin_all(4); bsb.set_corner_radius_all(3);
  for (const k of ['normal', 'hover', 'pressed', 'hover_pressed', 'disabled']) t.set_stylebox(k, 'Button', bsb);
  t.set_stylebox('focus', 'Button', E);
  t.set_constant('separation', 'BoxContainer', 4); t.set_constant('separation', 'HBoxContainer', 4); t.set_constant('separation', 'VBoxContainer', 4);
  for (const k of ['margin_left', 'margin_top', 'margin_right', 'margin_bottom']) t.set_constant(k, 'MarginContainer', 0);
  const psb = new StyleBoxFlat(); psb.bg_color = W(0.1, 0.1, 0.1, 0.6);
  t.set_stylebox('panel', 'PanelContainer', psb); t.set_stylebox('panel', 'Panel', psb);
  t.set_stylebox('panel', 'ScrollContainer', E); t.set_stylebox('focus', 'ScrollContainer', E);
}
export const ThemeDB = { project: null, fallback: DefaultTheme, get_project_theme() { return this.project; }, get_default_theme() { return DefaultTheme; } };

// Иерархия классов для темы (имя нативного класса Godot -> родитель).
const THEME_PARENT = { Label: 'Control', Button: 'BaseButton', BaseButton: 'Control', TextureRect: 'Control', ColorRect: 'Control', Panel: 'Control',
  Container: 'Control', BoxContainer: 'Container', VBoxContainer: 'BoxContainer', HBoxContainer: 'BoxContainer', MarginContainer: 'Container',
  PanelContainer: 'Container', CenterContainer: 'Container', ScrollContainer: 'Container', Control: null };

function v2eq(a, b) { return a.x === b.x && a.y === b.y; }

export class Control extends CanvasItem {
  static _gd_class = 'Control';
  constructor() {
    super();
    this._anchor = [0, 0, 0, 0];
    this._offset = [0, 0, 0, 0];
    this._pos = new Vector2(); this._size = new Vector2();
    this._grow_h = GROW_DIRECTION_END; this._grow_v = GROW_DIRECTION_END;
    this._custom_min = new Vector2();
    this._min_cache = null; this._last_min = new Vector2(); this._min_pending = false;
    this._pivot = new Vector2(); this._ctrl_scale = new Vector2(1, 1); this._rotation = 0;
    this._sfh = SIZE_FILL; this._sfv = SIZE_FILL; this._stretch_ratio = 1;
    this.mouse_filter = MOUSE_FILTER_STOP;
    this.mouse_force_pass_scroll_events = true;
    this.mouse_default_cursor_shape = 0;
    this.focus_mode = FOCUS_NONE;
    this.clip_contents = false;
    this.tooltip_text = '';
    this.layout_mode = 0; this.anchors_preset = 0; this.layout_direction = 0;
    this.auto_translate = true;
    this._theme = null; this._theme_type_variation = '';
    this._ov = null; // overrides: Map 'kind/name' -> value
    this._hovered = false;
  }
  // --- якоря/offsets
  get anchor_left() { return this._anchor[0]; } set anchor_left(v) { this.set_anchor(0, v); }
  get anchor_top() { return this._anchor[1]; } set anchor_top(v) { this.set_anchor(1, v); }
  get anchor_right() { return this._anchor[2]; } set anchor_right(v) { this.set_anchor(2, v); }
  get anchor_bottom() { return this._anchor[3]; } set anchor_bottom(v) { this.set_anchor(3, v); }
  get offset_left() { return this._offset[0]; } set offset_left(v) { this.set_offset(0, v); }
  get offset_top() { return this._offset[1]; } set offset_top(v) { this.set_offset(1, v); }
  get offset_right() { return this._offset[2]; } set offset_right(v) { this.set_offset(2, v); }
  get offset_bottom() { return this._offset[3]; } set offset_bottom(v) { this.set_offset(3, v); }
  get grow_horizontal() { return this._grow_h; } set grow_horizontal(v) { this._grow_h = v; this._size_changed(); }
  get grow_vertical() { return this._grow_v; } set grow_vertical(v) { this._grow_v = v; this._size_changed(); }
  get_anchor(side) { return this._anchor[side]; }
  get_offset(side) { return this._offset[side]; }
  set_offset(side, v) { if (this._offset[side] === v) return; this._offset[side] = v; this._size_changed(); }
  get_parent_anchorable_rect() {
    if (!this._inside) return new Rect2();
    const p = this._parent_control();
    if (p) return new Rect2(0, 0, p._size.x, p._size.y);
    return SceneTree.root ? SceneTree.root.get_visible_rect() : new Rect2();
  }
  // Control::get_parent_area_size — размер родителя-Control (иначе видимой области окна).
  get_parent_area_size() { return this.get_parent_anchorable_rect().size.clone(); }
  _parent_control() {
    if (this.top_level) return null;
    const p = this._parent;
    return p instanceof Control ? p : null;
  }
  set_anchor(side, value, keep_offset = false, push_opposite = true) {
    const pr = this.get_parent_anchorable_rect();
    const range = side === 0 || side === 2 ? pr.size.x : pr.size.y;
    const opp = (side + 2) % 4;
    const prev = this._offset[side] + this._anchor[side] * range;
    const prev_opp = this._offset[opp] + this._anchor[opp] * range;
    this._anchor[side] = value;
    if (((side === 0 || side === 1) && this._anchor[side] > this._anchor[opp]) || ((side === 2 || side === 3) && this._anchor[side] < this._anchor[opp])) {
      if (push_opposite) this._anchor[opp] = this._anchor[side]; else this._anchor[side] = this._anchor[opp];
    }
    if (!keep_offset) {
      this._offset[side] = prev - this._anchor[side] * range;
      if (push_opposite) this._offset[opp] = prev_opp - this._anchor[opp] * range;
    }
    if (this._inside) this._size_changed();
  }
  set_anchor_and_offset(side, anchor, offset, push_opposite = false) { this.set_anchor(side, anchor, false, push_opposite); this.set_offset(side, offset); }
  set_anchors_preset(p, keep_offsets = true) {
    const L = [[0, 2, 4, 9, 10, 12, 14, 15], [5, 7, 8, 13], [1, 3, 6, 11]];
    const T = [[0, 1, 5, 9, 11, 10, 13, 15], [4, 6, 8, 14], [2, 3, 7, 12]];
    const R = [[0, 2, 4, 9], [5, 7, 8, 13], [1, 3, 6, 10, 11, 12, 14, 15]];
    const B = [[0, 1, 5, 10], [4, 6, 8, 14], [2, 3, 7, 9, 11, 12, 13, 15]];
    const pick = (tab) => (tab[0].includes(p) ? 0 : tab[1].includes(p) ? 0.5 : 1);
    this.set_anchor(0, pick(L), keep_offsets); this.set_anchor(1, pick(T), keep_offsets);
    this.set_anchor(2, pick(R), keep_offsets); this.set_anchor(3, pick(B), keep_offsets);
  }
  set_offsets_preset(p, mode = PRESET_MODE_MINSIZE, margin = 0) {
    let ns = this._size.clone();
    const mn = this.get_combined_minimum_size();
    if (mode === PRESET_MODE_MINSIZE) ns = mn.clone();
    else if (mode === PRESET_MODE_KEEP_WIDTH) ns.y = mn.y;
    else if (mode === PRESET_MODE_KEEP_HEIGHT) ns.x = mn.x;
    const pr = this.get_parent_anchorable_rect(), pw = pr.size.x, ph = pr.size.y, a = this._anchor, o = this._offset;
    const has = (arr) => arr.includes(p);
    if (has([0, 2, 4, 9])) o[0] = pw * (0 - a[0]) + margin;
    else if (has([1, 3, 6, 11])) o[0] = pw * (1 - a[0]) - ns.x - margin;
    else if (has([5, 7, 8, 13])) o[0] = pw * (0.5 - a[0]) - ns.x / 2;
    else o[0] = pw * (0 - a[0]) + margin;
    if (has([0, 1, 5, 10])) o[1] = ph * (0 - a[1]) + margin;
    else if (has([2, 3, 7, 12])) o[1] = ph * (1 - a[1]) - ns.y - margin;
    else if (has([4, 6, 8, 14])) o[1] = ph * (0.5 - a[1]) - ns.y / 2;
    else o[1] = ph * (0 - a[1]) + margin;
    if (has([0, 2, 4, 9])) o[2] = pw * (0 - a[2]) + ns.x + margin;
    else if (has([1, 3, 6, 11])) o[2] = pw * (1 - a[2]) - margin;
    else if (has([5, 7, 8, 13])) o[2] = pw * (0.5 - a[2]) + ns.x / 2;
    else o[2] = pw * (1 - a[2]) - margin;
    if (has([0, 1, 5, 10])) o[3] = ph * (0 - a[3]) + ns.y + margin;
    else if (has([2, 3, 7, 12])) o[3] = ph * (1 - a[3]) - margin;
    else if (has([4, 6, 8, 14])) o[3] = ph * (0.5 - a[3]) + ns.y / 2;
    else o[3] = ph * (1 - a[3]) - margin;
    this._size_changed();
  }
  set_anchors_and_offsets_preset(p, mode = PRESET_MODE_MINSIZE, margin = 0) { this.set_anchors_preset(p); this.set_offsets_preset(p, mode, margin); }
  _compute_offsets(r) {
    const ps = this.get_parent_anchorable_rect().size, a = this._anchor;
    this._offset = [r.position.x - a[0] * ps.x, r.position.y - a[1] * ps.y, r.position.x + r.size.x - a[2] * ps.x, r.position.y + r.size.y - a[3] * ps.y];
  }
  _size_changed() {
    const pr = this.get_parent_anchorable_rect();
    const e = [this._offset[0] + this._anchor[0] * pr.size.x, this._offset[1] + this._anchor[1] * pr.size.y,
      this._offset[2] + this._anchor[2] * pr.size.x, this._offset[3] + this._anchor[3] * pr.size.y];
    const np = new Vector2(e[0], e[1]), ns = new Vector2(e[2] - e[0], e[3] - e[1]);
    const mn = this.get_combined_minimum_size();
    if (mn.x > ns.x) {
      if (this._grow_h === GROW_DIRECTION_BEGIN) np.x += ns.x - mn.x;
      else if (this._grow_h === GROW_DIRECTION_BOTH) np.x += 0.5 * (ns.x - mn.x);
      ns.x = mn.x;
    }
    if (mn.y > ns.y) {
      if (this._grow_v === GROW_DIRECTION_BEGIN) np.y += ns.y - mn.y;
      else if (this._grow_v === GROW_DIRECTION_BOTH) np.y += 0.5 * (ns.y - mn.y);
      ns.y = mn.y;
    }
    const pos_changed = !v2eq(np, this._pos), size_changed = !v2eq(ns, this._size);
    this._pos = np; this._size = ns;
    if (this._inside) {
      if (size_changed) this._on_resized();
      if (pos_changed || size_changed) { this._s_item_rect_changed && this._s_item_rect_changed.emit(); this.queue_redraw(); }
    }
  }
  _on_resized() {
    this._notify(NOTIFICATION_RESIZED);
    this._s_resized && this._s_resized.emit();
    this._resized_internal();
    for (const c of this._all_children()) if (c instanceof Control && !c.top_level) c._size_changed();
    this.queue_redraw();
  }
  _resized_internal() {}
  // --- position/size
  get position() { return this._pos.clone(); }
  set position(v) { this.set_position(v); }
  set_position(v, _keep = false) { this._compute_offsets(new Rect2(v.x, v.y, this._size.x, this._size.y)); this._size_changed(); }
  get size() { return this._size.clone(); }
  set size(v) { this.set_size(v); }
  // Control.reset_size(): размер -> (0,0), дальше его поднимает минимальный.
  reset_size() { this.set_size(new Vector2(0, 0)); }
  set_size(v, _keep = false) {
    const mn = this.get_combined_minimum_size();
    const ns = new Vector2(Math.max(v.x, mn.x), Math.max(v.y, mn.y));
    this._compute_offsets(new Rect2(this._pos.x, this._pos.y, ns.x, ns.y));
    this._size_changed();
  }
  get_size() { return this._size.clone(); }
  get_position() { return this._pos.clone(); }
  get_begin() { return new Vector2(this._offset[0], this._offset[1]); }
  get_end() { return new Vector2(this._offset[2], this._offset[3]); }
  set_begin(v) { this._offset[0] = v.x; this._offset[1] = v.y; this._size_changed(); }
  set_end(v) { this._offset[2] = v.x; this._offset[3] = v.y; this._size_changed(); }
  get_rect() { return new Rect2(this._pos.x, this._pos.y, this._size.x, this._size.y); }
  set_rect(r) { this._compute_offsets(r); this._size_changed(); }
  get_global_rect() { const t = this.get_global_transform(); const p = t.get_origin(), s = t.get_scale(); return new Rect2(p.x, p.y, this._size.x * s.x, this._size.y * s.y); }
  get_screen_position() { return this.get_global_transform().get_origin(); }
  get global_position() { return this.get_global_transform().get_origin(); }
  set global_position(v) {
    const p = this._parent && this._parent.get_global_transform ? this._parent.get_global_transform() : new Transform2D();
    let lp = p.affine_inverse().xform(v);
    // Godot: global_position — левый верхний угол без учёта pivot-поворота (как set_global_position).
    this.set_position(lp);
  }
  set_global_position(v) { this.global_position = v; }
  get pivot_offset() { return this._pivot.clone(); } set pivot_offset(v) { this._pivot = Vector2.from(v); }
  get scale() { return this._ctrl_scale.clone(); } set scale(v) { this._ctrl_scale = typeof v === 'number' ? new Vector2(v, v) : Vector2.from(v); }
  get rotation() { return this._rotation; } set rotation(v) { this._rotation = v; }
  get rotation_degrees() { return this._rotation * 180 / Math.PI; } set rotation_degrees(d) { this._rotation = d * Math.PI / 180; }
  get_transform() { return Transform2D.compose(this._pos.x, this._pos.y, this._rotation, this._ctrl_scale.x, this._ctrl_scale.y, this._pivot.x, this._pivot.y); }
  // --- минимальный размер
  get custom_minimum_size() { return this._custom_min.clone(); }
  set custom_minimum_size(v) { v = Vector2.from(v); if (v2eq(v, this._custom_min)) return; this._custom_min = v; this.update_minimum_size(); }
  get_minimum_size() { return this._get_minimum_size ? Vector2.from(this._get_minimum_size()) : this._builtin_min_size(); }
  _builtin_min_size() { return new Vector2(); }
  get_combined_minimum_size() {
    if (!this._min_cache) {
      const m = this.get_minimum_size();
      this._min_cache = new Vector2(Math.max(m.x, this._custom_min.x), Math.max(m.y, this._custom_min.y));
    }
    return this._min_cache.clone();
  }
  update_minimum_size() {
    this._min_cache = null;
    if (!this._inside) return;
    // Godot: родители-контейнеры тоже сбрасывают кеш сразу; сигнал и перераскладка — отложенно.
    for (let p = this._parent; p instanceof Container; p = p._parent) { p._min_cache = null; if (p.top_level) break; }
    if (this._min_pending) return;
    this._min_pending = true;
    Tree.call_deferred(() => this._update_minimum_size());
  }
  _update_minimum_size() {
    this._min_pending = false;
    if (this._freed || !this._inside) return;
    this._min_cache = null;
    const m = this.get_combined_minimum_size();
    if (!v2eq(m, this._last_min)) {
      this._last_min = m;
      this._size_changed();
      this._s_minimum_size_changed && this._s_minimum_size_changed.emit();
      const p = this._parent;
      if (p instanceof Container && !this.top_level) p._child_minsize_changed();
    }
  }
  get size_flags_horizontal() { return this._sfh; } set size_flags_horizontal(v) { this._sfh = v; this._notify_parent_sort(); }
  get size_flags_vertical() { return this._sfv; } set size_flags_vertical(v) { this._sfv = v; this._notify_parent_sort(); }
  get size_flags_stretch_ratio() { return this._stretch_ratio; } set size_flags_stretch_ratio(v) { this._stretch_ratio = v; this._notify_parent_sort(); }
  get_h_size_flags() { return this._sfh; }
  get_v_size_flags() { return this._sfv; }
  _notify_parent_sort() { if (this._parent instanceof Container) this._parent.queue_sort(); }
  // --- дерево
  _enter_tree_internal() {
    this._min_cache = null;
    this._size_changed();
    this._last_min = this.get_combined_minimum_size();
  }
  _parent_visibility_changed() { super._parent_visibility_changed(); }
  _visibility_changed() {
    super._visibility_changed();
    if (!this._visible && this._hovered) { this._hovered = false; }
    if (this._parent instanceof Container) { this._parent.update_minimum_size(); this._parent.queue_sort(); }
  }
  // --- тема
  get theme() { return this._theme; } set theme(t) { this._theme = t; this._propagate_theme_changed(); }
  // Node.auto_translate_mode (0 INHERIT, 1 ALWAYS, 2 DISABLED) -> auto_translate; наследование не моделируется.
  get auto_translate_mode() { return this.auto_translate ? 0 : 2; } set auto_translate_mode(v) { this.auto_translate = v !== 2; }
  get theme_type_variation() { return this._theme_type_variation; }
  set theme_type_variation(v) { this._theme_type_variation = v; this._propagate_theme_changed(); }
  _theme_types() {
    const out = [];
    const themes = this._theme_chain();
    let v = this._theme_type_variation;
    while (v) {
      out.push(v);
      let base = '';
      for (const t of themes) { base = t.get_type_variation_base(v); if (base) break; }
      v = base;
    }
    for (let c = this._theme_class(); c; c = THEME_PARENT[c] === undefined ? 'Control' : THEME_PARENT[c]) { if (!out.includes(c)) out.push(c); if (c === 'Control') break; }
    return out;
  }
  _theme_class() {
    for (let k = this.constructor; k && k !== Object; k = Object.getPrototypeOf(k)) if (Object.prototype.hasOwnProperty.call(k, '_gd_class') && THEME_PARENT[k._gd_class] !== undefined) return k._gd_class;
    return 'Control';
  }
  _theme_chain() {
    const out = [];
    for (let n = this; n; n = n._parent) if (n instanceof Control && n._theme) out.push(n._theme);
    if (ThemeDB.project) out.push(ThemeDB.project);
    out.push(DefaultTheme);
    return out;
  }
  _theme_lookup(kind, name, type_override = '') {
    if (!type_override && this._ov) { const k = kind + '/' + name; if (this._ov.has(k)) return this._ov.get(k); }
    const types = type_override ? [type_override, ...(THEME_PARENT[type_override] ? [THEME_PARENT[type_override]] : [])] : (this._types_cache || (this._types_cache = this._theme_types()));
    for (const th of this._theme_chain()) for (const t of types) { const v = th.get_item(kind, name, t); if (v !== undefined) return v; }
    return undefined;
  }
  _ov_set(kind, name, v) { (this._ov || (this._ov = new Map())).set(kind + '/' + name, v); this._theme_changed_self(); }
  _ov_del(kind, name) { if (this._ov) this._ov.delete(kind + '/' + name); this._theme_changed_self(); }
  add_theme_color_override(n, c) { this._ov_set('colors', n, c); }
  add_theme_constant_override(n, v) { this._ov_set('constants', n, v); }
  add_theme_font_size_override(n, v) { this._ov_set('font_sizes', n, v); }
  add_theme_font_override(n, v) { this._ov_set('fonts', n, v); }
  add_theme_stylebox_override(n, v) { this._ov_set('styles', n, v); }
  add_theme_icon_override(n, v) { this._ov_set('icons', n, v); }
  remove_theme_color_override(n) { this._ov_del('colors', n); }
  remove_theme_constant_override(n) { this._ov_del('constants', n); }
  remove_theme_font_size_override(n) { this._ov_del('font_sizes', n); }
  remove_theme_font_override(n) { this._ov_del('fonts', n); }
  remove_theme_stylebox_override(n) { this._ov_del('styles', n); }
  has_theme_color_override(n) { return !!this._ov && this._ov.has('colors/' + n); }
  has_theme_constant_override(n) { return !!this._ov && this._ov.has('constants/' + n); }
  has_theme_font_size_override(n) { return !!this._ov && this._ov.has('font_sizes/' + n); }
  has_theme_stylebox_override(n) { return !!this._ov && this._ov.has('styles/' + n); }
  get_theme_color(n, t = '') { const v = this._theme_lookup('colors', n, t); return v ? v.clone() : new Color(0, 0, 0, 0); }
  get_theme_constant(n, t = '') { const v = this._theme_lookup('constants', n, t); return v === undefined ? 0 : v; }
  get_theme_font_size(n, t = '') {
    const v = this._theme_lookup('font_sizes', n, t);
    if (v !== undefined && v > 0) return v;
    for (const th of this._theme_chain()) if (th.default_font_size > 0) return th.default_font_size;
    return 16;
  }
  get_theme_font(n, t = '') {
    const v = this._theme_lookup('fonts', n, t);
    if (v) return v;
    for (const th of this._theme_chain()) if (th.default_font) return th.default_font;
    return FONTS.extrabold;
  }
  get_theme_stylebox(n, t = '') { return this._theme_lookup('styles', n, t) || null; }
  get_theme_icon(n, t = '') { return this._theme_lookup('icons', n, t) || null; }
  has_theme_color(n, t = '') { return this._theme_lookup('colors', n, t) !== undefined; }
  has_theme_constant(n, t = '') { return this._theme_lookup('constants', n, t) !== undefined; }
  get_theme_default_font() { return this.get_theme_font(''); }
  get_theme_default_font_size() { return this.get_theme_font_size(''); }
  begin_bulk_theme_override() {}
  end_bulk_theme_override() {}
  _theme_changed_self() {
    this._types_cache = null;
    this._notify(NOTIFICATION_THEME_CHANGED);
    this._theme_changed_internal();
    this.update_minimum_size();
    this.queue_redraw();
  }
  _theme_changed_internal() {}
  // Сессия 34: смена языка (NOTIFICATION_TRANSLATION_CHANGED Godot) — текст переводится заново, размеры пересчитываются.
  _translation_changed_internal() {
    if ('_lines' in this) this._lines = null;
    this.update_minimum_size();
    this.queue_redraw();
  }
  _propagate_theme_changed() {
    this._theme_changed_self();
    for (const c of this._all_children()) if (c instanceof Control) c._propagate_theme_changed();
  }
  // --- ввод/фокус (сам разбор — input.js)
  has_point(p) { return p.x >= 0 && p.y >= 0 && p.x < this._size.x && p.y < this._size.y; }
  _has_point_any(p) { return this._has_point ? this._has_point(p) : this.has_point(p); }
  accept_event() { SceneTree.root && SceneTree.root.set_input_as_handled(); }
  grab_focus() {}
  release_focus() {}
  has_focus() { return false; }
  grab_click_focus() {}
  is_hovered_ctrl() { return this._hovered; }
  get_tooltip() { return this.tooltip_text; }
  is_layout_rtl() { return false; }
  _mouse_enter() { this._hovered = true; this._notify(NOTIFICATION_MOUSE_ENTER); this._s_mouse_entered && this._s_mouse_entered.emit(); }
  _mouse_exit() { this._hovered = false; this._notify(NOTIFICATION_MOUSE_EXIT); this._s_mouse_exited && this._s_mouse_exited.emit(); }
  // Клип для render.js: прямоугольник в локальных координатах или null.
  _clip_rect() { return this.clip_contents ? new Rect2(0, 0, this._size.x, this._size.y) : null; }
}
for (const n of ['resized', 'minimum_size_changed', 'size_flags_changed', 'mouse_entered', 'mouse_exited', 'focus_entered', 'focus_exited', 'gui_input', 'theme_changed']) {
  Object.defineProperty(Control.prototype, n, { configurable: true, get() { const k = '_s_' + n; return this[k] || (this[k] = new Signal()); } });
}

// -------------------------------------------------------------------------------------------------- Container
export class Container extends Control {
  static _gd_class = 'Container';
  constructor() { super(); this._sort_pending = false; this.mouse_filter = MOUSE_FILTER_PASS; }
  _sortable(c) { return c instanceof Control && !c.top_level && c._visible ? c : null; }
  _sortable_children() { const out = []; for (const c of this._children) if (this._sortable(c)) out.push(c); return out; }
  queue_sort() {
    if (!this._inside || this._sort_pending) return;
    this._sort_pending = true;
    Tree.call_deferred(() => this._sort_children());
  }
  _sort_children() {
    this._sort_pending = false;
    if (this._freed || !this._inside) return;
    this._s_pre_sort_children && this._s_pre_sort_children.emit();
    this._notify(NOTIFICATION_SORT_CHILDREN);
    this._resort();
    this._s_sort_children && this._s_sort_children.emit();
  }
  _resort() {}
  fit_child_in_rect(c, rect) {
    const mn = c.get_combined_minimum_size();
    const r = rect.clone();
    const fh = c._sfh, fv = c._sfv;
    if (!(fh & SIZE_FILL)) {
      r.size.x = mn.x;
      if (fh & SIZE_SHRINK_END) r.position.x += rect.size.x - mn.x;
      else if (fh & SIZE_SHRINK_CENTER) r.position.x += Math.floor((rect.size.x - mn.x) / 2);
    }
    if (!(fv & SIZE_FILL)) {
      r.size.y = mn.y;
      if (fv & SIZE_SHRINK_END) r.position.y += rect.size.y - mn.y;
      else if (fv & SIZE_SHRINK_CENTER) r.position.y += Math.floor((rect.size.y - mn.y) / 2);
    }
    c.set_rect(r);
    c.rotation = 0;
    c.scale = new Vector2(1, 1);
  }
  _child_minsize_changed() { this.update_minimum_size(); this.queue_sort(); }
  _child_added(n) {
    if (n instanceof Control) { this.update_minimum_size(); this.queue_sort(); }
  }
  _child_removed(n) { if (n instanceof Control) { this.update_minimum_size(); this.queue_sort(); } }
  _child_order_changed() { super._child_order_changed(); this.queue_sort(); }
  _resized_internal() { this.queue_sort(); }
  _theme_changed_internal() { this.queue_sort(); }
  _enter_tree_internal() { super._enter_tree_internal(); this.queue_sort(); }
  _visibility_changed() { super._visibility_changed(); if (this.is_visible_in_tree()) this.queue_sort(); }
  _parent_visibility_changed() { super._parent_visibility_changed(); if (this.is_visible_in_tree()) this.queue_sort(); }
}
for (const n of ['pre_sort_children', 'sort_children']) {
  Object.defineProperty(Container.prototype, n, { configurable: true, get() { const k = '_s_' + n; return this[k] || (this[k] = new Signal()); } });
}

export const ALIGNMENT_BEGIN = 0, ALIGNMENT_CENTER = 1, ALIGNMENT_END = 2;
export class BoxContainer extends Container {
  static _gd_class = 'BoxContainer';
  constructor(vertical = false) { super(); this._vertical = vertical; this._alignment = ALIGNMENT_BEGIN; }
  get vertical() { return this._vertical; } set vertical(v) { this._vertical = v; this.update_minimum_size(); this.queue_sort(); }
  get alignment() { return this._alignment; } set alignment(v) { this._alignment = v; this.queue_sort(); }
  _sep() { return this.get_theme_constant('separation'); }
  _builtin_min_size() {
    const m = new Vector2(); let first = true; const sep = this._sep();
    for (const c of this._sortable_children()) {
      const s = c.get_combined_minimum_size();
      if (this._vertical) { if (s.x > m.x) m.x = s.x; m.y += s.y + (first ? 0 : sep); }
      else { if (s.y > m.y) m.y = s.y; m.x += s.x + (first ? 0 : sep); }
      first = false;
    }
    return m;
  }
  _resort() {
    const vert = this._vertical, ns = new Vector2(Math.trunc(this._size.x), Math.trunc(this._size.y)), sep = this._sep();
    const kids = this._sortable_children();
    if (!kids.length) return;
    let stretch_min = 0, stretch_avail = 0, ratio_total = 0;
    const msc = new Map();
    for (const c of kids) {
      const s = c.get_combined_minimum_size();
      const ms = Math.trunc(vert ? s.y : s.x);
      const m = { min: ms, will: !!((vert ? c._sfv : c._sfh) & SIZE_EXPAND), final: ms };
      stretch_min += ms;
      if (m.will) { stretch_avail += ms; ratio_total += c._stretch_ratio; }
      msc.set(c, m);
    }
    const stretch_max = (vert ? ns.y : ns.x) - (kids.length - 1) * sep;
    let diff = stretch_max - stretch_min;
    if (diff < 0) diff = 0;
    stretch_avail += diff;
    let has_stretched = false;
    while (ratio_total > 0) {
      has_stretched = true;
      let ok = true, error = 0;
      for (const c of kids) {
        const m = msc.get(c);
        if (!m.will) continue;
        const fps = stretch_avail * c._stretch_ratio / ratio_total;
        error += fps - Math.trunc(fps);
        if (fps < m.min) { m.will = false; ratio_total -= c._stretch_ratio; ok = false; stretch_avail -= m.min; m.final = m.min; break; }
        m.final = Math.trunc(fps);
        if (error >= 1) { m.final += 1; error -= 1; }
      }
      if (ok) break;
    }
    let ofs = 0;
    if (!has_stretched) {
      if (this._alignment === ALIGNMENT_CENTER) ofs = Math.trunc(diff / 2);
      else if (this._alignment === ALIGNMENT_END) ofs = diff;
    }
    let first = true;
    kids.forEach((c, idx) => {
      const m = msc.get(c);
      if (first) first = false; else ofs += sep;
      const from = ofs;
      let to = ofs + m.final;
      if (m.will && idx === kids.length - 1) to = vert ? ns.y : ns.x;
      const sz = to - from;
      this.fit_child_in_rect(c, vert ? new Rect2(0, from, ns.x, sz) : new Rect2(from, 0, sz, ns.y));
      ofs = to;
    });
  }
  add_spacer(begin = false) {
    const c = new Control();
    if (this._vertical) c.size_flags_vertical = SIZE_EXPAND_FILL; else c.size_flags_horizontal = SIZE_EXPAND_FILL;
    this.add_child(c);
    if (begin) this.move_child(c, 0);
    return c;
  }
}
export class VBoxContainer extends BoxContainer { static _gd_class = 'VBoxContainer'; constructor() { super(true); } }
export class HBoxContainer extends BoxContainer { static _gd_class = 'HBoxContainer'; constructor() { super(false); } }

export class MarginContainer extends Container {
  static _gd_class = 'MarginContainer';
  _m() { return [this.get_theme_constant('margin_left'), this.get_theme_constant('margin_top'), this.get_theme_constant('margin_right'), this.get_theme_constant('margin_bottom')]; }
  _builtin_min_size() {
    const [l, t, r, b] = this._m(); const m = new Vector2();
    for (const c of this._sortable_children()) { const s = c.get_combined_minimum_size(); m.x = Math.max(m.x, s.x); m.y = Math.max(m.y, s.y); }
    return new Vector2(m.x + l + r, m.y + t + b);
  }
  _resort() {
    const [l, t, r, b] = this._m();
    for (const c of this._sortable_children()) this.fit_child_in_rect(c, new Rect2(l, t, this._size.x - r - l, this._size.y - b - t));
  }
}

export class PanelContainer extends Container {
  static _gd_class = 'PanelContainer';
  constructor() { super(); this.mouse_filter = MOUSE_FILTER_STOP; }
  _sb() { return this.get_theme_stylebox('panel'); }
  _builtin_min_size() {
    const sb = this._sb(); const m = new Vector2();
    for (const c of this._sortable_children()) { const s = c.get_combined_minimum_size(); m.x = Math.max(m.x, s.x); m.y = Math.max(m.y, s.y); }
    return sb ? m.add(sb.get_minimum_size()) : m;
  }
  _resort() {
    const sb = this._sb();
    let r = new Rect2(0, 0, this._size.x, this._size.y);
    if (sb) { const o = sb.get_offset(), ms = sb.get_minimum_size(); r = new Rect2(o.x, o.y, r.size.x - ms.x, r.size.y - ms.y); }
    for (const c of this._sortable_children()) this.fit_child_in_rect(c, r);
  }
  _draw_builtin() { const sb = this._sb(); if (sb) this.draw_style_box(sb, new Rect2(0, 0, this._size.x, this._size.y)); }
}

export class CenterContainer extends Container {
  static _gd_class = 'CenterContainer';
  constructor() { super(); this.use_top_left = false; }
  _builtin_min_size() {
    if (this.use_top_left) return new Vector2();
    const m = new Vector2();
    for (const c of this._sortable_children()) { const s = c.get_combined_minimum_size(); m.x = Math.max(m.x, s.x); m.y = Math.max(m.y, s.y); }
    return m;
  }
  _resort() {
    for (const c of this._sortable_children()) {
      const s = c.get_combined_minimum_size();
      const o = this.use_top_left ? s.mul(-0.5).floor() : this._size.sub(s).mul(0.5).floor();
      this.fit_child_in_rect(c, new Rect2(o.x, o.y, s.x, s.y));
    }
  }
}

// ScrollContainer (упрощённо, как нужно карте уровней): вертикальная/горизонтальная прокрутка, перетаскивание
// пальцем (input.js: scroll_gui_input/scroll_physics), колесо мыши, полосы прокрутки не рисуются (в проекте они скрыты).
export const SCROLL_MODE_DISABLED = 0, SCROLL_MODE_AUTO = 1, SCROLL_MODE_SHOW_ALWAYS = 2, SCROLL_MODE_SHOW_NEVER = 3, SCROLL_MODE_RESERVE = 4;
class ScrollBarStub {
  constructor(sc, vert) { this.sc = sc; this.vert = vert; this.value_changed = new Signal(); this.changed = new Signal(); this.visible = false; }
  get value() { return this.vert ? this.sc._sv : this.sc._sh; }
  set value(v) { if (this.vert) this.sc.scroll_vertical = v; else this.sc.scroll_horizontal = v; }
  get max_value() { const c = this.sc._content(); return c ? (this.vert ? c._size.y : c._size.x) : 0; }
  get page() { return this.vert ? this.sc._size.y : this.sc._size.x; }
  get min_value() { return 0; }
  hide() {} show() {}
  get_combined_minimum_size() { return new Vector2(); }
}
export class ScrollContainer extends Container {
  static _gd_class = 'ScrollContainer';
  constructor() {
    super();
    this.mouse_filter = MOUSE_FILTER_STOP;
    this.clip_contents = true;
    this._sv = 0; this._sh = 0;
    this.horizontal_scroll_mode = SCROLL_MODE_AUTO; this.vertical_scroll_mode = SCROLL_MODE_AUTO;
    this.follow_focus = false; this.scroll_deadzone = 0;
    this._vbar = new ScrollBarStub(this, true); this._hbar = new ScrollBarStub(this, false);
    this._touch = null; // состояние протаскивания (input.js)
  }
  get_v_scroll_bar() { return this._vbar; }
  get_h_scroll_bar() { return this._hbar; }
  _content() { return this._sortable_children()[0] || null; }
  _max_v() { const c = this._content(); return c ? Math.max(0, c._size.y - this._size.y) : 0; }
  _max_h() { const c = this._content(); return c ? Math.max(0, c._size.x - this._size.x) : 0; }
  get scroll_vertical() { return Math.round(this._sv); }
  set scroll_vertical(v) {
    // Godot: значение ограничивает ScrollBar (до max_value - page); до раскладки — как есть, потом зажмём в _resort.
    const nv = Math.max(0, this._content() && this._content()._size.y > 0 ? Math.min(v, this._max_v()) : v);
    if (nv === this._sv) return;
    this._sv = nv; this._place(); this._vbar.value_changed.emit(this._sv);
  }
  get scroll_horizontal() { return Math.round(this._sh); }
  set scroll_horizontal(v) {
    const nv = Math.max(0, Math.min(v, this._max_h()));
    if (nv === this._sh) return;
    this._sh = nv; this._place(); this._hbar.value_changed.emit(this._sh);
  }
  _builtin_min_size() {
    const m = new Vector2();
    for (const c of this._sortable_children()) {
      const s = c.get_combined_minimum_size();
      if (this.horizontal_scroll_mode === SCROLL_MODE_DISABLED) m.x = Math.max(m.x, s.x);
      if (this.vertical_scroll_mode === SCROLL_MODE_DISABLED) m.y = Math.max(m.y, s.y);
    }
    return m;
  }
  _resort() {
    const c = this._content(); if (!c) return;
    const s = c.get_combined_minimum_size();
    let w = this._size.x, h = this._size.y;
    if (this.horizontal_scroll_mode !== SCROLL_MODE_DISABLED) w = Math.max(w, s.x); else w = this._size.x;
    if (this.vertical_scroll_mode !== SCROLL_MODE_DISABLED) h = Math.max(h, s.y); else h = this._size.y;
    if (!(c._sfh & SIZE_EXPAND) && this.horizontal_scroll_mode !== SCROLL_MODE_DISABLED) w = s.x > this._size.x ? s.x : (c._sfh & SIZE_FILL ? this._size.x : s.x);
    if (!(c._sfv & SIZE_EXPAND) && this.vertical_scroll_mode !== SCROLL_MODE_DISABLED) h = s.y > this._size.y ? s.y : (c._sfv & SIZE_FILL ? this._size.y : s.y);
    c.set_rect(new Rect2(0, 0, w, h));
    c.rotation = 0; c.scale = new Vector2(1, 1);
    const v = Math.max(0, Math.min(this._sv, this._max_v())), hh = Math.max(0, Math.min(this._sh, this._max_h()));
    const ch = v !== this._sv; this._sv = v; this._sh = hh;
    this._place();
    this._vbar.changed.emit();
    if (ch) this._vbar.value_changed.emit(this._sv);
  }
  _place() { const c = this._content(); if (c) c.set_position(new Vector2(-Math.round(this._sh), -Math.round(this._sv))); }
  ensure_control_visible(ctrl) {
    const c = this._content(); if (!c) return;
    const r = ctrl.get_global_rect(), me = this.get_global_rect();
    if (r.position.y < me.position.y) this.scroll_vertical = this._sv - (me.position.y - r.position.y);
    else if (r.end.y > me.end.y) this.scroll_vertical = this._sv + (r.end.y - me.end.y);
  }
  // Протаскивание пальцем и инерция — как ScrollContainer::gui_input / INTERNAL_PHYSICS_PROCESS (input.js ставит
  // ScrollContainer._physics; здесь без импорта, чтобы не было цикла control.js <-> input.js).
  _process_internal(delta) { if (this._touch && this._touch.touching && ScrollContainer._physics) ScrollContainer._physics(this, delta); }
  is_scrolling() { return !!(this._touch && this._touch.touching); }
  _wheel(dy) { this.scroll_vertical = this._sv + dy; }
}

// -------------------------------------------------------------------------------------------------- простые виды
export class ColorRect extends Control {
  static _gd_class = 'ColorRect';
  constructor() { super(); this._color = new Color(1, 1, 1, 1); }
  get color() { return this._color; } set color(c) { this._color = c instanceof Color ? c : new Color(c.r, c.g, c.b, c.a); this.queue_redraw(); }
  _draw_builtin() { this.draw_rect(new Rect2(0, 0, this._size.x, this._size.y), this._color); }
}

export class Panel extends Control {
  static _gd_class = 'Panel';
  _draw_builtin() { const sb = this.get_theme_stylebox('panel'); if (sb) this.draw_style_box(sb, new Rect2(0, 0, this._size.x, this._size.y)); }
}

export const EXPAND_KEEP_SIZE = 0, EXPAND_IGNORE_SIZE = 1, EXPAND_FIT_WIDTH = 2, EXPAND_FIT_WIDTH_PROPORTIONAL = 3, EXPAND_FIT_HEIGHT = 4, EXPAND_FIT_HEIGHT_PROPORTIONAL = 5;
export const STRETCH_SCALE = 0, STRETCH_TILE = 1, STRETCH_KEEP = 2, STRETCH_KEEP_CENTERED = 3, STRETCH_KEEP_ASPECT = 4, STRETCH_KEEP_ASPECT_CENTERED = 5, STRETCH_KEEP_ASPECT_COVERED = 6;
export class TextureRect extends Control {
  static _gd_class = 'TextureRect';
  constructor() { super(); this._texture = null; this._expand_mode = EXPAND_KEEP_SIZE; this._stretch_mode = STRETCH_SCALE; this.flip_h = false; this.flip_v = false; this.mouse_filter = MOUSE_FILTER_PASS; }
  get texture() { return this._texture; } set texture(t) { if (t === this._texture) return; this._texture = t; this.update_minimum_size(); this.queue_redraw(); }
  get expand_mode() { return this._expand_mode; } set expand_mode(v) { this._expand_mode = v; this.update_minimum_size(); }
  get expand() { return this._expand_mode === EXPAND_IGNORE_SIZE; } set expand(v) { this.expand_mode = v ? EXPAND_IGNORE_SIZE : EXPAND_KEEP_SIZE; }
  get stretch_mode() { return this._stretch_mode; } set stretch_mode(v) { this._stretch_mode = v; this.queue_redraw(); }
  _builtin_min_size() {
    const t = this._texture; if (!t) return new Vector2();
    const ts = t.get_size();
    switch (this._expand_mode) {
      case EXPAND_KEEP_SIZE: return ts;
      case EXPAND_IGNORE_SIZE: return new Vector2();
      case EXPAND_FIT_WIDTH: return new Vector2(this._size.y, 0);
      case EXPAND_FIT_WIDTH_PROPORTIONAL: return new Vector2(this._size.y * ts.x / ts.y, 0);
      case EXPAND_FIT_HEIGHT: return new Vector2(0, this._size.x);
      case EXPAND_FIT_HEIGHT_PROPORTIONAL: return new Vector2(0, this._size.x * ts.y / ts.x);
    }
    return new Vector2();
  }
  _resized_internal() { if (this._expand_mode >= EXPAND_FIT_WIDTH) this.update_minimum_size(); }
  _draw_builtin() {
    const t = this._texture; if (!t) return;
    const sz = this._size, ts = t.get_size();
    let r = new Rect2(0, 0, sz.x, sz.y), src = null, tile = false;
    switch (this._stretch_mode) {
      case STRETCH_TILE: tile = true; break;
      case STRETCH_KEEP: r = new Rect2(0, 0, ts.x, ts.y); break;
      case STRETCH_KEEP_CENTERED: r = new Rect2(Math.trunc((sz.x - ts.x) / 2), Math.trunc((sz.y - ts.y) / 2), ts.x, ts.y); break;
      case STRETCH_KEEP_ASPECT: case STRETCH_KEEP_ASPECT_CENTERED: {
        let w = sz.x, h = ts.y * w / ts.x;
        if (h > sz.y) { h = sz.y; w = ts.x * h / ts.y; }
        r = this._stretch_mode === STRETCH_KEEP_ASPECT ? new Rect2(0, 0, w, h) : new Rect2((sz.x - w) / 2, (sz.y - h) / 2, w, h);
        break;
      }
      case STRETCH_KEEP_ASPECT_COVERED: {
        const k = Math.max(sz.x / ts.x, sz.y / ts.y);
        const sw = sz.x / k, sh = sz.y / k;
        src = new Rect2((ts.x - sw) / 2, (ts.y - sh) / 2, sw, sh);
        break;
      }
    }
    if (this.flip_h) { r.position.x += r.size.x; r.size.x = -r.size.x; }
    if (this.flip_v) { r.position.y += r.size.y; r.size.y = -r.size.y; }
    if (src) this.draw_texture_rect_region(t, r, src); else this.draw_texture_rect(t, r, tile);
  }
}

// -------------------------------------------------------------------------------------------------------- Label
export class Label extends Control {
  static _gd_class = 'Label';
  constructor(text = '') {
    super();
    this.mouse_filter = MOUSE_FILTER_IGNORE;
    this._text = text; this._halign = 0; this._valign = 0; this._autowrap = AUTOWRAP_OFF; this._clip = false; this._overrun = OVERRUN_NO_TRIMMING;
    this._upper = false; this._visible_chars = -1; this._max_lines = -1; this._lines_skipped = 0; this.visible_characters_behavior = 0;
    this._lines = null; this._lines_w = -1; this.label_settings = null; this.justification_flags = 0;
  }
  get text() { return this._text; }
  set text(v) { v = v == null ? '' : String(v); if (v === this._text) return; this._text = v; this._dirty(); }
  set_text(v) { this.text = v; }
  get_text() { return this._text; }
  get horizontal_alignment() { return this._halign; } set horizontal_alignment(v) { this._halign = v; this.queue_redraw(); }
  get vertical_alignment() { return this._valign; } set vertical_alignment(v) { this._valign = v; this.queue_redraw(); }
  get autowrap_mode() { return this._autowrap; } set autowrap_mode(v) { this._autowrap = v; this._dirty(); }
  get clip_text() { return this._clip; } set clip_text(v) { this._clip = v; this._dirty(); }
  get text_overrun_behavior() { return this._overrun; } set text_overrun_behavior(v) { this._overrun = v; this._dirty(); }
  get uppercase() { return this._upper; } set uppercase(v) { this._upper = v; this._dirty(); }
  get visible_characters() { return this._visible_chars; } set visible_characters(v) { this._visible_chars = v; this.queue_redraw(); }
  get visible_ratio() { const n = this.get_total_character_count(); return this._visible_chars < 0 || !n ? 1 : this._visible_chars / n; }
  set visible_ratio(r) { this.visible_characters = r >= 1 ? -1 : Math.trunc(this.get_total_character_count() * r); }
  get max_lines_visible() { return this._max_lines; } set max_lines_visible(v) { this._max_lines = v; this._dirty(); }
  get lines_skipped() { return this._lines_skipped; } set lines_skipped(v) { this._lines_skipped = v; this._dirty(); }
  get_total_character_count() { return [...this._shown_text()].length; }
  _dirty() { this._lines = null; this.update_minimum_size(); this.queue_redraw(); }
  _theme_changed_internal() { this._lines = null; }
  _resized_internal() { if (this._autowrap !== AUTOWRAP_OFF || this._overrun !== OVERRUN_NO_TRIMMING) { this._lines = null; this.update_minimum_size(); } }
  _shown_text() { let t = this.auto_translate ? tr(this._text) : this._text; if (this._upper) t = t.toUpperCase(); return t; }
  _font() { return this.get_theme_font('font'); }
  _fsize() { return this.get_theme_font_size('font_size'); }
  _style() { return this.get_theme_stylebox('normal'); }
  _shape() {
    const font = this._font(), size = this._fsize(), st = this._style();
    const w = this._size.x - (st ? st.get_minimum_size().x : 0);
    if (this._lines && this._lines_w === w) return this._lines;
    let lines = wrap_lines(font, size, this._shown_text(), w, this._autowrap);
    if (this._overrun === OVERRUN_TRIM_ELLIPSIS || this._overrun === OVERRUN_TRIM_WORD_ELLIPSIS) lines = lines.map((l) => trim_ellipsis(font, size, l, w));
    this._lines = lines; this._lines_w = w;
    return lines;
  }
  get_line_count() { return this._shape().length; }
  get_visible_line_count() { const n = this._shape().length - this._lines_skipped; return this._max_lines >= 0 ? Math.min(n, this._max_lines) : n; }
  get_line_height(_l = -1) { return this._font().get_height(this._fsize()); }
  _builtin_min_size() {
    const font = this._font(), size = this._fsize(), st = this._style();
    const ms = st ? st.get_minimum_size() : new Vector2();
    const fh = font.get_height(size), ls = this.get_theme_constant('line_spacing');
    const trim = this._clip || this._overrun !== OVERRUN_NO_TRIMMING;
    if (this._autowrap !== AUTOWRAP_OFF) {
      if (trim) return new Vector2(1, 1).add(ms);
      const n = Math.max(1, this.get_visible_line_count());
      return new Vector2(1, Math.max(fh, n * fh + (n - 1) * ls)).add(ms);
    }
    const lines = String(this._shown_text()).split('\n');
    let w = 0; for (const l of lines) w = Math.max(w, font.width(l, size));
    let n = lines.length - this._lines_skipped; if (this._max_lines >= 0) n = Math.min(n, this._max_lines); n = Math.max(1, n);
    const h = Math.max(fh, n * fh + (n - 1) * ls);
    return new Vector2(trim ? 1 : Math.ceil(w), h).add(ms);
  }
  _draw_builtin() {
    const st = this._style();
    if (st && !(st instanceof StyleBoxEmpty)) this.draw_style_box(st, new Rect2(0, 0, this._size.x, this._size.y));
    const font = this._font(), size = this._fsize();
    let lines = this._shape().slice(this._lines_skipped);
    if (this._max_lines >= 0) lines = lines.slice(0, this._max_lines);
    if (this._visible_chars >= 0) {
      let left = this._visible_chars; const out = [];
      for (const l of lines) { const ch = [...l]; out.push(ch.slice(0, Math.max(0, left)).join('')); left -= ch.length; }
      lines = out;
    }
    const fh = font.get_height(size), asc = font.get_ascent(size), ls = this.get_theme_constant('line_spacing');
    const n = lines.length;
    const total = n * fh + (n - 1) * ls;
    const ms = st ? st.get_minimum_size() : new Vector2(), so = st ? st.get_offset() : new Vector2();
    let vbegin = 0, vsep = 0;
    if (this._valign === VERTICAL_ALIGNMENT_CENTER) vbegin = (this._size.y - ms.y - total) / 2;
    else if (this._valign === VERTICAL_ALIGNMENT_BOTTOM) vbegin = this._size.y - ms.y - total;
    else if (this._valign === VERTICAL_ALIGNMENT_FILL && n > 1) vsep = (this._size.y - ms.y - total) / (n - 1);
    let y = so.y + vbegin;
    const out = [];
    for (const l of lines) {
      const lw = font.width(l, size);
      let x = so.x;
      if (this._halign === HORIZONTAL_ALIGNMENT_CENTER) x = Math.trunc((this._size.x - lw) / 2);
      else if (this._halign === HORIZONTAL_ALIGNMENT_RIGHT) x = this._size.x - (st ? st.get_margin(SIDE_RIGHT) : 0) - lw;
      out.push({ s: l, x, y: y + asc });
      y += fh + ls + vsep;
    }
    const sx = this.get_theme_constant('shadow_offset_x'), sy = this.get_theme_constant('shadow_offset_y');
    this._cmd({ k: 'label', spec: {
      font, size, lines: out, color: this.get_theme_color('font_color'),
      outline_size: this.get_theme_constant('outline_size'), outline_color: this.get_theme_color('font_outline_color'),
      shadow_color: this.get_theme_color('font_shadow_color'), shadow_x: sx, shadow_y: sy,
      shadow_outline: this.get_theme_constant('shadow_outline_size'),
    }, clip: this._clip ? new Rect2(0, 0, this._size.x, this._size.y) : null });
  }
}

// ------------------------------------------------------------------------------------------------------- Button
export const DRAW_NORMAL = 0, DRAW_PRESSED = 1, DRAW_HOVER = 2, DRAW_DISABLED = 3, DRAW_HOVER_PRESSED = 4;
export const ACTION_MODE_BUTTON_PRESS = 0, ACTION_MODE_BUTTON_RELEASE = 1;
export class BaseButton extends Control {
  static _gd_class = 'BaseButton';
  constructor() {
    super();
    this._disabled = false; this.toggle_mode = false; this._pressed = false; this.action_mode = ACTION_MODE_BUTTON_RELEASE;
    this.button_mask = 1; this.keep_pressed_outside = false; this.button_group = null; this.shortcut = null; this.shortcut_in_tooltip = true;
    this._press_attempt = false; this._pressing_inside = false;
    this.focus_mode = FOCUS_ALL;
  }
  get disabled() { return this._disabled; }
  set disabled(v) { v = !!v; if (v === this._disabled) return; this._disabled = v; if (v) { this._press_attempt = false; this._pressing_inside = false; } this.queue_redraw(); }
  is_disabled() { return this._disabled; }
  set_disabled(v) { this.disabled = v; }
  get button_pressed() { return this._pressed; }
  set button_pressed(v) { this.set_pressed(v); }
  is_pressed() { return this.toggle_mode ? this._pressed : this._press_attempt; }
  set_pressed(v) {
    v = !!v; if (!this.toggle_mode || v === this._pressed) return;
    this._pressed = v; this.queue_redraw();
    this._s_toggled && this._s_toggled.emit(v);
    this._toggled && this._toggled(v);
  }
  set_pressed_no_signal(v) { if (!this.toggle_mode) return; this._pressed = !!v; this.queue_redraw(); }
  is_hovered() { return this._hovered; }
  get_draw_mode() {
    if (this._disabled) return DRAW_DISABLED;
    if (!this._press_attempt) {
      if (this._pressed) return this._hovered ? DRAW_HOVER_PRESSED : DRAW_PRESSED;
      return this._hovered ? DRAW_HOVER : DRAW_NORMAL;
    }
    let p = this._pressing_inside;
    if (this.toggle_mode && this._pressed) p = !p;
    if (p) return this._hovered ? DRAW_HOVER_PRESSED : DRAW_PRESSED;
    return DRAW_NORMAL;
  }
  _mouse_enter() { super._mouse_enter(); this.queue_redraw(); }
  _mouse_exit() { super._mouse_exit(); this.queue_redraw(); }
  // input.js: нажатие/движение/отпускание левой кнопки (или пальца) над кнопкой.
  _btn_input(pressed, inside) {
    if (this._disabled) return;
    if (pressed) {
      this._press_attempt = true; this._pressing_inside = true;
      this._s_button_down && this._s_button_down.emit();
      if (this.action_mode === ACTION_MODE_BUTTON_PRESS) this._do_press();
      this.queue_redraw();
    } else {
      const was = this._press_attempt && this._pressing_inside;
      this._press_attempt = false; this._pressing_inside = false;
      this._s_button_up && this._s_button_up.emit();
      if (was && inside && this.action_mode === ACTION_MODE_BUTTON_RELEASE) this._do_press();
      this.queue_redraw();
    }
  }
  _btn_motion(inside) { if (this._press_attempt && this._pressing_inside !== inside) { this._pressing_inside = inside; this.queue_redraw(); } }
  _btn_cancel() { if (this._press_attempt) { this._press_attempt = false; this._pressing_inside = false; this._s_button_up && this._s_button_up.emit(); this.queue_redraw(); } }
  _do_press() {
    if (this.toggle_mode) {
      this._pressed = !this._pressed;
      this._s_toggled && this._s_toggled.emit(this._pressed);
      this._toggled && this._toggled(this._pressed);
    }
    if (this._pressed_virtual) this._pressed_virtual();
    this._s_pressed && this._s_pressed.emit();
  }
  _visibility_changed() { super._visibility_changed(); if (!this._visible) { this._press_attempt = false; this._pressing_inside = false; this._hovered = false; } }
  _exit_tree_internal() { this._press_attempt = false; this._pressing_inside = false; this._hovered = false; }
}
for (const n of ['pressed', 'button_down', 'button_up', 'toggled']) {
  Object.defineProperty(BaseButton.prototype, n, { configurable: true, get() { const k = '_s_' + n; return this[k] || (this[k] = new Signal()); } });
}

const STATE_SB = ['normal', 'pressed', 'hover', 'disabled', 'hover_pressed'];
const STATE_FC = ['font_color', 'font_pressed_color', 'font_hover_color', 'font_disabled_color', 'font_hover_pressed_color'];
const STATE_IC = ['icon_normal_color', 'icon_pressed_color', 'icon_hover_color', 'icon_disabled_color', 'icon_hover_pressed_color'];
export class Button extends BaseButton {
  static _gd_class = 'Button';
  constructor(text = '') {
    super();
    this._text = text; this._icon = null; this._flat = false; this._align = HORIZONTAL_ALIGNMENT_CENTER; this._icon_align = HORIZONTAL_ALIGNMENT_LEFT;
    this.vertical_icon_alignment = VERTICAL_ALIGNMENT_CENTER; this._expand_icon = false; this.clip_text = false; this.text_overrun_behavior = 0;
    this.autowrap_mode = 0;
  }
  get text() { return this._text; } set text(v) { v = v == null ? '' : String(v); if (v === this._text) return; this._text = v; this.update_minimum_size(); this.queue_redraw(); }
  set_text(v) { this.text = v; }
  get_text() { return this._text; }
  get icon() { return this._icon; } set icon(t) { this._icon = t; this.update_minimum_size(); this.queue_redraw(); }
  get flat() { return this._flat; } set flat(v) { this._flat = v; this.queue_redraw(); }
  get alignment() { return this._align; } set alignment(v) { this._align = v; this.queue_redraw(); }
  get icon_alignment() { return this._icon_align; } set icon_alignment(v) { this._icon_align = v; this.update_minimum_size(); this.queue_redraw(); }
  get expand_icon() { return this._expand_icon; } set expand_icon(v) { this._expand_icon = v; this.update_minimum_size(); this.queue_redraw(); }
  _shown_text() { return this.auto_translate ? tr(this._text) : this._text; }
  _icon_size() {
    const ic = this._icon; if (!ic) return new Vector2();
    let s = ic.get_size();
    const maxw = this.get_theme_constant('icon_max_width');
    if (maxw > 0 && s.x > maxw) s = new Vector2(maxw, s.y * maxw / s.x);
    return s;
  }
  _builtin_min_size() {
    const font = this.get_theme_font('font'), size = this.get_theme_font_size('font_size');
    const t = this._shown_text();
    let ms = new Vector2(t ? Math.ceil(font.width(t, size)) : 0, t ? font.get_height(size) : 0);
    if (this.clip_text || this.text_overrun_behavior) ms.x = 0;
    if (this._icon && !this._expand_icon) {
      const is = this._icon_size();
      ms.y = Math.max(ms.y, is.y);
      ms.x += is.x + (t ? this.get_theme_constant('h_separation') : 0);
    } else if (this._icon && this._expand_icon && t) ms.x += this.get_theme_constant('h_separation');
    // Минимум — по наибольшему из стилей состояний (Godot 4: _get_largest_stylebox_size), если стили разные.
    let sbm = new Vector2();
    if (!this._flat) for (const k of ['normal', 'hover', 'pressed', 'disabled', 'hover_pressed']) { const sb = this.get_theme_stylebox(k); if (sb) sbm = sbm.max(sb.get_minimum_size()); }
    return ms.add(sbm);
  }
  _draw_builtin() {
    const mode = this.get_draw_mode();
    const sz = this._size;
    let sb = this.get_theme_stylebox(STATE_SB[mode]);
    if (!this._flat && sb) this.draw_style_box(sb, new Rect2(0, 0, sz.x, sz.y));
    const fsb = this.get_theme_stylebox('focus');
    void fsb;
    const font = this.get_theme_font('font'), size = this.get_theme_font_size('font_size');
    const t = this._shown_text();
    const ofs = sb ? sb.get_offset() : new Vector2(), msz = sb ? sb.get_minimum_size() : new Vector2();
    const content = new Rect2(ofs.x, ofs.y, sz.x - msz.x, sz.y - msz.y);
    let fc = this.get_theme_color(STATE_FC[mode]);
    const sep = this.get_theme_constant('h_separation');
    let text_w = t ? font.width(t, size) : 0;
    let icon_rect = null;
    if (this._icon) {
      let is = this._icon_size();
      if (this._expand_icon) {
        const avail = new Vector2(content.size.x - (t ? text_w + sep : 0), content.size.y);
        const k = Math.min(avail.x / is.x, avail.y / is.y);
        is = is.mul(Math.max(0, k));
      }
      let ix = content.position.x;
      if (this._icon_align === HORIZONTAL_ALIGNMENT_CENTER) ix = content.position.x + (content.size.x - is.x) / 2;
      else if (this._icon_align === HORIZONTAL_ALIGNMENT_RIGHT) ix = content.position.x + content.size.x - is.x;
      else if (this._align === HORIZONTAL_ALIGNMENT_CENTER && t) ix = content.position.x + (content.size.x - (is.x + sep + text_w)) / 2;
      const iy = content.position.y + (content.size.y - is.y) / 2;
      icon_rect = new Rect2(Math.floor(ix), Math.floor(iy), is.x, is.y);
      this.draw_texture_rect(this._icon, icon_rect, false, this.get_theme_color(STATE_IC[mode]));
    }
    if (t) {
      const fh = font.get_height(size), asc = font.get_ascent(size);
      let x;
      let left = content.position.x, width = content.size.x;
      if (icon_rect && this._icon_align === HORIZONTAL_ALIGNMENT_LEFT) { left = icon_rect.position.x + icon_rect.size.x + sep; width = content.position.x + content.size.x - left; }
      else if (icon_rect && this._icon_align === HORIZONTAL_ALIGNMENT_RIGHT) { width = icon_rect.position.x - sep - left; }
      if (this._align === HORIZONTAL_ALIGNMENT_LEFT) x = left;
      else if (this._align === HORIZONTAL_ALIGNMENT_RIGHT) x = left + width - text_w;
      else x = icon_rect && this._icon_align === HORIZONTAL_ALIGNMENT_LEFT ? left : left + (width - text_w) / 2;
      const y = content.position.y + (content.size.y - fh) / 2 + asc;
      this._cmd({ k: 'label', spec: { font, size, lines: [{ s: t, x: Math.floor(x), y: Math.round(y) }], color: fc,
        outline_size: this.get_theme_constant('outline_size'), outline_color: this.get_theme_color('font_outline_color') } });
    }
  }
}

// Сессия 34: при смене языка все Control дерева переводят текст заново (как propagate_notification(TRANSLATION_CHANGED)
// в Godot). Без этого Label держал строки, разобранные на прежнем языке. Подписка раньше скриптов сцен — они
// получают сигнал уже после сброса кэшей.
export function propagate_translation_changed(node) {
  if (!node) return;
  if (node instanceof Control) node._translation_changed_internal();
  for (const c of node._all_children()) propagate_translation_changed(c);
}
TranslationServer.changed.connect(() => propagate_translation_changed(SceneTree.root));
