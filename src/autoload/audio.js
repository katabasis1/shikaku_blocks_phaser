// Перенос autoload/audio.gd(+tscn) и шин default_bus_layout.tres на Web Audio (без Phaser Sound).
// Шины: Master -> destination, Music -> Master, SFX -> Master (GainNode; mute = 0).
// Звуки — один спрайт public/assets/sfx.mp3 (+ sfx.json {имя:[start,dur]}); музыка — <audio> (music.webm/Opus или mp3)
// через MediaElementSource в шину Music, грузится лениво (Audio.load_music после старта).
import { Signal } from '../core/signal.js';
import { Time, OS } from '../core/env.js';
import { GameState } from './game_state.js';

const dbToLin = (db) => Math.pow(10, db / 20);
let ctx = null;
const buses = {}; // name -> {gain, mute}
const busMute = { Master: false, Music: false, SFX: false };

function ensureCtx() {
  if (ctx || typeof window === 'undefined') return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC({ latencyHint: 'interactive' });
  const master = ctx.createGain(); master.connect(ctx.destination);
  const music = ctx.createGain(); music.connect(master);
  const sfx = ctx.createGain(); sfx.connect(master);
  buses.Master = master; buses.Music = music; buses.SFX = sfx;
  for (const k in busMute) buses[k].gain.value = busMute[k] ? 0 : 1;
  // В браузере звук стартует после первого касания/клика (как веб-экспорт Godot).
  const unlock = () => {
    if (ctx.state !== 'running' && !GameState.is_audio_suspended()) ctx.resume();
    if (Audio._music_el && Audio._music_el.paused && !GameState.is_audio_suspended() && Audio._music_wanted) Audio._music_el.play().catch(() => {});
  };
  for (const ev of ['pointerdown', 'touchend', 'keydown', 'mousedown']) window.addEventListener(ev, unlock, { capture: true, passive: true });
  return ctx;
}

export const AudioServer = {
  set_bus_mute(name, mute) {
    busMute[name] = mute;
    if (buses[name]) buses[name].gain.setValueAtTime(mute ? 0 : 1, ctx.currentTime);
    if (name === 'Master' && ctx) {
      // Пауза/реклама: глушим и останавливаем контекст и музыку (батарея; Яндекс требует тишины на рекламе).
      if (mute) { ctx.suspend && ctx.suspend(); if (Audio._music_el) Audio._music_el.pause(); } else {
        ctx.resume && ctx.resume();
        if (Audio._music_el && Audio._music_wanted) Audio._music_el.play().catch(() => {});
      }
    }
  },
  is_bus_mute(name) { return !!busMute[name]; },
  context() { return ensureCtx(); },
};

// Громкость голоса из audio.tscn (volume_db).
const VOLUME_DB = { Pick: -10.5, Place: -6.0, Note: -13.5, Rotate: -12.5, Miss: -11.5, Error: -14.0, Line: -6.5, Win: -2.5,
  Jingle: -6.0, Star: -9.5, Click: -8.0, Undo: -11.0, Hint: -7.0, Puff: -8.5, Heartbeat: -3.5 };

export const Audio = {
  PICK: 'Pick', PLACE: 'Place', NOTE: 'Note', ROTATE: 'Rotate', MISS: 'Miss', ERROR: 'Error', LINE: 'Line', WIN: 'Win',
  JINGLE: 'Jingle', CLICK: 'Click', UNDO: 'Undo', STAR: 'Star', HINT: 'Hint', PUFF: 'Puff', HEARTBEAT: 'Heartbeat',
  SOUNDS: ['Pick', 'Place', 'Note', 'Rotate', 'Miss', 'Error', 'Line', 'Win', 'Jingle', 'Click', 'Undo', 'Star', 'Hint', 'Puff', 'Heartbeat'],
  VOICES: { Place: 3, Note: 4, Line: 3, Star: 3, Click: 3 },
  DEFAULT_VOICES: 2,
  PLACE_SCALE: [-5, -3, 0, 2, 4, 7, 9, 12],
  PLACE_AREA_MIN: [9, 6, 4, 3, 1],
  PLACE_STREAK_WINDOW: 3.0,
  PLACE_STREAK_MAX: 3,
  MUSIC_VOLUME_DB: -12.0,
  MUSIC_DUCK_DB: -8.0,
  DUCK: { Win: 2.4, Jingle: 1.3 },
  MUSIC_DUCK_IN: 0.15,
  MUSIC_RESTORE_TIME: 0.8,
  HAPTICS: { Place: [20], Line: [20, 50, 45], Miss: [12, 70, 12], Error: [45, 70, 45], Win: [30, 60, 30, 60, 110], Star: [25] },

  requested: new Signal(), // (sound, pitch)
  vibration_requested: new Signal(), // (pattern)
  requests: {},
  _last_pitch: {},
  _buffer: null, // AudioBuffer спрайта
  _sprite: null, // {имя_файла: [start, dur]}
  _voices: {}, // sound -> [{src, gain}]
  _started: {}, // sound -> [msec]
  _music_el: null,
  _music_gain: null,
  _music_wanted: false,
  _duck: null, // {t0, hold} — времена в секундах ctx

  // _ready: шины, голоса. sfx — промис {buffer: ArrayBuffer, map} от загрузчика (Boot).
  init() {
    ensureCtx();
    GameState.apply_audio();
    for (const s of Audio.SOUNDS) {
      const n = Audio.VOICES[s] ?? Audio.DEFAULT_VOICES;
      Audio._voices[s] = Array.from({ length: n }, () => ({ src: null, pitch: 1 }));
      Audio._started[s] = Array(n).fill(-1000000);
    }
  },
  async load_sfx(url_mp3, map) {
    const c = ensureCtx();
    Audio._sprite = map;
    if (!c) return;
    try {
      const data = await (await fetch(url_mp3)).arrayBuffer();
      Audio._buffer = await new Promise((ok, fail) => { const p = c.decodeAudioData(data, ok, fail); if (p && p.catch) p.catch(fail); });
    } catch (e) { console.warn('Audio: звуки не загрузились', e); }
  },
  // Музыка: после старта игры, не задерживая первый экран.
  load_music(base_url) {
    const c = ensureCtx();
    if (!c || Audio._music_el) return;
    const el = document.createElement('audio');
    const opus = el.canPlayType('audio/webm; codecs="opus"');
    el.src = base_url + (opus ? 'music.webm' : 'music.mp3');
    el.loop = true;
    el.preload = 'auto';
    el.crossOrigin = 'anonymous';
    Audio._music_el = el;
    try {
      const src = c.createMediaElementSource(el);
      const g = c.createGain();
      g.gain.value = dbToLin(Audio.MUSIC_VOLUME_DB);
      src.connect(g); g.connect(buses.Music);
      Audio._music_gain = g;
    } catch (e) { el.volume = dbToLin(Audio.MUSIC_VOLUME_DB); }
    Audio._music_wanted = true;
    if (!GameState.is_audio_suspended()) el.play().catch(() => {});
  },
  voices(sound) { return (Audio._voices[sound] || []).slice(); },
  last_pitch(sound) { return Audio._last_pitch[sound] ?? 0.0; },
  play(sound, pitch_variation = 0.05, base_pitch = 1.0) {
    const pitch = Math.max(0.05, base_pitch + (Math.random() * 2 - 1) * pitch_variation);
    Audio.requests[sound] = (Audio.requests[sound] | 0) + 1;
    Audio._last_pitch[sound] = pitch;
    Audio.requested.emit(sound, pitch);
    Audio.vibrate_pattern(Audio.HAPTICS[sound] || []);
    if (!GameState.sfx_on) return;
    const k = Audio._free_voice(sound);
    if (k < 0) { console.warn(`Audio: нет звука '${sound}'`); return; }
    Audio._started[sound][k] = Time.get_ticks_msec();
    const voice = Audio._voices[sound][k];
    voice.pitch = pitch;
    Audio._start_voice(sound, voice, pitch);
    if (sound in Audio.DUCK) Audio.duck_music(Audio.DUCK[sound]);
  },
  _length(sound) { const e = Audio._sprite && Audio._sprite[sound.toLowerCase()]; return e ? e[1] : 0; },
  _start_voice(sound, voice, pitch) {
    const c = ctx, e = Audio._sprite && Audio._sprite[sound.toLowerCase()];
    if (!c || !Audio._buffer || !e) return;
    if (voice.src) { try { voice.src.stop(); } catch (x) { /* уже */ } voice.src = null; } // max_polyphony = 1
    const src = c.createBufferSource();
    src.buffer = Audio._buffer;
    src.playbackRate.value = pitch;
    const g = c.createGain();
    g.gain.value = dbToLin(VOLUME_DB[sound] ?? 0);
    src.connect(g); g.connect(buses.SFX);
    src.start(0, e[0], e[1]);
    src.onended = () => { if (voice.src === src) voice.src = null; g.disconnect(); };
    voice.src = src;
  },
  _free_voice(sound) {
    const list = Audio._voices[sound] || [];
    if (list.length === 0) return -1;
    const starts = Audio._started[sound];
    const now = Time.get_ticks_msec();
    let oldest = 0;
    for (let k = 0; k < list.length; k++) {
      const length_ms = (1000 * Audio._length(sound)) / Math.max(list[k].pitch, 0.05);
      if (now - starts[k] >= length_ms) return k;
      if (starts[k] < starts[oldest]) oldest = k;
    }
    return oldest;
  },
  // Твин volume_db: вниз за MUSIC_DUCK_IN, держим duration, обратно за MUSIC_RESTORE_TIME (линейно в дБ = экспонента).
  duck_music(duration) {
    const t = Time.get_ticks_msec() / 1000;
    Audio._duck = { t0: t, from: Audio._music_db_at(t), hold: duration };
    const g = Audio._music_gain;
    if (!g || !ctx) return;
    const now = ctx.currentTime, p = g.gain, lo = Audio.MUSIC_VOLUME_DB + Audio.MUSIC_DUCK_DB;
    p.cancelScheduledValues(now);
    p.setValueAtTime(dbToLin(Audio._duck.from), now);
    p.exponentialRampToValueAtTime(dbToLin(lo), now + Audio.MUSIC_DUCK_IN);
    p.setValueAtTime(dbToLin(lo), now + Audio.MUSIC_DUCK_IN + duration);
    p.exponentialRampToValueAtTime(dbToLin(Audio.MUSIC_VOLUME_DB), now + Audio.MUSIC_DUCK_IN + duration + Audio.MUSIC_RESTORE_TIME);
  },
  _music_db_at(t) {
    const d = Audio._duck, V = Audio.MUSIC_VOLUME_DB, lo = V + Audio.MUSIC_DUCK_DB;
    if (!d) return V;
    let x = t - d.t0;
    if (x < Audio.MUSIC_DUCK_IN) return d.from + (lo - d.from) * (x / Audio.MUSIC_DUCK_IN);
    x -= Audio.MUSIC_DUCK_IN;
    if (x < d.hold) return lo;
    x -= d.hold;
    if (x < Audio.MUSIC_RESTORE_TIME) return lo + (V - lo) * (x / Audio.MUSIC_RESTORE_TIME);
    return V;
  },
  is_music_ducked() { return Audio._music_db_at(Time.get_ticks_msec() / 1000) < Audio.MUSIC_VOLUME_DB - 0.5; },
  play_pitched(sound, pitch) { Audio.play(sound, 0.0, pitch); },
  place_semitones(area, streak) {
    let step = Audio.PLACE_AREA_MIN.length - 1;
    for (let k = 0; k < Audio.PLACE_AREA_MIN.length; k++) if (area >= Audio.PLACE_AREA_MIN[k]) { step = k; break; }
    step += Math.min(Math.max(streak, 0), Audio.PLACE_STREAK_MAX);
    return Audio.PLACE_SCALE[Math.min(step, Audio.PLACE_SCALE.length - 1)];
  },
  place_pitch(area, streak) { return Math.pow(2, Audio.place_semitones(area, streak) / 12); },
  vibrate(duration_ms) { if (duration_ms > 0) Audio.vibrate_pattern([duration_ms]); },
  vibrate_pattern(pattern) {
    if (pattern.length === 0 || !GameState.vibration_on) return;
    Audio.vibration_requested.emit(pattern);
    if (!GameState.can_vibrate()) return;
    if (OS.has_feature('web') && navigator.vibrate) { try { navigator.vibrate(pattern); } catch (e) { /* нет */ } }
  },
};
