#!/bin/bash
# НОВЫЙ ПУСТОЙ POD -> рабочий phaser_port из снимка GitHub (сессия 37, ~2 мин). В песочнице сети нет, поэтому файлы
# сначала кладёт в Pod сам агент инструментом «загрузить файл по URL» (для .tgz — content_type application/octet-stream,
# иначе «Unsupported content type»):
#   source/shikaku_blocks_phaser-main_<ГГГГ-ММ-ДД>_<коммит>.zip <- https://codeload.github.com/katabasis1/shikaku_blocks_phaser/zip/refs/heads/main
#   source/shikaku_blocks-main.zip      <- https://codeload.github.com/katabasis1/shikaku_blocks/zip/refs/heads/main  (Godot)
#   vendor/phaser-4.2.1.tgz             <- https://registry.npmjs.org/phaser/-/phaser-4.2.1.tgz
#   vendor/eventemitter3-5.0.1.tgz      <- https://registry.npmjs.org/eventemitter3/-/eventemitter3-5.0.1.tgz
#   vendor/chrome-aws-lambda-10.1.0.tgz <- https://registry.npmjs.org/chrome-aws-lambda/-/chrome-aws-lambda-10.1.0.tgz
# Потом (скрипт берётся из того же снимка):
#   cd /tmp && unzip -q -o /files/pod/source/shikaku_blocks_phaser-main_*.zip && bash /tmp/shikaku_blocks_phaser-main/tools/restore_pod.sh
# Снимок GitHub становится и рабочей копией в Pod, и базой следующего патча (tools/make_patch.sh).
set -e
POD=/files/pod
ZIP=$(printf "%s\n" $POD/source/shikaku_blocks_phaser-main_*.zip | tail -1)
[ -f "$ZIP" ] || { echo "нет $POD/source/shikaku_blocks_phaser-main_*.zip — загрузить (см. шапку)"; exit 1; }
for f in vendor/phaser-4.2.1.tgz vendor/eventemitter3-5.0.1.tgz source/shikaku_blocks-main.zip; do
  [ -f "$POD/$f" ] || { echo "нет $POD/$f — загрузить (см. шапку)"; exit 1; }
done
[ -f $POD/vendor/chrome-aws-lambda-10.1.0.tgz ] || echo "ВНИМАНИЕ: нет vendor/chrome-aws-lambda — без снимков/видео (setup_env.sh --no-chrome)"
if [ -e $POD/phaser_port/src ]; then echo "$POD/phaser_port уже есть — не трогаю (источник правды — Pod)"; else
  T=$(mktemp -d); cd "$T"; unzip -q "$ZIP"; B=$(printf "%s\n" "$T"/*/ | head -1)
  mkdir -p $POD/phaser_port
  (cd "$B" && tar cf - .) | (cd $POD/phaser_port && tar xf - --no-same-owner --no-same-permissions)
  rm -rf "$T"; echo "phaser_port: из $(basename "$ZIP")"
fi
OPT=""; [ -f $POD/vendor/chrome-aws-lambda-10.1.0.tgz ] || OPT=--no-chrome
bash $POD/phaser_port/tools/setup_env.sh $OPT
