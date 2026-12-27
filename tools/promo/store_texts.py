# -*- coding: utf-8 -*-
"""Тексты страницы игры в консоли Яндекс Игр для es / pt / fr (сессия 27), de / it (сессия 30) и их проверка.
Источник правды — этот файл; для людей те же тексты лежат в promo/STORE_TEXTS_es_pt_fr.txt и promo/STORE_TEXTS_de_it.txt
(--txt de,it — напечатать блок для людей).
Проверка (как Godot tools/promo_check.py, пункты 1–4): длины консоли (перевод строки — два знака), числа, абзацы, пункты и
шаги — как в en из Godot docs/PROMO.md; механики, термины, поворот нажатием и правило трёх звёзд — словами перевода игры;
без капса, ссылок, двойных пробелов; во французском — неразрывные пробелы перед : ! ? ; и внутри « ».
Запуск из корня порта:  python3 tools/promo/store_texts.py   (нужен распакованный исходник Godot в GODOT_SRC)
"""
import os, re, sys, unicodedata
PORT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
NB = "\u00a0"
T = {}
T["es"] = dict(
name="Bloques por números",
seo="Bloques por números es un rompecabezas de lógica relajante. Llena el tablero para que cada número sea un bloque de su tamaño. 500 niveles y un reto diario.",
about="""Bloques por números es un rompecabezas de lógica relajante que une el shikaku japonés y los puzles de bloques. Te ayuda a desconectar y entrena la lógica y la atención.

Cada número del tablero es el tamaño de un bloque: un 2 necesita un bloque de dos casillas, un 6, uno de seis. Arrastra y gira los bloques hasta llenar el tablero. Empezar es fácil, y cada nivel es un pequeño acertijo.

Características:
• 500 niveles con una sola solución: pura lógica, sin adivinar.
• El tablero crece de 4×4 a 7×8 y la dificultad sube por oleadas.
• 10 capítulos con colores y reglas nuevas: obstáculos, un bloque fijo, casillas de colores y el número «?».
• Un reto diario, el mismo para todos. ¡Mantén tu racha!
• Clasificaciones de puntos y de rachas.
• 3 estrellas por resolver un nivel sin errores ni pistas.
• Los errores queman corazones. ¿Te atascas? Usa una pista.
• Juega en el móvil o en el ordenador: tu progreso se guarda.

¡Coloca tu primer bloque y pon a prueba tu lógica!""",
short="Cada número es el tamaño de un bloque. ¡Llena todo el tablero!",
howto="""Llena todo el tablero con bloques.

1. Un número del tablero es el tamaño de un bloque: un 4 necesita un bloque de cuatro casillas.
2. Cada bloque cubre exactamente un número.
3. Toca un bloque para girarlo. Arrastra el bloque a su número.
4. Un error quema un corazón y el bloque vuelve a su sitio. ¿Te atascas? Usa una pista.
5. Resuelve un nivel sin errores ni pistas para conseguir 3 estrellas.""")
T["pt"] = dict(
name="Blocos por números",
seo="Blocos por números é um quebra-cabeça de lógica relaxante. Preencha o tabuleiro: cada número vira um bloco do seu tamanho. 500 níveis e um desafio diário.",
about="""Blocos por números é um quebra-cabeça de lógica relaxante em que o clássico shikaku japonês encontra um jogo de blocos. Ajuda a relaxar e treina a lógica e a atenção.

Cada número do tabuleiro é o tamanho de um bloco: um 2 pede um bloco de duas casas, um 6, um de seis. Arraste e gire os blocos até preencher o tabuleiro. Começar é fácil, e cada nível é um pequeno enigma.

Recursos:
• 500 níveis com uma única solução: pura lógica, sem chutes.
• O tabuleiro cresce de 4×4 até 7×8; a dificuldade sobe em ondas, com pausas.
• 10 capítulos com cores próprias e regras novas: obstáculos, um bloco fixo, casas coloridas e o número “?”.
• Um desafio diário, igual para todos. Mantenha sua sequência!
• Rankings de pontos e de sequências.
• 3 estrelas por resolver um nível sem erros nem dicas.
• Erros queimam corações. Travou? Use uma dica.
• Jogue no celular ou no computador: seu progresso fica salvo.

Coloque o primeiro bloco e veja quantos níveis você resolve sem dicas!""",
short="Cada número é o tamanho de um bloco. Preencha todo o tabuleiro!",
howto="""Preencha todo o tabuleiro com blocos.

1. Um número no tabuleiro é o tamanho de um bloco: um 4 pede um bloco de quatro casas.
2. Cada bloco cobre exatamente um número.
3. Toque num bloco para girá-lo. Arraste o bloco até o número dele.
4. Um erro queima um coração, e o bloco volta. Travou? Use uma dica.
5. Resolva um nível sem erros nem dicas para ganhar 3 estrelas.""")
T["fr"] = dict(
name="Blocs par numéros",
seo="Blocs par numéros est un casse-tête logique apaisant. Remplis la grille pour que chaque nombre devienne un bloc de sa taille. 500 niveaux et un défi du jour.",
about=f"""Blocs par numéros est un casse-tête logique et apaisant qui marie le shikaku japonais et les jeux de blocs. Il détend et entraîne logique et attention.

Chaque nombre de la grille indique la taille d’un bloc{NB}: un 2 demande un bloc de deux cases, un 6, de six cases. Glisse et fais pivoter les blocs pour remplir la grille. Facile à prendre en main, chaque niveau est une petite énigme.

Points forts{NB}:
• 500 niveaux, chacun avec une seule solution{NB}: logique pure, sans deviner.
• La grille passe de 4×4 à 7×8 et la difficulté monte par vagues.
• 10 chapitres aux nouvelles couleurs et règles{NB}: obstacles, bloc fixe, cases colorées et le nombre «{NB}?{NB}».
• Un défi du jour, le même pour tous. Garde ta série{NB}!
• Classements des points et des séries.
• 3 étoiles pour un niveau sans erreur ni indice.
• Les erreurs brûlent des cœurs. Bloqué{NB}? Prends un indice.
• Joue sur mobile ou ordinateur{NB}: ta progression est sauvegardée.

Pose ton premier bloc et mets ta logique à l’épreuve{NB}!""",
short=f"Chaque nombre est la taille d’un bloc. Remplis toute la grille{NB}!",
howto=f"""Remplis toute la grille avec des blocs.

1. Un nombre sur la grille indique la taille d’un bloc{NB}: un 4 demande un bloc de quatre cases.
2. Chaque bloc couvre exactement un nombre.
3. Touche un bloc pour le faire pivoter. Glisse le bloc sur son nombre.
4. Une erreur brûle un cœur, et le bloc revient. Bloqué{NB}? Prends un indice.
5. Réussis un niveau sans erreur ni indice pour obtenir 3 étoiles.""")
# --- Сессия 30: немецкий (de) и итальянский (it). Термины — как в переводе игры (tools/i18n_de_it.py):
# de «Spielfeld» (поле) / «Feld» (клетка), «Level», «Tagesrätsel», «Serie», «Tipp», «Herz», на «du», кавычки „?“;
# it «griglia» / «casella», «livello», «sfida del giorno», «serie», «suggerimento», «cuore», на «tu», «?» в ёлочках.
T["de"] = dict(
name="Blöcke nach Zahlen",
seo="Blöcke nach Zahlen ist ein entspannendes Logikrätsel. Fülle das Spielfeld so, dass jede Zahl zu einem Block ihrer Größe wird. 500 Level und ein Tagesrätsel.",
about="""Blöcke nach Zahlen ist ein entspannendes Logikrätsel, in dem japanisches Shikaku auf Blockpuzzles trifft. Dabei trainierst du Logik und Konzentration.

Jede Zahl auf dem Spielfeld ist die Größe eines Blocks: Eine 2 braucht einen Block aus zwei Feldern, eine 6 einen aus sechs. Ziehe und drehe die Blöcke, bis das Spielfeld voll ist. Leicht zu lernen, und jedes Level ist ein kleines Rätsel.

Highlights:
• 500 Level mit nur einer Lösung: reine Logik, kein Raten.
• Das Spielfeld wächst von 4×4 auf 7×8, die Schwierigkeit steigt in Wellen.
• 10 Kapitel mit neuen Farben und Regeln: Hindernisse, ein fester Block, farbige Felder und die Zahl „?“.
• Ein Tagesrätsel, für alle gleich. Halte deine Serie!
• Bestenlisten für Punkte und Serien.
• 3 Sterne für ein Level ohne Fehler und Tipps.
• Fehler kosten Herzen. Du steckst fest? Nimm einen Tipp.
• Spiele auf Handy oder Computer: Dein Fortschritt wird gespeichert.

Setze deinen ersten Block und stell deine Logik auf die Probe!""",
short="Jede Zahl ist die Größe eines Blocks. Fülle das ganze Spielfeld!",
howto="""Fülle das ganze Spielfeld mit Blöcken.

1. Eine Zahl auf dem Spielfeld ist die Größe eines Blocks: Eine 4 braucht einen Block aus vier Feldern.
2. Jeder Block deckt genau eine Zahl ab.
3. Tippe auf einen Block, um ihn zu drehen. Zieh den Block auf seine Zahl.
4. Ein Fehler kostet ein Herz, und der Block kehrt zurück. Du steckst fest? Nimm einen Tipp.
5. Schaffe ein Level ohne Fehler und Tipps, um 3 Sterne zu bekommen.""")
T["it"] = dict(
name="Blocchi per numeri",
seo="Blocchi per numeri è un rompicapo logico rilassante. Riempi la griglia: ogni numero diventa un blocco della sua dimensione. 500 livelli e una sfida del giorno.",
about="""Blocchi per numeri è un rompicapo logico rilassante in cui lo shikaku giapponese incontra i puzzle a blocchi. Allena logica e attenzione.

Ogni numero sulla griglia è la dimensione di un blocco: un 2 richiede un blocco di due caselle, un 6 uno di sei. Trascina e ruota i blocchi finché la griglia è piena. Iniziare è facile e ogni livello è un piccolo enigma.

Caratteristiche:
• 500 livelli, ognuno con una sola soluzione: pura logica, niente tentativi.
• La griglia cresce da 4×4 a 7×8 e la difficoltà sale a ondate.
• 10 capitoli con nuovi colori e regole: ostacoli, un blocco fisso, caselle colorate e il numero «?».
• Una sfida del giorno, uguale per tutti. Non interrompere la serie!
• Classifiche per punti e per serie.
• 3 stelle per un livello senza errori né suggerimenti.
• Ogni errore costa un cuore. Bloccato? Usa un suggerimento.
• Gioca su telefono o computer: i tuoi progressi vengono salvati.

Piazza il tuo primo blocco e metti alla prova la tua logica!""",
short="Ogni numero è la dimensione di un blocco. Riempi tutta la griglia!",
howto="""Riempi tutta la griglia con i blocchi.

1. Un numero sulla griglia è la dimensione di un blocco: un 4 richiede un blocco di quattro caselle.
2. Ogni blocco copre esattamente un numero.
3. Tocca un blocco per ruotarlo. Trascina il blocco sul suo numero.
4. Un errore costa un cuore e il blocco torna indietro. Bloccato? Usa un suggerimento.
5. Completa un livello senza errori né suggerimenti per ottenere 3 stelle.""")
LIMITS = dict(name=50, seo=160, about=1000, short=70, howto=1000)


def main():
    md = open(os.path.join(os.environ.get('GODOT_SRC', '/tmp/src/shikaku_blocks-main'), 'docs/PROMO.md'), encoding='utf-8').read()
    F = {'name': 'Название', 'seo': 'Описание для SEO', 'about': 'Об игре', 'short': 'Короткое описание', 'howto': 'Как играть'}
    en = {k: re.search(r"^### en · %s\n```text\n(.*?)\n```" % re.escape(v), md, re.M | re.S).group(1) for k, v in F.items()}
    low = lambda s: unicodedata.normalize('NFC', s).replace('\u00a0', ' ').replace('\u202f', ' ').lower()
    nums = lambda s: sorted(re.findall(r"\d+", s))
    MECH = {'es': ['obstáculos', 'bloque fijo', 'casillas de colores', 'el número «?»'],
            'pt': ['obstáculos', 'bloco fixo', 'casas coloridas', 'o número “?”'],
            'fr': ['obstacles', 'bloc fixe', 'cases colorées', 'le nombre « ? »'],
            'de': ['Hindernisse', 'fester Block', 'farbige Felder', 'die Zahl „?“'],
            'it': ['ostacoli', 'blocco fisso', 'caselle colorate', 'il numero «?»']}
    TERMS = {'es': ['pista', 'corazon', 'reto diario', 'racha', 'casilla'], 'pt': ['dica', 'cora', 'desafio diário', 'sequência', 'casas'],
             'fr': ['indice', 'cœur', 'défi du jour', 'série', 'case'],
             'de': ['Tipp', 'Herz', 'Tagesrätsel', 'Serie', 'Feld'], 'it': ['suggeriment', 'cuore', 'sfida del giorno', 'serie', 'casell']}
    ROT = {'es': 'Toca un bloque para girarlo', 'pt': 'Toque num bloco para girá-lo', 'fr': 'Touche un bloc pour le faire pivoter',
           'de': 'Tippe auf einen Block, um ihn zu drehen', 'it': 'Tocca un blocco per ruotarlo'}
    STAR = {'es': 'sin errores ni pistas', 'pt': 'sem erros nem dicas', 'fr': 'sans erreur ni indice', 'de': 'ohne Fehler und Tipps', 'it': 'senza errori né suggerimenti'}
    TOOL = lambda l: 'tools/i18n_de_it.py' if l in ('de', 'it') else 'tools/i18n_es_pt_fr.py'  # сессия 30
    i18n = {l: open(os.path.join(PORT, f'src/i18n/{l}.js'), encoding='utf-8').read() + open(os.path.join(PORT, TOOL(l)), encoding='utf-8').read() for l in T}
    bad = []
    for l, d in T.items():
        for k, lim in LIMITS.items():
            n = len(d[k]) + d[k].count('\n')
            if n > lim: bad.append(f'{l} {k}: {n} > {lim}')
            s = d[k]
            if k != 'name' and nums(s) != nums(en[k]): bad.append(f'{l} {k}: числа {nums(s)} != en {nums(en[k])}')
            for what, rx in (('абзацев', r"\n\s*\n"), ('пунктов', r"^• "), ('шагов', r"^\d+\. ")):
                if len(re.findall(rx, s, re.M)) != len(re.findall(rx, en[k], re.M)): bad.append(f'{l} {k}: {what} не как в en')
            caps = [w for w in re.findall(r"[^\W\d_]{4,}", s) if w.isupper()]
            if caps: bad.append(f'{l} {k}: капс {caps}')
            if '  ' in s or s != s.strip() or re.search(r'https?://|www\.', s): bad.append(f'{l} {k}: пробелы/ссылки')
        ab, how = low(d['about']), low(d['howto'])
        for m in MECH[l]:
            if low(m) not in ab: bad.append(f'{l}: механика «{m}» не в «Об игре»')
            if low(m) not in low(i18n[l]): bad.append(f'{l}: механика «{m}» не из игры')
        for t in TERMS[l]:
            if low(t) not in low(i18n[l]): bad.append(f'{l}: термин «{t}» не из игры')
            if low(t) not in ab + how: bad.append(f'{l}: термин «{t}» не в тексте')
        if low(ROT[l]) not in how or low(ROT[l]) not in low(i18n[l]): bad.append(f'{l}: поворот нажатием не словами обучения')
        if low(STAR[l]) not in how or low(STAR[l]) not in ab: bad.append(f'{l}: правило 3 звёзд')
        if l == 'fr':
            for k, s in d.items():
                for m in re.finditer(r"(?<=[^\s\u00a0«])[:!?;»]|«(?=[^\u00a0])", s):
                    if s[m.start()] == '«' or s[m.start()-1] != '\u00a0': bad.append(f'fr {k}: нет неразрывного пробела у «{s[max(0,m.start()-8):m.start()+2]}»')
    print('\n'.join(bad) if bad else 'проверка текстов es/pt/fr/de/it: ок')
    for l, d in T.items():
        print(l + ": " + ", ".join(f"{k} {len(d[k]) + d[k].count(chr(10))}/{lim}" for k, lim in LIMITS.items()))
    return 1 if bad else 0


FIELDS = [('name', 'Название'), ('seo', 'Описание для SEO'), ('about', 'Об игре'), ('short', 'Короткое описание'),
          ('howto', 'Как играть')]


def txt(langs):  # сессия 30: блок для людей (promo/STORE_TEXTS_<langs>.txt), поле за полем
    out = []
    for l in langs:
        for k, title in FIELDS:
            out += [f'=== {l} · {title} ({len(T[l][k]) + T[l][k].count(chr(10))}/{LIMITS[k]}) ===', T[l][k], '']
    return '\n'.join(out)


if __name__ == "__main__":
    if '--txt' in sys.argv:
        print(txt(sys.argv[sys.argv.index('--txt') + 1].split(',')))
        sys.exit(0)
    sys.exit(main())
