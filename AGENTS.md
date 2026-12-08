# Zasady pracy nad projektem (dla agentów i programistów)

## Architektura
- Silnik i UI to czysty JavaScript bez zależności. Moduły działają w jednej przestrzeni nazw `RZ` i są składane w kolejności z `tools/build_web.py`: `data.js`, `map.js`, `game.js`, `ai.js`, `bake.js`, `models.js`, `units.js`, `art.js`, `render.js`, `ui.js`, `app.js`. Moduły od `bake.js` do `render.js` to wyłącznie wygląd: nie wolno z nich zmieniać stanu symulacji.
- Każdy moduł owija się w `(function (R) { ... })(RZ);`. Nie wprowadzaj globalnych zmiennych poza `RZ`.
- Liczby balansu żyją tylko w `data.js`. Nie wpisuj kosztów ani obrażeń w logikę.
- Symulacja jest deterministyczna: losowość tylko przez `R.rng`, stały krok `R.STEP` (0,05 s). Zmiana kolejności losowań zmienia wynik testów AI, więc traktuj to jako zmianę zachowania.
- AI używa wyłącznie publicznego API (`G.cmd.*`, `G.place`, `G.trainUnit`, `G.research`, `G.findSpot`, `G.nearestRes`, `G.nearestEnemyUnit`). Nie zaglądaj do wewnętrznych tablic silnika z AI.
- Renderer nie zmienia stanu gry. Wszystkie zmiany idą przez `G.cmd.*` albo funkcje silnika.

## Duże mapy (od 0.7.0)
- Mapy powyżej 5000 pól (`LONG` w `game.js`, `big` w AI) włączają: rzadsze przeliczanie długich tras, pola odległości, budżet węzłów A*, rozłożone skanowanie wrogów i AI dużych map. Mapy kampanii i klasyczne są mniejsze i muszą działać dokładnie jak w 0.6.0.
- `tests/fixtures/missions_060_trace.json` to ślady przebiegu misji z 0.6.0. Test regresji porównuje je bit w bit. Zmiana, która je psuje, zmienia zachowanie kampanii: trzeba to świadomie uzasadnić.
- Pętle po obiektach w gorących miejscach używają `G.dyn` (jednostki i budynki, bez drzew) albo siatek przestrzennych, nie `G.ents`. Remisy rozstrzyga niższy id (tak jak pełny przegląd).
- Teren nie jest jednym płótnem: `A.terrain(G).paint(c, r)` maluje sektor. Detale muszą zależeć tylko od kafelka (ziarno kafelka), żeby sektor wyglądał tak samo bez względu na kolejność malowania.

## Reguły nie do złamania
- Brak zasobów z Warcraft II i żadnych innych chronionych gier, także jako „tymczasowych” placeholderów.
- Tekst interfejsu po polsku, z poprawnymi znakami diakrytycznymi.
- Nie oznaczaj funkcji jako gotowych, jeśli nie zostały sprawdzone. Każdy wpis w TEST_REPORT.md ma odpowiadać temu, co faktycznie uruchomiono.
- Przed commitem: `scripts/run_tests.sh` musi przejść w całości.

## Polecenia
- Budowanie: `scripts/build_web.sh`
- Testy logiki: `node tests/run_tests.js`
- Test E2E (wymaga Google Chrome): `node tests/browser/e2e_cdp.mjs`
- Składnia: `for f in web/js/*.js; do node --check "$f"; done`

## Testy przeglądarkowe
- E2E działa na prawdziwym headless Chrome przez CDP. Kliknięcia i klawisze wysyłane są jako zdarzenia wejścia (`Input.dispatch*`), pętla korzysta z prawdziwego `requestAnimationFrame`.
- Nie używaj `--virtual-time-budget` do testów renderowania: w tym trybie klatki nie są dostarczane i zrzuty pokazują czarne płótno, mimo że gra działa.
- Kamera w teście jest ustawiana przez `RZ.App.state().renderer.center`. To świadoma decyzja: testujemy wejście, nie układ kamery.

## Gdy dodajesz funkcję
1. Dane w `data.js`, logika w `game.js`/`ai.js`.
2. Test w `tests/run_tests.js`, jeśli dotyczy logiki.
3. Jeśli dotyczy interfejsu, dopisz sprawdzenie w `tests/browser/e2e_cdp.mjs`.
4. Zaktualizuj odpowiedni dokument (CONTROLS, FACTIONS, BUILDINGS, CAMPAIGN) i PROGRESS.md.
