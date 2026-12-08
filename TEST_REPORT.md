# Raport testów: wersja 0.7.0-web (duże światy)

Każdy wynik poniżej pochodzi z faktycznego uruchomienia w tym środowisku. Nic nie jest oznaczone jako sprawdzone, jeśli nie zostało uruchomione.

## Środowisko
- Linux, Node.js 22, Google Chrome 153 (headless). Canvas 2D z rasteryzacją programową, bez karty graficznej.
- Komenda zbiorcza: `scripts/run_tests.sh` (kod wyjścia 0).

## 1. Składnia modułów
`node --check` dla 11 modułów w `web/js/` (`data.js`, `map.js`, `game.js`, `ai.js`, `bake.js`, `models.js`, `units.js`, `art.js`, `render.js`, `ui.js`, `app.js`): **OK**.

## 2. Testy logiki silnika (Node)
`node tests/run_tests.js`: **61 zaliczonych, 0 nieudanych**.

Nowe w 0.7.0 (15):
- **regresja misji**: misje 1–13 przebiegają bit w bit tak jak w 0.6.0 (skrót stanu jednostek i budynków co 20 s przez 120 s, porównany z wzorcem nagranym kodem 0.6.0 w `tests/fixtures/missions_060_trace.json`); mapy misji mają wymiary z 0.6.0 i nie mają traktów ani modyfikatorów szybkości;
- rozmiary: powierzchnia ×1…×25 w granicy ±4%;
- generator: 10 typów × rozmiary ×1, ×4, ×12 (bazy połączone, złoża, trakty, wsie i ruiny), typy różnią się charakterem (las, góry, bagna, morze, przeprawy), powtarzalność ziarna, 2–8 graczy (odstęp baz, połączenia, gra 4 na 4);
- teren: bagno spowalnia, trakty przyspieszają; limit ludności; mgła wyłączona;
- rozbudowa: nowy Ratusz przy złożu i Twierdza strzelająca do wroga;
- pole odległości liczone porcjami daje trasę najwyżej 8% dłuższą niż A*; 30 jednostek jazdy przechodzi przez mapę Epicką;
- AI na mapie Dużej (4 graczy, 22 min): zwiad odkrywa ponad 25% mapy, ktoś zakłada drugą osadę, są wieże przy przeprawach i natarcia, gra trwa ponad 15 min, średni krok poniżej 8 ms;
- bitwa 600 jednostek na mapie Epickiej: średni krok poniżej 15 ms.

Misje 2–13 nadal wygrywa bot (bez zmian względem 0.6.0, bo symulacja kampanii jest identyczna).

Nowe w 0.6.0 (8): podział na dwie kampanie (8 + 5 misji, unikalne id); jeńcy są neutralni i przechodzą do gracza dopiero po rozbiciu straży; śmierć posła kończy misję porażką; zniszczenie kryjówek pomija wszystkie napady; **misje 9–13 wygrywa bot** (czasy w CAMPAIGN.md).

Testy ładują `data.js`, `map.js`, `game.js` i `ai.js`. Moduły grafiki nie są w nich ładowane; sprawdza je test E2E.

W wersji 0.5.0 zmieniła się symulacja: silnik scenariuszy, sojusze, rozsuwanie bezczynnych jednostek, a w AI powrót do porzuconych budów i podział pracowników. Dotychczasowe testy (potyczki, misja 1, AI kontra AI) przechodzą bez zmian, a dla istniejących map generator daje te same mapy.

Nowe testy (12): każda misja startuje i ma drogę do baz wroga; sojusznicy się nie atakują; wozy kupieckie ignorują rozkazy i dojeżdżają; AI wraca do porzuconej budowy; bezczynne jednostki się rozsuwają; **misje 2–8 wygrywa bot** (AI na poziomie normalnym prowadzi ekonomię i obronę, a wojsko rusza do celu, gdy ma co najmniej 14 żołnierzy). Czasy zwycięstw są w CAMPAIGN.md.

Obejmują: kompletność danych frakcji i budynków, mapy i A*, ekonomię i budowę, produkcję i walkę (w tym szarżę husarską), AI (budowa i wojsko, partie AI kontra AI do 25 min gry) oraz misję 1 (napad, zwycięstwo, wygrana gracza sterowanego skryptem).

## 3. Test E2E w prawdziwej przeglądarce
`node tests/browser/e2e_cdp.mjs`: **68 sprawdzeń, 0 nieudanych, 0 błędów JS**.

Nowe w 0.7.0 (16): ekran potyczki (10 typów, 7 rozmiarów, mapy klasyczne, dodawanie graczy), start świata Epickiego z 4 graczami przez interfejs, cechy świata (przeprawy, trakty, wsie, złoża), limit ludności, mgła ukrywająca daleką bazę wroga, przelot kamery nad mapą (sektory malowane na żądanie, usuwanie z pamięci, limit 30 MB dotrzymany), średni czas malowania sektora, klawisz Home, dwukrotny numer grupy, klik w minimapę, płynny zoom, ciągłe klatki na mapie Epickiej, 240 s symulacji z 3 AI. Pierwsza partia testu jawnie wybiera teraz mapę klasyczną (domyślnie startuje świat).

Test steruje headless Chrome przez Chrome DevTools Protocol. Kliknięcia i klawisze idą jako zdarzenia wejścia, pętla klatek działa na prawdziwym `requestAnimationFrame`. Sprawdza:
- menu i ekrany, start potyczki przez planszę ładowania, HUD, nazwę i barwę frakcji,
- pętlę klatek w czasie rzeczywistym (próg 20 klatek w 0,7 s) i zgodność HUD z silnikiem,
- scenę: aktywny renderer, płótno terenu, narysowane sprite'y, piksele Ratusza inne niż tło,
- kamerę: kółko myszy przybliża, **punkt pod kursorem zostaje na miejscu**, strzałki przesuwają widok,
- grafikę: **klatki jednostek są wypalone w atlasach**, **ikony w panelu poleceń to obrazy PNG z modeli**, plansza ładowania znika,
- zaznaczanie kliknięciem, prostokątem i grupami, czyszczenie zaznaczenia,
- szkolenie z panelu, zbieranie drewna prawym przyciskiem, budowę chaty z podglądem,
- kampanię: start misji 1, cele, 300 s symulacji, ekran końca i „Zagraj ponownie”,
- opcje, krótkie symulacje 90 s dla czterech kombinacji frakcji i map, trudne AI przez 400 s.

W wersji 0.5.0 doszły 2 sprawdzenia: ekran odprawy i lista 8 grywalnych misji. Cztery sprawdzenia wyróżnione wyżej doszły w wersji 0.4.0.

## 4. Błędy znalezione i naprawione w wersji 0.5.0
Wyszukane automatycznie (partie AI kontra AI w przeglądarce, prześledzone minuta po minucie) i na zrzutach:
- AI porzucało budowy (w każdej z 4 partii zostawały 3 nieukończone budynki, jeden zamrożony na 50%).
- Komunikaty z poprzedniej gry zostawały na ekranie w następnej misji.
- Wojsko startowe misji przekraczało limit ludności (np. 14/6).
- AI obrońców i skrypt misji przeciągały wojsko z fal w dwie strony.
- Wozy dostawały cel w narożniku kafelka, przez co nie znajdowały drogi, a ponawianie rozkazu w każdym kroku spowalniało symulację.
- W danych trakt był zapisany bez zewnętrznej listy linii i nie powstawał.

## 4a. Błędy znalezione i naprawione w wersji 0.4.0
- **Płynność spadła do 25 klatek/s** po dodaniu wody, mgły i winiety (test klatek: 18 zamiast 20 w 0,7 s). Profil pokazał, że czas szedł w rasteryzację pełnoekranowych warstw. Naprawiono: woda rysuje się tylko, gdy jest w kadrze, mgła skaluje się zwykłą interpolacją, winieta jest gotowym obrazem. Po zmianie: 30–34 klatki w 0,7 s.
- **Wypalanie klatek jednostek przycinało grę** (do 35 ms na klatkę przy wielu nowych jednostkach). Ograniczono je do jednego cięższego wypalenia na klatkę i uproszczono cieniowanie małych sprite'ów.
- **Drzewa zasłaniały pole bitwy**: zmniejszono je o ok. jedną trzecią.
- **Panel poleceń nie mieścił przycisków** (pasek przewijania, ucięty „Zatrzymaj”): rozkazy trafiły do jednego rzędu, a kafle budowy do jednego wiersza.
- **Nowe sprawdzenie E2E odznaczało Ratusz** i psuło kolejny krok testu. Błąd był w teście, nie w grze; poprawiono test.

## 5. Ocena wizualna
Test E2E nie ocenia wyglądu, więc zrzuty oglądano ręcznie:
- arkusze wszystkich budynków czterech frakcji i jednostek w 8 kierunkach, klatki marszu, ataku, pracy i śmierci,
- rozgrywkę: start, zbieranie, budowę, bitwę ze strzelaniem i poległymi, rozbudowaną bazę AI po 235 s, atak na obóz gracza,
- rzekę z brodem, krajobraz za granicą (kościół, zamek, wioska), menu, HUD z portretami,
- ekran o gęstości pikseli 2× (2200×1400 px).

Nie oglądano animacji w ruchu (tylko pojedyncze klatki) ani obrazu na prawdziwym monitorze.

## 6. Czas
Pomiary z headless Chrome na rasteryzacji programowej, bez karty graficznej. To nie jest benchmark sprzętu gracza.

- Start rozgrywki (malowanie terenu, wypalenie budynków i przyrody, ikony): **2,2–2,5 s**. Strona wtedy nie reaguje i pokazuje planszę ładowania.
- Klatki w pierwszych 0,7 s po starcie: **30–34** (42–48 klatek/s). W kolejnych 3 s: **161–175** (53–58 klatek/s).
- Jedno wywołanie `draw` z pełną rasteryzacją, 205 sprite'ów w kadrze mapy 52×38: **15–18 ms**. Sam JavaScript klatki (`frameMs`): **9–11 ms**.
- Wypalenie jednej klatki jednostki: średnio **3,4–6 ms** w dłuższych przebiegach, do 11 ms dla pierwszych klatek po starcie; najwyżej jedno cięższe wypalenie na klatkę obrazu.
- Symulacja bez zmian: 400 s gry z trudnym AI mieści się w limicie testu (poniżej 20 s; w poprzednich wydaniach ok. 0,2 s).
- Rozmiar `dist/index.html`: 297 KB.

Nie mierzono na prawdziwej karcie graficznej, na słabym sprzęcie ani zużycia pamięci w długiej grze czterech frakcji.

## 6a. Wydajność 0.7.0 (zmierzona)

Węzeł: Linux, Node.js 22, jeden rdzeń. Przeglądarka: headless Chrome 153, **bez karty graficznej** (rasteryzacja programowa SwiftShader), okno 1920×1080. Liczby klatek z przeglądarki są więc najgorszym przypadkiem; czas pracy JavaScriptu na klatkę (`frameMs`) mierzony jest osobno.

| Pomiar | Wynik |
|---|---|
| Generowanie świata (Node) | Mała 72–143 ms, Średnia 130–380 ms, Duża 350–560 ms, Ogromna 560–810 ms, Epicka 0,8–1,9 s, Kolosalna 1,5–2,6 s |
| Start świata w Chrome (od kliknięcia do gry) | Epicka, 4 graczy: 3,6 s; Kolosalna, 8 graczy: 10,5 s |
| Pamięć JS po starcie mapy Kolosalnej z 8 graczami (16 tys. obiektów) | 57 MB |
| Malowanie sektora terenu 512×256 | średnio 23–27 ms |
| Pamięć podręczna terenu po przelocie nad mapą Epicką | 30/30 MB, sektory usuwane (LRU) |
| Bitwa 400 jednostek, mapa Epicka, zoom 1,0 | JS 13,4 ms/klatkę, 504 sprite'y, **20,8 FPS** (programowo) |
| Bitwa 400 jednostek, zoom 0,5 | JS 12,1 ms/klatkę, 765 sprite'ów, **9,1 FPS** (programowo), teren 30/30 MB |
| Krok symulacji: mapa Duża, 4 AI, 22 min | średnio 1,17 ms, najgorszy 34 ms |
| Krok symulacji: mapa Epicka, 6 AI, 27 min (ok. 700 jednostek w szczycie) | średnio 3,1 ms, najgorsza minuta 7,1 ms/krok |
| Krok symulacji: bitwa 600 jednostek | średnio 4,3 ms, najgorszy 54 ms |

Symulacja ma 20 kroków na sekundę, więc 4,3 ms na krok to ok. 9% jednego rdzenia. Przed optymalizacjami ta sama bitwa miała średnio 7,5–8,6 ms na krok, a na mapie Dużej zdarzało się ok. 250 kroków dłuższych niż 20 ms (teraz 0).

**Nie zmierzono** liczby klatek na komputerze z kartą graficzną. Cel 60 FPS (i 30 FPS w dużych bitwach) nie jest więc potwierdzony. Wiadomo tylko, że praca JavaScriptu mieści się w 14 ms na klatkę w bitwie 400 jednostek.

## 7. Czego testy nie obejmują
- Gry człowieka na dużych mapach od początku do końca. AI dużych map sprawdzono w partiach AI kontra AI i z bezczynnym graczem.
- Liczby klatek na prawdziwym sprzęcie z GPU.
- **Wyglądu i płynności na sprzęcie gracza.** Wszystko pochodzi z headless Chrome.
- **Animacji w ruchu** i poprawności kierunku patrzenia jednostek w każdej sytuacji.
- **Zużycia pamięci** przy wielu typach jednostek naraz (atlasy rosną w trakcie gry).
- **Ścieżki bez Canvas 2D** (komunikat w menu).
- **Przeglądarek innych niż Chrome 153** (Firefox, Safari, Edge).
- **Ręcznej gry w misji 1 od początku do zwycięstwa.** Zwycięstwo sprawdzają testy logiki ze skryptem w roli gracza.
- Ręcznego przejścia misji 2–8 przez człowieka (wygrywa je bot), dotyku, urządzeń mobilnych, gier dłuższych niż godzina, dźwięku (nie ma go).
- Wersji desktopowej (Stratagus): nie zbudowana, patrz KNOWN_ISSUES.md.
