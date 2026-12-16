# Alternativ: flera versioner av samma hem (Fable 5.2, 16 dec 2026)

Status: förslag, väntar på Carls ja. Inget är byggt.

- **Action:** en ritning kan ha alternativ, bredvid på samma yta eller på en egen plan. Ett av dem gäller.
- **Goal:** Carl kan rita ett nytt kök bredvid originalet utan att rumslista, mängder, foton eller arbetskort ändras, och byta
  vilket som gäller med ett tryck.
- **Evidence:** Carl 16 dec om Gotlandsgatan ("ETT projekt jag spånar och skissar på"). Krocken nedan är läst i koden, ej provad.
- **Measure:** Carl ritar kök B på Gotlandsgatan; rumslistan har lika många rum före och efter; han byter fram och tillbaka.
- **Plan B:** används bara ett av de två sätten efter en månad, göms det andra.

## Vad som händer i dag
| Gör | Händer | Var |
|---|---|---|
| Kopia bredvid på samma plan | Nya rum i projektet: två Kök, två Hall. Mängderna räknas dubbelt | `clipboard.ts` tar bort `roomId`, `roomsWithoutRow` skapar rader |
| Kopia på en ny plan | **Värre.** Kopians Kök tar över projektets Kök via namnet, och skriver sina mått över det. Två ritningar skriver samma rum, den som ändrades sist vinner | `fetchUnplacedRooms` får bara rummen på den öppna planen |
| Sedan ta bort rummet i kopian | Det riktiga rummets ritade mått töms, eller så raderas rummet ("ta bort båda") | `clearDrawnRoomRow`, `RoomShapeDeletionDialog` |
| Öppna Översikt | Bandet visar planen med flest delar ritade, alltså gärna kopian | `fetchPlanPreviews` |

## Regeln
**Ett rum i projektet har högst en ritad form som gäller. Alla andra former av rummet är alternativ: de läser rummet men skriver
aldrig till det.** (Carls egen formulering: "1 representation aktiv i taget".)

Kopplingen sitter på formen, inte på planen. En rumsform har antingen `roomId` (gäller) eller `alternativeOf` (samma rum,
alternativ). Skäl:
- De två arbetssätten blir samma sak. Det spelar ingen roll om kopian står bredvid eller på en egen plan.
- Allt som i dag letar upp ett rum via `roomId` (Översikt, arbetskort, hantverkarens karta, offerten, listan) hittar fortfarande
  exakt en form, utan att ändras. Glömmer vi en plats visar den originalet, aldrig en dubblett.

Övervägt och fallet:
- *Alternativ som en inställning på planen:* klarar inte två versioner på samma yta.
- *Versioner (A, B, C):* de är fryst historik bakåt i tiden. Ett alternativ ska gå att rita vidare på.
- *Eget projekt:* Carl nej. Ett projekt är ett hem man funderar på.

## Vad som följer med
| Sak | I alternativet | När alternativet börjar gälla |
|---|---|---|
| Rummets namn och typ | Samma rum, visas likadant | Oförändrat |
| Foton, Före, inspiration | Samma, syns från båda. Kopieras aldrig | Oförändrat |
| Väggar, dörrar, möbler, skåp | Egna, ändras fritt | Följer med |
| Kulör, golv, kakel | Egna, ligger bara på ritningen | Skrivs till rummet |
| Mått och mängder | Egna, visas i alternativet, räknas inte i projektet | Rummets mått och mängder räknas om |
| Arbeten, kommentarer, budget | Hör till rummet. Alternativet skapar inga | Ligger kvar. Skickade offerter ändras aldrig |
| Rummets lista (spis, diskho, uttag) | Skapar inga poster | Samma sak byter form i posten; nya läggs till; det som saknas blir kvar i listan som "inte på ritningen" och räknas upp före bytet |

Det sista är det svåra. Därför minns varje kopierad del vad den kopierades från (`copiedFrom`). Det ger både bytet och, senare,
jämförelsen: `planDiff` finns redan och parar delar på id.

## Så ser det ut
- **Planlistan:** ⋯ på raden med Byt namn · Skapa en kopia · Ta bort. Kopian heter "Plan 1 – alternativ B" och öppnas direkt.
  Förvalet är alternativ, eftersom det är ofarligt: det skriver inget. Vill man rita en annan våning trycker man "Det här är en
  annan våning", och då får rummen egna rader.
- **Samma yta:** markera allt, kopiera, klistra in. Innehåller kopian alla rum på planen blir den ett alternativ. Runt den ritas en
  hårfin ram med namnet "Alternativ B". Det man ritar i ramen hör till alternativet.
- **Ett enda kopierat rum** blir ett nytt rum, som i dag (så ritar folk sovrum två). Raden säger "Nytt rum · Gör till alternativ".
- **I ramen och överst på en alternativ plan:** "Alternativ B · räknas inte i projektet · Använd det här".
- **Använd det här** säger före bytet vad som händer: "Rumslistan, mängderna och arbetskorten räknar på Alternativ B. Det som
  gällde blir Alternativ A och ligger kvar." Går att ångra. Inget raderas.
- Ordet är **Alternativ**, inte förslag: "förslag" betyder redan mottagarens ändringar på en delad ritning.

## Ordning
0. **Laga krocken:** en ny plan tar aldrig över ett rum som är ritat på en annan plan. Fristående, litet, först.
1. **Skapa en kopia i planlistan** + regeln om en form som gäller + Använd det här.
2. **Bredvid på samma yta:** ramen, och att nya delar i ramen hör dit.
3. **Jämför och plocka:** vad som skiljer (skåp, m², kakel) och "Ta över bara köket" när väggarna är lika.

Steg 1 före 2, trots att Carl frågade om ytan först: regeln är samma, och ramen är det enda nya i steg 2.

## Fällor för bygget
- Rivs/nytt: inklistrade delar märks som "nytt" (`asNew`). Ett alternativ ska ärva originalets märkning, annars blir hela hemmet nytt.
- "Mängder för hela planen" räknar rum på planen oavsett koppling, och måste hoppa över alternativ.
- 3D och Gå runt visar annars två hem bredvid varandra. Öppnas 3D från ett alternativ visas bara det.
- Ett rum som ritas nytt i ett alternativ saknar rum i projektet. Det får en rad först när alternativet gäller.
- Delad länk: visar alternativen med namn, tills någon säger annat. Öppen fråga.

## Beslut för Carl
1. Regeln: ett rum, en form som gäller, resten alternativ.
2. En kopia av hela hemmet blir alternativ av sig själv; ett enda kopierat rum blir ett nytt rum.
3. Byter man gäller hela alternativet i steg 1 och 2. Bara köket kommer i steg 3.
