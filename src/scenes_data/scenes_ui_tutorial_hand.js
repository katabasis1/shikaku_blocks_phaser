// Сгенерировано tools/tscn2js.py из scenes/ui/tutorial_hand.tscn — не править руками.
import { V, C, R, X, S, NP } from '../gd/scene_data.js';
export default {
  type: "scene", path: "res://scenes/ui/tutorial_hand.tscn",
  ext: {"1_hand": ["Script", "res://scenes/ui/tutorial_hand.gd"], "2_hand": ["Texture2D", "res://assets/icons/hand.png"]},
  sub: {
    "StyleBox_ring": ["StyleBoxFlat", {"bg_color": C(1, 1, 1, 0.18), "border_width_left": 6, "border_width_top": 6, "border_width_right": 6, "border_width_bottom": 6, "border_color": C(1, 1, 1, 0.95), "corner_radius_top_left": 40, "corner_radius_top_right": 40, "corner_radius_bottom_right": 40, "corner_radius_bottom_left": 40}],
  },
  nodes: [
    ["TutorialHand", "Control", null, null, {"visible": false, "layout_mode": 3, "anchors_preset": 0, "mouse_filter": 2, "script": X("1_hand")}, [], null],
    ["Ring", "Panel", ".", null, {"unique_name_in_owner": true, "modulate": C(1, 1, 1, 0), "layout_mode": 0, "offset_left": -40, "offset_top": -40, "offset_right": 40, "offset_bottom": 40, "pivot_offset": V(40, 40), "mouse_filter": 2, "theme_override_styles/panel": S("StyleBox_ring")}, [], null],
    ["Hand", "TextureRect", ".", null, {"unique_name_in_owner": true, "layout_mode": 0, "offset_left": -36, "offset_top": -2, "offset_right": 84, "offset_bottom": 118, "pivot_offset": V(36, 2), "texture_filter": 4, "mouse_filter": 2, "texture": X("2_hand"), "expand_mode": 1, "stretch_mode": 5}, [], null],
  ],
};
