// Порт scripts/confetti.gd (class_name Confetti extends Control): конфетти победы (docs/STYLE.md, раздел 11;
// стиль-кадр A3B_win; 13.5b): COUNT кусочков цветов блоков 2, 3, 4, 5, 6, 8, 9 и белого — скруглённые полоски
// и кружки (доля кружков DOT_SHARE), часть — с мягким краем (SOFT_SHARE, «глубина»). Залп из точки burst(origin)
// — центра поля — во все стороны с упором вверх; дальше кусочки тормозит воздух (DRAG), тянет вниз (GRAVITY),
// они покачиваются, полоски кувыркаются (сплющиваются поперёк) и в конце жизни гаснут.
// Узел стоит в WinBackdrop — за полем, заголовком и карточкой. Текстуры кусочков рисуются один раз в коде
// (белые, с мягкой альфой), цвет — модуляцией.
// Сколько кусочков (burst без count): COUNT × Quality.particles() × confetti_share (JuiceConfig; «без эффектов» — 0)
// × reduced_particles при «Меньше движения» — на высоком 70, с «Меньше движения» 35, на низком 21.
// Отличие от GDScript: RandomNumberGenerator.randomize() -> Math.random (как и @GlobalScope в gd/math.js).
import { Control, MOUSE_FILTER_IGNORE } from '../gd/control.js';
import { Image, ImageTexture } from '../gd/resources.js';
import { Vector2, Rect2, TAU, PI, smoothstep, clampf, gdRound, randf, randf_range } from '../gd/math.js';
import { Color } from '../core/color.js';
import { Palette } from './palette.js';
import { Quality } from '../autoload/quality.js';
import { GameState } from '../autoload/game_state.js';
import { Juice } from '../scenes/game/juice.js';

const COUNT = 70;
const GROUP = 'confetti'; // группа узлов конфетти (FpsMeter считает их кусочки)
const AREAS = [2, 3, 4, 5, 6, 8, 9];
const DOT_SHARE = 0.35, SOFT_SHARE = 0.3, ALPHA = 0.92;
// Полоска 8×16 и кружок 8 px (как в кадре), каждый кусочек ×0,8…1,3.
const STRIP = new Vector2(8.0, 16.0), DOT = 8.0, SIZE_K = new Vector2(0.8, 1.3);
// Скорость залпа, px/с; сопротивление воздуха, 1/с (v *= e^(−DRAG·t)); притяжение, px/с².
const SPEED = new Vector2(650.0, 1450.0), DRAG = 2.2, GRAVITY = 1150.0;
// Покачивание: размах px и частота рад/с; вращение рад/с; кувырок полоски рад/с.
const SWAY = new Vector2(10.0, 26.0), SWAY_FREQ = new Vector2(3.0, 6.0), SPIN = 7.0, FLIP = new Vector2(5.0, 11.0);
// Жизнь кусочка, с; последние FADE с гаснет.
const LIFE = new Vector2(2.6, 3.6), FADE = 0.5;

// Текстуры: [полоска, кружок] резкие и [полоска, кружок] мягкие; во сколько раз текстура больше своей фигуры.
let _textures = [];
let _tex_k = [];

export class Confetti extends Control {
  static _gd_class = 'Control';
  static COUNT = COUNT; static GROUP = GROUP; static AREAS = AREAS; static DOT_SHARE = DOT_SHARE;
  static SOFT_SHARE = SOFT_SHARE; static ALPHA = ALPHA; static STRIP = STRIP; static DOT = DOT; static SIZE_K = SIZE_K;
  static SPEED = SPEED; static DRAG = DRAG; static GRAVITY = GRAVITY; static SWAY = SWAY; static SWAY_FREQ = SWAY_FREQ;
  static SPIN = SPIN; static FLIP = FLIP; static LIFE = LIFE; static FADE = FADE;
  static get _textures() { return _textures; }
  static get _tex_k() { return _tex_k; }

  constructor() {
    super();
    // Кусочки: pos, vel, angle, spin, flip, flip_speed, sway, sway_freq, phase, size, color, tex, age, life.
    this.parts = [];
    this.mouse_filter = MOUSE_FILTER_IGNORE;
    this.add_to_group(GROUP);
    this.set_process(false);
  }

  // Залп count кусочков из точки origin (координаты узла); count < 0 — default_count().
  // 22.4: colors — свой набор цветов (золотой залп коронного уровня), append — добавить к уже летящим.
  burst(origin, count = -1, colors = null, append = false) {
    if (count < 0) count = this.default_count();
    if (_textures.length === 0) _textures = Confetti._make_textures();
    if (!append) this.parts = [];
    for (let i = 0; i < count; i++) {
      const dot = randf() < DOT_SHARE;
      const soft = randf() < SOFT_SHARE;
      const k = randf_range(SIZE_K.x, SIZE_K.y);
      const sz = dot ? new Vector2(DOT * k, DOT * k) : new Vector2(STRIP.x * randf_range(SIZE_K.x, SIZE_K.y), STRIP.y * k);
      // Во все стороны, но больше вверх: угол от −180° до 0° (верх) и немного вниз по бокам.
      const a = randf_range(-PI * 1.08, PI * 0.08);
      const color = i % 8 === 7 ? new Color(1, 1, 1, 1)
        : colors ? colors[Math.floor(randf() * colors.length)].clone()
        : Palette.color_for(AREAS[Math.floor(randf() * AREAS.length)]).clone();
      color.a = ALPHA;
      this.parts.push({
        pos: origin.clone(),
        vel: Vector2.from_angle(a).mul(randf_range(SPEED.x, SPEED.y)),
        angle: randf_range(0.0, TAU),
        spin: randf_range(-SPIN, SPIN),
        flip: randf_range(0.0, TAU),
        flip_speed: dot ? 0.0 : randf_range(FLIP.x, FLIP.y),
        sway: randf_range(SWAY.x, SWAY.y),
        sway_freq: randf_range(SWAY_FREQ.x, SWAY_FREQ.y),
        phase: randf_range(0.0, TAU),
        size: sz,
        color,
        tex: (dot ? 1 : 0) + (soft ? 2 : 0),
        age: 0.0,
        life: randf_range(LIFE.x, LIFE.y),
      });
    }
    this.set_process(true);
    this.queue_redraw();
  }

  // Кусочков в залпе на текущем уровне качества и с «Меньше движения» (см. шапку).
  default_count() {
    const cfg = Juice.shared_config();
    let k = Quality.particles() * cfg.confetti_share;
    if (GameState.reduce_motion) k *= cfg.reduced_particles;
    return gdRound(COUNT * k);
  }

  stop() {
    this.parts = [];
    this.set_process(false);
    this.queue_redraw();
  }

  is_active() { return this.parts.length > 0; }

  _process(delta) { this.step(delta); }

  // Сдвинуть все кусочки на dt секунд (отдельно от _process — для самопроверки).
  step(dt) {
    const damp = Math.exp(-DRAG * dt);
    const alive = [];
    for (const p of this.parts) {
      p.age += dt;
      if (p.age >= p.life || p.pos.y > this.size.y + 60.0) continue;
      p.vel = p.vel.mul(damp).add(new Vector2(0.0, GRAVITY * dt));
      p.pos = p.pos.add(p.vel.mul(dt));
      p.angle += p.spin * dt;
      p.flip += p.flip_speed * dt;
      alive.push(p);
    }
    this.parts = alive;
    if (this.parts.length === 0) this.set_process(false);
    this.queue_redraw();
  }

  _draw() {
    for (const p of this.parts) {
      const age = p.age;
      const col = p.color.clone();
      col.a *= clampf((p.life - age) / FADE, 0.0, 1.0);
      // Покачивание растёт, пока кусочек тормозит после залпа.
      const sway = p.sway * (1.0 - Math.exp(-2.0 * age)) * Math.sin(age * p.sway_freq + p.phase);
      const flip = p.flip_speed > 0.0 ? Math.max(Math.abs(Math.cos(p.flip)), 0.18) : 1.0;
      const t = p.tex;
      const sz = p.size.mul(_tex_k[t]);
      this.draw_set_transform(p.pos.add(new Vector2(sway, 0.0)), p.angle, new Vector2(flip, 1.0));
      this.draw_texture_rect(_textures[t], new Rect2(sz.mul(-0.5), sz), false, col);
    }
    this.draw_set_transform(Vector2.ZERO);
  }

  // Белые текстуры кусочков: полоска (скругление трети ширины) и кружок; резкие (край 1 px) и мягкие (край ~4 px).
  // Полоска 16×32 и кружок 16×16 — вдвое крупнее кусочка на экране.
  static _make_textures() {
    const res = [];
    _tex_k = [];
    for (const soft of [false, true]) {
      for (const n of [{ x: 16, y: 32 }, { x: 16, y: 16 }]) {
        const tex = Confetti._shape_texture(n, n.y > n.x ? 16.0 / 3.0 : 8.0, soft);
        res.push(tex);
        _tex_k.push(tex.get_size().div(new Vector2(n.x, n.y)));
      }
    }
    return res;
  }

  static _shape_texture(n, r, soft) {
    const pad = soft ? 6 : 2;
    const img = Image.create(n.x + 2 * pad, n.y + 2 * pad, false, 5);
    const hx = n.x * 0.5, hy = n.y * 0.5;
    const cx = img.get_width() * 0.5, cy = img.get_height() * 0.5;
    const edge = soft ? 4.0 : 0.75;
    for (let y = 0; y < img.get_height(); y++) {
      for (let x = 0; x < img.get_width(); x++) {
        // Расстояние до скруглённого прямоугольника (минус — внутри).
        const qx = Math.abs(x + 0.5 - cx) - hx + r, qy = Math.abs(y + 0.5 - cy) - hy + r;
        const d = Math.hypot(Math.max(qx, 0.0), Math.max(qy, 0.0)) + Math.min(Math.max(qx, qy), 0.0) - r;
        const a = 1.0 - smoothstep(-edge, edge, d);
        img.set_pixel(x, y, new Color(1.0, 1.0, 1.0, a));
      }
    }
    return ImageTexture.create_from_image(img);
  }
}
