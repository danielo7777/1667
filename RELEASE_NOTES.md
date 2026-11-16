# Wydanie 0.4.0-web (grafika wypalana z modeli 3D)

## Co się zmieniło
- **Nowy potok graficzny.** Gra buduje w przeglądarce własne modele 3D i wypala je do sprite'ów własnym rendererem programowym: z cieniami rzucanymi, okluzją otoczenia i fakturami tynku, muru pruskiego, bali, kamienia, strzechy, gontu i dachówki. Tak powstawała grafika klasycznych RTS-ów, tylko tutaj dzieje się to przy starcie gry. Plików graficznych nadal nie ma.
- **Architektura czterech frakcji.** Rzeczpospolita: dwór z alkierzami, łamanym dachem polskim i wieżyczką z hełmem, baszta z hurdycją. Kozacy: obóz za palisadą z kureniem, wieża na palach, tabor z wozów. Szwedzi: czerwony dwór z miedzianym dachem, kamienna wieża. Moskwa: gród z basztą bramną i kopułką, baszta z bali.
- **Jednostki z animacjami w 8 kierunkach.** Marsz, atak (zamach, pchnięcie piką, strzał z muszkietu, odrzut armaty), praca (rąbanie, kopanie, budowa), noszenie drewna i złota, śmierć. Husaria ma skrzydła i kopie z proporcami, Kozacy szarawary, Szwedzi moriony i piki, Moskwa kaftany i spiczaste czapki. Polegli zostają chwilę na ziemi.
- **Teren.** Malowany piksel po pikselu: trawa w wielu odcieniach, pola uprawne, wydeptane trakty między siedzibami i do złóż, piaszczyste brzegi z trzcinami, runo leśne, kwiaty i kamienie. Woda faluje. Lasy dzielą się na bory i lasy liściaste.
- **Efekty.** Dym z kominów, ogień w kuźni, dym i błysk wystrzałów, lecące kule, wybuchy, płonące budynki, powiewające chorągwie w barwach gracza, pnie po ściętych drzewach.
- **Budowa w trzech etapach**: fundament, szkielet, więźba z rusztowaniem.
- **Krajobraz za granicą mapy**: las, drewniany kościół, zamek, wiatrak i chaty. To tylko tło.
- **Mgła wojny** ma miękkie krawędzie i płynnie się odsłania.
- **Interfejs.** Menu z ilustracją, pasek zasobów z ikonami, portret zaznaczonego obiektu z paskiem życia, przyciski budowy i szkolenia z ikonami wypalonymi z modeli, plansza ładowania.
- **Kamera i ekran.** Zoom wokół kursora (0,6×–1,5×), płótno w rozdzielczości ekranu do 2× (HiDPI), znaczniki rozkazów na ziemi.
- **Bez zmian w zasadach gry.** `game.js`, `ai.js` i `map.js` nie zmieniły się. W `data.js` zmienił się tylko numer wersji.

## Jakość
- 26 testów logiki w Node: zaliczone.
- 50 sprawdzeń E2E w headless Chrome: zaliczone, bez błędów JS.
- Zrzuty z rozgrywki i arkusze sprite'ów oglądano ręcznie. Wygląd nie został sprawdzony na prawdziwym ekranie, a animacji nie oglądano w ruchu.

## Czego w tym wydaniu nie ma
- Kościoła i zamku jako budynków gracza: są tylko w krajobrazie.
- Wersji desktopowej na Stratagus ani paczki Windows (KNOWN_ISSUES.md, punkt 1 i 2).
- Dźwięku, zapisu gry i misji 2–8.

# Wydanie 0.3.0-web (widok izometryczny 2.5D)

## Co się zmieniło
- **Nowy kierunek graficzny.** Świat rysuje się w rzucie izometrycznym 2:1 na Canvas 2D. Teren ma trawę, pola uprawne, drogi z kolein, drzewa, skały, wodę z pianą na brzegu i rzekę. Wszystko powstaje kodem w `web/js/art.js`, bez plików graficznych.
- **Budynki i jednostki.** Dwory, chaty, tartak, folwark, koszary, stajnie, warsztat, kuźnia, wieża i tabor są narysowane z bryłą i dachem w kolorze frakcji. Rusztowanie pojawia się podczas budowy. Jednostki mają sylwetki różne dla frakcji: husaria ze skrzydłami, Kozacy w czapach, szwedzka gwardia z piórem, moskiewscy strzelcy, artyleria z obsługą i chłopi z siekierą.
- **Czytelność.** Pod każdą jednostką i budynkiem jest obrys w kolorze właściciela, zaznaczenie jest zielone (własne) lub czerwone (wrogie), paski zdrowia i postępu budowy są nad obiektami. Jednostka stojąca za budynkiem jest dorysowana na wierzchu, półprzezroczyście.
- **Interfejs.** W górnym pasku widać nazwę i kolor twojej frakcji. Minimapa ma złotą ramkę. Przyciski w panelu poleceń są pogrubione, a teksty w pasku mają cień dla kontrastu.
- **Kamera.** Kółko myszy przybliża i oddala (0,55×–1,7×). Q i E usunięte, bo widok izometryczny nie obraca się. Strzałki i krawędź ekranu przesuwają widok w pikselach na sekundę.
- **Zaznaczanie prostokątem** liczy się na ekranie, a nie w świecie. W rzucie izometrycznym dawne liczenie w świecie nie łapało jednostek.
- **Bez zmian w zasadach gry.** Symulacja, balans, AI, misje i dane jednostek i budynków nie zostały zmienione. Jedyna zmiana w `data.js` to numer wersji.

## Wymagania
- Przeglądarka z obsługą **Canvas 2D** (testowana w Chrome). Bez tego po kliknięciu „Rozpocznij bitwę” pojawia się komunikat w menu (zobacz KNOWN_ISSUES.md).

## Jakość
- 26 testów logiki w Node: zaliczone.
- 46 sprawdzeń E2E w headless Chrome: zaliczone, bez błędów JS. Próg klatek przywrócono do 20 w 0,7 s.
- Zrzuty oglądano ręcznie. Wygląd nie został sprawdzony na prawdziwym ekranie.

## Czego w tym wydaniu nie ma
- **Kościołów i zamków.** Gra nie ma takich budynków, a dodanie ich zmieniłoby ekonomię i AI, więc nie dodano ich w tej zmianie (patrz TASKS.md).
- Wersji desktopowej na Stratagus ani paczki Windows (KNOWN_ISSUES.md, punkt 1 i 2).
- Dźwięku, zapisu gry i misji 2–8.
- Ręcznie malowanej grafiki: wszystko jest proceduralne.

# Wydanie 0.2.0-web (renderowanie 3D)

## Co się zmieniło
- **Grafika 3D w przeglądarce.** Świat renderuje WebGL: teren z wysokościami i kolorami, jednostki, budynki, drzewa i złoża złożone z prymitywów 3D, cieniowanie z jednym źródłem światła.
- **Kamera 3D.** Kółko myszy przybliża i oddala. Q i E obracają kamerę. Strzałki i krawędź ekranu przesuwają ją po terenie.
- **Mgła wojny w 3D.** Nieodkryte tereny są czarne, odkryte, ale poza zasięgiem, są przyciemnione.
- **Oznaczenia i paski** zdrowia, postępu budowy i kolejki rysowane są na ekranie nad obiektami. Podgląd budowy i prostokąt zaznaczania też są w nakładce 2D.
- **Minimapa** pokazuje prostokąt obejmujący widok kamery, przycięty do granic mapy.
- **Bez zmian w zasadach gry.** Symulacja, balans, dane jednostek i budynków, AI i teksty interfejsu nie zostały zmienione.

## Wymagania
- Przeglądarka z obsługą **WebGL**. Bez WebGL po kliknięciu „Rozpocznij bitwę” pojawia się komunikat w menu (zobacz KNOWN_ISSUES.md).

## Jakość
- 26 testów logiki w Node: zaliczone.
- 47 sprawdzeń E2E w headless Chrome: zaliczone, bez błędów JS. Dodano sprawdzenia sceny 3D, zoomu i obrotu kamery.
- Próg liczby klatek w teście E2E obniżono z 20 do 8 w 0,7 s, bo headless Chrome renderuje WebGL programowo. Szczegóły w TEST_REPORT.md.
- Wyglądu 3D nie sprawdzono na prawdziwej karcie graficznej.

## Czego w tym wydaniu nie ma
- Wersji desktopowej na Stratagus ani paczki Windows (KNOWN_ISSUES.md, punkt 1 i 2).
- Dźwięku, zapisu gry i misji 2–8.
- Cieni i modeli z plików. Modele są proceduralne.

## Znane problemy
Pełna lista w KNOWN_ISSUES.md.

---

# Wydanie 0.1.0-web (wersja przeglądarkowa, wersja podglądowa)

## Co było w wydaniu
- Wersja przeglądarkowa w jednym pliku: `dist/index.html`, bez serwera i bez połączenia z siecią.
- **Potyczka**: 4 frakcje (Rzeczpospolita, Kozacy, Szwedzi, Wojska moskiewskie), 3 mapy (Mazowieckie pola, Przeprawa przez Bug, Lasy Podlasia), 3 poziomy AI (łatwy, normalny, trudny).
- **Kampania**: misja 1 „Popioły Mazowsza”. Misje 2–8 są opisane, ale jeszcze nie grywalne.
- Ekonomia (złoto, drewno, żywność, limit ludności), produkcja z kolejkami, technologie w Kuźni, mgła wojny, minimapa, zaznaczanie grup, rozkazy kontekstowe.
- Renderowanie 2D na Canvas (zastąpione w 0.2.0-web).
- Sterowanie opisane w CONTROLS.md.

## Jakość w tamtym wydaniu
- 26 testów logiki w Node: zaliczone.
- 42 sprawdzenia E2E w headless Chrome 153: zaliczone, bez błędów JS.
