// Сгенерировано tools/tscn2js.py из scenes/ui/background.tscn — не править руками.
import { V, C, R, X, S, NP } from '../gd/scene_data.js';
export default {
  type: "scene", path: "res://scenes/ui/background.tscn",
  ext: {"1_bg": ["Shader", "res://shaders/background.gdshader"], "2_scr": ["Script", "res://scenes/ui/background.gd"]},
  sub: {
    "ShaderMaterial_bg": ["ShaderMaterial", {"resource_local_to_scene": true, "shader": X("1_bg")}],
  },
  nodes: [
    ["Background", "ColorRect", null, null, {"material": S("ShaderMaterial_bg"), "anchors_preset": 15, "anchor_right": 1, "anchor_bottom": 1, "grow_horizontal": 2, "grow_vertical": 2, "mouse_filter": 2, "script": X("2_scr")}, [], null],
  ],
};
