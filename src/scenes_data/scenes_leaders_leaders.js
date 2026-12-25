// Сгенерировано tools/tscn2js.py из scenes/leaders/leaders.tscn — не править руками.
import { V, C, R, X, S, NP } from '../gd/scene_data.js';
export default {
  type: "scene", path: "res://scenes/leaders/leaders.tscn",
  ext: {"1_leaders": ["Script", "res://scenes/leaders/leaders.gd"], "2_bg": ["PackedScene", "res://scenes/ui/background.tscn"], "3_rows": ["Script", "res://scenes/leaders/leader_rows.gd"], "4_home": ["Texture2D", "res://assets/icons/home.png"], "5_candy": ["Script", "res://scripts/candy_button.gd"], "6_pill": ["Script", "res://scripts/pill_button.gd"], "7_card": ["Script", "res://scripts/candy_card.gd"], "8_bold": ["FontFile", "res://assets/fonts/nunito_extrabold.ttf"]},
  sub: {
  },
  nodes: [
    ["Leaders", "Control", null, null, {"layout_mode": 3, "anchors_preset": 15, "anchor_right": 1, "anchor_bottom": 1, "grow_horizontal": 2, "grow_vertical": 2, "mouse_filter": 2, "script": X("1_leaders")}, [], null],
    ["Background", null, ".", X("2_bg"), {"layout_mode": 1}, [], null],
    ["Content", "Control", ".", null, {"layout_mode": 1, "anchors_preset": 8, "anchor_left": 0.5, "anchor_top": 0.5, "anchor_right": 0.5, "anchor_bottom": 0.5, "offset_left": -360, "offset_top": -640, "offset_right": 360, "offset_bottom": 640, "grow_horizontal": 2, "grow_vertical": 2, "mouse_filter": 2}, [], null],
    ["ScoreTab", "Button", "Content", null, {"unique_name_in_owner": true, "layout_mode": 0, "offset_left": 140, "offset_top": 140, "offset_right": 352, "offset_bottom": 236, "pivot_offset": V(106, 48), "focus_mode": 0, "theme_override_font_sizes/font_size": 40, "text": "ОЧКИ", "script": X("6_pill")}, [], null],
    ["StreakTab", "Button", "Content", null, {"unique_name_in_owner": true, "layout_mode": 0, "offset_left": 368, "offset_top": 140, "offset_right": 580, "offset_bottom": 236, "pivot_offset": V(106, 48), "focus_mode": 0, "theme_override_font_sizes/font_size": 40, "text": "СЕРИЯ", "script": X("6_pill"), "tone": 2}, [], null],
    ["Card", "PanelContainer", "Content", null, {"unique_name_in_owner": true, "layout_mode": 0, "offset_left": 60, "offset_top": 256, "offset_right": 660, "offset_bottom": 1040, "mouse_filter": 2, "theme_type_variation": "CandyCard", "script": X("7_card")}, [], null],
    ["Box", "VBoxContainer", "Content/Card", null, {"layout_mode": 2, "mouse_filter": 2, "theme_override_constants/separation": 0}, [], null],
    ["Title", "Label", "Content/Card/Box", null, {"unique_name_in_owner": true, "custom_minimum_size": V(0, 104), "layout_mode": 2, "theme_type_variation": "CardTitle", "text": "ЛИДЕРЫ", "horizontal_alignment": 1, "vertical_alignment": 1}, [], null],
    ["Rows", "Control", "Content/Card/Box", null, {"unique_name_in_owner": true, "custom_minimum_size": V(0, 640), "layout_mode": 2, "size_flags_vertical": 3, "mouse_filter": 2, "script": X("3_rows")}, [], null],
    ["StatusLabel", "Label", "Content", null, {"unique_name_in_owner": true, "layout_mode": 0, "offset_left": 40, "offset_top": 1056, "offset_right": 680, "offset_bottom": 1120, "theme_override_colors/font_color": C(1, 1, 1, 1), "theme_override_colors/font_outline_color": C(0.18, 0.086, 0.471, 1), "theme_override_constants/outline_size": 8, "theme_override_fonts/font": X("8_bold"), "theme_override_font_sizes/font_size": 28, "horizontal_alignment": 1, "vertical_alignment": 1, "autowrap_mode": 3}, [], null],
    ["LoginButton", "Button", "Content", null, {"unique_name_in_owner": true, "visible": false, "layout_mode": 0, "offset_left": 190, "offset_top": 1130, "offset_right": 530, "offset_bottom": 1226, "pivot_offset": V(170, 48), "focus_mode": 0, "theme_override_font_sizes/font_size": 44, "text": "ВОЙТИ", "script": X("6_pill")}, [], null],
    ["HomeButton", "Button", ".", null, {"unique_name_in_owner": true, "layout_mode": 0, "offset_left": 24, "offset_top": 36, "offset_right": 120, "offset_bottom": 132, "pivot_offset": V(48, 48), "focus_mode": 0, "theme_type_variation": "CandyButton", "tooltip_text": "В меню", "icon": X("4_home"), "icon_alignment": 1, "expand_icon": true, "script": X("5_candy")}, [], null],
  ],
};
