# Иконки товаров для консоли Яндекс Игр (окно оплаты): 256x256 PNG. Сессия 42.
# Источник — иконки игры (Godot assets/icons: hint, heart, sparkle; иконки порта art/icons: no_ads — знак запрета с AD,
# сессия 43, тот же, что в окне магазина) и шрифт Nunito Black.
# Запуск: python3 tools/make_shop_icons.py ПАПКА_GODOT_ASSETS ПАПКА_ВЫХОДА   (выход — promo/shop_icons)
import sys, math, os
from PIL import Image, ImageDraw, ImageFilter, ImageFont
A, OUT = sys.argv[1], sys.argv[2]
PORT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'art', 'icons')
S, K = 256, 4            # итоговый размер и множитель отрисовки фигур (сглаживание)
B = S * K

def icon(name):
    p = f'{PORT}/{name}.png'
    return Image.open(p if os.path.exists(p) else f'{A}/icons/{name}.png').convert('RGBA')

def background():
    im = Image.new('RGBA', (B, B))
    px = im.load(); c0, c1 = (156, 108, 255), (70, 38, 170)
    # радиальный градиент считаем на 256 и растягиваем — быстро и гладко
    g = Image.new('RGBA', (S, S)); gp = g.load()
    for y in range(S):
        for x in range(S):
            t = min(1.0, math.hypot(x - S / 2, y - S * 0.46) / (S * 0.72))
            gp[x, y] = tuple(int(c0[i] + (c1[i] - c0[i]) * t) for i in range(3)) + (255,)
    im = g.resize((B, B), Image.BICUBIC)
    rays = Image.new('RGBA', (B, B), (0, 0, 0, 0)); d = ImageDraw.Draw(rays)
    cx, cy, R = B / 2, B * 0.46, B * 1.2
    for i in range(16):
        a0 = i * 2 * math.pi / 16; a1 = a0 + math.pi / 16
        d.polygon([(cx, cy), (cx + R * math.cos(a0), cy + R * math.sin(a0)), (cx + R * math.cos(a1), cy + R * math.sin(a1))],
                  fill=(255, 255, 255, 22))
    im.alpha_composite(rays)
    glow = Image.new('RGBA', (B, B), (0, 0, 0, 0)); ImageDraw.Draw(glow).ellipse(
        [cx - B * 0.34, cy - B * 0.34, cx + B * 0.34, cy + B * 0.34], fill=(255, 240, 255, 90))
    im.alpha_composite(glow.filter(ImageFilter.GaussianBlur(B * 0.08)))
    im = im.resize((S, S), Image.LANCZOS)
    sp = icon('sparkle')
    for x, y, s, a in [(30, 34, 34, 230), (222, 58, 24, 200), (40, 214, 20, 170)]:
        t = sp.resize((s, s), Image.LANCZOS); al = t.getchannel('A').point(lambda v: v * a // 255); t.putalpha(al)
        im.alpha_composite(t, (x - s // 2, y - s // 2))
    return im

def put(im, pic, size, cx, cy):
    p = pic.resize((size, size), Image.LANCZOS)
    sh = Image.new('RGBA', im.size, (0, 0, 0, 0))
    a = p.getchannel('A').point(lambda v: v * 110 // 255)
    blk = Image.new('RGBA', p.size, (30, 10, 70, 255)); blk.putalpha(a)
    sh.alpha_composite(blk, (cx - size // 2, cy - size // 2 + 7))
    im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(6)))
    im.alpha_composite(p, (cx - size // 2, cy - size // 2))

FONT = ImageFont.truetype(f'{A}/fonts/nunito_black.ttf', 92 * K // 2 * 2 // 2)
def badge(im, text):
    L = Image.new('RGBA', (B, B), (0, 0, 0, 0)); d = ImageDraw.Draw(L)
    bb = d.textbbox((0, 0), text, font=FONT)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    h = int(th + 40 * K); w = max(h, int(tw + 44 * K))
    x1, y1 = B - 8 * K, B - 8 * K; x0, y0 = x1 - w, y1 - h; r = h // 2
    d.rounded_rectangle([x0, y0, x1, y1], r, fill=(43, 22, 96, 255))                      # тёмный контур, как у иконок
    o = 7 * K; d.rounded_rectangle([x0 + o, y0 + o, x1 - o, y1 - o], r - o, fill=(255, 255, 255, 255))
    o2 = 13 * K; d.rounded_rectangle([x0 + o2, y0 + o2, x1 - o2, y1 - o2], r - o2, fill=(255, 70, 120, 255))
    hl = 20 * K; d.rounded_rectangle([x0 + hl, y0 + o2 + 4 * K, x1 - hl, y0 + o2 + (h - 2 * o2) * 0.42], (h - 2 * o2) // 4,
                                     fill=(255, 140, 175, 255))                             # блик сверху
    tx = x0 + (w - tw) / 2 - bb[0]; ty = y0 + (h - th) / 2 - bb[1]
    d.text((tx, ty), text, font=FONT, fill=(255, 255, 255, 255), stroke_width=5 * K, stroke_fill=(120, 20, 60, 255))
    im.alpha_composite(L.resize((S, S), Image.LANCZOS))

def make(name, parts, text, size=None):
    im = background()
    for p in parts:   # без бейджа — по центру (знак запрета крупнее: он круглый, с полем 8/256 в своей картинке)
        sz = size or (176 if not text else 168)
        put(im, icon(p), sz, 128 if not text else 116, 124 if not text else 112)
    if text: badge(im, text)
    im.convert('RGB').save(f'{OUT}/{name}.png', optimize=True)

make('no_ads', ['no_ads'], '', 204)
make('hints_10', ['hint'], '+10')
make('hearts_5', ['heart'], '+5')
