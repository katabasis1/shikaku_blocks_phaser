// Перенос scripts/game_layout.gd. Две раскладки игрового экрана (портрет/альбом); только расчёт, узлы ставит Game.
// Rect2 -> {x,y,w,h}, Vector2 -> {x,y}.
const R = (x, y, w, h) => ({ x, y, w, h });
export const GameLayout = {
  TO_LANDSCAPE: 1.15,
  TO_PORTRAIT: 1.10,
  COLUMN: 720.0,
  SIDE_W: 560.0,
  SIDE_GAP: 64.0,
  MARGIN: 40.0,
  BOARD_MAX: 1168.0,
  HEIGHT: 1280.0,
  BOARD_SCALE_PORTRAIT: 1.35,
  BOARD_SCALE_LANDSCAPE: 2.4,
  TRAY_SCALE_PORTRAIT: 0.62,
  TRAY_SCALE_LANDSCAPE: 0.78,
  SHELF_PAD_PORTRAIT: 12.0,
  SHELF_PAD_LANDSCAPE: 14.0,
  TITLE_SIZE_PORTRAIT: 50,
  TITLE_SIZE_LANDSCAPE: 48,
  SCORE_SIZE: 38,
  TITLE_Y_PORTRAIT: 34.0,
  SCORE_Y_PORTRAIT: 88.0,
  TITLE_Y_LANDSCAPE: 30.0,
  SCORE_Y_LANDSCAPE: 90.0,
  REMAINING_SIZE_PORTRAIT: 27,
  REMAINING_SIZE_LANDSCAPE: 29,
  WIN_CARD: { x: 512.0, y: 428.0 },
  WIN_TITLE_SIZE_PORTRAIT: 46,
  WIN_TITLE_SIZE_LANDSCAPE: 50,
  WIN_TITLE_Y: 94.0,
  WIN_BOARD_TOP: 130.0,
  WIN_CARD_BOTTOM: 494.0,
  WIN_STARS: 120.0,
  TOAST: { x: 640.0, y: 124.0 },
  TOAST_BOTTOM_PORTRAIT: 414.0,
  TOAST_BOTTOM_LANDSCAPE: 66.0,
  WIN_BOARD_SCALE: 1.0,
  HEARTS_ROW_PORTRAIT: 188.0,
  PILL_SIDE_GAP: 14.0,
  last_landscape: false,

  pick(screen, was) {
    if (screen.x <= 0 || screen.y <= 0) return was;
    return screen.x / screen.y >= (was ? GameLayout.TO_PORTRAIT : GameLayout.TO_LANDSCAPE);
  },
  compute(screen, landscape) { return landscape ? GameLayout._landscape(screen) : GameLayout._portrait(screen); },
  _portrait(screen) {
    const L = GameLayout;
    const x = (screen.x - L.COLUMN) * 0.5;
    const h = screen.y;
    return {
      landscape: false,
      top_bar: R(x + 24, 28, 672, 108),
      board: R(x + 22, 160, 676, h - 564),
      actions: R(x + 28, h - 390, 664, 100),
      remaining: R(x + 138, h - 390, 444, 100),
      remaining_hearts: R(x + 28 + L.HEARTS_ROW_PORTRAIT + L.PILL_SIDE_GAP, h - 390, 664 - L.HEARTS_ROW_PORTRAIT - 96 - 2 * L.PILL_SIDE_GAP, 100),
      hearts_row: L.HEARTS_ROW_PORTRAIT,
      tray: R(x + 24, h - 268, 672, 232),
      shelf: R(x + 12, h - 280, 696, 256),
      toast: R(x + (L.COLUMN - L.TOAST.x) * 0.5, h - L.TOAST_BOTTOM_PORTRAIT - L.TOAST.y, L.TOAST.x, L.TOAST.y),
      slot: { x: 216, y: 232 },
      separation: 12,
      shelf_pad: L.SHELF_PAD_PORTRAIT,
      vertical: false,
      board_scale: L.BOARD_SCALE_PORTRAIT,
      tray_scale: L.TRAY_SCALE_PORTRAIT,
      title_size: L.TITLE_SIZE_PORTRAIT,
      score_size: L.SCORE_SIZE,
      title_y: L.TITLE_Y_PORTRAIT,
      score_y: L.SCORE_Y_PORTRAIT,
      remaining_size: L.REMAINING_SIZE_PORTRAIT,
      win_title: R(x + 20, L.WIN_TITLE_Y - 44, 680, 88),
      win_title_size: L.WIN_TITLE_SIZE_PORTRAIT,
      win_board: R(x + 40, L.WIN_BOARD_TOP, 640, Math.max(200, h - L.WIN_CARD_BOTTOM - L.WIN_STARS - L.WIN_BOARD_TOP)),
      win_board_scale: L.WIN_BOARD_SCALE,
      win_card: R(x + (L.COLUMN - L.WIN_CARD.x) * 0.5, h - L.WIN_CARD_BOTTOM, L.WIN_CARD.x, L.WIN_CARD.y),
    };
  },
  _landscape(screen) {
    const L = GameLayout;
    const s = Math.min(L.BOARD_MAX, Math.min(screen.x - 2 * L.MARGIN - L.SIDE_GAP - L.SIDE_W, screen.y - (L.HEIGHT - L.BOARD_MAX)));
    const left = (screen.x - (s + L.SIDE_GAP + L.SIDE_W)) * 0.5;
    const board = R(left, (screen.y - s) * 0.5, s, s);
    const x = left + s + L.SIDE_GAP;
    const y = (screen.y - L.HEIGHT) * 0.5;
    return {
      landscape: true,
      top_bar: R(x, y + 48, L.SIDE_W, 100),
      board,
      remaining: R(x, y + 204, L.SIDE_W, 44),
      remaining_hearts: R(x, y + 204, L.SIDE_W, 44),
      hearts_row: 0.0,
      tray: R(x + 14, y + 276, 532, 792),
      shelf: R(x, y + 262, L.SIDE_W, 820),
      actions: R(x + 118, y + 1116, 324, 96),
      toast: R(board.x + board.w * 0.5 - L.TOAST.x * 0.5, board.y + board.h - L.TOAST_BOTTOM_LANDSCAPE - L.TOAST.y, L.TOAST.x, L.TOAST.y),
      slot: { x: 532, y: 256 },
      separation: 12,
      shelf_pad: L.SHELF_PAD_LANDSCAPE,
      vertical: true,
      board_scale: L.BOARD_SCALE_LANDSCAPE,
      tray_scale: L.TRAY_SCALE_LANDSCAPE,
      title_size: L.TITLE_SIZE_LANDSCAPE,
      score_size: L.SCORE_SIZE,
      title_y: L.TITLE_Y_LANDSCAPE,
      score_y: L.SCORE_Y_LANDSCAPE,
      remaining_size: L.REMAINING_SIZE_LANDSCAPE,
      win_title: R(x, y + 240, L.SIDE_W, 180),
      win_title_size: L.WIN_TITLE_SIZE_LANDSCAPE,
      win_board: board,
      win_board_scale: L.BOARD_SCALE_LANDSCAPE,
      win_card: R(x + (L.SIDE_W - L.WIN_CARD.x) * 0.5, y + 560, L.WIN_CARD.x, L.WIN_CARD.y),
    };
  },
};
