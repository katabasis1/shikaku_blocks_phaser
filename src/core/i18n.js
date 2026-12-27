// TranslationServer + tr(): ключ — русский msgid, запасной язык — ru (project.godot: locale/fallback="ru").
import en from '../i18n/en.js';
import tr_ from '../i18n/tr.js';
import es from '../i18n/es.js';
import pt from '../i18n/pt.js';
import fr from '../i18n/fr.js';
import de from '../i18n/de.js';
import it from '../i18n/it.js';
import { Signal } from './signal.js';
import PORT_TEXTS from '../i18n/port_texts.js';
const TABLES = { en, tr: tr_, es, pt, fr, de, it }; // сессия 26: + es, pt (бразильский), fr; сессия 30: + de, it
// Сессия 37: строки только порта (i18n/port_texts.js); перевод из .po, если есть, важнее.
for (const [id, row] of Object.entries(PORT_TEXTS)) for (const code in TABLES) if (row[code] && !TABLES[code][id]) TABLES[code][id] = row[code];
let locale = 'ru';
export const TranslationServer = {
  changed: new Signal(), // NOTIFICATION_TRANSLATION_CHANGED
  get_locale() { return locale; },
  set_locale(code) {
    if (code === locale) return;
    locale = code;
    if (typeof document !== 'undefined') document.documentElement.lang = code;
    TranslationServer.changed.emit();
  },
};
export function tr(msgid) {
  const t = TABLES[locale];
  return (t && t[msgid]) || msgid;
}
// Оператор % GDScript для строк формата: %d, %s, %02d, %.1f, %%.
export function fmt(f, ...args) {
  if (args.length === 1 && Array.isArray(args[0])) args = args[0];
  let i = 0;
  return f.replace(/%([-0]?)(\d*)(?:\.(\d+))?([dsf%])/g, (m, flag, width, prec, type) => {
    if (type === '%') return '%';
    const v = args[i++];
    let s;
    if (type === 'd') s = String(Math.trunc(Number(v)));
    else if (type === 'f') s = Number(v).toFixed(prec === undefined ? 6 : +prec);
    else s = String(v);
    if (width) {
      const w = +width;
      if (flag === '-') s = s.padEnd(w, ' ');
      else if (flag === '0' && type !== 's') { const neg = s.startsWith('-'); s = (neg ? '-' : '') + s.slice(neg ? 1 : 0).padStart(w - (neg ? 1 : 0), '0'); }
      else s = s.padStart(w, ' ');
    }
    return s;
  });
}
