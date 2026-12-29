// Рукописная сцена (сессия 62, 22.3): окна альбома в Godot-проекте нет — tscn2js.py его не создаёт, правится здесь.
// Формат — как у сгенерированных (gd/scene_data.js); анимация show — та же, что у окон магазина и главы.
// Медальоны глав (ChapterMedal) и плитки достижений собирает в коде AlbumPanel (scenes/ui/album_panel.js) — в
// Chapters и Achievements. Карточка — как у магазина (640): длинные подписи на 8 языках.
import { V, C, R, X, S, NP } from '../gd/scene_data.js';
export default {
  type: "scene", path: "res://scenes/ui/album_panel.tscn",
  ext: {"1_album_panel": ["Script", "res://scenes/ui/album_panel.gd"], "2_card": ["Script", "res://scripts/candy_card.gd"], "3_pill": ["Script", "res://scripts/pill_button.gd"]},
  sub: {
    "Animation_show": ["Animation", {"resource_name": "show", "length": 0.3, "tracks/0/type": "value", "tracks/0/imported": false, "tracks/0/enabled": true, "tracks/0/path": NP("Dim:modulate"), "tracks/0/interp": 1, "tracks/0/loop_wrap": true, "tracks/0/keys": {"times": [0, 0.2], "transitions": [1, 1], "update": 0, "values": [C(1, 1, 1, 0), C(1, 1, 1, 1)]}, "tracks/1/type": "value", "tracks/1/imported": false, "tracks/1/enabled": true, "tracks/1/path": NP("Card:scale"), "tracks/1/interp": 1, "tracks/1/loop_wrap": true, "tracks/1/keys": {"times": [0, 0.2, 0.3], "transitions": [1, 1, 1], "update": 0, "values": [V(0.9, 0.9), V(1.03, 1.03), V(1, 1)]}, "tracks/2/type": "value", "tracks/2/imported": false, "tracks/2/enabled": true, "tracks/2/path": NP("Card:modulate"), "tracks/2/interp": 1, "tracks/2/loop_wrap": true, "tracks/2/keys": {"times": [0, 0.12], "transitions": [1, 1], "update": 0, "values": [C(1, 1, 1, 0), C(1, 1, 1, 1)]}}],
    "AnimationLibrary_album": ["AnimationLibrary", {"_data": {"show": S("Animation_show")}}],
  },
  nodes: [
    ["AlbumPanel", "Control", null, null, {"visible": false, "layout_mode": 3, "anchors_preset": 15, "anchor_right": 1, "anchor_bottom": 1, "grow_horizontal": 2, "grow_vertical": 2, "script": X("1_album_panel")}, [], null],
    ["Dim", "ColorRect", ".", null, {"layout_mode": 1, "anchors_preset": 15, "anchor_right": 1, "anchor_bottom": 1, "grow_horizontal": 2, "grow_vertical": 2, "mouse_filter": 2, "color": C(0.06, 0.04, 0.2, 0.72)}, [], null],
    ["Card", "PanelContainer", ".", null, {"unique_name_in_owner": true, "layout_mode": 1, "anchors_preset": 8, "anchor_left": 0.5, "anchor_top": 0.5, "anchor_right": 0.5, "anchor_bottom": 0.5, "offset_left": -320, "offset_top": -460, "offset_right": 320, "offset_bottom": 460, "grow_horizontal": 2, "grow_vertical": 2, "pivot_offset": V(320, 460), "theme_type_variation": "CandyCard", "script": X("2_card")}, [], null],
    ["Box", "VBoxContainer", "Card", null, {"layout_mode": 2, "theme_override_constants/separation": 12}, [], null],
    ["Title", "Label", "Card/Box", null, {"unique_name_in_owner": true, "custom_minimum_size": V(0, 104), "layout_mode": 2, "theme_type_variation": "CardTitle", "text": "АЛЬБОМ", "horizontal_alignment": 1, "vertical_alignment": 1}, [], null],
    ["ChaptersHead", "Label", "Card/Box", null, {"unique_name_in_owner": true, "custom_minimum_size": V(560, 0), "layout_mode": 2, "theme_type_variation": "CardText", "theme_override_font_sizes/font_size": 28, "horizontal_alignment": 1}, [], null],
    ["Chapters", "VBoxContainer", "Card/Box", null, {"unique_name_in_owner": true, "layout_mode": 2, "mouse_filter": 2, "theme_override_constants/separation": 6}, [], null],
    ["AchievementsHead", "Label", "Card/Box", null, {"unique_name_in_owner": true, "custom_minimum_size": V(560, 0), "layout_mode": 2, "theme_type_variation": "CardText", "theme_override_font_sizes/font_size": 28, "horizontal_alignment": 1}, [], null],
    ["Achievements", "VBoxContainer", "Card/Box", null, {"unique_name_in_owner": true, "layout_mode": 2, "mouse_filter": 2, "theme_override_constants/separation": 10}, [], null],
    ["DoneButton", "Button", "Card/Box", null, {"unique_name_in_owner": true, "custom_minimum_size": V(400, 80), "layout_mode": 2, "size_flags_horizontal": 4, "focus_mode": 0, "theme_override_font_sizes/font_size": 34, "text": "ГОТОВО", "script": X("3_pill"), "tone": 2}, [], null],
    ["AnimationPlayer", "AnimationPlayer", ".", null, {"libraries": {"": S("AnimationLibrary_album")}}, [], null],
  ],
};
