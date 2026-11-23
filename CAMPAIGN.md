# Kampania: POPIÓŁ I KORONA

Kampania ma 8 misji i **wszystkie są grywalne**. Każdą można zagrać od razu, bez odblokowywania. Ukończone misje są oznaczone na liście (zapis w przeglądarce), a po zwycięstwie przycisk „Następna misja” prowadzi do odprawy kolejnej.

## Osnowa
Rok 1667. Fikcyjny rotmistrz Jan Żegocki odbudowuje zniszczone dobra i zabezpiecza szlaki. Wszystkie oddziały przeciwnika są zmyślone (w grze mają dopisek „fikcja”).

## Oznaczenia historyczne
- **fikcja**: wydarzenia wymyślone na potrzeby gry,
- **tło historyczne**: osadzone w realiach XVII wieku, ale wydarzenia są zmyślone,
- **alternatywna historia**: wyraźne odstępstwo od tego, co się wydarzyło.

Projekt nie twierdzi, że przedstawia prawdziwe wydarzenia z 1667 roku.

## Przebieg misji
Przed misją jest odprawa z opisem, listą celów i radami. W grze panel celów pokazuje postęp (np. „dotarło 1/2”, „zostało 0:46”), a cele z miejscem na mapie mają pulsujący znacznik z chorągiewką i migający punkt na minimapie. Niektóre cele pojawiają się dopiero po wykonaniu poprzednich.

**Porażka** we wszystkich misjach: utrata wszystkich budynków. W misji 2 także rozbicie konwoju.

## Misje

| Nr | Nazwa | Etykieta | Mapa | Przeciwnik | Cele |
|---|---|---|---|---|---|
| 1 | Popioły Mazowsza | fikcja | Mazowieckie pola 48×36 | 6 najemników po 4 min | folwark, koszary, 4 żołnierzy, odeprzeć napad |
| 2 | Droga przez puszczę | fikcja | Trakt przez puszczę 56×40 | 3 zasadzki maruderów | doprowadzić 2 z 3 wozów kupieckich, rozbić zasadzki |
| 3 | Nad Bugiem | tło historyczne | Bród na Bugu 56×40 | 2 wieże i straż przy brodzie, 2 fale kontrataku | zburzyć wieże, utrzymać bród 45 s, odeprzeć kontratak |
| 4 | Chorągwie na horyzoncie | tło historyczne | Pola pod Zborowem 58×40 | regiment z bazą (AI łatwe) | stajnia, 4 husarzy, zniszczyć Dwór |
| 5 | Dym nad kresami | fikcja | Pogranicze 52×40 | zbuntowany pułk z bazą (AI trudne) i 2 najazdy | przetrwać 8 min (potem posiłki), zniszczyć Obóz |
| 6 | Szwedzki cień | alternatywna historia | Rozlewisko 56×42 | formacja z bazą, wieżami przy brodzie (AI łatwe, atak po 8 min) | zniszczyć wszystkie budynki wroga |
| 7 | Twierdza nad rzeką | fikcja | Twierdza nad rzeką 60×44 | gród z garnizonem i 3 wieżami na przedpolu (AI trudne, obronne, 2 wypady) | zburzyć wieże, zdobyć gród (warsztat i armaty zalecane) |
| 8 | Ogień i stal | fikcja | Pole bitwy na kresach 64×48 | dwie sprzymierzone armie z bazami | pokonać obie armie |

### Szczegóły
- **Misja 1** (samouczek): start 300 zł, 250 drewna. Napad po 240 s z północnego wschodu.
- **Misja 2**: na start 4 piechurów, 3 muszkieterów i 2 rajtarów. Wozy ruszają po 150 s i jadą traktem same, bez rozkazów gracza. Zasadzki wychodzą z lasu, gdy konwój mija kolejne odcinki traktu.
- **Misja 3**: gotowe koszary i 7 żołnierzy. Bród uznaje się za zajęty, gdy stoją przy nim twoje wojska, a nie ma tam wroga. Kontratak wchodzi 8 s i 75 s po zajęciu brodu.
- **Misja 4**: gotowe koszary. Cel „zniszcz Dwór” pojawia się po wystawieniu 4 husarzy.
- **Misja 5**: dwie wieże i koszary. Najazdy po 170 s i 330 s, posiłki (piechota, rajtarzy, 2 husarzy) po 480 s.
- **Misja 6**: rozbudowana osada gracza. Przeciwnik zaczyna z małym zapasem i atakuje dopiero po 8 minutach.
- **Misja 7**: gotowe koszary i kuźnia. Załoga grodu broni się i robi wypady po 320 s i 600 s, ale nie rusza całą armią na osadę.
- **Misja 8**: pełna osada z dwiema wieżami, kuźnią i dwiema armatami. Armia wschodnia atakuje po 6 minutach, północna po 8.

## Jak sprawdzono, że misje da się wygrać
Testy logiki (`tests/run_tests.js`) uruchamiają każdą misję z botem po stronie gracza. Ekonomię i obronę prowadzi wbudowane AI na poziomie normalnym, a gdy jest cel z miejscem na mapie i co najmniej 14 żołnierzy, wojsko rusza tam marszem z atakiem. Bot wygrywa wszystkie 8 misji. Czasy z ostatniego przebiegu:

| Misja | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|
| Czas zwycięstwa | 4:23 | 3:23 | 5:09 | 9:11 | 8:00 | 6:00 | 8:26 | 17:34 |
| Straty bota | 0 | 0 | 7 | 22 | 23 | 15 | 35 | 90 |

Bot gra prosto (nie wycofuje rannych, nie omija wież), więc to dowód, że misje są wygrywalne, a nie miara trudności dla człowieka. Ręcznie od początku do końca żadnej misji nie przechodzono.
