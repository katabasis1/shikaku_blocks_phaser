// WinPanel (scenes/ui/win_panel.gd) из настоящей сцены игры и ChapterCard (scenes/game/chapter_card.gd; game.gd
// ещё не перенесён — места берём у GameLayout, карточку главы ставим сами). Ожидания — selftest: _test_win_flow /
// _check_win_layout (места карточки и заголовка, «Переиграть» по центру, очки, шапка), _check_win_run (штамп
// заработанных звёзд, удары по порядку, искры, нота, толчок карточки; «Меньше движения» — тихо), арифметика
// таймингов (4445), _test_chapter_card (wanted, место над полем, уход, тексты ru / en / tr без ужатия).
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB, Control, HORIZONTAL_ALIGNMENT_LEFT, MOUSE_FILTER_IGNORE } from '../src/gd/control.js';
import { InputEventKey, KEY_ENTER } from '../src/gd/input.js';
import { Vector2, Rect2 } from '../src/gd/math.js';
import { Color } from '../src/core/color.js';
import { TranslationServer, tr, fmt } from '../src/core/i18n.js';
import { GameState } from '../src/autoload/game_state.js';
import { Audio } from '../src/autoload/audio.js';
import { GameLayout } from '../src/scripts/game_layout.js';
import { Chapters } from '../src/scripts/chapters.js';
import { LevelPack } from '../src/scripts/level_pack.js';
import { Juice } from '../src/scenes/game/juice.js';
import { HudHeader } from '../src/scenes/game/hud_header.js';
import { WinPanel } from '../src/scenes/ui/win_panel.js';
import { ChapterCard } from '../src/scenes/game/chapter_card.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } return !!c; };
const near = (a, b, e = 1e-3) => Math.abs(a - b) <= e;
const root = new Window(); SceneTree.root = root; root._inside = true;
ThemeDB.project = load('res://theme/main_theme.tres');
GameState.init();
GameState.reduce_motion = false;
const DT = 1 / 60;
const tick = (dt = DT) => SceneTree.frame(dt);
const R = (o) => new Rect2(o.x, o.y, o.w, o.h);
const req = (a, b) => a.position.is_equal_approx(b.position) && a.size.is_equal_approx(b.size);
GameState.sfx_on = false; // в Node звуков нет — Audio.play всё равно запоминает ноту (last_pitch)

const game = load('res://scenes/game/game.tscn').instantiate();
root.add_child(game);
tick();
const wp = game.get_node('WinPanel');
check(wp instanceof WinPanel && !wp.visible && wp.stars.length === 3 && wp.sparkles.length === 3, 'окно победы: скрипт, 3 звезды, 3 узла искр, скрыто');
const cfg = Juice.shared_config();
const stars_end = WinPanel.STARS_AT + WinPanel.STAR_STEP * 2.0 + cfg.star_slam_time + cfg.star_settle_time;
check(cfg.star_slam_time < WinPanel.STAR_STEP && WinPanel.PUNCH_TIME <= WinPanel.STAR_STEP && stars_end <= WinPanel.BUTTONS_DELAY,
  `тайминги звёзд: slam ${cfg.star_slam_time}, конец ${stars_end}`);
check(WinPanel.head_for_stars(0) === WinPanel.WIN_HEADS[0] && WinPanel.head_for_stars(3) === WinPanel.WIN_HEADS[2]
  && WinPanel.head_for_stars(9) === WinPanel.WIN_HEADS[2], 'head_for_stars не по звёздам 1…3');
check(wp.replay_button.theme_type_variation === 'CardLink' && wp.replay_button.icon && String(wp.replay_button.icon.resource_path).endsWith('restart.png'),
  '«Переиграть» не ссылка CardLink с restart.png');

// Один показ: n звёзд; собираем масштаб звёзд, искры, толчок карточки.
const run = (n, rm, L) => {
  GameState.reduce_motion = rm;
  wp.arrange(L);
  wp.show_result(7, n, 1234, 56789);
  const mx = [0, 0, 0], mn = [9, 9, 9], sparkled = [false, false, false];
  let punch = 0, first_enabled = -1, jingle_at = -1;
  Audio._last_pitch = {};
  const steps = Math.ceil((WinPanel.BUTTONS_DELAY + 0.4) / DT);
  for (let s = 0; s < steps; s++) {
    tick();
    for (let i = 0; i < 3; i++) {
      if (wp.stars[i].modulate.a > 0.01) { mx[i] = Math.max(mx[i], wp.stars[i].scale.x); mn[i] = Math.min(mn[i], wp.stars[i].scale.x); }
      sparkled[i] = sparkled[i] || wp.sparkles[i].emitting;
    }
    if (wp.star_hits.length) punch = Math.max(punch, wp.card.position.y - wp.card_rect.position.y);
    if (first_enabled < 0 && !wp.next_button.disabled) first_enabled = (s + 1) * DT;
    if (jingle_at < 0 && wp.jingled) jingle_at = (s + 1) * DT;
  }
  return { mx, mn, sparkled, punch, first_enabled, jingle_at };
};
const P = GameLayout.compute(new Vector2(720, 1280), false);
for (const rm of [false, true]) {
  for (const n of [1, 3]) {
    const tag = `${n}★${rm ? ', меньше движения' : ''}`;
    const r = run(n, rm, P);
    check(wp.star_hits.length === n && wp.star_hits.every((v, i) => v === i), `${tag}: удары ${wp.star_hits}`);
    let stars_ok = true;
    for (let i = 0; i < 3; i++) {
      if (i < n && !rm) stars_ok = stars_ok && r.mx[i] >= cfg.star_slam * 0.95 && r.mn[i] <= 0.97 && r.sparkled[i];
      else stars_ok = stars_ok && r.mx[i] <= 1.001 && r.mn[i] >= WinPanel.STAR_QUIET_FROM - 0.01 && r.sparkled[i] === (i < n);
    }
    check(stars_ok, `${tag}: звёзды — масштаб ${r.mn.map((v) => v.toFixed(2))}…${r.mx.map((v) => v.toFixed(2))}, искры ${r.sparkled}`);
    check(rm ? r.punch <= 0.5 : r.punch >= cfg.star_punch * 0.5, `${tag}: толчок карточки ${r.punch.toFixed(1)}`);
    check(near(Audio.last_pitch(Audio.STAR), cfg.star_pitch(n - 1)), `${tag}: нота последней звезды ${Audio.last_pitch(Audio.STAR)}`);
    check(Math.abs(r.first_enabled - WinPanel.BUTTONS_DELAY) <= 2 * DT && Math.abs(r.jingle_at - WinPanel.JINGLE_AT) <= 2 * DT,
      `${tag}: кнопки через ${r.first_enabled.toFixed(2)}, джингл через ${r.jingle_at.toFixed(2)}`);
    for (let i = 0; i < 3; i++) {
      check(near(wp.stars[i].scale.x, 1.0) && wp.stars[i].modulate.a > 0.99 && near(wp.stars[i].rotation_degrees, WinPanel.STAR_TILT[i])
        && wp.stars[i].texture === (i < n ? WinPanel.STAR_ON : WinPanel.STAR_OFF), `${tag}: звезда ${i + 1} не в покое или не та`);
    }
    check(wp.score_label.text === '+' + HudHeader.format_score(1234) && wp.points_shown === 1234, `${tag}: очки «${wp.score_label.text}»`);
    check(wp.head_label.text === tr(WinPanel.head_for_stars(n)) && wp.total_label.text === fmt(tr('Всего очков: %s'), HudHeader.format_score(56789)),
      `${tag}: шапка «${wp.head_label.text}», всего «${wp.total_label.text}»`);
  }
}
GameState.reduce_motion = false;

// Места: карточка и заголовок — в win_card / win_title; «Переиграть» — по центру лица.
const layout_ok = (L, tag) => {
  const card = new Rect2(wp.card.position, wp.card.size);
  check(req(card, R(L.win_card)) && near(wp.card.scale.x, 1.0), `${tag}: карточка ${card}, ждали ${JSON.stringify(L.win_card)}`);
  const title = new Rect2(wp.title_label.position, wp.title_label.size);
  check(req(title, R(L.win_title)) && wp.title_label.modulate.a > 0.99, `${tag}: заголовок ${title}`);
  check((wp.title_label.text.match(/\n/g) || []).length < (L.landscape ? 2 : 1), `${tag}: заголовок «${wp.title_label.text}» — лишние строки`);
  const rb = wp.replay_button;
  check(Math.abs(rb.position.x + rb.size.x * 0.5 - wp.card.size.x * 0.5) < 1.0 && rb.position.x >= 0.0, `${tag}: «Переиграть» не по центру`);
  const font = wp.title_label.get_theme_font('font'), fs = wp.title_label.get_theme_font_size('font_size');
  check(wp.title_label.text.split('\n').every((ln) => font.get_string_size(ln, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
    <= L.win_title.w - 2 * HudHeader.TITLE_OUTLINE * fs + 0.5), `${tag}: заголовок шире места`);
};
layout_ok(P, 'портрет');
const A = GameLayout.compute(new Vector2(2276, 1280), true);
// Смена раскладки посреди анимации — сразу конечное состояние.
wp.arrange(P);
wp.show_result(12, 2, 500, 9000, 200, 700);
for (let i = 0; i < 20; i++) tick();
wp.arrange(A);
check(!wp.next_button.disabled && wp.points_shown === 500 && wp.jingled, 'смена раскладки посреди показа — не конечное состояние');
layout_ok(A, 'альбом');
check(wp.head_label.text === tr('НОВЫЙ РЕКОРД!') && wp.total_label.text === fmt(tr('Всего очков: %s (+%s)'), HudHeader.format_score(9000), HudHeader.format_score(200)),
  `переигровка с приростом: «${wp.head_label.text}» / «${wp.total_label.text}»`);
wp.arrange(P);
layout_ok(P, 'снова портрет');
wp.show_result(12, 2, 500, 9000, 0, 700);
check(wp.total_label.text === fmt(tr('Рекорд уровня: %s'), HudHeader.format_score(700)), `переигровка без прироста: «${wp.total_label.text}»`);
// Длинный заголовок на трёх языках влезает; ежедневная задача.
for (const lang of ['ru', 'en', 'tr', 'es', 'pt', 'fr', 'de', 'it']) {
  TranslationServer.set_locale(lang);
  for (const L of [P, A]) {
    wp.arrange(L);
    wp.show_daily(3, 100, 14);
    wp._finish();
    layout_ok(L, `ежедневная (${lang}, ${L.landscape ? 'альбом' : 'портрет'})`);
  }
  check(wp.total_label.text === fmt(tr('Серия: %d'), 14) && wp.next_button.text === 'В МЕНЮ', `ежедневная (${lang}): «${wp.total_label.text}»`);
}
TranslationServer.set_locale('ru');
// Нажатия: до BUTTONS_DELAY — нет; «Далее» (и Enter) — окно остаётся с выключенными кнопками; «Переиграть» — прячет.
let nexts = 0, replays = 0;
wp.next_pressed.connect(() => nexts++);
wp.replay_pressed.connect(() => replays++);
wp.arrange(P);
wp.show_result(3, 3, 10, 10);
const enter = new InputEventKey(); enter.pressed = true; enter.keycode = KEY_ENTER; enter.physical_keycode = KEY_ENTER;
wp._unhandled_input(enter);
check(nexts === 0 && wp.next_button.disabled, 'Enter до BUTTONS_DELAY сработал');
for (let i = 0; i < Math.ceil((WinPanel.BUTTONS_DELAY + 0.1) / DT); i++) tick();
wp._unhandled_input(enter);
check(nexts === 1 && wp.visible && wp.next_button.disabled && wp.replay_button.disabled, `Enter — «Далее» (${nexts}), окно осталось без кнопок`);
wp._finish();
wp.replay_button.pressed.emit();
check(replays === 1 && !wp.visible, '«Переиграть» не спрятал окно');

// --- ChapterCard -------------------------------------------------------------------------------------------
const cases = [[61, 61, true, 0, true], [61, 61, true, 61, false], [61, 62, true, 0, false], [60, 60, true, 0, false],
  [1, 1, true, 0, false], [61, 61, false, 0, false], [501, 501, true, 0, true], [551, 551, true, 501, true]];
const wrong = cases.filter((c) => ChapterCard.wanted(c[0], c[1], c[2], c[3]) !== c[4]);
check(wrong.length === 0, `wanted ошибается на ${JSON.stringify(wrong)}`);
const card = new ChapterCard();
game.add_child(card);
const board_r = R(P.board);
card.place(P.board);
card.show_chapter(61);
const w = card.card_width(), h = card.card_height();
const face_c = card.position.add(new Vector2(w, h + ChapterCard.DEPTH).mul(0.5));
check(card.is_shown() && card.level === 61 && card.head === fmt(tr(ChapterCard.HEAD), 2) && card.title === tr(Chapters.name_of(61))
  && card.idea !== '' && card.idea === tr(Chapters.idea_of(61)), `карточка: «${card.head} · ${card.title} · ${card.idea}»`);
check(card.mouse_filter === MOUSE_FILTER_IGNORE && face_c.distance_to(board_r.get_center()) < 1.0
  && w <= board_r.size.x - 2 * ChapterCard.SIDE + 0.5 && h + ChapterCard.DEPTH <= board_r.size.y, `карточка: лицо ${w}×${h}, центр ${face_c}`);
check(card.modulate.a === 0.0 && near(card.scale.x, ChapterCard.POP_FROM), 'карточка начинается прозрачной с толчка');
for (let i = 0; i < Math.ceil((ChapterCard.IN_DELAY + ChapterCard.POP_TIME + 0.05) / DT); i++) tick();
check(near(card.modulate.a, 1.0) && near(card.scale.x, 1.0), `карточка проявилась: ${card.modulate.a} ${card.scale}`);
card.queue_redraw(); tick();
const y0 = card.position.y;
card.dismiss();
check(!card.is_shown() && card.visible, 'dismiss не начал уход');
for (let i = 0; i < Math.ceil(ChapterCard.FADE_OUT * 0.5 / DT); i++) tick();
check(card.position.y < y0 - 2, `уход вверх: ${card.position.y} при ${y0}`);
for (let i = 0; i < Math.ceil((ChapterCard.FADE_OUT * 0.5 + 0.15) / DT); i++) tick();
check(!card.visible && near(card.modulate.a, 1.0) && near(card.position.y, y0), 'после ухода видна, прозрачность или место не вернулись');
// Сама уходит: глава 9 без идеи — за total_time.
card.show_chapter(401);
const total = card.total_time();
for (let i = 0; i < Math.ceil(total * 0.5 / DT); i++) tick();
const mid = card.is_shown();
for (let i = 0; i < Math.ceil((total * 0.5 + 0.2) / DT); i++) tick();
check(card.idea === '' && mid && !card.visible && near(total, ChapterCard.IN_DELAY + ChapterCard.POP_TIME + ChapterCard.HOLD + ChapterCard.FADE_OUT),
  `без идеи: посередине ${mid}, через ${total} видна ${card.visible}`);
// «Меньше движения» — без толчка и подъёма.
GameState.reduce_motion = true;
card.show_chapter(61);
check(near(card.scale.x, 1.0), '«Меньше движения»: толчок');
card.dismiss();
for (let i = 0; i < 6; i++) tick();
check(near(card.position.y, y0), '«Меньше движения»: подъём');
card.clear();
GameState.reduce_motion = false;
// Смена языка на видимой карточке.
card.show_chapter(61);
TranslationServer.set_locale('en');
check(card.title === tr(Chapters.name_of(61)) && card.head === fmt(tr(ChapterCard.HEAD), 2) && card.title !== Chapters.name_of(61), `смена языка: «${card.head} · ${card.title}»`);
TranslationServer.set_locale('ru');
card.clear();
check(!card.visible, 'clear не спрятал');
// Тексты всех глав (и первой главы повтора) на ru / en / tr — без ужатия.
const shrunk = [];
for (const loc of ['ru', 'en', 'tr', 'es', 'pt', 'fr', 'de', 'it']) {
  TranslationServer.set_locale(loc);
  for (const lv of [...Chapters.FIRST, LevelPack.count() + 1]) {
    const rows = [[fmt(tr(ChapterCard.HEAD), Chapters.number_of(lv)), ChapterCard.HEAD_FONT], [tr(Chapters.name_of(lv)), ChapterCard.NAME_FONT]];
    if (Chapters.idea_of(lv) !== '') rows.push([tr(Chapters.idea_of(lv)), ChapterCard.IDEA_FONT]);
    for (const [text, fs] of rows) if (card.font_size_for(text, fs) !== fs) shrunk.push(`${loc} «${text}»`);
  }
}
TranslationServer.set_locale('ru');
check(shrunk.length === 0, `ужимаются ${shrunk}`);
// Рисование: тень, губа, лицо — свои стили; текст с обводкой.
card.show_chapter(61); card.queue_redraw(); tick();
check(card._shade_box !== card._lip_box && card._lip_box !== card._box && card._box.border_width_top === 3
  && card._lip_box.bg_color.is_equal_approx(card.color.darkened(ChapterCard.MAP_LIP_DARK)), 'стили карточки');

console.log(`win_panel: ok ${ok}, bad ${bad}`);
process.exit(bad ? 1 : 0);
