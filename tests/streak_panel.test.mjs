// StreakPanel (scenes/ui/streak_panel.gd) в настоящей сцене streak_panel.tscn: открытие (серия на кнопке, значок
// рекламы, тон «Начать новую серию»), пояснения после рекламы, спасти нельзя (NEW_MAIN, MAIN_FONT), ожидание рекламы,
// сигналы и щелчки, «Не сейчас» и Esc, на ru / en / tr — заголовок и подписи влезают, карточка не шире CARD_W.
// Ожидания — selftest._test_streak_freeze_menu (часть окна; меню — после переноса Menu).
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB, HORIZONTAL_ALIGNMENT_LEFT } from '../src/gd/control.js';
import { InputEventKey, KEY_ESCAPE } from '../src/gd/input.js';
import { TranslationServer, tr, fmt } from '../src/core/i18n.js';
import { GameState } from '../src/autoload/game_state.js';
import { Audio } from '../src/autoload/audio.js';
import { StreakPanel } from '../src/scenes/ui/streak_panel.js';
import { HeartsPanel } from '../src/scenes/ui/hearts_panel.js';
import { SettingsPanel } from '../src/scenes/ui/settings_panel.js';
import { PillButton, Tone } from '../src/scripts/pill_button.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } };
const root = new Window(); SceneTree.root = root; root._inside = true;
ThemeDB.project = load('res://theme/main_theme.tres');
GameState.init();
const tick = async (dt = 1 / 60) => { SceneTree.frame(dt); for (let i = 0; i < 4; i++) await null; };
const frames = async (n) => { for (let i = 0; i < n; i++) await tick(); };
const sounds = [];
Audio.play = (s) => { sounds.push(s); };
const esc = () => { const e = new InputEventKey(); e.keycode = KEY_ESCAPE; e.pressed = true; return e; };
const pill_fits = (b, text, tag) => {
  const font = b.get_theme_font('font'), fs0 = b.get_theme_font_size('font_size'), light = b.tone === Tone.LIGHT;
  const box = b.size.x > 0 && b.size.y > 0 ? b.size : b.custom_minimum_size;
  const fs = PillButton.caption_size(font, text, fs0, light, box);
  const w = font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x + PillButton.outline_for(fs, light);
  check(w <= box.x - 2 * PillButton.FIT_PAD_K * box.y && fs >= Math.ceil(fs0 * PillButton.MIN_FONT_K), `${tag}: «${text}» ${w.toFixed(0)} px в ${box} при ${fs}`);
};

const sp = load('res://scenes/ui/streak_panel.tscn').instantiate();
check(sp instanceof StreakPanel, 'корень streak_panel.tscn — StreakPanel');
root.add_child(sp);
await frames(2);
check(!sp.visible && sp.ad_badge.texture_filter === 4 && /ad\.png$/.test(sp.ad_badge.texture.resource_path), 'закрыто при старте, значок рекламы');
check(sp.later_button.theme_type_variation === 'CardLink', '«Не сейчас» — CardLink');

sp.open(5);
check(sp.visible && sp.streak === 5 && sp.save_button.visible && sp.ad_badge.visible && sp.save_button.subtitle === fmt(tr('СЕРИЯ %d'), 5)
  && sp.new_button.tone === Tone.LIGHT && sp.new_button.custom_minimum_size.equals(StreakPanel.NEW_MINOR)
  && sp.new_button.get_theme_font_size('font_size') === StreakPanel.MINOR_FONT && sp.text_label.text === tr(StreakPanel.TEXT)
  && sp.title_label.text === tr('СЕРИЯ ПОД УГРОЗОЙ') && sp.anim.current_animation === 'show',
'открытие: серия 5, «Спасти» со значком, светлая «Начать новую»');
const got = { save: 0, fresh: 0, closed: 0 };
sp.save_pressed.connect(() => got.save++);
sp.new_streak_pressed.connect(() => got.fresh++);
sp.closed.connect(() => got.closed++);
sounds.length = 0;
sp.save_button.pressed.emit();
sp.set_busy(true);
check(got.save === 1 && sp.busy && sp.save_button.disabled && sp.new_button.disabled && sp.later_button.disabled, '«Спасти» — сигнал, кнопки выключены');
for (const k of ['_on_save_pressed', '_on_new_pressed', '_on_later_pressed']) sp[k]();
root._handled = false;
sp._unhandled_input(esc());
check(got.save === 1 && got.fresh === 0 && got.closed === 0 && sp.visible && root.is_input_handled() && sounds.length === 1,
  'пока реклама: нажатия и Esc не действуют, Esc поглощён');
sp.set_busy(false);
sp.set_note(StreakPanel.NOTE_CLOSED);
check(sp.visible && !sp.busy && sp.note === StreakPanel.NOTE_CLOSED && sp.text_label.text === tr(StreakPanel.NOTE_CLOSED) && sp.save_button.visible, 'закрыл рекламу раньше');
sp.set_note(HeartsPanel.NOTE_FAILED);
check(sp.text_label.text === tr(HeartsPanel.NOTE_FAILED) && sp.new_button.tone === Tone.LIGHT, 'реклама не показалась');
sp.set_note(StreakPanel.NOTE_NO_AD);
sp.set_can_save(false);
check(!sp.save_button.visible && !sp.ad_badge.visible && sp.new_button.tone === Tone.GREEN && sp.new_button.custom_minimum_size.equals(StreakPanel.NEW_MAIN)
  && sp.new_button.get_theme_font_size('font_size') === StreakPanel.MAIN_FONT && sp.text_label.text === tr(StreakPanel.NOTE_NO_AD), 'рекламы нет: «Начать новую» главная');
sounds.length = 0;
sp._on_save_pressed();
check(got.save === 1 && sounds.length === 0, 'без «Спасти» сигнала нет');
sp.new_button.pressed.emit();
check(got.fresh === 1 && sounds.length === 1 && sounds[0] === Audio.CLICK, '«Начать новую серию» — сигнал и щелчок');
sp.open(5);
check(sp.can_save && sp.note === '' && sp.save_button.visible && sp.text_label.text === tr(StreakPanel.TEXT), 'новое открытие — заново');
sp.later_button.pressed.emit();
check(!sp.visible && got.closed === 1, '«Не сейчас» закрывает');
sp.open(5);
root._handled = false;
sp._unhandled_input(esc());
check(!sp.visible && got.closed === 2 && root.is_input_handled(), 'Esc — «Не сейчас»');

// Языки: заголовок, пояснения ≤ 3 строк, подписи таблеток, карточка не шире CARD_W.
const saved_loc = TranslationServer.get_locale();
sp.open(12);
for (const loc of ['ru', 'en', 'tr', 'es', 'pt', 'fr', 'de', 'it']) {
  TranslationServer.set_locale(loc);
  await frames(2);
  const t = sp.title_label, room = SettingsPanel.CARD_W - 2 * SettingsPanel.CARD_PAD;
  const w = t.get_theme_font('font').get_string_size(t.text, HORIZONTAL_ALIGNMENT_LEFT, -1, t.get_theme_font_size('font_size')).x;
  const lines = [sp.text_label.get_line_count()];
  for (const id of [StreakPanel.NOTE_CLOSED, HeartsPanel.NOTE_FAILED, StreakPanel.NOTE_NO_AD]) { sp.set_note(id); lines.push(sp.text_label.get_line_count()); }
  sp.set_note('');
  check(w <= room + 0.5 && Math.max(...lines) <= 3 && sp.save_button.subtitle === fmt(tr('СЕРИЯ %d'), 12), `${loc}: заголовок ${w.toFixed(0)} из ${room}, строк ${lines}`);
  for (const id of [StreakPanel.TEXT, StreakPanel.NOTE_CLOSED, StreakPanel.NOTE_NO_AD, 'СЕРИЯ ПОД УГРОЗОЙ', 'СЕРИЯ %d']) {
    check(loc === 'ru' ? tr(id) === id : tr(id) !== id, `${loc}: нет перевода «${id}»`);
  }
  await frames(2);
  pill_fits(sp.save_button, tr('СПАСТИ СЕРИЮ'), `«Серия под угрозой» (${loc})`);
  pill_fits(sp.new_button, tr('НАЧАТЬ НОВУЮ СЕРИЮ'), `«Серия под угрозой» (${loc})`);
  const card_w = [sp.card.size.x];
  sp.set_can_save(false);
  await frames(2);
  pill_fits(sp.new_button, tr('НАЧАТЬ НОВУЮ СЕРИЮ'), `«Серия под угрозой», рекламы нет (${loc})`);
  card_w.push(sp.card.size.x);
  sp.set_can_save(true);
  check(Math.max(...card_w) <= SettingsPanel.CARD_W + 0.5 && sp.new_button.custom_minimum_size.equals(StreakPanel.NEW_MINOR)
    && sp.card.pivot_offset.equals(sp.card.size.mul(0.5)), `${loc}: карточка ${card_w}`);
}
TranslationServer.set_locale(saved_loc);
sp.close();
check(!sp.visible, 'close()');

console.log(`streak_panel: ok ${ok}, bad ${bad}`);
process.exit(bad ? 1 : 0);
