# Sterowanie

Wersja przeglądarkowa. Działa mysz i klawiatura. Dotyk nie jest obsługiwany.

## Zaznaczanie
- **Lewy przycisk** na jednostce lub budynku: zaznacza go.
- **Lewy przycisk na pustym terenie**: czyści zaznaczenie.
- **Przeciągnięcie lewym przyciskiem** (prostokąt na ekranie): zaznacza jednostki, których pozycja mieści się w prostokącie. Jeśli w prostokącie nie ma jednostek, zaznacza pierwszy budynek.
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
| `0`–`9` dwa razy szybko | Przywołuje grupę i ustawia na niej kamerę |
| `Home` | Ustawia kamerę na głównej siedzibie (pierwszym Ratuszu) |
| `Spacja` | Ustawia kamerę na pierwszej zaznaczonej jednostce |
| Strzałki | Przesuwają widok po mapie |

Widok przesuwa się też, gdy kursor jest przy krawędzi ekranu. Szybkość ustawiasz w Opcjach (wolne, normalne, szybkie). Jest liczona w pikselach ekranu na sekundę, więc przybliżenie nie zmienia tempa ruchu na ekranie.

## Widok izometryczny
- **Kółko myszy**: płynnie przybliża i oddala widok w zakresie od 0,6× do 1,5× (na mapach od rozmiaru Średnia od 0,5×). Punkt pod kursorem zostaje pod kursorem. Widok nie obraca się.
- **Minimapa**: klik przenosi kamerę w to miejsce świata, przeciągnięcie przesuwa ją płynnie, prawy przycisk wysyła zaznaczone jednostki w to miejsce. Biały zarys pokazuje aktualny kadr.
- **Klik**: wybiera jednostkę lub budynek pod kursorem. Dla jednostek liczy się prostokąt wokół sylwetki, dla budynków i zasobów zajęte kafelki albo kształt rysunku.
- **Barwy graczy**: jednostki noszą stroje w barwie gracza, a budynki mają jego chorągwie, okiennice i drzwi. Gdy obaj gracze mają tę samą frakcję, drugi dostaje barwę zastępczą.
- **Zaznaczenie**: jasny pierścień pod własną jednostką lub obrys własnego budynku, czerwony dla wrogich. Zaznaczony budynek pokazuje punkt zbiórki chorągiewką.
- **Rozkazy**: prawy klik zostawia na ziemi krótki znacznik (zielony marsz, czerwony atak, złoty zbiór).
- **Paski**: zdrowie nad obiektami, postęp budowy (złoty) i kolejka produkcji (niebieski) nad budynkami.
- **Jednostki za budynkiem lub drzewem** widać jako sylwetkę w barwie gracza.
- **Stan budynków**: uszkodzony budynek dymi, mocno uszkodzony płonie. Budowa przechodzi trzy etapy: fundament, szkielet, więźba z rusztowaniem.
- **Mgła wojny**: nieodkryte tereny są czarne, odkryte poza zasięgiem wzroku przyciemnione, a granice są miękkie.
- **Granica mapy**: za nią teren jest wyraźnie ciemniejszy. Las, kościół, zamek, wiatrak i chaty za granicą to tylko krajobraz: nie da się tam wejść ani niczego zaznaczyć.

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
