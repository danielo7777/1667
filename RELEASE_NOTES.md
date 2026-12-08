# Wydanie 0.7.0-web (duże światy)

## Światy i mapy
- **Siedem rozmiarów potyczki**: Standardowa (×1), Mała (×2), Średnia (×4), Duża (×8), Ogromna (×12), Epicka (×20) i Kolosalna (×25, ok. 52 tys. pól). Mnożnik dotyczy powierzchni świata; jednostki i budynki mają stałą skalę.
- **10 typów map z generatora z ziarnem**: Mazowieckie równiny, Puszcze litewskie, Dolina Wisły, Dzikie Pola, Karpackie przełęcze, Bagna Polesia, Wybrzeże Bałtyku, Smoleńskie pogranicze, Step ukraiński, Pogranicze Rzeczypospolitej, oraz losowy świat. Ta sama liczba ziarna daje ten sam świat.
- **Nowy teren**: rzeki z mostami i brodami, przełęcze w grzbietach górskich, bagna (55% szybkości), morze, jeziora, trakty handlowe (125% szybkości), opuszczone wsie, ruiny zamków i kościołów, miejsca pod osady, odległe złoża. Wszystkie bazy i złoża są połączone lądem.
- Trzy mapy klasyczne z 0.6.0 zostały. **Misje 1–13 mają swoje dotychczasowe mapy** i przebiegają identycznie jak w 0.6.0 (sprawdza to test regresji).

## Rozgrywka
- **Kolejne osady**: Ratusz w menu budowy (350 drewna, 200 zł).
- **Twierdza**: nowy budynek obronny (zamek z działami, wymaga Kuźni).
- **Potyczka**: 2–8 graczy, frakcja, poziom AI i drużyna dla każdego, gotowe układy drużyn, odległość baz, gęstość lasów i złota, limit ludności 100/200/300/500, mgła wojny włączona lub wyłączona.
- **AI na dużych mapach**: zwiad i pamięć odkrytych budynków, kolejne osady, wieże przy przeprawach i przełęczach, patrole, natarcia w fazach (zbiórka, flanka, uderzenie), smycz w pościgu, pierwsze natarcie zależne od rozmiaru mapy (Normalne AI na mapie Epickiej po ok. 17 min).

## Kamera
- Płynny zoom (do 0,5× na dużych mapach), klawisz **Home** (główna siedziba), **dwa razy numer grupy** (kamera na oddział), minimapa: klik, przeciąganie i rozkaz marszu prawym przyciskiem, zarys kadru.

## Silnik
- Teren w sektorach 512×256 px malowanych na żądanie, z pamięcią podręczną LRU (domyślnie 30 MB, zmiana w Opcjach), kopiami połówkowymi przy oddaleniu i podglądem 1/8 zamiast brakującego sektora. Nie ma płótna wielkości mapy.
- Kubełki przestrzenne dla ozdób i zasobów, siatki jednostek i zasobów w symulacji, zbiór obiektów dynamicznych bez drzew.
- Pola odległości liczone porcjami dla dalekich marszów grup, współdzielone bufory A*, etykiety spójnych obszarów, budżet węzłów A* na krok.
- Mgła i minimapa: praca tylko w kadrze i tylko przy zmianach.

## Jakość
- 61 testów logiki w Node, w tym: identyczność przebiegu misji 1–13 z 0.6.0, wygrana bota we wszystkich 13 misjach, generator (10 typów × 3 rozmiary), 2–8 graczy, bagno i trakty, limit ludności, osady i Twierdza, pola odległości, marsz przez mapę Epicką, AI 4 graczy przez 22 min, bitwa 600 jednostek.
- 68 sprawdzeń E2E w headless Chrome, w tym świat Epicki, sektory i limit pamięci, Home, grupy, minimapa, płynny zoom.
- Pomiary wydajności: TEST_REPORT.md.

## Czego w tym wydaniu nie ma
- Pomiaru FPS na komputerze z kartą graficzną (środowisko testowe rasteryzuje programowo).
- Przeniesienia misji na nowe światy (decyzja: misje zachowały mapy).
- Murów i palisad, szyku marszowego, generowania w Web Workerze.

# Wydanie 0.6.0-web (druga kampania: KRESY W OGNIU)

## Nowe misje i mapy
- **Druga kampania, 5 misji (9–13)**, każda z inną mechaniką: Jasyr (uwalnianie jeńców), Przełęcz Wilcza (obrona dwóch przejść przed 8 falami), Poselstwo (eskorta posła bez bazy), Złote Wzgórza (5000 złota w 12 minut), Ostatnia chorągiew (bitwa z Kozakami jako sojusznikiem AI). Opis w CAMPAIGN.md.
- **5 nowych map**: pojezierze, przełęcz w grzbiecie skalnym, rozstaje nad rzeką z dwoma brodami, złote wzgórza, Dzikie Pola z czterema bazami. Generator obsługuje jeziora, grzbiety z przełęczami, wzgórza, rzekę poziomą z brodami i trakty.
- **Nowa jednostka**: Poseł królewski (karmazynowy kontusz, biały koń).
- **Silnik scenariuszy**: neutralne stronnictwa, uwalnianie jeńców, cel „doprowadź jednostki do miejsca”, ochrona jednostek (z wygaśnięciem po celu), fale wyzwalane zbliżeniem lub pomijane po wykonaniu celu, misje bez bazy, limit czasu widoczny w panelu celów.
- **Menu**: lista misji podzielona na dwie kampanie z licznikiem ukończonych.

## Poprawione błędy
- W misji bez budynków pasek pokazywał „Ludność 21/0”. Teraz pokazuje samą liczebność oddziału.

## Jakość
- 46 testów logiki w Node: zaliczone, w tym wygrana bota we wszystkich 13 misjach i nowe testy jeńców, posła i pomijania napadów.
- 52 sprawdzenia E2E w headless Chrome: zaliczone, bez błędów JS.
- Mapy potyczek i misje 1–8 są bez zmian.

## Czego w tym wydaniu nie ma
- Ręcznego przejścia nowych misji przez człowieka: trudność ustawiono na podstawie gier bota.

# Wydanie 0.5.0-web (cała kampania i poprawki błędów)

## Nowe misje
- **Grywalne są wszystkie misje 2–8.** Eskorta konwoju przez puszczę, zdobycie i utrzymanie brodu, szarża husarii na obóz regimentu, obrona osady przed buntem, wypędzenie formacji najemnej, oblężenie twierdzy i finał z dwiema sprzymierzonymi armiami. Opis w CAMPAIGN.md.
- **Silnik scenariuszy.** Cele: budowa, armia, konkretne jednostki, fale wrogów, przetrwanie, zniszczenie budynków, utrzymanie terenu, eskorta. Cele mogą pojawiać się po kolei, a fale wchodzić o czasie, po wykonaniu celu albo gdy konwój minie punkt na trakcie.
- **Sojusze**: gracze mogą być w jednej drużynie (finał). W potyczkach każdy gra sam, jak dotąd.
- **Nowe mapy kampanii** (7) z traktami, oczyszczonymi placami pod umocnienia i trzema bazami w finale. Lista map potyczek się nie zmieniła.
- **Wóz kupiecki**: nowy model 3D z koniem w zaprzęgu i woźnicą. Jedzie sam i nie przyjmuje rozkazów.
- **Odprawa przed misją**, oznaczenie ukończonych misji, przycisk **„Następna misja”** po zwycięstwie, podsumowanie celów na ekranie końca.
- **Znaczniki celów**: pulsujący pierścień z chorągiewką na mapie i migający punkt na minimapie. Panel celów pokazuje postęp.

## Poprawione błędy
- **AI porzucało budowy** po śmierci lub ucieczce budowniczego i nie wracało do nich, a mając dwie takie budowy przestawało się rozwijać. Teraz wysyła najbliższego pracownika.
- **AI gromadziło drewno** (1300–2000) przy braku złota na wojsko. Teraz część drwali przechodzi do kopalni.
- **Bezczynne jednostki stały jedna na drugiej.** Teraz się rozsuwają.
- **Start bitwy blokował stronę** na prawie sekundę naraz. Teraz grafika przygotowuje się w porcjach z paskiem postępu.
- **Komunikaty z poprzedniej gry** zostawały na ekranie po ponownym starcie lub w następnej misji.
- **AI obrońców zawracało wojsko z fal misji** do punktu zbiórki; teraz wojsko z fal słucha tylko skryptu misji.
- **Wojsko startowe misji przekraczało limit ludności**, przez co gracz nie mógł szkolić; silnik dostawia chaty.

## Jakość
- 38 testów logiki w Node: zaliczone, w tym wygrana bota w każdej misji.
- 52 sprawdzenia E2E w headless Chrome: zaliczone, bez błędów JS.
- Zasady potyczek się nie zmieniły. Zmiany w AI (powrót do budów, podział pracowników) działają też w potyczkach.

## Czego w tym wydaniu nie ma
- Ręcznego przejścia misji przez człowieka: trudność ustawiono na podstawie gier bota.
- Wersji desktopowej na Stratagus, dźwięku i zapisu gry.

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
