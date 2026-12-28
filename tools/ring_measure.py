#!/usr/bin/env python3
# Сессия 57: замер рамки «КУПЛЕНО» на снимке (tools/ui_shot.mjs --mode owned). Пилюля x,y,w,h (px CSS, доли — из
# вывода ui_shot), рамка bw единиц игры при масштабе k. По нормалям к средней линии рамки (через 1 px по периметру)
# считается видимая толщина — сумма «зелёности» поперёк (0 — фон, 1 — цвет рамки), и где внешний край (по площади
# снаружи от средней линии). Так же меряет tests/stylebox_aa.test.mjs на своей растеризации.
# Ровная рамка: толщина одна и та же (разброс мал), край — на месте (отклонение мало).
#   python3 tools/ring_measure.py снимок.png x y w h k [bw=4]
import sys, math
import numpy as np
from PIL import Image
a = sys.argv[1:]
img = np.asarray(Image.open(a[0]).convert('RGB')).astype(float)
x, y, w, h, k = map(float, a[1:6]); bw = float(a[6]) if len(a) > 6 else 4.0
LINE = np.array([47, 207, 120.]); IN = np.array([221, 248, 232.]); OUT = np.array([243, 239, 255.])
def px(xx, yy):  # билинейно, центры пикселей — на +0,5
  xx -= 0.5; yy -= 0.5
  x0, y0 = int(math.floor(xx)), int(math.floor(yy)); fx, fy = xx - x0, yy - y0
  p = img[y0:y0 + 2, x0:x0 + 2]
  return (p[0, 0] * (1 - fx) + p[0, 1] * fx) * (1 - fy) + (p[1, 0] * (1 - fx) + p[1, 1] * fx) * fy
def cov(c, bg):  # доля цвета рамки по зелёному-красному (рамка ярко-зелёная, фоны бледные)
  d = (bg - LINE); return float(np.clip(np.dot(bg - c, d) / np.dot(d, d), 0, 1))
R = h / 2.0; t = bw * k; rc = R - t / 2  # радиус средней линии рамки
cx0, cx1, cy = x + R, x + w - R, y + h / 2
pts = []
L = cx1 - cx0; per = 2 * L + 2 * math.pi * rc; n = int(per)
for i in range(n):
  s = i * per / n
  if s < L: pts.append((cx0 + s, cy - rc, 0, -1))
  elif s < L + math.pi * rc:
    a_ = -math.pi / 2 + (s - L) / rc; pts.append((cx1 + rc * math.cos(a_), cy + rc * math.sin(a_), math.cos(a_), math.sin(a_)))
  elif s < 2 * L + math.pi * rc: s2 = s - L - math.pi * rc; pts.append((cx1 - s2, cy + rc, 0, 1))
  else:
    a_ = math.pi / 2 + (s - 2 * L - math.pi * rc) / rc; pts.append((cx0 + rc * math.cos(a_), cy + rc * math.sin(a_), math.cos(a_), math.sin(a_)))
st = 0.1; span = t / 2 + 3
th, edge = [], []
for (px0, py0, nx, ny) in pts:
  acc = 0.0; out = 0.0  # край — по площади: рамки снаружи от средней линии ровно t/2, если край на месте
  for j in range(int(-span / st), int(span / st) + 1):
    d = j * st; c = cov(px(px0 + nx * d, py0 + ny * d), OUT if d > 0 else IN); acc += c * st
    if d > 0: out += c * st
  th.append(acc); edge.append(out - t / 2)
th, edge = np.array(th), np.array(edge)
cap = np.array([abs(p[2]) > 1e-9 or False for p in pts])
print(f'толщина: задана {t:.2f} px; видно {th.mean():.2f} (мин {th.min():.2f}, макс {th.max():.2f}, разброс σ {th.std():.3f}); '
      f'на скруглениях σ {th[cap].std():.3f}; внешний край от нормы: σ {edge.std():.3f}, макс |{np.abs(edge - edge.mean()).max():.2f}| px; точек {len(pts)}')
