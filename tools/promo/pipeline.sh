#!/bin/bash
# Конвейер роликов (сессия 28): каждый ролик снимается и СРАЗУ собирается в mp4 прямо в Pod, кадры удаляются.
# Если песочницу пересоздадут, пропадёт максимум один недоснятый ролик; готовые уже лежат в Pod.
# Готовые mp4 (есть в /files/pod/phaser_port/promo/video/) пропускаются — можно просто запустить заново.
# Нужны: /tmp/src (исходник Godot), /tmp/vendor, /tmp/chrome (всё ставит tools/setup_env.sh), сборка dist_promo.
# Запуск (из /tmp/w — копия для запуска, tools/sync_to_tmp.sh):
#   setsid nohup bash tools/promo/pipeline.sh horizontal_pt horizontal_fr vertical_es vertical_pt vertical_fr \
#     > /tmp/promo_video/pipeline.log 2>&1 < /dev/null &
# Лог дублируется в /files/pod/phaser_port/promo/video/meta/pipeline.log.
cd "$(dirname "$0")/../.." || exit 1
POD=/files/pod/phaser_port
FR=/tmp/promo_video
mkdir -p "$FR" "$POD/promo/video/meta"
PLOG="$POD/promo/video/meta/pipeline.log"
say() { echo "$(date -u +%H:%M:%S) $*"; echo "$(date -u '+%d.%m %H:%M:%S UTC') $*" >> "$PLOG"; }
for name in "$@"; do
  fmt=${name%_*}; lang=${name#*_}
  if [ -s "$POD/promo/video/$name.mp4" ]; then say "$name: уже есть в Pod, пропускаю"; continue; fi
  say "$name: съёмка"
  if ! node tools/promo/run.mjs video --lang "$lang" --fmt "$fmt" --out "$FR" >> "$FR/run_$name.log" 2>&1; then
    say "$name: ОШИБКА съёмки: $(tail -3 "$FR/run_$name.log" | tr '\n' ' ')"; continue
  fi
  say "$name: $(cat "$FR/progress_$name.txt")"
  if python3 tools/promo/promo_video.py --frames "$FR" --out /tmp/work/phaser_port/promo/video --only "$name" >> "$FR/build_$name.log" 2>&1; then
    cp "$FR/frames_$name/meta.json" "$POD/promo/video/meta/$name.meta.json"
    cp "$FR/frames_$name/events.tsv" "$POD/promo/video/meta/$name.events.tsv"
    cp "$FR/build_$name.log" "$POD/promo/video/meta/$name.build.log"
    cp /tmp/work/phaser_port/promo/video/$name.mp4 "$POD/promo/video/$name.mp4.part" && mv "$POD/promo/video/$name.mp4.part" "$POD/promo/video/$name.mp4"
    rm -rf "$FR/frames_$name"
    say "$name: mp4 в Pod ($(du -h "$POD/promo/video/$name.mp4" | cut -f1))"
  else
    say "$name: ОШИБКА сборки mp4: $(tail -3 "$FR/build_$name.log" | tr '\n' ' ')"
  fi
done
say "конвейер закончил: $*"
