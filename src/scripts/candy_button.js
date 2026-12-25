// Порт scripts/candy_button.gd (class_name CandyButton extends Button): круглая кнопка-картинка (PNG 256, круг 240).
// Сама Button пустая (тип темы CandyButton — пустые StyleBox); icon забирает лицо Face (TextureRect), под ним SoftShadow.
// Нажата — лицо и значки ×0,92, тень вдвое ближе; выключена — лицо 45 %, без тени; отпускание — с отскоком (JuiceConfig).
import { Button, TextureRect, EXPAND_IGNORE_SIZE, STRETCH_SCALE, MOUSE_FILTER_IGNORE, DRAW_PRESSED, DRAW_HOVER_PRESSED } from '../gd/control.js';
import { INTERNAL_MODE_FRONT } from '../gd/node.js';
import { TRANS_QUAD, TRANS_SINE, EASE_OUT, EASE_IN_OUT } from '../gd/tween.js';
import { register_script } from '../gd/scene.js';
import { Vector2 } from '../gd/math.js';
import { Color } from '../core/color.js';
import { GameState } from '../autoload/game_state.js';
import { SoftShadow } from './soft_shadow.js';
import { JUICE } from './juice_config.js';

const TEXTURE_FILTER_LINEAR_WITH_MIPMAPS = 4;
const V1 = (k) => new Vector2(k, k);

export class CandyButton extends Button {
  static _gd_class = 'Button';
  static FACE_OVERSCAN = 256.0 / 240.0;
  static FACE_SHAPE = new Vector2(236.0 / 256.0, 240.0 / 256.0);
  static SHADOW_OFFSET = 0.045;
  static SHADOW_BLUR = 0.04;
  static SHADOW_STRENGTH = 0.38;
  static PRESS_SCALE = 0.92;
  static PRESS_NEAR = 0.5;
  static PRESS_TIME = 0.07;
  static DISABLED_ALPHA = 0.45;
  static BADGE_SHIFT = 0.36;
  static BADGE_OVERSCAN = 256.0 / 240.0;
  static BADGE_SHADOW_OFFSET = 3.0;
  static BADGE_SHADOW_BLUR = 3.0;
  static BADGE_SHADOW_STRENGTH = 0.35;

  constructor() {
    super();
    this.face = null;
    this.face_shadow = null;
    this.looks_pressed = false;
    this.looks_disabled = false;
    this._tween = null;
    this._hop = 0.0;
  }

  _ready() {
    const C = CandyButton;
    const face = new TextureRect();
    this.face = face;
    face.name = 'Face';
    face.texture = this.icon;
    this.icon = null;
    face.expand_mode = EXPAND_IGNORE_SIZE;
    face.stretch_mode = STRETCH_SCALE;
    face.texture_filter = TEXTURE_FILTER_LINEAR_WITH_MIPMAPS;
    face.mouse_filter = MOUSE_FILTER_IGNORE;
    this.add_child(face, false, INTERNAL_MODE_FRONT);
    this.face_shadow = SoftShadow.attach(face, C.FACE_SHAPE, 1.0, new Vector2(), 0.0, C.SHADOW_STRENGTH);
    for (const b of this.badges()) {
      b.texture_filter = TEXTURE_FILTER_LINEAR_WITH_MIPMAPS;
      b.mouse_filter = MOUSE_FILTER_IGNORE;
      SoftShadow.attach(b, b.get_meta('badge_shape', V1(240.0 / 256.0)), Number(b.get_meta('badge_round', 1.0)),
        new Vector2(0.0, C.BADGE_SHADOW_OFFSET), C.BADGE_SHADOW_BLUR, C.BADGE_SHADOW_STRENGTH);
    }
    this.resized.connect(() => this._layout(), this);
    this._layout();
    this._sync_look(true);
  }

  set_face(tex) { this.face.texture = tex; }
  diameter() { return Math.min(this.size.x, this.size.y); }
  badges() { return this.get_children().filter((c) => c instanceof TextureRect && c.has_meta('badge_d')); }

  _layout() {
    const C = CandyButton, d = this.diameter(), sz = this.size;
    const t = V1(d * C.FACE_OVERSCAN);
    this.face.size = t;
    this.face.position = sz.sub(t).mul(0.5).sub(new Vector2(0, this._hop));
    this.face.pivot_offset = t.mul(0.5);
    this.face_shadow.offset = new Vector2(0.0, d * C.SHADOW_OFFSET);
    this.face_shadow.blur = d * C.SHADOW_BLUR;
    this.face_shadow.refresh();
    const c = sz.mul(0.5).add(new Vector2(1, -1).mul(d * C.BADGE_SHIFT));
    for (const b of this.badges()) {
      const bs = V1(Number(b.get_meta('badge_d')) * C.BADGE_OVERSCAN);
      b.size = bs;
      b.position = c.sub(bs.mul(0.5)).sub(new Vector2(0, this._hop));
      b.pivot_offset = sz.mul(0.5).sub(b.position); // сжатие — вокруг центра кнопки
    }
  }

  // Подъём лица и значков над местом, px (Fx.hop); тень остаётся.
  set_hop(v) {
    const dv = v - this._hop;
    this._hop = v;
    this.face.position = new Vector2(this.face.position.x, this.face.position.y - dv);
    for (const b of this.badges()) {
      b.position = new Vector2(b.position.x, b.position.y - dv);
      b.pivot_offset = new Vector2(b.pivot_offset.x, b.pivot_offset.y + dv);
    }
  }
  hop_height() { return this._hop; }

  // Перерисовка Button = сменилось состояние: сверить вид лица и тени.
  _draw() { this.call_deferred(() => this._sync_look()); }

  _sync_look(instant = false) {
    const C = CandyButton;
    if (this.face == null) return;
    const mode = this.get_draw_mode();
    const dis = this.disabled;
    const pr = !dis && (mode === DRAW_PRESSED || mode === DRAW_HOVER_PRESSED);
    if (!instant && pr === this.looks_pressed && dis === this.looks_disabled) return;
    const released = this.looks_pressed && !pr && !dis;
    this.looks_pressed = pr;
    this.looks_disabled = dis;
    this.face.modulate = new Color(1, 1, 1, dis ? C.DISABLED_ALPHA : 1.0);
    this.face_shadow.visible = !dis;
    const k = V1(pr ? C.PRESS_SCALE : 1.0);
    const near = pr ? C.PRESS_NEAR : 1.0;
    if (this._tween && this._tween.is_valid()) this._tween.kill();
    if (instant || !this.is_inside_tree()) {
      this.face.scale = k.clone();
      this.face_shadow.near = near;
      for (const b of this.badges()) b.scale = k.clone();
      return;
    }
    this._tween = this.create_tween().set_parallel();
    this._tween.tween_property(this.face_shadow, 'near', near, C.PRESS_TIME);
    const nodes = [this.face, ...this.badges()];
    if (released) { CandyButton.tween_release(this._tween, nodes); return; }
    for (const n of nodes) this._tween.tween_property(n, 'scale', k.clone(), C.PRESS_TIME).set_trans(TRANS_QUAD).set_ease(EASE_OUT);
  }

  // Отпускание (14.6d): из нажатого до ×button_release_peak за 45 % button_release_time и обратно до ×1. Общее с PillButton.
  static tween_release(tw, nodes) {
    const c = JUICE;
    if (GameState.reduce_motion || c.button_release_peak <= 1.0 || c.button_release_time <= 0.0) {
      for (const n of nodes) tw.tween_property(n, 'scale', V1(1), CandyButton.PRESS_TIME).set_trans(TRANS_QUAD).set_ease(EASE_OUT);
      return;
    }
    const peak = V1(c.button_release_peak);
    const up = c.button_release_time * 0.45;
    const down = c.button_release_time - up;
    for (const n of nodes) {
      tw.tween_property(n, 'scale', peak.clone(), up).set_trans(TRANS_QUAD).set_ease(EASE_OUT);
      tw.tween_property(n, 'scale', V1(1), down).from(peak.clone()).set_delay(up).set_trans(TRANS_SINE).set_ease(EASE_IN_OUT);
    }
  }
}
register_script('res://scripts/candy_button.gd', CandyButton);
