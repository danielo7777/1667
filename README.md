# Rzeczpospolita 1667: Ogień i Stal

Strategia czasu rzeczywistego w klimacie XVII-wiecznej Rzeczypospolitej. Gra powstała w wersji **przeglądarkowej**: jeden plik HTML, bez serwera, bez zewnętrznych zasobów.

## Stan projektu (przeczytaj najpierw)

- **Wersja przeglądarkowa: grywalna.** Potyczka na 10 typach światów z generatora w 7 rozmiarach (do ×25 powierzchni, ok. 52 tys. pól), dla 2–8 graczy z drużynami, plus 3 mapy klasyczne; 4 frakcje, 3 poziomy AI.
- **Duże światy (0.7.0)**: rzeki z mostami i brodami, przełęcze, bagna, wybrzeże, trakty handlowe, wsie i ruiny, kolejne osady i twierdze, AI ze zwiadem i ekspansją. Szczegóły w [WORLDS.md](WORLDS.md).
- **Wersja desktopowa na silniku Stratagus: nie została zbudowana.** Brakowało bibliotek SDL2 i Lua w środowisku, w którym powstał kod, a instalacja pakietów była tam zablokowana. Szczegóły w [KNOWN_ISSUES.md](KNOWN_ISSUES.md).
- **Dwie kampanie, 13 misji, wszystkie grywalne.** „Popiół i korona” (8 misji): samouczek, eskorta konwoju, zdobycie brodu, szarża husarii, obrona osady, oblężenie twierdzy, finał. „Kresy w ogniu” (5 misji na nowych mapach): uwalnianie jeńców, obrona przełęczy, eskorta posła bez bazy, wyścig o złoto z limitem czasu, bitwa u boku sojusznika AI. Szczegóły w [CAMPAIGN.md](CAMPAIGN.md).

## Jak zagrać

1. Zbuduj wersję przeglądarkową: `scripts/build_web.sh` (powstaje `dist/index.html`).
2. Otwórz `dist/index.html` w przeglądarce albo uruchom `scripts/run_web.sh`.

Wymagania: aktualna przeglądarka z obsługą Canvas 2D (testowana w Chrome). Bez Canvas 2D bitwa się nie uruchomi (zobacz KNOWN_ISSUES.md). Do budowania wystarczy Python 3.

Sterowanie: [CONTROLS.md](CONTROLS.md).

## Testy

```
scripts/run_tests.sh
```

Uruchamia składnię modułów, 61 testów logiki w Node (w tym wygrywalność każdej misji, identyczność przebiegu misji z 0.6.0, generator światów, AI dużych map i wydajność) oraz test E2E w headless Google Chrome (68 sprawdzeń, kliknięcia i klawisze przez protokół DevTools). Wyniki i to, czego testy nie obejmują: [TEST_REPORT.md](TEST_REPORT.md).

## Struktura repozytorium

| Ścieżka | Zawartość |
|---|---|
| `web/js/data.js` | Dane gry: jednostki, budynki, frakcje, technologie, mapy, misje (jedyne źródło liczb) |
| `web/js/map.js` | Generator map, kafelki, A* (ścieżki), spójność map |
| `web/js/game.js` | Silnik: stan, rozkazy, ekonomia, walka, mgła wojny, zwycięstwo |
| `web/js/ai.js` | Przeciwnik komputerowy (korzysta wyłącznie z publicznego API silnika) |
| `web/js/bake.js` | Programowy renderer 3D do wypalania sprite'ów: bufor głębi, cienie rzucane, okluzja otoczenia, proceduralne materiały |
| `web/js/models.js` | Modele 3D budynków czterech frakcji, placów budowy, drzew, skał, złóż i krajobrazu za granicą mapy |
| `web/js/units.js` | Modele 3D ludzi, koni i armat z pozami animacji (marsz, atak, praca, śmierć) |
| `web/js/art.js` | Pamięć sprite'ów, atlasy klatek jednostek wypalane w tle, malowanie terenu, ikony interfejsu |
| `web/js/render.js` | Renderowanie izometryczne 2.5D na Canvas 2D: woda, teren, sprite'y po głębokości, cząstki, chorągwie, mgła, minimapa |
| `web/js/ui.js` | Menu, panel poleceń, HUD, ekran końca gry |
| `web/js/app.js` | Sterowanie myszą i klawiaturą, pętla klatek, start i koniec rozgrywki |
| `web/index.html` | Szkielet strony i style |
| `tools/build_web.py` | Składa wszystkie moduły w jeden plik `dist/index.html` |
| `tests/run_tests.js` | Testy logiki silnika (Node, bez zależności) |
| `tests/browser/e2e_cdp.mjs` | Test E2E w Chrome przez CDP |
| `scripts/` | Skrypty: budowanie, uruchamianie, testy |

## Dokumentacja

- [CONTROLS.md](CONTROLS.md): sterowanie
- [FACTIONS.md](FACTIONS.md): frakcje i jednostki
- [BUILDINGS.md](BUILDINGS.md): budynki i technologie
- [CAMPAIGN.md](CAMPAIGN.md): kampania i misje
- [WORLDS.md](WORLDS.md): światy, rozmiary map, AI dużych map i silnik
- [TEST_REPORT.md](TEST_REPORT.md): wyniki testów
- [KNOWN_ISSUES.md](KNOWN_ISSUES.md): znane ograniczenia i blokery
- [PROGRESS.md](PROGRESS.md), [TASKS.md](TASKS.md): stan prac i plan
- [RELEASE_NOTES.md](RELEASE_NOTES.md): zmiany w wydaniu
- [AGENTS.md](AGENTS.md): zasady dla agentów pracujących nad kodem
- [LICENSES.md](LICENSES.md), [CREDITS.md](CREDITS.md): licencje i autorstwo

## Ważne

Gra nie zawiera żadnych zasobów z Warcraft II, Age of Empires ani innych chronionych gier. Wszystkie grafiki powstają w przeglądarce: własne modele 3D (`web/js/models.js`, `web/js/units.js`) są wypalane do sprite'ów przez własny renderer (`web/js/bake.js`). Nie ma plików graficznych ani dźwięku.
