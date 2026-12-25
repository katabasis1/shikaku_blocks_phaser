#!/usr/bin/env python3
"""Конвертер ассетов Godot -> веб (минимальный вес).
Вход:  распакованный исходник Godot (по умолчанию /tmp/src/shikaku_blocks-main).
Выход: phaser_port/public/assets/ (этот каталог целиком копируется в билд).
 - icons.webp + icons.png (запасной) + icons.json — один атлас всех assets/icons/*.png (полка, без поворотов);
 - sfx.mp3 + sfx.json — все звуки одной дорожкой (моно), между звуками тишина GAP; json: {имя: [start, dur]};
 - music.webm (Opus) + music.mp3 (запасной) — фоновая музыка;
 - fonts/*.woff — субсеты Nunito (кириллица+латиница+турецкие+знаки).
Запуск: python3 tools/build_assets.py [SRC]
"""
import json, os, subprocess, sys, glob, shutil
from PIL import Image

SRC = sys.argv[1] if len(sys.argv) > 1 else '/tmp/src/shikaku_blocks-main'
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'public', 'assets')
os.makedirs(OUT, exist_ok=True)
os.makedirs(os.path.join(OUT, 'fonts'), exist_ok=True)

def run(cmd):
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)

# ---------- 1. Атлас иконок ----------
def build_atlas():
    files = sorted(glob.glob(os.path.join(SRC, 'assets/icons/*.png')))
    ims = [(os.path.splitext(os.path.basename(f))[0], Image.open(f).convert('RGBA')) for f in files]
    ims.sort(key=lambda t: (-t[1].height, -t[1].width, t[0]))
    W = 2048; PAD = 2
    x = y = 0; row_h = 0; frames = {}
    for name, im in ims:
        w, h = im.size
        if x + w + PAD > W:
            x = 0; y += row_h + PAD; row_h = 0
        frames[name] = (x, y, w, h)
        x += w + PAD; row_h = max(row_h, h)
    H = y + row_h
    H2 = 1
    while H2 < H: H2 *= 2
    atlas = Image.new('RGBA', (W, H2), (0, 0, 0, 0))
    for name, im in ims:
        fx, fy, w, h = frames[name]
        atlas.paste(im, (fx, fy))
    atlas = atlas.crop((0, 0, W, H))
    atlas.save(os.path.join(OUT, 'icons.webp'), 'WEBP', quality=80, method=6, alpha_quality=80)
    # запасной PNG (браузер без WebP): палитра 256 цветов
    atlas.quantize(256, method=Image.Quantize.FASTOCTREE).save(os.path.join(OUT, 'icons.png'), 'PNG', optimize=True)
    # формат Phaser JSON Hash
    data = {'frames': {n: {'frame': {'x': f[0], 'y': f[1], 'w': f[2], 'h': f[3]}, 'rotated': False, 'trimmed': False,
                           'spriteSourceSize': {'x': 0, 'y': 0, 'w': f[2], 'h': f[3]}, 'sourceSize': {'w': f[2], 'h': f[3]}}
                       for n, f in frames.items()},
            'meta': {'image': 'icons.webp', 'size': {'w': W, 'h': H}, 'scale': '1'}}
    with open(os.path.join(OUT, 'icons.json'), 'w') as fh:
        json.dump(data, fh, separators=(',', ':'))
    print('atlas', W, H, len(frames))

# ---------- 2. Звуки одной дорожкой ----------
SFX_ORDER = ['pick', 'place', 'note', 'rotate', 'miss', 'error', 'line', 'win', 'jingle', 'star', 'click', 'undo',
             'hint', 'puff', 'heartbeat']
GAP = 0.25  # с тишины между звуками (запас под задержку mp3-кодера)

def build_sfx():
    import wave, struct
    tmp = '/tmp/sfx_concat.wav'
    rate = 44100
    frames = b''; table = {}
    pos = int(GAP * rate)
    frames += b'\x00\x00' * pos
    for name in SFX_ORDER:
        with wave.open(os.path.join(SRC, 'assets/sfx/%s.wav' % name)) as w:
            assert w.getframerate() == rate and w.getnchannels() == 1 and w.getsampwidth() == 2
            n = w.getnframes(); data = w.readframes(n)
        table[name] = [round(pos / rate, 5), round(n / rate, 5)]
        frames += data; pos += n
        g = int(GAP * rate); frames += b'\x00\x00' * g; pos += g
    with wave.open(tmp, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(frames)
    run(['ffmpeg', '-y', '-i', tmp, '-ac', '1', '-ar', '44100', '-codec:a', 'libmp3lame', '-b:a', '64k',
         os.path.join(OUT, 'sfx.mp3')])
    with open(os.path.join(OUT, 'sfx.json'), 'w') as fh:
        json.dump(table, fh, separators=(',', ':'))
    print('sfx', len(table), 'sounds', round(pos / rate, 2), 's')

# ---------- 3. Музыка ----------
def build_music():
    src = os.path.join(SRC, 'assets/music/bgm_main.ogg')
    run(['ffmpeg', '-y', '-i', src, '-c:a', 'libopus', '-b:a', '40k', '-vbr', 'constrained', os.path.join(OUT, 'music.webm')])
    run(['ffmpeg', '-y', '-i', src, '-codec:a', 'libmp3lame', '-b:a', '64k', os.path.join(OUT, 'music.mp3')])
    print('music ok')

# ---------- 4. Шрифты ----------
def build_fonts():
    from fontTools import subset
    text = ''.join(chr(c) for c in range(0x20, 0x7F))
    text += ''.join(chr(c) for c in range(0x410, 0x450)) + 'Ёё'
    text += 'ÇçĞğİıÖöŞşÜüÂâÎîÛû'
    text += '«»—–…№×·•’‘“”„−✓✕★☆♥←→↑↓° ' + '\u00a0\u202f\u2009'
    for name in ['nunito_black', 'nunito_extrabold']:
        src = os.path.join(SRC, 'assets/fonts/%s.ttf' % name)
        opts = subset.Options(); opts.flavor = 'woff'; opts.layout_features = ['kern', 'liga', 'tnum', 'lnum']
        opts.name_IDs = []; opts.notdef_outline = True; opts.hinting = False
        font = subset.load_font(src, opts)
        sub = subset.Subsetter(opts); sub.populate(text=text); sub.subset(font)
        subset.save_font(font, os.path.join(OUT, 'fonts', name + '.woff'), opts)
    print('fonts ok')

if __name__ == '__main__':
    what = sys.argv[2:] or ['atlas', 'sfx', 'music', 'fonts']
    if 'atlas' in what: build_atlas()
    if 'sfx' in what: build_sfx()
    if 'music' in what: build_music()
    if 'fonts' in what: build_fonts()
    for f in sorted(glob.glob(os.path.join(OUT, '**', '*'), recursive=True)):
        if os.path.isfile(f): print('%8d  %s' % (os.path.getsize(f), os.path.relpath(f, OUT)))
