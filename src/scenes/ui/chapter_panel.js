// Сессия 62 (22.3, только порт — в Godot нет): окно «ГЛАВА N ПРОЙДЕНА!». Сцена — рукописная
// scenes_data/scenes_ui_chapter_panel.js. Карточка CandyCard с фиолетовой шапкой-заголовком; под ней — медальон главы
// (ChapterMedal, пройденная: цвет «верх» темы главы, номер, корона), название главы её цветом, награда — плашка
// «+3 ПОДСКАЗКИ» с иконкой подсказки (только если награду засчитали сейчас: после сброса прогресса повторно не
// начисляется — плашки нет) и «В запасе: N», зелёная «ДАЛЕЕ». За карточкой — залп конфетти и золотой (как у
// коронного уровня) из медальона. Открывает Game (Game._on_next_pressed / пропуск уровня): «ДАЛЕЕ» (или Enter) —
// сигнал next_pressed; кнопка гаснет, окно ждёт, пока игра покажет рекламу и следующий уровень (Game скроет окно сама).
// Главы после пачки (11-я и дальше) — тот же вид: номер главы, название и цвет — по базовой главе (Chapters.name_of /
// theme_of), как у карточки начала главы.
import { Control, HBoxContainer, TextureRect, Label, MOUSE_FILTER_IGNORE, SIZE_SHRINK_CENTER, HORIZONTAL_ALIGNMENT_CENTER,
  VERTICAL_ALIGNMENT_CENTER, HORIZONTAL_ALIGNMENT_LEFT, EXPAND_IGNORE_SIZE, STRETCH_KEEP_ASPECT_CENTERED,
  PRESET_FULL_RECT } from '../../gd/control.js';
import { NOTIFICATION_TRANSLATION_CHANGED } from '../../gd/node.js';
import { StyleBoxFlat, FONTS, load } from '../../gd/resources.js';
import { register_script } from '../../gd/scene.js';
import { Vector2 } from '../../gd/math.js';
import { KEY_ENTER, KEY_KP_ENTER } from '../../gd/input.js';
import { Signal } from '../../core/signal.js';
import { Color } from '../../core/color.js';
import { TranslationServer, tr, fmt } from '../../core/i18n.js';
import { GameState } from '../../autoload/game_state.js';
import { Audio } from '../../autoload/audio.js';
import { Analytics } from '../../autoload/analytics.js';
import { Chapters } from '../../scripts/chapters.js';
import { ChapterMedal, MedalState } from '../../scripts/chapter_medal.js';
import { Confetti } from '../../scripts/confetti.js';
import { Desktop } from '../../scripts/desktop.js';
import { SettingsPanel } from './settings_panel.js';

const TEXTURE_FILTER_LINEAR_WITH_MIPMAPS = 4;
const TITLE = 'ГЛАВА %d ПРОЙДЕНА!'; // msgid
const REWARD = '+%d ПОДСКАЗКИ'; // msgid (награда главы — GameState.CHAPTER_HINTS = 3: «подсказки», 2–4)
const STOCK = 'В запасе: %d'; // msgid (как в магазине)
// Медальон: диаметр; название главы: шрифт, не шире NAME_W (ужимается шагом 2 до NAME_MIN).
const MEDAL_D = 200.0;
const NAME_FONT = 46, NAME_MIN = 28, NAME_W = 560;
// Плашка награды: поля, скругление, иконка, шрифт; цвета — как «КУПЛЕНО» магазина.
const REWARD_PAD = new Vector2(28, 12), REWARD_RADIUS = 40, REWARD_ICON = 60, REWARD_FONT = 36, REWARD_SEP = 12;
const REWARD_BG = Color.html('#DDF8E8'), REWARD_LINE = Color.html('#2FCF78'), REWARD_COLOR = Color.html('#12733F');
// Конфетти: задержка после открытия, золотой залп — ещё через GOLD_DELAY (цвета — как WinBackdrop CROWN_COLORS).
const CONFETTI_DELAY = 0.15, GOLD_DELAY = 0.4;
const GOLD = [Color.html('#FFC83D'), Color.html('#FFAE1F'), Color.html('#FFE08A'), Color.html('#FFF1B8')];

export class ChapterPanel extends Control {
  static _gd_class = 'Control';
  static TITLE = TITLE; static REWARD = REWARD; static STOCK = STOCK; static MEDAL_D = MEDAL_D;
  static NAME_FONT = NAME_FONT; static NAME_MIN = NAME_MIN; static NAME_W = NAME_W;
  static CONFETTI_DELAY = CONFETTI_DELAY; static GOLD_DELAY = GOLD_DELAY;

  constructor() {
    super();
    this.next_pressed = new Signal();
    this.chapter = 0; // номер пройденной главы
    this.level = 0; // её последний уровень (по нему — название и цвет)
    this.reward = 0; // подсказок засчитано сейчас (0 — плашки нет)
    this._tween = null;
  }

  _ready() {
    const n = (p) => this.get_node(p);
    this.anim = n('AnimationPlayer');
    this.card = n('%Card');
    this.title_label = n('%Title');
    this.title_label.auto_translate = false;
    this.medal_box = n('%Medal');
    this.name_label = n('%ChapterName');
    this.name_label.auto_translate = false;
    this.name_label.add_theme_font_override('font', FONTS.black);
    this.name_label.add_theme_constant_override('outline_size', 0);
    this.name_label.add_theme_color_override('font_shadow_color', new Color(0, 0, 0, 0));
    this.reward_box = n('%Reward');
    this.stock_label = n('%Stock');
    this.stock_label.auto_translate = false;
    this.next_button = n('%NextButton');
    this.hide();

    const medal = this.medal = new ChapterMedal(MEDAL_D);
    medal.name = 'ChapterMedal';
    this.medal_box.custom_minimum_size = new Vector2(NAME_W, ChapterMedal.height_for(MEDAL_D));
    this.medal_box.add_child(medal);
    this.medal_box.resized.connect(() => this._place_medal(), this);

    const sb = new StyleBoxFlat();
    sb.bg_color = REWARD_BG;
    sb.border_color = REWARD_LINE;
    sb.set_border_width_all(4);
    sb.set_corner_radius_all(REWARD_RADIUS);
    sb.content_margin_left = sb.content_margin_right = REWARD_PAD.x;
    sb.content_margin_top = sb.content_margin_bottom = REWARD_PAD.y;
    this.reward_box.add_theme_stylebox_override('panel', sb);
    const hb = new HBoxContainer();
    hb.name = 'Line';
    hb.mouse_filter = MOUSE_FILTER_IGNORE;
    hb.add_theme_constant_override('separation', REWARD_SEP);
    this.reward_box.add_child(hb);
    const icon = this.reward_icon = new TextureRect();
    icon.name = 'Icon';
    icon.texture = load('res://assets/icons/hint.png');
    icon.expand_mode = EXPAND_IGNORE_SIZE;
    icon.stretch_mode = STRETCH_KEEP_ASPECT_CENTERED;
    icon.texture_filter = TEXTURE_FILTER_LINEAR_WITH_MIPMAPS;
    icon.mouse_filter = MOUSE_FILTER_IGNORE;
    icon.custom_minimum_size = new Vector2(REWARD_ICON, REWARD_ICON);
    icon.size_flags_vertical = SIZE_SHRINK_CENTER;
    hb.add_child(icon);
    const rl = this.reward_label = new Label();
    rl.name = 'Text';
    rl.auto_translate = false;
    rl.size_flags_vertical = SIZE_SHRINK_CENTER;
    rl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER;
    rl.add_theme_font_override('font', FONTS.black);
    rl.add_theme_font_size_override('font_size', REWARD_FONT);
    rl.add_theme_color_override('font_color', REWARD_COLOR);
    rl.add_theme_constant_override('outline_size', 0);
    rl.add_theme_color_override('font_shadow_color', new Color(0, 0, 0, 0));
    hb.add_child(rl);

    // Конфетти — за карточкой, на всё окно.
    const confetti = this.confetti = new Confetti();
    confetti.name = 'Confetti';
    this.add_child(confetti);
    this.move_child(confetti, 1);
    confetti.set_anchors_and_offsets_preset(PRESET_FULL_RECT);

    this.next_button.pressed.connect(() => this._on_next(), this);
    this.card.resized.connect(() => this._on_card_resized(), this);
    GameState.shop_changed.connect(() => { if (this.visible) this._sync(); }, this);
    TranslationServer.changed.connect(() => this._notification(NOTIFICATION_TRANSLATION_CHANGED), this);
  }

  // Открыть: глава chapter пройдена (level — её уровень: название и цвет), reward — подсказок засчитано сейчас.
  open(chapter, level, reward = 0) {
    this.chapter = chapter;
    this.level = level;
    this.reward = reward;
    this.next_button.disabled = false;
    this._sync();
    this.show();
    this._on_card_resized();
    this.anim.play('show');
    Audio.play(Audio.JINGLE);
    Analytics.chapter_done(chapter, reward > 0);
    this._burst();
  }

  close() {
    if (this._tween && this._tween.is_valid()) this._tween.kill();
    this._tween = null;
    this.confetti.stop();
    this.hide();
  }

  // Заголовок, медальон, название, награда и запас — по главе и языку.
  _sync() {
    const title = fmt(tr(TITLE), this.chapter);
    this.title_label.text = title;
    this.title_label.add_theme_font_size_override('font_size', SettingsPanel.title_size(this.title_label.get_theme_font('font'), title));
    const n = Math.max(1, this.level);
    const color = Chapters.theme_of(n).top;
    this.medal.set_chapter(this.chapter, MedalState.DONE, color);
    const name = tr(Chapters.name_of(n));
    this.name_label.text = name;
    this.name_label.add_theme_font_size_override('font_size', ChapterPanel.name_size(FONTS.black, name));
    this.name_label.add_theme_color_override('font_color', color);
    this.reward_box.visible = this.reward > 0;
    this.reward_label.text = fmt(tr(REWARD), this.reward);
    this.stock_label.visible = this.reward > 0;
    this.stock_label.text = fmt(tr(STOCK), GameState.stock_left('hints'));
  }

  // Размер названия: NAME_FONT, а не влезает в NAME_W — меньше шагом 2, не меньше NAME_MIN.
  static name_size(font, s) {
    let fs = NAME_FONT;
    while (fs - 2 >= NAME_MIN && font.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x > NAME_W) fs -= 2;
    return fs;
  }

  // Центр медальона в координатах окна (оттуда залп конфетти).
  medal_center() {
    const r = this.medal.get_global_rect();
    const c = this.medal.circle_rect();
    const at = r.position.add(c.get_center());
    return at.sub(this.get_global_rect().position);
  }

  _burst() {
    if (this._tween && this._tween.is_valid()) this._tween.kill();
    this.confetti.stop();
    const t = this._tween = this.create_tween();
    t.tween_callback(() => this.confetti.burst(this.medal_center())).set_delay(CONFETTI_DELAY);
    t.tween_callback(() => this.confetti.burst(this.medal_center(), -1, GOLD, true)).set_delay(GOLD_DELAY);
  }

  _place_medal() {
    const b = this.medal_box.size;
    this.medal.position = new Vector2((b.x - this.medal.size.x) * 0.5, 0.0);
  }

  _on_next() {
    if (!this.visible || this.next_button.disabled) return;
    Audio.play(Audio.CLICK);
    // Не прячемся: пока игра ждёт рекламу, окно закрывает поле. Игра сама скроет окно (start_level).
    this.next_button.disabled = true;
    this.next_pressed.emit();
  }

  // Enter — «ДАЛЕЕ» (Desktop.key_pressed: клавиша по месту), как у окна победы.
  _unhandled_input(event) {
    if (!this.is_visible_in_tree() || this.next_button.disabled) return;
    if (Desktop.key_pressed(event, KEY_ENTER) || Desktop.key_pressed(event, KEY_KP_ENTER)) {
      this.get_viewport().set_input_as_handled();
      this._on_next();
    }
  }

  _notification(what) {
    if (what === NOTIFICATION_TRANSLATION_CHANGED && this.is_node_ready() && this.visible) this._sync();
  }

  _on_card_resized() { this.card.pivot_offset = this.card.size.mul(0.5); }
}

register_script('res://scenes/ui/chapter_panel.gd', ChapterPanel);
