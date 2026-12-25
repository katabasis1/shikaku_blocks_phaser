// Перенос scripts/palette.gd. Цвета блоков по площади (палитра B, docs/STYLE.md, раздел 2) и производные оттенки.
import { Color } from '../core/color.js';
import { clampi } from '../core/geom.js';

export const Palette = {
  BLOCK_COLORS: [
    new Color(0.706, 0.765, 1.000),  // 1 запас #B4C3FF
    new Color(1.000, 0.294, 0.243),  // 2 красный #FF4B3E
    new Color(1.000, 0.604, 0.180),  // 3 оранжевый #FF9A2E
    new Color(1.000, 0.824, 0.247),  // 4 жёлтый #FFD23F
    new Color(0.184, 0.839, 0.482),  // 5 зелёный #2FD67B
    new Color(0.180, 0.784, 0.969),  // 6 голубой #2EC8F7
    new Color(0.898, 0.322, 0.839),  // 7 запас #E552D6
    new Color(0.247, 0.482, 1.000),  // 8 синий #3F7BFF
    new Color(0.078, 0.804, 0.722),  // 9 бирюзовый #14CDB8
    new Color(0.651, 0.886, 0.180),  // 10 лайм #A6E22E
    new Color(0.122, 0.698, 0.420),  // 11 запас #1FB26B
    new Color(1.000, 0.373, 0.659),  // 12 розовый #FF5FA8
  ],
  GHOST_BAD: new Color(1.0, 0.294, 0.243),
  SHADE: new Color(0.204, 0.086, 0.561, 0.34),
  SHADE_LIFTED: new Color(0.149, 0.063, 0.478, 0.42),
  INK: new Color(0.180, 0.086, 0.471),
  DEEP: new Color(0.118, 0.043, 0.361),
  SCORE: new Color(1.0, 0.894, 0.361),
  UNKNOWN_AREA: -1,
  UNKNOWN: new Color(0.545, 0.478, 0.835),
  PINNED: new Color(0.596, 0.565, 0.737),

  color_for(area) {
    if (area === Palette.UNKNOWN_AREA) return Palette.UNKNOWN;
    return Palette.BLOCK_COLORS[clampi(area, 1, Palette.BLOCK_COLORS.length) - 1];
  },
  block_digit_outline(area) { return Palette.color_for(area).darkened(0.45); },
  block_digit_shadow(area) { const c = Palette.color_for(area).darkened(0.6); c.a = 0.47; return c; },
  nest_digit_outline(area) { return Palette.color_for(area).darkened(0.42); },
  nest_digit_shadow(area) { const c = Palette.color_for(area).darkened(0.5); c.a = 0.35; return c; },
};
