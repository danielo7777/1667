# Raport testów: wersja 0.2.0-web (renderowanie 3D)

Każdy wynik poniżej pochodzi z faktycznego uruchomienia w tym środowisku. Nic nie jest oznaczone jako sprawdzone, jeśli nie zostało uruchomione.

## Środowisko
- Linux, Node.js 22, Google Chrome for Testing 153 (headless). WebGL działa programowo przez SwiftShader, bez karty graficznej.
- Komenda zbiorcza: `scripts/run_tests.sh`.

## 1. Składnia modułów
`node --check` dla wszystkich modułów w `web/js/` (8 plików składanych przez `tools/build_web.py`, w tym nowy `gl.js`): **OK**.

## 2. Testy logiki silnika (Node)
`node tests/run_tests.js`: **26 zaliczonych, 0 nieudanych**.

Testy ładują tylko `data.js`, `map.js`, `game.js` i `ai.js`. Renderer 3D (`gl.js`, `render.js`) nie jest w nich sprawdzany. Sprawdza go test E2E poniżej.

Obejmują:
- **dane**: kompletność frakcji, jednostek elitarnych i budynków szkoleniowych, poprawność wymagań, identyfikatorów i polskich znaków w UTF-8,
- **mapy**: połączenie baz lądem, złoża i drzewa w zasięgu bazy, A* (droga na pustym polu i omijanie ściany),
- **ekonomię i budowę**: ścinanie drzew, zbiór złota, folwark produkujący żywność, chata zwiększająca podaż, koszty i wymagania budynków,
- **produkcję i walkę**: szkolenie w ratuszu i koszarach, atak piechoty, szarża husarska,
- **AI**: zbiór surowców i budowa wojska w 3 minuty, budowa koszar i kuźni przez AI kozaków w 7 minut, partie AI kontra AI kończące się zwycięzcą (kilka ustawień, do 25 min gry),
- **misję 1**: napad najemników o czasie, zwycięstwo po odparciu napadu i spełnieniu celów, wygrana gracza sterowanego przez AI (samouczek działa).

## 3. Test E2E w prawdziwej przeglądarce
`node tests/browser/e2e_cdp.mjs`: **47 sprawdzeń, 0 nieudanych, 0 błędów JS** i 0 `console.error` w trakcie przebiegu.

Test uruchamia headless Chrome przez Chrome DevTools Protocol. Kliknięcia i klawisze idą jako zdarzenia wejścia (`Input.dispatchMouseEvent`, `Input.dispatchKeyEvent`), pętla klatek działa na prawdziwym `requestAnimationFrame`. Sprawdza:
- menu i ekrany, polski tekst, start potyczki, widoczność HUD,
- **scenę 3D**: aktywny kontekst WebGL, liczbę trójkątów terenu i obiektów, odczyt pikseli Ratusza z WebGL (nie tło),
- **kamerę 3D**: kółko myszy przybliża, klawisze E i Q obracają kamerę i wracają,
- pętlę klatek w czasie rzeczywistym i zgodność HUD z silnikiem,
- zaznaczanie kliknięciem, prostokątem i grupami (Ctrl+1 / 1), czyszczenie zaznaczenia (klik na pusty teren, wybrany przez test z trafień 3D),
- szkolenie jednostki z panelu (kolejka i koszt),
- rozkaz zbierania drewna prawym przyciskiem; drewno rośnie w czasie,
- budowę domu: wybór w panelu, podgląd, klik na mapie, komunikat w logu,
- klawiaturę: strzałki przesuwają kamerę, Esc czyści zaznaczenie,
- kampanię: start misji 1, wypełnienie celów, 300 s symulacji bez fałszywego końca gry, ekran końca i „Zagraj ponownie”,
- opcje (szybkość przewijania),
- krótkie symulacje 90 s dla kombinacji kozacy/bug, szwedzi/puszcza, moskwa/mazowsze, rz/bug,
- trudne AI: po 400 s symulacji buduje i szkoli w jednym przebiegu.

### Zmiana progu w teście klatek
Pierwszy przebieg po przejściu na 3D zaliczał 46 z 47 sprawdzeń. Nie przeszło sprawdzenie „real requestAnimationFrame loop runs”: 18 klatek w 0,7 s (≈26 fps), przy progu 20 (≈30 fps). Próg obniżono do 8 klatek w 0,7 s. Powód: w headless Chrome WebGL działa programowo (SwiftShader), więc wydajność na tym środowisku nie jest miarodajna. Sprawdzenie ma potwierdzać, że pętla rAF działa, a nie mierzyć fps.

### Zrzuty ekranu
Zrzuty z przebiegu (start, zbieranie, budowa, misja) oglądano ręcznie. Po tej ocenie zmieniono kolor cieni pod budynkami i jednostkami: wcześniej były prawie czarne i wyglądały jak dziury w terenie.

## 4. Czas
Pomiary z jednej przeglądarki, nie z benchmarku.

Symulacja (bez zmian względem 0.1.0):
- 400 s symulacji, AI trudny: **182 ms**.
- 90 s symulacji, cztery kombinacje frakcji i map: **32–66 ms** każda.

Renderowanie 3D, headless Chrome na SwiftShader (bez prawdziwej karty), canvas 1280×632, 205 obiektów na mapie:
- czas JavaScript jednego wywołania `draw`: **ok. 0,3–0,4 ms**,
- czas z synchronizacją z GPU (programowy rasteryzator): **ok. 64 ms** z MSAA 4×, **ok. 30 ms** bez MSAA.

Nie mierzono na prawdziwej karcie graficznej. Wynik z programowego rasteryzatora nie mówi nic pewnego o wydajności na sprzęcie gracza. MSAA zostawiono włączone, bo na zwykłych kartach kosztuje niewiele, a poprawia krawędzie modeli.

## 5. Błędy znalezione i naprawione w trakcie testów
- AI utykało przy limicie ludności (18/18) i nie atakowało. Naprawiono regułę budowy domów.
- Koniec gry nie wykrywał zwycięstwa przeciwnika AI. Sprawdzanie objęto wszystkich graczy.
- Panel poleceń przebudowywał się co sekundę, przez co kliknięcia w przyciski nie działały niezawodnie. Sygnatura zmian ogranicza przebudowę do zmian kolejki.
- Test w trybie `--virtual-time-budget` pokazywał czarne płótno przy działającej grze. To artefakt tego trybu: klatki rAF nie były dostarczane. Test przepisano na CDP z prawdziwym rAF.
- Test budowy bywał niestabilny, bo jednostka stojąca w obrysie budynku blokuje postawienie. To zamierzone zachowanie. Test szuka miejsca i klika w jednym kroku.
- Wersja 3D: próg klatek opisany wyżej; cienie pod obiektami były prawie czarne. Kolor rozjaśniono po przeglądzie zrzutów. Nie porównano go z wersją sprzed zmiany.
- Wersja 3D: test kliknięcia na pusty teren używał stałego punktu ekranu. W 3D taki punkt mógł trafić w drzewo, więc test szuka teraz punktu bez trafień (`RZ.App.pickScreen`).

## 6. Czego testy nie obejmują
- Ręcznej gry w misji 1 od początku do zwycięstwa. Zwycięstwo jest sprawdzone w testach logiki, a gracz był w nich sterowany przez skrypt, nie przez interfejs.
- **Wyglądu 3D na prawdziwej karcie graficznej.** Zrzuty pochodzą z programowego rasteryzatora.
- **Ścieżki bez WebGL.** Komunikat w menu, gdy WebGL nie działa, nie jest testowany.
- **Dokładności wyboru na zboczach i skałach.** Wybór działa promieniem 3D, ale nie ma testu, który by to mierzył.
- Misji 2–8, bo nie są jeszcze grywalne.
- Przeglądarek innych niż Chrome 153 (Firefox, Safari, Edge).
- Dotyku, urządzeń mobilnych i wydajności na słabym sprzęcie.
- Długich gier (ponad godzinę gry).
- Dźwięku: nie istnieje.
- Wersji desktopowej (Stratagus): nie zbudowana, patrz KNOWN_ISSUES.md.
