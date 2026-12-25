// Перенос scripts/hearts.gd. Сердца попытки уровня (чистая логика).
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
  lose() { this.mistakes += 1; if (this.max_hearts > 0 && this.left > 0) this.left -= 1; }
  is_out() { return this.max_hearts > 0 && this.left <= 0; }
  can_revive(revive_max) { return this.is_out() && this.revives < revive_max; }
  can_continue_free(allow) { return allow && !this.free_used; }
  revive(free = false) { this.revives += 1; if (free) this.free_used = true; this.left += 1; }
  try_revive(revive_max, free, allow_free) {
    if (!this.can_revive(revive_max) || (free && !this.can_continue_free(allow_free))) return false;
    this.revive(free);
    return true;
  }
  stars(hints_used) {
    if (this.revives > 0) return 1;
    return clampi(Hearts.STARS_MAX - this.mistakes - Math.max(hints_used, 0), 1, Hearts.STARS_MAX);
  }
}
Hearts.STARS_MAX = 3;
