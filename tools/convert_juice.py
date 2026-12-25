#!/usr/bin/env python3
"""scripts/juice_config.gd -> src/scripts/juice_config.js (числа @export, OFF, KEEP_ON_OFF + методы руками ниже).
Запуск: python3 tools/convert_juice.py /tmp/src/shikaku_blocks-main/scripts/juice_config.gd src/scripts/juice_config.js"""
import re, sys
src = open(sys.argv[1], encoding='utf8').read()

def js_val(v):
    v = v.strip()
    v = re.sub(r'Vector2\(([^,]+),\s*([^)]+)\)', r'{ x: \1, y: \2 }', v)
    v = v.replace('Vector2.ONE', '{ x: 1, y: 1 }')
    v = re.sub(r'PackedInt32Array\(\[(.*)\]\)', r'[\1]', v)
    return v

props = re.findall(r'^@export var (\w+) := (.+)$', src, re.M)
off_body = re.search(r'const OFF := \{(.*?)\n\}', src, re.S).group(1)
off = re.findall(r'&"(\w+)":\s*(Vector2\.ONE|[-\d.]+)', off_body)
keep = re.findall(r'&"(\w+)"', re.search(r'const KEEP_ON_OFF.*?\[(.*?)\n\]', src, re.S).group(1))
names = [p[0] for p in props]
assert len(off) + len(keep) == len(names), (len(off), len(keep), len(names))
L = ['// АВТОГЕНЕРАЦИЯ tools/convert_juice.py из scripts/juice_config.gd (+ theme/juice.tres — без переопределений).',
     '// Числа эффектов; методы — как в Godot. Vector2 -> {x,y}, PackedInt32Array -> массив.', '',
     'export const JUICE_DEFAULTS = {']
L += [f'  {n}: {js_val(v)},' for n, v in props]
L += ['};', '', 'export const JUICE_OFF = {']
L += [f'  {n}: {js_val(v)},' for n, v in off]
L += ['};', '', 'export const JUICE_KEEP_ON_OFF = [' + ', '.join(f"'{k}'" for k in keep) + '];', '']
L += [r'''const clone = (v) => (v && typeof v === 'object' ? (Array.isArray(v) ? v.slice() : { ...v }) : v);

export class JuiceConfig {
  constructor() {
    for (const k in JUICE_DEFAULTS) this[k] = clone(JUICE_DEFAULTS[k]);
    this._off = false; this._saved = {}; this._listeners = [];
  }
  // Сила хода (14.4): lines — линий закрыто ходом, streak — длина серии вместе с ним; −1 — линий нет.
  combo_power(lines, streak) {
    if (lines <= 0) return -1;
    return Math.min(Math.max(lines - 1 + Math.max(streak, 1) - 1, 0), Math.max(this.combo_max, 0));
  }
  combo_pitch(power) {
    const s = this.combo_semitones;
    if (s.length === 0 || power < 0) return 1.0;
    return Math.pow(2, s[Math.min(power, s.length - 1)] / 12);
  }
  star_pitch(index) {
    const s = this.star_semitones;
    if (s.length === 0 || index < 0) return 1.0;
    return Math.pow(2, s[Math.min(index, s.length - 1)] / 12);
  }
  effects_off() { return this._off; }
  set_effects_off(on) {
    if (on === this._off) return;
    if (on) {
      this._saved = {};
      for (const k in JUICE_OFF) { this._saved[k] = this[k]; this[k] = clone(JUICE_OFF[k]); }
    } else {
      for (const k in this._saved) this[k] = this._saved[k];
      this._saved = {};
    }
    this._off = on;
    for (const f of this._listeners.slice()) f();
  }
  // Сигнал Resource.changed.
  on_changed(f) { this._listeners.push(f); }
  off_changed(f) { const i = this._listeners.indexOf(f); if (i >= 0) this._listeners.splice(i, 1); }
  number_names() { return Object.keys(JUICE_DEFAULTS); }
  off_list_errors() {
    const errs = [];
    for (const n of this.number_names()) {
      const off = n in JUICE_OFF, keep = JUICE_KEEP_ON_OFF.includes(n);
      if (off === keep) errs.push(`${n}: ${off ? 'и в OFF, и в KEEP_ON_OFF' : 'нет ни в OFF, ни в KEEP_ON_OFF'}`);
    }
    for (const k in JUICE_OFF) if (!(k in JUICE_DEFAULTS)) errs.push(`OFF.${k}: такого числа нет`);
    for (const k of JUICE_KEEP_ON_OFF) if (!(k in JUICE_DEFAULTS)) errs.push(`KEEP_ON_OFF: ${k} — такого числа нет`);
    return errs;
  }
}
// theme/juice.tres: общий ресурс (Juice читает его при запуске).
export const JUICE = new JuiceConfig();
''']
open(sys.argv[2], 'w', encoding='utf8').write('\n'.join(L))
print(len(names), 'numbers,', len(off), 'off,', len(keep), 'keep')
