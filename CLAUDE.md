# Renofine - Project Instructions

This file defines the core principles and rules for the Renofine codebase.
These rules ensure clean, lightweight, responsive code built for manageable scale.

## Tech Stack

- **Core:** React 18 + TypeScript, Vite, Tailwind CSS
- **State:** Zustand (global), React Query (server state)
- **Database:** Supabase (PostgreSQL, auth, storage)
- **Canvas:** React-Konva / Konva.js
- **UI:** shadcn/ui, Radix UI, Sonner (toasts)
- **i18n:** i18next (Swedish primary)

## Project Structure

```
src/
├── components/
│   ├── ui/                    # Reusable UI primitives (shadcn/ui)
│   ├── floormap/              # Floor planner canvas & tools
│   │   ├── shapes/            # Extracted shape components
│   │   │   ├── WallShape.tsx  # Wall/line with measurements
│   │   │   ├── RoomShape.tsx  # Room polygons with vertex editing
│   │   │   ├── BasicShapes.tsx # Rectangle, Circle, Text, Freehand
│   │   │   ├── LibraryShapes.tsx # Symbol & Object library shapes
│   │   │   ├── types.ts       # Shared shape interfaces
│   │   │   └── index.ts       # Clean exports
│   │   ├── canvas/            # Canvas utilities & constants
│   │   │   ├── constants.ts   # MIN_ZOOM, MAX_ZOOM, admin defaults
│   │   │   └── utils/         # throttle, dragSystem, etc.
│   │   ├── store.ts           # Zustand store for floor map state
│   │   └── UnifiedKonvaCanvas.tsx # Main canvas component (~2900 lines)
│   └── project/               # Project management components
├── pages/                     # Top-level route components
├── hooks/                     # Custom React hooks
├── lib/                       # Utility functions & helpers
├── services/                  # External API integrations
├── integrations/              # Supabase client & types
└── i18n/                      # Internationalization

supabase/
├── migrations/                # Database schema changes (timestamped)
└── *.sql                      # Ad-hoc SQL scripts (must be idempotent)
```

## Core Rules

### Code Quality
- **No `any` types** - use `unknown` if type is truly unknown
- **No console.log in production** - only `console.error` for critical errors
- **No dead code** - remove commented-out code immediately
- **Files under 1000 lines** - split larger files into modules; split earlier when a file holds more than one responsibility (raised from 500, Carl 2026-10-08)
- **Self-documenting code** - clear names, minimal comments

### React Patterns
- **Zustand for global state** - use `getState()` in callbacks to avoid stale closures
- **Refs for non-reactive values** - canvas nodes, previous values
- **useCallback with minimal deps** - read from store directly
- **React.memo for expensive components** - not everywhere

### Canvas (React-Konva)
- **Coordinates in millimeters (mm)** - convert to pixels for rendering
- **Formula:** `pixels = mm * pixelsPerMm * zoom`
- **Grid snap:** Configurable (default 100mm)
- **Performance:** `perfectDrawEnabled={false}`, `listening={false}` for decorative elements
- **Throttle mouse events** to 16-50ms

### Database (Supabase)
- **Idempotent migrations** - use `IF NOT EXISTS`, `IF EXISTS`
- **Always handle errors** - show toast to user
- **RLS policies** on all tables
- **Never modify existing migrations** - create new ones

### User Experience
- **Planerarens tre pelare (Carl 2026-10-11):** smarta funktioner, basala förväntade funktioner från
  branschens verktyg, och visuell stil. Varje planerar-kort i BACKLOG.md bär `pelare-smart`,
  `pelare-basal` eller `pelare-visuell`; håll balansen synlig när du föreslår nästa steg.
- **Gör inget fult.** Renofine är ett medvetet skandinaviskt verktyg: hårfina linjer, få färger,
  arkitektens ritspråk (se `~/PA/Documents/Boende/Furusundsgatan 14/Renovering/Ritningar`), inga
  fyllda ikoner eller skuggor på ritytan. Titta på det du byggt i en skärmbild innan du säger klart;
  ser det ut som en standardkomponent som inte hör hemma, är det inte klart.
- **Import bygger bara det man kan rita själv (Carl 2026-10-14).** Allt en import skapar ska gå att rita
  för hand med samma verktyg, och varje importerad del ska gå att markera, flytta och ta bort för sig.
  Inga specialväggar eller specialrum som bara importen kan göra: en öppen spis eller halvrund pelare
  blir ett objekt i biblioteket. En zon är en golvyta som skiljer sig från rummets; rummet har alltid
  sitt eget golv och en zon skapas bara när vi vet varför den finns.
- **Ett rum lever innanför sina väggar (Carl 2026-10-19).** Rummet går till väggarnas insidor och delas bara där
  något ritat delar det: en dörr eller öppning med tröskellinje, en osynlig rumsgräns, eller en linje användaren
  klipper med (Dela rum). Ett glapp i väggen utan tröskellinje är EN yta, så som arkitekten ritade den. Det markerade
  rummets kontur ritas ovanpå väggarna och fångar aldrig klick.
- **Köket är ett eget rum (Carl 2026-10-26).** Utom när det är uppenbart inbyggt i vardagsrummet (samma rum, samma
  väggar). Finns en avgränsande vägg, en väggände eller en öppning delas köket av med en osynlig rumsgräns; en öppning
  i en väggrad avgränsar redan tydligt. Gäller importen (bild och PDF) lika väl som ritandet.
- **Väggmodellen: få saker att greppa, enkel geometri (Carl 2026-10-27).** En vägg är rak, har en tjocklek och en höjd.
  Ett T är alltid två väggar: balken delas inte vid stammen. Väggar i linje med samma tjocklek och höjd slås ihop av sig
  själva när de ritas; på en import föreslår "Se över ritningen" det (Rätta), och "Slå ihop väggarna" frågar vilken
  tjocklek som gäller när de skiljer. Två parallella väggar med olika djup är ett språng, alltså väggar med hörn, aldrig en
  vägg. Det som ska bli färre är det man greppar: klick = väggen, "Markera hela kedjan" i raden = väggarna ände mot
  ände (stannar där tre möts). Dubbelklick öppnar Väggdetaljer som förut: den vägen till väggvyn kan folk redan, och
  dubbelklick = kedjan tog bort den för varje vägg i ett rum (27 okt). Ändrar ett hack golvet är det
  väggar med hörn; ändrar det inte golvet är det en nisch. En lägre vägg (halvvägg) är en vanlig vägg med lägre höjd, och
  planen skriver höjden vid den i tunn text ("h 2 150"). En väggsida som vetter mot två rum (balken i ett T) ska kunna ha
  ett band per rum. Underlag: BACKLOG `planner-refine-after-import-2026-10-27`.
- **Importen bevisas genom efterarbetet (Carl 2026-10-27).** En import är värd något först när det den lämnar går att
  göra färdigt snabbare än att rita själv. Tester av efterarbetet börjar alltid i en importerad ritning, aldrig på tomt blad.
- **Mobilen granskar, datorn ritar (Carl 2026-10-20).** På telefon är planeraren till för att granska ritningen,
  se detaljer och få instruktioner visuellt (mått, vad som ska sitta var, status), aldrig för att bygga ritningar.
  Inga ritverktyg på mobil; bygg inte touch-ritande. Underlag: `docs/beslut-granskning-2026-10-20.md` § 3.
  **Undantag (Carl 2026-11-26): fotona.** Telefonen är vägen in för Foton fyller rummet: gå rum för rum, fota,
  bekräfta rummets ytor och möbler, svara på frågorna. Ett tryck på ett förslag är att granska, inte att rita;
  allt är valfritt och djupet (flytta, ändra, mått) görs på datorn. Underlag: BACKLOG `photos-fill-the-room-2026-11-26`.
- **Esc gör en sak i alla ritverktyg (omdömesmodellen 2026-10-27, Carl kan ändra).** Esc behåller det som är färdigt,
  släpper det ofärdiga (gummibandet, en ensam startpunkt) och går till Markera. En skriven siffra som inte bekräftats
  rensas av första Esc. Mät och Kalibrera ritar inget och rörs inte. Underlag: `docs/beslut-fable-2026-10-27.md` § 3.
- **En väggs längd är insidan på den sida man ser den från (omdömesmodellen 2026-10-27).** Det man mäter med tumstock.
  Mittlinjen är inställningen "Mittlinjen", aldrig default och aldrig tyst: varje siffra som inte är insidan säger vad den
  är ("väggmitt", "utvändigt"). En glasvägg delar aldrig ett rum: golvet fortsätter och man ser igenom. Fliken till
  planeraren heter Ritning på dator som på telefon, och ordet öppnar ritningen. Underlag: samma dokument § 1, 2, 4.
- **Ekonomins fem ord (omdömesmodellen 2026-10-27).** Kundpris (det kunden betalar; firma ex moms, hemägare inkl. moms,
  alltid märkt), Kostnad (det firman betalar: arbetets kostnadsandel + UE + material), Vinst (kundpris − kostnad, kronor),
  Marginal (vinst / kundpris, procent), Påslag (procentsatsen på UE och material, aldrig en summa, aldrig tom). Ordet
  "Resultat" används inte. En formel per ord, i `shared/budgetCalc.ts`, för alla flikar. Hemägaren ser aldrig Kostnad,
  Vinst, Marginal eller Påslag. Underlag: samma dokument § 6.
- **Pengar har riktning (omdömesmodellen 2026-11-04).** Kundpris går från kund till firma, Kostnad från firma till
  leverantör och UE. De två riktningarna adderas eller jämförs aldrig på samma rad, och ordet "Spenderat" används inte:
  raden säger riktningen (firman: Kundpris · Kostnad · varav betalt; kunden: Avtalat · Fakturerat · Betalat). Samma krona
  har en källa: en betald order gör sina rader betalda. Underlag: `docs/beslut-fable-2026-11-04.md` § 1.
- **"Resten räknas fram" hålls genom att räknandet syns, aldrig genom påhittade siffror (omdömesmodellen 2026-11-04).**
  Det första rummet på eget blad öppnar Mängder av sig självt och teckenförklaringen summerar planen. Inga priser och inga
  timmar för hemägaren (27 okt § 7 står); firman får kronor ur sitt eget pris. Underlag: samma dokument § 2.
- **En vägg längs flera rum (omdömesmodellen 2026-11-04).** Längden är hela insidan utan rumsnamn; varje rums avsnitt
  säger sin del ("2 000 mm i det här rummet"). Rummet vid en sida väljs ur hela sidan, aldrig ur stickprov. Underlag:
  samma dokument § 3.
- **Ritningen visar samtalet om arbetet, den äger inget eget (omdömesmodellen 2026-11-06).** En tråd per arbete, läst från
  arbetskortet, Från fältet och ritningen; inga trådar på objekt eller rum (0 använda). Planen markerar det som väntar på dig
  (rapport, fråga, klart utan svar) i instruktionernas ritspråk och släpper det när saken är avgjord, aldrig "nytt" (ingen
  lässtatus). Att svara är att granska, så telefonen får samma kort. Underlag: `docs/beslut-fable-2026-11-06.md`.
- **Arbetets tråd har en adress och tre läsare (omdömesmodellen 2026-11-06).** Adressen är `comments.task_id`; firman läser
  allt, kunden det som inte är dolt för kund, hantverkaren allt om jobbet utom firmans interna. "Intern" betyder bara firman,
  varken kunden eller hantverkaren; till hantverkaren ensam = svara på hans rad. Underlag: `docs/beslut-fable-2026-11-06-trad.md`.
- **Hantverkaren hör där han talar (omdömesmodellen 2026-11-08).** Allt som sägs om hans jobb står på ett ställe, under hans
  skrivruta, oavsett vy; rums- och listvyn är instruktioner och visar inget samtal. Hans "nytt" är "sedan du var här sist"
  (länken är en person, servern vet besöket), aldrig lässtatus. Byggarens kort säger vem som läser innan man skriver, och låset
  heter vad det gör: Bara firman. Underlag: `docs/beslut-fable-2026-11-08-hantverkaren-hor.md`.
- **Ett kort följer Modulreglerna som en sida (omdömesmodellen 2026-11-08).** Arbetskortet har tre band i fast ordning: det
  som väntar på dig (försvinner när tomt), arbetet, samtalet (alltid, sist, skrivrutan som kortets slut). Vem som är på jobbet
  står under titeln; en länk är inte ett konto. En mekanism per betydelse: "Bara firman" i tråden, inget eget fält för interna
  anteckningar. Underlag: `docs/beslut-fable-2026-11-08-arbetskortet.md`.
- **Nya flöden är en iPhone-installation (Carl 2026-11-26).** Varje nytt importsteg, frågeformulär eller flöde körs
  genom ui-proffs och copywriter innan det ritas: en sak i fokus per steg, svaret är ett tryck (förvalt Ta med, bredvid
  Hoppa över och Ändra), bilden förklarar och texten frågar i en mening, inga långa hjälptexter. Det säkra bekräftas i
  klump, det osäkra frågas ett i taget. Regler och exempel: `~/.claude/skills/ui-proffs/logg.md` 2026-11-26.
- **Fotona säger vad, ritningen säger var (omdömesmodellen 2026-11-27, väntar på Carls ja).** Ett foto ger ytor, material
  och vilka saker som finns, aldrig läge eller riktning: lösa möbler blir rummets lista att ställa ut, de ritas inte ut på
  en gissad plats. En kontroll av en tolkning är värd något först när den kommer ur en annan källa än läsningen (bläcket,
  bokstäverna i rutorna, en siffra i annonsen), aldrig samma modell en gång till på samma bild. Underlag:
  `docs/beslut-fable-2026-11-27-foton-import.md`.
- **En meny per sak, två vägar in (omdömesmodellen 2026-11-27, väntar på Carls ja).** Raden vid ett klick visar sakens
  vanligaste val; ⋯ och högerklick öppnar samma meny. Menyn handlar bara om det man klickade på: det som gäller planen,
  en vägg eller verktygen står där det hör hemma. Fler än åtta rader grupperas. Underlag: BACKLOG `room-menus-review-2026-11-27`.
- **En rumssida är en vägg (omdömesmodellen 2026-11-27, väntar på Carls ja).** Det importen säkert läst fel rättar den
  själv (lika väggar i linje delade vid ett T blir en); det ritningen är otydlig om blir en fråga i "Se över ritningen",
  en per sak, aldrig i Rätta alla (olika tjocklek i linje, ett glapp importen stängt med en osynlig gräns). Väggvyn visar
  rummets hela sida, med en tunn lodrät linje bara där något skiljer. Underlag: `docs/beslut-fable-2026-11-27-vaggar-i-linje.md`.
- **Verktygsraden skapar, saken ändras där den står (omdömesmodellen 2026-11-27, väntar på Carls ja).** Raden till vänster
  har bara det som ritar något nytt. Det man gör med en sak som finns (dela väggen, ändra storlek, lägga till det som hör
  till) bor vid saken: raden vid klicket, ⋯ och högerklick, handtagen; samma meny i planen och i väggvyn. Appen delar
  aldrig en vägg själv, men användaren får ("Dela väggen här"), och en delad vägg föreslås inte ihopslagen. Sidans
  handtag ändrar ett mått, hörnets håller formen. Underlag: `docs/beslut-fable-2026-11-27-verktyg-och-objektmeny.md`.
- **Vyn är en vinkel, inte ett verktyg (omdömesmodellen 2026-11-30, väntar på Carls ja).** Det man gör med en sak som
  finns (markera, flytta, storlek, färg, material, det som hör till, ta bort) går i plan, väggvy och 3D med samma meny,
  samma ord och samma ordning; Utseende står först. Verktygsraden är densamma i alla vyer: ett verktyg som bara går
  uppifrån (vägg, rum) göms aldrig utan byter själv till Ritning, där man tittade, med en rad som säger det och
  vägen tillbaka. Dubbelklick betyder
  Detaljer i alla vyer. Underlag: `docs/beslut-fable-2026-11-30-paritet-och-verifiering.md` § 4–5.
- **Provat betyder att någon annan hittade det (omdömesmodellen 2026-11-30, väntar på Carls ja).** Det folk väntar sig
  står i `docs/forvantningslistan.md`: en förväntan är det två av tre referensprogram gör lika, och varje ruta är grön,
  röd eller ett undantag med sin regel. Ett fynd är delat när två olika slags provare träffar det (e2e, blind
  granskare, riktig mus, människa); samma modell flera gånger är en källa. "Bättre än" sägs bara om en uppgift som
  gjorts i det andra programmet. Underlag: samma dokument § 1–3.
- **Sorten bor i biblioteket, formen på saken (omdömesmodellen 2026-11-30, väntar på Carls ja).** Biblioteket har ett
  kort per sort; form (Kantig · Rund) är en rad under Typ, och handtagen gör kvadrat och oval. Sökningen hittar former
  ("runt bord"). Realism byggs genom grammatiken (delar, kanter, material, ljus), aldrig med färdiga modeller som inte
  går att dra om. Underlag: BACKLOG `library-shape-variants-2026-11-30`.
- **Lyft är en flytt, inte ett mått (omdömesmodellen 2026-11-30, väntar på Carls ja).** I 3D lyfts en sak med en egen
  pil ovanför den, aldrig med ett måtthandtag; den landar kant i kant på det som står under. Skivor byggs ihop: en
  skiva knuffas inte ut ur en annan skiva. Platsbygge är inget eget flöde: skivor + lyft + "Gör till en möbel". Läget
  (ligger, på väggen) följer av var saken står; bara "Ställ på kant" är ett val, i raden vid klicket. Underlag: BACKLOG
  `build-in-3d-lift-and-boards-2026-11-30`.
- **Handen säger vad man menar, programmet gör det exakt (omdömesmodellen 2026-12-01, väntar på Carls ja).** Ingen ska
  behöva träffa en millimeter med musen i 3D. Exakthet kommer ur relationen (det står mot något), sedan siffran, sist
  handen. Snäppen visar sitt mål innan man släpper och väljer efter dragriktningen; det som går att räkna dras inte
  ("Hyllplan mellan"); "Rätta till" stänger små glapp inom en tolerans, direkt och med ett Ångra, och säger vad den
  gjorde. Det som ligger utanför toleransen är en avsikt och rörs aldrig. Underlag: BACKLOG
  `build-in-3d-feel-quantize-2026-12-01`.
- **Möbelvyn är valfri, lösa skivor är fullvärdiga (omdömesmodellen 2026-12-02, Carl: kör).** "Visa bara möbeln" är ett
  filter på 3D som finns, aldrig en egen vy eller ett steg: det dolda är borta även för snäpp och krock, platsen i planen
  ändras aldrig. Allt som går i möbelvyn går också med lösa skivor i öppna rummet, och inget föreslår gruppering av sig
  självt. Vägar in: "Egen möbel" i biblioteket, "Bygg vidare på bara de här" på markerade skivor. Underlag: BACKLOG
  `custom-object-manual-2026-12-01`.
- **Ett handtag per handling, och väggens siluett formas i väggvyn (omdömesmodellen 2026-12-02, Carl: kör).**
  Flera markerade saker har en lyftpil över hela markeringen, aldrig en per del; delens egen pil kommer med andra klicket.
  Möbelvyn visar bara möbeln: väggen den sitter på är en hårfin linje på golvet, och vyn har inga egna knappar (Esc är
  knappen). En vägg med lutande eller rundad överkant är fortfarande en vägg: överkanten dras i väggvyn med samma grepp
  som hörnen i planen. Underlag: BACKLOG `custom-object-manual-2026-12-01`, Dom 2 dec kväll.
- **Hover visar, klick väljer, raden är menyn (omdömesmodellen 2026-12-03, Carl: kör).** Samma grammatik i
  alla vyer: hover tänder delen under musen med sin siffra och ändrar aldrig något; klick markerar saken, ett klick till
  går in till delen (överkant, hörn); raden vid klicket handlar om det man klickade på. Inga menyer som fälls ut av hover.
  En väggs höjd och övre hörn dras i väggvyn och i 3D med samma grepp (rättar 2 dec: inte bara väggvyn). Väggverktyget
  ritar också i 3D, på golvet, med riktningen låst mot husets väggar och längden i steg eller som siffra; Rum byter
  fortfarande till Ritning. Underlag: BACKLOG `wall-top-profile-2026-12-02`, Dom 3 dec.
- **En öppning är en öppning hela vägen upp (omdömesmodellen 2026-12-03, väntar på Carls ja).** Ett grepp byter aldrig
  sort på saken i sitt ändläge: en öppning dragen upp till taket är fortfarande en öppning, och dras den ner kommer
  överstycket tillbaka. "Till taket" sparas som en relation, inte en siffra, och följer väggens höjd och överkant. Två
  väggar med glapp är det när bitarna skiljer sig eller någon ritat det så. Ett fönster med rum på båda sidor heter
  Innerfönster av sig självt; inget eget objekt. Underlag: BACKLOG `opening-size-in-3d-2026-12-03`.
- **3D gör allt som handlar om en sak man ser; en linje på golvet ritas uppifrån (omdömesmodellen 2026-12-03 kväll, väntar
  på Carls ja).** Dörr, fönster och öppning sätts in i 3D, väggar ritas i följd, Delete och Esc gör som i planen. En vägg
  flyttas med ett pilpar vid foten, aldrig med ett drag i väggens yta. Rummets hörn, Dela rum, zoner, rundat planhörn,
  text och import går bara uppifrån, och verktyget byter själv dit. Menyns rader beskrivs en gång och ritas i alla vyer.
  Underlag: `docs/beslut-fable-2026-12-03-plan-3d-matt-och-genvagar.md` § 1.
- **Ett mått som syns går att dra och skriva (omdömesmodellen 2026-12-03 kväll, väntar på Carls ja).** Är måttet
  framräknat (bänkskivans bredd ur skåpen) ändrar draget det som avgör det, och raden säger vad som hände. Varje sorts
  sak beskriver sina mått på ett ställe (`measuresOf`), och ett test kräver skrivkommando och grepp för vart och ett. En
  tangent som inte gör något är ett fel: ⌘C på en bänkskiva ger en lös skiva och säger det. Underlag: samma dokument § 2.
- **Köket: i nivå i funktion, aldrig i sortiment (omdömesmodellen 2026-12-03 natt, väntar på Carls ja).** Rummet kommer
  först och köket ställs in i det; orden är branschens (passbit, täcksida, sockel), måtten fria, inget kräver ett fabrikat.
  Det som går att räkna fylls i av sig självt (passbit, täcksida, sockel, bänkskiva). En kontroll är ren geometri eller en
  rekommendation med källa, aldrig tycke, och den bor i "Se över ritningen". Köket slutar i dokument för dem som bygger
  (installationsblad, kökets lista), inte i en beställning. Underlag: `docs/kok-paritet-2026-12-03/dom.md`.
- **3D visar rummet som det står, och en rad i taget (omdömesmodellen 2026-12-06, väntar på Carls ja).** En dörr i 3D
  har ett stängt blad; slagbågen ritas på golvet när dörren är markerad. En öppning ritas aldrig över väggens överkant
  men behåller sin sort och sitt mått när väggen sänks: draget säger det och "Se över ritningen" får raden. Klick på en
  vägg visar väggens rad, rummets rad visas när rummet är markerat; hela rummet målas med frågan efter första väggen.
  Menyn vid en sak ryms på skärmen: kulören är en rad, två fasta fällor (Bygg och ordna, Mer), Radera fast längst ner.
  Underlag: BACKLOG `blind-3d-hall-findings-2026-12-04`, `menu-fits-screen-and-rail-icons-2026-12-06`.
- **Rumstypen fyller i hyllan, kontrollerna och listan (omdömesmodellen 2026-12-06, väntar på Carls ja).** Ingen
  planerare per rum: rumstypen styr vad som står överst i biblioteket, vilka kontroller "Se över ritningen" kör och vad
  Mängder räknar. En rumstyp finns bara om den ändrar något där, och den är ett förval, aldrig ett lås. Saker beskrivs
  med mått, sort och material, aldrig ett märke. Svenska regler tas som mängder och rekommendationer med källa och år
  (högst tio), aldrig som "godkänd". Proffsverktygen är referens för bladet, inte för modellen. Underlag:
  `docs/paritet-rumstyper-2026-12-06/dom.md`.
- **Vyn säger var handen är, en regel säger var saken hamnar (omdömesmodellen 2026-12-07, Carl: kör).** Dra,
  ställa ut och ändra storlek går genom en och samma placeringsregel i plan, väggvy och 3D, i fast ordning: väggen,
  grannen, aldrig in i något, vila på det som står under, och raden säger vad saken stannade mot. En vy anropar aldrig
  snäpp- eller krockreglerna själv. En rad underskåp har en bänkskiva, och en lös skiva som vilar på raden får valet
  "Gör till radens bänkskiva" i raden vid klicket. Underlag: `docs/beslut-fable-2026-12-07-en-placeringsregel.md`.
- **En flytt flyttar: den vrider inte, delar inte och byter inte rum av sig själv (omdömesmodellen 2026-12-08, Carl: kör).**
  Placeringsregeln får veta tre saker utöver handens punkt: enheten (saken, möbeln eller markeringen flyttas
  stelt som en), läget (vridningen behålls; bara det som sitter med ryggen mot en vägg vänder sig mot nästa vägg) och
  ursprunget (saken står kvar på sin sida av väggen; genom en vägg bara med Cmd). Sorten bor i datan: regelns fil frågar aldrig vilken sort saken är.
  Ett flyttfel lagas som en lag i `tests/unit/placementLaws.test.ts` som prövar alla sorter, aldrig som ett `if` för en
  sort. Underlag: `docs/beslut-fable-2026-12-08-placeringens-tre-fragor.md`.
- **Bostaden har inga egna inställningar (omdömesmodellen 2026-12-08, Carl: kör).** Det som gäller hela
  bostaden är det rummen har gemensamt: ett val i ett rum följs av frågan "Samma i 5 andra rum? Ja · Välj…", som
  skriver rummens egna värden i ett steg. Rumstypen avgör vilka rum som står utanför frågan (våtrum för golvlist),
  och ett rum utan val får bostadens vanligaste som förslag, aldrig av sig självt. Golvlist, foder och taklinje hör
  till rummet och öppningen och räknas i Mängder; de är inte objekt. En sort får ett kort i biblioteket när den ändrar
  greppen eller kaplistans rad, annars är det raden Form på saken (pelare och stav: Rund · Halvrund · Kvartsrund ·
  Kantig), och sökordet pekar på formen. Underlag: `docs/beslut-fable-2026-12-08-hela-bostaden.md`.
- **Väggen är en, ytan är rummets (omdömesmodellen 2026-12-09, väntar på Carls ja).** En vägg längs flera rum delas
  aldrig för kulörens skull. Markeringen skiljer på de två: konturen runt hela väggen är det som flyttas, tonen ligger
  bara på den del av den klickade sidan som hör till rummet där klicket landade, och raden säger delen ("mot Sovrum 1 ·
  2 689 mm") och bär kulören. En ton betyder aldrig både "flyttas" och "målas". Underlag:
  `docs/beslut-fable-2026-12-09-vagg-langs-flera-rum.md`.
- **Immediate feedback** for all actions (toast or visual)
- **Loading states** for async operations
- **Undo/Redo** for destructive actions
- **Swedish UI** with English code/comments

## Shape Component Architecture

Shape components in `src/components/floormap/shapes/`:

```typescript
// All shapes implement ShapeComponentProps
interface ShapeComponentProps {
  shape: FloorMapShape;
  isSelected: boolean;
  onSelect: (evt?: KonvaEventObject<MouseEvent>) => void;
  onTransform: (updates: Partial<FloorMapShape>) => void;
  shapeRefsMap: Map<string, Konva.Node>;
}

// Extended props for shapes needing view context
interface ShapeWithViewProps extends ShapeComponentProps {
  viewState: { zoom: number; panX: number; panY: number };
  scaleSettings: { pixelsPerMm: number };
  projectSettings: { snapEnabled: boolean; showDimensions: boolean; unit: 'mm' | 'cm' | 'm' };
}
```

## Keyboard Shortcuts

- `Cmd/Ctrl + Z` - Undo
- `Cmd/Ctrl + Shift + Z` (Mac) / `Ctrl + Y` (Win) - Redo
- `Cmd/Ctrl + A` - Select all
- `Cmd/Ctrl + C/V` - Copy/Paste
- `Cmd/Ctrl + D` - Duplicate
- `Cmd/Ctrl + S` - Save
- `Delete/Backspace` - Delete selected
- `Escape` - Cancel operation, return to select tool
- `Space` (hold) - Pan mode
- `Shift` (hold) - Rotation snapping (45°)

## Common Patterns

### Reading Store in Callbacks
```typescript
// GOOD - Fresh state, no dependencies
const handleClick = useCallback(() => {
  const shapes = useFloorMapStore.getState().shapes;
  // use shapes...
}, []);

// BAD - Stale closure
const shapes = useFloorMapStore(state => state.shapes);
const handleClick = useCallback(() => {
  // shapes might be stale!
}, [shapes]);
```

### Coordinate Conversion
```typescript
// Screen → World (mm)
const worldX = (screenX - panX) / zoom / pixelsPerMm;

// World (mm) → Screen (pixels)
const screenX = worldX * pixelsPerMm * zoom + panX;
```

### Error Handling
```typescript
const { data, error } = await supabase.from('shapes').select('*');
if (error) {
  console.error('Failed to load:', error);
  toast.error('Kunde inte ladda data');
  return;
}
```

### Sidlayout — every full page gets the container frame, NO exceptions
Every page-level view (a route, or a view that takes over a tab, like the
import review) wraps its content in the app's page frame:
```tsx
<div className="container py-4 md:py-8 …">
```
`container` is the app-wide standard (20+ pages use it — it centers and adds
horizontal padding). A page built as a bare `<div>` sits flush against the
viewport edges and reads as broken (the import review shipped that way,
2026-09-01). Checklist when creating ANY new page/full-tab view:
1. Root element: `container py-4 md:py-8` (or copy the exact frame from a
   neighboring page in the same tab).
2. Sticky footers span the container, not the viewport.
3. Compare side-by-side with an existing page at desktop AND mobile width
   before calling it done — the frame is the first thing that shows.

### Dialog width — use the `size` prop, NEVER `max-w-*` in className
`DialogContent` is a full-width bottom sheet on mobile and a centered card on
desktop, so its desktop width cap is a **responsive** `md:max-w-lg` in the base.
A plain `max-w-2xl` in `className` is unprefixed → at `md+` the base's
`md:max-w-lg` wins in the cascade and silently clips your dialog back to `lg`
(512px). This is the recurring "popup too narrow / cut off" bug.
```tsx
// GOOD — width via the size prop (emits a correctly md:-prefixed class)
<DialogContent size="4xl" className="max-h-[90vh] overflow-y-auto">

// BAD — unprefixed max-w is overridden by the base md:max-w-lg on desktop
<DialogContent className="max-w-4xl ...">   // renders at lg (512px), not 4xl
```
Since 2026-10-16 `DialogContent` also carries a plain/`sm:` `max-w-*` and
`max-h-*` in `className` to `md:` (`desktopCaps` in `ui/dialog.tsx`), so the ~30
old dialogs written that way are no longer clipped — but new code still uses
`size`. Sizes: `sm | md | lg | xl | 2xl | 3xl | 4xl | 5xl | 6xl | 7xl`. Same trap for
padding: to change the base `md:p-6`, use a `md:`-prefixed class (`md:p-0`).
Same trap for height: the base has `md:max-h-[85vh]`, so a tall dialog needs
`md:max-h-[…]` (the import dialog: `md:max-h-[calc(100vh-14rem)]` keeps its top
below the planner's bars, which sit above the dialog overlay).

### Button text that must wrap — put the class on the CHILD, not the Button
`Button`'s base carries `whitespace-nowrap`, so an option-card button with a
long hint runs off the right edge and the modal has to be scrolled sideways.
Adding `whitespace-normal` to the Button **does nothing**: Tailwind emits
`.whitespace-normal` before `.whitespace-nowrap` in the stylesheet, so at equal
specificity nowrap wins regardless of the order you write the classes in.
```tsx
// GOOD — a declaration on the child beats the inherited value outright
<Button className="h-auto justify-start py-4 text-left">
  <Icon className="shrink-0" />
  <span className="flex min-w-0 flex-col whitespace-normal">…</span>
</Button>

// BAD — same element, loses the cascade; text still refuses to wrap
<Button className="h-auto whitespace-normal py-4">…</Button>
```
`min-w-0` is the other half — a flex child will not wrap until it may shrink.
Same shape as the `max-w-*` trap above: **when a utility seems ignored, check
the emitted CSS order before adding `!important`.**

### Modulregler — three separate questions per module (decided 2026-10-06)
Every module on an overview-type page (Översikt, Kundvy, Arbetarvy) answers
three questions, decided by three different things. Do not mix them:

1. **Does it exist?** — role + project phase. Declared once per module.
2. **Is it shown?** — its STATE (empty / full). Never the role.
3. **Where does it sit?** — a FIXED rank per role. Never recomputed per load.

Three kinds of module, three behaviours when empty:

| Kind | Examples | Empty | Full |
|---|---|---|---|
| **Väntar på dig** (output needing the user) | Från fältet, approvals, unpaid invoices | **Disappears.** An empty decision tray is noise. | Top of the page. Sorted by cost of delay: someone standing still on site beats an invoice due in ten days. |
| **Berätta något** (input) | Från bygget, quick capture, "+ Faktura" | **Shrinks** to one tile (or one row) that opens on touch. Always present: nobody can predict when someone wants to report. | Expands only when touched. |
| **Läget** (orientation) | Arbeten, Tidslinje, Budget, Beställningar | **Shrinks** to one line ("inget nytt sedan i går"). | A tile, never the full width. |

Hard rules:
- **Input never pushes "väntar på dig" down.** An idle composer above three
  pending decisions is the exact bug this rule exists for.
- **Rank per role is fixed.** Firmaägaren: what blocks others → money going
  out → läget. Hemägaren: decisions to approve → budget vs avtal → what
  happened on site. Hantverkaren: input first, everything else background.
  Visibility varies with state; position does not. Modules that move teach
  nobody where anything is.
- **Only "väntar" may vanish.** Input and läget shrink; vanishing makes people
  hunt for them.
- **Which modules are most wanted is NOT guessed in code.** The rank above is
  the default until the user interviews say otherwise (see
  `docs/intervjukit-2026-08.md`). PostHog has too few active users to rank by.
- **Desktop never stretches a mobile control.** Full-width buttons and
  `flex-grow` on primary actions are mobile-only (`md:` resets them). On
  desktop a "väntar" item is a row with its actions right-aligned.

**Översikt is a grid of equal tiles** (decided 2026-10-07, Claude Design canvas
"Översikt som brickor"; built 2026-10-08). Att betala (väntar), Rapportera
(berätta) and the four läget tiles share ONE grid — 3 columns desktop, 2 on a
phone — in that order. A tile never shows its list; a click opens it full
width under the grid (on a phone: right under the row it came from). So
Rapportera is a tile the size of the others, not a wide composer, and läget
is not a side column. Registry placement `tiles` + `renderPanel`. Lists that
can stop someone on site (Från fältet) stay above the grid as `lead`.

Mechanism: ONE module registry (roles, phases, kind, rank per role, `isEmpty`),
read by one layout that filters, sorts and places into columns — not a dozen
`if`s per page. Per `feedback_agent_readable_architecture`, the registry is
the reason Renaida gives when asked "varför ser jag inte Från fältet?".

## File Naming

- Components: `PascalCase.tsx` (e.g., `WallShape.tsx`)
- Utilities: `camelCase.ts` (e.g., `dragSystem.ts`)
- Types: `types.ts` or `ComponentName.types.ts`
- Tests: `ComponentName.test.tsx`

## Internationalization (i18n)

- **No hardcoded UI strings** in components — use `t('namespace.key')` from `useTranslation()`
- **Namespace convention:** `common.*` for shared terms (save, cancel, delete, etc.), component-specific namespaces for the rest (`statuses.*`, `purchases.*`, `floormap.*`, `files.*`, `overview.*`, `budget.*`, `taskPanel.*`, `taskDetail.*`, `roles.*`, etc.)
- **New keys go in `en.json` first**, then add to `sv.json` (required), then `de.json`/`fr.json`/`es.json` (best effort)
- **Constants with display labels** use `labelKey` pattern — render with `t(option.labelKey)`:
  ```typescript
  // In constants file
  export const OPTIONS = [
    { value: "existing", labelKey: "roomStatuses.existing" },
  ];

  // In component
  {OPTIONS.map((opt) => (
    <SelectItem key={opt.value} value={opt.value}>
      {t(opt.labelKey)}
    </SelectItem>
  ))}
  ```
- **DB values are English keys** (e.g. `existing`, not `befintligt`) — translate at display time
- **Fallback pattern:** `t('key', 'English fallback')` for keys that may not exist in all locales yet
- **Status translation helper** for snake_case → camelCase mapping:
  ```typescript
  const statusKey = (s: string) => {
    const map: Record<string, string> = {
      to_do: 'toDo', in_progress: 'inProgress', on_hold: 'onHold',
      new_construction: 'newConstruction', to_be_renovated: 'toBeRenovated',
      not_paid: 'notPaid', partially_paid: 'partiallyPaid',
    };
    return map[s] || s;
  };
  // Usage: t(`statuses.${statusKey(task.status)}`)
  ```

### Locale file structure
```
src/i18n/locales/
├── en.json   # Source of truth (all keys)
├── sv.json   # Swedish (must stay in sync)
├── de.json   # German
├── fr.json   # French
└── es.json   # Spanish
```

## Before Committing

- [ ] No TypeScript errors
- [ ] No console.log statements
- [ ] No unused imports/variables
- [ ] All props destructured correctly
- [ ] User actions have feedback
- [ ] Tested with multiple shapes on canvas
- [ ] No hardcoded UI strings in components — use `t()` from `useTranslation()`
- [ ] New i18n keys added to `en.json` and `sv.json`
- [ ] `npm run test:e2e` passes after major changes

## Blind granskning före "klart" (Carl 2026-10-16)

Every user-facing planner/import feature gets a **blind review** before it is
reported as done. A subagent gets ONLY Carl's wish in his words and the running
app (local :5002 via Playwright, or screenshots of each step) — **never the
diff, never what the builder thinks was built, never testids to click**. Its
one question: "Du är en förstagångsanvändare som vill <önskan>. Vad klickar du
på, i vilken ordning, och vad händer?" It reports the path it took, where it
hesitated and where it ended up.

Why: the picture import (15 okt) passed eval, e2e and a screenshot, yet the
dialog opened with "kan inte läsa" and its green button led to a February
dialog. The builder clicked the button he knew existed; Carl clicked the green
one. Detection comes from not knowing the answer, not from being human.

- e2e for such a flow asserts **which button is primary** (the only
  `bg-primary`) and clicks that one, not a testid only the builder knows.
- Paths only an owner in a real project can take (folder drop, existing
  underlay) go to the Cowork loop as a brief that names the goal, never the
  buttons ("importera den här PDF:en och berätta vad du fick").

## Before Pushing (Carl 2026-10-14)

- **`npm run test:golden` must be green before every push** — the planner's
  stability guards (first click, Esc, duplicate, palette drop, save drawing,
  core editor). A red one that also fails alone is a regression; one that only
  fails in a long serial run is a known flake (re-run it alone, then decide).
- **`.claude/provlista.md` must be empty or ticked off by Carl before every push** (2026-12-03). The quality
  session (`.claude/KVALITETSFIL-BRIEF.md`) commits visible fixes to `main` without pushing; whoever pushes next
  would otherwise ship them unseen. Unticked rows join the same "prova på localhost:5002" stop as your own changes.
- **Code review of what is about to go out** (2026-12-04): before a push of 10+ commits, or any push that touches
  planner geometry (`floormap/editor/geometry/`, `editor/core/commands.ts`, `3d/`), run `/code-review high` on
  `origin/main..main` and judge every finding against the code before golden. Why: the ultrareview 3 Dec found
  eight bugs in 33 unpushed 3D commits (a sloped wall dropping 600 mm on drag, split walls repeating the slope)
  that e2e, golden and the builder had passed. Carl may run `/code-review ultra` himself for the big ones.
- **Deploys are gated on unit tests:** `npm run build` runs `test:unit` (fuzz +
  property tests, ~10 s) before `vite build`, so Cloudflare ships nothing that
  breaks them. Keep unit tests free of network, browser APIs and flakes.
- GitHub Actions for e2e is deliberately NOT set up yet: e2e runs against the
  live demo and flakes; a CI that is sometimes red for no reason gets ignored.
- **The eval gate is the one CI check (2026-11-04).** `npm run eval:gate` runs the
  router, extraction and checklist golden sets with deterministic scorers only
  (~1.5 min, a few öre); thresholds and why live in `evals/gate.mjs`.
  `.github/workflows/eval-gate.yml` runs it when `supabase/functions/**` or
  `evals/**` changes. Deploy an AI edge function with
  `npm run deploy:fn -- <name>`: the gate first, no deploy if it is red. A
  prompt or schema change that lowers a threshold is a regression, not a reason
  to lower the threshold.

## Grindbudgeten — CI, byggen och kvoter (2026-11-09)
Standarden för alla Calles projekt: /Users/calpa/.claude/skills/starta-projekt/grindbudgeten.md.
Här: eval-grinden (deterministisk, paths-filtrerad) är lager 2 och billig (26 min i november);
Pages bygger inte på prosa (`*.md`, `.claude/`, `docs/`); Supabase Free på Nano 0,5 GB, så minnet är
det trånga: en RLS-funktion per rad kostade 213 ms per listning tills `my_file_project_ids()` blev
initplan (`20261109120000`). Produktionsändring i RLS kräver Calles ok och bevis före/efter för alla
roller (ägare, delad view/edit/none, utomstående, anon). Kör wrangler utanför repot: `CF_API_TOKEN` i
`.env.local` skuggar OAuth-inloggningen.

## Pending Migrations & Deploy Steps

**MANDATORY RULE:** Whenever you create new migration files, modify database schemas, or make changes that require remote actions (Supabase migrations, `git push`, edge function deploys, etc.), you MUST:

1. **Immediately tell the user** what needs to be run, with exact commands
2. **List every pending migration file** with its full path and a one-line summary of what it does
3. **Provide the exact CLI commands** to apply them (e.g. `supabase db push`, `supabase functions deploy`)
4. **Repeat this reminder** at the end of any session or commit where unapplied migrations exist

Example format:
```
### Pending migrations (not yet applied to remote):
1. `supabase/migrations/20260219110000_add_task_cost_estimation_fields.sql`
   — Adds 6 cost columns to tasks table

### Commands to apply:
supabase db push
```

This prevents the situation where code references columns/tables that don't exist on the remote database.

---

## Persona System

Renofine använder AI-personas för strategisk rådgivning. Personas finns i `.claude/personas/`.

### Aktiva personas

| Persona | Fil | Fokusområde |
|---------|-----|-------------|
| CEO | `ceo.md` | Prioritering, strategi, beslut |
| CRO | `cro.md` | Revenue, pricing, go-to-market, ICP |
| UX-Designer | `ux-designer.md` | Layout, navigation, användarvänlighet |
| CTO | `cto.md` | Arkitektur, säkerhet, prestanda |
| Inredningsarkitekt | `inredningsarkitekt.md` | Canvas, ritverktyg, BIM |
| Platschef | `platschef.md` | Fältarbete, terminologi, arbetsflöden |
| Firmaägare | `firmaagare.md` | Småföretagarperspektiv, offerter, kundhantering |
| Hemägare | `hemagare.md` | Oteknisk slutanvändare, begriplighet, samarbete |

### Sprint-brief

**VIKTIGT:** Alla personas ska läsa `.claude/briefs/current-sprint.md` vid start av varje session.

Filen innehåller:
- Aktuell kontext (användare, feedback, teknisk status)
- CEO:s prioriteringsbeslut för veckan
- Logg från varje specialist
- Öppna frågor till CEO

### Persona-regler

1. **Läs först:** Börja varje session med att läsa `current-sprint.md`
2. **Skriv tillbaka:** Logga din analys i din sektion i filen
3. **Eskalera:** Lägg frågor som kräver prioriteringsbeslut under "Frågor till CEO"
4. **Ingen kod:** Personas analyserar och föreslår — de skriver aldrig kod

---

## Design-filer & handoff workflow

**Design-master bor UTANFÖR repot:** `~/PA/Documents/Projekt/Renofine/Design/`
(delad hjärna — nås av både Code och Cowork; se dess README.md). Repot innehåller
ENDAST det som shippas med appen (`public/brand/` = loggor/tokens som serveras;
repot är MASTER för dessa och de speglas till `Design/Brand/`).

- **All genererad grafik** (banners, sociala bilder, marknadsmaterial) sparas i
  `Design/Marketing/` med källfil (.html/.svg) bredvid exporten — aldrig i repot.
- **Designerns handoff-paket** ligger i `Design/Handoff/handoff v2 2/`
  (semver-versionerat; flyttat från repots `Design Test/` 2026-08-20).
  Om en senare version finns (`handoff v3/`, etc.), använd den nyaste —
  kolla `find "$HOME/PA/Documents/Projekt/Renofine/Design/Handoff" -maxdepth 2 -type d -iname "handoff v*"`.

Innan implementation av en modul:

1. Läs `CHANGELOG.md` (nuvarande version)
2. Läs `STATUS.md` (modul-status: 🟢 Klar / 🟡 Delvis / 🔴 Saknas)
3. För varje modul jag jobbar på, läs `02-pages/<Modul>/parity.html`
   som auktoritativ spec — den listar varje feature i koden och var
   den är mockad. Designen i `design.html` ska tolkas genom parity.

**Implementera ENDAST 🟢-moduler.** Be om ny version av paketet om
`STATUS.md` visar 🔴 eller 🟡 för en modul jag behöver bygga — den
är då inte färdig-designad ännu.

Mappkonvention:
- `00-roadmap/` — prioritering + komplett feature-inventory
- `01-brand/` — logotyp, tokens.css, brand-guide
- `02-pages/<Modul>/` — `design.html` + `parity.html` per sida
- `03-source/` — JSX-källor till canvas-mockups

Versionssystem (semver):
- MAJOR — strukturomläggning av paketet
- MINOR — ny modul klar (en 🔴/🟡 → 🟢)
- PATCH — justeringar inom en redan-klar modul

Äldre paket i `Design/Handoff/Tidigare/` och `Design/Handoff/2026/` är
**ersatta** av v2.0.0 och bör inte användas vidare.

---

## Kanoniska källor utanför koden

- **Integrationsstrategi:** `docs/integrations-strategi-2026-08.md` — rangordning
  av integrationer med growth som lins, gatekeeper-status per plattform, och
  vilka dörrar som är stängda (byggvaruhus, hitta-byggare). Har en
  rättelse-sektion från kod-verifiering 2026-08-25 — läs den före planering.
- **Bygglet-kunder (vinna + behålla):** `docs/vinn-bygglet-kunder-2026-08.md` —
  kodverifierad status för kontors- och fältresan steg för steg, Bygglets 2026-priser
  och klagomål, SmartCraft Q2, ordningen fas 0–3 och fyra beslut. Läs den före allt
  proffs-/GTM-arbete; minnets gap-tabell från april är inaktuell.

---
*Last Updated: 2026-10-06*

## Självförbättrings-loop (SIL)
Renofine kör Calles portfölj-loop (full modell: ~/.claude/skills/starta-projekt/self-improvement-loop.md). Tre regler:
1. **Instrumentera** AI-anrop till aidev-admin (`lab:renofine:…`) — observe-lagret.
2. **Alla förslag → denna BACKLOG.md** (format: /Users/calpa/Developer/PA/BACKLOG_FORMAT.md), aldrig tysta refaktorer.
3. **Shippa bakom eval-gate** (bygg + klara eval-tröskel → deploy, annars block).

Scout+Audit-rutinen (`.claude/sil-scout-audit-workflow.js`) är **pausad sedan 2026-12-04 tills BACKLOG har under 100 todo-kort** (Carl: kör; en kö som redan är för lång ska krympa, inte få fler förslag). Den körs på begäran, inget schema finns, och skriver backlog-kort; Calle triagerar i pappens Developer-flik. Agenter FÖRESLÅR alltid, applicerar aldrig auto på prod.
