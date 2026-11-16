# Postęp prac

Stan na dzień wydania przeglądarkowego (0.2.0-web, renderowanie 3D). Statusy odnoszą się do tego, co zostało faktycznie sprawdzone.

| Obszar | Status | Dowód |
|---|---|---|
| Dane gry (jednostki, budynki, frakcje, technologie, mapy, misje) | Gotowe | `data.js`, testy logiki |
| Generator map i A* | Gotowe, sprawdzone | testy spójności 3 map, ścieżki |
| Silnik: ekonomia, produkcja, walka, zwycięstwo, mgła wojny | Gotowe, sprawdzone | 26 testów Node |
| AI (3 poziomy) | Gotowe, sprawdzone | partie AI kontra AI kończą się zwycięzcą; AI w Chrome buduje i szkoli |
| Renderowanie 3D (WebGL): teren, modele, mgła, nakładka 2D, minimapa | Gotowe, sprawdzone w Chrome (SwiftShader) | zrzuty ekranu, test pikseli WebGL i kamery w E2E; nie sprawdzono na prawdziwej karcie |
| Interfejs (menu, HUD, panel poleceń, ekran końca) | Gotowe, sprawdzone w Chrome | 47 sprawdzeń E2E |
| Sterowanie myszą i klawiaturą (w tym kamera 3D: kółko, Q/E) | Gotowe, sprawdzone w Chrome | kliknięcia, zaznaczanie prostokątem, grupy, rozkazy PPM, zoom i obrót |
| Kampania | 1 z 8 misji grywalna | misja 1 startuje i kończy się w E2E |
| Wersja przeglądarkowa (`dist/index.html`) | Gotowe | `scripts/build_web.sh` |
| Wersja desktopowa (Stratagus) | **Nie zrealizowana** | blokery w KNOWN_ISSUES.md |
| Paczka Windows | **Nie zrealizowana** | zależy od wersji desktopowej |
| Dźwięk i muzyka | Nie zrealizowane | brak plików i kodu |
| Zapis i wczytanie gry | Nie zrealizowane | brak |

## Historia kluczowych zmian
- Silnik rozgrywki (dane, mapa, A*, symulacja, AI, testy Node): pierwszy commit.
- Naprawa AI: przeciwnik utykał przy limicie ludności; reguła budowy domów zmieniona.
- Naprawa zwycięstwa: koniec gry sprawdza teraz wszystkich graczy, nie tylko człowieka.
- Interfejs przeglądarkowy: renderer, UI, sterowanie, składanie pliku, testy E2E.
- Wykryta i naprawiona usterka: panel poleceń przebudowywał się co sekundę, co psuło kliknięcia.
- Renderowanie 3D (WebGL) w miejsce 2D na Canvas: `gl.js` (macierze, shadery, siatki), `render.js` (scena i nakładka), kamera z kółkiem i Q/E, testy E2E przepisane na API 3D.
