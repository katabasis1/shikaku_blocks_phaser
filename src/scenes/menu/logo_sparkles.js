// Порт scenes/menu/logo_sparkles.gd (class_name LogoSparkles extends Control): искры логотипа меню (MenuLogo) —
// четырёхлучевые звёздочки sparkle.png тёплого белого COLOR. Каждая мерцает в своей фазе: размер ×(1 − TWINKLE … 1),
// прозрачность ALPHA_MIN … 1, период TWINKLE_PERIOD с (у каждой свой множитель скорости SPEEDS). burst (0…1) —
// всплеск посадки двойки: крупнее на BURST_SCALE и ярче. still («Меньше движения») — полный размер, без мерцания.
// Места POINTS — в координатах логотипа 480×360: [x, y, радиус px, фаза рад] (Vector4 -> массив). Рисует себя сама.
import { Control } from '../../gd/control.js';
import { preload } from '../../gd/resources.js';
import { Rect2, TAU, clampf, lerpf } from '../../gd/math.js';
import { Color } from '../../core/color.js';

let _tex = null;
const TEXTURE = () => _tex || (_tex = preload('res://assets/icons/sparkle.png'));
const COLOR = new Color(1.0, 0.97, 0.85);
const TWINKLE = 0.45;
const ALPHA_MIN = 0.45;
const TWINKLE_PERIOD = 1.8;
const BURST_SCALE = 0.6;
const POINTS = [
  [-52.0, 30.0, 26.0, 0.0],
  [540.0, 250.0, 19.0, 2.1],
  [408.0, -32.0, 14.0, 4.0],
  [35.0, 385.0, 15.0, 1.2],
  [490.0, 30.0, 10.0, 3.1],
];
// Множители скорости мерцания по искрам (не в такт друг другу).
const SPEEDS = [1.0, 0.83, 1.21, 0.92, 1.37];

export class LogoSparkles extends Control {
  static _gd_class = 'Control';
  static get TEXTURE() { return TEXTURE(); }
  static COLOR = COLOR; static TWINKLE = TWINKLE; static ALPHA_MIN = ALPHA_MIN; static TWINKLE_PERIOD = TWINKLE_PERIOD;
  static BURST_SCALE = BURST_SCALE; static POINTS = POINTS; static SPEEDS = SPEEDS;

  constructor() {
    super();
    this._burst = 0.0;
    this.still = false;
    this._t = 0.0;
  }

  get burst() { return this._burst; }
  set burst(v) { this._burst = v; this.queue_redraw(); }

  _process(delta) {
    if (this.still) return;
    this._t += delta;
    this.queue_redraw();
  }

  // Мерцание искры i сейчас: 0 — самая мелкая и тусклая, 1 — полная.
  twinkle(i) {
    if (this.still) return 1.0;
    return 0.5 + 0.5 * Math.sin(this._t * TAU / TWINKLE_PERIOD * SPEEDS[i % SPEEDS.length] + POINTS[i][3]);
  }

  // Радиус и прозрачность искры i сейчас (как в _draw; для проверок).
  sparkle_state(i) {
    const p = POINTS[i];
    const tw = this.twinkle(i);
    const r = p[2] * (1.0 - TWINKLE * (1.0 - tw)) * (1.0 + BURST_SCALE * this._burst);
    const a = clampf(lerpf(ALPHA_MIN, 1.0, tw) + this._burst, 0.0, 1.0);
    return { r, a };
  }

  _draw() {
    for (let i = 0; i < POINTS.length; i++) {
      const p = POINTS[i];
      const { r, a } = this.sparkle_state(i);
      this.draw_texture_rect(TEXTURE(), new Rect2(p[0] - r, p[1] - r, 2.0 * r, 2.0 * r), false,
        new Color(COLOR.r, COLOR.g, COLOR.b, a));
    }
  }
}
