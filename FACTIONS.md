# Frakcje i jednostki

Frakcje mają wspólny szkielet: pracownik, piechota, strzelcy, jazda i artyleria. Jednostka elitarna jest w trzech frakcjach (Rzeczpospolita, Szwedzi, Wojska moskiewskie). Statystyki są w `web/js/data.js`. Rozpiska jest **uproszczona** względem planu projektu: nie ma wariantów takich jak smok czy pikinier (patrz KNOWN_ISSUES.md).

Koszty: złoto (zł), drewno, żywność. Czas: sekundy szkolenia.

## Rzeczpospolita Obojga Narodów
Główny budynek: **Ratusz**.

| Jednostka | Koszt | Czas | Szkolona w | HP | Obrażenia | Zasięg |
|---|---|---|---|---|---|---|
| Chłop (pracownik) | 40 zł, 1 żyw. | 10 s | Ratuszu | 40 | 4 | 1 |
| Piechur | 60 zł, 1 żyw. | 14 s | Koszarach | 80 | 7 | 1 |
| Muszkieter | 70 zł, 10 drewna, 1 żyw. | 18 s | Koszarach | 55 | 9 | 4,5 |
| Rajtar | 110 zł, 20 drewna, 2 żyw. | 24 s | Stajni | 110 | 11 | 1 |
| Lekka armata | 150 zł, 100 drewna, 2 żyw. | 35 s | Warsztacie | 90 | 28 | 6 |
| **Husarz** (elita) | 200 zł, 40 drewna, 2 żyw. | 40 s | Stajni | 170 | 16 | 1 |

Szarża: jednostka konna, która przejechała co najmniej 3 kafelki, zadaje przy pierwszym trafieniu większe obrażenia. Mnożnik to 1,5 dla zwykłej jazdy i 2,5 dla Husarza.

## Kozacy
Główny budynek: **Obóz**. Specjalny budynek: **Kozacki tabor** (tylko ta frakcja).

| Jednostka | Koszt | Czas | Szkolona w | HP | Obrażenia | Zasięg |
|---|---|---|---|---|---|---|
| Chłop (pracownik) | 40 zł, 1 żyw. | 10 s | Obozie | 40 | 4 | 1 |
| Kozak pieszy | 50 zł, 1 żyw. | 14 s | Koszarach | 90 | 8 | 1 |
| Kozak z samopałem | 70 zł, 10 drewna, 1 żyw. | 18 s | Koszarach | 55 | 8 | 5 |
| Kozak konny | 110 zł, 20 drewna, 2 żyw. | 24 s | Stajni | 95 | 9 | 1 |
| Lekka armata | 150 zł, 100 drewna, 2 żyw. | 35 s | Warsztacie | 90 | 28 | 6 |

Kozacy nie mają jednostki elitarnej w tej wersji.

## Szwedzi
Główny budynek: **Dwór**.

| Jednostka | Koszt | Czas | Szkolona w | HP | Obrażenia | Zasięg |
|---|---|---|---|---|---|---|
| Robotnik (pracownik) | 40 zł, 1 żyw. | 10 s | Dworze | 40 | 4 | 1 |
| Piechur | 60 zł, 1 żyw. | 14 s | Koszarach | 80 | 7 | 1 |
| Muszkieter | 70 zł, 10 drewna, 1 żyw. | 18 s | Koszarach | 55 | 9 | 4,5 |
| Rajtar | 110 zł, 20 drewna, 2 żyw. | 24 s | Stajni | 110 | 11 | 1 |
| Ciężka armata | 200 zł, 130 drewna, 3 żyw. | 45 s | Warsztacie | 110 | 36 | 6,5 |
| **Gwardia szwedzka** (elita) | 120 zł, 1 żyw. | 24 s | Koszarach | 130 | 11 | 1 |

## Wojska moskiewskie
Główny budynek: **Gród**.

| Jednostka | Koszt | Czas | Szkolona w | HP | Obrażenia | Zasięg |
|---|---|---|---|---|---|---|
| Chłop (pracownik) | 40 zł, 1 żyw. | 10 s | Grodzie | 40 | 4 | 1 |
| Milicjant | 60 zł, 1 żyw. | 14 s | Koszarach | 85 | 7 | 1 |
| Strzelec | 70 zł, 10 drewna, 1 żyw. | 18 s | Koszarach | 55 | 9 | 5 |
| Jazda bojarska | 110 zł, 20 drewna, 2 żyw. | 24 s | Stajni | 120 | 11 | 1 |
| Lekka armata | 150 zł, 100 drewna, 2 żyw. | 35 s | Warsztacie | 90 | 28 | 6 |
| **Strzelcy moskiewscy** (elita) | 110 zł, 20 drewna, 1 żyw. | 26 s | Koszarach | 95 | 12 | 5 |

## Różnice między frakcjami
Frakcje różnią się statystykami z tabel, jednostką elitarną i budynkiem Kozaków. Szarża dotyczy całej jazdy, a Husarz ma mocniejszą. Osobnych mechanik frakcyjnych poza tym nie ma. Liczby zmieniaj wyłącznie w `data.js`.
