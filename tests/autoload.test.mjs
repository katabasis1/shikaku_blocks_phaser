// Автозагрузки-узлы Transition + Quality в дереве (как main.js): шторка закрывает/открывает экран и меняет сцену,
// Quality: уровень из GameState, низкое -> root.content_scale_mode VIEWPORT, F3 — счётчик, F4 — уровень по кругу,
// во время шторки кадры не в счёт, новая сцена — разогрев заново.
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window, CONTENT_SCALE_MODE_VIEWPORT, CONTENT_SCALE_MODE_CANVAS_ITEMS } from '../src/gd/scene.js';
import { ThemeDB } from '../src/gd/control.js';
import { InputEventKey, Viewport, KEY_F3, KEY_F4 } from '../src/gd/input.js';
import { GameState } from '../src/autoload/game_state.js';
import { Transition } from '../src/autoload/transition.js';
import { Quality, LOW, MID, HIGH } from '../src/autoload/quality.js';
import { Phase } from '../src/scripts/quality_governor.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } };
const root = new Window(); SceneTree.root = root; root._inside = true;
ThemeDB.project = load('res://theme/main_theme.tres');
GameState.init();
root.add_child(Transition);
root.add_child(Quality);
// Кадр + микрозадачи: в браузере кадры — отдельные задачи, продолжения `await sig.wait()` успевают между ними.
const tick = async (dt = 1 / 60) => { SceneTree.frame(dt); for (let i = 0; i < 4; i++) await null; };
const frames = async (n, dt = 1 / 60) => { for (let i = 0; i < n; i++) await tick(dt); };

check(Quality.level === HIGH && root.content_scale_mode === CONTENT_SCALE_MODE_CANVAS_ITEMS, 'старт: высокое, canvas_items');
check(Quality.meter && !Quality.meter.visible, 'отладка: счётчик есть и скрыт');
SceneTree.change_scene_to_file('res://scenes/menu/menu.tscn');
await frames(2);
const menu = SceneTree.current_scene;
check(menu && menu.name, 'меню открыто');
check(Quality.governor.phase === Phase.WARM, 'новая сцена: разогрев');

// Шторка: кадры закрытия — не в счёт, сцена меняется под закрытым экраном.
Transition.change_scene('res://scenes/map/level_map.tscn');
check(Transition.is_busy(), 'шторка идёт');
let maxcov = 0, steps = 0;
while (Transition.is_busy() && steps < 600) { await tick(); maxcov = Math.max(maxcov, Transition.coverage()); steps++; }
check(!Transition.is_busy() && maxcov > 0.99, `шторка закрыла (${maxcov.toFixed(2)}) и открыла за ${steps} кадров`);
check(SceneTree.current_scene !== menu && SceneTree.current_scene.name, 'сцена сменилась: ' + (SceneTree.current_scene && SceneTree.current_scene.name));

// Ручной уровень: низкое -> VIEWPORT, сохранено в GameState, сигнал changed.
let got = [];
Quality.changed.connect((v) => got.push(v));
Quality.set_level(LOW);
check(root.content_scale_mode === CONTENT_SCALE_MODE_VIEWPORT && GameState.quality_level === LOW, 'низкое: VIEWPORT, сохранено');
check(Math.abs(Quality.particles() - 0.3) < 1e-9 && Quality.level_name() === 'низкое', 'низкое: доля частиц 0.3');
Quality.set_level(MID);
check(root.content_scale_mode === CONTENT_SCALE_MODE_CANVAS_ITEMS && Quality.particles() === 0.5, 'среднее: canvas_items, 0.5');
check(JSON.stringify(got) === JSON.stringify([LOW, MID]), 'changed: ' + JSON.stringify(got));
Quality.set_level(HIGH);

// F3 — счётчик, F4 — по кругу (высокое -> среднее), автоснижение выключено.
const key = (code) => { const e = new InputEventKey(); e.pressed = true; e.keycode = code; e.physical_keycode = code; Viewport.push_input(e); };
key(KEY_F3);
check(Quality.meter.visible, 'F3: счётчик показан');
await frames(70);
key(KEY_F4);
check(Quality.level === MID && !Quality.auto, 'F4: среднее, вручную');
check(/к\/с · качество: среднее \(вручную\) · частиц 0/.test(Quality.meter.meter_text()), 'текст: ' + Quality.meter.meter_text());
key(KEY_F3);
check(!Quality.meter.visible, 'F3: счётчик скрыт');

// Автоснижение на живом дереве: 30 к/с — спуск до низкого, затем откат и замок (как «потолок»).
Quality.set_auto(true); Quality.set_level(HIGH);
for (let t = 0; t < 40; t += 1 / 30) await tick(1 / 30);
check(Quality.governor.locked && Quality.level === HIGH, `30 к/с: откат и замок (уровень ${Quality.level}, замок ${Quality.governor.locked})`);
check(root.content_scale_mode === CONTENT_SCALE_MODE_CANVAS_ITEMS, 'после отката — canvas_items');

console.log(`autoload: ok ${ok}, bad ${bad}`);
if (bad) process.exit(1);
