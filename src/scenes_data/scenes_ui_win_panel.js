// Сгенерировано tools/tscn2js.py из scenes/ui/win_panel.tscn — не править руками.
import { V, C, R, X, S, NP } from '../gd/scene_data.js';
export default {
  type: "scene", path: "res://scenes/ui/win_panel.tscn",
  ext: {"1_win": ["Script", "res://scenes/ui/win_panel.gd"], "2_star": ["Texture2D", "res://assets/icons/star.png"], "3_replay": ["Texture2D", "res://assets/icons/restart.png"], "4_card": ["Script", "res://scripts/candy_card.gd"], "5_pill": ["Script", "res://scripts/pill_button.gd"]},
  sub: {
  },
  nodes: [
    ["WinPanel", "Control", null, null, {"layout_mode": 3, "anchors_preset": 15, "anchor_right": 1, "anchor_bottom": 1, "grow_horizontal": 2, "grow_vertical": 2, "script": X("1_win")}, [], null],
    ["Title", "Label", ".", null, {"unique_name_in_owner": true, "layout_mode": 0, "offset_left": 20, "offset_top": 50, "offset_right": 700, "offset_bottom": 138, "mouse_filter": 2, "theme_type_variation": "WinTitle", "text": "УРОВЕНЬ 1 ПРОЙДЕН!", "horizontal_alignment": 1, "vertical_alignment": 1}, [], null],
    ["Card", "PanelContainer", ".", null, {"unique_name_in_owner": true, "layout_mode": 0, "offset_left": 104, "offset_top": 786, "offset_right": 616, "offset_bottom": 1214, "theme_type_variation": "CandyCardFlat", "script": X("4_card"), "head_style": 1}, [], null],
    ["Content", "Control", "Card", null, {"layout_mode": 2, "mouse_filter": 2}, [], null],
    ["Head", "Label", "Card/Content", null, {"unique_name_in_owner": true, "layout_mode": 0, "offset_left": 12, "offset_top": 34, "offset_right": 500, "offset_bottom": 98, "mouse_filter": 2, "theme_type_variation": "WinHead", "text": "ИДЕАЛЬНО!", "horizontal_alignment": 1, "vertical_alignment": 1}, [], null],
    ["ScoreStar", "TextureRect", "Card/Content", null, {"unique_name_in_owner": true, "texture_filter": 4, "layout_mode": 0, "offset_right": 50, "offset_bottom": 50, "mouse_filter": 2, "texture": X("2_star"), "expand_mode": 1, "stretch_mode": 5}, [], null],
    ["ScoreLabel", "Label", "Card/Content", null, {"unique_name_in_owner": true, "layout_mode": 0, "offset_right": 120, "offset_bottom": 66, "mouse_filter": 2, "theme_type_variation": "WinScore", "text": "+0", "vertical_alignment": 1}, [], null],
    ["TotalLabel", "Label", "Card/Content", null, {"unique_name_in_owner": true, "layout_mode": 0, "offset_left": 16, "offset_top": 190, "offset_right": 496, "offset_bottom": 234, "mouse_filter": 2, "theme_type_variation": "CardText", "theme_override_font_sizes/font_size": 27, "text": "Всего очков: 0", "horizontal_alignment": 1, "vertical_alignment": 1, "text_overrun_behavior": 3}, [], null],
    ["NextButton", "Button", "Card/Content", null, {"unique_name_in_owner": true, "layout_mode": 0, "offset_left": 66, "offset_top": 245, "offset_right": 446, "offset_bottom": 355, "pivot_offset": V(190, 55), "focus_mode": 0, "text": "ДАЛЕЕ", "script": X("5_pill")}, [], null],
    ["ReplayButton", "Button", "Card/Content", null, {"unique_name_in_owner": true, "texture_filter": 4, "layout_mode": 0, "offset_left": 46, "offset_top": 368, "offset_right": 466, "offset_bottom": 416, "focus_mode": 0, "theme_type_variation": "CardLink", "text": "Переиграть уровень", "icon": X("3_replay"), "alignment": 1}, [], null],
    ["Star1", "TextureRect", "Card/Content", null, {"unique_name_in_owner": true, "texture_filter": 4, "layout_mode": 0, "offset_right": 100, "offset_bottom": 100, "mouse_filter": 2, "texture": X("2_star"), "expand_mode": 1, "stretch_mode": 5}, [], null],
    ["Star2", "TextureRect", "Card/Content", null, {"unique_name_in_owner": true, "texture_filter": 4, "layout_mode": 0, "offset_right": 136, "offset_bottom": 136, "mouse_filter": 2, "texture": X("2_star"), "expand_mode": 1, "stretch_mode": 5}, [], null],
    ["Star3", "TextureRect", "Card/Content", null, {"unique_name_in_owner": true, "texture_filter": 4, "layout_mode": 0, "offset_right": 100, "offset_bottom": 100, "mouse_filter": 2, "texture": X("2_star"), "expand_mode": 1, "stretch_mode": 5}, [], null],
  ],
};
