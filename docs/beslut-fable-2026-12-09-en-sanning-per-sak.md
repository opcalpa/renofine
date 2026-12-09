# En sanning per sak: planerarens målbild (9 dec 2026)

Omdömesmodellens dom efter Carls fråga: "blir det skalbart, med synergier med resten av appen, utan dubbletter,
med så få source of truth som möjligt?" Underlag: tre läsande agenter gick igenom planen, väggvyn och 3D
(menyer, grepp och placering, framräknade data). Varje fynd nedan är läst i koden om inget annat står.
**Väntar på Carls ja. Ingen kod är ändrad.**

- **Action:** bestäm en målbild för hur plan, väggvy och 3D delar allt, och flytta dit i fem steg.
- **Goal:** en ny sak (ett grepp, en menyrad, en regel) byggs en gång och finns i alla tre vyer. En ändring
  i en vy kan inte längre glida ifrån de andra.
- **Evidence:** sedd i koden, se "Vad vi fann". Där delningen redan finns (menyn, placeringsregeln i plan och
  3D) har vyerna inte glidit isär; där den saknas har de det, varje gång.
- **Measure:** spärrtestet i steg 0 (antalet ställen där en vy räknar själv) går bara nedåt, och nästa
  funktion i 3D eller väggvyn ändrar vyns fil med högst några rader.
- **Plan B:** blir steg 4 (väggvyn) för dyrt stannar vi efter steg 3. Då är 3D och planen en sanning, och
  väggvyn står kvar som känd avvikelse med spärren som håller den från att bli värre.

## Domen i tre meningar

1. **Att dela ThreeDFloorPlan.tsx löser inte det Carl frågar om.** Filen är symptomet. Den riktigt långa filen
   är `RoomElevationView.tsx` med **3 855 rader**, nästan fyra gånger gränsen, och det är den som har flest
   egna kopior.
2. **Grunden är bättre än väntat.** Modellen, kommandona med Ångra, högerklicksmenyn, placeringsregeln
   (plan + 3D), bänkskivorna, golvlisten och vägggrafen är redan en sanning var. Målbilden är att göra färdigt
   ett mönster som finns, inte att bygga nytt.
3. **Tre regler i CLAUDE.md är inte sanna i koden i dag:** "en vy anropar aldrig snäpp eller krock själv"
   (alla tre vyer gör det), "varje sort beskriver sina mått i `measuresOf`" (ingen vy läser den, bara ett test)
   och "rummet vid en sida väljs aldrig ur stickprov" (3D väljer ur tre stickprov).

## Vad vi fann

### Redan en sanning (rörs inte)
| Sak | Var | Används av |
|---|---|---|
| Menyns rader, ordning, fällor | `editor/menu/menuSpec.ts` + `MenuRows.tsx`, test `menuSpec.test.ts` | plan, väggvy, 3D |
| Kommandon och Ångra | `editor/core/commands.ts`, executor | alla |
| Placeringsregeln | `editor/objects/settleMove.ts`, `settleUnit.ts` | plan, 3D |
| Storlek på saker | `objectSize.ts` (`objectSizeUpdates`, `gripLimits`) | alla |
| Detaljpanelerna | en komponent per panel, öppnas via `uiStore` | alla |
| Bänkskivor, täcksidor, golvlist, vägggraf, öppningars höjd | `sceneWorktops`, `endPanelsOfPlan`, `roomTakeoff`, `wallGraph`, `openingGeometry` | flera vyer + Mängder |

### Det som finns på flera ställen och har glidit isär
| Sak | Antal ställen | Vad användaren märker |
|---|---|---|
| **Väggvyn står utanför placeringsregeln** (`RoomElevationView.tsx:1564, 1626`) | egen | Ett skåp kan dras in i ett annat i väggvyn, men inte i plan eller 3D |
| Vilken detaljpanel som öppnas | 6 | Flera väggar: raden har "Detaljer för alla", menyn har ingenting |
| Raden vid klicket (plan `FloatingSelectionToolbar`, väggvy, 3D) | 3 handskrivna listor | Planens ⋯ är en annan meny än högerklick. "Radera" på ett ställe, "Ta bort" på ett annat |
| Klick och markering | 3 | "Ett klick till går in till delen" finns bara i 3D. Väggvyn markerar aldrig hela möbeln |
| Tangenter | 3 | Väggvyn saknar Cmd+D, Cmd+A och har eget urklipp. Piltangenter knuffar utan krock i planen, med krock i 3D |
| Flytta öppning längs väggen | 3 | 50 mm-steg i 3D, fritt i planen; i väggvyn kan en dörr hamna utanför väggens ände |
| Bredd längs vägg (grepp) | 3 | Snäpp inom 8 px i plan och väggvy, 60 mm i 3D. Fristående sak stannar vid grannen i 3D men inte i planen |
| Rummet vid en väggsida | 2 (`sceneModel.ts:474` mot `wallSides.ts faceRooms`) | 3D kan visa fel rums kulör på en vägg längs flera rum (samma fel som lagades i Väggvy-knappen i natt) |
| Väggsidans kulör | 5 inskrivna; den delade `wallFaceColor` har ingen anropare | Risk för olika kulör i olika vyer |
| Förvald bredd på ett fönster | 2 | 1 200 i 3D, 900 i plan, väggvy och Mängder när bredd saknas |
| Sockel under skåp | 2 regler, indrag 50 mot 30 mm | Sockeln ser olika ut i väggvy och 3D |
| Fasning (rivs, nytt) | kartan byggs på 5 ställen; väggvyn ritar ingen rivning alls | Rivningsplanen syns inte i väggvyn |
| Felsökningskroken | 2 krokar, 10 av 3D:s 29 avläsningar är kopior av planens | Inget, men varje nytt e2e-test i 3D lägger en kopia till |
| Ny sak ställs ut | 4 vägar | Olika snäpp beroende på om man drar från hyllan, klickar, är i 3D eller i väggvyn |

Fullständig lista med fil och rad: agenternas rapporter är sammanfattade här; de tre starkaste raderna
(`measuresOf`, `wallFaceColor`, väggvyn utan `settleMove`) och fönsterbredden är kontrollerade en gång till för hand.

## Målbilden: fyra lager, och vyn är det tunnaste

```
1. Modellen          store + kommandon + Ångra                      (finns)
2. Planens fakta     allt som räknas fram ur modellen, i mm,        (finns till hälften, utspritt)
                     en funktion per sak: rum vid väggsida,
                     öppningar på sin vägg, fasning, bänkskivor,
                     sockel, kulör per sida
3. Handens regler    vad ett klick, ett drag, en tangent och        (meny + placering finns;
                     ett grepp betyder: markering, tangenter,        resten kopierat per vy)
                     placering, grepp ur measuresOf, menyn,
                     "vilken detaljpanel"
4. Vyn               ritar lager 2 i sin vinkel och översätter      (i dag gör vyerna lager 2 och 3 själva)
                     musen till "den här saken, den här sidan, här"
```

Regeln som håller det: **en vy frågar aldrig modellen direkt om något som måste räknas fram, och bestämmer
aldrig själv vad en handling betyder.** Den ritar och den pekar. Det är samma tanke som "Vyn är en vinkel,
inte ett verktyg", men för koden.

Synergin med resten av appen ligger i lager 2: Mängder, export, kaplistan och Sök läser redan delar av samma
fakta (`roomTakeoff`, `sceneWorktops`). När väggvyn och 3D läser samma lager stämmer ritningen och mängderna
med varandra av sig själva, i stället för att stämmas av för hand.

## Ordningen

| Steg | Action | Goal (vad som blir annorlunda) | Storlek | Modell |
|---|---|---|---|---|
| 0 | **Spärren:** ett test som räknar ställena där en vy anropar snäpp, krock eller egen härledning direkt, med dagens antal som tak | Antalet kan bara gå ned. En ny kopia gör bygget rött. Det är det som gör det skalbart, inte flytten | liten | arbetshäst |
| 1 | **3D delas längs målbilden:** skalet, scenen, lager som läser själva; planens felsökningskrok flyttas ur `EditorCanvas` så den lever i alla vyer och 3D:s tio kopior tas bort | Nästa sak i 3D är en ny fil och en rad. Ingen fil över 500 rader | en session | arbetshäst |
| 2 | **Små sanningar som är riktiga fel:** en `openDetailsFor` (6 ställen), fönstrets förvalda bredd, rummet vid sidan i 3D via `faceRooms`, kulören via `wallFaceColor`, konstanterna (snäppavstånd, knuffsteg) | Samma detaljpanel, samma bredd och samma kulör oavsett vy. Varje fix får ett lagtest | en session | arbetshäst |
| 3 | **Raden vid klicket läser menySpec:** planens ⋯ öppnar samma meny som högerklick; en uppsättning ord | "En meny per sak, två vägar in" blir sant i planen. Samma ord i alla vyer | en session + Carls prov | arbetshäst |
| 4 | **Väggvyn går med:** tangenter, urklipp, radera och markering genom de delade; drag och utställning genom placeringsregeln; filen delas under tiden | Väggvyn beter sig som de andra: krock, Cmd+D, hela möbeln. 3 855 rader blir flera filer under gränsen | 3 till 5 sessioner + Carls prov | arbetshäst, blind granskning efter |
| 5 | **Greppen ur en beskrivning:** `measuresOf` får driva greppen, eller tas bort | Ett nytt mått på en sort får grepp och skrivfält i alla vyer av sig självt | egen dom först | omdömesmodell |

Steg 0 till 2 syns inte för användaren utom som rättade fel. Steg 3 och 4 syns och stannar för Carls prov.

## Vad jag avråder från

- **En stor omskrivning.** Varje steg ovan är flytt eller en kopia som byts mot den delade. Ingen ny ram.
- **Att börja innan de 87 opushade är granskade och pushade.** Flytt ovanpå ogranskad geometri gör
  kodgranskningen oläslig. Undantag: steg 0, som bara lägger till ett test.
- **Att bygga nytt i väggvyn före steg 4.** Varje ny sak där blir en kopia till. Fel lagas, nytt väntar.
- **Att besluta steg 5 nu.** Det är den enda delen där jag inte vet svaret: en beskrivning som ska räcka för
  tre vyers grepp kan bli krångligare än tre små filer. Den frågan tas när steg 1 till 4 visat hur lika
  greppen egentligen är.

## Tre saker att rätta i reglerna om Carl säger ja

`docs/planerarens-regler.md` och CLAUDE.md säger i dag mer än koden håller. Förslag: de tre reglerna i
"Domen" får raden "gäller plan och 3D; väggvyn från steg 4" tills koden har hunnit ikapp, så att nästa
session inte litar på något som inte finns.
