«БЛОКИ ПО ЧИСЛАМ» («Шикаку: Блоки») — ВЕРСИЯ НА PHASER 4. С ЧЕГО НАЧАТЬ
=====================================================================
Головоломка для Яндекс Игр: блоки из лотка ставятся на поле с числами (шикаку + блок-пазл), 500 уровней по главам,
сердца, подсказки, задача дня, лидеры, 8 языков. Перенесена с Godot «один в один» в декабре 2026 ради веса и скорости
загрузки. Godot-версия больше не поддерживается (docs/GODOT_LEGACY.txt).

Репозиторий: github.com/katabasis1/shikaku_blocks_phaser (ветка main). Рабочая копия и всё остальное — Pod «шикаку»
(с 27.12, сессия 43 — id vlt_iNDjfxK3f93iIT; прежние vlt_CvSgrwomuZegQR и vlt_se8GjQoXgC4Wc5 недоступны), каталог phaser_port/. GitHub
отстаёт от Pod, пока пользователь не применит патч (HANDOFF.txt). Pod бывает новым и пустым — тогда он поднимается
из GitHub за пару минут: HANDOFF.txt, «Новый пустой Pod».

ЧИТАТЬ ПО ПОРЯДКУ
1. HANDOFF.txt        — правила работы (всё сразу в Pod!), окружение за минуту, частые команды, текущее состояние.
2. PLAN.txt           — единый план: что не сделано (из Godot PLAN/PROGRESS с прежними номерами + задачи порта),
                        что сделать до выпуска, после выпуска, решения пользователя, риски.
3. CHANGELOG.txt      — что в каждой версии для игрока; версия — VERSION в src/autoload/analytics.js.
4. docs/log/PORT_JOURNAL.txt — журнал всех сессий (новые записи — в конец). Конец файла = где остановились.

ДОКУМЕНТАЦИЯ (docs/)
- docs/GODOT_LEGACY.txt — что из Godot-документации в силе, что устарело, чем заменено; что ещё берётся из Godot zip.
- docs/godot/*.txt      — архив нужных Godot-документов (README: поведение, флаги, цели Метрики; STYLE: вид; MODERATION;
                          DESKTOP; PROMO; PLAN; PROGRESS; HANDOFF_2026-10-12; checklists_15-19). Только чтение.
- docs/PORT_PLAN.txt    — карта «файл Godot -> файл порта» и соглашения кода (перенос закончен, архив).
- docs/RUNTIME.txt      — устройство мини-рантайма «как Godot» (src/gd/): читать перед правкой src/gd/ и сцен.
- docs/PERF_IOS.txt     — расследование 5 к/с на iPhone X (причина — powerPreference) и открытый замер.
- promo/README.txt      — промо-материалы: иконка, обложка, тексты страницы, скриншоты, видео, иконки товаров для
                          консоли (promo/shop_icons) — что выбрано и где.

КОД (phaser_port/)
- src/main.js           — запуск, масштабирование, оболочка Яндекса.   src/autoload/ — GameState, YSDK, Analytics, Audio,
                          Quality, Transition (как autoload Godot).      src/gd/ — мини-рантайм Godot (Node, Control, Tween…).
- src/scripts/, src/scenes_data/, src/shaders/ — игра (имена = имена .gd/.tscn/.gdshader Godot); src/i18n/ — переводы
                          (ключ = русский текст).  src/ — ИСТОЧНИК ПРАВДЫ, конвертеры из Godot не перезапускать.
- public/               — index.html (экран загрузки, Яндекс SDK, ошибки на 8 языках) и assets/ (атлас, шрифты, звук).
- tests/*.test.mjs      — 33 теста на node.  tools/ — сборка (build.mjs), smoke_boot, патч, окружение, промо, снимки,
                          оплата в браузере на поддельном SDK (pay_e2e.mjs + fake_ysdk.js).
- art/icons/            — значки порта, которых нет в Godot (no_ads, globe + globe.svg, chevron; исходник нейросети —
                          raw/): tools/make_port_icons.py -> атлас (tools/build_assets.py). Остальные иконки — из Godot.
- qa/                   — снимки для проверки глазами (в GitHub не идут).

POD ВНЕ phaser_port/
- release/   — архивы для консоли Яндекс Игр (последний — с самой поздней датой/темой в имени, см. HANDOFF).
- patches/   — патчи «Pod -> GitHub» (git apply в клоне shikaku_blocks_phaser; последний — накопительный).
- source/    — снимки GitHub: shikaku_blocks-main.zip (Godot, нужен тестам и промо), shikaku_blocks_phaser-main_*.zip
               (база для патча).
- vendor/    — Phaser 4.2.1, eventemitter3, headless Chromium (сети нет — только отсюда).
- godot_locale/ — de.po, it.po (переводы de/it в формате Godot, для истории; в игре — src/i18n/).

ЯЗЫКИ: ru, en, tr, es, pt, fr, de, it. Язык берётся из Яндекс SDK; игрок может выбрать вручную в настройках и паузе
(запоминается на устройстве и важнее SDK). Новые языки — tools/i18n_*.py как образец (PLAN.txt, 21.6).
