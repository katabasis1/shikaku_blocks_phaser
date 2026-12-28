// Перенос scripts/hearts.gd. Сердца попытки уровня (чистая логика). Сессия 25: запись/возврат попытки (to_record,
// restore, new_attempt) — сердца и ошибки живут до победы на уровне, «Заново» в шапке убрано.
import { LevelPack } from './level_pack.js';
import { clampi } from '../core/geom.js';

export class Hearts {
  constructor() { this.max_hearts = 0; this.left = 0; this.mistakes = 0; this.revives = 0; this.free_used = false; }
  static max_for(level, is_daily, is_lab, hearts, from_level, challenge = -1) {
    if (is_lab) return 0;
    if (!is_daily && level < from_level) return 0;
    if (!is_daily && challenge >= 0 && LevelPack.is_probe_challenge(level)) return challenge;
    return Math.max(hearts, 0);
  }
  reset(n_max) { this.max_hearts = Math.max(n_max, 0); this.left = this.max_hearts; this.mistakes = 0; this.revives = 0; this.free_used = false; }
  is_limited() { return this.max_hearts > 0; }
  // Ошибка. from_stock (сессия 51, порт; в Godot нет) — сгорело купленное сердце (запас Game/GameState): ошибка
  // считается (звёзды), бесплатные сердца целы.
  lose(from_stock = false) { this.mistakes += 1; if (!from_stock && this.max_hearts > 0 && this.left > 0) this.left -= 1; }
  is_out() { return this.max_hearts > 0 && this.left <= 0; }
  can_revive(revive_max) { return this.is_out() && this.revives < revive_max; }
  can_continue_free(allow) { return allow && !this.free_used; }
  revive(free = false) { this.revives += 1; if (free) this.free_used = true; this.left += 1; }
  try_revive(revive_max, free, allow_free) {
    if (!this.can_revive(revive_max) || (free && !this.can_continue_free(allow_free))) return false;
    this.revive(free);
    return true;
  }
  // Запись попытки уровня (сессия 25): без max — предел берётся с текущих флагов при запуске.
  to_record() { return { left: this.left, mistakes: this.mistakes, revives: this.revives, free_used: this.free_used }; }
  // Возврат на уровень (сессия 25): после reset(n_max) — сердца, ошибки и продолжения из записи rec. Предел сердец —
  // текущий (флаги могли смениться), сердец не больше него.
  restore(rec) {
    this.left = clampi(rec.left | 0, 0, this.max_hearts);
    this.mistakes = Math.max(rec.mistakes | 0, 0);
    this.revives = Math.max(rec.revives | 0, 0);
    this.free_used = !!rec.free_used;
  }
  // Новая попытка после «Сердца закончились» (сессия 25): сердца полные, продолжения снова доступны; ошибки остаются —
  // звёзд за уровень от этого не прибавится.
  new_attempt() { this.left = this.max_hearts; this.revives = 0; this.free_used = false; }
  stars(hints_used) {
    if (this.revives > 0) return 1;
    return clampi(Hearts.STARS_MAX - this.mistakes - Math.max(hints_used, 0), 1, Hearts.STARS_MAX);
  }
}
Hearts.STARS_MAX = 3;
