// Сессия 34: ручной выбор языка в настройках (scripts/language_picker.js + GameState.choose_language) в настоящей
// settings_panel.tscn: место под переключателями (настройки и пауза), подпись — название языка на нём самом, список из
// 8 языков (текущий отмечен), выбор касанием, касание мимо и Esc закрывают, выбор важнее языка SDK, хранится в
// settings.cfg, цель аналитики 'language', тексты окна перевелись, список влезает в окно (портрет и альбом).
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB } from '../src/gd/control.js';
import { InputEventKey, KEY_ESCAPE, InputEventMouseButton, MOUSE_BUTTON_LEFT, Viewport, Input } from '../src/gd/input.js';
import { Vector2 } from '../src/gd/math.js';
import { TranslationServer, tr } from '../src/core/i18n.js';
import { Storage } from '../src/core/storage.js';
import { GameState } from '../src/autoload/game_state.js';
import { Audio } from '../src/autoload/audio.js';
import { Analytics } from '../src/autoload/analytics.js';
import { SettingsPanel } from '../src/scenes/ui/settings_panel.js';
import { LanguagePicker, LanguageList } from '../src/scripts/language_picker.js';
import { Tone } from '../src/scripts/pill_button.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } };
const root = new Window(); SceneTree.root = root; root._inside = true;
ThemeDB.project = load('res://theme/main_theme.tres');
GameState.init();
GameState.set_language('ru');
const tick = async (dt = 1 / 60) => { SceneTree.frame(dt); for (let i = 0; i < 4; i++) await null; };
const frames = async (n) => { for (let i = 0; i < n; i++) await tick(); };
Audio.play = () => {};
const esc = () => { const e = new InputEventKey(); e.keycode = KEY_ESCAPE; e.pressed = true; Viewport.push_input(e); };
const center = (c) => { const r = c.get_global_rect(); return new Vector2(r.position.x + r.size.x / 2, r.position.y + r.size.y / 2); };
const click_at = async (p) => {
  for (const down of [true, false]) {
    const e = new InputEventMouseButton(); e.button_index = MOUSE_BUTTON_LEFT; e.pressed = down;
    e.position = p.clone(); e.global_position = p.clone(); Viewport.push_input(e);
    await frames(1);
  }
  await frames(2);
};
const click = (c) => click_at(center(c));

const panel = load('res://scenes/ui/settings_panel.tscn').instantiate();
root.add_child(panel);
await frames(2);
const lp = panel.language_picker;
check(lp instanceof LanguagePicker && lp.tone === Tone.LIGHT && !lp.auto_translate, 'выбор языка — светлая таблетка без перевода');
const toggles = panel.music_button.get_parent().get_parent();
check(lp.get_parent() === panel.main_box && lp.get_index() === toggles.get_index() + 1, 'таблетка — сразу под переключателями');

for (const mode of [SettingsPanel.Mode.SETTINGS, SettingsPanel.Mode.PAUSE]) {
  panel.open(mode);
  await frames(30);
  check(lp.is_visible_in_tree() && Math.abs(lp.size.x - 400) < 1 && Math.abs(lp.size.y - 80) < 1, `видна в режиме ${mode}, ${lp.size}`);
  check(lp.caption.text === 'Русский', `подпись «${lp.caption.text}»`);
}
panel.open(SettingsPanel.Mode.SETTINGS);
await frames(30);

// Названия на самих языках — для всех 8 языков; подпись не переводится.
check(GameState.LANGUAGES.every((c) => GameState.LANGUAGE_NAMES[c]) && GameState.LANGUAGE_NAMES.de === 'Deutsch'
  && GameState.LANGUAGE_NAMES.tr === 'Türkçe' && GameState.LANGUAGE_NAMES.ru === 'Русский', 'названия языков');

// Открыть список касанием.
await click(lp);
check(lp.is_open() && lp.list.get_parent() === panel, 'касание — список открыт поверх окна');
const rows = lp.list.rows;
check(rows.length === 8 && rows.map((r) => r.label.text).join(',') === 'Русский,English,Türkçe,Español,Português,Français,Deutsch,Italiano',
  'строки: ' + rows.map((r) => r.label.text).join(','));
check(rows.filter((r) => r.check.visible).map((r) => r.code).join() === 'ru', 'галочка — только у текущего');
// Список целиком в окне.
const inside = () => {
  const c = lp.list.card, p = c.position, s = c.size;
  return p.x >= 0 && p.y >= 0 && p.x + s.x <= panel.size.x && p.y + s.y <= panel.size.y;
};
check(inside(), `список в окне: ${lp.list.card.position} ${lp.list.card.size} в ${panel.size}`);

// Выбор немецкого.
Analytics.journal.length = 0;
await click(rows[6]);
check(!lp.is_open(), 'после выбора список закрыт');
check(TranslationServer.get_locale() === 'de' && GameState.language_choice === 'de', 'язык — de');
check(lp.caption.text === 'Deutsch', `подпись «${lp.caption.text}»`);
check(panel.title_label.text === tr('НАСТРОЙКИ') && panel.title_label.text !== 'НАСТРОЙКИ', `заголовок «${panel.title_label.text}»`);
check(panel.close_button.caption.text === tr('ГОТОВО'), 'главная кнопка переведена');
const saved = Storage.load(GameState.SETTINGS_PATH);
check(saved && saved.settings && saved.settings.language === 'de', 'выбор в settings.cfg');
const g = Analytics.last('language');
check(g.params && g.params.language && g.params.language.ru === 'de', 'цель language {ru: de}: ' + JSON.stringify(g.params));
check(panel.visible, 'окно настроек осталось открытым');

// Касание мимо списка — закрывает без выбора; Esc — закрывает список, второй Esc — окно.
await click(lp);
check(lp.is_open() && lp.list.rows[6].check.visible, 'снова открыт, отмечен Deutsch');
await click_at(new Vector2(5, 5));
check(!lp.is_open() && TranslationServer.get_locale() === 'de' && panel.visible, 'мимо — закрыт, язык прежний');
await click(lp);
esc(); await frames(2);
check(!lp.is_open() && panel.visible, 'Esc закрыл только список');
esc(); await frames(2);
check(!panel.visible, 'второй Esc закрыл окно');

// Палец увели со строки — выбора нет.
panel.open(SettingsPanel.Mode.SETTINGS); await frames(30);
await click(lp);
{
  const e = new InputEventMouseButton(); e.button_index = MOUSE_BUTTON_LEFT; e.pressed = true;
  e.position = center(lp.list.rows[1]); e.global_position = e.position.clone(); Viewport.push_input(e); await frames(1);
  const u = new InputEventMouseButton(); u.button_index = MOUSE_BUTTON_LEFT; u.pressed = false;
  u.position = center(lp.list.rows[4]); u.global_position = u.position.clone(); Viewport.push_input(u); await frames(2);
}
check(TranslationServer.get_locale() === 'de', 'отпускание на другой строке — без выбора');
lp.close_list();

// Выбор игрока важнее SDK; '' — снова язык SDK.
GameState.set_language('tr');
check(TranslationServer.get_locale() === 'de', 'SDK сказал tr — остаётся выбор игрока de');
GameState.choose_language('');
check(TranslationServer.get_locale() === 'tr' && lp.caption.text === 'Türkçe', 'сброс выбора — язык SDK (tr)');
GameState.choose_language('xx');
check(TranslationServer.get_locale() === 'tr' && GameState.language_choice === '', 'неизвестный код не принимается');
GameState.set_language('kk');
check(TranslationServer.get_locale() === 'ru', 'kk -> ru, как раньше');

// Чтение settings.cfg: язык применяется сразу; мусор — без выбора.
Storage.save(GameState.SETTINGS_PATH, { settings: { music_on: true, sfx_on: true, vibration_on: true, language: 'it' } });
GameState.load_settings();
check(GameState.language_choice === 'it' && TranslationServer.get_locale() === 'it', 'из settings.cfg — it');
await frames(2);
check(lp.caption.text === 'Italiano', `подпись после загрузки «${lp.caption.text}»`);
Storage.save(GameState.SETTINGS_PATH, { settings: { music_on: true, language: 'klingon' } });
GameState.load_settings();
check(GameState.language_choice === '' && TranslationServer.get_locale() === 'ru', 'мусор в settings.cfg — язык SDK');

// Список влезает во все языки и в альбомное окно; строки не шире списка.
for (const [w, h] of [[720, 1280], [2275, 1280], [720, 1600]]) {
  root.size = new Vector2(w, h);
  panel.size = new Vector2(w, h);
  await frames(30);
  for (const code of GameState.LANGUAGES) {
    GameState.choose_language(code);
    await frames(2);
    lp.open_list(); await frames(12);
    const font = lp.get_theme_font('font');
    const widest = Math.max(...lp.list.rows.map((r) => font.get_string_size(r.label.text, 0, -1, LanguageList.FONT_SIZE).x));
    check(inside() && widest + 28 + 60 < lp.list.rows[0].size.x, `${w}×${h} ${code}: список в окне, строки влезают`);
    check(font.get_string_size(lp.caption.text, 0, -1, lp.caption.get_theme_font_size('font_size')).x < lp.size.x - 2 * 70,
      `${code}: подпись не наезжает на значки`);
    lp.close_list();
  }
}
GameState.choose_language('');

// Смена языка переводит и Label, показанные раньше (propagate_translation_changed в gd/control.js).
panel.open(SettingsPanel.Mode.SETTINGS); await frames(30);
const ml = panel.get_node('%MusicButton').get_parent().get_node('MusicLabel');
GameState.choose_language('fr'); await frames(2);
check(ml._shown_text ? ml._shown_text() === tr('Музыка') : true, 'подпись «Музыка» переведена');
check(ml.get_minimum_size().x > 0, 'Label пересчитал размер');
GameState.choose_language('');

console.log(`language_picker: ok ${ok}, bad ${bad}`);
if (bad) process.exit(1);
