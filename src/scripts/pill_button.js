// Порт scripts/pill_button.gd (class_name PillButton extends Button): «мармеладная таблетка» с текстом.
// Тело — ColorRect с shaders/block.gdshader (одна «клетка» высотой с кнопку, тень darken(цвет, 0,6) 35 %);
// подпись — внутренние Label Caption/SubCaption (Button свой текст не рисует: цвета шрифта темы прозрачные).
// Нажата — лицо ×0,95, тень вдвое ближе; выключена — 45 %, без тени; отпускание — CandyButton.tween_release.
import { Button, Control, ColorRect, Label, MOUSE_FILTER_IGNORE, HORIZONTAL_ALIGNMENT_CENTER, HORIZONTAL_ALIGNMENT_LEFT,
  VERTICAL_ALIGNMENT_CENTER, DRAW_PRESSED, DRAW_HOVER_PRESSED } from '../gd/control.js';
import { INTERNAL_MODE_FRONT, NOTIFICATION_THEME_CHANGED, NOTIFICATION_TRANSLATION_CHANGED } from '../gd/node.js';
import { ShaderMaterial, preload } from '../gd/resources.js';
import { TRANS_QUAD, EASE_OUT } from '../gd/tween.js';
import { register_script } from '../gd/scene.js';
import { Vector2 } from '../gd/math.js';
import { Color } from '../core/color.js';
import { tr, TranslationServer } from '../core/i18n.js';
import { CandyButton } from './candy_button.js';

let _shader = null;
const SHADER = () => _shader || (_shader = preload('res://shaders/block.gdshader'));

export const Tone = { GREEN: 0, RED: 1, LIGHT: 2, GOLD: 3 };
// Цвет таблетки, «чернила» (обводка и тень текста), цвет текста.
const TONES = {
  [Tone.GREEN]: [Color.html('#2FCF78'), Color.html('#12733F'), new Color(1, 1, 1)],
  [Tone.RED]: [Color.html('#FF5A4E'), Color.html('#A3163A'), new Color(1, 1, 1)],
  [Tone.LIGHT]: [Color.html('#EEE8FF'), Color.html('#6A42E4'), Color.html('#6A42E4')],
  [Tone.GOLD]: [Color.html('#FFC21A'), Color.html('#A85400'), new Color(1, 1, 1)],
};

export class PillButton extends Button {
  static _gd_class = 'Button';
  static Tone = Tone;
  static TONES = TONES;
  static DEPTH_K = 0.1;
  static SHADOW_K = 9.0 / 110.0;
  static BLUR_K = 10.0 / 110.0;
  static SHADOW_ALPHA = 0.35;
  static SHADOW_DARK = 0.6;
  static OUTLINE_K = 0.12;
  static TEXT_SHADOW_Y = 3;
  static TEXT_SHADOW_ALPHA = 0.47;
  static PRESSED_SCALE = 0.95;
  static DISABLED_ALPHA = 0.45;
  static FIT_PAD_K = 0.25;
  static MIN_FONT_K = 0.75;
  static SUB_K = 30.0 / 64.0;
  static TWO_LINE_Y = new Vector2(0.37, 0.74);

  constructor() {
    super();
    this._tone = Tone.GREEN;
    this._subtitle = '';
    this.looks_pressed = false;
    this.looks_disabled = false;
    this._near = 1.0;
    this._mat = null;
    this._tween = null;
    this._caption_src = '';
    // Порт (сессия 44): нижний предел ужатия подписи — своя доля у кнопки; PriceButton ужимает длинную цену сильнее.
    this.min_font_k = PillButton.MIN_FONT_K;
    // _init
    this.theme_type_variation = 'PillButton';
    const face = new Control();
    this.face = face;
    face.name = 'Face';
    face.mouse_filter = MOUSE_FILTER_IGNORE;
    const m = new ShaderMaterial();
    this._mat = m;
    m.shader = SHADER();
    m.set_shader_parameter('cells', new Vector2(1, 1));
    m.set_shader_parameter('radius', 0.5);
    m.set_shader_parameter('gap', 0.0);
    m.set_shader_parameter('depth', PillButton.DEPTH_K);
    m.set_shader_parameter('seams', 0.0);
    m.set_shader_parameter('flash', 0.0);
    m.set_shader_parameter('px', 1.0);
    const body = new ColorRect();
    this.body = body;
    body.name = 'Body';
    body.mouse_filter = MOUSE_FILTER_IGNORE;
    body.material = m;
    face.add_child(body);
    const mk = (name, visible) => {
      const l = new Label();
      l.name = name;
      l.mouse_filter = MOUSE_FILTER_IGNORE;
      l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER;
      l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER;
      l.auto_translate = false; // переводит сама кнопка (atr) / владелец (subtitle)
      l.visible = visible;
      face.add_child(l);
      return l;
    };
    this.caption = mk('Caption', true);
    this.sub_caption = mk('SubCaption', false);
  }

  get tone() { return this._tone; }
  set tone(v) { this._tone = v | 0; this._apply_tone(); }
  // Вторая строка (уже переведённая); пусто — её нет.
  get subtitle() { return this._subtitle; }
  set subtitle(v) { this._subtitle = String(v ?? ''); if (this.is_node_ready()) this._sync_caption(); }
  // Множитель смещения тени: 1 — обычная, 0,5 — нажата. Твинится.
  get near() { return this._near; }
  set near(v) { this._near = v; if (this._mat) this._mat.set_shader_parameter('shadow_offset', new Vector2(0.0, PillButton.SHADOW_K * this.size.y * v)); }

  atr(s) { return this.auto_translate ? tr(s) : s; }

  _ready() {
    this.add_child(this.face, false, INTERNAL_MODE_FRONT);
    this.resized.connect(() => this.refresh(), this);
    TranslationServer.changed.connect(() => this._notification(NOTIFICATION_TRANSLATION_CHANGED), this);
    this._apply_tone();
    this.refresh();
    this._sync_caption();
    this._sync_look(true);
  }

  // Тело, подпись и тень под нынешний размер кнопки.
  refresh() {
    if (this.face == null) return;
    const P = PillButton, sz = this.size, h = sz.y;
    this.face.size = sz.clone();
    this.face.pivot_offset = sz.mul(0.5);
    const m = Math.ceil(h * (P.BLUR_K * 3.0 + P.SHADOW_K));
    this.body.position = new Vector2(-m, -m);
    this.body.size = sz.add(new Vector2(m, m).mul(2));
    this._mat.set_shader_parameter('rect_size', sz.clone());
    this._mat.set_shader_parameter('margin', m);
    this._mat.set_shader_parameter('cell', Math.max(h, 1.0));
    this._mat.set_shader_parameter('num_center', sz.mul(0.5));
    this._mat.set_shader_parameter('shadow_blur', P.BLUR_K * h);
    this._place_captions();
    this.near = this._near; // смещение тени — от новой высоты
    if (this.is_node_ready()) this._sync_caption();
  }

  _apply_tone() {
    if (this.body == null) return;
    const P = PillButton, t = TONES[this._tone] || TONES[Tone.GREEN];
    this.body.color = t[0];
    const ink = t[1];
    const sh = t[0].darkened(P.SHADOW_DARK);
    sh.a = P.SHADOW_ALPHA;
    this._mat.set_shader_parameter('shadow_color', sh);
    const tsh = ink.clone ? ink.clone() : new Color(ink.r, ink.g, ink.b, ink.a);
    tsh.a = this._tone !== Tone.LIGHT ? P.TEXT_SHADOW_ALPHA : 0.0;
    for (const l of [this.caption, this.sub_caption]) {
      l.add_theme_color_override('font_color', t[2]);
      l.add_theme_color_override('font_outline_color', ink);
      l.add_theme_color_override('font_shadow_color', tsh);
    }
    if (this.is_node_ready()) { this._sync_caption(); this._sync_look(true); }
  }

  // Подпись — шрифтом темы кнопки, переведённым текстом, размером caption_size; вторая строка — от SUB_K.
  _sync_caption() {
    const font = this.get_theme_font('font');
    const light = this._tone === Tone.LIGHT;
    const base = this.get_theme_font_size('font_size');
    this._caption_src = this.text;
    this.caption.text = this.atr(this.text);
    this._style_caption(this.caption, font, PillButton.caption_size(font, this.caption.text, base, light, this.size, this.min_font_k), light);
    this.sub_caption.text = this._subtitle;
    this.sub_caption.visible = this._subtitle !== '';
    this._style_caption(this.sub_caption, font, PillButton.caption_size(font, this._subtitle, PillButton.sub_size(base), light, this.size), light);
    this._place_captions();
  }
  static sub_size(base) { return Math.round(base * PillButton.SUB_K); }

  _style_caption(l, font, fs, light) {
    const o = PillButton.outline_for(fs, light);
    l.add_theme_font_override('font', font);
    l.add_theme_font_size_override('font_size', fs);
    l.add_theme_constant_override('outline_size', o);
    l.add_theme_constant_override('shadow_outline_size', o);
    l.add_theme_constant_override('shadow_offset_x', 0);
    l.add_theme_constant_override('shadow_offset_y', PillButton.TEXT_SHADOW_Y);
  }

  // Одна строка — по центру лица; две — центры на TWO_LINE_Y высоты лица.
  _place_captions() {
    const P = PillButton, sz = this.size;
    const fh = sz.y * (1.0 - P.DEPTH_K);
    if (this._subtitle === '') {
      this.caption.position = new Vector2();
      this.caption.size = new Vector2(sz.x, fh);
      return;
    }
    const c1 = P.TWO_LINE_Y.x * fh, c2 = P.TWO_LINE_Y.y * fh, half2 = fh - c2;
    this.caption.position = new Vector2();
    this.caption.size = new Vector2(sz.x, 2.0 * c1);
    this.sub_caption.position = new Vector2(0.0, c2 - half2);
    this.sub_caption.size = new Vector2(sz.x, 2.0 * half2);
  }

  // Размер подписи: fs темы, а не влезает без FIT_PAD_K·h с каждой стороны — меньше шагом 2, не меньше min_k·fs
  // (по умолчанию MIN_FONT_K).
  static caption_size(font, s, fs, light, box, min_k = PillButton.MIN_FONT_K) {
    if (box.x <= 0.0 || box.y <= 0.0 || font == null) return fs;
    const room = box.x - 2.0 * PillButton.FIT_PAD_K * box.y;
    const lo = Math.ceil(fs * min_k);
    let out = fs;
    while (out - 2 >= lo && font.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, out).x + PillButton.outline_for(out, light) > room) out -= 2;
    return out;
  }
  static outline_for(fs, light) { return light ? 0 : Math.round(2.0 * PillButton.OUTLINE_K * fs); }

  _draw() { this.call_deferred(() => this._sync_look()); }

  _sync_look(instant = false) {
    const P = PillButton, C = CandyButton;
    if (this.face == null) return;
    if (this.text !== this._caption_src) this._sync_caption();
    const mode = this.get_draw_mode();
    const dis = this.disabled;
    const pr = !dis && (mode === DRAW_PRESSED || mode === DRAW_HOVER_PRESSED);
    if (!instant && pr === this.looks_pressed && dis === this.looks_disabled) return;
    const released = this.looks_pressed && !pr && !dis;
    this.looks_pressed = pr;
    this.looks_disabled = dis;
    this.face.modulate = new Color(1, 1, 1, dis ? P.DISABLED_ALPHA : 1.0);
    this._set_shadow_alpha(dis ? 0.0 : P.SHADOW_ALPHA);
    const k = pr ? P.PRESSED_SCALE : 1.0;
    const n = pr ? C.PRESS_NEAR : 1.0;
    if (this._tween && this._tween.is_valid()) this._tween.kill();
    if (instant || !this.is_inside_tree()) { this.face.scale = new Vector2(k, k); this.near = n; return; }
    this._tween = this.create_tween().set_parallel();
    this._tween.tween_property(this, 'near', n, C.PRESS_TIME);
    if (released) { CandyButton.tween_release(this._tween, [this.face]); return; }
    this._tween.tween_property(this.face, 'scale', new Vector2(k, k), C.PRESS_TIME).set_trans(TRANS_QUAD).set_ease(EASE_OUT);
  }

  _set_shadow_alpha(a) {
    const s = this._mat.get_shader_parameter('shadow_color');
    this._mat.set_shader_parameter('shadow_color', new Color(s.r, s.g, s.b, a));
  }

  _notification(what) {
    if ((what === NOTIFICATION_THEME_CHANGED || what === NOTIFICATION_TRANSLATION_CHANGED) && this.caption != null) this._sync_caption();
  }
}
register_script('res://scripts/pill_button.gd', PillButton);
