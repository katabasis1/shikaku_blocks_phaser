// PackedScene (instantiate по данным tscn2js), Window (корень: размер видимой области, мышь, set_input_as_handled),
// реестр типов узлов и скриптов. Порядок как в SceneState::instantiate: создать -> свойства -> add_child -> группы.
import { Node, CanvasItem, Node2D, CanvasLayer, Timer, SceneTree } from './node.js';
import { Signal } from '../core/signal.js';
import { Color } from '../core/color.js';
import { Vector2, Rect2, Transform2D } from './math.js';
import { Resource, StyleBoxFlat, StyleBoxEmpty, ShaderMaterial, Gradient, GradientTexture2D, Theme, CanvasItemMaterial, load, register_res } from './resources.js';
import { Control, Container, BoxContainer, VBoxContainer, HBoxContainer, MarginContainer, PanelContainer, CenterContainer, ScrollContainer,
  ColorRect, Panel, TextureRect, Label, Button } from './control.js';
import { AnimationPlayer, Animation, AnimationLibrary } from './anim.js';

export const NODE_TYPES = { Node, CanvasItem, Node2D, CanvasLayer, Timer, Control, Container, BoxContainer, VBoxContainer, HBoxContainer,
  MarginContainer, PanelContainer, CenterContainer, ScrollContainer, ColorRect, Panel, TextureRect, Label, Button, AnimationPlayer };
export function register_node_type(name, cls) { NODE_TYPES[name] = cls; }
const RES_TYPES = { StyleBoxFlat, StyleBoxEmpty, ShaderMaterial, Gradient, GradientTexture2D, Theme, CanvasItemMaterial, Animation, AnimationLibrary };

// Скрипты: путь .gd -> класс JS. Класс должен наследовать нужный тип узла (как extends в GDScript).
const SCRIPTS = new Map();
export function register_script(path, cls) { SCRIPTS.set(path, cls); cls._script_path = path; }
export function get_script(path) { return SCRIPTS.get(path) || null; }

function val(v, ctx) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map((x) => val(x, ctx));
  switch (v.$) {
    case 'V': return new Vector2(v.x, v.y);
    case 'C': return new Color(v.r, v.g, v.b, v.a);
    case 'R': return new Rect2(v.x, v.y, v.w, v.h);
    case 'NP': return v.p;
    case 'X': return ctx.ext(v.id);
    case 'S': return ctx.sub(v.id);
    default: { const o = {}; for (const k of Object.keys(v)) o[k] = val(v[k], ctx); return o; }
  }
}

// Применить свойство из tscn/tres к объекту (узлу или ресурсу).
export function apply_prop(o, k, v) {
  const i = k.indexOf('/');
  if (i > 0) {
    const g = k.slice(0, i), n = k.slice(i + 1);
    switch (g) {
      case 'theme_override_colors': o.add_theme_color_override(n, v); return;
      case 'theme_override_constants': o.add_theme_constant_override(n, v); return;
      case 'theme_override_font_sizes': o.add_theme_font_size_override(n, v); return;
      case 'theme_override_fonts': o.add_theme_font_override(n, v); return;
      case 'theme_override_styles': o.add_theme_stylebox_override(n, v); return;
      case 'theme_override_icons': o.add_theme_icon_override(n, v); return;
      case 'metadata': o.set_meta(n, v); return;
      case 'shader_parameter': o.set_shader_parameter(n, v); return;
      case 'libraries': if (o.add_animation_library) { o.add_animation_library(n, v); return; } break;
    }
  }
  if (k === 'libraries' && o.add_animation_library) { for (const [n, lib] of Object.entries(v)) o.add_animation_library(n, lib); return; }
  if (k === 'script' || k === 'layout_mode' || k === 'anchors_preset' || k === 'resource_local_to_scene') { if (k !== 'script') o[k] = v; return; }
  o[k] = v;
}

function make_resource(type, props, ctx) {
  const cls = RES_TYPES[type];
  if (!cls) { console.error('scene: unknown resource type ' + type); return null; }
  const r = new cls();
  if (r.from_data) { r.from_data(props, (x) => val(x, ctx)); return r; }
  for (const [k, raw] of Object.entries(props)) apply_prop(r, k, val(raw, ctx));
  return r;
}

export class PackedScene extends Resource {
  constructor(data) { super(); this.data = data; this.resource_path = data.path; this._shared = null; }
  can_instantiate() { return true; }
  get_state() { return this; }
  _ctx(local) {
    const d = this.data;
    const subs = local;
    const ctx = {
      ext: (id) => { const e = d.ext[id]; if (!e) return null; if (e[0] === 'Script') return get_script(e[1]); return load(e[1]); },
      sub: (id) => {
        if (subs.has(id)) return subs.get(id);
        const s = d.sub[id]; if (!s) return null;
        // Общие (не local_to_scene) подресурсы живут в PackedScene, локальные — свои у каждого экземпляра.
        const shared = this._shared || (this._shared = new Map());
        const local_to_scene = s[1] && s[1].resource_local_to_scene;
        if (!local_to_scene && shared.has(id)) return shared.get(id);
        const r = make_resource(s[0], s[1], ctx);
        if (local_to_scene) subs.set(id, r); else shared.set(id, r);
        return r;
      },
    };
    return ctx;
  }
  instantiate() {
    const d = this.data;
    const ctx = this._ctx(new Map());
    const byPath = new Map();
    let root = null;
    for (const [name, type, parent, inst, props] of d.nodes) {
      let node;
      if (inst) {
        const ps = ctx.ext(inst && inst.$ === 'X' ? inst.id : inst); // tscn2js пишет X("id")
        if (!ps || typeof ps.instantiate !== 'function') throw new Error(`scene ${d.path}: instance ${JSON.stringify(inst)} not found`);
        node = ps.instantiate();
      } else {
        const scr = props.script ? val(props.script, ctx) : null;
        const cls = scr || NODE_TYPES[type];
        if (!cls) { console.error(`scene ${d.path}: unknown node type ${type}`); node = new Node(); } else node = new cls();
      }
      node.name = name;
      for (const [k, raw] of Object.entries(props)) { if (k === 'script') continue; apply_prop(node, k, val(raw, ctx)); }
      if (parent === null) { root = node; byPath.set('.', node); }
      else {
        const p = byPath.get(parent) || root.get_node_or_null(parent);
        p.add_child(node);
        byPath.set(parent === '.' ? name : parent + '/' + name, node);
        node.owner = root;
        if (node.unique_name_in_owner) (root._uniq || (root._uniq = new Map())).set(name, node);
      }
    }
    // группы — отдельным проходом (6-й элемент кортежа), до входа в дерево, как в Godot
    d.nodes.forEach((n, i) => { const g = n[5]; if (g && g.length) { const node = i === 0 ? root : byPath.get(n[2] === '.' ? n[0] : n[2] + '/' + n[0]); for (const x of g) node.add_to_group(x); } });
    for (const [sig, from, to, method, flags, binds] of d.conn || []) {
      const a = root.get_node(from), b = root.get_node(to);
      const fn = binds && binds.length ? (...args) => b[method](...args, ...binds) : (...args) => b[method](...args);
      a[sig].connect(fn, b, (flags & 4) !== 0);
    }
    root.scene_file_path = d.path;
    return root;
  }
}

// Ресурс .tres из scenes_data (Theme и пр.).
export function make_tres(data) {
  const ctx = new PackedScene({ path: data.path, ext: data.ext || {}, sub: data.sub || {}, nodes: [] })._ctx(new Map());
  const scr = data.res && data.res.script ? val(data.res.script, ctx) : null;
  const r = scr ? new scr() : make_resource(data.rtype, {}, ctx);
  if (r instanceof Theme) {
    for (const [k, raw] of Object.entries(data.res || {})) {
      const v = val(raw, ctx);
      if (k === 'default_font') r.default_font = v;
      else if (k === 'default_font_size') r.default_font_size = v;
      else if (k === 'default_base_scale') r.default_base_scale = v;
      else r.items.set(k, v);
    }
  } else for (const [k, raw] of Object.entries(data.res || {})) { if (k !== 'script') apply_prop(r, k, val(raw, ctx)); }
  r.resource_path = data.path;
  return r;
}
export function register_scene_data(data) {
  if (data.type === 'scene') register_res(data.path, () => new PackedScene(data));
  else register_res(data.path, () => make_tres(data));
}

// ------------------------------------------------------------------------------------------------- Window (root)
// Window.content_scale_mode: DISABLED, CANVAS_ITEMS (project.godot window/stretch/mode), VIEWPORT — 2D рисуется
// в базовом разрешении (root.size единиц = столько же пикселей) и растягивается на холст (Quality: низкое).
export const CONTENT_SCALE_MODE_DISABLED = 0, CONTENT_SCALE_MODE_CANVAS_ITEMS = 1, CONTENT_SCALE_MODE_VIEWPORT = 2;
export class Window extends Node {
  static _gd_class = 'Window';
  constructor() {
    super();
    this._name = 'root';
    this.size = new Vector2(720, 1280); // видимая область в единицах игры (stretch canvas_items + expand)
    this.base_size = new Vector2(720, 1280);
    this.zoom = 1; // пикселей холста на единицу игры
    this._mouse = new Vector2(-1e6, -1e6);
    this._handled = false;
    this.size_changed = new Signal();
    this.focus_entered = new Signal(); this.focus_exited = new Signal();
    this.gui_embed_subwindows = false;
    this.content_scale_factor = 1;
    this.content_scale_mode = CONTENT_SCALE_MODE_CANVAS_ITEMS;
  }
  get_visible_rect() { return new Rect2(0, 0, this.size.x, this.size.y); }
  get_mouse_position() { return this._mouse.clone(); }
  set_input_as_handled() { this._handled = true; }
  is_input_handled() { return this._handled; }
  gui_get_focus_owner() { return null; }
  gui_release_focus() {}
  gui_is_dragging() { return false; }
  // Растяжение окна: canvas_items — масштаб zoom (px холста на единицу), viewport — 2D в базовом разрешении (1).
  get_final_transform() { const k = this.content_scale_mode === CONTENT_SCALE_MODE_VIEWPORT ? 1 : this.zoom; return new Transform2D(k, 0, 0, k, 0, 0); }
  get_screen_transform() { return null; }
  warp_mouse() {}
  // Изменение размера окна: пересчитать якоря всех Control верхнего уровня.
  _set_size(w, h) {
    if (w === this.size.x && h === this.size.y) return;
    this.size = new Vector2(w, h);
    const walk = (n) => {
      for (const c of n._all_children()) {
        if (c instanceof Control) c._size_changed();
        else walk(c);
      }
    };
    walk(this);
    this.size_changed.emit();
  }
}
