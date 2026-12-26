// Мини-Godot: Node, SceneTree, CanvasItem, Node2D. Семантика как в Godot 4: порядок _enter_tree (сверху вниз) и
// _ready (снизу вверх, один раз), внутренние дети (INTERNAL_MODE_FRONT/BACK), process_mode и пауза, queue_free в
// конце кадра, группы, meta, уникальные имена (%Имя). Отрисовку делает src/gd/render.js по командам _draw.
import { Signal } from '../core/signal.js';
import { Tree } from '../core/tree.js';
import { Color } from '../core/color.js';
import { Vector2, Rect2, Transform2D } from './math.js';
import { Tween, process_tweens } from './tween.js';

export const PROCESS_MODE_INHERIT = 0, PROCESS_MODE_PAUSABLE = 1, PROCESS_MODE_WHEN_PAUSED = 2,
  PROCESS_MODE_ALWAYS = 3, PROCESS_MODE_DISABLED = 4;
export const INTERNAL_MODE_DISABLED = 0, INTERNAL_MODE_FRONT = 1, INTERNAL_MODE_BACK = 2;
export const NOTIFICATION_ENTER_TREE = 10, NOTIFICATION_EXIT_TREE = 11, NOTIFICATION_READY = 13,
  NOTIFICATION_PREDELETE = 1, NOTIFICATION_RESIZED = 40, NOTIFICATION_MOUSE_ENTER = 41, NOTIFICATION_MOUSE_EXIT = 42,
  NOTIFICATION_THEME_CHANGED = 45, NOTIFICATION_VISIBILITY_CHANGED = 30, NOTIFICATION_TRANSFORM_CHANGED = 2000,
  NOTIFICATION_TRANSLATION_CHANGED = 2010, NOTIFICATION_APPLICATION_FOCUS_IN = 2016,
  NOTIFICATION_APPLICATION_FOCUS_OUT = 2017, NOTIFICATION_APPLICATION_PAUSED = 2014,
  NOTIFICATION_APPLICATION_RESUMED = 2013, NOTIFICATION_SORT_CHILDREN = 51;

// Ленивые сигналы узла: объект Signal создаётся при первом обращении.
function lazySignals(cls, names) {
  for (const n of names) {
    Object.defineProperty(cls.prototype, n, {
      configurable: true,
      get() { const k = '_s_' + n; return this[k] || (this[k] = new Signal()); },
    });
  }
}

let _instanceSeq = 1;

export class Node {
  constructor() {
    this._name = this.constructor._gd_name || this.constructor.name;
    this._parent = null;
    this._front = null; this._children = []; this._back = null; // внутренние спереди, обычные, внутренние сзади
    this._inside = false; this._ready_done = false; this._freed = false; this._queued = false;
    this.process_mode = PROCESS_MODE_INHERIT;
    this._proc = true; this._proc_in = true; this._proc_unh = true;
    this.owner = null; this.unique_name_in_owner = false; this._uniq = null;
    this._meta = null; this._groups = null;
    this.scene_file_path = '';
    this._id = _instanceSeq++;
  }
  get name() { return this._name; }
  set name(v) {
    v = String(v);
    if (v === this._name) return;
    this._name = v;
    if (this._parent) this._parent._validate_child_name(this);
  }
  get_instance_id() { return this._id; }
  get_class() { return this.constructor._gd_class || this.constructor.name; }
  is_class(c) {
    for (let k = this.constructor; k && k !== Object; k = Object.getPrototypeOf(k)) if ((k._gd_class || k.name) === c) return true;
    return false;
  }
  // --- дерево
  _all_children() {
    if (!this._front && !this._back) return this._children;
    return [...(this._front || []), ...this._children, ...(this._back || [])];
  }
  _validate_child_name(child) {
    const sib = this._all_children();
    if (!sib.some((c) => c !== child && c._name === child._name)) return;
    const base = child._name.replace(/\d+$/, '');
    let n = 2;
    while (sib.some((c) => c !== child && c._name === base + n)) n++;
    child._name = base + n;
  }
  add_child(node, _readable = false, internal = INTERNAL_MODE_DISABLED) {
    if (node._parent) throw new Error(`add_child: ${node._name} already has a parent`);
    node._parent = this;
    node._internal = internal;
    if (internal === INTERNAL_MODE_FRONT) (this._front || (this._front = [])).push(node);
    else if (internal === INTERNAL_MODE_BACK) (this._back || (this._back = [])).push(node);
    else this._children.push(node);
    this._validate_child_name(node);
    this._child_added(node);
    if (this._inside) {
      node._propagate_enter_tree();
      this._s_child_entered_tree && this._s_child_entered_tree.emit(node);
      node._propagate_ready();
    }
    this._s_child_order_changed && this._s_child_order_changed.emit();
    return node;
  }
  add_sibling(node) {
    const p = this._parent;
    p.add_child(node, false, this._internal || 0);
    const arr = p._arr_of(this);
    arr.splice(arr.indexOf(node), 1);
    arr.splice(arr.indexOf(this) + 1, 0, node);
    p._child_order_changed();
  }
  _arr_of(child) {
    return child._internal === INTERNAL_MODE_FRONT ? this._front : child._internal === INTERNAL_MODE_BACK ? this._back : this._children;
  }
  _child_added(_node) {} // Control/контейнеры: перераскладка
  _child_removed(_node) {}
  _child_order_changed() { this._s_child_order_changed && this._s_child_order_changed.emit(); }
  remove_child(node) {
    if (node._parent !== this) return;
    if (this._inside) {
      this._s_child_exiting_tree && this._s_child_exiting_tree.emit(node);
      node._propagate_exit_tree();
    }
    const arr = this._arr_of(node);
    const i = arr.indexOf(node);
    if (i >= 0) arr.splice(i, 1);
    node._parent = null;
    this._child_removed(node);
    this._s_child_order_changed && this._s_child_order_changed.emit();
  }
  reparent(np, keep_global = true) {
    let gt = null;
    if (keep_global && this.get_global_transform) gt = this.get_global_transform();
    if (this._parent) this._parent.remove_child(this);
    np.add_child(this);
    if (gt && this.set_global_transform_from) this.set_global_transform_from(gt);
  }
  get_parent() { return this._parent; }
  get_children(include_internal = false) { return include_internal ? this._all_children().slice() : this._children.slice(); }
  get_child_count(include_internal = false) { return include_internal ? this._all_children().length : this._children.length; }
  get_child(i, include_internal = false) {
    const a = include_internal ? this._all_children() : this._children;
    if (i < 0) i += a.length;
    return a[i] || null;
  }
  get_index(include_internal = false) {
    if (!this._parent) return -1;
    if (include_internal) return this._parent._all_children().indexOf(this);
    return this._internal ? this._parent._arr_of(this).indexOf(this) : this._parent._children.indexOf(this);
  }
  move_child(child, to) {
    const arr = this._arr_of(child);
    const i = arr.indexOf(child);
    if (i < 0) return;
    if (to < 0) to += arr.length;
    arr.splice(i, 1);
    arr.splice(Math.max(0, Math.min(to, arr.length)), 0, child);
    this._child_order_changed();
  }
  is_ancestor_of(n) { for (let p = n._parent; p; p = p._parent) if (p === this) return true; return false; }
  is_inside_tree() { return this._inside; }
  is_node_ready() { return this._ready_done; }
  get_tree() { return SceneTree; }
  get_viewport() { return SceneTree.root; }
  // Node.get_process_delta_time: шаг нынешнего кадра (SceneTree.frame, с учётом Engine.time_scale).
  get_process_delta_time() { return SceneTree._process_delta || 0.0; }
  get_window() { return SceneTree.root; }
  // get_node: "A/B", "..", ".", "%Уникальное", "/root/…"
  get_node_or_null(path) {
    if (path == null) return null;
    path = String(path);
    let n = this;
    if (path.startsWith('/')) { n = SceneTree.root; path = path.replace(/^\/root\/?/, '').replace(/^\//, ''); }
    if (path === '' || path === '.') return n;
    for (const part of path.split('/')) {
      if (!n) return null;
      if (part === '.' || part === '') continue;
      if (part === '..') { n = n._parent; continue; }
      if (part[0] === '%') {
        const owner = n._uniq ? n : n.owner;
        n = owner && owner._uniq ? owner._uniq.get(part.slice(1)) || null : null;
        continue;
      }
      n = n._all_children().find((c) => c._name === part) || null;
    }
    return n;
  }
  get_node(path) {
    const n = this.get_node_or_null(path);
    if (!n) console.error(`Node not found: "${path}" (relative to "${this._name}")`);
    return n;
  }
  $(path) { return this.get_node(path); }
  has_node(path) { return !!this.get_node_or_null(path); }
  find_child(pattern, recursive = true, owned = true) {
    const re = new RegExp('^' + pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
    for (const c of this._children) {
      if (re.test(c._name) && (!owned || c.owner)) return c;
      if (recursive) { const r = c.find_child(pattern, true, owned); if (r) return r; }
    }
    return null;
  }
  find_children(pattern, type = '', recursive = true, owned = true) {
    const out = [];
    const re = new RegExp('^' + pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
    const walk = (n) => {
      for (const c of n._children) {
        if (re.test(c._name) && (!type || c.is_class(type)) && (!owned || c.owner)) out.push(c);
        if (recursive) walk(c);
      }
    };
    walk(this);
    return out;
  }
  get_path() { const p = []; for (let n = this; n && n !== SceneTree.root; n = n._parent) p.unshift(n._name); return '/root/' + p.join('/'); }
  // --- жизненный цикл
  _propagate_enter_tree() {
    this._inside = true;
    if (this.owner && this.unique_name_in_owner) (this.owner._uniq || (this.owner._uniq = new Map())).set(this._name, this);
    if (this._groups) for (const g of this._groups) SceneTree._group_add(g, this);
    this._enter_tree_internal();
    if (this._enter_tree) this._enter_tree();
    this._notify(NOTIFICATION_ENTER_TREE);
    this._s_tree_entered && this._s_tree_entered.emit();
    for (const c of this._all_children().slice()) if (c._parent === this) c._propagate_enter_tree();
  }
  _enter_tree_internal() {}
  _propagate_ready() {
    for (const c of this._all_children().slice()) if (c._parent === this && c._inside) c._propagate_ready();
    if (!this._ready_done && this._inside) {
      this._ready_done = true;
      this._notify(NOTIFICATION_READY);
      if (this._ready) this._ready();
      this._s_ready && this._s_ready.emit();
    }
  }
  _propagate_exit_tree() {
    this._s_tree_exiting && this._s_tree_exiting.emit();
    for (const c of this._all_children().slice().reverse()) c._propagate_exit_tree();
    if (this._exit_tree) this._exit_tree();
    this._notify(NOTIFICATION_EXIT_TREE);
    this._exit_tree_internal();
    if (this._groups) for (const g of this._groups) SceneTree._group_remove(g, this);
    this._inside = false;
    this._s_tree_exited && this._s_tree_exited.emit();
  }
  _exit_tree_internal() {}
  _notify(what) { if (this._notification) this._notification(what); }
  notification(what) { this._notify(what); }
  propagate_notification(what) { this._notify(what); for (const c of this._all_children()) c.propagate_notification(what); }
  queue_free() {
    if (this._queued || this._freed) return;
    this._queued = true;
    SceneTree._free_queue.push(this);
  }
  is_queued_for_deletion() { return this._queued; }
  free() {
    if (this._freed) return;
    this._notify(NOTIFICATION_PREDELETE);
    if (this._parent) this._parent.remove_child(this);
    this._mark_freed();
  }
  _mark_freed() {
    this._freed = true;
    for (const c of this._all_children()) c._mark_freed();
    this._on_freed();
  }
  _on_freed() {} // render.js: освободить объекты Phaser
  // --- обработка
  set_process(on) { this._proc = on; }
  is_processing() { return this._proc && !!this._process; }
  set_physics_process(on) { this._proc = on; }
  set_process_input(on) { this._proc_in = on; }
  is_processing_input() { return this._proc_in && !!this._input; }
  set_process_unhandled_input(on) { this._proc_unh = on; }
  set_process_internal(_on) {}
  _mode() {
    for (let n = this; n; n = n._parent) if (n.process_mode !== PROCESS_MODE_INHERIT) return n.process_mode;
    return PROCESS_MODE_PAUSABLE;
  }
  can_process() {
    if (!this._inside) return false;
    const m = this._mode();
    if (m === PROCESS_MODE_DISABLED) return false;
    if (m === PROCESS_MODE_ALWAYS) return true;
    return SceneTree.paused ? m === PROCESS_MODE_WHEN_PAUSED : m === PROCESS_MODE_PAUSABLE;
  }
  create_tween() { return new Tween(this); }
  call_deferred(fn, ...args) {
    if (typeof fn === 'string') { const name = fn; Tree.call_deferred(() => { if (!this._freed) this[name](...args); }); return; }
    Tree.call_deferred(() => { if (!this._freed) fn.apply(this, args); });
  }
  // --- meta / группы
  set_meta(k, v) { (this._meta || (this._meta = new Map())).set(k, v); }
  get_meta(k, def = null) { return this._meta && this._meta.has(k) ? this._meta.get(k) : def; }
  has_meta(k) { return !!this._meta && this._meta.has(k); }
  remove_meta(k) { this._meta && this._meta.delete(k); }
  add_to_group(g) {
    (this._groups || (this._groups = new Set())).add(g);
    if (this._inside) SceneTree._group_add(g, this);
  }
  remove_from_group(g) { if (this._groups) this._groups.delete(g); SceneTree._group_remove(g, this); }
  is_in_group(g) { return !!this._groups && this._groups.has(g); }
  // --- свойства по имени (Object.get/set)
  get(prop) { return this[prop]; }
  set(prop, v) { this[prop] = v; }
  has_method(m) { return typeof this[m] === 'function'; }
  call(m, ...a) { return this[m](...a); }
  toString() { return `${this._name}:<${this.get_class()}#${this._id}>`; }
}
lazySignals(Node, ['ready', 'tree_entered', 'tree_exiting', 'tree_exited', 'renamed', 'child_entered_tree',
  'child_exiting_tree', 'child_order_changed']);

export function is_instance_valid(o) { return o != null && !o._freed; }

// SceneTree: корень, текущая сцена, пауза, кадр (process -> tweens -> deferred -> free), группы, таймеры.
export const SceneTree = {
  root: null,
  current_scene: null,
  _free_queue: [],
  _groups: new Map(),
  process_frame: new Signal(),
  physics_frame: new Signal(),
  get paused() { return Tree.paused; },
  set paused(v) { Tree.paused = v; },
  _group_add(g, n) { let s = this._groups.get(g); if (!s) this._groups.set(g, (s = new Set())); s.add(n); },
  _group_remove(g, n) { const s = this._groups.get(g); if (s) s.delete(n); },
  get_nodes_in_group(g) {
    const s = this._groups.get(g);
    if (!s) return [];
    const out = [];
    // Порядок дерева, как в Godot.
    const walk = (n) => { if (s.has(n)) out.push(n); for (const c of n._all_children()) walk(c); };
    if (this.root) walk(this.root);
    return out;
  },
  get_first_node_in_group(g) { return this.get_nodes_in_group(g)[0] || null; },
  call_group(g, m, ...a) { for (const n of this.get_nodes_in_group(g)) if (typeof n[m] === 'function') n[m](...a); },
  get_frame() { return Tree.frames; },
  create_tween() { return new Tween(null); },
  // create_timer(sec, process_always=true, process_in_physics=false, ignore_time_scale=false) -> {timeout, time_left}
  create_timer(sec, process_always = true, _physics = false, ignore_time_scale = false) {
    const t = { timeout: new Signal(), time_left: sec };
    const cancel = Tree.create_timer(sec, () => { t.time_left = 0; t.timeout.emit(); }, process_always, ignore_time_scale);
    t.cancel = cancel;
    return t;
  },
  // await SceneTree.wait(sec) — `await get_tree().create_timer(sec).timeout`
  wait(sec, process_always = true, ignore_time_scale = false) { return this.create_timer(sec, process_always, false, ignore_time_scale).timeout.wait(); },
  next_frame() { return this.process_frame.wait(); },
  change_scene_to_packed(packed) {
    Tree.call_deferred(() => {
      const old = this.current_scene;
      if (old) old.free();
      const n = packed.instantiate();
      this.current_scene = n;
      this.root.add_child(n);
    });
  },
  change_scene_to_node(n) {
    Tree.call_deferred(() => {
      const old = this.current_scene;
      if (old) old.free();
      this.current_scene = n;
      this.root.add_child(n);
    });
  },
  // change_scene_to_file(path) -> OK (0) / ERR_CANT_OPEN (19). Загрузчик ставит res_index.js (SceneTree._loader = load).
  _loader: null,
  change_scene_to_file(path) {
    const p = this._loader ? this._loader(path) : null;
    if (!p || typeof p.instantiate !== 'function') return 19;
    this.change_scene_to_packed(p);
    return 0;
  },
  reload_current_scene() {
    const c = this.current_scene;
    if (c && c._packed) this.change_scene_to_packed(c._packed);
  },
  quit() {},
  // Кадр: _process узлов (порядок дерева) -> твины -> process_frame -> deferred -> освобождение.
  _process_nodes(delta) {
    const walk = (n) => {
      if (n._process && n._proc && n.can_process()) n._process(delta);
      if (n._process_internal && n.can_process()) n._process_internal(delta);
      const ch = n._all_children();
      for (let i = 0; i < ch.length; i++) { const c = ch[i]; if (c._parent === n) walk(c); }
    };
    if (this.root) walk(this.root);
  },
  frame(real_dt) {
    const delta = real_dt * Tree.time_scale;
    this._process_delta = delta;
    this.process_frame.emit();
    this._process_nodes(delta);
    Tree.tick(real_dt);
    process_tweens(delta, real_dt, Tree.paused);
    Tree.flush_deferred();
    this._xf_pass();
    this._draw_pass();
    Tree.flush_deferred();
    this.flush_free();
  },
  // CanvasItem.set_notify_transform(true): NOTIFICATION_TRANSFORM_CHANGED, когда глобальное преобразование узла
  // изменилось. Godot шлёт его сразу при смене; здесь — раз в кадр, до отрисовки (тот же кадр, что и рисунок).
  _xf_watch: new Set(),
  _xf_pass() {
    for (const n of this._xf_watch) {
      if (n._freed) { this._xf_watch.delete(n); continue; }
      if (!n._inside) { n._xf_last = null; continue; }
      const t = n.get_global_transform(), o = n._xf_last;
      n._xf_last = t;
      if (o && (o.a !== t.a || o.b !== t.b || o.c !== t.c || o.d !== t.d || o.tx !== t.tx || o.ty !== t.ty)) n._notify(NOTIFICATION_TRANSFORM_CHANGED);
    }
  },
  // Godot: queue_redraw ставит _redraw_callback в MessageQueue — _draw видимых узлов зовётся в том же кадре,
  // до отрисовки, даже без рендера (тесты). Команды кладутся в _cmds_new, render.js берёт их оттуда.
  _draw_pass() {
    const walk = (n) => {
      if (n instanceof CanvasItem) {
        if (!n.visible) return;
        if (n._redraw) n._cmds_new = n._rebuild_cmds();
      } else if (n instanceof CanvasLayer && !n.visible) return;
      const ch = n._all_children();
      for (let i = 0; i < ch.length; i++) if (ch[i]._parent === n) walk(ch[i]);
    };
    if (this.root) walk(this.root);
  },
  flush_free() {
    while (this._free_queue.length) {
      const q = this._free_queue;
      this._free_queue = [];
      for (const n of q) n.free();
    }
  },
};

// ---------------------------------------------------------------------------------------------------------
// CanvasItem: видимость, modulate/self_modulate, z_index, show_behind_parent, material, _draw и команды рисования.
export class CanvasItem extends Node {
  constructor() {
    super();
    this._visible = true;
    this._modulate = new Color(1, 1, 1, 1);
    this._self_modulate = new Color(1, 1, 1, 1);
    this.z_index = 0; this.z_as_relative = true;
    this.show_behind_parent = false;
    this.top_level = false;
    this.clip_children = 0;
    this.texture_filter = 0;
    this._material = null; this.use_parent_material = false;
    this._redraw = true;
    this._cmds = null;   // команды рисования (render.js)
    this._xf = new Transform2D(); // глобальное преобразование с прошлого кадра отрисовки
    this._gos = null;    // объекты Phaser (render.js)
  }
  get visible() { return this._visible; }
  set visible(v) {
    v = !!v;
    if (v === this._visible) return;
    this._visible = v;
    this._visibility_changed();
  }
  _visibility_changed() {
    this._notify(NOTIFICATION_VISIBILITY_CHANGED);
    this._s_visibility_changed && this._s_visibility_changed.emit();
    for (const c of this._all_children()) if (c instanceof CanvasItem && c._visible) c._parent_visibility_changed();
    if (this._parent && this._parent._child_visibility_changed) this._parent._child_visibility_changed(this);
  }
  _parent_visibility_changed() {
    this._notify(NOTIFICATION_VISIBILITY_CHANGED);
    this._s_visibility_changed && this._s_visibility_changed.emit();
    for (const c of this._all_children()) if (c instanceof CanvasItem && c._visible) c._parent_visibility_changed();
  }
  show() { this.visible = true; }
  hide() { this.visible = false; }
  is_visible() { return this._visible; }
  is_visible_in_tree() {
    for (let n = this; n; n = n._parent) { if ((n instanceof CanvasItem || n instanceof CanvasLayer) && !n._visible) return false; if (n === SceneTree.root) return true; }
    return this._inside;
  }
  get modulate() { return this._modulate; }
  set modulate(c) { this._modulate = c instanceof Color ? c : new Color(c.r, c.g, c.b, c.a); }
  get self_modulate() { return this._self_modulate; }
  set self_modulate(c) { this._self_modulate = c instanceof Color ? c : new Color(c.r, c.g, c.b, c.a); }
  get material() { return this._material; }
  set material(m) { this._material = m; this.queue_redraw(); }
  queue_redraw() { this._redraw = true; }
  update() { this._redraw = true; }
  // Локальное преобразование (Control/Node2D переопределяют).
  get_transform() { return new Transform2D(); }
  get_global_transform() {
    let t = this.get_transform();
    for (let p = this._parent; p; p = p._parent) {
      if (this.top_level) break;
      if (p instanceof CanvasLayer) { t = p.get_layer_transform().mul(t); break; }
      if (p instanceof CanvasItem) { t = p.get_transform().mul(t); if (p.top_level) break; }
    }
    return t;
  }
  get_global_transform_with_canvas() { return this.get_global_transform(); }
  set_notify_transform(on) {
    this._notify_xf = on;
    if (on) { SceneTree._xf_watch.add(this); this._xf_last = this._inside ? this.get_global_transform() : null; }
    else SceneTree._xf_watch.delete(this);
  }
  is_transform_notification_enabled() { return !!this._notify_xf; }
  get_canvas_transform() { return new Transform2D(); }
  get_viewport_transform() { return new Transform2D(); }
  get_global_mouse_position() { return SceneTree.root.get_mouse_position(); }
  get_local_mouse_position() { return this.get_global_transform().affine_inverse().xform(SceneTree.root.get_mouse_position()); }
  get_viewport_rect() { return SceneTree.root.get_visible_rect(); }
  make_input_local(ev) { return ev.xformed_by(this.get_global_transform().affine_inverse()); }
  // --- команды рисования (вызываются из _draw)
  _cmd(c) { if (this._cmds) { c.xf = this._dxf; this._cmds.push(c); } }
  draw_set_transform(pos, rot = 0, scale = null) {
    this._dxf = (pos.x === 0 && pos.y === 0 && rot === 0 && (!scale || (scale.x === 1 && scale.y === 1))) ? null
      : Transform2D.compose(pos.x, pos.y, rot, scale ? scale.x : 1, scale ? scale.y : 1);
  }
  draw_set_transform_matrix(m) { this._dxf = m; }
  draw_rect(rect, color, filled = true, width = -1) { this._cmd({ k: 'rect', r: rect.clone(), c: color, filled, w: width }); }
  draw_circle(pos, radius, color, filled = true, width = -1) { this._cmd({ k: 'circle', p: pos.clone(), rad: radius, c: color, filled, w: width }); }
  draw_line(a, b, color, width = -1) { this._cmd({ k: 'line', pts: [a.clone(), b.clone()], c: color, w: width }); }
  draw_polyline(pts, color, width = -1, _aa = false) { this._cmd({ k: 'line', pts: pts.map((p) => p.clone()), c: color, w: width }); }
  draw_arc(center, radius, a0, a1, n, color, width = -1) {
    const pts = [];
    for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / (n - 1); pts.push(new Vector2(center.x + Math.cos(a) * radius, center.y + Math.sin(a) * radius)); }
    this._cmd({ k: 'line', pts, c: color, w: width });
  }
  draw_colored_polygon(pts, color) { this._cmd({ k: 'poly', pts: pts.map((p) => p.clone()), c: color }); }
  draw_polygon(pts, colors) { this._cmd({ k: 'poly', pts: pts.map((p) => p.clone()), c: colors[0], cs: colors.length > 1 ? colors : null }); }
  draw_texture_rect(tex, rect, tile = false, modulate = null, transpose = false) {
    if (!tex) return;
    this._cmd({ k: 'tex', t: tex, r: rect.clone(), c: modulate || Color.WHITE, tile, transpose });
  }
  draw_texture(tex, pos, modulate = null) {
    if (!tex) return;
    this._cmd({ k: 'tex', t: tex, r: new Rect2(pos.x, pos.y, tex.get_width(), tex.get_height()), c: modulate || Color.WHITE });
  }
  draw_texture_rect_region(tex, rect, src, modulate = null) {
    if (!tex) return;
    this._cmd({ k: 'tex', t: tex, r: rect.clone(), src: src.clone(), c: modulate || Color.WHITE });
  }
  draw_style_box(sb, rect) { if (sb) this._cmd({ k: 'sb', sb, r: rect.clone() }); }
  // Текст: шрифт — Font (gd/font.js); pos — базовая линия слева.
  draw_string(font, pos, text, align = 0, width = -1, size = 16, color = null) {
    this._cmd({ k: 'text', font, p: pos.clone(), s: String(text), align, width, size, c: color || Color.WHITE, ol: 0 });
  }
  draw_string_outline(font, pos, text, align = 0, width = -1, size = 16, outline = 1, color = null) {
    this._cmd({ k: 'text', font, p: pos.clone(), s: String(text), align, width, size, c: color || Color.WHITE, ol: outline, only_outline: true });
  }
  // Встроенное рисование класса (Label, Button, ColorRect…): до _draw скрипта, как NOTIFICATION_DRAW в Godot.
  _draw_builtin() {}
  _rebuild_cmds() {
    this._cmds = [];
    this._dxf = null;
    this._draw_builtin();
    this._dxf = null;
    if (this._draw) this._draw();
    this._dxf = null;
    if (this._s_draw) this._s_draw.emit(); // сигнал draw — после NOTIFICATION_DRAW, как в Godot
    this._dxf = null;
    const c = this._cmds;
    this._cmds = null;
    this._redraw = false;
    return c;
  }
  _on_freed() { if (this._gos) { for (const g of this._gos) g.destroy && g.destroy(); this._gos = null; } if (this._render_free) this._render_free(); }
}
lazySignals(CanvasItem, ['visibility_changed', 'draw', 'item_rect_changed', 'hidden']);

// Node2D: position/rotation/scale/skew.
export class Node2D extends CanvasItem {
  constructor() {
    super();
    this._pos = new Vector2(); this.rotation = 0; this._scale = new Vector2(1, 1);
  }
  get position() { return this._pos; }
  set position(v) { this._pos = Vector2.from(v); }
  get scale() { return this._scale; }
  set scale(v) { this._scale = typeof v === 'number' ? new Vector2(v, v) : Vector2.from(v); }
  get rotation_degrees() { return this.rotation * 180 / Math.PI; }
  set rotation_degrees(d) { this.rotation = d * Math.PI / 180; }
  get_transform() { return Transform2D.compose(this._pos.x, this._pos.y, this.rotation, this._scale.x, this._scale.y); }
  get global_position() { return this.get_global_transform().get_origin(); }
  set global_position(v) {
    const p = this._parent && this._parent.get_global_transform ? this._parent.get_global_transform() : new Transform2D();
    this._pos = p.affine_inverse().xform(v);
  }
  to_local(p) { return this.get_global_transform().affine_inverse().xform(p); }
  to_global(p) { return this.get_global_transform().xform(p); }
}

export class CanvasLayer extends Node {
  constructor() { super(); this.layer = 1; this._visible = true; this.follow_viewport_enabled = false; this.offset = new Vector2(); this.rotation = 0; this.scale = new Vector2(1, 1); }
  get visible() { return this._visible; }
  set visible(v) {
    v = !!v; if (v === this._visible) return; this._visible = v;
    // Godot: дочерние CanvasItem получают VISIBILITY_CHANGED (is_visible_in_tree учитывает слой).
    for (const c of this._all_children()) if (c instanceof CanvasItem && c._visible) c._parent_visibility_changed();
    this._s_visibility_changed && this._s_visibility_changed.emit();
  }
  show() { this.visible = true; }
  hide() { this.visible = false; }
  is_visible() { return this._visible; }
  get_layer_transform() { return Transform2D.compose(this.offset.x, this.offset.y, this.rotation, this.scale.x, this.scale.y); }
  get_final_transform() { return this.get_layer_transform(); }
}
lazySignals(CanvasLayer, ['visibility_changed']);

// Timer (узел)
export class Timer extends Node {
  constructor() {
    super();
    this.wait_time = 1; this.one_shot = false; this.autostart = false; this.paused = false; this.time_left = 0; this._running = false;
    this.ignore_time_scale = false;
    this.timeout = new Signal();
  }
  _ready() { if (this.autostart) this.start(); }
  start(t = -1) { if (t > 0) this.wait_time = t; this.time_left = this.wait_time; this._running = true; }
  stop() { this._running = false; this.time_left = 0; }
  is_stopped() { return !this._running; }
  _process(delta) {
    if (!this._running || this.paused) return;
    this.time_left -= delta;
    if (this.time_left <= 0) {
      if (this.one_shot) { this._running = false; this.time_left = 0; } else this.time_left += this.wait_time;
      this.timeout.emit();
    }
  }
}
