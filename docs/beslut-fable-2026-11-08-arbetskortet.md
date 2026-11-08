# Beslut: arbetskortet har tre band, 2026-11-08

*Omdömesmodellens beslut 8 nov em, på de två blinda granskningarna av arbetets tråd (6 och 8 nov): byggaren hittade
skrivrutan först efter att ha scrollat förbi hela formuläret, Foton och "Skapad/Uppdaterad", och tvekade båda gångerna
på "Tilldela: Unassigned" bredvid "Läses av Jonas". Underlag: koden (file:line i texten) och en räkning i drift 8 nov.
Allt under "Bygget" är exekvering för arbetshästen.*

## Sammanfattning på en skärm

| # | Fråga | Beslut | Storlek |
|---|---|---|---|
| 1 | Var bor samtalet på arbetskortet? | **Kortet får Översiktens tre band, i fast ordning: det som väntar på dig, arbetet, samtalet.** Från fältets kort för arbetet (fråga, klart, timmar, köp, med sina knappar) överst och försvinner när inget väntar. Arbetets fakta i mitten. **Meddelanden sist, alltid**, med skrivrutan som kortets slut. Skapad/Uppdaterad flyttar till Relaterat. | liten |
| 2 | Hur vet byggaren vem som är på jobbet? | **En rad under titeln: "På jobbet: Jonas (via länken) · kunden ser arbetet".** Det är svaret "Tilldela" inte ger, utan att länkar blandas in bland konton. "Läses av …" vid skrivrutan står kvar: det är ögonblicket man skriver. | liten |
| 3 | Två sätt att skriva "bara firman"? | **Nej. Fältet "Interna anteckningar" tas bort.** 0 av 485 arbeten använder det, och dess hint ("bara för dig och ditt team, delas aldrig med arbetare") är ordagrant vad "Bara firman" i tråden gör. Kolumnen lämnas i schemat, tom. | borttag |

## Nuläge i koden

**Kortets ordning** (`task-details/tabs/OverviewTab.tsx:246–413`): snabbknappar för foto, tips, Beskrivning (`:89`),
rummet på planen, Checklistor (`:259`), **Interna anteckningar** (`:110–125`, bara med kostnadsrätt), Status · Prioritet ·
Tilldela · Kategori (`:269–340`), datum och framsteg (`:377–400`), Loggad tid, Foton, Relaterat, och sist Kommentarer
(`:240`, med en hårfin linje). Kommentarer visas bara om fältet är på eller tråden redan har rader
(`showField("comments", commentCount > 0)`, `:75, :413`): den som stängt av fältet ser ingen skrivruta förrän någon annan
skrivit.

**Det som väntar syns inte på kortet.** Hantverkarens fråga, hans "klart" som väntar på Godkänn, hans timmar och köp har
sina knappar i Från fältet (`FieldInboxSection`), som bor på Översikt och i planerarens panel
(`TaskConversationPanel.tsx:130`), men inte på arbetskortet. På kortet står hans fråga som en rad i tråden utan Svara-knapp
intill, och hans "klart" syns inte alls.

**Planerarens panel har redan den rätta sammansättningen** (6 nov § 2): Från fältets kort för arbetet överst, tråden med
skrivruta under (`TaskConversationPanel.tsx:130–140`). Kortet och panelen visar samma arbete; bara kortet saknar översta
bandet.

**"Interna anteckningar"** (`task_costs.internal_notes`, `taskCosts.ts:29`): **0 av 485 rader** i drift. Hint:
"Bara för dig och ditt team — delas aldrig med arbetare." Sedan 6 nov kväll finns "Bara firman" i tråden med samma gräns
(`comments.internal`). Två mekanismer, en betydelse, den ena aldrig använd.

**Drift 8 nov:** 486 arbeten, 191 med beskrivning, 10 med tråd, 18 med arbetarlänk. Kortet är ett redigeringsformulär
som används som sådant; samtalet är nytt på det.

## Besluten

### 1. Tre band i fast ordning: väntar, arbetet, samtalet

Modulreglerna (CLAUDE.md, 6 okt) gäller sidor. De gäller lika väl ett kort, för frågan är densamma: vad ska stå överst
när någon öppnar det? Svaret är inte "det man oftast ändrar" utan **det som väntar på en**, sedan **det man kom för att se
eller ändra**, sist **det man säger**.

- **Band 1, Väntar på dig:** `FieldInboxSection` i panelvariant för arbetet, samma komponent som i planerarens panel och
  på Översikt, med samma knappar (Svara, Godkänn, Inte än, köp). **Försvinner när inget väntar**, som regeln säger. Det är
  här "Jonas frågade om fogen" ska mötas, inte som en rad i tråden utan knapp.
- **Band 2, Arbetet:** som i dag minus Interna anteckningar: Beskrivning, rummet på planen, Checklistor, Status · Prioritet
  · Tilldela · Kategori, datum, framsteg, Loggad tid, Foton. Relaterat (ordrar, beroenden) och **Skapad/Uppdaterad flyttar till
  fliken Relaterat**: de är metadata, inte något man läser varje gång, och de stod i vägen för skrivrutan.
- **Band 3, Meddelanden, alltid synligt**: "Berätta något" krymper men försvinner aldrig (regeln "bara väntar får
  försvinna"). `showField`-grinden på kommentarer tas bort. Skrivrutan är kortets sista rad, där tummen är på telefonen,
  och raden "Läses av …" står kvar direkt under den.

Samma ordning i panelen och på kortet, så att det man lärt sig på ett ställe stämmer på det andra. Kundens blad
(`ClientTaskSheet`) rörs inte: kunden har inga fältkort, och tråden ligger redan sist.

### 2. "På jobbet", en rad under titeln

Båda granskarna stannade vid "Tilldela: Unassigned" när kortet samtidigt sa "Läses av Jonas". Beslutet 8 nov fm står:
en länk är inte ett konto och kommer inte in i Tilldela. Men frågan "vem är på det här jobbet?" måste ha ett svar på
kortet, och det ska stå där ögat landar:

- Under titeln, tunn text: **"På jobbet: Jonas (via länken) · kunden ser arbetet"**. Med tilldelat konto: "På jobbet: Marek
  · Jonas (via länken)". Utan någon: raden finns inte (en tom rad säger inget).
- Samma källa som "Läses av …" (`taskReadersOf`, en fråga per projekt via React Query), så de två raderna aldrig säger
  olika.
- "Läses av …" vid skrivrutan står kvar. Raden under titeln säger vem som är med; raden vid rutan säger vem som får just den
  här raden, och ändras när Bara firman slås på.

### 3. Interna anteckningar tas bort

En mekanism per betydelse. "Bara firman" i tråden är daterad, signerad och syns i samma lista som allt annat om jobbet;
fältet är en textruta som ingen fyllt i på 485 arbeten. Fältet, dess prop `showInternalNotes` och skrivningen i
`TaskEditDialog.tsx:610` tas bort. Kolumnen `task_costs.internal_notes` lämnas i schemat (tom, inget att migrera), som
`drawing_object_id` 6 nov.

## Vad som inte byggs

- Ingen ändring av Tilldela. Länkar kommer inte in där.
- Ingen autospar eller ändring av fotknappen "Uppdatera arbete". Tråden postar direkt och säger det med sin egen knapp;
  att formuläret sparas med foten är kortets sak, inte samtalets. Toasten som täcker foten är ett eget småfynd.
- Kundens blad rörs inte.
- Ingen ny tabell eller kolumn.

## Bygget (arbetshästen, kort `job-card-three-bands-2026-11-08`)

1. **`OverviewTab`:** band 1 `<FieldInboxSection projectId taskId variant="panel" enabled />` överst (hooken
   `useFieldInbox(projectId)` i kortet, som panelen); band 3 Meddelanden alltid, `showField("comments", …)` bort;
   Skapad/Uppdaterad-chipsen till `RelatedTab`; `internalNotesSection`, `showInternalNotes` och `internal_notes` i
   payloaden bort (`TaskEditDialog.tsx:610, :796`, `types.ts:43`, `taskCosts.ts:29–50`).
2. **Raden "På jobbet"** i kortets header (`TaskEditDialog` header, `:118–122`): ny liten komponent på `taskReadersOf` +
   tilldelat konto, delad query-nyckel med `TaskReadersLine`.
3. **e2e** på slängprojekt med arbetarlänk: hantverkaren ställer en fråga (`worker-send-message`); byggaren öppnar kortet
   och ser frågan **överst** med Svara innan Beskrivning; svaret från kortet blir barn till frågan (`parent_comment_id`) och
   kortet överst försvinner; Meddelanden syns med 0 rader; "På jobbet: Jonas (via länken)" under titeln; fältet Interna
   anteckningar finns inte. `task-thread-one-address` och `worker-hears-where-he-speaks` står.
4. **Blind granskning**, två önskningar: "Jonas frågade om fogen. Svara honom från arbetskortet." och "Skriv till Jonas från
   arbetskortet att han ska komma 07 i morgon." Målet är nått när ingen av dem kräver att man scrollar förbi formuläret
   för att hitta vägen, och granskaren kan säga vem som är på jobbet utan att gissa.
