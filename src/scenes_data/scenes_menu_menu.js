// Сгенерировано tools/tscn2js.py из scenes/menu/menu.tscn — не править руками.
import { V, C, R, X, S, NP } from '../gd/scene_data.js';
export default {
  type: "scene", path: "res://scenes/menu/menu.tscn",
  ext: {"1_menu": ["Script", "res://scenes/menu/menu.gd"], "2_bg": ["PackedScene", "res://scenes/ui/background.tscn"], "3_block": ["PackedScene", "res://scenes/game/block.tscn"], "4_settings": ["Texture2D", "res://assets/icons/settings.png"], "5_star": ["Texture2D", "res://assets/icons/star.png"], "6_settings_panel": ["PackedScene", "res://scenes/ui/settings_panel.tscn"], "7_candy": ["Script", "res://scripts/candy_button.gd"], "8_pill": ["Script", "res://scripts/pill_button.gd"], "9_nunito": ["FontFile", "res://assets/fonts/nunito_black.ttf"], "10_logo": ["Script", "res://scenes/menu/menu_logo.gd"], "20_trophy": ["Texture2D", "res://assets/icons/trophy.png"], "21_streak_panel": ["PackedScene", "res://scenes/ui/streak_panel.tscn"]},
  sub: {
    "Animation_idle": ["Animation", {"resource_name": "idle", "length": 4.8, "loop_mode": 1, "tracks/0/type": "value", "tracks/0/imported": false, "tracks/0/enabled": true, "tracks/0/path": NP("Content/PlayButton:scale"), "tracks/0/interp": 2, "tracks/0/loop_wrap": true, "tracks/0/keys": {"times": [0, 0.6, 1.2, 2.4, 3, 3.6, 4.8], "transitions": [1, 1, 1, 1, 1, 1, 1], "update": 0, "values": [V(1, 1), V(1.05, 1.05), V(1, 1), V(1, 1), V(1.05, 1.05), V(1, 1), V(1, 1)]}}],
    "AnimationLibrary_menu": ["AnimationLibrary", {"_data": {"idle": S("Animation_idle")}}],
  },
  nodes: [
    ["Menu", "Control", null, null, {"layout_mode": 3, "anchors_preset": 15, "anchor_right": 1, "anchor_bottom": 1, "grow_horizontal": 2, "grow_vertical": 2, "mouse_filter": 2, "script": X("1_menu")}, [], null],
    ["Background", null, ".", X("2_bg"), {"layout_mode": 1}, [], null],
    ["Content", "Control", ".", null, {"layout_mode": 1, "anchors_preset": 8, "anchor_left": 0.5, "anchor_top": 0.5, "anchor_right": 0.5, "anchor_bottom": 0.5, "offset_left": -360, "offset_top": -640, "offset_right": 360, "offset_bottom": 640, "grow_horizontal": 2, "grow_vertical": 2, "mouse_filter": 2}, [], null],
    ["Logo", "Control", "Content", null, {"unique_name_in_owner": true, "layout_mode": 0, "offset_left": 120, "offset_top": 230, "offset_right": 600, "offset_bottom": 590, "pivot_offset": V(240, 180), "script": X("10_logo")}, [], null],
    ["LogoBlocks", "Control", "Content/Logo", null, {"layout_mode": 0, "offset_right": 400, "offset_bottom": 300, "scale": V(1.2, 1.2), "mouse_filter": 2}, [], null],
    ["Block3L", null, "Content/Logo/LogoBlocks", X("3_block"), {"layout_mode": 0, "offset_right": 100, "offset_bottom": 300, "cells": V(1, 3)}, [], null],
    ["Block4", null, "Content/Logo/LogoBlocks", X("3_block"), {"layout_mode": 0, "offset_left": 100, "offset_top": 100, "offset_right": 300, "offset_bottom": 300, "cells": V(2, 2)}, [], null],
    ["Block3R", null, "Content/Logo/LogoBlocks", X("3_block"), {"layout_mode": 0, "offset_left": 300, "offset_right": 400, "offset_bottom": 300, "cells": V(1, 3)}, [], null],
    ["Block2", null, "Content/Logo/LogoBlocks", X("3_block"), {"layout_mode": 0, "offset_left": 100, "offset_right": 300, "offset_bottom": 100, "cells": V(2, 1)}, [], null],
    ["PlayButton", "Button", "Content", null, {"unique_name_in_owner": true, "layout_mode": 0, "offset_left": 140, "offset_top": 730, "offset_right": 580, "offset_bottom": 870, "pivot_offset": V(220, 70), "focus_mode": 0, "theme_override_font_sizes/font_size": 64, "text": "ИГРАТЬ", "script": X("8_pill"), "subtitle": "УРОВЕНЬ 1"}, [], null],
    ["DailyButton", "Button", "Content", null, {"unique_name_in_owner": true, "layout_mode": 0, "offset_left": 140, "offset_top": 894, "offset_right": 580, "offset_bottom": 1004, "pivot_offset": V(220, 55), "focus_mode": 0, "theme_override_font_sizes/font_size": 44, "text": "ЗАДАЧА ДНЯ", "script": X("8_pill"), "tone": 2, "subtitle": "СЕРИЯ 0"}, [], null],
    ["LevelsButton", "Button", "Content", null, {"unique_name_in_owner": true, "layout_mode": 0, "offset_left": 140, "offset_top": 1024, "offset_right": 580, "offset_bottom": 1134, "pivot_offset": V(220, 55), "focus_mode": 0, "theme_override_font_sizes/font_size": 44, "text": "УРОВНИ", "script": X("8_pill"), "tone": 2}, [], null],
    ["ScoreRow", "Control", ".", null, {"unique_name_in_owner": true, "layout_mode": 1, "anchors_preset": 10, "anchor_right": 1, "offset_top": 36, "offset_bottom": 132, "grow_horizontal": 2, "mouse_filter": 2}, [], null],
    ["StarIcon", "TextureRect", "ScoreRow", null, {"unique_name_in_owner": true, "texture_filter": 4, "layout_mode": 0, "offset_right": 49, "offset_bottom": 49, "mouse_filter": 2, "texture": X("5_star"), "expand_mode": 1, "stretch_mode": 0}, [], null],
    ["ScoreLabel", "Label", "ScoreRow", null, {"unique_name_in_owner": true, "layout_mode": 0, "offset_right": 24, "offset_bottom": 60, "mouse_filter": 2, "theme_override_colors/font_color": C(1, 0.894, 0.361, 1), "theme_override_fonts/font": X("9_nunito"), "theme_override_font_sizes/font_size": 44, "text": "0", "vertical_alignment": 1}, [], null],
    ["SettingsButton", "Button", ".", null, {"unique_name_in_owner": true, "layout_mode": 1, "anchors_preset": 1, "anchor_left": 1, "anchor_right": 1, "offset_left": -120, "offset_top": 36, "offset_right": -24, "offset_bottom": 132, "grow_horizontal": 0, "pivot_offset": V(48, 48), "focus_mode": 0, "theme_type_variation": "CandyButton", "tooltip_text": "Настройки", "icon": X("4_settings"), "icon_alignment": 1, "expand_icon": true, "script": X("7_candy")}, [], null],
    ["LeadersButton", "Button", ".", null, {"unique_name_in_owner": true, "layout_mode": 0, "offset_left": 24, "offset_top": 36, "offset_right": 120, "offset_bottom": 132, "pivot_offset": V(48, 48), "focus_mode": 0, "theme_type_variation": "CandyButton", "tooltip_text": "Лидеры", "icon": X("20_trophy"), "icon_alignment": 1, "expand_icon": true, "script": X("7_candy")}, [], null],
    ["AnimationPlayer", "AnimationPlayer", ".", null, {"libraries/": S("AnimationLibrary_menu")}, [], null],
    ["SettingsPanel", null, ".", X("6_settings_panel"), {"unique_name_in_owner": true, "visible": false, "layout_mode": 1}, [], null],
    ["StreakPanel", null, ".", X("21_streak_panel"), {"unique_name_in_owner": true, "visible": false, "layout_mode": 1}, [], null],
  ],
};
