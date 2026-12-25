// MenuLogo + LogoSparkles (scenes/menu/menu_logo.gd, logo_sparkles.gd) в настоящей сцене меню (menu.tscn): поле 4×3,
// размер и масштаб, свечение (Halo) первым ребёнком, вход (блоки падают, свечение и искры проявляются), парение
// двойки, сама садится через FIRST_HOVER и поднимается через HOLD_TIME, касание (tap и щелчок мышью через gui_input) —
// посадка со звуком, вздрагивание, всплеск искр и свечения, «Меньше движения». Ожидания — selftest._test_menu (логотип).
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB } from '../src/gd/control.js';
import { Vector2 } from '../src/gd/math.js';
import { InputEventMouseButton, MOUSE_BUTTON_LEFT } from '../src/gd/input.js';
import { GameState } from '../src/autoload/game_state.js';
import { Audio } from '../src/autoload/audio.js';
import { Block } from '../src/scenes/game/block.js';
import { MenuLogo } from '../src/scenes/menu/menu_logo.js';
import { LogoSparkles } from '../src/scenes/menu/logo_sparkles.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } };
const near = (a, b, e = 1e-4) => Math.abs(a - b) < e;
const root = new Window(); SceneTree.root = root; root._inside = true;
ThemeDB.project = load('res://theme/main_theme.tres');
GameState.init();
let T = 0; // время с первого кадра меню, с
const tick = async (dt = 1 / 60) => { SceneTree.frame(dt); T += dt; for (let i = 0; i < 4; i++) await null; };
const run = async (sec, f) => { for (let t = 0; t < sec - 1e-9; t += 1 / 60) { await tick(); if (f) f(); } };
const was_motion = GameState.reduce_motion;
GameState.reduce_motion = false;
// Звуки — журнал вместо проигрывания.
const sounds = [];
const orig_play = Audio.play;
Audio.play = (s, v = 0.05, p = 1.0) => { sounds.push([s, p]); };

const menu = load('res://scenes/menu/menu.tscn').instantiate();
root.add_child(menu);
menu.size = new Vector2(720, 1280);
await tick();
const logo = menu.get_node('Content/Logo');
check(logo instanceof MenuLogo, 'скрипт логотипа подключён');
const content = menu.get_node('Content');
const hero = logo.hero;

// Поле 4×3: блоки на своих местах закрывают его ровно по разу, площади по клеткам зеркальны.
const grid = new Map(), cell_area = new Map(), areas = [];
for (const b of logo.blocks()) {
  areas.push(b.area);
  const at = logo.home(b).div(Block.CELL).round();
  for (let y = 0; y < b.cells.y; y++) for (let x = 0; x < b.cells.x; x++) {
    const k = `${at.x + x},${at.y + y}`;
    grid.set(k, (grid.get(k) || 0) + 1);
    cell_area.set(k, b.area);
  }
}
areas.sort((a, b) => a - b);
let tiled = grid.size === MenuLogo.GRID.x * MenuLogo.GRID.y;
for (let y = 0; y < MenuLogo.GRID.y; y++) for (let x = 0; x < MenuLogo.GRID.x; x++)
  tiled = tiled && grid.get(`${x},${y}`) === 1 && cell_area.get(`${x},${y}`) === cell_area.get(`${MenuLogo.GRID.x - 1 - x},${y}`);
check(areas.join() === '2,3,3,4' && tiled, `поле 4×3: ${areas} ${[...grid]}`);
check(logo.size.equals(new Vector2(480, 360)) && near(logo.position.x + logo.size.x * 0.5, content.size.x * 0.5, 0.5)
  && near(logo.blocks_root.scale.x, MenuLogo.CELL / Block.CELL), `размер ${logo.size}, место ${logo.position}, масштаб ${logo.blocks_root.scale}`);
check(logo.get_child(0) === logo.halo && logo.halo.name === 'Halo' && logo.sparkles instanceof LogoSparkles
  && logo.sparkles.get_parent() === logo && logo.sparkles.size.equals(logo.size), 'Halo — первым ребёнком, искры поверх, размер логотипа');
const hm = logo.halo.material;
check(near(hm.get_shader_parameter('spin'), MenuLogo.HALO_SPIN) && hm.get_shader_parameter('radius') === 400
  && logo.halo.size.equals(new Vector2(820, 800)) && logo.halo.position.equals(new Vector2(-170, -240)),
  `Halo: spin ${hm.get_shader_parameter('spin')}, размер ${logo.halo.size}, место ${logo.halo.position}`);
check(logo.mouse_filter === 0 && logo.mouse_default_cursor_shape === 2, 'логотип ловит мышь, курсор-рука');

// Вход: свечение и искры проявляются, блоки выезжают сверху.
check(logo.halo.modulate.a < 0.01 && logo.sparkles.modulate.a < 0.01, `вход: свечение ${logo.halo.modulate.a}, искры ${logo.sparkles.modulate.a}`);
const left = logo.block_left;
let left_moved = false;
await run(0.35, () => { if (left.visual.position.y < -1) left_moved = true; });
check(left_moved, 'вход: тройка слева падает сверху');
await run(0.8);
check(near(logo.halo.modulate.a, 1, 1e-3) && near(logo.sparkles.modulate.a, 1, 1e-3), `после входа: свечение ${logo.halo.modulate.a}, искры ${logo.sparkles.modulate.a}`);
check(logo.blocks().every((b) => b.visual.position.length() < 0.01), 'после входа блоки на местах');

// Двойка парит «в руке» над своим местом.
check(!GameState.reduce_motion && near(logo.hover, 1) && hero.lifted && hero.position.y < logo.home(hero).y - MenuLogo.HOVER_UP * 0.5
  && near(hero.scale.x, Block.LIFT_SCALE) && hero.tilt > 0.05, `двойка парит: hover ${logo.hover}, ${hero.position} (место ${logo.home(hero)})`);
// Парение: высота меняется (BOB), в пределах HOVER_UP ± BOB.
let ymin = 1e9, ymax = -1e9;
await run(0.6, () => { if (!logo.landed) { ymin = Math.min(ymin, hero.position.y); ymax = Math.max(ymax, hero.position.y); } });
check(ymax - ymin > 2 && ymin >= -MenuLogo.HOVER_UP - MenuLogo.BOB - 0.01 && ymax <= -MenuLogo.HOVER_UP + MenuLogo.BOB + 0.01,
  `парение: y ${ymin.toFixed(2)}…${ymax.toFixed(2)}`);
// Искры мерцают в своих пределах.
const sp = logo.sparkles;
let rr = true;
for (let i = 0; i < LogoSparkles.POINTS.length; i++) {
  const s = sp.sparkle_state(i), p = LogoSparkles.POINTS[i];
  rr = rr && s.r <= p[2] + 1e-6 && s.r >= p[2] * (1 - LogoSparkles.TWINKLE) - 1e-6 && s.a >= LogoSparkles.ALPHA_MIN - 1e-6 && s.a <= 1;
}
check(rr && sp.burst === 0, 'искры: радиус и прозрачность в пределах мерцания');

// Сама садится через FIRST_HOVER после входа (без звука), через HOLD_TIME поднимается.
sounds.length = 0;
check(!logo.landed, `до FIRST_HOVER (${T.toFixed(2)} с) двойка не садится`);
await run(MenuLogo.FIRST_HOVER + MenuLogo.DROP_TIME + 0.1 - T);
check(logo.landed && !hero.lifted && hero.position.distance_to(logo.home(hero)) < 0.5 && sounds.length === 0,
  `сама села через FIRST_HOVER: landed ${logo.landed}, ${hero.position}, звуков ${sounds.length}`);
await run(MenuLogo.HOLD_TIME + MenuLogo.LIFT_TIME + 0.1);
check(!logo.landed && hero.lifted && logo.hover > 0.9, `сама поднялась: hover ${logo.hover}`);

// Касание: падает на место со звуком, вздрагивает, всплеск искр и свечения.
sounds.length = 0;
logo.tap();
let max_scale = 1, max_burst = 0, max_glow = 0;
await run(MenuLogo.DROP_TIME + 0.1, () => {
  max_scale = Math.max(max_scale, logo.scale.x); max_burst = Math.max(max_burst, sp.burst);
  max_glow = Math.max(max_glow, hm.get_shader_parameter('glow_color').a);
});
check(logo.landed && !hero.lifted && hero.position.distance_to(logo.home(hero)) < 0.5 && near(hero.scale.x, 1) && Math.abs(hero.tilt) < 1e-5,
  `после касания двойка на месте: ${hero.position}, hover ${logo.hover}, масштаб ${hero.scale.x}, наклон ${hero.tilt}`);
check(sounds.length === 2 && sounds[0][0] === Audio.PLACE && sounds[1][0] === Audio.NOTE && near(sounds[1][1], Audio.place_pitch(2, 0)),
  `звуки касания: ${JSON.stringify(sounds)}`);
check(max_scale > 1.02 && max_burst > 0.8 && max_glow > MenuLogo.HALO_COLOR.a * 1.3,
  `посадка: вздрагивание ${max_scale.toFixed(3)}, искры ${max_burst.toFixed(2)}, свечение ${max_glow.toFixed(3)}`);
check(near(sp.sparkle_state(0).r / LogoSparkles.POINTS[0][2], (1 - LogoSparkles.TWINKLE * (1 - sp.twinkle(0))) * (1 + LogoSparkles.BURST_SCALE * sp.burst)),
  'всплеск: искры крупнее на BURST_SCALE');
await run(MenuLogo.PULSE_TIME);
check(sp.burst === 0 && near(logo.scale.x, 1, 1e-3) && near(hm.get_shader_parameter('glow_color').a, MenuLogo.HALO_COLOR.a) && near(logo.halo.scale.x, 1),
  `после всплеска: искры ${sp.burst}, масштаб ${logo.scale.x}, свечение ${hm.get_shader_parameter('glow_color').a}`);
// Уже на месте — касание: ещё удар (звук, двойка остаётся).
sounds.length = 0;
logo.tap();
check(logo.landed && sounds.length === 2 && sp.burst === 1, 'касание лежащей двойки — ещё удар');
await run(MenuLogo.HOLD_TIME + MenuLogo.LIFT_TIME + 0.1);
check(!logo.landed && hero.lifted && logo.hover > 0.9, `снова поднялась: hover ${logo.hover}`);

// Щелчок левой кнопкой мыши (gui_input) — касание; правая — нет.
const click = (btn) => { const e = new InputEventMouseButton(); e.button_index = btn; e.pressed = true; logo.gui_input.emit(e); };
click(2);
check(!logo._tween || !logo._tween.is_running() || logo.hover > 0.99, 'правая кнопка не сажает');
sounds.length = 0;
click(MOUSE_BUTTON_LEFT);
await run(MenuLogo.DROP_TIME + 0.05);
check(logo.landed && sounds.length === 2, `щелчок мышью — посадка: ${logo.landed}, звуков ${sounds.length}`);

// «Меньше движения»: двойка над местом без парения, касание не сажает (только звук и вспышка), лучи стоят.
GameState.reduce_motion = true;
await tick(); await tick();
const still_at = hero.position.clone();
sounds.length = 0;
logo.tap();
await run(MenuLogo.DROP_TIME + 0.1);
check(!logo.landed && near(logo.hover, 1) && hero.position.distance_to(still_at) < 0.01
  && near(hero.position.y, logo.home(hero).y - MenuLogo.HOVER_UP) && near(hero.tilt, MenuLogo.HOVER_TILT) && hero.lifted,
  `«меньше движения»: двойка ${still_at} -> ${hero.position}`);
check(sounds.length === 1 && sounds[0][0] === Audio.NOTE && hm.get_shader_parameter('spin') === 0 && sp.still
  && sp.twinkle(3) === 1 && near(logo.scale.x, 1) && sp.burst === 0, `«меньше движения»: звуки ${JSON.stringify(sounds)}, лучи ${hm.get_shader_parameter('spin')}`);
await run(MenuLogo.HOVER_TIME + 1.0);
check(!logo.landed && hero.position.distance_to(still_at) < 0.01, '«меньше движения»: сама не садится');
GameState.reduce_motion = false;
await tick();
check(near(hm.get_shader_parameter('spin'), MenuLogo.HALO_SPIN) && !sp.still, 'движение вернулось: лучи вращаются, искры мерцают');

// Логотип входит заново при «Меньше движения»: без выезда, свечение видно сразу.
GameState.reduce_motion = true;
const menu2 = load('res://scenes/menu/menu.tscn').instantiate();
root.add_child(menu2);
await tick();
const logo2 = menu2.get_node('Content/Logo');
check(logo2.halo.modulate.a === 1 && logo2.sparkles.modulate.a === 1 && logo2.blocks().every((b) => b.visual.position.length() < 0.01)
  && near(logo2.hero.position.y, logo2.home(logo2.hero).y - MenuLogo.HOVER_UP), '«меньше движения»: вход без выезда и проявления');
menu2.free();
menu.free();
await tick();

Audio.play = orig_play;
GameState.reduce_motion = was_motion;
console.log(`menu_logo: ok ${ok}, bad ${bad}`);
if (bad) process.exit(1);
