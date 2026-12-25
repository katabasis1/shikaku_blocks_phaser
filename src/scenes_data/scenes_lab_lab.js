// Сгенерировано tools/tscn2js.py из scenes/lab/lab.tscn — не править руками.
import { V, C, R, X, S, NP } from '../gd/scene_data.js';
export default {
  type: "scene", path: "res://scenes/lab/lab.tscn",
  ext: {"1_lab": ["Script", "res://scenes/lab/lab.gd"], "2_bg": ["PackedScene", "res://scenes/ui/background.tscn"], "3_home": ["Texture2D", "res://assets/icons/home.png"], "4_candy": ["Script", "res://scripts/candy_button.gd"], "5_bold": ["FontFile", "res://assets/fonts/nunito_extrabold.ttf"]},
  sub: {
  },
  nodes: [
    ["Lab", "Control", null, null, {"layout_mode": 3, "anchors_preset": 15, "anchor_right": 1, "anchor_bottom": 1, "grow_horizontal": 2, "grow_vertical": 2, "mouse_filter": 2, "script": X("1_lab")}, [], null],
    ["Background", null, ".", X("2_bg"), {"layout_mode": 1}, [], null],
    ["Content", "Control", ".", null, {"layout_mode": 1, "anchors_preset": 8, "anchor_left": 0.5, "anchor_top": 0.5, "anchor_right": 0.5, "anchor_bottom": 0.5, "offset_left": -360, "offset_top": -640, "offset_right": 360, "offset_bottom": 640, "grow_horizontal": 2, "grow_vertical": 2, "mouse_filter": 2}, [], null],
    ["TitleLabel", "Label", "Content", null, {"unique_name_in_owner": true, "layout_mode": 0, "offset_left": 140, "offset_top": 36, "offset_right": 580, "offset_bottom": 132, "theme_type_variation": "CardTitle", "theme_override_font_sizes/font_size": 48, "horizontal_alignment": 1, "vertical_alignment": 1}, [], null],
    ["Cards", "VBoxContainer", "Content", null, {"unique_name_in_owner": true, "layout_mode": 0, "offset_left": 24, "offset_top": 156, "offset_right": 696, "offset_bottom": 1120, "mouse_filter": 2, "theme_override_constants/separation": 28}, [], null],
    ["NoteLabel", "Label", "Content", null, {"unique_name_in_owner": true, "layout_mode": 0, "offset_left": 40, "offset_top": 1136, "offset_right": 680, "offset_bottom": 1220, "theme_override_colors/font_color": C(1, 1, 1, 1), "theme_override_colors/font_outline_color": C(0.18, 0.086, 0.471, 1), "theme_override_constants/outline_size": 8, "theme_override_fonts/font": X("5_bold"), "theme_override_font_sizes/font_size": 26, "horizontal_alignment": 1, "vertical_alignment": 1, "autowrap_mode": 3}, [], null],
    ["HomeButton", "Button", ".", null, {"unique_name_in_owner": true, "layout_mode": 0, "offset_left": 24, "offset_top": 36, "offset_right": 120, "offset_bottom": 132, "pivot_offset": V(48, 48), "focus_mode": 0, "theme_type_variation": "CandyButton", "tooltip_text": "В меню", "icon": X("3_home"), "icon_alignment": 1, "expand_icon": true, "script": X("4_candy")}, [], null],
  ],
};
