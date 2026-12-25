// Перенос scripts/tutorial.gd. Обучение по навыкам: биты GameState.tutorial. Решает, что показать, TutorialCoach.
export const Tutorial = {
  DRAG: 1, ROTATE: 2, ONE_NUMBER: 4, SOLO: 8, UNDO: 16, HINT: 32, HEARTS: 64,
  ALL: 1 | 2 | 4 | 8 | 16 | 32 | 64,
  GUARD_LEVELS: 3,
  LEVEL_SKILL: { 1: 1, 2: 2, 3: 4 },
  LEVELS: 3,
  DRAG_OWN_MOVES: 2,
  HINT_FROM: 2,
  HINT_TO: 9,
  HINT_IDLE: 20.0,
  // enum Issue (Board.rect_issue, страховка DragController)
  Issue: { OK: 0, OUTSIDE: 1, OCCUPIED: 2, NO_NUMBER: 3, MANY_NUMBERS: 4, WRONG_SIZE: 5, DEAD_END: 6, BLOCKED: 7, WRONG_COLOR: 8 },
  skill_for_level(level, learned) {
    const s = Tutorial.LEVEL_SKILL[level] | 0;
    return (s & learned) !== 0 ? 0 : s;
  },
};
