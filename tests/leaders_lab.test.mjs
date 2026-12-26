// Экран лидеров (scenes/leaders/leaders.gd + leader_rows.gd) и «Лаборатория» (scenes/lab/lab.gd + lab_row.gd) в
// настоящих сценах. Ожидания — selftest: _test_leaders (модель LeaderboardData: разрыв, дубликат, имена, старый API,
// подгонка 14 строк; экран вне Яндекса, гость, игрок на 40-м, вкладки, подписи ru / en / tr, альбом) и
// _test_lab_screen (карточки, звёзды, фильтр, касания и курсор ряда, уровни вне ряда, правила в две строки на трёх
// языках, колонна в портрете и альбоме). Сверх selftest: рисование строк (медали, плашка своей строки, «…» у длинного
// имени, сообщение), сигналы YSDK (вход, новый результат), Esc / ←→ / Enter, переходы.
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB, CURSOR_ARROW, CURSOR_POINTING_HAND } from '../src/gd/control.js';
import { Vector2 } from '../src/gd/math.js';
import { InputEventKey, InputEventMouseButton, KEY_ENTER, KEY_ESCAPE, KEY_LEFT, MOUSE_BUTTON_LEFT } from '../src/gd/input.js';
import { TranslationServer, tr } from '../src/core/i18n.js';
import { GameState } from '../src/autoload/game_state.js';
import { Audio } from '../src/autoload/audio.js';
import { YSDK } from '../src/autoload/ysdk.js';
import { Transition } from '../src/autoload/transition.js';
import { LeaderboardData } from '../src/scripts/leaderboard_data.js';
import { LabLevels } from '../src/scripts/lab_levels.js';
import { CandyCard } from '../src/scripts/candy_card.js';
import { Tone } from '../src/scripts/pill_button.js';
import { LeaderRows } from '../src/scenes/leaders/leader_rows.js';
import { LeadersScreen } from '../src/scenes/leaders/leaders.js';
import { LabRow } from '../src/scenes/lab/lab_row.js';
import { LabScreen } from '../src/scenes/lab/lab.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } return !!c; };
const root = new Window(); SceneTree.root = root; root._inside = true;
ThemeDB.project = load('res://theme/main_theme.tres');
root.add_child(Transition);
GameState.init();
const tick = async (dt = 1 / 60) => { SceneTree.frame(dt); for (let i = 0; i < 4; i++) await null; };
const frames = async (n) => { for (let i = 0; i < n; i++) await tick(); };
const sounds = [];
Audio.play = (s) => { sounds.push(s); };
const scenes = [];
const orig_change = Transition.change_scene.bind(Transition);
Transition.change_scene = (p) => { scenes.push(p); };
const key = (k) => { const e = new InputEventKey(); e.keycode = k; e.pressed = true; return e; };
const mouse_at = (at, pressed) => {
  const e = new InputEventMouseButton(); e.button_index = MOUSE_BUTTON_LEFT; e.pressed = pressed;
  e.position = at.clone(); e.global_position = at.clone(); return e;
};
const shape_of = (rows) => rows.map((r) => (r.gap ? 0 : r.rank | 0));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const leaders_answer = (me_at) => {
  const ranks = new Set();
  for (let r = 1; r <= YSDK.LEADERBOARD_TOP; r++) ranks.add(r);
  if (me_at > 0) for (let r = Math.max(1, me_at - YSDK.LEADERBOARD_AROUND); r <= me_at + YSDK.LEADERBOARD_AROUND; r++) ranks.add(r);
  const entries = [...ranks].map((r) => ({ rank: r, score: 100000 - r * 10, name: `Игрок ${r}`, id: r === me_at ? 'me' : `p${r}` }));
  return { userRank: me_at, entries };
};

// ---------- _test_leaders: модель ----------
const answer = { userRank: 10, entries: [
  { rank: 1, score: 9000, name: 'Первый', id: 'a' },
  { rank: 2, score: 8000, name: '', id: 'b' },
  { rank: 2, score: 7999, name: 'дубликат', id: 'dup' },
  { rank: 3, score: 7000, name: 'Очень длинное имя игрока', id: 'c' },
  { rank: 10, score: 1000, name: 'Я', id: 'me' },
  { rank: 11, score: 900, name: 'Сосед 1', id: 'd' },
  { rank: 12, score: 800, name: 'Сосед 2', id: 'e' },
  { rank: 13, score: 700, name: 'Сосед 3', id: 'f' },
] };
const rows = LeaderboardData.rows(answer, 'me');
check(same(shape_of(rows), [1, 2, 3, 0, 10, 11, 12, 13]), `лидеры: строки/разрыв/дубликат — ${shape_of(rows)}`);
check(LeaderboardData.my_rank(rows) === 10 && rows[4].me, `лидеры: своё место ${LeaderboardData.my_rank(rows)}`);
check(rows[1].name === LeaderboardData.ANON_NAME && String(rows[2].name).endsWith('…')
  && [...String(rows[2].name)].length <= LeaderboardData.MAX_NAME, 'лидеры: пустое или длинное имя не обработано');
const old_api = { userRank: 1, entries: [{ rank: 0, score: 50, name: '', id: '' }, { rank: 1, score: 40, name: 'Второй', id: '' }] };
const old_rows = LeaderboardData.rows(old_api, '');
check(old_rows.length === 2 && old_rows[0].rank === 1 && !old_rows[0].me && old_rows[1].rank === 2 && old_rows[1].me,
  'лидеры: старые места с нуля не сдвинуты');
old_api.userRank = 0;
check(LeaderboardData.my_rank(LeaderboardData.rows(old_api, '')) === 0, 'лидеры: userRank 0 подсветил чужую строку');
check(LeaderboardData.my_rank(LeaderboardData.rows(answer, 'нет-такого')) === 10, 'лидеры: без совпадения id своя строка не взята по userRank');
for (const [me_at, want] of [[15, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0, 14, 15, 16]], [13, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]],
  [14, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]], [500, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0, 499, 500, 501]],
  [0, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]]]) {
  const fit = LeaderboardData.rows(leaders_answer(me_at), 'me');
  check(same(shape_of(fit), want) && fit.length <= LeaderboardData.MAX_ROWS && LeaderboardData.my_rank(fit) === me_at,
    `лидеры: игрок на ${me_at} — строки ${shape_of(fit)}`);
}
check(same(LeaderboardData.fit_ranks([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 14, 15, 16, 17, 18], 15, 6), [1, 2, 3, 14, 15]), 'лидеры: узкая карточка');
check(LeaderRows.height_for(LeaderRows.MAX_ROWS) <= 640.5, `лидеры: ${LeaderRows.MAX_ROWS} строк выше карточки`);
check(LeaderboardData.status_text({ error: LeaderboardData.ERROR_NO_SDK }, false, [], false).startsWith('Таблица лидеров')
  && LeaderboardData.status_text({ error: 'NETWORK' }, false, [], false).startsWith('Не удалось'), 'лидеры: состояния NO_SDK / сеть');
check(LeaderboardData.status_text({}, false, rows, false).startsWith('Войдите') && LeaderboardData.status_text({}, true, [], true).startsWith('Пройдите задачу')
  && LeaderboardData.status_text({}, true, rows, false) === '', 'лидеры: состояния входа / ежедневной / своё место');

// ---------- _test_leaders: экран ----------
const saved = { is_available: YSDK.is_available, sdk_pending: YSDK.sdk_pending, auth_known: YSDK.auth_known,
  is_authorized: YSDK.is_authorized, player_id: YSDK.player_id };
const requests = [];
const orig_request = YSDK.request_leaderboard;
GameState.reset_progress();
GameState.complete_level(1, 2, 321);
Object.assign(YSDK, { is_available: false, sdk_pending: false, auth_known: false, is_authorized: false, player_id: '' });
const screen = load('res://scenes/leaders/leaders.tscn').instantiate();
root.add_child(screen);
screen.size = new Vector2(720, 1280);
await frames(2);
check(screen instanceof LeadersScreen && screen.rows_view instanceof LeaderRows, 'корень leaders.tscn — LeadersScreen, Rows — LeaderRows');
check(screen.shown.length === 1 && screen.shown[0].me && screen.shown[0].rank === 0 && screen.shown[0].score === GameState.total_score
  && GameState.total_score > 0 && screen.rows_view.message === '', `лидеры вне Яндекса: локальная строка ${JSON.stringify(screen.shown)}`);
check(screen.status_label.text === tr('Таблица лидеров — в Яндекс Играх') && !screen.login_button.visible,
  `лидеры вне Яндекса: статус «${screen.status_label.text}», вход ${screen.login_button.visible}`);
{
  const cs = screen.rows_view._rebuild_cmds();
  const texts = cs.filter((c) => c.k === 'text').map((c) => c.s);
  check(cs.some((c) => c.k === 'sb' && c.sb.bg_color.is_equal_approx(screen.rows_view._me_box.bg_color)) && texts.includes('—'),
    `лидеры вне Яндекса: своя строка на плашке, место «—» (${texts})`);
}
YSDK.request_leaderboard = (b) => { requests.push(b); };
Object.assign(YSDK, { is_available: true, auth_known: true, is_authorized: false });
screen._on_leaderboard_loaded(YSDK.LEADERBOARD_NAME, answer);
check(screen.shown.length === 8 && LeaderboardData.my_rank(screen.shown) === 10
  && screen.status_label.text === tr('Войдите, чтобы попасть в таблицу') && screen.login_button.visible,
  `лидеры гость: строки ${screen.shown.length}, статус «${screen.status_label.text}»`);
{
  const cs = screen.rows_view._rebuild_cmds();
  const medals = cs.filter((c) => c.k === 'tex' && LeaderRows.MEDAL_TEX.includes(c.t));
  const names = cs.filter((c) => c.k === 'text').map((c) => c.s);
  const long = screen.rows_view.shown_name(screen.shown[2]);
  check(medals.length === 3 && names.includes('…') && names.includes(tr(LeaderboardData.ANON_NAME)),
    `лидеры гость: медали ${medals.length}, разрыв «…», «Игрок» — ${names}`);
  check(names.includes(long) && LeaderRows.FONT_BOLD.width(long, LeaderRows.FONT_SIZE) <= screen.rows_view.name_width(),
    `лидеры: имя «${long}» не влезает в ${screen.rows_view.name_width()}`);
  const narrow = screen.rows_view.shown_name({ name: 'Оченьоченьдлинноеимяигрокакотороеневлезает' });
  check(narrow.endsWith('…') && LeaderRows.FONT_BOLD.width(narrow, LeaderRows.FONT_SIZE) <= screen.rows_view.name_width(),
    `лидеры: длинное имя обрезано «${narrow}»`);
}
Object.assign(YSDK, { is_authorized: true, player_id: 'me' });
screen._on_leaderboard_loaded(YSDK.LEADERBOARD_NAME, leaders_answer(40));
check(screen.rows_view.rows.length === LeaderboardData.MAX_ROWS && screen.rows_view.rows.some((r) => r.me && r.rank === 40)
  && screen.status_label.text === '' && !screen.login_button.visible, `лидеры: игрок на 40-м — строк ${screen.rows_view.rows.length}`);
// Ответ другой таблицы не трогает вкладку; новый результат — перечитать; пустая таблица — сообщение.
screen._on_leaderboard_loaded(YSDK.DAILY_LEADERBOARD_NAME, answer);
check(screen.rows_view.rows.length === LeaderboardData.MAX_ROWS, 'лидеры: ответ таблицы серии не попал во вкладку очков');
requests.length = 0;
YSDK.leaderboard_changed.emit(YSDK.LEADERBOARD_NAME);
YSDK.leaderboard_changed.emit(YSDK.DAILY_LEADERBOARD_NAME);
check(same(requests, [YSDK.LEADERBOARD_NAME]) && screen.rows_view.rows.length > 0, `лидеры: новый результат — перечитать (${requests})`);
screen._on_leaderboard_loaded(YSDK.LEADERBOARD_NAME, { userRank: 0, entries: [] });
check(screen.rows_view.message === LeadersScreen.EMPTY, `лидеры: пустая таблица — «${screen.rows_view.message}»`);
requests.length = 0;
YSDK.auth_changed.emit(true);
check(same(requests, [YSDK.LEADERBOARD_NAME]) && screen.rows_view.message === LeadersScreen.LOADING && screen.status_label.text === '',
  'лидеры: вход — «Загрузка…» и запрос');
requests.length = 0;
YSDK.leaderboard_changed.emit(YSDK.LEADERBOARD_NAME);
check(requests.length === 0, 'лидеры: пока ждём ответа, новый результат не перечитывается');
YSDK.sdk_pending = true;
screen.reload();
YSDK.sdk_pending = false;
check(requests.length === 0, 'лидеры: пока SDK грузится — без запроса');
Object.assign(YSDK, { is_authorized: false, player_id: '' });
sounds.length = 0; requests.length = 0;
screen.select_tab(LeadersScreen.Tab.STREAK, false);
check(screen.tab === LeadersScreen.Tab.STREAK && screen.score_tab.tone === Tone.LIGHT && screen.streak_tab.tone === Tone.GREEN
  && same(requests, [YSDK.DAILY_LEADERBOARD_NAME]) && sounds.length === 0, 'лидеры: вкладка серии или её тоны не переключились');
screen._unhandled_input(key(KEY_LEFT));
check(screen.tab === LeadersScreen.Tab.SCORE && sounds.length === 1, 'лидеры: ← — вкладка очков со звуком');
// Вне Яндекса на вкладке серии — местная серия.
YSDK.request_leaderboard = orig_request;
YSDK.is_available = false;
screen.select_tab(LeadersScreen.Tab.STREAK, false);
await frames(2);
check(screen.shown.length === 1 && screen.shown[0].score === GameState.daily_current_streak(), 'лидеры вне Яндекса: серия — местная');
{
  const loc0 = TranslationServer.get_locale();
  for (const loc of ['en', 'tr']) {
    TranslationServer.set_locale(loc);
    await frames(1);
    check(screen.score_tab.caption.text === tr('ОЧКИ') && screen.streak_tab.caption.text === tr('СЕРИЯ')
      && screen.login_button.caption.text === tr('ВОЙТИ') && screen.status_label.text === tr('Таблица лидеров — в Яндекс Играх')
      && tr('ОЧКИ') !== 'ОЧКИ', `лидеры ${loc}: «${screen.score_tab.caption.text}», «${screen.streak_tab.caption.text}», «${screen.status_label.text}»`);
  }
  TranslationServer.set_locale(loc0);
}
screen.size = new Vector2(2276, 1280);
await frames(2);
check(screen.content.get_global_rect().get_center().distance_to(new Vector2(1138, 640)) < 1 && screen.home_button.position.x === 24,
  `лидеры в альбоме: колонна ${screen.content.get_global_rect()}, «домой» ${screen.home_button.position}`);
scenes.length = 0;
screen._unhandled_input(key(KEY_ESCAPE));
check(same(scenes, [LeadersScreen.MENU_SCENE]), `лидеры: Esc — меню (${scenes})`);
screen.queue_free();
await frames(1);
Object.assign(YSDK, saved);
GameState.reset_progress();

// ---------- _test_lab_screen ----------
LabLevels.done = {};
LabLevels.mark_done('holes', 2, 3);
LabLevels.mark_done('unknown', 10, 2);
const lab = load(LabLevels.SCENE).instantiate();
root.add_child(lab);
lab.size = new Vector2(720, 1280);
await frames(3);
const order = LabLevels.mechanics();
check(lab instanceof LabScreen && lab.title_label.text === LabLevels.NAME && lab.cards_box.get_child_count() === order.length
  && lab.rows.size === order.length, `«Лаборатория»: заголовок «${lab.title_label.text}», карточек ${lab.cards_box.get_child_count()}`);
const rules = [];
for (let k = 0; k < Math.min(order.length, lab.cards_box.get_child_count()); k++) {
  const m = order[k];
  const card = lab.cards_box.get_child(k);
  const title = card instanceof CandyCard ? card.get_node_or_null('Box/Title') : null;
  const rule = card instanceof CandyCard ? card.get_node_or_null('Box/Rule') : null;
  const row = lab.row_of(m);
  if (rule) rules.push(rule);
  check(title && rule && row && title.text === LabLevels.title(m).toUpperCase() && rule.text === LabLevels.rule(m)
    && row.count === LabLevels.count(m) && row.mechanic === m && row.get_parent() === card.get_node('Box'), `«Лаборатория»: карточка ${k + 1} не ${m}`);
}
const hr = lab.row_of('holes'), ur = lab.row_of('unknown');
const zeros = (a) => a.filter((x) => x === 0).length;
check(hr instanceof LabRow && hr.stars[1] === 3 && zeros(hr.stars) === 9 && ur.stars[9] === 2 && zeros(lab.row_of('tints').stars) === 10,
  `«Лаборатория»: звёзды holes ${hr.stars}, unknown ${ur.stars}`);
check(hr.texture_filter === 4, 'ряд «Лаборатории»: фильтр картинок без mipmaps');
{
  let hit_ok = true;
  for (let i = 1; i <= hr.count; i++) hit_ok = hit_ok && hr.index_at(hr.node_pos(i)) === i;
  check(hit_ok && hr.index_at(new Vector2(-1, 10)) === 0 && hr.index_at(new Vector2(hr.size.x + 1, 10)) === 0
    && hr.index_at(new Vector2(10, hr.size.y + 1)) === 0, 'ряд «Лаборатории»: кружок под точкой не тот');
  const cs = hr._rebuild_cmds();
  const greens = cs.filter((c) => c.k === 'tex' && c.t === LabRow.DONE_TEX).length;
  const violets = cs.filter((c) => c.k === 'tex' && c.t === LabRow.OPEN_TEX).length;
  const stars = cs.filter((c) => c.k === 'tex' && (c.t === LabRow.DONE_TEX || c.t === LabRow.OPEN_TEX) === false).length;
  check(greens === 1 && violets === 9 && stars === 3, `ряд «Лаборатории»: зелёных ${greens}, фиолетовых ${violets}, звёзд ${stars}`);
}
hr.level_pressed.disconnect_ctx(lab);
const got = [];
hr.level_pressed.connect((i) => got.push(i));
hr._gui_input(mouse_at(hr.node_pos(3), true)); hr._gui_input(mouse_at(hr.node_pos(3), false));
hr._gui_input(mouse_at(hr.node_pos(4), true)); hr._gui_input(mouse_at(hr.node_pos(5), false));
hr.set_hovered(7);
const hand = hr.mouse_default_cursor_shape;
hr.set_hovered(0);
check(same(got, [3]) && hand === CURSOR_POINTING_HAND && hr.mouse_default_cursor_shape === CURSOR_ARROW, `ряд «Лаборатории»: касания ${got}`);
LabLevels.requested_mechanic = '';
scenes.length = 0;
lab.open_level('holes', 11);
lab.open_level('nope', 1);
check(LabLevels.requested_mechanic === '' && scenes.length === 0, `«Лаборатория»: уровень вне ряда открылся («${LabLevels.requested_mechanic}»)`);
// Касание ряда через сигнал лаборатории и Enter — первый непройденный.
ur.level_pressed.emit(4);
check(LabLevels.requested_mechanic === 'unknown' && LabLevels.requested_index === 4 && same(scenes, [LabScreen.GAME_SCENE]), '«Лаборатория»: касание уровня 4 unknown');
scenes.length = 0;
const f = LabLevels.first_open();
lab._unhandled_input(key(KEY_ENTER));
check(f && LabLevels.requested_mechanic === f.mechanic && LabLevels.requested_index === f.index && scenes.length === 1,
  `«Лаборатория»: Enter — ${f && f.mechanic} ${f && f.index}`);
scenes.length = 0;
lab._unhandled_input(key(KEY_ESCAPE));
check(same(scenes, [LabScreen.MENU_SCENE]), '«Лаборатория»: Esc — меню');
LabLevels.requested_mechanic = ''; LabLevels.requested_index = 0;
{
  const loc0 = TranslationServer.get_locale();
  for (const loc of ['ru', 'en', 'tr']) {
    TranslationServer.set_locale(loc);
    await frames(2);
    const long = rules.filter((r) => r.get_line_count() > 2 || r.size.y > LabScreen.RULE_H + 0.5).map((r) => `«${r.text}» — ${r.get_line_count()}`);
    const last = lab.cards_box.get_child(lab.cards_box.get_child_count() - 1);
    const cards_end = last.position.y + last.size.y + lab.cards_box.position.y + CandyCard.LIP;
    check(long.length === 0 && cards_end <= lab.note_label.position.y + 0.5 && lab.note_label.get_line_count() === 2
      && (loc === 'ru' || rules.some((r) => tr(r.text) !== r.text)),
      `«Лаборатория» ${loc}: правила ${long}, карточки до ${cards_end}, пояснение с ${lab.note_label.position.y} (${lab.note_label.get_line_count()})`);
  }
  TranslationServer.set_locale(loc0);
}
for (const sz of [new Vector2(720, 1280), new Vector2(2276, 1280)]) {
  lab.size = sz;
  await frames(2);
  const cc = lab.content.position.add(lab.content.size.mul(0.5));
  const hc = lab.home_button.position.add(lab.home_button.size.mul(0.5));
  check(cc.distance_to(sz.mul(0.5)) < 1 && lab.content.size.x === 720 && lab.content.size.y === 1280 && hc.distance_to(new Vector2(72, 84)) < 1,
    `«Лаборатория» ${sz.x}x${sz.y}: колонна ${lab.content.position}, «Домой» в ${hc}`);
}
lab.queue_free();
await frames(1);
LabLevels.done = {};

Transition.change_scene = orig_change;
console.log(`leaders_lab: ok ${ok}, bad ${bad}`);
if (bad) process.exit(1);
