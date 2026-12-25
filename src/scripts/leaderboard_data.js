// Перенос scripts/leaderboard_data.gd. Строки экрана лидеров из ответа YSDK.request_leaderboard (без SDK и узлов).
// Ответ: {entries:[{rank,score,name,id}], userRank} или {error}. Строка: {rank,name,score,me,gap}.
export const LeaderboardData = {
  MAX_NAME: 16,
  MAX_ROWS: 14,
  KEEP_TOP: 3,
  ANON_NAME: 'Игрок', // msgid
  LOCAL_NAME: 'Вы', // msgid
  ERROR_NO_SDK: 'NO_SDK',

  rows(data, my_id, max_rows = LeaderboardData.MAX_ROWS) {
    const out = [];
    if ('error' in data || !Array.isArray(data.entries)) return out;
    const list = data.entries;
    const user_rank = (data.userRank | 0);
    let shift = 0;
    for (const e of list) if (e && typeof e === 'object' && ((e.rank ?? -1) | 0) === 0) shift = 1;
    const by_rank = new Map();
    let me_rank = 0;
    for (const e of list) {
      if (!e || typeof e !== 'object') continue;
      const r = ((e.rank ?? 0) | 0) + shift;
      if (r < 1 || by_rank.has(r)) continue;
      const me = my_id !== '' && String(e.id ?? '') === my_id && me_rank === 0;
      if (me) me_rank = r;
      by_rank.set(r, { rank: r, name: LeaderboardData.display_name(String(e.name ?? '')), score: Math.max(0, (e.score ?? 0) | 0), me, gap: false });
    }
    if (me_rank === 0 && user_rank > 0 && by_rank.has(user_rank + shift)) {
      me_rank = user_rank + shift;
      by_rank.get(me_rank).me = true;
    }
    let ranks = [...by_rank.keys()].sort((a, b) => a - b);
    ranks = LeaderboardData.fit_ranks(ranks, me_rank, max_rows);
    let prev = 0;
    for (const r of ranks) {
      if (prev > 0 && r > prev + 1) out.push({ rank: 0, name: '', score: 0, me: false, gap: true });
      out.push(by_rank.get(r));
      prev = r;
    }
    return out;
  },
  shown_count(ranks) {
    let n = ranks.length;
    for (let i = 1; i < ranks.length; i++) if (ranks[i] > ranks[i - 1] + 1) n++;
    return n;
  },
  fit_ranks(ranks, me, max_rows) {
    const keep = ranks.slice();
    while (keep.length > 1 && LeaderboardData.shown_count(keep) > Math.max(1, max_rows)) keep.splice(LeaderboardData._trim_index(keep, me), 1);
    return keep;
  },
  _trim_index(keep, me) {
    const at = me > 0 ? keep.indexOf(me) : -1;
    if (at < 0) return keep.length - 1;
    let head = 1;
    while (head < keep.length && keep[head] === keep[head - 1] + 1) head++;
    const below = keep.length - 1 - at;
    const above = Math.max(0, at - head);
    if (below > 1) return keep.length - 1;
    if (above > 1) return head;
    if (at >= head && head > LeaderboardData.KEEP_TOP) return head - 1;
    if (below > 0) return keep.length - 1;
    if (above > 0) return head;
    return at !== keep.length - 1 ? keep.length - 1 : keep.length - 2;
  },
  // strip_edges Godot режет пробельные/управляющие символы по краям; length — в символах Unicode.
  display_name(raw) {
    const name = raw.replace(/^[\s\x00-\x1f]+|[\s\x00-\x1f]+$/g, '').replaceAll('\n', ' ');
    if (name === '') return LeaderboardData.ANON_NAME;
    const chars = [...name];
    if (chars.length > LeaderboardData.MAX_NAME) return chars.slice(0, LeaderboardData.MAX_NAME - 1).join('').replace(/[\s\x00-\x1f]+$/, '') + '…';
    return name;
  },
  local_row(score) { return { rank: 0, name: LeaderboardData.LOCAL_NAME, score: Math.max(0, score), me: true, gap: false }; },
  my_rank(list) { for (const row of list) if (row.me) return row.rank | 0; return 0; },
  status_text(data, authorized, list, daily) {
    if ('error' in data) {
      if (String(data.error) === LeaderboardData.ERROR_NO_SDK) return 'Таблица лидеров — в Яндекс Играх';
      return 'Не удалось загрузить. Проверьте интернет';
    }
    if (!authorized) return 'Войдите, чтобы попасть в таблицу';
    if (LeaderboardData.my_rank(list) > 0) return '';
    if (daily) return 'Пройдите задачу дня, чтобы попасть в таблицу';
    return 'Пройдите уровень, чтобы попасть в таблицу';
  },
};
