#!/bin/bash
# Окружение для работы над портом одной командой (после пересоздания песочницы /tmp пуст). ~1 мин.
#   bash /files/pod/phaser_port/tools/setup_env.sh [--no-chrome]
# Делает:
#   /tmp/vendor/node_modules/{phaser,eventemitter3}  — из Pod vendor/*.tgz (интернета в песочнице нет);
#   /tmp/src/shikaku_blocks-main                     — Godot-оригинал (нужен build_assets.py, promo_video.py, сверкам);
#   /tmp/chrome/chromium + swiftshader               — headless Chromium из vendor/chrome-aws-lambda (снимки, видео);
#   /tmp/w                                           — копия кода из Pod для тестов и сборки (tools/sync_to_tmp.sh).
# ПРАВИЛО: код правится В POD (/files/pod/phaser_port), /tmp/w — только чтобы запускать. См. HANDOFF.txt.
set -e
POD=/files/pod
if [ ! -d /tmp/vendor/node_modules/phaser ]; then
  mkdir -p /tmp/vendor/node_modules && cd /tmp/vendor
  tar xzf $POD/vendor/eventemitter3-5.0.1.tgz && mv package node_modules/eventemitter3
  tar xzf $POD/vendor/phaser-4.2.1.tgz && mv package node_modules/phaser
fi
echo "vendor: ok"
if [ ! -d /tmp/src/shikaku_blocks-main ]; then mkdir -p /tmp/src && cd /tmp/src && unzip -q -o $POD/source/shikaku_blocks-main.zip; fi
echo "godot src: ok"
if [ "$1" != "--no-chrome" ] && [ ! -x /tmp/chrome/chromium ]; then
  mkdir -p /tmp/chrome && cd /tmp/chrome && tar xzf $POD/vendor/chrome-aws-lambda-10.1.0.tgz package/bin
  node -e 'const fs=require("fs"),z=require("zlib");for(const[s,d]of[["chromium.br","chromium"],["swiftshader.tar.br","swiftshader.tar"]])fs.writeFileSync(d,z.brotliDecompressSync(fs.readFileSync("package/bin/"+s)))'
  chmod +x chromium && mkdir -p swiftshader && tar xf swiftshader.tar -C swiftshader
fi
[ "$1" != "--no-chrome" ] && echo "chromium: $(/tmp/chrome/chromium --version 2>/dev/null | tail -1)"
bash $POD/phaser_port/tools/sync_to_tmp.sh
echo "готово. Тесты: cd /tmp/w && for f in tests/*.test.mjs; do node \$f | tail -1; done"
