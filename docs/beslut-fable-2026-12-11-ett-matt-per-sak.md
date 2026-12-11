# Ett mått per sak: storleken sparas en gång (11 dec 2026)

Tillägg till `docs/beslut-fable-2026-12-09-en-sanning-per-sak.md`. Där står "Storlek på saker" som redan en
sanning. Det stämmer för skrivningen (`objectSizeUpdates`) men inte för sparningen eller läsningen.

- **Action:** storleken på en sak (bredd, djup, höjd, underkant) får ett sparat hem per sort, och lagret håller
  kopiorna lika av sig självt där de sparas, i stället för att varje skrivare och läsare ska komma ihåg det.
- **Goal:** en sak har samma mått i plan, väggvy, 3D, Mängder och måttraden, vilken väg måttet än ändrades.
  Ett fel som spegelns (flyttas men ändrar inte storlek) kan inte uppstå igen, för någon sort.
- **Evidence:** sedd i Carls data 11 dec. Spegeln i stora badrummet, Furusundsgatan: sparad 650 × 750, visad
  1950 × 1020 i 3D. 4 av 18 importerade saker i projektet skiljer. Importen skriver djupet bara till kopian
  (`dimensions3D.depth` 30) medan planen läser katalogens 50. Höjden läses kopian först, bredden originalet
  först (`objectHeightMM` mot `objectDimensionsMM`). 51 filer läser fälten direkt.
- **Measure:** lagtestet (steg B) grönt för alla sorter och alla skrivvägar; appen visar samma mått i alla vyer för de fyra
  sakerna i Furusundsgatan som skilde (Carls prov); taket för direkta läsningar går bara nedåt.
- **Plan B:** blir vakten i lagret (steg A) för ingripande stannar vi vid lagtestet och rättar skrivarna en
  och en. Då hålls sanningen av test i stället för av lagret, vilket är svagare men ofarligt.

## Domen

1. **Sanningen per sort, en rad var:**
   | Sort | Storleken bor i | Kopia som hålls lika |
   |---|---|---|
   | Bibliotekssak (alla nya, `isUnifiedObject`) | `metadata.customWidthMM`, `customDepthMM`, `elevationHeight`, `elevationBottom` | `wallRelative.width/depth/height/elevationBottom` när saken sitter på en vägg |
   | Äldre väggsymbol (bara `wallRelative`) | `wallRelative` | ingen |
   | Äldre bildobjekt (`isObjectLibrary`) | `dimensions3D` | ingen |
   `dimensions3D` på en bibliotekssak är inget mått alls: det tas bort.
2. **Kopian på väggen får stå kvar, men lagret äger den.** Att ta bort måtten ur `wallRelative` vore renast,
   men 51 filer läser dem och äldre symboler har bara dem. I stället: en ren funktion `withOneSize(före, efter)`
   körs i lagrets fyra skrivvägar (`setShapes`, `addShape`, `updateShape`, `updateShapes`) och i `rowToShape`.
   Ändrades bara kopian (väggvyn skriver så i dag) förs värdet till originalet. Ändrades originalet förs det
   till kopian. Ändrades båda olika vinner originalet. Efter varje skrivning är de lika, så en läsare som
   läser kopian får rätt svar utan att skrivas om.
3. **Läsarna flyttas inte i en klump.** De blir ofarliga av punkt 2. Ett spärrtest räknar direkta läsningar
   utanför `objectSize`/`objectModel` med dagens antal som tak, som steg 0 gjorde för snäpp och krock. De
   läsare som har egen ordning mellan fälten (3D, hover-rutan, `objectHeightMM`) rättas nu; resten när filen
   ändå rörs.
4. **Gamla ritningar rättas när de läses, inte med en engångskörning.** `rowToShape` kör samma funktion: ett
   mått saken saknar fylls ur `dimensions3D` (importens djup), sedan tas `dimensions3D` bort. Skiljer original
   och kopia vinner originalet, utom höjden där kopian vinner (det är vad alla vyer visar i dag, så inget
   ändrar sig på skärmen). Raden i databasen skrivs rättad när saken ändras nästa gång; tills dess rättas den vid
   varje läsning. Ingen SQL mot produktion behövs.

## Ordningen

| Steg | Action | Goal | Storlek |
|---|---|---|---|
| A | `withOneSize` + anrop i lagret och `rowToShape`; importen och väggvyn slutar skriva `dimensions3D` på bibliotekssaker; dagens undantag i `sceneObjects.ts` tas bort | Kopiorna kan inte glida isär, oavsett vem som skriver | en session |
| B | Lagtest `tests/unit/sizeLaws.test.ts`: varje sort i katalogen × fri och på vägg × varje skrivväg (grepp, skrivet mått, väggvyns grepp, fyll till vägg, byt sort, import) ger samma fyra tal ur `objectSize`, kopian, 3D-scenen och väggvyns ruta | Ett storleksfel lagas som en lag för alla sorter, aldrig som ett `if` | samma session |
| C | Spärrtest för direkta läsningar; 3D, hover-rutan och `objectHeightMM` läser genom `objectSize` | Antalet egna läsningar går bara ned | liten |
| D | Carls prov i Furusundsgatan, sedan SQL-kontrollen | Sedd effekt i riktig data | Carl |

Steg A till C är arbetshäst-jobb och syns bara som rättade fel. Det som syns för Carl: importerade saker vars
kopior skiljer i dag byter till det sparade måttet (i Furusundsgatan: två speglar och ett underskåp).

## Vad jag avråder från
- **Att ta bort måtten ur `wallRelative` nu.** Rätt slutmål, fel tidpunkt: väggvyn (3 855 rader) läser dem
  överallt och ska ändå delas i steg 4 i en-sanning-planen. Gör det där.
- **Att skriva om alla 51 läsare.** Stor diff i geometrikod utan synlig effekt; vakten i lagret ger samma
  skydd.
- **En SQL-migrering av sparade ritningar.** Rättning vid läsning räcker och går att ångra.

## Byggt 11 dec (arbetshästen)
- Vakten: `editor/objects/oneSize.ts` (`withOneSize`, `withOneSizeAll`), körs i lagrets `set` och `setState`
  (alla skrivvägar, även kommandona) och i `rowToShape`. Katalogen ligger i `objectLibrary/catalog.ts` så att
  lagret kan läsa den utan importcykel.
- Importen, väggvyns utställning och "Se över ritningen" skriver inte längre `dimensions3D` på bibliotekssaker;
  väggvyns utställning skriver bredden till `customWidthMM`, importen djupet till `customDepthMM`.
- 3D och hover-rutan läser storleken genom `objectSize` respektive utan `dimensions3D`.
- Lagtest `tests/unit/sizeLaws.test.ts` (alla sorter × fri/på vägg × grepp, väggvyns skrivning, laddning);
  spärrtest "direct size reads" i `tests/unit/oneTruthGuard.test.ts`, 51 filer med dagens antal som tak.
