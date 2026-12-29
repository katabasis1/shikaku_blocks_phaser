// Сессия 37: строки, которых нет в Godot (locale/*.po) — только порт. Ключ — русский msgid (как tr()), значение —
// переводы по языкам; core/i18n.js вливает их в таблицы en/tr/es/pt/fr/de/it (переводы из .po важнее). Править здесь.
// Формат — JSON от первой фигурной скобки до последней (его читает tools/check_glyphs.py); в комментариях скобок нет.
export default {
"Продолжай с того же места на купленных сердцах": {"en": "Continue where you left off with your purchased hearts", "tr": "Satın aldığın canlarla kaldığın yerden devam et", "es": "Continúa donde lo dejaste con tus corazones comprados", "pt": "Continue de onde parou com seus corações comprados", "fr": "Reprends où tu en étais avec tes cœurs achetés", "de": "Mach mit deinen gekauften Herzen genau hier weiter", "it": "Riprendi da dove eri con i cuori acquistati"},
"СЕРДЕЦ: %d": {"en": "HEARTS: %d", "tr": "CAN: %d", "es": "CORAZONES: %d", "pt": "CORAÇÕES: %d", "fr": "CŒURS : %d", "de": "HERZEN: %d", "it": "CUORI: %d"},
"КУПИТЬ СЕРДЦА": {"en": "BUY HEARTS", "tr": "CAN SATIN AL", "es": "COMPRAR CORAZONES", "pt": "COMPRAR CORAÇÕES", "fr": "ACHETER DES CŒURS", "de": "HERZEN KAUFEN", "it": "COMPRA CUORI"},
"ГЛАВА %d · %d/%d": {"en": "CHAPTER %d · %d/%d", "tr": "BÖLÜM %d · %d/%d", "es": "CAPÍTULO %d · %d/%d", "pt": "CAPÍTULO %d · %d/%d", "fr": "CHAPITRE %d · %d/%d", "de": "KAPITEL %d · %d/%d", "it": "CAPITOLO %d · %d/%d"},
"МАГАЗИН": {"en": "SHOP", "tr": "MAĞAZA", "es": "TIENDA", "pt": "LOJA", "fr": "BOUTIQUE", "de": "SHOP", "it": "NEGOZIO"},
"БЕЗ РЕКЛАМЫ": {"en": "NO ADS", "tr": "REKLAMSIZ", "es": "SIN ANUNCIOS", "pt": "SEM ANÚNCIOS", "fr": "SANS PUB", "de": "OHNE WERBUNG", "it": "SENZA PUBBLICITÀ"},
"Никакой рекламы между уровнями": {"en": "No more ads between levels", "tr": "Bölümler arasında reklam yok", "es": "Sin anuncios entre niveles", "pt": "Sem anúncios entre as fases", "fr": "Plus de pub entre les niveaux", "de": "Keine Werbung mehr zwischen den Levels", "it": "Niente pubblicità tra i livelli"},
"+%d ПОДСКАЗОК": {"en": "+%d HINTS", "tr": "+%d İPUCU", "es": "+%d PISTAS", "pt": "+%d DICAS", "fr": "+%d INDICES", "de": "+%d TIPPS", "it": "+%d SUGGERIMENTI"},
"Подсказки без рекламы": {"en": "Hints without ads", "tr": "Reklamsız ipuçları", "es": "Pistas sin anuncios", "pt": "Dicas sem anúncios", "fr": "Des indices sans pub", "de": "Tipps ohne Werbung", "it": "Suggerimenti senza pubblicità"},
"+%d СЕРДЕЦ": {"en": "+%d HEARTS", "tr": "+%d CAN", "es": "+%d CORAZONES", "pt": "+%d CORAÇÕES", "fr": "+%d CŒURS", "de": "+%d HERZEN", "it": "+%d CUORI"},
"Продолжай уровень без рекламы": {"en": "Keep playing a level without ads", "tr": "Bölüme reklamsız devam et", "es": "Sigue el nivel sin anuncios", "pt": "Continue a fase sem anúncios", "fr": "Continue le niveau sans pub", "de": "Spiel das Level ohne Werbung weiter", "it": "Continua il livello senza pubblicità"},
"В запасе: %d": {"en": "You have: %d", "tr": "Sende: %d", "es": "Tienes: %d", "pt": "Você tem: %d", "fr": "Tu en as : %d", "de": "Du hast: %d", "it": "Ne hai: %d"},
"ГЛАВА %d ПРОЙДЕНА!": {"en": "CHAPTER %d COMPLETE!", "tr": "BÖLÜM %d TAMAMLANDI!", "es": "¡CAPÍTULO %d COMPLETADO!", "pt": "CAPÍTULO %d CONCLUÍDO!", "fr": "CHAPITRE %d TERMINÉ !", "de": "KAPITEL %d GESCHAFFT!", "it": "CAPITOLO %d COMPLETATO!"},
"+%d ПОДСКАЗКИ": {"en": "+%d HINTS", "tr": "+%d İPUCU", "es": "+%d PISTAS", "pt": "+%d DICAS", "fr": "+%d INDICES", "de": "+%d TIPPS", "it": "+%d SUGGERIMENTI"},
"АЛЬБОМ": {"en": "ALBUM", "tr": "ALBÜM", "es": "ÁLBUM", "pt": "ÁLBUM", "fr": "ALBUM", "de": "ALBUM", "it": "ALBUM"},
"ГЛАВЫ %d/%d": {"en": "CHAPTERS %d/%d", "tr": "BÖLÜMLER %d/%d", "es": "CAPÍTULOS %d/%d", "pt": "CAPÍTULOS %d/%d", "fr": "CHAPITRES %d/%d", "de": "KAPITEL %d/%d", "it": "CAPITOLI %d/%d"},
"ДОСТИЖЕНИЯ %d/%d": {"en": "ACHIEVEMENTS %d/%d", "tr": "BAŞARILAR %d/%d", "es": "LOGROS %d/%d", "pt": "CONQUISTAS %d/%d", "fr": "SUCCÈS %d/%d", "de": "ERFOLGE %d/%d", "it": "OBIETTIVI %d/%d"},
"УРОВНЕЙ": {"en": "LEVELS", "tr": "SEVİYE", "es": "NIVELES", "pt": "NÍVEIS", "fr": "NIVEAUX", "de": "LEVEL", "it": "LIVELLI"},
"НА 3 ЗВЕЗДЫ": {"en": "WITH 3 STARS", "tr": "3 YILDIZLA", "es": "CON 3 ESTRELLAS", "pt": "COM 3 ESTRELAS", "fr": "À 3 ÉTOILES", "de": "MIT 3 STERNEN", "it": "CON 3 STELLE"},
"ЗАДАЧ ДНЯ ПОДРЯД": {"en": "DAILY PUZZLES IN A ROW", "tr": "ÜST ÜSTE GÜNÜN GÖREVİ", "es": "RETOS DIARIOS SEGUIDOS", "pt": "DESAFIOS DIÁRIOS SEGUIDOS", "fr": "DÉFIS DU JOUR D’AFFILÉE", "de": "TAGESRÄTSEL IN FOLGE", "it": "SFIDE DI OGGI DI FILA"},
"КУПЛЕНО": {"en": "OWNED", "tr": "ALINDI", "es": "COMPRADO", "pt": "COMPRADO", "fr": "ACHETÉ", "de": "GEKAUFT", "it": "ACQUISTATO"},
"Спасибо за покупку!": {"en": "Thanks for your purchase!", "tr": "Satın aldığın için teşekkürler!", "es": "¡Gracias por tu compra!", "pt": "Obrigado pela compra!", "fr": "Merci pour ton achat !", "de": "Danke für deinen Kauf!", "it": "Grazie per l’acquisto!"},
"Покупка не прошла": {"en": "The purchase didn't go through", "tr": "Satın alma tamamlanmadı", "es": "La compra no se completó", "pt": "A compra não foi concluída", "fr": "L’achat n’a pas abouti", "de": "Der Kauf hat nicht geklappt", "it": "L’acquisto non è riuscito"}
};
