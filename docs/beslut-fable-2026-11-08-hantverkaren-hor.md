# Beslut: hantverkaren hör där han talar, 2026-11-08

*Omdömesmodellens beslut 8 nov på den blinda granskningen av "arbetets tråd" (6 nov kväll): byggarens rad nådde Jonas,
men bara i listvyn bakom en ikon utan ord; i rumsvyn, där han landar, syntes ingenting, och granskaren trodde först att
raden inte kommit fram. Underlag: koden (file:line i texten), RLS och realtidspubliceringen i drift, en räkning i
`comments` och `worker_access_tokens` 8 nov, och granskarens rapport (kortet `task-thread-one-address-2026-11-06`, Läge).
Allt under "Bygget" är exekvering för arbetshästen.*

## Sammanfattning på en skärm

| # | Fråga | Beslut | Storlek |
|---|---|---|---|
| 1 | Var ser hantverkaren det byggaren skriver? | **På ett ställe: under sin skrivruta, över instruktionerna, oavsett vy.** "Mina meddelanden" blir **Meddelanden**: allt som sagts om hans jobb, båda riktningar, nyast överst, arbetets namn på varje rad. Rums- och listvyn är instruktionerna och visar inget samtal. Listvyns "Meddelanden (1)" per arbete och dess andra skrivruta tas bort. | en kväll |
| 2 | Ska något markeras som nytt? | **Ja, för hantverkaren: "sedan du var här sist".** Länken är en person, och servern vet redan när den öppnades (`last_accessed_at`). Ingen lässtatus, inget nytt bord: raderna efter förra besöket får ett tunt "ny" och kortet säger "2 nya sedan i går". Byggarens sida behåller 6 nov § 2: "väntar", aldrig "nytt". | liten |
| 3 | Varför skickade byggaren i blindo? | **Kortet säger vem som läser, före man skriver.** En rad under skrivrutan: "Läses av Jonas och kunden", "Läses av Jonas", eller "Ingen hantverkare eller kund på arbetet än: bara firman läser". Låset heter vad det gör: **Bara firman**. Jonas kommer inte in i "Tilldela": länken är ingen användare, och två mekanismer för en sak är felet från 6 nov. | liten |
| 4 | Realtid? | **Den finns inte, så koden som lovar den tas bort.** Prenumerationen i `WorkerView.tsx:181` når aldrig en riktig hantverkare: han är anonym och `comments` har ingen anonym läsregel utom demot. Ärligt är: han ser raden när han öppnar sidan, med "ny" på. Notiser till telefonen väntar på en riktig hantverkare, som 6 nov § 4. | borttag |

## Nuläge i koden

**Samtalet ligger på tre ställen hos hantverkaren, och han landar på det tomma.**
- Rumsvyn är standard (`WorkerView.tsx:89`, `"rooms"`). Dess arbetsrad (`RoomInstructionCard.tsx:366`, `TaskSection`) visar
  beskrivning, bilder och checklista. `RoomTask` bär `messages` (`room-instructions/types.ts:66`,
  `groupWorkerTasksByRoom.ts:55`) men ingen rad ritar dem. Datan åker med, ingen ser den.
- Listvyn (`WorkerTaskCard.tsx:543–560`) har "Meddelanden (N)" med bubblor och en egen skrivruta per arbete
  (`:607–613`, "one mechanic to learn"). Det är enda stället byggarens rad syns.
- Överst, under skrivrutan, står "Mina meddelanden" (`MyThreadCard.tsx`, `WorkerView.tsx:486`): det hantverkaren själv
  skickat (`get-worker-data/index.ts:906`, via `report_id`) med byggarens svar under. Byggarens egna rader, de som inte är
  svar, finns inte där.

**Växlaren är två ikoner utan ord** (`WorkerView.tsx:381–396`, Layers och List). Granskaren hittade meddelandet genom att
prova den omärkta ikonen.

**Realtiden är död kod.** `WorkerView.tsx:181–240` prenumererar på `comments` INSERT med filtret `entity_type=eq.task`.
Hantverkaren är inloggad som ingen (anon). Läsreglerna på `comments` i drift: "Anyone can view public demo comments"
(`is_public_demo_project`) och "Users can view comments" (`user_can_view_comment`, kräver konto). Realtid följer RLS, så
en riktig hantverkare får aldrig en rad den vägen. Hade han fått det hade filtret släppt igenom firmans interna rader,
eftersom det inte tittar på `internal`. Tabellen ligger i `supabase_realtime`.

**Servern vet när länken öppnades.** `get-worker-data/index.ts:143–147` skriver `last_accessed_at` vid varje laddning
(inte vid återöversättning, `:119`). Fältet används inte för något hantverkaren ser.

**Byggarens skrivruta säger inget om läsaren.** Beskrivningen har raden "Visible to everyone in the project, including
invited workers" (`en.json:1259`), kommentarsfältet har bara "Mark internal" (`en.json:2356`) med en hint som syns först
när man klickar. "Tilldela" listar konton; Jonas är en länk (`worker_access_tokens`), inte ett konto, så han står inte där.

**Drift 8 nov:** 15 arbetarlänkar, 14 öppnade någon gång, 3 de senaste 30 dagarna. 30 rader från hantverkare (25 senaste
30 dagarna, nattprovets). **3 rader från byggare till arbeten med arbetarlänk, någonsin.** Vägen byggare → hantverkare
har alltså inte funnits förrän 6 nov; nu finns den, men hamnar där han inte tittar.

## Besluten

### 1. Samtalet bor på ett ställe: där han talar

Hantverkarens sida har en mekanik för att säga något: skrivrutan överst (`WorkerComposer`, "The one place a worker says
anything about the day"). Det man hör ska stå där man talar. Därför:

- **"Mina meddelanden" blir "Meddelanden"**: alla rader om hans jobb, nyast överst. Hans egna rader som i dag, med
  byggarens svar under. Byggarens egna rader som egna poster: "Marek · Kakelsättning badrum · i går 23:49" och texten,
  översatt med "Visa original" som i dag. Samma lista, en hårfin linje mellan raderna, inga bubblor ("Gör inget fult").
- **Rums- och listvyn visar inget samtal.** De är instruktionerna: vad som ska göras var. Listvyns "Meddelanden (N)" och
  skrivrutan per arbete tas bort; `tasks[].messages` lämnar svaret från `get-worker-data` (död data i rumsvyn, dubblett i
  listvyn). Granskaren: "varje arbete har en egen komplett skrivruta plus en överst, mycket upprepning på en telefon".
  Skrivrutan överst väljer arbete redan (`tasks`-listan i composern). Visar en riktig hantverkare att han vill skriva
  nerifrån checklistan tar vi tillbaka en kort väg dit, inte en andra skrivruta.
- **Oavsett vy.** Kortet ligger ovanför växlaren mellan rum och lista, så vyn avgör bara hur instruktionerna visas.
  Växlaren får ord under ikonerna: **Rum** och **Lista**.
- **Tomt kort försvinner**, som i dag (`MyThreadCard` returnerar null): det finns inget att krympa till förrän någon sagt
  något.

Det här är 6 nov § 1 sett från hans sida: tråden per arbete läses från ett ställe till, och ritningen, kortet eller
listan äger inget eget.

### 2. "Sedan du var här sist", inte läst/oläst

6 nov § 2 sa nej till "nytt" på byggarens sida, eftersom servern inte vet vad någon läst: flera personer, flera
apparater, lässtatus bara i `localStorage`. Hantverkaren är annorlunda: **länken är en person**, och servern skriver redan
när den öppnades. Det är inte lässtatus, det är ett besök, och det räcker:

- `get-worker-data` skickar `previousVisitAt` (värdet av `last_accessed_at` innan laddningen skriver över det).
- Rader från andra än honom, skapade efter `previousVisitAt`, får ett tunt **ny** i marginalen, och kortets rubrik säger
  "Meddelanden · 2 nya sedan i går" (eller "sedan 3 nov"). Första besöket: inget "ny", allt är nytt och ingenting är det.
- Hans egna rader märks aldrig.
- Märket försvinner vid nästa laddning, för då har han varit här. Det är sant på det sätt "oläst" inte skulle vara.

Byggarens sida rörs inte: där står "väntar på dig" som 6 nov.

### 3. Kortet säger vem som läser, före man skriver

Granskaren skrev i blindo: "Tilldela" visade bara Unassigned, inget sa vem som ser kommentarerna. Mekanismen finns
(tre läsare, 6 nov kväll § 2); det som saknas är att den syns.

- **En rad under skrivrutan på arbetets kort**, räknad ur datan: arbetarlänkar med arbetet i `assigned_task_ids` (inte
  återkallade, inte utgångna) och delade användare som får se Arbeten (`isClient` i `useProjectPermissions`).
  - "Läses av Jonas och kunden" · "Läses av Jonas och Piotr" · "Läses av kunden"
  - Ingen: **"Ingen hantverkare eller kund på arbetet än: bara firman läser."** Det är raden som hade sparat granskaren
    tvekan, och den säger samtidigt vad som saknas.
  - Låset på: "Bara firman läser den här."
- **Låset heter vad det gör: "Bara firman."** Inte "Markera intern" (UI-regeln 14 okt: säg vad som händer). Hinten från
  6 nov kväll står kvar bakom ⓘ.
- **Jonas kommer inte in i "Tilldela".** Tilldela är ett konto som äger arbetet i appen; länken är en inbjudan att läsa och
  rapportera. Lägger vi länkar i Tilldela har vi två sorters tilldelade med olika rättigheter under samma ord. Hans namn
  står på "Läses av"-raden, det är där frågan ställdes.
- **Den egna raden visas som den skrevs.** Granskaren såg sin svenska mening på engelska ("kaklet" → "wall tiles").
  Översättning är för läsaren, aldrig för författaren: en rad med `created_by_user_id` = jag visas i original, oavsett
  gränssnittsspråk. Andra läsare får den översatt som i dag.

### 4. Realtiden tas bort, och tiden skrivs på hans språk

- Prenumerationen i `WorkerView.tsx:181–240` tas bort. Den lovar något som inte händer, och skulle den börja hända
  (en anonym läsregel) skulle den läcka interna rader. Det som gäller är 6 nov kväll "Inga notiser": han ser raden när han
  öppnar sidan, nu med "ny" på. Notiser till telefonen byggs när en riktig hantverkare finns att prova med (6 nov § 4).
- Tider på hans sida skrivs i hans språk (`i18n.language`), inte webbläsarens (`toLocaleTimeString([], …)` i
  `WorkerTaskCard.tsx:596` gav "11:49 PM" på en svensk sida). `MyThreadCard` gör redan rätt (`:49`).

## Vad som inte byggs

- Ingen lässtatus och ingen kvittens tillbaka till byggaren ("Jonas har sett"). "Sedan sist" är hans, inte firmans.
- Inga notiser (SMS, push). Väntar på en riktig hantverkare.
- Ingen skrivruta per arbete och ingen tråd i rumsvyn. En plats att tala, en plats att höra.
- Inga länkar i "Tilldela".
- Avsändaren hos hantverkaren är personens namn, som i dag. Firman är sidans rubrik (projektet).

## Bygget (arbetshästen, kort `worker-hears-where-he-speaks-2026-11-08`)

1. **`get-worker-data`:** `thread` = hans egna rader (via `report_id`, som i dag) + byggarens egna rader på `task_id`
   (`internal = false`, `parent_comment_id is null`, inte `(worker)`), utan dubbletter (samma id kan komma båda vägarna),
   nyast överst, med `authorName`, `taskTitle`, `isMine`; svaren under som i dag. Nytt fält `previousVisitAt`.
   `tasks[].messages` bort ur svaret. Driftsätt med `npm run deploy:fn -- get-worker-data`.
2. **Hantverkarens sida:** `MyThreadCard` → "Meddelanden" med båda sorters rader, "ny" ur `previousVisitAt`, rubrikens
   räkning. Bort: "Meddelanden"-sektionen och skrivrutan i `WorkerTaskCard`, `messages` i `room-instructions/types.ts`
   och `groupWorkerTasksByRoom`, realtidsprenumerationen. Växlaren får orden Rum och Lista. Tider via `i18n.language`.
   Ägarens förhandsvisning (`WorkerInstructionsView`, `WorkerInvitePreview`) använder samma komponenter och följer med.
3. **Byggarens kort (`CommentsSection` i arbetskontext):** raden "Läses av …" ur `worker_access_tokens` + delade med
   `isClient`; låset heter "Bara firman"; den egna raden i original.
4. **e2e** på slängprojekt med arbetarlänk: byggaren skriver på kortet; kortet visar "Läses av Jonas"; Jonas sida visar
   raden i Meddelanden **utan att byta vy**, märkt ny när `previousVisitAt` är äldre; en rad med Bara firman saknas; hans
   egen fråga och svaret står kvar som i `worker-thread-round-trip` (testid `worker-thread`, `worker-thread-reply`).
5. **Blind granskning**, två roller i samma körning: byggaren "Skriv till Jonas från arbetskortet att han ska komma 07 i
   morgon", sedan Jonas "Du är Jonas. Öppna din länk och berätta vad byggaren skrev." Målet är nått när Jonas svarar
   utan att ha klickat på något.
