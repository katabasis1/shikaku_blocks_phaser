// Порт scenes/ui/win_panel.gd (class_name WinPanel extends Control): окно победы (docs/STYLE.md, раздел 11;
// стиль-кадр A3B_win; 13.5b). Затемнения нет: поле с лучами и конфетти за ним (WinBackdrop) остаются видны, панель
// и лоток уезжают (Game).
//   Заголовок «УРОВЕНЬ N ПРОЙДЕН!» — Nunito 1000, белый, обводка INK, тень DEEP (как «УРОВЕНЬ N» в шапке), в портрете
//     одной строкой над полем, в альбоме — до двух строк в столбике; не влезает — мельче.
//   Карточка CandyCard 512×428 с оранжевой шапкой: три звезды на кромке (боковые R 54 на ±128 с наклоном ∓14°,
//     средняя R 73 на 18 px выше), в шапке «НОВЫЙ РЕКОРД!» / «ИДЕАЛЬНО!»…, строка «звезда + "+очки"» (накручивается
//     от 0), «Всего очков: N», PillButton «ДАЛЕЕ» 380×110, ссылка «⟳ Переиграть уровень» (_place_link).
// Места задаёт раскладка: arrange(layout) из Game.apply_layout (GameLayout: win_title, win_title_size, win_card).
// Анимация — твины (STYLE 12): заголовок проявляется, карточка выезжает снизу с перелётом до ×1,03, звёзды по одной,
// очки накручиваются, затем текст и кнопки. До BUTTONS_DELAY нажатия не принимаем.
// 14.5: заработанная звезда влетает «штампом» (числа — группа «Победа» в JuiceConfig), в миг касания — нота
// (до, ми, соль), искры вокруг звезды (свои CPUParticles2D над карточкой) и карточка вздрагивает. Незаработанная —
// тихо проявляется. «Меньше движения»: звёзды просто проявляются (нота и искры — вдвое меньше — остаются).
// Отличие от GDScript: прямоугольники GameLayout — {x, y, w, h} (arrange принимает и Rect2).
import { Control, HORIZONTAL_ALIGNMENT_LEFT } from '../../gd/control.js';
import { Gradient, preload } from '../../gd/resources.js';
import { CPUParticles2D } from '../../gd/particles.js';
import { register_script } from '../../gd/scene.js';
import { KEY_ENTER, KEY_KP_ENTER } from '../../gd/input.js';
import { Vector2, Rect2, clampi, gdRound } from '../../gd/math.js';
import { TRANS_BACK, TRANS_CUBIC, TRANS_QUAD, TRANS_SINE, EASE_IN, EASE_OUT, EASE_IN_OUT } from '../../gd/tween.js';
import { Color } from '../../core/color.js';
import { Signal } from '../../core/signal.js';
import { tr, fmt } from '../../core/i18n.js';
import { Audio } from '../../autoload/audio.js';
import { GameState } from '../../autoload/game_state.js';
import { Quality } from '../../autoload/quality.js';
import { Desktop } from '../../scripts/desktop.js';
import { TexShadow } from '../../scripts/tex_shadow.js';
import { HudHeader } from '../game/hud_header.js';
import { Juice } from '../game/juice.js';

let _star_on = null, _star_off = null;
// Звёзды на кромке карточки: центры (от верха-левого угла лица), R, наклон. Видимая ширина звезды 1,75·R, в PNG звезда
// занимает STAR_FIT ширины, её центр — на STAR_CY высоты.
const STAR_CENTERS = [new Vector2(128.0, -8.0), new Vector2(256.0, -26.0), new Vector2(384.0, -8.0)];
const STAR_R = [54.0, 73.0, 54.0];
const STAR_TILT = [-14.0, 0.0, 14.0];
const STAR_FIT = 240.0 / 256.0, STAR_CY = 0.54;
// Тень звезды (STYLE 7): вниз 8q, размытие 10q, #5A2A00 35 %, q = R / 56.
const STAR_SHADOW = new Color(0.353, 0.165, 0.0), STAR_SHADOW_ALPHA = 0.35;
// Строка очков: середина по высоте, звезда (квадрат SCORE_STAR), зазор до числа.
const SCORE_Y = 158.0, SCORE_STAR = 54.0, SCORE_GAP = 12.0;
const TITLE_MIN_SIZE = 28;
// Анимация, с от показа (STYLE 12).
const TITLE_AT = 0.05, TEXT_FADE = 0.15, CARD_AT = 0.1, CARD_TIME = 0.35, CARD_OVERSHOOT = 1.03, STARS_AT = 0.5,
  STAR_STEP = 0.22, SCORE_AT = 0.55, SCORE_TIME = 0.6, TOTAL_AT = 1.0, BUTTONS_AT = 1.05, BUTTONS_FADE = 0.2;
const BUTTONS_DELAY = 1.25; // кнопки проявились — с этого момента нажатия принимаются
const JINGLE_AT = 1.25;     // джингл (15.3) — когда проявились кнопки; музыку приглушает Audio (DUCK)
const STAR_QUIET_FROM = 0.8, STAR_QUIET_TIME = 0.2;
const PUNCH_TIME = 0.18;    // толчок карточки от удара звезды — не дольше STAR_STEP
// Искры звезды: звёздочки star.png, размер — доля 256 px (9–17 px), разлёт, px/с, время жизни, с.
const SPARKLE_COLOR = new Color(1, 1, 1, 1), SPARKLE_SCALE = new Vector2(0.035, 0.065),
  SPARKLE_SPEED = new Vector2(140.0, 300.0), SPARKLE_LIFE = 0.5;
// Надпись в шапке карточки по звёздам 1, 2, 3 (переводятся через tr).
const WIN_HEADS = ['ХОРОШО!', 'ОТЛИЧНО!', 'ИДЕАЛЬНО!'];

const set_alpha = (node, a) => { const m = node.modulate.clone(); m.a = a; node.modulate = m; };
const V = (k) => new Vector2(k, k);
const rect_of = (r) => (r instanceof Rect2 ? r.clone() : new Rect2(r.x, r.y, r.w, r.h));

export class WinPanel extends Control {
  static _gd_class = 'Control';
  static get STAR_ON() { return _star_on || (_star_on = preload('res://assets/icons/star.png')); }
  static get STAR_OFF() { return _star_off || (_star_off = preload('res://assets/icons/star_empty.png')); }
  static STAR_CENTERS = STAR_CENTERS; static STAR_R = STAR_R; static STAR_TILT = STAR_TILT; static STAR_FIT = STAR_FIT;
  static STAR_CY = STAR_CY; static STAR_SHADOW = STAR_SHADOW; static STAR_SHADOW_ALPHA = STAR_SHADOW_ALPHA;
  static SCORE_Y = SCORE_Y; static SCORE_STAR = SCORE_STAR; static SCORE_GAP = SCORE_GAP; static TITLE_MIN_SIZE = TITLE_MIN_SIZE;
  static TITLE_AT = TITLE_AT; static TEXT_FADE = TEXT_FADE; static CARD_AT = CARD_AT; static CARD_TIME = CARD_TIME;
  static CARD_OVERSHOOT = CARD_OVERSHOOT; static STARS_AT = STARS_AT; static STAR_STEP = STAR_STEP; static SCORE_AT = SCORE_AT;
  static SCORE_TIME = SCORE_TIME; static TOTAL_AT = TOTAL_AT; static BUTTONS_AT = BUTTONS_AT; static BUTTONS_FADE = BUTTONS_FADE;
  static BUTTONS_DELAY = BUTTONS_DELAY; static JINGLE_AT = JINGLE_AT; static STAR_QUIET_FROM = STAR_QUIET_FROM;
  static STAR_QUIET_TIME = STAR_QUIET_TIME; static PUNCH_TIME = PUNCH_TIME; static SPARKLE_COLOR = SPARKLE_COLOR;
  static SPARKLE_SCALE = SPARKLE_SCALE; static SPARKLE_SPEED = SPARKLE_SPEED; static SPARKLE_LIFE = SPARKLE_LIFE;
  static WIN_HEADS = WIN_HEADS;

  constructor() {
    super();
    this.next_pressed = new Signal();
    this.replay_pressed = new Signal(); // «Переиграть» — например, чтобы добрать три звезды
    this.title_label = null; this.card = null; this.head_label = null; this.score_star = null; this.score_label = null;
    this.total_label = null; this.next_button = null; this.replay_button = null;
    this.stars = [];
    // Раскладка: прямоугольники заголовка и карточки, размер заголовка, строк заголовка.
    this.title_rect = new Rect2(20.0, 50.0, 680.0, 88.0);
    this.title_size = 46;
    this.title_lines = 1;
    this.card_rect = new Rect2(104.0, 786.0, 512.0, 428.0);
    this.points_shown = 0; // показано очков в строке «+N» (накрутка)
    this.points = 0;
    this.star_count = 0;
    this.star_hits = [];   // удары звёзд этого показа — номера по порядку
    this.jingled = false;  // джингл этого показа уже прозвучал
    this.sparkles = [];    // искры над звёздами (по узлу на звезду)
    this._title_text = '';
    this._tween = null;
    this._shadows = [];
  }

  _ready() {
    const $ = (n) => this.get_node(n);
    this.title_label = $('%Title'); this.card = $('%Card'); this.head_label = $('%Head');
    this.score_star = $('%ScoreStar'); this.score_label = $('%ScoreLabel'); this.total_label = $('%TotalLabel');
    this.next_button = $('%NextButton'); this.replay_button = $('%ReplayButton');
    this.stars = [$('%Star1'), $('%Star2'), $('%Star3')];
    for (let i = 0; i < this.stars.length; i++) {
      const q = STAR_R[i] / 56.0;
      this._shadows.push(TexShadow.attach(this.stars[i], new Vector2(0.0, 8.0 * q), 10.0 * q, STAR_SHADOW, STAR_SHADOW_ALPHA));
    }
    const sq = SCORE_STAR * 0.5 / 56.0;
    TexShadow.attach(this.score_star, new Vector2(0.0, 8.0 * sq), 10.0 * sq, STAR_SHADOW, STAR_SHADOW_ALPHA);
    this.hide();
    this.next_button.pressed.connect(() => this._on_next(), this);
    this.replay_button.pressed.connect(() => this._on_replay(), this);
    this.replay_button.minimum_size_changed.connect(() => this._place_link(), this);
    for (let i = 0; i < this.stars.length; i++) this.sparkles.push(this._make_sparkle(this.stars[i].get_parent()));
    this._place_card_content();
  }

  // Места из раскладки (GameLayout.compute): заголовок, его размер и число строк, карточка.
  arrange(layout) {
    this.title_rect = rect_of(layout.win_title);
    this.title_size = layout.win_title_size;
    this.title_lines = layout.landscape ? 2 : 1;
    this.card_rect = rect_of(layout.win_card);
    if (!this.is_node_ready()) return;
    this._layout_title();
    // Перестановка посреди анимации — сразу в конечное состояние, без прыжков из старых мест.
    if (this._tween && this._tween.is_valid() && this._tween.is_running()) this._finish();
    else this._place_card();
  }

  // points_ — результат этого прохождения; gain — на сколько вырос общий счёт (при переигровке только прирост
  // к рекорду уровня); best — рекорд уровня.
  show_result(level, star_count_, points_, total, gain = -1, best = 0) {
    this.next_button.text = 'ДАЛЕЕ';
    this.star_count = star_count_;
    this.points = points_;
    this._title_text = fmt(tr('УРОВЕНЬ %d ПРОЙДЕН!'), level);
    this._set_star_textures();
    const first = gain < 0 || gain >= this.points;
    if (!first && gain > 0) {
      this.head_label.text = tr('НОВЫЙ РЕКОРД!');
      this.total_label.text = fmt(tr('Всего очков: %s (+%s)'), HudHeader.format_score(total), HudHeader.format_score(gain));
    } else {
      this.head_label.text = tr(WinPanel.head_for_stars(this.star_count));
      this.total_label.text = first ? fmt(tr('Всего очков: %s'), HudHeader.format_score(total))
        : fmt(tr('Рекорд уровня: %s'), HudHeader.format_score(best));
    }
    this._open();
  }

  // Окно победы ежедневной задачи: points_ — её очки (в общий счёт не идут), streak — серия после неё.
  show_daily(star_count_, points_, streak) {
    this.next_button.text = 'В МЕНЮ';
    this.star_count = star_count_;
    this.points = points_;
    this._title_text = tr('ЕЖЕДНЕВНАЯ ЗАДАЧА ПРОЙДЕНА!');
    this._set_star_textures();
    this.head_label.text = tr(WinPanel.head_for_stars(this.star_count));
    this.total_label.text = fmt(tr('Серия: %d'), streak);
    this._open();
  }

  _set_star_textures() {
    for (let i = 0; i < this.stars.length; i++) {
      this.stars[i].texture = i < this.star_count ? WinPanel.STAR_ON : WinPanel.STAR_OFF;
      this._shadows[i].refresh();
    }
  }

  _open() {
    this._set_buttons_enabled(false);
    this.show();
    this._layout_title();
    this._place_card();
    this._place_link();
    this._set_points_shown(0);
    this._play();
  }

  static head_for_stars(n) { return WIN_HEADS[clampi(n, 1, WIN_HEADS.length) - 1]; }

  // Число в строке очков: «+N» с разделителем разрядов; строка «звезда + число» по центру карточки.
  _set_points_shown(n) {
    this.points_shown = Math.trunc(n);
    this.score_label.text = '+' + HudHeader.format_score(this.points_shown);
    this._place_score_row();
  }

  _play() {
    if (this._tween && this._tween.is_valid()) this._tween.kill();
    const h = this.size.y;
    const card = this.card, cr = this.card_rect;
    set_alpha(this.title_label, 0.0);
    set_alpha(card, 1.0);
    card.scale = V(0.94);
    card.position = new Vector2(cr.position.x, h + 40.0);
    this.star_hits = [];
    this.jingled = false;
    for (let i = 0; i < this.stars.length; i++) {
      set_alpha(this.stars[i], 0.0);
      this.stars[i].scale = Vector2.ZERO;
      this.stars[i].rotation_degrees = STAR_TILT[i];
    }
    this.score_label.pivot_offset = this.score_label.size.mul(0.5);
    for (const n of [this.total_label, this.next_button, this.replay_button]) set_alpha(n, 0.0);
    const t = this._tween = this.create_tween().set_parallel(true);
    t.tween_property(this.title_label, 'modulate:a', 1.0, TEXT_FADE).set_delay(TITLE_AT);
    t.tween_property(card, 'position:y', cr.position.y, CARD_TIME).set_delay(CARD_AT).set_trans(TRANS_CUBIC).set_ease(EASE_OUT);
    t.tween_property(card, 'scale', V(CARD_OVERSHOOT), CARD_TIME * 0.7).set_delay(CARD_AT).set_trans(TRANS_SINE).set_ease(EASE_OUT);
    t.tween_property(card, 'scale', Vector2.ONE, CARD_TIME * 0.45).set_delay(CARD_AT + CARD_TIME * 0.7)
      .set_trans(TRANS_SINE).set_ease(EASE_IN_OUT);
    for (let i = 0; i < this.stars.length; i++) this._play_star(i, STARS_AT + STAR_STEP * i);
    // tween_method от int к int в Godot передаёт целые — округляем вниз, как Variant int.
    t.tween_method((v) => this._set_points_shown(Math.trunc(v)), 0, this.points, SCORE_TIME).set_delay(SCORE_AT)
      .set_trans(TRANS_QUAD).set_ease(EASE_OUT);
    t.tween_property(this.score_label, 'scale', V(1.15), 0.08).set_delay(SCORE_AT + SCORE_TIME);
    t.tween_property(this.score_label, 'scale', Vector2.ONE, 0.18).set_delay(SCORE_AT + SCORE_TIME + 0.08)
      .set_trans(TRANS_BACK).set_ease(EASE_OUT);
    t.tween_property(this.total_label, 'modulate:a', 1.0, TEXT_FADE).set_delay(TOTAL_AT);
    t.tween_property(this.next_button, 'modulate:a', 1.0, BUTTONS_FADE).set_delay(BUTTONS_AT);
    t.tween_property(this.replay_button, 'modulate:a', 1.0, BUTTONS_FADE).set_delay(BUTTONS_AT);
    t.tween_callback(() => this._set_buttons_enabled(true)).set_delay(BUTTONS_DELAY);
    t.tween_callback(() => this._play_jingle()).set_delay(JINGLE_AT);
  }

  _play_jingle() {
    if (this.jingled) return;
    this.jingled = true;
    Audio.play(Audio.JINGLE, 0.0);
  }

  // Звезда index в момент at: заработанная — «штамп» (с масштаба star_slam и поворотом star_slam_spin — до
  // ×star_slam_squash за star_slam_time, EASE_IN; удар — _on_star_hit; дожим до 1 за star_settle_time), карточка
  // вздрагивает на star_punch; незаработанная или «Меньше движения» — тихо проявляется.
  _play_star(index, at) {
    const st = this.stars[index], t = this._tween;
    const earned = index < this.star_count;
    if (!earned || GameState.reduce_motion) {
      st.scale = V(STAR_QUIET_FROM);
      t.tween_property(st, 'modulate:a', 1.0, STAR_QUIET_TIME).set_delay(at);
      t.tween_property(st, 'scale', Vector2.ONE, STAR_QUIET_TIME).set_delay(at).set_trans(TRANS_SINE).set_ease(EASE_OUT);
      if (earned) t.tween_callback(() => this._on_star_hit(index)).set_delay(at);
      return;
    }
    const c = Juice.shared_config();
    const slam = Math.max(c.star_slam_time, 0.01);
    const spin = c.star_slam_spin * (index % 2 === 0 ? -1.0 : 1.0);
    st.scale = V(c.star_slam);
    st.rotation_degrees = STAR_TILT[index] + spin;
    t.tween_property(st, 'modulate:a', 1.0, slam * 0.5).set_delay(at);
    t.tween_property(st, 'scale', V(c.star_slam_squash), slam).set_delay(at).set_trans(TRANS_QUAD).set_ease(EASE_IN);
    t.tween_property(st, 'rotation_degrees', STAR_TILT[index], slam).set_delay(at).set_trans(TRANS_QUAD).set_ease(EASE_OUT);
    t.tween_callback(() => this._on_star_hit(index)).set_delay(at + slam);
    t.tween_property(st, 'scale', Vector2.ONE, Math.max(c.star_settle_time, 0.01)).set_delay(at + slam)
      .set_trans(TRANS_BACK).set_ease(EASE_OUT);
    if (c.star_punch > 0.0) {
      const y = this.card_rect.position.y;
      t.tween_property(this.card, 'position:y', y, PUNCH_TIME).set_delay(at + slam)
        .from(y + c.star_punch).set_trans(TRANS_BACK).set_ease(EASE_OUT);
    }
  }

  // Сразу конечное состояние анимации (смена раскладки посреди показа).
  _finish() {
    if (this._tween && this._tween.is_valid()) this._tween.kill();
    set_alpha(this.title_label, 1.0);
    this._place_card();
    this.card.scale = Vector2.ONE;
    for (let i = 0; i < this.stars.length; i++) {
      this.stars[i].scale = Vector2.ONE;
      set_alpha(this.stars[i], 1.0);
      this.stars[i].rotation_degrees = STAR_TILT[i];
    }
    this._set_points_shown(this.points);
    this.score_label.scale = Vector2.ONE;
    for (const n of [this.total_label, this.next_button, this.replay_button]) set_alpha(n, 1.0);
    this._set_buttons_enabled(true);
    this._play_jingle();
  }

  // Заголовок: текст переносится по словам не больше чем в title_lines строк; не влезает в ширину — размер
  // уменьшается (не мельче TITLE_MIN_SIZE).
  _layout_title() {
    const font = this.title_label.get_theme_font('font');
    let fs = this.title_size;
    let lines = [this._title_text];
    for (;;) {
      const room = this.title_rect.size.x - 2.0 * HudHeader.TITLE_OUTLINE * fs;
      lines = WinPanel.wrap_words(this._title_text, font, fs, room, this.title_lines);
      const fits = lines.every((ln) => font.get_string_size(ln, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x <= room);
      if (fits || fs <= TITLE_MIN_SIZE) break;
      fs -= 2;
    }
    this.title_label.text = lines.join('\n');
    HudHeader.style_label(this.title_label, fs, HudHeader.TITLE_OUTLINE, HudHeader.TITLE_SHADOW, HudHeader.TITLE_SHADOW_ALPHA);
    this.title_label.position = this.title_rect.position.clone();
    this.title_label.size = this.title_rect.size.clone();
  }

  // Слова text по строкам не шире room (жадно); строк не больше max_lines — остаток уходит в последнюю.
  static wrap_words(text, font, fs, room, max_lines) {
    const out = [];
    let cur = '';
    for (const word of text.split(' ').filter((w) => w !== '')) {
      const probe = cur === '' ? word : cur + ' ' + word;
      if (cur === '' || out.length >= max_lines - 1 || font.get_string_size(probe, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x <= room) {
        cur = probe;
      } else {
        out.push(cur);
        cur = word;
      }
    }
    out.push(cur);
    return out;
  }

  _place_card() {
    this.card.position = this.card_rect.position.clone();
    this.card.size = this.card_rect.size.clone();
    this.card.pivot_offset = this.card_rect.size.mul(0.5);
  }

  // Звёзды на кромке и подписи — по местам кадра внутри лица карточки (512×428).
  _place_card_content() {
    for (let i = 0; i < this.stars.length; i++) {
      const box = 1.75 * STAR_R[i] / STAR_FIT;
      const st = this.stars[i];
      st.size = new Vector2(box, box);
      st.position = STAR_CENTERS[i].sub(new Vector2(box * 0.5, box * STAR_CY));
      st.pivot_offset = new Vector2(box * 0.5, box * STAR_CY);
      st.rotation_degrees = STAR_TILT[i];
    }
    this._place_score_row();
    this._place_link();
  }

  // «Переиграть» шириной по содержимому (иконка + h_separation + текст) — по центру лица.
  _place_link() {
    const b = this.replay_button;
    const w = b.get_combined_minimum_size().x;
    b.size = new Vector2(w, b.size.y);
    b.position = new Vector2((this.card_rect.size.x - w) * 0.5, b.position.y);
  }

  // Строка «звезда + "+N"» по центру лица: квадрат звезды SCORE_STAR, зазор SCORE_GAP, число.
  _place_score_row() {
    const sl = this.score_label;
    const font = sl.get_theme_font('font');
    const fs = sl.get_theme_font_size('font_size');
    const tw = font.get_string_size(sl.text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x;
    const x0 = (this.card_rect.size.x - (SCORE_STAR + SCORE_GAP + tw)) * 0.5;
    const box = 1.75 * SCORE_STAR * 0.5 / STAR_FIT;
    this.score_star.size = new Vector2(box, box);
    const cy = SCORE_Y - SCORE_STAR * 0.04;
    this.score_star.position = new Vector2(x0 + SCORE_STAR * 0.5 - box * 0.5, cy - box * STAR_CY);
    sl.size = new Vector2(Math.ceil(tw), 0.0);
    sl.position = new Vector2(x0 + SCORE_STAR + SCORE_GAP, SCORE_Y - sl.size.y * 0.5);
    sl.pivot_offset = sl.size.mul(0.5);
  }

  _set_buttons_enabled(enabled) {
    this.next_button.disabled = !enabled;
    this.replay_button.disabled = !enabled;
  }

  // Enter — «Далее», как только кнопки проявились (Desktop.key_pressed: клавиша по месту).
  _unhandled_input(event) {
    if (!this.is_visible_in_tree() || this.next_button.disabled) return;
    if (Desktop.key_pressed(event, KEY_ENTER) || Desktop.key_pressed(event, KEY_KP_ENTER)) {
      this.get_viewport().set_input_as_handled();
      this._on_next();
    }
  }

  // Удар заработанной звезды index: нота (JuiceConfig.star_pitch — до, ми, соль) и искры вокруг неё.
  _on_star_hit(index) {
    this.star_hits.push(index);
    const c = Juice.shared_config();
    Audio.play_pitched(Audio.STAR, c.star_pitch(index));
    let k = Quality.particles(); // уровень качества (14.7)
    if (GameState.reduce_motion) k *= c.reduced_particles;
    const amount = gdRound(c.star_sparks * k);
    const p = this.sparkles[index];
    if (amount >= 2) {
      p.amount = amount;
      p.position = STAR_CENTERS[index].clone();
      p.restart();
      p.emitting = true;
    }
  }

  // Узел искр звезды: одна вспышка звёздочек во все стороны, над карточкой (последний ребёнок parent).
  _make_sparkle(parent) {
    const p = new CPUParticles2D();
    p.name = `Sparkle${this.sparkles.length + 1}`;
    p.one_shot = true;
    p.explosiveness = 1.0;
    p.emitting = false;
    p.amount = Math.max(Juice.shared_config().star_sparks, 2);
    p.lifetime = SPARKLE_LIFE;
    p.texture = Juice.STAR_TEXTURE;
    p.color = SPARKLE_COLOR.clone();
    p.emission_shape = CPUParticles2D.EMISSION_SHAPE_SPHERE;
    p.emission_sphere_radius = 24.0;
    p.direction = Vector2.UP.clone();
    p.spread = 180.0;
    p.gravity = new Vector2(0.0, 300.0);
    p.initial_velocity_min = SPARKLE_SPEED.x;
    p.initial_velocity_max = SPARKLE_SPEED.y;
    p.damping_min = 120.0;
    p.damping_max = 220.0;
    p.scale_amount_min = SPARKLE_SCALE.x;
    p.scale_amount_max = SPARKLE_SCALE.y;
    p.angle_min = -30.0;
    p.angle_max = 30.0;
    p.angular_velocity_min = -200.0;
    p.angular_velocity_max = 200.0;
    const ramp = new Gradient();
    ramp.set_color(0, new Color(1.0, 1.0, 1.0, 1.0));
    ramp.set_color(1, new Color(1.0, 1.0, 1.0, 0.0));
    ramp.add_point(0.6, new Color(1.0, 1.0, 1.0, 1.0));
    p.color_ramp = ramp;
    parent.add_child(p);
    return p;
  }

  _on_next() {
    Audio.play(Audio.CLICK);
    // Не прячемся: пока игра ждёт рекламу, окно закрывает поле от случайных нажатий. Игра сама скроет окно.
    this._set_buttons_enabled(false);
    this.next_pressed.emit();
  }

  _on_replay() {
    Audio.play(Audio.CLICK);
    this.hide();
    this.replay_pressed.emit();
  }
}

register_script('res://scenes/ui/win_panel.gd', WinPanel);
