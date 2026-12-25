// TexShadow (scripts/tex_shadow.gd): размер/положение по родителю и размытию, униформы, 49 / 9 отсчётов по качеству,
// следует за resized родителя; внутренний узел за родителем.
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB, TextureRect, EXPAND_IGNORE_SIZE } from '../src/gd/control.js';
import { Vector2 } from '../src/gd/math.js';
import { Color } from '../src/core/color.js';
import { GameState } from '../src/autoload/game_state.js';
import { Quality, LOW, MID, HIGH } from '../src/autoload/quality.js';
import { TexShadow } from '../src/scripts/tex_shadow.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } };
const near = (a, b) => Math.abs(a - b) < 1e-6;
const root = new Window(); SceneTree.root = root; root._inside = true;
ThemeDB.project = load('res://theme/main_theme.tres');
GameState.init(); root.add_child(Quality);
const log = console.log; console.log = (...a) => { if (!String(a[0]).startsWith('Качество:')) log(...a); };
Quality.set_auto(false); Quality.set_level(HIGH);

const star = new TextureRect();
star.expand_mode = EXPAND_IGNORE_SIZE; // как в меню/шапке: размер задаёт раскладка
star.texture = load('res://assets/icons/star.png');
star.size = new Vector2(42, 42);
root.add_child(star);
const sh = TexShadow.attach(star, new Vector2(0, 6), 7.5, new Color(0.2, 0.1, 0.3), 0.4);
SceneTree.frame(1 / 60);
check(sh.get_parent() === star && sh.show_behind_parent && star.get_child_count() === 0 && star.get_child_count(true) === 1, 'внутренний узел за родителем');
const m = Math.ceil(7.5 * 3);           // 23
const my = Math.ceil(7.5 * 3 + 6);      // 29
check(sh.position.x === -m && sh.position.y === -my && sh.size.x === 42 + 2 * m && sh.size.y === 42 + 2 * my, `рамка ${sh.position.x},${sh.position.y} ${sh.size.x}×${sh.size.y}`);
const P = (n) => sh.material.get_shader_parameter(n);
check(P('src') === star.texture && P('tex_lo').y === my && P('tex_size').x === 42 && P('offset').y === 6 && P('blur') === 7.5, 'униформы');
check(near(sh.get_strength(), 0.4) && sh.samples() === 49 && P('reach') === 3 && P('step_k') === 0.75 && P('lod_bias') === 0, 'высокое: 49 отсчётов');
Quality.set_level(MID);
check(sh.samples() === 49, 'среднее: 49');
Quality.set_level(LOW);
check(sh.samples() === 9 && P('step_k') === 1.25 && near(P('lod_bias'), Math.log2(7.5) - 0.5), 'низкое: 9 отсчётов, lod_bias ' + P('lod_bias'));
Quality.set_level(HIGH);
check(sh.samples() === 49 && P('lod_bias') === 0, 'обратно 49');
// Родитель вырос — тень следом (как HudHeader.layout_score_row: offset/blur и refresh).
sh.offset = new Vector2(0, 0.14 * 30); sh.blur = 0.18 * 30;
star.size = new Vector2(60, 60);
SceneTree.frame(1 / 60);
const m2 = Math.ceil(0.18 * 30 * 3), m2y = Math.ceil(0.18 * 30 * 3 + 0.14 * 30);
check(sh.size.x === 60 + 2 * m2 && sh.size.y === 60 + 2 * m2y && P('tex_size').x === 60, `resized: ${sh.size.x}×${sh.size.y}`);
// Без родителя-TextureRect refresh ничего не делает.
const lone = new TexShadow(); lone.refresh();
check(lone.size.x === 0, 'без родителя — ничего');
console.log = log;
console.log(`tex_shadow: ok ${ok}, bad ${bad}`);
if (bad) process.exit(1);
