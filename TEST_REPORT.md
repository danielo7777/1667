# Raport testów: wersja 0.6.0-web (dwie kampanie, 13 misji)

Każdy wynik poniżej pochodzi z faktycznego uruchomienia w tym środowisku. Nic nie jest oznaczone jako sprawdzone, jeśli nie zostało uruchomione.

## Środowisko
- Linux, Node.js 22, Google Chrome 153 (headless). Canvas 2D z rasteryzacją programową, bez karty graficznej.
- Komenda zbiorcza: `scripts/run_tests.sh` (kod wyjścia 0).

## 1. Składnia modułów
`node --check` dla 11 modułów w `web/js/` (`data.js`, `map.js`, `game.js`, `ai.js`, `bake.js`, `models.js`, `units.js`, `art.js`, `render.js`, `ui.js`, `app.js`): **OK**.

## 2. Testy logiki silnika (Node)
`node tests/run_tests.js`: **46 zaliczonych, 0 nieudanych**.

Nowe w 0.6.0 (8): podział na dwie kampanie (8 + 5 misji, unikalne id); jeńcy są neutralni i przechodzą do gracza dopiero po rozbiciu straży; śmierć posła kończy misję porażką; zniszczenie kryjówek pomija wszystkie napady; **misje 9–13 wygrywa bot** (czasy w CAMPAIGN.md).

Testy ładują `data.js`, `map.js`, `game.js` i `ai.js`. Moduły grafiki nie są w nich ładowane; sprawdza je test E2E.

W wersji 0.5.0 zmieniła się symulacja: silnik scenariuszy, sojusze, rozsuwanie bezczynnych jednostek, a w AI powrót do porzuconych budów i podział pracowników. Dotychczasowe testy (potyczki, misja 1, AI kontra AI) przechodzą bez zmian, a dla istniejących map generator daje te same mapy.

Nowe testy (12): każda misja startuje i ma drogę do baz wroga; sojusznicy się nie atakują; wozy kupieckie ignorują rozkazy i dojeżdżają; AI wraca do porzuconej budowy; bezczynne jednostki się rozsuwają; **misje 2–8 wygrywa bot** (AI na poziomie normalnym prowadzi ekonomię i obronę, a wojsko rusza do celu, gdy ma co najmniej 14 żołnierzy). Czasy zwycięstw są w CAMPAIGN.md.

Obejmują: kompletność danych frakcji i budynków, mapy i A*, ekonomię i budowę, produkcję i walkę (w tym szarżę husarską), AI (budowa i wojsko, partie AI kontra AI do 25 min gry) oraz misję 1 (napad, zwycięstwo, wygrana gracza sterowanego skryptem).

## 3. Test E2E w prawdziwej przeglądarce
`node tests/browser/e2e_cdp.mjs`: **52 sprawdzenia, 0 nieudanych, 0 błędów JS**.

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

## 7. Czego testy nie obejmują
- **Wyglądu i płynności na sprzęcie gracza.** Wszystko pochodzi z headless Chrome.
- **Animacji w ruchu** i poprawności kierunku patrzenia jednostek w każdej sytuacji.
- **Zużycia pamięci** przy wielu typach jednostek naraz (atlasy rosną w trakcie gry).
- **Ścieżki bez Canvas 2D** (komunikat w menu).
- **Przeglądarek innych niż Chrome 153** (Firefox, Safari, Edge).
- **Ręcznej gry w misji 1 od początku do zwycięstwa.** Zwycięstwo sprawdzają testy logiki ze skryptem w roli gracza.
- Ręcznego przejścia misji 2–8 przez człowieka (wygrywa je bot), dotyku, urządzeń mobilnych, gier dłuższych niż godzina, dźwięku (nie ma go).
- Wersji desktopowej (Stratagus): nie zbudowana, patrz KNOWN_ISSUES.md.
