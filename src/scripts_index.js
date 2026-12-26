// Реестр скриптов .gd -> классы JS (register_script). Каждый перенесённый скрипт регистрирует себя сам при импорте;
// здесь — только импорты (порядок не важен). Новый перенесённый скрипт — добавить строку.
import { register_res } from './gd/resources.js';
import { JUICE } from './scripts/juice_config.js';
import './scripts/soft_shadow.js';
import './scripts/candy_button.js';
import './scripts/pill_button.js';
import './scripts/candy_card.js';
import './scripts/pill_label.js';
import './scripts/desktop.js';
import './scenes/ui/background.js';
import './scripts/tex_shadow.js';
import './scenes/game/block.js';
import './scenes/game/cell.js';
import './scenes/game/cell_mark.js';
import './scenes/game/line_flash.js';
import './scenes/game/win_wave.js';
import './scenes/game/board.js';
import './scenes/game/hud_header.js';
import './scenes/ui/settings_panel.js';
import './scenes/menu/menu_logo.js';
import './scenes/game/hearts_bar.js';
import './scenes/ui/hearts_panel.js';
import './scenes/ui/streak_panel.js';
import './scenes/menu/menu.js';
import './scenes/game/juice.js';
import './scenes/game/tray.js';
import './scenes/game/drag_controller.js';
import './scenes/game/hint_spark.js';
import './scenes/game/hint_controller.js';
import './scenes/ui/floating_text.js';
import './scenes/ui/toast.js';
import './scenes/ui/tutorial_hand.js';
import './scenes/game/win_backdrop.js';
import './scenes/game/tutorial_coach.js';

// theme/juice.tres — общий JuiceConfig (Juice.shared_config()): один объект на всю игру.
register_res('res://theme/juice.tres', () => JUICE);
