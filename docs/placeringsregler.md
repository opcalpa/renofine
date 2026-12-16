# Placeringsregler: hur saker står i ett hem

Carl 16 dec 2026: "kan vi ackumulera några slags universella regler som hjälper se till att inte diskho hamnar på galna
ställen, alltså regler som vi kan anta är korrekta i 8-9 fall av 10?"

En rad per regel: vad som gäller, hur ofta det stämde på riktiga ritningar, vad appen gör och var det bor i koden.

## Så blir en regel till

1. **Kandidat.** Någon ser ett galet ställe (en skärmbild och "den ska stå där"), eller samma rättning kommer igen.
2. **Räkna den** på ritningarna i `evals/corpus/backs-facit.json` och i tabellen nedan, med ögat, innan den byggs.
   Minst åtta hem. Det som låter självklart faller ofta: se "Föll".
3. **Nivån följer siffran:**
   - **Nästan alltid (95 % eller mer), och saken är redan läst:** importen gör det själv, i importens eget Ångra-steg.
   - **8 till 9 av 10, eller appen måste lägga till något:** en fråga i "Se över ritningen", det troliga svaret först.
   - **Mindre:** ingen regel. Skriv den under "Föll", så att ingen bygger den igen.
4. **En regel rör aldrig det någon ställt eller bekräftat.** Den gäller läsningen och det som ingen svarat på.
5. **Mät före och efter:** `npx tsx evals/run-picture-import.mjs <bilder> --seeds … --things --backs` (inga modellanrop för
   de bilder som redan är frågade). Ingen sak som var rätt får bli fel.

## Gäller

Räknat 16 dec på 17 hem (7 ur mäklarbilder, 10 ur bostadsrättsföreningars, byggares och arkitekters blad), plus
Furusundsgatans två toaletter.

| # | Regel | Stämde | Vad appen gör | Var |
|---|---|---|---|---|
| 1 | En toalett har ryggen, en kortsida, mot en vägg | 32 av 32 | Ställs mot väggen bakom, även när cisternen inte lästes och skålen stod 45 cm ut | `fixtureRules.ts` |
| 2 | Skåp, garderober och vitvaror i rad har ryggen mot väggen som raden går längs | 36 av 37 rader | Raden avgör sidan, inte den närmaste väggen, och når den 30 cm bort. En ensam lång bänk har långsidan mot väggen. Undantaget: kyl och frys i en fristående rad vid en öppen spis | `fixtureRules.ts` |
| 3 | Häll och diskho har samma rygg som bänken de sitter i | 38 av 38 | Följer bänken | `fixtureRules.ts` |
| 4 | Under en häll och en diskho står ett skåp | 38 av 38 | Frågar: Ställ ett underskåp där · Det är en spis med ugn (häll). Frågar, för skåpet lästes inte | `counterFindings.ts` |
| 5 | Det finns ingen dörr bakom mitten av en skåprad | 17 av 17 hem | Raden står kvar, "Se över ritningen" föreslår Ta bort dörren först | `fixtureRules.ts`, `objectInDoorwayFindings.ts` |
| 6 | Ingenting står med ryggen i en dörr | 17 av 17 hem | Flyttas till den fria väggen bredvid, annars en fråga (14 dec) | `fixtureWall.ts` |
| 8 | En dörr är minst 50 cm bred | gäller alltid | En smalare "dörr" är felläst och flyttar ingenting | `fixtureWall.ts` |
| 9 | En diskho är högst 1,3 gånger så bred som bänken är djup; är den minst dubbelt så lång som djup är det bänken som lästs | 9 av 9 blad | Blir en bänk med en vanlig diskho där hon är ritad (ho01, ho09, ho12 rättade, inget rätt blev fel) | `sinkInCounter.ts` |
| 7 | Fläkten sitter över hällen, ugnen under, överskåpen över raden | 2 av 2 hem | Läggs in när fotona sett dem (14 dec). Räknad på för få hem | `placeByRelation.ts` |

Effekt på importen: 103 saker på 14 blad, rätt vägg bakom ryggen **70 före, 99 efter**. Ingen som var rätt blev fel.
Arkitektritningen (Furusundsgatan) användes inte när reglerna skrevs: 1 av 30 saker ändrades, till det rätta.

## Kandidater, räknade men inte byggda

| Regel | Stämde | Varför den väntar |
|---|---|---|
| Diskmaskinen står bredvid diskhon | 10 av 10 | Importen får sällan veta var den står; nyttig när fotona ser en diskmaskin som ritningen saknar |
| Kyl och frys har ryggen mot en vägg | 16 av 17 | Täcks av regel 2 |
| Tvättmaskin och torktumlare står intill varandra | 8 av 8 | Samma som diskmaskinen |
| Badkarets långsida mot en vägg | 6 av 6 | Stämmer redan i importen |

## Föll

| Lät självklart | Stämde | |
|---|---|---|
| Diskhon står under fönstret | 2 av 16 kök | Får aldrig användas för att flytta en diskho |
| Elementet sitter under fönstret | föll i det andra hemmet (14 dec) | Elementet ligger i rummets lista |
