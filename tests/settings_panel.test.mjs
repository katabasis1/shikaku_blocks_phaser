// SettingsPanel (scenes/ui/settings_panel.gd) в настоящей сцене settings_panel.tscn: режимы настроек и паузы,
// таблетки разработчика (dev_tools), переключатели и их иконки, «Меньше движения», сброс с подтверждением, Esc,
// «В меню», «Оценить игру» (правило и видимость), касания заголовка (счётчик кадров), версия, заголовок ужимается,
// подписи на ru / en / tr. Ожидания — selftest._test_settings_panel и _test_rate_button. Сессия 58: вибрации нет —
// ни переключателя, ни настройки, ни вызова navigator.vibrate в коде.
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB, HORIZONTAL_ALIGNMENT_LEFT } from '../src/gd/control.js';
import { InputEventKey, KEY_ESCAPE, InputEventMouseButton, MOUSE_BUTTON_LEFT, Viewport, xf_with_canvas } from '../src/gd/input.js';
import { Desktop } from '../src/scripts/desktop.js';
import { Vector2 } from '../src/gd/math.js';
import { TranslationServer, tr } from '../src/core/i18n.js';
import { GameState } from '../src/autoload/game_state.js';
import { Audio } from '../src/autoload/audio.js';
import { YSDK } from '../src/autoload/ysdk.js';
import { Quality } from '../src/autoload/quality.js';
import { Tutorial } from '../src/scripts/tutorial.js';
import { SettingsPanel } from '../src/scenes/ui/settings_panel.js';
import { Tone } from '../src/scripts/pill_button.js';
import { Storage } from '../src/core/storage.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } };
const root = new Window(); SceneTree.root = root; root._inside = true;
ThemeDB.project = load('res://theme/main_theme.tres');
GameState.init();
const tick = async (dt = 1 / 60) => { SceneTree.frame(dt); for (let i = 0; i < 4; i++) await null; };
const frames = async (n) => { for (let i = 0; i < n; i++) await tick(); };
const sounds = [];
const orig_play = Audio.play;
Audio.play = (s) => { sounds.push(s); };
const esc = () => { const e = new InputEventKey(); e.keycode = KEY_ESCAPE; e.pressed = true; return e; };

const panel = load('res://scenes/ui/settings_panel.tscn').instantiate();
check(panel instanceof SettingsPanel, 'корень settings_panel.tscn — SettingsPanel');
root.add_child(panel);
await frames(2);
check(!panel.visible && panel.version_label.text === 'v1.0.0', `закрыто при старте, версия «${panel.version_label.text}»`);
const got = { closed: 0, home: 0, wiped: 0 };
panel.closed.connect(() => got.closed++);
panel.home_pressed.connect(() => got.home++);
panel.progress_wiped.connect(() => got.wiped++);
const was = [GameState.music_on, GameState.sfx_on, GameState.reduce_motion];

SettingsPanel.dev_tools = true;
panel.open(SettingsPanel.Mode.SETTINGS);
check(panel.visible && panel.reset_button.visible && !panel.home_button.visible && panel.title_label.text === tr('НАСТРОЙКИ')
  && panel.close_button.text === tr('ГОТОВО') && panel.anim.current_animation === 'show', 'настройки: окно, кнопки, заголовок, анимация');
await frames(2);
check(Math.abs(panel.card.size.x - SettingsPanel.CARD_W) < 1 && panel.card.pivot_offset.equals(panel.card.size.mul(0.5)),
  `карточка ${panel.card.size}, опора ${panel.card.pivot_offset}`);
// Сессия 58: вибрации нет нигде — в строке переключателей только музыка и звуки.
{
  const row = panel.music_button.get_parent().get_parent();
  check(row.get_children().length === 2 && row.get_children().every((c) => c.name !== 'VibrationToggle')
    && panel.sfx_button.get_parent().get_parent() === row && !panel.find_child('VibrationButton', true, false),
    `переключатели — музыка и звуки, вибрации нет (${row.get_children().map((c) => c.name).join(', ')})`);
  check(!('vibration_on' in GameState) && !('set_vibration' in GameState) && !('can_vibrate' in GameState)
    && !('vibrate' in Audio) && !('vibrate_pattern' in Audio) && !('HAPTICS' in Audio) && !('vibration_requested' in Audio)
    && !('VIBRATION_ON' in SettingsPanel), 'нет настройки вибрации и вызовов Audio.vibrate*');
  const here = path.dirname(fileURLToPath(import.meta.url));
  const hits = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (p.endsWith('.js') && fs.readFileSync(p, 'utf8').split('\n').some((l) => !/^\s*\/\//.test(l) && /\.vibrate\s*\(|vibrate_handheld/.test(l))) hits.push(path.relative(here, p));
    }
  };
  walk(path.join(here, '../src'));
  check(hits.length === 0, `вызовы вибрации в коде: ${hits.join(', ')}`);
}
// Подписи на ru / en / tr.
const pills = [[panel.close_button, 'ГОТОВО'], [panel.reset_button, 'Сбросить прогресс'], [panel.confirm_reset_button, 'СБРОСИТЬ'],
  [panel.cancel_reset_button, 'ОТМЕНА'], [panel.rate_button, 'ОЦЕНИТЬ ИГРУ'],
  [panel.motion_button, GameState.reduce_motion ? 'Меньше движения: вкл' : 'Меньше движения: выкл']];
for (const lang of ['en', 'tr', 'ru', 'es', 'pt', 'fr', 'de', 'it']) {
  TranslationServer.set_locale(lang);
  await frames(2);
  for (const [pb, id] of pills) check(pb.caption.text === tr(id), `${lang}: на таблетке «${pb.caption.text}», ждали «${tr(id)}»`);
  const f = panel.title_label.get_theme_font('font'), fs = panel.title_label.get_theme_font_size('font_size');
  for (const t of ['НАСТРОЙКИ', 'ПАУЗА', 'СБРОСИТЬ ПРОГРЕСС?']) {
    const s = SettingsPanel.title_size(f, tr(t));
    check(s <= SettingsPanel.TITLE_SIZE && s >= SettingsPanel.TITLE_MIN_SIZE && (s === SettingsPanel.TITLE_MIN_SIZE
      || f.get_string_size(tr(t), HORIZONTAL_ALIGNMENT_LEFT, -1, s).x + SettingsPanel.TITLE_OUTLINE <= SettingsPanel.CARD_W - 2 * SettingsPanel.CARD_PAD),
      `${lang}: заголовок «${tr(t)}» размером ${s}`);
  }
  check(panel.title_label.text === tr('НАСТРОЙКИ') && fs === SettingsPanel.title_size(f, tr('НАСТРОЙКИ')), `${lang}: заголовок окна переведён`);
}
// Сборка для игроков: таблеток разработчика нет.
SettingsPanel.dev_tools = false;
panel.open(SettingsPanel.Mode.SETTINGS);
check(!panel.motion_button.visible && !panel.reset_button.visible && panel.close_button.visible && !panel.home_button.visible, 'у игроков, настройки');
panel.open(SettingsPanel.Mode.PAUSE);
check(!panel.motion_button.visible && !panel.reset_button.visible && panel.home_button.visible, 'у игроков, пауза');
SettingsPanel.dev_tools = true;
panel.open(SettingsPanel.Mode.SETTINGS);
check(panel.motion_button.visible && panel.reset_button.visible, 'отладочная: обе таблетки');

// «Оценить игру».
check(SettingsPanel.rate_shown(0, true, true) && !SettingsPanel.rate_shown(1, true, true) && !SettingsPanel.rate_shown(0, false, true)
  && !SettingsPanel.rate_shown(0, true, false), '«Оценить игру»: правило');
const saved = [YSDK.review_stub, YSDK._review_requested_this_session, YSDK.is_available, YSDK.sdk_pending];
YSDK.is_available = false; YSDK.sdk_pending = false; YSDK.review_stub = true; YSDK._review_requested_this_session = false;
GameState.reset_progress();
GameState.level = Tutorial.LEVELS;
panel.open(SettingsPanel.Mode.SETTINGS);
check(!panel.rate_box.visible, '«Оценить игру» не видна до конца обучения');
GameState.level = Tutorial.LEVELS + 1;
panel.open(SettingsPanel.Mode.SETTINGS);
check(panel.rate_box.visible && panel.rate_button.tone === Tone.GOLD && panel.rate_button.text === 'ОЦЕНИТЬ ИГРУ', 'после обучения — золотая «Оценить игру»');
await frames(2);
// Сессия 30: дождаться конца появления карточки (масштаб 1) — иначе замер звезды зависел от числа кадров выше (языков в цикле).
for (let i = 0; i < 120 && Math.abs(panel.card.scale.x - 1) > 1e-6; i++) await frames(1);
const stars = panel.rate_stars.get_children();
const btn = panel.rate_button.get_global_rect(), card = panel.card.get_global_rect();
check(stars.length === 5 && stars.every((s) => s.mouse_filter === 2 && card.encloses(s.get_global_rect()) && s.get_global_rect().position.y < btn.position.y),
  '«Оценить игру»: пять звёзд над таблеткой, в карточке, касаний не ловят');
// Сессия 22: звёзды — часть таблетки (в её лице): растут при наведении и сжимаются при нажатии вместе с ней.
check(panel.rate_stars.get_parent() === panel.rate_button.face && panel.rate_box.get_node_or_null('RateStars') === null,
  '«Оценить игру»: звёзды в лице таблетки');
{
  const mid = stars[2], w0 = mid.get_global_rect().size.x, b0 = btn.size.x;
  Desktop.set_hovered(panel.rate_button, true);
  await frames(20);
  const k_btn = panel.rate_button.get_global_rect().size.x / b0, k_star = mid.get_global_rect().size.x / w0;
  check(k_btn > 1.03 && Math.abs(k_star - k_btn) < 0.01, `наведение: кнопка ×${k_btn.toFixed(3)}, звезда ×${k_star.toFixed(3)}`);
  Desktop.set_hovered(panel.rate_button, false);
  await frames(20);
  check(Math.abs(mid.get_global_rect().size.x / w0 - 1) < 0.01, 'наведение снято — звёзды прежнего размера');
  panel.rate_button.face.scale = new Vector2(0.95, 0.95);
  check(Math.abs(mid.get_global_rect().size.x / w0 - 0.95) < 0.01, 'нажатие (лицо ×0,95) сжимает и звёзды');
  panel.rate_button.face.scale = new Vector2(1, 1);
  // Касание звезды — касание кнопки; выше звёзд — нет.
  const star_c = xf_with_canvas(mid).xform(mid.size.mul(0.5));
  const top_y = Math.min(...stars.map((s) => xf_with_canvas(s).get_origin().y));
  check(Viewport.gui_find_control(star_c) === panel.rate_button, 'касание звезды попадает в «Оценить игру»');
  check(Viewport.gui_find_control(new Vector2(star_c.x, top_y - 6)) !== panel.rate_button, 'выше звёзд — не кнопка');
}
panel.open(SettingsPanel.Mode.PAUSE);
check(!panel.rate_box.visible, '«Оценить игру» нет в паузе');
panel.open(SettingsPanel.Mode.SETTINGS);
panel.rate_button.pressed.emit();
check(panel.visible && !panel.rate_box.visible && YSDK._review_requested_this_session, 'нажатие «Оценить игру» прячет её');
YSDK._review_requested_this_session = false;
YSDK.review_availability_changed.emit();
check(panel.rate_box.visible, 'окно следит за review_availability_changed');
YSDK.review_stub = false;
YSDK.review_availability_changed.emit();
check(!panel.rate_box.visible, 'вне Яндекс Игр у игроков — не видна');
[YSDK.review_stub, YSDK._review_requested_this_session, YSDK.is_available, YSDK.sdk_pending] = saved;
GameState.reset_progress();

// Переключатели.
panel.open(SettingsPanel.Mode.SETTINGS);
sounds.length = 0;
panel.music_button.pressed.emit();
check(GameState.music_on !== was[0] && panel.music_button.face.texture === (GameState.music_on ? SettingsPanel.MUSIC_ON : SettingsPanel.MUSIC_OFF),
  'музыка: настройка и иконка');
panel.music_button.pressed.emit();
check(panel.home_button.theme_type_variation === 'CardLink' && panel.home_button.icon && /home\.png$/.test(panel.home_button.icon.resource_path),
  '«В меню» — CardLink с home.png');
panel.sfx_button.pressed.emit();
check(GameState.sfx_on !== was[1] && panel.sfx_button.face.texture === (GameState.sfx_on ? SettingsPanel.SFX_ON : SettingsPanel.SFX_OFF), 'звуки: настройка и иконка');
panel.sfx_button.pressed.emit();
panel.motion_button.pressed.emit();
check(GameState.reduce_motion !== was[2] && panel.motion_button.text === (GameState.reduce_motion ? tr('Меньше движения: вкл') : tr('Меньше движения: выкл')),
  `«Меньше движения»: «${panel.motion_button.text}»`);
panel.motion_button.pressed.emit();
check(GameState.music_on === was[0] && GameState.sfx_on === was[1] && GameState.reduce_motion === was[2]
  && sounds.length === 6 && sounds.every((s) => s === Audio.CLICK), `повторные нажатия вернули настройки; щелчков ${sounds.length}`);
{
  const s = (Storage.load(GameState.SETTINGS_PATH) || {}).settings || {};
  check(s.music_on === was[0] && !('vibration_on' in s), `настройки сохранены без вибрации: ${JSON.stringify(s)}`);
}

// Сброс с подтверждением.
GameState.reset_progress();
GameState.complete_level(1, 3, 300);
const e0 = GameState.epoch;
panel.reset_button.pressed.emit();
check(panel.confirm_box.visible && !panel.main_box.visible && panel.title_label.text === tr('СБРОСИТЬ ПРОГРЕСС?'), 'сброс: сначала подтверждение');
panel.cancel_reset_button.pressed.emit();
check(panel.main_box.visible && !panel.confirm_box.visible && GameState.total_score === 300 && panel.title_label.text === tr('НАСТРОЙКИ'), '«Отмена» — назад без сброса');
panel.reset_button.pressed.emit();
panel._unhandled_input(esc());
check(panel.visible && panel.main_box.visible && got.closed === 0, 'Esc в подтверждении — назад');
panel.reset_button.pressed.emit();
sounds.length = 0;
panel.confirm_reset_button.pressed.emit();
check(GameState.total_score === 0 && GameState.level === 1 && GameState.epoch === e0 + 1 && sounds[0] === Audio.UNDO,
  `сброс: счёт ${GameState.total_score}, уровень ${GameState.level}, поколение ${GameState.epoch}`);
check(got.wiped === 1 && got.closed === 1 && !panel.visible, 'после сброса окно закрылось и сообщило');

// Пауза.
panel.open(SettingsPanel.Mode.PAUSE);
check(panel.home_button.visible && !panel.reset_button.visible && panel.close_button.text === tr('ПРОДОЛЖИТЬ') && panel.title_label.text === tr('ПАУЗА'), 'пауза');
panel._unhandled_input(esc());
check(!panel.visible && got.closed === 2, 'Esc закрыл паузу');
panel._unhandled_input(esc());
check(got.closed === 2, 'Esc в закрытом окне ничего не делает');
panel.open(SettingsPanel.Mode.PAUSE);
panel.home_button.pressed.emit();
check(got.home === 1 && got.closed === 2 && !panel.visible, '«В меню» без лишнего closed');
panel.open(SettingsPanel.Mode.SETTINGS);
panel.close_button.pressed.emit();
check(!panel.visible && got.closed === 3, '«ГОТОВО» закрывает');

// Касания заголовка: METER_TAPS подряд (промежутки ≤ METER_TAP_GAP) — счётчик кадров.
let r = [];
for (const t of [0, 400, 800, 1200, 1600]) r.push(panel.count_tap(10000 + t));
check(r.join() === 'false,false,false,false,true', `пять быстрых касаний: ${r}`);
r = [];
for (const t of [0, 400, 1000, 1400, 1800, 2200]) r.push(panel.count_tap(20000 + t));
check(r.join() === 'false,false,false,false,false,false', `с паузой > 0,5 с счёт заново: ${r}`);
check(panel.count_tap(20000 + 2600) === true, 'после паузы — пятое подряд');
let toggles = 0;
const orig_toggle = Quality.toggle_meter;
Quality.toggle_meter = () => { toggles++; };
panel.open(SettingsPanel.Mode.SETTINGS);
for (let i = 0; i < 5; i++) { const e = new InputEventMouseButton(); e.button_index = MOUSE_BUTTON_LEFT; e.pressed = true; panel.title_label.gui_input.emit(e); }
check(toggles === 1 && panel.title_label.mouse_filter === 1, `касания заголовка мышью — счётчик кадров (${toggles})`);
Quality.toggle_meter = orig_toggle;
panel.free();
await tick();
Audio.play = orig_play;
TranslationServer.set_locale('ru');
console.log(`settings_panel: ok ${ok}, bad ${bad}`);
if (bad) process.exit(1);
