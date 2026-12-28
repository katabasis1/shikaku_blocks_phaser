// Toast (scenes/ui/toast.gd), TutorialHand (scenes/ui/tutorial_hand.gd), Confetti (scripts/confetti.gd) и
// WinBackdrop (scenes/game/win_backdrop.gd) из настоящей сцены игры (game.tscn; места
// берём у GameLayout). Ожидания — selftest._test_toast, _test_win (фон победы), _test_quality (число конфетти).
import '../src/res_index.js';
import '../src/scripts_index.js';
import { load } from '../src/gd/resources.js';
import { SceneTree } from '../src/gd/node.js';
import { Window } from '../src/gd/scene.js';
import { ThemeDB, Control, HORIZONTAL_ALIGNMENT_LEFT } from '../src/gd/control.js';
import { AUTOWRAP_OFF } from '../src/gd/text.js';
import { Vector2, Rect2, gdRound } from '../src/gd/math.js';
import { Color } from '../src/core/color.js';
import { TranslationServer, tr } from '../src/core/i18n.js';
import { GameState } from '../src/autoload/game_state.js';
import { Quality } from '../src/autoload/quality.js';
import { GameLayout } from '../src/scripts/game_layout.js';
import { Juice } from '../src/scenes/game/juice.js';
import { Toast } from '../src/scenes/ui/toast.js';
import { TutorialHand } from '../src/scenes/ui/tutorial_hand.js';
import { WinBackdrop } from '../src/scenes/game/win_backdrop.js';
import { Confetti } from '../src/scripts/confetti.js';
import { register_script as __reg } from '../src/gd/scene.js';
import { Control as __Control } from '../src/gd/control.js';
// game.gd уже перенесён (Game, tests/game.test.mjs), а здесь компоненты проверяются отдельно: корень game.tscn —
// пустой Control без скрипта игры, её место занимает заглушка ниже.
__reg('res://scenes/game/game.gd', class GameStub extends __Control { static _gd_class = 'Control'; });

let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL', m); } return c; };
const near = (a, b, e = 1e-4) => Math.abs(a - b) < e;
const root = new Window(); SceneTree.root = root; root._inside = true;
ThemeDB.project = load('res://theme/main_theme.tres');
GameState.init();
const tick = async (dt = 1 / 60) => { SceneTree.frame(dt); for (let i = 0; i < 4; i++) await null; };
const wait = async (sec) => { for (let t = 0; t < sec; t += 1 / 60) await tick(); };

const game = load('res://scenes/game/game.tscn').instantiate();
root.add_child(game);
await tick();

// --- Toast ------------------------------------------------------------------------------------------------
const t = game.get_node('%Toast');
check(t instanceof Toast, 'скрипт Toast подключён');
const sb = t.get_theme_stylebox('panel');
if (check(sb != null && sb.bg_color != null, 'у Toast стиль не StyleBoxFlat')) {
  check(sb.bg_color.a >= 0.85 && sb.bg_color.get_luminance() < 0.15, `капсула не тёмная или не плотная: ${sb.bg_color}`);
  check(sb.border_width_left === 0 && sb.border_width_right === 0 && sb.border_width_bottom === 0
    && sb.border_width_top <= 2 && sb.border_color.r < 0.6, 'у капсулы рамка');
  check(sb.shadow_size >= 8 && sb.shadow_offset.y > 0 && sb.shadow_color.a > 0.2, 'у капсулы нет мягкой тени вниз');
  check(sb.corner_radius_top_left * 2 >= Math.trunc(sb.get_minimum_size().y + 40.0), `капсула не круглая (${sb.corner_radius_top_left})`);
}
const label = t.get_node('ToastLabel');
const font = label.get_theme_font('font');
const fs = label.get_theme_font_size('font_size');
check(label.theme_type_variation === 'ToastText' && label.autowrap_mode === AUTOWRAP_OFF && font != null && fs === 30
  && label.get_theme_color('font_color').is_equal_approx(Color.WHITE), 'текст сообщения не ToastText (30, белый, AUTOWRAP_OFF)');
// Тексты-образцы для проверки капсулы (сессия 21: сообщений игры словами больше нет — ошибки, урок сердец и
// отказ от рекламы показываются без текста; сам Toast остался). Длины — как у бывших сообщений на трёх языках.
const SAMPLES = {
  ru: ['Сообщение средней длины для проверки', 'Длинное сообщение: делится на две строки',
    'Число %d: короткий текст', 'Ещё одно сообщение — с тире посередине строки'],
  en: ['A medium-length message for testing', 'A long message: it splits into two lines',
    'Number %d: short text', 'One more message — with a dash in the middle'],
  tr: ['Test için orta uzunlukta bir mesaj', 'Uzun bir mesaj: iki satıra bölünür',
    'Sayı %d: kısa metin', 'Bir mesaj daha — satırın ortasında tire ile'],
  // сессия 26
  es: ['Un mensaje de longitud media para probar', 'Un mensaje largo: se divide en dos líneas',
    'Número %d: texto corto', 'Otro mensaje más — con un guion en medio'],
  pt: ['Uma mensagem de tamanho médio para teste', 'Uma mensagem longa: divide em duas linhas',
    'Número %d: texto curto', 'Mais uma mensagem — com travessão no meio'],
  fr: ['Un message de longueur moyenne à tester', 'Un long message\u00a0: il tient sur deux lignes',
    'Nombre %d\u00a0: texte court', 'Encore un message — avec un tiret au milieu'],
  // сессия 30
  de: ['Eine mittellange Nachricht zum Testen', 'Eine lange Nachricht: passt auf zwei Zeilen',
    'Zahl %d: kurzer Text', 'Noch eine Nachricht — mit Strich in der Mitte'],
  it: ['Un messaggio di media lunghezza da provare', 'Un messaggio lungo: si divide in due righe',
    'Numero %d: testo breve', 'Ancora un messaggio — con un trattino in mezzo'],
};
const line_h = font.get_height(fs);
const pad = sb.get_minimum_size();
const ls = label.get_theme_constant('line_spacing');
for (const screen of [new Vector2(720, 1280), new Vector2(2276, 1280)]) {
  const land = GameLayout.pick(screen, false);
  const L = GameLayout.compute(screen, land);
  const tag = land ? 'альбом' : 'портрет';
  const area = new Rect2(L.toast.x, L.toast.y, L.toast.w, L.toast.h);
  t.place(area);
  check(near(t.text_room(), area.size.x - pad.x), `${tag}: место текста ${t.text_room()}`);
  let widest = 0;
  for (const lang of ['ru', 'en', 'tr', 'es', 'pt', 'fr', 'de', 'it']) {
    TranslationServer.set_locale(lang);
    for (const msg of SAMPLES[lang]) {
      let text = msg;
      if (text.includes('%d')) text = text.replace('%d', '12');
      t.show_text(text);
      const lines = t.shown_text().split('\n');
      const r = new Rect2(t.position, t.size);
      widest = Math.max(widest, Math.trunc(r.size.x));
      const want_h = lines.length * line_h + (lines.length - 1) * ls + pad.y;
      check(lines.length <= 2 && t.shown_text().replaceAll('\n', ' ') === text, `${tag} (${lang}): «${text}» — ${lines.length} строки`);
      for (const ln of lines) {
        check(font.get_string_size(ln, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x <= t.text_room() + 0.5 && !ln.startsWith('—'),
          `${tag} (${lang}): строка «${ln}» шире места или с тире`);
      }
      check(r.size.x <= area.size.x + 0.5 && Math.abs(r.get_center().x - area.get_center().x) <= 1.0
        && Math.abs(r.end.y - area.end.y) <= 1.0 && r.position.y >= area.position.y - 0.5 && Math.abs(r.size.y - want_h) <= 2.0,
        `${tag} (${lang}): капсула «${text}» ${r.position}+${r.size}, место ${area.position}+${area.size} (высота ${want_h})`);
    }
  }
  TranslationServer.set_locale('ru');
  t.show_text('OK');
  check(t.size.x < 200.0 && t.size.x < widest - 200, `${tag}: ширина не по тексту («OK» — ${t.size.x}, самое широкое ${widest})`);
}
TranslationServer.set_locale('ru');
const two = Toast.balance_lines('Дальше — сам! Ошибки больше не подсвечиваются', font, fs, t.text_room());
check(two === 'Дальше — сам!\nОшибки больше не подсвечиваются', `разбивка не по концу предложения: ${two.replace('\n', ' / ')}`);
const dash = Toast.balance_lines('Всё ещё тупик — отмени ещё ход', font, fs, 380.0);
check(dash.split('\n').length === 2 && !dash.includes('\n—'), `строка начинается с тире: ${dash.replace('\n', ' / ')}`);
// Смена места при показе: капсула переразбита и на новом месте.
t.place(GameLayout.compute(new Vector2(720, 1280), false).toast);
t.show_text(SAMPLES.ru[1]);
check(t.shown_text().split('\n').length === 2, `образец длинного сообщения не в две строки: ${t.shown_text()}`);
const a2o = GameLayout.compute(new Vector2(2276, 1280), true).toast, a2 = new Rect2(a2o.x, a2o.y, a2o.w, a2o.h);
t.place(a2);
const r2 = new Rect2(t.position, t.size);
check(Math.abs(r2.get_center().x - a2.get_center().x) <= 1.0 && Math.abs(r2.end.y - a2.end.y) <= 1.0, 'после смены раскладки капсула не на месте');
// Появление, «тычок», уход, скрытие по времени.
t.dismiss();
await wait(Toast.FADE_OUT + 0.1);
check(!t.visible, 'сообщение не скрылось');
t.show_text('A');
check(t.is_shown() && t.scale.x < 1.0 && t.modulate.a < 0.5, 'появление не с ×0.9 и прозрачности');
await wait(Toast.POP_TIME + 0.1);
check(near(t.modulate.a, 1.0) && t.scale.is_equal_approx(Vector2.ONE), `сообщение не проявилось до конца: ${t.modulate.a} ${t.scale}`);
t.show_text('B');
check(t.scale.x > 1.0 && near(t.modulate.a, 1.0), 'новый текст на видимом — без «тычка»');
t.dismiss();
check(t.visible && !t.is_shown(), 'уход не плавный');
await wait(Toast.FADE_OUT + 0.1);
check(!t.visible && t.scale.is_equal_approx(Vector2.ONE), 'сообщение не ушло');
t.show_text('C', 0.2);
await wait(0.2 + Toast.FADE_OUT + 0.15);
check(!t.visible, 'сообщение с duration не скрылось само');

// --- TutorialHand -----------------------------------------------------------------------------------------
const hand = game.get_node('%TutorialHand');
check(hand instanceof TutorialHand && !hand.visible && hand.hand && hand.ring, 'рука обучения: скрипт, Hand, Ring, скрыта');
let arrived = 0, finished = 0;
hand.arrived.connect(() => arrived++);
hand.finished.connect(() => finished++);
const from = new Vector2(200, 900), to = new Vector2(400, 500);
hand.play(from, to, 1);
check(hand.visible && hand.is_playing() && hand.position.is_equal_approx(hand.get_parent().get_global_transform().affine_inverse().xform(from)),
  `рука в начале жеста: ${hand.position}`);
const T = TutorialHand;
const t_arrive = T.FADE_TIME + (2 * T.TAP_TIME + T.TAP_PAUSE) + T.TAP_TIME + T.MOVE_TIME;
await wait(T.FADE_TIME + T.TAP_TIME * 0.5);
check(hand.hand.scale.x < 1.0, 'нажатие (поворот) не сжимает руку');
check(hand.ring.modulate.a === 0.0 || hand.ring.modulate.a > 0.0, 'кольцо есть');
await wait(t_arrive - (T.FADE_TIME + T.TAP_TIME * 0.5) + 0.05);
check(arrived === 1 && hand.position.distance_to(hand.get_parent().get_global_transform().affine_inverse().xform(to)) < 0.5,
  `рука не донесла блок (arrived ${arrived}, ${hand.position})`);
await wait(T.TAP_TIME + T.HOLD_TIME + T.FADE_TIME * 1.25 + 0.1);
check(finished === 1 && !hand.visible, `жест не закончился (finished ${finished})`);
hand.tap(new Vector2(100, 100), 2);
await wait(0.3);
hand.stop();
check(!hand.visible && !hand.is_playing() && hand.ring.modulate.a === 0.0, 'stop() не спрятал руку');
await wait(2.0);
check(finished === 1, 'после stop() пришёл finished');
hand.tap(new Vector2(100, 100), 2);
await wait(T.FADE_TIME + 2 * (2 * T.TAP_TIME + T.TAP_PAUSE) + T.FADE_TIME * 1.25 + 0.1);
check(finished === 2 && arrived === 1, `tap: finished ${finished}, arrived ${arrived}`);

// --- WinBackdrop и Confetti -----------------------------------------------------------------------------
const bd = game.get_node('%WinBackdrop');
check(bd instanceof WinBackdrop && !bd.visible && bd.rays && bd.confetti instanceof Confetti, 'фон победы: скрипт, Rays, Confetti, скрыт');
check(bd.rays.material && bd.rays.material.shader === WinBackdrop.SHADER && WinBackdrop.SHADER != null, 'лучи — шейдер win_rays');
await tick();
const center = new Vector2(360, 600), board = new Vector2(1040, 600);
bd.play(center, board);
check(bd.visible && bd.rays.modulate.a === 0.0 && !bd.confetti.is_active(), 'play: лучи с нуля, конфетти ещё нет');
const m = bd.rays.material;
check(m.get_shader_parameter('center').is_equal_approx(center) && near(m.get_shader_parameter('radius'), WinBackdrop.RAYS_RADIUS * 2.0)
  && m.get_shader_parameter('glow_radius').is_equal_approx(new Vector2(590, 370)) && m.get_shader_parameter('rect_size').is_equal_approx(bd.size),
  'параметры шейдера лучей');
bd.set_center(center, new Vector2(300, 300));
check(near(m.get_shader_parameter('radius'), WinBackdrop.RAYS_RADIUS), 'малое поле — радиус лучей как в кадре');
await wait(WinBackdrop.CONFETTI_DELAY + 0.05);
check(bd.confetti.is_active() && bd.confetti.parts.length === bd.confetti.default_count(), `залп конфетти: ${bd.confetti.parts.length}`);
check(bd.confetti.parts.every((p) => p.pos.distance_to(center) < Confetti.SPEED.y * 0.07), "конфетти — из центра поля");
await wait(WinBackdrop.FADE_IN);
check(near(bd.rays.modulate.a, 1.0), `лучи проявились: ${bd.rays.modulate.a}`);
check(bd.confetti.parts.length <= bd.confetti.default_count(), `обычный уровень — один залп: ${bd.confetti.parts.length}`);
const up = bd.confetti.parts.filter((p) => p.vel.y < 0).length;
check(up > 0, 'конфетти летят вверх');
check(SceneTree.get_nodes_in_group('confetti').includes(bd.confetti), 'конфетти в группе confetti (FpsMeter)');
bd.confetti.queue_redraw();
await tick();
bd.stop();
check(!bd.visible && !bd.confetti.is_active(), 'stop: фон и конфетти убраны');
// 22.4 (сессия 59): коронный уровень — через CROWN_DELAY второй, золотой залп поверх первого.
{
  bd.play(center, board, true);
  await wait(WinBackdrop.CONFETTI_DELAY + 0.05);
  const first = bd.confetti.parts.length;
  check(first === bd.confetti.default_count(), `корона: первый залп ${first}`);
  await wait(WinBackdrop.CROWN_DELAY);
  const gold = bd.confetti.parts.filter((p) => WinBackdrop.CROWN_COLORS.some((g) => g.is_equal_approx(p.color.withAlpha ? p.color.withAlpha(1) : p.color))).length;
  check(bd.confetti.parts.length > first + bd.confetti.default_count() * 0.5 && gold > bd.confetti.default_count() * 0.5,
    `корона: второй залп — кусочков ${bd.confetti.parts.length}, золотых ${gold}`);
  bd.stop();
  check(!bd.visible && !bd.confetti.is_active(), 'корона: stop убирает оба залпа');
}
// Кусочки гаснут сами: жизнь не дольше LIFE.y.
bd.confetti.burst(center, 30);
for (let i = 0; i < 240; i++) bd.confetti.step(1 / 60);
check(!bd.confetti.is_active(), 'конфетти не погасли за 4 с');
// Текстуры: 4 штуки, мягкие — с полями побольше.
check(Confetti._textures.length === 4 && Confetti._tex_k.length === 4 && Confetti._tex_k[2].x > Confetti._tex_k[0].x, 'текстуры конфетти');
// Сколько кусочков: качество × confetti_share × «Меньше движения».
const cfg = Juice.shared_config();
for (const rm of [false, true]) {
  GameState.reduce_motion = rm;
  const k = Quality.particles() * cfg.confetti_share * (rm ? cfg.reduced_particles : 1);
  check(bd.confetti.default_count() === gdRound(Confetti.COUNT * k), `конфетти (${rm ? 'меньше движения' : 'обычно'}): ${bd.confetti.default_count()}`);
}
GameState.reduce_motion = false;
check(bd.confetti.default_count() === 70, `на высоком качестве 70 кусочков: ${bd.confetti.default_count()}`);

console.log(`win_ui: ok ${ok}, bad ${bad}`);
process.exit(bad ? 1 : 0);
