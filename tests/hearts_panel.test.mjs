// HeartsPanel (scenes/ui/hearts_panel.gd) в настоящей сцене hearts_panel.tscn: предложения AD / FREE / NO_AD / STOCK
// (LIMIT убрано в сессии 58 — предела продолжений нет)
// (кнопки, значок рекламы, тон и размер «Заново», пояснение), пояснения после рекламы, ожидание рекламы (busy),
// «Пропустить уровень», сигналы и щелчки, Esc, заголовок ужимается, подписи на ru / en / tr; правила offer_for,
// after_ad (эталон W/D — tests/hearts.test.mjs) и skip_offered (таблица selftest._test_skip_level).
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
import { HeartsPanel } from '../src/scenes/ui/hearts_panel.js';
import { HeartsBar } from '../src/scenes/game/hearts_bar.js';
import { SettingsPanel } from '../src/scenes/ui/settings_panel.js';
import { Tone } from '../src/scripts/pill_button.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } };
const root = new Window(); SceneTree.root = root; root._inside = true;
ThemeDB.project = load('res://theme/main_theme.tres');
GameState.init();
const tick = async (dt = 1 / 60) => { SceneTree.frame(dt); for (let i = 0; i < 4; i++) await null; };
const frames = async (n) => { for (let i = 0; i < n; i++) await tick(); };
const sounds = [];
Audio.play = (s) => { sounds.push(s); };
const { Offer, After } = HeartsPanel;

// Правила без окна.
check(HeartsPanel.OFFER_KEYS.join() === 'AD,FREE,NO_AD,STOCK' && HeartsPanel.AFTER_KEYS.join() === 'REVIVE,NOTE_CLOSED,FREE,NOTE_FAILED', 'имена Offer / After');
// Сессия 58: предела нет — offer_for без «можно возродиться», тупика «Продолжений больше нет» нет.
check(HeartsPanel.offer_for(true, true) === Offer.AD && HeartsPanel.offer_for(true, false) === Offer.AD
  && HeartsPanel.offer_for(false, true) === Offer.FREE && HeartsPanel.offer_for(false, false) === Offer.NO_AD, 'offer_for без предела');
check(Object.values(Offer).every((o) => !HeartsPanel.offer_text(o).startsWith('Продолжений')), 'нет пояснения «Продолжений больше нет»');
const rules = [[true, true, 2, 2, true, true], [true, true, 1, 2, true, false], [false, true, 5, 2, true, false],
  [true, false, 5, 2, true, false], [true, true, 5, 2, false, false], [true, true, 1, 1, true, true],
  [true, true, 1, 0, true, true], [true, true, 0, 0, true, false]];
for (const r of rules) check(HeartsPanel.skip_offered(r[0], r[1], r[2], r[3], r[4]) === r[5], `skip_offered(${r.slice(0, 5)}) ≠ ${r[5]}`);

const panel = load('res://scenes/ui/hearts_panel.tscn').instantiate();
check(panel instanceof HeartsPanel && panel.hearts_row === undefined, 'корень hearts_panel.tscn — HeartsPanel');
root.add_child(panel);
await frames(2);
check(!panel.visible && panel.hearts_row instanceof HeartsBar, 'закрыто при старте, ряд сердец — HeartsBar');
check(panel.ad_badge.texture && /ad\.png$/.test(panel.ad_badge.texture.resource_path) && panel.ad_badge.texture_filter === 4
  && panel.skip_badge.texture_filter === 4, 'значки рекламы');
check(panel.home_button.theme_type_variation === 'CardLink' && /home\.png$/.test(panel.home_button.icon.resource_path), '«В меню» — CardLink с home.png');

const is = (offer, note = '') => {
  const cont = offer === Offer.AD || offer === Offer.FREE || offer === Offer.STOCK;
  return panel.visible && panel.offer === offer && panel.note === note && !panel.busy
    && panel.continue_button.visible === cont && !panel.continue_button.disabled
    && panel.ad_badge.visible === (offer === Offer.AD) && !panel.restart_button.disabled
    && panel.restart_button.tone === (cont ? Tone.LIGHT : Tone.GREEN)
    && panel.restart_button.custom_minimum_size.equals(cont ? HeartsPanel.RESTART_MINOR : HeartsPanel.RESTART_MAIN)
    && (cont ? panel.restart_button.get_theme_font_size('font_size') === HeartsPanel.MINOR_FONT : true)
    && panel.text_label.text === tr(note || HeartsPanel.offer_text(offer)) && panel.title_label.text === tr('СЕРДЦА ЗАКОНЧИЛИСЬ');
};
const state = () => `окно ${panel.visible}, ${HeartsPanel.OFFER_KEYS[panel.offer]}, ждёт ${panel.busy}, «${panel.note}», «Продолжить» ${panel.continue_button.visible}, значок ${panel.ad_badge.visible}, тон «Заново» ${panel.restart_button.tone}`;

for (const o of [Offer.AD, Offer.FREE, Offer.NO_AD, Offer.STOCK]) { // STOCK — 21.7, сердце из запаса
  panel.open(o, 3);
  check(is(o) && panel.anim.current_animation === 'show' && panel.hearts_row.max_hearts === 3 && panel.hearts_row.left === 0
    && panel.hearts_row.visible && panel.hearts_row.custom_minimum_size.equals(HeartsBar.row_size(3)) && !panel.skip_button.visible,
  `${HeartsPanel.OFFER_KEYS[o]}: ${state()}`);
}
await frames(20);
check(Math.abs(panel.card.size.x - SettingsPanel.CARD_W) < 1 && panel.card.pivot_offset.equals(panel.card.size.mul(0.5)), `карточка ${panel.card.size}`);
panel.open(Offer.AD, 0);
check(!panel.hearts_row.visible, 'без предела сердец ряд скрыт');
panel.open(Offer.AD, 3);
// Пояснения после рекламы.
panel.set_note(HeartsPanel.NOTE_CLOSED);
check(is(Offer.AD, HeartsPanel.NOTE_CLOSED), `закрыл рекламу раньше: ${state()}`);
panel.set_note(HeartsPanel.NOTE_FAILED);
check(is(Offer.AD, HeartsPanel.NOTE_FAILED), `реклама не показалась: ${state()}`);
panel.open(Offer.NO_AD, 3);
check(is(Offer.NO_AD) && panel.note === '', 'новое окно — без прежнего пояснения');
// Пропустить уровень.
panel.open(Offer.NO_AD, 3, true);
check(panel.skip_button.visible && panel.skip_badge.visible, '«Пропустить уровень» есть');
panel.set_skip(false);
check(!panel.skip_button.visible, 'set_skip(false) прячет «Пропустить уровень»');
// Сигналы и щелчки.
panel.open(Offer.AD, 3, true);
const got = { cont: 0, restart: 0, home: 0, skip: 0 };
panel.continue_pressed.connect(() => got.cont++);
panel.restart_pressed.connect(() => got.restart++);
panel.home_pressed.connect(() => got.home++);
panel.skip_pressed.connect(() => got.skip++);
sounds.length = 0;
for (const b of [panel.continue_button, panel.restart_button, panel.home_button, panel.skip_button]) b.pressed.emit();
check(got.cont === 1 && got.restart === 1 && got.home === 1 && got.skip === 1 && sounds.length === 3 && sounds.every((s) => s === Audio.CLICK),
  `сигналы ${JSON.stringify(got)}, щелчков ${sounds.length} (у «Заново» — Game)`);
// Ждём рекламу.
panel.set_busy(true);
check([panel.continue_button, panel.restart_button, panel.home_button, panel.skip_button].every((b) => b.disabled), 'busy: кнопки выключены');
sounds.length = 0;
for (const k of ['_on_continue_pressed', '_on_restart_pressed', '_on_home_pressed', '_on_skip_pressed']) panel[k]();
check(got.cont === 1 && got.restart === 1 && got.home === 1 && got.skip === 1 && sounds.length === 0, 'busy: нажатия не проходят');
panel.set_busy(false);
check(is(Offer.AD), `после рекламы окно снова живое: ${state()}`);
panel.set_skip(false);
panel._on_skip_pressed();
check(got.skip === 1, 'без «Пропустить уровень» сигнала нет');
// Esc: окно не закрывается, событие поглощено.
const e = new InputEventKey(); e.keycode = KEY_ESCAPE; e.pressed = true;
root._handled = false;
panel._unhandled_input(e);
check(panel.visible && root.is_input_handled(), 'Esc не закрывает окно и не доходит до игры');
// Переводы и заголовок.
panel.open(Offer.AD, 3);
for (const lang of ['en', 'tr', 'ru', 'es', 'pt', 'fr', 'de', 'it']) {
  TranslationServer.set_locale(lang);
  await frames(2);
  const f = panel.title_label.get_theme_font('font'), title = tr('СЕРДЦА ЗАКОНЧИЛИСЬ');
  const s = SettingsPanel.title_size(f, title);
  check(is(Offer.AD) && panel.continue_button.subtitle === tr('+1 СЕРДЦЕ') && panel.title_label.get_theme_font_size('font_size') === s
    && (s === SettingsPanel.TITLE_MIN_SIZE || f.get_string_size(title, HORIZONTAL_ALIGNMENT_LEFT, -1, s).x + SettingsPanel.TITLE_OUTLINE
      <= SettingsPanel.CARD_W - 2 * SettingsPanel.CARD_PAD), `${lang}: «${panel.title_label.text}» ${s}, «${panel.text_label.text}»`);
  for (const id of [HeartsPanel.NOTE_CLOSED, HeartsPanel.NOTE_FAILED, HeartsPanel.NOTE_SKIP_CLOSED, ...[0, 1, 2, 3].map(HeartsPanel.offer_text)]) {
    check(lang === 'ru' ? tr(id) === id : tr(id) !== id, `${lang}: нет перевода «${id}»`);
  }
}
// Сессия 57: за купленные — подпись «СЕРДЕЦ: N» (N — запас, set_stock; продолжение его не списывает), не «+1 СЕРДЦЕ».
panel.set_stock(5);
panel.open(Offer.STOCK, 3);
for (const lang of ['en', 'tr', 'ru', 'es', 'pt', 'fr', 'de', 'it']) {
  TranslationServer.set_locale(lang);
  await frames(2);
  const sub = fmt(tr('СЕРДЕЦ: %d'), 5);
  check(is(Offer.STOCK) && panel.continue_button.subtitle === sub && /5/.test(sub)
    && (lang === 'ru' ? sub === 'СЕРДЕЦ: 5' : tr('СЕРДЕЦ: %d') !== 'СЕРДЕЦ: %d')
    && (lang === 'ru' || tr(HeartsPanel.offer_text(Offer.STOCK)) !== HeartsPanel.offer_text(Offer.STOCK)),
  `${lang}: STOCK — «${panel.continue_button.subtitle}», «${panel.text_label.text}»`);
}
TranslationServer.set_locale('ru');
await frames(2);
panel.set_stock(2);
check(panel.continue_button.subtitle === 'СЕРДЕЦ: 2' && panel.text_label.text === 'Продолжай с того же места на купленных сердцах',
  `запас сменился при открытом окне — подпись сразу (${panel.continue_button.subtitle})`);
panel.set_offer(Offer.AD);
check(panel.continue_button.subtitle === '+1 СЕРДЦЕ', `за рекламу — снова «+1 СЕРДЦЕ» (${panel.continue_button.subtitle})`);
panel.set_stock(0);
panel.close();
check(!panel.visible && !panel.busy, 'close()');

console.log(`hearts_panel: ok ${ok}, bad ${bad}`);
process.exit(bad ? 1 : 0);
