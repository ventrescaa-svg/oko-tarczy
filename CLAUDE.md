# Oko Tarczy – kontekst projektu (stan na 2026-12-26)

Aplikacja do automatycznego liczenia punktów w darta (501/301/701, Cricket, tryby treningowe) kamerą telefonu, w stylu Dartsmind.
Rozmawiamy po polsku, prosto, bez żargonu. Użytkownik testuje na prawdziwej tarczy i zgłasza wyniki.

## Pliki i wdrożenie
- Cała aplikacja to jeden plik `oko-tarczy.html` (bez kroku budowania, edytuj go bezpośrednio).
  - 1. `<script>`: rdzeń `DartCore` (UMD, działa też w Node przez `module.exports`): geometria tarczy,
    kalibracja, wykrywanie, śledzenie tarczy, gra.
  - 2. `<script>`: aplikacja (UI, kamera, `processFrame`, `onDart`, poprawki, Nauka AI, ustawienia).
  - Przy każdej zmianie podbij `APP_VERSION` (widać ją w nagłówku Menu: „Menu · wersja …”, też w dzienniku i w manifeście eksportu).
- Wdrożenie: push na `main` w `ventrescaa-svg/oko-tarczy`, GitHub Pages:
  https://ventrescaa-svg.github.io/oko-tarczy/oko-tarczy.html (ok. 1–2 min). Użytkownik oczekuje,
  że gotowa poprawka zostanie od razu wypchnięta. Pracuj w jednym czacie naraz (dwa czaty nadpisywały sobie zmiany).
- `narzedzia/`: test na prawdziwych rzutach (opis niżej).
- Przeprowadzka na Cloudflare Pages (w toku; sekcja „Przeprowadzka na Cloudflare” niżej): od 2026.12.04c strona działa też pod https://oko-tarczy.pages.dev/ (Piotr) i https://oko-tarczy.pages.dev/znajomi, budowana z `dist/` (`npm run build`) przy każdym pushu na `main`. Repozytorium ma być prywatne; do tego czasu GitHub Pages działa jak wyżej.
- Wersja dla znajomych: `znajomi.html` (https://oko-tarczy.pages.dev/znajomi, stary adres https://ventrescaa-svg.github.io/oko-tarczy/znajomi.html), zamrożona kopia. Zmieniaj tylko `oko-tarczy.html`; kopię odświeża `python3 narzedzia/wydaj_znajomym.py`, i to tylko na prośbę Piotra (sekcja niżej).

## Sprzęt i ustawienie użytkownika
- Galaxy S26, przeglądarka (Chrome/Brave), telefon pionowo na statywie z PRAWEJ strony tarczy,
  ok. 48° do tarczy, ok. 1 m od bulla, na wysokości bulla. Statyw drga (jest śledzenie tarczy).
- Wideo 1080x1920, przetwarzanie w skali 0,5 (540x960): ok. 0,92 px/mm w poziomie, 1,59 px/mm w pionie.
  Tarcza zajmuje ok. 58% szerokości kadru, z prawej ok. 1/3 kadru to pusta ściana.
- Rzutki: srebrna baryłka (wolfram) 40 mm, CZARNY stalowy grot 25 mm. Rzutka na obrazie biegnie
  prawie poziomo, grot jest po prawej (strona kamery), lotka po lewej.

## Wykrywanie (Detector.analyze)
1. Ruch, uspokojenie obrazu, różnica względem `ref` (odporna na drgnięcie o 1 px i cienie).
2. `findDart`: składowe maski, PCA, prosta baryłki z RANSAC. `det.tip` to przód baryłki.
3. `locateTip` (od 2026.10.17, zastąpiło `extendTip`): profil w poprzek osi.
   - Nos baryłki = koniec szerokiego odcinka.
   - Dalej wzdłuż osi: ciemny grot na jasnym polu oznacza „grot jest”, nietknięte jasne pole oznacza „grota nie ma”, czarne pole nic nie mówi.
   - Wybór długości = dowody + rozkład wokół typowej długości `pointMm` (domyślnie 14 mm wysokości nad tarczą), zamieniony na px geometrią kamery.
   - Geometria kamery: `cameraFromH` i `heightStep`, poza kamery odzyskana z homografii, punkt główny = środek wideo (`cfg.pp`).
   - Limit: `pointMaxMm` = 25 (zmierzony grot).
   - `det.tipBy` = `seen` albo `prior` (zgadnięty, czarne na czarnym). Tip `prior` blisko drutu (< 2,5 mm) daje rzut „niepewny” (przerywana ramka).
4. Długość grota uczy się z poprawek stuknięciem: `learnPoint`, `localStorage` `point`, mediana z 15, w zakresie 8..23 mm.
   Stara „Korekta grota” (`offsetMm`) przesuwała wszystko o stałą liczbę mm i pogarszała wyniki; usunięta w 19z.
5. Gdy `locateTip` rzuci wyjątkiem, grotem zostaje przód baryłki (`tipBy` = `prior`). Stare `extendTip` (`tipModel:'walk'`) usunięte w 19z.

## Nauka AI (zbieranie danych)
- Każdy rzut z kamery zapisuje się w IndexedDB jako wycinek przed i po rzucie oraz wynik ostateczny
  (`auto`, `confirmed`, `tap` = poprawiony stuknięciem, `deleted`, `keypad`).
  Eksport ZIP: Menu, Ustawienia wykrywania, Nauka AI. ZIP zawiera `manifest.json` i JPEG-i.
  Od 2026.10.25a eksport dzieli się na części po ok. 25 MB (`-cz1z3` itd., każda z własnym `manifest.json`), bo czat przyjmuje maks. 30 MB; `rozpakuj.py a.zip b.zip … katalog` łączy części.
- Od 2026.10.26a wysyłanie na GitHub (`ghSync`): Ustawienia wykrywania, Nauka AI, „Wysyłaj rzuty na GitHub” (+ „też przez dane komórkowe”, `navigator.connection.type`), token i repozytorium (domyślnie prywatne `ventrescaa-svg/oko-tarczy-dane`), „Sprawdź połączenie”, „Wyślij teraz”.
  Token (fine-grained, tylko Contents tego repozytorium) wpisuje gracz; trzymany w `localStorage` `ghsync`, nigdy w kodzie strony. Co `GH_BATCH` = 15 nowych próbek (sprawdzane po `saveSample`) paczka `paczki/RRRRMMDD-GGMM-xxxx.zip` (to samo co eksport, `packDataset`, maks. 60 rzutów, części po 15 MB) przez API contents (PUT).
  Wysłane mają `r.up`; poprawka starego rzutu (`relabeled`) czyści `up`, więc rzut idzie jeszcze raz. `rozpakuj.py` bierze wiele plików i zostawia najnowszą wersję każdego `id`, rzuty układa według czasu.
- Naprawione 2026.10.17: zdjęcie „przed” bywało kopią „po”, bo `refA` aliasował `this.ref`. Dotyczyło 17 z 77 starych próbek.
- Nowe próbki mają też `det.nose`, `pointPx`, `pxPerMm`, `tipBy`, `pointMm`.
- Od 2026.10.26d (audyt 2026-10-26, zgoda Piotra) próbka ma też cały obraz przetwarzania przed/po (`_fullref.jpg`/`_fullcur.jpg`, JPEG 0,85, ok. 130 kB każdy) i pełną maskę (`_fullmask.png`), `full: {w, h}` oraz nauczone pierścienie `rings` [trebleIn, trebleOut, doubleIn].
  Powód: przy „złym obiekcie” (cień od lampy, nakładające się lotki) prawdziwa rzutka bywała poza wycinkiem, więc nie dało się tego sprawdzić offline. Rdzeń: `cfg.keepFull` / `det.keepFull` (= „Zbieraj dane”), `debugCrop` dokłada `full`.
  Rzut waży ok. 375 kB zamiast ok. 105 kB. `rozpakuj.py` rozpakowuje `fullref`/`fullcur`/`fullmask`, `test_rzutow.js` z `FULL=1` liczy na całym obrazie (występowanie `occ` wstawiane w miejsce wycinka) i zawsze ustawia `rings` z próbki.
  Sprawdzone: wynik na starych rzutach bez zmian (804/916); na 60 rzutach wklejonych w szare tło `FULL=1` daje te same miejsca co wycinek (mediana różnicy 0,4 mm; większe różnice z globalnego wzmocnienia/szumu liczonego z całego obrazu); Playwright: zapis próbki i ZIP mają nowe pliki.

## Zdjęcia z kalibracji w Nauka AI (od 2026.10.25d; wcześniej „zrzuty siatki” od 19)
- `gridShot` robi się sam po automatycznej kalibracji (`kalibracja`) i 6 s po „Gotowe, gramy” (`gra`), bez komunikatu. Zapisuje do IndexedDB (ten sam magazyn co rzuty, `kind: 'cal'`):
  pełne zdjęcie z kamery bez siatki (JPEG), `H` (tarcza mm → px wideo, w grze z macierzą śledzenia), `info` (rms, wzór, druty), `rings`. Trzymane ostatnie `CAL_KEEP` = 12 (`DS.del`).
- Eksport ZIP: `cal/NNN-tag.jpg` + `manifest.cals`, plus `dziennik.txt` (dziennik czasów). `rozpakuj.py` kopiuje je do `katalog/cal/` i `katalog/dziennik.txt`. Siatkę rysuje się z `H` przy sprawdzaniu.
- Usunięte (prośba Piotra, 2026-10-25): komunikat o zrzucie, `shareGridShots` i przycisk Menu „Wyślij zrzuty i dziennik”. Licznik Nauka AI liczy tylko rzuty.
- Piotr chciał, żeby dziennik sam szedł na GitHub; bez tokenu w publicznej stronie się nie da, więc dziennik jedzie w eksporcie (przycisk „Wyślij dziennik na GitHub” usunięty w 28b, dziennik jest w paczkach na GitHubie).

## Dociąganie siatki do drutów (`refineGrid`, od 2026.10.19c)
- `autoCalibrate` dopasowuje tylko okręgi (krawędzie kolorów na zdjęciu 800 px); obrót bierze z wzoru pól, więc linie sektorów potrafiły być 2–4 mm obok drutów.
- Po nim `refineGrid` na pełnym kadrze: wzdłuż 20 drutów sektorów i 6 okręgów szuka w bok najsilniejszej zmiany koloru, potem odporne dopasowanie homografii (8 parametrów), 3 rundy (okno 12/6/4 px).
  Przyjmowane, gdy `ok` (≥150 punktów na drutach i na okręgach, błąd < 0,9 mm) i przesunięcie < 40 px.
- Zrzut Piotra z 2026-10-19: błąd linii sektorów 1,58 → 0,75 mm (najgorszy drut 3,6 → 1,6 mm), zbiega z odchyłki 24 px i z szumem. Poprawka na krzywiznę obiektywu nic nie dała.
- Od 2026.10.19d `RING.trebleIn` = 97, `RING.doubleIn` = 160 (było 99/162). 170 i 107 to wymiar do zewnętrznej strony drutu, a 8 mm to szerokość między drutami, więc kolorowe pole z drutami ma ok. 10 mm.
  Piotr zmierzył linijką ok. 10 mm (Winmau Blade 6); dopasowanie promieni z obrazu (`refineGrid` z `rings: true`) dało 96,6–97,6 i 158,9–159,8. Zmienia też liczenie punktów (pas 160–162 to teraz podwójna).
  Wynik `test_rzutow.js` po tej zmianie nie był sprawdzony (brak eksportu w tej sesji).
- Od 2026.10.19e każda udana automatyczna kalibracja mierzy pierścienie (`refineGrid` z `rings: true`), `learnRings` trzyma 5 ostatnich pomiarów
  w `localStorage` `rings`, `C.setRings` ustawia średnią w `RING` (tylko trebleIn/trebleOut/doubleIn, maks. ±3 mm od 97/107/160; 170 = skala).
  Na zrzutach Piotra: 96,6/107,7/158,9 i 97,6/107,4/159,7. Wynik widać w górnym pasku zrzutu z kalibracji („pierścienie …”).
- Dociąganie w trakcie gry: od 2026.11.05a na początku każdej tury (sekcja niżej).

## Kamera 4K (od 2026.10.19g)
- Ustawienia wykrywania, „Kamera 4K”: `S.settings.cam4k`, prosi o 3840×2160 zamiast 1920×1080; pod przełącznikiem `camInfo()` pokazuje, co kamera naprawdę daje i ile kl/s ma wykrywanie.
- Przełączenie restartuje kamerę; punkty kalibracji są skalowane (ten sam kształt obrazu), potem automatyczna kalibracja od nowa. `refineGrid` dostaje okna × (krótszy bok / 1080).
- Na S26 w przeglądarce działa: 2160×3840, kadr szerszy niż przy Full HD (tarcza ok. 56% szerokości zamiast 68%), ale na tarczy ok. 1,6× więcej pikseli. Kalibracja w 4K: błąd 0,55 mm, pierścienie 97,3/107,6/159,9.
- Wykrywanie dalej zmniejsza wycinek tarczy do 960 px (`setupProc`), więc 4K pomaga na razie tylko kalibracji i zrzutom. Następny krok: dopracowanie grota na pełnej rozdzielczości (otwarty problem 2).

## Obraz przez kartę graficzną (od 2026.10.24e)
- Dzienniki Piotra (zgłoszenia #1, #2, Full HD): `śledzenie` ok. 45 ms i `kopiowanie klatki` ok. 45–50 ms na klatkę, a samo `wykrywanie` 20–29 ms. Czyli większość czasu to przenoszenie obrazu z kamery do procesora przez canvas 2D (`willReadFrequently`), w 4K ok. 4× więcej (stąd 2–3 kl/s).
- Teraz (`glInit`/`glWarp`/`glRead`, WebGL2): klatka idzie raz na rundę pętli do tekstury (`S.tick`), program na karcie przesuwa ją przez macierz śledzenia i uśrednia piksele wideo pod każdym pikselem wyniku (N×N próbek, N = ceil(skala), maks. 8), odczytywany jest tylko mały wynik:
  obraz do śledzenia (`stabGray`, cel `trk`), obraz przetwarzania (`processFrame`, `proc`), ostre zdjęcie „przed” (`hiCaptureRef`, `hiref`, zostaje na karcie, przy rzucie czytany tylko wycinek) i wycinek „po” (`hiRefine`, `hicur`).
- Ostry grot do 3× (było 2×): w 4K to własne piksele kamery. Wykrywanie dalej na ≤ 960 px (stałe w px są pod to dobrane).
- Ustawienia wykrywania, „Obraz przez kartę graficzną” (`S.settings.gpu`, domyślnie wł.). Błąd lub utrata kontekstu: `glFail`, wpis `!!` w dzienniku, do końca sesji stary canvas. Nagłówek dziennika: „karta graficzna tak/nie/błąd/wyłączona”.
- Sprawdzone w Playwright (atrapa kamery ze zdjęciem tarczy Piotra 4K, SwiftShader): obraz z karty różni się od canvasa średnio o 0,75–1,25 jasności, wycinek ostrego zdjęcia o 0,5; po utracie kontekstu gra działa dalej na canvasie. Prawdziwej szybkości na S26 jeszcze nie znamy (SwiftShader liczy na procesorze); rdzeń bez zmian, więc `test_rzutow.js` daje to samo.
- Następny krok, gdy będzie szybko: większy obraz wykrywania w 4K (np. 1280 px) albo różnica „przed/po” liczona na karcie.

## Szybsze wykrywanie i porządki (2026.10.28b)
- `envelope3` + `envDist`: otoczka 3×3 (min/maks każdego kanału) liczona raz na obraz zamiast 9 porównań na piksel; używają jej `motionMeasureHalf` i `diffMap`.
  Pomiar w Node (540×960): `motionMeasureHalf` 20,5 → 14,0 ms, `diffMap` z drganiem 104 → 56 ms, krok bez rzutu 22,6 → 15,5 ms, `analyze` z rzutką 162 → 118 ms.
  Wynik liczenia identyczny co do bajta (`OUT=` jsonl): 916 rzutów z HI, paczki 28.10 z FULL+HI, NOISE=4 SEED=1 i NOSTATE.
- Usunięte: „Jaśniejszy obraz z kamery” (`ev`, `applyEv`), „Wyślij dziennik na GitHub” (`sendLogGithub`, `logHead` zostaje), filtr `occDrop` w `findDart` (nic nie zmieniał).
- Dziennik: `śledzenie` rozbite na `śledzenie: obraz` (klatka na kartę i odczyt) i `śledzenie: liczenie` (sam Lucas–Kanade). W Playwright (Full HD, SwiftShader) obraz 31–39 ms, liczenie 1,2–1,5 ms,
  więc dalsze przyspieszanie dotyczy przenoszenia obrazu (asynchroniczny odczyt, `VideoFrame`), nie śledzenia. Najpierw dziennik z S26.
  Dziennik z S26 (28.10 wieczorem, 4K): `śledzenie: obraz` 40–57 ms, `śledzenie: liczenie` ok. 3 ms, `kopiowanie klatki` ok. 7 ms, `wykrywanie` 26–34 ms, 7–9 kl/s. Następny krok przyspieszenia: wgrywanie klatki 4K na kartę (np. mniejsza tekstura, `VideoFrame`).
- 2026.10.28e: na S26 w 4K wątek był prawie cały zajęty (śledzenie w wykrywaniu ok. 7,5×55 ms + „śledzenie między” ok. 4,5×55 ms + wykrywanie ok. 7,5×28 ms na sekundę), stąd 7–9 kl/s zamiast 10.
  Ustawienia wykrywania, „Oszczędne śledzenie” (`S.settings.lean`, domyślnie wł., `leanOn`): licznik nowych klatek kamery (`requestVideoFrameCallback`, `S.vf`), ta sama klatka nie jest drugi raz śledzona ani przetwarzana,
  a „śledzenie między” jest pomijane, gdy średni czas obrazu do śledzenia `S.trkMs` > 20 ms (siatka na ekranie odświeża się wtedy ok. 10×/s). Gdy licznik stoi > 0,5 s, działa jak dawniej.
  Dziennik: linia ma `kamera N kl/s` i `oszczędne tak/nie`, nowe kroki `karta: wgrywanie` (samo `texImage2D`) i `karta: odczyt` (`readPixels`, czeka na kartę). Playwright (atrapa 10 kl/s): wgrywania 18 → 10 na sekundę. Rdzeń bez zmian.
  Następnie: z dziennika S26 zobaczyć, czy drogie jest wgrywanie czy odczyt; potem ewentualnie większy obraz wykrywania w 4K.

## Wygląd „Dart Arena” (2026.11.01a)
- Prośba Piotra (2026-10-31): wygląd jak tablica wyników w klubie darta. Zmienione tylko `<style>` i układ HTML; oba skrypty bez zmian poza `APP_VERSION` (rdzeń identyczny co do bajta).
- Kolory: `--bg` prawie czarny z zielenią, panele ciemnozielone (`--felt`), krem na główne przyciski i wynik, czerwień tylko na akcenty (logo, potrójne, kreska przy nazwie gracza). Fonty bez zmian (Barlow, Barlow Condensed).
- Menu główne: oko na całą szerokość, logo pod nim (`.brand-mark`), „Kontynuuj grę” jako kremowy pasek, 501 jako szeroka karta (`.q-x01`, rysunek tarczy `.qboard`), Cricket/Dookoła/Więcej z ikonami (`.qi`). W poziomie (≥ 700 px) oko z lewej (przyklejone), przyciski z prawej.
- Ustawienia podzielone na karty `.set-group` (Wykrywanie rzutów, Sztuczna inteligencja, Głos, Lektor ElevenLabs, Kamera i wydajność, Podgląd i diagnostyka, Nauka AI); „Test głosu” przeniesiony do Głosu. Pola wyboru rysowane jako przełączniki (te same `input type=checkbox`).
- Ikony w Menu gry są w CSS (`::before` z `--ic` wg `data-act`), bo skrypt zmienia `textContent` tych przycisków i sprawdza `e.target.dataset.act` (dziecko w przycisku zepsułoby kliknięcie).
- Stany: plakietka `#status` ma kolor i animację wg `data-s` (ready pulsuje na zielono, motion miga bursztynowo, pull/blocked czerwone, starting kręci się). Niepewna lotka: przerywana bursztynowa ramka z „?”. Animacje tylko przy `prefers-reduced-motion: no-preference`.
- Sprawdzone w Playwright (`/tmp/pw` w sesji): ten sam przebieg kliknięć na starej i nowej wersji (6 trybów, 2 graczy, Cofnij, Dalej, wygrana, wszystkie przełączniki ustawień, statystyki) daje identyczne napisy na ekranie (57 stanów) i identyczny `localStorage`; obraz kamery ma tyle samo miejsca (412×915: 577 px, 360×640: 332 vs 331, poziom bez zmian). Zrzuty: `/mnt/project-files/oko-tarczy/redesign/`.

## Wygląd „Premium Dart Arena” (2026.12.25g–i, obecny; rozmiary od 25f niżej)
- Piotr (2026-12-25) dał obrazek koncepcyjny i opis: grafit, czerwień, krem, trochę zieleni i złota, kafelki 3D, wypukłe przyciski, lekkie animacje, bez zmiany działania. Zastąpił „Transmisję” (układ ekranów i zasady czytelności zostały).
- CSS: `--m-*` = materiał (gradient tła), `--e-*` = krawędź (cienie: światło u góry, grubość na dole). Nowy element ma brać te zmienne, nie własne gradienty. Bez `backdrop-filter`, rozmyć i bibliotek.
  Znaczenia: czerwony = gracz przy tarczy, potrójne i gra 501; złoty = następny krok (Dalej, Start, Zapisz), wybrana opcja i podpowiedź zakończenia; zielony = podwójne, zamknięte pole, wygrana; krem = „Kontynuuj grę”, tabela Cricketa, karta gracza przy tarczy na tablicy. Wciśnięty przycisk schodzi o 2 px.
- Karta wyniku w grze jest grafitowa z kremową liczbą (gradient przez `background-clip:text`), w Crickecie kremowa (`.board-panel.cr-on`). Po wygranej bez obrazu z kamery i klawiatury zielona płyta z pucharem zajmuje wolne miejsce (`#scr-stage.won.manual/.camhidden`, tylko pionowo).
- Tablica na drugim urządzeniu: w Crickecie na tablecie są karty wszystkich graczy obok tabeli (na telefonie tylko gracz przy tarczy; krótkie imiona wystawały z paska przy 3–4 graczach, poprawione w 25h), po wygranej karta zwycięzcy w złotej ramce (`.won`).
- Animacje: tylko `transform` i `opacity`, raz na zdarzenie, tylko przy `prefers-reduced-motion: no-preference`. Uruchamia je `flash(el, klasa)` w `renderGame` (`shown`: `bump` = zmieniła się liczba, `swap` = inny gracz) i `TB.shown` w `tbRender`. To jedyne zmiany w skrypcie.
- 2026.12.25i: na S26 logo „OKO” było nieczytelne (Piotr, zrzut z telefonu): przy `background-clip:text` litery animowanej czerwonej płytki (`plate`) były rysowane drugi raz na „OKO”. Logo (też na stronie logowania) i liczba po przerzucie mają teraz zwykły kolor.
  Zasada: `background-clip:text` tylko na elemencie bez dzieci (`.rem`), a zrzuty z Playwright robić z włączonymi animacjami (z `reducedMotion: 'reduce'` tego błędu nie widać). Zdjęcie oka sięga pod pasek z zegarem (wcięcie: CDP `Emulation.setSafeAreaInsetsOverride`).
- Logowanie i konto: `strona/styl.css` ma kopię tych zmiennych. `znajomi.html` ma stary wygląd do najbliższego odświeżenia kopii.
- Sprawdzone (Playwright): rdzeń identyczny co do bajta; 233 zapisane stany w 6 trybach (1, 2 i 4 graczy, losowe lotki, Cofnij, Dalej, wygrane, odświeżenie) dają na 25f i 25g te same napisy, mowę i zapis; prawdziwe zdjęcia tury z paczki 22.12 jako kamera + tablica z udawanym przekaźnikiem: te same rzuty (1, D18), Cofnij i Dalej z tablicy;
  `test_logowania` strona, dane i serwer dobrze; 320×568 do 1280×800 bez nowych przewinięć; przy procesorze zwolnionym 6× klatka 16,7 ms jak w 25f. Na S26, prawdziwej tarczy i dwóch prawdziwych urządzeniach niesprawdzone.

## Wygląd „Transmisja” (2026.12.25d, historyczny od 25g)
- Piotr (2026-12-25) wybrał styl A z trzech propozycji (obrazki i style CSS: `/mnt/project-files/oko-tarczy/przeglad-wygladu/propozycje/`). Zastąpił „Dart Arena” (sekcja niżej jest historyczna, układ ekranów i ikony zostały).
- Zasady: płaska czerń, jedna czerwień (`--red`: gracz przy tarczy, góra okien, logo), kremowa płyta (`--cream`, tekst `--ink`) z tym, co najważniejsze, lotki jako pełne klocki (czerwony = potrójne, zielony = podwójne, czarny = pojedyncze), rogi 4 px, bez gradientów i poświat, animacja „wjazdu” bloków (`wipe`).
  Na ciemnym tle czerwony i zielony tekst to `--red-t`/`--green-t`, na kremowym `--green` i `--ink-2`.
- Gra: czerwony pasek z nazwą i średnią (`.who`), wynik `--rem` ok. 38% szerokości ekranu (mniejszy przy 3–4 graczach, krótkim ekranie i dłuższym napisie, klasa `.long` z `renderGame`), obok „Zamknij:” (`.co`, reszta podpowiedzi w `.more`).
  Ukryty obraz z kamery (`camhidden`) = cały telefon jest tablicą wyników. Cricket: punkty są tylko w tabeli, duża liczba schowana.
- Tablica na drugim urządzeniu (`.tb-*`) w tym samym stylu; w Crickecie na poziomym ekranie tabela stoi z prawej. Logowanie i konto: `strona/styl.css` (te same kolory). `znajomi.html` ma stary wygląd do najbliższego odświeżenia kopii.
- Sprawdzone (Playwright, 320×568 do 1280×800, atrapa kamery): ten sam przebieg kliknięć na 25c i 25d daje te same napisy poza skróconymi w menu i tę samą grę w pamięci, rdzeń identyczny co do bajta, `test_logowania strona` dobrze. Na S26 niesprawdzone.

## Napisy czytelne z linii rzutu (2026.12.25f)
- Piotr (2026-12-25) dał wygląd 25e do recenzji ChatGPT i wkleił 12 uwag. Każda sprawdzona pomiarem na ekranie 360×780 (telefon 6,3 cala, 1 px CSS ok. 0,19 mm; granica zwykłego wzroku to 5 minut kątowych, czyli z 2,4 m litera ok. 3,5 mm = ok. 26 px czcionki Barlow Condensed).
  Za małe były: nazwa gracza (4,5′), podpowiedź zakończenia (4,8′), znaki w Crickecie (3,9′), wyniki rywali (6′). Główna liczba (25′) była dobra.
- Poprawione: większa nazwa, status, lotki, „Zamknij:” (każda lotka to osobny klocek `.rt b`, jeden pod drugim obok liczby), wyniki rywali (średnie znikają przy 3–4 graczach), obraz z kamery niższy o ok. 60 px, w poziomie karta wyniku zajmuje pół ekranu.
  Cricket: zamknięte pole = pełny zielony klocek, znaki rysowane (`MARK`, SVG z `aria-label`, nie litery), gracz przy tarczy = czerwona komórka z nazwą. Tablica na tablecie: większe liczby, podpowiedź obok wyniku, w Crickecie tylko karta gracza przy tarczy, reszta (nazwy, punkty) w tabeli.
  Klawiatura po wybraniu Podwójne/Potrójne pokazuje na klawiszach D20/T20. Angielski: „Ready to throw”, „Checkout:”, „More games”, „Around / the Clock”.
- Odrzucone: chowanie części Menu gry (9 pozycji mieści się bez przewijania), „Next player” (nie pasuje w grze jednej osoby), pełne „Average” (brak miejsca), większe napisy w Ustawieniach i Statystykach (czyta się je z ręki).
- CSS: rozmiary liczą się z `--pw` (1% szerokości karty wyniku; w poziomie pół ekranu, na tablicy `cqw`), `--remH` (wysokość wiersza z liczbą) i `--len` (długość nazwy z `nameLen`, wpisuje `renderGame`/`tbRender`). Przy zmianach sprawdzać 4 graczy i Cricket 4 graczy na 360×640 oraz 780×360, tam jest najciaśniej.
- Sprawdzone (Playwright, 320×568 do 1280×800): bez przewijania od 360×780 w górę (360×640: Cricket 4 graczy ręcznie przewija się o 5 px, na 320×568 trochę więcej, mniej niż w 25e); ten sam przebieg kliknięć na 25e i 25f daje te same napisy, mowę i zapis; `test_logowania` strona, dane i serwer dobrze; rdzeń identyczny co do bajta. Na S26 z linii rzutu niesprawdzone.

## Język angielski do wyboru (2026.12.25e)
- Piotr (2026-12-25): „Fajnie by było wprowadzić jeszcze język angielski”, „Do wyboru”. Domyślnie zawsze polski (także w telefonie ustawionym na angielski). Wybór: PL/EN w rogu menu głównego i strony logowania, w Ustawieniach na górze i na dole „Moje konto”.
  `localStorage` `oko-lang` = `en` (bez wpisu polski, wspólny dla aplikacji i stron logowania), mały skrypt `#jezyk` w `<head>` wpisuje go do `<html lang>`. Zmiana odświeża stronę, gra zostaje („Kontynuuj grę”). Ustawienie jest na urządzeniu, nie na koncie.
- Kod i znaczniki zostają po polsku. `EN` (słownik, klucz = polski tekst co do znaku) i `TR('…')` w 2. skrypcie, znaczniki tłumaczone raz przy starcie. **Każdy nowy napis na ekranie: `TR('…')` + wiersz w `EN`, potem `node narzedzia/test_jezyka.js`** (wypisuje brakujące i nieużywane). Strony logowania, konto, strażnik i odpowiedzi serwera kont: `strona/jezyk.js` (`po('…')`), wklejany przez `zbuduj.mjs`.
- Po polsku zostają zawsze: dziennik, panel „Lektor dla graczy (tylko właściciel)” (po angielsku schowany) i to, co się zapisuje: „Gracz 1” (`nameOf`/`rawName` tylko pokazują „Player 1”) i nazwy trybów w historii (`labelPl`, na ekranie `labelIn`), więc statystyki są wspólne dla obu języków.
- Głos: `sayDart`, `numEn` („one hundred and forty”), `u.lang` = `en-GB`, osobno pamiętany głos (`S.settings.voiceEn`), własne żarty w `FUN`. Nagrania ElevenLabs z serwera są tylko po polsku, więc po angielsku mówi lektor telefonu albo własny klucz (całe zdania, `language_code: 'en'`).
- Dwa urządzenia w różnych językach: wiadomości `state` i `say` mają `l`; tablica tłumaczy napisy z telefonu (`trPeer`), a zdania czyta w języku telefonu.
- Sprawdzone: ten sam przebieg kliknięć po polsku na 25d i 25e daje te same napisy, mowę i zapis; angielski bez polskich resztek i uciętych napisów na 320–915 px; `test_logowania` strona (z częścią angielską), dane i serwer dobrze; rdzeń identyczny co do bajta. Prawdziwy angielski głos na telefonie niesprawdzony. `znajomi.html` angielskiego jeszcze nie ma (dostanie przy odświeżeniu kopii).

## Przegląd wyglądu (2026.12.25a)
- Piotr (2026-12-25): przegląd i poprawki umiejętnością „Senior Product Designer”. Zmienione tylko CSS, układ HTML i napisy; rdzeń identyczny co do bajta, liczenie i zapis bez zmian.
- Liczenie ręczne: klawiatura w pełnym rozmiarze tuż nad Cofnij/Dalej (klawisze rosną z wysokością ekranu, 42–64 px), wynik w wolnym miejscu nad nią (przewija się na niskim ekranie), bez plakietek „ręcznie”.
  Wcześniej klawiatura była u góry z pustym pół ekranu pod nią, a na 360×640 w Cricket tabela i klawiatura przewijały się w siebie (BULL schowany). Niski ekran (≤ 700 px): ciaśniejsza tabela Cricket i klawisze 38 px.
- Komunikaty (`toast`) u góry ekranu, szerokie na tekst, bez przechwytywania stuknięć (wcześniej na dole na przyciskach, ściśnięte w 3 linie przez `left:50%`).
- Okna: przyklejone przyciski na dole (Nowa gra, Statystyki, Ustawienia „Gotowe”) zasłaniają też pasek pod sobą (`--sheet-pb`), wcześniej prześwitywała treść.
- Kalibracja w poziomie: obraz z lewej, opis i przyciski z prawej (jak w grze); wcześniej obraz był paskiem ok. 90 px.
- Napisy: „Menu” z wersją małym drukiem obok (`.ver`), kafelek „Instrukcja / Jak ustawić telefon” (było „Ustawienie” obok „Ustawienia”), przecinek dziesiętny na ekranie (`fmt1`, MPR, długość grota), double out zaraz pod „Start”,
  tablica czekająca podaje aktualne nazwy („Drugi telefon”, „Połącz z drugim urządzeniem”), strona logowania mówi, że gry i statystyki są też na koncie, kontrast wersji w stopce menu.
- Sprawdzone (Playwright, 412×915, 360×640, 915×412, atrapa kamery ze zdjęciem tarczy): ten sam przebieg kliknięć na starej i nowej wersji daje te same napisy poza zmienionymi i ten sam `localStorage`, bez błędów strony; `dist` buduje się i liczy.
  Zrzuty przed/po: `/mnt/project-files/oko-tarczy/przeglad-wygladu/`. Na S26 jeszcze nie oglądane.
- 2026.12.25b: **porządek w Ustawieniach** (Piotr: „Robić”). Na górze codzienne: Głos, W grze (następna tura po wyjęciu lotek, siatka na obrazie, latarka, oszczędzanie baterii), Dane na koncie.
  Reszta w zwijanym „Zaawansowane” (`details#set-adv`, otwarte/zamknięte pamięta `localStorage` `setadv`): Wykrywanie rzutów, Sztuczna inteligencja, Kamera i wydajność, Własny klucz ElevenLabs, Lektor dla graczy (właściciel), Podgląd i diagnostyka, Nauka AI.
  Te same elementy i `id`, tylko przeniesione. Pozycja Menu gry nazywa się teraz „Ustawienia” (dawne „Ustawienia wykrywania” w opisach niżej) i jest widoczna także przy liczeniu ręcznym (głos).
  Sprawdzone: kliknięcie każdego z 23 przełączników, suwaków i list zapisuje to samo co w 25a; tempo mowy z przecinkiem. Zrzut: `przeglad-wygladu/ustawienia.jpg`.
- 2026.12.25c: **drugi przegląd** (Piotr: „Przejrzyj wszystko jeszcze raz”) i **aktualizacja zainstalowanej apki** (Piotr: „dlaczego nie da się aktualizować zainstalowanej apki”). Rdzeń identyczny co do bajta, liczenie i zapis bez zmian.
  Aktualizacja: strona nigdy nie była w pamięci przeglądarki (`no-store`), ale zainstalowana apka nie ma przycisku odświeżania, ciągnięcie w dół jest wyłączone (`overscroll-behavior:none`), a Android trzyma ją w pamięci, więc ikona wracała do strony wczytanej dawno temu.
  Teraz `updCheck` porównuje `APP_VERSION` z `wersja.txt` (znajomi: `wersja-znajomi.txt`; oba robi `zbuduj.mjs`, oba jawne w `_middleware.js`): po powrocie do apki w menu głównym bez otwartego okna odświeża się sama (raz na wersję, `localStorage` `upd`), poza tym pasek „Jest nowa wersja” w menu głównym i przycisk w Menu gry; sprawdza też 5 s po starcie i co 30 min. `znajomi.html` dostanie to przy najbliższym odświeżeniu kopii.
  Androidowe „Wstecz” (`CloseWatcher`, Chrome 126+) zamyka otwarte okno, a z gry i instrukcji wraca do menu głównego (wcześniej wychodziło z aplikacji; w kalibracji nadal wychodzi).
  Cricket: tabela znaków nie mieściła się na telefonie (BULL i punkty poza ekranem, także 412×915). Nazwa, napis i punkty są w jednej linii nad nią, a gdy pionowa tabela się nie mieści (`fitCricket`), zastępuje ją leżąca (`.cr.flat`: pola w kolumnach, gracze w wierszach). Tablica na drugim urządzeniu bez zmian.
  Reszta: wyniki rywali w równych kolumnach (4. gracz był ucięty), po wygranej znika dolny pasek i przygasa klawiatura (`#scr-stage.won`), „ręcznie”/„poprawka” pod liczbą zamiast na niej, klawiatura w poziomie na całą wysokość, komunikaty w poziomie nad obrazem, „Usuń historię” tylko gdy jest co usuwać, menu główne mieści się na szerokości 320.
  Sprawdzone (Playwright, 320–1280 px, w tym 360×780): ten sam przebieg kliknięć na 25b i 25c daje te same napisy poza zmienionymi i tę samą grę w pamięci; aktualizacja i „Wstecz” (Esc w Chromium) 18 prób; `test_logowania` strona, dane i serwer dobrze (test `dane` otwiera teraz „Zaawansowane”). Na S26 niesprawdzone.

## Tablica wyników na drugim urządzeniu (2026.11.01b)
- Piotr (2026-11-01) pytał o dwa telefony; najpierw prostsze: duży wynik na tablecie/laptopie/TV. Kafelek „Tablica wyników” w menu głównym i „Tablica wyników na tablecie” w Menu gry otwierają okno `sh-tb`.
- Telefon: „Udostępniaj wynik tablicy” (`localStorage` `tablica` = {on, code}, kod 6 znaków bez I/O/0/1). `tbHostStart` rejestruje się w darmowym serwerze PeerJS (`0.peerjs.com`, biblioteka peerjs 1.5.5 z jsdelivr z SRI, jak ORT) jako `oko-tarczy-<kod>`; włączone wraca samo po starcie strony. Kod QR (qrcode-generator 2.0.4 z jsdelivr, SRI) = adres strony z `#tablica=KOD`.
- `tbPush` (w `renderGame`, `setStatus`, `showScreen`) wysyła `gameForStore()` (to samo co zapis gry) + status, gdy się zmienił; `speak` wysyła zdania (`tbSay`). Tablet (`tbView`, ekran `scr-tb`) liczy widok tym samym rdzeniem (`fillSlot`, `hintHtml`, `bigOf`, `renderCricket(…, host)`), trzyma ekran włączony (`wakeLock`), łączy się ponownie (`tbDial`, przerwy 4–60 s), „Głos” na tablecie (`tablicaGlos`) czyta zdania z telefonu.
- Test: Playwright z lokalnym serwerem PeerJS (`?peerhost=127.0.0.1:9000`, paczka npm `peer`), CDN podstawiony plikami z npm: wynik, cricket 2 graczy, ponowne łączenie po przeładowaniu telefonu. Na S26 + tablecie i z prawdziwym serwerem PeerJS jeszcze nie sprawdzone.
- **2026.12.22b: połączenie od nowa, bez PeerJS i WebRTC** (opisy PeerJS wyżej, `tbHostStart`/`tbDial`/`peerhost`, są historyczne). U Piotra na oko-tarczy.pages.dev tablica stała na „Łączę…”, a po 22a pokazała „brak połączenia z serwerem” (zdjęcie), czyli zawodził gniazdkowy (WebSocket) dostęp do `0.peerjs.com`; dlaczego, nie wiadomo.
  Teraz oba urządzenia łączą się naraz z trzema publicznymi brokerami MQTT (`TB_BROKERS`: EMQX 8084, Eclipse 443, Mosquitto 8081; wystarczy jeden działający), własny mały klient `tbMqtt` (MQTT 3.1.1, QoS 0, bez biblioteki). `tbLine`: z kodu przez PBKDF2 klucz AES-GCM i nazwa tematu, więc serwery nie widzą nazw ani wyników; numer wiadomości odrzuca powtórki z innych brokerów.
  Tablet woła `hi` (co 10 s, do połączenia co 3 s), telefon odpowiada `state`/`ok`, po starcie `here`; cisza > 35 s = rozłączone. Napisy na tablicy: „Łączę…”, „Szukam telefonu…”, „Telefon nie odpowiada” (serwer jest, telefonu nie ma), „Brak połączenia z serwerami”.
  Test: Playwright na `dist` z dwoma lokalnymi brokerami (npm `aedes`, `?broker=9001,9002`), też z jednym martwym: wynik, cisza, odświeżenie telefonu, zły kod. Na prawdziwych telefonach działa (Piotr, 2026-12-22); z kontenera brokerów nie da się sprawdzić. To brokery testowe bez gwarancji; gdyby zawodziły, następny krok to własny przekaźnik na Cloudflare (Worker + Durable Object). `znajomi.html` ma jeszcze starą wersję z PeerJS. Od 2026.12.23a brokery zastąpił własny przekaźnik (sekcja „Logowanie i konta”); szyfrowanie i napisy bez zmian.
- 2026.12.22c: **poprawianie rzutów z tablicy** (Piotr, 2026-12-22). Stuknięcie lotki na tablicy pyta telefon o zdjęcie (`pic`: zbliżenie JPEG 0,85 w kawałkach po 40 kB, cała tarcza dopiero po „Pokaż całą tarczę”, z `H`/`Hi`/pierścieniami) i otwiera to samo okno „Popraw rzut” (`fix.rem` = lotka i kalibracja z telefonu; `fixDart`/`fixCal`). Zapis idzie jako rozkaz (`spot`/`set`/`add`/`del`), a telefon liczy pole sam i zapisuje tak jak własne stuknięcie (`fixSpot`: `learnPoint`, Nauka AI jako `tap`, mapa trafień).
  Lotka ma nazwę `rid` (przeżywa poprawkę AI), więc rozkaz nie trafi w inną; tylko bieżąca tura. Przełącznik na telefonie „Pozwól poprawiać rzuty z tablicy” (`tablica.fix`, domyślnie wł.). Test Playwright z prawdziwym zdjęciem tarczy z paczki: zbliżenie, cała tarcza, dodanie, usunięcie, koniec tury przy otwartym oknie, wyłącznik, poprawka na samym telefonie.
- 2026.12.22d: **druga kamera** (Piotr, 2026-12-22: lotki zasłaniają się nawzajem; kazał robić od razu, bez próby pomiarowej). Kafelek i okno nazywają się teraz „Drugi telefon” (przełącznik kodu QR Tablica / Druga kamera, `#kamera=KOD`).
  Drugi telefon (`TB.cam`, `camView`) kalibruje się i uruchamia ten sam detektor i model; jego `S.game` to tylko lista lotek (nic nie zapisuje, nie mówi, nie zbiera próbek). Każdą lotkę wysyła jako miejsce w mm tarczy z oczekiwanym błędem (`viewErr`: model 1,8, widziany grot 4, zgadnięty 6; ×2 za inną lotką, ×1,4 przy innej).
  Telefon, który liczy (`CAM`), paruje po czasie (`CAM2.pair` = 2,5 s) i w `camTry` łączy: ≤ 8 mm średnia ważona, dalej wygrywa wyraźnie lepszy widok (błąd < 0,75 drugiego), przy równych i innym polu zostaje własny wynik jako niepewny. Lotek poprawionych ręcznie nie rusza.
  Lotka widziana tylko przez drugą kamerę (`camLone`) jest dopisywana po 1,5 s spokoju, gdy błąd ≤ `CAM2.trust` = 4,5 mm (inaczej tylko komunikat), a gdy telefon zobaczy ją później (`camLate`), nie liczy się drugi raz. Pusta tarcza na drugiej kamerze kończy turę po 3 s, jeśli telefon wyjęcia nie zauważył (`camPulled`).
  W „Popraw rzut” jest „Zdjęcie z drugiej kamery” (stuknięcie przeliczane przez mm tarczy; bez `learnPoint`). W próbkach Nauka AI pole `cam2` ({by: main/both/cam/lone, gap, s, board, was}); w dzienniku wpisy `!! druga kamera: …`. Cisza > 15 s: liczenie jak na jednym telefonie.
  Test Playwright (dwie strony, atrapa kamery z prawdziwymi `fullref`/`fullcur` z 5.11, ten sam obraz w obu, bez modelu AI): obie widzą, tylko jedna, spóźniona, sprzeczne wyniki, wyjęcie, rozłączenie, poprawka. NIE sprawdzone: prawdziwe dwa telefony, widok z lewej razem z prawą; progi są przyjęte na oko, do strojenia na polu `cam2`.
- 2026.12.22e: łączenie dostrojone na pierwszej grze z dwoma telefonami (3 paczki z 22.12 21:06–21:13, 45 rzutów, druga kamera z lewej). Pytanie Piotra: „czemu drugi tel nie pomógł, skoro widział poprawnie?”.
  Pomiar: druga kamera stawiała punkt stale 3,3 mm w lewo (skąd, nie ustalono: siatka albo model na odbitym obrazie), a obie strony miały zawsze błąd 1,8 bez względu na pewność modelu, więc przy sporze (> 8 mm) zostawał telefon główny; na 4 takie spory druga kamera była bliżej stuknięcia we wszystkich.
  Teraz: `cam2off` (`localStorage`, mediana z 15 ostatnich lotek, które obie widziały dobrze, od 5) odejmowane od jej punktów (`camOff`/`camLearn`); błąd modelu według pewności (≥ 0,9: 1,2; ≥ 0,8: 2,5; niżej 4,4); ta sama lotka ≤ 5 mm (przed nauczeniem 8), dalej wygrywa mniejszy błąd, a bez wyraźnej różnicy lotka jest niepewna.
  2026.12.22f: rzut, o który pytał (tura zapisana 21:17:32, 3. lotka, paczka 20261222-2119): reguły 9 w (−45, 24), model głównego 9 w (−125, 74) z pewnością 0,62, druga kamera dobrze 5 (−40, 79); „1,8 = 1,8”, więc zostało 9. Błąd widoku ×2, gdy model i reguły tego samego telefonu różnią się o > 30 mm.
  Odtworzenie na 31 stuknięciach (pewność drugiej kamery nieznana, przyjęte 1,2–2,5): mediana 1,7 → 0,8–1,0 mm, > 4 mm od stuknięcia 5 → 1. Na tych samych rzutach strojone, więc na nowych może być gorzej. `cam2` ma teraz też `conf` i `off`, `board` = surowy punkt drugiej kamery; dziennik zapisuje każdy spór.
- 2026.12.22g: **przyciski gry na tablicy** (Piotr, 2026-12-22): Cofnij / Wpisz / Dalej, po wygranej Cofnij / Następny leg (`#tb-ctl`, przyklejone na dole; niski ekran poziomo ma ściśnięty układ). Rozkazy `undo`/`next`/`leg` wywołują na telefonie te same funkcje co jego przyciski (`gameUndo`, `gameNext`, `gameLeg`); „Wpisz” to stare `add`.
  `tbAt` = znacznik chwili gry (tury, lotki, `rid` ostatniej, wygrana): spóźnione lub podwójne stuknięcie jest odrzucane („Tura już się zmieniła.”), a przyciski są zablokowane do nowego stanu (`TB.ctl`). Gdy telefon jest w menu, odmawia. Przełącznik „Pozwól poprawiać i cofać rzuty z tablicy” chowa też te przyciski. Test Playwright na dwóch stronach z lokalnymi brokerami; na prawdziwych telefonach nie sprawdzone. Nowe rozkazy tablicy nie mogą zaczynać się na „c” (idą do drugiej kamery).
- Przy okazji: `manifest.device` w paczkach Nauka AI (`deviceTag`, losowe, w `localStorage` `device`), żeby przy dwóch telefonach dopasować rzuty po czasie (pierwszy krok do trybu dwóch kamer, otwarty problem 5).

## Wyjęcie lotek po miejscach lotek (2026.11.04a)
- Piotr (2026-11-04): czasem po wyjęciu lotek aplikacja nie przechodzi do następnej tury. Wyjęcie było rozpoznawane tylko, gdy cały obraz wrócił do stanu z początku tury (`c0 < lim.clean`) albo po długim ruchu (ktoś przy tarczy > 1,4 s, `long`).
  Po szybkim wyjęciu z trwałą resztą zmian (lotka w ścianie pod tarczą, tarcza lekko przesunięta, inne światło lub ostrość, pasek 2 px na brzegu obrazu, bo `diffMap` nie wyrównuje drgań na skraju) stała „Wyjmij lotki”, a następny rzut był pomijany (`ignored`).
- Teraz `Detector.turnDarts` (piksele każdej lotki tury) i `dartsGone`: każda lotka ma ≤ 15% pikseli zmienionych względem `turnRef` (odporna maska `seed`), a cała reszta ≤ `lim.maxDartArea`. Pierwsze takie spojrzenie zapisuje `goneAt`, wyjęcie (`takeout` z `byPlaces`, `rest`) dopiero przy następnym spojrzeniu bez ruchu, ≥ 1 s później (nie wtedy, gdy ktoś jeszcze stoi przy tarczy). Lotki wpisane ręcznie (bez pikseli): stare zasady.
- Sprawdzone na paczkach z całym obrazem (28–31.10 i 4.11, 389 granic tur; scratchpad `simturn2.js`, `steptest.js`): stare zasady nie widzą wyjęcia przy 28, nowe naprawiają 19 (zostają tury, w których „lotka” obejmowała trwałą zmianę, np. 17 000 px). W trakcie tury (1414 sprawdzeń) 0 fałszywych wyjęć przed rzutem; 3 razy w klatce z nową lotką, ale to pierwsze spojrzenie, więc lotka zostaje policzona.
  Krok po kroku na rzutach 185–187 z 4.11: stara wersja stoi na „tura pełna” i pomija następny rzut, nowa wyjmuje 1,9 s po uspokojeniu (przy oszczędzaniu baterii 1,8 s) i liczy następny rzut. `test_rzutow.js` na `rz6` identyczny co do bajta.
- Dziennik: `!! lotki wyjęte (miejsca lotek jak przed turą, reszta zmian N px)` oraz najwyżej raz na 30 s `!! tura pełna, obraz się zmienił (od początku tury N px): czekam na wyjęcie lotek`.
- Przy okazji: Ustawienia wykrywania, Podgląd i diagnostyka, „Siatka tarczy na obrazie w grze” (`S.settings.grid`, domyślnie wł.). Wyłącza tylko rysowanie linii; kalibracja nadal decyduje, w które pole weszła lotka.

## Siatka dociągana do drutów na początku tury (2026.11.05a)
- Piotr (2026-11-05): przejrzeć wszystkie rzuty, gdzie siatka nie leżała na drutach, i poprawić. Pomiar: `refineGrid` na zdjęciu „przed” (`fullref`) każdego rzutu z całym obrazem, 1459 rzutów 26.10–5.11, i na 158 zdjęciach z kalibracji (scratchpad `measure.js`, `simsnap.js`, giną z kontenerem).
  W grze siatka była od drutów średnio 0,6 mm (najgorszy punkt tarczy), najwyżej 1,6 mm. Gdyby leżała idealnie, inne pole wyszłoby tylko w 6 rzutach, wszystkie < 0,35 mm od drutu, a Piotr potwierdził tam wynik aplikacji.
- Stałe pół piksela: aplikacja przelicza piksele obrazu przetwarzania i wideo zwykłym skalowaniem (p = s·(u − x)), a obraz jest rysowany ze środkami pikseli, więc tarcza leży 0,5 − 0,5·s px obok `Hp` (w 4K 0,35 px: ok. 0,3 mm w prawo i 0,15 mm w dół).
  Tak samo przeliczane są stuknięcia i etykiety, więc model AI (uczony na stuknięciach) to kompensuje, a grot z samych reguł jest przesunięty o te ok. 0,3 mm. Zostawione świadomie (zmiana przesunęłaby punkty modelu AI); pamiętać przy zmianie etykiet albo przeliczania.
- Bez tego pół piksela mediana 0,3 mm, ale w 4 sesjach siatka stała 1–1,6 mm obok przez dziesiątki tur (28.10 18:33–18:56, 29.10 20:12–20:23, 5.11 15:23–15:39 czasu polskiego): skokowo (zły krok śledzenia albo reszta po starcie gry), nie powolny dryf.
- Zdjęcia z kalibracji bywały 3–11 mm obok, ale wtedy Piotr przestawiał telefon (tarcza na kolejnych zdjęciach przesunięta o setki px, zdjęcie robione chwilę po klatce kalibracji albo śledzenia). Rzuty z tych sesji były w porządku, śledzenie dogania.
- Teraz `snapGrid`: raz na turę (po `takeout` i po nowym `ref` z `resetPending`, flaga `S.snapWant`), przed pierwszą lotką, gdy obraz stoi ≥ 1,2 s (status ready, bez ruchu, śledzenie nie zgubione), `refineGrid` na obrazie przetwarzania (okna 6/4/3 px) od `Hp` bez pół piksela.
  Gdy `ok`, rms < 0,8 mm i siatka różni się o 0,5–4 mm (`gridGap`, najdalszy punkt tarczy): nowe `S.pts`/`S.cal` (z powrotem z pół pikselem), `P.Hp`, nowy `Detector` (`newDetector`, wspólne z `setupProc`/`alignCalibration`) i `reset` na tej samej klatce, więc nie ma przerwy, w którą mogłaby wpaść lotka.
  Dziennik: `!! siatka dociągnięta do drutów o N mm`, w nagłówku „siatka do drutów N×”, krok czasu `siatka do drutów`. Ustawienia wykrywania, „Dociągaj siatkę do drutów na początku tury” (`S.settings.snap`, domyślnie wł.).
- Symulacja na tych rzutach (dociąganie na zdjęciu przed 1. lotką tury, ocena na 2. i 3. lotce, czyli na innych zdjęciach): ponad 1 mm od drutów 119 → 0 z 903, 90% 1,10 → 0,41 mm; 24 dociągnięcia na 558 tur. Próg 0,8 mm zostawiał 2 rzuty > 1 mm. Rdzeń bez zmian (`test_rzutow.js` identyczny).
- Playwright (atrapa kamery: zdjęcie tarczy z 5.11, 2160×3840): siatka celowo przesunięta o 3,6 mm jest po starcie gry dociągnięta (zostaje 0,3 mm, czyli to pół piksela), następna tura nic nie rusza; dobra siatka i wyłącznik: bez zmian. `refineGrid` ok. 90 ms (Chromium bez karty); na S26 jeszcze nie sprawdzone.

## Mapa trafień (heat mapa) w Statystykach (2026.11.07a)
- Piotr (2026-11-07): „Zróbmy heat mapę”. Statystyki mają na górze kartę „Mapa trafień”: tarcza w stonowanych zieleniach, na niej ciepło (ciemna czerwień → czerwień → bursztyn → krem = więcej lotek, skala liniowa do najgęstszego miejsca), druty i liczby na wierzchu.
  Zakres: Ta gra / 7 dni / 30 dni / Wszystko (po czasie startu gry), tryb gry (gdy gracz ma lotki z więcej niż jednego), wybrany gracz to ten sam co w statystykach (`statsWho`; lista graczy bierze też nazwy z mapy).
  „Zbliżenie” (`heatViewOf`: kwadrat wokół najgęstszego miejsca z ok. 70% lotek, połowa 45–90 mm), „Pokaż/Ukryj lotki” (kropki, same włączone przy ≤ 150 lotkach), stuknięcie pola na mapie albo na liście „Najczęściej trafiane pola” obrysowuje pole i pisze liczbę lotek.
- Dane: każda lotka ze znanym miejscem (`d.board`, mm tarczy: kamera, model AI albo poprawka stuknięciem), osobno od historii gier, bo historia ma tylko skończone gry.
  `heatEntry(g)` = {id: `g.hid`, t: `g.ht`, m: tryb, n: nazwy graczy, d: [[gracz, x, y]] co 0,1 mm, u: lotki bez miejsca na gracza}. `heatSync` w `afterChange`: `localStorage` `heatnow` = bieżąca gra (przepisywana przy każdej zmianie, więc Cofnij i poprawki się zgadzają), poprzednia trafia do `heat` przy nowej grze. `HEAT_MAX` = 30 000 lotek (ok. 15 bajtów każda), najstarsze gry wypadają.
  `gameForStore` zapisuje teraz `board` lotek (przeżywa odświeżenie strony). Poprawka stuknięciem (`fix-save`) przelicza `board` z nowego miejsca (wcześniej zostawało stare z wykrycia), poprawka z klawiatury usuwa miejsce. „Usuń historię” czyści też mapę (bieżąca gra zostaje).
- Lotki wpisane ręcznie i odbite nie mają miejsca (liczone w „bez miejsca”). Stare rzuty z paczek Nauka AI nie są wczytane (brak gracza i trybu); mapa zbiera od tej wersji.
- Sprawdzone w Playwright (kopia strony z dostępem do środka, scratchpad `pw_heat.js`, `pw_fix.js`): 1711 prawdziwych rzutów z paczek 25.10–5.11 jako 8 gier, filtry, stuknięcia, zbliżenie, 2 graczy, Cofnij, odświeżenie, nowa gra (archiwum), poprawka stuknięciem i klawiaturą, 360×640.
  Rysowanie 30 000 lotek: 69 ms cała tarcza, 127 ms zbliżenie (Chromium na komputerze; siatka gęstości ma oczko ≥ sigma/3). Rdzeń bez zmian (identyczny co do bajta).

## Test kliknięć bez kamery i poprawki (2026.11.07b)
- Piotr (2026-11-07) chciał przetestować aplikację przez ChatGPT. Prompt z 19 scenariuszami i oczekiwanymi liczbami: `/mnt/project-files/oko-tarczy/testy-gpt/prompt-testy-gpt.md`
  (ChatGPT musi być w trybie agenta, inaczej tylko czyta kod; tak było przy pierwszej próbie). Te same scenariusze przeszły w Playwright (scratchpad `h.js`, `t2`–`t10.js`; tablica: lokalny serwer PeerJS przez express + `ExpressPeerServer` na 127.0.0.1, bo `peerjs --port` chce IPv6).
- Poprawione:
  - podwójne stuknięcie „Dalej” dawało następnemu graczowi pustą turę (3 pudła) i go przeskakiwało: „Dalej” przy pustej turze < 1,2 s po zmianie tury (`S.nextAt`, ustawiane w `nextTurn`, też po wyjęciu lotek kamerą) jest pomijane;
  - „Cofnij” po „Dalej” zdejmuje od razu pudła dopisane na koniec tury (`bounce`, teraz zapisywane w `gameForStore`, więc działa też po odświeżeniu), czyli wraca tura taka, jak była;
  - „Kontynuuj grę” po odświeżeniu gry ręcznej wraca do liczenia ręcznego (`setManual`, `localStorage` `manual`), a nie do kamery.
- Zostawione (do decyzji): systemowe „Wstecz” przy otwartym oknie wychodzi ze strony (brak `history.pushState`); telefon poziomo 640×360: napisy lotek w polach tury ucięte (sprawdzone tylko z zastępczą czcionką, Barlow zablokowany w kontenerze).

## Wersja dla znajomych (2026.12.04a)
- Piotr (2026-12-04): „możemy zrobić wersję dla znajomych?”. Przyjęte: znajomi grają u siebie, na swoim telefonie i tarczy. Osobny, stały adres `znajomi.html`, żeby zmiany testowane przez Piotra nie psuły im gry.
- `narzedzia/wydaj_znajomym.py` kopiuje `oko-tarczy.html` do `znajomi.html` i `model/grot.onnx` do `model/znajomi.onnx`; w kopii zmienia tylko `const EDITION = ''` na `'znajomi'` i ścieżkę modelu (`diff` pokazuje 2 linie). Uruchamiać tylko, gdy Piotr chce dać znajomym nową wersję.
- `FRIENDS` (= `EDITION === 'znajomi'`): własny magazyn (`localStorage` z przedrostkiem `okotarczy-z:`, IndexedDB `okotarczy-z`), więc kalibracja, gry, statystyki i ustawienia są osobno od wersji Piotra, także na jednym telefonie.
  „Zbieraj rzuty do nauki AI” domyślnie wyłączone (rzut z całym zdjęciem to ok. 375 kB, a znajomi nie mają tokenu), część GitHub ukryta (`#gh-box`, `ghSync` nic nie robi), opis mówi: włącz, popraw stuknięciem, po ok. 300 rzutach eksport ZIP do autora. Eksport ma w nazwie `znajomi-<device>` i `manifest.edition`.
  Napisy: „wersja dla znajomych · …” w menu głównym, „(znajomi)” w Menu gry i w nagłówku dziennika. Model AI i reszta jak u Piotra.
- Sprawdzone w Playwright: obie wersje bez błędów, gra ręczna zapisuje się pod swoimi kluczami, w wersji Piotra układ Nauka AI bez zmian. Model AI nie był uczony na innych tarczach ani lotkach (np. srebrny grot), więc u znajomych może się mylić częściej.

## Logowanie i konta (2026.12.23a, włączone na oko-tarczy.pages.dev 2026-12-23)
- Piotr (2026-12-23): rozważał APK, wrócił do strony (działa na Androidzie i iPhonie) i chce dostęp na login i hasło powiązany z urządzeniem. MAC jest niedostępny dla przeglądarki, więc jest klucz urządzenia. Zgodził się na kolejność: logowanie, jego próba, potem repozytorium prywatne. Po próbie na osobnym adresie napisał „włączaj”.
- `functions/_middleware.js` (Cloudflare Pages Functions, strażnik): bez ważnej sesji wydaje tylko `strona/logowanie.html` i pliki z listy `JAWNE`, wszystko inne jest zamknięte. Konto z wersją „dla znajomych” dostaje tylko `/znajomi`, `/konto` i swój model. W HTML wpisuje ukryty znak konta (`okoznak000000000` i od tyłu; widać go w panelu).
- `serwer/` = osobny Worker `oko-serwer` (Durable Objects z SQLite, plan darmowy, bez własnego adresu; na Cloudflare osobny projekt z katalogiem głównym `serwer`): klasa `Konta` (konta, urządzenia, sesje, próby) i `Przekaz` (drugi telefon). Główny `wrangler.toml` strony łączy się z nim przez `script_name`, więc Worker musi istnieć przed wdrożeniem strony.
  Dodanie w Cloudflare: Workers & Pages, Create application, GitHub, repo `oko-tarczy`, nazwa `oko-serwer`, Root directory `serwer`, gałąź `main`, bez polecenia budowania, wdrożenie `npx wrangler deploy`. Bez niego budowanie strony kończy się błędem, a stara wersja działa dalej.
  Dodany 2026-12-23 (pierwsze budowanie z `main` udane). „Preview builds” zostały włączone; gdyby dawały czerwone sprawdzenia na innych gałęziach, można je wyłączyć w Settings, Build projektu `oko-serwer`.
- Logowanie: hasło (PBKDF2 3×100 000) + podpis klucza ECDSA, którego przeglądarka nie pozwala odczytać (`strona/klucz.js`, IndexedDB `oko-klucz`). Pierwsze logowanie dopisuje urządzenie (limit konta, domyślnie 3; właścicielowi zamiast odmowy wypada najstarsze). Sesja 24 h w ciasteczku `__Host-oko`, odnawia ją sam klucz, bez hasła. 10 złych haseł z jednego adresu = 15 min przerwy.
- `strona/straz.js` (wklejany do obu wersji przez `zbuduj.mjs`, więc `znajomi.html` zostaje zamrożone): przy starcie i co 15 min pyta `/api/stan`; brak sieci nie przerywa gry, wyraźna odmowa pokazuje „Dostęp wyłączony”. Dodaje w menu głównym „Moje konto” (`strona/konto.html`: urządzenia, hasło, a u właściciela dodawanie, blokowanie i usuwanie kont).
- Konto właściciela zakłada się raz pod `/#start` kodem startowym (w `serwer.js` jest tylko jego SHA-256).
- Drugi telefon idzie teraz przez `/api/przekaz/<temat>` (`tbRelay`), tylko dla zalogowanych; publiczne brokery MQTT usunięte (Eclipse zabrania użytku komercyjnego). `znajomi.html` ma nadal starą tablicę.
- `wersja.txt` jest jawny: po nim widać, jaka wersja jest wdrożona. Ikona na ekranie głównym iPhone'a ma osobną pamięć, więc liczy się jak osobne urządzenie.
- Test: `bash narzedzia/test_logowania/uruchom.sh serwer` i `… strona` (Playwright, Chromium). Safari i prawdziwy iPhone niesprawdzone.
- Do zrobienia po włączeniu (Piotr zatwierdził na karcie 23.12): usunąć stare wdrożenia w Cloudflare (adresy `<hash>.oko-tarczy.pages.dev` pokazują aplikację bez logowania), repozytorium prywatne.

## Dane na koncie i wspólny lektor (2026.12.24a)
- Piotr (2026-12-24): dane mają być te same w każdej przeglądarce (nagrania lektora miał w Brave pod adresem GitHub), nagrania wspólne dla wszystkich, konta łączą się z ElevenLabs „po moim api”, w menu wybór lektora. Plan ElevenLabs ma darmowy, może opłacić (Starter 6 USD); zapłaci dopiero na znak, że wszystko gotowe.
- Dane gracza: klasa `Dane` w `serwer/serwer.js` (obiekt na konto, tabela `wpisy`: k, t = czas zmiany, n = numer kolejny, v = JSON albo null po skasowaniu), jedno polecenie `POST /api/dane` w obie strony. W aplikacji `ACC`, `accSync`, `accTake`; `localStorage` `sync` = ostatni numer i sumy kontrolne wysłanych wpisów.
  Wpisy: `gra/<id>` (skończone gry), `mapa/<id>`, `ust` (tylko `ACC_SET`, wybrany lektor, ostatnie wybory nowej gry), `teraz` (ostatnia gra; przejmowana tylko w menu głównym). Starsze nie nadpisuje nowszego; przy pierwszym połączeniu wygrywają ustawienia z konta, a gry się łączą.
  Kasowanie tylko jawne (`accDrop`, „Usuń historię” = `sync.wipe`), nigdy z samego braku wpisu. Na konto nie idą: kalibracja, ustawienia kamery i wykrywania, tokeny, klucze, próbki Nauka AI. Wyłącznik: Ustawienia, „Dane na koncie” (`S.settings.acc`).
- Lektor z serwera: klasa `Nagrania` (jeden obiekt). Klucz API właściciela leży tylko tam (wpisuje go sam: Ustawienia, „Lektor dla graczy (tylko właściciel)”). Nowe nagrania powstają wyłącznie na planie innym niż `free` (z darmowego nie wolno swobodnie udostępniać, a darmowe konto używane z serwera może zostać zablokowane).
  Zdania są w kawałkach (`elCut`/`elParts`: „zostało sto jeden” + „potrójne siedem”), każdy nagrany raz w tempie 1.05; inne tempo robi `playbackRate`. `elTypical()` = lista do nagrania z góry: 1203 kawałki, 29 482 znaki, ok. 14,7 tys. kredytów w jakości „szybkiej” (29,5 tys. w „najlepszej”, a Starter ma 30 tys. miesięcznie). W 400 udawanych grach pokrywa 98% kawałków, resztę (rzadkie punkty w Crickecie, imiona) serwer nagrywa przy pierwszym użyciu.
  Imiona (słowa spoza listy) są osobnym kawałkiem, prywatnym dla konta. Gracz nie zamówi dowolnego tekstu (tylko znane słowa, tabela `slowa`), a limit to 1500 znaków na konto i 10 000 na wszystkie konta miesięcznie; właściciela nie dotyczy. Brakujące mówi lektor telefonu.
  „Udostępnij ten głos graczom” jest domyślnie wyłączone. Menu główne i Menu gry, „Lektor” (`openLek`): lektor telefonu albo głos z serwera, bez klucza. Nagrania wybranego głosu pobierają się w tle poza grą (`poolFill`, nie przez dane komórkowe).
- Własny klucz w telefonie („Lektor ElevenLabs”) działa jak dawniej, całymi zdaniami, dopóki ten głos nie jest nagrany na serwerze. Zapamiętane nagrania grają też bez klucza.
- Plik z nagraniami i statystykami (`packSave`/`packLoad`, ZIP z `dane.json` i `nagrania/*.mp3`): zapis i wczytanie w Ustawieniach, a na starym adresie GitHub w menu głównym. Zastąpił „Przenieś dane i otwórz” (`moveOut`), które nadpisałoby nowsze gry pod nowym adresem.
- Limity darmowego Cloudflare: 5 GB danych, 100 tys. zapytań i 100 tys. zapisanych wierszy dziennie; jedno nagranie to ok. 10–20 kB. Klasy `Dane` i `Nagrania` muszą być wdrożone w `oko-serwer` przed stroną (dwa osobne pushe na `main`).
- Test: `bash narzedzia/test_logowania/uruchom.sh dane` (trzy przeglądarki właściciela, znajomy, udawany ElevenLabs). Prawdziwy ElevenLabs, brzmienie zdań z kawałków i telefony niesprawdzone. `znajomi.html` tego jeszcze nie ma.

## Mecz online i ranking (2026.12.26a)
- Piotr (2026-12-26): „Czy mozemy stworzyc rozgrywke online?”, potem „Dodaj tez ranking uzytkownikow”. Zrobiony etap 1: mecz 1 na 1 na kod lub link (`#mecz=KOD`, QR), 301/501/701 i Cricket, każdy przy swojej tarczy ze swoją kamerą albo ręcznie. Bez podglądu kamery rywala i bez szukania obcych graczy.
- Kafelek „Mecz online” w menu głównym i pozycja w Menu gry (`#sh-mz`, `openMz`). Obaj muszą być zalogowani; działa też między `oko-tarczy.html` a `znajomi.html` (od 26b).
- Kod: `MZ` i funkcje `mz*` w 2. skrypcie, rdzeń bez zmian. Połączenie to ten sam przekaźnik i szyfrowanie co tablica (`tbLine` z `o.salt`/`o.link`).
  Zasada: grę zmienia tylko telefon gracza, który rzuca. Po każdej zmianie wysyła całą grę z numerem (`seq`), drugi bierze tylko nowszą i potwierdza. Dzięki temu odświeżenie strony i przerwa w internecie niczego nie gubią. W turze rywala (`mzLocked`) wykrywanie stoi, klawiatura i „Dalej” są zablokowane, lotki widać i słychać na żywo.
  „Cofnij” i „Następny leg” od drugiego gracza idą jako prośba (`do`); cofnąć można tylko własne lotki. Po końcu meczu gra zostaje na telefonie jako zwykła.
  `mzClean`: gra rywala jest budowana u siebie od nowa (nazwy, pola, miejsca), a punkty liczy własny rdzeń. Na stronie leżą tokeny, więc nic z cudzej wiadomości nie może trafić wprost do `innerHTML`; nowe pole lotki trzeba dopisać i tam.
- `S.game.mz` = {id, sides, mid} (`mid` = numer lega). `localStorage`: `mecz`, `mzdev`, `mzname`, `mzmanual`, `mzset`, `meczwyn` (wyniki do wysłania). Dopóki mecz trwa, `accTake` nie bierze z konta ostatniej gry z innego urządzenia.
- Ranking (`serwer/serwer.js`, klasa `Konta`, tabela `wyniki`): `wynik` przysyłają oba telefony, leg liczy się dopiero, gdy oba konta podały tego samego zwycięzcę; `ranking` liczy Elo od nowa (start 1000, K = 32), legi, średnią X01, MPR i 10 ostatnich legów. Cofnięta wygrana znika. Widzi go każdy zalogowany. Dwa zmówione konta mogą nabijać punkty, na grę ze znajomymi to wystarcza.
- Test: `bash narzedzia/test_logowania/uruchom.sh mecz` (ok. 55 s, cztery części naraz: tury i ranking meczów, Cricket z przerzutem i złymi wiadomościami, kamera z nieruchomym zdjęciem, ranking wszystkich; `CZESC=2` = tylko druga). Niesprawdzone: dwa prawdziwe telefony, prawdziwa tarcza z kamerą, iPhone.
- Dalej, gdy Piotr zechce: podgląd kamery rywala, więcej niż dwóch graczy, mecz do N wygranych legów.

## Ranking wszystkich graczy i nowa wersja dla znajomych (2026.12.26b)
- Piotr (2026-12-26): „A gdzie rankingi graczy?”, „A bardziej chcialem stworzyc ranking wszystkich graczy”. Kafelek „Ranking” w menu głównym (obok „Mecz online”) otwiera `#sh-rank` z dwiema zakładkami: „Wszyscy gracze” (domyślna) i „Mecze online” (Elo z 26a, `rankNet`).
- „Wszyscy gracze” (`rankAll`): każde czynne konto, liczone ze zwykłych skończonych gier zapisanych na koncie (`gra/<id>` w obiekcie `Dane`), cały czas albo 30 dni. Kolejność według średniej trzech lotek w X01, miejsce od `RANK_MIN` = 3 legów; niżej reszta (też konta bez gier). Do tego legi, 180, najwyższe zamknięcie, MPR.
- Serwer: `ranking` zwraca też `wszyscy` i `moj`. `Konta.wszyscy` pyta obiekt `Dane` każdego konta (`skrot`), a liczy `skrotGier` (przycina niemożliwe liczby; gry przysyła telefon, więc da się je zmyślić, na granie ze znajomymi to wystarcza).
  Na jednym telefonie grają różni ludzie, a liczy się tylko właściciel konta: w meczu online wiadomo, który to gracz (`rec.me` w historii), w innych grach ten wybrany w oknie rankingu („Twoje imię w grach”, tabela `ja`), a bez wyboru imię takie jak login albo najczęstsze. Imiona z cudzych gier widzi tylko ich konto, inni widzą login i liczby (napisane na stronie logowania i w Ustawieniach).
- Przed wczytaniem rankingu telefon wysyła swoje nowe gry (`accSync`). Przy wyłączonych „Danych na koncie” nowe gry nie trafiają do rankingu.
- **`znajomi.html` odświeżone do 2026.12.26b** (zgoda Piotra na karcie 2026-12-26; poprzednia była 2026.12.04c, bez danych na koncie). Uwagi „znajomi.html jeszcze tego nie ma” w starszych sekcjach są nieaktualne. Ich gry z telefonu wchodzą na konto przy pierwszym otwarciu nowej wersji.
  Zaproszenie na mecz (`mzUrl`) prowadzi zawsze na adres główny, a strażnik przenosi konto „dla znajomych” na `/znajomi` (kod po „#” zostaje).
- Test: czwarta część `uruchom.sh mecz` (ranking) i mecz między obiema wersjami w drugiej.

## Przeprowadzka na Cloudflare (2026.12.04b–c, w toku)
- Piotr (2026-12-04): „jak to zabezpieczyć przed kopiowaniem”. W 100% się nie da (przeglądarka pobiera cały kod). Wybrał (karta decyzji): repozytorium prywatne + strona na Cloudflare Pages (darmowo, nowy adres), zamiast GitHub Pro. APK odradzone: to ta sama strona w pliku ZIP, bez iPhone'a, ręczne aktualizacje, WebView Androida nie ma `speechSynthesis`.
- Budowanie: `narzedzia/zbuduj.mjs` (`package.json`: `npm run build`, terser 5.51.4 z `package-lock.json`; `node_modules/` i `dist/` w `.gitignore`). Do `dist/` idą tylko: `index.html` i `oko-tarczy.html` (wersja Piotra), `znajomi.html`, `model/*.onnx`, `grafika/` (oko, ikony), `*.webmanifest`, `_headers` (noindex, pamięć modelu 1 dzień), `robots.txt`. Bez CLAUDE.md, narzędzi, druku 3D.
  Oba skrypty ściśnięte terserem (bez komentarzy, krótkie nazwy), w znacznikach bez komentarzy HTML/CSS, na początku zastrzeżenie praw autorskich. Blokada adresu (tylko w `dist`): na początku 2. skryptu, gdy `location.hostname` nie pasuje do `<projekt>.pages.dev` (z `CF_PAGES_URL`, które Cloudflare podaje przy budowaniu) ani do `OKO_HOSTS`, strona pokazuje tylko „Oko Tarczy działa tylko pod adresem …”. Bez obu zmiennych (budowanie u siebie) bez blokady.
  Sprawdzone: `test_rzutow.js` na `dist/index.html` daje identyczny `OUT=` co do bajta jak źródło (44 rzuty z 5.11; zwykły, HI, FULL+HI). Playwright (atrapa kamery z `fullref`/`fullcur` próbki): źródło, `dist/index.html` i `dist/znajomi.html` liczą tę samą lotkę (3, ta sama pozycja), bez błędów.
- Ustawienia projektu w Cloudflare: Workers & Pages, Create application, Pages, Import an existing Git repository, repo `oko-tarczy`, gałąź `main`, Framework preset: None, Build command `npm run build`, Build output directory `dist`. Adres produkcyjny `<projekt>.pages.dev`; strona Piotra `/`, znajomi `/znajomi` (Cloudflare zdejmuje `.html`). Cloudflare buduje każdy push na `main` i dopisuje sprawdzenie do commita (`gh api repos/ventrescaa-svg/oko-tarczy/commits/<sha>/check-runs`).
- Przenoszenie danych, historycznie (w `oko-tarczy.html` usunięte w 2026.12.24a, zostało w `znajomi.html`; pamięć przeglądarki należy do adresu): `NEW_HOME` (ustawić na adres Cloudflare ze „/” na końcu, gdy projekt istnieje). Na starym adresie (`OLD_ORIGIN` = GitHub Pages) menu główne pokazuje „Oko Tarczy ma nowy adres” i „Przenieś dane i otwórz” (`moveOut`): `window.open` nowej strony z `#przenies`, nowa mówi „gotowy”, stara wysyła wszystkie klucze `okotarczy*` z `localStorage` (obie wersje: kalibracja, gry, historia, mapa, ustawienia, tokeny) i niewysłane próbki Nauka AI (`!r.up`, z plikami), tylko między tymi dwoma adresami (`postMessage` z dokładnym `origin`); nowa zapisuje, blokuje `store.set` (`MOVE.in`) i się przeładowuje. Pamięć lektora ElevenLabs nie jest przenoszona (zdania pobiorą się raz jeszcze).
  Playwright (oba adresy podstawione trasami): gra, ustawienia, token i niewysłana próbka przechodzą, wysłana zostaje, „Kontynuuj grę” na nowym adresie; to samo dla `znajomi.html`; zbudowana strona pod obcym adresem pokazuje tylko komunikat o adresie.
- Ikona na ekranie głównym: `manifest.webmanifest` (start `oko-tarczy.html`, `display: fullscreen`) i `znajomi.webmanifest` (osobne `id`, start `znajomi.html`; `wydaj_znajomym.py` podmienia link), ikony `grafika/ikona-192.png`/`-512.png` wycięte z `oko.jpg`. W menu głównym napis „© 2026 Oko Tarczy, wszelkie prawa zastrzeżone”.
- 2026-12-04 wieczorem (2026.12.04c): Piotr założył konto Cloudflare (logowanie przez GitHub), resztę zrobiłem w jego przeglądarce (wbudowana przeglądarka aplikacji Claude): aplikacja „Cloudflare Workers and Pages” na GitHubie ma dostęp tylko do `oko-tarczy`, projekt Pages `oko-tarczy` (konto 1a445660ca5cb2534318ac58fa880ed2), pierwsze budowanie: Node 22, `npm clean-install`, „blokada adresu: oko-tarczy.pages.dev”, 11 plików. `CLAUDE.md` i narzędzia pod nowym adresem dają stronę główną (Cloudflare bez `404.html` odsyła nieznane ścieżki do `index.html`), więc nie wyciekają.
  Potem `NEW_HOME = 'https://oko-tarczy.pages.dev/'` i `wydaj_znajomym.py`; test przeniesienia (Playwright, oba adresy podstawione, `dist` zbudowany z `CF_PAGES_URL`) przechodzi.
- Kolejność: (1) ✓ konto Cloudflare i repo podłączone, (2) ✓ `NEW_HOME` + `wydaj_znajomym.py` + push, (3) Piotr przenosi dane i sprawdza nowy adres na S26, (4) repozytorium prywatne (GitHub Pages wtedy znika). Potem zmienić adresy w CLAUDE.md i pamięci (opis `wydaj_znajomym.py` już ma nowy) i nocne zadanie (sprawdzanie wdrożenia przez Actions zniknie, zostaje sprawdzenie Cloudflare na commicie).

## Menu główne (2026.10.30b)
- Piotr: po „Gotowe, gramy” aplikacja od razu liczyła, czy grał, czy nie. Nowy ekran `scr-home` (`renderHome`): Kontynuuj grę (gdy gra ma rzuty i nie jest skończona), Nowa gra, Statystyki, Kalibracja kamery, Ustawienia wykrywania, Licz ręcznie, Instrukcja.
- Start aplikacji: zawsze menu główne (od 2026.10.31d, Piotr; wcześniej bez zapisanej kalibracji instrukcja). Gra bez kalibracji najpierw kalibruje (`playFromHome`), instrukcja jest w kafelku. Kalibracja z menu albo z instrukcji kończy się w menu (`S.afterCal = 'home'`, przycisk „Gotowe”); kalibracja z gry albo przed grą (`playFromHome`) wchodzi do gry (`enterGame`: nowe `ref`, „Wyjmij lotki”).
- Wygląd: u góry zdjęcie oka z tarczą jako tęczówką (`grafika/oko.jpg`, wygenerowane przez Piotra w KlingAI, przycięte bez znaku wodnego, 1000×750, ok. 130 kB, brzegi rozmyte maską; od 2026.10.31b wersja bez liczb wokół tarczy). Gdy plik się nie wczyta: rysowane oko (pomysł Piotra; `eyeSvg` + `boardG`, prawdziwa kolejność pól, oko mruga i rozgląda się, wyłączone przy `prefers-reduced-motion`), karta „Kontynuuj grę”, szybki start (501, Cricket, Dookoła, Więcej → okno „Nowa gra” z wybranym trybem), kafelki narzędzi z ikonami. Klasy kart `q-*` (bo `.cr` jest już zajęte przez tabelę Cricketa).
- W menu kamera zostaje włączona, ale nic nie jest przetwarzane ani rysowane (pętla działa tylko w `cal`/`game`). W grze Menu, „Menu główne (przerwa w liczeniu)”.
- Playwright (scratchpad `pw_home.js`, `pw_home2.js`): w menu licznik klatek detektora stoi, przejścia menu/gra/kalibracja działają, Kontynuuj wraca do gry ręcznej.

## Oszczędzanie baterii (2026.10.30a)
- Piotr: telefon się grzeje, bateria szybko schodzi. Dziennik S26 w 4K: ok. 85 ms pracy na każde przetworzenie przy ok. 9,5 kl/s, także gdy nikt nie rzuca.
- Ustawienia wykrywania, „Oszczędzanie baterii” (`S.settings.eco`, domyślnie wł.): po 4 s bez zdarzeń (`S.busyAt`: zdarzenie detektora, `det.moving`, zgubione śledzenie, komunikat na ekranie, stan inny niż ready/pull) `ecoIdle` przetwarza co 300 ms zamiast 95 ms i pomija „śledzenie między”. Pierwszy ruch wraca do pełnego tempa.
  Kamera prosi o 20 kl/s zamiast 30 (`camAskFps`); przełącznik restartuje kamerę (`switchCamera`, to samo co przy 4K). Dziennik: `bateria czuwanie/pełna/wył.`.
- Rdzeń bez zmian. Test (scratchpad `eco_step.js`): rzutka pojawia się po klatkach co 300 ms zamiast 100 ms, to samo pole. Playwright: czuwanie 3,3 kl/s, po ruchu pełne tempo.

## Porządki w danych i stan „złego obiektu” (2026.10.29b, zalecenia 5 i 2 z audytu)
- Skrypt `ort.all.min.js` z jsdelivr ma sumę kontrolną (`AI_ORT_SRI`, sha384 z paczki npm onnxruntime-web 1.29.0, `crossOrigin`). Pliki `.wasm` (zapasowy silnik) nadal bez sumy. Przy zmianie wersji ORT policz nową: `npm pack onnxruntime-web@X`, `openssl dgst -sha384 -binary dist/ort.all.min.js | openssl base64 -A`.
  Playwright (CDN podstawiony plikiem z npm): dobry plik wczytuje model (webgl), zmieniony plik jest odrzucony.
- `ghSync`: licznik niewysłanych `S.dsUnsent` (start z `DS.all`, +1 w `saveSample` i przy poprawce wysłanego rzutu), automatyczne wysyłanie czyta bazę dopiero przy ≥ `GH_BATCH`; po błędzie przerwa 2 min (`GH.failAt`). „Wyślij teraz” bez zmian.
- `store.set`: błąd zapisu idzie do dziennika (`!!`) i raz na sesję na ekran.
- Zły obiekt (zalecenie 2) na 535 rzutach z całym zdjęciem (paczki 28–29.10): reguły na żywo > 25 mm od prawdy tylko 8 razy, model AI naprawił 5. Zostały 3: srebrna baryłka poza maską (tylko lotka, n28b 41), baryłka sklejona z kreską cienia w kształt L odrzucona jako poprzeczna (n29 109, `crossElong`), grupa lotek pod tarczą. Za mało, żeby ruszać `findDart`.
  Uwaga: odtworzenie `FULL=1` daje > 25 mm w 14 rzutach, ale żywa aplikacja w większości z nich miała dobre pole (test ≠ gra).

## Latarka telefonu (od 2026.10.26b)
- Piotr: systemowej latarki nie da się włączyć w trakcie gry, bo przeglądarka trzyma aparat. Ustawienia wykrywania, „Latarka telefonu” (`S.settings.torch`, `applyTorch`): `applyConstraints({advanced:[{torch}]})` na ścieżce kamery,
  ponownie po `startCamera` i w `restoreCam(all)`; po zmianie nowe `ref` po 1,5 s. Pod przełącznikiem komunikat (np. brak `torch` w `getCapabilities`). Nagłówek dziennika: „latarka tak/nie”.
- Cel: światło od strony aparatu chowa cień rzutki za rzutką (pomysł z recenzji 2026-10-24). Na S26 jeszcze nie sprawdzone (atrapa kamery Chromium nie ma latarki).

## Dziennik czasów (od 2026.10.19i)
- W grze `perfAdd`/`perfFlush` co 10 s zapisują linię: średni/najdłuższy czas (ms) i ile razy na sekundę dla kroków
  `śledzenie`, `śledzenie między`, `kopiowanie klatki`, `wyrównanie`, `wykrywanie`, `obsługa rzutu`, `rysowanie`, `odstęp klatek` (ostatnie 90 linii).
- Od 2026.10.25d wysyłany jako `dziennik.txt` w eksporcie Nauka AI.
- Od 2026.10.19k Menu, „Wyślij dziennik na GitHub” (`sendLogGithub`): otwiera gotowe zgłoszenie (issue). Od 19o link ma ≤ 3500 znaków (nagłówek + najnowsze linie; dłuższy dawał Piotrowi błąd), a pełny dziennik idzie do schowka (wkleić pod tekstem). Bez etykiety, bez tokenu w stronie (świadomie). Usunięte w 2026.10.28b (dziennik i tak jest w każdej paczce Nauka AI).
- `processFrame` jest celowo ograniczone do ok. 10 kl/s (co 95 ms), więc 8–9 kl/s w Full HD to prawie maksimum. W 4K Piotr miał 2–3 kl/s.

## Szturchnięty statyw (od 2026.10.19j)
- Mały obrót kamery (0,15–0,5°) daje cienkie zmiany na krawędziach w całej tarczy; `findDart` brał jedną z nich za rzutkę („pudło”).
- `Detector.analyze`: gdy rzutka to < 12% całej zmiany (`camMovedShare`; sam wstrząs 0,04–0,08, prawdziwa rzutka 1,0, rzutka + wstrząs ok. 0,2)
  albo < 50% i leży dalej niż 230 mm od bulla, zdarzenie `shifted`: nowe `ref`, brak rzutu, komunikat „Telefon drgnął…”.
- Ograniczenie: rzutka wbita w tej samej chwili co mocne szturchnięcie (ok. 0,3°+) przepada i trzeba ją dopisać ręcznie.
- Test w symulacji (scratchpad `bump.js`), nie sprawdzony z śledzeniem tarczy ani na eksporcie rzutów.

## Grot na ostrym obrazie (od 2026.10.19l)
- Ustawienia wykrywania, „Grot na ostrym obrazie” (`S.settings.hiTip`, domyślnie wł.). Wykrywanie dalej na 540×960, ale raz na rzut
  `hiRefine` szuka grota jeszcze raz na wycinku w pełnej rozdzielczości (z = min(2, 1/`P.s`), w Full HD 2×) przez `C.refineTipHi`
  (= `locateTip` z `opt.z`, które skaluje stałe w px, plus wyrównanie resztkowego przesunięcia `estimateShift`).
- Zdjęcie „przed” w pełnej rozdzielczości: `S.hi` (canvas całej tarczy w układzie obrazu przetwarzania × z), robione przez `hiCaptureRef`
  po każdej zmianie `det.ref` (licznik `Detector.refVer`). Przy rzucie detektor już podbił `refVer`, więc `hiRefine` wymaga `S.hi.ver === refVer - 1`.
- Wynik ostry jest odrzucany, gdy przesuwa punkt o > 8 mm albo gdy jest zgadnięty, a zwykły był widziany i różnica > 3 mm. `det.hi` = {tip, lo, by, move, shift, used}.
- Nauka AI: próbki mają też `hiCrop` + `_hiref.jpg`/`_hicur.jpg` w ZIP (do sprawdzenia na prawdziwych rzutach).
- Test: `narzedzia/sztuczne_rzuty.js` rysuje sztuczną rzutkę 3D (geometria kamery z homografii) na zdjęciu tarczy Piotra 1080×1920
  (wymaga `img/plain2.rgba` i `Hnew2.json` w `SP`, nie ma ich w repo). 240 rzutów: dobre pole 214 → 224, mediana błędu 1,6 → 1,3 mm.
  Na prawdziwych rzutach jeszcze nie sprawdzone.

## Cienie i składowe (od 2026.10.19m, na eksporcie Piotra z 2026-10-19, 19 rzutów)
- Cień rzutki na kremowych polach tracił więcej niebieskiego niż czerwonego (cieplejsze światło w cieniu) i `diffMap`/`locateTip`/`findDart` brały go za rzutkę.
  `isShadow(kr,kg,kb)`: obok starego warunku (równe zaciemnienie, rozrzut < 0,13) dopuszcza rozrzut < 0,34, gdy niebieski i zielony spadły co najmniej tak jak czerwony
  (srebrna baryłka na kremie robi odwrotnie). Wspólne dla `diffMap`, `locateTip` i filtra w `findDart`.
- `findDart`: odrzucanie składowych poza osią po jednej (najdalszą od osi), a nie wszystkich naraz. Cień obok rzutki przechylał oś i wyrzucał baryłkę zamiast siebie (rzut 18: pole 5 zamiast 20).
- `test_rzutow.js` z `HI=1` stosuje też ostry grot (`refineTipHi` na `hiCrop`, `rozpakuj.py` rozpakowuje `hiref`/`hicur`). Wynik: 13 → 15 → 16 dobrych pól z 19 (zwykły → po cieniach i składowych → z ostrym grotem),
  poprawiane stuknięciem 4/7 → 7/7 (bez szumu; z szumem 4: 15/19, 5–6/7). Nadal źle: rzut 17 (12 → 5, grot za drutem) i 7 (3 → 17).

## Zawieszona kamera (od 2026.10.19n)
- Piotr zgłosił, że po 19l/19m obraz stał na jednej klatce mimo wyjęcia lotek. Przyczyny nie ustalono (podejrzenia: ostry grot `hiCaptureRef`, wyjątek w `loop` zabijający `requestAnimationFrame`, zatrzymana ścieżka kamery).
- `loop` ma try/catch i zawsze planuje następną klatkę; błędy trafiają do dziennika (`logNote`, linie z `!!`, też `window.onerror`).
- `watchVideo`: gdy `video.currentTime` stoi 3 s, `play()`; po 7 s `restartCamera` (zatrzymuje ścieżki, `startCamera`, `resetPending`). Test Playwright: pauza i zatrzymana ścieżka wracają same.
- Ostry grot: canvas bez `willReadFrequently`; gdy `hiCaptureRef` trwa > 150 ms trzy razy z rzędu, `S.hiOff` wyłącza go do końca sesji (wpis w dzienniku).
- Przy kolejnym zawieszeniu sprawdź `dziennik.txt` w najnowszej paczce (linie `!!` mówią, co się stało).
- Od 2026.10.24d `restoreCam`: po powrocie do aplikacji (`visibilitychange`, po 0,3/1,2/3 s) i co 3 s w `watchVideo` zoom wraca do zapisanego (`localStorage` `zoom`), gdy `getSettings().zoom` się różni (Android po wyjściu z aplikacji otwierał kamerę z domyślnym zoomem; Piotr, 2026-10-24). Po przywróceniu nowe `ref` po 1,5 s; przy „Blokuj ekspozycję” blokada też jest nakładana ponownie. Sprawdzone tylko na atrapie kamery.

## Cień zamiast rzutki (od 2026.10.19p, eksport Piotra z 20:51, 38 rzutów)
- Dwa rzuty w żywej aplikacji brały za rzutkę ciemną plamę (cień rzutki) kilkaset px od niej: 29 (D20 → T20, plama na czerwonym pierścieniu) i 32 (rzutka na 20 policzona jako 7 przez plamę przy bullu; etykieta `auto` była błędna).
- Przyczyna: rzutka rozpada się na kilka składowych maski (lotka 1866 px + baryłka 737 px, odstęp 1 px). `findDart` wyrzucał najpierw „najbardziej odstającą” składową; plama (519 px, 96 px dalej) przechylała oś PCA, więc wypadała baryłka, a zostawała plama.
  Teraz składowe stykające się z główną (`bboxGap` ≤ `gap`·0,15, ok. 5 px) są chronione, a odrzucanie po jednej dotyczy tylko dalszych.
- Test na 35 rzutach: dobre pole 28 (z ostrym grotem), z szumem 28–29; rzut 29 poprawiony, 32 też (test liczy go jako błąd, bo etykieta `auto` jest zła).
- Próba osobnego filtra „składowa to cień” (frakcja pikseli o jednakowym zaciemnieniu, bez limitu k > 0,3) nic nie dała przy progu 0,6, a przy 0,4 pogarszała (gubi lotki/wały): cofnięta.
- Uwaga: `test_rzutow.js` ma teraz domyślnie `pointMm` z próbki (nauczone z poprawek: 14 → 15,8 → 17,6 w ciągu dnia). Wynik prawie nie zależy od pointMm (8–16 daje 27–30 z 35), ale dryf w górę warto obserwować.
- Nie odtwarzało się offline: rzut 33 (żywa aplikacja wybrała plamę, test rzutkę), bo próbka nie miała stanu detektora. Od 2026.10.19q próbki mają `_mask.png` (żywa maska zmian) i `_occ.png` (poprzednie rzutki tury, gdy `dartsInTurn` > 1); `rozpakuj.py` je rozpakowuje, a `test_rzutow.js` ustawia z nich `det.occ` i `dartsInTurn` (`NOSTATE=1` wyłącza).

## Kierunek rzutki z geometrii kamery (od 2026.10.19t, eksport Piotra z 21:26, 60 rzutów)
- Cień rzutki to nie plama obok, tylko długi cień rzucony na tarczę: cienka linia od grota w dół, potem plama (cień lotki) ok. 100–120 px od grota, aż do bulla. Bywa bardzo ciemny (k ≈ 0,15 na kremowym), więc `isShadow` go nie łapie (czarna lotka też ma k ≈ 0,1).
- Przyczyna błędu: oś PCA po złączeniu głównej składowej z plamą robiła się pionowa (plama dominuje rozrzut), a grot lądował na dalekim końcu cienia (52, 55, 60, też 41, 54, 36, 44, 50).
- `findDart` dostaje `opts.axisAt(x, y)` z `Detector` (kierunek odwrotny do `heightStep`, czyli od lotki do grota). Daleka składowa (> 0,3·`gap` od środka głównej), której środek leży w kierunku poza oknem `axisWin` = [−35°, +45°] względem tej osi (mod 180°), jest odrzucana jeszcze przed PCA (od 24f okno [−35°, +35°], patrz niżej). Prawdziwe rzutki na eksporcie leżą 6–24° od przewidywanej osi, cienie 44–89°.
- Przewidywana oś ma sens tylko przy kamerze z boku (|J| > 0,3 px/mm), inaczej `axisAt` zwraca `null` i nic się nie zmienia. Wyłączenie: `det.dirPrior = false`.
- Wynik na 60 rzutach z `HI=1`: dobre pole 38 → 40, poprawiane stuknięciem 14/23 → 18/23, z szumem 40–41. Część etykiet `auto` w eksporcie jest błędna (cień zaakceptowany po cichu), więc prawdziwa poprawa jest większa niż w liczbach.
- Nadal nie obsługiwane: rzutka, której główna składowa to sam cień (większy od rzutki), oraz dwie rzutki, gdy lotka drugiej zasłania baryłkę pierwszej (próbka 30).

## Grot z cienia rzutki (od 2026.10.19v)
- Piotr (po 19u): czarny grot na czarnym polu jest nie do odróżnienia nawet po rozjaśnieniu, a Dartsmind nie miał z tym problemu. Faktura czarnego pola nie pomaga: ziarno nie jest stałym wzorem między zdjęciem „przed” i „po” (korelacja lokalna ≈ 0,2 na ciemnych polach).
- Pomysł, który działa: cień rzutki to prosta linia zaczynająca się dokładnie w grocie. Tam, gdzie przechodzi przez jasne lub kolorowe pole, widać go w masie zmian jako cienką kreskę w poprzek rzutki. Obraz osi rzutki i obraz linii cienia przecinają się w grocie, nawet gdy sam grot jest niewidoczny.
- `shadowLine(cc, w, det, occ)` (rdzeń): składowe 25–600 px, wydłużone (≥ 2,5, długość ≥ 14 px, pole/długość ≤ 9), pod kątem > 60° do osi, środek kreski ≤ 40 px od przecięcia, przecięcie 8 px przed końcem baryłki do 32 px za nim. Zwraca `det.shadow = {t, dist, len, ang, area}` (t = odległość za końcem baryłki wzdłuż osi, px).
- `fuseShadowTip(det, maxT)`: tylko gdy grot jest „zobaczony” (`seen`) i różni się od cienia o ≥ 6 px, grot przechodzi na przecięcie (t ograniczone do 0..`maxT`), `tipBy = 'shadow'`. Zgadnięty (`prior`) zostaje: typowa długość jest tak samo dobra jak cień (odchylenie ok. 4,5 px wobec ok. 7 px dla cienia).
- Wywołane w `Detector.analyze` po `locateTip`, a w aplikacji jeszcze raz po `hiRefine` (ostry obraz też potrafi „zobaczyć” fałszywy grot na czarnym). Wyłączenie: `cfg.shadowTip = false` (test: `NOSHADOW=1`).
- Wynik na 60 rzutach (`test_rzutow.js`): bez ostrego grotu dobre pole 39 → 43, poprawiane stuknięciem 16/23 → 20/23 (poprawione rzuty 13, 23, 57, 60, żadnego nie zepsuło); z `HI=1` 40 → 42, 18/23 → 20/23, z szumem 4: 42–43.
- Ograniczenie: cień musi być gdzieś widoczny. Gdy cały leży na czarnym polu, nic się nie zmienia (zostaje zgadywanie z długości).
- Od 2026.10.19w Ustawienia wykrywania, „Jaśniejszy obraz z kamery” (`S.settings.ev` 0–3, `applyEv`): kompensacja ekspozycji aparatu (`exposureCompensation`), a gdy jej nie ma, ręczny czas naświetlania × 2^ev (z auto-wartości `S.evBase`). Jasne pola się przepalają, w czerni jest więcej szczegółów. Funkcja próbna, domyślnie 0 (nic się nie zmienia); po zmianie nowe `ref` po 2,5 s. Przetestowane tylko na atrapie kamery Chromium (ścieżka z czasem naświetlania); na S26 nie wiadomo, co przeglądarka udostępnia (komunikat pod suwakiem to mówi). Nie sprawdzone, czy pomaga czarnemu grotowi. Usunięte w 2026.10.28b (przepalało pola, Piotr wrócił do 0).

## Eksport z 2026-10-21 i wersja 2026.10.19x
- Eksport `oko-tarczy-dane-20261021-1837.zip`: 233 próbki (108 z wersji 19w, id 126–233; reszta to stare próbki). Odtworzenie w scratchpadzie jako `rz4`.
  Na żywo 19w: grot z cienia zadziałał 8 razy na 108. Jedna tura (id 190–192, 16:21) z „Jaśniejszym obrazem”: 24–50% kadru przepalone, potem Piotr wrócił do 0.
- Rodzaj błędu A (zły obiekt): długi pionowy cień rzutki bywa największą składową (213) albo przechodzi przez bramkę kierunku z 19t (216). Od 19x `findDart` przed wyborem `main`
  odrzuca składowe wydłużone (≥ 3, `crossElong`) leżące pod kątem > 55° (`crossDeg`) do przewidywanej osi rzutki (`axisAt` w ich środku), o ile coś zostaje.
  Zgubione przy tym w teście tylko „rzuty” bez rzutki (ręka, przesunięty kadr: 80, 119, 78 dają teraz brak rzutki) i 93 (17 → 3, grot na drucie).
- Rodzaj błędu B (grot za krótki): kreska cienia była odrzucana, bo jej środek leżał > 40 px od przecięcia z osią (długa kreska). Od 19x `shadowLine` liczy odstęp od bliższego końca kreski: `gap = dist − len/2` ≤ 35 i `dist` ≤ 100, wybiera najmniejszy `gap`.
- Wynik (`test_rzutow.js`, HI=1): `rz4` dobre pole 158 → 164, poprawiane stuknięciem 47/79 → 54/79; bez HI 154 → 161; z NOISE=4 (ziarna 1–3) 161/156/158 → 163/160/163.
  `rz3` (60 rzutów z 21:26): HI 42 → 43, bez HI 43 → 42 (rzut 28: wykluczona kreska cienia trochę zmieniła oś, grot przeszedł z `seen` na `prior`), z szumem 43/42/42 → 43/42/43.
  Sztuczne rzuty (`sztuczne_rzuty.js`-podobny `synth.js`, 60 rzutów) bez zmian: 54/57.
- Sprawdzone: dla grota `prior` cień nadal nie jest lepszy (mediana błędu 2,3–2,5 px wobec 3,6–5,1 px), dla `seen` jest (1,7–2,4 wobec 3,7–5,9 px), więc reguła z 19v zostaje.
- Odrzucony pomysł: minimalna długość całej rzutki (od końca lotki do grota w mm wysokości, mediana ok. 131, IQR 125–137). Wiele dobrych rzutów ma krótszą (lotka zasłonięta, rzutka pochylona), więc ryzyko większe niż zysk.
- Nadal źle (id ≥ 126): srebrna baryłka na kremowym polu nie trafia do maski (wygląda jak cień), więc koniec baryłki jest za wcześnie i grot za krótki o 20–65 px (146, 163, 187, 201, 203, 207);
  grot za krótki o 8–10 px na czarnym (149, 156, 176, 189); ostry grot (HI) psuje 132, 171, 215, a poprawia 128, 131, 165, 175, 220, 224.

## Eksport z 2026-10-22 i wersja 2026.10.19y
- Eksport `oko-tarczy-dane-20261022-2130.zip`: 302 próbki, w tym 69 z 19x (id 234–302, 19:04–19:23); scratchpad `rz5` (zawiera też wszystkie próbki z `rz4`). Na żywo 59/69 dobrze.
- Najczęstszy błąd: grot o 5–9 px za krótki przy drucie 20/1/5 (`seen`, długość ≈ 0). Profil `locateTip` pokazał, że czarny grot na kremowym polu jest w małej rozdzielczości rozmyty w szare,
  równomierne przyciemnienie, więc `isShadow` brał go za cień, a cień liczył się jak „nietknięte jasne pole” = „grota tu nie ma”.
  Od 19y w `locateTip` piksel zmieniony (> tau), ale uznany za cień (`SH`), jest: „grot jest”, gdy ciemniejszy niż `darkK`·przed, inaczej neutralny (`opt.shadowMode`: 0 = stare, 1 = tylko neutralny, 2 = domyślne).
- `findDart`: próg wydłużenia składowej w poprzek (`crossElong`) 3 → 2,4 (kawałki cienia stykające się z grotem, np. 288, 152, 218). 2,0 psuło 250; kąt 48° zamiast 55° dawał tylko +1, zostało 55°.
- `test_rzutow.js` z `HI=1` przyjmuje teraz ostry grot na tych samych warunkach co aplikacja (≤ 8 mm, a zgadnięty zamiast widzianego ≤ 3 mm; wcześniej 15 mm bez drugiego warunku). Wyniki HI sprzed tej zmiany nie są porównywalne.
- Wynik `rz5` (275 rzutów do odtworzenia): HI 224 → 233, poprawiane stuknięciem 77/108 → 84/108; bez HI 220 → 234; nowe (68 do odtworzenia): HI 59 → 62, bez HI 59 → 64.
  Z NOISE=4 (stary warunek HI) 220/214/222 → 228/225/225. `rz3`: HI 41 → 42, bez HI 42 → 43. Sztuczne rzuty: 54/57 → 54/58.
- Na tych danych ostry grot nic już nie daje (bez HI 234, z HI 233); zostaje włączony, bo na sztucznych rzutach pomaga.
- Nadal źle w nowych: 284 (grot przy drucie; 251 i 260 tylko z HI), 286 i 292 (cień lotki jako duża plama wybrany zamiast rzutki, a prawdziwa rzutka jest poza wycinkiem próbki, więc nie da się tego odtworzyć), 261 (etykieta `auto` 5 jest prawdopodobnie zła, rzutka wisi poza podwójną).

## Cień od lampy pod sufitem (2026.10.24f, eksport z 2026-10-24, 434 próbki)
- Piotr: „cień zamiast grota” zdarza się głównie przy sztucznym świetle, które u niego pada z góry. Pomiar na eksporcie (`rz6` w scratchpadzie, zawiera wszystkie wcześniejsze próbki):
  cień rzutki leży na tarczy prosto w dół od grota (−95…−115° w układzie tarczy, tak samo 21.10, 22.10 i 24.10): cienka kreska, potem plama cienia lotki ok. 90–120 mm pod grotem.
  Od 19w 21 z 309 rzutów na żywo trafiło właśnie w tę plamę (punkt 50–140 mm pod prawdziwym grotem); drugi częsty błąd to grot za krótki wzdłuż rzutki.
- Plama wygrywała na dwa sposoby:
  1. Główna składowa to lotka (dobrze), ale plama leżała w oknie kierunku z 19t (od lotki +40…+47°, okno sięgało +45°), więc była doklejana i grot szedł w plamę (146, 197, 390).
     Teraz `axisWin` = [−35°, +35°] (+ = w stronę dołu obrazu). Całe rzutki leżą −35…+15°, ich kawałki do +34° (przy +25° psuło `rz3` #58, kawałek baryłki pod +28°).
  2. Główna składowa to sama plama (rzutka cienka, rozbita na czarnym). `castSource` porównuje dwa odczytania głównej składowej: jako rzutka (linia długości rzutki od jej przodu, kierunek z `heightStep`)
     i jako cień (grot 8–200 mm wyżej na tarczy, prosto w górę albo do 30° w bok, od niego linia rzutki przez inne zmiany). Miara: część linii pokryta zmianą, najlepsze z przechyleń −20…+20°.
     Gdy cień ≥ 0,5 i o ≥ 0,15 lepszy, główną staje się składowa na tej linii, a plama wypada. `det.cast` (też w próbkach Nauka AI); wyłączenie `det.castShadow = false`.
- Wynik `test_rzutow.js` na `rz6` (405 do odtworzenia): HI 343 → 347, bez HI 344 → 348, poprawiane stuknięciem 92 → 96 / 94 → 98 ze 129 (146, 197, 390, 423); z NOISE=4 SEED=1: 335 → 339.
  `rz3` bez zmian (42/43). `castSource` zadziałał tylko na 423 (0,69 wobec 0,24); u każdego innego rzutu odczytanie „cień” ≤ 0,29.
- Większość plam z 24.10 (411, 414, 418, 427, też 292) ma prawdziwą rzutkę poza wycinkiem próbki, więc offline ich nie widać. Dlatego sztuczne rzuty z cieniem
  (`synth2.js` w scratchpadzie: `synth.js` + cień od lampy, 0,8 mm przesunięcia na mm wysokości pod −105°, lotka cienia r = 18 mm): ciemna rzutka (czarny shaft i lotka, cień 70%) dobre pole 36/57 → 55/59, średni błąd 31,9 → 5,2 mm.
  Zwykłe sztuczne rzuty bez cienia bez zmian (54/58).
- Nie zrobione: uczenie kierunku światła z rzutów (na danych Piotra stały, więc niepotrzebne) i sprawdzanie kierunku kreski w `shadowLine`.

## Porządki w kodzie (2026.10.19z)
- Usunięte nieużywane funkcje rdzenia: `boardOutline`, `quickChange`, `envelopeDist2`, `motionMeasure` (zastąpione `motionMeasureHalf`), `warpAffineRGBA` (aplikacja używa canvasa), `lim.motion`.
- Usunięte stare `extendTip` z `tipModel:'walk'` i `offsetMm`/`applyOffset` (oraz tryby `walk`/`old` w `test_rzutow.js`).
- Usunięty przycisk „Zapisz obraz do analizy” w oknie „Popraw rzut” (`exportDebug`, PNG jednego rzutu): eksport Nauka AI (ZIP) ma to samo i więcej.
- Sprawdzone: `test_rzutow.js` na `rz5` i `rz3` (z HI i bez) daje identyczne listy jak przed porządkami; Playwright t17/t18/t21 bez błędów.

## Okno „Popraw rzut”: jasność, lupa, siatka (od 2026.10.19u)
- Piotr: czarny grot na czarnym polu jest prawie niewidoczny, a on sam ma ocenić miejsce wbicia na powiększeniu.
- Nad obrazem trzy przyciski: „Jasność 0/1/2” (`brightenDark`: ciemne piksele < 90 jasności rozciągane na pełny zakres, od 2. do 92. lub 70. percentyla, więc czarne pole pokazuje fakturę), „Lupa ×1/×2/×3” (okno `fixView` wokół zielonego kółka, a bez niego wokół wykrytego grota; stuknięcie przelicza `fixMap` z uwzględnieniem lupy) i „Siatka wł./wył.” (żółte druty zasłaniały grot).
- Jasność i siatka zostają między rzutami. Od 2026.10.28c zbliżenie otwiera się od razu z lupą ×3 wokół wykrytego grota (prośba Piotra), widok całej tarczy z ×1 (przełączanie zbliżenie/cała tarcza ustawia to samo). Obraz całej tarczy ma teraz 800 px szerokości (było 600, tyle co natywne wideo), żeby lupa miała z czego powiększać.
- Test Playwright (scratchpad `t18.js`/`t19.js`): stuknięcie w środku okna lupy ×1/×2/×3 trafia w to samo miejsce, jasność podnosi średnią jasność obrazu. Na prawdziwym zdjęciu grota (`hicur` rzutu 57) czarne pole po „Jasność 1” pokazuje fakturę, ale grot nadal bywa tak samo ciemny jak pole.

## Poprawka rzutu: cała tarczą (od 2026.10.19s)
- Okno „Popraw rzut” pokazywało tylko wycinek ±70 mm wokół wykrytego grota. Gdy wykrycie trafiło w cień daleko od rzutki, prawdziwego miejsca nie było na obrazie i nie dało się go zaznaczyć (Piotr, 2026-10-19).
- `captureSnap` robi teraz też `snap.wide` (`captureWide`: cała tarcza r = 185 mm w prostokącie 600 px szerokości, proporcje z homografii; `null` przy nieprawdopodobnej kalibracji). Przycisk „Pokaż całą tarczę” / „Pokaż zbliżenie” przełącza widok; w widoku całej tarczy kreskowane czerwone kółko = miejsce wykryte przez aplikację.
- `fixMap` ma osobne `sw/sh/cw/ch`; stuknięcie przelicza się przez wybrany widok. Test Playwright: stuknięcie w widoku całej tarczy daje poprawny wynik.

## Tryby gry i statystyki (od 2026.10.24)
- Rdzeń: `MODES` (x01, cricket, atc = Dookoła tarczy, bob27, score = Wysoki wynik, shanghai). Każdy tryb: `init`, `turn(g, st, p, darts, runda)` → widok tury
  (`after`, `state` open/bust/win, `flags` ok/nohit/void/bust, `total`), opcjonalnie `rounds` (stała liczba rund, wtedy `modeTurn` sam kończy grę stanem `done`
  i wybiera zwycięzcę po `score`), `out` (Bob's 27: odpada przy wyniku ≤ 0, `commitTurn` pomija go w kolejce).
- `replay(g)` odtwarza zapisane tury (stany graczy, liczba rozegranych tur), `currentView` = replay + bieżąca tura. Gra ma `g.mode` i `g.opts`
  (atc: `ring` any/d/t, `bull`, `skip`; score/shanghai: `rounds`). Stare zapisane gry bez `mode` to x01.
- Tura kończąca grę (wygrana albo ostatnia runda) nie jest zatwierdzana (`winner` ustawiane już przy rzucie, jak wcześniej w 501).
- Statystyki: `gameStats(g)` (x01: średnia, pierwsze 9, najlepsza tura, 180/140+/100+, zamknięcie; cricket: znaczniki, MPR; atc: trafienia, skuteczność; reszta: wynik).
  `recordGame` w `afterChange` zapisuje skończoną grę do `localStorage` `history` (maks. 1000), `g.rec` = id; Cofnij usuwa wpis, poprawka przelicza go.
  Menu, „Statystyki”: wybór gracza (po nazwie), kafelki dla każdego trybu, słupki średniej z ostatnich 30 legów, ostatnie 20 gier, „Usuń historię”.
- Okno „Nowa gra” pamięta ostatnie wybory (`localStorage` `newgame`). Głos: `turnSay` (koniec tury/gry), `turnPrompt` (kto i w co celuje).
- Od 2026.10.24b w X01 głos podpowiada zakończenie (`sayRoute` = `C.checkout` → `sayDart`): na początku tury („zostało 121. potrójne 20, potrójne 7, podwójne 20”) i po każdej lotce, jeśli da się zamknąć resztą lotek. Wyłącznik: Ustawienia wykrywania, „Mów podpowiedź zakończenia” (`S.settings.coVoice`).
- Od 2026.10.24c Ustawienia wykrywania: „Głos” (`S.settings.voiceName` = `voiceURI` polskiego głosu z `speechSynthesis.getVoices()`, `fillVoices`), „Tempo mowy” (`S.settings.rate`), „Posłuchaj”, oraz „Śmieszne komentarze po turach” (`S.settings.fun`, domyślnie wył.; `funSay`/`FUN`: 180, 140+, 100+, 26, zero, przerzut, wygrana, trzy trafienia w treningach; bez powtórki tej samej linii). Inne silniki mowy (RHVoice, Acapela, Vocalizer, Google) instaluje się w Androidzie i pojawiają się na liście.
- Od 2026.10.24g w „Dookoła tarczy” po każdym trafieniu głos od razu mówi następny cel („1. Teraz 2”), też przy starcie gry („cel 1”), żeby nie trzeba było podchodzić do tarczy.
- Test: scratchpad `tgame.js` (rdzeń w Node) i `pw.js` (Playwright, liczenie ręczne we wszystkich trybach). Na prawdziwej tarczy z kamerą jeszcze nie sprawdzone.
- Od 2026.10.28d koniec tury (wyjęcie lotek albo „Dalej”) dopisuje brakujące lotki jako pudło (`bounce: true`), o ile tura jest otwarta (nie po przerzucie/wygranej). Odbita lotka albo lotka poza tarczą nie zostawia zmiany na obrazie, więc wcześniej tura miała mniej lotek (Piotr, 2026-10-28).
- Od 2026.10.31c styl czytania (przegląd z Piotrem): `speak` zamienia liczby na słowa (`numPl`, `sayNums`), bo lektor czytał „1.” jak „pierwsze”. Koniec tury: sama liczba („sto!”), przy zerze „Bez punktów”.
  Podpowiedź zakończenia tylko na początku tury i po 2. lotce. Kilku graczy: „Piotr, zostało 81”, wygrana w X01/Cricket „Leg wygrywa …”. Cricket: „22 punkty” (odmiana), sam gracz słyszy „Otwarte: 15, 16, bull”.
  Ustawienia wykrywania, „Czytaj każdą lotkę” (`S.settings.sayEach`, domyślnie wł.; wyłączone: przy lotkach z kamery tylko wynik tury, podpowiedź, następny cel, przerzut i wygrana; `dartLine`). Wpisywanie ręczne zawsze czyta lotkę.
- Od 2026.10.31e lektor ElevenLabs (Piotr; głosy Edge nie są dostępne dla stron na Androidzie): Ustawienia wykrywania, „Lektor ElevenLabs”, klucz API gracza w `localStorage` `eleven` (nigdy w kodzie), „Sprawdź klucz” (`/v1/voices`, `/v1/user/subscription`), głos, jakość (`eleven_flash_v2_5` domyślnie z `language_code: 'pl'`, albo `eleven_multilingual_v2`).
  `speak` → `elSay` (kolejka `EL.q`): zdanie (po `sayNums`) z pamięci Cache API `lektor-el` (klucz: głos/model/tempo/tekst), inaczej pobranie; odpowiedź > `EL_WAIT` = 2,5 s, brak sieci albo błąd → `sysSpeak` (lektor telefonu), błąd daje przerwę 2 min (401/403: 1 h) i wpis `!!`. `speak('')` nadal odblokowuje mowę Androida. Dziennik: `lektor ElevenLabs z pamięci N, pobrane M`.
  Od 2026.10.31f „Posłuchaj” w części ElevenLabs (`elListen`) czeka na nagranie bez limitu 2,5 s i pisze pod spodem, co się stało (błąd API, czas pobrania); ostatni błąd lektora (`EL.last`) też jest w tym opisie. Powód: Piotr słyszał tylko lektora telefonu i nie było wiadomo dlaczego.
  Playwright (atrapa API): zły klucz 401, pamięć działa też po odświeżeniu, wolna odpowiedź i brak sieci → lektor telefonu. Na S26 i z prawdziwym API jeszcze nie sprawdzone (CORS, odtwarzanie dźwięku bez stuknięcia).
- Pomysły na dalej: Killer, Cricket „cut-throat”, eksport historii (mapa trafień zrobiona w 2026.11.07a).

## Model AI grota (od 2026.10.25b)
- Próba na eksporcie z 2026-10-25 (691 próbek, 624 do nauki), sprawdzian po czasie w 5 częściach (każdy rzut ocenia model, który go nie widział):
  model 90% dobrych pól wobec 86% aplikacji na żywo; poprawiane stuknięciem 82% wobec 41%; najnowsze (24e–24g) 227 vs 229 z 247. Model naprawia 61, psuje 40, więc najlepsze będzie łączenie z regułami.
- Łączenie (2026.10.25c, `AI_TRUST` = 0,6): weź model, gdy jego pole różni się od reguł, a pewność ≥ 0,6. Na sprawdzianie 569/624 (91%) wobec reguł 539 i samego modelu 560 (naprawia 54, psuje 24); próg 0,5: 566, 0,7: 566, 0,8: 556.
  Ale na najnowszych rzutach (24e–24g) prawie bez zysku: 230 wobec 229 z 247. Dlatego domyślnie `bg`; korzyść ma przyjść z bardziej różnorodnych danych.
- Wycinek próbki jest ustawiony wokół wykrycia reguł (`debugCrop`), więc model to drugi etap po obecnym wykrywaniu, nie samodzielny detektor.
- Aplikacja: Ustawienia wykrywania, „Model AI grota” (`S.settings.ai`: `off`, `bg` = domyślnie, tylko zapisuje odpowiedź w próbce jako `ai`, `on` = zastępuje wynik reguł, gdy pewność ≥ `AI_TRUST` i gracz nie ruszał rzutki; mówi „Poprawka: …”).
  `aiForDart` po `addDart`, kolejka jednego naraz; `labelOf` liczy przesunięcie od `d.aiTip`, więc zmiana przez model nie jest „tap”. Dziennik: nagłówek „model AI …”, wpisy `!!` przy błędzie wczytania.
- onnxruntime-web 1.29.0 z jsdelivr (`ort.all.min.js`), najpierw `webgl`, potem `wasm`. W Playwright (SwiftShader) ok. 5 s na rzut i wynik identyczny z Pythonem; prawdziwej szybkości na S26 jeszcze nie znamy.
- 2026.10.26c (`?v=2`): douczony na 864 rzutach (eksporty z 25.10 + paczki z GitHuba do 26.10 17:41). Sprawdzian na dwóch najnowszych częściach po 123 rzuty: nowy 114 + 117, stary 113 + 115, reguły 107 + 109; mediana błędu 2,2 mm (stary 2,4–2,5). Paczki z 25–26.10 na żywo: reguły 210/240, model 224, łączenie 222; model zmienił 19 rzutów, 14 dobrze. `train.py` z `LOAD=model.pt` ocenia gotowy model na tym samym sprawdzianie. Nauka 20 przebiegów na procesorze ok. 35 min.
- Od 2026.10.28a domyślnie `on` (decyzja Piotra 2026-10-28). Paczki z 28.10 (151 rzutów z 26d, model 26c ich nie widział, 134 sprawdzone stuknięciem lub potwierdzeniem): reguły na żywo 128/151, model 144; na 146 z odpowiedzią modelu reguły 123, łączenie przy 0,6: 144 (naprawia 21, psuje 0; 0,7: 140, 0,8: 137). Na żywo model zmienił 22 rzuty, 21 dobrze. Mediana błędu przy stuknięciach: model 1,9 mm, reguły 3,8 mm.
  Zmiana dotyczy tylko nowych ustawień: `saveSettings` zapisuje cały obiekt, więc kto już zapisał ustawienia, ma swoje `ai`.
- Od 2026.10.29a przy pewności ≥ `AI_TRUST` punkt modelu jest brany zawsze, także gdy pole się nie zmienia (wtedy po cichu, `d.ai.moved`; `d.ai.used` nadal tylko przy zmianie pola, mówi „Poprawka”).
  Powód (Piotr: „prawie każdy rzut poprawiam o parę mm”): paczki z 29.10, 219 stuknięć, odległość od stuknięcia: reguły mediana 3,4 mm (> 5 mm: 63), model 1,5 mm (> 5 mm: 14), a pokazywany punkt na żywo 3,2 mm, bo przy tym samym polu zostawał punkt reguł. Pole zmieniło stuknięcie tylko w 4 z 219.
- 2026.10.29c (`?v=3`): douczony na 1462 rzutach (eksporty + paczki do 29.10 21:23). Sprawdzian na dwóch najnowszych częściach po 146 rzutów (model `v=2` ich nie widział): nowy 145 + 144, stary 145 + 143, reguły 138 + 130; stuknięte 216 vs 215 ze 219; mediana błędu 1,0–1,2 mm (stary 1,3–1,4), 90% 2,4–2,9 mm (stary 3,4–4,3). Próba z 28.10 (1181 rzutów) dała 289 vs 290 pól i nie była wgrana. Paczki z 29.10 na żywo: reguły 257/281, model 277.
- Od 2026-10-31 (zalecenie 3 audytu, zgoda Piotra) „klasówka”: co czwarta tura po nauce v3 (`narzedzia/model_ai/klasowka.py`) nigdy nie idzie do nauki; nocne zadanie porównuje nowy i stary model na klasówce (`porownaj_modele.py`), wgrywa tylko nie gorszy. Uczciwe są tylko pola przy tap/confirmed i mm przy tap.
- Od 2026.10.31g kamera z LEWEJ (`cal.side === 'left'`): `aiRun(D, flip)` podaje wycinek w lustrzanym odbiciu i odbija wynik z powrotem (model widział tylko prawą stronę). Paczka 20261031-1108 (16 rzutów z lewej, nowe pomieszczenie): bez odbicia model 33–165 px od stuknięcia i 3 razy zepsuł pole przy pewności ≥ 0,6; z odbiciem 1–6 px, pewność 0,63–0,96 (reguły 0–23 px). Sprawdzone w Pythonie (onnxruntime) i w Playwright (onnxruntime-web z npm), wyniki te same. `d.ai.flip` w próbce. Do nauki: próbki z lewej trzeba też odbijać.
- Od 2026.10.31h za duży wycinek (> 384×256, kamera bliżej tarczy; 31.10: 34 z 238 rzutów, do 407×282) nie jest pomijany: `aiFit` wycina z niego okno 384×256 tak, by grot reguł leżał 95 px od strony grota i 104 px od góry (typowe miejsce w przyjmowanych wycinkach). Paczki z 31.10, 28 takich rzutów: pole 28/28 jak reguły, mediana odległości od stuknięcia 3,7 px przetwarzania zamiast 9,5. W próbce `d.ai.win` = [x, y, w, h] okna.
- Od 2026.10.31i model liczy w osobnym wątku (`ort.env.wasm.proxy`, wasm w Web Workerze, `AI.backend` = `worker`), potem webgl, potem wasm. Powód: na głównym wątku (webgl) strona stała cały czas liczenia, na S26 ok. 300 ms na rzut; dziennik 31.10: najdłuższy odstęp klatek przy rzucie 500–800 ms wobec ok. 300 ms bez rzutu. Obraz kamery to `<video>`, więc on sam nie stał, tylko siatka, wykrywanie i ekran.
  Playwright (SwiftShader, CDN podstawiony plikiem z npm): w wątku najdłuższa przerwa strony 46–130 ms (budowanie wejścia), webgl blokuje cały czas; wyniki te same. `aiSlow`: gdy w wątku średnio > 900 ms po 3 rzutach, do końca sesji webgl (wpis w dzienniku). Prawdziwej szybkości wasm na S26 jeszcze nie znamy (nagłówek dziennika: „model AI on worker N ms”).
  Przy okazji: `AI.err` czyszczone po udanym wczytaniu (wcześniej błąd webgl przy działającym wasm blokował `aiWillRun`).
- 2026.11.04b (`?v=4`): douczony na 1819 rzutach (eksporty + paczki do 4.11 18:52, bez klasówki; z lewej strony odbite). Klasówka (pierwsza ocena, 99 sprawdzonych): nowy 96 vs v3 90, mm przy stuknięciach 1,4 vs 2,7, psuje 0. FOLD 9/10 i 8/10: nowy 138 + 107 vs v3 135 + 109, stuknięte 13 + 54 vs 10 + 54, mediana mm 1,8/2,1 vs 2,1/2,7. Paczki z 4.11 na żywo (247 rzutów, v3): przy stuknięciach reguły 19/26 pól, model 18/25, mediana 6,9 vs 2,2 mm. Wagi `/mnt/project-files/model-ai/grot_20261104.pt`.
- 2026.12.22h (`?v=5`): douczony na 2638 rzutach (eksporty + paczki do 22.12 21:46, bez klasówki). Klasówka (182 sprawdzone, 72 stuknięte): nowy 178 vs v4 176 pól, mm przy stuknięciach 1,39 vs 1,60 (90%: 3,5 vs 6,8), naprawia 2, psuje 0. Paczki z 22.12 na żywo (v4, 160 uczciwych): reguły 138, model 153; mm przy stuknięciach 2,8 vs 1,7. Wagi `/mnt/project-files/model-ai/grot_20261222.pt`.
- Narzędzia i opis nauki: `narzedzia/model_ai/README.md`. Nie ma tu sztucznych rzutów ani danych z innych tarcz (plan: różne światło, strona kamery, groty, tarcze znajomych).

## Test na prawdziwych rzutach
```
python3 narzedzia/rozpakuj.py eksport.zip /tmp/rzuty
node narzedzia/test_rzutow.js oko-tarczy.html /tmp/rzuty          # V=1: lista, NOISE=4: szum kamery
```
Od 2026-10-26 test pisze też drugą linię (2. i 3. rzutka w turze, grot < 3 mm od drutu, błąd w mm przy stuknięciach), a z `OUT=plik.jsonl` jeden wiersz na rzut.
`python3 narzedzia/porownaj.py przed.jsonl po.jsonl` porównuje dwa przebiegi: osobno rzuty z wersji sprzed 25.10 (do strojenia) i nowsze (sprawdzian), z listą naprawionych i zepsutych.
Audyt z 2026-10-26 (916 rzutów, HI=1): 804 dobrze, stuknięcia 220/277, 2.–3. rzutka 479/557, przy drucie 202/249, mediana błędu przy stuknięciach 4,1 mm; `occ` nic nie zmienia (`occDrop` = 2; filtr usunięty w 28b, sama maska `occ` zostaje w próbkach), strojenie długości grota nic nie daje.
Wynik na eksporcie z 2026-10-17 (77 rzutów, 59 da się odtworzyć), historycznie (tryby `walk`/`old` testu usunięte w 19z):

| Wersja | Dobre pole | Poprawiane stuknięciem | Z szumem kamery |
|---|---|---|---|
| Nowa (17.10) | 43 | 15/22 | 43–44 |
| Stara (`walk`/`old`) | 41 | 13/22 | 39–41, wynik skacze |

Obecne punkty odniesienia: `rz6` (eksport 2026-10-24, 405 rzutów do odtworzenia, zawiera `rz5`) i `rz3` (60 rzutów z 2026-10-19), patrz sekcje 19x/19y i 24f.

Zawsze porównuj z wersją przed zmianą i sprawdzaj z `NOISE`.

## Druk 3D: rama LED na nóżkach + uchwyty na 2 telefony (`druk3d/`)
- Pierwszy projekt (pierścień zaciskany na tarczy, telefon na rurce) użytkownik odrzucił. Chce ramę odsuniętą na nóżkach,
  telefon między nóżkami, same telefony (bez kamerek USB). Tarcza wisi na płycie OSB 80×90 cm.
- Generator bez bibliotek CAD (numpy + scikit-image):
  - `sdf.py`: prymitywy SDF, marching cubes, STL;
  - `rama.py`: ośmiokąt RC 350 (ok. 75 cm), 8 belek 32×24 z rowkiem na taśmę COB 10 mm z tyłu, fazy 8 mm pod mostki w gniazdach;
    narożniki `noga` (1:30…10:30) i `telefon` (12/3/6/9, gniazda nakrętek M5); nóżki z jaskółczym ogonem w płytkach na OSB;
    ramię telefonu w pasie t = 33–47 mm obok góry telefonu, żeby nie wchodziło w kadr;
  - `uchwyty.py`: uchwyt telefonu 62–88 mm z okienkiem na aparat, ucho zawiasu M5 tuż za aparatem, szczęka, gałka;
  - `poza.py`: poza aparatu i kadr. Uchwyt założony z FLIP, więc na godz. 3 telefon stoi aparatem do góry (Samsung: aparat lewy górny róg pleców).
    `hinge_for()` liczy `HINGE_U/HINGE_Z` dla `CAM_TARGET`;
  - `sprawdz.py`: kolizje, szczelina zawiasu przy pochyleniu, zasłanianie, tory rzutek;
  - `build.py`: STL w ułożeniu do druku; `nawisy.py`: kontrola nawisów; `podglad.py`: rendery.
  - STL nie są w repo (`python3 druk3d/build.py katalog`).
- Ustawienie: z = 0 to przód tarczy, OSB przy z = −44, przód ramy z = 194.
  - Aparat: (r 300, z 290), 417 mm od bulla, 46° od osi.
  - Kadr przy 1× (70°×43°): 0,90 na krótszym boku, 0,66 na dłuższym.
  - 2,29 px/mm w stronę telefonu (statyw: ok. 1,84), 3,29 w poprzek (pełne wideo).
- Drugi telefon na godz. 6: na 12 tory rzutek w D20 przechodzą przez telefon, a 9 jest na tej samej osi co 3.
- W tym środowisku duże tablice numpy są wolne: liczyć warstwami (`S.evaluate`) i ustawić
  `MALLOC_MMAP_THRESHOLD_=33554432 MALLOC_TRIM_THRESHOLD_=4000000000`.

## Otwarte problemy (kolejność wg wpływu)
1. **Zła rzutka przy grupach** (5 z 26 poprawek): przy 2. i 3. rzutce blisko poprzednich
   `findDart` łapie środek korpusu albo inną rzutkę. Do zbadania w `findDart` (wybór `main`, łączenie składowych, okluzja).
2. **Rozdzielczość grota**: grot to ok. 3 px szerokości. Rama z telefonem z bliska daje ok. 25% więcej. Tanio: przesunąć tarczę w kadrze do prawej
   krawędzi i przybliżyć ok. 1,35x, potem kalibracja. Lepiej: dopracowanie grota na pełnej rozdzielczości wideo
   (wycinek `drawImage` przez macierz śledzenia, ref w pełnej rozdzielczości trzymany w canvasie i odświeżany przy każdej zmianie `det.ref`).
3. **Czarne na czarnym**: tylko zgadywanie z długości (±5 px). Baryłka 40 mm mogłaby dać skalę rzutki,
   ale przy obecnej rozdzielczości nie widać granicy baryłka/shaft.
4. **Model AI** na wycinkach: po zebraniu ok. 300 rzutów z nową wersją (pełne zdjęcia „przed”).
5. **Tryb dwóch telefonów**: zrobiony w 2026.12.22d (sekcja „Tablica wyników na drugim urządzeniu”). Dalej: sprawdzić na prawdziwych rzutach i dostroić; ewentualnie punkt z przecięcia osi rzutki z obu kamer.
