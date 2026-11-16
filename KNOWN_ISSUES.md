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

## Wymagania grafiki 3D
- Wersja przeglądarkowa renderuje świat przez **WebGL 1**. Przeglądarka bez WebGL nie uruchomi bitwy: po kliknięciu „Rozpocznij bitwę” pojawi się komunikat w menu.
- Modele 3D są złożone z prymitywów (prostopadłościanów, walców, stożków, elipsoid) i są rysowane proceduralnie. Nie ma plików modeli ani tekstur. To celowe: nie ma zewnętrznych zasobów i ryzyka licencyjnego, ale modele są proste.
- Cienie nie są rysowane. Oświetlenie to jedno źródło światła kierunkowego.
- Jednostki poruszają się w płaszczyźnie gry, a wysokość terenu jest tylko wizualna. Skały i woda mają wysokość, ale nie zmieniają zasad ruchu.
- Mgła wojny działa z rozdzielczością jednego kafelka: granice odkrycia są ostre, bez miękkiego przejścia.
- Testy E2E uruchamiają WebGL programowo (SwiftShader). Na prawdziwej karcie graficznej wydajność i wygląd mogą się różnić.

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
