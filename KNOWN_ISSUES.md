# Znane problemy i ograniczenia

## Blokery

### 1. Wersja desktopowa na Stratagus nie została zbudowana
Projekt przewidywał wersję desktopową na silniku Stratagus. **Nie powstała.**
- W środowisku, w którym powstał kod, brakowało bibliotek SDL2 i Lua (nagłówków i `pkg-config`).
- Instalacja pakietów była w tym środowisku zablokowana, więc nie dało się ich doinstalować.
- Dostęp do GitHuba działał, więc samo źródło Stratagus da się pobrać. Brakuje zależności budowania.

Do dokończenia potrzebne jest:
1. Zainstalowanie SDL2 i Lua w środowisku budowania (lub w systemie autora).
2. Zbudowanie Stratagus i sprawdzenie, że działa na pustej mapie.
3. Przeniesienie danych gry do formatu, którego oczekuje Stratagus (jednostki, budynki, mapy, misje).

Do tego czasu skrypty `build_game.bat` i `run_game.bat` **nie istnieją**, bo nie byłyby czymś, co faktycznie działa.

### 2. Brak paczki Windows
Zależy od punktu 1.

## Grafika (sprite'y wypalane z modeli 3D, Canvas 2D)
- **Start rozgrywki trwa 2–3 s.** Grafika przygotowuje się w porcjach z paskiem postępu; najdłuższa przerwa w odświeżaniu strony zmierzona w headless Chrome to ok. 260 ms (wcześniej ok. 960 ms).
- **Klatki animacji jednostek dopiekają się w tle.** Przez pierwsze sekundy po pojawieniu się nowego typu jednostki widać jej uproszczoną animację (najbliższa gotowa klatka), aż wypalą się wszystkie kierunki.
- **Kościół i zamek są tylko krajobrazem.** Stoją w pasie za granicą mapy, razem z wiatrakiem i chatami. Nie są budynkami gracza: dodanie ich do listy budynków zmieniłoby ekonomię i AI.
- **Grafikę tworzy kod, nie grafik.** Modele są zbudowane z prostych brył z proceduralnymi fakturami. Twarzy, dłoni i drobnych detali postaci nie widać, a przy największym zbliżeniu widać uproszczenia.
- **Cienie nie padają z obiektu na obiekt.** Każdy sprite ma własny cień na ziemi; cień drzewa nie kładzie się na ścianie budynku, a cień jednostki może zajść na obiekt za nią.
- **Kolejność rysowania liczy się od środka obiektu.** Przy dużych budynkach jednostka tuż przy narożniku może zostać narysowana w złej kolejności.
- **Teren jest płaski** i ma rozdzielczość 64×32 px na kafelek. Na ekranach o dużej gęstości pikseli teren jest powiększany i mniej ostry niż sprite'y.
- **Pamięć**: teren zajmuje ok. 26 MB, a atlasy klatek po 4 MB na stronę. W dłuższej grze dwóch frakcji zmierzono 3 strony; górnej granicy przy czterech frakcjach nie mierzono.
- **Animacje**: marsz, atak, praca i śmierć. Brak animacji bezczynności i osobnych animacji ładowania broni.
- **Zniszczony budynek znika** w dymie i zostawia wypalony ślad, bez gruzów.
- **Przeglądarka bez Canvas 2D** nie uruchomi bitwy: pojawi się komunikat w menu. Tej ścieżki nie sprawdzono.
- **Czas na prawdziwym sprzęcie nie jest zmierzony.** Pomiary z headless Chrome są w TEST_REPORT.md.

## Ograniczenia gry

- **Kampanie**: wszystkie 13 misji jest grywalnych, ale ich trudność ustawiono na podstawie gier bota, a nie ludzi. Misja 8 jest wyraźnie najtrudniejsza. Kolejność nie jest wymuszana: każdą misję można zagrać od razu.
- **Misja 11 (Poselstwo)** jest krótka (bot kończy ją w ok. 1 min). Jest wymagająca tylko wtedy, gdy gracz wyśle posła przodem, bez eskorty.
- **Misja 9 (Jasyr)**: jeńcy uwolnieni podczas walki przy obozie mogą zginąć od pocisków, zanim się wycofają. Najpierw trzeba rozbić straż i wieżę.
- **Wozy kupieckie** jadą najkrótszą drogą, nie zawsze środkiem traktu.
- **Postęp kampanii** zapisuje się w pamięci przeglądarki; w trybie prywatnym lub po wyczyszczeniu danych znaczniki ukończenia znikają.
- **Mapy**: 3 zamiast 6 z planu.
- **Rozpiska jednostek uproszczona**: brak części wariantów z planu (np. smoka i pikiniera). Kilka jednostek ma jedną wersję zamiast kilku. Szczegóły w FACTIONS.md.
- **Brak dźwięku i muzyki**.
- **Brak zapisu i wczytania gry**.
- **AI widzi całą mapę**: nie działa na nim mgła wojny.
- **Jednostki w ruchu i w walce mogą się nakładać.** Rozsuwają się tylko bezczynne (od wersji 0.5.0).
- **Balans jest wstępny**. Na trudnym poziomie niebroniona baza przegrywa po kilku minutach. W jednym przebiegu testowym Ratusz padł po 4 min 37 s.

## Ograniczenia środowiska testowego
- Testy E2E uruchamiano tylko na headless Chrome 153 w Linuksie. Firefox, Safari, Edge i Chrome na Windows/macOS nie były sprawdzane.
- Brak wsparcia dotyku i urządzeń mobilnych. Sterowanie zakłada mysz i klawiaturę.
- Oceny wizualnej dokonano na zrzutach z headless Chrome, nie na ekranie użytkownika. Animacji w ruchu nie oglądano: sprawdzono pojedyncze klatki.

## Dystrybucja
- `dist/` jest w `.gitignore`. Plik `dist/index.html` powstaje lokalnie przez `scripts/build_web.sh`.
