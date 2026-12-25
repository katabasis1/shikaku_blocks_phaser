// Background (scenes/ui/background.gd): темп вихря и «Меньше движения», свет победы, тема главы с переходом,
// Bake на среднем/низком качестве (размер от растяжения окна, частота, переход на картинку со следующего кадра),
// VIEWPORT на низком, снятие Bake на высоком. Ожидания — как selftest._test_quality / _test_background.
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB } from '../src/gd/control.js';
import { UPDATE_ONCE } from '../src/gd/viewport.js';
import { GameState } from '../src/autoload/game_state.js';
import { Transition } from '../src/autoload/transition.js';
import { Quality, LOW, MID, HIGH } from '../src/autoload/quality.js';
import { Background } from '../src/scenes/ui/background.js';
import { Chapters } from '../src/scripts/chapters.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } };
const near = (a, b, e = 1e-4) => Math.abs(a - b) < e;
const root = new Window(); SceneTree.root = root; root._inside = true;
root.zoom = 2; // холст 1440×2560 px на 720×1280 единиц
ThemeDB.project = load('res://theme/main_theme.tres');
GameState.init();
root.add_child(Transition); root.add_child(Quality);
Quality.set_auto(false); Quality.set_level(HIGH);
const tick = async (dt = 1 / 60) => { SceneTree.frame(dt); for (let i = 0; i < 4; i++) await null; };
const frames = async (n, dt = 1 / 60) => { for (let i = 0; i < n; i++) await tick(dt); };
const log = console.log; console.log = (...a) => { if (!String(a[0]).startsWith('Качество:')) log(...a); };

const bg = load('res://scenes/ui/background.tscn').instantiate();
check(bg instanceof Background, 'скрипт подключён: ' + bg.constructor.name);
root.add_child(bg);
await frames(2);
check(near(bg.get_light(), 48 / 255) && !bg.is_win(), 'свет 48/255');
check(bg.get_speed() === (GameState.reduce_motion ? 1 : 8), 'темп ' + bg.get_speed());
const rs = bg.get_rect_size();
check(rs && rs.x === 720 && rs.y === 1280, 'rect_size = размер узла: ' + (rs && [rs.x, rs.y]));
const was_motion = GameState.reduce_motion;
GameState.set_reduce_motion(true);
check(bg.get_speed() === 1, '«Меньше движения»: темп 1');
GameState.set_reduce_motion(false);
check(bg.get_speed() === 8, 'обычный темп 8');

// Свет победы: переход 0.4 с, линейно.
bg.set_win(true);
await frames(12); // 0.2 с
check(bg.get_light() > 48 / 255 + 0.01 && bg.get_light() < 70 / 255 - 0.01, 'середина перехода света: ' + bg.get_light());
await frames(20);
check(near(bg.get_light(), 70 / 255) && bg.is_win(), 'победный свет 70/255');
bg.set_win(false, false);
check(near(bg.get_light(), 48 / 255), 'сразу обычный свет');

// Тема главы: та же — ничего; другая — переход 0.6 с.
const t1 = Chapters.theme_of(1);
const far = Chapters.theme_of(Chapters.FIRST[Chapters.FIRST.length - 1]);
bg.set_chapter_theme(t1, false);
check(bg.theme_colors().top.is_equal_approx(t1.top), 'тема 1 стоит');
bg.set_chapter_theme(far);
await frames(18); // 0.3 с
const mid = bg.theme_colors().top;
check(!mid.is_equal_approx(t1.top) && !mid.is_equal_approx(far.top), 'тема: середина перехода');
await frames(30);
check(bg.theme_colors().top.is_equal_approx(far.top) && bg.theme_colors().vignette.is_equal_approx(far.vignette), 'тема пришла');

// Среднее: Bake 0.5 × экран (zoom 2) = размер узла, 20 к/с; картинка — со следующего кадра.
Quality.set_level(MID);
const bake = bg.get_children(true).find((c) => c.name === 'Bake');
check(bake && !bg.is_baked(), 'Bake создан, картинки ещё нет');
const bs = bg.bake_size();
check(bs.x === 720 && bs.y === 1280, 'Bake среднее: ' + [bs.x, bs.y]);
check(bake.get_child_count() === 1 && bake.get_child(0).material.get_shader_parameter('use_baked') === false, 'Bake рисует шейдер (use_baked=false)');
await frames(2);
check(bg.is_baked() && bg.material.get_shader_parameter('use_baked') === true && bg.material.get_shader_parameter('baked') === bake.get_texture(), 'узел показывает картинку Bake');
check(bg.bake_fps() === 20, 'частота среднего 20');
let f0 = bg.bake_frames();
await frames(60);
check(Math.abs(bg.bake_frames() - f0 - 20) <= 1, 'за 1 с — 20 обновлений: ' + (bg.bake_frames() - f0));
// Повторное UPDATE_ONCE снимает «уже нарисован».
bake._done = true; bg._request_bake();
check(bake.render_target_update_mode === UPDATE_ONCE && bake._done === false, 'UPDATE_ONCE просит перерисовку');
// Свет победы на Bake — каждый кадр, и параметр уходит в оба материала.
f0 = bg.bake_frames();
bg.set_win(true);
await frames(10);
check(bg.bake_frames() - f0 >= 10, 'переход света — каждый кадр: ' + (bg.bake_frames() - f0));
check(near(bake.get_child(0).material.get_shader_parameter('light'), bg.get_light()), 'свет и в Bake');
await frames(20);

// Низкое: весь 2D в базовом разрешении -> множитель 1, Bake 0.5 узла, 10 к/с.
Quality.set_level(LOW);
const bl = bg.bake_size();
check(bl.x === 360 && bl.y === 640 && bg.bake_fps() === 10, 'Bake низкое: ' + [bl.x, bl.y] + ' @' + bg.bake_fps());
f0 = bg.bake_frames();
await frames(60);
check(Math.abs(bg.bake_frames() - f0 - 10) <= 1, 'за 1 с — 10 обновлений: ' + (bg.bake_frames() - f0));
// Окно поменяло размер — Bake тоже.
root._set_size(720, 1600); bg.set_size(new (bg.size.constructor)(720, 1600));
await frames(1);
check(bg.bake_size().y === 800 && bg.get_rect_size().y === 1600, 'resize: ' + [bg.bake_size().y, bg.get_rect_size().y]);

// Высокое: Bake убран, шейдер — по экрану.
Quality.set_level(HIGH);
await frames(1);
check(!bg.is_baked() && bg.bake_size().x === 0 && bg.material.get_shader_parameter('use_baked') === false, 'высокое: без Bake');
check(!bg.get_children(true).some((c) => c.name === 'Bake'), 'Bake удалён из дерева');
GameState.set_reduce_motion(was_motion);
console.log = log;
console.log(`background: ok ${ok}, bad ${bad}`);
if (bad) process.exit(1);
