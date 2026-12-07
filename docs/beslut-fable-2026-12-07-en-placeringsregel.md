# Dom 7 dec: en placeringsregel för alla vyer, och en bänkskiva per rad

- **Action:** omdömesmodellen dömer hur dra, ställa ut och ändra storlek ska ge samma resultat i plan, väggvy och 3D,
  och vad en lös skiva är när den ligger på en rad underskåp.
- **Goal:** Carl kan ställa en sak rätt i den vy han råkar stå i och lita på att den står lika rätt i de andra. Ett stopp
  säger vad det stannade mot, så att ett fel som "skivan maxar på 2 m" går att förstå på tre sekunder i stället för att se
  ut som en trasig app.
- **Evidence:** sett i koden 7 dec (tabellen nedan) och i Carls ritning (skivan b0572d5b stod 870–890 inne i skåp som når
  880, och stannade kant i kant med nästa skåp). Att en gemensam regel är rätt snitt är min bedömning; väggvyns drag
  (`RoomElevationView` rad 1 560 och framåt) är läst ytligt.
- **Measure:** en blind provare gör samma uppgift tre gånger, en gång per vy: "ställ fem underskåp mot en vägg och ge raden
  en stenbänkskiva på 2,6 m". De tre ritningarna ska vara lika inom 1 mm, och provaren ska inte ha fastnat i någon vy.
- **Plan B:** skiljer resultaten sig fortfarande efter steg P1 till P3: sluta flytta kod och skriv i stället paritetstestet
  (P5) först, så att varje skillnad blir en röd rad att laga en i taget.

Väntar på Carls ja.

## Vad som är fel i dag

Grundreglerna är redan gemensamma: fastna mot väggen (`trySnapObjectToWall`), kant mot granne (`snapAlongWall`,
`snapFreeObject`), aldrig in i något (`keepClear`). Felet är att **åtta ställen sätter ihop dem var för sig**, och varje
ställe har glömt olika saker:

| Väg | Fil | Vägg | Granne | Inte in i något | Vila på det under |
|---|---|---|---|---|---|
| Dra i plan | `SelectTool.ts` 505–560 | ja | ja | bara fritt i rummet, **inte mot väggen** | **nej** |
| Dra i 3D | `useObjectDrag.ts` moveStanding | ja | ja | bara fritt i rummet | ja, sedan 6 dec |
| Dra i väggvyn | `RoomElevationView.tsx` ~1 560 | (sitter redan) | ja | nej | egen lista av höjder (`settleBottom`) |
| Piltangenter i 3D | `useScene3DKeys.ts` | nej | nej | ja | nej |
| Ställa ut i plan | `placeObject.ts`, `ObjectPlaceTool.ts` | ja | ja | nej | nej |
| Ställa ut i 3D | `PlaceObject3D.tsx` | ja | ja | nej | nej |
| Ställa ut i väggvyn | `RoomElevationView.tsx` ~1 802 | (klickad vägg) | ja | nej | `settleBottom` |
| Storlek i 3D | `useObjectResize.ts` | ja | ja, stannar | stannar tyst | ja |

Carls två fel 6 dec var två hål i samma tabell: draget mot väggen i 3D hoppade över vilan, och storleksgreppet stannade
tyst. Planens drag har samma hål än. Lagar vi ett hål i taget kommer nästa vy att ha ett nytt.

## Grundsatsen

**Vyn säger var handen är. En regel säger var saken hamnar.**

En vy (plan, väggvy, 3D, tangentbord) lämnar bara en avsikt: vilken sak, vart handen pekar (läge i planet, höjd, eller
båda), åt vilket håll handen rörde sig, och om Cmd hålls (fritt). En enda funktion svarar med var saken står: läge,
vridning, vägg, höjd, vilket snäppmål som ska tändas, och vad den stannade mot. Vyn ritar svaret och gör inget eget.

Regeln har fast ordning, samma för allt:

1. **Väggen.** Det som hör mot en vägg fastnar mot den inom räckhåll.
2. **Grannen.** Kant mot kant längs väggen eller fritt, mot det håll handen rör sig.
3. **Aldrig in i något.** Gäller också mot väggen, inte bara fritt i rummet.
4. **Vila.** Hamnar saken över något och sjunker högst 60 mm in i det, ligger den ovanpå. Djupare in är en avsikt och
   rörs inte (en hylla i ett skåp).
5. **Säg det.** Stannade saken mot något säger raden vid draget vad: "Stannar mot Underskåp 60".

Fem följder:

- **Att ställa ut en ny sak är ett drag från ingenstans.** Samma regel, ingen egen väg.
- **Storlek är samma regel på en kant.** Kanten stannar mot grannen och säger det.
- **Räckhållet får följa vyn, resultatet får det inte.** Hur nära handen måste komma (pixlar i planen, millimeter i 3D)
  är vyns sak. Samma avsikt ska ge samma läge på millimetern.
- **Planen ser inte höjd, och ändrar därför aldrig höjd av sig själv**, utom genom punkt 4: en skiva som dras in över
  skåpen i planen lägger sig på dem, precis som i 3D.
- **De fem grundreglerna får bara anropas från regelns egen fil.** Ett test läser importerna och blir rött om en vy
  anropar `trySnapObjectToWall` eller `keepClear` själv. Det är det som håller tabellen stängd efteråt.

## Bänkskivan

**En rad underskåp har en bänkskiva, och den är radens. En lös skiva är en skiva.** Det står redan (kortet
worktop-exceptions-not-free-object, domen 3 dec natt). Carls fel visar att vägen dit inte hittas: han ville ha en
stenbänkskiva, såg ingen väg och drog ut en lös skiva. Fyra beslut:

| Sak | Beslut |
|---|---|
| **Lös skiva som vilar på en rad underskåp** | Raden vid klicket får ett val till: **"Gör till radens bänkskiva"**. Bänkskivan tar skivans material och tjocklek, skivans ändar blir överhäng, den lösa skivan försvinner. Ett Ångra. Aldrig av sig självt och aldrig som dialog: valet står i raden, för det handlar om saken man klickade på. |
| **Hitta bänkskivan** | Sökningen "bänkskiva" i biblioteket ger ett kort. Släpps det på en rad underskåp sätter det radens material. Släpps det någon annanstans blir det en lös skiva i 900 mm höjd, och raden säger det. |
| **Längden** | Bänkskivans längd kommer ur skåpen. Dras änden ändras överhänget, och raden säger "Överhäng 40 mm" (regeln 3 dec: ett framräknat mått ändrar det som avgör det). Går redan i 3D (`WorktopGrips3D`); ska gå likadant i väggvyn. |
| **Skåp med olika höjd i en rad** | Ren geometri, alltså en rad i "Se över ritningen": "Ett underskåp är 20 mm högre än de andra i raden", med Rätta. Bänkskivan ligger på det högsta tills dess. Carls rad har ett sådant (820 mot 800). |

## Vad som byggs, i ordning

| # | Sak | Vad Carl märker | Storlek |
|---|---|---|---|
| **P1** | Regeln som en funktion (`settleMove`), tagen ur 3D-draget som är mest komplett. Planens drag anropar den. | En skiva dragen i planen hamnar som i 3D. | mellan |
| **P2** | "Stannar mot <sak>" i raden vid drag och storlek, alla vyer. | Ett stopp går att förstå. | liten |
| **P3** | De fyra vägarna för att ställa ut går genom samma regel. | En ny sak står rätt direkt, i alla vyer. | mellan |
| **P4** | Väggvyns drag går genom regeln; dess lista av höjder blir punkt 4. | Samma landning i väggvyn. | mellan |
| **P5** | Paritetstestet: samma avsikt genom tre vyer ger samma läge, och importtestet som låser grundreglerna. | Inget, och det är poängen: felen kommer inte tillbaka. | liten |
| **B1** | "Gör till radens bänkskiva" och bibliotekskortet. | En stenbänkskiva görs på det sätt man väntar sig. | mellan |
| **B2** | Raden om skåp med olika höjd. | Glappet under skivan syns innan bygget. | liten |

P2 först om något ska gå före: det är billigast och hade gjort båda felen 6 dec begripliga.

## Det jag är osäker på

- **Väggvyns drag är läst ytligt.** P4 kan vara större än "mellan".
- **60 mm som gräns för vila** är dagens siffra (`LAND_SNAP_MM`), inte prövad mot fler fall än Carls skiva.
- **Om bibliotekskortet "Bänkskiva" behövs** eller om "Gör till radens bänkskiva" räcker: det avgör en blind provare
  bättre än jag.
