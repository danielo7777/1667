# Postęp prac

Stan na dzień wydania 0.7.0-web (duże światy). Statusy odnoszą się do tego, co zostało faktycznie sprawdzone.

| Obszar | Status | Dowód |
|---|---|---|
| Dane gry (jednostki, budynki, frakcje, technologie, mapy, misje) | Gotowe | `data.js`, testy logiki |
| Generator map i A* | Gotowe, sprawdzone | 3 mapy klasyczne + 10 typów światów w 7 rozmiarach (do 52 tys. pól), testy spójności, powtarzalności i charakteru; pola odległości |
| Duże mapy: teren w sektorach, kamera, minimapa, mgła | Gotowe, sprawdzone w Chrome (headless) | E2E: świat Epicki, limit pamięci, Home, grupy, minimapa, zoom; pomiary w TEST_REPORT.md; FPS na GPU niezmierzony |
| Silnik: ekonomia, produkcja, walka, zwycięstwo, mgła wojny, sojusze, scenariusze misji, teren wpływający na ruch, osady, limit ludności | Gotowe, sprawdzone | 61 testów Node, w tym identyczność misji z 0.6.0 |
| AI (3 poziomy) | Gotowe, sprawdzone | partie AI kontra AI kończą się zwycięzcą; AI w Chrome buduje i szkoli; na dużych mapach: zwiad, osady, wieże przy przeprawach, patrole, natarcia z flanki (test 22 min) |
| Grafika 2.5D wypalana z modeli 3D: budynki 4 frakcji, jednostki z animacjami w 8 kierunkach, malowany teren, woda, cząstki, mgła | Gotowe, sprawdzone w Chrome (headless) | zrzuty z rozgrywki i arkusze sprite'ów oglądane ręcznie, testy E2E; nie sprawdzono na prawdziwym ekranie ani karcie graficznej |
| Interfejs (menu z ilustracją, HUD z ikonami, portrety, panel poleceń, ekran końca, ustawienia potyczki 2–8 graczy) | Gotowe, sprawdzone w Chrome | 68 sprawdzeń E2E |
| Sterowanie myszą i klawiaturą (kamera: strzałki, krawędź ekranu, kółko) | Gotowe, sprawdzone w Chrome | kliknięcia, zaznaczanie prostokątem na ekranie, grupy, rozkazy PPM, zoom, przewijanie |
| Kościół i zamek | Gotowe | ruiny na mapach światów; Twierdza (zamek) jako budynek gracza |
| Kampanie | 2 kampanie, 13 z 13 misji grywalnych | każda wygrana przez bota w testach Node; odprawa, lista 13 misji i misja 1 w E2E; zrzuty misji 9–13 z Chrome; ręcznie nie przechodzono |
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
- Widok izometryczny 2.5D na Canvas 2D w miejsce 3D: `art.js` (proceduralny teren, budynki, jednostki i złoża w czterech frakcjach), `render.js` (rzut izometryczny, sortowanie po głębokości, mgła, nakładka), usunięto `gl.js` i Q/E. Zaznaczanie prostokątem liczone na ekranie. Czytelniejszy HUD: znacznik frakcji, złota ramka minimapy, jednostki za budynkiem dorysowywane na wierzchu.
- Grafika wypalana z modeli 3D w miejsce rysunków 2D: `bake.js` (renderer programowy z cieniami i materiałami), `models.js` i `units.js` (modele budynków, jednostek, przyrody), `art.js` (atlasy klatek, malowany teren), `render.js` (woda, cząstki, chorągwie, miękka mgła, sylwetki za budynkami). Animacje jednostek w 8 kierunkach, ciała poległych, pnie po ściętych drzewach, pas krajobrazu za granicą mapy. Nowy wygląd menu i HUD z ikonami wypalanymi z modeli. Płótno w rozdzielczości ekranu (HiDPI), zoom wokół kursora.
- Wersja 0.5.0: ogólny silnik scenariuszy (cele: budowa, armia, jednostki, fale, przetrwanie, zniszczenie, utrzymanie terenu, eskorta), sojusze graczy, mapy kampanii z traktami i placami pod twierdze, wóz kupiecki, misje 2–8, odprawy, zapis ukończonych misji, „Następna misja”, znaczniki celów. Poprawki: AI wraca do porzuconych budów i równoważy złoto z drewnem, bezczynne jednostki się rozsuwają, ładowanie bitwy w porcjach z paskiem postępu, czyszczenie komunikatów między grami.
