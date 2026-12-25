// Сгенерировано tools/tscn2js.py из scenes/ui/floating_text.tscn — не править руками.
import { V, C, R, X, S, NP } from '../gd/scene_data.js';
export default {
  type: "scene", path: "res://scenes/ui/floating_text.tscn",
  ext: {"1_ft": ["Script", "res://scenes/ui/floating_text.gd"]},
  sub: {
    "Animation_float": ["Animation", {"resource_name": "float", "length": 1, "tracks/0/type": "value", "tracks/0/imported": false, "tracks/0/enabled": true, "tracks/0/path": NP("Text:position"), "tracks/0/interp": 1, "tracks/0/loop_wrap": true, "tracks/0/keys": {"times": [0, 1], "transitions": [0.4, 1], "update": 0, "values": [V(-260, -50), V(-260, -160)]}, "tracks/1/type": "value", "tracks/1/imported": false, "tracks/1/enabled": true, "tracks/1/path": NP("Text:scale"), "tracks/1/interp": 1, "tracks/1/loop_wrap": true, "tracks/1/keys": {"times": [0, 0.12, 0.24], "transitions": [1, 1, 1], "update": 0, "values": [V(0.4, 0.4), V(1.15, 1.15), V(1, 1)]}, "tracks/2/type": "value", "tracks/2/imported": false, "tracks/2/enabled": true, "tracks/2/path": NP("Text:modulate"), "tracks/2/interp": 1, "tracks/2/loop_wrap": true, "tracks/2/keys": {"times": [0, 0.65, 1], "transitions": [1, 1, 1], "update": 0, "values": [C(1, 1, 1, 1), C(1, 1, 1, 1), C(1, 1, 1, 0)]}}],
    "AnimationLibrary_ft": ["AnimationLibrary", {"_data": {"float": S("Animation_float")}}],
  },
  nodes: [
    ["FloatingText", "Control", null, null, {"layout_mode": 3, "anchors_preset": 0, "mouse_filter": 2, "script": X("1_ft")}, [], null],
    ["Text", "Label", ".", null, {"layout_mode": 0, "offset_left": -260, "offset_top": -50, "offset_right": 260, "offset_bottom": 50, "pivot_offset": V(260, 50), "theme_override_constants/outline_size": 10, "theme_override_font_sizes/font_size": 46, "text": "+40", "horizontal_alignment": 1, "vertical_alignment": 1}, [], null],
    ["AnimationPlayer", "AnimationPlayer", ".", null, {"libraries": {"": S("AnimationLibrary_ft")}}, [], null],
  ],
};
