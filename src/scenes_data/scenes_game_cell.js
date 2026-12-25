// Сгенерировано tools/tscn2js.py из scenes/game/cell.tscn — не править руками.
import { V, C, R, X, S, NP } from '../gd/scene_data.js';
export default {
  type: "scene", path: "res://scenes/game/cell.tscn",
  ext: {"1_cell": ["Script", "res://scenes/game/cell.gd"], "2_nest": ["Shader", "res://shaders/nest.gdshader"], "3_font": ["FontFile", "res://assets/fonts/nunito_black.ttf"]},
  sub: {
    "ShaderMaterial_nest": ["ShaderMaterial", {"resource_local_to_scene": true, "shader": X("2_nest"), "shader_parameter/cell": 100, "shader_parameter/margin": 48, "shader_parameter/radius": 0.24, "shader_parameter/gap": 0.045, "shader_parameter/side": 0.7, "shader_parameter/px": 1, "shader_parameter/ring": 0, "shader_parameter/halo_blur": 11, "shader_parameter/ring_in": 1, "shader_parameter/ring_out": 5.5, "shader_parameter/edge": 9, "shader_parameter/shadow_offset": V(0, 3), "shader_parameter/shadow_blur": 3}],
  },
  nodes: [
    ["Cell", "Control", null, null, {"layout_mode": 3, "anchors_preset": 0, "offset_right": 100, "offset_bottom": 100, "pivot_offset": V(50, 50), "mouse_filter": 2, "script": X("1_cell")}, [], null],
    ["Badge", "Control", ".", null, {"layout_mode": 1, "anchors_preset": 15, "anchor_right": 1, "anchor_bottom": 1, "grow_horizontal": 2, "grow_vertical": 2, "pivot_offset": V(50, 50), "mouse_filter": 2}, [], null],
    ["Nest", "ColorRect", "Badge", null, {"material": S("ShaderMaterial_nest"), "layout_mode": 1, "anchors_preset": 15, "anchor_right": 1, "anchor_bottom": 1, "offset_left": -48, "offset_top": -48, "offset_right": 48, "offset_bottom": 48, "grow_horizontal": 2, "grow_vertical": 2, "mouse_filter": 2, "color": C(1, 0.824, 0.247, 1)}, [], null],
    ["Number", "Label", "Badge", null, {"layout_mode": 1, "anchors_preset": 15, "anchor_right": 1, "anchor_bottom": 1, "grow_horizontal": 2, "grow_vertical": 2, "mouse_filter": 2, "theme_override_colors/font_color": C(1, 0.824, 0.247, 1), "theme_override_colors/font_outline_color": C(0.58, 0.478, 0.143, 1), "theme_override_colors/font_shadow_color": C(0.5, 0.412, 0.124, 0.35), "theme_override_constants/shadow_offset_x": 0, "theme_override_constants/shadow_offset_y": 2, "theme_override_constants/outline_size": 7, "theme_override_constants/shadow_outline_size": 7, "theme_override_fonts/font": X("3_font"), "theme_override_font_sizes/font_size": 40, "text": "4", "horizontal_alignment": 1, "vertical_alignment": 1}, [], null],
  ],
};
