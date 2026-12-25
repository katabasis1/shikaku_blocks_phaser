// Сгенерировано tools/tscn2js.py из scenes/game/block.tscn — не править руками.
import { V, C, R, X, S, NP } from '../gd/scene_data.js';
export default {
  type: "scene", path: "res://scenes/game/block.tscn",
  ext: {"1_block": ["Script", "res://scenes/game/block.gd"], "2_shader": ["Shader", "res://shaders/block.gdshader"], "3_font": ["FontFile", "res://assets/fonts/nunito_black.ttf"]},
  sub: {
    "ShaderMaterial_block": ["ShaderMaterial", {"resource_local_to_scene": true, "shader": X("2_shader"), "shader_parameter/rect_size": V(200, 100), "shader_parameter/cells": V(2, 1), "shader_parameter/margin": 26, "shader_parameter/cell": 100, "shader_parameter/radius": 0.24, "shader_parameter/gap": 0.045, "shader_parameter/depth": 0.075, "shader_parameter/num_center": V(100, 45.5), "shader_parameter/seams": 1, "shader_parameter/flash": 0, "shader_parameter/shadow_offset": V(0, 7), "shader_parameter/shadow_blur": 7, "shader_parameter/shadow_color": C(0.204, 0.086, 0.561, 0.34)}],
  },
  nodes: [
    ["Block", "Control", null, null, {"layout_mode": 3, "anchors_preset": 0, "offset_right": 200, "offset_bottom": 100, "mouse_filter": 2, "script": X("1_block")}, [], null],
    ["Visual", "Control", ".", null, {"layout_mode": 1, "anchors_preset": 15, "anchor_right": 1, "anchor_bottom": 1, "grow_horizontal": 2, "grow_vertical": 2, "pivot_offset": V(100, 50), "mouse_filter": 2}, [], null],
    ["Shape", "ColorRect", "Visual", null, {"material": S("ShaderMaterial_block"), "layout_mode": 1, "anchors_preset": 15, "anchor_right": 1, "anchor_bottom": 1, "offset_left": -26, "offset_top": -26, "offset_right": 26, "offset_bottom": 26, "grow_horizontal": 2, "grow_vertical": 2, "mouse_filter": 2, "color": C(1, 0.294, 0.243, 1)}, [], null],
    ["Number", "Label", "Visual", null, {"layout_mode": 0, "offset_top": -4.5, "offset_right": 200, "offset_bottom": 95.5, "mouse_filter": 2, "theme_override_colors/font_color": C(1, 1, 1, 1), "theme_override_colors/font_outline_color": C(0.55, 0.16, 0.13, 1), "theme_override_colors/font_shadow_color": C(0.4, 0.12, 0.1, 0.47), "theme_override_constants/shadow_offset_x": 0, "theme_override_constants/shadow_offset_y": 4, "theme_override_constants/outline_size": 9, "theme_override_constants/shadow_outline_size": 9, "theme_override_fonts/font": X("3_font"), "theme_override_font_sizes/font_size": 46, "text": "2", "horizontal_alignment": 1, "vertical_alignment": 1}, [], null],
  ],
};
