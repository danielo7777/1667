# Postęp prac

Stan na dzień wydania przeglądarkowego (0.1.0-web). Statusy odnoszą się do tego, co zostało faktycznie sprawdzone.

| Obszar | Status | Dowód |
|---|---|---|
| Dane gry (jednostki, budynki, frakcje, technologie, mapy, misje) | Gotowe | `data.js`, testy logiki |
| Generator map i A* | Gotowe, sprawdzone | testy spójności 3 map, ścieżki |
| Silnik: ekonomia, produkcja, walka, zwycięstwo, mgła wojny | Gotowe, sprawdzone | 26 testów Node |
| AI (3 poziomy) | Gotowe, sprawdzone | partie AI kontra AI kończą się zwycięzcą; AI w Chrome buduje i szkoli |
| Renderowanie na Canvas | Gotowe, sprawdzone w Chrome | zrzuty ekranu i test pikseli w E2E |
| Interfejs (menu, HUD, panel poleceń, ekran końca) | Gotowe, sprawdzone w Chrome | 42 sprawdzenia E2E |
| Sterowanie myszą i klawiaturą | Gotowe, sprawdzone w Chrome | kliknięcia, zaznaczanie prostokątem, grupy, rozkazy PPM |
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
