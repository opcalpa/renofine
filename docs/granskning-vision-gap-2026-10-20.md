# Renofine: granskning mot produktvisionen (2026-10-20)

Svar på `chatgpt-masterprompt-vision-audit-2026-10.md`. Granskad commit: `c1a07647` (main, 20 okt 2026, middag), i en fryst git-worktree med egen dev-server på :5012 så att Carls parallella bygge inte påverkade mätningarna. Ingen kod ändrades. Databasen lästes med SELECT; det enda som skrevs är testprojektet "AUDIT 2026-10-20 persistens" på testkontot `carl.palmquist+s2hemagare@gmail.com` (projekt `e332d224`), som får raderas.

Metod: åtta läs-bara kartläggare (en per domän) läste koden med `path:line`-bevis; jag (omdömesmodellen) körde de levande testerna, kontrollerade databasen och satte betygen. Kartläggarnas rapporter är sammanvägda här; testskripten ligger i `docs/granskning-2026-10-20-tester/` och går att köra om mot vilken port som helst.

Ordval: **BEKRÄFTAD** = sedd live eller entydig i koden. **HÄRLEDD** = följer av koden men inte sedd i drift. **EJ VERIFIERAD** = varken sedd eller läst tillräckligt.

---

## 1. Sammanfattning (Deliverable 1)

**Vad Renofine är i dag.** En React/Vite/Supabase-app med en riktig 2D-planritare (v2, `src/components/floormap/editor/`), en väggvy och en 3D-vy som läser samma figurer, ett objektbibliotek med parametrisk ritgrammatik, och ett brett projekt-lager (uppgifter, budget, offert/faktura, fält-rapportering, kundvy). Planritaren är kärnan och den är bättre än vad en genomsnittlig "ritverktyg i webben" är: väggarna bildar en härledd plan graf (`wallGraph.ts`), rum detekteras automatiskt ur slutna väggslingor, mäts vid väggarnas insidor, och varje väggändring kör en försoning av rum, öppningar och väggbundna objekt i samma ångra-steg.

**Starkast (verifierat live):**
- Topologin: fyra väggar ritade med musen ger ett rum med nettoarea 10,97 m² = (4000−150)×(3000−150); flyttas en vägg följer grannväggarna och arean blir 12,40 m². Dörren hör till väggen, försvinner med den och kommer tillbaka med Cmd+Z, med samma id:n.
- Korsvy: väggvyn visar väggens insida (3 850 mm), dörr och fönster på rätt plats ur `positionOnWall`; en breddning 900→1 500 mm i planen syns i väggvyn. 3D-scenen byggs ur samma store (12 väggar, 5 rum, 5 öppningar = planen).
- Mängder ur ritningen: "Vägg netto 30,3 m² · list 12,5 m" stämmer med handräkning (brutto 32,16 − dörr 1,89; 13,4 m − 0,9), och uppdateras när väggen flyttas (32,7 / 13,5).
- Persistens: 8 figurer överlever omladdning med samma id, koordinater, tjocklek, area, rumslänk, dörrposition och objektplacering; `rooms`-raden får area 10,97, omkrets 13 400 och takeoff; ett uttag släppt i rummet får sin `room_items`-rad (electrical/single_outlet, länkad till rum och figur).
- Testkultur: 457 enhetstester inkl. fuzz (25 frön × 60 slumpsteg, ångra→gör om är identitet) grindar varje deploy; ~108 e2e-specar.

**Viktigaste svagheterna:**
1. **Säkerhet (P0, bekräftat):** `profiles` har `SELECT TO authenticated USING (true)` och anonyma inloggningar är på i prod, så varje besökare som blir anonym användare kan läsa alla profilers e-post, telefon, org-/personnummer och bankkonto (kolumnerna finns; i dag 29 e-post, 4 telefon, 0 personnummer/bank ifyllda). `translate-comments` svarade 200 utan någon auth alls (bekräftat live med ett ord). `help-bot` saknar gräns och tar klientens `system`-meddelanden. `proxy-image` hämtar valfri URL och skriver med service role till valfritt projekts mapp.
2. **Tyst dataförlust i sparvägen (P0, bekräftat):** `hidden`-flaggan försvinner vid omladdning (sett live, saknas i `shape_data`); enligt koden gäller samma för `groupId`, textstil, opacitet, `dimensions3D`. Orsak: fältlistan i `shapeToRow` och laddaren underhålls för hand. Samma fel har hänt förr (rotation, `sides`).
3. **Tvillingen är halv:** ett objekt som flyttas ut ur sitt rum behåller `roomId` (sett live: uttaget 8 m utanför rummet är fortfarande "i Kök"). Installerad-status finns på två ställen utan synk (`metadata.installStatus` i v2-panelen, `room_items.install_status` för arbetare). Det finns ingen produkt-entitet; "produkt" är fritext på fem ställen. Att radera ett rum med "ritningen + rummet" kaskadraderar alla figurer med det `room_id` (mekanism bekräftad i migrationen, inte provkörd).
4. **Två ritmotorer mot samma rader:** v2 på desktop (väggar först, rum härleds), v1 på mobil (`UnifiedKonvaCanvas.tsx`, 4 422 rader; rum först, väggar genereras). Olika ångra, olika spar-väg, olika kortkommandon, olika urklipps-semantik. Koordinater lagras i "world units" (px vid zoom 1, 1 enhet = 10 mm), inte mm som CLAUDE.md och `types.ts` påstår; mm-migrationen är uttryckligen blockerad tills v1 tas bort (`units.ts:5-9`).
5. **Typkontrollen grindar inte:** `tsc` ger 306 fel (118 i floormap), eslint 75 fel (23 hooks-ordning), bygget släpper igenom allt utom "fatala" koder.

**Redo för riktiga användare?** Planritaren: ja för en hemägare/firma som ritar, mäter och mängdar på desktop, om P0-säkerheten täpps först. Tvillingen (objekt ↔ uppgift ↔ produkt ↔ kostnad): nej, den är en spegel i ena riktningen. Mobil: nej, det är en annan och svagare produkt.

**Största gapet mot visionen:** inte ritandet, utan **sambanden**. Visionen är "en modell, flera vyer, delad sanning". Vyerna delar modellen, men renoverings-informationen (produkt, kostnad, uppgift, status) hänger på fritextfält och en envägs-spegel, så kedjan Rum → Vägg → Yta → Produkt → Kostnad → Uppgift kan inte byggas utan schemaändring.

**Fem beslut som väntar:**
1. Stäng P0-säkerheten nu (profiles-policy, öppna modell-proxys, proxy-image), före allt annat.
2. Ge figurerna ett schema och en version, och låt en enda fältlista styra både spar och ladda (bort med tyst fältförlust).
3. Bestäm v1:s öde: ersätt mobilen med v2 (touch-modell saknas) och gör mm-migrationen. Två motorer till är dubbel kostnad för varje feature.
4. Inför produkt- och plats-relationer som riktiga rader (objektinstans med produktreferens; `roomId` som härleds ur geometrin, inte stämplas vid placering).
5. Låt typecheck grinda bygget, stegvis per katalog, börja med `editor/`.

---

## 2. Arkitekturkarta (Deliverable 2)

**Stack.** React 18 + TypeScript (`strict:false`, `noImplicitAny:false`), Vite, Tailwind/shadcn, react-router 6, Zustand, React Query, Konva (2D), three/@react-three/fiber/drei (3D, lazy), Supabase (Postgres, Auth, Storage, 40 Deno edge-funktioner, 352 migrationer), Sentry, PostHog, i18next.

**Väg till planritaren.** `/projects/:projectId?tab=spaceplanner&subtab=floorplan` → `pages/ProjectDetail.tsx` → `components/project/SpacePlannerTab.tsx` → `floormap/FloorMapEditor.tsx`, som växlar `viewMode` mellan plan, väggvy (`RoomElevationView.tsx`, 4 148 rader) och 3D (`3d/ThreeDFloorPlan.tsx`). `editor/flag.ts` väljer v2 på ≥768 px, annars v1.

**v2-motorn** (`floormap/editor/`):
- `core/commands.ts` (kommandoregister: `wall.draw`, `shape.move`, `opening.add`, `object.place`, `junction.move`, `wall.setThickness` …), `core/executor.ts` (patch-baserad historik, 100 steg, `transaction`/gesture), `core/selectionOps.ts`, `core/clipboard.ts`.
- `geometry/` (26 moduler): `wallGraph.ts` (junction-sammanslagning 5 mm, T via `nodesAlong`, X via `crossingPoints`, half-edge-ansiktsvandring, inset per vägg), `roomReconciler.ts` (ansikte ↔ rum, dela/slå ihop, aldrig radera), `wallStretch.ts`, `openingRebase.ts`, `objectSync.ts`, `wallThickness.ts`, `roomGaps.ts`.
- `tools/` (ToolController + 14 verktyg), `snapping/SnapEngine.ts`, `render/` (Konva-lager), `sync/` (`useAutosave.ts` 2,5 s debounce, `keepaliveFlush.ts`, `roomTableSync.ts`, `roomItemSync.ts`), `takeoff/roomTakeoff.ts`, `objects/` (placering, host, snap), `migration/migrateShapes.ts`.

**Domänmodell.** `floormap/types.ts`: `FloorMapShape` är ett brett gränssnitt för alla typer (wall, room, opening, freehand-objekt, text, image …). Vägg: `coordinates{x1,y1,x2,y2}` (centrumlinje), `thicknessMM`, `heightMM`, `sides.front/back` (färg, paint, nedre band), `metadata.wallKind`. Rum: `coordinates.points` (insidor), `area`, `roomId` (FK till `rooms`), golv-/zonfält. Öppning: `parentWallId`, `positionOnWall` 0–1, `metadata.widthMM/heightMM/sillHeightMM`. Objekt: `type:'freehand'` med dummy-koordinater, position i `metadata.placementX/Y` + `rotation`, `wallRelative`, `metadata.unifiedObjectId` → kodkatalog (`objectLibrary/definitions/*`, 68 poster). Ingen våning/nivå, inget origo, ingen version.

**Persistens.** `floor_map_plans` (project_id, name, is_default, view_settings) och `floor_map_shapes` (id, project_id, plan_id, shape_type, `shape_data` JSONB, `room_id` FK→rooms ON DELETE CASCADE, `task_id` oanvänd). Mappning för hand i `utils/shapeRow.ts` (spar) och `utils/plans.ts:251-305` (ladda). Diff-spar mot en baseline (`planBaseline.ts`), annars full skrivning + radering av okända rader. Rummens area/omkrets/takeoff speglas till `rooms.dimensions` (`roomTableSync.ts`). Supabase-klienten är otypad (`lib/supabaseClient.js`), den genererade `types.ts` används av 4 filer.

**ER-lista (kortversion):** projects → properties/profiles · floor_map_plans · floor_map_shapes(room_id→rooms CASCADE, task_id→tasks oanvänd) · rooms(dimensions JSONB, *_spec JSONB) · room_items(room_id CASCADE, task_id SET NULL, floor_map_shape_id SET NULL, purchase_order_item_id utan FK, detail JSONB{product_link,quantity,finish}) · tasks(room_id SET NULL, room_ids TEXT[] utan FK, parent_task_id, budget, estimate_meta) · task_costs · task_dependencies · materials(task_id, room_id, purchase_order_id, price_total kopierat) · purchase_orders · price_items · quotes/quote_items(room_id) · invoices · comments(drawing_object_id→floor_map_shapes CASCADE) · photos/notes(polymorf, utan FK) · field_reports · time_entries · project_shares. **Saknas:** vägg-, yta-, öppnings- och produkt-entitet; uppgift→figur-länk i bruk.

**AI-ingångar.** ~21 modell-anropande edge-funktioner; nycklar bara i `Deno.env`. `agent-route` (gpt-4o-mini) → typad `ProposalAction`-union → `ConfirmDiff` → `applyProposals` under RLS, med `renaida_undo_stack` 48 h. Bildimport: `read-plan-names` (claude-sonnet-5-5) ger namn och boxar, geometrin byggs deterministiskt (`rasterPlan/`). Ingen AI anropar planritarens kommandoregister.

**Tester.** `scripts/unit-test.mjs` (esbuild + node:test): 93 filer, 457 tester, 11,8 s, kör i `npm run build`. e2e: 108 specar mot :5002, ~87 kör mot det publika demot som gäst, 4 loggar in; `test:golden` = 6 specar; ingen CI för e2e (medvetet). `evals/` med SCOREBOARD för AI.

**Flaskhalsar.** Dubbla motorer · 4 000-radersfiler (`UnifiedKonvaCanvas` 4 422, `RoomElevationView` 4 148, `PropertyPanel` 1 562, `store.ts` 1 306, `ProjectDetail` 2 767, `PlanningTaskList` 3 347) · polygonarea i ≥11 kopior, point-in-polygon i 8 · väggens rum härleds med geometriska sonder i sex moduler med sex olika toleranser (40/60/100 mm) · handmappad JSONB utan schema · hel-store-prenumerationer och full graf-ombyggnad per pointermove.

---

## 3. Förmågekort (Deliverable 3)

Skala 0–5 enligt specen. "Verifierat" = sett live i denna granskning.

| # | Domän | Betyg | Viktigaste fynd | Prioritet |
|---|---|---|---|---|
| 1 | Rumslig modell & geometri | **3** | Härledd plan graf, nettoarea vid insidor (verifierat). Men: lagring i px-world, inte mm; inget origo; inga giltighetskontroller (självskärande rum, nollväggar, öppningar bredare än vägg); 30 fallback-värden för tjocklek (100/150/0/120) | P1 |
| 2 | Väggar & rumstopologi | **4** | L/T/X-korsningar, flytt sträcker grannar, dela/slå ihop rum, dörr följer vägg, allt i ett ångra-steg, fuzz-testat (verifierat). Saknas: dela/sammanfoga väggsegment i v2, lagrad adjacens | P2 |
| 3 | 2D-ritning & redigering | **3** | v2: zoom vid markör, snäpp till ändar/mitt/T/linjering/rutnät med glyfer, marquee fönster/korsande, typad längd, ändgrepp, rumshörn. Defekter: "Justera & fördela" i markeringsraden flyttar inte objekt (HIGH); rutnätstäthet styr snäpp men inte ritat rutnät (HIGH); inga linjaler, ingen zoom-till-markering, ingen numerisk rotation; mobil = v1 utan vägg-/rumverktyg för hemägare | P1 |
| 4 | Väggvyer | **3** | Öppningar, mått, objekt på rätt plats ur samma modell (verifierat). Defekter: klick-placering ur biblioteket blandar mm/px (HIGH, kod); öppningar tappas på väggar ≥300 mm; balkongdörr/passage ritas inte; rums-polygonen är en ögonblicksbild; bara insidor (ingen utsida) | P1 |
| 5 | 3D & gå runt | **3 / 1** | Äkta extrudering med tjocklek, urskurna öppningar, golvtextur ur planens egen ritfunktion; markering 3D→plan är samma id (verifierat scen = plan). Gå runt: ingen kollision, ingen tyngdkraft; tak på planens högsta vägg för alla rum; HDR hämtas från raw.githack.com i runtime; inga dörrblad; ingen redigering i 3D | P2 / P3 |
| 6 | Objekt- & produktbibliotek | **2** | Geometri/placering 3–4 (grammatik, vägg- och värdhost, kantsnäpp, retype). Produktmodell 1: inga pris/leverantör/URL-fält ifyllda, ingen definition/instans-tabell, fyra kataloger (unified, legacy JSON, SymbolLibrary, väggvyns "(legacy)"), `templates`-tabellen finns inte i databasen (bekräftat `to_regclass` = null) | P1 |
| 7 | Tvillingen & samband | **2** | `room_items`-spegel vid släpp (verifierat), rums-rad får area/takeoff (verifierat). Men `roomId` följer inte flytt (verifierat), status på två ställen, ingen produkt-entitet, rumradering kaskaderar objekt, kommentarstråd dör med figuren, uppgift→ritning-navigering saknas | P1 |
| 8 | Projektledning | **3** | Uppgifter rika, beroenden + Gantt med kaskad, budget med moms/ÄTA/ROT, geometrisk takeoff matar offert. Saknas: faser som entitet, cykelkontroll, export (ingen projektrapport, ritnings-PDF, mängdlista), två väggarea-formler (SmartEstimate vs takeoff) | P2 |
| 9 | UI & UX | **3** | Desktop-arbetsytan är sammanhängande med kontextpaneler per typ. Brister: ingen synlig sparstatus i v2, ingen tom-vy/första-steg i v2, 0 aria-label på ikonknappar, 182 hex-färger i floormap, 100–150 hårdkodade svenska strängar (mest v1), Space/Delete läcker förbi knappar/menyer | P2 |
| 10 | Kortkommandon & effektivitet | **3** | Sammanhängande v2-karta (V W R D M T, Cmd+D/C/V/A, Space-pan, +/−/0). Saknas Cmd+G, zoom-till-markering, rutnät/snäpp-växling, vy-växling; v1 har en annan karta; pilsteg utan ångra-gruppering | P2 |
| 11 | AI | **2** | Renaida: typad förslags-union, validering mot RLS-kontext, bekräftelse + 48 h ångra (bra). Ingen AI kan röra planen; modellen får bara rum-namn, aldrig mått/figurer/produkter. Gissad skala vid bildimport lagras som kalibrerad (HIGH). Projektets egna mått: namn 115/117, dörrar 66/88, fönster 74/94, skala ej gissad 0/12 | P2 (säkerhet P0) |
| 12 | Persistens & tillförlitlighet | **3** | Rundtur verifierad; seriellt autospar, keepalive, diff-spar, ärlig fel-toast. Defekter: `hidden` m.fl. fält tappas (bekräftat), ingen version/schema, ingen varning vid lämna, offline-synk lovas men finns inte, ej atomärt spar utan versionskontroll, misslyckad laddning + en ändring kan radera planen (härledd) | P0/P1 |
| 13 | Prestanda & skalbarhet | **N/V** | Inte mätt. Risker: O(n²) graf-ombyggnad per commit, hel-store-prenumeration i `FloorMapEditor`/topbar, inga memo på v2-lager, v1-historik oändlig djupkopia | P2 (profilera) |
| 14 | Test & kvalitet | **3** | 457 enhetstester + fuzz grindar deploy; e2e brett men demo-bundet (ägarens spar→ladda testas aldrig); tsc 306 fel, eslint 75 fel släpps igenom; ingen e2e för kedjan produkt→mängd→uppgift | P1 |
| 15 | Säkerhet | **1** | profiles `USING(true)` + anonym inloggning på (bekräftat policy + config); `translate-comments` öppen (bekräftat live, HTTP 200 utan auth); `help-bot` obegränsad; `proxy-image` SSRF + service-role-skrivning; `send-project-invitation` utan auth med Origin-styrd länk; `VITE_PINTEREST_CLIENT_SECRET` i bundlen; Sentry Replay `maskAllText:false` | **P0** |

### Finare kort, utvalda krav

| Krav (spec) | Klass | Betyg | Bevis |
|---|---|---|---|
| 6.1 Konsekventa världskoordinater i verkliga enheter | 2 | 3 | `editor/core/units.ts:1-24` (world = mm × 0,1); `types.ts:3-23` och CLAUDE.md säger mm (fel) |
| 6.2 Geometri-integritet | 2 | 2 | Inga kontroller för självskärning, nollväggar efter drag, överlappande öppningar (`SelectTool.ts:333-357, 729-746`; `openingGeometry.ts:125`) |
| 7.1 Rita vägg med exakt längd/vinkel | 1 | 4 | `WallTool.ts:139-171` (siffror+Enter), 45°-lås i `SnapEngine.ts:188-206`; ingen vinkelinmatning |
| 7.2 Korsningar uppdateras när vägg flyttas | 1 | 4 | Verifierat live (`shape.move` → grannar sträcks, area 10,97→12,40) |
| 7.3 Automatisk rumsdetektion | 1 | 4 | Verifierat live; `wallGraph.ts:386-518`, `roomReconciler.ts:104-314` |
| 7.4 Netto/brutto/väggyta/omkrets | 2 | 3 | Netto vid insidor (verifierat); BOA uppskattas (`planAreas.ts`); ingen takarea; två väggarea-formler (`materialRecipes.ts:140` vs `roomTakeoff.ts:169`) |
| 7.5 Flera våningar | 6 | 1 | `floor_map_plans` är orelaterade ritningar; `STOREY_MM = 2700` hårdkodat i `stairRules.ts:34` |
| 8.3 Snäpp | 2 | 3 | Ändar, mitt, T, linjering, rutnät; saknas skärningar, hörn/centrum på objekt, lika avstånd (`SnapEngine.ts:157-291`) |
| 8.4 Justera/fördela | 2 | 2 | `selectionOps.ts:303-360` skriver bara `coordinates`, objekt ligger i `metadata.placementX/Y` (HIGH) |
| 8.7 Rutnät | 2 | 2 | `Grid.tsx:32` ritar zoomnivåer, "Rutnätstäthet" styr bara `SnapEngine.ts:281` (HIGH) |
| 9.1 Öppningar på rätt plats i väggvyn | 2 | 3 | Verifierat live för 150 mm vägg; tappas ≥300 mm (`RoomElevationView.tsx:571,610`); balkongdörr saknas (`openingSync.ts:47-52`) |
| 9.3 Placera objekt i väggvyn | 2 | 2 | Drag fungerar; klick-placering mm/px-fel (`RoomElevationView.tsx:1870-1880` vs `wallCoordinates.ts:211-246`) |
| 9.4 Ytskikt (kakel, storlek, fog, mönster) | 2 | 2 | Två zoner per sida, 5 bandmaterial, fasta skrafferingar 300/600; inga kakelmått/fog/offset, ingen tapet |
| 10.2 Gå runt med kollision | 2 | 1 | `WalkControls.tsx:6-7` ingen kollision |
| 10.5 Korsvy-synk | 2 | 3 | Verifierat (dörrbredd plan→väggvy; 3D-scen = plan). Gap: rums-polygon snapshot i väggvy (`FloorMapEditor.tsx:92-99`), legacy-symboler följer inte |
| 11.2 Definition vs instans, produktfält | 6 | 2 | `objectLibrary/types.ts:110-144`; 0 poster har manufacturer; ingen tabell |
| 11.3 Flytta mellan rum uppdaterar roomId | 5 | 0 | Verifierat live: roomId oförändrat efter 8 m flytt |
| 12.2 Uppgift → plats på ritningen | 5 | 0 | Ingen navigering från uppgift till figur/rum (grep) |
| 12.3 Radera vägg/rum hanterar beroenden | 2 | 2 | Vägg: ja (verifierat). Rum: `floor_map_shapes.room_id` CASCADE raderar alla objekt med det rummet (`20260319090000`) |
| 12.4 Härkomst (mätt/uppskattat/AI) | 2 | 2 | `drawnMeasures.ts`, `estimate_meta`, `scaleGuessed` (bara legacy-spår); bildimportens gissade skala lagras som `scaleCalibrated:true` (`vectorImport.ts:332`) |
| 13.3 Mängder ur geometrin | 1 | 4 | Verifierat live (`roomTakeoff.ts`), antaganden synliga i `SmartEstimateCard` |
| 13.5 Export/överlämning | 3 | 1 | Bara offert-/faktura-PDF och `/w/:token`; ingen ritnings-PDF, mängdlista, rumsblad |
| 15.5 Ångra/gör om | 1 | 4 | Verifierat (radera vägg med dörr, längdändring); patch-historik, gesture-gruppering; ej: DB-radering av rum, pilsteg grupperas inte, Cmd+Z fungerar inte medan namnkortets fält har fokus |
| 16.1 NL-redigering av planen | 5 | 0 | Ingen AI når `commands.ts`; `create_room` skapar bara `rooms`-rad |
| 16.4 Bekräftelse & ångra för AI | 2 | 3 | `ConfirmDiff` + `renaida_undo_stack`; autopilot skriver vid modellens egen "confidence" ≥0,9 utan tryck |
| 19 Spara→ladda bevarar allt | 2 | 3 | Verifierat för geometri/relationer; `hidden` tappas (bekräftat), `groupId`/textstil/opacitet (kod) |
| 21 RLS | 2 | 1 | profiles `USING(true)` för `authenticated` (pg_policies, bekräftat); övriga kärntabeller har `user_has_project_access`-mönster |

---

## 4. Gap-register (Deliverable 4)

Severity: P0 kritisk · P1 grund · P2 värde · P3 avancerat. Konfidens: H/M/L.

### P0

| ID | Kategori | Gap | Nuläge & bevis | Konsekvens | Åtgärd | Acceptans | Konf. |
|---|---|---|---|---|---|---|---|
| SEC-01 | Säkerhet | Alla profiler läsbara för varje inloggad, även anonym | `pg_policies`: profiles SELECT roles `{authenticated}` qual `true` (migration `20260903075921:19-20`); auth-config `external_anonymous_users_enabled: true`; kolumner email, phone, personnummer, bank_account_number, bankgiro, org_number | PII-läcka; GDPR | Policy: egen rad + `user_shares_project_with(user_id)`-vy; eller en `profiles_public`-vy med namn/avatar; blockera `anon`-rollens grants | Anonym användare får 0 rader från `profiles` utom sin egen; e2e som loggar in anonymt och SELECT:ar | H (bekräftat) |
| SEC-02 | Säkerhet | Öppna modell-proxys | `translate-comments`: `verify_jwt=false`, ingen auth, inget tak (bekräftat live: HTTP 200 utan header). `help-bot`: bara header-närvaro, klientens `messages[].role` vidarebefordras (`help-bot:279,405-408`). `process-document` v1, `agent-route`, `generate-work-checklist` utan gräns | Kostnadsmissbruk, prompt-injektion | Gemensam `requireUser()` + `_shared/rateLimit.ts` i alla modellfunktioner; ta bort döda funktioner (`ai-design`, `generate-quote-items`, `process-receipt`) | curl utan JWT → 401; 6:e anropet/timme → 429 | H |
| SEC-03 | Säkerhet | `proxy-image` SSRF + service-role-skrivning till valfritt projekt | `proxy-image/index.ts:27-92`: valfri `imageUrl`, `projectId`/`filename` osanerade | Skriva i andras lagring; intern nätåtkomst | Kräv `user_has_project_access(projectId)`, allow-list av värdar, sanera filnamn | Test med annans projekt-id → 403 | H (kod) |
| SEC-04 | Säkerhet | `send-project-invitation`/`send-quote-email` utan riktig auth, länk byggd från `Origin` | `config.toml:28-30`; `send-project-invitation:226-252` | Phishing-mejl från Renofines domän | Verifiera JWT + ägarskap; hårdkoda bas-URL | — | M |
| DATA-01 | Persistens | Redigerade fält sparas inte | Live: `hidden:true` → saknas efter omladdning, `shape_data ? 'hidden'` = false i DB. Kod: `shapeRow.ts:8-76` saknar `hidden, groupId, fontSize, textStyle, opacity, dimensions3D, strokeWidth`; baseline-signaturen byggs ur samma lista så ändringen räknas inte ens som diff | Grupper upplöses, dolda syns igen, textstil nollas; tyst | En fältlista (eller pass-through av hela figuren till `shape_data`) + enhetstest "shapeToRow(load(row)) == shape" för varje fält i `FloorMapShape` | Rundtur-test grönt för alla fält | H (bekräftat) |
| DATA-02 | Persistens | Rumradering kaskadraderar alla objekt med `room_id` | `floor_map_shapes.room_id` ON DELETE CASCADE (`20260319090000`); objekt stämplas med `roomId` vid placering (`placeObject.ts:87-98`); diff-spar skriver inte om oförändrade figurer | Möbler/uttag i rummet försvinner vid omladdning; kombinerat med DATA-03 även objekt som flyttats ut | Byt CASCADE → SET NULL för icke-rum-figurer, eller låt rummet bara kaskadera sin egen polygon | Radera rum "ritning+rum" → objekten finns kvar i DB | H mekanism / M utfall |
| DATA-03 | Persistens | Misslyckad laddning + en ändring kan tömma planen | `plans.ts:323-336` returnerar cache eller `[]` utan baseline; `:438-455` full skrivning raderar okända rader | Total planförlust på ny enhet vid nätfel | Sätt aldrig "full-write" utan bekräftad baseline; vid laddfel: läs-läge | Blockera GET en gång, rita, kontrollera DB | M (härledd) |
| DATA-04 | Persistens | Ångra efter "radera rum + ritning" gör planen osparbar | `RoomShapeDeletionDialog.tsx:72-75` raderar `rooms`-raden före `shape.delete`; Cmd+Z återställer figur med dött `roomId` → FK-fel på nästa upsert → alla spar misslyckas | Repeterande "Kunde inte spara" | Radera raden som `attachEffect` i samma historiksteg, eller rensa `roomId` vid ångra | Ångra → nästa spar lyckas | M (härledd) |

### P1 (grund)

| ID | Kategori | Gap | Bevis | Åtgärd | Konf. |
|---|---|---|---|---|---|
| ARCH-01 | Modell | Två ritmotorer, motsatta modeller, samma rader | `editor/flag.ts:27-52`; v1 regenererar väggar ur rum (`store.ts:465-485`), v2 rum ur väggar; olika historik, spar, urklipp (`shapeClipboard.ts:103-124` behåller `parentWallId`/`roomId` på kopior) | Ge v2 en touch-modell, ta bort v1 (4 422 + 1 562 + ~2 600 rader) | H |
| ARCH-02 | Modell | Koordinater i px-world, dokumentation säger mm | `units.ts:1-24`, `store.ts:344`; `pixelsPerMm` är runtime-konstant | mm-migration (blockerad av ARCH-01) | H |
| ARCH-03 | Modell | Ingen schema-/versionsvalidering av `shape_data` | `plans.ts:251` (`dbShape: any`), `migrateShapes.ts` normaliserar bara | zod-schema + `schema_version` i rad; versionerad migrering | H |
| TWIN-01 | Tvilling | `roomId` följer inte flytt | Live: uttag 8 m utanför rummet behåller `roomId`; ingen uppdatering i `commands.ts`/`SelectTool.ts` | Härled rum ur geometrin i `objectSync` (point-in-polygon) och uppdatera `room_items.room_id` | H (bekräftat) |
| TWIN-02 | Tvilling | Installerad-status på två ställen | `ObjectDetailsPanel.tsx:461,671` → `metadata.installStatus`; `get-worker-data:240,277`, `RoomItemsSection` → `room_items.install_status`; ingen synk | En sanning: `room_items.install_status`, panelen läser/skriver den | H |
| TWIN-03 | Tvilling | v2-panelen visar inte länkad post/produkt/uppgift | `ObjectRoomItemSection` bara i v1 `PropertyPanel.tsx:908` | Montera i `ObjectDetailsPanel` | H |
| TWIN-04 | Tvilling | Kommentarstråd raderas med figuren, foton blir föräldralösa | `comments.drawing_object_id` CASCADE; `photos` polymorf utan FK | SET NULL + "borttagen figur"-markering; varna före radering | H |
| TWIN-05 | Tvilling | `tasks.room_ids`/`materials.room_ids` utan FK | `20260308100000`, `20260408010000` | Junction-tabell eller trigger-städning | H |
| ELEV-01 | Väggvy | Klick-placering ur biblioteket blandar mm och px | `RoomElevationView.tsx:1870-1880` skickar mm till funktion som väntar px (`wallCoordinates.ts:211-246`) | Skala med `effectiveScale` som textnoten gör (`:1795`) | H (kod) |
| ELEV-02 | Väggvy | Öppningar tappas på väggar ≥300 mm; balkongdörr/passage ritas inte | `:571,610` fast 150 mm; `openingSync.ts:47-52` | Hosta öppningar via `parentWallId` som 3D gör | H |
| ELEV-03 | Väggvy | Rums-polygon är ögonblicksbild; L/R beror på polygon-riktning | `FloorMapEditor.tsx:92-99`; ingen winding-normalisering | Läs rummet ur store; normalisera | M |
| ED-01 | 2D | "Justera & fördela" flyttar inte objekt | `selectionOps.ts:303-360` vs `objectModel.ts:81-91` | Använd `objectArrange.ts`-vägen för båda | H |
| ED-02 | 2D | Rutnätstäthet ≠ ritat rutnät; snäpp till osynligt rutnät | `Grid.tsx:32` vs `SnapEngine.ts:281` | Rita det rutnät som snäpper; stäng snäpp när rutnät är av | H |
| ED-03 | 2D | Mobil hemägare kan inte rita vägg/rum; "Radera" visar tangentbords-toast | `MobileCanvasToolbar.tsx:281` → `FloorMapEditor.handleDelete` | Löses av ARCH-01 | H |
| LIB-01 | Bibliotek | `templates`-tabellen finns inte | `to_regclass('public.templates')` = null (bekräftat); `templateDefinitions.ts:313,348` tystar PGRST205 | Migration eller ta bort funktionen | H (bekräftat) |
| LIB-02 | Bibliotek | Duplicerat objekt tappar `roomId` och får ingen `room_items`-rad | `selectionOps.ts:261` | Härled rum (TWIN-01) löser det | M |
| AI-01 | AI | Gissad skala lagras som kalibrerad, inga "≈" på areor | `vectorImport.ts:103-130, 332`; `traceLayer.ts:62` | `scaleSource` på figurerna, "≈" i UI | H |
| QA-01 | Kvalitet | tsc 306 fel och eslint 75 fel grindar inte bygget | `typecheck-strict.sh` släpper allt utom fatala koder; hooks-ordningsfel i `RoomShape.tsx:299-346`, `WallShape.tsx:222,302`, `OverviewTab.tsx:294-333` | Grinda per katalog, börja `editor/` | H |
| QA-02 | Kvalitet | Ägarens spar→ladda saknar e2e | 87 e2e som gäst, 4 inloggade | Lägg `05-persistence.spec.ts` (denna granskning) i golden mot testkontot | H |
| UX-01 | UX | Ingen sparstatus i v2, ingen varning vid lämna | `FloorMapEditor.tsx:535-539` bara vid Cmd+S; `useAutosave.ts:160-166` flushar bara | Statuschip "Sparat/Sparar/Kunde inte spara" + beforeunload vid smutsigt | H |

### P2 (värde)

| ID | Gap | Bevis/åtgärd |
|---|---|---|
| PROD-01 | Ingen produkt-entitet; produktinfo fritext på 5 ställen | Ny tabell `products` (namn, tillverkare, art.nr, mått, pris, leverantör, URL) + `room_items.product_id`; `materials.product_id` |
| PM-01 | Uppgift → plats på ritningen saknas; faser saknas som entitet; cykler i beroenden tillåts | `RelatedTab.tsx:111-138`; lägg `tasks.shape_ids`, fas-tabell, cykelkontroll |
| PM-02 | Två väggarea-formler | `materialRecipes.ts:140` (omkrets×höjd) vs `roomTakeoff.ts:169` (per sida netto): låt SmartEstimate läsa takeoff |
| EXP-01 | Ingen export: ritnings-PDF/PNG, mängdlista, rumsblad, överlämning | Bara offert/faktura-PDF (`quotePdfService.ts`) |
| 3D-01 | Tak på planens högsta vägg; inga dörrblad; HDR från externt CDN; hörn utan gering | `ThreeDFloorPlan.tsx:143,147`; `OpeningMesh.tsx`; `WallMesh.tsx:49-51` |
| ED-04 | Zoom till markering, numerisk rotation, linjaler, Cmd+G, lås-indikator, select-beneath saknas | `ToolController.ts`, `SelectTool.ts:259,302` |
| GEO-01 | Geometri-giltighet: självskärning, nollväggar, överlappande öppningar | Validera i `commit()`; fuzz-invariant |
| GEO-02 | Dela/sammanfoga väggsegment i v2 | Saknas (`wallRun.ts` väljer bara) |
| PERF-01 | Profilera: O(n²) graf per commit, hel-store-prenumerationer, ej throttlad pointermove i v2 | `ToolController.ts:215-228`, `FloorMapEditor.tsx:55-63` |
| UX-02 | Tillgänglighet: 0 aria-label på ikonknappar, 4 focus-visible, Space läcker förbi knappar | `EditorToolbar.tsx:67-101`; `ToolController.ts:309-315` |
| I18N-01 | 100–150 hårdkodade svenska strängar, mest v1 | Löses till stor del av ARCH-01 |

### P3 (avancerat)

Gå runt med kollision/tyngdkraft · kakelmått/fog/offset och tapet som ytskiktsparametrar · AI-redigering av planen via `commands.ts` med runtime-schema · flera våningar med höjder · egna 3D-modeller · layoutförslag.

---

## 5. Arkitekturrekommendationer (Deliverable 5)

1. **Ett figurkontrakt.** Problem: `FloorMapShape` ↔ `shape_data` mappas för hand två gånger; varje nytt fält riskerar tyst förlust (DATA-01, tidigare rotation och `sides`). Lösning: ett zod-schema per figurtyp (wall/room/opening/object/text/image) som är enda källan för typ, serialisering, laddning och validering; `schema_version` i raden; `migrateShapes` blir en versionerad kedja. Avvägning: en engångsinsats på ~1–2 dagar plus migration; vinsten är att varje framtida fält är säkert per definition. Ingen omskrivning: executor, graf och render rör sig inte.

2. **mm som lagringsenhet och v1:s avveckling.** Problem: px-world (ARCH-02) och dubbla motorer (ARCH-01) är samma skuld; `units.ts` säger det själv. Lösning: ge v2 en touch-modell (pan/zoom/tap i `ToolController`), ta bort v1 och gör mm-migrationen i ett steg. Avvägning: mobilen tappar tillfälligt verktyg (freehand, bezier, connector, post-it) som ingen rapporterats sakna; vinsten är hälften så många buggytor, en keymap, en spar-väg, och att CLAUDE.md:s "mm" blir sant.

3. **Härledda relationer, inte stämplade.** Problem: `roomId` på objekt sätts vid placering (TWIN-01), väggens rum sonderas i sex moduler med sex toleranser. Lösning: en `spatialIndex`-modul i `editor/geometry` som för varje commit härleder objekt→rum (point-in-polygon mot rummets insida) och vägg→rum-sidor (en funktion, en tolerans), skriver `roomId`-patchar i samma historiksteg som `objectSync` gör i dag, och speglar till `room_items.room_id`. Avvägning: en graf-pass till per commit; den är redan O(n²) så profilera (PERF-01).

4. **Objektinstans + produkt.** Problem: instanser är `type:'freehand'` med allt i `metadata`, definitioner är kodkonstanter, produktfält tomma (PROD-01). Lösning: behåll kodkatalogen för geometri/grammatik men lägg till `products` (leverantörsdata) och ge `room_items` rollen som instans-post med `product_id`, `cost`, `supplier`, `responsible`, `install_status` (enda sanningen, TWIN-02). Objektfiguren pekar på `room_items` via `floor_map_shape_id` som i dag. Då finns kedjan Rum → Objekt → Produkt → Kostnad → Uppgift i SQL.

5. **Öppningar och ytor i väggvyn via `parentWallId`.** Problem: väggvyn matchar öppningar på avstånd till rumskanten (ELEV-02), 3D via `parentWallId`. Lösning: en gemensam `wallFaceModel(wallId, side)` i `editor/geometry` som både väggvyn och `sceneModel` läser (öppningar, band, objekt), så "en modell, två projektioner" blir "en projektion, två renderare".

6. **Historiken äger även DB-sidoeffekter.** Problem: DATA-04. Lösning: `attachEffect` (finns, en anropare) för rumsrad-radering, `room_items`-skrivning och kommentars-arkivering, så Cmd+Z är helt.

7. **Edge-funktioner: en `requireUser` och en limiter.** Problem: SEC-02/03, auth kopierad ad hoc i 40 funktioner, limiter i 13. Lösning: `_shared/auth.ts` (JWT → user, `isAnonymous`, projektkontroll) som varje funktion anropar först.

8. **AI mot planen via kommandoregistret, inte via fritt JSON.** Problem: `commands.ts` har inga runtime-scheman. Lösning: samma zod-scheman som i (1) blir parametrar för `wall.draw`, `opening.add`, `object.place`; AI-förslag renderas som förhandsvisning i en `transaction` som bekräftas eller rullas tillbaka. Detta är rätt ordning: schema först, AI sedan.

Ingen rekommendation kräver omskrivning. Grafen, executorn, snäppmotorn och takeoff är rätt byggda och ska behållas.

---

## 6. Vägkarta (Deliverable 6)

**Fas A: Täta grunden (först, oberoende av allt annat).**
Mål: ingen dataförlust, ingen läcka. Omfattning: SEC-01..04, DATA-01..04, LIB-01 (ta bort eller migrera `templates`), UX-01 (sparstatus + lämna-varning). Beroenden: inga. Risk: policy-ändring på `profiles` kan bryta vyer som listar medlemmar; kör RLS-test åt båda håll. Definition av klart: anonym SELECT på profiles = 0 rader; curl utan JWT mot alla modellfunktioner = 401; rundturstest grönt för alla `FloorMapShape`-fält; radera rum → objekt kvar; e2e `05-persistence` i golden. Utanför: allt nytt.

**Fas B: En ritmotor, en enhet.**
Mål: v2 överallt, mm i databasen, typkontroll grindar `editor/`. Omfattning: touch i `ToolController`, ta bort v1 + `PropertyPanel` + legacy-kataloger, mm-migration, `schema_version`, QA-01 för `editor/`. Beroende: Fas A (figurkontraktet). Risk: migrationen av 352-migrationers data; kör på kopia först. Klart: `test:golden` grönt på 390 px-viewport; `grep pixelsPerMm` bara i render; tsc 0 fel i `editor/`.

**Fas C: Sambanden (tvillingen).**
Mål: ett objekt vet var det är, vad det är och vad det kostar. Omfattning: härledd `roomId` (TWIN-01), en status (TWIN-02), länk i v2-panelen (TWIN-03), `products` + `room_items` som instans (PROD-01), SET NULL i stället för CASCADE (TWIN-04/05), uppgift→figur-navigering (PM-01). Beroende: Fas A. Klart: flytta uttag till annat rum → `room_items.room_id` följer; markera installerad på desktop → arbetarvyn ser det; klick på uppgift centrerar ritningen.

**Fas D: Vyerna håller ihop.**
Mål: väggvy och 3D läser samma väggsida-modell. Omfattning: ELEV-01..03, 3D-01 (tak per rum, dörrblad, lokal HDR), gemensam `wallFaceModel`. Beroende: B (enhet) hjälper, inte krav. Klart: 350 mm vägg med dörr visar dörren i väggvyn; balkongdörr syns; klick-placerat skåp landar där man klickade (±50 mm).

**Fas E: Yrkespolish.**
ED-01/02/04, GEO-01/02, PM-02, EXP-01 (ritnings-PDF + mängdlista), UX-02 (aria, fokus), PERF-01 (profilera 300 objekt), I18N-01. Snabba vinster som kan tas när som helst efter A: ED-01, ED-02, AI-01, LIB-01, UX-01.

**Fas F: AI på en pålitlig modell.**
Runtime-scheman på `commands.ts`, strukturerad plan-kontext till modellen (rum, mått, väggar, objekt), "skapa rum 3,5×4", "lägg 90 cm dörr", rumsbaserad inköpslista, alltid som förhandsvisad transaction. Beroende: A+C. Utanför: layoutförslag, fotorealism.

---

## 7. Acceptanstester end-to-end (Deliverable 7)

Alla körs mot ett inloggat testkonto (inte demot) i v2 på desktop; 1–3 och 8 är redan körda i denna granskning (`docs/granskning-2026-10-20-tester/`).

| # | Flöde | Uppsättning | Handling | Förväntat | Fel om |
|---|---|---|---|---|---|
| 1 | Rum ur väggar | Tom plan, zoom 1 | W, fyra klick som sluter 4000×3000, Enter | 4 väggar, 1 rum, area (4000−t)(3000−t)/1e6 | ≠1 rum eller area avviker >0,01 m² |
| 2 | Vägg flyttas | Rum från #1 | Flytta högerväggen 500 mm | Grannväggar sträcks, area följer, dörrar kvar i mm-avstånd | Hörn öppnas, area stilla |
| 3 | Dörr + ångra | #1 | Dörr på toppvägg, markera vägg, Delete, Cmd+Z | Dörr borta med väggen; ångra återställer samma id:n, rum `boundToWalls:true` | Dörr kvar utan vägg; nya id:n |
| 4 | Dela/slå ihop | #1 | Dra innervägg vägg→vägg; radera den | Två rum, namnet på etiketthalvan; sedan ett rum, ett ångra-steg | Dubbla rum, data tappas |
| 5 | Väggvy | #3 | Markera toppvägg → Väggvy; ändra dörrbredd i plan; tillbaka | Bredd = insida, dörr vid t·L, ny bredd syns | Dörr saknas (test även med 350 mm vägg, balkongdörr) |
| 6 | Objekt i väggvy | #5 | Klicka in väggskåp mitt på väggen 1,5 m upp | Skåp centrerat där man klickade, `elevationBottom≈1400` | Landar vid 0/0 |
| 7 | 3D | #5 | Växla 3D, klicka en vägg | Scen = plan (räkna väggar/öppningar), markerat id = store-markering | Avvikande räkning |
| 8 | Spara → ladda | #3 + dold soffa + grupp + textstil | Vänta 4 s, ladda om | Allt lika, inkl. `hidden`, `groupId`, `fontSize` | Något fält saknas i `shape_data` |
| 9 | Ytskikt + produkt | #8 | Sätt väggfärg, band kakel; koppla produkt | `sides.front` i DB; produktreferens på objektet | Fritext utan referens |
| 10 | Mängd → uppgift | #9 | Mängder i rumspanelen; skapa "Måla"-uppgift | Vägg netto = takeoff; uppgiftens SmartEstimate visar samma m² | Två olika m² |
| 11 | Objekt byter rum | #8 + andra rum | Dra uttaget till rum B, spara | `room_items.room_id` = B, `floor_map_shapes.room_id` = B | Kvar på A |
| 12 | Radera rum | #11 | "Ta bort ritningen + rummet" | Objekten finns kvar (utan rum), kommentarer arkiverade, nästa spar lyckas efter Cmd+Z | Objekt borta i DB; "Kunde inte spara" |
| 13 | Ogiltig geometri | #1 | Dra ett rumshörn över motsatt kant; dra väggände på andra änden | Vägras eller flaggas; ingen nollvägg sparas | Fel area lagras |
| 14 | Frånkopplad vägg | Tom plan | Rita en lös vägg + ett slutet rum | Lös vägg finns, inget extra rum | Spökrum |
| 15 | Två flikar | #8 | Flytta samma vägg olika i två flikar | Konflikt visas eller sist-vinner tydligt | Tyst blandning |

---

## 8. Produktmognad, rakt svar (Deliverable 8)

1. **Hur långt från visionen?** Ritandet (2D, väggvy, 3D, mängder) är ungefär där visionen vill ha en "pålitlig 2D-editor med synkade vyer", med listade buggar. Tvillingen (relationer, produkt, kostnad, status) är på prototypnivå. Projektlagret är brett men står bredvid ritningen, inte på den.
2. **Starkt nog att bygga på:** `wallGraph`/`roomReconciler`/executor med patch-historik; `SnapEngine`; `roomTakeoff`; `objectLibrary`-grammatiken och vägg-/värdhost; `useAutosave`+diff-spar (med DATA-fixar); enhetstest-harnessen med fuzz; Renaidas förslags-union med bekräftelse.
3. **Mest UX-problem:** sparstatus, tom-vy, rutnät vs snäpp, justera-knappen, lås-indikator, tillgänglighet, hårdkodade strängar, kortkommandohjälp.
4. **Kräver djupare arkitektur:** figurkontrakt + version (DATA-01/03), mm + en motor (ARCH-01/02), härledda relationer (TWIN-01), produkt-entitet (PROD-01), gemensam väggsida-modell (ELEV-02), DB-effekter i historiken (DATA-04).
5. **Största risken om man fortsätter utan grunden:** varje ny feature lägger fält som tyst inte sparas, varje mobil-användare redigerar med en motor som inte kör försoningen, och sambanden som visionen lovar byggs på `roomId`-stämplar som redan är fel efter första flytten. Säkerhetshålen är dessutom akuta oavsett produkt.
6. **Minsta trovärdiga produkt med verkligt värde:** desktop-planritaren som den är + väggvy + mängder ur ritningen + rumsraden → offert (finns), med Fas A gjord. Det är redan en mätsäker ritare för renoverare.
7. **Bygg härnäst:** Fas A i sin helhet (dagar, inte veckor), sedan TWIN-01/02/03 (härlett rum, en status, länk i panelen) eftersom det är den minsta ändringen som gör tvillingen sann i båda riktningar.
8. **Skjut upp medvetet:** gå runt med kollision, fotorealism, AI-ritning, flera våningar, layoutförslag, egna 3D-modeller.
9. **Objektiva kriterier för nästa mognadsnivå:** acceptanstest 1–15 gröna i golden mot testkonto; tsc 0 fel i `editor/`; `pg_policies` utan `USING(true)` på PII-tabeller; alla modellfunktioner 401 utan JWT; `grep -c pixelsPerMm src` bara i render; en ritmotor; e2e på 390 px grönt.

Ingen procentsiffra, enligt specen: viktningen vore påhittad.

---

## Bilaga: vad som inte kunde testas

- Prestanda (inga mätningar; headless Chromium med mjukvaru-GL).
- Mobil (v1) live; bara kodläsning.
- DATA-02/03/04 i drift (destruktiva mot testdata; beskrivna som härledda).
- `proxy-image`, `help-bot`, `posthog-query` live (skulle kosta eller skriva); bekräftade i kod/config. `translate-comments` provades med ett ord.
- Deployade `verify_jwt`-flaggor och om döda funktioner är deployade.
- Bildimportens träffsäkerhet utöver projektets egen SCOREBOARD.
