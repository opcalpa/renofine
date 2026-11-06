# Beslut: samtalet om arbetet i ritningen, 2026-11-06

*Omdömesmodellens beslut 6 nov på Carls fråga: "från arbetskortet kan man följa arbetet in i ritningen,
men väl inne i ritningen vill man väl kunna följa och svara på uppgifter och kommentarer också?" Underlag:
koden (file:line i texten) och en räkning i drift 6 nov. Allt under "Bygget" är exekvering för arbetshästen.*

## Sammanfattning på en skärm

| # | Fråga | Beslut | Storlek |
|---|---|---|---|
| 1 | Ska man kunna följa och svara på arbeten och kommentarer inne i ritningen? | **Ja, men ritningen visar samtalet om arbetet, den äger inget eget.** En tråd per arbete, läst från arbetskortet, Från fältet eller ritningen. Inga trådar på objekt eller rum. | en kväll |
| 2 | Vad markeras på planen? | **Det som väntar på dig**, inte "nytt": en rapport ingen svarat på, en fråga utan svar, ett "klart" som inte godkänts. Prick + marginalnot i instruktionernas ritspråk, försvinner när saken är avgjord. | i samma kväll |
| 3 | Telefonen? | **Att svara är att granska.** Samma kort i halvbladet, inga ritverktyg. | liten |
| 4 | Hantverkarens ritning? | **Senare.** Hans plan visar byggarens svar vid platsen när en riktig hantverkare finns att prova med. Ingen ny skrivruta hos honom. | parkerad |

## Nuläge i koden

**Länken från arbetet in i ritningen finns.** `TaskRoomOnPlan.tsx:74` sätter `setPendingFocusRoomId(roomId)` och
går till planeraren; arbetets rum är `tasks.room_ids`. Objekt på planen kan bära ett arbete
(`floor_map_shapes.task_id`, `room_items.task_id`).

**Inne i ritningen finns tre trådar som inte hänger ihop:**
- Objektets tråd: `ObjectDetailsPanel.tsx:361` räknar `comments.drawing_object_id`, väggvyn öppnar
  `InlineCommentPopover` (`RoomElevationView.tsx:4120`) med blå pratbubbla på ritytan.
- Rummets tråd: fliken Kommentarer i Rummets sida (`RoomDetailFormV2.tsx:220`, `entityType="room"`).
- Arbetets tråd: arbetskortet och kundens arbetsblad (`entityType="task"`), plus Från fältet.

**Arbeten i rummet säger bara fakta.** `RoomJobsRow.tsx` listar arbetena med status och pris. Ingen rad går att
öppna, inget av arbetets samtal syns.

**Samtalet med fältet ligger redan i en tabell.** `worker-send-report/index.ts:656` skriver rapporten som en rad i
`comments` med `report_id` (och `task_id` när den gäller ett arbete, `:330`). Byggarens svar i Från fältet är ett
barn med `parent_comment_id` (`FieldInboxSection.tsx:162`). Tråden per arbete finns alltså, den visas bara inte
från ritningen.

**Oläst finns bara i webbläsaren.** `useNotifications.ts:18–39` håller lästa id:n i `localStorage`. Ingen
serversida vet vad någon sett. `comments.is_resolved` finns.

**Instruktionerna har ett ritspråk.** `callouts.ts` är en ren läsare (`instructionsOf`) och en layout
(`layoutCallouts`): prick på det noten gäller, streckad linje, text i marginalen, aldrig text på ritningen,
numrerad lista över åtta. Byggd för att delas av plan, väggvy och hantverkarens vy.

**Drift 6 nov, alla projekt:** 60 kommentarer. **0 på objekt i ritningen, 0 på rum.** 15 på arbeten, 22 ur
fältrapporter (varav 4 svar), 17 på projekt, 12 på offerter. Två av tre trådar i ritningen har aldrig använts.

## Besluten

### 1. Ritningen visar samtalet om arbetet, den äger inget eget

Ett arbete är det som blir gjort, godkänt och betalt. Det är arbetet någon rapporterar om, frågar om och svarar
om. Platsen (rummet, skåpet, väggen) är adressen för det som sägs, inte ägaren av samtalet. Därför:

- **En tråd per arbete.** Samma rader i `comments` med `task_id`, läst från tre håll: arbetskortet, Från fältet och
  ritningen. Ett svar skrivet i ritningen är ett svar i arbetets tråd, ingenting annat.
- **Inga trådar på objekt eller rum.** Noll användning på fyra månader bekräftar vad modellen säger: ingen pratar
  med ett skåp. Objektets eget "Kommentera" och väggvyns blå bubbla tas bort; rummets flik Kommentarer tas bort.
  Det som ska stå vid en plats utan att vara ett samtal är redan **Instruktion** (`shape.notes`), och den finns.
- **Kommentera från en plats = kommentera dess arbete.** Markerat objekt eller rum med ett arbete: "Skriv till
  arbetet" öppnar arbetets tråd. Flera arbeten: välj vilket. Inget arbete: raden finns inte; där finns Instruktion
  och "Arbeten i rummet".
- **En grind, inte två.** Hemägaren ser arbetets tråd genom `visible_to_client`, som i dag. En platstråd hade
  behövt en egen grind, och det är så läckor uppstår.

### 2. Planen markerar det som väntar på dig, inte det som är nytt

"Nytt" kräver att servern vet vad du läst, och det vet den inte (`localStorage`). Att bygga lässtatus nu är ett
eget projekt för en fråga ingen ställt. Modulreglerna i CLAUDE.md har redan svaret: **Väntar på dig** syns när
något väntar och försvinner när det är avgjort. Samma sak på planen:

- **En markering per arbete** som har något oavgjort: en rapport utan svar, en fråga (`intent`) utan barn, ett
  "klart" som väntar på Godkänn/Inte än, ett köp att godkänna. Den sitter på arbetets rum (`tasks.room_ids`), på
  ett objekt om arbetet sitter på ett (`room_items.task_id`, `floor_map_shapes.task_id`).
- **I instruktionernas ritspråk.** Prick + streckad linje + not i marginalen via `layoutCallouts`, samma
  numrering över åtta. Noten säger vem, när och vad: "Jonas i går: kaklet bakom WC:n är sprucket · Svara". Inga
  fyllda bubblor, inga färgade ikoner på ritytan (CLAUDE.md "Gör inget fult").
- **Markeringen försvinner när saken är avgjord**, inte när någon tittat. Svaret, Godkänn eller Inte än stänger
  den, från vilken av de tre vyerna som helst.
- **Klick öppnar arbetets kort i planerarens panel**, där Objektdetaljer bor (`FloorMapEditor.tsx`): överst Från
  fältets rad för arbetet med sina knappar (samma komponent som i Översikt), under den tråden med skrivruta
  (`CommentsSection` med `entityType="task"`). Man lämnar inte ritningen för att svara.
- **Arbeten i rummet blir dörren.** Varje rad i `RoomJobsRow` går att öppna till samma panel, med en kort
  markering när något väntar. Raden slutar vara bara fakta.

### 3. Att svara är att granska: telefonen får samma kort

"Mobilen granskar, datorn ritar" (20 okt) står. Att läsa en rapport, godkänna och svara är granskning. Samma
panel i telefonens halvblad, markeringen i samma ritspråk, inga ritverktyg. Det är på telefonen byggaren står
när Jonas skriver.

### 4. Hantverkarens ritning väntar

Hantverkaren har en mekanik: han rapporterar från arbetskortet (548cfdb2, "one mechanic to learn"). Hans plan
(`WorkerPlanSheet`) visar var han ska göra vad. Byggarens svar vid platsen hör dit, i samma marginalnoter, utan
skrivruta. Men det byggs när en riktig hantverkare finns att prova med (fältkortet är parkerat av samma skäl).
Steg 1–3 ändrar inte hans vy.

## Vad som inte byggs

- Ingen lässtatus på servern. Markeringen är tillstånd, inte "sett".
- Ingen ny tabell, ingen ny kolumn. `comments` med `task_id`, `report_id`, `parent_comment_id`, `is_resolved`
  räcker.
- Ingen tråd på objekt, rum eller vägg. Det som fanns tas bort.
- Inget för hemägaren utöver det `visible_to_client` redan ger. Hemägarens "att godkänna" är ÄTA och offert, inte
  fältrapporter, och har sina egna brickor.

## Bygget (arbetshästen, kort `plan-shows-the-work-conversation-2026-11-06`)

1. **Panelen:** arbetets kort i planerarens panel = Från fältets rad för arbetet + `CommentsSection(task)`. Dörrar:
   raderna i Arbeten i rummet, och "Skriv till arbetet" på markerat objekt/rum med arbete.
2. **Markeringarna:** ren läsare `waitingOf(tasks, comments)` bredvid `instructionsOf`, samma `layoutCallouts`.
   Klick = panelen i steg 1. Försvinner när saken är avgjord.
3. **Telefonen:** samma panel i halvbladet.
4. **Städningen:** objektets Kommentera, väggvyns `InlineCommentPopover` och rummets flik Kommentarer bort.
   `drawing_object_id` lämnas i schemat (tom, inget att migrera).
5. **Blind granskning:** "Jonas skrev att kaklet bakom WC:n är sprucket. Svara honom från ritningen." e2e: en
   rapport utan svar ger en markering på rummet; svaret från panelen hamnar i arbetets tråd (`parent_comment_id`)
   och markeringen försvinner; samma svar syns i Från fältet och på arbetskortet.

Ordningen är vald så att steg 1 ensamt är värt något (Arbeten i rummet går att öppna) och steg 2 syns i scenen
på startsidan utan att Kundvyn eller ekonomin rörs.
