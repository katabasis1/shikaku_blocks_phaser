// Ввод: поиск Control под точкой, захват мыши кнопкой, всплытие по mouse_filter, порядок _input/_unhandled_input,
// эмуляция мыши из касания, протаскивание ScrollContainer.
import { SceneTree, Node, CanvasLayer } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { Control, Button, ScrollContainer, VBoxContainer, ColorRect, PRESET_FULL_RECT, MOUSE_FILTER_PASS, MOUSE_FILTER_IGNORE } from '../src/gd/control.js';
import { Vector2 } from '../src/gd/math.js';
import { Viewport, DisplayServer, InputEventMouseButton, InputEventMouseMotion, InputEventKey, KEY_ESCAPE, MOUSE_BUTTON_LEFT, DEVICE_ID_EMULATION } from '../src/gd/input.js';
let fails = 0;
const eq = (a, b, msg) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fails++; console.log('FAIL', msg, JSON.stringify(a), '!=', JSON.stringify(b)); } };
const root = new Window(); SceneTree.root = root; root._inside = true;
const mb = (x, y, pressed, dev = 0) => { const e = new InputEventMouseButton(); e.button_index = MOUSE_BUTTON_LEFT; e.pressed = pressed; e.position = new Vector2(x, y); e.global_position = new Vector2(x, y); e.device = dev; Viewport.push_input(e); };
let last = new Vector2();
const mm = (x, y, mask = 0, dev = 0) => { const e = new InputEventMouseMotion(); e.position = new Vector2(x, y); e.relative = e.position.sub(last); last = e.position.clone(); e.button_mask = mask; e.device = dev; Viewport.push_input(e); };

const log = [];
class Game extends Control {
  _input(e) { if (e instanceof InputEventMouseButton) log.push('input:' + e.pressed); }
  _unhandled_input(e) { if (e instanceof InputEventMouseButton) log.push('unhandled:' + e.pressed); if (e instanceof InputEventKey && e.is_action_pressed('ui_cancel')) { log.push('esc'); root.set_input_as_handled(); } }
}
const g = new Game(); g.mouse_filter = MOUSE_FILTER_IGNORE; root.add_child(g); g.set_anchors_preset(PRESET_FULL_RECT);
const btn = new Button(); btn.text = 'OK'; g.add_child(btn); btn.position = new Vector2(100, 100); btn.size = new Vector2(200, 80);
let presses = 0; btn.pressed.connect(() => presses++);
const pass = new Control(); pass.mouse_filter = MOUSE_FILTER_PASS; g.add_child(pass); pass.position = new Vector2(0, 600); pass.size = new Vector2(720, 100);
const gi = []; pass.gui_input.connect((e) => { if (e instanceof InputEventMouseButton) gi.push([e.position.x, e.position.y]); });
SceneTree.frame(1 / 60);

eq(Viewport.gui_find_control(new Vector2(150, 120)) === btn, true, 'find button');
eq(Viewport.gui_find_control(new Vector2(10, 10)), null, 'ignore -> nothing');
mb(150, 120, true); mb(150, 120, false);
eq(presses, 1, 'click');
eq(log, ['input:true', 'input:false'], 'button stops -> no unhandled');
log.length = 0;
mb(150, 120, true); mm(500, 500, 1); mb(500, 500, false);
eq(presses, 1, 'release outside -> no press');
mb(150, 120, true); mm(500, 500, 1); mm(160, 130, 1); mb(160, 130, false);
eq(presses, 2, 'come back inside -> press');
log.length = 0;
mb(50, 650, true); mb(50, 650, false);
eq(gi, [[50, 50], [50, 50]], 'pass control local pos');
eq(log, ['input:true', 'unhandled:true', 'input:false', 'unhandled:false'], 'pass -> unhandled too');
// наведение
mm(150, 120); eq(btn._hovered, true, 'hover enter'); mm(10, 10); eq(btn._hovered, false, 'hover exit');
// эмулированная мышь не наводит
mm(150, 120, 0, DEVICE_ID_EMULATION); eq(btn._hovered, false, 'emulated no hover');
// Esc
log.length = 0;
const k = new InputEventKey(); k.pressed = true; k.keycode = KEY_ESCAPE; k.physical_keycode = KEY_ESCAPE; Viewport.push_input(k);
eq(log, ['esc'], 'ui_cancel');
// скрыли кнопку с зажатой мышью
mb(150, 120, true); btn.visible = false; mb(150, 120, false);
eq(presses, 2, 'hidden while pressed -> no press'); eq(Viewport.mouse_focus, null, 'focus dropped');
btn.visible = true;
// CanvasLayer со смещением
const L = new CanvasLayer(); L.layer = 5; L.offset = new Vector2(0, 1000); root.add_child(L);
const b2 = new Button(); L.add_child(b2); b2.position = new Vector2(0, 0); b2.size = new Vector2(100, 100);
SceneTree.frame(1 / 60);
eq(Viewport.gui_find_control(new Vector2(50, 1050)) === b2, true, 'layer offset pick');
L.visible = false;
eq(Viewport.gui_find_control(new Vector2(50, 1050)), null, 'hidden layer');
root.remove_child(L);
// ScrollContainer: протаскивание (сенсорный экран), кнопки внутри по PASS-цепочке
DisplayServer._touch = true;
const sc = new ScrollContainer(); root.add_child(sc); sc.position = new Vector2(0, 0); sc.size = new Vector2(720, 400); sc.horizontal_scroll_mode = 0; sc.scroll_deadzone = 10;
const content = new Control(); content.mouse_filter = MOUSE_FILTER_PASS; content.custom_minimum_size = new Vector2(720, 2000); sc.add_child(content);
SceneTree.frame(1 / 60);
last = new Vector2(300, 300);
mb(300, 300, true, DEVICE_ID_EMULATION);
mm(300, 295, 1, DEVICE_ID_EMULATION); eq(sc.scroll_vertical, 0, 'deadzone');
mm(300, 280, 1, DEVICE_ID_EMULATION); eq(sc.scroll_vertical, 15, 'beyond deadzone (no jump)');
SceneTree.frame(1 / 60);
mm(300, 200, 1, DEVICE_ID_EMULATION); eq(sc.scroll_vertical, 95, 'drag');
SceneTree.frame(1 / 60);
mb(300, 200, false, DEVICE_ID_EMULATION);
const before = sc.scroll_vertical;
for (let i = 0; i < 10; i++) SceneTree.frame(1 / 60);
eq(sc.scroll_vertical > before, true, 'inertia');
console.log(fails ? `input: ${fails} FAIL` : 'input: OK');
process.exit(fails ? 1 : 0);
