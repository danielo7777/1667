# Raport testów: wersja 0.1.0-web

Każdy wynik poniżej pochodzi z faktycznego uruchomienia w tym środowisku. Nic nie jest oznaczone jako sprawdzone, jeśli nie zostało uruchomione.

## Środowisko
- Linux, Node.js v22.23.4, Google Chrome for Testing 153.0.8010.12 (headless).
- Komenda zbiorcza: `scripts/run_tests.sh`.

## 1. Składnia modułów
`node --check` dla wszystkich 7 plików w `web/js/`: **OK**.

## 2. Testy logiki silnika (Node)
`node tests/run_tests.js`: **26 zaliczonych, 0 nieudanych**, około 4 s.

Obejmują:
- **dane**: kompletność frakcji, jednostek elitarnych i budynków szkoleniowych, poprawność wymagań, identyfikatorów i polskich znaków w UTF-8,
- **mapy**: połączenie baz lądem, złoża i drzewa w zasięgu bazy, A* (droga na pustym polu i omijanie ściany),
- **ekonomię i budowę**: ścinanie drzew, zbiór złota, folwark produkujący żywność, chata zwiększająca podaż, koszty i wymagania budynków,
- **produkcję i walkę**: szkolenie w ratuszu i koszarach, atak piechoty, szarża husarska,
- **AI**: zbiór surowców i budowa wojska w 3 minuty, budowa koszar i kuźni przez AI kozaków w 7 minut, partie AI kontra AI kończące się zwycięzcą (kilka ustawień, do 25 min gry),
- **misję 1**: napad najemników o czasie, zwycięstwo po odparciu napadu i spełnieniu celów, wygrana gracza sterowanego przez AI (samouczek działa).

## 3. Test E2E w prawdziwej przeglądarce
`node tests/browser/e2e_cdp.mjs`: **42 sprawdzenia, 0 nieudanych, 0 błędów JS** i 0 `console.error` w trakcie przebiegu.

Test uruchamia headless Chrome przez Chrome DevTools Protocol. Kliknięcia i klawisze idą jako zdarzenia wejścia (`Input.dispatchMouseEvent`, `Input.dispatchKeyEvent`), pętla klatek działa na prawdziwym `requestAnimationFrame`. Sprawdza:
- menu i ekrany, polski tekst, start potyczki, widoczność HUD,
- pętlę klatek w czasie rzeczywistym i zgodność HUD z silnikiem,
- zaznaczanie kliknięciem, prostokątem i grupami (Ctrl+1 / 1), czyszczenie zaznaczenia,
- szkolenie jednostki z panelu (kolejka i koszt),
- rozkaz zbierania drewna prawym przyciskiem; drewno rośnie w czasie,
- budowę domu: wybór w panelu, podgląd, klik na mapie, komunikat w logu,
- klawiaturę: strzałki przesuwają kamerę, Esc czyści zaznaczenie,
- że canvas faktycznie maluje teren pod Ratuszem (odczyt pikseli),
- kampanię: start misji 1, wypełnienie celów, 300 s symulacji bez fałszywego końca gry, ekran końca i „Zagraj ponownie”,
- opcje (szybkość przewijania),
- krótkie symulacje 90 s dla kombinacji kozacy/bug, szwedzi/puszcza, moskwa/mazowsze, rz/bug,
- trudne AI: po 400 s symulacji buduje (16 budynków) i szkoli (23 jednostki) w jednym przebiegu.

Zrzuty ekranu z przebiegu (menu, zbieranie, budowa, misja, koniec gry) są oglądane ręcznie. Ocena wizualna jest więc tylko na headless Chrome, nie na ekranie użytkownika.

## 4. Czas symulacji
Pomiary z jednej przeglądarki, nie z benchmarku:
- 400 s symulacji, AI trudny: **182 ms**.
- 90 s symulacji, cztery kombinacje frakcji i map: **32–66 ms** każda.

## 5. Błędy znalezione i naprawione w trakcie testów
- AI utykało przy limicie ludności (18/18) i nie atakowało. Naprawiono regułę budowy domów.
- Koniec gry nie wykrywał zwycięstwa przeciwnika AI. Sprawdzanie objęto wszystkich graczy.
- Panel poleceń przebudowywał się co sekundę, przez co kliknięcia w przyciski nie działały niezawodnie. Sygnatura zmian ogranicza przebudowę do zmian kolejki.
- Test w trybie `--virtual-time-budget` pokazywał czarne płótno przy działającej grze. To artefakt tego trybu: klatki rAF nie były dostarczane. Test przepisano na CDP z prawdziwym rAF. Pełny obraz gry pojawia się w zrzutach z tego przebiegu, a logika gry nie była w tym błędna.
- Test budowy bywał niestabilny, bo jednostka stojąca w obrysie budynku blokuje postawienie. To zamierzone zachowanie. Test szuka miejsca i klika w jednym kroku.

## 6. Czego testy nie obejmują
- Ręcznej gry w misji 1 od początku do zwycięstwa. Zwycięstwo jest sprawdzone w testach logiki, a gracz był w nich sterowany przez skrypt, nie przez interfejs.
- Misji 2–8, bo nie są jeszcze grywalne.
- Przeglądarek innych niż Chrome 153 (Firefox, Safari, Edge).
- Dotyku, urządzeń mobilnych i wydajności na słabym sprzęcie.
- Długich gier (ponad godzinę gry).
- Dźwięku: nie istnieje.
- Wersji desktopowej (Stratagus): nie zbudowana, patrz KNOWN_ISSUES.md.
