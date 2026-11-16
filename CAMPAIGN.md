# Kampania: POPIÓŁ I KORONA

Kampania ma 8 misji. **Grywalna jest tylko misja 1.** Pozostałe są opisane w danych gry, ale nie mają jeszcze warunków zwycięstwa ani odpraw.

## Osnowa
Główny bohater to fikcyjny rotmistrz Jan Żegocki. Po latach wojny otrzymuje zadanie odbudowy zniszczonych dóbr i zabezpieczenia szlaków handlowych.

## Oznaczenia historyczne
Każda misja ma etykietę, która mówi, jak blisko faktów się trzyma:
- **fikcja**: wydarzenia wymyślone na potrzeby gry,
- **tło historyczne**: osadzone w realiach XVII wieku, ale wydarzenia są zmyślone,
- **alternatywna historia**: wyraźne odstępstwo od tego, co się wydarzyło.

Projekt nie twierdzi, że przedstawia prawdziwe wydarzenia z 1667 roku.

## Misje

| Nr | Nazwa | Etykieta | Status | Opis |
|---|---|---|---|---|
| 1 | Popioły Mazowsza | fikcja | **grywalna** | Samouczek: odbuduj folwark, zbierz surowce, zbuduj koszary i odeprzyj napad niedobitków najemników |
| 2 | Droga przez puszczę | fikcja | zaplanowana | Ochrona kupców i zabezpieczenie leśnego traktu |
| 3 | Nad Bugiem | tło historyczne | zaplanowana | Zdobycie przeprawy i obrona mostu |
| 4 | Chorągwie na horyzoncie | tło historyczne | zaplanowana | Rozbudowa stajni i szarża jazdy |
| 5 | Dym nad kresami | fikcja | zaplanowana | Starcie z fikcyjnymi oddziałami kozackimi |
| 6 | Szwedzki cień | alternatywna historia | zaplanowana | Starcie z niedobitkami szwedzkiej formacji najemnej |
| 7 | Twierdza nad rzeką | fikcja | zaplanowana | Oblężenie silnie umocnionej pozycji |
| 8 | Ogień i stal | fikcja | zaplanowana | Duża finałowa bitwa z kilkoma bazami |

## Misja 1: szczegóły
- Mapa: Mazowieckie pola (48 × 36).
- Start: 300 zł, 250 drewna, 4 żywności.
- Cele: odbudować folwark, zbudować koszary, wyszkolić 4 żołnierzy, odeprzeć napad.
- Napad: po **240 s** z prawego górnego rogu mapy wchodzi 6 najemników. Bez rozkazów idą w stronę Ratusza.
- **Zwycięstwo**: wszystkie 4 cele spełnione (folwark, koszary, 4 żołnierzy, odparty napad). Odparty napad oznacza, że wszyscy najemnicy zginęli.
- **Porażka**: utrata wszystkich budynków.

Zwycięstwo w misji 1 jest sprawdzone w testach logiki (gracz sterowany skryptem). Test E2E uruchamia misję w przeglądarce i sprawdza cele oraz 300 s symulacji, ale nie przechodzi misji do końca ręcznie.
