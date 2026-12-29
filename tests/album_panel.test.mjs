// Сессия 62 (22.3): альбом в настоящем меню. Кнопка с медалью — под «Лидерами», того же размера; красная точка —
// есть новое (Album.has_new), после открытия альбома гаснет и загорается снова на новом. Окно (щелчок мышью по кнопке
// через Viewport.push_input): «ГЛАВЫ k/10», медальоны (пройденные / текущая с «k/длина» / закрытые), выбрана текущая
// глава — строка «ГЛАВА N · НАЗВАНИЕ» и медальон крупнее; щелчок по медальону — выбрать. «ДОСТИЖЕНИЯ k/6», плитки:
// цель, подпись (≤ 2 строк, слова влезают), полоска, «v/цель»; полученное — золотое. Точки — на новом с прошлого
// открытия, при повторном открытии — нет. Esc и «ГОТОВО» закрывают; пока окно открыто, меню не реагирует. Язык.
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB } from '../src/gd/control.js';
import { Vector2 } from '../src/gd/math.js';
import { InputEventKey, InputEventMouseButton, MOUSE_BUTTON_LEFT, KEY_ESCAPE, Viewport } from '../src/gd/input.js';
import { Time } from '../src/core/env.js';
import { tr, fmt } from '../src/core/i18n.js';
import { GameState } from '../src/autoload/game_state.js';
import { Audio } from '../src/autoload/audio.js';
import { Transition } from '../src/autoload/transition.js';
import { Chapters } from '../src/scripts/chapters.js';
import { Album, ChapterState } from '../src/scripts/album.js';
import { AlbumPanel } from '../src/scenes/ui/album_panel.js';
import { Menu } from '../src/scenes/menu/menu.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } return !!c; };
const root = new Window(); SceneTree.root = root; root._inside = true;
ThemeDB.project = load('res://theme/main_theme.tres');
let clock = 1e6;
Time.get_ticks_usec = () => Math.floor(clock);
Time.get_ticks_msec = () => Math.floor(clock / 1000);
const DT = 1 / 60;
const tick = (dt = DT) => { clock += dt * 1e6; SceneTree.frame(dt); };
const run = (sec) => { const n = Math.ceil(sec / DT); for (let i = 0; i < n; i++) tick(); };
GameState.init();
GameState.reset_progress();
GameState.learn(0x7fffffff);
GameState.set_language('ru');
let clicks = 0;
Audio.play = (s) => { if (s === Audio.CLICK) clicks++; };
Audio.play_pitched = () => {};
let scenes = 0;
Transition.change_scene = () => { scenes++; };

const press = (p) => {
  for (const down of [true, false]) {
    const e = new InputEventMouseButton(); e.button_index = MOUSE_BUTTON_LEFT; e.pressed = down;
    e.position = p.clone(); e.global_position = p.clone(); Viewport.push_input(e);
    tick();
  }
  run(3 * DT);
};
const center = (c) => { const r = c.get_global_rect(); return new Vector2(r.position.x + r.size.x / 2, r.position.y + r.size.y / 2); };
const key = (code) => {
  for (const down of [true, false]) {
    const e = new InputEventKey(); e.keycode = code; e.physical_keycode = code; e.pressed = down; Viewport.push_input(e);
  }
  run(3 * DT);
};

const menu = load('res://scenes/menu/menu.tscn').instantiate();
root.add_child(menu);
run(0.5);
const ab = menu.album_button, lb = menu.leaders_button, p = menu.album_panel, dot = menu.album_dot;
check(p instanceof AlbumPanel && !p.visible && ab && ab.face && ab.face.texture, 'нет окна или кнопки альбома');
check(ab.offset_left === lb.offset_left && ab.offset_top === lb.offset_bottom + Menu.ALBUM_GAP
  && ab.size.equals(lb.size), `кнопка альбома ${ab.position} ${ab.size}, лидеры ${lb.position} ${lb.size}`);
check(ab.get_index() < p.get_index() && p.get_index() > menu.shop_panel.get_index(), 'окно альбома не поверх меню');
check(!Album.has_new() && !dot.visible, 'уровень 1: точка горит');

// Прогресс: уровень 137 — главы 1–2 пройдены, 3-я текущая (37–… -> «36/50»); звёзды 1-2-3 по кругу; лучшая серия 9.
GameState.level = 137;
GameState.level_stars.clear();
for (let n = 1; n < 137; n++) GameState.level_stars.set(n, 1 + (n % 3));
GameState.daily_best_streak = 9;
GameState.progress_changed.emit();
run(3 * DT);
check(Album.has_new() && dot.visible, 'новое есть, точки нет');
const want_new = ['chapter:1', 'chapter:2', 'levels_100', 'streak_7'];
check(JSON.stringify(Album.new_ids().sort()) === JSON.stringify(want_new.slice().sort()), `новое ${Album.new_ids()}`);

press(center(ab));
check(p.visible && clicks >= 1, 'щелчок по кнопке не открыл альбом');
check(!dot.visible && !Album.has_new(), 'после открытия точка не погасла');
check(p.title_label.text === 'АЛЬБОМ' && p.chapters_head.text === 'ГЛАВЫ 2/10' && p.achievements_head.text === 'ДОСТИЖЕНИЯ 2/6',
  `заголовки «${p.title_label.text}» «${p.chapters_head.text}» «${p.achievements_head.text}»`);
const [k, len] = Album.chapter_progress();
check(p.cells.length === 10 && p.cells.every(({ c, medal }) => medal.chapter === c
  && medal.state === (c <= 2 ? ChapterState.DONE : c === 3 ? ChapterState.CURRENT : ChapterState.LOCKED)
  && medal.progress === (c === 3 ? `${k}/${len}` : '') && medal.fresh === (c <= 2)),
  `медальоны ${p.cells.map(({ medal }) => medal.state + ':' + medal.progress + (medal.fresh ? '*' : '')).join(' ')}`);
check(p.selected === 3 && p.chapter_line.text === fmt(tr(Chapters.HEAD), 3, tr(Chapters.name_of(Album.chapter_first(3))))
  && p.cells[2].medal.scale.x === AlbumPanel.SELECT_SCALE && p.cells[0].medal.scale.x === 1,
  `выбрана ${p.selected} «${p.chapter_line.text}»`);
const t = Object.fromEntries(p.tiles.map((x) => [x.a.id, x]));
check(p.tiles.length === 6 && t.levels_100.bar.gold && t.levels_100.bar.k === 1 && t.levels_100.count.text === '100/100'
  && t.levels_100.dot.visible && t.streak_7.dot.visible && !t.stars_50.dot.visible,
  `плитки: ${p.tiles.map((x) => x.a.id + ' ' + x.count.text + (x.dot.visible ? '*' : '')).join(', ')}`);
check(!t.levels_500.bar.gold && Math.abs(t.levels_500.bar.k - 136 / 500) < 1e-9 && t.levels_500.count.text === '136/500'
  && t.streak_30.count.text === '9/30', `прогресс ${t.levels_500.count.text} ${t.streak_30.count.text}`);
check(p.tiles.every((x) => x.goal.text === String(x.a.goal) && x.caption.text === tr(Album.KINDS[x.a.kind].caption)),
  'цели или подписи плиток');
// Окно влезает в экран меню, «ГОТОВО» — внутри карточки.
const card = p.card.get_global_rect(), vp = menu.get_global_rect();
check(card.position.y >= vp.position.y && card.end.y <= vp.end.y && card.encloses(p.done_button.get_global_rect()),
  `карточка ${card.position} ${card.size} в ${vp.size}`);

// Пока окно открыто, меню не реагирует (кнопка «Играть» под затемнением).
const sc = scenes;
menu._on_play_pressed && menu._on_play_pressed();
check(scenes === sc, 'при открытом альбоме сработало «Играть»');

// Щелчок по медальону главы 1 — выбрана, строка сменилась.
press(center(p.cells[0].cell));
check(p.selected === 1 && p.chapter_line.text === fmt(tr(Chapters.HEAD), 1, tr(Chapters.name_of(1)))
  && p.cells[0].medal.scale.x === AlbumPanel.SELECT_SCALE && p.cells[2].medal.scale.x === 1, `щелчок: выбрана ${p.selected}`);
press(center(p.cells[7].cell));
check(p.selected === 8 && p.visible, `закрытая глава 8: выбрана ${p.selected}`);

// Подписи на всех языках: ≤ 2 строк, каждое слово влезает в ширину.
for (const lang of ['ru', 'en', 'tr', 'es', 'pt', 'fr', 'de', 'it']) {
  GameState.set_language(lang);
  run(2 * DT);
  for (const x of p.tiles) {
    const f = x.caption.get_theme_font('font'), fs = x.caption.get_theme_font_size('font_size');
    const wide = x.caption.text.split(/\s+/).filter((w) => f.get_string_size(w, 0, -1, fs).x > x.caption.size.x + 0.5);
    check(x.caption.get_line_count() <= AlbumPanel.CAPTION_LINES && wide.length === 0,
      `${lang} ${x.a.id} «${x.caption.text}» @${fs}: строк ${x.caption.get_line_count()}, ширина ${x.caption.size.x}, не влезли ${wide}`);
  }
  const lf = p.chapter_line.get_theme_font('font'), lfs = p.chapter_line.get_theme_font_size('font_size');
  check(lf.get_string_size(p.chapter_line.text, 0, -1, lfs).x <= AlbumPanel.LINE_W + 0.5, `${lang}: строка главы «${p.chapter_line.text}»`);
}
GameState.set_language('de');
run(2 * DT);
check(p.title_label.text === 'ALBUM' && p.chapters_head.text === 'KAPITEL 2/10' && p.achievements_head.text === 'ERFOLGE 2/6',
  `de: «${p.title_label.text}» «${p.chapters_head.text}» «${p.achievements_head.text}»`);
GameState.set_language('ru');
run(2 * DT);

// Esc — закрыть.
key(KEY_ESCAPE);
check(!p.visible, 'Esc не закрыл альбом');
// Повторно: точек нет; «ГОТОВО» закрывает.
press(center(ab));
check(p.visible && p.cells.every(({ medal }) => !medal.fresh) && p.tiles.every((x) => !x.dot.visible), 'повторно: точки остались');
press(center(p.done_button));
check(!p.visible, '«ГОТОВО» не закрыл альбом');

// Новое после просмотра: глава 3 пройдена (уровень 151) — точка снова, в окне — на медальоне 3.
GameState.level = 151;
GameState.progress_changed.emit();
run(3 * DT);
check(dot.visible && JSON.stringify(Album.new_ids()) === JSON.stringify(['chapter:3']), `глава 3: новое ${Album.new_ids()}`);
p.open();
run(3 * DT);
check(p.cells[2].medal.fresh && !p.cells[0].medal.fresh && p.selected === 4 && !dot.visible, 'глава 3: точка на медальоне');
p.close();

console.log(`album_panel: ok ${ok}, bad ${bad}`);
if (bad) process.exitCode = 1;
