// Порт scenes/ui/toast.gd (class_name Toast extends PanelContainer): всплывающее сообщение (13.5d, docs/STYLE.md,
// разделы 3, 7 и 11) — тёмная плотная капсула с мягкой тенью и светлой кромкой сверху (тип темы Toast —
// StyleBoxFlat), текст — ToastText (Nunito 800, белый). Ширина — по тексту, не шире места от раскладки
// (GameLayout "toast"); не влезает в строку — две строки, разбитые поровну (balance_lines), капсула растёт вверх
// от нижнего края места. Появление: прозрачность 0 -> 1 за FADE_IN и ×POP_FROM -> 1 (TRANS_BACK, POP_TIME);
// новый текст на видимом сообщении — лёгкий «тычок» ×BUMP -> 1; уход — 1 -> 0 за FADE_OUT.
import { PanelContainer, PRESET_TOP_LEFT, HORIZONTAL_ALIGNMENT_LEFT } from '../../gd/control.js';
import { AUTOWRAP_OFF } from '../../gd/text.js';
import { register_script } from '../../gd/scene.js';
import { Vector2, Rect2, gdRound } from '../../gd/math.js';
import { TRANS_BACK, EASE_OUT } from '../../gd/tween.js';

const FADE_IN = 0.15, POP_FROM = 0.9, POP_TIME = 0.25, BUMP = 1.05, FADE_OUT = 0.15;
// Строк не больше (две — разбивка поровну; три — только если слова не делятся на две).
const MAX_LINES = 3;
// Строка не начинается с тире: «Всё ещё тупик» / «— отмени ещё ход» не годится.
const NO_LINE_START = ['—', '–'];
// Конец предложения: разрыв после него лучше («Дальше — сам!» / «Ошибки больше не подсвечиваются»).
const SENTENCE_END = '.!?…';

const _kill = (t) => { if (t && t.is_valid()) t.kill(); };
const _width = (s, font, font_size) => font.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size).x;

export class Toast extends PanelContainer {
  static _gd_class = 'PanelContainer';
  static FADE_IN = FADE_IN; static POP_FROM = POP_FROM; static POP_TIME = POP_TIME; static BUMP = BUMP;
  static FADE_OUT = FADE_OUT; static MAX_LINES = MAX_LINES; static NO_LINE_START = NO_LINE_START;
  static SENTENCE_END = SENTENCE_END;

  constructor() {
    super();
    this._label = null;
    this._area = new Rect2();
    this._raw = '';      // текст без переносов (переразбить, если место сменилось)
    this._tween = null;  // появление / уход
    this._timer = null;  // скрыть через duration
    this._hiding = false;
  }

  _ready() {
    this._label = this.get_node('ToastLabel');
    this._label.autowrap_mode = AUTOWRAP_OFF; // строки режет balance_lines
    this._area = new Rect2(this.position, this.size); // до первой раскладки — место из сцены
  }

  // Место от раскладки: капсула по центру r по горизонтали, нижний край — по нижнему краю r. r — Rect2 или
  // прямоугольник GameLayout {x, y, w, h}.
  place(r) {
    this.set_anchors_preset(PRESET_TOP_LEFT);
    this._area = r instanceof Rect2 ? r.clone() : new Rect2(r.x, r.y, r.w, r.h);
    if (this._raw !== '') this._label.text = this._balanced(this._raw);
    this._fit();
  }

  // Показать text; через duration секунд скрыть (0 — висит, пока не скроют).
  show_text(text, duration = 0.0) {
    _kill(this._timer);
    const was_shown = this.is_shown();
    this._raw = text;
    this._label.text = this._balanced(text);
    this._fit();
    _kill(this._tween);
    this._hiding = false;
    this.show();
    const k = was_shown ? BUMP : POP_FROM;
    this.scale = new Vector2(k, k);
    const t = this._tween = this.create_tween().set_parallel();
    t.tween_property(this, 'modulate:a', 1.0, FADE_IN);
    t.tween_property(this, 'scale', Vector2.ONE, POP_TIME).set_trans(TRANS_BACK).set_ease(EASE_OUT);
    if (duration > 0.0) {
      this._timer = this.create_tween();
      this._timer.tween_interval(duration);
      this._timer.tween_callback(() => this.dismiss());
    }
  }

  dismiss() {
    _kill(this._timer);
    if (!this.visible || this._hiding) return;
    this._hiding = true;
    _kill(this._tween);
    const t = this._tween = this.create_tween();
    t.tween_property(this, 'modulate:a', 0.0, FADE_OUT);
    t.tween_callback(() => this._on_hidden());
  }

  // Видно и не уходит.
  is_shown() { return this.visible && !this._hiding; }

  // Текст на экране (с переносами строк balance_lines).
  shown_text() { return this._label.text; }

  // Сколько px текста влезает в строку: ширина места без полей капсулы.
  text_room() { return this._area.size.x - this.get_theme_stylebox('panel').get_minimum_size().x; }

  // Строки text через "\n": влезает в room — одна строка; иначе две по словам: если можно — по концу предложения,
  // иначе — так, чтобы длинная строка была как можно короче (вторая не начинается с тире); среди разрывов по
  // предложению тоже самый ровный. Слова не делятся на две — жадно, не больше MAX_LINES (остаток — в последнюю).
  // Python-копия — tools/layout_model.py, toast_lines.
  static balance_lines(text, font, font_size, room) {
    if (_width(text, font, font_size) <= room) return text;
    const words = text.split(' ').filter((w) => w !== ''); // split(" ", false)
    let best = '', best_w = Infinity, best_sentence = false;
    for (let i = 1; i < words.length; i++) {
      if (NO_LINE_START.includes(words[i])) continue;
      const a = words.slice(0, i).join(' ');
      const b = words.slice(i).join(' ');
      const w = Math.max(_width(a, font, font_size), _width(b, font, font_size));
      const last = a.length ? [...a].pop() : '';
      const sentence = last !== '' && SENTENCE_END.includes(last);
      if (w > room || (best_sentence && !sentence)) continue;
      if (w < best_w || (sentence && !best_sentence)) {
        best_w = w;
        best = a + '\n' + b;
        best_sentence = sentence;
      }
    }
    if (best !== '') return best;
    const lines = [];
    let cur = '';
    for (const word of words) {
      const probe = cur === '' ? word : cur + ' ' + word;
      if (cur === '' || lines.length >= MAX_LINES - 1 || _width(probe, font, font_size) <= room) {
        cur = probe;
      } else {
        lines.push(cur);
        cur = word;
      }
    }
    lines.push(cur);
    return lines.join('\n');
  }

  _balanced(text) {
    return Toast.balance_lines(text, this._label.get_theme_font('font'), this._label.get_theme_font_size('font_size'),
      this.text_room());
  }

  // Размер — наименьший для текста (текст + поля стиля), место — по центру _area, низ — по низу _area.
  _fit() {
    this.reset_size();
    const c = this._area.get_center(), e = this._area.end;
    this.position = new Vector2(gdRound(c.x - this.size.x * 0.5), gdRound(e.y - this.size.y));
    this.pivot_offset = this.size.mul(0.5);
  }

  _on_hidden() {
    this._hiding = false;
    this.hide();
    this.scale = Vector2.ONE;
  }
}

register_script('res://scenes/ui/toast.gd', Toast);
