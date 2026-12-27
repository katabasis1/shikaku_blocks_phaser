#!/usr/bin/env python3
"""Уровни по данным Яндекс Метрики (PLAN 21.1). Только стандартная библиотека Python 3.8+.

Что считает по каждому уровню: сколько игроков впервые начали уровень и сколько из них дошли до следующего
(воронка), победы на попытку, пропуски, тупики, сердца, подсказки, время до первого хода и до победы, звёзды.
Потом сравнивает уровень с соседями (±7) и выписывает «трудные» — заметно хуже соседей по нескольким признакам.
Рядом — сложность по решателю (docs/godot/levels_report.txt): трудный уровень с обычной сложностью по решателю —
повод искать причину не в логике (размер поля, механика, подсказки, интерфейс).

Команды:
  fetch    — выгрузить данные из API Метрики в CSV. Запускать на своём компьютере (нужны интернет и токен):
               python3 tools/metrika_levels.py fetch --token <OAuth-токен> --days 14 -o metrika.csv
             Токен: oauth.yandex.ru -> своё приложение с доступом «Получение статистики, чтение параметров своих и
             доверенных счётчиков» (metrika:read) -> https://oauth.yandex.ru/authorize?response_type=token&client_id=<id>.
             Источник по умолчанию — «Параметры цели» (ym:ep:…, нужны созданные в счётчике JS-цели level_start и др.);
             если там пусто, сам берёт параметры визитов (ym:s:…). --source visits — сразу визиты.
  report   — отчёт по CSV: python3 tools/metrika_levels.py report metrika.csv [-o папка] [--min-players 30]
             Пишет levels_report.txt (текст) и levels.csv (таблица по уровням для Excel: «;», десятичная запятая).
             Без -o — текст в консоль.
  demo     — то же на модели игроков (пока нет данных Метрики): python3 tools/metrika_levels.py demo -o папка
  selftest — проверка скрипта (tests/metrika_levels.test.mjs).

CSV (пишет fetch, читает report): строки «# …» — описание выгрузки; дальше grain,goal,level,p3,p4,events,users.
  grain 3 — свод по первым трём уровням параметров (p4 пусто), grain 4 — вместе с четвёртым.
  Параметры игры (src/autoload/analytics.js): {цель: {L0005: значение}}; значение — строка/число
  (level_start {L0005: 'new'} -> p3=new) или объект (level_win {L0005: {stars: 3, time: '10-20', …}} -> p3=stars, p4=3).
"""
import argparse
import csv
import datetime
import json
import math
import os
import random
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

COUNTER_ID = 113726044                      # public/index.html, METRIKA_ID
SPAN_EDGES = [3, 5, 10, 20, 30, 60, 120, 300]  # Analytics.SPAN_EDGES
NEIGHBOURS = 7
PEAK_GAP = 5.0                              # решатель выше медианы соседей на столько — пик сложности по замыслу
LEVEL_RE = re.compile(r'^L(\d+)$')
API = os.environ.get('METRIKA_API_URL', 'https://api-metrika.yandex.net/stat/v1/data')  # подмена — для проверки
HERE = os.path.dirname(os.path.abspath(__file__))
SOLVER_REPORT = os.path.join(HERE, '..', 'docs', 'godot', 'levels_report.txt')
PACK_SIZE, LOOP_FROM = 500, 201             # src/scripts/level_pack_data.js: уровни после 500 — повтор 201–500
SECTIONS = [(1, 3), (4, 10), (11, 25), (26, 48), (49, 60), (61, 100), (101, 150), (151, 200), (201, 300),
            (301, 400), (401, 500), (501, 10 ** 6)]


# ---------------------------------------------------------------- выгрузка из API Метрики

def _api_rows(token, params):
    """Все строки отчёта (по 50 000 за запрос). Вернёт (строки, всего)."""
    rows, offset, total = [], 1, None
    while total is None or offset <= total:
        q = dict(params, limit=50000, offset=offset, accuracy='full')
        req = urllib.request.Request(API + '?' + urllib.parse.urlencode(q), headers={'Authorization': 'OAuth ' + token})
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                data = json.loads(r.read().decode('utf-8'))
        except urllib.error.HTTPError as e:
            body = e.read().decode('utf-8', 'replace')[:500]
            hint = ' (проверьте токен и доступ к счётчику)' if e.code in (401, 403) else ''
            sys.exit(f'Метрика ответила {e.code}{hint}: {body}')
        total = int(data.get('total_rows', 0))
        part = data.get('data', [])
        rows += part
        if not part:
            break
        offset += len(part)
    return rows, total


def api_to_records(rows, grain):
    """Строки ответа API -> записи (grain, goal, level, p3, p4, events, users)."""
    out = []
    for r in rows:
        names = [(d or {}).get('name') for d in r.get('dimensions', [])]
        names += [None] * (4 - len(names))
        goal, level, p3, p4 = (('' if n is None else str(n)) for n in names[:4])
        m = r.get('metrics', [0, 0])
        out.append((grain, goal, level, p3, p4 if grain == 4 else '', int(round(m[0] or 0)), int(round(m[1] or 0))))
    return out


def fetch(token, counter, date1, date2, source):
    """Записи из Метрики. source: events — «Параметры цели», visits — параметры визитов."""
    kinds = {'events': ('ym:ep:eventParamsLevel', 'ym:ep:eventsNumber,ym:ep:users'),
             'visits': ('ym:s:paramsLevel', 'ym:s:paramsNumber,ym:s:users')}
    order = [source] if source == 'visits' else ['events', 'visits']
    for src in order:
        dim, metrics = kinds[src]
        recs = []
        for grain in (3, 4):
            params = {'ids': counter, 'date1': date1, 'date2': date2, 'metrics': metrics,
                      'dimensions': ','.join(f'{dim}{i}' for i in range(1, grain + 1)),
                      'filters': f"{dim}2=~'^(L[0-9]+|day)$'"}
            rows, _ = _api_rows(token, params)
            recs += api_to_records(rows, grain)
        if recs or src == order[-1]:
            if src != order[0]:
                print('В «Параметрах цели» пусто (цели не созданы в счётчике?) — взяты параметры визитов.', file=sys.stderr)
            return src, recs
    return order[-1], []


def write_records(path, recs, meta):
    f = open(path, 'w', encoding='utf-8', newline='') if path not in ('', '-') else sys.stdout
    for k, v in meta.items():
        f.write(f'# {k}: {v}\n')
    w = csv.writer(f)
    w.writerow(['grain', 'goal', 'level', 'p3', 'p4', 'events', 'users'])
    w.writerows(recs)
    if f is not sys.stdout:
        f.close()


def read_records(path):
    meta, lines = {}, []
    with open(path, encoding='utf-8-sig') as f:
        for line in f:
            if line.startswith('#'):
                k, _, v = line[1:].partition(':')
                meta[k.strip()] = v.strip()
            elif line.strip():
                lines.append(line)
    recs = []
    for row in csv.DictReader(lines):
        recs.append((int(row['grain']), row['goal'], row['level'], row['p3'], row['p4'],
                     int(float(row['events'] or 0)), int(float(row['users'] or 0))))
    return meta, recs


# ---------------------------------------------------------------- данные по уровням

class Data:
    def __init__(self, recs):
        self.g3, self.g4 = {}, {}
        for grain, goal, level, p3, p4, ev, us in recs:
            if grain == 3:
                k = (goal, level, p3)
                e0, u0 = self.g3.get(k, (0, 0))
                self.g3[k] = (e0 + ev, u0 + us)
            else:
                k = (goal, level, p3, p4)
                e0, u0 = self.g4.get(k, (0, 0))
                self.g4[k] = (e0 + ev, u0 + us)
        self.levels = sorted({int(m.group(1)) for (_, lv, _) in self.g3 for m in [LEVEL_RE.match(lv)] if m})

    def ev(self, goal, level, p3):
        return self.g3.get((goal, level, p3), (0, 0))[0]

    def us(self, goal, level, p3):
        return self.g3.get((goal, level, p3), (0, 0))[1]

    def by_p3(self, goal, level):
        """{p3: events} у цели со значением-строкой (hint: free/ad/…, first_move: «10-20»)."""
        return {k[2]: v[0] for k, v in self.g3.items() if k[0] == goal and k[1] == level}

    def by_p4(self, goal, level, p3):
        return {k[3]: v[0] for k, v in self.g4.items() if k[0] == goal and k[1] == level and k[2] == p3}


def span_median(dist):
    """Медиана по корзинам времени «10-20», «300+» (линейно внутри корзины). None — нет данных."""
    items = []
    for label, n in dist.items():
        m = re.match(r'^(\d+)(?:-(\d+)|\+)$', label or '')
        if m and n > 0:
            lo = float(m.group(1))
            items.append((lo, float(m.group(2)) if m.group(2) else lo, n))
    total = sum(n for _, _, n in items)
    if total == 0:
        return None
    acc, half = 0.0, total / 2.0
    for lo, hi, n in sorted(items):
        if acc + n >= half:
            return lo + (hi - lo) * (half - acc) / n
        acc += n
    return items[-1][1]


def mean_of(dist):
    tot = sum(dist.values())
    if not tot:
        return None
    s = 0.0
    for k, n in dist.items():
        try:
            s += float(k) * n
        except ValueError:
            return None
    return s / tot


def ratio(a, b):
    return a / b if b else None


def level_stats(d, n):
    L = f'L{n:04d}'
    s = {'level': n}
    s['players'] = d.us('level_start', L, 'new')
    s['starts'] = d.ev('level_start', L, 'new') + d.ev('level_start', L, 'replay')
    s['wins'] = d.ev('level_win', L, 'stars')
    s['skips'] = d.ev('level_skip', L, 'time')
    s['skip_players'] = d.us('level_skip', L, 'time')
    s['exits'] = d.ev('level_exit', L, 'time')
    s['restarts'] = d.ev('level_restart', L, 'time')
    s['dead'] = sum(d.by_p3('dead_end', L).values())
    s['heart_lost'] = sum(d.by_p3('heart_lost', L).values())
    s['hearts_out'] = sum(d.by_p3('hearts_out', L).values())
    hints = d.by_p3('hint', L)
    s['hints'] = sum(hints.values())
    s['hints_paid'] = sum(v for k, v in hints.items() if k != 'free')
    rev = d.by_p3('revive', L)
    s['revives'] = sum(v for k, v in rev.items() if k not in ('closed', 'not_shown'))
    stars = d.by_p4('level_win', L, 'stars')
    s['stars3'] = ratio(stars.get('3', 0), sum(stars.values()))
    s['first_move_s'] = span_median(d.by_p3('first_move', L))
    s['win_time_s'] = span_median(d.by_p4('level_win', L, 'time'))
    s['win_hints'] = mean_of(d.by_p4('level_win', L, 'hint'))
    st = s['starts']
    s['win_rate'] = ratio(s['wins'], st)
    s['dead_rate'] = ratio(s['dead'], st)
    s['hint_rate'] = ratio(s['hints'], st)
    s['hearts_out_rate'] = ratio(s['hearts_out'], st)
    s['skip_share'] = ratio(s['skip_players'], s['players'])
    return s


def solver_table(path):
    """{уровень: (сложность, механика)} из отчёта генератора уровней Godot."""
    out = {}
    if not path or not os.path.exists(path):
        return out
    row = re.compile(r'^\s*(\d+)\s+\d+x\d+\s+\d+\s+[\d ]+?\s+(\d+\.\d)\s+(\d+\.\d)\s+\d+\s+[\d/]+\s*(\S*)\s*$')
    with open(path, encoding='utf-8') as f:
        for line in f:
            m = row.match(line)
            if m:
                out[int(m.group(1))] = (float(m.group(3)), m.group(4))
    return out


def solver_of(table, n):
    if n > PACK_SIZE:
        n = LOOP_FROM + (n - PACK_SIZE - 1) % (PACK_SIZE - LOOP_FROM + 1)
    return table.get(n, (None, ''))


def median(xs):
    xs = sorted(x for x in xs if x is not None)
    if not xs:
        return None
    m = len(xs) // 2
    return xs[m] if len(xs) % 2 else (xs[m - 1] + xs[m]) / 2


def analyse(d, solver, min_players):
    stats = {n: level_stats(d, n) for n in d.levels}
    for n, s in stats.items():
        nxt = stats.get(n + 1)
        s['reached_next'] = min(1.0, nxt['players'] / s['players']) if nxt and s['players'] else None
        s['quit'] = None if s['reached_next'] is None else 1.0 - s['reached_next']
        s['solver'], s['mech'] = solver_of(solver, n)
    ok = [n for n, s in stats.items() if s['players'] >= min_players]
    okset = set(ok)
    checks = [  # (поле, название, во сколько раз хуже соседей, на сколько хуже, вес; знак: +1 — хуже, когда больше)
        ('quit', 'дальше не пошли', 1.5, 0.05, 2, +1),
        ('win_rate', 'побед на попытку', 0.8, 0.08, 1, -1),
        ('skip_share', 'пропустили', 2.0, 0.04, 1, +1),
        ('dead_rate', 'тупиков на попытку', 1.5, 0.08, 1, +1),
        ('hint_rate', 'подсказок на попытку', 1.5, 0.10, 1, +1),
        ('hearts_out_rate', 'сердца кончились', 1.5, 0.05, 1, +1),
        ('win_time_s', 'время до победы', 1.6, 15.0, 1, +1),
    ]
    for n in ok:
        s = stats[n]
        nb = [stats[m] for m in range(n - NEIGHBOURS, n + NEIGHBOURS + 1) if m != n and m in okset]
        s['nb'], s['flags'], s['score'] = {}, [], 0
        if len(nb) < 4:
            continue
        for key, title, k, gap, weight, sign in checks:
            v, med = s.get(key), median([x.get(key) for x in nb])
            s['nb'][key] = med
            if v is None or med is None:
                continue
            worse = (v >= med * k and v - med >= gap) if sign > 0 else (v <= med * k and med - v >= gap)
            if worse:
                s['flags'].append((key, title, v, med))
                s['score'] += weight
        s['nb']['solver'] = median([x['solver'] for x in nb])
        s['peak'] = s['solver'] is not None and s['nb']['solver'] is not None and s['solver'] >= s['nb']['solver'] + PEAK_GAP
    hard = sorted((stats[n] for n in ok if stats[n].get('score', 0) >= 2),
                  key=lambda s: (s['peak'], -s['score'], -((s['quit'] or 0) - (s['nb'].get('quit') or 0)), s['level']))
    return stats, hard


# ---------------------------------------------------------------- отчёт

def pct(x):
    return '—' if x is None else f'{100 * x:.0f}%'


def num(x, nd=1):
    return '—' if x is None else f'{x:.{nd}f}'


def fmt_flag(key, v, med):
    if key == 'win_time_s':
        return f'{num(v, 0)} с (соседи {num(med, 0)} с)'
    if key in ('dead_rate', 'hint_rate', 'hearts_out_rate'):
        return f'{num(v, 2)} (соседи {num(med, 2)})'
    return f'{pct(v)} (соседи {pct(med)})'


def daily_line(d):
    L = 'day'
    players, wins = d.us('daily_start', L, 'new') + d.us('daily_start', L, 'replay'), d.us('daily_win', L, 'stars')
    if not players:
        return 'Ежедневный уровень: данных нет.'
    return (f'Ежедневный уровень: начинали {players} игроков, победили {wins} ({pct(ratio(wins, players))}), '
            f'медиана времени до победы {num(span_median(d.by_p4("daily_win", L, "time")), 0)} с.')


def _hard_lines(p, s):
    mech = f', механика {s["mech"]}' if s['mech'] else ''
    if s['solver'] is not None and s['nb'].get('solver') is not None:
        solver_txt = f'решатель {num(s["solver"])} (соседи {num(s["nb"]["solver"])}{mech})'
    else:
        solver_txt = 'сложности по решателю нет'
    p(f'  L{s["level"]:04d}: начали {s["players"]}; {solver_txt}')
    for key, title, v, med in s['flags']:
        p(f'         {title}: {fmt_flag(key, v, med)}')


def render(d, stats, hard, meta, min_players):
    out = []
    p = out.append
    src = meta.get('source', '?')
    p('Уровни по Метрике (tools/metrika_levels.py, PLAN 21.1)')
    p(f'Данные: {meta.get("period", "?")}; источник: {src}; счётчик {meta.get("counter", "?")}; '
      f'уровней с данными: {len(stats)}; в разборе уровни, где начали не меньше {min_players} игроков.')
    if meta.get('note'):
        p(meta['note'])
    first = stats.get(1, {}).get('players') or (stats[min(stats)]['players'] if stats else 0)
    p('')
    p('1. ВОРОНКА — сколько игроков впервые начали уровень (доля от уровня 1) и сколько из них начали следующий')
    p('   ур.  игроков  от 1-го  дальше  побед/попытку  пропуск  тупик/поп.  подск./поп.  до 1-го хода  до победы  3★')
    marks = [n for n in (1, 2, 3, 4, 5, 7, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100, 125, 150, 200, 250, 300, 400, 500)
             if n in stats]
    for n in marks:
        s = stats[n]
        p(f'  {n:4d}  {s["players"]:7d}  {pct(ratio(s["players"], first)):>7}  {pct(s["reached_next"]):>6}  '
          f'{pct(s["win_rate"]):>13}  {pct(s["skip_share"]):>7}  {num(s["dead_rate"], 2):>10}  '
          f'{num(s["hint_rate"], 2):>11}  {num(s["first_move_s"], 0):>10} с  {num(s["win_time_s"], 0):>7} с  {pct(s["stars3"]):>4}')
    p('')
    surprise, peaks = [x for x in hard if not x['peak']], [x for x in hard if x['peak']]
    p('2. ТРУДНЫЕ УРОВНИ — заметно хуже соседей (±7 уровней) по нескольким признакам; сначала самые заметные')
    p('2а. Неожиданно трудные: по решателю не труднее соседей — причину искать не в логике (размер поля, механика,')
    p('    подсказки, интерфейс) или проверить сам уровень:')
    if not surprise:
        p('   Нет.')
    for x in surprise:
        _hard_lines(p, x)
    p('')
    p(f'2б. Пики по замыслу: решатель тоже ставит выше соседей (на {PEAK_GAP:.0f}+). Смотреть, не слишком ли: если')
    p('    много игроков дальше не идут — облегчить или передвинуть пик:')
    if not peaks:
        p('   Нет.')
    for x in peaks:
        _hard_lines(p, x)
    p('')
    p('3. ПО УЧАСТКАМ — средние по уровням участка')
    p('   участок   уровней  дальше  побед/попытку  пропуск  тупик/поп.  подск./поп.  сердца кончились/поп.')
    for lo, hi in SECTIONS:
        part = [stats[n] for n in stats if lo <= n <= hi and stats[n]['players'] >= min_players]
        if not part:
            continue
        av = lambda key: (lambda xs: sum(xs) / len(xs) if xs else None)([x[key] for x in part if x[key] is not None])
        name = f'{lo}–{hi}' if hi < 10 ** 6 else f'{lo}+'
        p(f'  {name:>9}  {len(part):7d}  {pct(av("reached_next")):>6}  {pct(av("win_rate")):>13}  '
          f'{pct(av("skip_share")):>7}  {num(av("dead_rate"), 2):>10}  {num(av("hint_rate"), 2):>11}  '
          f'{num(av("hearts_out_rate"), 2):>21}')
    p('')
    p('4. ' + daily_line(d))
    p('')
    p('Как читать. «Дальше» — доля игроков, впервые начавших уровень, которые начали и следующий (победа или пропуск);')
    p('у последних уровней с данными она занижена: часть игроков ещё в пути. «На попытку» — на каждое начало уровня,')
    p('включая перезапуски. Тупик считается один раз за попытку. Времена — медианы по корзинам Метрики (0-3, 3-5, …, 300+).')
    p('Полная таблица — levels.csv.')
    return '\n'.join(out) + '\n'


CSV_COLS = [('level', 'уровень'), ('solver', 'сложность по решателю'), ('mech', 'механика'), ('players', 'начали (игроков)'),
            ('reached_next', 'дошли до следующего'), ('starts', 'попыток'), ('wins', 'побед'), ('win_rate', 'побед на попытку'),
            ('skip_share', 'пропустили'), ('exits', 'выходов'), ('restarts', 'перезапусков'), ('dead_rate', 'тупиков на попытку'),
            ('hint_rate', 'подсказок на попытку'), ('hints_paid', 'подсказок не бесплатных'), ('heart_lost', 'потерь сердца'),
            ('hearts_out_rate', 'сердца кончились на попытку'), ('revives', 'возрождений'), ('first_move_s', 'до первого хода, с'),
            ('win_time_s', 'до победы, с'), ('win_hints', 'подсказок в победе'), ('stars3', 'доля 3 звёзд'),
            ('score', 'трудность (баллы)'), ('flags', 'чем хуже соседей')]


def write_levels_csv(path, stats):
    with open(path, 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.writer(f, delimiter=';')
        w.writerow([t for _, t in CSV_COLS])
        for n in sorted(stats):
            s, row = stats[n], []
            for key, _ in CSV_COLS:
                v = s.get(key)
                if key == 'flags':
                    v = ', '.join(t for _, t, _, _ in (v or []))
                elif isinstance(v, float):
                    v = f'{v:.3f}'.rstrip('0').rstrip('.').replace('.', ',')
                row.append('' if v is None else v)
            w.writerow(row)


def run_report(recs, meta, out_dir, min_players, solver_path):
    d = Data(recs)
    if not d.levels:
        sys.exit('В данных нет уровней (цели level_* с параметрами L0001…). Проверьте выгрузку.')
    stats, hard = analyse(d, solver_table(solver_path), min_players)
    text = render(d, stats, hard, meta, min_players)
    if out_dir:
        os.makedirs(out_dir, exist_ok=True)
        with open(os.path.join(out_dir, 'levels_report.txt'), 'w', encoding='utf-8') as f:
            f.write(text)
        write_levels_csv(os.path.join(out_dir, 'levels.csv'), stats)
        sur = [str(s['level']) for s in hard if not s['peak']]
        pk = [str(s['level']) for s in hard if s['peak']]
        print(f'{out_dir}/levels_report.txt, {out_dir}/levels.csv; неожиданно трудные: {", ".join(sur) or "нет"}; '
              f'пики по замыслу: {", ".join(pk) or "нет"}')
    else:
        sys.stdout.write(text)
    return stats, hard


# ---------------------------------------------------------------- модель игроков (demo, selftest)

def span(sec):
    lo = 0
    for e in SPAN_EDGES:
        if sec < e:
            return f'{lo}-{e}'
        lo = e
    return f'{lo}+'


def simulate(players=3000, max_level=120, traps=(17, 42, 77), seed=7, solver=None):
    """Записи в формате выгрузки (grain 3 и 4) по простой модели игроков. traps — уровни, которые в модели
    труднее, чем по решателю: на них должны сработать признаки «трудного»."""
    rng = random.Random(seed)
    solver = solver or {}
    g3, g4 = {}, {}

    def emit(goal, level, value, pid):
        items = value.items() if isinstance(value, dict) else [(str(value), None)]
        for p3, p4 in items:
            k3 = (goal, level, p3)
            e, u = g3.setdefault(k3, [0, set()])
            g3[k3][0] = e + 1
            u.add(pid)
            if p4 is not None:
                k4 = (goal, level, p3, str(p4))
                e, u = g4.setdefault(k4, [0, set()])
                g4[k4][0] = e + 1
                u.add(pid)

    def diff(n):
        sd = solver_of(solver, n)[0]
        base = sd if sd is not None else 30.0 * (1 - math.exp(-n / 120.0))
        return base + (16.0 if n in traps else 0.0)

    for pid in range(players):
        skill, patience = rng.gauss(0, 1), rng.uniform(0.6, 1.4)
        n, playing = 1, True
        while playing and n <= max_level:
            if n > 1 and rng.random() < 0.02 + 0.08 * math.exp(-n / 6.0):
                break                                            # надоело — не начал следующий уровень
            L, d, hearts = f'L{n:04d}', diff(n), n >= 11
            for attempt in range(1, 15):
                emit('level_start', L, 'new' if attempt == 1 else 'replay', pid)
                emit('first_move', L, span(rng.lognormvariate(math.log(1.5 + 0.12 * d), 0.5)), pid)
                dead = rng.random() < min(0.9, 0.04 + 0.012 * d)
                if dead:
                    emit('dead_end', L, 1, pid)
                nh = 0
                while nh < 3 and rng.random() < min(0.8, 0.02 + 0.012 * d + (0.15 if dead else 0)):
                    nh += 1
                    emit('hint', L, rng.choice(['free', 'free', 'ad', 'stock']), pid)
                logit = 3.2 + 0.9 * skill - 0.11 * d + 0.5 * nh - (0.6 if dead else 0)
                won = rng.random() < 1 / (1 + math.exp(-logit))
                t = span(rng.lognormvariate(math.log(6 + 1.1 * d), 0.45))
                if won:
                    stars = 3 if not nh and not dead else 2 if nh + dead <= 1 else 1
                    emit('level_win', L, {'stars': stars, 'time': t, 'hint': nh, 'dead': int(dead)}, pid)
                    break
                if hearts:
                    lost = rng.randint(1, 3)
                    for left in range(3 - 1, 3 - lost - 1, -1):
                        emit('heart_lost', L, left, pid)
                    if lost == 3:
                        emit('hearts_out', L, f'{rng.randint(2, 9)}/10', pid)
                        emit('revive', L, rng.choice(['closed', 'rewarded', 'not_shown']), pid)
                r = rng.random()
                quit_p = min(0.6, (0.10 + 0.05 * attempt) / patience)
                if r < quit_p:
                    emit('level_exit', L, {'time': t, 'hint': nh, 'dead': int(dead)}, pid)
                    playing = False
                    break
                if n >= 4 and r < quit_p + 0.05 * attempt:
                    emit('level_skip', L, {'time': t, 'hint': nh, 'dead': int(dead)}, pid)
                    break
                emit('level_restart', L, {'time': t, 'hint': nh, 'dead': int(dead)}, pid)
            n += 1
        if rng.random() < 0.3:                                   # ежедневный уровень
            emit('daily_start', 'day', 'new', pid)
            if rng.random() < 0.7:
                emit('daily_win', 'day', {'stars': 3, 'time': span(rng.uniform(20, 200)), 'hint': 0, 'dead': 0}, pid)
    recs = [(3, g, lv, p3, '', e, len(u)) for (g, lv, p3), (e, u) in g3.items()]
    recs += [(4, g, lv, p3, p4, e, len(u)) for (g, lv, p3, p4), (e, u) in g4.items()]
    return sorted(recs)


def selftest():
    ok = bad = 0

    def check(cond, what):
        nonlocal ok, bad
        if cond:
            ok += 1
        else:
            bad += 1
            print('НЕ ТАК:', what)

    check(span_median({'0-3': 1, '3-5': 1}) == 3.0, 'медиана корзин')
    check(span_median({'300+': 4}) == 300.0 and span_median({}) is None, 'медиана: 300+ и пусто')
    check(span(2.9) == '0-3' and span(300) == '300+' and span(59.9) == '30-60', 'корзины как в analytics.js')
    api = [{'dimensions': [{'name': 'level_win'}, {'name': 'L0005'}, {'name': 'stars'}, {'name': '3'}], 'metrics': [12.0, 10.0]},
           {'dimensions': [{'name': 'level_start'}, {'name': 'L0005'}, {'name': 'new'}, None], 'metrics': [20.0, 20.0]}]
    r = api_to_records(api, 4)
    check(r == [(4, 'level_win', 'L0005', 'stars', '3', 12, 10), (4, 'level_start', 'L0005', 'new', '', 20, 20)], 'ответ API')
    table = solver_table(SOLVER_REPORT)
    check(len(table) == 500 and table.get(490) == (51.0, 'T') and table.get(1) == (0.0, ''), 'отчёт решателя Godot')
    check(solver_of(table, 501) == table[201] and solver_of(table, 800) == table[500] and solver_of(table, 801) == table[201],
          'уровни после 500 — повтор 201–500')
    traps = (17, 42, 77)
    recs = simulate(players=3000, max_level=120, traps=traps, seed=7, solver=table)
    path = os.path.join(os.environ.get('TMPDIR', '/tmp'), 'metrika_levels_selftest.csv')
    write_records(path, recs, {'source': 'модель (selftest)', 'period': '—', 'counter': '—'})
    meta, back = read_records(path)
    check(sorted(back) == recs and meta.get('source') == 'модель (selftest)', 'CSV туда и обратно')
    d = Data(back)
    stats, hard = analyse(d, table, 30)
    surprise = [s['level'] for s in hard if not s['peak']]
    peaks = [s for s in hard if s['peak']]
    check(sorted(surprise[:len(traps)]) == sorted(traps), f'подложенные трудные {traps} — первые в «неожиданных»: {surprise}')
    check(len(surprise) <= len(traps) + 1, f'лишних «неожиданных» мало: {surprise}')
    check(all(s['solver'] >= s['nb']['solver'] + PEAK_GAP for s in peaks) and peaks, 'пики по замыслу — выше соседей по решателю')
    s1, s17 = stats[1], stats[17]
    check(s1['players'] == 3000 and s1['reached_next'] > 0.8, 'воронка: уровень 1')
    check(s17['win_rate'] < stats[16]['win_rate'] and s17['quit'] > stats[16]['quit'], 'ловушка 17 хуже соседа')
    text = render(d, stats, hard, meta, 30)
    check('ТРУДНЫЕ УРОВНИ' in text and 'L0017' in text and 'Ежедневный уровень: начинали' in text, 'текст отчёта')
    os.remove(path)
    print(f'metrika_levels: ok {ok}, bad {bad}')
    return bad == 0


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='cmd', required=True)
    f = sub.add_parser('fetch', help='выгрузить данные из API Метрики в CSV')
    f.add_argument('--token', default=os.environ.get('METRIKA_TOKEN', ''), help='OAuth-токен (или METRIKA_TOKEN)')
    f.add_argument('--counter', default=str(COUNTER_ID))
    f.add_argument('--days', type=int, default=14, help='за сколько последних дней (по умолчанию 14)')
    f.add_argument('--from', dest='date1', help='начало периода ГГГГ-ММ-ДД (вместо --days)')
    f.add_argument('--to', dest='date2', help='конец периода ГГГГ-ММ-ДД')
    f.add_argument('--source', choices=['events', 'visits'], default='events')
    f.add_argument('-o', '--out', default='-', help='файл CSV (по умолчанию — в консоль)')
    r = sub.add_parser('report', help='отчёт по CSV из fetch')
    r.add_argument('csv')
    for p in (r, sub.add_parser('demo', help='отчёт на модели игроков')):
        p.add_argument('-o', '--out', default='', help='папка для levels_report.txt и levels.csv')
        p.add_argument('--min-players', type=int, default=30)
        p.add_argument('--solver', default=SOLVER_REPORT, help='отчёт решателя (docs/godot/levels_report.txt)')
    sub.add_parser('selftest', help='проверка скрипта')
    a = ap.parse_args()
    if a.cmd == 'fetch':
        if not a.token:
            sys.exit('Нужен OAuth-токен: --token или переменная METRIKA_TOKEN.')
        date1 = a.date1 or f'{max(1, a.days) - 1}daysAgo'
        date2 = a.date2 or 'today'
        src, recs = fetch(a.token, a.counter, date1, date2, a.source)
        when = datetime.datetime.now().strftime('%Y-%m-%d %H:%M')
        write_records(a.out, recs, {'source': 'параметры цели (ym:ep)' if src == 'events' else 'параметры визитов (ym:s)',
                                    'period': f'{date1} — {date2} (выгружено {when})', 'counter': a.counter})
        if a.out not in ('', '-'):
            print(f'{a.out}: строк {len(recs)}', file=sys.stderr)
    elif a.cmd == 'report':
        meta, recs = read_records(a.csv)
        run_report(recs, meta, a.out, a.min_players, a.solver)
    elif a.cmd == 'demo':
        recs = simulate(solver=solver_table(a.solver))
        meta = {'source': 'МОДЕЛЬ игроков, не настоящие данные', 'period': '—', 'counter': '—',
                'note': 'Пример: 3000 игроков, уровни 1–120; уровни 17, 42 и 77 в модели нарочно труднее, чем по решателю.'}
        run_report(recs, meta, a.out, a.min_players, a.solver)
    else:
        sys.exit(0 if selftest() else 1)


if __name__ == '__main__':
    main()
