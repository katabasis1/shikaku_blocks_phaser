// Сессия 34: снимки окна настроек с выбором языка — проверить интерфейс глазами (не промо, только самопроверка).
// Нужна промо-сборка (ENTRY=tools/promo/entry.js OUT_DIR=dist_promo bun tools/build.mjs --debug) и /tmp/chrome/chromium.
//   node tools/ui_shot.mjs [--out /tmp/ui] [--lang ru,de] [--fmt phone,desktop] [--mode settings|pause]
// -> <out>/<fmt>_<lang>_<mode>_{closed,open}.png: окно настроек, затем с открытым списком языков.
// Сессия 40: --mode shop — меню с «МАГАЗИНОМ» и окно магазина (каталог подставлен, значок валюты — рисованный data:)
// -> <fmt>_<lang>_shop_{menu,open,owned,text}.png: меню; окно со значком; «Без рекламы» куплено + итог; цены строкой.
// В консоль — замеры настоящими шрифтами: название в колонке, описание, цена/«КУПЛЕНО» в кнопке, карточка в экране.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { launch } from './promo/cdp.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIST = path.join(ROOT, process.env.DIST || 'dist_promo');
const FORMATS = { phone: [1080, 1920], desktop: [1920, 1080], small: [720, 1280], wide: [2400, 1080] };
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
// Окно магазина (сессия 40): каталог как от ysdk_glue.js, значок валюты — кружок на холсте (data:, без сети).
const SHOP_SETUP = `(() => { const S = window.__shikaku, Shop = window.__shop;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#ffcc33'; g.beginPath(); g.arc(32, 32, 30, 0, Math.PI * 2); g.fill();
  g.lineWidth = 6; g.strokeStyle = '#d9971a'; g.stroke(); g.fillStyle = '#8a5a00'; g.font = 'bold 34px sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Я', 32, 34);
  window.__coin = c.toDataURL('image/png');
  Shop.catalog = new Map(); Shop.ready = false; Shop.pending = '';
  S.GameState.no_ads = false;
  Shop.on_catalog([
    { id: 'no_ads', title: 'Без рекламы', price: '99 YAN', value: '99', currency: 'YAN', currency_image: window.__coin },
    { id: 'hints_10', title: '10 подсказок', price: '49 YAN', value: '49', currency: 'YAN', currency_image: window.__coin },
    { id: 'hearts_5', title: '5 сердец', price: '29 YAN', value: '29', currency: 'YAN', currency_image: window.__coin }]);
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
      const right = b.coin.visible ? b.coin.position.x + b.coin.size.x : cap.position.x + (cap.size.x + cw) / 2;
      info.push('  цена «' + cap.text + '» ' + cw.toFixed(0) + ' @' + cap.get_theme_font_size('font_size') + (b.coin.visible ? ' +значок до ' + right.toFixed(0) : '') + ' / ' + b.size.x);
      if (right > b.size.x - 8) bad.push(id + ': цена до ' + right.toFixed(0)); }
    if (r.owned.visible && w(r.owned, r.owned.text) > r.owned.size.x - 24) bad.push(id + ': КУПЛЕНО ' + w(r.owned, r.owned.text).toFixed(0) + ' @' + r.owned.get_theme_font_size('font_size'));
    const rr = r.row.get_global_rect(); if (!card.encloses(rr)) bad.push(id + ': строка вне карточки'); }
  if (w(p.title_label, p.title_label.text) > p.title_label.size.x) bad.push('заголовок');
  info.push('карточка ' + card.position.y.toFixed(0) + '…' + card.end.y.toFixed(0) + ' из ' + vp.end.y.toFixed(0));
  return JSON.stringify({ bad, info }); })()`;
async function shop_shots(cdp, fmt, lang) {
  await cdp.eval(`(() => { const S = window.__shikaku; S.GameState.choose_language(${JSON.stringify(lang)});
    if (!S.SceneTree.current_scene.shop_panel) S.SceneTree.change_scene_to_file('res://scenes/menu/menu.tscn'); })()`);
  await cdp.waitFor('window.__shikaku.SceneTree.current_scene && window.__shikaku.SceneTree.current_scene.shop_panel', 60000);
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
  await cdp.eval(`(() => { const Shop = window.__shop; window.__shikaku.GameState.no_ads = false;
    Shop.on_catalog([...Shop.catalog.values()].map((i) => Object.assign({}, i, { currency_image: '' }))); })()`);
  await sleep(800);
  fs.writeFileSync(path.join(out, `${fmt}_${lang}_shop_text.png`), await cdp.screenshot('png'));
  const m3 = JSON.parse(await cdp.eval(SHOP_MEASURE));
  await cdp.eval('window.__shikaku.SceneTree.current_scene.shop_panel.close()');
  console.log(fmt, lang, 'shop', 'открыт', open, 'не влезло:', JSON.stringify([...m1.bad, ...m2.bad, ...m3.bad]));
  for (const l of [...m1.info, '-- куплено:', ...m2.info, '-- строкой:', ...m3.info]) console.log('   ', l);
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
