// Block (scenes/game/block.gd) без сцены игры: размер и цвет по cells, цифра и униформы, number_cell, поворот
// со смазом, подъём (тень, поля), масштаб на экране (px через NOTIFICATION_TRANSFORM_CHANGED), закрытие числа
// (вспышка, галочка Visual/Check, волна света, отмена посреди), выезд в лоток, мозаика, трещина, vanish.
// Ожидания — selftest._test_close_number и соседние (там — на живом уровне; здесь блок сам по себе).
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB, Control } from '../src/gd/control.js';
import { Vector2 } from '../src/gd/math.js';
import { Color } from '../src/core/color.js';
import { GameState } from '../src/autoload/game_state.js';
import { Block } from '../src/scenes/game/block.js';
import { Palette } from '../src/scripts/palette.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } };
const near = (a, b, e = 1e-4) => Math.abs(a - b) < e;
const root = new Window(); SceneTree.root = root; root._inside = true;
ThemeDB.project = load('res://theme/main_theme.tres');
GameState.init();
const tick = async (dt = 1 / 60) => { SceneTree.frame(dt); for (let i = 0; i < 4; i++) await null; };
const run = async (sec, f) => { for (let t = 0; t < sec; t += 1 / 60) { await tick(); if (f) f(); } };
const was_motion = GameState.reduce_motion;
GameState.set_reduce_motion(false);
const cfg = Block.cfg();

const holder = new Control(); root.add_child(holder);
const b = load('res://scenes/game/block.tscn').instantiate();
check(b instanceof Block, 'скрипт подключён');
b.cells = new Vector2(3, 2);
holder.add_child(b);
await tick();
const P = (n) => b.shape.material.get_shader_parameter(n);
check(b.size.x === 300 && b.size.y === 200 && b.area === 6, 'размер 300×200, площадь 6');
check(b.number_label.text === '6' && b.number_label.size.x === 300 && near(b.number_label.position.y, -4.5), 'цифра по центру, выше на 0.6 губы');
check(b.shape.color.is_equal_approx(Palette.color_for(6)), 'цвет площади');
check(P('cells').x === 3 && P('rect_size').y === 200 && near(P('num_center').y, 95.5) && P('margin') === 26, 'униформы');
check(b.shape.offset_left === -26 && b.shape.offset_bottom === 26, 'поля Shape под тень');
check(b.number_label.get_theme_constant('outline_size') === 9, 'обводка цифры 9');
// Цвет-исключение (закреплённый блок).
b.fixed_color = Palette.PINNED || new Color(0.5, 0.5, 0.5);
check(b.shape.color.is_equal_approx(b.fixed_color), 'fixed_color');
b.fixed_color = new Color(0, 0, 0, 0);
// Число на клетке (1, 1).
b.number_cell = new Vector2(1, 1);
check(b.number_label.position.x === 100 && near(b.number_label.position.y, 95.5) && b.number_label.size.x === 100 && near(P('num_center').x, 150), 'number_cell (1,1)');
b.show_number = false;
check(!b.number_label.visible && P('num_center').x === -1000, 'show_number=false');
b.show_number = true;

// Масштаб на экране: holder ×2 -> px 0.5, поля 13.
holder.scale = new Vector2(2, 2);
await tick();
check(near(P('px'), 0.5) && near(b.shape.offset_left, -13), `px ${P('px')}, поле ${b.shape.offset_left}`);
holder.scale = new Vector2(1.01, 1.01); // меньше 2 % от 1 -> после 0.5 это смена; затем 1.0 — в пределах
await tick();
const px1 = P('px');
holder.scale = new Vector2(1.0, 1.0);
await tick();
check(near(P('px'), px1), 'изменение < 2 % не трогает px');

// Подъём: тень за 0.12 с, поля 82; опустить — поля 26 после твина.
b.set_lifted(true);
check(b.lifted && near(P('margin'), 82 * P('px')), 'поднят: поля 82');
await run(0.2);
check(near(P('shadow_offset').y, 34) && near(P('shadow_blur'), 20) && P('shadow_color').is_equal_approx(Palette.SHADE_LIFTED), 'тень поднятого');
b.set_lifted(false);
await run(0.2);
check(near(P('shadow_offset').y, 7) && near(P('margin'), 26 * P('px')), 'тень лежащего, поля 26');

// Поворот: cells 2×3, вращение -90° -> 0 с дожимом, смаз.
b.number_cell = new Vector2(-1, -1);
b.rotate_cells();
check(b.cells.x === 2 && b.cells.y === 3 && near(b.visual.rotation, -Math.PI / 2) && P('smear') > 0, 'поворот: старт');
let over = false;
await run(cfg.rotate_time + 0.05, () => { if (b.visual.rotation > 0.001) over = true; });
check(near(b.visual.rotation, 0) && near(P('smear'), 0) && over, 'поворот: перелёт и на месте');
check(b.visual.pivot_offset.x === 100 && b.visual.pivot_offset.y === 150, 'pivot по центру');

// Наклон: tilt + spin.
b.tilt = 0.2;
check(near(b.visual.rotation, 0.2), 'tilt');
b.settle_tilt(0.1);
await run(0.15);
check(near(b.tilt, 0) && near(b.visual.rotation, 0), 'settle_tilt');

// Закрытие числа.
b.cells = new Vector2(3, 2);
b.number_cell = new Vector2(0, 0);
const total = cfg.close_pop_time + cfg.close_swap * 2.0 + Math.max(cfg.close_hold - cfg.close_swap, 0) + cfg.close_swap * 2.5;
b.close_number();
let pop_max = 0, bright_max = 0, check_max = 0, glow_max = 0, digit_min = 1, closing = false;
await run(total + 0.3, () => {
  closing = closing || b.is_closing();
  pop_max = Math.max(pop_max, b.number_label.scale.x);
  bright_max = Math.max(bright_max, b.number_label.modulate.r);
  check_max = Math.max(check_max, b.check_alpha());
  glow_max = Math.max(glow_max, b.glow());
  digit_min = Math.min(digit_min, b.number_label.modulate.a);
});
check(closing && pop_max >= 1 + (cfg.close_pop - 1) * 0.5 && (cfg.close_flash <= 1 || bright_max > 1.05), `вспышка ×${pop_max.toFixed(2)}, яркость ${bright_max.toFixed(2)}`);
check(check_max > 0.95 && digit_min < 0.05, `галочка ${check_max.toFixed(2)}, цифра ${digit_min.toFixed(2)}`);
check(cfg.glow_strength <= 0 || glow_max > cfg.glow_strength * 0.5, 'свет по клеткам ' + glow_max.toFixed(2));
check(!b.is_closing() && b.check_alpha() === 0 && b.glow() === 0 && b.number_label.modulate.is_equal_approx(new Color(1, 1, 1, 1)) && near(b.number_label.scale.x, 1), 'после закрытия — как было');
const chk = b.visual.get_node_or_null('Check');
check(chk && chk.material.shader === load('res://shaders/check.gdshader') && chk.position.x === b.number_label.position.x && chk.size.x === b.number_label.size.x && chk.get_index() > b.number_label.get_index(), 'галочка Visual/Check поверх цифры');
check(P('glow') === 0, 'свет в шейдере погас');
// Отмена посреди закрытия.
b.close_number();
await run(cfg.close_pop_time + cfg.close_swap + 0.03);
const mid = b.check_alpha();
b.number_cell = new Vector2(-1, -1);
check(mid > 0.5 && !b.is_closing() && b.check_alpha() === 0 && b.glow() === 0 && near(b.number_label.scale.x, 1) && b.number_label.size.x === b.size.x, `отмена посреди: галочка была ${mid.toFixed(2)}`);
// «Меньше движения»: галочка есть, света нет.
GameState.set_reduce_motion(true);
b.number_cell = new Vector2(1, 0);
b.close_number();
let g_rm = 0, c_rm = 0;
await run(total + 0.3, () => { g_rm = Math.max(g_rm, b.glow()); c_rm = Math.max(c_rm, b.check_alpha()); });
check(c_rm > 0.95 && g_rm === 0, `«Меньше движения»: галочка ${c_rm.toFixed(2)}, свет ${g_rm}`);
// Промах при «Меньше движения» — без качания.
b.refuse();
check(near(b.visual.rotation, 0), 'refuse при «Меньше движения» — нет');
GameState.set_reduce_motion(false);

// Выезд в лоток снизу: старт intro_block_from (px 1), прозрачный, затем на месте.
b.slide_in(0.0, new Vector2(0, 1));
check(b.is_sliding() && near(b.slide_offset(), cfg.intro_block_from) && b.visual.modulate.a === 0 && near(b.visual.position.y, cfg.intro_block_from * b._px), 'выезд: старт (сдвиг в px экрана × _px)');
await run(cfg.intro_block_time * 0.5);
check(b.is_sliding() && b.visual.modulate.a > 0.99 && b.slide_offset() < cfg.intro_block_from, 'выезд: проявился, едет');
b.hop(); // новый эффект гасит выезд
check(!b.is_sliding() && near(b.visual.position.y, 0) && b.visual.modulate.a === 1, 'hop гасит выезд');
await run(cfg.pick_time + 0.05);
check(near(b.visual.scale.x, 1) && near(b.visual.scale.y, 1), 'hop: обратно ×1');
b.slide_in(0.1);
b.end_slide();
check(!b.is_sliding() && b.slide_offset() === 0 && b.visual.modulate.a === 1, 'end_slide');

// Мозаика, трещина, вспышка.
b.merge();
await run(cfg.win_merge_time + 0.05);
check(near(b.merged(), 1) && P('merge') === 1 && P('merge_gap') === cfg.win_merge_gap, 'мозаика');
b.unmerge();
check(b.merged() === 0 && P('merge') === 0, 'unmerge');
b.crack();
await run(cfg.dead_crack_time + 0.05);
check(near(b.cracked(), 1), 'трещина');
b.warn();
await run(0.1);
check(b.visual.modulate.g < 0.99, 'warn краснеет');
b.clear_warn();
check(b.cracked() === 0 && b.visual.modulate.is_equal_approx(new Color(1, 1, 1, 1)), 'clear_warn снимает трещину и цвет');
b.flash();
check(near(P('flash'), 0.7, 0.05) || P('flash') === 0, 'вспышка стартует');
await tick();
check(P('flash') > 0.5, 'вспышка идёт: ' + P('flash'));
await run(0.5);
check(near(P('flash'), 0), 'вспышка погасла');
b.vanish();
await run(0.3);
check(!b.is_inside_tree(), 'vanish удаляет блок');
GameState.set_reduce_motion(was_motion);
console.log(`block: ok ${ok}, bad ${bad}`);
if (bad) process.exit(1);
