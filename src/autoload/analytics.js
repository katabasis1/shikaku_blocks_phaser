// Перенос autoload/analytics.gd. Цели Метрики через window.ShikakuMetrika (index.html); журнал — для самопроверки.
// ErrorLogger Godot -> window.onerror/unhandledrejection (ошибки скриптов игры, по ERROR_LIMIT за запуск).
import { Time } from '../core/env.js';
import { Tutorial } from '../scripts/tutorial.js';
import { YSDK } from './ysdk.js';
import { GameState } from './game_state.js';
import { fmt } from '../core/i18n.js';

export const VERSION = '1.0.0'; // project.godot application/config/version

export const Analytics = {
  SPAN_EDGES: [3, 5, 10, 20, 30, 60, 120, 300],
  READY_FLAGS_WAIT_SEC: 5.0,
  JOURNAL_SIZE: 200,
  DAILY_KEY: 'day',
  REVIVE_RESULTS: ['rewarded', 'free', 'closed', 'not_shown', 'stock'],
  STREAK_FREEZE_RESULTS: ['offer', 'rewarded', 'closed', 'not_shown', 'declined'],
  ERROR_LIMIT: 5,
  ERROR_TEXT_MAX: 140,
  SKILL_NAMES: { [Tutorial.DRAG]: 'drag', [Tutorial.ROTATE]: 'rotate', [Tutorial.ONE_NUMBER]: 'one_number', [Tutorial.SOLO]: 'solo',
    [Tutorial.UNDO]: 'undo', [Tutorial.HINT]: 'hint', [Tutorial.HEARTS]: 'hearts' },

  journal: [],
  sent: 0,
  run_key: '',
  run_daily: false,
  errors_sent: 0,
  _js: null,
  _ready_sent: false,
  _ready_waiting: false,
  _ready_boot: '',
  _ready_timer: 0,
  _run_start_ms: 0,
  _first_move: false,
  _dead_ends: 0,
  _hints: 0,
  _error_keys: new Set(),

  init() {
    if (typeof window !== 'undefined' && window.ShikakuMetrika) Analytics._js = window.ShikakuMetrika;
    if (Analytics._js) Analytics._js.setVersion(Analytics.version());
    if (typeof window !== 'undefined') {
      window.addEventListener('error', (e) => {
        const f = (e.filename || '').split('/').pop();
        Analytics.report_error('script', f ? `${f}:${e.lineno | 0}` : '', e.message || String(e.error || ''));
      });
      window.addEventListener('unhandledrejection', (e) => Analytics.report_error('script', 'promise', String((e.reason && e.reason.message) || e.reason || '')));
    }
  },
  is_enabled() { return Analytics._js !== null && (Analytics._js.id | 0) > 0; },
  goal(goal_id, params = {}) {
    Analytics.journal.push({ goal: goal_id, params });
    if (Analytics.journal.length > Analytics.JOURNAL_SIZE) Analytics.journal.shift();
    if (Analytics.is_enabled()) {
      Analytics._js.goal(goal_id, Object.keys(params).length ? JSON.stringify(params) : '');
      Analytics.sent += 1;
    }
  },
  // Сессия 34: ручная смена языка в настройках — цель 'language' {language: {было: стало}} (завести в Метрике).
  language_changed(was, now) { Analytics.goal('language', { language: { [was]: now } }); },
  last(goal_id) {
    for (let i = Analytics.journal.length - 1; i >= 0; i--) if (Analytics.journal[i].goal === goal_id) return Analytics.journal[i];
    return {};
  },
  count(goal_id) { return Analytics.journal.filter((e) => e.goal === goal_id).length; },
  span(sec) {
    let lo = 0;
    for (const edge of Analytics.SPAN_EDGES) { if (sec < edge) return `${lo}-${edge}`; lo = edge; }
    return `${lo}+`;
  },
  level_key(n) { return fmt('L%04d', n); },
  version() { return VERSION; },
  game_ready() {
    if (Analytics._ready_sent || Analytics._ready_waiting) return;
    Analytics._ready_boot = Analytics.span(Time.get_ticks_msec() / 1000);
    if (YSDK.flags_from !== '') { Analytics._send_game_ready(); return; }
    Analytics._ready_waiting = true;
    YSDK.flags_settled.once(Analytics._send_game_ready);
    Analytics._ready_timer = setTimeout(Analytics._send_game_ready, Analytics.READY_FLAGS_WAIT_SEC * 1000);
  },
  _send_game_ready() {
    if (Analytics._ready_sent) return;
    Analytics._ready_sent = true;
    Analytics._ready_waiting = false;
    YSDK.flags_settled.disconnect(Analytics._send_game_ready);
    clearTimeout(Analytics._ready_timer);
    Analytics.goal('game_ready', { game_ready: Analytics.ready_params(Analytics._ready_boot, Analytics.version(), YSDK.flags_from,
      YSDK.flag_values(), Analytics.language_params(YSDK.sdk_lang, GameState.current_language(), GameState.language_choice)) });
  },
  ready_params(boot, ver, from, values, language = null) {
    const flags = { ...values };
    flags.from = from !== '' ? from : 'wait';
    const res = { boot, version: ver, flags };
    if (language) res.language = language;
    return res;
  },
  // 21.6 (сессия 37): доли языков в Метрике — game_ready.language = { sdk: язык Яндекса как есть (kk, uz, be… видны,
  // хотя игра им показывает русский; 'none' — без SDK), game: язык игры, manual: выбранный вручную или 'auto' }.
  language_params(sdk_lang, game_lang, choice) {
    const sdk = String(sdk_lang ?? '').trim().toLowerCase();
    return { sdk: sdk !== '' ? sdk : 'none', game: String(game_lang ?? ''), manual: choice ? String(choice) : 'auto' };
  },
  report_error(kind, where, text) {
    if (Analytics.errors_sent >= Analytics.ERROR_LIMIT) return false;
    const msg = Analytics.error_text(where, text);
    const key = kind + ' ' + msg;
    if (msg === '' || Analytics._error_keys.has(key)) return false;
    Analytics._error_keys.add(key);
    Analytics.errors_sent += 1;
    const ver = Analytics.version();
    Analytics.goal('error', { error: { [ver !== '' ? ver : '?']: { [kind]: msg } } });
    return true;
  },
  error_text(where, text) {
    let s = (where.trim() + ' ' + text.trim()).trim();
    s = s.replace(/\d{5,}/g, '#').replace(/\s+/g, ' ');
    const ch = [...s];
    if (ch.length > Analytics.ERROR_TEXT_MAX) s = ch.slice(0, Analytics.ERROR_TEXT_MAX - 1).join('') + '…';
    return s;
  },
  run_start(n, daily, replay) {
    if (Analytics.run_key !== '') Analytics.run_end('exit', -1, -1);
    Analytics.run_daily = daily;
    Analytics.run_key = daily ? Analytics.DAILY_KEY : Analytics.level_key(n);
    Analytics._run_start_ms = Time.get_ticks_msec();
    Analytics._first_move = false;
    Analytics._dead_ends = 0;
    Analytics._hints = 0;
    Analytics._run_goal('start', replay ? 'replay' : 'new');
  },
  run_move() {
    if (Analytics.run_key === '' || Analytics._first_move) return;
    Analytics._first_move = true;
    Analytics.goal('first_move', { first_move: { [Analytics.run_key]: Analytics.span(Analytics._run_seconds()) } });
  },
  run_dead_end() {
    if (Analytics.run_key === '') return;
    Analytics._dead_ends += 1;
    if (Analytics._dead_ends === 1) Analytics.goal('dead_end', { dead_end: { [Analytics.run_key]: 1 } });
  },
  run_heart_lost(left) { if (Analytics.run_key !== '') Analytics.goal('heart_lost', { heart_lost: { [Analytics.run_key]: left } }); },
  run_hearts_out(placed, total) { if (Analytics.run_key !== '') Analytics.goal('hearts_out', { hearts_out: { [Analytics.run_key]: `${placed}/${total}` } }); },
  run_revive(result) { if (Analytics.run_key !== '') Analytics.goal('revive', { revive: { [Analytics.run_key]: result } }); },
  run_hint(paid) {
    if (Analytics.run_key === '') return;
    Analytics._hints += 1;
    // paid: false — бесплатная, true — за рекламу, 'stock' — из купленного запаса (21.7).
    Analytics.goal('hint', { hint: { [Analytics.run_key]: typeof paid === 'string' ? paid : paid ? 'ad' : 'free' } });
  },
  run_win(stars, extra = {}) {
    if (Analytics.run_key === '') return;
    const info = { stars, time: Analytics.span(Analytics._run_seconds()), hint: Analytics._hints, dead: Analytics._dead_ends, ...extra };
    Analytics._run_goal('win', info);
    Analytics.run_key = '';
  },
  run_end(reason, placed, total, extra = {}) {
    if (Analytics.run_key === '') return;
    const info = { time: Analytics.span(Analytics._run_seconds()), hint: Analytics._hints, dead: Analytics._dead_ends };
    if (placed >= 0 && total > 0) info.placed = `${placed}/${total}`;
    Object.assign(info, extra);
    Analytics._run_goal(String(reason), info);
    Analytics.run_key = '';
  },
  _run_seconds() { return (Time.get_ticks_msec() - Analytics._run_start_ms) / 1000; },
  _run_goal(what, value) {
    const goal_id = (Analytics.run_daily ? 'daily_' : 'level_') + what;
    Analytics.goal(goal_id, { [goal_id]: { [Analytics.run_key]: value } });
  },
  tutorial_step(skill) {
    const skill_name = Analytics.SKILL_NAMES[skill] ?? String(skill);
    Analytics.goal('tutorial_step', { tutorial_step: { [skill_name]: Analytics.run_key !== '' ? Analytics.run_key : 'menu' } });
  },
  ad(kind, result) { const g = 'ad_' + kind; Analytics.goal(g, { [g]: result }); },
  streak_freeze(result, streak) { Analytics.goal('streak_freeze', { streak_freeze: { [result]: streak } }); },
  sticky_banner(result) { Analytics.goal('sticky_banner', { sticky_banner: result }); },
  review(result) { Analytics.goal('review', { review: result }); },
  // 21.7: покупка — { purchase: { <id товара>: ok | failed | restored } } (restored — необработанная с прошлого запуска).
  purchase(id, result) { Analytics.goal('purchase', { purchase: { [String(id)]: result } }); },
  // 21.7 (сессия 39): окно магазина — { shop: open } (открыто из меню; сколько дошли до оплаты — цель purchase).
  shop(action) { Analytics.goal('shop', { shop: action }); },
  // Сессия 62 (22.3): окно «ГЛАВА N ПРОЙДЕНА!» — { chapter_done: { <номер главы>: reward | again } } (again — подсказки
  // за эту главу уже были засчитаны раньше: прогресс сброшен и глава пройдена снова).
  chapter_done(chapter, rewarded) {
    Analytics.goal('chapter_done', { chapter_done: { [String(chapter)]: rewarded ? 'reward' : 'again' } });
  },
};
