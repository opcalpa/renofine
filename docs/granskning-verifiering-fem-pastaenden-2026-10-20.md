# Verifiering av fem påståenden ur granskningen (2026-10-20)

Svar på `chatgpt-masterprompt-verifiering-2026-10.md`. Kört mot commit `c1a07647` i en fryst worktree på :5012, headless Chromium (mjukvaru-WebGL för 3D), Playwright-skript i `docs/granskning-2026-10-20-tester/`. Persistens kördes inloggad som testkontot `carl.palmquist+s2hemagare@gmail.com` i projektet "AUDIT 2026-10-20 persistens" (`e332d224`); allt annat i det publika demot som gäst (demot sparar aldrig). Databasen lästes med SELECT via Management API. Appen ändrades inte.

Skala: `pixelsPerMm` = 0,1, så 1 px vid zoom 1 = 10 mm; alla rutor ritades 400×300 px = 4000×3000 mm med 150 mm väggar.

---

## Påstående 1: Väggarna bildar en riktig topologi, och rummet härleds ur den

**Vad som påstås.** En sluten väggkedja ger automatiskt ett rum, mätt till väggarnas insidor; ändringar i väggarna slår igenom i rummet; beroenden (dörrar) hanteras; allt går att ångra.

**Kört (01-topology, 01b-undo-ui).**
- Fyra musklick + stängning på startpunkten → 4 väggar (t=150, h=2400) och 1 rum "Rum 1".
- Rummets polygon: (207,5; 127,5)…(592,5; 412,5) = insidorna. Area 10,97 m². Handräkning (4000−150)×(3000−150)/10⁶ = 10,9725. ✅
- `shape.move` på högerväggen +500 mm → topp- och bottenvägg sträcks till x=650, area 12,40 (= 4350×2850/10⁶ = 12,3975). ✅
- `opening.add` dörr 900 på toppväggen → `parentWallId` satt. Markera väggen med klick, Delete → väggen och dörren borta, rummet kvar flaggat `boundToWalls:false` (aldrig raderat, enligt design). Cmd+Z → exakt samma id-mängd tillbaka, rummet `autoDetected:true, boundToWalls:true`, dörren med sin förälder. Cmd+Shift+Z → borta igen. ✅
- `wall.setLength` 5000 anchor start → väggen blir 700 px lång men den anslutna väggen följer inte (T-korsning uppstår, rummet oförändrat). Cmd+Z återställer koordinaterna (600). Kommandot har inga anropare i UI (`commands.ts:845-866`); UI-vägen `wall.typeLength` går via `stretchMove`.

**Verifierat fungerande:** automatisk rumsdetektion, nettoarea vid insidor, sträckning av grannväggar, dörr som beroende, atomär ångra/gör om med bevarade id:n.

**Verifierad defekt:** ingen i detta flöde. Observation: medan namnkortets fält (`#room-name`) har fokus efter att rummet slutits gör Cmd+Z ingenting (fältet sväljer tangenten); kortet dyker upp utan att användaren bett om fokus där.

**Kunde inte testas:** självskärande rum, nollväggar, öppning bredare än väggen (ingen guard finns i koden, `SelectTool.ts:333-357`, `openingGeometry.ts:125`).

**Antaganden kvar:** att v1 (mobil) ger samma rum; v1 kör inte försoningen (`store.ts:465-485`).

---

## Påstående 2: Det som ritas sparas och kommer tillbaka likadant

**Kört (05-persistence).** Inloggad, tomt projekt (0 figurer). Ritade rum, döpte det till "Kök" i namnkortet, dörr t=0,3 b=900, toppvägg tjocklek 200, placerade dubbeluttag (med `roomId`) och en soffa, dolde soffan med Cmd+Shift+H, väntade 4,5 s, laddade om.

**Verifierat fungerande (8 figurer):** samma id:n; väggkoordinater identiska; tjocklek 200/150 bevarad; rummet "Kök" area 10,97 med `roomId` → `rooms`-rad; dörren `parentWallId`, `positionOnWall` 0,3, `widthMM` 900; uttaget `placementX/Y` 400/290 och `roomId`; soffan 450/360. Databasen: `floor_map_shapes` 8 rader med rätt `shape_type`, `thicknessMM` 200/150, `area` 10,97, `room_id` på rum och uttag; `floor_map_plans` fick "Planritning 1" automatiskt; `rooms`-raden: name Kök, room_type kitchen, `dimensions.area_sqm` 10,97, `perimeter_mm` 13 400, `takeoff{floor 10.97, wall_net 30.27, skirting 12.5, cornice 13.4}`.

**Verifierad defekt (DATA-01):** `hidden:true` på soffan före omladdning → `undefined` efter; `shape_data ? 'hidden'` = false i databasen. Fältet står inte i `shapeToRow` (`utils/shapeRow.ts`). Enligt koden tappas på samma sätt `groupId`, `fontSize/textStyle`, `opacity`, `dimensions3D` (ej provkörda).

**Kunde inte testas:** avbrutet spar, laddfel + full skrivning (DATA-03), två flikar samtidigt, ångra efter "radera rum + ritning" (DATA-04), offline-synk. Alla fyra är härledda ur `utils/plans.ts` och destruktiva att provköra.

**Antaganden kvar:** att "Sparat" visas någonstans; v2 har ingen sparindikator alls (`FloorMapEditor.tsx:535-539` bara vid Cmd+S).

---

## Påstående 3: Väggvy och 3D är projektioner av samma modell

**Kört (02-crossview, 04-3d).**
- Dörr t=0,25 b=900 och fönster t=0,7 b=1200 på toppväggen. Markera vägg → "Väggvy" (`show-wall-view`). Väggvyn visar bredd **3 850 mm** (4000 − 150 = insidan), höjd 2 400, måttkedja 475 | 900 | 750 | 1 200 | 525 = 3 850. Handräkning: dörrcentrum 1000, start 550 från centrumlinjens ände, minus 75 (halv tjocklek) = 475. ✅ Fönster: 2800−600−75 = 2125 = 475+900+750. ✅ Dörrhöjd 2 100, fönster 1 200 med bröstning.
- Tillbaka, `opening.setWidth` 1500, Väggvy igen → dörren 1 500 bred, kedja 1 500 | 450 | 1 200 | 525 (det inledande 175 mm-segmentet ritas inte i kedjan, summan blir 3 675; geometrin är rätt, etiketten gallras). ✅ med anmärkning.
- 3D (demot, 22 figurer): scenen räknar `{walls:12, rooms:5, openings:5}` = planens figurer; skärmbilden visar extruderade väggar med tjocklek, urskurna dörrar, golv i planens färger. Markering i 3D kunde inte läsas (debug-handtaget avmonteras i 3D-vyn), men koden visar `setSelectedShapeId` → samma store (`useSceneSync.ts:132-146`).

**Verifierat fungerande:** väggvyns bredd, höjd, öppningsplacering och breddändring kommer ur samma figurer; 3D byggs ur store med samma räkning.

**Verifierad defekt:** ingen i det körda flödet. Kodbekräftade men ej provkörda: öppningar tappas i väggvyn för väggar ≥300 mm (`RoomElevationView.tsx:571,610`), balkongdörr/passage ritas inte (`openingSync.ts:47-52`), klick-placering ur biblioteket i väggvyn blandar mm och px (`:1870-1880`).

**Kunde inte testas:** 3D i riktig GPU (mjukvaru-GL), gå-runt-kollision (koden säger ingen, `WalkControls.tsx:6-7`), tak per rum.

**Antaganden kvar:** att väggvyn uppdaterar rumspolygonen vid tjockleksändring inne i vyn (koden tar en ögonblicksbild, `FloorMapEditor.tsx:92-99`).

---

## Påstående 4: Mängder ur ritningen är geometriskt riktiga och följer ändringar

**Kört (03-takeoff).** Dubbelklick på rummet → "Golvdetaljer"-panelen, rad "Mängder".
- Före: "30,3 m² vägg · 12,5 m list". Handräkning: omkrets 2×(3850+2850) = 13 400 mm × 2 400 = 32,16 m² brutto − dörr 0,9×2,1 = 1,89 → 30,27. List 13,4 − 0,9 = 12,5. ✅
- Flytta högerväggen +500 mm (utan att öppna panelen om): "12,4 m²", "32,7 m² vägg · 13,5 m list". Handräkning: 14 400 × 2,4 = 34,56 − 1,89 = 32,67; 14,4 − 0,9 = 13,5. ✅ Panelen uppdaterades live.
- Samma siffror landade i `rooms.dimensions.takeoff` i databasen (påstående 2).

**Verifierat fungerande:** golv, vägg netto, list ur `roomTakeoff.ts`, live och persisterat.

**Verifierad defekt:** ingen live. Kodbekräftad: SmartEstimate på uppgifter räknar väggarea som omkrets × takhöjd utan avdrag för skåp och öppna sidor (`materialRecipes.ts:140-168`), takeoff räknar per väggsida netto; samma rum ger två olika m² i två vyer.

**Kunde inte testas:** avdrag bakom skåp (inga skåp placerades), kakelantal (finns inte), spill/förpackning (finns inte).

---

## Påstående 5: Objekt på ritningen är kopplade till renoveringsinformationen (tvillingen)

**Kört (05-persistence, 06-twin-link).**
- Dubbeluttag placerat via kommandot `object.place` med `roomId` → ingen `room_items`-rad (kommandot går förbi länkningen; det är inte produktvägen).
- Enkeluttag släppt via den riktiga släpp-vägen (`application/x-renofine-object` på canvasen inne i Kök) → figur med `roomId` **och** `room_items`-rad: category electrical, subtype single_outlet, title Enkeluttag, install_status planned, `room_id` = Kök, `floor_map_shape_id` = figuren, representation_kind point. Ingen uppgift skapades (inget el-arbete fanns att koppla till). ✅
- `shape.move` av dubbeluttaget 800 px (8 m) rakt ut ur rummet → `roomId` **oförändrat** (fortfarande Kök). ❌

**Verifierat fungerande:** spegeln ritning → rumslista vid placering; rummets geometri → `rooms`-raden.

**Verifierade defekter:** (TWIN-01) rumslänken följer inte flytt, sett live. (LIB-01) `templates`-tabellen finns inte i databasen (`to_regclass('public.templates')` = null) trots att "Spara som mall" anropar den.

**Kunde inte testas:** installerad-status i två tabeller (kräver arbetarlänk), rumradering som kaskaderar objekt (destruktiv), kommentar som dör med figuren, uppgift → ritning (finns ingen knapp att klicka).

**Antaganden kvar:** att v2-panelen visar den länkade posten; koden säger att `ObjectRoomItemSection` bara monteras i v1 (`PropertyPanel.tsx:908`).

---

## Säkerhetskontroll utanför de fem (för att den är P0)

- `pg_policies`: `profiles` SELECT, roles `{authenticated}`, qual `true`; RLS påslaget; kolumnerna email, phone, personnummer, bank_account_number, bankgiro, org_number har SELECT-grant för `anon` och `authenticated`. Auth-config: `external_anonymous_users_enabled: true`. Ifyllt i dag: 29 e-post, 4 telefon, 0 personnummer/bank. **Bekräftat av policy och config**, inte provkört med en anonym inloggning (det hade skapat en auth-användare).
- `translate-comments` utan Authorization-header, ett ord: HTTP 200 `{"translations":[{"id":"audit","translatedContent":"hi"}]}`. **Bekräftat live.**

---

## Det enda viktigaste att lösa före fler funktioner

**Figurernas lagringskontrakt: ett schema, en version, en fältlista, i millimeter, för en ritmotor.**

Varför det går före alternativen:

- Före *säkerheten*? Nej i tid: SEC-01/02 täpps först, det är dagar. Men de är inte grundläggande för att bygga vidare; de är en skuld bredvid produkten. Kontraktet är det som varje ny feature står på.
- Före *tvillingens relationer* (roomId som följer flytt, produkt-entitet)? De bygger på fält som måste överleva spar och ladda. I dag försvann `hidden` tyst; rotation och `sides` har försvunnit tidigare (kommentarerna i `shapeRow.ts:48,72`). Att lägga `productId` eller `scaleSource` på figurerna innan kontraktet finns är att lägga dem i samma hål.
- Före *v1:s avveckling*? Den är del av samma sak: mm-migrationen är uttryckligen blockerad av v1 (`units.ts:5-9`), och v1 skriver samma rader med en annan modell. Kontraktet definierar vad en rad är; då kan v1 bara tas bort, inte "hållas kompatibel".
- Före *geometrin*? Grafen, försoningen, snäppet och takeoff klarade varje mätning i den här granskningen. Där finns inget att gräva i först.
- Före *UI-polish*? Polish på en editor som tappar fält bygger förtroende som sedan bryts.

Konkret: ett zod-schema per figurtyp i `editor/core/schema.ts` som är enda källan för `FloorMapShape`-typen, `shapeToRow`, laddaren och `migrateShapes`; `schema_version` i `floor_map_shapes`; ett enhetstest som för varje fält i schemat kör `load(save(shape)) deepEqual shape`; sedan mm som enhet och v1 bort. Det är den minsta ändringen som gör alla framtida fält, relationer och AI-kommandon säkra på en gång.
