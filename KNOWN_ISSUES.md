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

## Grafika (widok izometryczny 2.5D, Canvas 2D)
- Świat rysuje się na **Canvas 2D**, bez WebGL. Przeglądarka bez kontekstu 2D nie uruchomi bitwy: po kliknięciu „Rozpocznij bitwę” pojawi się komunikat w menu. Tej ścieżki nie sprawdzono.
- **Grafika jest proceduralna.** Teren, budynki, rusztowania, jednostki, drzewa i złoża rysuje kod w `web/js/art.js` (linie, elipsy, gradienty). Nie ma plików graficznych ani grafika, który by je malował ręcznie. Styl jest spójny i czytelny, ale detale są prostsze niż w dopracowanych grach tego typu.
- **Brak kościołów i zamków.** Gra nie ma takich budynków (lista w BUILDINGS.md). Dodanie ich do listy zmieniłoby budynki, ekonomię i AI, a to było poza zakresem tej zmiany. Patrz TASKS.md.
- **Animacje są proste.** Pieszy ma dwie klatki kroku, konie dwie, bez animacji ataku i śmierci.
- **Brak cieni rzucanych.** Pod obiektami są plamy cienia. Teren jest płaski: wysokość nie wpływa na rzut ani na ruch. Głazy na skałach są rysunkiem, nie przeszkodą wysokości.
- **Jednostki za budynkiem są półprzezroczyste** na wierzchu, żeby ich nie stracić z oczu. To rozwiązanie uproszczone, a nie prawdziwe prześwitywanie dachu.
- **Mgła wojny działa z rozdzielczością jednego kafelka**: granice odkrycia są ostre, bez miękkiego przejścia.
- **Wybór obiektu** sprawdza kształt sprite'a (maska alfa) dla budynków i drzew, a dla jednostek prostokąt wokół sylwetki. Na krawędziach może trafić obok rysunku.
- **Zoom działa wokół środka ekranu**, nie wokół kursora.
- **Brak skalowania do gęstości pikseli.** Na ekranach HiDPI (Retina) obraz może być mniej ostry, bo płótno ma rozmiar w pikselach CSS.
- **Czas na prawdziwym sprzęcie nie jest zmierzony.** Pomiary z headless Chrome są w TEST_REPORT.md.

## Ograniczenia gry

- **Kampania**: grywalna jest tylko misja 1 z 8 (patrz CAMPAIGN.md).
- **Mapy**: 3 zamiast 6 z planu.
- **Rozpiska jednostek uproszczona**: brak części wariantów z planu (np. smoka i pikiniera). Kilka jednostek ma jedną wersję zamiast kilku. Szczegóły w FACTIONS.md.
- **Brak dźwięku i muzyki**.
- **Brak zapisu i wczytania gry**.
- **AI widzi całą mapę**: nie działa na nim mgła wojny.
- **Jednostki nakładają się**: brak rozsuwania przy zbiorze w jednym punkcie.
- **Balans jest wstępny**. Na trudnym poziomie niebroniona baza przegrywa po kilku minutach. W jednym przebiegu testowym Ratusz padł po 4 min 37 s.

## Ograniczenia środowiska testowego
- Testy E2E uruchamiano tylko na headless Chrome 153 w Linuksie. Firefox, Safari, Edge i Chrome na Windows/macOS nie były sprawdzane.
- Brak wsparcia dotyku i urządzeń mobilnych. Sterowanie zakłada mysz i klawiaturę.
- Oceny wizualnej dokonano na zrzutach z headless Chrome, nie na ekranie użytkownika.

## Dystrybucja
- `dist/` jest w `.gitignore`. Plik `dist/index.html` powstaje lokalnie przez `scripts/build_web.sh`.
