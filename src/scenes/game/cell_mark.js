// Порт scenes/game/cell_mark.gd (class_name CellMark extends Control): знак механики 19.3 на поле (Board.setup,
// STYLE 11.5) — рисует _draw в локальных px поля (клетка = Block.CELL):
//   HOLE — препятствие: белая плитка-«конфета» (assets/icons/obstacle.png) с тенью Palette.SHADE;
//   TINT — цветная клетка: рамка цвета площади (tint_frame.png, перекрашена) и заливка внутри;
//   PIN  — заклёпки (rivet.png) по углам закреплённого блока (узел — ребёнок блока, size — размер блока).
// Только вид: правила — Board (check_rect, rect_issue) и ShikakuSolver.rules_of.
// Скрипт без сцены (CellMark.new в Board) — регистрировать в register_script не нужно.
import { Control, MOUSE_FILTER_IGNORE } from '../../gd/control.js';
import { preload, StyleBoxFlat } from '../../gd/resources.js';
import { Vector2, Rect2 } from '../../gd/math.js';
import { Palette } from '../../scripts/palette.js';
import { Block } from './block.js';

const Kind = { HOLE: 0, TINT: 1, PIN: 2 };
const ICON_FIT = 240.0 / 256.0;
const TILE_INSET = 4.0, TILE_RADIUS = 18, TILE_SHADOW_Y = 4.0;
const TINT_INSET = 6.0, TINT_FILL = 0.4, TINT_FILL_K = 0.12;
const RIVET_INSET = 22.0, RIVET_D = 18.0;
const TEX = {};
const tex = (n) => TEX[n] || (TEX[n] = preload(`res://assets/icons/${n}.png`));

export class CellMark extends Control {
  static _gd_class = 'Control';
  static Kind = Kind;
  static ICON_FIT = ICON_FIT; static TILE_INSET = TILE_INSET; static TILE_RADIUS = TILE_RADIUS; static TILE_SHADOW_Y = TILE_SHADOW_Y;
  static TINT_INSET = TINT_INSET; static TINT_FILL = TINT_FILL; static TINT_FILL_K = TINT_FILL_K;
  static RIVET_INSET = RIVET_INSET; static RIVET_D = RIVET_D;
  static get OBSTACLE_TEX() { return tex('obstacle'); }
  static get FRAME_TEX() { return tex('tint_frame'); }
  static get RIVET_TEX() { return tex('rivet'); }

  // cells — Vector2i {x, y} (по умолчанию 1×1).
  constructor(k = Kind.HOLE, a = 0, cells = null) {
    super();
    this.kind = k;
    this.area = a;
    const c = cells || { x: 1, y: 1 };
    this.size = new Vector2(c.x * Block.CELL, c.y * Block.CELL);
    this.mouse_filter = MOUSE_FILTER_IGNORE;
  }

  // Прямоугольник картинки (сторона с полями PNG), видимая часть которой — квадрат side с центром c.
  static icon_rect(c, side) {
    const full = side / ICON_FIT;
    return new Rect2(c.x - full * 0.5, c.y - full * 0.5, full, full);
  }

  _draw() {
    const size = this.size;
    const c = size.mul(0.5);
    switch (this.kind) {
      case Kind.HOLE: {
        const side = Block.CELL - TILE_INSET * 2.0;
        const shadow = new StyleBoxFlat();
        shadow.bg_color = Palette.SHADE;
        shadow.set_corner_radius_all(TILE_RADIUS);
        shadow.anti_aliasing = true;
        this.draw_style_box(shadow, new Rect2(c.x - side * 0.5, c.y - side * 0.5 + TILE_SHADOW_Y, side, side));
        this.draw_texture_rect(CellMark.OBSTACLE_TEX, CellMark.icon_rect(c, side), false);
        break;
      }
      case Kind.TINT: {
        const col = Palette.color_for(this.area);
        const side = Block.CELL - TINT_INSET * 2.0;
        const inner = side * (1.0 - TINT_FILL_K * 2.0);
        const fill = new StyleBoxFlat();
        fill.bg_color = col.withAlpha(TINT_FILL);
        fill.set_corner_radius_all(Math.trunc(side * 0.2));
        fill.anti_aliasing = true;
        this.draw_style_box(fill, new Rect2(c.x - inner * 0.5, c.y - inner * 0.5, inner, inner));
        this.draw_texture_rect(CellMark.FRAME_TEX, CellMark.icon_rect(c, side), false, col);
        break;
      }
      case Kind.PIN: {
        const lift = Block.DEPTH * Block.CELL * 0.6;
        for (const corner of [new Vector2(0, 0), new Vector2(1, 0), new Vector2(0, 1), new Vector2(1, 1)]) {
          const at = new Vector2(RIVET_INSET + corner.x * (size.x - RIVET_INSET * 2.0),
            RIVET_INSET - lift + corner.y * (size.y - RIVET_INSET * 2.0));
          this.draw_circle(new Vector2(at.x, at.y + 2.0), RIVET_D * 0.5, Palette.SHADE);
          this.draw_texture_rect(CellMark.RIVET_TEX, CellMark.icon_rect(at, RIVET_D), false);
        }
        break;
      }
    }
  }
}
