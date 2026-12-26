// Водитель промо-съёмки (сессия 26; файл восстановлен в сессии 27 — в Pod его не было): свой http-сервер для
// dist_promo (порт 8790) + headless Chromium 92 по CDP (порт 9230, tools/promo/cdp.mjs). Сценарии — в странице
// (tools/promo/promo_page.js, window.__promo).
//
// Сборка промо-версии (из корня порта):  ENTRY=tools/promo/entry.js OUT_DIR=dist_promo bun tools/build.mjs --debug
// Скриншоты:  node tools/promo/run.mjs shots --lang es,pt,fr --fmt phone,desktop [--out promo/shots] [--only 1,3]
//   -> <out>/<fmt>_<lang>_<N>.png (phone 1080×1920, desktop 1920×1080), ~5 с на кадр.
// Ролики (кадры):  node tools/promo/run.mjs video --lang es --fmt horizontal [--out /tmp/promo_video]
//   -> <out>/frames_<fmt>_<lang>/f_00000.jpg …, events.tsv, meta.json (формат как у Godot tests/promo_video.gd),
//   ~0,8 с на кадр (SwiftShader) -> 10–15 мин на ролик: запускать в фоне (nohup … &), следить за <out>/progress_*.txt.
//   mp4 со звуком собирает tools/promo/promo_video.py (порт Godot tools/promo_video.py).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { launch } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const DIST = path.join(ROOT, process.env.DIST || 'dist_promo');
const HTTP_PORT = 8790, CDP_PORT = 9230;
const SHOT_FORMATS = { phone: [1080, 1920], desktop: [1920, 1080] };
// Как FORMATS в Godot tests/promo_video.gd: горизонтальный — стрелка мыши и раскладка компьютера, вертикальный — палец.
const VIDEO_FORMATS = { horizontal: { size: [1920, 1080], touch: false }, vertical: { size: [1080, 1920], touch: true } };
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png',
  '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.webm': 'audio/webm', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.map': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain' };

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  return i > 0 && i + 1 < process.argv.length ? process.argv[i + 1] : def;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

function serve() {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p === '/' || p === '') p = '/index.html';
    const f = path.join(DIST, path.normalize(p));
    if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((r) => srv.listen(HTTP_PORT, '127.0.0.1', () => r(srv)));
}

// Свежая страница игры нужного размера (буфер холста = w×h при dpr 1: логический экран — как у Godot-витрины).
async function open_game(cdp, w, h) {
  await cdp.viewport(w, h, 1);
  await cdp.navigate(`http://127.0.0.1:${HTTP_PORT}/index.html`);
  await cdp.waitFor('window.__promo && window.__shikaku && window.__shikaku.scene && window.__shikaku.scene._ready', 120000);
  await cdp.waitFor('window.__shikaku.SceneTree.current_scene', 60000);
  await sleep(500);
  const size = await cdp.eval('[document.getElementById("canvas").width, document.getElementById("canvas").height]');
  if (size[0] !== w || size[1] !== h) throw new Error(`холст ${size[0]}×${size[1]}, ждали ${w}×${h}`);
}

async function wait_done(cdp, timeout_ms) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout_ms) {
    const st = await cdp.eval('({done: __promo.done, error: __promo.error, result: __promo.result})');
    if (st.done) { if (st.error) throw new Error('сценарий: ' + st.error); return st.result; }
    await sleep(200);
  }
  throw new Error('сценарий не закончился за ' + timeout_ms + ' мс');
}

async function shots(cdp, langs, fmts, out, only) {
  fs.mkdirSync(out, { recursive: true });
  for (const fmt of fmts) {
    const [w, h] = SHOT_FORMATS[fmt];
    for (const lang of langs) {
      for (let i = 0; i < 4; i++) { // SHOTS в promo_page.js — 4 кадра
        if (only && !only.includes(i + 1)) continue;
        await open_game(cdp, w, h); // каждый кадр — со свежей страницы (как отдельный запуск сцены)
        await cdp.eval(`__promo.auto = true; __promo.start(() => __promo.shot(${i}, ${JSON.stringify(lang)}))`);
        const r = await wait_done(cdp, 180000);
        const png = await cdp.screenshot('png');
        const file = path.join(out, `${fmt}_${lang}_${i + 1}.png`);
        fs.writeFileSync(file, png);
        log(`${path.basename(file)}: уровень ${r.level}, блоков ${r.placed}/${r.total}, язык ${r.lang}`);
      }
    }
  }
}

async function video(cdp, langs, fmts, out) {
  for (const fmt of fmts) {
    const F = VIDEO_FORMATS[fmt];
    for (const lang of langs) {
      const name = `${fmt}_${lang}`;
      const dir = path.join(out, 'frames_' + name);
      fs.rmSync(dir, { recursive: true, force: true });
      fs.mkdirSync(dir, { recursive: true });
      const progress = path.join(out, `progress_${name}.txt`);
      await open_game(cdp, F.size[0], F.size[1]);
      await cdp.eval(`__promo.auto = false; __promo.start(() => __promo.video(${JSON.stringify({ name: fmt, touch: F.touch })}, ${JSON.stringify(lang)}))`);
      const t0 = Date.now();
      let frames = 0, write_errors = 0;
      for (;;) {
        const r = await cdp.eval('__promo.tick()');
        if (r.done) { if (r.error) throw new Error('сценарий: ' + r.error); break; }
        if (!r.rec) continue;
        const jpg = await cdp.screenshot('jpeg', 95);
        try { fs.writeFileSync(path.join(dir, `f_${String(r.idx).padStart(5, '0')}.jpg`), jpg); } catch { write_errors += 1; }
        frames = r.idx + 1;
        if (frames % 30 === 0) {
          const s = (Date.now() - t0) / 1000;
          fs.writeFileSync(progress, `${name}: кадр ${frames}, ${s.toFixed(0)} с, ${(s / frames).toFixed(2)} с/кадр\n`);
        }
      }
      const st = await cdp.eval('({result: __promo.result, events: __promo.events, log: __promo.log.slice(-20)})');
      const res = st.result || {};
      fs.writeFileSync(path.join(dir, 'events.tsv'), '# кадр\tзвук\tвысота (pitch_scale)\n'
        + st.events.map(([f, s, p]) => `${f}\t${s}\t${Number(p).toFixed(4)}`).join('\n') + '\n');
      const meta = { format: fmt, lang, fps: 30, width: F.size[0], height: F.size[1], frames: res.frames ?? frames,
        pattern: 'f_%05d.jpg', levels: [28, 449], misses: res.misses ?? 0, bad_steps: 0, skipped: 0, write_errors,
        failed: res.failed || '', log: st.log, engine: 'phaser-port (tools/promo, Chromium 92 SwiftShader)' };
      fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, '\t') + '\n');
      const s = (Date.now() - t0) / 1000;
      fs.writeFileSync(progress, `${name}: ГОТОВО, кадров ${meta.frames}, промахов ${meta.misses}, ${s.toFixed(0)} с`
        + (meta.failed ? `, ОШИБКА: ${meta.failed}` : '') + '\n');
      log(`${name}: кадров ${meta.frames} (${(meta.frames / 30).toFixed(1)} с ролика), промахов ${meta.misses}, звуков ${st.events.length}, ${s.toFixed(0)} с`
        + (meta.failed ? ` ОШИБКА: ${meta.failed}` : ''));
    }
  }
}

const mode = process.argv[2];
if (!['shots', 'video'].includes(mode)) {
  console.log('node tools/promo/run.mjs shots|video --lang es,pt,fr --fmt phone,desktop|horizontal,vertical [--out DIR] [--only 1,2]');
  process.exit(1);
}
if (!fs.existsSync(path.join(DIST, 'game.js'))) { console.error('нет ' + DIST + ' — соберите: ENTRY=tools/promo/entry.js OUT_DIR=dist_promo bun tools/build.mjs --debug'); process.exit(1); }
const langs = arg('lang', 'es,pt,fr').split(',');
const fmts = arg('fmt', mode === 'shots' ? 'phone,desktop' : 'horizontal,vertical').split(',');
const only = arg('only', '') ? arg('only', '').split(',').map(Number) : null;
const out = path.resolve(arg('out', mode === 'shots' ? path.join(ROOT, 'promo/shots') : '/tmp/promo_video'));
const srv = await serve();
const cdp = await launch({ port: CDP_PORT });
await cdp.init_page();
let code = 0;
try {
  if (mode === 'shots') await shots(cdp, langs, fmts, out, only);
  else await video(cdp, langs, fmts, out);
} catch (e) {
  code = 1;
  console.error('ОШИБКА:', e.message);
  console.error(cdp.console.slice(-30).join('\n'));
} finally {
  cdp.close();
  srv.close();
}
process.exit(code);
