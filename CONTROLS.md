# Sterowanie

Wersja przeglądarkowa. Działa mysz i klawiatura. Dotyk nie jest obsługiwany.

## Zaznaczanie
- **Lewy przycisk** na jednostce lub budynku: zaznacza go.
- **Lewy przycisk na pustym terenie**: czyści zaznaczenie.
- **Przeciągnięcie lewym przyciskiem** (prostokąt): zaznacza jednostki w prostokącie. Jeśli w prostokącie nie ma jednostek, zaznacza pierwszy budynek.
- **Shift + klik lub Shift + prostokąt**: dodaje do zaznaczenia (klik na już zaznaczonej jednostce ją usuwa z zaznaczenia).
- Można kliknąć także wrogą jednostkę lub budynek widoczny w mgle, żeby zobaczyć jego dane. Rozkazy działają wyłącznie na własne jednostki i budynki. Nieodkryte obiekty nie są klikalne.

## Rozkazy (prawy przycisk)
Prawy przycisk działa kontekstowo, w zależności od tego, co jest pod kursorem:
- **Pusty teren**: marsz do punktu (jednostki bojowe i pracownicy).
- **Wróg**: atak na cel.
- **Zasób (drewno, złoto)**: pracownicy zaczynają zbierać. Jednostki bojowe idą w to miejsce.
- **Własny budynek w budowie**: pracownicy go budują.
- **Własny ukończony budynek, a pracownicy niosą surowce**: pracownicy oddają surowce.
- **Budynek bez jednostek w zaznaczeniu**: ustawia punkt zbiórki dla szkolonych jednostek.
- **Prawy przycisk w trybie budowy lub ataku**: anuluje ten tryb.

## Klawiatura
| Klawisz | Działanie |
|---|---|
| `A` | Tryb ataku: następny lewy klik to cel lub punkt marszu z atakiem (tylko gdy zaznaczone są jednostki bojowe) |
| `S` | Zatrzymaj zaznaczone jednostki |
| `H` | Trzymaj pozycję (jednostki bojowe nie ruszają się, ale atakują to, co w zasięgu) |
| `Esc` | Anuluje tryb budowy lub ataku i czyści zaznaczenie |
| `0`–`9` | Przywołuje zapisaną grupę |
| `Ctrl` + `0`–`9` | Zapisuje zaznaczenie jako grupę |
| `Spacja` | Ustawia kamerę na pierwszej zaznaczonej jednostce |
| Strzałki | Przesuwają kamerę po terenie |
| `Q` / `E` | Obracają kamerę w lewo / w prawo (co 15°) |

Kamera przesuwa się też, gdy kursor jest przy krawędzi widoku. Szybkość ustawiasz w Opcjach (wolne, normalne, szybkie). Przy przybliżeniu kamera porusza się proporcjonalnie wolniej w przeliczeniu na to, co widać na ekranie, więc ruch nie wydaje się szarpany.

## Widok 3D
- **Kółko myszy**: przybliża i oddala widok. Odległość kamery jest ograniczona do stałego zakresu.
- **Klik**: wybiera obiekt, w który trafia promień od kursora w głąb sceny, czyli ten, który widać pod kursorem.
- **Oznaczenia**: zielone obwódki pod jednostkami i zielone ramki wokół budynków oznaczają własne obiekty, czerwone wrogie. Paski zdrowia, postępu budowy i kolejki są rysowane na ekranie nad obiektami.
- **Mgła wojny**: nieodkryte tereny są czarne, odkryte, ale poza zasięgiem wzroku, są przyciemnione. Jednostki poza zasięgiem nie są rysowane.

## Budowa
1. Zaznacz co najmniej jednego pracownika.
2. W panelu „Buduj” kliknij budynek.
3. Przesuń kursor: zielony lub czerwony podgląd pokazuje, czy można tam postawić budynek.
4. Lewym przyciskiem postaw budynek. Do budowy kierowani są najbliżsi pracownicy (maksymalnie trzech).

Budynek nie postawi się, jeśli stoi na nim jednostka, brakuje surowców albo nie spełniono wymagań.

## Szkolenie, badania, kolejka
- Zaznacz budynek. Panel pokazuje, co można w nim wyszkolić lub zbadać.
- Jednostki i technologie są płatne od razu, przy dodaniu do kolejki (maksymalnie 5 pozycji).
- Miejsce na ludność jest sprawdzane przy dodawaniu jednostki. Gdy go brakuje, gra pisze „Brak miejsca na ludność. Zbuduj chatę.”
- „Anuluj ostatnią pozycję” zwraca koszt.

## Panel poleceń
- **Pracownicy**: „Wróć z surowcami” oddaje niesione surowce.
- **Wojsko**: „Atak (A)”, „Trzymaj pozycję (H)”.
- Każdy przycisk ma podpowiedź (tooltip) z kosztem.
