// АВТОГЕНЕРАЦИЯ tools/convert_juice.py из scripts/juice_config.gd (+ theme/juice.tres — без переопределений).
// Числа эффектов; методы — как в Godot. Vector2 -> {x,y}, PackedInt32Array -> массив.

export const JUICE_DEFAULTS = {
  shake_max: 8.0,
  shake_decay: 3.0,
  shake_freq: 22.0,
  trauma_place: 0.6,
  trauma_line: 0.75,
  trauma_win: 0.85,
  hitstop_place: 0.0,
  hitstop_line: 0.04,
  hitstop_win: 0.07,
  hitstop_max: 0.12,
  particles_max: 180,
  pool_size: 12,
  dust_amount: 6,
  sparks_amount: 16,
  stars_amount: 0,
  dust_life: 0.45,
  sparks_life: 0.6,
  stars_life: 0.9,
  confetti_share: 1.0,
  pick_hop: { x: 0.95, y: 1.06 },
  pick_time: 0.18,
  carry_stiffness: 55.0,
  carry_damping: 0.8,
  tilt_max: 5.0,
  tilt_per_speed: 0.006,
  tilt_return: 0.15,
  magnet_pull: 0.3,
  snap_hop: 0.08,
  snap_time: 0.14,
  land_time: 0.12,
  land_squash: { x: 1.06, y: 0.94 },
  squash_time: 0.12,
  dust_per_cell: 2,
  miss_wobble: 9.0,
  miss_time: 0.36,
  return_arc: 0.25,
  return_arc_min: 30.0,
  return_time: 0.3,
  rotate_time: 0.17,
  rotate_smear: 0.09,
  close_pop: 1.25,
  close_flash: 1.6,
  close_pop_time: 0.08,
  close_swap: 0.1,
  close_hold: 0.35,
  glow_time: 0.4,
  glow_strength: 0.8,
  line_wave_time: 0.3,
  line_wave_width: 1.2,
  line_trail: 0.35,
  line_fade: 0.25,
  line_wave_strength: 0.75,
  line_block_flash: 0.55,
  line_sparks_per_cell: 2,
  combo_max: 4,
  combo_wave: 0.06,
  combo_flash: 0.05,
  combo_trauma: 0.05,
  combo_hitstop: 0.01,
  combo_sparks: 0.4,
  combo_semitones: [0, 2, 4, 5, 7],
  combo_text_size: 54,
  combo_text_grow: 4,
  combo_slam: 1.7,
  combo_slam_grow: 0.1,
  combo_slam_time: 0.16,
  combo_slam_trauma: 0.45,
  win_wave_time: 0.55,
  win_wave_width: 1.6,
  win_trail: 0.3,
  win_fade: 0.3,
  win_wave_strength: 0.85,
  win_block_flash: 0.7,
  win_block_pop: 0.14,
  win_mosaic: false,
  win_merge_delay: 0.1,
  win_merge_time: 0.3,
  win_merge_gap: 0.006,
  win_merge_radius: 0.07,
  star_slam: 2.4,
  star_slam_spin: 25.0,
  star_slam_time: 0.14,
  star_slam_squash: 0.88,
  star_settle_time: 0.16,
  star_semitones: [0, 4, 7],
  star_sparks: 14,
  star_punch: 6.0,
  intro_cell_step: 0.03,
  intro_number_delay: 0.12,
  intro_number_rise: 14.0,
  intro_number_from: 0.3,
  intro_number_time: 0.3,
  intro_block_from: 220.0,
  intro_block_time: 0.32,
  intro_block_start: 0.3,
  intro_block_step: 0.08,
  curtain_cell: 0.11,
  curtain_radius: 0.24,
  curtain_close: 0.3,
  curtain_open: 0.34,
  curtain_spread: 0.5,
  button_release_peak: 1.04,
  button_release_time: 0.14,
  idle_after: 4.0,
  idle_breath: 0.02,
  idle_period: 2.4,
  idle_phase: 0.35,
  idle_rise: 1.2,
  idle_fade: 0.15,
  dead_dim: 0.3,
  dead_dim_in: 0.08,
  dead_dim_hold: 0.12,
  dead_dim_out: 0.4,
  dead_crack_time: 0.18,
  dead_hop: 16.0,
  dead_hop_time: 0.26,
  alarm_in: 0.18,
  alarm_hold: 1.6,
  alarm_out: 0.35,
  alarm_pop: 0.12,
  alarm_pulse_freq: 1.6,
  hint_float_time: 0.3,
  pulse_freq: 1.4,
  heart_burn_delay: 0.45,
  heart_crack_time: 0.18,
  heart_puff_scale: 1.35,
  heart_puff_time: 0.28,
  heart_puff_sparks: 10,
  heart_beat: 0.12,
  heart_beat_period: 1.1,
  heart_pop_time: 0.35,
  reduced_particles: 0.5,
  reduced_wave: 0.4,
  quality_fps: 50.0,
  quality_fps_good: 57.0,
  quality_window: 2.0,
  quality_bad_windows: 2,
  quality_warmup: 1.5,
  quality_settle: 1.0,
  quality_gain: 0.08,
  quality_probe_after: 60.0,
  quality_hitch: 0.25,
  quality_particles_mid: 0.5,
  quality_particles_low: 0.3,
  quality_bg_scale: 0.5,
  quality_bg_fps_mid: 20.0,
  quality_bg_fps_low: 10.0,
  quality_low_res: true,
};

export const JUICE_OFF = {
  shake_max: 0.0,
  trauma_place: 0.0,
  trauma_line: 0.0,
  trauma_win: 0.0,
  hitstop_place: 0.0,
  hitstop_line: 0.0,
  hitstop_win: 0.0,
  particles_max: 0,
  pool_size: 0,
  dust_amount: 0,
  sparks_amount: 0,
  stars_amount: 0,
  confetti_share: 0.0,
  pick_hop: { x: 1, y: 1 },
  pick_time: 0.0,
  tilt_max: 0.0,
  tilt_per_speed: 0.0,
  tilt_return: 0.0,
  magnet_pull: 0.0,
  snap_hop: 0.0,
  snap_time: 0.0,
  land_time: 0.0,
  land_squash: { x: 1, y: 1 },
  squash_time: 0.0,
  dust_per_cell: 0,
  miss_wobble: 0.0,
  miss_time: 0.0,
  return_arc: 0.0,
  return_arc_min: 0.0,
  return_time: 0.0,
  rotate_time: 0.0,
  rotate_smear: 0.0,
  close_pop: 1.0,
  close_flash: 1.0,
  close_pop_time: 0.0,
  close_swap: 0.0,
  close_hold: 0.0,
  glow_time: 0.0,
  glow_strength: 0.0,
  line_wave_time: 0.0,
  line_trail: 0.0,
  line_fade: 0.0,
  line_wave_strength: 0.0,
  line_block_flash: 0.0,
  line_sparks_per_cell: 0,
  combo_wave: 0.0,
  combo_flash: 0.0,
  combo_trauma: 0.0,
  combo_hitstop: 0.0,
  combo_sparks: 0.0,
  combo_text_grow: 0,
  combo_slam: 1.0,
  combo_slam_grow: 0.0,
  combo_slam_time: 0.0,
  combo_slam_trauma: 0.0,
  win_wave_time: 0.0,
  win_trail: 0.0,
  win_fade: 0.0,
  win_wave_strength: 0.0,
  win_block_flash: 0.0,
  win_block_pop: 0.0,
  win_merge_delay: 0.0,
  win_merge_time: 0.0,
  star_slam: 1.0,
  star_slam_spin: 0.0,
  star_slam_time: 0.0,
  star_slam_squash: 1.0,
  star_settle_time: 0.0,
  star_sparks: 0,
  star_punch: 0.0,
  intro_cell_step: 0.0,
  intro_number_delay: 0.0,
  intro_number_rise: 0.0,
  intro_number_from: 1.0,
  intro_number_time: 0.0,
  intro_block_from: 0.0,
  intro_block_time: 0.0,
  intro_block_start: 0.0,
  intro_block_step: 0.0,
  curtain_close: 0.0,
  curtain_open: 0.0,
  button_release_peak: 1.0,
  button_release_time: 0.0,
  idle_after: 0.0,
  idle_breath: 0.0,
  idle_rise: 0.0,
  idle_fade: 0.0,
  dead_dim: 0.0,
  dead_dim_in: 0.0,
  dead_dim_hold: 0.0,
  dead_dim_out: 0.0,
  dead_crack_time: 0.0,
  dead_hop: 0.0,
  dead_hop_time: 0.0,
  alarm_in: 0.0,
  alarm_out: 0.0,
  alarm_pop: 0.0,
  alarm_pulse_freq: 0.0,
  hint_float_time: 0.0,
  pulse_freq: 0.0,
  heart_burn_delay: 0.0,
  heart_crack_time: 0.0,
  heart_puff_scale: 1.0,
  heart_puff_time: 0.0,
  heart_puff_sparks: 0,
  heart_beat: 0.0,
  heart_pop_time: 0.0,
};

export const JUICE_KEEP_ON_OFF = ['shake_decay', 'shake_freq', 'hitstop_max', 'dust_life', 'sparks_life', 'stars_life', 'carry_stiffness', 'carry_damping', 'combo_max', 'combo_semitones', 'star_semitones', 'combo_text_size', 'win_mosaic', 'line_wave_width', 'win_wave_width', 'win_merge_gap', 'win_merge_radius', 'curtain_cell', 'curtain_radius', 'curtain_spread', 'alarm_hold', 'idle_period', 'idle_phase', 'heart_beat_period', 'reduced_particles', 'reduced_wave', 'quality_fps', 'quality_fps_good', 'quality_window', 'quality_bad_windows', 'quality_warmup', 'quality_settle', 'quality_gain', 'quality_probe_after', 'quality_hitch', 'quality_particles_mid', 'quality_particles_low', 'quality_bg_scale', 'quality_bg_fps_mid', 'quality_bg_fps_low', 'quality_low_res'];

const clone = (v) => (v && typeof v === 'object' ? (Array.isArray(v) ? v.slice() : { ...v }) : v);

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
