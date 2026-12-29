// АВТОГЕН tools/gen_res_index.py — не править руками.
import { register_scene_data } from './gd/scene.js';
import { register_res, load, Shader, Texture2D, FONTS } from './gd/resources.js';
import { SceneTree } from './gd/node.js';
import { SHADERS } from './shaders/index.js';
import sd_autoload_audio from './scenes_data/autoload_audio.js';
import sd_default_bus_layout from './scenes_data/default_bus_layout.js';
import sd_scenes_game_block from './scenes_data/scenes_game_block.js';
import sd_scenes_game_board from './scenes_data/scenes_game_board.js';
import sd_scenes_game_cell from './scenes_data/scenes_game_cell.js';
import sd_scenes_game_game from './scenes_data/scenes_game_game.js';
import sd_scenes_game_line_flash from './scenes_data/scenes_game_line_flash.js';
import sd_scenes_game_win_wave from './scenes_data/scenes_game_win_wave.js';
import sd_scenes_lab_lab from './scenes_data/scenes_lab_lab.js';
import sd_scenes_leaders_leaders from './scenes_data/scenes_leaders_leaders.js';
import sd_scenes_map_level_map from './scenes_data/scenes_map_level_map.js';
import sd_scenes_menu_menu from './scenes_data/scenes_menu_menu.js';
import sd_scenes_ui_album_panel from './scenes_data/scenes_ui_album_panel.js';
import sd_scenes_ui_background from './scenes_data/scenes_ui_background.js';
import sd_scenes_ui_chapter_panel from './scenes_data/scenes_ui_chapter_panel.js';
import sd_scenes_ui_floating_text from './scenes_data/scenes_ui_floating_text.js';
import sd_scenes_ui_hearts_panel from './scenes_data/scenes_ui_hearts_panel.js';
import sd_scenes_ui_settings_panel from './scenes_data/scenes_ui_settings_panel.js';
import sd_scenes_ui_shop_panel from './scenes_data/scenes_ui_shop_panel.js';
import sd_scenes_ui_streak_panel from './scenes_data/scenes_ui_streak_panel.js';
import sd_scenes_ui_tutorial_hand from './scenes_data/scenes_ui_tutorial_hand.js';
import sd_scenes_ui_win_panel from './scenes_data/scenes_ui_win_panel.js';
import sd_theme_juice from './scenes_data/theme_juice.js';
import sd_theme_main_theme from './scenes_data/theme_main_theme.js';

export const SCENE_DATA = [sd_autoload_audio, sd_default_bus_layout, sd_scenes_game_block, sd_scenes_game_board, sd_scenes_game_cell, sd_scenes_game_game, sd_scenes_game_line_flash, sd_scenes_game_win_wave, sd_scenes_lab_lab, sd_scenes_leaders_leaders, sd_scenes_map_level_map, sd_scenes_menu_menu, sd_scenes_ui_album_panel, sd_scenes_ui_background, sd_scenes_ui_chapter_panel, sd_scenes_ui_floating_text, sd_scenes_ui_hearts_panel, sd_scenes_ui_settings_panel, sd_scenes_ui_shop_panel, sd_scenes_ui_streak_panel, sd_scenes_ui_tutorial_hand, sd_scenes_ui_win_panel, sd_theme_juice, sd_theme_main_theme];
for (const d of SCENE_DATA) register_scene_data(d);
SceneTree._loader = load;
for (const n of ["background", "block", "board", "card", "check", "ghost", "line_wave", "nest", "pill", "shelf", "soft_shadow", "tex_shadow", "transition", "win_rays", "win_wave"]) register_res(`res://shaders/${n}.gdshader`, () => new Shader(SHADERS[n], `res://shaders/${n}.gdshader`));
register_res('res://assets/fonts/nunito_extrabold.ttf', () => FONTS.extrabold);
register_res('res://assets/fonts/nunito_black.ttf', () => FONTS.black);
// иконки: кадр атласа «icons» (размер исходного png)
export const ICON_SIZES = {"ad":[256,256],"album":[256,256],"badge":[256,256],"chevron":[64,64],"crown":[166,128],"crown_locked":[166,128],"flame":[128,128],"globe":[128,128],"hand":[256,256],"heart":[128,128],"heart_empty":[128,128],"hint":[256,256],"home":[256,256],"lock":[128,128],"medal_bronze":[128,128],"medal_gold":[128,128],"medal_silver":[128,128],"music_off":[256,256],"music_on":[256,256],"no_ads":[256,256],"node_blue":[192,192],"node_green":[192,192],"node_magenta":[192,192],"node_orange":[192,192],"node_pink":[192,192],"node_red":[192,192],"node_sky":[192,192],"node_violet":[192,192],"node_white":[192,192],"node_yellow":[192,192],"obstacle":[256,256],"pause":[256,256],"restart":[256,256],"rivet":[64,64],"settings":[256,256],"shop":[256,256],"slash":[256,256],"sound_off":[256,256],"sound_on":[256,256],"sparkle":[128,128],"star":[256,256],"star_empty":[256,256],"tint_frame":[256,256],"trophy":[256,256],"undo":[256,256],"vibration_off":[256,256],"vibration_on":[256,256]};
for (const [n, [w, h]] of Object.entries(ICON_SIZES)) register_res(`res://assets/icons/${n}.png`, () => new Texture2D('icons', n, w, h));
