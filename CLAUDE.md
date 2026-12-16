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

**Så här läses reglerna (2026-12-09).** Här står varje regel som en till tre rader: det som styr bygget. Hela
texten med skäl, exempel, rättelser och underlag står i `docs/planerarens-regler.md` under samma fetstilta namn.
Läs hela regeln där innan du ändrar ett område den rör (`grep -n "<namnet>" docs/planerarens-regler.md`).
En ny regel skrivs med hela texten DÄR och högst tre rader HÄR. ° = väntar på Carls ja.

Grunden
- **Planerarens tre pelare:** smart, basal, visuell. Varje planerar-kort i BACKLOG.md bär `pelare-smart`,
  `pelare-basal` eller `pelare-visuell`; håll balansen synlig när du föreslår nästa steg.
- **Gör inget fult.** Skandinaviskt verktyg: hårfina linjer, få färger, arkitektens ritspråk, inga fyllda ikoner
  eller skuggor på ritytan. Titta på en skärmbild innan du säger klart.
- **Mobilen granskar, datorn ritar.** Inga ritverktyg på mobil. Undantag: fotona (Foton fyller rummet) går in via
  telefonen; ett tryck på ett förslag är att granska.
- **Nya flöden är en iPhone-installation.** Varje nytt flöde genom ui-proffs och copywriter innan det ritas: en sak
  per steg, svaret är ett tryck (förvalt Ta med, bredvid Hoppa över och Ändra), det säkra i klump, det osäkra ett i taget.
- **Vyerna visar samma bostad.** Plan, väggvy, 3D och Gå runt är fyra vinklar på en tolkad bostad och hämtar utseendet
  (kulör, material, foder, lager) ur samma beskrivning; en vy får visa mindre detalj, aldrig en annan sanning. I 3D är
  fyllnadsljuset neutralt, ytmaterial ritas, och målet är "känns igen, inte fotograferad".
- **Provat betyder att någon annan hittade det.°** Förväntningar står i `docs/forvantningslistan.md` (två av tre
  referensprogram gör lika). Ett fynd är delat när två olika slags provare träffar det. "Bättre än" sägs bara om en
  uppgift som gjorts i det andra programmet.
- Immediate feedback for all actions, loading states for async, Undo/Redo for destructive actions, Swedish UI with
  English code/comments.

Rum och väggar
- **Ett rum lever innanför sina väggar.** Rummet går till väggarnas insidor och delas bara av något ritat (dörr eller
  öppning med tröskellinje, osynlig rumsgräns, Dela rum). Ett glapp utan tröskellinje är EN yta. Det markerade rummets
  kontur ligger ovanpå väggarna och fångar aldrig klick.
- **Köket är ett eget rum,** utom när det uppenbart är inbyggt i vardagsrummet. Vägg, väggände eller öppning delar
  av det med en osynlig rumsgräns. Gäller importen också.
- **Väggmodellen:** en vägg är rak med tjocklek och höjd. Ett T är två väggar, balken delas inte. Väggar i linje med
  samma tjocklek och höjd slås ihop när de ritas; på en import föreslår "Se över ritningen" det. Olika djup = språng
  (väggar med hörn); ett hack som inte ändrar golvet är en nisch. Klick = väggen, "Markera hela kedjan" i raden,
  dubbelklick = Väggdetaljer. Halvvägg = vanlig vägg med lägre höjd ("h 2 150"). En sida mot två rum kan ha ett band per rum.
- **En väggs längd är insidan på den sida man ser den från.** Varje annan siffra säger vad den är ("väggmitt",
  "utvändigt"). En glasvägg delar aldrig ett rum. Fliken heter Ritning.
- **En vägg längs flera rum:** längden är hela insidan utan rumsnamn; varje rums avsnitt säger sin del. Rummet vid en
  sida väljs ur hela sidan, aldrig ur stickprov (3D:s kulör gör det ännu inte, steg 2 i
  `docs/beslut-fable-2026-12-09-en-sanning-per-sak.md`).
- **Väggen är en, ytan är rummets.°** En vägg delas aldrig för kulörens skull. Konturen runt hela väggen = det som
  flyttas; tonen ligger bara på rummets del av den klickade sidan, och raden säger delen ("mot Sovrum 1 · 2 689 mm")
  och bär kulören. En ton betyder aldrig både "flyttas" och "målas".
- **En rumssida är en vägg.°** Det importen säkert läst fel rättar den själv; det otydliga blir en fråga i "Se över
  ritningen", en per sak, aldrig i Rätta alla. Väggvyn visar rummets hela sida, med en tunn lodrät linje där något skiljer.
- **En öppning är en öppning hela vägen upp.°** Ett grepp byter aldrig sort på saken. "Till taket" sparas som en
  relation, inte en siffra. Ett fönster med rum på båda sidor heter Innerfönster av sig självt.
- **Bostaden har inga egna inställningar.** Ett val i ett rum följs av "Samma i 5 andra rum? Ja · Välj…"; rumstypen
  avgör vilka rum som står utanför, och förslag sker aldrig av sig självt. Golvlist, foder och taklinje hör till rummet
  och öppningen och räknas i Mängder, de är inte objekt. En sort får eget bibliotekskort bara när den ändrar greppen
  eller kaplistans rad, annars är det raden Form.

Import och foton
- **Import bygger bara det man kan rita själv.** Varje importerad del går att markera, flytta och ta bort för sig;
  inga specialväggar eller specialrum. En zon är en golvyta som skiljer sig och skapas bara när vi vet varför.
- **Importen bevisas genom efterarbetet.** Tester av efterarbetet börjar alltid i en importerad ritning.
- **En placeringsregel räknas innan den byggs.°** Hur saker står i ett hem bor i `docs/placeringsregler.md`: nästan alltid
  sant = importen gör det själv, 8 till 9 av 10 = en fråga i "Se över ritningen", annars ingen regel. Den rör aldrig det
  någon ställt. Det självklara faller ofta (diskho under fönster: 2 av 16 kök).
- **Fotona säger vad, ritningen säger var.°** Ett foto ger ytor, material och vilka saker som finns, aldrig läge:
  lösa möbler blir rummets lista att ställa ut. En kontroll av en tolkning ska komma ur en annan källa än läsningen.
- **Det fotona såg hamnar någonstans.** I ritningen när platsen följer av något den redan har (fläkt över häll,
  ugn under, överskåp över raden; element under fönster höll inte i hem A), i klump med Ta med förvalt; som en fråga när fotot säger emot sorten på något ritat; i
  rummets lista när platsen inte går att veta. Aldrig bara i en text ingen läser. En sådan plats är ingen gissning.
- **Läst en gång, måtten får ändras.°** En bild tolkas en gång; boarea, skala, foto eller text som ges efteråt ändrar
  måtten eller ställer en fråga, tolkar aldrig om det lästa och skriver aldrig över något användaren bekräftat.
- **Annonsen säger vad, du säger ja.°** Annonsens text (boarea, rum, takhöjd, material) blir antaganden i listan "Ur
  annonsen" sist i importen. Ett foto får ifrågasätta sorten på något som finns på planen, aldrig flytta eller lägga till.

Verktyg, menyer och vyer
- **Börja i det folk gör av sig själva** (Carl 15 dec). Skriv vad en person provar först och låt just det fungera;
  genvägen får finnas bredvid, aldrig i stället.
- **I Gå går man dit man trycker.°** Ett tryck på golv man ser går dit, dra tittar. Hjälpen är en rad som försvinner efter första steget.
- **Esc gör en sak i alla ritverktyg:** behåller det färdiga, släpper det ofärdiga, går till Markera. En obekräftad
  siffra rensas av första Esc. Mät och Kalibrera rörs inte.
- **En meny per sak, två vägar in.°** Raden vid klicket visar sakens vanligaste val; ⋯ och högerklick öppnar samma
  meny. Menyn handlar bara om det man klickade på. Fler än åtta rader grupperas.
- **Verktygsraden skapar, saken ändras där den står.°** Raden till vänster har bara det som ritar nytt. Appen delar
  aldrig en vägg själv, men användaren får ("Dela väggen här"), och en delad vägg föreslås inte ihopslagen. Sidans
  handtag ändrar ett mått, hörnets håller formen.
- **Vyn är en vinkel, inte ett verktyg.°** Samma meny, ord och ordning i plan, väggvy och 3D; Utseende först.
  Verktygsraden är densamma i alla vyer: ett verktyg som bara går uppifrån byter själv till Ritning, med en rad som
  säger det och vägen tillbaka. Dubbelklick = Detaljer i alla vyer.
- **Hover visar, klick väljer, raden är menyn.** Hover tänder delen med sin siffra och ändrar aldrig något; klick
  markerar saken, ett klick till går in till delen. Inga menyer som fälls ut av hover. Väggens höjd och övre hörn dras
  i väggvyn och i 3D med samma grepp. Väggverktyget ritar också i 3D; Rum byter till Ritning.
- **Rutan markerar saker, aldrig väggen bakom.** I 3D ritar Shift + dra rutan (kameran skjuts med Cmd + dra): den tar
  det man ser, en möbel hel, åt höger det som ligger helt inuti, åt vänster det den rör. Ritningens ruta är som förr.
  Mät (T) mäter i 3D också.
- **Ett mått som syns går att dra och skriva.°** Ett framräknat mått ändrar det som avgör det, och raden säger vad
  som hände. Varje sort beskriver sina mått i `measuresOf`, med test för skrivkommando och grepp (ingen vy läser den än,
  steg 5 i en-sanning-per-sak). En tangent som inte
  gör något är ett fel.

3D, placering och bygge
- **3D gör allt som handlar om en sak man ser; en linje på golvet ritas uppifrån.°** Dörr, fönster och öppning sätts
  in i 3D, väggar ritas i följd, Delete och Esc som i planen. En vägg flyttas med ett pilpar vid foten. Rummets hörn,
  Dela rum, zoner, rundat planhörn, text och import går bara uppifrån. Menyns rader beskrivs en gång för alla vyer.
- **3D visar rummet som det står, och en rad i taget.°** Stängt dörrblad, slagbåge på golvet när dörren är markerad.
  En öppning ritas aldrig över väggens överkant men behåller sort och mått. Klick på vägg = väggens rad. Menyn ryms
  på skärmen: kulören en rad, två fällor (Bygg och ordna, Mer), Radera längst ner.
- **Vyn säger var handen är, en regel säger var saken hamnar.** Dra, ställa ut och ändra storlek går genom EN
  placeringsregel i alla vyer: väggen, grannen, aldrig in i något, vila på det under; raden säger vad saken stannade
  mot. En vy anropar aldrig snäpp eller krock själv (sant för plan och 3D
  i drag; väggvyn och greppen från steg 4 i en-sanning-per-sak, spärrtestet håller antalet). En rad underskåp har en bänkskiva.
- **En flytt flyttar: den vrider inte, delar inte och byter inte rum av sig själv.** Regeln får enheten, läget och
  ursprunget; till ett annat rum när handen pekar på golvet där (raden "Flyttas till …"), annars bara med Cmd. Klipp ut
  + Klistra in lägger saken där pekaren står. Regelns fil frågar aldrig vilken sort saken är. Ett flyttfel lagas som en
  lag i `tests/unit/placementLaws.test.ts` (rumsbyte: `crossRoomLaws.test.ts`) för alla sorter, aldrig som ett `if`.
- **Handen säger vad man menar, programmet gör det exakt.°** Exakthet kommer ur relationen, sedan siffran, sist
  handen. Snäppen visar sitt mål före släpp. "Rätta till" stänger små glapp inom en tolerans, med Ångra, och säger vad
  den gjorde; utanför toleransen rörs inget.
- **Lyft är en flytt, inte ett mått.°** Egen pil ovanför saken; den landar kant i kant på det under. Skivor byggs ihop
  och knuffas inte ut ur varandra. Platsbygge = skivor + lyft + "Gör till en möbel". Bara "Ställ på kant" är ett val.
- **Ett handtag per handling.** Flera markerade saker har en lyftpil över hela markeringen; delens pil kommer med
  andra klicket. En vägg med lutande eller rundad överkant är fortfarande en vägg.
- **Möbelvyn är valfri, lösa skivor är fullvärdiga.** "Visa bara möbeln" är ett filter på 3D, aldrig en egen vy:
  det dolda är borta även för snäpp och krock, och vyn har inga egna knappar (Esc). Inget föreslår gruppering av sig självt.
- **Sorten bor i biblioteket, formen på saken.°** Ett kort per sort; Form (Kantig · Rund) är en rad under Typ och
  sökningen hittar former. Realism byggs genom grammatiken, aldrig med färdiga modeller som inte går att dra om.

Kök och rumstyper
- **Köket: i nivå i funktion, aldrig i sortiment.°** Rummet först; branschens ord, fria mått, inget fabrikat. Det
  räkningsbara fylls i självt (passbit, täcksida, sockel, bänkskiva). En kontroll är geometri eller en rekommendation
  med källa, i "Se över ritningen". Köket slutar i dokument för dem som bygger, inte i en beställning.
- **Rumstypen fyller i hyllan, kontrollerna och listan.°** Ingen planerare per rum; rumstypen är ett förval, aldrig
  ett lås. Saker beskrivs med mått, sort och material, aldrig märke. Svenska regler som mängder och rekommendationer
  med källa och år, aldrig "godkänd".

Ord och disposition
- **Ordlistan:** Lägg till/Add · Lägg in/Add · Sätt in/Insert · Ta bort/Remove (går att ångra) · Radera/Delete (för
  gott) · Ändra/Edit · Markera/Select · Välj/Choose · Byt mot…/Replace with… · Detaljer/Details. Ett verb per handling,
  hålls av `tests/unit/vocabulary.test.ts` (tak som bara sänks).
- **Fakta i raden, verb i menyn.** Det saken är ändras med ett klick på värdet där den står; det man gör står i sakens
  enda meny, högst åtta rader per nivå, sällsynt under › (klick), tangenten på raden, "Senast" högst två överst.
  Gäller tabellrader och detaljpaneler också.

Pengar
- **Ekonomins fem ord:** Kundpris, Kostnad, Vinst (kundpris − kostnad), Marginal (vinst / kundpris), Påslag
  (procentsatsen på UE och material). Ordet "Resultat" används inte. En formel per ord i `shared/budgetCalc.ts`.
  Hemägaren ser aldrig Kostnad, Vinst, Marginal eller Påslag.
- **Pengar har riktning.** Kundpris (kund → firma) och Kostnad (firma → leverantör) adderas eller jämförs aldrig på
  samma rad; ordet "Spenderat" används inte. Firman: Kundpris · Kostnad · varav betalt. Kunden: Avtalat · Fakturerat ·
  Betalat. En betald order gör sina rader betalda.
- **"Resten räknas fram" hålls genom att räknandet syns,** aldrig genom påhittade siffror. Inga priser och inga timmar
  för hemägaren; firman får kronor ur sitt eget pris.

Samtalet om arbetet
- **Ritningen visar samtalet om arbetet, den äger inget eget.** En tråd per arbete; inga trådar på objekt eller rum.
  Planen markerar det som väntar på dig och släpper det när saken är avgjord, aldrig "nytt".
- **Arbetets tråd har en adress och tre läsare.** Adressen är `comments.task_id`. Firman läser allt, kunden det som
  inte är dolt för kund, hantverkaren allt om jobbet utom firmans interna. "Intern" = bara firman.
- **Hantverkaren hör där han talar.** Allt om hans jobb står under hans skrivruta; rums- och listvyn visar inget
  samtal. Hans "nytt" är "sedan du var här sist". Byggarens kort säger vem som läser; låset heter "Bara firman".
- **Ett kort följer Modulreglerna som en sida.** Arbetskortet har tre band i fast ordning: väntar på dig (försvinner
  när tomt), arbetet, samtalet (alltid sist). En länk är inte ett konto. Inget eget fält för interna anteckningar.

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

### Kodmönster och UI-fällor (hela texten med kodexempel: `docs/kodmonster-och-fallor.md`)
- **Sidlayout:** varje sida eller vy som tar över en flik har ramen `<div className="container py-4 md:py-8 …">`.
  Sticky footers spänner över containern. Jämför mot en grannsida i dator- och mobilbredd före klart.
- **Dialogbredd:** `<DialogContent size="4xl">`, aldrig `max-w-*` i className (basens `md:max-w-lg` vinner och
  klipper dialogen). Padding och höjd ändras med `md:`-prefix (`md:p-0`, `md:max-h-[…]`).
- **Knapptext som ska radbrytas:** `whitespace-normal` + `min-w-0` på BARNET (en span), inte på Button; basens
  `whitespace-nowrap` vinner annars. Verkar en utility ignorerad: kolla CSS-ordningen före `!important`.
- **Store i callbacks:** läs `useFloorMapStore.getState()` inne i callbacken, inte ett värde ur en stängning.
- **Koordinater:** `worldX = (screenX - panX) / zoom / pixelsPerMm`; `screenX = worldX * pixelsPerMm * zoom + panX`.
- **Supabase-fel:** `console.error` + `toast.error` på svenska, sedan return.
- **Shapes** (`floormap/shapes/`) implementerar `ShapeComponentProps` / `ShapeWithViewProps` i `shapes/types.ts`.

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
