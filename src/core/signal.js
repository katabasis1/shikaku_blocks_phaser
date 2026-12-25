// Сигналы Godot: connect/disconnect/emit. Порядок вызова — порядок подключения (как в Godot).
// ctx — объект-получатель: если это узел и он освобождён (_freed), обработчик снимается сам, как в Godot
// (соединение с удалённым объектом пропадает). wait() — для `await signal` GDScript.
export class Signal {
  constructor() { this._h = []; }
  connect(fn, ctx = null, once = false) { this._h.push({ fn, ctx, once }); return this; }
  once(fn, ctx = null) { return this.connect(fn, ctx, true); }
  disconnect(fn, ctx = null) {
    const i = this._h.findIndex((h) => h.fn === fn && h.ctx === ctx);
    if (i >= 0) this._h.splice(i, 1);
  }
  is_connected(fn, ctx = null) { return this._h.some((h) => h.fn === fn && h.ctx === ctx); }
  has_connections() { return this._h.length > 0; }
  get_connections() { return this._h.slice(); }
  // Отключить все обработчики контекста ctx (узел ушёл из дерева — Godot отключает сам).
  disconnect_ctx(ctx) { this._h = this._h.filter((h) => h.ctx !== ctx); }
  emit(...args) {
    if (!this._h.length) return;
    for (const h of this._h.slice()) {
      if (h.ctx && h.ctx._freed) { this.disconnect(h.fn, h.ctx); continue; }
      if (h.once) this.disconnect(h.fn, h.ctx);
      h.fn.apply(h.ctx, args);
    }
  }
  // await sig.wait() — первый вызов emit; значение — первый аргумент (как await в GDScript).
  wait() { return new Promise((res) => this.connect((...a) => res(a.length > 1 ? a : a[0]), null, true)); }
}
