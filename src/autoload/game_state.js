// Перенос autoload/game_state.gd. Прогресс, настройки, сохранение (ConfigFile user:// -> Storage/localStorage).
// Словари с ключом-уровнем (int) — Map: порядок вставки как в Dictionary Godot, ключи — числа.
import { Signal } from '../core/signal.js';
import { Storage } from '../core/storage.js';
import { OS, gdInt, isNum, isDict } from '../core/env.js';
import { TranslationServer } from '../core/i18n.js';
import { DailyChallenge } from '../scripts/daily_challenge.js';
import { Tutorial } from '../scripts/tutorial.js';
import { Chapters } from '../scripts/chapters.js';
import { AudioServer } from './audio.js';
import { Analytics } from './analytics.js';
import { clampi } from '../core/geom.js';

const mapToObj = (m) => { const o = {}; for (const [k, v] of m) o[String(k)] = v; return o; };

export const GameState = {
  settings_changed: new Signal(),
  progress_changed: new Signal(),
  level_completed: new Signal(), // (level, stars, score)
  daily_completed: new Signal(), // (date_key, streak, stars, score)
  hint_used: new Signal(), // (level)
  saved: new Signal(), // (data)

  SAVE_PATH: 'save.cfg',
  LEADERBOARD_MAX: 1 << 30,
  SAVE_VERSION: 10,
  // 21.7 (сессии 37–38): покупки. Запас вида = сумма засчитанных покупок − потрачено. Засчитанные — журнал shop_paid
  // (токен покупки Яндекса -> вид и количество): облако и устройство сливаются ОБЪЕДИНЕНИЕМ журналов, поэтому покупка на
  // втором устройстве до синхронизации не теряется, а один токен не засчитывается дважды (сессия 38: раньше «куплено»
  // сливалось максимумом и две такие покупки давали одну). «Потрачено» только растёт и сливается максимумом
  // (одновременные траты на двух устройствах — игроку в плюс). Сброс прогресса (wipe/reset) покупки не трогает.
  SHOP_KINDS: ['hints', 'revives'],
  SHOP_PAID_MAX: 1000, // предел журнала при загрузке — защита от мусора (столько покупок у живого игрока не бывает)
  shop_changed: new Signal(),
  no_ads: false,
  shop_paid: new Map(), // токен -> { kind, amount }, в порядке засчитывания
  shop_spent: { hints: 0, revives: 0 },
  // Сессия 62 (22.3): награда за главу — +CHAPTER_HINTS подсказок в запас, когда уровень игрока ушёл за последний
  // уровень главы (прошёл его или пропустил за рекламу). Засчитывается записью журнала покупок shop_paid с токеном
  // 'chapter:N' (вид hints) — одна на главу: облако сливает журналы объединением (не задвоится), сброс прогресса
  // журнал не трогает (повторно не начислится), уже пройденные главы засчитываются при загрузке (задним числом).
  CHAPTER_HINTS: 3,
  CHAPTER_TOKEN: 'chapter:',
  // Сессия 62: что из альбома игрок уже видел (id наград Album.unlocked_ids) — красная точка на кнопке альбома.
  // Только на этом устройстве (settings.cfg), в облачное сохранение не входит; не больше ALBUM_SEEN_MAX.
  album_seen: new Set(),
  ALBUM_SEEN_MAX: 200,
  SETTINGS_PATH: 'settings.cfg',
  // Попытки уровней (сессия 25): только на этом устройстве, в облачное сохранение не входят.
  ATTEMPTS_PATH: 'attempts.cfg',
  ATTEMPTS_MAX: 30,
  // Сессия 49: поле попытки — засчитанные ходы [слот лотка, x, y, w, h] по порядку (повтор даёт то же поле, лоток и
  // очки). Больше ATTEMPT_MOVES_MAX ходов или битый ход — поле не восстанавливается (сердца и подсказки остаются).
  ATTEMPT_MOVES_MAX: 400,
  ATTEMPT_SIG_MAX: 64,
  BUS_MUSIC: 'Music',
  BUS_SFX: 'SFX',
  LANGUAGES: ['ru', 'en', 'tr', 'es', 'pt', 'fr', 'de', 'it'], // сессия 26: + es, pt, fr; сессия 30: + de, it
  RUSSIAN_SPEAKING: ['ru', 'be', 'kk', 'uk', 'uz'],
  // Сессия 34: ручной выбор языка в настройках. Названия — на самом языке (в выпадающем списке не переводятся).
  LANGUAGE_NAMES: { ru: 'Русский', en: 'English', tr: 'Türkçe', es: 'Español', pt: 'Português', fr: 'Français',
    de: 'Deutsch', it: 'Italiano' },

  level: 1,
  total_score: 0,
  level_stars: new Map(),
  level_best: new Map(),
  level_skipped: new Map(),
  legacy_score: 0,
  epoch: 0,
  tutorial: 0,
  daily_last_date: '',
  daily_streak: 0,
  daily_best_streak: 0,
  daily_last_score: 0,
  daily_last_stars: 0,
  daily_frozen: false,
  leaderboard_sent: new Map(),
  daily_requested: false,
  requested_level: 0,
  hearts_outs: new Map(),
  // Незаконченные попытки (сессия 25): ключ 'l:<уровень>' или 'd:<дата задачи дня>' ->
  // {left, mistakes, revives, free_used, hints, moves, sig}. Сердца, ошибки и подсказки уровня живут до победы на нём:
  // выход в меню, перезагрузка и «Заново» в окне «Сердца закончились» их не возвращают. Сессия 49: и поле — moves
  // (засчитанные ходы) и sig (подпись уровня, Game.level_sig: уровень изменился — старые ходы к нему не подходят);
  // «Заново» в окне сердец поле очищает. Порядок Map — от старых к новым.
  attempts: new Map(),
  music_on: true,
  sfx_on: true,
  reduce_motion: false,
  quality_level: 2,
  review_prompted: false,
  // '' — игрок язык не выбирал (язык берётся из SDK/браузера); иначе код из LANGUAGES. Только на этом устройстве
  // (settings.cfg), в облачное сохранение не входит. Выбор игрока важнее языка SDK.
  language_choice: '',
  _auto_language: 'ru',
  _mute_reasons: new Map(),
  _legacy_sound_on: true,

  // _ready
  init() {
    GameState.set_language(OS.get_locale_language());
    GameState.load_game();
    GameState.load_attempts();
    GameState.load_settings();
    GameState.apply_audio();
    if (typeof document !== 'undefined') {
      // NOTIFICATION_APPLICATION_FOCUS_OUT/IN, PAUSED/RESUMED.
      document.addEventListener('visibilitychange', () => GameState.set_audio_suspended('focus', document.hidden));
      window.addEventListener('blur', () => GameState.set_audio_suspended('focus', true));
      window.addEventListener('focus', () => GameState.set_audio_suspended('focus', false));
      window.addEventListener('pagehide', () => GameState.set_audio_suspended('focus', true));
    }
  },
  // Язык браузера/SDK (как в Godot). С сессии 34 только запоминается; применяет _apply_language — выбор игрока важнее.
  set_language(lang) {
    GameState._auto_language = GameState.language_code(lang);
    GameState._apply_language();
  },
  language_code(lang) {
    let code = String(lang ?? '').toLowerCase().slice(0, 2);
    if (GameState.RUSSIAN_SPEAKING.includes(code)) code = 'ru';
    else if (!GameState.LANGUAGES.includes(code)) code = 'en';
    return code;
  },
  current_language() { return TranslationServer.get_locale(); },
  _apply_language() {
    const S = GameState;
    const code = S.LANGUAGES.includes(S.language_choice) ? S.language_choice : S._auto_language;
    if (TranslationServer.get_locale() !== code) TranslationServer.set_locale(code);
  },
  // Ручной выбор в настройках (LanguagePicker). code — из LANGUAGES; '' — снова «как SDK».
  choose_language(code) {
    const S = GameState;
    code = code === '' ? '' : String(code);
    if (code !== '' && !S.LANGUAGES.includes(code)) return;
    const was = S.current_language();
    S.language_choice = code;
    S._apply_language();
    S.save_settings();
    const now = S.current_language();
    if (was !== now) Analytics.language_changed(was, now);
    S.settings_changed.emit();
  },

  complete_level(finished_level, stars, score) {
    const S = GameState;
    const gain = Math.max(0, score - S.get_best(finished_level));
    if (gain > 0) S.level_best.set(finished_level, score);
    S.level_stars.set(finished_level, Math.max(S.get_stars(finished_level), stars));
    S.level_skipped.delete(finished_level);
    if (finished_level >= S.level) S.level = finished_level + 1;
    const granted = S._grant_chapters().length > 0;
    S._recount_total();
    S.save_game();
    S.level_completed.emit(finished_level, stars, score);
    if (granted) S.shop_changed.emit();
    return gain;
  },
  complete_daily(date_key, stars, score) {
    const S = GameState;
    if (!DailyChallenge.is_valid_date(date_key)) return false;
    let changed = false;
    if (S.daily_last_date !== date_key) {
      S.daily_streak = DailyChallenge.next_streak(S.daily_last_date, date_key, S.daily_streak);
      S.daily_last_date = date_key;
      S.daily_last_score = Math.max(0, score);
      S.daily_last_stars = clampi(stars, 0, 3);
      S.daily_best_streak = Math.max(S.daily_best_streak, S.daily_streak);
      S.daily_frozen = false;
      changed = true;
    } else {
      if (S.daily_frozen) {
        S.daily_frozen = false;
        S.daily_streak += 1;
        S.daily_best_streak = Math.max(S.daily_best_streak, S.daily_streak);
        changed = true;
      }
      if (score > S.daily_last_score) { S.daily_last_score = score; changed = true; }
      if (stars > S.daily_last_stars) { S.daily_last_stars = clampi(stars, 0, 3); changed = true; }
    }
    if (changed) {
      S.save_game();
      S.daily_completed.emit(S.daily_last_date, S.daily_streak, S.daily_last_stars, S.daily_last_score);
    }
    return changed;
  },
  daily_current_streak(today = '') {
    const S = GameState;
    const key = today !== '' ? today : DailyChallenge.current_date_key();
    if (!DailyChallenge.is_valid_date(key) || !DailyChallenge.is_valid_date(S.daily_last_date)) return 0;
    const gap = DailyChallenge.day_number(key) - DailyChallenge.day_number(S.daily_last_date);
    return gap === 0 || gap === 1 ? S.daily_streak : 0;
  },
  freezable_streak(today = '', min_streak = 1) {
    const S = GameState;
    const key = today !== '' ? today : DailyChallenge.current_date_key();
    if (!DailyChallenge.is_valid_date(key) || !DailyChallenge.is_valid_date(S.daily_last_date)) return 0;
    if (DailyChallenge.day_number(key) - DailyChallenge.day_number(S.daily_last_date) !== 2) return 0;
    if (S.daily_frozen || S.daily_streak < Math.max(1, min_streak)) return 0;
    return S.daily_streak;
  },
  freeze_streak(today = '') {
    const S = GameState;
    const key = today !== '' ? today : DailyChallenge.current_date_key();
    if (S.freezable_streak(key) === 0) return false;
    S.daily_last_date = DailyChallenge.add_days(key, -1);
    S.daily_last_score = 0;
    S.daily_last_stars = 0;
    S.daily_frozen = true;
    S.save_game();
    S.progress_changed.emit();
    return true;
  },
  daily_is_completed(date_key = '') {
    const key = date_key !== '' ? date_key : DailyChallenge.current_date_key();
    return DailyChallenge.is_valid_date(key) && GameState.daily_last_date === key;
  },
  has_skill(skill) { return (GameState.tutorial & skill) === skill; },
  learn(skill) {
    if ((GameState.tutorial & skill) === skill) return;
    GameState.tutorial |= skill;
    GameState.save_game();
    Analytics.tutorial_step(skill);
  },
  leaderboard_best(board) { return GameState.leaderboard_sent.get(board) | 0; },
  note_leaderboard_sent(board, value) {
    if (board === '' || value <= GameState.leaderboard_best(board)) return false;
    GameState.leaderboard_sent.set(board, Math.min(value, GameState.LEADERBOARD_MAX));
    GameState.save_game();
    return true;
  },
  get_stars(for_level) { return GameState.level_stars.get(for_level) | 0; },
  skip_level(n) {
    const S = GameState;
    if (n !== S.level || n < 1) return false;
    S.level_skipped.set(n, true);
    S.level = n + 1;
    const granted = S._grant_chapters().length > 0;
    S.save_game();
    S.progress_changed.emit();
    if (granted) S.shop_changed.emit();
    return true;
  },
  // --- Награды глав (сессия 62, 22.3) ---
  chapter_token(c) { return GameState.CHAPTER_TOKEN + c; },
  // Сколько глав пройдено, если текущий (первый непройденный) уровень — level: все главы ниже главы уровня level.
  chapters_done(level = GameState.level) { return Math.max(0, Chapters.number_of(Math.max(1, level)) - 1); },
  chapter_rewarded(c) { return GameState.has_shop_token(GameState.chapter_token(c)); },
  // Засчитать награды пройденных глав, которых ещё нет в журнале (без сохранения и сигнала) -> номера новых глав.
  _grant_chapters() {
    const S = GameState, got = [];
    const done = S.chapters_done();
    for (let c = 1; c <= done && S.shop_paid.size < S.SHOP_PAID_MAX; c++) {
      const t = S.chapter_token(c);
      if (!S.shop_paid.has(t)) { S.shop_paid.set(t, { kind: 'hints', amount: S.CHAPTER_HINTS }); got.push(c); }
    }
    return got;
  },
  // Альбом: игрок увидел награды ids (Album.unlocked_ids) — запомнить (только settings.cfg). true — что-то новое.
  set_album_seen(ids) {
    const S = GameState;
    let changed = false;
    for (const id of ids) {
      if (S.album_seen.size >= S.ALBUM_SEEN_MAX) break;
      const k = String(id);
      if (k !== '' && !S.album_seen.has(k)) { S.album_seen.add(k); changed = true; }
    }
    if (changed) S.save_settings();
    return changed;
  },
  is_skipped(n) { return GameState.level_skipped.has(n) && GameState.get_stars(n) === 0; },
  note_hearts_out(n) {
    const times = (GameState.hearts_outs.get(n) | 0) + 1;
    GameState.hearts_outs.set(n, times);
    return times;
  },
  hearts_outs_of(n) { return GameState.hearts_outs.get(n) | 0; },
  // --- Попытки уровней (сессия 25) ---
  // Запись попытки по ключу или null.
  attempt_of(key) {
    const r = GameState.attempts.get(key);
    return r ? { ...r, moves: r.moves.map((m) => m.slice()) } : null;
  },
  // Запомнить попытку: запись — в конец (самые старые вытесняются сверх ATTEMPTS_MAX); у задачи дня хранится только
  // текущая дата.
  save_attempt(key, rec) {
    const S = GameState;
    if (!key) return;
    const r = S._attempt_from_save(rec);
    if (!r) return;
    S.attempts.delete(key);
    if (key.startsWith('d:')) for (const k of [...S.attempts.keys()]) if (k.startsWith('d:')) S.attempts.delete(k);
    S.attempts.set(key, r);
    while (S.attempts.size > S.ATTEMPTS_MAX) S.attempts.delete(S.attempts.keys().next().value);
    S._store_attempts();
  },
  // Уровень пройден или пропущен — попытка закончена.
  clear_attempt(key) {
    if (!GameState.attempts.delete(key)) return;
    GameState._store_attempts();
  },
  load_attempts() {
    const S = GameState;
    S.attempts = new Map();
    const cfg = Storage.load(S.ATTEMPTS_PATH);
    if (!cfg || !isDict(cfg.attempts)) return;
    for (const k in cfg.attempts) {
      if (!/^(l:\d+|d:.+)$/.test(k)) continue;
      const r = S._attempt_from_save(cfg.attempts[k]);
      if (r) S.attempts.set(k, r);
    }
    while (S.attempts.size > S.ATTEMPTS_MAX) S.attempts.delete(S.attempts.keys().next().value);
  },
  _attempt_from_save(raw) {
    if (!isDict(raw)) return null;
    const n = (v) => (isNum(v) ? Math.max(0, gdInt(v)) : 0);
    return { left: n(raw.left), mistakes: n(raw.mistakes), revives: n(raw.revives), free_used: raw.free_used === true,
      on_stock: raw.on_stock === true, // сессия 57: попытка продолжена за купленное (Hearts.on_stock)
      hints: n(raw.hints), moves: GameState._moves_from_save(raw.moves),
      sig: typeof raw.sig === 'string' && raw.sig.length <= GameState.ATTEMPT_SIG_MAX ? raw.sig : '' };
  },
  // Ходы поля из сохранения: массив [слот, x, y, w, h] целых (слот 0..2, w и h от 1). Что-то не так — пусто (поле с
  // нуля): ходы зависят друг от друга, часть без остальных не годится.
  _moves_from_save(raw) {
    if (!Array.isArray(raw) || raw.length > GameState.ATTEMPT_MOVES_MAX) return [];
    const out = [];
    for (const m of raw) {
      if (!Array.isArray(m) || m.length !== 5 || !m.every((v) => Number.isInteger(v) && v >= 0 && v <= 1000)) return [];
      if (m[0] > 2 || m[3] < 1 || m[4] < 1) return [];
      out.push(m.slice());
    }
    return out;
  },
  _store_attempts() {
    if (!Storage.save(GameState.ATTEMPTS_PATH, { attempts: mapToObj(GameState.attempts) })) console.warn('Не удалось сохранить попытку');
  },
  has_progress() {
    const S = GameState;
    return S.level > 1 || S.level_stars.size > 0 || S.level_best.size > 0 || S.legacy_score > 0 || S.daily_last_date !== '';
  },
  tutorial_done() { return GameState.level > Tutorial.LEVELS; },
  get_best(for_level) { return GameState.level_best.get(for_level) | 0; },
  _recount_total() {
    let sum = GameState.legacy_score;
    for (const v of GameState.level_best.values()) sum += v | 0;
    GameState.total_score = sum;
  },

  // --- Настройки --- (сессия 58: вибрации нет — vibration_on / set_vibration / can_vibrate убраны; старое
  // vibration_on в settings.cfg просто не читается)
  set_music(enabled) { GameState.music_on = enabled; GameState._settings_updated(); },
  set_sfx(enabled) { GameState.sfx_on = enabled; GameState._settings_updated(); },
  set_reduce_motion(enabled) { GameState.reduce_motion = enabled; GameState._settings_updated(); },
  set_quality_level(value) {
    const v = clampi(value, 0, 2);
    if (v === GameState.quality_level) return;
    GameState.quality_level = v;
    GameState.save_settings();
  },
  _settings_updated() { GameState.apply_audio(); GameState.save_settings(); GameState.settings_changed.emit(); },
  set_audio_suspended(reason, suspended) {
    if (suspended) GameState._mute_reasons.set(reason, true); else GameState._mute_reasons.delete(reason);
    GameState.apply_audio();
  },
  is_audio_suspended() { return GameState._mute_reasons.size > 0; },
  apply_audio() {
    AudioServer.set_bus_mute('Master', GameState.is_audio_suspended());
    AudioServer.set_bus_mute(GameState.BUS_MUSIC, !GameState.music_on);
    AudioServer.set_bus_mute(GameState.BUS_SFX, !GameState.sfx_on);
  },
  save_settings() {
    const S = GameState;
    if (!Storage.save(S.SETTINGS_PATH, { settings: {
      music_on: S.music_on, sfx_on: S.sfx_on, reduce_motion: S.reduce_motion,
      quality_level: S.quality_level, review_prompted: S.review_prompted, language: S.language_choice,
      album_seen: [...S.album_seen] } })) console.warn('Не удалось сохранить настройки');
  },
  load_settings() {
    const S = GameState;
    const cfg = Storage.load(S.SETTINGS_PATH);
    const s = cfg && isDict(cfg.settings) ? cfg.settings : null;
    if (!s) {
      S.music_on = S._legacy_sound_on;
      S.sfx_on = S._legacy_sound_on;
      S.save_settings();
      return;
    }
    S.music_on = !!(s.music_on ?? true);
    S.sfx_on = !!(s.sfx_on ?? true);
    S.reduce_motion = !!(s.reduce_motion ?? false) && OS.is_debug_build();
    S.quality_level = clampi(gdInt(s.quality_level ?? 2), 0, 2);
    S.review_prompted = !!(s.review_prompted ?? false);
    const lang = String(s.language ?? '');
    S.language_choice = S.LANGUAGES.includes(lang) ? lang : '';
    S.album_seen = new Set();
    for (const id of Array.isArray(s.album_seen) ? s.album_seen : []) {
      if (S.album_seen.size >= S.ALBUM_SEEN_MAX) break;
      if (typeof id === 'string' && id !== '') S.album_seen.add(id);
    }
    S._apply_language();
  },

  // --- Сохранение ---
  get_save_data() {
    const S = GameState;
    return {
      version: S.SAVE_VERSION,
      epoch: S.epoch,
      level: S.level,
      total_score: S.total_score,
      legacy_score: S.legacy_score,
      level_stars: mapToObj(S.level_stars),
      level_best: mapToObj(S.level_best),
      level_skipped: [...S.level_skipped.keys()].map((k) => k | 0).sort((a, b) => a - b),
      tutorial: S.tutorial,
      daily: { date: S.daily_last_date, streak: S.daily_streak, best_streak: S.daily_best_streak,
        score: S.daily_last_score, stars: S.daily_last_stars, frozen: S.daily_frozen },
      leaderboard: mapToObj(S.leaderboard_sent),
      shop: S._shop_to_save(),
    };
  },
  // --- Покупки (21.7): «Без рекламы» и запасы подсказок/сердец. Логика покупок — autoload/shop.js. ---
  // Сколько единиц вида kind куплено всего (сумма журнала).
  stock_bought(kind, paid = GameState.shop_paid) { let n = 0; for (const p of paid.values()) if (p.kind === kind) n += p.amount; return n; },
  stock_left(kind) {
    const S = GameState;
    return S.SHOP_KINDS.includes(kind) ? Math.max(0, S.stock_bought(kind) - S.shop_spent[kind]) : 0;
  },
  // Потратить одну единицу запаса kind; false — запаса нет.
  spend_stock(kind) {
    const S = GameState;
    if (S.stock_left(kind) <= 0) return false;
    S.shop_spent[kind] += 1;
    S.save_game();
    S.shop_changed.emit();
    return true;
  },
  // Засчитать покупку: +amount к запасу kind; token — токен покупки Яндекса (тот же второй раз не засчитывается).
  add_stock(kind, amount, token) {
    const S = GameState;
    const t = token === null || token === undefined ? '' : String(token);
    if (!S.SHOP_KINDS.includes(kind) || !isNum(amount) || gdInt(amount) <= 0 || t === '' || S.has_shop_token(t)) return false;
    S.shop_paid.set(t, { kind, amount: gdInt(amount) });
    S.save_game();
    S.shop_changed.emit();
    return true;
  },
  has_shop_token(token) { return GameState.shop_paid.has(String(token)); },
  set_no_ads(on) {
    const S = GameState;
    if (S.no_ads === !!on) return false;
    S.no_ads = !!on;
    S.save_game();
    S.shop_changed.emit();
    return true;
  },
  // В сохранении: shop = { no_ads, paid: [[токен, вид, сколько], …], spent: { hints, revives } }.
  _shop_to_save() {
    const S = GameState;
    return { no_ads: S.no_ads, paid: [...S.shop_paid].map(([t, p]) => [t, p.kind, p.amount]), spent: { ...S.shop_spent } };
  },
  _shop_from_save(raw) {
    const S = GameState;
    const res = { no_ads: false, paid: new Map(), spent: { hints: 0, revives: 0 } };
    if (!isDict(raw)) return res;
    res.no_ads = raw.no_ads === true;
    for (const e of Array.isArray(raw.paid) ? raw.paid : []) {
      if (res.paid.size >= S.SHOP_PAID_MAX) break;
      if (!Array.isArray(e) || typeof e[0] !== 'string' || e[0] === '' || !S.SHOP_KINDS.includes(e[1]) || !isNum(e[2])) continue;
      const amount = gdInt(e[2]);
      if (amount > 0 && !res.paid.has(e[0])) res.paid.set(e[0], { kind: e[1], amount });
    }
    const spent = isDict(raw.spent) ? raw.spent : {};
    for (const k of S.SHOP_KINDS) {
      const v = Math.max(0, gdInt(isNum(spent[k]) ? spent[k] : 0));
      res.spent[k] = Math.min(v, S.stock_bought(k, res.paid)); // потратить больше купленного нельзя — мусор
    }
    return res;
  },
  // Слить покупки из облака с местными: «Без рекламы» — или, журнал — объединение, потрачено — максимум.
  // true — что-то изменилось.
  _merge_shop(cloud) {
    const S = GameState;
    let changed = false;
    if (cloud.no_ads && !S.no_ads) { S.no_ads = true; changed = true; }
    for (const [t, p] of cloud.paid) if (!S.shop_paid.has(t)) { S.shop_paid.set(t, { kind: p.kind, amount: p.amount }); changed = true; }
    for (const k of S.SHOP_KINDS) if (cloud.spent[k] > S.shop_spent[k]) { S.shop_spent[k] = cloud.spent[k]; changed = true; }
    if (changed) S.shop_changed.emit();
    return changed;
  },
  apply_save_data(data) {
    const S = GameState;
    const p = S._parse_save(data);
    S.level = Math.max(1, gdInt(data.level ?? S.level));
    S.epoch = p.epoch;
    S.legacy_score = p.legacy;
    S.level_stars = p.stars;
    S.level_best = p.best;
    S.level_skipped = p.skipped;
    S.tutorial = p.tutorial;
    S.daily_last_date = p.daily.date;
    S.daily_streak = p.daily.streak;
    S.daily_best_streak = p.daily.best_streak;
    S.daily_last_score = p.daily.score;
    S.daily_last_stars = p.daily.stars;
    S.daily_frozen = p.daily.frozen;
    S.leaderboard_sent = p.sent;
    S.no_ads = p.shop.no_ads;
    S.shop_paid = p.shop.paid;
    S.shop_spent = p.shop.spent;
    S._grant_chapters(); // задним числом (сессия 62); сохранится со следующим save_game — токен тот же, не задвоится
    S._recount_total();
    S.progress_changed.emit();
    S.shop_changed.emit();
  },
  merge_save_data(data) {
    const S = GameState;
    if (!isDict(data) || Object.keys(data).length === 0) return false;
    const p = S._parse_save(data);
    // Покупки сливаются при любой эпохе: сброс прогресса их не отменяет (21.7).
    const sent_changed = S._merge_sent(p.sent) | S._merge_shop(p.shop);
    if (p.epoch < S.epoch) {
      if (sent_changed) S.save_game();
      return !!sent_changed;
    }
    if (p.epoch > S.epoch) {
      const keep = new Map(S.leaderboard_sent);
      const shop = S._shop_from_save(S._shop_to_save());
      S.apply_save_data(data);
      S.leaderboard_sent = keep;
      S._merge_shop(shop);
      S.save_game();
      return true;
    }
    let changed = !!sent_changed;
    const cloud_level = gdInt(data.level ?? 1);
    if (cloud_level > S.level) { S.level = cloud_level; changed = true; }
    if (p.legacy > S.legacy_score) { S.legacy_score = p.legacy; changed = true; }
    if ((p.tutorial | S.tutorial) !== S.tutorial) { S.tutorial |= p.tutorial; changed = true; }
    for (const [lvl, v] of p.stars) if (v > S.get_stars(lvl)) { S.level_stars.set(lvl, v); changed = true; }
    for (const [lvl, v] of p.best) if (v > S.get_best(lvl)) { S.level_best.set(lvl, v); changed = true; }
    changed = S._merge_daily(p.daily) || changed;
    for (const lvl of p.skipped.keys()) if (!S.level_skipped.has(lvl)) { S.level_skipped.set(lvl, true); changed = true; }
    for (const lvl of [...S.level_skipped.keys()]) if (S.get_stars(lvl) > 0) { S.level_skipped.delete(lvl); changed = true; }
    const granted = S._grant_chapters().length > 0; // уровень из облака выше — награды его глав
    if (granted) changed = true;
    if (changed) { S._recount_total(); S.save_game(); S.progress_changed.emit(); }
    if (granted) S.shop_changed.emit();
    return changed;
  },
  _parse_save(data) {
    const version = gdInt(data.version ?? 1);
    let legacy = 0;
    let best = new Map();
    if (version >= 3) {
      legacy = Math.max(0, gdInt(data.legacy_score ?? 0));
      best = GameState._dict_from_save(data.level_best ?? {}, 1 << 30);
    } else legacy = Math.max(0, gdInt(data.total_score ?? 0));
    let skills = 0;
    if (version >= 5) skills = gdInt(data.tutorial ?? 0) & Tutorial.ALL;
    else if (gdInt(data.level ?? 1) > Tutorial.GUARD_LEVELS) skills = Tutorial.ALL & ~Tutorial.HEARTS;
    return {
      epoch: Math.max(0, gdInt(data.epoch ?? 0)),
      legacy,
      stars: GameState._dict_from_save(data.level_stars ?? {}, 3),
      best,
      tutorial: skills,
      daily: GameState._daily_from_save(data.daily ?? {}),
      sent: GameState._sent_from_save(data.leaderboard ?? {}),
      skipped: GameState._skipped_from_save(data.level_skipped ?? []),
      shop: GameState._shop_from_save(data.shop ?? {}),
    };
  },
  _daily_from_save(raw) {
    if (!isDict(raw)) return { date: '', streak: 0, best_streak: 0, score: 0, stars: 0, frozen: false };
    let date = String(raw.date ?? '');
    if (date !== '' && !DailyChallenge.is_valid_date(date)) date = '';
    return {
      date,
      streak: Math.max(0, gdInt(raw.streak ?? 0)),
      best_streak: Math.max(0, gdInt(raw.best_streak ?? 0)),
      score: Math.max(0, gdInt(raw.score ?? 0)),
      stars: clampi(gdInt(raw.stars ?? 0), 0, 3),
      frozen: date !== '' && typeof raw.frozen === 'boolean' && raw.frozen,
    };
  },
  _sent_from_save(raw) {
    const res = new Map();
    if (isDict(raw)) {
      for (const k in raw) {
        const v = raw[k];
        if (k === '' || !isNum(v)) continue;
        const value = clampi(gdInt(v), 0, GameState.LEADERBOARD_MAX);
        if (value > 0) res.set(k, value);
      }
    }
    return res;
  },
  _merge_sent(cloud) {
    let changed = false;
    for (const [board, v] of cloud) if (v > GameState.leaderboard_best(board)) { GameState.leaderboard_sent.set(board, v); changed = true; }
    return changed;
  },
  _merge_daily(cloud) {
    const S = GameState;
    const cloud_date = String(cloud.date ?? '');
    if (cloud_date === '') return false;
    let changed = false;
    if (S.daily_last_date === '' || cloud_date > S.daily_last_date) {
      S.daily_last_date = cloud_date;
      S.daily_streak = cloud.streak | 0;
      S.daily_last_score = cloud.score | 0;
      S.daily_last_stars = cloud.stars | 0;
      S.daily_frozen = !!cloud.frozen;
      changed = true;
    } else if (cloud_date === S.daily_last_date) {
      if (S.daily_frozen && !cloud.frozen) { S.daily_frozen = false; changed = true; }
      const streak = cloud.streak | 0, score = cloud.score | 0, stars = cloud.stars | 0;
      if (streak > S.daily_streak) { S.daily_streak = streak; changed = true; }
      if (score > S.daily_last_score) { S.daily_last_score = score; changed = true; }
      if (stars > S.daily_last_stars) { S.daily_last_stars = clampi(stars, 0, 3); changed = true; }
    }
    const best = cloud.best_streak | 0;
    if (best > S.daily_best_streak) { S.daily_best_streak = best; changed = true; }
    return changed;
  },
  _skipped_from_save(raw) {
    const res = new Map();
    if (Array.isArray(raw)) for (const v of raw) if (isNum(v) && gdInt(v) >= 1) res.set(gdInt(v), true);
    return res;
  },
  // Ключи сохранения — строки уровней; в Godot int(k) — String.to_int.
  _dict_from_save(raw, max_value) {
    const res = new Map();
    if (isDict(raw)) {
      for (const k in raw) {
        const lvl = gdInt(k);
        if (lvl >= 1) res.set(lvl, clampi(gdInt(raw[k]), 0, max_value));
      }
    }
    return res;
  },
  save_game() {
    const data = GameState.get_save_data();
    if (!Storage.save(GameState.SAVE_PATH, { progress: data })) console.warn('Не удалось сохранить прогресс');
    GameState.saved.emit(data);
  },
  load_game() {
    const cfg = Storage.load(GameState.SAVE_PATH);
    if (!cfg || !isDict(cfg.progress)) return;
    const data = cfg.progress;
    GameState._legacy_sound_on = !!(data.sound_on ?? true);
    GameState.apply_save_data(data);
  },
  wipe_progress() { GameState.epoch += 1; GameState.reset_progress(); },
  reset_progress() {
    const S = GameState;
    S.level = 1;
    S.legacy_score = 0;
    S.level_stars = new Map();
    S.level_best = new Map();
    S.level_skipped = new Map();
    S.hearts_outs = new Map();
    S.attempts = new Map();
    S._store_attempts();
    S.tutorial = 0;
    S.daily_last_date = '';
    S.daily_streak = 0;
    S.daily_best_streak = 0;
    S.daily_last_score = 0;
    S.daily_last_stars = 0;
    S.daily_frozen = false;
    S._recount_total();
    S.save_game();
    S.progress_changed.emit();
  },
};
