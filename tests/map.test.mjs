// Карта уровней (scenes/map/level_map.gd + map_path.gd) в настоящей сцене level_map.tscn. Ожидания — selftest:
// _test_level_map (волна, касание кружков, состояния, картинки, фокус при входе, видимые уровни, закрытые
// вздрагивают, мышь, курсор, «Меньше движения», альбом, новый игрок) и часть _test_chapters про карту (высоты rise /
// level_below с зазором CHAPTER_GAP, плашка главы 2 между кружками, текст плашки на ru / en / tr, тема фона посреди
// экрана). Сверх selftest: рисование (видимое окно, отдельные стили у тени / губы / лица плашки), пропущенный уровень
// (21.3), протаскивание мышью, Esc / Enter, переходы, перевод счёта.
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB, CURSOR_ARROW, CURSOR_POINTING_HAND, HORIZONTAL_ALIGNMENT_LEFT } from '../src/gd/control.js';
import { Vector2 } from '../src/gd/math.js';
import { InputEventKey, InputEventMouseButton, InputEventMouseMotion, KEY_ENTER, KEY_ESCAPE, MOUSE_BUTTON_LEFT,
  MOUSE_BUTTON_MASK_LEFT } from '../src/gd/input.js';
import { TranslationServer } from '../src/core/i18n.js';
import { GameState } from '../src/autoload/game_state.js';
import { Audio } from '../src/autoload/audio.js';
import { Transition } from '../src/autoload/transition.js';
import { Chapters } from '../src/scripts/chapters.js';
import { LevelPack } from '../src/scripts/level_pack.js';
import { HudHeader } from '../src/scenes/game/hud_header.js';
import { Background } from '../src/scenes/ui/background.js';
import { MapPath } from '../src/scenes/map/map_path.js';
import { LevelMap } from '../src/scenes/map/level_map.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } return !!c; };
const approx = (a, b, e = 1e-4) => Math.abs(a - b) <= e;
const root = new Window(); SceneTree.root = root; root._inside = true;
ThemeDB.project = load('res://theme/main_theme.tres');
root.add_child(Transition);
GameState.init();
const tick = async (dt = 1 / 60) => { SceneTree.frame(dt); for (let i = 0; i < 4; i++) await null; };
const frames = async (n) => { for (let i = 0; i < n; i++) await tick(); };
const run = async (sec) => { for (let t = 0; t < sec - 1e-9; t += 1 / 60) await tick(); };
const sounds = [];
Audio.play = (s) => { sounds.push(s); };
const scenes = [];
const orig_change = Transition.change_scene.bind(Transition);
Transition.change_scene = (p) => { scenes.push(p); };
const mouse_at = (at, pressed, shift = Vector2.ZERO) => {
  const e = new InputEventMouseButton(); e.button_index = MOUSE_BUTTON_LEFT; e.pressed = pressed;
  e.position = at.clone(); e.global_position = at.add(shift); return e;
};
const drag_at = (at, shift, rel = Vector2.ZERO) => {
  const e = new InputEventMouseMotion(); e.button_mask = MOUSE_BUTTON_MASK_LEFT;
  e.position = at.clone(); e.global_position = at.add(shift); e.relative = rel.clone(); return e;
};
const key = (k) => { const e = new InputEventKey(); e.keycode = k; e.pressed = true; return e; };
const new_map = async (size = new Vector2(720, 1280)) => {
  const m = load('res://scenes/map/level_map.tscn').instantiate();
  root.add_child(m);
  m.size = size;
  await frames(3);
  return m;
};
const cmds = (ci) => ci._rebuild_cmds();

// ---------- _test_level_map ----------
GameState.reset_progress();
for (let i = 1; i < 12; i++) GameState.complete_level(i, 1 + i % 3, 100);
let map = await new_map();
check(map instanceof LevelMap && GameState.level === 12, `корень level_map.tscn — LevelMap (уровень ${GameState.level})`);
let path = map.path;
check(path instanceof MapPath && path.current === 12 && path.count === 12 + MapPath.AHEAD
  && approx(path.size.y, MapPath.total_height(path.count)), `карта: текущий ${path.current}, кружков ${path.count}, высота ${path.size.y}`);
check(map.score_label.text === HudHeader.format_score(GameState.total_score), `карта: счёт «${map.score_label.text}»`);
{
  let wave_ok = true;
  for (let n = 1; n <= path.count; n++) {
    const at = path.node_pos(n);
    wave_ok = wave_ok && path.level_at(at) === n && Math.abs(at.x - path.size.x * 0.5) <= MapPath.AMP + 0.5;
    if (n > 1) wave_ok = wave_ok && approx(path.node_pos(n - 1).y - at.y, MapPath.STEP);
  }
  check(wave_ok, 'карта: кружки на волне снизу вверх и находятся касанием');
}
check(path.level_at(path.node_pos(1).add(new Vector2(MapPath.NODE_D, 0))) === 0 && path.level_at(new Vector2(-50, -50)) === 0,
  'карта: касание мимо кружков не попадает в уровень');
const S = MapPath.State;
// 22.4 (сессия 59): корона у каждого 10-го уровня — золотая у пройденного 10-го, бледная у закрытого 20-го; у
// остальных нет. Корона над кружком и не выше середины пути до кружка выше.
{
  const seen = [];
  const orig = path._draw_crown;
  path._draw_crown = function (c, d, locked) { seen.push([this === path ? 'ok' : 'x', locked]); return orig.call(this, c, d, locked); };
  const crowned = (n) => { seen.length = 0; path._draw_node(n); return seen.slice(); };
  const c10 = crowned(10), c20 = crowned(20), c11 = crowned(11), c12 = crowned(12);
  check(path.state_of(10) === S.PASSED && path.state_of(20) === S.LOCKED && c10.length === 1 && c10[0][1] === false
    && c20.length === 1 && c20[0][1] === true && c11.length === 0 && c12.length === 0,
    `карта: короны 10 ${JSON.stringify(c10)}, 20 ${JSON.stringify(c20)}, 11 ${c11.length}, 12 ${c12.length}`);
  path._draw_crown = orig;
  const before = cmds(path).length;
  check(before > 0, 'карта: рисование с коронами без ошибок');
  // Сессия 60: корона — картинка. Над кружком, низ выше цифры, верх ниже звёзд кружка выше (звёзды висят под ним,
  // STEP выше) с запасом 3 px; у кружка под курсором (HOVER_SCALE, ненадолго) — без запаса.
  const at = path.node_pos(10), stars_above = -MapPath.STEP + MapPath.NODE_D * 0.5 + MapPath.STAR_DROP * MapPath.STAR_SIZE + MapPath.STAR_SIZE;
  for (const d of [MapPath.NODE_D, MapPath.NODE_D * MapPath.HOVER_SCALE]) {
    const r = MapPath.crown_rect(at, d), top = r.position.y - at.y, bottom = r.position.y + r.size.y - at.y;
    check(Math.abs(r.position.x + r.size.x * 0.5 - at.x) < 0.01 && bottom < -d * 0.19 && bottom > -d * 0.5 && top > stars_above + (d === MapPath.NODE_D ? 3.0 : 0.0)
      && approx(r.size.y / r.size.x, 128 / 166),
      `карта: корона ${d.toFixed(0)} над кружком 10 (низ ${bottom.toFixed(1)}, верх ${top.toFixed(1)}, звёзды выше до ${stars_above.toFixed(1)})`);
  }
  check(MapPath.CROWN_TEX && MapPath.CROWN_LOCKED_TEX && MapPath.CROWN_TEX !== MapPath.CROWN_LOCKED_TEX, 'карта: картинки короны в атласе');
  let only_tens = true;
  for (let n = 1; n <= 1000; n++) only_tens = only_tens && Chapters.has_crown(n) === (n % 10 === 0);
  check(only_tens && !Chapters.has_crown(0) && Chapters.CROWN_EVERY === 10, 'главы: корона ровно у 10, 20, 30, …');
}
check(path.state_of(11) === S.PASSED && path.state_of(12) === S.CURRENT && path.state_of(13) === S.LOCKED
  && path.diameter(12) === MapPath.CURRENT_D && path.diameter(11) === MapPath.NODE_D, 'карта: состояния 11 / 12 / 13');
{
  let hue_ok = true;
  for (let n = 1; n < 12; n++) {
    const dh = Math.abs(path.node_color(n).h - MapPath.CURRENT_COLOR.h);
    hue_ok = hue_ok && Math.min(dh, 1 - dh) > 0.1;
  }
  check(hue_ok, 'карта: пройденные не зелёные');
}
const PT = MapPath.PASSED_TEX;
check(PT.length === MapPath.PASSED_AREAS.length && path.node_texture(12) === MapPath.CURRENT_TEX
  && path.node_texture(13) === MapPath.LOCKED_TEX && path.node_texture(1) === PT[0] && path.node_texture(8) === PT[0]
  && path.node_texture(11) === PT[3] && path.texture_filter === 4 && PT.every((t) => t && t.get_size().x > 0),
  'карта: картинки кружков по состояниям, фильтр с mipmaps');
check((path.stars.get(5) | 0) === GameState.get_stars(5) && GameState.get_stars(5) > 0, 'карта: звёзды уровня 5 из прогресса');
// Вход: текущий на FOCUS_AT высоты окна; видимые уровни.
{
  const on_screen = path.node_pos(12).y - map.scroll.scroll_vertical;
  check(Math.abs(on_screen - map.scroll.size.y * LevelMap.FOCUS_AT) <= 1.0 && map.scroll.scroll_vertical > 0,
    `карта: текущий на высоте ${on_screen} окна ${map.scroll.size.y}`);
  check(approx(-path.position.y, map.scroll.scroll_vertical), `карта: ScrollContainer сдвинул карту (${path.position.y})`);
  const band = path.view_band();
  const vr = path.visible_range(band.x, band.y);
  check(vr.x <= 12 && vr.y >= 12 && vr.y - vr.x <= Math.trunc((band.y - band.x) / MapPath.STEP) + 5,
    `карта: видимые уровни ${vr.x}…${vr.y} при полосе ${band}`);
  // Рисуется только видимое: числа кружков — из видимого окна, есть дорога, звёзды, замки.
  const cs = cmds(path);
  const nums = cs.filter((c) => c.k === 'text' && !c.only_outline && /^\d+$/.test(c.s)).map((c) => +c.s);
  const lines = cs.filter((c) => c.k === 'line' && c.w === MapPath.ROAD_W);
  check(nums.length === Math.min(vr.y, 12) - vr.x + 1 && nums.every((n) => n >= vr.x && n <= vr.y) && nums.includes(12),
    `карта: числа видимых кружков ${nums} (видимые ${vr.x}…${vr.y})`);
  check(lines.length === 2 && lines[0].c === MapPath.ROAD_DONE && lines[1].c === MapPath.ROAD_AHEAD, `карта: дорога — пройденная и впереди (${lines.length})`);
  check(cs.some((c) => c.k === 'tex' && c.t === MapPath.LOCK_TEX) && cs.some((c) => c.k === 'tex' && c.t === MapPath.STAR_ON),
    'карта: замки и звёзды нарисованы');
}
// Касания: открытый — level_pressed, закрытый — level_locked и дрожь.
{
  const got = [];
  path.level_pressed.disconnect_ctx(map);
  path.level_pressed.connect((n) => got.push(n));
  path.level_locked.connect((n) => got.push(-n));
  sounds.length = 0;
  path.tap(5); path.tap(12); path.tap(13); path.tap(path.count + 1);
  check(got.join() === '5,12,-13', `карта: касания 5, 12, 13 и за краем — ${got}`);
  check(path._shake_level === 13 && sounds.join() === Audio.MISS, `карта: закрытый вздрогнул и «мимо» (${sounds})`);
  scenes.length = 0;
  map.open_level(13);
  check(GameState.requested_level === 0 && scenes.length === 0, 'карта: закрытый уровень не открылся');
  // Мышь: щелчок — касание, перетаскивание — нет; увели и вернули — тоже нет.
  got.length = 0;
  const at7 = path.node_pos(7), drag = new Vector2(0, MapPath.TAP_SLOP + 10);
  path._gui_input(mouse_at(at7, true)); path._gui_input(mouse_at(at7.add(new Vector2(0, 6)), false));
  path._gui_input(mouse_at(at7, true)); path._gui_input(mouse_at(at7.add(drag), false));
  path._gui_input(mouse_at(at7, true)); path._gui_input(drag_at(at7, drag)); path._gui_input(mouse_at(at7, false, drag));
  path._gui_input(mouse_at(at7, true)); path._gui_input(drag_at(at7, drag)); path._gui_input(drag_at(at7, Vector2.ZERO));
  path._gui_input(mouse_at(at7, false));
  check(got.join() === '7', `карта: щелчок, перетаскивание, прокрутка с кружка, туда-обратно — ${got}`);
  // Протаскивание мышью двигает прокрутку (без сенсорного экрана).
  const sv0 = map.scroll.scroll_vertical;
  path._gui_input(drag_at(at7, Vector2.ZERO, new Vector2(0, 40)));
  check(map.scroll.scroll_vertical === sv0 - 40, `карта: мышь тянет карту (${sv0} -> ${map.scroll.scroll_vertical})`);
  map.scroll.scroll_vertical = sv0;
}
path.set_hovered(5);
const hand = path.mouse_default_cursor_shape === CURSOR_POINTING_HAND;
path.set_hovered(13);
check(hand && path.mouse_default_cursor_shape === CURSOR_ARROW, 'карта: курсор над открытым — «рука», над закрытым — стрелка');
path.set_hovered(0);
// Пульс кольца текущего идёт, дрожь кончается.
await run(MapPath.SHAKE_TIME + 0.1);
check(path.pulse > 0 && path._shake === 0, `карта: пульс ${path.pulse.toFixed(2)}, дрожь ${path._shake}`);
GameState.reduce_motion = true;
await frames(2);
path.tap(14);
await frames(2);
check(path.pulse === 0 && path._shake === 0, `карта «меньше движения»: пульс ${path.pulse}, дрожь ${path._shake}`);
GameState.reduce_motion = false;
// Альбом 16:9: дорога по центру, «домой» в углу, счёт по центру ряда.
map.size = new Vector2(2276, 1280);
await frames(2);
{
  const mid = path.size.x * 0.5;
  check(approx(path.size.x, 2276) && Math.abs(path.node_pos(12).x - mid) <= MapPath.AMP + 0.5
    && Math.abs(path.node_pos(13).x - mid) <= MapPath.AMP + 0.5, `карта в альбоме: ширина ${path.size.x}`);
  const hc = map.home_button.position.add(map.home_button.size.mul(0.5));
  const row_l = map.star.position.x - HudHeader.STAR_X * LevelMap.SCORE_SIZE;
  const row_r = map.score_label.position.x + map.score_label.size.x;
  check(hc.distance_to(new Vector2(72, 84)) < 1 && Math.abs((row_l + row_r) * 0.5 - 1138) < 2,
    `карта в альбоме: «домой» в ${hc}, счёт ${row_l}…${row_r}`);
}
// Клавиши и кнопка «домой»; перевод — счёт заново.
map.size = new Vector2(720, 1280);
await frames(2);
scenes.length = 0; sounds.length = 0;
map._unhandled_input(key(KEY_ENTER));
check(scenes.join() === LevelMap.GAME_SCENE && GameState.requested_level === 12, `Enter — текущий уровень (${scenes}, ${GameState.requested_level})`);
GameState.requested_level = 0; scenes.length = 0;
map._unhandled_input(key(KEY_ESCAPE));
map.home_button.pressed.emit();
check(scenes.join() === [LevelMap.MENU_SCENE, LevelMap.MENU_SCENE].join() && sounds.length === 3, `Esc и «домой» — меню (${scenes})`);
scenes.length = 0;
map.open_level(3);
check(scenes.join() === LevelMap.GAME_SCENE && GameState.requested_level === 3, 'пройденный уровень — переигровка');
GameState.requested_level = 0; scenes.length = 0;
{
  const loc0 = TranslationServer.get_locale();
  GameState.total_score = 12345;
  TranslationServer.set_locale(loc0 === 'en' ? 'ru' : 'en');
  check(map.score_label.text === HudHeader.format_score(12345), `перевод: счёт «${map.score_label.text}»`);
  TranslationServer.set_locale(loc0);
}
map.queue_free();
await frames(1);
// Новый игрок: уровень 1 у низа, но на экране.
GameState.reset_progress();
map = await new_map();
{
  const y1 = map.path.node_pos(1).y - map.scroll.scroll_vertical;
  check(map.path.current === 1 && map.path.count === 1 + MapPath.AHEAD && y1 > MapPath.CURRENT_D
    && y1 < map.scroll.size.y - MapPath.CURRENT_D * 0.5, `карта нового игрока: уровень 1 на высоте ${y1} окна ${map.scroll.size.y}`);
}
map.queue_free();
await frames(1);
// Пропущенный за рекламу (21.3): белая непрозрачная картинка, обводка SKIPPED_COLOR, пустые звёзды.
GameState.reset_progress();
for (let i = 1; i < 6; i++) GameState.complete_level(i, 3, 100);
GameState.skip_level ? GameState.skip_level(6) : GameState.level_skipped.set(6, true);
if (GameState.level < 7) GameState.level = 7;
map = await new_map();
path = map.path;
check(path.is_skipped(6) && !path.is_skipped(5) && path.node_texture(6) === MapPath.LOCKED_TEX
  && path.node_color(6).is_equal_approx(MapPath.SKIPPED_COLOR) && path.state_of(6) === S.PASSED,
  `пропущенный 6: ${path.is_skipped(6)} ${GameState.level}`);
{
  const cs = cmds(path);
  const i6 = cs.findIndex((c) => c.k === 'text' && c.s === '6' && c.only_outline);
  check(i6 >= 0 && cs[i6].c.is_equal_approx(MapPath.SKIPPED_COLOR.darkened(0.45)), 'пропущенный 6: обводка числа лавандовая');
  const after = cs.slice(i6).filter((c) => c.k === 'tex').slice(0, 3);
  check(after.length === 3 && after.every((c) => c.t === MapPath.STAR_OFF), 'пропущенный 6: три пустые звезды');
}
map.queue_free();
await frames(1);

// ---------- _test_chapters (карта) ----------
{
  const total = LevelPack.count();
  const loop_from = Math.min(Math.max(LevelPack.DATA ? LevelPack.DATA.LOOP_FROM : 1, 1), total);
  const last = total + 3 * (total - loop_from + 1);
  let rise_bad = MapPath.rise(1) === 0 ? 0 : 1;
  for (let lv = 2; lv <= last; lv++) {
    const r0 = MapPath.rise(lv - 1), r1 = MapPath.rise(lv);
    const step = MapPath.STEP + (Chapters.is_start(lv) ? MapPath.CHAPTER_GAP : 0);
    const half = MapPath.rise(lv - 0.5);
    if (!approx(r1 - r0, step) || !approx(half, (r0 + r1) * 0.5) || MapPath.level_below(r1, last) !== lv
      || MapPath.level_below(r1 - 0.5, last) !== lv - 1) rise_bad++;
  }
  check(rise_bad === 0 && approx(MapPath.rise(61), 60 * MapPath.STEP + MapPath.CHAPTER_GAP),
    `карта глав: rise / level_below не сходятся на ${rise_bad} из ${last}, rise(61) = ${MapPath.rise(61)}`);
}
GameState.reset_progress();
for (let i = 1; i < 58; i++) GameState.complete_level(i, 1 + i % 3, 100);
map = await new_map();
path = map.path;
{
  let hit_ok = path.current === 58 && path.count === 58 + MapPath.AHEAD;
  for (let n = 1; n <= path.count; n++) hit_ok = hit_ok && path.level_at(path.node_pos(n)) === n;
  check(hit_ok, `карта глав: текущий ${path.current}, кружки находятся касанием через зазор`);
  const p60 = path.node_pos(60), p61 = path.node_pos(61), bp = path.banner_pos(61);
  check(approx(p60.y - p61.y, MapPath.STEP + MapPath.CHAPTER_GAP) && approx(bp.y, (p60.y + p61.y) * 0.5)
    && approx(bp.x, path.size.x * 0.5) && path.level_at(bp) === 0, `карта глав: плашка главы 2 в ${bp}`);
  const b_top = bp.y - MapPath.BANNER_H * 0.5 - MapPath.BANNER_DEPTH * 0.5;
  const b_bottom = bp.y + MapPath.BANNER_H * 0.5 + MapPath.BANNER_DEPTH * 0.5 + MapPath.BANNER_SHADOW;
  const stars_bottom = p61.y + MapPath.NODE_D * 0.5 + MapPath.STAR_DROP * MapPath.STAR_SIZE + MapPath.STAR_SIZE;
  const node_top = p60.y - MapPath.CURRENT_D * 0.5 - MapPath.PULSE_GROW * 0.5;
  check(b_top > stars_bottom && b_bottom < node_top, `карта глав: плашка ${b_top}…${b_bottom} задевает 61 (${stars_bottom}) или 60 (${node_top})`);
  const b1 = path.banner_pos(1);
  check(b1.y - MapPath.BANNER_H * 0.5 > path.node_pos(1).y + MapPath.CURRENT_D * 0.5
    && b1.y + MapPath.BANNER_H * 0.5 + MapPath.BANNER_DEPTH + MapPath.BANNER_SHADOW <= path.map_height(), `карта глав: плашка главы 1 в ${b1}`);
  const r = path.visible_range(p61.y - 10, p60.y + 10);
  check(r.x <= 60 && r.y >= 61, `карта глав: видимые уровни ${r.x}…${r.y} у плашки главы 2`);
  // Текст плашки на ru / en / tr влезает.
  const loc0 = TranslationServer.get_locale();
  const total = LevelPack.count();
  const heads = [...Chapters.FIRST, total + 1, total + 1 + Chapters.LOOP_SPAN * 5];
  let wide = '', wide_w = 0, fit_ok = true;
  for (const loc of ['ru', 'en', 'tr', 'es', 'pt', 'fr', 'de', 'it']) {
    TranslationServer.set_locale(loc);
    for (const lv of heads) {
      const text = path.banner_text(lv);
      const tw = MapPath.FONT.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, MapPath.BANNER_FONT).x;
      fit_ok = fit_ok && text.includes(String(Chapters.number_of(lv))) && !text.includes('%');
      if (tw > wide_w) { wide_w = tw; wide = text; }
    }
  }
  TranslationServer.set_locale(loc0);
  check(fit_ok && wide_w + 2 * MapPath.BANNER_PAD <= path.size.x - 40, `карта глав: плашка «${wide}» ${wide_w} не влезает`);
  // Плашку главы 2 видно: у тени, губы и лица — свои стили и цвета (draw_style_box хранит стиль по ссылке).
  map.scroll.scroll_vertical = Math.max(0, Math.round(bp.y - map.scroll.size.y * 0.5));
  await frames(1);
  const sbs = cmds(path).filter((c) => c.k === 'sb');
  const top2 = Chapters.theme_of(61).top;
  const rgb = (a, b) => approx(a.r, b.r) && approx(a.g, b.g) && approx(a.b, b.b);
  check(sbs.length >= 3 && new Set(sbs.map((c) => c.sb)).size === sbs.length
    && sbs.some((c) => rgb(c.sb.bg_color, top2) && c.sb.border_width_top === MapPath.BANNER_RIM_W)
    && sbs.some((c) => rgb(c.sb.bg_color, top2.darkened(MapPath.LIP_DARK)) && c.sb.border_width_top === 0),
    `карта глав: плашка главы 2 — ${sbs.length} стилей`);
  check(sbs.some((c) => c.sb.bg_color.a < 1 && approx(c.sb.bg_color.a, MapPath.BANNER_LOCKED_ALPHA)),
    'карта глав: плашка закрытой главы 2 полупрозрачная');
}
// Тема фона — глава посреди экрана.
map.scroll.scroll_vertical = path.scroll_for(58, map.scroll.size.y, 0.5);
await run(Background.THEME_FADE + 0.1);
check(map.background.get_chapter_theme().top.is_equal_approx(Chapters.theme_of(58).top), 'карта глав: у уровня 58 фон темы главы 1');
map.scroll.scroll_vertical = 0;
await frames(2);
{
  const band = path.view_band();
  const near = path.level_near((band.x + band.y) * 0.5);
  check(near >= 61 && map.background.get_chapter_theme().top.is_equal_approx(Chapters.theme_of(61).top),
    `карта глав: у верха посреди экрана уровень ${near}, фон не темы главы 2`);
  await run(Background.THEME_FADE + 0.1);
  const top = map.background.theme_colors().top;
  check(top && top.is_equal_approx(Chapters.theme_of(61).top), `карта глав: после перехода верх фона ${top}`);
}
map.queue_free();
await frames(1);
GameState.reset_progress();

Transition.change_scene = orig_change;
console.log(`map: ok ${ok}, bad ${bad}`);
if (bad) process.exit(1);
