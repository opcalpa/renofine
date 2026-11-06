# Beslut: arbetets tråd har en adress och tre läsare, 2026-11-06

*Omdömesmodellens beslut 6 nov, kväll, på fyndet ur bygget av "samtalet i ritningen": det byggaren skriver på
arbetskortet når inte hantverkaren. Underlag: koden (file:line i texten), RLS i drift (`user_can_view_comment`)
och en räkning i `comments` 6 nov. Allt under "Bygget" är exekvering för arbetshästen.*

## Sammanfattning på en skärm

| # | Fråga | Beslut | Storlek |
|---|---|---|---|
| 1 | Varför når inte byggarens meddelande hantverkaren? | **Tråden har två adresser.** Byggarens kort skriver `task_id`, kundens blad skriver `entity_type/entity_id`, hantverkaren läser bara den andra. Beslut: **en adress, `task_id`**; tvillingen fylls i av skrivaren tills alla läser rätt. | liten |
| 2 | Vem läser vad i ett arbetes tråd? | **Tre läsare, en regel var.** Firman läser allt. Kunden läser det som inte är dolt för kund. Hantverkaren läser allt om jobbet utom firmans interna. "Intern" betyder **bara firman**: varken kunden eller hantverkaren. | en kväll |
| 3 | Räcker en flagga? | **Nej.** `visible_to_client` bär i dag två betydelser (hantverkarens ord döljs för kund; firmans interna döljs för kund). En kolumn `internal` skiljer dem; ingen ny tabell. | migration |

## Nuläge i koden

**Två adresser till samma tråd.**
- Byggarens arbetskort (`task-details/tabs/OverviewTab.tsx:240`) och planerarens panel (`TaskConversationPanel`)
  skriver `task_id` (`CommentsSection.tsx:465`) och läser `.eq("task_id")` (`:347`).
- Kundens arbetsblad (`ClientTaskSheet.tsx:246`) går in med `entityId/entityType="task"`: skriver `entity_type` +
  `entity_id`, utan `task_id`, och läser `.eq("entity_id")`.
- Hantverkarens funktioner skriver **båda** (`worker-send-message/index.ts:183–190`, kommentaren där säger varför:
  byggarens kort hittade inte hans fråga). `worker-send-report:656` likaså.
- Hantverkaren läser bara `entity_type = 'task'` (`get-worker-data/index.ts:628–636`), och svaren som barn till dem.

**Följden, per riktning:**
- Byggaren skriver på arbetskortet → **hantverkaren ser det inte**, kunden ser det inte.
- Kunden skriver på sitt blad → **byggarens kort visar det inte**; hantverkaren ser det.
- Hantverkaren skriver → alla ser det (båda adresser). Byggarens svar på hans fråga når honom (barn till hans rad).

**RLS är redan rätt för kunden.** `user_can_view_comment` (migration 20260517110000) tar båda adresserna och
släpper en delad användare bara till `visible_to_client = true`. Kundens blad läser genom RLS. Hantverkaren läser
genom servicenyckeln i `get-worker-data`, **utan** filter på `visible_to_client`.

**Låset bär två betydelser.** "Markera intern" (`CommentsSection.tsx:1160`, hint "syns inte för kund eller delade
användare") sätter `visible_to_client = false`. Hantverkarens egna rader sätts också `false`, så att hans ord inte
hamnar i kundens flöde (`worker-send-message:202`). Samma flagga säger alltså "firmans interna" och "hantverkarens,
inte kundens". Därför kan hantverkaren inte filtreras på den utan att tappa sina egna meddelanden.

**Drift 6 nov:** 3 rader med bara `task_id`, 4 med bara `entity`, 11 med båda; 32 rader `visible_to_client = false`.
Få rader, men mekanismen är felet, och den växer med varje meddelande.

## Besluten

### 1. En adress: `task_id`

En tråd per arbete (6 nov § 1) kräver en adress. `task_id` är den: en riktig nyckel med cascade, index och en
RLS-gren som redan finns. `entity_type/entity_id` är tvillingen från före kommentarsystemet och lever kvar i
hantverkarens läsare och kundens blad.

- Varje skrivare sätter `task_id` **och** `entity_type = 'task', entity_id = task_id`, så att inget som läser
  tvillingen går sönder under övergången. `CommentsSection` som får `entityType="task"` behandlar det som `taskId`.
- Varje läsare läser `task_id`. `get-worker-data` byter till `task_id IN (…)`.
- Backfyll en gång, idempotent: `task_id` från `entity_id` där den saknas (4 rader), tvillingen från `task_id` där
  den saknas (3 rader).

### 2. Tre läsare, en regel var

| Läsare | Ser | Regel |
|---|---|---|
| Firman (ägare och medlemmar som får ändra) | allt i tråden | RLS `user_owns_project` / access, som i dag |
| Kunden (delad, får se Arbeten) | det som inte är dolt för kund | RLS `visible_to_client = true`, som i dag |
| Hantverkaren (länk) | allt om jobbet utom firmans interna, plus sina egna rader | `internal = false` i `get-worker-data` |

**"Intern" betyder bara firman.** Varken kunden eller hantverkaren. En rad hantverkaren borde sett kan skickas
igen; en rad han inte borde sett går inte att ta tillbaka. Hantverkare med konto är redan "delade användare" och
utestängda av RLS, så länk-hantverkaren får samma gräns. Låsets hint byter till: "Intern: bara firman ser den,
varken kunden eller hantverkaren."

Ett vanligt meddelande på arbetskortet går alltså till **alla på jobbet**: hantverkaren och den kund som får se
Arbeten. Vill firman säga något bara till hantverkaren svarar den på hans rad (svaret är redan dolt för kund,
`FieldInboxSection.tsx:176`). Två lägen, inte tre: "alla på jobbet" och "bara firman".

### 3. En kolumn, inte en tolkning

`comments.internal boolean NOT NULL DEFAULT false`. Låset sätter `internal = true` **och** `visible_to_client =
false` (kundens RLS rörs inte). Hantverkarens funktioner lämnar `internal = false`. Backfyll: `internal = true`
där `visible_to_client = false AND parent_comment_id IS NULL AND report_id IS NULL AND intent IS NULL AND
author_display_name NOT LIKE '%(worker)%'` (firmans egna låsta rader; svar och fältets rader är inte interna).

Alternativet, att gissa "intern" ur författare och intent, är just den sortens tolkning som gav två adresser.

## Vad som inte byggs

- Ingen tredje publik ("bara hantverkaren"). Svaret på hans rad är den vägen.
- Ingen ändring av kundens RLS. Den är rätt.
- Inga notiser. Hantverkaren ser meddelandet nästa gång han öppnar sin sida, som i dag.

## Bygget (arbetshästen, kort `task-thread-one-address-2026-11-06`)

1. **Migration** (idempotent): kolumnen `internal`; backfyll `task_id` ↔ tvillingen; backfyll `internal` enligt § 3.
2. **`CommentsSection`:** `entityType="task"` → `taskId`; insert sätter `task_id` + tvillingen; låset sätter
   `internal` + `visible_to_client = false`; hinten enligt § 2. `ClientTaskSheet` skickar `taskId`.
3. **`get-worker-data`:** uppdrag och svar läses på `task_id` med `internal = false`; egna rader via `report_id`
   som i dag. Driftsätt med `npm run deploy:fn -- get-worker-data`.
4. **e2e** på ett slängprojekt med arbetarlänk: byggaren skriver på arbetskortet → raden finns i hantverkarens
   data; byggaren skriver Intern → saknas där och i kundens blad; kunden skriver på sitt blad → syns på byggarens
   kort och i planerarens panel. Nattprovets kort "Samma kommentar visas två gånger i Meddelanden" kontrolleras mot
   detta: två adresser kan ha gett två rader.
5. Blind granskning: "Skriv till Jonas från arbetskortet att han ska komma 07 i morgon, och se att han får det."
