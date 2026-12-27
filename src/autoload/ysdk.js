// Перенос autoload/ysdk.gd. Мост к Яндекс Играм через ту же JS-обёртку (ysdk_glue.js): события копятся в очереди
// и разбираются в _process (раз в кадр) — порядок и время событий как в Godot.
import { Signal } from '../core/signal.js';
import { OS, Time, gdBool, isDict, isNum } from '../core/env.js';
import { Tree } from '../core/tree.js';
import { GameState } from './game_state.js';
import { Analytics } from './analytics.js';
import { LeaderboardData } from '../scripts/leaderboard_data.js';
import { installGlue } from './ysdk_glue.js';
import { Shop } from './shop.js';
import { clampi } from '../core/geom.js';

const D = {
  interstitial_from_level: 4, interstitial_interval_ms: 90000, interstitial_first_after_ms: 240000, free_hints_per_level: 1,
  hearts: 3, hearts_from_level: 4, revive_max: 3, revive_free_on_fail: 1, hearts_challenge: -1, skip_level: 1, skip_after_outs: 2,
  streak_freeze: 1, streak_freeze_min: 2, sticky_banner: 0, sticky_banner_after_ms: 240000,
};
const str = (v) => (v === null || v === undefined ? (v === null ? '<null>' : '') : typeof v === 'object' ? JSON.stringify(v) : String(v));

export const YSDK = {
  initialized: new Signal(),
  init_failed: new Signal(),
  leaderboard_loaded: new Signal(), // (board, data)
  auth_changed: new Signal(), // (authorized)
  leaderboard_changed: new Signal(), // (board)
  review_availability_changed: new Signal(),
  flags_settled: new Signal(),

  LEADERBOARD_NAME: 'score',
  // Техническое имя таблицы серии в консоли Яндекс Игр. Не daily_streak, как в Godot: консоль его не приняла (поле
  // имени красное), а dailystreak без «_» — приняла (сессия 47). Поменяли имя в консоли — поменять и здесь.
  DAILY_LEADERBOARD_NAME: 'dailystreak',
  DEFAULTS: D,
  FLAG_FROM_LEVEL_MIN: 1, FLAG_FROM_LEVEL_MAX: 1000, FLAG_INTERVAL_MS_MIN: 60000, FLAG_INTERVAL_MS_MAX: 3600000,
  FLAG_FIRST_AFTER_MS_MAX: 3600000, FLAG_FREE_HINTS_MAX: 5, FLAG_HEARTS_MAX: 5, FLAG_REVIVE_MAX: 10,
  FLAG_SKIP_AFTER_OUTS_MAX: 10, FLAG_STREAK_FREEZE_MIN_MAX: 30,
  REVIEW_FROM_LEVEL: 11, REVIEW_TO_LEVEL: 15,
  LEADERBOARD_TOP: 10, LEADERBOARD_AROUND: 3, LEADERBOARD_CACHE_MS: 60000,
  LB_NO_SDK: LeaderboardData.ERROR_NO_SDK,
  RESUBMIT_GAP_SEC: 1.2,
  INTERSTITIAL_FROM_LEVEL: D.interstitial_from_level,
  INTERSTITIAL_INTERVAL_MS: D.interstitial_interval_ms,
  AD_OPEN_TIMEOUT_MS: 8000,
  AD_NONE: '', AD_INTERSTITIAL: 'interstitial', AD_REWARDED: 'rewarded',
  REVIEW_REASONS: ['no_auth', 'game_rated', 'review_already_requested', 'review_was_requested', 'unknown', 'unavailable'],
  REVIEW_FINAL: ['sent', 'closed', 'game_rated', 'review_already_requested', 'review_was_requested'],

  is_available: false, sdk_pending: false, is_authorized: false, player_id: '', auth_known: false,
  _bridge: null, _cloud_ready: false, _cloud_answered: false, _loading_ready_wanted: false, _loading_ready_sent: false,
  _gameplay_wanted: false, _gameplay_active: false, _suspend: new Set(), _last_interstitial_ms: 0,
  interstitial_from_level: D.interstitial_from_level, interstitial_interval_ms: D.interstitial_interval_ms,
  interstitial_first_after_ms: D.interstitial_first_after_ms,
  _last_rewarded_ms: -1, _play_ms: 0, _play_since_ms: -1,
  _free_hints: D.free_hints_per_level, _hearts: D.hearts, _hearts_from_level: D.hearts_from_level, _hearts_challenge: D.hearts_challenge,
  _revive_max: D.revive_max, _revive_free_on_fail: D.revive_free_on_fail !== 0, _skip_level: D.skip_level !== 0,
  _skip_after_outs: D.skip_after_outs, _streak_freeze: D.streak_freeze !== 0, _streak_freeze_min: D.streak_freeze_min,
  _sticky_banner: D.sticky_banner !== 0, _sticky_banner_after_ms: D.sticky_banner_after_ms,
  device_type: '', sdk_lang: '', _banner_requested: false, banner_result: '', flags_ready: false, flags_from: '',
  _review_requested_this_session: false, _auto_review_tried: false, _review_after_auth: false, _can_review: false,
  review_stub: OS.is_debug_build(),
  _ad_kind: '', _ad_callback: null, _ad_opened: false, _ad_rewarded: false, _ad_requested_ms: 0, last_ad_result: '',
  _lb_cache: new Map(), _lb_pending: new Set(), _auth_requested: false, _resubmit_after_cloud: false,

  init() {
    const Y = YSDK;
    GameState.saved.connect(Y._on_saved);
    GameState.level_completed.connect(Y._on_level_completed);
    GameState.daily_completed.connect(Y._on_daily_completed);
    if (!OS.has_feature('web')) { Y._settle_flags('local'); return; }
    installGlue();
    Y._bridge = window.GodotYSDK || null;
    if (!Y._bridge) { console.warn('YSDK: не удалось подключить JS-обёртку'); Y._settle_flags('local'); return; }
    Tree.add_process(Y._process, true);
    Y.sdk_pending = true;
    Y._bridge.init();
  },
  _process() {
    const Y = YSDK;
    Y._poll_events();
    if (Y._ad_kind !== Y.AD_NONE && !Y._ad_opened && Time.get_ticks_msec() - Y._ad_requested_ms > Y.AD_OPEN_TIMEOUT_MS) Y._finish_ad('timeout');
  },

  // --- Публичный API ---
  loading_ready() {
    const Y = YSDK;
    Y._loading_ready_wanted = true;
    if (Y.is_available && !Y._loading_ready_sent) { Y._loading_ready_sent = true; Y._bridge.loadingReady(); }
  },
  cloud_pending() { return YSDK.sdk_pending || (YSDK.is_available && !YSDK._cloud_answered); },
  gameplay_start() { YSDK._gameplay_wanted = true; YSDK._sync_gameplay(); },
  gameplay_stop() { YSDK._gameplay_wanted = false; YSDK._sync_gameplay(); YSDK._maybe_show_banner(); },
  banner_wait_reason() {
    const Y = YSDK;
    if (GameState.no_ads) return 'no_ads'; // 21.7
    if (!Y._sticky_banner) return 'flag';
    if (!Y.is_available) return 'sdk';
    if (Y.device_type !== 'desktop') return 'device';
    if (Y._banner_requested) return 'shown';
    if (Y.session_play_ms() < Y._sticky_banner_after_ms) return 'play_time';
    return '';
  },
  _maybe_show_banner() {
    if (YSDK.banner_wait_reason() !== '') return;
    YSDK._banner_requested = true;
    YSDK._bridge.showBanner();
  },
  device_of(data) { const d = isDict(data) ? data : {}; return str(d.device ?? '').trim().toLowerCase(); },
  banner_result_of(data) {
    const d = isDict(data) ? data : {};
    if (d.showing === true) return 'shown';
    const reason = str(d.reason ?? '').trim().toLowerCase();
    return reason !== '' ? reason : 'unknown';
  },
  is_rewarded_available() { return YSDK.is_available; },
  show_interstitial(on_done) {
    const Y = YSDK;
    if (!Y.is_available || Y._ad_kind !== Y.AD_NONE || Y.interstitial_wait_reason() !== '') { Tree.call_deferred(on_done); return; }
    Y._start_ad(Y.AD_INTERSTITIAL, on_done);
    Y._bridge.showInterstitial();
  },
  interstitial_wait_reason() {
    const Y = YSDK;
    if (GameState.no_ads) return 'no_ads'; // 21.7: куплено «Без рекламы»
    if (GameState.level < Y.interstitial_from_level) return 'level';
    if (Y.session_play_ms() < Y.interstitial_first_after_ms) return 'play_time';
    const now = Time.get_ticks_msec();
    if (now - Y._last_interstitial_ms < Y.interstitial_interval_ms) return 'interval';
    if (Y._last_rewarded_ms >= 0 && now - Y._last_rewarded_ms < Y.interstitial_interval_ms) return 'rewarded';
    return '';
  },
  session_play_ms() { return YSDK._play_since_ms < 0 ? YSDK._play_ms : YSDK._play_ms + Time.get_ticks_msec() - YSDK._play_since_ms; },
  show_rewarded(on_done) {
    const Y = YSDK;
    if (!Y.is_available || Y._ad_kind !== Y.AD_NONE) { Y.last_ad_result = 'not_shown'; Tree.call_deferred(on_done, false); return; }
    Y._start_ad(Y.AD_REWARDED, on_done);
    Y._bridge.showRewarded();
  },

  // --- Реклама ---
  _start_ad(kind, on_done) {
    const Y = YSDK;
    Y._ad_kind = kind; Y._ad_callback = on_done; Y._ad_opened = false; Y._ad_rewarded = false;
    Y._ad_requested_ms = Time.get_ticks_msec();
    Y._set_suspended('ad', true);
  },
  _finish_ad(result = '', shown = true) {
    const Y = YSDK;
    const kind = Y._ad_kind, cb = Y._ad_callback, rewarded = Y._ad_rewarded;
    Y._ad_kind = Y.AD_NONE; Y._ad_callback = null;
    Y._set_suspended('ad', false);
    if (kind === Y.AD_NONE) return;
    if (result === '') result = Y.ad_result(kind, Y._ad_opened && shown, rewarded);
    Analytics.ad(kind, result);
    if (kind === Y.AD_REWARDED) {
      Y.last_ad_result = result;
      if (result === 'rewarded' || result === 'closed') Y._last_rewarded_ms = Time.get_ticks_msec();
    }
    if (typeof cb !== 'function') return;
    if (kind === Y.AD_REWARDED) cb(rewarded); else cb();
  },
  ad_result(kind, opened, rewarded) {
    if (!opened) return 'not_shown';
    if (kind === YSDK.AD_REWARDED) return rewarded ? 'rewarded' : 'closed';
    return 'shown';
  },
  review_result(data) {
    const d = isDict(data) ? data : {};
    if ('feedbackSent' in d) return gdBool(d.feedbackSent) ? 'sent' : 'closed';
    const reason = str(d.reason ?? '').toLowerCase();
    return YSDK.REVIEW_REASONS.includes(reason) ? reason : 'error';
  },

  // --- События из JS ---
  _poll_events() {
    const raw = YSDK._bridge.poll();
    if (typeof raw !== 'string' || raw === '') return;
    let events;
    try { events = JSON.parse(raw); } catch (e) { return; }
    if (!Array.isArray(events)) return;
    for (const e of events) if (Array.isArray(e) && e.length === 2) YSDK._handle_event(String(e[0]), e[1]);
  },
  _handle_event(event_name, data) {
    const Y = YSDK;
    switch (event_name) {
      case 'init': {
        Y.is_available = true;
        Y.sdk_pending = false;
        if (isDict(data)) { const lang = str(data.lang ?? ''); Y.sdk_lang = lang; if (lang !== '') GameState.set_language(lang); }
        Y.device_type = Y.device_of(data);
        if (Y._loading_ready_wanted) Y.loading_ready();
        Y._sync_gameplay();
        Y._bridge.loadFlags(JSON.stringify(Y.flag_defaults()));
        Shop.attach(Y._bridge); // 21.7: платежи — каталог и покупки игрока
        Y.initialized.emit();
        break;
      }
      case 'init_failed':
        Y.sdk_pending = false;
        console.warn(`YSDK: SDK недоступен (${str(data)}), игра работает без Яндекса`);
        Y._settle_flags('local');
        Y.init_failed.emit();
        Y.review_availability_changed.emit();
        break;
      case 'cloud': {
        Y._cloud_ready = true;
        Y._cloud_answered = true;
        const cloud = isDict(data) ? data : {};
        if (!GameState.merge_save_data(cloud)) Y._push_cloud(GameState.get_save_data());
        if (Y._resubmit_after_cloud) { Y._resubmit_after_cloud = false; Y.submit_scores(); }
        break;
      }
      case 'cloud_failed':
        Y._cloud_answered = true;
        console.warn(`YSDK: облачные сохранения недоступны (${str(data)})`);
        if (Y._resubmit_after_cloud) { Y._resubmit_after_cloud = false; Y.submit_scores(); }
        if (!Y.auth_known) { Y.auth_known = true; Y._check_review(); Y.auth_changed.emit(Y.is_authorized); }
        break;
      case 'flags': Y._apply_flags(data); Y._settle_flags('sdk'); break;
      case 'banner': Y.banner_result = Y.banner_result_of(data); Analytics.sticky_banner(Y.banner_result); break;
      case 'flags_failed':
        console.warn(`YSDK: флаги не загрузились (${str(data)}), действуют значения по умолчанию`);
        Y._apply_flags({});
        Y._settle_flags('error');
        break;
      case 'auth': Y._apply_auth(data); Shop.refresh_purchases(); break;
      case 'catalog': Shop.on_catalog(data); break;
      case 'pay_failed': Shop.on_failed(data); break;
      case 'purchases': Shop.on_purchases(data); break;
      case 'purchases_failed': break; // без входа в аккаунт покупок не получить — магазин работает
      case 'purchase': Shop.on_purchase(data); break;
      case 'lb': Y._on_leaderboard(data); break;
      case 'score_set': {
        const sd = isDict(data) ? data : { name: str(data) };
        const board = str(sd.name ?? '');
        const value = sd.score ?? 0;
        if (isNum(value)) GameState.note_leaderboard_sent(board, Math.trunc(value));
        Y._lb_cache.delete(board);
        Y.leaderboard_changed.emit(board);
        break;
      }
      case 'can_review': {
        const cr = isDict(data) ? data : {};
        Y._can_review = gdBool(cr.value ?? false);
        Y.review_availability_changed.emit();
        break;
      }
      case 'review': {
        const result = Y.review_result(data);
        Y._review_requested_this_session = result !== 'no_auth';
        Y._can_review = false;
        if (Y.REVIEW_FINAL.includes(result) && !GameState.review_prompted) { GameState.review_prompted = true; GameState.save_settings(); }
        Analytics.review(result);
        Y.review_availability_changed.emit();
        break;
      }
      case 'api_pause': Y._set_suspended('api_pause', gdBool(data)); break;
      case 'visible': Y._set_suspended('hidden', !gdBool(data)); break;
      case 'inter_open': case 'rew_open': Y._ad_opened = true; Y._set_suspended('ad', true); break;
      case 'rew_reward': Y._ad_rewarded = true; break;
      case 'inter_close':
        if (gdBool(data)) Y._last_interstitial_ms = Time.get_ticks_msec();
        if (Y._ad_kind === Y.AD_INTERSTITIAL) Y._finish_ad('', gdBool(data)); else Y._set_suspended('ad', false);
        break;
      case 'rew_close':
        if (Y._ad_kind === Y.AD_REWARDED) Y._finish_ad(); else Y._set_suspended('ad', false);
        break;
    }
  },

  // --- Пауза, звук, GameplayAPI ---
  _set_suspended(reason, on) {
    if (on) YSDK._suspend.add(reason); else YSDK._suspend.delete(reason);
    GameState.set_audio_suspended(reason, on);
    YSDK._sync_gameplay();
  },
  _sync_gameplay() {
    const Y = YSDK;
    const active = Y._gameplay_wanted && Y._suspend.size === 0;
    Y._run_play_clock(active);
    if (!Y.is_available) return;
    if (active !== Y._gameplay_active) { Y._gameplay_active = active; Y._bridge.gameplay(active); }
  },
  _run_play_clock(active) {
    const now = Time.get_ticks_msec();
    if (active && YSDK._play_since_ms < 0) YSDK._play_since_ms = now;
    else if (!active && YSDK._play_since_ms >= 0) { YSDK._play_ms += now - YSDK._play_since_ms; YSDK._play_since_ms = -1; }
  },

  // --- Облако и лидерборд ---
  _on_saved(data) { if (YSDK._cloud_ready) YSDK._push_cloud(data); },
  _push_cloud(data) { if (YSDK.is_available && YSDK._bridge) YSDK._bridge.saveData(JSON.stringify(data)); },
  _on_level_completed(level) {
    const Y = YSDK;
    Y.submit_score(Y.LEADERBOARD_NAME, GameState.total_score);
    if (level >= Y.REVIEW_FROM_LEVEL && level <= Y.REVIEW_TO_LEVEL && !GameState.review_prompted && !Y._auto_review_tried && Y._request_review()) Y._auto_review_tried = true;
  },
  _on_daily_completed(_date_key, streak) { YSDK.submit_score(YSDK.DAILY_LEADERBOARD_NAME, streak); },
  submit_score(board, value) {
    if (!YSDK.is_available || !YSDK._bridge || value <= GameState.leaderboard_best(board)) return false;
    YSDK._bridge.setScore(board, value);
    return true;
  },
  request_leaderboard(board, force = false) {
    const Y = YSDK;
    if (!Y.is_available || !Y._bridge) { Tree.call_deferred(Y._emit_leaderboard, board, { error: Y.LB_NO_SDK }); return; }
    const cached = Y._lb_cache.get(board);
    if (!force && cached && Time.get_ticks_msec() - cached.at < Y.LEADERBOARD_CACHE_MS) { Tree.call_deferred(Y._emit_leaderboard, board, cached.data); return; }
    if (Y._lb_pending.has(board)) return;
    Y._lb_pending.add(board);
    Y._bridge.lbEntries(board, Y.LEADERBOARD_TOP, Y.LEADERBOARD_AROUND);
  },
  open_auth() {
    if (!YSDK.is_available || !YSDK._bridge || YSDK.is_authorized) return;
    YSDK._auth_requested = true;
    YSDK._bridge.openAuth();
  },
  submit_scores() {
    const Y = YSDK;
    if (!Y.is_available || !Y._bridge || !Y.is_authorized) return;
    Y.submit_score(Y.LEADERBOARD_NAME, GameState.total_score);
    const streak = GameState.daily_current_streak();
    if (streak > GameState.leaderboard_best(Y.DAILY_LEADERBOARD_NAME)) Tree.create_timer(Y.RESUBMIT_GAP_SEC, () => Y._submit_streak(streak), true);
  },
  _submit_streak(streak) { if (YSDK.is_authorized) YSDK.submit_score(YSDK.DAILY_LEADERBOARD_NAME, streak); },
  _emit_leaderboard(board, data) { YSDK.leaderboard_loaded.emit(board, data); },
  _apply_auth(data) {
    const Y = YSDK;
    const d = isDict(data) ? data : {};
    const was = Y.is_authorized, was_known = Y.auth_known, review_after = Y._review_after_auth;
    Y._review_after_auth = false;
    Y.is_authorized = gdBool(d.authorized ?? false);
    Y.player_id = str(d.id ?? '');
    Y.auth_known = true;
    if (Y.is_authorized !== was) Y._lb_cache.clear();
    if (Y.is_authorized && !was && Y._auth_requested) Y._resubmit_after_cloud = true;
    Y._auth_requested = false;
    if (review_after && Y.is_authorized && !was) Y._request_review();
    else if (!was_known || Y.is_authorized !== was) Y._check_review();
    Y.auth_changed.emit(Y.is_authorized);
    Y.review_availability_changed.emit();
  },
  _on_leaderboard(data) {
    const d = isDict(data) ? data : {};
    const board = str(d.name ?? '');
    YSDK._lb_pending.delete(board);
    if (!('error' in d)) YSDK._lb_cache.set(board, { at: Time.get_ticks_msec(), data: d });
    YSDK.leaderboard_loaded.emit(board, d);
  },
  free_hints_per_level() { return YSDK._free_hints; },
  hearts() { return YSDK._hearts; },
  hearts_from_level() { return YSDK._hearts_from_level; },
  hearts_challenge() { return YSDK._hearts_challenge; },
  revive_max() { return YSDK._revive_max; },
  revive_free_on_fail() { return YSDK._revive_free_on_fail; },
  skip_level() { return YSDK._skip_level; },
  skip_after_outs() { return YSDK._skip_after_outs; },
  sticky_banner() { return YSDK._sticky_banner; },
  sticky_banner_after_ms() { return YSDK._sticky_banner_after_ms; },
  streak_freeze() { return YSDK._streak_freeze; },
  streak_freeze_min() { return YSDK._streak_freeze_min; },
  _request_review() {
    const Y = YSDK;
    if (!Y.is_available || !Y._bridge || Y._review_requested_this_session) return false;
    Y._review_requested_this_session = true;
    Y._bridge.requestReview();
    Y.review_availability_changed.emit();
    return true;
  },
  _check_review() { if (YSDK.is_available && YSDK._bridge) YSDK._bridge.checkReview(); },
  can_offer_review() {
    const Y = YSDK;
    if (Y._review_requested_this_session || Y._review_after_auth) return false;
    if (Y.is_available) {
      if (!Y.is_authorized) return Y.auth_known && Y._bridge !== null && !GameState.review_prompted;
      return Y._can_review;
    }
    return Y.review_stub && !Y.sdk_pending;
  },
  request_review_by_player() {
    const Y = YSDK;
    if (!Y.can_offer_review()) return false;
    if (Y.is_available && !Y.is_authorized) { Y._review_after_auth = true; Y.review_availability_changed.emit(); Y.open_auth(); }
    else if (Y.is_available) Y._request_review();
    else { Y._review_requested_this_session = true; console.log('YSDK: запрос оценки (заглушка вне Яндекс Игр)'); Y.review_availability_changed.emit(); }
    return true;
  },
  flag_defaults() { const o = {}; for (const k in D) o[k] = String(D[k]); return o; },
  // String.is_valid_int: необязательный знак и цифры.
  flag_int(flags, key, fallback, lo, hi) {
    const v = flags[key] ?? null;
    if (typeof v === 'string') { const t = v.trim(); return /^[+-]?\d+$/.test(t) ? clampi(parseInt(t, 10), lo, hi) : fallback; }
    if (Number.isInteger(v)) return clampi(v, lo, hi);
    return fallback;
  },
  _apply_flags(data) {
    const Y = YSDK, f = isDict(data) ? data : {}, fi = Y.flag_int;
    Y.interstitial_from_level = fi(f, 'interstitial_from_level', D.interstitial_from_level, Y.FLAG_FROM_LEVEL_MIN, Y.FLAG_FROM_LEVEL_MAX);
    Y.interstitial_interval_ms = fi(f, 'interstitial_interval_ms', D.interstitial_interval_ms, Y.FLAG_INTERVAL_MS_MIN, Y.FLAG_INTERVAL_MS_MAX);
    Y.interstitial_first_after_ms = fi(f, 'interstitial_first_after_ms', D.interstitial_first_after_ms, 0, Y.FLAG_FIRST_AFTER_MS_MAX);
    Y._free_hints = fi(f, 'free_hints_per_level', D.free_hints_per_level, 0, Y.FLAG_FREE_HINTS_MAX);
    Y._hearts = fi(f, 'hearts', D.hearts, 0, Y.FLAG_HEARTS_MAX);
    Y._hearts_from_level = fi(f, 'hearts_from_level', D.hearts_from_level, Y.FLAG_FROM_LEVEL_MIN, Y.FLAG_FROM_LEVEL_MAX);
    Y._hearts_challenge = fi(f, 'hearts_challenge', D.hearts_challenge, -1, Y.FLAG_HEARTS_MAX);
    Y._revive_max = fi(f, 'revive_max', D.revive_max, 0, Y.FLAG_REVIVE_MAX);
    Y._revive_free_on_fail = fi(f, 'revive_free_on_fail', D.revive_free_on_fail, 0, 1) !== 0;
    Y._skip_level = fi(f, 'skip_level', D.skip_level, 0, 1) !== 0;
    Y._skip_after_outs = fi(f, 'skip_after_outs', D.skip_after_outs, 1, Y.FLAG_SKIP_AFTER_OUTS_MAX);
    Y._streak_freeze = fi(f, 'streak_freeze', D.streak_freeze, 0, 1) !== 0;
    Y._streak_freeze_min = fi(f, 'streak_freeze_min', D.streak_freeze_min, 1, Y.FLAG_STREAK_FREEZE_MIN_MAX);
    Y._sticky_banner = fi(f, 'sticky_banner', D.sticky_banner, 0, 1) !== 0;
    Y._sticky_banner_after_ms = fi(f, 'sticky_banner_after_ms', D.sticky_banner_after_ms, 0, Y.FLAG_FIRST_AFTER_MS_MAX);
    Y.flags_ready = true;
  },
  _settle_flags(from) {
    const first = YSDK.flags_from === '';
    YSDK.flags_from = from;
    if (first) YSDK.flags_settled.emit();
  },
  flag_values() {
    const Y = YSDK, b = (x) => String(x ? 1 : 0);
    return {
      interstitial_from_level: String(Y.interstitial_from_level), interstitial_interval_ms: String(Y.interstitial_interval_ms),
      interstitial_first_after_ms: String(Y.interstitial_first_after_ms), free_hints_per_level: String(Y._free_hints),
      hearts: String(Y._hearts), hearts_from_level: String(Y._hearts_from_level), hearts_challenge: String(Y._hearts_challenge),
      revive_max: String(Y._revive_max), revive_free_on_fail: b(Y._revive_free_on_fail), skip_level: b(Y._skip_level),
      skip_after_outs: String(Y._skip_after_outs), streak_freeze: b(Y._streak_freeze), streak_freeze_min: String(Y._streak_freeze_min),
      sticky_banner: b(Y._sticky_banner), sticky_banner_after_ms: String(Y._sticky_banner_after_ms),
    };
  },
};
