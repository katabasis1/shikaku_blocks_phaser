// Порт scenes/game/block.gd (class_name Block extends Control): прямоугольный блок — в лотке, в руке и на поле.
// Вид — шейдер «мармелад» (shaders/block.gdshader); тень рисует тот же шейдер в полях узла Shape (MARGIN_*).
// Анимации — на узле Visual, числа — theme/juice.tres (JUICE): hop, tilt, squash, refuse, rotate_cells (smear),
// close_number (галочка Visual/Check + волна света), merge (мозаика победы), slide_in (выезд в лоток), warn/crack.
// Твины эффектов — через Juice сцены (hit-stop их останавливает), вне игры — обычные (Juice.of -> null).
// Масштаб на экране: set_notify_transform -> NOTIFICATION_TRANSFORM_CHANGED (рантайм шлёт раз в кадр, до отрисовки).
import { Control, ColorRect, MOUSE_FILTER_IGNORE } from '../../gd/control.js';
import { SceneTree, NOTIFICATION_TRANSFORM_CHANGED } from '../../gd/node.js';
import { ShaderMaterial, preload } from '../../gd/resources.js';
import { register_script } from '../../gd/scene.js';
import { Vector2, lerpf, deg_to_rad } from '../../gd/math.js';
import { EASE_IN, EASE_IN_OUT, EASE_OUT, TRANS_BACK, TRANS_CUBIC, TRANS_QUAD, TRANS_SINE } from '../../gd/tween.js';
import { Color } from '../../core/color.js';
import { GameState } from '../../autoload/game_state.js';
import { JUICE } from '../../scripts/juice_config.js';
import { Palette } from '../../scripts/palette.js';

const CELL = 100.0, DEPTH = 0.075, MARGIN_REST = 26.0, MARGIN_LIFTED = 82.0;
const SHADOW_REST = new Vector2(0.0, 7.0), SHADOW_LIFTED = new Vector2(10.0, 34.0);
const BLUR_REST = 7.0, BLUR_LIFTED = 20.0, LIFT_SCALE = 1.08, DIGIT_OUTLINE = 9;
const CLOSE_DIGIT_MIN = 0.6, FLASH_DEFAULT = 0.7;
let _check_shader = null;
const CHECK_SHADER = () => _check_shader || (_check_shader = preload('res://shaders/check.gdshader'));
const V = (v) => Vector2.from(v);
const ONE = () => new Vector2(1, 1);
const kill = (t) => { if (t && t.is_valid()) t.kill(); };
const is_zero_approx = (v) => Math.abs(v) < 1e-5;

export class Block extends Control {
  static _gd_class = 'Control';
  static CELL = CELL; static DEPTH = DEPTH; static MARGIN_REST = MARGIN_REST; static MARGIN_LIFTED = MARGIN_LIFTED;
  static SHADOW_REST = SHADOW_REST; static SHADOW_LIFTED = SHADOW_LIFTED; static BLUR_REST = BLUR_REST;
  static BLUR_LIFTED = BLUR_LIFTED; static LIFT_SCALE = LIFT_SCALE; static DIGIT_OUTLINE = DIGIT_OUTLINE;
  static CLOSE_DIGIT_MIN = CLOSE_DIGIT_MIN; static FLASH_DEFAULT = FLASH_DEFAULT;
  // Числа анимаций (theme/juice.tres) — тот же ресурс, что у Juice.
  static cfg() { return JUICE; }

  constructor() {
    super();
    this._cells = new Vector2(2, 1);
    this._show_number = true;
    this._number_cell = new Vector2(-1, -1);
    this._fixed_color = new Color(0, 0, 0, 0);
    this.lifted = false;
    this._tilt = 0.0;
    this._spin = 0.0;
    this._tilt_tween = null; this._lift_tween = null; this._fx_tween = null; this._move_tween = null;
    this._flash_tween = null; this._warn_tween = null; this._crack_tween = null; this._close_tween = null;
    this._glow_tween = null; this._merge_tween = null;
    this._crack = 0.0; this._merge = 0.0;
    this._sliding = false; this._slide_dir = new Vector2(0, 1); this._slide = 0.0;
    this._check = null; this._glow = 0.0; this._px = 1.0;
    this.visual = null; this.shape = null; this.number_label = null;
  }

  // --- @export / свойства с сеттерами
  get cells() { return this._cells; }
  set cells(v) { this._cells = new Vector2(Math.max(1, Math.trunc(v.x)), Math.max(1, Math.trunc(v.y))); if (this.is_node_ready()) this._apply(); }
  get show_number() { return this._show_number; }
  set show_number(v) { this._show_number = !!v; if (this.is_node_ready()) this._apply(); }
  // Клетка с числом (ставит поле); (-1, -1) — цифра по центру (лоток, в руке).
  get number_cell() { return this._number_cell; }
  set number_cell(v) { this._number_cell = new Vector2(Math.trunc(v.x), Math.trunc(v.y)); if (this.is_node_ready()) { this.clear_close(); this._apply(); } }
  get fixed_color() { return this._fixed_color; }
  set fixed_color(v) { this._fixed_color = v; if (this.is_node_ready()) this._apply(); }
  get area() { return this._cells.x * this._cells.y; }
  get tilt() { return this._tilt; }
  set tilt(v) { this._tilt = v; if (this.is_node_ready()) this._apply_rotation(); }
  get _mat() { return this.shape ? this.shape.material : null; }

  _ready() {
    this.visual = this.get_node('Visual');
    this.shape = this.get_node('Visual/Shape');
    this.number_label = this.get_node('Visual/Number');
    this.set_notify_transform(true);
    this._px = this._screen_px();
    this._apply();
  }
  _notification(what) {
    if (what === NOTIFICATION_TRANSFORM_CHANGED && this.is_node_ready()) this._update_px();
  }
  _screen_px() { const s = this.get_global_transform().get_scale().x; return s > 0.01 ? 1.0 / s : this._px; }
  _update_px() {
    const px = this._screen_px();
    if (Math.abs(px - this._px) <= this._px * 0.02) return;
    this._px = px;
    const mat = this._mat;
    if (mat) mat.set_shader_parameter('px', this._px);
    const lifting = this._lift_tween !== null && this._lift_tween.is_valid();
    this._set_margin(this.lifted || lifting ? MARGIN_LIFTED : MARGIN_REST);
  }

  _apply() {
    const cells = this._cells, nc = this._number_cell;
    this.size = new Vector2(cells.x * CELL, cells.y * CELL);
    const size = this.size;
    this.visual.pivot_offset = new Vector2(size.x * 0.5, size.y * 0.5);
    this.shape.color = this._fixed_color.a > 0.0 ? this._fixed_color : Palette.color_for(this.area);
    const lift = DEPTH * CELL * 0.6;
    let center = new Vector2(size.x * 0.5, size.y * 0.5 - lift);
    const nl = this.number_label;
    if (nc.x >= 0 && nc.y >= 0 && nc.x < cells.x && nc.y < cells.y) {
      nl.position = new Vector2(nc.x * CELL, nc.y * CELL - lift);
      nl.size = new Vector2(CELL, CELL);
      center = new Vector2((nc.x + 0.5) * CELL, (nc.y + 0.5) * CELL - lift);
    } else {
      nl.position = new Vector2(0.0, -lift);
      nl.size = size.clone();
    }
    const mat = this._mat;
    if (mat) {
      mat.set_shader_parameter('rect_size', size.clone());
      mat.set_shader_parameter('cells', new Vector2(cells.x, cells.y));
      mat.set_shader_parameter('num_center', this._show_number ? center : new Vector2(-1000.0, -1000.0));
      mat.set_shader_parameter('px', this._px);
    }
    this._set_margin(this.lifted ? MARGIN_LIFTED : MARGIN_REST);
    nl.text = String(this.area);
    nl.visible = this._show_number;
    nl.add_theme_color_override('font_outline_color', Palette.block_digit_outline(this.area));
    nl.add_theme_color_override('font_shadow_color', Palette.block_digit_shadow(this.area));
    nl.add_theme_constant_override('outline_size', DIGIT_OUTLINE);
    nl.add_theme_constant_override('shadow_outline_size', DIGIT_OUTLINE);
  }

  _set_margin(m_px) {
    const m = m_px * this._px, sh = this.shape;
    sh.offset_left = -m; sh.offset_top = -m; sh.offset_right = m; sh.offset_bottom = m;
    const mat = this._mat;
    if (mat) mat.set_shader_parameter('margin', m);
  }

  // Поднять (взяли) или опустить: тень и поля под неё. Масштаб задаёт тот, кто несёт (LIFT_SCALE).
  set_lifted(on, duration = 0.12) {
    kill(this._lift_tween);
    this.lifted = on;
    const mat = this._mat;
    if (!mat) return;
    if (on) this._set_margin(MARGIN_LIFTED);
    const from_off = V(mat.get_shader_parameter('shadow_offset'));
    const from_blur = Number(mat.get_shader_parameter('shadow_blur'));
    const from_col = mat.get_shader_parameter('shadow_color');
    const to_off = on ? SHADOW_LIFTED : SHADOW_REST, to_blur = on ? BLUR_LIFTED : BLUR_REST;
    const to_col = on ? Palette.SHADE_LIFTED : Palette.SHADE;
    const step = (v) => this._shadow_step(v, mat, from_off, to_off, from_blur, to_blur, from_col, to_col);
    if (duration <= 0.0 || !this.is_inside_tree()) {
      step(1.0);
      if (!on) this._set_margin(MARGIN_REST);
      return;
    }
    this._lift_tween = this.create_tween();
    this._lift_tween.tween_method(step, 0.0, 1.0, duration).set_trans(TRANS_QUAD).set_ease(EASE_OUT);
    if (!on) this._lift_tween.tween_callback(() => this._set_margin(MARGIN_REST));
  }
  _shadow_step(v, mat, from_off, to_off, from_blur, to_blur, from_col, to_col) {
    mat.set_shader_parameter('shadow_offset', from_off.lerp(to_off, v));
    mat.set_shader_parameter('shadow_blur', lerpf(from_blur, to_blur, v));
    mat.set_shader_parameter('shadow_color', from_col.lerp(to_col, v));
  }

  new_move_tween() { kill(this._move_tween); this._move_tween = this.create_tween(); return this._move_tween; }
  is_moving() { return this._move_tween !== null && this._move_tween.is_valid() && this._move_tween.is_running(); }

  // Твин эффекта: через Juice сцены (hit-stop), вне игры — обычный.
  _effect_tween() {
    const j = this.is_inside_tree() ? SceneTree.get_first_node_in_group('juice') : null;
    return j && typeof j.tween === 'function' ? j.tween(this) : this.create_tween();
  }
  _new_fx_tween() {
    kill(this._fx_tween);
    this.visual.scale = ONE();
    this.visual.position = new Vector2(0, 0);
    this.visual.modulate = this.visual.modulate.withAlpha(1.0); // выезд погашен: блок виден и на месте
    this._sliding = false;
    this._slide = 0.0;
    this._set_spin(0.0);
    this._set_smear(0.0);
    this._fx_tween = this._effect_tween();
    return this._fx_tween;
  }
  _apply_rotation() { this.visual.rotation = this._spin + this._tilt; }
  _set_spin(v) { this._spin = v; this._apply_rotation(); }
  _set_smear(v) { const mat = this._mat; if (mat) mat.set_shader_parameter('smear', v); }

  settle_tilt(sec) {
    kill(this._tilt_tween);
    if (sec <= 0.0 || is_zero_approx(this._tilt) || !this.is_inside_tree()) { this.tilt = 0.0; return; }
    this._tilt_tween = this.create_tween();
    this._tilt_tween.tween_property(this, 'tilt', 0.0, sec).set_trans(TRANS_QUAD).set_ease(EASE_OUT);
  }
  hop() {
    const c = Block.cfg(), t = this._new_fx_tween();
    t.tween_property(this.visual, 'scale', V(c.pick_hop), c.pick_time * 0.3).set_trans(TRANS_QUAD).set_ease(EASE_OUT);
    t.tween_property(this.visual, 'scale', ONE(), c.pick_time * 0.7).set_trans(TRANS_BACK).set_ease(EASE_OUT);
  }
  squash() {
    const c = Block.cfg(), t = this._new_fx_tween();
    t.tween_property(this.visual, 'scale', V(c.land_squash), c.squash_time * 0.35).set_trans(TRANS_QUAD).set_ease(EASE_OUT);
    t.tween_property(this.visual, 'scale', ONE(), c.squash_time * 0.65).set_trans(TRANS_BACK).set_ease(EASE_OUT);
  }
  refuse() {
    if (GameState.reduce_motion) return;
    const c = Block.cfg(), w = deg_to_rad(c.miss_wobble);
    const swings = [1.0, -0.7, 0.4, -0.15, 0.0];
    const t = this._new_fx_tween();
    let prev = 0.0;
    for (const k of swings) {
      t.tween_method((v) => this._set_spin(v), prev, w * k, c.miss_time / swings.length).set_trans(TRANS_SINE).set_ease(EASE_IN_OUT);
      prev = w * k;
    }
  }

  // Число закрыто: вспышка цифры, галочка на close_hold, цифра возвращается; волна света по клеткам.
  close_number() {
    this.clear_close();
    if (!this._show_number || this._number_cell.x < 0 || !this.is_inside_tree()) return;
    const c = Block.cfg(), nl = this.number_label;
    const chk = this._check_node();
    chk.position = nl.position.clone();
    chk.size = nl.size.clone();
    chk.pivot_offset = new Vector2(chk.size.x * 0.5, chk.size.y * 0.5);
    chk.scale = new Vector2(0.5, 0.5);
    chk.modulate = new Color(1.0, 1.0, 1.0, 0.0);
    chk.visible = true;
    nl.pivot_offset = new Vector2(nl.size.x * 0.5, nl.size.y * 0.5);
    const bright = new Color(c.close_flash, c.close_flash, c.close_flash, 1.0);
    const back = c.close_swap * 1.5;
    const sc = (k) => new Vector2(k, k);
    const t = this._effect_tween();
    this._close_tween = t;
    t.tween_property(nl, 'scale', sc(c.close_pop), c.close_pop_time).set_trans(TRANS_QUAD).set_ease(EASE_OUT);
    t.parallel().tween_property(nl, 'modulate', bright, c.close_pop_time);
    t.tween_property(nl, 'scale', sc(CLOSE_DIGIT_MIN), c.close_swap).set_trans(TRANS_QUAD).set_ease(EASE_IN);
    t.parallel().tween_property(nl, 'modulate:a', 0.0, c.close_swap);
    t.parallel().tween_property(chk, 'modulate:a', 1.0, c.close_swap);
    t.parallel().tween_property(chk, 'scale', ONE(), c.close_swap * 2.0).set_trans(TRANS_BACK).set_ease(EASE_OUT);
    t.tween_interval(Math.max(c.close_hold - c.close_swap, 0.0));
    t.tween_property(chk, 'modulate:a', 0.0, back);
    t.parallel().tween_property(chk, 'scale', sc(0.8), back).set_trans(TRANS_QUAD).set_ease(EASE_IN);
    t.parallel().tween_property(nl, 'modulate', new Color(1, 1, 1, 1), back);
    t.parallel().tween_property(nl, 'scale', ONE(), c.close_swap * 2.5).from(sc(CLOSE_DIGIT_MIN)).set_trans(TRANS_BACK).set_ease(EASE_OUT);
    t.tween_callback(() => this._end_close());
    if (GameState.reduce_motion || c.glow_strength <= 0.0 || c.glow_time <= 0.0) return;
    this._glow_tween = this._effect_tween();
    this._glow_tween.tween_method((v) => this._glow_step(v), 0.0, 1.0, c.glow_time);
    this._glow_tween.tween_callback(() => this._set_glow(0.0, 0.0));
  }
  clear_close() {
    kill(this._close_tween); kill(this._glow_tween);
    this._close_tween = null; this._glow_tween = null;
    this._end_close();
    if (this._glow !== 0.0) this._set_glow(0.0, 0.0);
  }
  _end_close() {
    if (this._check !== null) this._check.visible = false;
    if (!this.number_label) return;
    this.number_label.scale = ONE();
    this.number_label.modulate = new Color(1, 1, 1, 1);
  }
  is_closing() { return this._close_tween !== null && this._close_tween.is_running(); }
  check_alpha() { return this._check !== null && this._check.visible ? this._check.modulate.a : 0.0; }
  glow() { return this._glow; }
  _check_node() {
    if (this._check === null) {
      const ch = new ColorRect();
      ch.name = 'Check';
      ch.mouse_filter = MOUSE_FILTER_IGNORE;
      ch.color = new Color(1, 1, 1, 1);
      const m = new ShaderMaterial();
      m.shader = CHECK_SHADER();
      ch.material = m;
      this.visual.add_child(ch);
      this._check = ch;
    }
    const mat = this._check.material;
    mat.set_shader_parameter('rect_size', this.number_label.size.clone());
    mat.set_shader_parameter('outline', DIGIT_OUTLINE);
    mat.set_shader_parameter('outline_color', Palette.block_digit_outline(this.area));
    mat.set_shader_parameter('shadow_color', Palette.block_digit_shadow(this.area));
    mat.set_shader_parameter('tint_color', Palette.color_for(this.area));
    return this._check;
  }
  _glow_step(v) {
    const c = Block.cfg(), lift = DEPTH * CELL * 0.6, nc = this._number_cell, size = this.size;
    const from = new Vector2((nc.x + 0.5) * CELL, (nc.y + 0.5) * CELL - lift);
    let reach = 0.0;
    for (const corner of [new Vector2(0, 0), new Vector2(size.x, 0.0), new Vector2(0.0, size.y), size]) reach = Math.max(reach, from.distance_to(corner));
    this._set_glow(c.glow_strength * (1.0 - v), v * (reach + 0.3 * CELL));
  }
  _set_glow(strength, radius) {
    this._glow = strength;
    const mat = this._mat;
    if (mat) { mat.set_shader_parameter('glow', strength); mat.set_shader_parameter('glow_r', radius); }
  }

  // Выезд в лоток: Visual въезжает со стороны dir на intro_block_from px экрана; «Меньше движения» — проявление.
  slide_in(delay = 0.0, dir = new Vector2(0, 1)) {
    const c = Block.cfg(), time = Math.max(c.intro_block_time, 0.01);
    const t = this._new_fx_tween();
    this._sliding = true;
    this._slide_dir = dir.x !== 0 || dir.y !== 0 ? dir.normalized() : new Vector2(0, 1);
    this.visual.modulate = this.visual.modulate.withAlpha(0.0);
    if (delay > 0.0) t.tween_interval(delay);
    if (GameState.reduce_motion) t.tween_property(this.visual, 'modulate:a', 1.0, time);
    else {
      this._set_slide(c.intro_block_from);
      t.tween_property(this.visual, 'modulate:a', 1.0, time * 0.35);
      t.parallel().tween_method((v) => this._set_slide(v), c.intro_block_from, 0.0, time).set_trans(TRANS_BACK).set_ease(EASE_OUT);
    }
    t.tween_callback(() => { this._sliding = false; });
  }
  end_slide() {
    if (!this._sliding) return;
    kill(this._fx_tween);
    this._fx_tween = null;
    this._sliding = false;
    this._set_slide(0.0);
    this.visual.modulate = this.visual.modulate.withAlpha(1.0);
  }
  is_sliding() { return this._sliding && this._fx_tween !== null && this._fx_tween.is_valid(); }
  slide_offset() { return this._slide; }
  _set_slide(v) { this._slide = v; this.visual.position = new Vector2(this._slide_dir.x * v * this._px, this._slide_dir.y * v * this._px); }

  pop(strength = 0.12, delay = 0.0) {
    const t = this._new_fx_tween();
    if (delay > 0.0) t.tween_interval(delay);
    t.tween_property(this.visual, 'scale', new Vector2(1.0 + strength, 1.0 + strength), 0.09).set_trans(TRANS_QUAD).set_ease(EASE_OUT);
    t.tween_property(this.visual, 'scale', ONE(), 0.25).set_trans(TRANS_BACK).set_ease(EASE_OUT);
  }
  rotate_cells() {
    this.cells = new Vector2(this._cells.y, this._cells.x);
    const c = Block.cfg(), t = this._new_fx_tween();
    this._set_spin(-Math.PI * 0.5);
    t.tween_method((v) => this._set_spin(v), -Math.PI * 0.5, 0.0, c.rotate_time).set_trans(TRANS_BACK).set_ease(EASE_OUT);
    const smear = c.rotate_smear * CELL;
    if (smear > 0.0) {
      this._set_smear(smear);
      t.parallel().tween_method((v) => this._set_smear(v), smear, 0.0, c.rotate_time * 0.7).set_trans(TRANS_QUAD).set_ease(EASE_OUT);
    }
  }
  shake() {
    const t = this._new_fx_tween();
    for (let i = 0; i < 4; i++) t.tween_property(this.visual, 'position:x', i % 2 === 0 ? 14.0 : -14.0, 0.04);
    t.tween_property(this.visual, 'position:x', 0.0, 0.04);
  }
  flash(delay = 0.0, amount = FLASH_DEFAULT) {
    const mat = this._mat;
    if (!mat) return;
    kill(this._flash_tween);
    this._flash_tween = this._effect_tween();
    if (delay > 0.0) this._flash_tween.tween_interval(delay);
    this._flash_tween.tween_method((v) => mat.set_shader_parameter('flash', v), amount, 0.0, 0.45);
  }
  merge(delay = 0.0) {
    const mat = this._mat;
    if (!mat) return;
    const c = Block.cfg();
    mat.set_shader_parameter('merge_gap', c.win_merge_gap);
    mat.set_shader_parameter('merge_radius', c.win_merge_radius);
    kill(this._merge_tween);
    this._merge_tween = this._effect_tween();
    if (delay > 0.0) this._merge_tween.tween_interval(delay);
    this._merge_tween.tween_method((v) => this._set_merge(v), this.merged(), 1.0, Math.max(c.win_merge_time, 0.01)).set_trans(TRANS_CUBIC).set_ease(EASE_IN_OUT);
  }
  unmerge() { kill(this._merge_tween); this._set_merge(0.0); }
  merged() { return this._merge; }
  _set_merge(v) { this._merge = v; const mat = this._mat; if (mat) mat.set_shader_parameter('merge', v); }
  warn(delay = 0.0) {
    kill(this._warn_tween);
    this.visual.modulate = new Color(1, 1, 1, 1);
    this._warn_tween = this.create_tween();
    if (delay > 0.0) this._warn_tween.tween_interval(delay);
    this._warn_tween.tween_callback(() => this.shake());
    for (let i = 0; i < 2; i++) {
      this._warn_tween.tween_property(this.visual, 'modulate', new Color(1.0, 0.55, 0.6), 0.12);
      this._warn_tween.tween_property(this.visual, 'modulate', new Color(1, 1, 1, 1), 0.18);
    }
  }
  clear_warn() {
    kill(this._warn_tween);
    this.visual.modulate = new Color(1, 1, 1, 1);
    kill(this._crack_tween);
    this._set_crack(0.0);
  }
  crack() {
    kill(this._crack_tween);
    const c = Block.cfg();
    if (GameState.reduce_motion || c.dead_crack_time <= 0.0) { this._set_crack(1.0); return; }
    this._crack_tween = this._effect_tween();
    this._crack_tween.tween_method((v) => this._set_crack(v), this._crack, 1.0, c.dead_crack_time).set_trans(TRANS_QUAD).set_ease(EASE_OUT);
  }
  cracked() { return this._crack; }
  _set_crack(v) { this._crack = v; const mat = this._mat; if (mat) mat.set_shader_parameter('crack', v); }
  vanish() {
    const t = this._new_fx_tween();
    t.tween_property(this.visual, 'scale', new Vector2(0, 0), 0.15).set_trans(TRANS_BACK).set_ease(EASE_IN);
    t.tween_callback(() => this.queue_free());
  }
}
register_script('res://scenes/game/block.gd', Block);
