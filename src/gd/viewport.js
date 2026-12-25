// SubViewport + ViewportTexture (Godot): поддерево рисуется в текстуру (render.js, FBO), картинку берут через get_texture().
// Используется фоном (scenes/ui/background.gd, «Bake»): UPDATE_ONCE — перерисовать один раз и держать.
import { Node } from './node.js';
import { Texture2D } from './resources.js';
import { Vector2 } from './math.js';

export const UPDATE_DISABLED = 0, UPDATE_ONCE = 1, UPDATE_WHEN_VISIBLE = 2, UPDATE_WHEN_PARENT_VISIBLE = 3, UPDATE_ALWAYS = 4;
export const CLEAR_MODE_ALWAYS = 0, CLEAR_MODE_NEVER = 1, CLEAR_MODE_ONCE = 2;

export class ViewportTexture extends Texture2D {
  constructor(vp) { super('', null, 0, 0); this._vp = vp; this.key = '__vp' + this._rid; }
  get_width() { return this._vp.size.x; }
  get_height() { return this._vp.size.y; }
  get_size() { return new Vector2(this._vp.size.x, this._vp.size.y); }
}

export class SubViewport extends Node {
  static _gd_class = 'SubViewport';
  constructor() {
    super();
    this._size = new Vector2(512, 512);
    this.transparent_bg = false;
    this._update_mode = UPDATE_WHEN_VISIBLE;
    this.render_target_clear_mode = CLEAR_MODE_ALWAYS;
    this.disable_3d = true; this.handle_input_locally = false; this.gui_disable_input = true;
    this.canvas_item_default_texture_filter = 1;
    this._tex = new ViewportTexture(this);
    this._gl = null; // { fbo, tex, w, h } — render.js
  }
  // Godot: присвоение UPDATE_ONCE (даже повторное) просит ещё одну перерисовку — снимаем отметку «уже нарисован».
  get render_target_update_mode() { return this._update_mode; }
  set render_target_update_mode(v) { this._update_mode = v; if (v === UPDATE_ONCE) this._done = false; }
  get size() { return this._size; }
  set size(v) { this._size = new Vector2(Math.max(1, Math.round(v.x)), Math.max(1, Math.round(v.y))); }
  get_texture() { return this._tex; }
  get_visible_rect() { return { position: new Vector2(), size: this._size.clone() }; }
  _on_freed() { if (this._render_free) this._render_free(); }
}
