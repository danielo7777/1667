# Wydanie 0.2.0-web (renderowanie 3D)

## Co się zmieniło
- **Grafika 3D w przeglądarce.** Świat renderuje WebGL: teren z wysokościami i kolorami, jednostki, budynki, drzewa i złoża złożone z prymitywów 3D, cieniowanie z jednym źródłem światła.
- **Kamera 3D.** Kółko myszy przybliża i oddala. Q i E obracają kamerę. Strzałki i krawędź ekranu przesuwają ją po terenie.
- **Mgła wojny w 3D.** Nieodkryte tereny są czarne, odkryte, ale poza zasięgiem, są przyciemnione.
- **Oznaczenia i paski** zdrowia, postępu budowy i kolejki rysowane są na ekranie nad obiektami. Podgląd budowy i prostokąt zaznaczania też są w nakładce 2D.
- **Minimapa** pokazuje prostokąt obejmujący widok kamery, przycięty do granic mapy.
- **Bez zmian w zasadach gry.** Symulacja, balans, dane jednostek i budynków, AI i teksty interfejsu nie zostały zmienione.

## Wymagania
- Przeglądarka z obsługą **WebGL**. Bez WebGL po kliknięciu „Rozpocznij bitwę” pojawia się komunikat w menu (zobacz KNOWN_ISSUES.md).

## Jakość
- 26 testów logiki w Node: zaliczone.
- 47 sprawdzeń E2E w headless Chrome: zaliczone, bez błędów JS. Dodano sprawdzenia sceny 3D, zoomu i obrotu kamery.
- Próg liczby klatek w teście E2E obniżono z 20 do 8 w 0,7 s, bo headless Chrome renderuje WebGL programowo. Szczegóły w TEST_REPORT.md.
- Wyglądu 3D nie sprawdzono na prawdziwej karcie graficznej.

## Czego w tym wydaniu nie ma
- Wersji desktopowej na Stratagus ani paczki Windows (KNOWN_ISSUES.md, punkt 1 i 2).
- Dźwięku, zapisu gry i misji 2–8.
- Cieni i modeli z plików. Modele są proceduralne.

## Znane problemy
Pełna lista w KNOWN_ISSUES.md.

---

# Wydanie 0.1.0-web (wersja przeglądarkowa, wersja podglądowa)

## Co było w wydaniu
- Wersja przeglądarkowa w jednym pliku: `dist/index.html`, bez serwera i bez połączenia z siecią.
- **Potyczka**: 4 frakcje (Rzeczpospolita, Kozacy, Szwedzi, Wojska moskiewskie), 3 mapy (Mazowieckie pola, Przeprawa przez Bug, Lasy Podlasia), 3 poziomy AI (łatwy, normalny, trudny).
- **Kampania**: misja 1 „Popioły Mazowsza”. Misje 2–8 są opisane, ale jeszcze nie grywalne.
- Ekonomia (złoto, drewno, żywność, limit ludności), produkcja z kolejkami, technologie w Kuźni, mgła wojny, minimapa, zaznaczanie grup, rozkazy kontekstowe.
- Renderowanie 2D na Canvas (zastąpione w 0.2.0-web).
- Sterowanie opisane w CONTROLS.md.

## Jakość w tamtym wydaniu
- 26 testów logiki w Node: zaliczone.
- 42 sprawdzenia E2E w headless Chrome 153: zaliczone, bez błędów JS.
