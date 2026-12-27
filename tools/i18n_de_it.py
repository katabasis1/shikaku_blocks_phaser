# -*- coding: utf-8 -*-
# Сессия 30: переводы на немецкий (de) и итальянский (it).
# ИСТОЧНИК ПРАВДЫ для de/it — эта таблица (ключ — русский msgid, как в Godot locale/*.po).
# Запуск: python3 tools/i18n_de_it.py <папка Godot locale с en.po> <куда писать de.po/it.po>
# Проверяет, что таблица покрывает ВСЕ msgid из en.po (113 строк, включая 22 строки, которых нет в порте —
# tools/removed_texts.txt; они нужны Godot-версии) и что плейсхолдеры %d/%s совпадают.
# Тон: de — на «du», it — на «tu», как в казуальных играх. de: «Level» (так говорят в немецких играх),
# кавычки „…“; it: «…», апостроф ’ (как во fr). Подсказка: de «Tipp», it «suggerimento».
# Порт: скопировать de.po/it.po в отдельную папку и `python3 tools/convert_po.py <папка> src/i18n`.
import re, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from i18n_es_pt_fr import load_po, po_str  # те же чтение/запись .po, что у es/pt/fr

T = {
  # msgid (ru): (de, it)
  "УРОВЕНЬ %d": ("LEVEL %d", "LIVELLO %d"),
  "Осталось блоков: %d": ("Blöcke übrig: %d", "Blocchi rimasti: %d"),
  "Отлично!": ("Klasse!", "Ottimo!"),
  "Супер!": ("Super!", "Super!"),
  "Невероятно!": ("Unglaublich!", "Incredibile!"),
  "СЕРДЦА ЗАКОНЧИЛИСЬ": ("KEINE HERZEN MEHR", "CUORI FINITI"),
  "+1 СЕРДЦЕ": ("+1 HERZ", "+1 CUORE"),
  "ЗАНОВО": ("NEU STARTEN", "RICOMINCIA"),
  "Посмотри рекламу и продолжи с того же места": ("Sieh dir Werbung an und mach genau hier weiter", "Guarda una pubblicità e riprendi da dove eri"),
  "Держи ещё одно сердце и продолжай с того же места": ("Hier ist noch ein Herz – mach genau hier weiter", "Ecco un altro cuore: riprendi da dove eri"),
  "Реклама сейчас недоступна. Начни заново — с полными сердцами": ("Werbung ist gerade nicht verfügbar. Starte neu mit vollen Herzen", "Pubblicità non disponibile ora. Ricomincia con tutti i cuori"),
  "Продолжений на этом уровне больше нет. Начни заново — с полными сердцами": ("In diesem Level geht es nicht mehr weiter. Starte neu mit vollen Herzen", "Niente più ripresa in questo livello. Ricomincia con tutti i cuori"),
  "Сердце дают, если досмотреть рекламу до конца": ("Das Herz gibt es nur, wenn du die Werbung bis zum Ende ansiehst", "Ottieni il cuore solo se guardi la pubblicità fino alla fine"),
  "Реклама не загрузилась. Попробуй ещё раз или начни заново": ("Die Werbung hat nicht geladen. Versuch es noch mal oder starte neu", "La pubblicità non si è caricata. Riprova o ricomincia"),
  "ПРОПУСТИТЬ УРОВЕНЬ": ("LEVEL ÜBERSPRINGEN", "SALTA LIVELLO"),
  "Уровень пропускается, если досмотреть рекламу до конца": ("Das Level wird nur übersprungen, wenn du die Werbung bis zum Ende ansiehst", "Il livello viene saltato solo se guardi la pubblicità fino alla fine"),
  "УРОВЕНЬ %d ПРОЙДЕН!": ("LEVEL %d GESCHAFFT!", "LIVELLO %d COMPLETATO!"),
  "НОВЫЙ РЕКОРД!": ("NEUER REKORD!", "NUOVO RECORD!"),
  "ИДЕАЛЬНО!": ("PERFEKT!", "PERFETTO!"),
  "ОТЛИЧНО!": ("KLASSE!", "OTTIMO!"),
  "ХОРОШО!": ("GUT!", "BENE!"),
  "Всего очков: %s": ("Punkte gesamt: %s", "Punti totali: %s"),
  "Всего очков: %s (+%s)": ("Punkte gesamt: %s (+%s)", "Punti totali: %s (+%s)"),
  "Рекорд уровня: %s": ("Level-Rekord: %s", "Record del livello: %s"),
  "Нет ходов!": ("Keine Züge!", "Nessuna mossa!"),
  "ИГРАТЬ": ("SPIELEN", "GIOCA"),
  "СЕРИЯ %d": ("SERIE %d", "SERIE %d"),
  "СЕРИЯ %d · ГОТОВО": ("SERIE %d · ERLEDIGT", "SERIE %d · FATTO"),
  "СЕРИЯ %d · СПАСТИ": ("SERIE %d · RETTEN", "SERIE %d · SALVA"),
  "СЕРИЯ ПОД УГРОЗОЙ": ("SERIE IN GEFAHR", "SERIE IN PERICOLO"),
  "Вчера задача дня не решена. Посмотри рекламу — и серия продолжится": ("Gestern blieb das Tagesrätsel ungelöst. Sieh dir Werbung an und rette deine Serie", "Ieri la sfida del giorno è rimasta irrisolta. Guarda una pubblicità e salva la serie"),
  "СПАСТИ СЕРИЮ": ("SERIE RETTEN", "SALVA LA SERIE"),
  "НАЧАТЬ НОВУЮ СЕРИЮ": ("NEUE SERIE", "NUOVA SERIE"),
  "Не сейчас": ("Nicht jetzt", "Non ora"),
  "Серия сохраняется, если досмотреть рекламу до конца": ("Die Serie bleibt nur, wenn du die Werbung bis zum Ende ansiehst", "La serie si salva solo se guardi la pubblicità fino alla fine"),
  "Реклама сейчас недоступна. Можно начать новую серию": ("Werbung ist gerade nicht verfügbar. Du kannst eine neue Serie starten", "Pubblicità non disponibile ora. Puoi iniziare una nuova serie"),
  "ЗАДАЧА ДНЯ": ("TAGESRÄTSEL", "SFIDA DI OGGI"),  # it: «SFIDA DEL GIORNO» не влезает в таблетку меню без ужатия
  "ЛИДЕРЫ": ("BESTENLISTE", "CLASSIFICA"),
  "ОЧКИ": ("PUNKTE", "PUNTI"),
  "СЕРИЯ": ("SERIE", "SERIE"),
  "ВОЙТИ": ("ANMELDEN", "ACCEDI"),
  "Загрузка…": ("Wird geladen…", "Caricamento…"),
  "Пока пусто — будьте первым!": ("Noch leer – sei der Erste!", "Ancora vuota: sii il primo!"),
  "Игрок": ("Spieler", "Giocatore"),
  "Вы": ("Du", "Tu"),
  "Таблица лидеров — в Яндекс Играх": ("Die Bestenliste gibt es bei Yandex Games", "La classifica è su Yandex Games"),
  "Не удалось загрузить. Проверьте интернет": ("Laden fehlgeschlagen. Prüfe deine Verbindung", "Caricamento non riuscito. Controlla la connessione"),
  "Войдите, чтобы попасть в таблицу": ("Melde dich an, um in die Bestenliste zu kommen", "Accedi per entrare in classifica"),
  "Пройдите задачу дня, чтобы попасть в таблицу": ("Löse das Tagesrätsel, um in die Bestenliste zu kommen", "Risolvi la sfida del giorno per entrare in classifica"),
  "Пройдите уровень, чтобы попасть в таблицу": ("Schaffe ein Level, um in die Bestenliste zu kommen", "Completa un livello per entrare in classifica"),
  "ЕЖЕДНЕВНАЯ ЗАДАЧА ПРОЙДЕНА!": ("TAGESRÄTSEL GELÖST!", "SFIDA DEL GIORNO RISOLTA!"),
  "Серия: %d": ("Serie: %d", "Serie: %d"),
  "В МЕНЮ": ("MENÜ", "MENU"),
  "УРОВНИ": ("LEVELS", "LIVELLI"),
  "ДАЛЕЕ": ("WEITER", "AVANTI"),
  "Переиграть уровень": ("Level wiederholen", "Rigioca il livello"),
  "НАСТРОЙКИ": ("EINSTELLUNGEN", "IMPOSTAZIONI"),
  "ПАУЗА": ("PAUSE", "PAUSA"),
  "СБРОСИТЬ ПРОГРЕСС?": ("ALLES LÖSCHEN?", "CANCELLARE TUTTO?"),
  "ПРОДОЛЖИТЬ": ("FORTSETZEN", "CONTINUA"),
  "ГОТОВО": ("FERTIG", "FATTO"),
  "Музыка": ("Musik", "Musica"),
  "Звуки": ("Sounds", "Suoni"),
  "Вибрация": ("Vibration", "Vibrazione"),
  "Сбросить прогресс": ("Fortschritt löschen", "Azzera i progressi"),
  "ОЦЕНИТЬ ИГРУ": ("SPIEL BEWERTEN", "VOTA IL GIOCO"),
  "В меню": ("Hauptmenü", "Menu principale"),
  "Уровни, звёзды и очки начнутся с нуля. Вернуть их будет нельзя.": ("Level, Sterne und Punkte starten wieder bei null. Das lässt sich nicht rückgängig machen.", "Livelli, stelle e punti ripartiranno da zero. Non si può annullare."),
  "ОТМЕНА": ("ABBRECHEN", "ANNULLA"),
  "СБРОСИТЬ": ("LÖSCHEN", "AZZERA"),
  "Меньше движения: выкл": ("Weniger Bewegung: aus", "Meno animazioni: no"),
  "Меньше движения: вкл": ("Weniger Bewegung: an", "Meno animazioni: sì"),
  "ГЛАВА %d · %s": ("KAPITEL %d · %s", "CAPITOLO %d · %s"),
  "ГЛАВА %d": ("KAPITEL %d", "CAPITOLO %d"),
  "СУМЕРКИ": ("DÄMMERUNG", "CREPUSCOLO"),
  "ЗВЁЗДЫ": ("STERNE", "STELLE"),
  "ПОЛНОЧЬ": ("MITTERNACHT", "MEZZANOTTE"),
  "ЛУНА": ("MOND", "LUNA"),
  "КОМЕТА": ("KOMET", "COMETA"),
  "СИЯНИЕ": ("POLARLICHT", "AURORA"),
  "ТУМАННОСТЬ": ("NEBEL", "NEBULOSA"),
  "ГАЛАКТИКА": ("GALAXIE", "GALASSIA"),
  "КОСМОС": ("KOSMOS", "COSMO"),
  "РАССВЕТ": ("MORGENROT", "ALBA"),
  "Новое: длинные блоки 5 и 10": ("Neu: lange Blöcke 5 und 10", "Novità: blocchi lunghi da 5 e 10"),
  "Новое: большой блок 12": ("Neu: großer Block 12", "Novità: blocco grande da 12"),
  "Новое: препятствия": ("Neu: Hindernisse", "Novità: ostacoli"),
  "Новое: закреплённый блок": ("Neu: fester Block", "Novità: blocco fisso"),
  "Новое: цветные клетки": ("Neu: farbige Felder", "Novità: caselle colorate"),
  "Новое: число «?»": ("Neu: die Zahl „?“", "Novità: il numero «?»"),
  "Все новинки вперемешку": ("Alle Neuheiten gemischt", "Tutte le novità mescolate"),
  # --- Только в Godot-версии (в порте убраны, tools/removed_texts.txt) ---
  "Настройки": ("Einstellungen", "Impostazioni"),
  "Лидеры": ("Bestenliste", "Classifica"),
  "Пауза": ("Pause", "Pausa"),
  "Число — это размер блока. Перетащи блок на его число": ("Die Zahl ist die Größe des Blocks. Zieh jeden Block auf seine Zahl", "Il numero è la dimensione del blocco. Trascina ogni blocco sul suo numero"),
  "Нажми на блок, чтобы повернуть его": ("Tippe auf einen Block, um ihn zu drehen", "Tocca un blocco per ruotarlo"),
  "В каждом блоке — ровно одно число": ("Jeder Block deckt genau eine Zahl ab", "Ogni blocco copre esattamente un numero"),
  "Блок накрывает одно число, и его размер равен этому числу": ("Ein Block deckt eine Zahl ab, und seine Größe entspricht dieser Zahl", "Un blocco copre un numero e la sua dimensione è pari a quel numero"),
  "Блоки не должны накладываться": ("Blöcke dürfen sich nicht überlappen", "I blocchi non possono sovrapporsi"),
  "В блоке должно быть ровно одно число": ("Ein Block muss genau eine Zahl abdecken", "Un blocco deve coprire esattamente un numero"),
  "Здесь нужен блок из %d клеток": ("Hier muss ein Block mit %d Feldern hin", "Qui serve un blocco da %d caselle"),
  "Эта клетка занята с самого начала": ("Dieses Feld ist von Anfang an belegt", "Questa casella è occupata fin dall’inizio"),
  "У тебя одно сердце: ошибка сожжёт его": ("Du hast ein Herz: Ein Fehler verbrennt es", "Hai un cuore: un errore lo brucerà"),
  "У тебя %d сердца: ошибка сжигает одно": ("Du hast %d Herzen: Jeder Fehler verbrennt eins", "Hai %d cuori: ogni errore ne brucia uno"),
  "У тебя %d сердец: ошибка сжигает одно": ("Du hast %d Herzen: Jeder Fehler verbrennt eins", "Hai %d cuori: ogni errore ne brucia uno"),
  "Белые плитки — препятствия: на них блок не встанет": ("Weiße Felder sind Hindernisse: Dort passt kein Block hin", "Le caselle bianche sono ostacoli: lì non va nessun blocco"),
  "Серый блок закреплён: строй вокруг него": ("Der graue Block ist fest: Bau um ihn herum", "Il blocco grigio è fisso: costruisci intorno"),
  "Цветную клетку накрывает только блок того же цвета": ("Ein farbiges Feld nimmt nur einen Block derselben Farbe", "Una casella colorata accetta solo un blocco dello stesso colore"),
  "«?» — размер неизвестен: подойдёт любой блок, но решение одно": ("„?“ verbirgt die Größe: Jeder Block kann passen, aber nur eine Lösung stimmt", "«?» nasconde la dimensione: ogni blocco può andare, ma una sola soluzione funziona"),
  "Этому числу больше негде встать": ("Für diese Zahl ist kein Platz mehr", "Questo numero non ha più spazio"),
  "Этим числам больше негде встать": ("Für diese Zahlen ist kein Platz mehr", "Questi numeri non hanno più spazio"),
  "Так остальные блоки не поместятся": ("So passen die anderen Blöcke nicht mehr", "Così gli altri blocchi non ci stanno più"),
  "Подсказка откроется после просмотра рекламы": ("Sieh dir die Werbung an, um den Tipp freizuschalten", "Guarda la pubblicità per sbloccare il suggerimento"),
}
LANGS = ("de", "it")
NAMES = {"de": "German", "it": "Italian"}


def main():
    src, dst = sys.argv[1], sys.argv[2]
    en = load_po(os.path.join(src, "en.po"))
    missing = [k for k in en if k not in T]
    extra = [k for k in T if k not in en]
    if missing or extra:
        sys.exit(f"таблица не совпадает с en.po: нет {missing}, лишние {extra}")
    bad = []
    for k, vals in T.items():
        ph = sorted(re.findall(r"%[ds]", k))
        for lang, v in zip(LANGS, vals):
            if sorted(re.findall(r"%[ds]", v)) != ph:
                bad.append((lang, k, v))
            if "  " in v or v != v.strip():
                bad.append((lang, k, "пробелы"))
    if bad:
        sys.exit(f"плейсхолдеры/пробелы не совпадают: {bad}")
    os.makedirs(dst, exist_ok=True)
    for i, lang in enumerate(LANGS):
        lines = ['msgid ""', 'msgstr ""', '"Project-Id-Version: Shikaku Blocks\\n"', '"MIME-Version: 1.0\\n"',
                 '"Content-Type: text/plain; charset=UTF-8\\n"', '"Content-Transfer-Encoding: 8bit\\n"',
                 f'"Language: {lang}\\n"', ""]
        for k in en:  # порядок как в en.po
            lines += [f"msgid {po_str(k)}", f"msgstr {po_str(T[k][i])}", ""]
        with open(os.path.join(dst, f"{lang}.po"), "w", encoding="utf-8") as f:
            f.write("\n".join(lines))
        print(f"{lang}.po ({NAMES[lang]}): {len(en)} строк")


if __name__ == "__main__":
    main()
