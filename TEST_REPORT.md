# Raport testów: wersja 0.3.0-web (widok izometryczny 2.5D)

Każdy wynik poniżej pochodzi z faktycznego uruchomienia w tym środowisku. Nic nie jest oznaczone jako sprawdzone, jeśli nie zostało uruchomione.

## Środowisko
- Linux, Node.js 22, Google Chrome 153 (headless). Renderowanie na Canvas 2D, rasteryzacja programowa, bez karty graficznej.
- Komenda zbiorcza: `scripts/run_tests.sh`.

## 1. Składnia modułów
`node --check` dla wszystkich modułów w `web/js/` (8 plików składanych przez `tools/build_web.py`: `data.js`, `map.js`, `game.js`, `ai.js`, `art.js`, `render.js`, `ui.js`, `app.js`): **OK**.

## 2. Testy logiki silnika (Node)
`node tests/run_tests.js`: **26 zaliczonych, 0 nieudanych**.

Testy ładują `data.js`, `map.js`, `game.js` i `ai.js`. Moduły grafiki (`art.js`, `render.js`) nie są w nich ładowane; sprawdza je test E2E poniżej.

Zmiana nie dotyka symulacji. `game.js`, `ai.js` i `map.js` nie zmieniły się wcale, a w `data.js` zmienił się tylko numer wersji (`0.2.0` → `0.3.0`).

Obejmują:
- **dane**: kompletność frakcji, jednostek elitarnych i budynków szkoleniowych, poprawność wymagań, identyfikatorów i polskich znaków w UTF-8,
- **mapy**: połączenie baz lądem, złoża i drzewa w zasięgu bazy, A* (droga na pustym polu i omijanie ściany),
- **ekonomię i budowę**: ścinanie drzew, zbiór złota, folwark produkujący żywność, chata zwiększająca podaż, koszty i wymagania budynków,
- **produkcję i walkę**: szkolenie w ratuszu i koszarach, atak piechoty, szarża husarska,
- **AI**: zbiór surowców i budowa wojska w 3 minuty, budowa koszar i kuźni przez AI kozaków w 7 minut, partie AI kontra AI kończące się zwycięzcą (kilka ustawień, do 25 min gry),
- **misję 1**: napad najemników o czasie, zwycięstwo po odparciu napadu i spełnieniu celów, wygrana gracza sterowanego przez AI (samouczek działa).

## 3. Test E2E w prawdziwej przeglądarce
`node tests/browser/e2e_cdp.mjs`: **46 sprawdzeń, 0 nieudanych, 0 błędów JS** i 0 `console.error` w trakcie przebiegu.

Test uruchamia headless Chrome przez Chrome DevTools Protocol. Kliknięcia i klawisze idą jako zdarzenia wejścia (`Input.dispatchMouseEvent`, `Input.dispatchKeyEvent`), pętla klatek działa na prawdziwym `requestAnimationFrame`. Sprawdza:
- menu i ekrany, polski tekst, start potyczki, widoczność HUD, nazwę i kolor frakcji w górnym pasku,
- pętlę klatek w czasie rzeczywistym (próg 20 klatek w 0,7 s) i zgodność HUD z silnikiem,
- **scenę 2.5D**: aktywny renderer Canvas 2D, obecność płótna terenu i narysowanych sprite'ów, odczyt pikseli Ratusza (nie tła),
- **kamerę**: kółko myszy przybliża (rośnie `focus().zoom`), strzałki przesuwają widok,
- zaznaczanie kliknięciem, prostokątem liczonym na ekranie i grupami (Ctrl+1 / 1), czyszczenie zaznaczenia (klik na pusty teren),
- szkolenie jednostki z panelu (kolejka i koszt),
- rozkaz zbierania drewna prawym przyciskiem; drewno rośnie w czasie,
- budowę domu: wybór w panelu, podgląd, klik na mapie, komunikat w logu,
- klawiaturę: strzałki przesuwają widok, Esc czyści zaznaczenie,
- kampanię: start misji 1, wypełnienie celów, 300 s symulacji bez fałszywego końca gry, ekran końca i „Zagraj ponownie”,
- opcje (szybkość przewijania),
- krótkie symulacje 90 s dla kombinacji kozacy/bug, szwedzi/puszcza, moskwa/mazowsze, rz/bug,
- trudne AI: po 400 s symulacji buduje i szkoli w jednym przebiegu.

### Zmiany w teście względem 0.2.0-web
- Usunięto sprawdzenia obrotu kamery (Q/E). Obrotu nie ma.
- Zoom sprawdza się przez `focus().zoom` zamiast odległości 3D.
- Próg klatek przywrócono do 20 w 0,7 s. W 0.2.0 obniżono go do 8, bo WebGL działał programowo. Renderer 2D przechodzi próg 20.
- Usunięto flagi SwiftShader, bo Canvas 2D ich nie potrzebuje.

## 4. Błędy znalezione i naprawione w tej zmianie
- **Zaznaczanie prostokątem nie zaznaczało jednostek** (0 jednostek w teście). Porównywano prostokąt ekranu z prostokątem w świecie, a w rzucie izometrycznym prostokąt ekranu jest rombem w świecie. Naprawiono: zaznaczenie sprawdza pozycje obiektów na ekranie. Pierwszy przebieg E2E wykrył to, a drugi scenariusz budowy, który zależał od zaznaczenia, też się nie powiódł.
- **Jednostki stojące za Ratuszem były niewidoczne**: dach je przykrywał, a gracz nie wiedział, gdzie są jego pracownicy. Dodano dorysowanie takich jednostek na wierzchu, półprzezroczyście. Sprawdzono na zrzucie po budowie.

## 5. Ocena wizualna
Zrzuty oglądano ręcznie, bo test E2E nie ocenia wyglądu. Obejrzano: start gry, zbieranie, budowę (z jednostkami za dachem), misję z wrogiem, podgląd budowy (czerwony przy kolizji z Ratuszem) i arkusz wszystkich sprite'ów: jednostki czterech frakcji, budynki, drzewa i złoża.

Wnioski:
- Frakcje różnią się kolorem płaszcza, nakryciem głowy i kolorem dachu budynków: czerwony Rzeczpospolita, niebieski Kozacy, granatowy Szwedzi, zielony Moskwa.
- Husaria ma skrzydła, a artyleria obsługę przy lawecie. Jednostki da się odróżnić po sylwetce.
- Słabości: rusztowanie na budowie przypomina płot, postacie są małe przy zbliżeniu, cienie są plamami.

Zmiany po przeglądzie zrzutów: dodano kontrast przycisków i cień tekstu w pasku górnym, złotą ramkę minimapy, znacznik frakcji w górnym pasku.

## 6. Czas
Pomiary z jednej przeglądarki w headless Chrome, na rasteryzacji programowej. To nie benchmark i nie mówi nic pewnego o wydajności na sprzęcie gracza.

Symulacja (bez zmian względem 0.1.0 i 0.2.0):
- 400 s symulacji, AI trudny: **182 ms**.
- 90 s symulacji, cztery kombinacje frakcji i map: **32–66 ms** każda.

Rysowanie, Canvas 2D, płótno 1280×632:
- start rozgrywki na mapie 52×38 (malowanie terenu i obiektów startowych): **ok. 490 ms**,
- pierwsza klatka (generowanie sprite'ów): **ok. 65 ms**,
- ustalona klatka, 256 obiektów na mapie tuż po starcie: **ok. 2,5 ms** czasu JavaScript jednego wywołania `draw`; pierwsza klatka po 300 s symulacji: ok. 4,5 ms,
- ta sama scena z wymuszoną synchronizacją z rasteryzatorem (`readPixels`): **ok. 12 ms** dla 214 obiektów, 22 jednostek i zoomu 1.

Nie mierzono na prawdziwej karcie graficznej ani na prawdziwym ekranie. Pełna klatka z synchronizacją (ok. 12 ms) mieści się w budżecie 16 ms dla 60 klatek na sekundę, ale tylko w tym środowisku, bez karty graficznej.

## 7. Czego testy nie obejmują
- **Wyglądu na prawdziwym ekranie gracza.** Zrzuty pochodzą z programowego rasteryzatora.
- **Płynności na słabym sprzęcie i na ekranach HiDPI.** Płótno nie jest skalowane do gęstości pikseli.
- **Ścieżki bez Canvas 2D.** Komunikat w menu, gdy kontekst 2D nie działa, nie jest testowany.
- **Dokładności wyboru na krawędziach sprite'ów.** Wybór sprawdza maskę alfa i prostokąt, ale nie ma testu, który by to mierzył.
- **Przeglądarek innych niż Chrome 153** (Firefox, Safari, Edge).
- **Ręcznej gry w misji 1 od początku do zwycięstwa.** Zwycięstwo jest sprawdzone w testach logiki, a gracz był w nich sterowany przez skrypt.
- Misji 2–8, bo nie są jeszcze grywalne.
- Dotyku, urządzeń mobilnych, długich gier (ponad godzinę gry) i dźwięku, którego nie ma.
- Wersji desktopowej (Stratagus): nie zbudowana, patrz KNOWN_ISSUES.md.
- Kościołów i zamków: nie ma ich w grze, więc nie ma czego testować.
