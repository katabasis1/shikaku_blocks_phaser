// Сессия 62 (22.3, только порт — в Godot нет): альбом наград — главы и достижения. Окно — scenes/ui/album_panel.js,
// кнопка — в меню слева под лидерами (красная точка — есть новое, ещё не просмотренное).
// Главы: первые Chapters.count() глав (у них названия и цвета); пройдена — уровень игрока ушёл за её последний уровень
// (GameState.chapters_done), текущая — глава уровня игрока (k/длина), дальше — закрытые. Главы после пачки (11-я и
// дальше, по 50 уровней) в альбом не входят — окно «Глава пройдена» и награда за них есть (GameState._grant_chapters).
// Достижения считаются из уже сохранённого прогресса (звёзды уровней, лучшая серия задачи дня), поэтому засчитываются
// задним числом и новых полей в облачном сохранении не нужно: уровни основного пути со звёздами (пропущенные без звёзд
// не в счёт), уровни на три звезды, лучшая серия задачи дня. Сброс прогресса их обнуляет (как и звёзды).
// «Просмотрено» — GameState.album_seen (id из unlocked_ids, только settings.cfg).
import { GameState } from '../autoload/game_state.js';
import { Chapters } from './chapters.js';

// Виды достижений: иконка (кадр атласа icons) и подпись под числом-целью (msgid).
const KINDS = {
  levels: { icon: 'node_green', caption: 'УРОВНЕЙ' },
  stars: { icon: 'star', caption: 'НА 3 ЗВЕЗДЫ' },
  streak: { icon: 'flame', caption: 'ЗАДАЧ ДНЯ ПОДРЯД' },
};
// Порядок — как в окне: первый ряд — первые ступени, второй — вторые (столбец — вид).
const ACHIEVEMENTS = [
  { id: 'levels_100', kind: 'levels', goal: 100 },
  { id: 'stars_50', kind: 'stars', goal: 50 },
  { id: 'streak_7', kind: 'streak', goal: 7 },
  { id: 'levels_500', kind: 'levels', goal: 500 },
  { id: 'stars_250', kind: 'stars', goal: 250 },
  { id: 'streak_30', kind: 'streak', goal: 30 },
];
const CHAPTER_ID = 'chapter:'; // id главы в unlocked_ids / album_seen: 'chapter:N'

export const ChapterState = { DONE: 0, CURRENT: 1, LOCKED: 2 };

export const Album = {
  KINDS, ACHIEVEMENTS, CHAPTER_ID,

  // Глав в альбоме (с названиями и цветами).
  chapter_count() { return Chapters.count(); },
  chapter_first(c) { return Chapters.FIRST[c - 1]; },
  chapter_state(c, level = GameState.level) {
    const done = GameState.chapters_done(level);
    if (c <= done) return ChapterState.DONE;
    return c === done + 1 ? ChapterState.CURRENT : ChapterState.LOCKED;
  },
  // Пройдено в текущей главе и её длина: [k, length].
  chapter_progress(level = GameState.level) { return [Chapters.done_in(level), Chapters.length_of(level)]; },
  chapters_done_shown(level = GameState.level) { return Math.min(GameState.chapters_done(level), Album.chapter_count()); },

  // Значение вида kind по сохранённому прогрессу.
  value_of(kind) {
    const S = GameState;
    if (kind === 'levels') { let n = 0; for (const v of S.level_stars.values()) if (v > 0) n += 1; return n; }
    if (kind === 'stars') { let n = 0; for (const v of S.level_stars.values()) if (v >= 3) n += 1; return n; }
    if (kind === 'streak') return Math.max(S.daily_best_streak | 0, S.daily_streak | 0);
    return 0;
  },
  progress(a) { return Math.min(Album.value_of(a.kind), a.goal); },
  is_unlocked(a) { return Album.value_of(a.kind) >= a.goal; },
  achievements_done() { return ACHIEVEMENTS.filter((a) => Album.is_unlocked(a)).length; },

  // Открытое сейчас: 'chapter:N' пройденных глав альбома и id полученных достижений.
  unlocked_ids() {
    const ids = [];
    for (let c = 1; c <= Album.chapters_done_shown(); c++) ids.push(CHAPTER_ID + c);
    for (const a of ACHIEVEMENTS) if (Album.is_unlocked(a)) ids.push(a.id);
    return ids;
  },
  new_ids() { return Album.unlocked_ids().filter((id) => !GameState.album_seen.has(id)); },
  is_new(id) { return !GameState.album_seen.has(id) && Album.unlocked_ids().includes(id); },
  has_new() { return Album.new_ids().length > 0; },
  // Игрок открыл альбом: всё открытое — просмотрено.
  mark_seen() { return GameState.set_album_seen(Album.unlocked_ids()); },
};
