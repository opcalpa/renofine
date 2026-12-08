# Dom 8 dec: placeringsregeln vet för lite om saken. Tre frågor den måste kunna svara på, och lagar som prövar alla sorter

- **Action:** omdömesmodellen dömer vad Carls tre fel 8 dec (locket som lämnar skåpet, skåpet som vrids, skåpet som
  hamnar i nästa rum) har gemensamt, och vad som ska byggas om innan något nytt läggs ovanpå.
- **Goal:** ett beteendefel i hur saker flyttas lagas en gång, för alla sorters saker och alla vyer, och kommer inte
  tillbaka i nästa sort. Carl kan dra en möbel, ett skåp eller en skiva mot en vägg och veta vad som händer.
- **Evidence:** sett i koden 8 dec (tabellen nedan, rad för rad). Att de tre frågorna är rätt snitt är min bedömning.
  Raderna märkta "ej prövat" är lästa, inte körda.
- **Measure:** testet "placeringens lagar" (S0) går från rött till grönt för varje sort i biblioteket, och en blind
  provare som drar en egen möbel och ett vridet skåp mot en vägg fastnar inte. Inom en vecka: Carl rapporterar inget
  nytt fel i samma familj från sitt eget bygge.
- **Plan B:** visar S0 fler än ett trettiotal röda kombinationer utanför de tre frågorna är snittet fel: stanna efter
  S0, läs de röda raderna och döm om innan S1 byggs.

Carl: kör (8 dec). Byggt samma kväll: S0, S1, S2 (läget nedan).

## Vad som är fel

Domen 7 dec samlade **vem som anropar** grundreglerna: en funktion (`settleMove`), alla vyer. Det var rätt och det står.
Felen 8 dec sitter ett lager ner: i **vad regeln får veta**. Den får en punkt (handens läge) och en sak, och gissar
resten. Tre saker gissar den fel, och det är samma tre varje gång:

| Fråga | Vad regeln gör i dag | Carls fel |
|---|---|---|
| **Vad är det som flyttas?** | Den del man tog i. Resten av möbeln följer efter med samma sträcka, utan regel. | Locket vilar "på det som står under", ser inte sina egna sidor och sjunker till golvet. Sidorna går in i väggen. |
| **Hur står den?** | Läser inte vridningen. Baksidan (bredden) ställs alltid mot väggen, och räckhållet mäts med halva djupet. | Skåpet 204 × 750 med långsidan mot väggen vrids 90°. |
| **Var kommer den ifrån?** | Sidan av väggen väljs ur handens punkt mot väggens mittlinje, varje steg på nytt. | Handen passerar mittlinjen, skåpet står i nästa rum. |

Mönstret som gör att felen kommer tillbaka syns i dagens egna lagningar: skivor fick ett undantag för vridningen
(`acrossTheWall`, bara `isBoardId`), och "vägen dit räknas" lades i den fria grenen men inte i väggens. Varje lagning
svarade på en fråga för en sort i en gren. Nästa sort i nästa gren har samma hål.

## Var hålen finns (sett i koden 8 dec)

| Fråga | Ställe | Läge |
|---|---|---|
| Enheten | 3D-draget, möbel eller flera markerade (`useObjectDrag`, `groupMoveTargets`) | Bara den dragna delen går genom regeln. **Carls fel.** |
| Enheten | En del med vägg (`wallRelative`) i en möbel | Glider bara längs sin vägg medan resten följer hela vägen: möbeln går isär. |
| Enheten | Planens drag av möbel eller flera (`SelectTool` `move` → `shape.move`) | Stel flytt, men ingen regel alls: ingen vägg, ingen krock, ingen vila. |
| Enheten | Piltangenter i 3D (`useScene3DKeys` 68–86) | Flera: stel flytt utan regel. En: bara `keepClear`, anropad utanför regelns fil. |
| Enheten | Vrid i 3D (`useObjectTurn`) | Vrider en sak (`box.id`). En möbel: ej prövat, troligen en del. |
| Enheten | Alt-drag i 3D (`selection.duplicate` med `ids: [id]`) | Kopierar delen man tog i, inte möbeln. |
| Enheten | Kopiera och klistra in | Kopian gick med i originalets möbel. **Lagat 8 dec** (`regroupCopies`). |
| Enheten | Det som står i eller på saken (ugn i högskåp, lampa på bord) | Ej prövat. |
| Läget | `trySnapObjectToWall` (`objectModel.ts` 333), alla 30 sorter som fastnar mot vägg | Vridningen läses inte. **Carls fel.** Undantag bara för skivor. |
| Läget | Samma, räckhållet | `depth / 2` oavsett hur saken står: en vriden sak fångas för tidigt och hoppar. |
| Ursprunget | Väggens gren i `settleMove` | Sidan ur tecknet på `perp`; värdväggen vinner alltid (`-Infinity`), även från fel sida. **Carls fel.** |
| Ursprunget | Väggens gren | Kör varken `keepClearAt` eller "vägen dit". Domen 7 dec punkt 3 ("gäller också mot väggen") är inte byggd där. |
| Ursprunget | Fria grenen | "Vägen dit räknas" finns sedan i dag. En fri sak stannar alltså mot väggen; en som fastnar mot vägg går igenom den. |

## Grundsatsen

**En flytt flyttar. Den vrider inte, delar inte och byter inte rum av sig själv.**

Regeln får tre saker till utöver handens punkt, och svarar med **en** stel förflyttning för hela enheten:

1. **Enheten.** Det som flyttas är det användaren ser som en sak: saken, eller möbeln den hör till, eller allt som är
   markerat, med det som står i eller på. Regeln mäter enhetens låda (väggen, grannen, krock, vila) och svarar med ett
   steg, en vridning och en höjd som gäller alla delar lika. **Inbördes lägen ändras aldrig av en flytt.** Ingen del
   har egen vägg medan den flyttas som del av något.
2. **Läget.** En flytt behåller sakens vridning. Mot en vägg läggs den sida som redan vetter mot väggen kant i kant,
   och räckhållet mäts från sakens verkliga låda. Ett undantag, och det är en relation, inte en sort: **det som sitter
   med ryggen mot en vägg fortsätter sitta med ryggen mot väggar** (ett underskåp som dras runt hörnet vänder sig mot
   nästa vägg). Det användaren vridit för hand har släppt den relationen (står redan: "manual rotation releases the
   wall") och behåller sin vridning. En ny sak ur biblioteket kommer med ryggen mot väggen. Vägen tillbaka står i raden
   vid klicket: "Ställ ryggen mot väggen".
3. **Ursprunget.** En flytt är en väg från där saken stod, inte ett hopp till handen. Saken står kvar på sin sida av
   väggen, stannar mot väggytan och säger det ("Stannar mot väggen"). Samma för båda grenarna: fastnar mot vägg eller
   fri. Till ett annat rum kommer den när handen tydligt är där (hela saken får plats på andra sidan och handen är
   förbi väggens bortre yta), och förhandsvisningen visar det före släppet. Aldrig vid mittlinjen.

Tre följder:

- **Sorten bor i datan, aldrig i regeln.** Regelns fil frågar inte vilken sort saken är (`isBoardId`, `isFireplace`).
  Behöver en sort bete sig annorlunda är det en egenskap i dess definition som regeln läser lika för alla. Skivornas
  undantag från i dag försvinner när punkt 2 är byggd: en skiva med änden mot väggen är bara en sak som behåller sin
  vridning. Hörnspisen får ligga kvar tills dess form är en egenskap ("har hörnform").
- **Samma avsikt två gånger ger samma svar.** Att ställa resultatet en gång till på samma punkt flyttar ingenting.
  Det är det som tar bort flimmer och hopp.
- **Ett litet steg med handen ger ett litet steg för saken,** utom vid ett snäpp som tänds och har ett namn.

## Lagarna: ett test som prövar alla sorter, inte ett fall i taget

Det här är svaret på "laga inte samma fel om och om igen". I dag har `settleMove` tre testfall. Ett fall låser ett
fel för en sort. En lag låser ett beteende för alla.

`tests/unit/placementLaws.test.ts` går igenom **varje sort i biblioteket** × fyra vridningar × (ensam, som möbel av
tre delar, som flera markerade) × (mot en vägg, längs väggen, förbi väggen, över en annan sak, i ett hörn) och kräver:

| Lag | Krav |
|---|---|
| L1 Stel | Delarnas inbördes läge, vridning och höjd är lika före och efter (inom 1 mm). |
| L2 Vrider inte | Vridningen ändras bara för det som satt med ryggen mot en vägg. |
| L3 Samma sida | Ingen del står i en vägg, och saken är på den sida den kom ifrån om inte handen är i ett annat rum. |
| L4 Inte in i något | Ingen del står i något den inte stod i från början. |
| L5 Samma svar igen | Regeln på sitt eget resultat ger samma resultat. |
| L6 Inga hopp | Flyttar handen 10 mm flyttar saken högst räckhållet plus 10 mm. |

En ny sort i biblioteket prövas av sig själv. Ett nytt fel från Carl blir en ny lag eller en ny kolumn, aldrig ett
`if` för en sort.

## Vad som byggs, i ordning

| # | Sak | Vad Carl märker | Storlek |
|---|---|---|---|
| **S0** | Lagarna som test, röda. Antalet röda kombinationer per lag skrivs på kortet: det är kartan. | Inget. Vi vet hur stort felet är innan vi bygger. | liten till mellan |
| **S1** | Enheten: `settleMove` tar en enhet och svarar med en stel förflyttning. 3D-drag, planens drag av flera, piltangenter, vrid och Alt-drag går genom den. | Möbeln håller ihop mot väggen, i alla vyer. | mellan |
| **S2** | Läget och ursprunget i väggfångsten: verklig låda, behåll vridningen, ryggen-mot-vägg som relation, sidan ur ursprunget, krock och väg i väggens gren. Skivornas undantag tas bort. | Skåpet lägger sig som det stod, i sitt rum. | mellan |
| **S3** | Resten av 7 dec: P3 (ställa ut), P4 (väggvyn), P5 (importlåset, nu också `keepClear` i `useScene3DKeys`). | Samma landning överallt. | som förut |

S0 först, alltid: utan det bygger S1 och S2 på tre fall och två bilder.

**Det som pausas tills S0–S2 är gröna:** nya grepp och nya sätt att flytta saker i planeraren (bygge i 3D, köket,
möbelvyn). Buggar som inte rör flytt går som vanligt. Skälet: varje nytt grepp som läggs på dagens regel ärver de tre
hålen och blir en rad till i tabellen ovan.

Korten: [[furniture-moves-as-one-2026-12-08]] är S1, [[wall-snap-turns-and-crosses-wall-2026-12-08]] är S2. S0 och S3
hör till [[one-placement-rule-all-views-2026-12-07]].

## Det jag är osäker på

- **En fri soffa som dras mot en vägg vrids i dag med ryggen mot den.** Efter punkt 2 gör den inte det, om den inte
  redan satt mot en vägg. Jag tror det är rätt (en flytt flyttar), men en del väntar sig det gamla. En blind provare
  avgör, och "Ställ ryggen mot väggen" i raden är vägen om jag har fel.
- **Flytt till ett annat rum genom draget** (punkt 3) är min bedömning av vad folk väntar sig. Alternativet är att
  saken alltid stannar mot väggen och att Cmd släpper den. Carl väljer.
- **Hur stort S1 är i planens drag av flera** (`shape.move` flyttar också väggar och rum i samma markering) är läst
  ytligt. Enheten gäller saker; väggar i samma markering får gå den gamla vägen.
- **Det som står i eller på en sak** är inte prövat. S0 visar om det hör till enheten i dag.

## Läge 8 dec natt: S0, S1 och S2 byggda, lokalt

- **S0:** `tests/unit/placementLaws.test.ts`. Före bygget: 142 av 204 (51 sorter × 4 vridningar) hamnade i nästa rum
  och hoppade 720 mm i ett steg, 105 vreds; möbeln gick isär i alla fyra vridningar. Efter: alla lagar gröna, plus en
  lag för en rad underskåp som flyttas längs sin vägg.
- **S2:** `trySnapObjectToWall` tar `from` (där saken står): sidan väljs därifrån, och en hand förbi väggens mitt trycker
  saken mot väggen. `settleMove` låter väggen ta saken bara när ryggen redan vetter mot den eller saken satt på en vägg;
  annars den fria vägen (platt mot väggytan som den står). Skivornas undantag (`acrossTheWall`, `isBoardId`) är borta.
- **S1:** `editor/objects/settleUnit.ts`: en möbel eller flera markerade ställs som en låda (snäpp mot ytor framåt,
  vila, aldrig in i något på vägen) och flyttas med ett steg. En del på en vägg behåller väggen när steget går längs den.
  Inkopplat: 3D-draget, Alt-drag i 3D (kopierar hela möbeln), planens drag av möbel eller flera, piltangenterna i 3D,
  och Rotera 90° (en del av en möbel vrider möbeln).
- **Valet om nästa rum, ändrat mot förslaget:** saken går aldrig genom en vägg av ett drag; Cmd släpper den. Skälet:
  3D-ronden 8 dec (a-53–a-55) dömde en soffa som hamnade i nästa rum som ett fel, och den fria grenen stoppar redan där.
- **Inte byggt:** "Ställ ryggen mot väggen" i raden. Vägen dit i dag: Rotera 90° tills ryggen vetter mot väggen, dra
  sedan dit. Vridhandtaget i 3D för en hel möbel finns inte (bara Rotera 90°). Hängande saker (överskåp) går den gamla
  vägen längs sin vägg. S3 (P3–P5) kvar.
