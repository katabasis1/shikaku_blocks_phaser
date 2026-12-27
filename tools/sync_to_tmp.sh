#!/bin/bash
# Pod -> /tmp/w: свежая копия кода для запуска тестов/сборки (источник правды — Pod; в /tmp/w НЕ править).
# Каталоги dist*, promo (картинки/видео) не копируются. node_modules -> /tmp/vendor/node_modules (tools/setup_env.sh).
set -e
mkdir -p /tmp/w && cd /files/pod/phaser_port
for d in src tests tools public; do rm -rf /tmp/w/$d; mkdir -p /tmp/w/$d; cp -rL $d/. /tmp/w/$d/; done
cp -L *.txt .gitignore /tmp/w/ 2>/dev/null || true
mkdir -p /tmp/w/promo && cp -L promo/*.txt /tmp/w/promo/ 2>/dev/null || true
ln -sfn /tmp/vendor/node_modules /tmp/w/node_modules
echo "sync: /tmp/w обновлена из Pod"
