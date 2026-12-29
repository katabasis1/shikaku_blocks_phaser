#!/usr/bin/env python3
"""Иконки порта (нет в Godot-оригинале) -> art/icons/*.png; build_assets.py кладёт их в атлас icons вместе с иконками
Godot (assets/icons). Сессия 43.

  no_ads  256 — «Без рекламы»: розово-красный леденцовый знак запрета, внутри фиолетовые буквы AD, черта поверх.
  shop    256 — кнопка магазина в шапке уровня (сессия 48): белая леденцовая кнопка, фиолетовая тележка с двумя
                прорезями и двумя колёсами (как pause/home). Исходник — art/icons/raw/shop.png: нейросеть на белом фоне
                (вложение — лист pause/restart/home/settings/no_ads/hint из атласа), фон вырезан по тёмному контуру
                кнопки (всё снаружи залитого контура — прозрачное, кайма 3 px — альфа по яркости, цвет контура).
  album   256 — кнопка альбома наград в меню (сессия 62, 22.3): белая леденцовая кнопка, фиолетовая медаль со звездой
                на ленте-«галочке» (кубок занят лидерами). Исходник — art/icons/raw/album.png: нейросеть на белом фоне
                (вложение — лист trophy/settings/home/medal_gold/shop/crown, оригинал — Pod art_source/album_icon_raw.png),
                фон вырезан по тёмному контуру, как у shop; круг выровнен растяжкой по ширине на 2,8 %.
  flame   128 — огонь достижений «серия дней» в альбоме (сессия 62): оранжевое леденцовое пламя с жёлтой серединой и
                тёмным контуром, как star/heart. Исходник — art/icons/raw/flame.png: нейросеть сразу с прозрачным фоном
                (вложение — лист album/badge/trophy/star/hint/crown/lock/node_*/medal_*/home/heart из атласа); обработка
                та же, что у круглых (clean, самая длинная сторона — BTN_K стороны).
  globe   128 — глобус таблетки выбора языка (LanguagePicker): плоская сетка цветом INK — кольцо, средний меридиан,
                меридиан-эллипс, экватор и две параллели-дуги (выпуклые к экватору). Одна толщина линий, круглые концы,
                концы внутренних линий — на осевой кольца (не вылезают за него). Векторный исходник — art/icons/globe.svg
                (пишется здесь же из той же геометрии; в атлас идёт PNG).
  chevron  64 — стрелка «вниз» таблетки выбора языка: уголок с круглыми концами цветом INK (#6A42E4).

no_ads нарисован нейросетью в стиле иконок игры (стиль и палитра — блок STYLE из docs/icons/PROMPTS.md Godot-исходника,
вложение — лист settings/music_off/home/slash/heart/trophy из атласа); исходник — art/icons/raw/no_ads.png (прозрачный
фон, 1024×1024). Обработка — как tools/cut_icons.py Godot: альфа < 8 -> 0, только самая крупная деталь, альфа ≥ 240 ->
255, цвет прозрачных пикселей = цвет ближайшего непрозрачного (нет тёмной каймы с mipmap), круг — диаметром BTN_K
стороны по центру. globe и chevron рисуются кодом: цвет INK во всех пикселях (и в прозрачных — mipmap без каймы), альфа —
доля покрытия пикселя (globe — 32×32 отсчёта на пиксель по точному расстоянию до осевых линий, chevron — 8× сглаживание).

    python3 tools/make_port_icons.py                 # -> art/icons/*.png, art/icons/globe.svg
    python3 tools/build_assets.py SRC atlas           # атлас public/assets/icons.* (+ gen_res_index при сборке)
"""
import math
import os

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'art', 'icons', 'raw')
OUT = os.path.join(ROOT, 'art', 'icons')

BTN_K = 240 / 256          # диаметр круга / сторона PNG (как BTN_D / N у кнопок Godot: 8 px поля на 256)
ROUND = {'no_ads': 256, 'shop': 256, 'album': 256}
FREE = {'flame': 128}       # не круглые: самая длинная сторона детали — BTN_K стороны PNG (сессия 62)
INK = (0x6A, 0x42, 0xE4)   # чернила светлой таблетки (PillButton.TONES[LIGHT])

# Глобус-сетка (сессия 43, по образцу пользователя). Доли — от стороны картинки / от радиуса осевой кольца Rc.
GLOBE = dict(
    n=128,          # сторона PNG
    margin=3,       # поле от края картинки до внешнего края кольца, px
    stroke=0.08,    # толщина всех линий / сторона (при 36 px на экране ~2.9 px — как ножка буквы Nunito Black 30)
    ellipse=0.52,   # полуширина меридиана-эллипса / Rc (по высоте эллипс — от полюса до полюса)
    parallel=0.46,  # отступ параллели от экватора посередине / Rc
    bend=1.7,       # радиус дуги-параллели / Rc (больше — прямее)
)


def clean(rgba):
    """RGBA (numpy) -> очищенная RGBA и маска основной детали (как clean() в cut_icons.py)."""
    rgb = rgba[..., :3].copy()
    a = rgba[..., 3].astype(np.int32)
    a[a < 8] = 0
    lab, n = nd.label(a >= 128)
    if n == 0:
        raise SystemExit('пустая картинка')
    sizes = nd.sum(np.ones_like(a), lab, range(1, n + 1))
    main = nd.binary_fill_holes(lab == (1 + int(np.argmax(sizes))))
    a[~nd.binary_dilation(main, iterations=3)] = 0
    a[a >= 240] = 255
    _, (iy, ix) = nd.distance_transform_edt(a < 128, return_indices=True)
    rgb = np.where((a == 0)[..., None], rgb[iy, ix], rgb)
    return np.dstack([rgb, a.astype(np.uint8)]), main


def round_icon(name, n):
    src = np.asarray(Image.open(os.path.join(RAW, name + '.png')).convert('RGBA'))
    rgba, main = clean(src)
    ys, xs = np.where(main)
    x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    d = max(x1 - x0, y1 - y0)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    img = Image.fromarray(rgba, 'RGBA')
    pad = 256
    big = Image.new('RGBA', (img.width + 2 * pad, img.height + 2 * pad), (0, 0, 0, 0))
    big.paste(img, (pad, pad))
    s = d / (n * BTN_K)                  # пикселей исходника на пиксель PNG
    box = (cx - n / 2 * s + pad, cy - n / 2 * s + pad, cx + n / 2 * s + pad, cy + n / 2 * s + pad)
    out = big.resize((n, n), Image.LANCZOS, box=box)
    a = np.asarray(out)[..., 3]
    edge = a[0].any() or a[-1].any() or a[:, 0].any() or a[:, -1].any()
    print('%-8s %d×%d: исходник %d×%d (круглость %.3f), край %s' % (
        name, n, n, x1 - x0, y1 - y0, min(x1 - x0, y1 - y0) / d, 'КАСАЕТСЯ' if edge else 'чистый'))
    return out


# ---------------------------------------------------------------------------------------------- глобус-сетка
def globe_geometry(g=GLOBE):
    """Осевые линии глобуса в px картинки, начало — центр, y вниз. -> (толщина, [примитивы])."""
    n = g['n']
    s = g['stroke'] * n
    rc = n / 2 - g['margin'] - s / 2                 # радиус осевой кольца
    a = g['ellipse'] * rc
    p, rho = g['parallel'] * rc, g['bend'] * rc
    k = p + rho                                      # центр дуги верхней параллели — (0, -k), нижней — (0, k)
    y = (rho * rho - rc * rc - k * k) / (2 * k)      # концы верхней параллели на осевой кольца (y < 0)
    x = math.sqrt(rc * rc - y * y)
    return s, [
        ('circle', rc),
        ('line', (0.0, -rc), (0.0, rc)),             # средний меридиан
        ('line', (-rc, 0.0), (rc, 0.0)),             # экватор
        ('ellipse', a, rc),                          # меридиан-эллипс
        ('arc', (-x, y), (x, y), rho, -k),           # параллели: (начало, конец, радиус, y центра дуги)
        ('arc', (-x, -y), (x, -y), rho, k),
    ]


def _points(prim, step):
    """Точки осевой линии примитива с шагом ≤ step."""
    kind = prim[0]
    if kind in ('circle', 'ellipse'):
        a, b = (prim[1], prim[1]) if kind == 'circle' else (prim[1], prim[2])
        t = np.linspace(0, 2 * math.pi, int(2 * math.pi * max(a, b) / step) + 2)
        return np.c_[a * np.cos(t), b * np.sin(t)]
    if kind == 'line':
        p0, p1 = np.array(prim[1]), np.array(prim[2])
        t = np.linspace(0, 1, int(np.hypot(*(p1 - p0)) / step) + 2)[:, None]
        return p0 * (1 - t) + p1 * t
    (x0, y0), (x1, y1), r, cy = prim[1:]
    a0, a1 = math.atan2(y0 - cy, x0), math.atan2(y1 - cy, x1)
    if cy > 0 and a1 < a0:                           # нижняя параллель: дуга через верх окружности
        a1 += 2 * math.pi
    t = np.linspace(a0, a1, int(abs(a1 - a0) * r / step) + 2)
    return np.c_[r * np.cos(t), cy + r * np.sin(t)]


def globe_png(g=GLOBE, ss=32):
    """Растр: точное расстояние до осевых линий на сетке n·ss, порог — полтолщины (круглые концы сами собой), покрытие
    — среднее ss×ss отсчётов на пиксель."""
    s, prims = globe_geometry(g)
    n = g['n']
    N = n * ss
    axis = np.zeros((N, N), bool)
    for pr in prims:
        pts = _points(pr, 0.25 / ss) * ss + N / 2
        ix = np.clip(np.floor(pts[:, 0]).astype(int), 0, N - 1)
        iy = np.clip(np.floor(pts[:, 1]).astype(int), 0, N - 1)
        axis[iy, ix] = True
    ink = nd.distance_transform_edt(~axis) <= s * ss / 2
    cov = ink.reshape(n, ss, n, ss).mean(axis=(1, 3))
    out = Image.new('RGB', (n, n), INK)
    out.putalpha(Image.fromarray(np.round(cov * 255).astype(np.uint8), 'L'))
    a = np.asarray(out)[..., 3]
    edge = a[0].any() or a[-1].any() or a[:, 0].any() or a[:, -1].any()
    print('globe    %d×%d: линии %.1f px, край %s' % (n, n, s, 'КАСАЕТСЯ' if edge else 'чистый'))
    return out


def globe_svg(g=GLOBE):
    """Та же геометрия вектором (viewBox = пиксели PNG)."""
    s, prims = globe_geometry(g)
    n = g['n']
    c = n / 2
    f = lambda v: ('%.3f' % v).rstrip('0').rstrip('.')
    body = []
    for pr in prims:
        kind = pr[0]
        if kind == 'circle':
            body.append('<circle cx="%s" cy="%s" r="%s"/>' % (f(c), f(c), f(pr[1])))
        elif kind == 'ellipse':
            body.append('<ellipse cx="%s" cy="%s" rx="%s" ry="%s"/>' % (f(c), f(c), f(pr[1]), f(pr[2])))
        elif kind == 'line':
            (x0, y0), (x1, y1) = pr[1], pr[2]
            body.append('<line x1="%s" y1="%s" x2="%s" y2="%s"/>' % (f(c + x0), f(c + y0), f(c + x1), f(c + y1)))
        else:
            (x0, y0), (x1, y1), r, cy = pr[1:]
            sweep = 1 if cy > 0 else 0               # слева направо: верхняя — через низ дуги, нижняя — через верх
            body.append('<path d="M%s %sA%s %s 0 0 %d %s %s"/>' % (
                f(c + x0), f(c + y0), f(r), f(r), sweep, f(c + x1), f(c + y1)))
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d">\n'
            '<!-- Глобус выбора языка. Генерируется tools/make_port_icons.py (GLOBE) — правка здесь затрётся. -->\n'
            '<g fill="none" stroke="#%02X%02X%02X" stroke-width="%s" stroke-linecap="round" stroke-linejoin="round">\n  %s\n'
            '</g>\n</svg>\n') % (n, n, n, n, *INK, f(s), '\n  '.join(body))


def chevron(n=64, ss=8):
    """Стрелка «вниз»: два плеча с круглыми концами и круглым сгибом; цвет INK во всех пикселях (и в прозрачных —
    mipmap без каймы), альфа — покрытие при сглаживании ss×."""
    N = n * ss
    m = Image.new('L', (N, N), 0)
    dr = ImageDraw.Draw(m)
    w = 0.19 * N                         # толщина плеча
    half = 0.30 * N                      # полуширина по осям концов плеч
    drop = 0.27 * N                      # высота уголка по осям
    cx, top = N / 2, N / 2 - drop / 2
    pts = [(cx - half, top), (cx, top + drop), (cx + half, top)]
    dr.line(pts, fill=255, width=int(round(w)), joint='curve')
    r = w / 2
    for x, y in pts:
        dr.ellipse((x - r, y - r, x + r, y + r), fill=255)
    out = Image.new('RGB', (n, n), INK)
    out.putalpha(m.resize((n, n), Image.LANCZOS))
    return out


def write_text(path, text):
    """Без смены objectId в Pod: существующий файл переписывается на месте."""
    with open(path, 'w', encoding='utf-8') as fh:
        fh.write(text)


def main():
    os.makedirs(OUT, exist_ok=True)
    for name, n in {**ROUND, **FREE}.items():
        round_icon(name, n).save(os.path.join(OUT, name + '.png'), optimize=True)
    globe_png().save(os.path.join(OUT, 'globe.png'), optimize=True)
    write_text(os.path.join(OUT, 'globe.svg'), globe_svg())
    chevron().save(os.path.join(OUT, 'chevron.png'), optimize=True)
    print('chevron  64×64')
    for f in sorted(os.listdir(OUT)):
        p = os.path.join(OUT, f)
        if os.path.isfile(p):
            print('%8d  art/icons/%s' % (os.path.getsize(p), f))


if __name__ == '__main__':
    main()
