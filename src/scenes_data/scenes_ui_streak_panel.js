// Сгенерировано tools/tscn2js.py из scenes/ui/streak_panel.tscn — не править руками.
import { V, C, R, X, S, NP } from '../gd/scene_data.js';
export default {
  type: "scene", path: "res://scenes/ui/streak_panel.tscn",
  ext: {"1_streak_panel": ["Script", "res://scenes/ui/streak_panel.gd"], "2_card": ["Script", "res://scripts/candy_card.gd"], "3_pill": ["Script", "res://scripts/pill_button.gd"], "5_ad": ["Texture2D", "res://assets/icons/ad.png"]},
  sub: {
    "Animation_show": ["Animation", {"resource_name": "show", "length": 0.3, "tracks/0/type": "value", "tracks/0/imported": false, "tracks/0/enabled": true, "tracks/0/path": NP("Dim:modulate"), "tracks/0/interp": 1, "tracks/0/loop_wrap": true, "tracks/0/keys": {"times": [0, 0.2], "transitions": [1, 1], "update": 0, "values": [C(1, 1, 1, 0), C(1, 1, 1, 1)]}, "tracks/1/type": "value", "tracks/1/imported": false, "tracks/1/enabled": true, "tracks/1/path": NP("Card:scale"), "tracks/1/interp": 1, "tracks/1/loop_wrap": true, "tracks/1/keys": {"times": [0, 0.2, 0.3], "transitions": [1, 1, 1], "update": 0, "values": [V(0.9, 0.9), V(1.03, 1.03), V(1, 1)]}, "tracks/2/type": "value", "tracks/2/imported": false, "tracks/2/enabled": true, "tracks/2/path": NP("Card:modulate"), "tracks/2/interp": 1, "tracks/2/loop_wrap": true, "tracks/2/keys": {"times": [0, 0.12], "transitions": [1, 1], "update": 0, "values": [C(1, 1, 1, 0), C(1, 1, 1, 1)]}}],
    "AnimationLibrary_streak": ["AnimationLibrary", {"_data": {"show": S("Animation_show")}}],
  },
  nodes: [
    ["StreakPanel", "Control", null, null, {"visible": false, "layout_mode": 3, "anchors_preset": 15, "anchor_right": 1, "anchor_bottom": 1, "grow_horizontal": 2, "grow_vertical": 2, "script": X("1_streak_panel")}, [], null],
    ["Dim", "ColorRect", ".", null, {"layout_mode": 1, "anchors_preset": 15, "anchor_right": 1, "anchor_bottom": 1, "grow_horizontal": 2, "grow_vertical": 2, "mouse_filter": 2, "color": C(0.06, 0.04, 0.2, 0.72)}, [], null],
    ["Card", "PanelContainer", ".", null, {"unique_name_in_owner": true, "layout_mode": 1, "anchors_preset": 8, "anchor_left": 0.5, "anchor_top": 0.5, "anchor_right": 0.5, "anchor_bottom": 0.5, "offset_left": -280, "offset_top": -260, "offset_right": 280, "offset_bottom": 260, "grow_horizontal": 2, "grow_vertical": 2, "pivot_offset": V(280, 260), "theme_type_variation": "CandyCard", "script": X("2_card")}, [], null],
    ["Box", "VBoxContainer", "Card", null, {"layout_mode": 2, "theme_override_constants/separation": 28}, [], null],
    ["Title", "Label", "Card/Box", null, {"unique_name_in_owner": true, "custom_minimum_size": V(0, 104), "layout_mode": 2, "theme_type_variation": "CardTitle", "text": "СЕРИЯ ПОД УГРОЗОЙ", "horizontal_alignment": 1, "vertical_alignment": 1}, [], null],
    ["Text", "Label", "Card/Box", null, {"unique_name_in_owner": true, "custom_minimum_size": V(480, 0), "layout_mode": 2, "theme_type_variation": "CardText", "text": "Вчера задача дня не решена. Посмотри рекламу — и серия продолжится", "horizontal_alignment": 1, "autowrap_mode": 3}, [], null],
    ["SaveButton", "Button", "Card/Box", null, {"unique_name_in_owner": true, "custom_minimum_size": V(400, 110), "layout_mode": 2, "size_flags_horizontal": 4, "focus_mode": 0, "text": "СПАСТИ СЕРИЮ", "script": X("3_pill")}, [], null],
    ["SaveAdBadge", "TextureRect", "Card/Box/SaveButton", null, {"unique_name_in_owner": true, "layout_mode": 1, "anchors_preset": 1, "anchor_left": 1, "anchor_right": 1, "offset_left": -30, "offset_top": -30, "offset_right": 30, "offset_bottom": 30, "grow_horizontal": 0, "mouse_filter": 2, "texture": X("5_ad"), "expand_mode": 1, "stretch_mode": 5}, [], null],
    ["NewButton", "Button", "Card/Box", null, {"unique_name_in_owner": true, "custom_minimum_size": V(400, 80), "layout_mode": 2, "size_flags_horizontal": 4, "focus_mode": 0, "theme_override_font_sizes/font_size": 30, "text": "НАЧАТЬ НОВУЮ СЕРИЮ", "script": X("3_pill"), "tone": 2}, [], null],
    ["LaterButton", "Button", "Card/Box", null, {"unique_name_in_owner": true, "custom_minimum_size": V(0, 56), "layout_mode": 2, "size_flags_horizontal": 4, "focus_mode": 0, "theme_type_variation": "CardLink", "text": "Не сейчас"}, [], null],
    ["AnimationPlayer", "AnimationPlayer", ".", null, {"libraries": {"": S("AnimationLibrary_streak")}}, [], null],
  ],
};
