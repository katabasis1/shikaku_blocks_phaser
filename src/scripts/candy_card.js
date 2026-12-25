// Порт scripts/candy_card.gd (class_name CandyCard extends PanelContainer): белая карточка-«конфета» (shaders/card.gdshader):
// скругление 46, губа 14, шапка ORANGE/VIOLET высотой head_height, тень DEEP 55 % вниз 18, размытие 26.
// Тело — внутренний ColorRect за карточкой (show_behind_parent), шире её на body_margin().
import { PanelContainer, ColorRect, MOUSE_FILTER_IGNORE } from '../gd/control.js';
import { INTERNAL_MODE_FRONT } from '../gd/node.js';
import { ShaderMaterial, preload } from '../gd/resources.js';
import { register_script } from '../gd/scene.js';
import { Vector2 } from '../gd/math.js';
import { Color } from '../core/color.js';
import { Palette } from './palette.js';

let _shader = null;
const SHADER = () => _shader || (_shader = preload('res://shaders/card.gdshader'));
export const Head = { NONE: 0, ORANGE: 1, VIOLET: 2 };

export class CandyCard extends PanelContainer {
  static _gd_class = 'PanelContainer';
  static Head = Head;
  static RADIUS = 46.0;
  static LIP = 14.0;
  static LINE = 5.0;
  static SHADOW_OFFSET = new Vector2(0.0, 18.0);
  static SHADOW_BLUR = 26.0;
  static SHADOW_ALPHA = 0.55;
  static ORANGE = [Color.html('#FFC247'), Color.html('#FF7B3A'), Color.html('#E0602A')];
  static VIOLET = [Color.html('#8B6CF6'), Color.html('#6A42E4'), Color.html('#5530C8')];

  constructor() {
    super();
    const C = CandyCard;
    this._head_style = Head.VIOLET;
    this._head_height = 104.0;
    this._mat = new ShaderMaterial();
    this._mat.shader = SHADER();
    const body = new ColorRect();
    this.body = body;
    body.name = 'Body';
    body.show_behind_parent = true;
    body.mouse_filter = MOUSE_FILTER_IGNORE;
    body.color = Color.WHITE;
    body.material = this._mat;
    const sh = Palette.DEEP.clone();
    sh.a = C.SHADOW_ALPHA;
    this._mat.set_shader_parameter('shadow_color', sh);
    this._mat.set_shader_parameter('shadow_offset', C.SHADOW_OFFSET.clone());
    this._mat.set_shader_parameter('shadow_blur', C.SHADOW_BLUR);
    this._mat.set_shader_parameter('radius', C.RADIUS);
    this._mat.set_shader_parameter('lip', C.LIP);
    this._mat.set_shader_parameter('line', C.LINE);
  }
  get head_style() { return this._head_style; }
  set head_style(v) { this._head_style = v | 0; this._apply_head(); }
  get head_height() { return this._head_height; }
  set head_height(v) { this._head_height = Number(v); this._apply_head(); }

  _ready() {
    this.add_child(this.body, false, INTERNAL_MODE_FRONT);
    this.resized.connect(() => this.refresh(), this);
    this.sort_children.connect(() => this.refresh(), this);
    this._apply_head();
    this.refresh();
  }
  static body_margin() {
    const C = CandyCard;
    return new Vector2(Math.ceil(C.SHADOW_BLUR * 3.0 + Math.abs(C.SHADOW_OFFSET.x)), Math.ceil(C.SHADOW_BLUR * 3.0 + C.SHADOW_OFFSET.y + C.LIP));
  }
  refresh() {
    if (this.body == null) return;
    const m = CandyCard.body_margin();
    this.body.position = m.mul(-1);
    this.body.size = this.size.add(m.mul(2));
    this._mat.set_shader_parameter('rect_size', this.body.size.clone());
    this._mat.set_shader_parameter('face_lo', m.clone());
    this._mat.set_shader_parameter('face_hi', m.add(this.size));
  }
  _apply_head() {
    if (this._mat == null) return;
    const cols = this._head_style === Head.ORANGE ? CandyCard.ORANGE : CandyCard.VIOLET;
    this._mat.set_shader_parameter('head', this._head_style === Head.NONE ? 0.0 : this._head_height);
    this._mat.set_shader_parameter('head_top', cols[0]);
    this._mat.set_shader_parameter('head_bottom', cols[1]);
    this._mat.set_shader_parameter('head_line', cols[2]);
  }
}
register_script('res://scripts/candy_card.gd', CandyCard);
