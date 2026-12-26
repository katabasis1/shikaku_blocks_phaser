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
import './scenes/game/hud_header.js';
import './scenes/ui/settings_panel.js';
import './scenes/menu/menu_logo.js';
import './scenes/game/hearts_bar.js';
import './scenes/ui/hearts_panel.js';
import './scenes/ui/streak_panel.js';
import './scenes/menu/menu.js';
import './scenes/game/juice.js';

// theme/juice.tres — общий JuiceConfig (Juice.shared_config()): один объект на всю игру.
register_res('res://theme/juice.tres', () => JUICE);
