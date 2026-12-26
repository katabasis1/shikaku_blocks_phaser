// Мини-клиент Chrome DevTools Protocol для промо-съёмки в песочнице (сессия 26): запускает headless Chromium 92
// (SwiftShader WebGL2, распаковка — HANDOFF.txt, сессия 26 шаг 1) и даёт send/evaluate/screenshot.
// Node 24: глобальный WebSocket и fetch, без npm-пакетов.
import { spawn } from 'node:child_process';

const CHROME = process.env.CHROME || '/tmp/chrome/chromium';
export const CHROME_FLAGS = ['--headless', '--no-sandbox', '--no-zygote', '--use-gl=swiftshader', '--in-process-gpu',
  '--enable-webgl', '--ignore-gpu-blocklist', '--disable-dev-shm-usage', '--hide-scrollbars', '--mute-audio',
  '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch({ port = 9222, width = 1280, height = 720 } = {}) {
  const proc = spawn(CHROME, [...CHROME_FLAGS, `--remote-debugging-port=${port}`, `--window-size=${width},${height}`,
    '--user-data-dir=/tmp/chrome/profile_' + port, 'about:blank'], { cwd: '/tmp/chrome', stdio: ['ignore', 'ignore', 'pipe'] });
  let errlog = '';
  proc.stderr.on('data', (d) => { errlog += d; if (errlog.length > 20000) errlog = errlog.slice(-10000); });
  let target = null;
  for (let i = 0; i < 100 && !target; i++) {
    await sleep(200);
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = list.find((t) => t.type === 'page');
    } catch { /* ещё не поднялся */ }
  }
  if (!target) { proc.kill('SIGKILL'); throw new Error('chromium не поднялся: ' + errlog.slice(-2000)); }
  const cdp = new CDP(target.webSocketDebuggerUrl, proc);
  await cdp.open();
  cdp.errlog = () => errlog;
  return cdp;
}

export class CDP {
  constructor(url, proc) { this.url = url; this.proc = proc; this.id = 0; this.wait = new Map(); this.handlers = {}; this.console = []; }
  open() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.url);
      this.ws.onopen = () => resolve();
      this.ws.onerror = (e) => reject(new Error('ws error ' + (e.message || '')));
      this.ws.onmessage = (m) => {
        const msg = JSON.parse(typeof m.data === 'string' ? m.data : m.data.toString());
        if (msg.id && this.wait.has(msg.id)) {
          const { res, rej, method } = this.wait.get(msg.id);
          this.wait.delete(msg.id);
          if (msg.error) rej(new Error(method + ': ' + JSON.stringify(msg.error))); else res(msg.result);
        } else if (msg.method) {
          for (const f of this.handlers[msg.method] || []) f(msg.params);
        }
      };
    });
  }
  on(method, f) { (this.handlers[method] ||= []).push(f); }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => { this.wait.set(id, { res, rej, method }); this.ws.send(JSON.stringify({ id, method, params })); });
  }
  async init_page() {
    await this.send('Page.enable');
    await this.send('Runtime.enable');
    this.on('Runtime.consoleAPICalled', (p) => {
      const s = p.args.map((a) => (a.value !== undefined ? String(a.value) : a.description || a.type)).join(' ');
      this.console.push(`[${p.type}] ${s}`);
      if (this.console.length > 400) this.console.shift();
    });
    this.on('Runtime.exceptionThrown', (p) => {
      const d = p.exceptionDetails;
      this.console.push('[exception] ' + (d.exception ? d.exception.description : d.text));
    });
  }
  // Размер окна (CSS px) и плотность: буфер холста = w*dpr × h*dpr.
  async viewport(w, h, dpr = 1) {
    await this.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: false,
      screenWidth: w, screenHeight: h });
  }
  async navigate(url) {
    const done = new Promise((r) => this.on('Page.loadEventFired', r));
    await this.send('Page.navigate', { url });
    await done;
  }
  // Выражение JS в странице; промис дожидается. Исключение -> Error с текстом из страницы.
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) {
      const d = r.exceptionDetails;
      throw new Error('eval: ' + (d.exception ? d.exception.description : d.text));
    }
    return r.result.value;
  }
  async waitFor(expr, timeout = 60000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      if (await this.eval(`!!(${expr})`)) return true;
      await sleep(100);
    }
    throw new Error('timeout: ' + expr);
  }
  async screenshot(format = 'png', quality = 95) {
    const p = { format, fromSurface: true, captureBeyondViewport: false };
    if (format === 'jpeg') p.quality = quality;
    const r = await this.send('Page.captureScreenshot', p);
    return Buffer.from(r.data, 'base64');
  }
  close() { try { this.ws.close(); } catch { /* */ } try { this.proc.kill('SIGKILL'); } catch { /* */ } }
}
