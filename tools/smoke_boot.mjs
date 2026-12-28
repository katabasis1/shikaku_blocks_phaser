// Дымовой запуск собранного dist/game.js в Node без браузера: заглушки DOM, WebGL2 и canvas 2D.
// Ловит ошибки запуска (не хватает плагина Phaser, исключение в автозагрузке/сцене) и проверяет, что меню
// дошло до первого кадра (ShikakuBoot.started) и рисует. Внешний вид не проверяет.
// Запуск: OUT_DIR=dist_dbg bun tools/build.mjs --debug && node tools/smoke_boot.mjs dist_dbg
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

Error.stackTraceLimit = 80;
const DIST = path.resolve(process.argv[2] || 'dist');
const W = 720, H = 1280;
const errors = [];
const log = (...a) => console.log('[smoke]', ...a);

// Универсальная заглушка: любое свойство — снова заглушка, вызов — заглушка, в числе — 0.
function stub(store = {}) {
  const fn = function () {};
  return new Proxy(fn, {
    get(t, k) {
      if (k in store) return store[k];
      if (k === Symbol.toPrimitive) return () => 0;
      if (k === 'then' || typeof k === 'symbol') return undefined;
      if (k === 'length') return 0;
      return (store[k] = stub());
    },
    set(t, k, v) { store[k] = v; return true; },
    apply() { return stub(); },
    construct() { return stub(); },
    has() { return true; },
  });
}

class EventTarget2 {
  constructor() { this._l = {}; }
  addEventListener(t, f) { (this._l[t] ||= []).push(f); }
  removeEventListener(t, f) { const a = this._l[t]; if (a) { const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); } }
  dispatchEvent(e) { for (const f of (this._l[e.type] || []).slice()) f.call(this, e); return true; }
}

let draws = 0, mipDraws = 0, mipmaps = 0, sampler0 = null;
function makeGL(canvas) {
  const consts = JSON.parse(fs.readFileSync(new URL('./webgl_consts.json', import.meta.url))); // значения из lib.dom.d.ts
  const obj = () => ({ __gl: true });
  const impl = {
    canvas,
    get drawingBufferWidth() { return canvas.width; },
    get drawingBufferHeight() { return canvas.height; },
    getParameter: (p) => (p === consts.VERSION ? 'WebGL 2.0' : p === consts.SHADING_LANGUAGE_VERSION ? 'WebGL GLSL ES 3.00'
      : p === consts.MAX_TEXTURE_SIZE || p === consts.MAX_RENDERBUFFER_SIZE ? 4096 : p === consts.MAX_VIEWPORT_DIMS ? new Int32Array([4096, 4096])
      : p === consts.VIEWPORT || p === consts.SCISSOR_BOX ? new Int32Array([0, 0, canvas.width, canvas.height])
      : p === consts.ALIASED_LINE_WIDTH_RANGE || p === consts.ALIASED_POINT_SIZE_RANGE ? new Float32Array([1, 1])
      : p === consts.MAX_SAMPLES ? 4 : /^(VENDOR|RENDERER)$/.test(Object.keys(consts).find((k) => consts[k] === p) || '') ? 'mock' : 16),
    getSupportedExtensions: () => [],
    getExtension: () => null,
    getContextAttributes: () => ({ alpha: false, antialias: false, premultipliedAlpha: true, stencil: false }),
    isContextLost: () => false,
    getShaderParameter: () => true,
    getProgramParameter: (prog, p) => (p === consts.ACTIVE_UNIFORMS || p === consts.ACTIVE_ATTRIBUTES ? 0 : true),
    getShaderInfoLog: () => '', getProgramInfoLog: () => '',
    getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
    checkFramebufferStatus: () => consts.FRAMEBUFFER_COMPLETE,
    getUniformLocation: () => obj(), getAttribLocation: () => 0, getUniformBlockIndex: () => 0,
    getError: () => 0,
    bindSampler: (unit, smp) => { if (unit === 0) sampler0 = smp; },
    generateMipmap: () => { mipmaps++; },
    drawArrays: () => { draws++; }, drawElements: () => { draws++; if (sampler0) mipDraws++; },
    drawArraysInstanced: () => { draws++; }, drawElementsInstanced: () => { draws++; },
  };
  return new Proxy(impl, {
    get(t, k) {
      if (k in t) return t[k];
      if (typeof k === 'string' && /^[A-Z0-9_]+$/.test(k)) { if (!(k in consts)) errors.push('gl: нет константы ' + k); return consts[k]; }
      if (typeof k === 'string' && /^(create|fenceSync)/.test(k)) return obj;
      if (typeof k === 'symbol' || k === 'then') return undefined;
      return () => undefined;
    },
  });
}

function make2D(canvas) {
  const st = { font: '10px sans-serif', canvas };
  const size = () => { const m = /(\d+(?:\.\d+)?)px/.exec(st.font); return m ? +m[1] : 10; };
  Object.assign(st, {
    measureText: (s) => { const z = size(); return { width: String(s).length * z * 0.55, actualBoundingBoxAscent: z * 0.8, actualBoundingBoxDescent: z * 0.2, fontBoundingBoxAscent: z, fontBoundingBoxDescent: z * 0.3, actualBoundingBoxLeft: 0, actualBoundingBoxRight: String(s).length * z * 0.55 }; },
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }),
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }),
    createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }),
    createPattern: () => ({}), getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    isPointInPath: () => false, getLineDash: () => [],
  });
  return new Proxy(st, { get(t, k) { if (k in t) return t[k]; if (typeof k === 'symbol' || k === 'then') return undefined; return () => undefined; }, set(t, k, v) { t[k] = v; return true; } });
}

class Element extends EventTarget2 {
  constructor(tag) { super(); this.tagName = String(tag).toUpperCase(); this.style = {}; this.children = []; this.width = 300; this.height = 150; this.dataset = {}; this.classList = { add() {}, remove() {}, contains: () => false }; }
  appendChild(c) { this.children.push(c); c.parentNode = this; if (c.tagName === 'SCRIPT') queueMicrotask(() => loadScript(c)); return c; }
  removeChild(c) { this.children = this.children.filter((x) => x !== c); return c; }
  insertBefore(c) { return this.appendChild(c); }
  setAttribute(k, v) { this[k] = v; } getAttribute(k) { return this[k] ?? null; }
  getBoundingClientRect() { return { left: 0, top: 0, x: 0, y: 0, width: this._cssW || this.width, height: this._cssH || this.height, right: this.width, bottom: this.height }; }
  focus() {} blur() {} contains() { return false; }
  get offsetWidth() { return this.width; } get offsetHeight() { return this.height; }
  get clientWidth() { return this.width; } get clientHeight() { return this.height; }
}
class Canvas extends Element {
  constructor() { super('canvas'); }
  getContext(type) {
    if (type === 'webgl2') return (this._gl ||= makeGL(this));
    if (type === '2d') return (this._2d ||= make2D(this));
    return null;
  }
  toDataURL() { return 'data:image/png;base64,'; }
}

const document = new EventTarget2();
const canvasEl = new Canvas(); canvasEl.id = 'canvas';
Object.assign(document, {
  readyState: 'complete', hidden: false, visibilityState: 'visible',
  documentElement: Object.assign(new Element('html'), { lang: 'ru' }),
  body: new Element('body'), head: new Element('head'),
  createElement: (t) => (t === 'canvas' ? new Canvas() : new Element(t)),
  createElementNS: (ns, t) => new Element(t),
  getElementById: (id) => (id === 'canvas' ? canvasEl : null),
  querySelector: () => null, querySelectorAll: () => [],
  fonts: { load: async () => [], ready: Promise.resolve(), add() {}, check: () => true },
  hasFocus: () => true,
});

const win = globalThis;
Object.assign(win, new EventTarget2());
for (const k of ['addEventListener', 'removeEventListener', 'dispatchEvent']) win[k] = EventTarget2.prototype[k].bind(win);
win._l = {};
Object.assign(win, {
  window: win, self: win, document, innerWidth: W, innerHeight: H, devicePixelRatio: 1,
  screen: { width: W, height: H, orientation: { type: 'portrait-primary', angle: 0, addEventListener() {} } },
  location: { href: 'http://localhost:8080/', protocol: 'http:', hostname: 'localhost', host: 'localhost:8080', search: '', hash: '', origin: 'http://localhost:8080', pathname: '/' },
  HTMLCanvasElement: Canvas, HTMLElement: Element, HTMLImageElement: null, HTMLVideoElement: function () {},
  WebGL2RenderingContext: function () {}, WebGLRenderingContext: function () {},
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }),
  getComputedStyle: () => ({ getPropertyValue: () => '' }),
  requestAnimationFrame: (f) => setTimeout(() => f(performance.now()), 16),
  cancelAnimationFrame: (id) => clearTimeout(id),
  focus() {}, scrollTo() {}, open() {},
  ImageData: class { constructor(d, w, h) { this.data = d; this.width = w; this.height = h; } },
});
Object.defineProperty(win, 'navigator', { value: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', language: 'ru-RU', languages: ['ru-RU'], maxTouchPoints: 0, platform: 'Win32', vendor: 'Google Inc.', hardwareConcurrency: 8, deviceMemory: 8, onLine: true }, configurable: true });
const mem = new Map();
win.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), clear: () => mem.clear(), key: (i) => [...mem.keys()][i] ?? null, get length() { return mem.size; } };

const fileOf = (url) => path.join(DIST, decodeURIComponent(String(url).replace(/^https?:\/\/[^/]+/, '').replace(/^\.?\//, '').split(/[?#]/)[0]));
class Img extends EventTarget2 {
  constructor() { super(); this.width = 0; this.height = 0; this.complete = false; this.style = {}; }
  set src(v) { this._src = v; setTimeout(() => { this.width = this.naturalWidth = 2048; this.height = this.naturalHeight = 1096; this.complete = true; this.onload && this.onload({ target: this }); this.dispatchEvent({ type: 'load', target: this }); }, 1); }
  get src() { return this._src; }
  decode() { return Promise.resolve(); }
  setAttribute() {} removeAttribute() {}
}
win.Image = Img; win.HTMLImageElement = Img;

class XHR extends EventTarget2 {
  open(m, url) { this.url = url; this.readyState = 1; }
  setRequestHeader() {} overrideMimeType() {} abort() {} getAllResponseHeaders() { return ''; } getResponseHeader() { return null; }
  send() {
    setTimeout(() => {
      const f = fileOf(this.url);
      if (!fs.existsSync(f)) { this.status = 404; errors.push('404 ' + this.url); }
      else {
        this.status = 200;
        const buf = fs.readFileSync(f);
        const rt = this.responseType || '';
        this.response = rt === 'blob' ? new Blob([buf]) : rt === 'arraybuffer' ? buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length) : rt === 'json' ? JSON.parse(buf) : buf.toString('utf8');
        if (rt === '' || rt === 'text') this.responseText = this.response;
      }
      this.readyState = 4;
      const ev = { type: 'load', target: this, lengthComputable: true, loaded: 1, total: 1 };
      this.onprogress && this.onprogress({ ...ev, type: 'progress' });
      this.onload && this.onload(ev); this.dispatchEvent(ev);
      this.onreadystatechange && this.onreadystatechange(ev);
    }, 2);
  }
}
win.XMLHttpRequest = XHR;
win.fetch = async (url) => { const f = fileOf(url); if (!fs.existsSync(f)) return { ok: false, status: 404 }; const b = fs.readFileSync(f); return { ok: true, status: 200, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length), json: async () => JSON.parse(b), text: async () => b.toString() }; };

// Оболочка index.html: только то, что использует game.js.
let started = false, failed = null;
win.ShikakuBoot = {
  onResize: null,
  view: () => ({ x: 0, y: 0, w: W, h: H, dpr: 1, cw: W, ch: H }),
  fit() {}, progress() {},
  started() { started = true; log('started: первый кадр меню'); },
  failed(e) { failed = e; errors.push('boot.failed: ' + (e && e.stack || e)); },
};

const origErr = console.error, origWarn = console.warn;
console.error = (...a) => { errors.push('console.error: ' + a.map((x) => (x && x.stack) || String(x)).join(' ')); origErr(...a); };
console.warn = (...a) => { errors.push('console.warn: ' + a.map(String).join(' ')); origWarn(...a); };
process.on('uncaughtException', (e) => { errors.push('uncaught: ' + (e && e.stack || e)); });
process.on('unhandledRejection', (e) => { errors.push('unhandledRejection: ' + (e && e.stack || e)); });

function loadScript() {}
const code = fs.readFileSync(path.join(DIST, 'game.js'), 'utf8');
vm.runInThisContext(code, { filename: path.join(DIST, 'game.js') });

// Сценарий (нужна сборка --debug: window.__shikaku): меню -> уровень 1 (окно магазина с уровня: открыть, Esc —
// закрыто, пауза снята, окно паузы не открылось; сессия 50) -> подсказками до победы -> «Далее» ->
// карта -> лидеры -> лаборатория -> альбом -> пауза; на каждом шаге — кадры без исключений и с отрисовкой.
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
const key = (k, code = k) => { for (const t of ['keydown', 'keyup']) win.dispatchEvent({ type: t, key: k, code, repeat: false, preventDefault() {} }); };
const tap = (x, y) => { for (const t of ['pointerdown', 'pointerup']) canvasEl.dispatchEvent({ type: t, pointerId: 1, pointerType: 'mouse', button: 0, buttons: t === 'pointerdown' ? 1 : 0, clientX: x, clientY: y, preventDefault() {} }); };
const scene = () => { const c = win.__shikaku && win.__shikaku.SceneTree.current_scene; return c ? (c.scene_file_path || c.name) : null; };
const steps = [];
async function step(name, fn, wait = 2) {
  const d0 = draws, e0 = errors.length;
  try { await fn(); } catch (e) { errors.push('сценарий «' + name + '»: ' + (e && e.stack || e)); }
  await sleep(wait);
  steps.push({ name, scene: scene(), draws: draws - d0, errors: errors.slice(e0).filter((e) => !/YSDK/.test(e)).length });
}
async function scenario() {
  for (let i = 0; i < 100 && !started && !failed; i++) await sleep(0.1);
  await step('меню', () => {}, 2);
  if (!win.__shikaku || !started) return;
  const { SceneTree } = win.__shikaku;
  const go = (f) => { const c = SceneTree.change_scene_to_file(f); if (c !== 0) throw new Error('сцена не найдена ' + f); };
  await step('Enter в меню', () => key('Enter'), 3);
  await step('уровень 1', () => { if (!/game\.tscn/.test(scene())) go('res://scenes/game/game.tscn'); }, 3);
  await step('магазин на уровне, Esc', async () => {
    const g = SceneTree.current_scene;
    g.open_shop(); await sleep(0.6);
    if (!g.shop_panel.visible || !g.paused) throw new Error('окно магазина не открылось');
    key('Escape'); await sleep(0.6);
    if (g.shop_panel.visible || g.paused || g.pause_panel.visible) throw new Error('Esc не закрыл магазин или открыл паузу');
  }, 1);
  await step('ход подсказками до победы', async () => {
    const g = SceneTree.current_scene;
    for (let i = 0; i < 60 && !g.finished; i++) { g.hints.give(); await sleep(0.6); }
    if (!g.finished) throw new Error('уровень не пройден подсказками');
  }, 4);
  await step('касание по холсту', () => tap(360, 900), 2);
  await step('карта уровней', () => go('res://scenes/map/level_map.tscn'), 2);
  await step('колесо на карте', () => canvasEl.dispatchEvent({ type: 'wheel', deltaY: 100, deltaX: 0, clientX: 360, clientY: 640, preventDefault() {} }), 1);
  await step('лидеры', () => go('res://scenes/leaders/leaders.tscn'), 2);
  await step('лаборатория', () => go('res://scenes/lab/lab.tscn'), 2);
  await step('альбомная ориентация', () => { canvasEl.width = 1280; canvasEl.height = 720; win.ShikakuBoot.onResize && win.ShikakuBoot.onResize({ x: 0, y: 0, w: 1280, h: 720, dpr: 1, cw: 1280, ch: 720 }); }, 1);
  await step('игра в альбоме', () => go('res://scenes/game/game.tscn'), 3);
  await step('пауза Esc', () => key('Escape'), 2);
  await step('меню', () => go('res://scenes/menu/menu.tscn'), 2);
}

scenario().then(() => {
  log('шаги:');
  for (const s of steps) console.log(`  ${s.errors ? '✗' : '✓'} ${s.name.padEnd(28)} сцена ${String(s.scene).padEnd(36)} отрисовок ${s.draws}${s.errors ? ', ошибок ' + s.errors : ''}`);
  log('draw calls:', draws, 'с mipmap:', mipDraws, 'цепочек mipmap:', mipmaps, 'started:', started, 'failed:', !!failed);
  // Иконки с texture_filter LINEAR_WITH_MIPMAPS рисуются через сэмплер с mipmap; после кадра блок 0 снова без сэмплера.
  if (!mipDraws) errors.push('сценарий: ни одной отрисовки с mipmap');
  if (sampler0) errors.push('сценарий: сэмплер с mipmap остался на блоке 0 после кадра');
  const uniq = [...new Set(errors)];
  if (uniq.length) { log('сообщения (' + uniq.length + '):'); for (const e of uniq.slice(0, 20)) console.log('  - ' + e.split('\n').slice(0, 8).join('\n    ')); }
  const bad = uniq.filter((e) => /^(uncaught|unhandledRejection|boot\.failed|console\.error|сценарий|gl:|404)/.test(e) || /Aborting/.test(e));
  const ok = started && !failed && draws > 0 && !bad.length && steps.every((s) => s.draws > 0);
  log(ok ? 'OK' : 'FAIL');
  process.exit(ok ? 0 : 1);
});
