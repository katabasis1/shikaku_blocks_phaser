# -*- coding: utf-8 -*-
# Сессия 26: переводы на испанский (es), португальский (pt, бразильский вариант) и французский (fr).
# ИСТОЧНИК ПРАВДЫ для es/pt/fr — эта таблица (ключ — русский msgid, как в Godot locale/*.po).
# Запуск: python3 tools/i18n_es_pt_fr.py <папка Godot locale с en.po> <куда писать es.po/pt.po/fr.po>
# Проверяет, что таблица покрывает ВСЕ msgid из en.po (114 строк, включая 22 строки, которых нет в порте —
# tools/removed_texts.txt; они нужны Godot-версии) и что плейсхолдеры %d/%s совпадают.
# Французский: перед « : ! ? ; » и внутри «…» неразрывный пробел (U+00A0) ставится автоматически (fr_typo).
# Тон: es/fr — на «ты» (tú/tu), pt — «você», как принято в казуальных играх.
import re, sys, ast, os

T = {
  # msgid (ru): (es, pt, fr)
  "УРОВЕНЬ %d": ("NIVEL %d", "NÍVEL %d", "NIVEAU %d"),
  "Осталось блоков: %d": ("Bloques restantes: %d", "Blocos restantes: %d", "Blocs restants : %d"),
  "Отлично!": ("¡Genial!", "Ótimo!", "Génial !"),
  "Супер!": ("¡Súper!", "Super!", "Super !"),
  "Невероятно!": ("¡Increíble!", "Incrível!", "Incroyable !"),
  "СЕРДЦА ЗАКОНЧИЛИСЬ": ("SIN CORAZONES", "SEM CORAÇÕES", "PLUS DE CŒURS"),
  "+1 СЕРДЦЕ": ("+1 CORAZÓN", "+1 CORAÇÃO", "+1 CŒUR"),
  "ЗАНОВО": ("REINICIAR", "RECOMEÇAR", "RECOMMENCER"),
  "Посмотри рекламу и продолжи с того же места": ("Mira un anuncio y continúa donde lo dejaste", "Assista a um anúncio e continue de onde parou", "Regarde une pub et reprends où tu en étais"),
  "Держи ещё одно сердце и продолжай с того же места": ("Toma otro corazón y continúa donde lo dejaste", "Tome mais um coração e continue de onde parou", "Voici un cœur de plus : reprends où tu en étais"),
  "Реклама сейчас недоступна. Начни заново — с полными сердцами": ("El anuncio no está disponible. Reinicia con todos los corazones", "O anúncio não está disponível. Recomece com todos os corações", "Pub indisponible pour le moment. Recommence avec tous tes cœurs"),
  "Продолжений на этом уровне больше нет. Начни заново — с полными сердцами": ("Ya no puedes continuar en este nivel. Reinicia con todos los corazones", "Não há mais continuações neste nível. Recomece com todos os corações", "Plus de reprises sur ce niveau. Recommence avec tous tes cœurs"),
  "Сердце дают, если досмотреть рекламу до конца": ("Recibes el corazón solo si ves el anuncio completo", "Você só ganha o coração se assistir ao anúncio até o fim", "Tu n’obtiens le cœur qu’en regardant la pub jusqu’au bout"),
  "Реклама не загрузилась. Попробуй ещё раз или начни заново": ("El anuncio no cargó. Inténtalo de nuevo o reinicia", "O anúncio não carregou. Tente de novo ou recomece", "La pub n’a pas chargé. Réessaie ou recommence"),
  "ПРОПУСТИТЬ УРОВЕНЬ": ("SALTAR NIVEL", "PULAR NÍVEL", "PASSER LE NIVEAU"),
  "Уровень пропускается, если досмотреть рекламу до конца": ("El nivel se salta solo si ves el anuncio completo", "O nível só é pulado se você assistir ao anúncio até o fim", "Le niveau n’est passé que si tu regardes la pub jusqu’au bout"),
  "УРОВЕНЬ %d ПРОЙДЕН!": ("¡NIVEL %d COMPLETADO!", "NÍVEL %d CONCLUÍDO!", "NIVEAU %d RÉUSSI !"),
  "НОВЫЙ РЕКОРД!": ("¡NUEVO RÉCORD!", "NOVO RECORDE!", "NOUVEAU RECORD !"),
  "ИДЕАЛЬНО!": ("¡PERFECTO!", "PERFEITO!", "PARFAIT !"),
  "ОТЛИЧНО!": ("¡GENIAL!", "ÓTIMO!", "EXCELLENT !"),
  "ХОРОШО!": ("¡BIEN!", "BOM!", "BIEN !"),
  "Всего очков: %s": ("Puntos totales: %s", "Pontuação total: %s", "Score total : %s"),
  "Всего очков: %s (+%s)": ("Puntos totales: %s (+%s)", "Pontuação total: %s (+%s)", "Score total : %s (+%s)"),
  "Рекорд уровня: %s": ("Récord del nivel: %s", "Recorde do nível: %s", "Record du niveau : %s"),
  "Нет ходов!": ("¡Sin movimientos!", "Sem jogadas!", "Aucun coup !"),
  "ИГРАТЬ": ("JUGAR", "JOGAR", "JOUER"),
  "СЕРИЯ %d": ("RACHA %d", "SEQUÊNCIA %d", "SÉRIE %d"),
  "СЕРИЯ %d · ГОТОВО": ("RACHA %d · HECHO", "SEQUÊNCIA %d · FEITO", "SÉRIE %d · FAIT"),
  "СЕРИЯ %d · СПАСТИ": ("RACHA %d · SALVAR", "SEQUÊNCIA %d · SALVAR", "SÉRIE %d · SAUVER"),
  "СЕРИЯ ПОД УГРОЗОЙ": ("RACHA EN PELIGRO", "SEQUÊNCIA EM PERIGO", "SÉRIE EN DANGER"),
  "Вчера задача дня не решена. Посмотри рекламу — и серия продолжится": ("Ayer no resolviste el reto diario. Mira un anuncio y tu racha seguirá", "Ontem você não resolveu o desafio. Veja um anúncio e mantenha a sequência", "Hier, le défi du jour n’a pas été résolu. Regarde une pub pour garder ta série"),
  "СПАСТИ СЕРИЮ": ("SALVAR RACHA", "SALVAR SEQUÊNCIA", "SAUVER LA SÉRIE"),
  "НАЧАТЬ НОВУЮ СЕРИЮ": ("NUEVA RACHA", "NOVA SEQUÊNCIA", "NOUVELLE SÉRIE"),
  "Не сейчас": ("Ahora no", "Agora não", "Pas maintenant"),
  "Серия сохраняется, если досмотреть рекламу до конца": ("La racha se salva solo si ves el anuncio completo", "A sequência só é salva se você assistir ao anúncio até o fim", "La série n’est sauvée que si tu regardes la pub jusqu’au bout"),
  "Реклама сейчас недоступна. Можно начать новую серию": ("El anuncio no está disponible. Puedes empezar una nueva racha", "O anúncio não está disponível. Você pode começar uma nova sequência", "Pub indisponible pour le moment. Tu peux commencer une nouvelle série"),
  "ЗАДАЧА ДНЯ": ("RETO DIARIO", "DESAFIO DIÁRIO", "DÉFI DU JOUR"),
  "ЛИДЕРЫ": ("LÍDERES", "LÍDERES", "CLASSEMENT"),
  "ОЧКИ": ("PUNTOS", "PONTOS", "POINTS"),
  "СЕРИЯ": ("RACHA", "SEQUÊNCIA", "SÉRIE"),
  "ВОЙТИ": ("ENTRAR", "ENTRAR", "CONNEXION"),
  "Загрузка…": ("Cargando…", "Carregando…", "Chargement…"),
  "Пока пусто — будьте первым!": ("Aún no hay nadie: ¡sé el primero!", "Ainda está vazio — seja o primeiro!", "Encore vide — sois le premier !"),
  "Игрок": ("Jugador", "Jogador", "Joueur"),
  "Вы": ("Tú", "Você", "Toi"),
  "Таблица лидеров — в Яндекс Играх": ("La clasificación está en Yandex Games", "O ranking fica no Yandex Games", "Le classement est sur Yandex Games"),
  "Не удалось загрузить. Проверьте интернет": ("No se pudo cargar. Revisa tu conexión", "Não foi possível carregar. Verifique sua conexão", "Chargement impossible. Vérifie ta connexion"),
  "Войдите, чтобы попасть в таблицу": ("Inicia sesión para entrar en la clasificación", "Entre na conta para aparecer no ranking", "Connecte-toi pour entrer au classement"),
  "Пройдите задачу дня, чтобы попасть в таблицу": ("Resuelve el reto diario para entrar en la clasificación", "Resolva o desafio diário para aparecer no ranking", "Résous le défi du jour pour entrer au classement"),
  "Пройдите уровень, чтобы попасть в таблицу": ("Completa un nivel para entrar en la clasificación", "Conclua um nível para aparecer no ranking", "Termine un niveau pour entrer au classement"),
  "ЕЖЕДНЕВНАЯ ЗАДАЧА ПРОЙДЕНА!": ("¡RETO DIARIO SUPERADO!", "DESAFIO DIÁRIO CONCLUÍDO!", "DÉFI DU JOUR RÉUSSI !"),
  "Серия: %d": ("Racha: %d", "Sequência: %d", "Série : %d"),
  "В МЕНЮ": ("MENÚ", "MENU", "MENU"),
  "УРОВНИ": ("NIVELES", "NÍVEIS", "NIVEAUX"),
  "ДАЛЕЕ": ("SIGUIENTE", "PRÓXIMO", "SUIVANT"),
  "Переиграть уровень": ("Repetir nivel", "Jogar de novo", "Rejouer le niveau"),
  "НАСТРОЙКИ": ("AJUSTES", "AJUSTES", "RÉGLAGES"),
  "ПАУЗА": ("PAUSA", "PAUSA", "PAUSE"),
  "СБРОСИТЬ ПРОГРЕСС?": ("¿BORRAR PROGRESO?", "APAGAR PROGRESSO?", "TOUT EFFACER ?"),
  "ПРОДОЛЖИТЬ": ("CONTINUAR", "CONTINUAR", "CONTINUER"),
  "ГОТОВО": ("LISTO", "PRONTO", "TERMINÉ"),
  "Музыка": ("Música", "Música", "Musique"),
  "Звуки": ("Sonidos", "Sons", "Sons"),
  "Вибрация": ("Vibración", "Vibração", "Vibration"),
  "Сбросить прогресс": ("Borrar progreso", "Apagar progresso", "Effacer la progression"),
  "ОЦЕНИТЬ ИГРУ": ("VALORAR EL JUEGO", "AVALIAR O JOGO", "NOTER LE JEU"),
  "В меню": ("Menú principal", "Menu principal", "Menu principal"),
  "Уровни, звёзды и очки начнутся с нуля. Вернуть их будет нельзя.": ("Niveles, estrellas y puntos volverán a cero. No se puede deshacer.", "Níveis, estrelas e pontos voltarão a zero. Não dá para desfazer.", "Niveaux, étoiles et points repartiront de zéro. Impossible d’annuler."),
  "ОТМЕНА": ("CANCELAR", "CANCELAR", "ANNULER"),
  "СБРОСИТЬ": ("BORRAR", "APAGAR", "EFFACER"),
  "Меньше движения: выкл": ("Reducir movimiento: no", "Reduzir movimento: não", "Moins d’animations : non"),
  "Меньше движения: вкл": ("Reducir movimiento: sí", "Reduzir movimento: sim", "Moins d’animations : oui"),
  "ГЛАВА %d · %s": ("CAPÍTULO %d · %s", "CAPÍTULO %d · %s", "CHAPITRE %d · %s"),
  "ГЛАВА %d": ("CAPÍTULO %d", "CAPÍTULO %d", "CHAPITRE %d"),
  "СУМЕРКИ": ("CREPÚSCULO", "CREPÚSCULO", "CRÉPUSCULE"),
  "ЗВЁЗДЫ": ("ESTRELLAS", "ESTRELAS", "ÉTOILES"),
  "ПОЛНОЧЬ": ("MEDIANOCHE", "MEIA-NOITE", "MINUIT"),
  "ЛУНА": ("LUNA", "LUA", "LUNE"),
  "КОМЕТА": ("COMETA", "COMETA", "COMÈTE"),
  "СИЯНИЕ": ("AURORA", "AURORA", "AURORE"),
  "ТУМАННОСТЬ": ("NEBULOSA", "NEBULOSA", "NÉBULEUSE"),
  "ГАЛАКТИКА": ("GALAXIA", "GALÁXIA", "GALAXIE"),
  "КОСМОС": ("COSMOS", "COSMOS", "COSMOS"),
  "РАССВЕТ": ("AMANECER", "AMANHECER", "AUBE"),
  "Новое: длинные блоки 5 и 10": ("Nuevo: bloques largos de 5 y 10", "Novo: blocos longos de 5 e 10", "Nouveau : longs blocs de 5 et 10"),
  "Новое: большой блок 12": ("Nuevo: bloque grande de 12", "Novo: bloco grande de 12", "Nouveau : grand bloc de 12"),
  "Новое: препятствия": ("Nuevo: obstáculos", "Novo: obstáculos", "Nouveau : obstacles"),
  "Новое: закреплённый блок": ("Nuevo: bloque fijo", "Novo: bloco fixo", "Nouveau : bloc fixe"),
  "Новое: цветные клетки": ("Nuevo: casillas de colores", "Novo: casas coloridas", "Nouveau : cases colorées"),
  "Новое: число «?»": ("Nuevo: el número «?»", "Novo: o número “?”", "Nouveau : le nombre « ? »"),
  "Все новинки вперемешку": ("Todas las novedades mezcladas", "Todas as novidades misturadas", "Toutes les nouveautés mélangées"),
  # --- Только в Godot-версии (в порте убраны, tools/removed_texts.txt) ---
  "Настройки": ("Ajustes", "Ajustes", "Réglages"),
  "Лидеры": ("Clasificación", "Ranking", "Classement"),
  "Пауза": ("Pausa", "Pausa", "Pause"),
  "Число — это размер блока. Перетащи блок на его число": ("El número es el tamaño del bloque. Arrastra cada bloque a su número", "O número é o tamanho do bloco. Arraste cada bloco até o número dele", "Le nombre indique la taille du bloc. Glisse chaque bloc sur son nombre"),
  "Нажми на блок, чтобы повернуть его": ("Toca un bloque para girarlo", "Toque num bloco para girá-lo", "Touche un bloc pour le faire pivoter"),
  "В каждом блоке — ровно одно число": ("Cada bloque cubre exactamente un número", "Cada bloco cobre exatamente um número", "Chaque bloc couvre exactement un nombre"),
  "Блок накрывает одно число, и его размер равен этому числу": ("Un bloque cubre un número y su tamaño es igual a ese número", "Um bloco cobre um número, e seu tamanho é igual a esse número", "Un bloc couvre un nombre, et sa taille est égale à ce nombre"),
  "Блоки не должны накладываться": ("Los bloques no pueden superponerse", "Os blocos não podem se sobrepor", "Les blocs ne peuvent pas se chevaucher"),
  "В блоке должно быть ровно одно число": ("Un bloque debe cubrir exactamente un número", "Um bloco deve cobrir exatamente um número", "Un bloc doit couvrir exactement un nombre"),
  "Здесь нужен блок из %d клеток": ("Aquí hace falta un bloque de %d casillas", "Aqui precisa de um bloco de %d casas", "Ici, il faut un bloc de %d cases"),
  "Эта клетка занята с самого начала": ("Esta casilla está ocupada desde el inicio", "Esta casa está ocupada desde o início", "Cette case est occupée dès le départ"),
  "У тебя одно сердце: ошибка сожжёт его": ("Tienes un corazón: un error lo quemará", "Você tem um coração: um erro vai queimá-lo", "Tu as un cœur : une erreur le brûlera"),
  "У тебя %d сердца: ошибка сжигает одно": ("Tienes %d corazones: cada error quema uno", "Você tem %d corações: cada erro queima um", "Tu as %d cœurs : chaque erreur en brûle un"),
  "У тебя %d сердец: ошибка сжигает одно": ("Tienes %d corazones: cada error quema uno", "Você tem %d corações: cada erro queima um", "Tu as %d cœurs : chaque erreur en brûle un"),
  "Белые плитки — препятствия: на них блок не встанет": ("Las fichas blancas son obstáculos: ahí no cabe ningún bloque", "As peças brancas são obstáculos: nenhum bloco entra nelas", "Les cases blanches sont des obstacles : aucun bloc n’y va"),
  "Серый блок закреплён: строй вокруг него": ("El bloque gris está fijo: construye a su alrededor", "O bloco cinza é fixo: monte ao redor dele", "Le bloc gris est fixe : construis autour"),
  "Цветную клетку накрывает только блок того же цвета": ("Una casilla de color solo admite un bloque del mismo color", "Uma casa colorida só aceita um bloco da mesma cor", "Une case colorée n’accepte qu’un bloc de la même couleur"),
  "«?» — размер неизвестен: подойдёт любой блок, но решение одно": ("«?» oculta el tamaño: puede encajar cualquier bloque, pero solo una opción funciona", "“?” esconde o tamanho: qualquer bloco pode caber, mas só um jeito funciona", "« ? » cache la taille : tout bloc peut aller, mais une seule solution marche"),
  "Этому числу больше негде встать": ("Este número ya no tiene dónde ir", "Este número não tem mais para onde ir", "Ce nombre n’a plus de place"),
  "Этим числам больше негде встать": ("Estos números ya no tienen dónde ir", "Estes números não têm mais para onde ir", "Ces nombres n’ont plus de place"),
  "Так остальные блоки не поместятся": ("Así los demás bloques no cabrán", "Assim os outros blocos não vão caber", "Les autres blocs ne rentreront plus"),
  "Подсказка откроется после просмотра рекламы": ("Mira el anuncio para desbloquear la pista", "Assista ao anúncio para liberar a dica", "Regarde la pub pour débloquer l’indice"),
}
LANGS = ("es", "pt", "fr")
NAMES = {"es": "Spanish", "pt": "Portuguese (Brazil)", "fr": "French"}


def fr_typo(s):
    # Неразрывный пробел перед : ! ? ; и внутри «…» (французская типографика); «%s : …» тоже.
    s = re.sub(r" ([:!?;»])", "\u00a0\\1", s)
    return s.replace("« ", "«\u00a0")


def load_po(fn):
    out, mid, mstr, cur = {}, None, None, None
    for line in open(fn, encoding="utf-8"):
        line = line.strip()
        if line.startswith("msgid "):
            if mid is not None:
                out[mid] = mstr
            mid, mstr, cur = ast.literal_eval(line[6:]), "", "id"
        elif line.startswith("msgstr "):
            mstr, cur = ast.literal_eval(line[7:]), "str"
        elif line.startswith('"'):
            if cur == "id":
                mid += ast.literal_eval(line)
            else:
                mstr += ast.literal_eval(line)
    if mid is not None:
        out[mid] = mstr
    out.pop("", None)
    return out


def po_str(s):
    return '"' + s.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n") + '"'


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
    if bad:
        sys.exit(f"плейсхолдеры не совпадают: {bad}")
    os.makedirs(dst, exist_ok=True)
    for i, lang in enumerate(LANGS):
        lines = ['msgid ""', 'msgstr ""', '"Project-Id-Version: Shikaku Blocks\\n"', '"MIME-Version: 1.0\\n"',
                 '"Content-Type: text/plain; charset=UTF-8\\n"', '"Content-Transfer-Encoding: 8bit\\n"',
                 f'"Language: {lang}\\n"', ""]
        for k in en:  # порядок как в en.po
            v = T[k][i]
            if lang == "fr":
                v = fr_typo(v)
            lines += [f"msgid {po_str(k)}", f"msgstr {po_str(v)}", ""]
        with open(os.path.join(dst, f"{lang}.po"), "w", encoding="utf-8") as f:
            f.write("\n".join(lines))
        print(f"{lang}.po ({NAMES[lang]}): {len(en)} строк")


if __name__ == "__main__":
    main()
