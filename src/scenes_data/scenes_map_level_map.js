// Сгенерировано tools/tscn2js.py из scenes/map/level_map.tscn — не править руками.
import { V, C, R, X, S, NP } from '../gd/scene_data.js';
export default {
  type: "scene", path: "res://scenes/map/level_map.tscn",
  ext: {"1_map": ["Script", "res://scenes/map/level_map.gd"], "2_bg": ["PackedScene", "res://scenes/ui/background.tscn"], "3_path": ["Script", "res://scenes/map/map_path.gd"], "4_home": ["Texture2D", "res://assets/icons/home.png"], "5_star": ["Texture2D", "res://assets/icons/star.png"], "6_candy": ["Script", "res://scripts/candy_button.gd"], "7_nunito": ["FontFile", "res://assets/fonts/nunito_black.ttf"]},
  sub: {
    "Gradient_ceiling": ["Gradient", {"colors": [C(0.239, 0.122, 0.62, 0.78), C(0.239, 0.122, 0.62, 0)]}],
    "GradientTexture2D_ceiling": ["GradientTexture2D", {"gradient": S("Gradient_ceiling"), "width": 4, "height": 64, "fill_to": V(0, 1)}],
  },
  nodes: [
    ["LevelMap", "Control", null, null, {"layout_mode": 3, "anchors_preset": 15, "anchor_right": 1, "anchor_bottom": 1, "grow_horizontal": 2, "grow_vertical": 2, "mouse_filter": 2, "script": X("1_map")}, [], null],
    ["Background", null, ".", X("2_bg"), {"layout_mode": 1}, [], null],
    ["Scroll", "ScrollContainer", ".", null, {"unique_name_in_owner": true, "layout_mode": 1, "anchors_preset": 15, "anchor_right": 1, "anchor_bottom": 1, "grow_horizontal": 2, "grow_vertical": 2, "horizontal_scroll_mode": 0, "vertical_scroll_mode": 3, "scroll_deadzone": 10}, [], null],
    ["Path", "Control", "Scroll", null, {"unique_name_in_owner": true, "layout_mode": 2, "size_flags_horizontal": 3, "size_flags_vertical": 3, "mouse_filter": 1, "script": X("3_path")}, [], null],
    ["Ceiling", "TextureRect", ".", null, {"unique_name_in_owner": true, "layout_mode": 1, "anchors_preset": 10, "anchor_right": 1, "offset_bottom": 200, "grow_horizontal": 2, "mouse_filter": 2, "texture": S("GradientTexture2D_ceiling"), "expand_mode": 1, "stretch_mode": 0}, [], null],
    ["ScoreRow", "Control", ".", null, {"unique_name_in_owner": true, "layout_mode": 1, "anchors_preset": 10, "anchor_right": 1, "offset_top": 36, "offset_bottom": 132, "grow_horizontal": 2, "mouse_filter": 2}, [], null],
    ["StarIcon", "TextureRect", "ScoreRow", null, {"unique_name_in_owner": true, "texture_filter": 4, "layout_mode": 0, "offset_right": 49, "offset_bottom": 49, "mouse_filter": 2, "texture": X("5_star"), "expand_mode": 1, "stretch_mode": 0}, [], null],
    ["ScoreLabel", "Label", "ScoreRow", null, {"unique_name_in_owner": true, "layout_mode": 0, "offset_right": 24, "offset_bottom": 60, "mouse_filter": 2, "theme_override_colors/font_color": C(1, 0.894, 0.361, 1), "theme_override_fonts/font": X("7_nunito"), "theme_override_font_sizes/font_size": 44, "text": "0", "vertical_alignment": 1}, [], null],
    ["HomeButton", "Button", ".", null, {"unique_name_in_owner": true, "layout_mode": 0, "offset_left": 24, "offset_top": 36, "offset_right": 120, "offset_bottom": 132, "pivot_offset": V(48, 48), "focus_mode": 0, "theme_type_variation": "CandyButton", "tooltip_text": "В меню", "icon": X("4_home"), "icon_alignment": 1, "expand_icon": true, "script": X("6_candy")}, [], null],
  ],
};
