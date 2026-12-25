// Окружение: отладочная сборка (OS.is_debug_build), платформа (OS.has_feature), время (Time.get_ticks_msec).
// DEBUG подставляет сборщик (tools/build.mjs: --define __DEBUG__); в node-тестах — true.
/* global __DEBUG__ */
export const DEBUG = typeof __DEBUG__ !== 'undefined' ? __DEBUG__ : true;
const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
export const OS = {
  is_debug_build: () => DEBUG,
  // web_android / web_ios / web_macos / web_windows / web_linuxbsd — как фичи веб-экспорта Godot.
  has_feature(f) {
    switch (f) {
      case 'web': return typeof window !== 'undefined';
      case 'android': case 'web_android': return /Android/i.test(ua);
      case 'ios': case 'web_ios': return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1);
      case 'web_macos': return /Macintosh/.test(ua) && !OS.has_feature('web_ios');
      case 'web_windows': return /Windows/.test(ua);
      case 'web_linuxbsd': return /Linux|BSD/.test(ua) && !/Android/i.test(ua);
      case 'mobile': return OS.has_feature('web_android') || OS.has_feature('web_ios');
    }
    return false;
  },
  get_locale_language() {
    const l = (typeof navigator !== 'undefined' && (navigator.language || (navigator.languages || [])[0])) || 'en';
    return l.slice(0, 2).toLowerCase();
  },
};
const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
export const Time = {
  get_ticks_msec: () => Math.floor((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0),
  get_ticks_usec: () => Math.floor(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0) * 1000),
  get_unix_time_from_system: () => Date.now() / 1000,
};
// int() GDScript для Variant из сохранений/JSON: число — к нулю, bool — 0/1, строка — как String.to_int().
export function gdInt(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.trunc(v) : 0;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'string') {
    let acc = 0, sign = 1, any = false;
    for (const c of v) {
      if (c === '.') break;
      if (c >= '0' && c <= '9') { acc = acc * 10 + (c.charCodeAt(0) - 48); any = true; } else if (c === '-' && !any) sign = -1;
    }
    return sign * acc;
  }
  return 0;
}
export const gdBool = (v) => (typeof v === 'string' ? v.length > 0 : !!v);
export const isNum = (v) => typeof v === 'number';
export const isDict = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
