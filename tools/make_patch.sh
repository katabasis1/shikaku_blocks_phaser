#!/bin/bash
# Патч «Pod -> GitHub» (сессия 31): разница между снимком GitHub (source/shikaku_blocks_phaser-main_*.zip) и
# рабочей копией порта. Учитывает .gitignore репозитория (/promo не коммитится). Проверяет, что патч ложится на снимок.
# Запуск: bash tools/make_patch.sh [порт=/files/pod/phaser_port] [выход=/files/pod/patches/de_it_vs_github_main_2026-12-27.patch]
# Применение у разработчика: в клоне katabasis1/shikaku_blocks_phaser (main) — git apply <патч>.
# Сессия 43: promo/shop_icons (иконки и названия товаров для консоли) идёт в патч, хотя /promo в .gitignore (git add -f),
# — иначе в новом Pod её нет (так было в сессии 43).
set -e
WORK=${1:-/files/pod/phaser_port}
OUT=${2:?укажите выходной файл: /files/pod/patches/<что>_vs_github_main_<дата>.patch}
ZIP=$(printf "%s\n" /files/pod/source/shikaku_blocks_phaser-main_*.zip | tail -1)   # не ls: в песочнице ls — обёртка с длинным выводом
T=$(mktemp -d); cd "$T"; unzip -q "$ZIP"; B=$(printf "%s\n" "$T"/*/ | head -1)
# promo/ в GitHub частично отслеживается (README, иконка, обложка, source/ — добавлены мимо .gitignore): в базе тоже
# (git add -f), иначе правки promo/README.txt не попадали в патч (сессия 43).
cd "$B"; git init -q; git add -A; if [ -d promo ]; then git add -f promo; fi
git -c user.email=a@b -c user.name=agent commit -qm base
# Сессия 36: сначала убрать файлы снимка (кроме исключённых ниже путей), чтобы перенесённые/удалённые в Pod файлы
# попали в патч как удалённые (раньше tar только дописывал поверх снимка).
git ls-files -z | grep -zvE '^(promo/(shots|video|source)/|qa/|dist|node_modules/)' | xargs -0 rm -f
(cd "$WORK" && tar cf - --exclude=./node_modules --exclude=./dist --exclude=./dist_promo --exclude=__pycache__ \
   --exclude=./promo/shots --exclude=./promo/video --exclude=./promo/source --exclude=./qa .) | tar xf - -C "$B"
git add -A; if [ -d promo/shop_icons ]; then git add -f promo/shop_icons; fi
git status --short; mkdir -p "$(dirname "$OUT")"; git diff --cached --binary -M > "$T/p.patch"
C=$(mktemp -d); cd "$C"; unzip -q "$ZIP"; cd "$(printf "%s\n" "$C"/*/ | head -1)"; git init -q; git apply --check "$T/p.patch"
cat "$T/p.patch" > "$OUT"; echo "патч ок: $OUT ($(wc -c < "$OUT") байт)"; rm -rf "$T" "$C"
