// Перенос scripts/lab_levels.gd. «Лаборатория»: по 10 уровней механик-кандидатов (только отладочная сборка).
import * as DATA from './lab_levels_data.js';
import { LevelPack } from './level_pack.js';

export const LabLevels = {
  SCENE: 'res://scenes/lab/lab.tscn',
  NAME: 'ЛАБОРАТОРИЯ',
  TITLES: { unknown: 'Число «?»', holes: 'Препятствия', tints: 'Цветные клетки', pinned: 'Закреплённый блок' },
  HEADS: { unknown: 'ЧИСЛО «?»', holes: 'ПРЕПЯТСТВИЯ', tints: 'ЦВЕТНЫЕ', pinned: 'ЗАКРЕПЛЁН' },
  // Запрос на игру из экрана «Лаборатории» (Game читает и сбрасывает).
  requested_mechanic: '',
  requested_index: 0,
  // Пройденные в этом запуске: "механика:номер" -> звёзды.
  done: {},

  mechanics() { return DATA.ORDER; },
  count(mechanic) { return (DATA.LEVELS[mechanic] || []).length; },
  // null — нет такого уровня (в Godot — пустой словарь).
  get_level(mechanic, index) {
    if (index < 1 || index > LabLevels.count(mechanic)) return null;
    const d = LevelPack.decode(DATA.LEVELS[mechanic][index - 1]);
    if (!d) return null;
    d.mechanic = mechanic;
    d.lab_index = index;
    return d;
  },
  title(mechanic) { return LabLevels.TITLES[mechanic] ?? mechanic; },
  header(mechanic, index) {
    const head = LabLevels.HEADS[mechanic] ?? LabLevels.title(mechanic).toUpperCase();
    return `${head} · ${index}/${LabLevels.count(mechanic)}`;
  },
  rule(mechanic) {
    switch (mechanic) {
      case 'holes': return 'Белые плитки — препятствия: на них блок не встанет';
      case 'pinned': return 'Серый блок закреплён: строй вокруг него';
      case 'unknown': return '«?» — размер неизвестен: подойдёт любой блок, но решение одно';
      case 'tints': return 'Цветную клетку накрывает только блок того же цвета';
    }
    return '';
  },
  next_after(mechanic, index) {
    if (index < LabLevels.count(mechanic)) return { mechanic, index: index + 1 };
    const order = LabLevels.mechanics();
    const k = order.indexOf(mechanic);
    if (k >= 0 && k + 1 < order.length) return { mechanic: order[k + 1], index: 1 };
    return null;
  },
  first_open() {
    const order = LabLevels.mechanics();
    for (const m of order) for (let i = 1; i <= LabLevels.count(m); i++) if (LabLevels.stars_of(m, i) === 0) return { mechanic: m, index: i };
    for (const m of order) if (LabLevels.count(m) > 0) return { mechanic: m, index: 1 };
    return null;
  },
  done_count(mechanic) {
    let n = 0;
    for (let i = 1; i <= LabLevels.count(mechanic); i++) if (LabLevels.stars_of(mechanic, i) > 0) n++;
    return n;
  },
  mark_done(mechanic, index, stars) {
    const key = `${mechanic}:${index}`;
    LabLevels.done[key] = Math.max(stars, LabLevels.done[key] | 0);
  },
  stars_of(mechanic, index) { return LabLevels.done[`${mechanic}:${index}`] | 0; },
};
