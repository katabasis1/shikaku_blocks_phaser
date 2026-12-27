// HudHeader (scenes/game/hud_header.gd) из настоящей сцены игры (game.tscn; game.gd ещё не перенесён — шапку
// переносим в свой узел): разряды счёта ru / en / tr, шрифт / обводка / тень заголовка и счёта, места строк из
// configure, строка «звезда + число» по центру, тень звезды (TexShadow), ужатие длинного заголовка, перевод
// «УРОВЕНЬ N». Ожидания — selftest._test_header.
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB, Control, HORIZONTAL_ALIGNMENT_LEFT } from '../src/gd/control.js';
import { Vector2, Rect2, gdRound } from '../src/gd/math.js';
import { Color } from '../src/core/color.js';
import { TranslationServer, tr, fmt } from '../src/core/i18n.js';
import { GameState } from '../src/autoload/game_state.js';
import { Palette } from '../src/scripts/palette.js';
import { HudHeader } from '../src/scenes/game/hud_header.js';
import { TexShadow } from '../src/scripts/tex_shadow.js';

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } };
const near = (a, b, e = 1e-4) => Math.abs(a - b) < e;
const root = new Window(); SceneTree.root = root; root._inside = true;
ThemeDB.project = load('res://theme/main_theme.tres');
GameState.init();
const tick = async (dt = 1 / 60) => { SceneTree.frame(dt); for (let i = 0; i < 4; i++) await null; };

// Разряды.
const nb = '\u00A0';
TranslationServer.set_locale('ru');
check(HudHeader.format_score(2340) === '2' + nb + '340' && HudHeader.format_score(999) === '999'
  && HudHeader.format_score(1234567) === `1${nb}234${nb}567` && HudHeader.format_score(0) === '0' && HudHeader.format_score(-1500) === `-1${nb}500`,
  `разряды ru: ${HudHeader.format_score(2340)} ${HudHeader.format_score(1234567)}`);
TranslationServer.set_locale('en');
check(HudHeader.format_score(2340) === '2,340', 'разряды en');
TranslationServer.set_locale('tr');
check(HudHeader.format_score(1000) === '1.000', 'разряды tr');
for (const [loc, want] of [['es', '12.345'], ['pt', '12.345'], ['fr', '12' + nb + '345'], ['de', '12.345'], ['it', '12.345']]) { // сессия 26
  TranslationServer.set_locale(loc);
  check(HudHeader.format_score(12345) === want, `разряды ${loc}: ${HudHeader.format_score(12345)}`);
}
TranslationServer.set_locale('ru');

const game = load('res://scenes/game/game.tscn').instantiate();
root.add_child(game);
await tick();
const h = game.get_node('Content/TopBar/Header');
check(h instanceof HudHeader, 'скрипт шапки подключён');
const holder = new Control(); root.add_child(holder);
h.get_parent().remove_child(h);
holder.add_child(h);
h.size = new Vector2(456, 120);
await tick();
for (const [ts, ss, ty, sy] of [[50, 38, 34, 88], [44, 34, 30, 80]]) {
  const tag = `раскладка ${ts}/${ss}`;
  h.configure(ts, ss, ty, sy);
  h.show_values(7, 2340);
  await tick();
  check(h.level_label.text === fmt(tr('УРОВЕНЬ %d'), 7) && h.score_label.text === HudHeader.format_score(2340), `${tag}: тексты`);
  check(h.level_label.get_theme_font_size('font_size') === ts && h.score_label.get_theme_font_size('font_size') === ss, `${tag}: размеры`);
  check(h.score_label.get_theme_color('font_color').is_equal_approx(Palette.SCORE || new Color(1, 0.894, 0.361)), `${tag}: цвет счёта`);
  for (const [lab, fs, o, s, a] of [[h.level_label, ts, HudHeader.TITLE_OUTLINE, HudHeader.TITLE_SHADOW, HudHeader.TITLE_SHADOW_ALPHA],
    [h.score_label, ss, HudHeader.SCORE_OUTLINE, HudHeader.SCORE_SHADOW, HudHeader.SCORE_SHADOW_ALPHA]]) {
    const sh = lab.get_theme_color('font_shadow_color');
    check(lab.get_theme_constant('outline_size') === gdRound(2 * o * fs) && lab.get_theme_constant('shadow_outline_size') === gdRound(2 * o * fs)
      && lab.get_theme_color('font_outline_color').is_equal_approx(Palette.INK) && lab.get_theme_constant('shadow_offset_y') === gdRound(s * fs)
      && new Color(sh.r, sh.g, sh.b).is_equal_approx(Palette.DEEP) && near(sh.a, a), `${tag}: обводка/тень ${lab.name}`);
  }
  const tc = h.level_label.position.add(h.level_label.size.mul(0.5));
  const sc_y = h.score_label.position.y + h.score_label.size.y * 0.5;
  check(Math.abs(tc.y - ty) < 1 && Math.abs(sc_y - sy) < 1 && Math.abs(tc.x - h.size.x * 0.5) < 1, `${tag}: заголовок ${tc}, счёт y ${sc_y}`);
  const star = h.star;
  const row_l = star.position.x - HudHeader.STAR_X * ss, row_r = h.score_label.position.x + h.score_label.size.x;
  check(star.position.x + star.size.x <= h.score_label.position.x + 1 && Math.abs((row_l + row_r) * 0.5 - h.size.x * 0.5) < 1.5,
    `${tag}: строка счёта ${row_l.toFixed(1)}…${row_r.toFixed(1)}`);
  check(star.size.is_equal_approx(Vector2.ONE.mul(HudHeader.STAR_W * ss / HudHeader.STAR_FIT)), `${tag}: звезда ${star.size}`);
  const sc = star.position.y + star.size.y * 0.5;
  check(near(sc, sy - HudHeader.STAR_RISE * ss, 1e-3), `${tag}: звезда выше середины строки на STAR_RISE`);
  const tsh = h.star_shadow, tm = tsh && tsh.material;
  check(tsh instanceof TexShadow && tsh.get_parent() === star && tsh.show_behind_parent && tm && tm.get_shader_parameter('src') === star.texture
    && near(tsh.offset.y, 0.14 * HudHeader.STAR_R * ss) && near(tsh.blur, 0.18 * HudHeader.STAR_R * ss) && near(tsh.get_strength(), HudHeader.STAR_SHADOW_ALPHA)
    && tsh.position.x <= 0 && tsh.position.y <= 0 && tsh.position.x + tsh.size.x >= star.size.x && tsh.position.y + tsh.size.y >= star.size.y,
    `${tag}: тень звезды`);
}
// Длинный заголовок ужимается по ширине (с обводкой), не мельче TITLE_MIN_SIZE.
h.configure(50, 38, 34, 88);
h.show_values(123456789, 987654321);
await tick();
const fts = h.level_label.get_theme_font_size('font_size');
const tw = h.level_label.get_theme_font('font').get_string_size(h.level_label.text, HORIZONTAL_ALIGNMENT_LEFT, -1, fts).x;
check(fts < 50 && fts >= HudHeader.TITLE_MIN_SIZE && tw + 2 * HudHeader.TITLE_OUTLINE * fts <= h.size.x + 1, `длинный заголовок: ${fts}, ширина ${tw}`);
h.size = new Vector2(120, 120);
await tick();
check(h.fitted_title_size() === HudHeader.TITLE_MIN_SIZE, 'узкая шапка — предел TITLE_MIN_SIZE');
// Свой заголовок (задача дня).
h.size = new Vector2(456, 120);
h.show_values(1, 0, 'ЗАДАЧА ДНЯ');
check(h.level_label.text === 'ЗАДАЧА ДНЯ' && h.score_label.text === '0', 'свой заголовок');
// Перевод: по-английски «LEVEL N».
TranslationServer.set_locale('en');
h.show_values(12, 1500);
check(h.level_label.text === fmt(tr('УРОВЕНЬ %d'), 12) && h.level_label.text !== 'УРОВЕНЬ 12' && h.score_label.text === '1,500',
  `en: «${h.level_label.text}», «${h.score_label.text}»`);
TranslationServer.set_locale('ru');
game.free(); holder.free();
await tick();
console.log(`hud_header: ok ${ok}, bad ${bad}`);
if (bad) process.exit(1);
