// Сборка game.js: Bun.build (минификация, iife) из src/main.js + Phaser 4.2.1 из исходников (только WebGL, без
// Canvas-рендера, звука Phaser, отладки, FB Instant, Camera3D). Затем копия public/ -> dist/.
// Запуск (из корня порта): bun tools/build.mjs [--debug]   Переменная PHASER_DIR — распакованный пакет phaser
// (по умолчанию /tmp/vendor/node_modules/phaser; распаковка — tools/setup_env.sh).
import { $ } from 'bun';
import path from 'node:path';
import fs from 'node:fs';

const ROOT = path.resolve(import.meta.dir, '..');
const PHASER = process.env.PHASER_DIR || '/tmp/vendor/node_modules/phaser';
const DEBUG = process.argv.includes('--debug');
const OUT = path.join(ROOT, process.env.OUT_DIR || 'dist');

const flags = { WEBGL_RENDERER: 'true', CANVAS_RENDERER: 'false', FEATURE_SOUND: 'false', WEBGL_DEBUG: 'false', PLUGIN_FBINSTANT: 'false', PLUGIN_CAMERA3D: 'false' };
const re = /typeof (WEBGL_RENDERER|CANVAS_RENDERER|FEATURE_SOUND|WEBGL_DEBUG|PLUGIN_FBINSTANT|PLUGIN_CAMERA3D)\b/g;
const plugin = { name: 'shikaku', setup(b) {
  b.onResolve({ filter: /^phaser\/src\// }, (a) => ({ path: path.join(PHASER, a.path.slice('phaser/'.length)) }));
  b.onResolve({ filter: /^phaser3spectorjs$/ }, () => ({ path: 'stub', namespace: 'stub' }));
  b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'module.exports={}', loader: 'js' }));
  b.onLoad({ filter: /phaser\/src\/.*\.js$/ }, async (a) => ({ contents: (await Bun.file(a.path).text()).replace(re, (m, k) => flags[k]), loader: 'js' }));
}};

if (!fs.existsSync(path.join(PHASER, 'src'))) { console.error('нет Phaser в ' + PHASER + ' (bash tools/setup_env.sh)'); process.exit(1); }
await $`python3 ${path.join(ROOT, 'tools/gen_res_index.py')}`.quiet();
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'public'), OUT, { recursive: true });
const r = await Bun.build({
  entrypoints: [process.env.ENTRY ? path.resolve(ROOT, process.env.ENTRY) : path.join(ROOT, 'src/main.js')], outdir: OUT, naming: 'game.js', target: 'browser', format: 'iife',
  minify: !DEBUG, sourcemap: DEBUG ? 'linked' : 'none', plugins: [plugin],
  define: { __DEBUG__: DEBUG ? 'true' : 'false', 'process.env.NODE_ENV': DEBUG ? '"development"' : '"production"' },
});
if (!r.success) { console.error(r.logs.map(String).join('\n')); process.exit(1); }
for (const l of r.logs) console.warn(String(l));
const js = fs.readFileSync(path.join(OUT, 'game.js'));
const gz = Bun.gzipSync(js).length;
let total = 0; const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else total += fs.statSync(p).size; } }; walk(OUT);
console.log(`game.js ${(js.length / 1024).toFixed(0)} КБ (gzip ${(gz / 1024).toFixed(0)} КБ); dist всего ${(total / 1024).toFixed(0)} КБ -> ${OUT}`);
