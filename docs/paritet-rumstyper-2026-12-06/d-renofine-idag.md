# D. Renofine i dag: rumstyper, bibliotek, smarta funktioner och administration (kodinventering 6 dec)

- **Action:** en inventering ur koden av vad planeraren kan per rumstyp och vilka administrativa funktioner verktyget har, varje rad belagd med fil:rad.
- **Goal:** paritetsdomen per rumstyp kan jämföra referensprogrammen mot det Renofine faktiskt gör, inte mot vad korten tror, så att varje röd ruta blir rätt kort och ingen grön ruta byggs två gånger.
- **Evidence:** läst i koden 6 dec (commit 1cfdbfaf); kortens läge ur BACKLOG.md. Ingen server startad, inget klickat, inga tester körda, så "läst i koden" betyder att koden finns, inte att den är provad.
- **Measure:** domen citerar raderna här i stället för att leta själv, och inget kort som skrivs ur domen visar sig vara redan byggt.
- **Plan B:** visar sig rader fel när domen prövar dem, märks de "oklart" här och domen läser koden själv för den rumstypen.

Sökvägar är relativa till `src/components/floormap/` om inget annat står. `src/` och `supabase/` skrivs ut när filen ligger utanför planeraren.

## 1. Rumstyper i datamodellen

| # | Funktion | Rum (eller generell) | Belägg (fil:rad) | Säkerhet |
|---|---|---|---|---|
| 1.1 | Tio rumstyper: bedroom, living, kitchen, bathroom, wc, laundry, hall, storage, balcony, other | alla | utils/roomType.ts:22 | läst i koden |
| 1.2 | Kolumnen `rooms.room_type` (text, nullbar, engelska nycklar) | alla | supabase/migrations/20261015120000_rooms_room_type.sql:5 | läst i koden |
| 1.3 | Typen sparas på formen som `metadata.roomType` och skrivs till rumsposten vid synk | alla | utils/roomType.ts:4-6; editor/sync/roomTableSync.ts:10 | läst i koden |
| 1.4 | Gissningsordning: vald typ vinner, sedan namnet (fem språk + engelska), sedan inredningen, sedan "RUM 3" ur arkitektens blad = sovrum, annars other | alla | utils/roomType.ts:9-13, 42-52, 124, 134 | läst i koden |
| 1.5 | Inredning säger typ: dusch/badkar = bathroom, toalett = wc, spis/kyl/ugn/diskho = kitchen, tvättmaskin = laundry, säng = bedroom | bad, wc, kök, tvätt, sovrum | utils/roomType.ts:75-102 | läst i koden |
| 1.6 | Uteord (balkong, altan, uteplats, terrass, loggia, deck) blir balcony; altan och terrass har ingen egen typ | ute | utils/roomType.ts:38, 43 | läst i koden |
| 1.7 | Garage, pannrum, soprum, kallvind läses ur namnet som biarea oavsett typ; ingen egen typ | biutrymmen | utils/roomType.ts:59-61 | läst i koden |
| 1.8 | Nio förval (chips) i namndialogen, var och en med färg, ikon och typ; inredningen tänder sitt chip | alla utom other | roomPresets.ts:15-25; NameRoomDialog.tsx:87, 113; editor/RoomNamingController.tsx:75 | läst i koden |
| 1.9 | Golvdetaljer har raden Rumstyp med källa ("gissat ur namnet", "ur det som står i rummet"), val av typ och "Låt appen gissa igen" | alla | details/RoomFloorPanel.tsx:238-249, 545-575 | läst i koden |
| 1.10 | **Det enda typen styr i regelfunktionen:** hur ytan räknas (boarea, biarea, uteyta). Förråd utan vägg mot bostaden = biarea, balkong = uteyta | alla, särskilt förråd och balkong | utils/roomRules.ts:21-48; utils/planAreas.ts:15-17, 131 | läst i koden |
| 1.11 | Balkong: erbjudande att göra ytterkanterna till räcke, 1,1 m, ett klick, Ångra | balkong | details/BalconyRailingOffer.tsx:1-18; details/RoomFloorPanel.tsx:579-580 | läst i koden |
| 1.12 | Importens frågor om okänd inredning väljer svar efter rumstyp (våtrum, kök, övrigt) | bad, wc, tvätt, kök | editor/importQuestions.ts:114-121 | läst i koden |
| 1.13 | Namnlöst importerat rum: typen gissas ur inredning, annars ur yta och form (smalt = hall, under 2,5 m² = förråd, under 4 = wc, under 6 = bad, under 15 = sovrum) | alla | editor/importQuestions.ts:50-75, 154 | läst i koden |
| 1.14 | Bildimporten tolkar ett svart block i ett kök som häll, utanför kök som skorsten | kök | editor/pictureImport.ts:159-166 | läst i koden |
| 1.15 | Arkitektens väggvyblad matchas mot rum av samma typ som bladets namn | alla | elevation/sheetWalls.ts:148-150, 181 | läst i koden |
| 1.16 | Rumslistans ikon väljs ur namnet (egen tabell, bl.a. klädkammare = skjorta, uteord = träd) | alla | rooms-list-v2/roomTypeIcons.tsx:30-52 | läst i koden |
| 1.17 | Gästens renoveringsplan läser våtrum ur namnet (regex, inte typfältet): tätskikt/VVS-ordning och typisk yta kök 12 m², bad 6 m² | bad, wc, tvätt, kök | src/lib/renovationPlan.ts:177-178, 279, 462, 560, 574 | läst i koden |
| 1.18 | **Styr inte i dag:** objektbiblioteket (samma bibliotek i alla rum, ordning bara efter roll), Mängder, checklistor, våtrumsregler, förval av golv/vägg | alla | utils/roomRules.ts:31-44 (bara area); objectLibrary/ObjectLibraryPanel.tsx:90-101 | läst i koden |
| 1.19 | Fas 2 (våtrum: tätskikt m², kakelband som förval, golvbrunn och fall, IP-zoner, "Fyll i vanliga val") och fas 3 (kök) är inte byggda | bad, wc, tvätt, kök | BACKLOG.md:22589 (room-type-field-and-rules, Läge 5 nov); sökning efter tätskikt/golvfall/IP-zon i src gav inget i planeraren | bara i kort |

## 2. Objektbiblioteket

88 objekt i sju hyllor (El, Kök, VVS, Värme, Byggdelar, Möbler, Eget), samma i alla rum. Hyllornas ordning beror på roll: hemägaren ser Möbler först, proffset El först.
Belägg: objectLibrary/index.ts:63-71; objectLibrary/ObjectLibraryPanel.tsx:35-82, 90-101.

| # | Funktion | Rum (eller generell) | Belägg (fil:rad) | Säkerhet |
|---|---|---|---|---|
| 2.1 | **Kök, 15:** Underskåp, Överskåp, Överskåp för mikro, Högskåp, Högskåp för ugn, Skafferi, Kylskåp, Frys, Kyl/frys, Diskmaskin, Ugn, Mikrovågsugn, Häll, Köksfläkt, Diskho | kök | objectLibrary/definitions/kitchen.ts:201-217 | läst i koden |
| 2.2 | Kök saknar: hörnskåp, blandare, vatten/avlopp/imkanal som punkter | kök | inga id i definitions/*.ts; docs/kok-paritet-2026-12-03/dom.md:51-52, 95 | läst i koden (frånvaro) |
| 2.3 | **Bad/WC/våtrum, 15:** Kommod med tvättställ, Dubbel kommod, Nedsänkt tvättställ, Toalett, Vägghängd WC, Spolplatta, Handfat, Dusch, Duschset, Takdusch, Badkar, Inbyggt badkar, Handdukstork, Spegel, Spegel med belysning; plus Golvbrunn | bad, wc | objectLibrary/definitions/plumbing.ts:215-233 | läst i koden |
| 2.4 | Spegellampa under El | bad | objectLibrary/definitions/electrical.ts:854-864 | läst i koden |
| 2.5 | Bastu, 2: Bastuaggregat, Bastulave | bastu | objectLibrary/definitions/heating.ts:46-65 | läst i koden |
| 2.6 | **Tvätt, 2:** Tvättmaskin, Torkskåp. Ingen torktumlare i biblioteket (koden `dryer` finns som plankod) | tvätt | objectLibrary/definitions/plumbing.ts:57-64; furniture.ts:164-171; grammar/types.ts:24 | läst i koden |
| 2.7 | **Garderob/förvaring, 5:** Garderob (dörrar räknas ur bredden, en per 600 mm), Skåp (S), Linneskåp (L), Städskåp (ST), Bokhylla; plus Skafferi i köket och Hylla under Eget | sovrum, hall, förråd | objectLibrary/definitions/furniture.ts:100-128, 152-159; grammar/furnitureRules.ts:82, 156-159 | läst i koden |
| 2.8 | Garderobens insida (hyllor, stång, lådor) finns inte som val; byggs med skivor (2.18) | garderob | grammar/furnitureRules.ts:156-159 (bara låda + dörrdelning) | läst i koden |
| 2.9 | **Sovrum, 2:** Dubbelsäng, Enkelsäng (kuddar som parameter) | sovrum | objectLibrary/definitions/furniture.ts:13-31; grammar/types.ts:78 | läst i koden |
| 2.10 | **Vardagsrum, 10:** 3-sits soffa, 2-sits soffa, Divan, Fåtölj, Fotpall, Soffbord, Matta, TV-bänk, TV, Tavla | vardagsrum | objectLibrary/definitions/furniture.ts:35-53, 91-98, 141-148, 176-241 | läst i koden |
| 2.11 | **Matplats, 2:** Matbord, Stol | kök, vardagsrum | objectLibrary/definitions/furniture.ts:57-64, 80-87 | läst i koden |
| 2.12 | **Kontor, 1:** Skrivbord (plus Stol och Datauttag) | kontor | objectLibrary/definitions/furniture.ts:130-137 | läst i koden |
| 2.13 | **Hall, 1:** Sittbänk (Matta har taggen hallmatta) | hall | objectLibrary/definitions/furniture.ts:188-195, 76 | läst i koden |
| 2.14 | **Ute/altan:** inga objekt; bara räcke som väggsort | balkong, altan | utils/wallKind.ts:1-11; inga ute-id i definitions | läst i koden |
| 2.15 | **Trappa, 5:** Rak, L med vilplan, L svängd, U, Spiral | trapphus, hall | objectLibrary/definitions/building.ts:90-143 | läst i koden |
| 2.16 | **Byggdelar, 6:** Pelare rund, Pelare halvrund, Öppen spis, Öppen spis i hörn, Murstock, Sänkt tak | generell | objectLibrary/definitions/building.ts:13-83 | läst i koden |
| 2.17 | **El, 14:** Enkeluttag, Dubbeluttag, Strömbrytare, Dimmer, USB-uttag, Datauttag, TV-uttag, Taklampa, Pendel, Vägglampa, Spegellampa, Downlight, Spot, Spotskena | generell | objectLibrary/definitions/electrical.ts:885-900 | läst i koden |
| 2.18 | **VVS/värme, 3:** Element, Elementskydd, Varmvattenberedare | generell | objectLibrary/definitions/heating.ts:11-42 | läst i koden |
| 2.19 | **Öppningar (verktyg, inte bibliotek), 6 sorter:** dörr, fönster, balkongdörr, skjutdörr, passage, nisch; glasvägg och räcke som väggsorter | generell | types.ts:193; editor/tools/OpeningTool.ts:1-8; utils/wallGlass.ts:1-6; utils/wallKind.ts:1-11 | läst i koden |
| 2.20 | **Eget, 4:** Skiva, Egen möbel, Skiva rita formen, Hylla | generell | objectLibrary/definitions/custom.ts:17-34, 65-77, 86-100, 114-129 | läst i koden |
| 2.21 | Parametriskt: underskåpets front som rader (låda, dörrar, en eller två), tre snabbval Dörrar/Lådor/Låda över dörrar | kök | grammar/types.ts:161-166; grammar/frontRows.ts:1-8; details/FrontRowsEditor.tsx:1-6 | läst i koden |
| 2.22 | Parametriskt: dörrar och lådor sätts ur planen (under diskho och hörnskåp dörrar, annars lådor från 600) | kök | editor/objects/cabinetDefaults.ts:1-22 | läst i koden |
| 2.23 | Parametriskt: Form Kantig/Rund för bord och matta; handtagen ger kvadrat och oval | matplats, vardagsrum | details/ObjectFormRow.tsx:1-20 | läst i koden |
| 2.24 | Parametriskt: soffans sitsar, diskhons hoar, vägghängd WC, nedsänkt tvättställ, inbyggt badkar, belyst spegel som varianter av samma grammatik | kök, bad, vardagsrum | grammar/types.ts:43-63, 78-80 | läst i koden |
| 2.25 | Parametriskt: trappans steg räknas ur längden (göringsmått 270), L/U/spiral ur våningshöjden, varning utanför bekväm trappa | trappa | grammar/stairRules.ts:1-14; details/StairRow.tsx:1-7 | läst i koden |
| 2.26 | Parametriskt: spotskenans spotar (antal eller en per 400 mm) | generell | editor/objects/trackSpots.ts:1-3; details/SpotsRow.tsx:1-6 | läst i koden |
| 2.27 | Skivor: material först, längd × bredd × tjocklek, ligger/på kant/på vägg | generell | objectLibrary/boards.ts:1-8; editor/objects/boardStand.ts:1-5 | läst i koden |
| 2.28 | Egna mallar: ett urval sparas som mall och ligger sist under Objekt | generell | editor/OwnTemplates.tsx:1-8, 87 | läst i koden |
| 2.29 | Sökning i biblioteket på namn, taggar och plankod (SK, TS, KS); "runt bord" hittar Matbord | generell | objectLibrary/librarySearch.ts:1-41; definitions/furniture.ts:64 | läst i koden |
| 2.30 | Ett äldre bibliotek (20 poster, bl.a. dörrar och nattduksbord) läses fortfarande av bildobjekt och 3D | generell | objectLibraryDefinitions.ts:1-12; shapes/ImageObjectShape.tsx:14; 3d/utils/sceneObjects.ts:20 | oklart (om det syns för användaren) |

## 3. Smarta funktioner (räknar, fyller i, föreslår, kontrollerar)

| # | Funktion | Rum (eller generell) | Belägg (fil:rad) | Säkerhet |
|---|---|---|---|---|
| 3.1 | Fyll till väggen: ett skåp fyller raden ut till vägg, dörr eller annan enhet, standardbredder 800 till 150, resten blir passbit (minst 40 mm) och sägs i toasten | kök | editor/objects/fillToWall.ts:1-19, 122, 133; editor/objects/FillToWallButton.tsx:67-80 | läst i koden |
| 3.2 | Passbit som egen ritad sak finns inte: den är resten i millimeter, inte en del i plan, väggvy och Mängder | kök | editor/objects/fillToWall.ts:29; dom.md:48 (A1 bygg) | läst i koden (frånvaro) |
| 3.3 | Överskåp över raden: ett steg, lika breda som underskåpen, fläkt över hällen, toppskåp över högskåp | kök | editor/objects/fillRowAbove.ts:1-6 | läst i koden |
| 3.4 | Bänkskiva ur skåpen: en skiva över raden med häll och ho insatta; bredd och djup räknas ur skåpen och ett skrivet mått ändrar överhänget | kök | elevation/worktops.ts:1-24; elevation/worktopMeasures.ts:1-8 | läst i koden |
| 3.5 | Täcksidor föreslås på fria ändar, val där sidan syns | kök | elevation/endPanels.ts:1-24 | läst i koden |
| 3.6 | Sockel: en höjd per köksvägg, skåpen och det som står på bänken följer med | kök | elevation/plinthRow.ts:1-24 | läst i koden |
| 3.7 | Inbyggnad: ugn i högskåp och mikro i överskåp landar i skåpet | kök | editor/objects/housing.ts:1-22 | läst i koden |
| 3.8 | Bänkskivans kaplista (bitar, urtag för ho och häll c/c, blandarhål, stänkskydd) som text och blad | kök | editor/export/cutListView.ts:1-10; details/WorktopDetailsPanel.tsx:294 | läst i koden |
| 3.9 | Kökets Mängder: bänkskiva i löpmeter och bitar, stänkskydd, sockel | kök | editor/takeoff/worktopTakeoff.ts:1-24 | läst i koden |
| 3.10 | Köksgeometrins kontroller (dom B) och "Ställ upp ett kök" (dom C) finns inte; Se över ritningen har inga kökssorter | kök | editor/review/planReview.ts:77; dom.md:58-89, 111, 115 | läst i koden (frånvaro) |
| 3.11 | Våtrummets objekt som former i 3D (porslin, kommod med urtag för tvättställ) | bad | 3d/utils/wetRoomForms.ts:1-2, 88; 3d/scene/ObjectMesh.tsx:325-337 | läst i koden |
| 3.12 | Kakelband per väggsida (höjd + material), kakel och färg delas efter bandets andel av nettoytan i Artiklar | bad, kök | editor/takeoff/roomArticles.ts:7-11; editor/takeoff/roomWallFinishes.ts:1-5; details/WallDetailsPanel.tsx:399 | läst i koden |
| 3.13 | Arkitektens väggvy in på väggen: kakelband och skåp ur bladet; ett kaklat blad tolkas som våtrum | bad, kök | elevation/elevationImport.ts:1-12, 73-83 | läst i koden |
| 3.14 | Våtrumsregler (tätskikt m², golvfall, IP-zoner, golvbrunn i checklistan) finns inte i planeraren | bad, wc, tvätt | sökning i src/components/floormap gav inget; BACKLOG.md:22589 | bara i kort |
| 3.15 | Värd: tvättställ i kommoden, lampor på spegeln, armaturer i taket eller i sänkt tak följer sin värd | bad, generell | editor/objects/ceilingHost.ts:1-12; editor/objects/housing.ts:1-12 | läst i koden |
| 3.16 | Rumstyp gissas ur namn och inredning, balkongräcke föreslås (se 1.4 till 1.11) | alla, balkong | utils/roomType.ts:124-149; details/BalconyRailingOffer.tsx:1-6 | läst i koden |
| 3.17 | Golvyta och boarea (SS 21054, uppskattad), biarea och uteyta ur rumstyp, överlappande rum räknas en gång | generell | utils/planAreas.ts:1-21; utils/roomOverlaps.ts:1-9 | läst i koden |
| 3.18 | Golvlegend: befintligt/slipas/nytt/nytt som befintligt per material, golvvärme som streckad zon; golvzoner över rumsgränser | generell | utils/floorLegend.ts:1-15; utils/floorZones.ts:1-11; editor/tools/FloorZoneTool.ts:1-6 | läst i koden |
| 3.19 | Golvsockel runt rummet utom vid dörrar, skåp och valda sidor; längden ur Mängder | generell | details/SkirtingRow.tsx:1-10; elevation/skirting.ts:1-10 | läst i koden |
| 3.20 | Mängder per rum: golv per zon, väggyta per sida netto (minus dörrar, fönster, det som står mot väggen), sockel, antal per objekt; rivning räknas för sig | generell | editor/takeoff/roomTakeoff.ts:1-17; editor/RoomTakeoffAction.tsx:23 | läst i koden |
| 3.21 | Takhöjd i rummet sätts på alla väggar runt det; takets färg och yta | generell | details/CeilingDetails.tsx:1-10 | läst i koden |
| 3.22 | Väggens överkant lutande eller rundad, dras i väggvyn och i 3D (närmast snedtak som finns; inget snett innertak som yta) | vind, snedtak | types.ts:197-198; 3d/scene/WallTopGrips3D.tsx:1-10; elevation/ElevationWallTop.tsx:1-4 | läst i koden |
| 3.23 | Se över ritningen: hörn som nästan möts, dubbla väggar, väggar i bitar, olika tjocklek/höjd i linje, glapp stängda med osynlig gräns, sneda väggar, stumpar, underlag som syns, rum på varandra, skåp utan vald sockel, rum utan golv och färg (foton) | generell (sockel: kök) | editor/review/planReview.ts:1-59, 77, 265-683; editor/review/reviewActions.ts:1-5 | läst i koden |
| 3.24 | Rätta till: glapp och överlapp under 30 mm stängs, vinklar inom 5° rätas, hela millimeter, en skiva som nästan passar kapas | generell, möbler | editor/objects/tidyUp.ts:1-18 | läst i koden |
| 3.25 | Snäpp: kant mot kant längs väggen, fria objekt mot objekt och väggytor, blå avståndslinjer | generell | editor/objects/objectSnap.ts:1-13; editor/snapping/SnapEngine.ts | läst i koden |
| 3.26 | Krock: ett objekt lämnas aldrig inne i ett annat, glider till närmaste fria plats (plan och höjd) | generell | editor/objects/objectClearance.ts:1-6 | läst i koden |
| 3.27 | Skivor byggs ihop: hylla mellan två gavlar kapas till att passa, ovan- och underkant linjeras; "Hyllplan mellan"; Fördela jämnt i höjd | förvaring, egen möbel | editor/objects/boardSnap.ts:1-8; editor/objects/ShelfBetweenButton.tsx:1-4; editor/objects/stackSpacing.ts:1-7 | läst i koden |
| 3.28 | Gör till en möbel, kaplista för gruppen, möbelvyn (visa bara möbeln i 3D) | förvaring, egen möbel | editor/objects/GroupButton.tsx:1-6; editor/objects/groupCutList.ts:1-20; 3d/isolate.ts:1-6 | läst i koden |
| 3.29 | Lyft i 3D med pil, landar kant i kant | generell | 3d/scene/ObjectGrips3D.tsx:11-14 | läst i koden |
| 3.30 | Avstånd bakom, vänster, höger skrivs exakt | generell | editor/objects/objectGaps.ts:1-22 | läst i koden |
| 3.31 | Kopia runt hörnet när väggen är full | kök, generell | editor/objects/cornerCopy.ts:1-8 | läst i koden |
| 3.32 | Trappan läggs längs rummets långsida och säger till när den går genom en vägg | trappa | editor/objects/stairPlacement.ts:1-9; details/StairRow.tsx:1-7 | läst i koden |
| 3.33 | El: brytare kopplas till lampor, teckenförklaring med antal, markering för lampa utan brytare och tvärtom | generell | editor/objects/switchLinks.ts:1-22; editor/ElectricalLegend.tsx:1-7 | läst i koden |
| 3.34 | Fasning: befintligt, rivs, nytt i arkitektens ritsätt | generell | editor/phase.ts:1-18 | läst i koden |
| 3.35 | Foton fyller rummet: golv, väggar, kakel, tak, bänkskiva, fronter och lösa möbler som rader att bekräfta, ett Ångra; fasta saker placeras aldrig ur foto | alla, kök för fronter/bänk | photos/photoProposal.ts:1-13; photos/applyPhotoProposal.ts:1-5; FloorMapEditor.tsx:338 | läst i koden |
| 3.36 | Import av vektor-PDF: rum, väggar, öppningar och fast inredning (garderober, badkar, köksskåp) i ett Ångra | generell | editor/vectorImport.ts:1-18 | läst i koden |
| 3.37 | Import av bild (PDF-sida utan linjer, foto, mäklarbild); gissad skala märks tills ytan eller skalan ges | generell | editor/pictureImport.ts:1-8; editor/measuresGuessed.ts:1-6 | läst i koden |
| 3.38 | Mapp med blad: en lista över vad varje blad tillför, ett knapptryck | generell | editor/FolderImportDialog.tsx:1-11 | läst i koden |
| 3.39 | El-symboler ur blad blir uttag, brytare och lampor med kopplingar | generell | editor/electricalImport.ts:1-7 | läst i koden |
| 3.40 | Importens självkontroll och frågor: dubbelväggar slås ihop, för stora rum, rum som läcker, inredning utanför rum, okänd vägg/rum/inredning som flerval | generell | editor/importSelfCheck.ts:1-12; editor/importQuestions.ts:1-11 | läst i koden |
| 3.41 | Krockfrågan om väggens längd mellan två ritningar (skalfel först, sedan vem som vinner) | generell | editor/lengthConflict.ts:1-15 | läst i koden |
| 3.42 | Kalibrera underlag, skala om hela planen i ett Ångra | generell | editor/tools/CalibrateTool.ts:1-12; editor/core/planRescale.ts:1-12 | läst i koden |
| 3.43 | Dörrbreda glapp efter en ritad väggkedja blir rumsgräns; Stäng glappet; Dela rum | generell | editor/doorwayClose.ts:1-5; editor/roomGapFix.ts:1-6; editor/tools/RoomSplitTool.ts:1-11 | läst i koden |
| 3.44 | Byt mot: en importerad öppning blir ett biblioteksobjekt på samma plats | generell, bad (spegel) | editor/objects/swapForObject.ts:1-6 | läst i koden |
| 3.45 | Markera likadana i rummet eller hela planen | generell | editor/core/selectSimilar.ts:1-11 | läst i koden |
| 3.46 | Per punkt för el och VVS: uttag, brytare, spotar, tappställen, WC, brunnar räknas ur ritningen till timmar | kök, bad, generell | src/lib/pointEstimate.ts:1-20; src/lib/materialRecipes.ts:167-171 | läst i koden |

## 4. Administrativa funktioner

| # | Funktion | Rum (eller generell) | Belägg (fil:rad) | Säkerhet |
|---|---|---|---|---|
| 4.1 | Autospara: kort fördröjning, borttagningar direkt, töms när sidan stängs; av i läsläge och demo | generell | editor/sync/useAutosave.ts:1-11; editor/EditorCanvas.tsx:528 | läst i koden |
| 4.2 | Versioner med revisionsbokstav (A, B, C) och namn ("Till snickaren") | generell | editor/versions/planVersions.ts:1-16; editor/versions/VersionsPanel.tsx:1-4 | läst i koden |
| 4.3 | Revisionsmoln och skillnad mellan versioner (ny, flyttad, ändrad, borta) | generell | editor/versions/revisionClouds.ts:1-5; editor/versions/planDiff.ts:1-15 | läst i koden |
| 4.4 | Revisionsrader i ritningens namnruta | generell | editor/export/sheetRevisions.ts:1-10 | läst i koden |
| 4.5 | Blad (Allt, Planritning, Golv, El & tak) som förval över lagren | generell | editor/sheets.ts:1-13, 56-81; editor/ViewMenu.tsx:1-8 | läst i koden |
| 4.6 | Exportera som ritning: PDF i skala med namnruta, ritad linje för linje | generell | editor/export/sheetPdf.ts:1-8; editor/export/DrawingSheetDialog.tsx:1-8 | läst i koden |
| 4.7 | Rumsblad (PDF): alla väggvyer i rad, rummets plan med mått och takplan | ett rum, typiskt bad och kök | editor/export/sheetSpec.ts:1-10; editor/RoomSheetAction.tsx:23 | läst i koden |
| 4.8 | Bänkskivans kaplista som blad; gruppens kaplista att kopiera | kök, egen möbel | editor/export/sheetSpec.ts:7; details/GroupCutListRow.tsx:102 | läst i koden |
| 4.9 | Mängder för hela planen, kopieras som tabbseparerade rader till offert eller kalkylark | generell | editor/PlanTakeoffDialog.tsx:1-6, 116; editor/takeoff/planTakeoff.ts:1-11 | läst i koden |
| 4.10 | Artiklar med firmans à-priser; ett pris som skrivs sparas i prislistan; hemägaren ser mängder utan priser | generell | details/RoomArticles.tsx:1-12, 60-62; details/PlanPriceSum.tsx:1-4 | läst i koden |
| 4.11 | Offert: "Antal ur ritningen" hämtar rummets mängder som offertrader med firmans pris (aldrig påhittat 0 kr) | generell | src/lib/drawnQuantities.ts:1-8; src/components/quotes/ImportRoomDialog.tsx:7 | läst i koden |
| 4.12 | Faktura direkt ur ritningen | generell | ingen koppling hittad från floormap till faktura | oklart |
| 4.13 | Inköp: objektets produktlänk och inköpsrad i Budget (beställd, betald) | generell | details/PurchaseRows.tsx:1-7 | läst i koden |
| 4.14 | Arbeten i rummet med avtalat pris, läses ur projektets arbeten | generell | details/RoomJobsRow.tsx:1-5 | läst i koden |
| 4.15 | Ritningen och rumsposten är samma post: yta, omkrets, takhöjd, öppningsyta, typ, mängder och ytskikt skrivs till `rooms`; arbetsrelevanta objekt blir rummets poster; installerat följer posten | generell | editor/sync/roomTableSync.ts:1-10; editor/sync/roomItemSync.ts:1-11; editor/sync/objectRoomMirror.ts:1-9; utils/installStatus.ts:3-10 | läst i koden |
| 4.16 | Instruktioner på en detalj ("Förbered el i skåpet"), ritade i marginalen som arkitektens notiser | generell | details/InstructionRow.tsx:1-5; editor/instructions/callouts.ts:1-9 | läst i koden |
| 4.17 | Det som väntar på dig från fältet syns på planen och släpps när saken är avgjord | generell | editor/instructions/waiting.ts:1-5; details/planFieldInbox.ts:1-5 | läst i koden |
| 4.18 | Arbetets samtal (tråd per arbete) bredvid planen, samma på telefon | generell | details/TaskConversationPanel.tsx:1-6 | läst i koden |
| 4.19 | Skicka till hantverkare från ritningen; skapar "Arbeten enligt ritningen" om inga arbeten finns | generell | editor/SendToWorkerButton.tsx:1-4 | läst i koden |
| 4.20 | Hantverkarens länk visar planerarens egen ritning, läsbar, utan inloggning, inramad på hans rum | generell | src/components/worker/WorkerPlanCanvas.tsx:1-6; src/pages/WorkerView.tsx:65 | läst i koden |
| 4.21 | Roller: planeraren har åtkomst none/view/edit per medlem; förval: entreprenör view, projektledare edit, kund view, medarbetare view, arbetare none | generell | src/components/project/team/FeatureAccessEditor.tsx:17; src/components/project/TeamManagement.tsx:142-210; src/components/project/team/invite-wizard/personaToAccess.ts:30-80 | läst i koden |
| 4.22 | Läsläge: en delad medlem med view och alla på telefon ser planen utan att kunna rita | generell | FloorMapEditor.tsx:62-63 | läst i koden |
| 4.23 | Telefon: en rad som säger vad ritningen kan där, och fotoflödet rum för rum som enda inmatning | generell | FloorMapEditor.tsx:336-338; editor/PhoneViewNotice.tsx:15 | läst i koden |
| 4.24 | Gäst i demot kan rita (registreras per besök) | generell | FloorMapEditor.tsx:143 | läst i koden (vad som sparas: bara i kort guest-can-draw) |
| 4.25 | Biblioteket ordnas efter roll (hemägare möbler först, proffs el först) | generell | objectLibrary/ObjectLibraryPanel.tsx:90-101 | läst i koden |

## 5. Kända luckor som redan står som kort (BACKLOG.md)

Sökt i id, titel och taggar efter bad, garderob, altan, trapp, snedtak och tvätt, och i texten på öppna kort efter samma ord. Radnumret är kortets `id:`-rad.

| # | Funktion | Rum (eller generell) | Belägg (fil:rad) | Säkerhet |
|---|---|---|---|---|
| 5.1 | room-type-field-and-rules: Rumstyp, ett fält, en regelfunktion, välgrundade förval. **todo P2**; fas 1 byggd, fas 2 våtrum och "Fyll i vanliga val" samt fas 3 kök kvar | bad, wc, tvätt, kök, balkong | BACKLOG.md:22589 | bara i kort (fas 1 belagd i 1.1 till 1.11) |
| 5.2 | elevation-mirror-thick-outside-2026-11-27: Väggvyns spegel blir 45 cm tjock och hamnar utanför badrummet. **todo P2** | bad | BACKLOG.md:1186 | bara i kort |
| 5.3 | user-research-planner-pros-five-calls: Fem samtal med köks- och badrumsfirmor. **todo P4** | kök, bad | BACKLOG.md:19472 | bara i kort |
| 5.4 | bathroom-wet-room-objects: Våtrummets objekt. **done P1** | bad | BACKLOG.md:20551 | läst i koden (2.3) |
| 5.5 | object-host-ceiling-and-bath: taket som värd, tvättställ i kommoden. **done P2** | bad | BACKLOG.md:22842 | läst i koden (3.15) |
| 5.6 | import-elevation-to-wall-view: Jossis väggvyer, kakelhöjd, skåp. **done P1** | bad, kök | BACKLOG.md:21999 | läst i koden (3.13) |
| 5.7 | vector-import-misses-white-wardrobes: golvet under vitfyllda garderober räknas inte (rummen 7 % för små). **todo P3** | garderob, sovrum | BACKLOG.md:17593 | bara i kort |
| 5.8 | vector-import-walls-behind-fixtures: 7 av 26 importerade inredningar får ingen vägg. **todo P3** | garderob, kök | BACKLOG.md:17500 | bara i kort |
| 5.9 | picture-import-broker-plan-corridor-kitchen-2026-10-25: garderoben blir "Rum 3". **done P1** | garderob | BACKLOG.md:3887 | bara i kort |
| 5.10 | balcony-railing-and-rounded-corners: räcke som väggsort, rundade hörn. **done P1** | balkong | BACKLOG.md:22267 | läst i koden (1.11, 2.14) |
| 5.11 | elplan-import-rooms-merged-2026-10-19: korridor + sovrum blir ett rum och kallas balkong. **done P1** | balkong | BACKLOG.md:24263 | bara i kort |
| 5.12 | library-stairs-and-recurring-objects-2026-10-19: Trappor i biblioteket. **todo P3**; kvar: trappor i bildvägen, L/U ur importen, öppningen i bjälklaget på planet ovan | trappa | BACKLOG.md:5653, Läge 5758 | läst i koden (2.15) + bara i kort (resten) |
| 5.13 | stairs-as-a-tool-killinge-2026-10-30: steg ur längden, snittlinjen, halvplan. **done P1** | trappa | BACKLOG.md:3599 | läst i koden (2.25) |
| 5.14 | picture-import-killinge-entreplan-gaps-2026-10-30: WC-rummet, köksbänken, spisen, diskhon, trappan i bildimporten. **todo P3** | wc, kök, trappa | BACKLOG.md:3635 | bara i kort |
| 5.15 | wall-top-profile-2026-12-02: Väggens överkant lutande eller rundat hörn. **todo P2**; greppen i 3D finns i koden, kortet väntar på Carls dom om halvvägg i 3D | snedtak, vind | BACKLOG.md:622 | läst i koden (3.22) + bara i kort |
| 5.16 | Snedtak som eget innertak (lutande tak som yta, knävägg, vindsrum): inget kort och ingen kod | snedtak | sökning på snedtak/takfall/knävägg i BACKLOG.md och src gav bara wall-top-profile | läst i koden (frånvaro) |
| 5.17 | Tvättstuga: inget eget kort; nämns i room-type-field-and-rules (laundry som våtrum) och ux-rond-small-findings-2026-12-04 **todo P3** | tvätt | BACKLOG.md:22589, 177 | bara i kort |
| 5.18 | Altan/uteplats som egen yta: inget eget kort; behandlas som balcony i room-type-field-and-rules | ute | BACKLOG.md:22589 | bara i kort |
| 5.19 | photos-fill-the-room-2026-11-26: Foton fyller rummet. **todo P2** (steg 1 och telefonflödet byggda) | alla | BACKLOG.md:20398 | läst i koden (3.35) |
| 5.20 | checklist-engine-quality: Härda checklistemotorn. **todo P3**; eval-help-bot-rag-grounding (Säker Vatten/GVK/BBV) **todo P4** | bad, våtrum | BACKLOG.md:8450, 9184 | bara i kort |
| 5.21 | Köket enligt domen 3 dec: K1 till K9 (måttkedjor i PDF, passbit, kökskontroller, VVS-punkter och installationsblad, hörnskåp och blandare, kökets lista, Ställ upp ett kök) | kök | docs/kok-paritet-2026-12-03/dom.md:102-116 | bara i kort (frånvaro belagd i 2.2, 3.2, 3.10) |
