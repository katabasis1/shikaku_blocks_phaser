// Перенос scripts/daily_challenge.gd. Детерминированная ежедневная головоломка; дата — UTC, ключ YYYY-MM-DD.
import { posmod } from '../core/geom.js';

const pad = (n, w = 2) => String(n).padStart(w, '0');
const dateStr = (d) => `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

export const DailyChallenge = {
  FIRST_LEVEL: 7,
  LAST_LEVEL: 1000,
  SALT: 0x6D5A1F27,
  // Для отладки/тестов можно подменить «сейчас» (мс UTC).
  now_ms: null,

  current_date_key() { return dateStr(new Date(DailyChallenge.now_ms ?? Date.now())); },
  level_for_date(date_key) {
    const D = DailyChallenge;
    const span = D.LAST_LEVEL - D.FIRST_LEVEL + 1;
    const mixed = D._mix32((Math.imul(D.day_number(date_key), 1103515245) + D.SALT) >>> 0);
    return D.FIRST_LEVEL + posmod(mixed, span);
  },
  current_level() { return DailyChallenge.level_for_date(DailyChallenge.current_date_key()); },
  is_valid_date(k) {
    if (typeof k !== 'string' || k.length !== 10 || k[4] !== '-' || k[7] !== '-') return false;
    for (const i of [0, 1, 2, 3, 5, 6, 8, 9]) { const c = k.charCodeAt(i); if (c < 48 || c > 57) return false; }
    const y = +k.substr(0, 4), m = +k.substr(5, 2), d = +k.substr(8, 2);
    if (y < 2000 || y > 9999 || m < 1 || m > 12 || d < 1) return false;
    const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (m === 2 && DailyChallenge._leap(y)) days[1] = 29;
    return d <= days[m - 1];
  },
  day_number(k) {
    if (!DailyChallenge.is_valid_date(k)) return 0;
    let y = +k.substr(0, 4); const m = +k.substr(5, 2), d = +k.substr(8, 2);
    y -= m <= 2 ? 1 : 0;
    const era = Math.floor(y / 400);
    const yoe = y - era * 400;
    const mp = m + (m > 2 ? -3 : 9);
    const doy = Math.floor((153 * mp + 2) / 5) + d - 1;
    const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
    return era * 146097 + doe;
  },
  next_streak(last_date, current_date, old_streak) {
    const D = DailyChallenge;
    if (!D.is_valid_date(current_date)) return Math.max(1, old_streak);
    if (last_date === current_date) return Math.max(1, old_streak);
    if (D.is_valid_date(last_date) && D.day_number(current_date) === D.day_number(last_date) + 1) return Math.max(1, old_streak + 1);
    return 1;
  },
  add_days(k, days) {
    if (!DailyChallenge.is_valid_date(k)) return '';
    const t = Date.UTC(+k.substr(0, 4), +k.substr(5, 2) - 1, +k.substr(8, 2)) + days * 86400000;
    return dateStr(new Date(t));
  },
  _leap(y) { return y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0); },
  _mix32(value) {
    let x = value >>> 0;
    x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
    x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
    x = (x ^ (x >>> 16)) >>> 0;
    return x;
  },
};
