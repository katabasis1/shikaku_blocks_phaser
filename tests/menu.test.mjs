// Menu (scenes/menu/menu.gd) в настоящей сцене menu.tscn. Ожидания — selftest: _test_menu (колонна, подписи,
// живая серия, раскладки, языки), «МАГАЗИН» (21.7, только порт: кнопка, колонна, окно), шестерёнка + сброс (_test_settings, часть меню), _test_streak_freeze_menu
// («заморозка» серии: предложение, окно, реклама, полночь, отказ, языки), _test_first_launch (первый запуск).
// Логотип подробно проверяет menu_logo.test.mjs; здесь — только поле 4×3 и место.
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB, HORIZONTAL_ALIGNMENT_LEFT } from '../src/gd/control.js';
import { Vector2, Rect2 } from '../src/gd/math.js';
import { InputEventKey, KEY_ENTER } from '../src/gd/input.js';
import { TranslationServer, tr, fmt } from '../src/core/i18n.js';
import { OS } from '../src/core/env.js';
import { GameState } from '../src/autoload/game_state.js';
import { Audio } from '../src/autoload/audio.js';
import { YSDK } from '../src/autoload/ysdk.js';
import { Analytics } from '../src/autoload/analytics.js';
import { Transition } from '../src/autoload/transition.js';
import { DailyChallenge } from '../src/scripts/daily_challenge.js';
import { LabLevels } from '../src/scripts/lab_levels.js';
import { Tutorial } from '../src/scripts/tutorial.js';
import { PillButton, Tone } from '../src/scripts/pill_button.js';
import { Block } from '../src/scenes/game/block.js';
import { HudHeader } from '../src/scenes/game/hud_header.js';
import { MenuLogo } from '../src/scenes/menu/menu_logo.js';
import { Menu } from '../src/scenes/menu/menu.js';
import { SettingsPanel } from '../src/scenes/ui/settings_panel.js';
import { StreakPanel } from '../src/scenes/ui/streak_panel.js';
import { HeartsPanel } from '../src/scenes/ui/hearts_panel.js';
import { ShopPanel } from '../src/scenes/ui/shop_panel.js';
import { Shop } from '../src/autoload/shop.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } return !!c; };
const root = new Window(); SceneTree.root = root; root._inside = true;
ThemeDB.project = load('res://theme/main_theme.tres');
root.add_child(Transition);
GameState.init();
const tick = async (dt = 1 / 60) => { SceneTree.frame(dt); for (let i = 0; i < 4; i++) await null; };
const frames = async (n) => { for (let i = 0; i < n; i++) await tick(); };
const run = async (sec) => { for (let t = 0; t < sec - 1e-9; t += 1 / 60) await tick(); };
const sounds = [];
Audio.play = (s) => { sounds.push(s); };
// Переходы шторкой — журнал вместо смены сцены (игра/карта/лидеры ещё не перенесены).
const scenes = [];
const orig_change = Transition.change_scene.bind(Transition);
Transition.change_scene = (p) => { scenes.push(p); };
const orig_now = Transition.change_scene_now.bind(Transition);
Transition.change_scene_now = (p) => { scenes.push('now:' + p); };
const goal_values = (goal, key) => Analytics.journal.filter((e) => e.goal === goal && e.params[goal] && key in e.params[goal])
  .map((e) => e.params[goal][key]);
const pill_fits = (b, text, tag) => {
  const font = b.get_theme_font('font'), fs0 = b.get_theme_font_size('font_size'), light = b.tone === Tone.LIGHT;
  const box = b.size.x > 0 && b.size.y > 0 ? b.size : b.custom_minimum_size;
  const fs = PillButton.caption_size(font, text, fs0, light, box);
  const w = font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x + PillButton.outline_for(fs, light);
  check(w <= box.x - 2 * PillButton.FIT_PAD_K * box.y && fs >= Math.ceil(fs0 * PillButton.MIN_FONT_K), `${tag}: «${text}» ${w.toFixed(0)} px в ${box} при ${fs}`);
};
// Подделка моста Яндекса: любой вызов — в журнал other.
const fake_bridge = () => {
  const other = [];
  return new Proxy({ other, poll: () => '[]' }, {
    get(t, k) { if (k in t) return t[k]; if (typeof k !== 'string') return undefined; return (...a) => { other.push(k); }; },
  });
};
const new_menu = async () => {
  const m = load('res://scenes/menu/menu.tscn').instantiate();
  root.add_child(m);
  m.size = new Vector2(720, 1280);
  await frames(2);
  return m;
};

// ---------- _test_menu ----------
GameState.reset_progress();
GameState.complete_level(1, 3, 300);
let menu = await new_menu();
check(menu instanceof Menu, 'корень menu.tscn — Menu');
check(!menu.launching && menu.ui_nodes().every((c) => c.visible) && scenes.length === 0, 'меню не первой сценой — обычное');
const logo = menu.logo;
{
  const grid = new Map(); const areas = [];
  for (const b of logo.blocks()) {
    areas.push(b.area);
    const at = logo.home(b).div(Block.CELL).round();
    for (let y = 0; y < b.cells.y; y++) for (let x = 0; x < b.cells.x; x++) grid.set(`${at.x + x},${at.y + y}`, (grid.get(`${at.x + x},${at.y + y}`) || 0) + 1);
  }
  areas.sort((a, b) => a - b);
  check(areas.join() === '2,3,3,4' && grid.size === 12 && [...grid.values()].every((v) => v === 1), `логотип: поле 4×3 ${areas}`);
  check(logo.size.equals(new Vector2(MenuLogo.GRID.x * MenuLogo.CELL, MenuLogo.GRID.y * MenuLogo.CELL))
    && Math.abs(logo.position.x + logo.size.x * 0.5 - menu.content.size.x * 0.5) < 0.5, `логотип ${logo.position} ${logo.size}`);
}
// Только графика: никаких надписей, кроме счёта.
const texts = [];
for (const l of menu.find_children('*', 'Label', true, false)) {
  const inside = [menu.play_button, menu.daily_button, menu.levels_button, menu.lab_button, menu.shop_button, menu.shop_panel,
    menu.settings_panel, menu.streak_panel, menu.album_panel, logo]
    .some((c) => c && c.is_ancestor_of(l));
  if (l !== menu.score_label && !inside) texts.push(`${l.name} «${l.text}»`);
}
check(texts.length === 0, `лишние надписи ${texts}`);
const lab_b = menu.lab_button;
check((lab_b !== null) === OS.is_debug_build() && (lab_b === null || (lab_b.text === LabLevels.NAME && lab_b.get_parent() === menu.content
  && lab_b.tone === Tone.LIGHT && lab_b.get_theme_font_size('font_size') === Menu.LAB_FONT && lab_b.position.equals(Menu.LAB_RECT.position)
  && lab_b.size.equals(Menu.LAB_RECT.size) && !lab_b.auto_translate)), `«ЛАБОРАТОРИЯ»: ${lab_b && lab_b.text} ${lab_b && lab_b.position}`);
const pb = menu.play_button, db = menu.daily_button, lb = menu.levels_button;
const fh = pb.size.y * (1.0 - PillButton.DEPTH_K);
const c1 = pb.caption.position.y + pb.caption.size.y * 0.5, c2 = pb.sub_caption.position.y + pb.sub_caption.size.y * 0.5;
check(pb.subtitle === fmt(tr('УРОВЕНЬ %d'), GameState.level) && GameState.level === 2 && pb.sub_caption.visible
  && pb.sub_caption.text === pb.subtitle && pb.caption.text === tr('ИГРАТЬ'), `«ИГРАТЬ»: «${pb.caption.text}» / «${pb.sub_caption.text}»`);
check(db.caption.text === tr('ЗАДАЧА ДНЯ') && db.subtitle === fmt(tr('СЕРИЯ %d'), GameState.daily_current_streak())
  && db.sub_caption.visible && db.sub_caption.text === db.subtitle, `«ЗАДАЧА ДНЯ»: «${db.caption.text}» / «${db.sub_caption.text}»`);
// 22.4 (сессия 59): вторая строка «УРОВНЕЙ» — прогресс главы текущего уровня.
check(lb.caption.text === tr('УРОВНИ') && lb.subtitle === Menu.chapter_subtitle(GameState.level)
  && lb.subtitle === fmt(tr('ГЛАВА %d · %d/%d'), 1, GameState.level - 1, 60) && lb.sub_caption.visible
  && lb.sub_caption.text === lb.subtitle
  && db.tone === Tone.LIGHT && lb.tone === Tone.LIGHT && pb.tone === Tone.GREEN, `«УРОВНИ»: тоны ${pb.tone}/${db.tone}/${lb.tone}`);
check(Math.abs(c1 - PillButton.TWO_LINE_Y.x * fh) < 1.0 && Math.abs(c2 - PillButton.TWO_LINE_Y.y * fh) < 1.0, `«ИГРАТЬ»: центры строк ${c1} ${c2}`);
check(menu.score_label.text === HudHeader.format_score(GameState.total_score) && GameState.total_score === 300, `счёт «${menu.score_label.text}»`);
check(menu.anim.current_animation === 'idle', 'анимация idle (дыхание «ИГРАТЬ»)');
// Живая серия: вчера — идёт, сегодня — «· ГОТОВО», позавчера — 0.
{
  const saved = [GameState.daily_last_date, GameState.daily_streak];
  const today = DailyChallenge.current_date_key();
  GameState.daily_streak = 3;
  const subs = [];
  for (const k of [1, 0, 2]) { GameState.daily_last_date = DailyChallenge.add_days(today, -k); subs.push(menu.daily_subtitle()); }
  check(subs.join('|') === [fmt(tr('СЕРИЯ %d'), 3), fmt(tr('СЕРИЯ %d · ГОТОВО'), 3), fmt(tr('СЕРИЯ %d'), 0)].join('|')
    && GameState.daily_streak === 3, `«ЗАДАЧА ДНЯ»: вчера / сегодня / позавчера — ${subs}`);
  [GameState.daily_last_date, GameState.daily_streak] = saved;
  menu._refresh();
}
// Кнопки: звук и переход; Enter — «Играть».
sounds.length = 0; scenes.length = 0;
pb.pressed.emit(); db.pressed.emit(); lb.pressed.emit(); menu.leaders_button.pressed.emit();
if (lab_b) lab_b.pressed.emit();
check(scenes.join() === [Menu.GAME_SCENE, Menu.GAME_SCENE, Menu.MAP_SCENE, Menu.LEADERS_SCENE].concat(lab_b ? [LabLevels.SCENE] : []).join()
  && sounds.length === scenes.length && GameState.daily_requested, `переходы кнопок: ${scenes}`);
GameState.daily_requested = false;
scenes.length = 0;
const key = (k) => { const e = new InputEventKey(); e.keycode = k; e.pressed = true; return e; };
menu._unhandled_input(key(KEY_ENTER));
check(scenes.join() === Menu.GAME_SCENE, `Enter — «Играть»: ${scenes}`);
// Шестерёнка открывает настройки; пока окно открыто, кнопки меню не действуют; сброс обновляет меню сразу.
scenes.length = 0;
const level_before = pb.subtitle;
menu.settings_button.pressed.emit();
const mp = menu.settings_panel;
check(mp.visible && mp.mode === SettingsPanel.Mode.SETTINGS, 'шестерёнка не открыла настройки');
pb.pressed.emit(); db.pressed.emit();
check(scenes.length === 0, `при открытых настройках кнопки меню сработали: ${scenes}`);
mp.reset_button.pressed.emit();
mp.confirm_reset_button.pressed.emit();
check(level_before !== pb.subtitle && pb.subtitle === fmt(tr('УРОВЕНЬ %d'), 1) && menu.score_label.text === '0',
  `сброс: «${level_before}» -> «${pb.subtitle}», счёт ${menu.score_label.text}`);
mp.close();
GameState.complete_level(1, 3, 300); // будто облако принесло прогресс: complete_level сам progress_changed не шлёт
GameState.progress_changed.emit();
check(pb.subtitle === fmt(tr('УРОВЕНЬ %d'), 2) && menu.score_label.text === HudHeader.format_score(300), 'progress_changed обновляет меню');
// Раскладки: портрет, высокий портрет, альбом 16:9.
for (const sz of [new Vector2(720, 1280), new Vector2(720, 1600), new Vector2(2276, 1280)]) {
  menu.size = sz;
  await frames(2);
  const tag = `меню ${sz.x}x${sz.y}`;
  const gear = menu.settings_button;
  const gc = gear.position.add(gear.size.mul(0.5));
  check(gc.distance_to(new Vector2(sz.x - 72.0, 84.0)) < 1.0, `${tag}: шестерёнка в ${gc}`);
  const lr = logo.get_global_rect();
  check(Math.abs(lr.get_center().x - sz.x * 0.5) < 1.0, `${tag}: логотип ${lr.position} ${lr.size} не по центру`);
  const cc = menu.content.position.add(menu.content.size.mul(0.5));
  check(cc.distance_to(sz.mul(0.5)) < 1.0 && menu.content.size.equals(new Vector2(720, 1280)), `${tag}: колонна ${menu.content.position}`);
  const col = [logo, pb, db, lb];
  let col_ok = true;
  for (let i = 0; i < col.length; i++) {
    const r = new Rect2(col[i].position, col[i].size);
    col_ok = col_ok && Math.abs(r.get_center().x - 360.0) < 0.5 && r.end.y <= 1280.0 - 100.0;
    if (i > 0) col_ok = col_ok && r.position.y >= col[i - 1].position.y + col[i - 1].size.y + 16.0;
  }
  check(col_ok, `${tag}: колонна наложилась: ${col.map((c) => `${c.position}+${c.size}`)}`);
  const ss = Menu.SCORE_SIZE;
  const row_l = menu.star.position.x - HudHeader.STAR_X * ss;
  const row_r = menu.score_label.position.x + menu.score_label.size.x;
  const row_y = menu.score_row.position.y + menu.score_label.position.y + menu.score_label.size.y * 0.5;
  check(Math.abs((row_l + row_r) * 0.5 - sz.x * 0.5) < 2.0 && Math.abs(row_y - 84.0) < 1.0, `${tag}: счёт ${row_l}…${row_r} на ${row_y}`);
}
menu.size = new Vector2(720, 1280);
// Языки: подписи переведены и влезают без ужатия.
{
  const saved = TranslationServer.get_locale();
  const font = pb.get_theme_font('font');
  for (const loc of ['ru', 'en', 'tr', 'es', 'pt', 'fr', 'de', 'it']) {
    TranslationServer.set_locale(loc);
    await frames(1);
    check(pb.sub_caption.text === fmt(tr('УРОВЕНЬ %d'), GameState.level) && pb.caption.text === tr('ИГРАТЬ'), `${loc}: «ИГРАТЬ» не переведена`);
    check(db.caption.text === tr('ЗАДАЧА ДНЯ') && lb.caption.text === tr('УРОВНИ'), `${loc}: «ЗАДАЧА ДНЯ» / «УРОВНИ» не переведены`);
    check(lb.sub_caption.text === Menu.chapter_subtitle(GameState.level) && (loc === 'ru' || tr('ГЛАВА %d · %d/%d') !== 'ГЛАВА %d · %d/%d'),
      `${loc}: прогресс главы «${lb.sub_caption.text}» не переведён`);
    for (const [btn, cap, sub] of [[pb, pb.caption.text, pb.subtitle], [db, db.caption.text, fmt(tr('СЕРИЯ %d · ГОТОВО'), 365)], [lb, lb.caption.text, fmt(tr('ГЛАВА %d · %d/%d'), 12, 49, 50)]]) {
      const light = btn.tone === Tone.LIGHT;
      const bfs = btn.get_theme_font_size('font_size');
      const room = btn.size.x - 2.0 * PillButton.FIT_PAD_K * btn.size.y;
      const lines = [[cap, bfs]];
      if (sub !== '') lines.push([sub, PillButton.sub_size(bfs)]);
      for (const [t, s] of lines) {
        const lfs = PillButton.caption_size(font, t, s, light, btn.size);
        const lw = font.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, lfs).x + PillButton.outline_for(lfs, light);
        check(lfs === s && lw <= room, `${loc}: «${t}» ${lw.toFixed(0)} px при ${lfs} (место ${room.toFixed(0)})`);
      }
    }
  }
  TranslationServer.set_locale('en');
  const subs = [13, 60, 61, 100, 101, 500, 501].map((l) => Menu.chapter_subtitle(l));
  check(subs.join('|') === 'CHAPTER 1 · 12/60|CHAPTER 1 · 59/60|CHAPTER 2 · 0/40|CHAPTER 2 · 39/40|CHAPTER 3 · 0/50|CHAPTER 10 · 49/50|CHAPTER 11 · 0/50',
    `прогресс главы: ${subs.join(' | ')}`);
  TranslationServer.set_locale(saved);
  await frames(1);
}
menu.queue_free();
await frames(1);
GameState.reset_progress();

// ---------- магазин (21.7, сессия 40; только порт) ----------
// «МАГАЗИН» — только при Shop.is_open(); колонна без него — как в menu.tscn, с ним — поднята целиком (низ — COLUMN_BOTTOM);
// каталог пришёл при открытом меню — кнопка проявляется; окно поверх меню и блокирует его; платежи отвалились — назад.
{
  const saved_shop = [Shop._bridge, Shop.ready, Shop.error, Shop.catalog, Shop.pending];
  Shop._bridge = null; Shop.ready = false; Shop.error = ''; Shop.catalog = new Map(); Shop.pending = '';
  const J = (v) => JSON.stringify(v);
  const CATALOG = [{ id: 'no_ads', price: '99 RUB', value: '99', currency: 'RUB' },
    { id: 'hints_10', price: '49 RUB', value: '49', currency: 'RUB' }];
  check(J(Menu.column_layout(false, false)) === J({ play: 730, daily: 894, levels: 1024 })
    && Menu.column_layout(false, true).lab === Menu.LAB_RECT.position.y, `колонна без магазина — как в menu.tscn: ${J(Menu.column_layout(false, true))}`);
  for (const lab of [false, true]) {
    const t = Menu.column_layout(true, lab);
    const bottom = lab ? t.lab + Menu.LAB_RECT.size.y : t.shop + Menu.SHOP_RECT.size.y;
    check(Math.abs(bottom - Menu.COLUMN_BOTTOM) < 1e-6 && t.daily - t.play === 164 && t.levels - t.daily === 130 && t.shop - t.levels === 130
      && t.play >= 590 + 16 && (!lab || t.lab - t.shop === Menu.SHOP_RECT.size.y + 20), `колонна с магазином${lab ? ' и «ЛАБОРАТОРИЕЙ»' : ''}: ${J(t)}`);
  }
  GameState.reduce_motion = false;
  for (let l = 1; l <= 3; l++) GameState.complete_level(l, 3, 300); // сессия 55: магазин — после обучения
  menu = await new_menu();
  const sb = menu.shop_button, panel = menu.shop_panel;
  const col = () => [menu.play_button, menu.daily_button, menu.levels_button, sb, menu.lab_button].filter((b) => b && b.visible).map((b) => b.position.y);
  const want = (shop) => Object.values(Menu.column_layout(shop, menu.lab_button !== null));
  check(sb instanceof PillButton && sb.get_parent() === menu.content && sb.tone === Tone.LIGHT && sb.text === 'МАГАЗИН' && sb.caption.text === tr('МАГАЗИН')
    && sb.get_theme_font_size('font_size') === Menu.SHOP_FONT && sb.size.equals(Menu.SHOP_RECT.size) && sb.position.x === Menu.SHOP_RECT.position.x
    && panel instanceof ShopPanel && panel.get_parent() === menu && panel.get_index() > menu.content.get_index()
    && panel.get_index() > menu.settings_panel.get_index() && !panel.visible, 'магазин: кнопка в колонне, окно поверх меню');
  check(!sb.visible && J(col()) === J(want(false)), `платежей нет — «МАГАЗИНА» нет, колонна как в menu.tscn: ${col()}`);
  const fake = fake_bridge();
  Shop.attach(fake);
  Shop.on_catalog([{ id: 'gold_100', price: '1 RUB' }]);
  check(fake.other.includes('initPayments') && !sb.visible && J(col()) === J(want(false)), 'в каталоге нет наших товаров — кнопки нет');
  Shop.on_catalog(CATALOG);
  check(sb.visible && sb.modulate.a === 0 && J(col()) === J(want(true)), `каталог при открытом меню: кнопка проявляется, колонна поднята: ${col()} ${sb.modulate.a}`);
  await run(Menu.SHOP_FADE + 0.05);
  check(sb.modulate.a === 1, `«МАГАЗИН» проявился до конца: ${sb.modulate.a}`);
  {
    const b = [menu.logo, menu.play_button, menu.daily_button, menu.levels_button, sb, menu.lab_button].filter((c) => c);
    let col_ok = true;
    for (let i = 1; i < b.length; i++) col_ok = col_ok && b[i].position.y >= b[i - 1].position.y + b[i - 1].size.y + 16.0;
    const last = b[b.length - 1];
    check(col_ok && last.position.y + last.size.y <= Menu.COLUMN_BOTTOM + 1e-6, `колонна с магазином наложилась: ${b.map((c) => `${c.name} ${c.position.y}+${c.size.y}`)}`);
  }
  // Нажатие — окно; пока оно открыто, меню не действует.
  sounds.length = 0; scenes.length = 0; Analytics.journal.length = 0;
  sb.pressed.emit();
  check(panel.visible && sounds.join() === Audio.CLICK && Analytics.count('shop') === 1 && Analytics.last('shop').params.shop === 'open'
    && panel.rows.get('no_ads').row.visible && !panel.rows.get('hearts_5').row.visible, '«МАГАЗИН» открывает окно (цель shop: open)');
  menu.play_button.pressed.emit(); menu.daily_button.pressed.emit(); menu.levels_button.pressed.emit(); menu.leaders_button.pressed.emit();
  menu._unhandled_input(key(KEY_ENTER)); sb.pressed.emit();
  check(scenes.length === 0 && Analytics.count('shop') === 1, `при открытом магазине меню сработало: ${scenes}`);
  panel.done_button.pressed.emit();
  menu._unhandled_input(key(KEY_ENTER));
  check(!panel.visible && scenes.join() === Menu.GAME_SCENE, `«ГОТОВО» закрыло окно, Enter снова играет: ${scenes}`);
  scenes.length = 0;
  // Платежи отвалились при открытом окне: окно закрыто, кнопки нет, колонна вернулась.
  sb.pressed.emit();
  Shop.on_failed('UNAVAILABLE');
  check(!panel.visible && !sb.visible && J(col()) === J(want(false)), `платежи отвалились: ${panel.visible} ${sb.visible} ${col()}`);
  sb.pressed.emit(); menu._on_shop_pressed();
  check(!panel.visible, 'скрытая кнопка окно не открывает');
  // «Меньше движения» — без проявления; новое меню при открытом магазине — кнопка сразу.
  GameState.reduce_motion = true;
  Shop.on_catalog(CATALOG);
  check(sb.visible && sb.modulate.a === 1 && J(col()) === J(want(true)), '«Меньше движения»: кнопка сразу');
  GameState.reduce_motion = false;
  const m2 = await new_menu();
  check(m2.shop_button.visible && m2.shop_button.modulate.a === 1
    && J([m2.play_button, m2.levels_button, m2.shop_button].map((b) => b.position.y)) === J([want(true)[0], want(true)[2], want(true)[3]]), 'новое меню при открытом магазине: кнопка на месте сразу');
  m2.queue_free();
  // Языки: «МАГАЗИН» переведена и влезает без ужатия.
  {
    const saved = TranslationServer.get_locale();
    const font = sb.get_theme_font('font');
    for (const loc of ['ru', 'en', 'tr', 'es', 'pt', 'fr', 'de', 'it']) {
      TranslationServer.set_locale(loc);
      await frames(1);
      const t = sb.caption.text, bfs = sb.get_theme_font_size('font_size');
      const lfs = PillButton.caption_size(font, t, bfs, true, sb.size);
      const lw = font.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, lfs).x + PillButton.outline_for(lfs, true);
      check(t === tr('МАГАЗИН') && (loc === 'ru' || t !== 'МАГАЗИН') && lfs === bfs && lw <= sb.size.x - 2.0 * PillButton.FIT_PAD_K * sb.size.y,
        `${loc}: «${t}» ${lw.toFixed(0)} px при ${lfs}`);
    }
    TranslationServer.set_locale(saved);
    await frames(1);
  }
  // Сессия 55: обучение не пройдено — «МАГАЗИНА» нет (на уровнях 1–3 ни сердец, ни рекламы); прошёл — есть; сброс
  // прогресса (или облако) — по progress_changed сразу.
  {
    check(Shop.is_open() && sb.visible, 'перед проверкой обучения магазин открыт и виден');
    GameState.level = 2; GameState.progress_changed.emit(); await frames(1);
    check(!GameState.tutorial_done() && !sb.visible && J(col()) === J(want(false)),
      `обучение не пройдено (уровень 2) — «МАГАЗИНА» нет, колонна как в menu.tscn: ${col()}`);
    sb.pressed.emit(); menu._on_shop_pressed();
    check(!panel.visible, 'до конца обучения окно магазина не открывается');
    const m3 = await new_menu();
    check(!m3.shop_button.visible, 'новое меню до конца обучения — без «МАГАЗИНА»');
    m3.queue_free(); await frames(1);
    GameState.level = 4; GameState.progress_changed.emit(); await frames(1);
    check(GameState.tutorial_done() && sb.visible && J(col()) === J(want(true)), `обучение пройдено (уровень 4) — «МАГАЗИН» есть: ${col()}`);
  }
  menu.queue_free();
  await frames(1);
  [Shop._bridge, Shop.ready, Shop.error, Shop.catalog, Shop.pending] = saved_shop;
  GameState.reset_progress();
}

// ---------- _test_streak_freeze_menu ----------
{
  const saved_ya = [YSDK._bridge, YSDK.is_available, YSDK._last_rewarded_ms, YSDK._streak_freeze, YSDK._streak_freeze_min];
  const today = DailyChallenge.current_date_key();
  GameState.reset_progress();
  GameState.daily_streak = 5;
  GameState.daily_best_streak = 5;
  GameState.daily_last_date = DailyChallenge.add_days(today, -2); // пропущен ровно вчерашний день
  GameState.daily_frozen = false;
  menu = await new_menu();
  const fake = fake_bridge();
  YSDK._bridge = fake;
  YSDK.is_available = true;
  YSDK._streak_freeze = true;
  YSDK._streak_freeze_min = 2;
  Menu._freeze_declined = '';
  const sp = menu.streak_panel;
  check(menu.freeze_offer() === 5 && menu.daily_subtitle() === fmt(tr('СЕРИЯ %d · СПАСТИ'), 5),
    `серию 5 не предлагают спасти: ${menu.freeze_offer()}, «${menu.daily_subtitle()}»`);
  YSDK._streak_freeze = false; const no_flag = menu.freeze_offer(); YSDK._streak_freeze = true;
  YSDK.is_available = false; const no_ad = menu.freeze_offer(); YSDK.is_available = true;
  YSDK._streak_freeze_min = 6; const short = menu.freeze_offer(); const short_sub = menu.daily_subtitle(); YSDK._streak_freeze_min = 2;
  check(no_flag === 0 && no_ad === 0 && short === 0 && short_sub === fmt(tr('СЕРИЯ %d'), 0),
    `без флага / рекламы / ниже порога: ${no_flag} / ${no_ad} / ${short}, «${short_sub}»`);
  // «ЗАДАЧА ДНЯ» — окно, а не задача.
  Analytics.journal.length = 0;
  GameState.daily_requested = false;
  scenes.length = 0;
  menu._on_daily_pressed();
  await frames(1);
  check(sp.visible && sp.streak === 5 && sp.save_button.visible && sp.ad_badge.visible
    && sp.save_button.subtitle === fmt(tr('СЕРИЯ %d'), 5) && sp.new_button.tone === Tone.LIGHT
    && sp.text_label.text === tr(StreakPanel.TEXT) && !GameState.daily_requested && scenes.length === 0
    && goal_values('streak_freeze', 'offer').join() === '5', `«ЗАДАЧА ДНЯ» не открыла окно: ${sp.visible} ${goal_values('streak_freeze', 'offer')}`);
  // Пока окно открыто, Enter и кнопки меню не действуют.
  menu._unhandled_input(key(KEY_ENTER)); menu._on_play_pressed();
  check(scenes.length === 0, `при окне серии сработал переход: ${scenes}`);
  // Закрыл рекламу раньше награды.
  sp.save_button.pressed.emit();
  check(sp.busy && sp.save_button.disabled && sp.new_button.disabled && YSDK._ad_kind === YSDK.AD_REWARDED
    && fake.other.includes('showRewarded'), `«Спасти серию» не открыл рекламу: ${YSDK._ad_kind}`);
  YSDK._handle_event('rew_open', null);
  YSDK._handle_event('rew_close', null);
  check(sp.visible && !sp.busy && sp.note === StreakPanel.NOTE_CLOSED && sp.save_button.visible
    && !GameState.daily_frozen && goal_values('streak_freeze', 'closed').join() === '5', `закрыл рекламу раньше награды: «${sp.note}»`);
  // Не показалась, реклама есть.
  sp.save_button.pressed.emit();
  YSDK._finish_ad('timeout');
  check(sp.visible && !sp.busy && sp.note === HeartsPanel.NOTE_FAILED && sp.save_button.visible
    && sp.new_button.tone === Tone.LIGHT && goal_values('streak_freeze', 'not_shown').join() === '5', `не показалась: «${sp.note}»`);
  // Не показалась, рекламы больше нет.
  sp.save_button.pressed.emit();
  YSDK.is_available = false;
  YSDK._finish_ad('timeout');
  check(sp.visible && sp.note === StreakPanel.NOTE_NO_AD && !sp.save_button.visible && sp.new_button.tone === Tone.GREEN
    && goal_values('streak_freeze', 'not_shown').join() === '5,5', `рекламы нет: «${sp.note}», «Спасти» ${sp.save_button.visible}`);
  YSDK.is_available = true;
  // Полночь прошла, пока шла реклама.
  sp.open(5);
  sp.save_button.pressed.emit();
  GameState.daily_last_date = DailyChallenge.add_days(today, -3);
  YSDK._finish_ad('timeout');
  check(!sp.visible && goal_values('streak_freeze', 'not_shown').join() === '5,5,5' && menu.daily_button.subtitle === fmt(tr('СЕРИЯ %d'), 0),
    `полночь прошла: окно ${sp.visible}, кнопка «${menu.daily_button.subtitle}»`);
  GameState.daily_last_date = DailyChallenge.add_days(today, -2);
  // Досмотрел.
  sp.open(5);
  check(menu.after_streak_ad(true) && !sp.visible && GameState.daily_frozen && GameState.daily_current_streak() === 5
    && goal_values('streak_freeze', 'rewarded').join() === '5' && menu.freeze_offer() === 0 && menu.daily_subtitle() === fmt(tr('СЕРИЯ %d'), 5),
    `досмотрел: окно ${sp.visible}, заморожен ${GameState.daily_frozen}, живая ${GameState.daily_current_streak()}, «${menu.daily_subtitle()}»`);
  // Весь путь через сигнал: досмотрел — сразу задача дня.
  GameState.daily_last_date = DailyChallenge.add_days(today, -2);
  GameState.daily_frozen = false;
  scenes.length = 0; GameState.daily_requested = false;
  menu._on_daily_pressed();
  sp.save_button.pressed.emit();
  YSDK._handle_event('rew_open', null);
  YSDK._handle_event('rew_reward', null);
  YSDK._handle_event('rew_close', null);
  await frames(1);
  check(!sp.visible && GameState.daily_frozen && GameState.daily_requested && scenes.join() === Menu.GAME_SCENE,
    `досмотрел (путь через окно): окно ${sp.visible}, заморожен ${GameState.daily_frozen}, переход ${scenes}`);
  GameState.daily_requested = false;
  // «Не сейчас» — без цели; «Начать новую серию» — declined, сегодня больше не предлагаем.
  GameState.daily_last_date = DailyChallenge.add_days(today, -2);
  GameState.daily_frozen = false;
  sp.open(5);
  const goals_before = Analytics.count('streak_freeze');
  sp.later_button.pressed.emit();
  check(!sp.visible && Analytics.count('streak_freeze') === goals_before && menu.freeze_offer() === 5, `«Не сейчас»: окно ${sp.visible}`);
  sp.open(5);
  check(menu.decline_streak() && !sp.visible && goal_values('streak_freeze', 'declined').join() === '5'
    && menu.freeze_offer() === 0 && menu.daily_subtitle() === fmt(tr('СЕРИЯ %d'), 0) && !GameState.daily_frozen,
    `«Начать новую серию»: окно ${sp.visible}, предлагают снова ${menu.freeze_offer()}`);
  Menu._freeze_declined = '';
  scenes.length = 0;
  sp.open(5);
  sp.new_button.pressed.emit();
  check(!sp.visible && scenes.join() === Menu.GAME_SCENE && GameState.daily_requested, `«Начать новую серию» (кнопка): ${scenes}`);
  GameState.daily_requested = false;
  // Тексты окна во всех языках.
  const saved_loc = TranslationServer.get_locale();
  Menu._freeze_declined = '';
  sp.open(12);
  for (const loc of ['ru', 'en', 'tr', 'es', 'pt', 'fr', 'de', 'it']) {
    TranslationServer.set_locale(loc);
    await frames(2);
    const t = sp.title_label;
    const room = SettingsPanel.CARD_W - 2.0 * SettingsPanel.CARD_PAD;
    const w = t.get_theme_font('font').get_string_size(t.text, HORIZONTAL_ALIGNMENT_LEFT, -1, t.get_theme_font_size('font_size')).x;
    const lines = [sp.text_label.get_line_count()];
    for (const msgid of [StreakPanel.NOTE_CLOSED, HeartsPanel.NOTE_FAILED, StreakPanel.NOTE_NO_AD]) { sp.set_note(msgid); lines.push(sp.text_label.get_line_count()); }
    sp.set_note('');
    check(w <= room + 0.5 && Math.max(...lines) <= 3 && sp.save_button.subtitle === fmt(tr('СЕРИЯ %d'), 12), `окно (${loc}): заголовок ${w} из ${room}, строк ${lines}`);
    pill_fits(sp.save_button, tr('СПАСТИ СЕРИЮ'), `окно (${loc})`);
    pill_fits(sp.new_button, tr('НАЧАТЬ НОВУЮ СЕРИЮ'), `окно (${loc})`);
    const card_w = [sp.card.size.x];
    sp.set_can_save(false);
    await frames(2);
    pill_fits(sp.new_button, tr('НАЧАТЬ НОВУЮ СЕРИЮ'), `окно, рекламы нет (${loc})`);
    card_w.push(sp.card.size.x);
    sp.set_can_save(true);
    check(Math.max(...card_w) <= SettingsPanel.CARD_W + 0.5 && sp.new_button.custom_minimum_size.equals(StreakPanel.NEW_MINOR), `окно (${loc}): карточка ${card_w}`);
  }
  TranslationServer.set_locale(saved_loc);
  sp.close();
  Menu._freeze_declined = '';
  if (YSDK._ad_kind !== YSDK.AD_NONE) YSDK._finish_ad('timeout');
  menu.queue_free();
  await frames(1);
  [YSDK._bridge, YSDK.is_available, YSDK._last_rewarded_ms, YSDK._streak_freeze, YSDK._streak_freeze_min] = saved_ya;
  GameState.daily_requested = false;
}

// ---------- _test_first_launch ----------
{
  GameState.reset_progress();
  check(!GameState.has_progress(), 'чистый прогресс считается прогрессом');
  GameState.learn(Tutorial.DRAG);
  check(!GameState.has_progress(), 'навык обучения считается прогрессом');
  GameState.complete_level(1, 3, 300);
  check(GameState.has_progress(), 'уровень 1 пройден, а прогресса нет');
  GameState.reset_progress();
  GameState.complete_daily(DailyChallenge.current_date_key(), 3, 300);
  check(GameState.has_progress(), 'задача дня пройдена, а прогресса нет');
  GameState.reset_progress();
  const saved_sdk = [YSDK.sdk_pending, YSDK.is_available, YSDK._cloud_answered];
  YSDK.sdk_pending = false; YSDK.is_available = false; YSDK._cloud_answered = false;
  check(!YSDK.cloud_pending(), 'вне Яндекс Игр ждём облако');
  YSDK.sdk_pending = true; check(YSDK.cloud_pending(), 'SDK грузится, а облако не ждём');
  YSDK.sdk_pending = false; YSDK.is_available = true; check(YSDK.cloud_pending(), 'облако не ответило, а его не ждём');
  YSDK._cloud_answered = true; check(!YSDK.cloud_pending(), 'облако ответило, а всё ждём');
  YSDK.is_available = false;
  scenes.length = 0;
  menu = await new_menu();
  check(menu.ui_nodes().every((c) => c.visible) && !menu.launching && scenes.length === 0, 'меню не первой сценой ушло в первый запуск');
  // Облако приносит прогресс — меню проявляется.
  GameState.complete_level(1, 3, 300);
  YSDK.sdk_pending = true;
  menu._first_launch();
  await frames(2);
  check(menu.launching && menu.ui_nodes().every((c) => !c.visible), 'первый запуск: меню видно, пока ждём облако');
  menu._unhandled_input(key(KEY_ENTER));
  check(scenes.length === 0, 'первый запуск: Enter сработал в скрытом меню');
  YSDK.sdk_pending = false; YSDK._cloud_answered = true;
  await frames(2);
  check(!menu.launching && menu.ui_nodes().every((c) => c.visible) && menu.content.modulate.a < 1.0 && scenes.length === 0,
    `облако принесло прогресс, а меню не показалось (a=${menu.content.modulate.a})`);
  await run(Menu.FIRST_LAUNCH_REVEAL + 0.05);
  check(menu.ui_nodes().every((c) => c.modulate.a === 1.0), 'меню проявилось не до конца');
  // Прогресса так и нет — сразу уровень (change_scene_now), даже если облако молчит дольше FIRST_LAUNCH_CLOUD_WAIT_MS.
  GameState.reset_progress();
  YSDK.sdk_pending = true;
  menu._first_launch();
  await frames(1);
  check(scenes.length === 0, 'ушли в уровень, не дождавшись облака');
  const { Time } = await import('../src/core/env.js');
  const orig_ticks = Time.get_ticks_msec;
  const shift = Menu.FIRST_LAUNCH_CLOUD_WAIT_MS + 10;
  Time.get_ticks_msec = () => orig_ticks() + shift;
  await frames(2);
  Time.get_ticks_msec = orig_ticks;
  check(scenes.join() === 'now:' + Menu.GAME_SCENE, `облако молчит, прогресса нет — уровень: ${scenes}`);
  // Меню — первая сцена запуска: решение один раз за запуск.
  Menu._launch_checked = false;
  const m2 = load('res://scenes/menu/menu.tscn').instantiate();
  SceneTree.current_scene = m2;
  scenes.length = 0;
  YSDK.sdk_pending = false; YSDK.is_available = false;
  root.add_child(m2);
  await frames(2);
  check(m2.launching && m2.ui_nodes().every((c) => !c.visible) && scenes.join() === 'now:' + Menu.GAME_SCENE && Menu._launch_checked, `первая сцена без прогресса — уровень: ${scenes}`);
  const m3 = load('res://scenes/menu/menu.tscn').instantiate();
  SceneTree.current_scene = m3;
  scenes.length = 0;
  root.add_child(m3);
  await frames(2);
  check(!m3.launching && scenes.length === 0 && m3.ui_nodes().every((c) => c.visible), 'второе меню за запуск тоже ушло в первый запуск');
  SceneTree.current_scene = null;
  for (const m of [menu, m2, m3]) m.queue_free();
  await frames(1);
  [YSDK.sdk_pending, YSDK.is_available, YSDK._cloud_answered] = saved_sdk;
  GameState.reset_progress();
}

Transition.change_scene = orig_change; Transition.change_scene_now = orig_now;
console.log(`menu: ok ${ok}, bad ${bad}`);
if (bad) process.exit(1);
