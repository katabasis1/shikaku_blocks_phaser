// CandyButton и PillButton (scripts/*.gd) в меню. CandyButton: лицо из icon, нажатие ×0,92 + тень ближе, отпускание с отскоком, disabled.
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB } from '../src/gd/control.js';
import { CandyButton } from '../src/scripts/candy_button.js';
import { Viewport, InputEventMouseButton, MOUSE_BUTTON_LEFT } from '../src/gd/input.js';
import { Vector2 } from '../src/gd/math.js';
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } };
const root = new Window(); SceneTree.root = root; root._inside = true;
ThemeDB.project = load('res://theme/main_theme.tres');
const m = load('res://scenes/menu/menu.tscn').instantiate(); root.add_child(m);
for (let i = 0; i < 3; i++) SceneTree.frame(1 / 60);
const bs = m.find_children('*', 'Button', true, false).filter((b) => b instanceof CandyButton);
// Сессия 58: 4 — «Настройки», «Лидеры», музыка, звуки (переключателя вибрации больше нет); сессия 62: + «Альбом».
ok(bs.length === 5 && bs.every((b) => b.face && b.face.texture && b.icon === null), 'faces');
if (process.argv.includes('-v')) console.log('candy buttons', bs.length, bs.map((b) => `${b.name} ${b.size.x}x${b.size.y} face=${b.face && b.face.size.x.toFixed(1)} tex=${b.face && b.face.texture && b.face.texture.frame}`).join('; '));
const b = bs[0]; const c = b.get_global_rect().get_center ? b.get_global_rect().get_center() : b.global_position.add(b.size.mul(0.5));
const mb = (p) => { const e = new InputEventMouseButton(); e.button_index = MOUSE_BUTTON_LEFT; e.pressed = p; e.position = c.clone(); e.global_position = c.clone(); Viewport.push_input(e); };
let pressed = 0; b.pressed.connect(() => pressed++);
mb(true); for (let i = 0; i < 10; i++) SceneTree.frame(1 / 60);
ok(b.looks_pressed && Math.abs(b.face.scale.x - 0.92) < 1e-3 && b.face_shadow.near === 0.5, 'pressed look');
if (process.argv.includes('-v')) console.log('down: looks_pressed', b.looks_pressed, 'scale', b.face.scale.x.toFixed(3), 'near', b.face_shadow.near.toFixed(2));
mb(false); for (let i = 0; i < 4; i++) SceneTree.frame(1 / 60); const mid = b.face.scale.x;
for (let i = 0; i < 30; i++) SceneTree.frame(1 / 60);
ok(pressed === 1 && mid > 1.01 && Math.abs(b.face.scale.x - 1) < 1e-6 && b.face_shadow.near === 1, 'release bounce');
if (process.argv.includes('-v')) console.log('up: pressed', pressed, 'mid scale', mid.toFixed(3), 'final', b.face.scale.x.toFixed(3), 'near', b.face_shadow.near.toFixed(2));
b.disabled = true; for (let i = 0; i < 3; i++) SceneTree.frame(1 / 60);
ok(b.face.modulate.a === 0.45 && !b.face_shadow.visible, 'disabled look');
if (process.argv.includes('-v')) console.log('disabled: alpha', b.face.modulate.a, 'shadow visible', b.face_shadow.visible);
// Шестерёнка (bs[0]) с перенесённым menu.gd открыла настройки — окно ловит весь ввод, как в Godot. Закрываем его.
ok(m.settings_panel && m.settings_panel.visible, 'gear opens settings');
m.settings_panel.close(); for (let i = 0; i < 2; i++) SceneTree.frame(1 / 60);
// PillButton: PlayButton меню (две строки), нажатие 0,95, отпускание, disabled — тень прозрачная.
const { PillButton } = await import('../src/scripts/pill_button.js');
const pb = m.find_children('*', 'Button', true, false).find((x) => x instanceof PillButton && x.name === 'PlayButton');
ok(pb && pb.caption.text === 'ИГРАТЬ' && pb.sub_caption.visible && pb.caption.size.y > 0 && pb.sub_caption.position.y > 0, 'pill captions');
const pc = pb.global_position.add(pb.size.mul(0.5));
const mb2 = (p) => { const e = new InputEventMouseButton(); e.button_index = MOUSE_BUTTON_LEFT; e.pressed = p; e.position = pc.clone(); e.global_position = pc.clone(); Viewport.push_input(e); };
// «ИГРАТЬ» в меню уводит шторкой в игру — здесь проверяем только вид кнопки, переход отключаем.
m._on_play_pressed = () => {};
let pp = 0; pb.pressed.connect(() => pp++);
mb2(true); for (let i = 0; i < 10; i++) SceneTree.frame(1 / 60);
ok(pb.looks_pressed && Math.abs(pb.face.scale.x - 0.95) < 1e-3 && pb.near === 0.5, 'pill pressed');
mb2(false); for (let i = 0; i < 30; i++) SceneTree.frame(1 / 60);
ok(pp === 1 && Math.abs(pb.face.scale.x - 1) < 1e-6 && pb.near === 1, 'pill released');
pb.disabled = true; for (let i = 0; i < 3; i++) SceneTree.frame(1 / 60);
ok(pb.face.modulate.a === 0.45 && pb._mat.get_shader_parameter('shadow_color').a === 0, 'pill disabled');
console.log(fails ? `candy: ${fails} FAIL` : 'candy: OK');
if (fails) process.exit(1);
