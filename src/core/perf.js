// Замеры кадра для отладочного счётчика (FpsMeter, правка 26.12 «тормозит на iPhone X»). Mac для записи
// производительности Safari у пользователя нет, поэтому разбивка кадра выводится прямо на экран телефона:
// сколько миллисекунд уходит на логику (SceneTree.frame) и на отрисовку (наш JS + вызовы WebGL), сколько ждёт
// видеочип (readPixels 1×1 раз в секунду, только при открытом счётчике), сколько текстур загружено и строк
// текста растрировано за секунду. Счёт в сборке для игроков тоже идёт (пара сложений за кадр), но не выводится.
export const Perf = {
  mode: 0,            // 0 — обычный кадр; 1 — «без отрисовки»: дерево не рисуется, только счётчик (отладка)
  meter_on: false,    // счётчик на экране: включает пробу видеочипа
  pp: '?',            // powerPreference созданного контекста (getContextAttributes)
  // накопление за текущее окно
  _t0: 0, _prev: 0, _n: 0, _frame: 0, _logic: 0, _render: 0, _uploads: 0, _upload_px: 0, _texts: 0,
  // опубликованные средние за последнее окно (~1 с)
  fps: 0, frame_ms: 0, logic_ms: 0, render_ms: 0, uploads: 0, upload_mpx: 0, texts: 0, gpu_ms: -1, worst_ms: 0,
  _worst: 0, _gpu_due: 0,
  // Начало кадра (до логики): интервал между кадрами.
  begin(now) {
    if (this._prev) { const d = now - this._prev; this._frame += d; this._n++; if (d > this._worst) this._worst = d; }
    this._prev = now;
    if (!this._t0) this._t0 = now;
    if (now - this._t0 >= 1000 && this._n > 0) {
      const n = this._n, sec = (now - this._t0) / 1000;
      this.fps = n / sec; this.frame_ms = this._frame / n; this.worst_ms = this._worst;
      this.logic_ms = this._logic / n; this.render_ms = this._render / n;
      this.uploads = this._uploads / sec; this.upload_mpx = this._upload_px / sec / 1e6; this.texts = this._texts / sec;
      this._t0 = now; this._n = 0; this._frame = 0; this._worst = 0; this._logic = 0; this._render = 0;
      this._uploads = 0; this._upload_px = 0; this._texts = 0;
    }
  },
  logic(ms) { this._logic += ms; },
  render(ms) { this._render += ms; },
  upload(px) { this._uploads++; this._upload_px += px || 0; },
  text() { this._texts++; },
  // Пора ли мерить видеочип (раз в секунду и только при открытом счётчике).
  gpu_due(now) { if (!this.meter_on || now < this._gpu_due) return false; this._gpu_due = now + 1000; return true; },
};
