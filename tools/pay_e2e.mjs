// Сессия 41: покупки в настоящем браузере (headless Chromium) с поддельным SDK Яндекса (tools/fake_ysdk.js вместо /sdk.js).
// Проверяет связку игра <-> ysdk_glue.js <-> SDK: каталог, кнопка «МАГАЗИН», оплата НАСТОЯЩИМИ кликами мышью, consumePurchase,
// облако, восстановление после закрытия игры до ответа оплаты, повторный токен, новое устройство, старый API getPayments,
// значок валюты (с CORS — картинка, без CORS — строка цены), платежей нет -> кнопки нет. Затем — релизная сборка
// (минифицированная, без window.__shikaku): те же клики по координатам из отладочной, итог — по журналу SDK и сохранению.
// Нужны обе сборки и Chromium (tools/setup_env.sh):
//   OUT_DIR=dist_dbg bun tools/build.mjs --debug && bun tools/build.mjs && node tools/pay_e2e.mjs [--shots ПАПКА]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { launch } from './promo/cdp.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const FAKE = fs.readFileSync(path.join(ROOT, 'tools/fake_ysdk.js'));
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const SHOTS = arg('shots', '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const W = 720, H = 1280;
let ok = 0, bad = 0;
const check = (name, cond, extra = '') => { if (cond) ok++; else { bad++; console.log('FAIL', name, extra); } };

// Игра: /sdk.js — поддельный SDK. Значок валюты — другой источник (localhost), с CORS и без.
function serve(dir, port) {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
    if (p === '/sdk.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); res.end(FAKE); return; }
    if (p === '/e2e_blank') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<html></html>'); return; }
    const f = path.join(dir, path.normalize(p));
    if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    const ext = path.extname(f);
    res.writeHead(200, { 'Content-Type': { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json' }[ext] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((r) => srv.listen(port, '127.0.0.1', () => r(srv)));
}
const COIN = '/tmp/e2e_coin.png';
execSync(`convert -size 64x64 xc:none -fill '#ffcc33' -stroke '#d9971a' -strokewidth 5 -draw 'circle 32,32 32,4' ${COIN}`);
const coin_srv = http.createServer((req, res) => {
  const h = { 'Content-Type': 'image/png' };
  if (req.url.startsWith('/coin.png')) h['Access-Control-Allow-Origin'] = '*';
  res.writeHead(200, h); res.end(fs.readFileSync(COIN));
});
await new Promise((r) => coin_srv.listen(8797, '127.0.0.1', r));
const COIN_OK = 'http://localhost:8797/coin.png', COIN_NOCORS = 'http://localhost:8797/coin_nocors.png';

// До скриптов страницы: прогресс после обучения (иначе свежий запуск открывает обучение, а не меню) и счётчик целей Метрики.
const PRELOAD = `(() => { try { if (!localStorage.getItem('shikaku_blocks/save.cfg') && !localStorage.getItem('e2e_no_seed'))
  localStorage.setItem('shikaku_blocks/save.cfg', JSON.stringify({ progress: { version: 10, level: 6, tutorial: 65535,
    level_stars: { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3 } } })); } catch (e) {}
  window.__goals = []; window.ym = function () { if (arguments[1] === 'reachGoal') window.__goals.push([arguments[2], arguments[3]]); }; })()`;

const fake = (cdp) => cdp.eval('window.__fake.state()');
const goals = (cdp) => cdp.eval('window.__goals');
// Параметры цели — как шлёт игра: { имя_цели: { ключ: значение } }.
const has_goal = (g, name, key, val) => g.some(([n, p]) => n === name && (key === undefined || (p && p[name] && p[name][key] === val)));
const calls = (st, name) => st.log.filter((e) => e[0] === name).map((e) => e[1]);
const exceptions = (cdp) => cdp.console.filter((l) => /^\[(exception|error)\]/.test(l) && !/mc\.yandex|tag\.js|Failed to load resource/.test(l));

async function fresh(cdp, url, cfg = {}) {
  await cdp.navigate(url.replace('index.html', 'e2e_blank')); // тот же источник, но без игры: её таймеры не перепишут состояние
  // Состояние SDK — сразу в localStorage (не __fake.set: тот записал бы обратно всё старое состояние страницы).
  await cdp.eval(`(() => { localStorage.clear(); localStorage.setItem('fake_ysdk', ${JSON.stringify(JSON.stringify(cfg))}); })()`);
  await cdp.navigate(url);
}

// --- Отладочная сборка: дерево игры доступно (window.__shikaku) ---
const M = 'window.__shikaku.SceneTree.current_scene';
const GS = 'window.__shikaku.GameState';
const CENTER = `window.__e2e_center = (n) => { const S = window.__shikaku, c = S.game.canvas, r = c.getBoundingClientRect();
  const k = c.width / r.width, z = S.root.zoom, g = n.get_global_rect();
  return { x: r.left + (g.position.x + g.size.x / 2) * z / k, y: r.top + (g.position.y + g.size.y / 2) * z / k,
    visible: n.is_visible_in_tree(), disabled: !!n.disabled }; }`;
async function click_at(cdp, x, y) {
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await sleep(60);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await sleep(80);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}
const points = {};
async function click(cdp, key, expr) {
  const c = await cdp.eval(`(${CENTER}, window.__e2e_center(${expr}))`);
  check(`${key}: видна и включена`, c.visible && !c.disabled, JSON.stringify(c));
  points[key] = [c.x, c.y];
  await click_at(cdp, c.x, c.y);
}
const price = (id) => `${M}.shop_panel.rows.get('${id}').price`;
async function menu_ready(cdp, shop = true) {
  await cdp.waitFor(`window.__shikaku && ${M} && ${M}.shop_button && window.__fake.state().log.some((e) => e[0] === 'getPurchases' || e[0] === 'init')`, 120000);
  if (shop) await cdp.waitFor(`${M}.shop_button.visible && ${M}.shop_button.modulate.a > 0.99`, 20000);
  await sleep(1200);
}
async function open_shop(cdp) {
  await click(cdp, 'shop_button', `${M}.shop_button`);
  await cdp.waitFor(`${M}.shop_panel.visible`, 10000);
  await sleep(1500); // открытие окна (анимация) и загрузка значка
}
const wait_note = (cdp, text) => cdp.waitFor(`${M}.shop_panel.note_label.visible && ${M}.shop_panel.note_label.text === ${JSON.stringify(text)}`, 10000);
async function shot(cdp, name) { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); fs.writeFileSync(path.join(SHOTS, name + '.jpg'), await cdp.screenshot('jpeg', 80)); } }
const stock = (cdp, kind) => cdp.eval(`${GS}.stock_left('${kind}')`);

const DBG = path.join(ROOT, process.env.DBG || 'dist_dbg'), REL = path.join(ROOT, process.env.REL || 'dist');
const srv_dbg = await serve(DBG, 8795), srv_rel = await serve(REL, 8796);
const cdp = await launch({ port: 9233, width: W, height: H });
await cdp.init_page();
await cdp.viewport(W, H, 1);
await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: PRELOAD });
const URL_DBG = 'http://127.0.0.1:8795/index.html', URL_REL = 'http://127.0.0.1:8796/index.html';
try {
  // 1. Запуск: каталог, кнопка «МАГАЗИН», чужой товар не показан.
  await fresh(cdp, URL_DBG, { coin: COIN_OK });
  await menu_ready(cdp);
  let st = await fake(cdp);
  check('запуск: getCatalog и getPurchases', calls(st, 'getCatalog').length === 1 && calls(st, 'getPurchases').length === 1, JSON.stringify(st.log));
  check('запуск: значок валюты запрошен', calls(st, 'getPriceCurrencyImage').length >= 3);
  await shot(cdp, '1_menu');
  // В релизной сборке нет «ЛАБОРАТОРИИ» (только отладка) — колонна ниже: точка «МАГАЗИНА» для релиза по column_layout.
  points.shop_button_release = await cdp.eval(`(${CENTER}, (() => { const m = ${M}, Menu = m.constructor, b = m.shop_button;
    const c = window.__e2e_center(b), S = window.__shikaku, cv = S.game.canvas, k = cv.width / cv.getBoundingClientRect().width;
    const dy = Menu.column_layout(true, false).shop - Menu.column_layout(true, m.lab_button !== null).shop;
    return [c.x, c.y + dy * (b.get_global_rect().size.y / b.size.y) * S.root.zoom / k]; })())`);
  // 2. Окно: три строки, значок валюты загружен (CORS), цель shop.
  await open_shop(cdp);
  const rows = await cdp.eval(`[...${M}.shop_panel.rows.entries()].filter(([id, r]) => r.row.visible).map(([id]) => id).join(',')`);
  check('окно: строки no_ads,hints_10,hearts_5 (gold_100 нет)', rows === 'no_ads,hints_10,hearts_5', rows);
  check('окно: значок валюты из SDK загружен', await cdp.eval(`${price('hints_10')}.coin.visible && ${price('hints_10')}.caption.text === '49'`),
    await cdp.eval(`${price('hints_10')}.caption.text`));
  check('Метрика: цель shop', has_goal(await goals(cdp), 'shop'));
  await shot(cdp, '2_shop_open');
  // 3. Оплата подсказок кликом: пока ждём — цены выключены; потом +10, consumePurchase, облако, цель purchase ok.
  await click(cdp, 'buy_hints_10', price('hints_10'));
  await sleep(50);
  check('оплата: пока ждём, цены выключены', await cdp.eval(`${price('no_ads')}.disabled && ${price('hearts_5')}.disabled`));
  await wait_note(cdp, 'Спасибо за покупку!');
  await sleep(500);
  st = await fake(cdp);
  check('подсказки: запас 10', (await stock(cdp, 'hints')) === 10);
  check('подсказки: purchase(hints_10)', calls(st, 'purchase').join() === 'hints_10');
  check('подсказки: consumePurchase(токен)', calls(st, 'consumePurchase').join() === 'tok_hints_10_1' && st.owned.length === 0, JSON.stringify(st.owned));
  check('подсказки: токен в облаке', JSON.stringify((st.cloud.shop || {}).paid || []).includes('tok_hints_10_1'), JSON.stringify(st.cloud.shop));
  check('подсказки: «В запасе» в строке', /10/.test(await cdp.eval(`${M}.shop_panel.rows.get('hints_10').stock.text`)));
  check('Метрика: purchase hints_10 ok', has_goal(await goals(cdp), 'purchase', 'hints_10', 'ok'), JSON.stringify(await goals(cdp)));
  await shot(cdp, '3_hints_ok');
  // 4. Отмена оплаты: «Покупка не прошла», запас сердец 0.
  await cdp.eval(`window.__fake.set('mode', 'cancel')`);
  await click(cdp, 'buy_hearts_5_cancel', price('hearts_5'));
  await wait_note(cdp, 'Покупка не прошла');
  check('отмена: сердец 0', (await stock(cdp, 'revives')) === 0);
  check('Метрика: purchase hearts_5 failed', has_goal(await goals(cdp), 'purchase', 'hearts_5', 'failed'));
  // 5. «Без рекламы»: hideBannerAdv, «КУПЛЕНО», не потребляется.
  await cdp.eval(`window.__fake.set('mode', 'ok')`);
  await click(cdp, 'buy_no_ads', price('no_ads'));
  await wait_note(cdp, 'Спасибо за покупку!');
  await sleep(300);
  st = await fake(cdp);
  check('без рекламы: GameState.no_ads', await cdp.eval(`${GS}.no_ads === true`));
  check('без рекламы: hideBannerAdv', calls(st, 'hideBannerAdv').length >= 1);
  check('без рекламы: не потреблён', !calls(st, 'consumePurchase').some((t) => /no_ads/.test(t)) && st.owned.some((p) => p.id === 'no_ads'));
  check('без рекламы: «КУПЛЕНО» вместо цены', await cdp.eval(`${M}.shop_panel.rows.get('no_ads').owned.visible && !${price('no_ads')}.visible`));
  await shot(cdp, '4_no_ads_owned');
  // 6. Игра закрылась до ответа оплаты (hang + перезагрузка): при запуске сердца засчитаны раз, токен потреблён, цель restored.
  await cdp.eval(`window.__fake.set('mode', 'hang')`);
  await click(cdp, 'buy_hearts_5_hang', price('hearts_5'));
  await sleep(600);
  check('зависшая оплата: цены выключены', await cdp.eval(`${price('hints_10')}.disabled`));
  await cdp.eval(`window.__fake.set('mode', 'ok')`);
  await cdp.navigate(URL_DBG);
  await menu_ready(cdp);
  await sleep(500);
  st = await fake(cdp);
  check('восстановление: сердец 5', (await stock(cdp, 'revives')) === 5);
  check('восстановление: токен сердец потреблён', calls(st, 'consumePurchase').includes('tok_hearts_5_3') && !st.owned.some((p) => p.id === 'hearts_5'), JSON.stringify(st.owned));
  check('восстановление: подсказки 10, без рекламы', (await stock(cdp, 'hints')) === 10 && await cdp.eval(`${GS}.no_ads === true`));
  check('Метрика: purchase hearts_5 restored', has_goal(await goals(cdp), 'purchase', 'hearts_5', 'restored'));
  check('без рекламы: баннер не показан после перезапуска', !calls(st, 'showBannerAdv').length || st.log.map((e) => e[0]).lastIndexOf('showBannerAdv') < st.log.map((e) => e[0]).lastIndexOf('init'));
  await cdp.navigate(URL_DBG);
  await menu_ready(cdp);
  check('второй перезапуск: сердец всё ещё 5', (await stock(cdp, 'revives')) === 5);
  // 7. consumePurchase упал: покупка снова придёт в getPurchases — не засчитать второй раз, потребить снова.
  await cdp.eval(`window.__fake.set('consume', 'fail')`);
  await open_shop(cdp);
  await click(cdp, 'buy_hints_10_again', price('hints_10'));
  await wait_note(cdp, 'Спасибо за покупку!');
  check('consume упал: подсказок 20', (await stock(cdp, 'hints')) === 20);
  await cdp.eval(`window.__fake.set('consume', 'ok')`);
  await cdp.navigate(URL_DBG);
  await menu_ready(cdp);
  await sleep(500);
  st = await fake(cdp);
  check('consume упал -> перезапуск: подсказок всё ещё 20', (await stock(cdp, 'hints')) === 20);
  check('consume упал -> перезапуск: потреблён', !st.owned.some((p) => p.id === 'hints_10'), JSON.stringify(st.owned));
  // 8. Новое устройство: локального сохранения нет -> всё из облака; облака нет -> «Без рекламы» из getPurchases.
  await cdp.eval(`(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('shikaku_blocks/')) localStorage.removeItem(k);
    localStorage.setItem('e2e_no_seed', '1'); })()`);
  await cdp.navigate(URL_DBG);
  await cdp.waitFor(`window.__shikaku && ${M} && ${GS}.no_ads === true && ${GS}.stock_left('hints') === 20`, 30000).catch(() => {});
  check('новое устройство + облако: 20 подсказок, 5 сердец, без рекламы', (await stock(cdp, 'hints')) === 20 && (await stock(cdp, 'revives')) === 5 && await cdp.eval(`${GS}.no_ads === true`));
  await cdp.eval(`(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('shikaku_blocks/')) localStorage.removeItem(k);
    window.__fake.set('cloud', {}); })()`);
  await cdp.navigate(URL_DBG);
  await cdp.waitFor(`window.__shikaku && ${M} && ${GS}.no_ads === true`, 30000).catch(() => {});
  check('новое устройство без облака: «Без рекламы» из getPurchases', await cdp.eval(`${GS}.no_ads === true`));
  // 9. Старый API (ysdk.getPayments) и значок без CORS -> строка цены.
  await fresh(cdp, URL_DBG, { api: 'old', coin: COIN_NOCORS });
  await menu_ready(cdp);
  st = await fake(cdp);
  check('старый API: getPayments -> каталог', calls(st, 'getPayments').length === 1 && calls(st, 'getCatalog').length === 1);
  await open_shop(cdp);
  await sleep(1000);
  check('значок без CORS: строка цены «49 YAN»', await cdp.eval(`!${price('hints_10')}.coin.visible && ${price('hints_10')}.caption.text === '49 YAN'`),
    await cdp.eval(`${price('hints_10')}.caption.text`));
  await shot(cdp, '5_price_text');
  // 10. Платежей нет: кнопки «МАГАЗИН» нет.
  await fresh(cdp, URL_DBG, { api: 'none' });
  await menu_ready(cdp, false);
  await sleep(1500);
  check('платежей нет: кнопка скрыта', await cdp.eval(`!${M}.shop_button.visible`));
  const ex_dbg = exceptions(cdp);
  check('отладочная: нет исключений в консоли', ex_dbg.length === 0, ex_dbg.slice(0, 5).join('\n'));

  // --- Релизная сборка: те же клики по координатам, итог — по журналу SDK и сохранению ---
  cdp.console.length = 0;
  await fresh(cdp, URL_REL, { coin: COIN_OK });
  await cdp.waitFor(`window.__fake.state().log.some((e) => e[0] === 'getPurchases')`, 120000);
  check('релиз: дерево игры скрыто', await cdp.eval('window.__shikaku === undefined'));
  await sleep(2500); // кнопка проявляется
  await click_at(cdp, ...points.shop_button_release);
  await sleep(2000);
  check('релиз: цель shop (окно открыто кликом)', has_goal(await goals(cdp), 'shop'));
  await click_at(cdp, ...points.buy_hints_10);
  await sleep(2000);
  st = await fake(cdp);
  const save = JSON.parse(await cdp.eval(`localStorage.getItem('shikaku_blocks/save.cfg')`)).progress;
  check('релиз: purchase(hints_10) кликом', calls(st, 'purchase').join() === 'hints_10', JSON.stringify(st.log.slice(-6)));
  check('релиз: consumePurchase', calls(st, 'consumePurchase').join() === 'tok_hints_10_1');
  check('релиз: токен в сохранении и облаке', String(JSON.stringify(save.shop)).includes('tok_hints_10_1') && JSON.stringify(st.cloud.shop || {}).includes('tok_hints_10_1'), JSON.stringify(save.shop));
  check('релиз: цель purchase ok', has_goal(await goals(cdp), 'purchase', 'hints_10', 'ok'));
  await shot(cdp, '6_release_after_buy');
  const ex_rel = exceptions(cdp);
  check('релиз: нет исключений в консоли', ex_rel.length === 0, ex_rel.slice(0, 5).join('\n'));
} catch (e) {
  bad++; console.log('FAIL исключение', e.message); console.log(cdp.console.slice(-15).join('\n'));
} finally { cdp.close(); srv_dbg.close(); srv_rel.close(); coin_srv.close(); }
console.log(`pay_e2e: ok ${ok}, bad ${bad}`);
process.exit(bad ? 1 : 0);
