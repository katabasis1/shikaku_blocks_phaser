// Порт scripts/quality_governor.gd (QualityGovernor, 14.7b): решатель автоснижения качества. Только логика —
// push(dt) кадра -> новый уровень (2 «высокое», 1 «среднее», 0 «низкое») или -1 «ничего не менять».
// Узлов, часов и настроек не трогает (tests/quality.test.mjs кормит его синтетическими кадрами — сценарии
// tools/quality_model.py / selftest._test_quality_governor). Числа — группа «Качество» в JuiceConfig.
const clampi = (v, a, b) => Math.min(Math.max(v, a), b);

export const LEVEL_MAX = 2;
export const Phase = Object.freeze({ WARM: 0, MEASURE: 1, SETTLE: 2, VERIFY: 3, LOCKED: 4 });

export class QualityGovernor {
  constructor(config, start_level = LEVEL_MAX) {
    this.cfg = config;
    this.level = clampi(start_level, 0, LEVEL_MAX);
    this.phase = Phase.WARM;
    this.locked = false; // весь спуск ничего не дал — до конца сессии уровень не трогаем
    this.probed = false; // проба вверх уже была
    this.last_fps = 0.0; // к/с последнего законченного окна
    this._wait = 0.0;
    this._w_time = 0.0;
    this._w_frames = 0;
    this._bad = 0;
    this._good_time = 0.0;
    this._dir = 0;
    this._chain = false;
    this._chain_level = 0;
    this._chain_fps = 0.0;
  }

  // Новая сцена (или вернулись из фона): разогрев заново, окно — с нуля. Замок остаётся.
  reset() {
    this.phase = this.locked ? Phase.LOCKED : Phase.WARM;
    this._wait = 0.0;
    this._clear_window();
    this._bad = 0;
    this._good_time = 0.0;
  }

  // Кадр не в счёт (шторка, окно не в фокусе, пауза): незаконченное окно выбросить.
  skip() { this._clear_window(); }

  // Кадр длительностью dt, с. Возвращает новый уровень или -1.
  push(dt) {
    const cfg = this.cfg;
    if (this.phase === Phase.LOCKED || dt <= 0.0 || dt > cfg.quality_hitch) return -1;
    if (this.phase === Phase.WARM || this.phase === Phase.SETTLE) {
      this._wait += dt;
      const limit = this.phase === Phase.WARM ? cfg.quality_warmup : cfg.quality_settle;
      if (this._wait >= limit) {
        this.phase = this.phase === Phase.SETTLE ? Phase.VERIFY : Phase.MEASURE;
        this._wait = 0.0;
        this._clear_window();
      }
      return -1;
    }
    this._w_time += dt;
    this._w_frames += 1;
    if (this._w_time < cfg.quality_window) return -1;
    const fps = this._w_frames / this._w_time;
    this.last_fps = fps;
    this._clear_window();
    if (this.phase === Phase.VERIFY) return this._verify(fps);
    return this._measure(fps);
  }

  _measure(fps) {
    const cfg = this.cfg;
    this._bad = fps < cfg.quality_fps ? this._bad + 1 : 0;
    if (fps >= cfg.quality_fps) this._chain = false;
    if (this._bad >= cfg.quality_bad_windows && this.level > 0) {
      if (!this._chain) {
        this._chain = true;
        this._chain_level = this.level;
        this._chain_fps = fps;
      }
      return this._change(-1);
    }
    if (this.level < LEVEL_MAX && !this.probed && fps >= cfg.quality_fps_good) {
      this._good_time += cfg.quality_window;
      if (this._good_time >= cfg.quality_probe_after) {
        this.probed = true;
        return this._change(1);
      }
    } else this._good_time = 0.0;
    return -1;
  }

  _verify(fps) {
    const cfg = this.cfg;
    this.phase = Phase.MEASURE;
    this._bad = 0;
    this._good_time = 0.0;
    if (fps >= cfg.quality_fps) {
      this._chain = false;
      return -1;
    }
    if (this._dir > 0) {
      this.level -= 1; // проба вверх не выдержала
      return this.level;
    }
    if (this.level > 0) {
      this._bad = 1; // спуск продолжается: следующее плохое окно — ещё шаг
      return -1;
    }
    this._chain = false;
    if (fps < this._chain_fps * (1.0 + cfg.quality_gain)) {
      this.locked = true; // весь спуск ничего не дал — эффекты ни при чём
      this.phase = Phase.LOCKED;
      this.level = this._chain_level;
      return this.level;
    }
    return -1; // помогло, хоть и не до порога — остаёмся на низком
  }

  _change(d) {
    this._dir = d;
    this.level += d;
    this.phase = Phase.SETTLE;
    this._wait = 0.0;
    this._bad = 0;
    this._good_time = 0.0;
    return this.level;
  }

  _clear_window() { this._w_time = 0.0; this._w_frames = 0; }
}
