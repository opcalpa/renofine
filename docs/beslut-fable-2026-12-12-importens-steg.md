# Dom 12 dec: blir importen stadigare med fler modeller, skilda steg och "kvantisera mot bilden"?

Kort: `import-pipeline-stages-and-quantize-2026-12-12`. Omdömesmodellen, ingen produktkod skriven. Väntar på Carls ja.

- **Action:** tre förslag i ordning: (A) vad en ritad sak ÄR läses av modellen ur ett urklipp, ritningen säger var;
  (B) fotots saker får veta vilket rum de står i; (C) "Rätta till mot bilden" som eget sista steg, senare.
- **Goal:** samma ritning ger samma inredning varje gång, också när ytan ändras några procent, för att sorten inte
  längre hänger på ett mått. Hallen får inte sovrummets säng.
- **Evidence:** uppmätt 12 dec på 13 bilder och 32 urklipp, se § 1 och § 2. Facit till urklippen är handläst av mig.
- **Measure:** vacklet (samma bild vid 0,94 · 1 · 1,06 av ytan) under en sak per bild i snitt, ingen bild över tre,
  och inredning mot facit sjunker inte. I dag: 23 av 81 saker utan koder, 24 av 89 med.
- **Plan B:** sjunker inte vacklet under hälften med (A) byggs den inte ut; då breddas mm-reglerna som 11 dec § 4 sa.

## § 1 Vad som mättes

**Vacklet sitter inte i modellen.** Samma inspelade modellsvar, tre skalor (±3 % i längd), 13 bilder (12 held-out och
Gotlandsgatan): 23 av 81 saker byter sort, kommer till eller försvinner. Inget modellanrop ändras mellan körningarna,
så fler modeller på samma fråga kan inte ta bort det.

| Vad som händer med saken | Antal |
|---|---|
| Finns vid en eller två skalor, saknas vid resten | 19 |
| Byter sort (toalett vid en skala, tvättställ vid en annan) | 2 |
| Två rutor för samma sak vid vissa skalor | 2 |

**De vacklande sakerna finns nästan alltid på bilden.** Jag tittade på de 20 från held-out
(bilden: /Users/calpa/PA/l/rf-vackel.png). 18 är riktiga saker, 2 är inget (ett dörrslag, en trappa). När saken
fanns med var sorten fel i fyra fall: en toalett kallad tvättställ, ett tvättställ kallat toalett, en dusch kallad
tvättställ, en tom bänk kallad toalett. Orsaken är densamma i alla: `classifyFixture` avgör sorten med band i mm
("kortsida 350–450, långsida 600–750 = toalett"), och skalan är inte känd bättre än några procent. En sak på
gränsen faller över kanten.

**Modellen ser vad saken är.** Urklippsprovet: 260 px runt varje sak, en röd prick, frågan "vad är ritat vid pricken?"
med 15 ord att välja på. 32 saker (de 20 vacklande och 12 från Gotlandsgatan), två körningar per modell.

| Modell | Rätt, körning 1 | Rätt, körning 2 | Samma svar båda gångerna |
|---|---|---|---|
| Sonnet 5.5 | 32 av 32 | 32 av 32 | 31 av 32 (dörrslag / golv, båda godkända) |
| Haiku 5.5 | 31 av 32 | 29 av 32 | 30 av 32 |
| Dagens mm-regler, samma 20 vacklande | 14 rätt sort när saken fanns | | saknas vid minst en skala: 19 |

De två falska sakerna avvisade Sonnet båda gångerna ("golv", "trappa"). SK blev skåp och K/F kyl/frys båda gångerna;
dagens läsare kallar båda "appliance" i evalens lista. Kostnad: 128 anrop, 45 k tokens in och 27 k ut, alltså ungefär
350 in och 210 ut per sak. Rådata: /Users/calpa/PA/l/rf-urklipp.json

Det provet INTE visar: facit är handläst av mig (en modell), så Sonnets 32 av 32 är delvis två modeller som håller
med varandra. Carl bör se bilden. Provet förutsätter också att rutan redan är hittad; se § 2 punkt 2.

**Mätaren läser inte koderna som appen gör.** `evals/run-picture-import.mjs` ger inte sorteringen de skrivna koderna
(G, TM, K/F), det gör appen (`pictureImport.ts` rad 328–329). Jag körde om med koderna inlästa på samma sätt:

| | Utan koder (evalen i dag) | Med koder (som appen) |
|---|---|---|
| Alla 13 bilder | 23 av 81 vacklar | 24 av 89 vacklar |
| Gotlandsgatan | 3 av 11, hittar 1–3 av 4 garderober | 2 av 14: städskåpet ST saknas vid två skalor, tvättstället blir två |
| ho06 | 2 av 4 | 4 av 5: K/F och TM/TT försvinner vid den största skalan |

Koderna lagar alltså garderoberna på Gotlandsgatan men tar inte bort vacklet: en kod utan hittad ruta får en
standardruta, och rutan sorteras ändå med mm-band. Evalen bör läsa koderna som appen, för att talet annars gäller en
annan läsare än den Carl provar. Bara tre av de 13 bilderna har koder i sina inspelade svar.

## § 2 Domen, per tanke

### Fler modeller som samarbetar: tillför inte, som det är tänkt
Två modeller på samma fråga ger två svar ur samma bild, och är de överens om ett fel syns det inte (självkontrollens
tak). Och felen sitter inte där: namnen och koderna lästes rätt, och Sonnet svarar samma sak två gånger av två. En
andra läsning tillför bara när den läser något ANNAT än den första. Det är förslaget nedan: måtten och utseendet är
två källor om samma sak.

### Skilda steg: tillför, men delade efter vem som kan svara, inte efter antal
Carls fem steg finns redan till hälften. Så här står de mot koden:

| Carls steg | I dag | Dom |
|---|---|---|
| 1 Yta och väggar | Geometri ur bildens bläck, namnen från modellen | Rätt delat. Lagarna 12 dec lagade det som var fel. |
| 2 Möbler och inredning, vad och vilka | mm-band avgör sorten, koden hjälper om den finns | **Här är felet.** Blir (A). |
| 3 Rätta lösa sakers placering | Placeringsregeln (`furnishLayout`) | Ingen modell: riktning och koordinater är det modeller vänder på. |
| 4 Felsök och rätta | "Se över ritningen" | Får innehåll först med (A): mått och utseende som inte går ihop blir frågan. |
| 5 Sista småsaker | "Rätta alla" | Finns. |

**(A) Ritningen säger var, urklippet säger vad.** Samma regel som för fotona, nu på planen själv:
1. Geometrin hittar rutorna och ger läge och mått, som i dag.
2. Rutorna släpps in generöst: det som i dag faller på en kant i mm ska med som kandidat (antagande: unionen av tre
   skalor räcker, mäts först, ingen AI behövs för det).
3. Modellen får ett urklipp per ruta och svarar med ett ord. "Golv", "trappa" och "dörrslag" stryker kandidaten.
4. Sorten läses en gång och följer saken när ytan ändras ("Läst en gång, måtten får ändras"). Då kan inredningen
   inte vackla med skalan, för att skalan inte längre avgör sorten.
5. mm-reglerna står kvar som kontroll: en "toalett" som blir 900 mm bred ifrågasätter skalan, och det blir en rad i
   "Se över ritningen". Två källor som är överens är säkra, två som är oense är en fråga.

Det här ersätter 11 dec § 4:s väg "bredda reglerna, sedan vackelfrågor" om mätningen håller, för att breddade band
flyttar kanten men tar inte bort den.

### Kvantisera mot bilden: eget sista steg, inte nu
- **Direkt efter en import tillför den inget.** Väggarna kommer redan ur bildens bläck, så att rätta dem mot samma
  bild med samma läsare ger samma svar. Uppmätt: på Gotlandsgatan ligger 0,28 m² vägg innanför rummen, 0,4 % av golvet.
  De tre felen 12 dec var fel beslut om vilka pixlar som är rum, inte slarv i läget, och lagades för alla bilder.
- **Den tillför där något INTE kom ur läsaren:** väggar ritade för hand över en bild, en ritning som ändrats efteråt,
  och en import gjord med en äldre läsare (Carls projekt 1443795b har planen från 26 nov).
- **Formen:** ingen ny mekanism. Det är "Rätta till" med bilden som mål ("Rätta till mot bilden"), med tolerans,
  Ångra och en rad som säger vad som flyttades. Den kräver bilden ovanpå ("Jämför med ritningen"), som väntar på ja.
- **Mätning som avgör, före bygge:** flytta varje vägg på de 17 bilderna 30–80 mm åt slumpvis håll och räkna hur
  många som kommer tillbaka inom 10 mm, och att ingen vägg flyttas fel. Under 90 % eller en enda fel flytt: stannar
  vid att bilden visas ovanpå, utan tangent. Min bedömning: byggs efter (A), för att behovet är sällsynt.

## § 3 Det andra i överlämningen

- **Inredningen vacklar med skalan:** följer av (A), se ovan.
- **"SK" två gånger i köket:** samma rot. Urklippet skiljer SK (skåp) från K/F (kyl/frys) båda körningarna. Inte sett
  i appen av mig, bara i evalens lista.
- **Sängen i fel rum:** antagandet "fotona sorterades till Hall" föll. De inspelade svaren lägger fem foton med
  dubbelsäng i Sovrum, och sovrummets förslag har sängen. Det som är fel: **en sak som syns genom en dörr hamnar i
  rummet där fotot togs.** Modellen skriver själv "(sovrummet)" i texten, men saken har inget fält för det. I tre
  hallfoton (12, 26, 27) ger det hallen en säng, en fåtölj och en soffa: 6 av 119 bibliotekssaker i 34 foton.
  Dessutom frågar sovrummet "vilket rum?" för att fyra av sex foton nämner vardagsrummet som alternativ; vad som
  väljs när allt godkänns på en gång har jag inte sett.
  **(B)** saken får fältet "står i" (här, eller ett namngivet rum), för att modellen ser det och redan säger det.
  Saker som står i ett annat rum går till det rummets lista. Mäts gratis på de inspelade svarens texter först;
  omläsning av 34 foton kostar ungefär 0,90 USD. Arbetshäst-jobb efter ja.

## § 4 Ordning och vad som väntar på Carl

1. Evalen läser koderna som appen (arbetshästen, en mätare, ingen produktkod).
2. (A) steg 2: mät om unionen av tre skalor fångar alla 18 riktiga saker utan fler falska än urklippet stryker.
3. (A) byggt bakom mätaren: vacklet och inredning mot facit före och efter. Omdömesmodellen för ordningen,
   arbetshästen för anropet och raden i "Se över ritningen".
4. (B) fotots saker får sitt rum.
5. (C) mätningen för "Rätta till mot bilden", sedan beslut.

Väntar på Carl: ja eller nej till (A) och (B), och en blick på bilden med de 20 vacklande sakerna.

## § 5 Byggt 12 dec (arbetshästen, efter Carls "kör")

**(A) i bfac96a0.** Rutorna som geometrin hittar (17 av 18 riktiga saker fanns redan som rutor vid ankarskalan, de
flesta slängdes som "object") skickas som urklipp i ETT anrop per bostad; ordet blir sakens sort (`readAs`) och följer
med när ytan ändras. Delad prompt `supabase/functions/_shared/planThings.ts`, `read-plan-names` kind `things`.

| Mätt på 17 bilder (12 held-out, Gotlandsgatan, Treor, Killinge ×3) | Reglerna | Urklippen |
|---|---|---|
| Saker som vacklar vid 0,94 · 1 · 1,06 av ytan | 28 av 132 | 8 av 118 (högst 2 per bild) |
| Treor mot facit | 11 av 11 | 11 av 11 |
| Gotlandsgatan i appen (e2e mot modellen) | ST saknas | ST, SK, K/F, 4 G, allt i facit |
| De 32 handlästa urklippen | 14 rätt sort av 20 vacklande | 31 av 32 (den 32:a var ingen ruta) |

Tre saker som mätningen lärde: en röd ram runt rutan i stället för en prick gav sämre (29 av 32, och den flyttade
42 av 233 svar), så pricken står kvar med en mening om duschen; två körningar ger samma ord på 186 av 209 rutor, och
skillnaderna ligger mest på skräprutor; evalen läser nu koderna som appen. Kostnad: i snitt 2 000 tokens in och
440 ut per bostad. De 8 som vacklar är rutor geometrin själv tappar vid en skala, inte sorter som byts.

**(B) i 58f6cc9a.** Fotoläsningen säger per sak var den står (`standsIn`); förslaget per rum lämnar ute det som står
någon annanstans och tar emot det andra rums foton ser stå där. Gotlandsgatans 34 foton omlästa: hallen har bara sin
hylla, sitt konsolbord och sin stol; kökets lånade skrivbord är borta.

**Inte byggt än:** punkt 5 i (A), att måtten ifrågasätter ordet med en rad i "Se över ritningen"; mätningen för (C).
**Kräver deploy:** `read-plan-names` och `read-room-photos`. Tills dess faller appen tillbaka på det gamla.

## § 6 Mätningen för (C), 12 dec kväll (arbetshästen, Carls "kör")

`src/lib/rasterPlan/snapToInk.ts` (bläckbandet tvärs väggen, läst mellan pixlarna) och `--snap-test` i
`evals/run-picture-import.mjs`: varje vägg flyttas 30–80 mm åt båda håll, och snäppet ska hitta tillbaka till samma
bläckband som den oflyttade väggen. Inga API-anrop.

- **17 bilder, 524 väggar.** 309 har ett tydligt bläckband, 215 är oklara och lämnas orörda (ho03 och Treor helt: grå
  eller tunt ritade väggar). 618 försök: **606 tillbaka inom 10 mm (98 %), 11 stannade, 1 inom en pixel, 0 fel flyttade.**
  Grinden i § 2 (minst 90 %, ingen fel flytt) håller.
- Två fel i min egen mätning lagades på vägen: sökbredden 150 mm klippte bandet (mitten hamnade 20 mm fel), och
  hela pixlar (13 mm/px) var grövre än toleransen.
- **Fynd som ändrar § 2:** 268 av 309 väggar ligger mer än 10 mm från bläckets mitt direkt efter importen, de flesta
  ungefär 45 mm, alltid åt samma håll. Läsaren gör väggen 100 mm från rummets insida, medan bläcket är tjockare. Att
  flytta väggens MITT till bläcket skjuter då insidan in i rummet. "Rätta till mot bilden" ska alltså lägga väggens
  insida (eller tjockleken) mot bläcket, inte mitten. Det är en fråga för omdömesmodellen innan något byggs:
  rättas tjockleken vid importen, eller bara insidan av snäppet?


## § 7 Dom 13 dec (omdömesmodellen): tjockleken rättas vid importen, knappen flyttar bara

Frågan från § 6: ska väggens tjocklek rättas vid importen, eller ska bara snäppet lägga insidan rätt? Ingen
produktkod skriven. Väntar på Carls ja.

- **Action:** importen gör väggen lika tjock som sitt bläck, med båda sidor på bläckets kanter (S1). Först därefter
  byggs knappen "Rätta till mot bilden", och den flyttar en vägg, den ändrar aldrig tjockleken (S2).
- **Goal:** en importerad ritning har väggar som ser ut som på bilden, utan en tom remsa mellan väggen och rummet på
  andra sidan, för att tjockleken läses där felet uppstår och inte lagas av en tangent efteråt.
- **Evidence:** uppmätt 13 dec på 17 bilder, se tabellen. Varför-raden om `growToEdge` är läst i koden, inte provad.
- **Measure:** `--band-test`: väggar som är mer än 20 mm tunnare än sitt bläck går från 223 av 309 till under 30;
  sidan mot rummet på bläckets kant från 197 av 295 till minst 270; `--snap-test` "bredvid bläcket" från 268 till
  under 30; `WALLIN` (vägg i rum) stiger inte på någon bild; Gotlandsgatans facit står kvar grönt.
- **Plan B:** stiger `WALLIN` eller tappar dörrar sin vägg: bara väggar med rum på båda sidor får sin tjocklek, ur
  avståndet mellan de två golven, och bläckbandet används inte.

### Vad som mättes (`evals/run-picture-import.mjs --band-test`, inga modellanrop)

| 17 bilder, 524 väggar | Antal |
|---|---|
| Väggar med ett tydligt bläckband | 309 (215 oklara, som i § 6) |
| Importens tjocklek på de 309 | 100 mm på alla 309 |
| Bläckets bredd | median 152 mm, mittersta hälften 110–231 |
| Väggen mer än 20 mm tunnare än bläcket | 223 |
| Väggen inom 20 mm av bläcket | 76 |
| Väggen mer än 20 mm tjockare än bläcket | 10 |
| Vägg med rum på båda sidor: andra sidan kort om bläcket | 95 av 133, median 59 mm glapp |
| Sidan mot rummet ligger på bläckets kant (inom 20 mm) | 197 av 295 |
| Sidan mot rummet kort om bläcket | 55 |
| Sidan mot rummet sticker in i rummet | 43 |

Bläckets bredd per bild har median mellan 100 och 240 mm (ho04 med 50 är tunt ritad). Ytterväggar (rum på en sida)
har median 196, innerväggar 132.

### Domen

1. **Felet sitter i läsaren, alltså lagas det där.** Varje bildvägg får 100 mm (`OUTLINE_WALL_MM`), oavsett vad som
   är ritat. Det är inte slarv i läget utan ett mått som aldrig läses. § 2 sa redan att en knapp direkt efter import
   inte tillför något; en knapp som rättar det importen själv gjorde fel är samma sak med ett tryck till. Det blir en
   lag för alla bilder, som de tre lagarna 12 dec.
2. **Frågan "mitten eller insidan" försvinner när tjockleken är rätt.** En vägg som är lika bred som sitt bläck har
   mitten på bläckets mitt och båda sidor på dess kanter. De 45 mm i § 6 är halva skillnaden mellan 100 och bläckets
   bredd, inget eget fel.
3. **"Insidan är rätt" stämmer bara för två av tre väggar.** 55 väggar står kort om bläcket och 43 sticker in i rummet
   på sidan där rummet ligger. Varför är inte utrett (antagande: hörnsvetsningen och utjämningen av väggar i linje
   flyttar dem efter att de lagts mot golvet). Att bara lägga insidan rätt i en knapp hade lämnat dem. S1 lägger
   båda sidor på bläcket och tar dem i samma lag.
4. **Glappet på 59 mm har en trolig orsak i koden:** `growToEdge` låter en vägg växa fram till grannrummets golv
   bara när glappet är över 90 mm (`COVER_SLOP_MM − 30`). Det måttet är satt för vektorritningar. Nästan alla glapp
   på bilderna ligger under det (Gotlandsgatan: 43, 53, 73, 75, 79, 89).
5. **Två källor för tjockleken, och de ska vara överens.** Bläckbandet tvärs väggen, och avståndet mellan golven på
   var sin sida. Överens inom 20 mm: säkert. Oense: väggen behåller 100 som i dag och räknas i mätaren.
6. **Tjockleken skrivs i klasser, inte som 174, 176, 178.** En pixel är omkring 13 mm och skalan är osäker några
   procent. Bildens väggar samlas till de få tjocklekar bilden har (oftast en för innerväggar, en eller två för
   ytterväggar), avrundade till 10 mm. Väggar i linje hålls lika, som `evenRuns` gör i dag.
7. **De 215 oklara väggarna rörs inte.** De behåller 100. Om en oklar vägg i linje med en läst ska ärva dess
   tjocklek avgörs av mätningen, inte nu.
8. **Knappen (S2) flyttar, den ändrar inte tjocklek.** "En flytt flyttar." Den behövs för det § 2 sa: väggar ritade
   för hand över en bild, och äldre importer. Skiljer tjockleken mot bilden blir det EN rad i "Se över ritningen"
   ("14 väggar är tjockare på ritningen. Gör lika"), aldrig något knappen gör tyst. En tjocklek som användaren själv
   skrivit rörs aldrig ("Läst en gång, måtten får ändras").

### Ordning

- **S1, arbetshästen, efter Carls ja:** tjockleken och båda sidor vid importen, bakom mätarna ovan. Börja med att ta
  reda på varför 98 väggar inte ligger med insidan på bläcket (punkt 3), för att lagen annars byggs på ett antagande.
- **S2, efter S1 och efter Carls prov av bilden ovanpå planen:** knappen och raden i "Se över ritningen". Ritas på
  canvasen först, för att det är en ny rad och en ny knapp.

Det mätningen INTE visar: jag har inte tittat på väggarna i appen, bara på siffrorna. Hur en tunn vägg med glapp ser
ut i planen och i 3D på Gotlandsgatan bör Carl se med bilden ovanpå innan S1 byggs.

### Byggt 13 dec (arbetshästen, S1)

`fitToInk` i `src/lib/vectorPlan/planWalls.ts`, sonden `inkBandProbe` i `src/lib/rasterPlan/snapToInk.ts`, test
`tests/unit/fitToInk.test.ts`. Mätt med `--band-test --snap-test` på samma 17 bilder:

| | Före | Efter |
|---|---|---|
| Väggen mer än 20 mm tunnare än bläcket | 223 av 309 | 6 av 308 |
| Sidan mot rummet på bläckets kant | 197 av 295 | 280 av 295 |
| Glapp mot andra rummet, median | 59 mm | 2 mm |
| Snäpptestet: läst vägg bredvid bläcket | 268 | 20 (0 fel flyttade) |
| Vägg i rum (`WALLIN`), rum, golvyta | | oförändrat på alla bilder |
| Fönster mot facit (held-out) | 72 av 94 | 74 av 94 |
| Dörrar mot facit (held-out) | 64 av 88 | 60 av 88 |

Tre saker mätningen lärde: ett fönsters tunna ram lästes som väggens band (dörrar och fönster är nu hål), en bit
över ett fönster som stod kvar medan grannarna flyttades öppnade ett glapp som blev dörr (biten följer nu grannen),
och en tunn penna på 40–60 mm (ho04) är ingen vägg (golvet 80 mm). Av de fyra förlorade dörrarna var en en dubblett
(ho01) och en 57 mm bred (ho07); ho04 och ho12 tappar en marginell dörr/passage var, inte utrett.
I appen: Gotlandsgatans facit grönt; golven 62,1 → 60,8 m², för att väggarna nu tar sin ritade plats.
