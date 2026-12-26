// Порт scenes/lab/lab.gd (class_name LabScreen extends Control): экран «Лаборатории» (этап 19.3b, docs/STYLE.md,
// раздел 11.5; только отладочная сборка). Колонна Content 720×1280 по центру, как в меню: заголовок «ЛАБОРАТОРИЯ»,
// по карточке CandyCard на механику (шапка — название, под ней правило и ряд LabRow с уровнями 1…count), внизу —
// пояснение. «Домой» — в левом верхнем углу. Касание уровня — игра с ним (LabLevels.requested_*), Enter — первый
// непройденный, Esc — меню. Тексты лаборатории не переводятся (отладка), кроме правил (msgid).
// Отличия от GDScript: rows — Map; LabLevels.first_open() без открытых — null (а не пустой словарь).
import { Control, VBoxContainer, Label, MOUSE_FILTER_IGNORE, HORIZONTAL_ALIGNMENT_CENTER, VERTICAL_ALIGNMENT_CENTER } from '../../gd/control.js';
import { StyleBoxEmpty } from '../../gd/resources.js';
import { register_script } from '../../gd/scene.js';
import { Vector2 } from '../../gd/math.js';
import { KEY_ENTER, KEY_KP_ENTER } from '../../gd/input.js';
import { AUTOWRAP_WORD_SMART } from '../../gd/text.js';
import { Audio } from '../../autoload/audio.js';
import { Transition } from '../../autoload/transition.js';
import { Desktop } from '../../scripts/desktop.js';
import { LabLevels } from '../../scripts/lab_levels.js';
import { CandyCard } from '../../scripts/candy_card.js';
import { LabRow } from './lab_row.js';

const MENU_SCENE = 'res://scenes/menu/menu.tscn';
const GAME_SCENE = 'res://scenes/game/game.tscn';
// Шапка карточки (название механики) и размер её текста.
const HEAD_H = 64.0;
const TITLE_SIZE = 34;
// Поля карточки по бокам и снизу.
const PAD_X = 24.0;
const PAD_BOTTOM = 14.0;
// Правило механики: размер текста, высота строки (две строки).
const RULE_SIZE = 22;
const RULE_H = 66.0;
const NOTE = 'Отладочная сборка: отметки до перезапуска\n«Далее» в игре — следующий уровень подряд';
const AUTO_TRANSLATE_MODE_DISABLED = 2;

export class LabScreen extends Control {
  static _gd_class = 'Control';
  static MENU_SCENE = MENU_SCENE; static GAME_SCENE = GAME_SCENE; static HEAD_H = HEAD_H; static TITLE_SIZE = TITLE_SIZE;
  static PAD_X = PAD_X; static PAD_BOTTOM = PAD_BOTTOM; static RULE_SIZE = RULE_SIZE; static RULE_H = RULE_H; static NOTE = NOTE;

  constructor() {
    super();
    this.rows = new Map();
  }

  _ready() {
    const n = (p) => this.get_node(p);
    this.content = n('Content');
    this.home_button = n('%HomeButton');
    this.title_label = n('%TitleLabel');
    this.cards_box = n('%Cards');
    this.note_label = n('%NoteLabel');

    this.title_label.auto_translate_mode = AUTO_TRANSLATE_MODE_DISABLED;
    this.title_label.text = LabLevels.NAME;
    this.note_label.auto_translate_mode = AUTO_TRANSLATE_MODE_DISABLED;
    this.note_label.text = NOTE;
    for (const m of LabLevels.mechanics()) this.cards_box.add_child(this.make_card(m));
    this.home_button.pressed.connect(() => this.go_home(), this);
    Desktop.add_hover_all(this);
  }

  make_card(m) {
    const card = new CandyCard();
    card.name = 'Card_' + m;
    card.theme_type_variation = 'CandyCard';
    card.head_height = HEAD_H;
    card.mouse_filter = MOUSE_FILTER_IGNORE;
    const pad = new StyleBoxEmpty();
    pad.content_margin_left = PAD_X;
    pad.content_margin_right = PAD_X;
    pad.content_margin_bottom = PAD_BOTTOM;
    card.add_theme_stylebox_override('panel', pad);
    const box = new VBoxContainer();
    box.name = 'Box';
    box.mouse_filter = MOUSE_FILTER_IGNORE;
    box.add_theme_constant_override('separation', 0);
    card.add_child(box);
    const title = new Label();
    title.name = 'Title';
    title.theme_type_variation = 'CardTitle';
    title.custom_minimum_size = new Vector2(0.0, HEAD_H);
    title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER;
    title.vertical_alignment = VERTICAL_ALIGNMENT_CENTER;
    title.add_theme_font_size_override('font_size', TITLE_SIZE);
    title.auto_translate_mode = AUTO_TRANSLATE_MODE_DISABLED;
    title.text = LabLevels.title(m).toUpperCase();
    box.add_child(title);
    const rule = new Label();
    rule.name = 'Rule';
    rule.theme_type_variation = 'CardText';
    rule.custom_minimum_size = new Vector2(0.0, RULE_H);
    rule.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER;
    rule.vertical_alignment = VERTICAL_ALIGNMENT_CENTER;
    rule.autowrap_mode = AUTOWRAP_WORD_SMART;
    rule.add_theme_font_size_override('font_size', RULE_SIZE);
    rule.text = LabLevels.rule(m); // msgid: Label переводит сам
    box.add_child(rule);
    const row = new LabRow();
    row.name = 'Row';
    row.setup(m);
    row.level_pressed.connect((index) => this._on_row_pressed(index, m), this);
    box.add_child(row);
    this.rows.set(m, row);
    return card;
  }

  row_of(m) { return this.rows.get(m) || null; }

  _unhandled_input(event) {
    if (event.is_action_pressed('ui_cancel')) {
      this.get_viewport().set_input_as_handled();
      this.go_home();
    } else if (Desktop.key_pressed(event, KEY_ENTER) || Desktop.key_pressed(event, KEY_KP_ENTER)) {
      this.get_viewport().set_input_as_handled();
      const f = LabLevels.first_open();
      if (f) this.open_level(String(f.mechanic), f.index | 0);
    }
  }

  _on_row_pressed(index, m) { this.open_level(m, index); }

  open_level(m, index) {
    if (Transition.is_busy() || index < 1 || index > LabLevels.count(m)) return;
    Audio.play(Audio.CLICK);
    LabLevels.requested_mechanic = m;
    LabLevels.requested_index = index;
    Transition.change_scene(GAME_SCENE);
  }

  go_home() {
    if (Transition.is_busy()) return;
    Audio.play(Audio.CLICK);
    Transition.change_scene(MENU_SCENE);
  }
}
register_script('res://scenes/lab/lab.gd', LabScreen);
