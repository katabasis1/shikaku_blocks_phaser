// Сгенерировано tools/tscn2js.py из scenes/game/board.tscn — не править руками.
import { V, C, R, X, S, NP } from '../gd/scene_data.js';
export default {
  type: "scene", path: "res://scenes/game/board.tscn",
  ext: {"1_board": ["Script", "res://scenes/game/board.gd"], "2_board_shader": ["Shader", "res://shaders/board.gdshader"], "3_ghost_shader": ["Shader", "res://shaders/ghost.gdshader"]},
  sub: {
    "ShaderMaterial_frame": ["ShaderMaterial", {"resource_local_to_scene": true, "shader": X("2_board_shader"), "shader_parameter/frame_size": V(596, 608), "shader_parameter/grid": V(4, 4), "shader_parameter/cell": 100, "shader_parameter/px": 1, "shader_parameter/margin": 72, "shader_parameter/pad": 26, "shader_parameter/rim": 15, "shader_parameter/lip": 12, "shader_parameter/radius": 0.24, "shader_parameter/gap": 0.045, "shader_parameter/appear": 100}],
    "ShaderMaterial_ghost": ["ShaderMaterial", {"resource_local_to_scene": true, "shader": X("3_ghost_shader"), "shader_parameter/rect_size": V(200, 100), "shader_parameter/cell": 100, "shader_parameter/radius": 0.24, "shader_parameter/gap": 0.045, "shader_parameter/px": 1, "shader_parameter/body_alpha": 0.6, "shader_parameter/frame_px": 4.4, "shader_parameter/frame_alpha": 1}],
  },
  nodes: [
    ["Board", "Control", null, null, {"layout_mode": 3, "anchors_preset": 0, "mouse_filter": 2, "script": X("1_board")}, [], null],
    ["Frame", "ColorRect", ".", null, {"material": S("ShaderMaterial_frame"), "layout_mode": 0, "offset_left": -98, "offset_top": -98, "offset_right": 498, "offset_bottom": 510, "mouse_filter": 2}, [], null],
    ["Cells", "Control", ".", null, {"anchors_preset": 0, "layout_mode": 0, "mouse_filter": 2}, [], null],
    ["Ghost", "ColorRect", ".", null, {"visible": false, "material": S("ShaderMaterial_ghost"), "layout_mode": 0, "offset_right": 200, "offset_bottom": 100, "mouse_filter": 2, "color": C(1, 0.294, 0.243, 1)}, [], null],
    ["Blocks", "Control", ".", null, {"anchors_preset": 0, "layout_mode": 0, "mouse_filter": 2}, [], null],
    ["Fx", "Control", ".", null, {"anchors_preset": 0, "layout_mode": 0, "mouse_filter": 2}, [], null],
  ],
};
