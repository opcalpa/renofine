# Dom 8 dec: hela bostaden på en gång, och formen som egenskap

- **Action:** omdömesmodellen dömer hur golvlist, foder och taklinje sätts i hela bostaden med ett val, och hur
  pelare, stavar och lister blir en sort med en form i stället för flera objekt.
- **Goal:** Carl sätter golvlist i sin egen lägenhet med ett val och ett Ja, och Mängder visar metrarna per sort att
  köpa. I dag är det ett rum i taget, och foder och taklinje går inte att ange alls.
- **Evidence:** sett i koden 8 dec (tabellen under § 0). Att frågan efter valet räcker, utan en egen nivå för bostaden,
  är min bedömning: ingen användare är tillfrågad. Byggmåtten (foder 58, 70, 95 mm) och vilka rum som saknar golvlist
  är antaganden tills en källa står bredvid.
- **Measure:** Carl tidtar golvlisten i sin egen ritning före och efter: i dag ungefär fyra klick per rum, efteråt ett
  val och ett Ja för hela bostaden, under 30 sekunder. Mängder ska visa en rad per sort med metrar och antal rum.
- **Plan B:** missar Carl frågan efter valet två gånger av tre: flytta den in i raden som ett val före ("Gäller: det
  här rummet · hela bostaden"), fortfarande utan egen nivå. Det som då slutar är den lösa frågeraden för just rum.

Väntar på Carls ja. Förslaget ritas på canvasen före bygget: https://claude.ai/artifact/NAmwRYwZACnW1YzgHhbe37

## § 0 Det som finns i dag

| Sak | I dag | Var |
|---|---|---|
| Golvlist | Per rum (höjd 56 · 70 · 95 · 120, slät · profilerad · kakelsockel, kulör), "Ingen golvlist här" per väggsida. En modell som Mängder, väggvyn och 3D läser. | `details/SkirtingRow.tsx`, `roomSurfaces.ts` |
| Frågan efter ett val | "Samma färg på 3 andra väggar i Kök? Ja · Välj…", ett Ångra. Gäller väggar i ett rum och fronter i ett kök, inte rum i bostaden. | `details/SiblingOfferBar.tsx`, `utils/siblings.ts` |
| Karm och foder | Inget val. 3D ritar en fast karm i en fast färg, väggvyn ritar inget foder. | `3d/scene/OpeningMesh.tsx` |
| Taklinje | Finns inte. Taket har Takfärg, Ytskikt och Höjd. | `details/CeilingDetails.tsx` |
| Pelare | Två kort i biblioteket (rund, halvrund), ingen kvart. Öppna spisens hörnform är redan en rad på saken (7 dec). | `objectLibrary/definitions/building.ts` |
| Form på saken | Kantig · Rund för bord och matta. | `details/ObjectFormRow.tsx` |
| Rundade hörn | En rad i panelen för egna objekt: välj hörn, skriv radie. Inget grepp på saken. | `details/CornerRadiiRow.tsx` |

## § 1 Bostaden har inga egna inställningar

**Det som gäller hela bostaden är det rummen har gemensamt.** Ingen nivå "Hela bostaden" som rummen ärver, och ingen
knapp "Sätt på alla rum". Vägen är den fråga vi redan har: när golvlisten valts i ett rum frågar raden

> Samma golvlist i 5 andra rum? **Ja** · Välj… (inte Badrum och WC)

Ja skriver rummens egna värden i ett steg, med ett Ångra. Jag valde bort en ärvd nivå av tre skäl:

1. **En mekanism per betydelse.** Frågan finns för väggar och fronter. En ärvd nivå vore en andra väg till samma sak,
   med en egen plats att leta på.
2. **Rummets värde läses på många ställen.** Mängder, väggvyn, 3D och rummets rad i databasen läser alla rummets eget
   värde. Ett arv som räknas fram vid läsning skulle lämna rummens detaljer och offerten utan golvlist.
3. **Ändring på avstånd.** Ett arv ändrar sovrummet när man står i hallen, utan att det syns. Frågan säger hur många
   rum som ändras innan det sker.

Det som följer av regeln:

- **Ändring senare:** byter man höjd i ett rum som delar golvlist med andra frågar raden "Ändra i de 5 andra rummen med
  samma golvlist? Ja · Bara här".
- **Nytt rum:** ett rum utan val visar bostadens vanligaste golvlist som förslag med ett tryck: "Som resten av
  bostaden: 70 mm slät vit · Ta med". Inget läggs dit av sig självt, för att Mängder aldrig ska räkna en list ingen valt
  (4 nov: räknandet syns, inga påhittade siffror).
- **Ett rum som avviker** märks inte ut i planen. Det syns där det spelar roll: Mängder har en rad per sort
  ("Golvlist 70 slät vit · 61 m · 6 rum", "Golvlist 95 profilerad · 14 m · Vardagsrum"), och raden är en väg in som
  markerar rummen (samma grammatik som teckenförklaringen 3 dec).
- **Markera flera rum:** panelen för flera får raden Golvlist, så "de här tre rummen" går utan frågan.
- **Från en vägg:** raden vid klicket på en vägg får "Golvlist" som öppnar rummets rad. Listen är rummets, väggsidan kan
  bara välja bort den (finns).

**Rättar 3 dec § 5 punkt 1** (väggfärg, inte byggd): vitt som utgångsläge behöver inget sparat värde på planen. Ett rum
utan vald väggfärg ritas vitt, och "Samma väggfärg i alla rum" är samma fråga som här.

## § 2 Rum utan golvlist

Rumstypen fyller i (6 dec), som ett förval och aldrig ett lås:

- **Badrum, WC, tvättstuga och balkong är inte med i frågan.** Raden säger vilka som står utanför, och Välj… visar dem
  okryssade så att ett tryck tar med dem.
- **De får ingen annan list föreslagen.** Att trälisten inte hör hemma i ett våtrum är säkert nog för ett förval. Vad
  som sitter där i stället (kakelsockel, uppvikt matta, inget) vet vi inte, så rummet står kvar på "inte vald".
- **Källa krävs innan regeln skrivs i `roomRules.ts`** (filen tar inga regler utan källa). Arbetshästen letar upp
  branschreglerna för våtrum (GVK, Säker Vatten). Hittas ingen källa: bara badrum och balkong, med Carls ord 8 dec som
  källa, och WC och tvättstuga följer bostaden.

## § 3 Karm och foder

Två ord som betyder olika saker. **Karmen** är ramen i väggens hål och finns på varje dörr och fönster. **Fodret** är
listen runt öppningen på väggens yta, och det är den som skiljer sig mellan bostäder. Carls "fönsterkarm" är båda.

- **En rad i Öppningsdetaljer: "Karm och foder".** Foder: Inget · 58 · 70 · 95 mm, slät · profilerad, kulör. Samma
  ordning och samma väljare som golvlisten. Sökorden karm, foder, fönsterkarm och dörrfoder leder dit.
- **Förval per sort:** dörr har foder, fönster har foder, öppning har inget, innerfönster har varken foder eller synlig
  karm ("Utan karm, glaset sitter i väggen"). Sorten avgör, och ett innerfönster heter redan så av sig självt (3 dec).
- **Samma fråga:** "Samma foder på 9 andra dörrar? Ja · Välj…". Dörrar och fönster frågas var för sig, innerfönster är
  aldrig med.
- **Båda sidor som standard, varje sida går att ändra (Carl 8 dec).** En dörr får samma foder på båda sidor och alla
  dörrar samma, så det vanliga kräver inget val. Varje sida går att ändra för sig: inget foder, en annan sort eller ett
  annat mått, som ett band per sida i raden "Karm och foder" (som väggens band per sida). En sida som avviker räknas
  för sig i Mängder och står kvar när frågan "Samma foder på 9 andra dörrar?" besvaras.
- **Ritas** i väggvyn som en hårfin kontur i fodrets bredd runt öppningen, och i 3D som en platt list. Inte i planen:
  ett foder syns inte uppifrån i den skalan.
- **Räknas** i Mängder som löpmeter per sort, per väggsida (två stående och ett överstycke på varje sida, alltså båda
  sidor av en innerdörr, ungefär 10 m per dörr). Det är effekten: listerna att köpa står på samma lista som golvlisten.
- Måtten 58, 70, 95 är min minnesbild av bygghandelns sortiment. Arbetshästen tar listan ur en bygghandels sortiment
  med källa, som för kulörerna.

## § 4 Taklinjen

- **En rad i Taket: "Takfärgen går ned på väggen": Nej · 10 · 15 · 20 mm.** Den bor i Taket för att kulören är takets.
  En rad bland väggens ytskikt skulle ge två ställen för samma färg.
- **Förval Nej.** Samma fråga efter valet: "Samma i 5 andra rum?".
- **Ritas** i väggvyn som ett band i takets kulör med en hårfin linje under, och i 3D. Är tak och vägg lika vita syns
  bara linjen.
- **Skrivs** som en rad i rummets instruktion till målaren ("Takfärg ned 15 mm på väggen").
- **Effekten är svag och sägs som det:** färgåtgången ändras inte, värdet är instruktionen till målaren. Byggs sist, och
  bara om § 1 visat att frågan efter valet fungerar.

## § 5 Formen som egenskap

**En sort får ett kort i biblioteket när den ändrar greppen eller raden i kaplistan. Ändras bara tvärsnittet är det
raden Form på saken.** Orden är virkeshandelns, som redan säger rundstav, halvrundstav och kvartsstav.

- **Pelare: ett kort.** Form: Rund · Halvrund · Kvartsrund · Kantig. Samma fält som bordets form (`metadata.form`), två
  värden till. Diametern står kvar när formen byts. Halvrund står mot väggen, kvartsrund i hörnet.
- **Sökningen pekar på formen:** "halvpelare" och "pilaster" hittar kortet Pelare och ställer ut den halvrund. Gamla
  `structure_pillar_half` i sparade ritningar och i importen läses som Pelare med formen Halvrund. Kortet försvinner ur
  biblioteket, inget i en ritning ändras.
- **Programmet föreslår, byter aldrig själv:** en rund pelare som står mot en vägg får "Gör halvrund mot väggen" i
  raden vid klicket, och "Gör kvartsrund i hörnet" i ett hörn. En hel pelare intill en vägg kan vara avsikten.
- **Platsbyggt får två kort: Skiva och Stav.** Skivan har yta, staven har längd och ett tvärsnitt. Stavens Form:
  Kantig · Rund · Halvrund · Kvartsrund · Rör · Vinkel. Vanliga mått som snabbval (45 × 45, 22 × 45, 45 × 95, Ø 28).
  Kaplistan använder bygghandelns ord för sorten, så att raden går att handla efter (Carl 8 dec: "det som är mest
  vedertaget för marknaden"): Kantig heter Regel från 45 mm, annars Ribba; Rund heter Rundstav, Halvrund Halvrundstav,
  Kvartsrund Kvartsstav, Rör Rör, och Vinkel Vinkellist i trä och Vinkelprofil i metall. Raden blir "Regel 45 × 45 ·
  2 100 mm" eller "Kvartsstav 15 × 15 · 900 mm". Sökorden är samma ord plus kvartsrundlist och halvrundlist. Orden är
  min bedömning av vad bygghandeln skriver; arbetshästen stämmer av dem mot en bygghandels sortiment innan bygget.
- **Golvlist, foder och taklist är inte objekt.** De hör till rummet och öppningen (§ 1 och § 3) och räknas där. En
  list på en möbel är en Stav.
- **Rundade hörn** går på det man sågar själv: skiva, bänkskiva, egen möbel. Greppet följer grammatiken 3 dec: andra
  klicket går in till hörnet, hover visar radien, drag inåt rundar, en siffra går att skriva. Raden i panelen (finns)
  står kvar som sifferväg. Bord och matta har raden Form. Skåp och vitvaror rundas inte: de tillverkas inte på plats.
  Kaplistan skriver "R 50 på 2 hörn".

## Arbetshästens pass, i ordning

1. **Golvlisten i hela bostaden** (§ 1, § 2): frågan över rum, förslaget i ett rum utan val, raden i panelen för flera,
   Mängder per sort som väg in. Done: e2e sätter golvlist i ett rum i demot, svarar Ja, och Mängder visar en rad med
   rätt antal rum, utan badrummet.
2. **Pelarens form** (§ 5): litet, och lagar en regel som är bruten sedan 30 nov. Done: sök "halvpelare" ställer ut
   kortet Pelare som halvrund, och en sparad ritning med det gamla objektet ser likadan ut.
3. **Karm och foder** (§ 3): raden, väggvyn, 3D, Mängder.
4. **Stav i Platsbyggt** (§ 5): hör till 3D-rondens kort (Carls önskemål 8 dec).
5. **Hörnets grepp** (§ 5).
6. **Taklinjen** (§ 4).

Steg 1 och 3 ändrar det man ser: Carl provar på localhost:5002 före push.
