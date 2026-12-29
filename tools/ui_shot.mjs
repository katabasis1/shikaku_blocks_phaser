// Сессия 34: снимки окна настроек с выбором языка — проверить интерфейс глазами (не промо, только самопроверка).
// Нужна промо-сборка (ENTRY=tools/promo/entry.js OUT_DIR=dist_promo bun tools/build.mjs --debug) и /tmp/chrome/chromium.
//   node tools/ui_shot.mjs [--out /tmp/ui] [--lang ru,de] [--fmt phone,desktop] [--mode settings|pause]
// -> <out>/<fmt>_<lang>_<mode>_{closed,open}.png: окно настроек, затем с открытым списком языков.
// Сессия 40: --mode shop — меню с «МАГАЗИНОМ» и окно магазина (каталог подставлен; с сессии 44 цена — только текстом)
// -> <fmt>_<lang>_shop_{menu,open,owned,long}.png: меню; окно; «Без рекламы» куплено + итог; длинные цены и подменённая
// валюта (12 490 KZT, 199 MOCK, 1359 RUB; сессия 45 — RUB, как у живого Яндекса).
// В консоль — замеры настоящими шрифтами: название в колонке, описание, цена/«КУПЛЕНО» в кнопке, карточка в экране.
// Сессия 51: --mode hearts — купленные сердца «+N» у сердец на уровне (см. hearts_shots ниже).
// Сессия 53: --mode hearts_fit — подгонка «+N» под свободное место (сессия 52) настоящими шрифтами (см. hearts_fit ниже).
// Сессия 56: --mode hearts_out — окно «Сердца закончились» с «КУПИТЬ СЕРДЦА» (сессия 55; см. hearts_out ниже).
// Сессия 59: --mode map — 22.4: меню с прогрессом главы на «УРОВНЯХ» и карта с коронами у 10-х уровней (текущий L)
// -> <fmt>_<lang>_map_L{menu,map}.png для L из --levels (по умолчанию 13,20,58).
// Сессия 62: --mode chapter — окно «ГЛАВА N ПРОЙДЕНА!» поверх уровня -> <fmt>_<lang>_chapter_{c1,c7,again}.png: глава 1
// с наградой; глава 7 (длинное название); глава 10, награда уже была (без плашки). В консоль — тексты настоящими шрифтами.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { launch } from './promo/cdp.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIST = path.join(ROOT, process.env.DIST || 'dist_promo');
// mini (сессия 57) — окно 440×794 при плотности 1, как снимок игрока с рваной обводкой «КУПЛЕНО» (масштаб ~0.6).
const FORMATS = { phone: [1080, 1920], desktop: [1920, 1080], small: [720, 1280], wide: [2400, 1080], mini: [440, 794] };
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = arg('out', '/tmp/ui');
const langs = arg('lang', 'ru').split(',');
const fmts = arg('fmt', 'phone,desktop').split(',');
const mode = arg('mode', 'settings');
fs.mkdirSync(out, { recursive: true });

const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(DIST, path.normalize(p));
  if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  const ext = path.extname(f);
  res.writeHead(200, { 'Content-Type': { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json' }[ext] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
// Окно магазина (сессия 40): каталог как от ysdk_glue.js.
const SHOP_SETUP = `(() => { const S = window.__shikaku, Shop = window.__shop;
  Shop.catalog = new Map(); Shop.ready = false; Shop.pending = '';
  S.GameState.no_ads = false;
  Shop.on_catalog([
    { id: 'no_ads', title: 'Без рекламы', price: '99 RUB', value: '99', currency: 'RUB' },
    { id: 'hints_10', title: '10 подсказок', price: '49 RUB', value: '49', currency: 'RUB' },
    { id: 'hearts_5', title: '5 сердец', price: '29 RUB', value: '29', currency: 'RUB' }]);
  return Shop.is_open(); })()`;
// Замеры окна настоящими шрифтами (браузер меряет холстом): что не влезло — в список bad.
const SHOP_MEASURE = `(() => { const S = window.__shikaku, m = S.SceneTree.current_scene, p = m.shop_panel, bad = [], info = [];
  const w = (l, t) => l.get_theme_font('font').get_string_size(t, 0, -1, l.get_theme_font_size('font_size')).x;
  const card = p.card.get_global_rect(); const vp = p.get_global_rect();
  if (card.position.y < vp.position.y || card.end.y > vp.end.y || card.position.x < vp.position.x || card.end.x > vp.end.x) bad.push('карточка вне экрана');
  for (const [id, r] of p.rows) { if (!r.row.visible) continue;
    const tw = w(r.title, r.title.text); info.push(id + ' «' + r.title.text + '» ' + tw.toFixed(0) + '/' + r.title.size.x + ' @' + r.title.get_theme_font_size('font_size'));
    if (tw > r.title.size.x + 0.5) bad.push(id + ': название ' + tw.toFixed(0) + ' > ' + r.title.size.x);
    if (r.stock.visible && w(r.stock, r.stock.text) > r.stock.size.x + 0.5) bad.push(id + ': запас');
    const b = r.price; if (b.visible) { const cap = b.caption, cw = w(cap, cap.text);
      const left = cap.position.x + (cap.size.x - cw) / 2, right = left + cw;
      info.push('  цена «' + cap.text + '» ' + cw.toFixed(0) + ' @' + cap.get_theme_font_size('font_size') + ' от ' + left.toFixed(0) + ' до ' + right.toFixed(0) + ' / ' + b.size.x);
      if (left < 8 || right > b.size.x - 8) bad.push(id + ': цена «' + cap.text + '» ' + left.toFixed(0) + '…' + right.toFixed(0)); }
    if (r.owned.visible && w(r.owned, r.owned.text) > r.owned.size.x - 24) bad.push(id + ': КУПЛЕНО ' + w(r.owned, r.owned.text).toFixed(0) + ' @' + r.owned.get_theme_font_size('font_size'));
    const rr = r.row.get_global_rect(); if (!card.encloses(rr)) bad.push(id + ': строка вне карточки'); }
  if (w(p.title_label, p.title_label.text) > p.title_label.size.x) bad.push('заголовок');
  info.push('карточка ' + card.position.y.toFixed(0) + '…' + card.end.y.toFixed(0) + ' из ' + vp.end.y.toFixed(0));
  return JSON.stringify({ bad, info }); })()`;
async function shop_shots(cdp, fmt, lang) {
  await cdp.eval(`(() => { const S = window.__shikaku; S.GameState.choose_language(${JSON.stringify(lang)});
    if (!S.SceneTree.current_scene.shop_button) S.SceneTree.change_scene_to_file('res://scenes/menu/menu.tscn'); })()`);
  // Сессия 57: окно магазина есть и на уровне (сессия 55) — ждём меню по кнопке «МАГАЗИН», а не по окну.
  await cdp.waitFor('window.__shikaku.SceneTree.current_scene && window.__shikaku.SceneTree.current_scene.shop_button', 60000);
  await sleep(1200);
  const open = await cdp.eval(SHOP_SETUP);
  await sleep(1200);
  fs.writeFileSync(path.join(out, `${fmt}_${lang}_shop_menu.png`), await cdp.screenshot('png'));
  await cdp.eval('window.__shikaku.SceneTree.current_scene.shop_button.pressed.emit()');
  await sleep(1500);
  fs.writeFileSync(path.join(out, `${fmt}_${lang}_shop_open.png`), await cdp.screenshot('png'));
  const m1 = JSON.parse(await cdp.eval(SHOP_MEASURE));
  await cdp.eval(`(() => { const Shop = window.__shop; Shop.pending = 'no_ads'; Shop.on_purchase({ id: 'no_ads', ok: true, token: 'shot' }); })()`);
  await sleep(1200);
  fs.writeFileSync(path.join(out, `${fmt}_${lang}_shop_owned.png`), await cdp.screenshot('png'));
  const m2 = JSON.parse(await cdp.eval(SHOP_MEASURE));
  await cdp.eval(`(() => { const Shop = window.__shop, P = { no_ads: '12 490 KZT', hints_10: '199 MOCK', hearts_5: '1359 RUB' };
    window.__shikaku.GameState.no_ads = false;
    Shop.on_catalog([...Shop.catalog.values()].map((i) => Object.assign({}, i, { price: P[i.id] }))); })()`);
  await sleep(800);
  fs.writeFileSync(path.join(out, `${fmt}_${lang}_shop_long.png`), await cdp.screenshot('png'));
  const m3 = JSON.parse(await cdp.eval(SHOP_MEASURE));
  await cdp.eval('window.__shikaku.SceneTree.current_scene.shop_panel.close()');
  console.log(fmt, lang, 'shop', 'открыт', open, 'не влезло:', JSON.stringify([...m1.bad, ...m2.bad, ...m3.bad]));
  for (const l of [...m1.info, '-- куплено:', ...m2.info, '-- длинные цены:', ...m3.info]) console.log('   ', l);
}
// Сессия 51: --mode hearts — уровень с сердцами и купленным запасом «+N» справа сверху от сердец
// -> <fmt>_<lang>_hearts_{s0,s5,s10,s4,s0_after,out}.png: без запаса; +5; +10; ошибка сожгла купленное (+5 -> +4, бесплатные
// целы); запас кончился — горят бесплатные; окно «Сердца закончились». В консоль — места сердец, «+N» и плашки.
const HEARTS_MEASURE = `(() => { const S = window.__shikaku, g = S.SceneTree.current_scene, hb = g.hearts_bar, l = hb.stock_label;
  const r = (c) => { const q = c.get_global_rect(); return [q.position.x, q.position.y, q.size.x, q.size.y].map((v) => Math.round(v)); };
  const last = hb.get_global_transform().xform(hb.heart_rect(hb.max_hearts - 1).end);
  return JSON.stringify({ left: g.hearts.left, stock: S.GameState.stock_left('revives'), label: l.visible ? l.text : '',
    label_rect: r(l), last_heart_end: [Math.round(last.x), Math.round(last.y)], pill: r(g.remaining_label), hint: r(g.hint_button) }); })()`;
async function hearts_shots(cdp, fmt, lang) {
  await cdp.eval(`(() => { const S = window.__shikaku; S.GameState.choose_language(${JSON.stringify(lang)});
    S.GameState.learn(0x7fffffff); S.GameState.level = Math.max(S.GameState.level, 12);
    S.SceneTree.change_scene_to_file('res://scenes/game/game.tscn'); })()`);
  await cdp.waitFor('window.__shikaku.SceneTree.current_scene && window.__shikaku.SceneTree.current_scene.hearts_bar', 60000);
  await sleep(1500);
  await cdp.eval(`(() => { const S = window.__shikaku, g = S.SceneTree.current_scene, G = S.GameState;
    G.shop_paid = new Map(); G.shop_spent = { hints: 0, revives: 0 }; G.clear_attempt('l:12');
    g.start_level(12); if (g.chapter_card.is_shown()) g.chapter_card.dismiss(); g.update_hud(); })()`);
  await sleep(1500);
  const shot = async (name) => {
    fs.writeFileSync(path.join(out, `${fmt}_${lang}_hearts_${name}.png`), await cdp.screenshot('png'));
    console.log(fmt, lang, name, await cdp.eval(HEARTS_MEASURE));
  };
  await shot('s0');
  await cdp.eval(`(() => { const S = window.__shikaku; S.GameState.add_stock('revives', 5, 'shot-1'); S.SceneTree.current_scene.update_hud(); })()`);
  await sleep(1200);
  await shot('s5');
  await cdp.eval(`(() => { const S = window.__shikaku; S.GameState.add_stock('revives', 5, 'shot-2'); S.SceneTree.current_scene.update_hud(); })()`);
  await sleep(1200);
  await shot('s10');
  // Ошибка — как в Game._on_mistake, без блока: сгорает купленное (сперва запас).
  const lose = `(() => { const g = window.__shikaku.SceneTree.current_scene; g.lose_heart(); g.update_hud(); })()`;
  for (let i = 0; i < 6; i++) await cdp.eval(lose);
  await sleep(250);
  await shot('s4_burn');
  await sleep(1500);
  await shot('s4');
  for (let i = 0; i < 4; i++) await cdp.eval(lose);
  await sleep(1500);
  await shot('s0_after');
  await cdp.eval(lose);
  await sleep(1500);
  await shot('s0_lost1');
  await cdp.eval(lose); await cdp.eval(lose);
  await cdp.eval(`(() => { const g = window.__shikaku.SceneTree.current_scene; if (g.hearts.is_out()) g._on_hearts_out(); })()`);
  await sleep(1800);
  await shot('out');
}
// Сессия 53: --mode hearts_fit — подгонка «+N» (сессия 52, HeartsBar._layout_stock / Game.heart_stock_room) настоящими
// шрифтами. Уровень с сердцами; блоков 1…20 (в паке до 17) × запас FIT_STOCK: правый край «+N» (масштаб 1) не правее
// кнопки подсказки и видимой плашки «Осталось блоков» (в портрете она в том же ряду) минус Game.HEART_STOCK_GAP,
// на последнее сердце заходит не больше HeartsBar.STOCK_IN_MAX, кегль не меньше STOCK_FONT_MIN_K от своего.
// В консоль — «FIT <fmt> <lang>: ok N, bad M», худшие зазоры и каждый провал; снимок самого тесного случая
// -> <fmt>_<lang>_fit_tight.png. Итог — «FIT ВСЕГО ok N, bad M».
const FIT_STOCK = [1, 5, 9, 10, 15, 50, 100];
let fit_ok = 0, fit_bad = 0;
async function hearts_fit(cdp, fmt, lang) {
  await cdp.eval(`(() => { const S = window.__shikaku; S.GameState.choose_language(${JSON.stringify(lang)});
    S.GameState.learn(0x7fffffff); S.GameState.level = Math.max(S.GameState.level, 12);
    S.SceneTree.change_scene_to_file('res://scenes/game/game.tscn'); })()`);
  await cdp.waitFor('window.__shikaku.SceneTree.current_scene && window.__shikaku.SceneTree.current_scene.hearts_bar', 60000);
  await sleep(1500);
  await cdp.eval(`(() => { const S = window.__shikaku, g = S.SceneTree.current_scene, G = S.GameState;
    G.reduce_motion = true; G.shop_paid = new Map(); G.shop_spent = { hints: 0, revives: 0 }; G.clear_attempt('l:12');
    g.start_level(12); if (g.chapter_card.is_shown()) g.chapter_card.dismiss(); g.update_hud(); })()`);
  await sleep(1200);
  const res = JSON.parse(await cdp.eval(`(() => { const S = window.__shikaku, g = S.SceneTree.current_scene, G = S.GameState;
    const hb = g.hearts_bar, l = hb.stock_label, HB = hb.constructor, GAP = g.constructor.HEART_STOCK_GAP;
    const xf = hb.get_global_transform(), out = [];
    const rc = (c) => c.get_global_rect();
    const real_count = g.tray.remaining_count;
    for (const n of Array.from({ length: 20 }, (_, i) => i + 1)) for (const s of ${JSON.stringify(FIT_STOCK)}) {
      G.shop_paid = new Map(); G.shop_spent = { hints: 0, revives: 0 }; hb.show_stock(0);
      G.add_stock('revives', s, 'fit-' + n + '-' + s);
      g.tray.remaining_count = () => n;
      g.update_hud();
      hb._stock_pop_from = -1.0; hb._sync_stock(); // без роста: подпись сразу видна, масштаб 1
      const p0 = xf.xform(l.position), p1 = xf.xform(l.position.add(l.size));
      const hr = hb.heart_rect(hb.max_hearts - 1), hs = hb.heart_size();
      const he = xf.xform(hr.end).x;
      const hint = rc(g.hint_button).position.x;
      const pill_on = g.remaining_label.pill && g.remaining_label.pill.visible && rc(g.remaining_label).position.y < rc(hb).end.y && rc(g.remaining_label).end.y > rc(hb).position.y;
      const pr = g.remaining_label.pill_rect(), pill = rc(g.remaining_label).position.x + pr.position.x;
      const fs = l.get_theme_font_size('font_size'), fs0 = Math.max(12, Math.round(HB.STOCK_FONT * hs / HB.HEART));
      out.push({ n, s, text: l.text, vis: l.visible, x0: p0.x, x1: p1.x, he, hs, hint, pill: pill_on ? pill : null, fs, fs0,
        to_hint: hint - p1.x, to_pill: pill_on ? pill - p1.x : null, into_heart: (he - p0.x) / hs, rem: g.remaining_label.text });
    }
    g.tray.remaining_count = real_count; delete g.tray.remaining_count; g.update_hud();
    return JSON.stringify(out); })()`));
  let ok = 0, bad = 0, tight = null;
  const GAP = 4.0 - 0.5;
  for (const r of res) {
    const room = Math.min(r.to_hint, r.to_pill == null ? Infinity : r.to_pill);
    const fails = [];
    if (!r.vis || r.text !== `+${r.s}`) fails.push(`подпись ${r.vis ? r.text : 'не видна'}`);
    if (r.to_hint < GAP) fails.push(`до подсказки ${r.to_hint.toFixed(1)}`);
    if (r.to_pill != null && r.to_pill < GAP) fails.push(`до плашки ${r.to_pill.toFixed(1)}`);
    if (r.into_heart > 0.45 + 0.01) fails.push(`на сердце ${(r.into_heart * 100).toFixed(0)}%`);
    if (r.fs < Math.max(12, Math.floor(r.fs0 * 0.7))) fails.push(`кегль ${r.fs}/${r.fs0}`);
    if (fails.length) { bad++; console.log('  FAIL', fmt, lang, `блоков ${r.n}, +${r.s}:`, fails.join('; '), '|', r.rem); } else ok++;
    // Самый тесный: сильнее всего уменьшен кегль, потом меньше всего зазор, потом дальше всего на сердце.
    const key = [r.fs / r.fs0, room, -r.into_heart];
    if (tight == null || key[0] < tight.key[0] - 1e-9 || (Math.abs(key[0] - tight.key[0]) < 1e-9
      && (key[1] < tight.key[1] - 0.05 || (Math.abs(key[1] - tight.key[1]) <= 0.05 && key[2] < tight.key[2])))) tight = { ...r, room, key };
  }
  fit_ok += ok; fit_bad += bad;
  const shrunk = res.filter((r) => r.fs < r.fs0), shifted = res.filter((r) => r.into_heart > 0.16 + 0.01);
  console.log(`FIT ${fmt} ${lang}: ok ${ok}, bad ${bad}; самый тесный: блоков ${tight.n}, +${tight.s} — зазор ${tight.room.toFixed(1)} px`
    + ` (до подсказки ${tight.to_hint.toFixed(1)}${tight.to_pill == null ? '' : ', до плашки ' + tight.to_pill.toFixed(1)}),`
    + ` на сердце ${(tight.into_heart * 100).toFixed(0)}%, кегль ${tight.fs}/${tight.fs0}; сдвинуто ${shifted.length}, мельче ${shrunk.length} из ${res.length}`);
  // Снимок самого тесного случая (без «пуфа»: запас ставится заново, число блоков — подменой).
  await cdp.eval(`(() => { const S = window.__shikaku, g = S.SceneTree.current_scene, G = S.GameState;
    G.shop_paid = new Map(); G.shop_spent = { hints: 0, revives: 0 }; g.hearts_bar.show_stock(0);
    G.add_stock('revives', ${tight.s}, 'fit-shot'); g.tray.remaining_count = () => ${tight.n}; g.update_hud(); })()`);
  await sleep(600);
  fs.writeFileSync(path.join(out, `${fmt}_${lang}_fit_tight.png`), await cdp.screenshot('png'));
  await cdp.eval(`(() => { const g = window.__shikaku.SceneTree.current_scene; delete g.tray.remaining_count; g.update_hud(); })()`);
}
// Сессия 56: --mode hearts_out — окно «Сердца закончились» с «КУПИТЬ СЕРДЦА» (сессия 55) поверх уровня; каталог как от
// ysdk_glue.js. -> <fmt>_<lang>_out_{ad,skip,noad,shop}.png: за рекламу; с «Пропустить уровень»; реклама недоступна;
// нажал «КУПИТЬ СЕРДЦА» — окно магазина. В консоль — подписи кнопок настоящими шрифтами, кнопки друг на друга, окно в экране.
const OUT_MEASURE = `(() => { const S = window.__shikaku, g = S.SceneTree.current_scene, hp = g.hearts_panel, bad = [], info = [];
  const card = hp.card.get_global_rect(), vp = g.get_global_rect();
  if (card.position.y < vp.position.y || card.end.y > vp.end.y || card.position.x < vp.position.x || card.end.x > vp.end.x) bad.push('окно вне экрана');
  const btns = [hp.continue_button, hp.buy_button, hp.restart_button, hp.skip_button].filter((b) => b.visible);
  for (let i = 1; i < btns.length; i++) { const a = btns[i - 1].get_global_rect(), b = btns[i].get_global_rect();
    if (b.position.y < a.end.y - 0.5) bad.push(btns[i - 1].name + ' налезает на ' + btns[i].name); }
  for (const b of btns) { const c = b.caption; if (!c) continue;
    const fs = c.get_theme_font_size('font_size'), cw = c.get_theme_font('font').get_string_size(c.text, 0, -1, fs).x;
    const left = c.position.x + (c.size.x - cw) / 2, right = left + cw;
    info.push(b.name + ' «' + c.text + '» ' + cw.toFixed(0) + ' @' + fs + ' (кнопка ' + b.get_theme_font_size('font_size') + ') ' + left.toFixed(0) + '…' + right.toFixed(0) + ' / ' + b.size.x.toFixed(0));
    if (left < 8 || right > b.size.x - 8) bad.push(b.name + ': подпись ' + left.toFixed(0) + '…' + right.toFixed(0));
    if (b === hp.buy_button) { const bx = hp.buy_badge.position.x; if (right > bx + 4) bad.push('подпись «КУПИТЬ» под значком: ' + right.toFixed(0) + ' > ' + bx.toFixed(0)); } }
  if (!card.encloses(hp.buy_button.get_global_rect()) && hp.buy_button.visible) bad.push('«КУПИТЬ» вне окна');
  info.push('окно ' + card.position.y.toFixed(0) + '…' + card.end.y.toFixed(0) + ' из ' + vp.end.y.toFixed(0) + '; купить ' + hp.buy_button.visible);
  return JSON.stringify({ bad, info }); })()`;
async function hearts_out(cdp, fmt, lang) {
  await cdp.eval(`(() => { const S = window.__shikaku; S.GameState.choose_language(${JSON.stringify(lang)});
    S.GameState.learn(0x7fffffff); S.GameState.level = Math.max(S.GameState.level, 12);
    S.SceneTree.change_scene_to_file('res://scenes/game/game.tscn'); })()`);
  await cdp.waitFor('window.__shikaku.SceneTree.current_scene && window.__shikaku.SceneTree.current_scene.hearts_panel', 60000);
  await sleep(1500);
  const open = await cdp.eval(SHOP_SETUP);
  await cdp.eval(`(() => { const S = window.__shikaku, g = S.SceneTree.current_scene, G = S.GameState;
    G.shop_paid = new Map(); G.shop_spent = { hints: 0, revives: 0 }; G.clear_attempt('l:12');
    g.start_level(12); if (g.chapter_card.is_shown()) g.chapter_card.dismiss(); g.update_hud(); })()`);
  await sleep(1200);
  const all = [];
  const shot = async (name, js) => {
    await cdp.eval(`(() => { const g = window.__shikaku.SceneTree.current_scene, hp = g.hearts_panel, O = hp.constructor.Offer;
      hp.visible && hp.close(); ${js} })()`);
    await sleep(1400);
    fs.writeFileSync(path.join(out, `${fmt}_${lang}_out_${name}.png`), await cdp.screenshot('png'));
    const m = JSON.parse(await cdp.eval(OUT_MEASURE)); all.push(...m.bad.map((b) => name + ': ' + b));
    console.log('  ', name, m.info.join(' | '));
  };
  await shot('ad', `hp.open(O.AD, g.hearts.max_hearts, false, g.can_offer_shop());`);
  await shot('skip', `hp.open(O.AD, g.hearts.max_hearts, true, g.can_offer_shop());`);
  await shot('noad', `hp.open(O.NO_AD, g.hearts.max_hearts, false, g.can_offer_shop());`);
  // Сессия 57: за купленные — «СЕРДЕЦ: 5» и своё пояснение.
  await shot('stock', `hp.set_stock(5); hp.open(O.STOCK, g.hearts.max_hearts, false, g.can_offer_shop());`);
  await cdp.eval(`(() => { const g = window.__shikaku.SceneTree.current_scene; g.hearts_panel.close(); g.shop_panel.open(); })()`);
  await sleep(1400);
  fs.writeFileSync(path.join(out, `${fmt}_${lang}_out_shop.png`), await cdp.screenshot('png'));
  await cdp.eval('window.__shikaku.SceneTree.current_scene.shop_panel.close()');
  console.log(fmt, lang, 'hearts_out', 'магазин', open, 'не влезло:', JSON.stringify(all));
}
// Сессия 57: --mode owned — окно магазина поверх уровня с купленным «Без рекламы» (рамка «КУПЛЕНО», жалоба игрока на
// рваную обводку) -> <fmt>_<lang>_owned.png. В консоль — где «КУПЛЕНО» на снимке (px CSS) и масштаб игры.
async function owned_shot(cdp, fmt, lang) {
  await cdp.eval(`(() => { const S = window.__shikaku; S.GameState.choose_language(${JSON.stringify(lang)});
    S.GameState.learn(0x7fffffff); S.GameState.level = Math.max(S.GameState.level, 12);
    S.SceneTree.change_scene_to_file('res://scenes/game/game.tscn'); })()`);
  await cdp.waitFor('window.__shikaku.SceneTree.current_scene && window.__shikaku.SceneTree.current_scene.shop_panel', 60000);
  await sleep(1500);
  await cdp.eval(SHOP_SETUP);
  await cdp.eval(`(() => { const S = window.__shikaku, g = S.SceneTree.current_scene, Shop = window.__shop;
    S.GameState.clear_attempt('l:12'); g.start_level(12); if (g.chapter_card.is_shown()) g.chapter_card.dismiss();
    Shop.pending = 'no_ads'; Shop.on_purchase({ id: 'no_ads', ok: true, token: 'shot-owned' }); g.shop_panel.open(); })()`);
  await sleep(1800);
  fs.writeFileSync(path.join(out, `${fmt}_${lang}_owned.png`), await cdp.screenshot('png'));
  const info = await cdp.eval(`(() => { const S = window.__shikaku, g = S.SceneTree.current_scene, o = g.shop_panel.rows.get('no_ads').owned;
    const r = o.get_global_rect(), vp = g.get_global_rect(), k = innerWidth / vp.size.x;
    const f = (v) => +(v * k).toFixed(2); // доли px — для замера рамки (tools/ring_measure.py)
    return JSON.stringify({ visible: o.is_visible_in_tree(), k: +k.toFixed(4), x: f(r.position.x), y: f(r.position.y),
      w: f(r.size.x), h: f(r.size.y) }); })()`);
  console.log(fmt, lang, 'owned', info);
}
async function map_shots(cdp, fmt, lang) {
  for (const L of arg('levels', '13,20,58').split(',').map(Number)) {
    await cdp.eval(`(() => { const S = window.__shikaku, G = S.GameState; G.choose_language(${JSON.stringify(lang)});
      G.learn(0x7fffffff); G.level = ${L}; G.level_stars.clear();
      for (let n = 1; n < ${L}; n++) G.level_stars.set(n, 1 + (n * 7) % 3);
      S.SceneTree.change_scene_to_file('res://scenes/menu/menu.tscn'); })()`);
    await cdp.waitFor('window.__shikaku.SceneTree.current_scene && window.__shikaku.SceneTree.current_scene.levels_button', 60000);
    await sleep(1800);
    fs.writeFileSync(path.join(out, `${fmt}_${lang}_map_${L}menu.png`), await cdp.screenshot('png'));
    const sub = await cdp.eval(`(() => { const b = window.__shikaku.SceneTree.current_scene.levels_button;
      return JSON.stringify({ sub: b.sub_caption.text, visible: b.sub_caption.is_visible_in_tree() }); })()`);
    await cdp.eval(`window.__shikaku.SceneTree.change_scene_to_file('res://scenes/map/level_map.tscn')`);
    await sleep(2200);
    fs.writeFileSync(path.join(out, `${fmt}_${lang}_map_${L}map.png`), await cdp.screenshot('png'));
    console.log(fmt, lang, 'map', L, sub);
  }
}
const CH_MEASURE = `(() => { const S = window.__shikaku, g = S.SceneTree.current_scene, p = g.chapter_panel, bad = [], info = [];
  const card = p.card.get_global_rect(), vp = g.get_global_rect();
  if (card.position.y < vp.position.y || card.end.y > vp.end.y || card.position.x < vp.position.x || card.end.x > vp.end.x) bad.push('окно вне экрана');
  for (const l of [p.title_label, p.name_label, p.reward_label, p.stock_label]) { if (!l.is_visible_in_tree()) continue;
    const fs = l.get_theme_font_size('font_size'), w = l.get_theme_font('font').get_string_size(l.text, 0, -1, fs).x;
    info.push(l.name + ' «' + l.text + '» ' + w.toFixed(0) + '/' + l.size.x.toFixed(0) + ' @' + fs);
    if (w > l.size.x + 0.5) bad.push(l.name + ': ' + w.toFixed(0) + ' > ' + l.size.x.toFixed(0)); }
  const nb = p.next_button.get_global_rect(); if (!card.encloses(nb)) bad.push('«ДАЛЕЕ» вне окна');
  info.push('окно ' + card.position.y.toFixed(0) + '…' + card.end.y.toFixed(0) + ' из ' + vp.end.y.toFixed(0));
  return JSON.stringify({ bad, info }); })()`;
async function chapter_shots(cdp, fmt, lang) {
  await cdp.eval(`(() => { const S = window.__shikaku; S.GameState.choose_language(${JSON.stringify(lang)});
    S.GameState.learn(0x7fffffff); S.GameState.level = Math.max(S.GameState.level, 60);
    S.SceneTree.change_scene_to_file('res://scenes/game/game.tscn'); })()`);
  await cdp.waitFor('window.__shikaku.SceneTree.current_scene && window.__shikaku.SceneTree.current_scene.chapter_panel', 60000);
  await sleep(1500);
  await cdp.eval(`(() => { const g = window.__shikaku.SceneTree.current_scene; g.start_level(60);
    if (g.chapter_card.is_shown()) g.chapter_card.dismiss(); })()`);
  await sleep(1200);
  const all = [];
  for (const [name, c, lvl, reward] of [['c1', 1, 60, 3], ['c7', 7, 350, 3], ['again', 10, 500, 0]]) {
    await cdp.eval(`(() => { const p = window.__shikaku.SceneTree.current_scene.chapter_panel; p.close(); p.open(${c}, ${lvl}, ${reward}); })()`);
    await sleep(1100); // показ 0,3 с + первые конфетти
    fs.writeFileSync(path.join(out, `${fmt}_${lang}_chapter_${name}.png`), await cdp.screenshot('png'));
    const m = JSON.parse(await cdp.eval(CH_MEASURE)); all.push(...m.bad.map((b) => name + ': ' + b));
    console.log('  ', name, m.info.join(' | '));
  }
  console.log(fmt, lang, 'chapter', 'не влезло:', JSON.stringify(all));
}
// Сессия 62: --mode album — меню с кнопкой альбома (красная точка) и окно альбома -> <fmt>_<lang>_album_{menu,open}.png.
// Прогресс: уровень 137 (3 главы пройдены, 4-я текущая), звёзды по кругу 1-2-3, лучшая серия 9. В консоль — что не влезло.
const AL_MEASURE = `(() => { const S = window.__shikaku, m = S.SceneTree.current_scene, p = m.album_panel, bad = [], info = [];
  const card = p.card.get_global_rect(), vp = m.get_global_rect();
  if (card.position.y < vp.position.y || card.end.y > vp.end.y || card.position.x < vp.position.x || card.end.x > vp.end.x) bad.push('окно вне экрана');
  const w = (l) => l.get_theme_font('font').get_string_size(l.text, 0, -1, l.get_theme_font_size('font_size')).x;
  for (const l of [p.title_label, p.chapters_head, p.achievements_head]) if (w(l) > l.size.x + 0.5) bad.push(l.name + ' ' + w(l).toFixed(0));
  if (w(p.chapter_line) > p.chapter_line.size.x + 0.5) bad.push('строка главы «' + p.chapter_line.text + '»');
  info.push('строка «' + p.chapter_line.text + '» @' + p.chapter_line.get_theme_font_size('font_size'));
  for (const t of p.tiles) { const words = t.caption.text.split(' '), f = t.caption.get_theme_font('font'), fs = t.caption.get_theme_font_size('font_size');
    if (t.caption.get_line_count() > 2 || words.some((x) => f.get_string_size(x, 0, -1, fs).x > t.caption.size.x)) bad.push(t.a.id + ' «' + t.caption.text + '»');
    info.push(t.a.id + ' @' + fs + ' x' + t.caption.get_line_count()); }
  const nb = p.done_button.get_global_rect(); if (!card.encloses(nb)) bad.push('«ГОТОВО» вне окна');
  const ab = m.album_button.get_global_rect(), lb = m.leaders_button.get_global_rect();
  info.push('окно ' + card.position.y.toFixed(0) + '…' + card.end.y.toFixed(0) + ' из ' + vp.end.y.toFixed(0) + ', кнопка ' + ab.position + ' ' + ab.size + ', лидеры ' + lb.position);
  return JSON.stringify({ bad, info }); })()`;
async function album_shots(cdp, fmt, lang) {
  await cdp.eval(`(() => { const S = window.__shikaku, G = S.GameState; G.choose_language(${JSON.stringify(lang)});
    G.learn(0x7fffffff); G.level = 137; G.level_stars.clear();
    for (let n = 1; n < 137; n++) G.level_stars.set(n, 1 + (n % 3));
    G.daily_best_streak = 9; G.album_seen.clear();
    S.SceneTree.change_scene_to_file('res://scenes/menu/menu.tscn'); })()`);
  await cdp.waitFor('window.__shikaku.SceneTree.current_scene && window.__shikaku.SceneTree.current_scene.album_panel', 60000);
  await sleep(1800);
  fs.writeFileSync(path.join(out, `${fmt}_${lang}_album_menu.png`), await cdp.screenshot('png'));
  await cdp.eval(`window.__shikaku.SceneTree.current_scene._on_album_pressed()`);
  await sleep(900);
  fs.writeFileSync(path.join(out, `${fmt}_${lang}_album_open.png`), await cdp.screenshot('png'));
  const m = JSON.parse(await cdp.eval(AL_MEASURE));
  console.log('  ', m.info.join(' | '));
  console.log(fmt, lang, 'album', 'не влезло:', JSON.stringify(m.bad));
}
await new Promise((r) => srv.listen(8791, '127.0.0.1', r));
const cdp = await launch({ port: 9231 });
await cdp.init_page();
try {
  for (const fmt of fmts) {
    const [w, h] = FORMATS[fmt];
    for (const lang of langs) {
      await cdp.viewport(w, h, 1);
      await cdp.navigate('http://127.0.0.1:8791/index.html');
      await cdp.waitFor('window.__shikaku && window.__shikaku.SceneTree.current_scene', 120000);
      await sleep(800);
      if (mode === 'shop') { await shop_shots(cdp, fmt, lang); continue; }
      if (mode === 'hearts') { await hearts_shots(cdp, fmt, lang); continue; }
      if (mode === 'hearts_fit') { await hearts_fit(cdp, fmt, lang); continue; }
      if (mode === 'hearts_out') { await hearts_out(cdp, fmt, lang); continue; }
      if (mode === 'owned') { await owned_shot(cdp, fmt, lang); continue; }
      if (mode === 'map') { await map_shots(cdp, fmt, lang); continue; }
      if (mode === 'chapter') { await chapter_shots(cdp, fmt, lang); continue; }
      if (mode === 'album') { await album_shots(cdp, fmt, lang); continue; }
      // Свежий запуск открывает обучение (Game): для окна настроек — переход в меню, для паузы — пауза в игре.
      const scene_path = mode === 'pause' ? 'res://scenes/game/game.tscn' : 'res://scenes/menu/menu.tscn';
      await cdp.eval(`(() => { const S = window.__shikaku; S.GameState.choose_language(${JSON.stringify(lang)});
        if (!S.SceneTree.current_scene.${mode === 'pause' ? 'pause_panel' : 'settings_panel'}) S.SceneTree.change_scene_to_file(${JSON.stringify(scene_path)}); })()`);
      await cdp.waitFor(`window.__shikaku.SceneTree.current_scene && window.__shikaku.SceneTree.current_scene.${mode === 'pause' ? 'pause_panel' : 'settings_panel'}`, 60000);
      await sleep(1500);
      const r = await cdp.eval(`(() => { const S = window.__shikaku, m = S.SceneTree.current_scene;
        const p = m.${mode === 'pause' ? 'pause_panel' : 'settings_panel'}; window.__ui_panel = p;
        p.open(${mode === 'pause' ? 1 : 0}); return S.GameState.current_language(); })()`);
      await sleep(1500);
      fs.writeFileSync(path.join(out, `${fmt}_${lang}_${mode}_closed.png`), await cdp.screenshot('png'));
      await cdp.eval('window.__ui_panel.language_picker.open_list()');
      await sleep(900);
      fs.writeFileSync(path.join(out, `${fmt}_${lang}_${mode}_open.png`), await cdp.screenshot('png'));
      console.log(fmt, lang, mode, 'язык', r);
    }
  }
} finally { cdp.close(); srv.close(); }
if (mode === 'hearts_fit') console.log(`FIT ВСЕГО ok ${fit_ok}, bad ${fit_bad}`);
