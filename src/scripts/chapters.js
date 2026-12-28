// Перенос scripts/chapters.gd. Главы основного пути: номер, название, тема фона, новая идея.
import { Color } from '../core/color.js';
import { LevelPack } from './level_pack.js';
import { idiv, clampi } from '../core/geom.js';

const C = (s) => Color.html(s);
export const Chapters = {
  FIRST: [1, 61, 101, 151, 201, 251, 301, 351, 401, 451],
  LOOP_SPAN: 50,
  NAMES: ['СУМЕРКИ', 'ЗВЁЗДЫ', 'ПОЛНОЧЬ', 'ЛУНА', 'КОМЕТА', 'СИЯНИЕ', 'ТУМАННОСТЬ', 'ГАЛАКТИКА', 'КОСМОС', 'РАССВЕТ'], // msgid
  IDEAS: ['', 'Новое: длинные блоки 5 и 10', 'Новое: большой блок 12', 'Новое: препятствия', 'Новое: закреплённый блок',
    'Новое: цветные клетки', 'Новое: число «?»', 'Все новинки вперемешку', '', ''], // msgid
  HEAD: 'ГЛАВА %d · %s', // msgid
  // 22.4 (сессия 59): прогресс главы в меню — «ГЛАВА 1 · 12/60» (пройдено в главе / уровней в главе).
  PROGRESS: 'ГЛАВА %d · %d/%d', // msgid
  // 22.4: каждый CROWN_EVERY-й уровень основного пути — «коронный» (в пачке это скачок сложности): корона на
  // карте и второй залп конфетти при победе.
  CROWN_EVERY: 10,
  THEMES: [
    { top: C('#4A36E0'), mid: C('#6A42E4'), bottom: C('#9A4CDB'), vignette: C('#140646'), deep: C('#34168F'), cool: C('#808CFF'), warm: C('#DA5CF0') },
    { top: C('#0555B7'), mid: C('#016CC3'), bottom: C('#0A8FD1'), vignette: C('#00192F'), deep: C('#003B66'), cool: C('#6597DE'), warm: C('#69AAFE') },
    { top: C('#162671'), mid: C('#24338D'), bottom: C('#4843AA'), vignette: C('#000017'), deep: C('#020445'), cool: C('#50659C'), warm: C('#7F57CE') },
    { top: C('#40546E'), mid: C('#516C88'), bottom: C('#7291A4'), vignette: C('#0C1821'), deep: C('#24394C'), cool: C('#7F8FA2'), warm: C('#97B1CD') },
    { top: C('#025E78'), mid: C('#027D8C'), bottom: C('#31A5A5'), vignette: C('#002023'), deep: C('#00454B'), cool: C('#6798AA'), warm: C('#4DC7DB') },
    { top: C('#025350'), mid: C('#007C59'), bottom: C('#36A558'), vignette: C('#001C0E'), deep: C('#01422A'), cool: C('#5F8A87'), warm: C('#02CC96') },
    { top: C('#7B1B94'), mid: C('#AB2097'), bottom: C('#D8508F'), vignette: C('#2B0029'), deep: C('#5E005A'), cool: C('#AD71C2'), warm: C('#FE7A93') },
    { top: C('#601A5D'), mid: C('#A31B45'), bottom: C('#D26C28'), vignette: C('#1E0008'), deep: C('#540022'), cool: C('#936190'), warm: C('#F39409') },
    { top: C('#16142E'), mid: C('#241C43'), bottom: C('#3D285C'), vignette: C('#02010B'), deep: C('#02000C'), cool: C('#48495E'), warm: C('#673F77') },
    { top: C('#3D73B6'), mid: C('#BB76B5'), bottom: C('#F0AD7F'), vignette: C('#472D48'), deep: C('#774979'), cool: C('#8AB2E3'), warm: C('#FFDAB0') },
  ],
  VIGNETTE_ALPHA: 0.470588,

  count() { return Chapters.FIRST.length; },
  index_of(level) {
    const n = Chapters._base_level(level);
    let i = Chapters.FIRST.length - 1;
    while (i > 0 && n < Chapters.FIRST[i]) i -= 1;
    return i;
  },
  number_of(level) {
    const total = LevelPack.count();
    if (level <= total) return Chapters.index_of(level) + 1;
    return Chapters.FIRST.length + 1 + idiv(level - total - 1, Chapters.LOOP_SPAN);
  },
  first_level(level) {
    const total = LevelPack.count();
    if (level <= total) return Chapters.FIRST[Chapters.index_of(Math.max(level, 1))];
    return total + 1 + idiv(level - total - 1, Chapters.LOOP_SPAN) * Chapters.LOOP_SPAN;
  },
  is_start(level) { return level >= 1 && Chapters.first_level(level) === level; },
  // Уровней в главе уровня level: главы пачки неравные (1–60, 61–100, дальше по 50), после пачки — по LOOP_SPAN.
  length_of(level) {
    const total = LevelPack.count();
    if (level > total) return Chapters.LOOP_SPAN;
    const i = Chapters.index_of(Math.max(level, 1));
    return (i + 1 < Chapters.FIRST.length ? Chapters.FIRST[i + 1] : total + 1) - Chapters.FIRST[i];
  },
  // Пройдено уровней в главе, если текущий (первый непройденный) — level: 0 … length_of(level) − 1.
  done_in(level) { return Math.max(level, 1) - Chapters.first_level(level); },
  has_crown(level) { return level >= Chapters.CROWN_EVERY && level % Chapters.CROWN_EVERY === 0; },
  starts_upto(level) {
    const total = LevelPack.count();
    let k = 0;
    for (const f of Chapters.FIRST) if (f >= 2 && f <= Math.min(level, total)) k += 1;
    if (level > total) k += 1 + idiv(level - total - 1, Chapters.LOOP_SPAN);
    return k;
  },
  name_of(level) { return Chapters.NAMES[Chapters.index_of(level)]; },
  idea_of(level) { return level > LevelPack.count() ? '' : Chapters.IDEAS[Chapters.index_of(level)]; },
  theme_of(level) {
    const t = { ...Chapters.THEMES[Chapters.index_of(level)] };
    t.vignette = t.vignette.withAlpha(Chapters.VIGNETTE_ALPHA);
    return t;
  },
  _base_level(level) {
    const total = LevelPack.count();
    if (level <= total) return Math.max(level, 1);
    const first = clampi(LevelPack.DATA.LOOP_FROM, 1, total);
    const span = total - first + 1;
    return first + ((level - total - 1) % span);
  },
};
