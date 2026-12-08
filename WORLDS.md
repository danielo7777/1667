# Światy, rozmiary map i silnik dużych map (od 0.7.0)

## Rozmiary

Rozmiar to mnożnik **powierzchni** świata względem mapy standardowej 52×40 (2080 pól). Jednostki i budynki mają tę samą skalę na każdej mapie: większa mapa to więcej przestrzeni, a nie większe obrazki.

| Rozmiar | Mnożnik | Przykładowe wymiary | Pól |
|---|---|---|---|
| Standardowa | ×1 | 52×40 | ~2,1 tys. |
| Mała | ×2 | 73×57 | ~4,2 tys. |
| Średnia | ×4 | 104×80 | ~8,3 tys. |
| Duża | ×8 | 147×113 | ~16,6 tys. |
| Ogromna | ×12 | 180×139 | ~25 tys. |
| Epicka | ×20 | 232×179 | ~41,6 tys. |
| Kolosalna | ×25 | 260×200 | ~52 tys. |

Proporcje boków zależą od typu mapy (step jest szerszy, wybrzeże wyższe), ale powierzchnia mieści się w ±4% od mnożnika. Sprawdza to test logiki.

## Typy map (10)

Każdy typ to zestaw parametrów jednego generatora (`R.MAP_TEMPLATES` w `data.js`, `R.createWorld` w `map.js`). Ten sam typ, rozmiar, liczba graczy i ziarno dają zawsze ten sam świat.

| Typ | Charakter |
|---|---|
| Mazowieckie równiny | pola uprawne, zagajniki, gęsta sieć traktów, dwie rzeczki z brodami, dużo wsi |
| Puszcze litewskie | ogromne puszcze z polanami (ponad połowa lądu pod lasem), jeziora, trakty przez las |
| Dolina Wisły | szeroka rzeka z mostami i brodami, łęgi (bagna nad brzegami), druga rzeka, nadrzeczne wsie |
| Dzikie Pola | bezkresny step, kurhany, bardzo mało drewna, rzeka z brodami, odległe złoża |
| Karpackie przełęcze | grzbiety górskie (ok. 25% mapy to skały), przejścia tylko przełęczami na traktach, bogate złoża |
| Bagna Polesia | rozległe bagna (spowalniają wojsko prawie o połowę), oczka wodne, groble, wyspy suchego lądu |
| Wybrzeże Bałtyku | morze wzdłuż północnej krawędzi, ujścia rzek z mostami, nadmorskie bory |
| Smoleńskie pogranicze | lasy, dwie rzeki, wzgórza i wiele ruin warowni na spornej granicy |
| Step ukraiński | step przecięty wielką rzeką z brodami, drzewa nad wodą, chutory |
| Pogranicze Rzeczypospolitej | wszystkiego po trochu: wzgórza, rzeka, lasy, wsie, ruiny |

Do tego **Losowy świat**: typ wybrany przez ziarno. Trzy mapy klasyczne z 0.6.0 (dla dwóch graczy) zostały bez zmian.

## Teren i jego wpływ na grę

- **Rzeki** blokują przemarsz. Przejść da się tylko **mostem** albo **brodem**. Trakty przechodzą przez rzekę mostem lub brodem (zależnie od typu mapy), a dodatkowe brody leżą z dala od traktów.
- **Przełęcze**: tam, gdzie trakt przecina grzbiet górski, generator wycina przejście. To naturalne punkty obrony.
- **Bagno**: przejezdne, ale jednostka idzie z szybkością 55%. Nie wolno na nim budować. Wyszukiwanie tras liczy koszt bagna i omija je, jeśli się opłaca.
- **Trakty handlowe**: szybkość ×1,25. Łączą bazy, wsie, ruiny i miejsca pod osady.
- **Opuszczone wsie i ruiny** (zamki, kościoły): przeszkody, przy ruinach często leży złoże.
- **Miejsca pod osady**: polany z dwoma złożami złota na mapach od rozmiaru Mała.
- **Złoża**: jedno przy każdej bazie, drugie dalej (od rozmiaru Średnia), reszta rozsiana daleko od baz.
- **Lasy**: płaty z polanami (kwantyl szumu, więc udział lasu nie zależy od ziarna) i zagajniki.

Generator gwarantuje, że każda baza jest połączona lądem z bazą pierwszego gracza i że do każdego złoża da się dojść. W razie potrzeby wycina przejście (most, bród lub przecinkę).

## Rozwój państwa

- **Ratusz** można postawić jako kolejną osadę (350 drewna, 200 zł). Przyjmuje surowce, szkoli pracowników i daje ludność.
- **Twierdza** (400 drewna, 350 zł, wymaga Kuźni): zamek z działami (atak 14, zasięg 7, 2400 punktów wytrzymałości).
- **Limit ludności** na gracza: 100, 200, 300 albo 500 (ustawienie potyczki). Domy i Ratusze nie podniosą go wyżej.

## Ustawienia potyczki

Typ świata, rozmiar, ziarno (puste pole: nowy świat w każdej bitwie), 2–8 graczy (frakcja, poziom AI i drużyna dla każdego), gotowe układy drużyn (każdy na każdego, dwie drużyny, wszyscy przeciw graczowi), odległość między bazami (bliska, średnia, daleka), gęstość lasów i złota, limit ludności, mgła wojny włączona albo wyłączona.

## AI na dużych mapach

Tryb dużej mapy włącza się na mapach powyżej 5000 pól (od rozmiaru Średnia). Na mapach klasycznych i w misjach AI działa jak w 0.6.0.

- **Zwiad**: zwiadowca (najchętniej jazda) najpierw sprawdza miejsca startowe wrogów, potem nieodkryte rejony. Zwiadowca nie wdaje się w walkę.
- **Pamięć**: AI atakuje budynki, które ktoś z jego ludzi widział. Bez takiej wiedzy idzie na nieodkryte miejsce startowe wroga.
- **Gospodarka**: więcej pracowników, chat i folwarków. Nowe osady przy wolnych złożach z dala od wrogów; na czas zbierania na Ratusz AI wstrzymuje szkolenie.
- **Punkty strategiczne**: wieże (u Kozaków tabory) przy przeprawach i przełęczach bliższych własnej bazie niż wrogom.
- **Patrole** między osadami i umocnionymi przeprawami.
- **Natarcie** w trzech fazach: zbiórka w 1/3 drogi, wyjście na flankę (co drugie natarcie z drugiej strony), uderzenie.
- **Smycz**: poza natarciem wojsko nie goni wroga dalej niż ok. 28 pól od własnych osad.
- **Czas pierwszego natarcia** rośnie z rozmiarem mapy (przykład: Normalne AI na mapie Epickiej po ok. 17 minutach), żeby był czas na rozbudowę.

## Silnik dużych map

| Element | Rozwiązanie |
|---|---|
| Teren | Sektory 512×256 px malowane na żądanie, pamięć podręczna LRU (domyślnie 30 MB, do zmiany w Opcjach: 20/30/60/120 MB). Przy oddaleniu trzymane są tylko kopie połówkowe. Zamiast brakującego sektora rysowany jest podgląd 1/8. Nie ma jednego płótna wielkości mapy. |
| Ozdoby, drzewa, złoża | Kubełki 16×16 pól. Renderer przegląda tylko kubełki w kadrze. |
| Mgła | Wygładzanie i odświeżanie tekstury tylko w kadrze i tylko wtedy, gdy mgła się zmienia. Widzenie liczone raz na kafelek i zasięg. |
| Minimapa | Jedna warstwa ImageData (odświeżana co 0,4 s), na niej co klatkę jednostki i zarys kadru. |
| Wyszukiwanie obiektów | Siatki 8×8 pól: jednostki i budynki (co krok), zasoby (stałe). Wybór celu i najbliższego zasobu daje te same wyniki co pełny przegląd. |
| Trasy | A* ze współdzielonymi buforami. Dalekie marsze grup korzystają z **pól odległości** (Dijkstra od celu, liczona porcjami po 5000 węzłów na krok, wspólna dla całego oddziału i każdego rodzaju broni). Szybkie „nie ma drogi” z etykiet spójnych obszarów. Budżet węzłów A* na krok. |
| AI | Myślenie co 0,9–2,2 s, gracze AI przesunięci w czasie. Kosztowniejsze części (pamięć budynków, wieże) co kilka cykli. |
| Symulacja | Stały krok 0,05 s, niezależny od liczby klatek. |

Pomiary są w [TEST_REPORT.md](TEST_REPORT.md).
