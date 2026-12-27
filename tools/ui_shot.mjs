// Сессия 34: снимки окна настроек с выбором языка — проверить интерфейс глазами (не промо, только самопроверка).
// Нужна промо-сборка (ENTRY=tools/promo/entry.js OUT_DIR=dist_promo bun tools/build.mjs --debug) и /tmp/chrome/chromium.
//   node tools/ui_shot.mjs [--out /tmp/ui] [--lang ru,de] [--fmt phone,desktop] [--mode settings|pause]
// -> <out>/<fmt>_<lang>_<mode>_{closed,open}.png: окно настроек, затем с открытым списком языков.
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
