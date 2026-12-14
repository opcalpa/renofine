# Dom 14 dec: vyerna visar den tolkade bostaden (3D, väggvy, Gå runt, fotona)

Kort: `3d-feels-like-the-photos-2026-12-14` (paraplyet) med delkorten `3d-light-whites-read-beige`,
`import-beam-split-at-tee` § 4, `walk-mode-under-3d`, `photos-correct-the-plan`, `photos-loose-furniture-by-source`.
Omdömesmodellen, ingen produktkod skriven. Carls ja 14 dec kväll ("jag godkänner allt").

- **Action:** en regel ("Vyerna visar samma bostad") och åtta steg i ordning: ljuset, väggvyn bär utseendet, väggvyn
  visar hela sidan, Gå runt som fjärde vinkel, ritade ytmaterial, foder ur fotona, möbler efter källa.
- **Goal:** den som lagt in sin bostad känner igen den i varje vy: en vit vägg är vit, ett rum har fyra sidor att
  bläddra mellan i stället för tretton, och det man valt i en vy syns i de andra. Carl kan säga ja eller nej per steg.
- **Evidence:** uppmätt 14 dec på en importerad trea (se § 1). Det som är min bedömning står som det.
- **Measure:** per steg i § 8. För helheten: fotoparen i § 7 (foto bredvid Gå runt och väggvy), gjorda om efter varje steg.
- **Plan B:** ger steg 1 och 2 inte ett tydligt "ja, det är mitt rum" i fotoparen stannar vi före ytmaterialen
  (steg 6) och frågar vad som saknas, i stället för att rita fler material.

Underlag med alla siffror och cirka 80 skärmbilder: /Users/calpa/PA/l/rf-vyerna/ (rapporten `underlag.md`).

## § 1 Vad som mättes

Mätt på "UX-rond 2026-12-04 D" (importerad trea, 91 m², 70 väggar, fyra rum med kulör). **Inte mätt på
Gotlandsgatan:** debug-webbläsaren är inloggad på ett testkonto som inte ser klonen. Fotoparen (underlag c) saknas
därför, se § 7.

**Det beige kommer från miljöljuset, inte från tonmappningen.** Min gissning före mätningen var tonmappningen; den var
fel. Samma vita vägg (#f8f8f6) i Gå runt:

| Väggen vetter mot | Pixel i dag | ΔE mot kulören | Med miljöljuset av |
|---|---|---|---|
| söder | #e5e4e4 | 7,0 | #ababa9 |
| öster | #d7d6d7 | 11,9 | #ababa9 |
| väster | #cfcac4 | 16,2 | #ababa9 |
| norr | #c9c4bd | 18,5 | #ababa9 |

- `SceneContent.tsx:223` lägger en färdig miljöbild ("apartment", styrka 0,5) över scenen "för reflexer". Den är varm
  (rött 1,6–1,9 gånger blått) och lika stark som himmelsljus och grundljus tillsammans. Den lyser olika från olika håll,
  så samma kulör blir neutral på en vägg och beige på nästa i samma rum.
- **Väggarna är för mörka oavsett tonmappning.** Utan miljöljuset får en lodrät yta ungefär en tredjedel av det ljus
  som behövs för att kulören ska komma ut som den är (räknat, och modellen träffar de uppmätta pixlarna exakt).
- **Solen når ingen yta inomhus.** Att släcka den ändrade ingen pixel i rummen. Kommentaren i `Daylight.tsx` säger att
  ljuset faller in genom fönstren; det gör det inte.
- Golven ligger närmast sanningen (ΔE 3–9). Grågrönt tappar sin gröna ton. Dörrblad ΔE 16.

**Väggvyn styckar öppna rum.** Regeln i dag (`wallPages`, edgeRuns.ts): en sida per kant i rummets kontur från 300 mm,
kanter i linje slås bara ihop när samma väggobjekt ligger bakom, och en rumsgräns blir en egen sida "Ingen vägg".

| Rum | Sidor i dag | Varav under 1 m | Håll en människa ser |
|---|---|---|---|
| Vardagsrum | 13 | 6 | 4 |
| Kök | 12 | 4 | 4 |
| Hall 1 | 9 | 3 | 4 |
| Korridor | 6 | 1 | 4 |
| Rum 2 | 6 | 1 | 4 |
| Övriga sex rum | 4–5 | 0–2 | 4 |

**Väggvyn visar redan en del av utseendet, men blekt.** Kulören ritas med 55 % täckning (#c9c6a9 syns som #dcdbcc),
kakel i full färg med fogar, foder som kontur, skåp som ljusgrå lådor. Golvet är en linje med ett ord, taket en
streckad linje. Varken golvets eller takets färg finns.

## § 2 Grundtanken håller, som en regel

**Vyerna visar samma bostad.** Importen och fotona ger en tolkad bostad. Planen ser den uppifrån, väggvyn från en
rumssida, 3D utifrån och Gå runt inifrån. Det en vy vet om en yta eller en sak (kulör, material, mönster, foder, list,
form, om lagret är tänt) hämtar den ur samma beskrivning som de andra. En vy får visa mindre detalj, aldrig en annan
sanning, och ingen vy har egna förval för utseende.

Varför som regel och inte bara som åtta kort: tre av dagens fel är samma fel. Väggvyn bleker kulören med ett eget
tal, 3D färgar den med en miljöbild som ingen annan vy har, och golvet finns i två vyer av tre. Var och en lagad för
sig kommer tillbaka nästa gång en yta får en ny egenskap. Regeln hänger på "Vyn är en vinkel, inte ett verktyg" (som
gäller det man GÖR) och lägger till det man SER. Den är samma tanke som en-sanning-per-sak (9 dec), för utseendet.

Spärr: ett test som för varje sorts yta (vägg, golv, tak, kakel, foder, list, skåp, möbel) jämför kulören i datan
med det väggvyn ritar (lika) och med 3D-pixeln i dagsljus (inom toleransen i § 3).

## § 3 Ljuset: fyllnadsljuset är neutralt, bara solen har färg

1. **Miljöbilden bort som ljuskälla.** Behövs reflexer i glas och blanka fronter görs en egen neutral miljö (vit och
   grå, ingen färg). Inget färdigt foto av någon annans lägenhet ska lysa på Carls väggar.
2. **Mer fyllnadsljus, lika från alla håll.** Målet är att en vägg i skugga visar minst fyra femtedelar av sin
   ljushet och en belyst vägg sin kulör. Samma kulör i samma rum får skilja i ljushet mellan väggarna, inte i ton.
3. **Tonmappningen byts till den som bevarar kulören** (Neutral i three.js), när ljuset räcker. Den är gjord för att
   visa en produkt i sin färg; dagens är gjord för film. I mätningen gav den vit vägg mot söder #f2f0f0 mot dagens
   #e5e4e4. Den byts sist, för att mer ljus med dagens tonmappning annars bränner ut golven.
   **Byggt 14 dec kväll: ingen tonkurva alls.** Neutral prövades och mörka kulörer föll ut (ΔE 11–12 på #3d372d och
   #8a6a4a, kurvans fot trycker ihop det mörka). Utan kurva, med ljuset avvägt så att inget vitt når #ffffff, mätte
   alla rum på UX-rond D väggar ΔE högst 5,2 och tonskift högst 1,2. Talen står i `3d/utils/lighting.ts`.
4. **Solen genom fönstren** är ett eget, senare steg, och börjar med ett motbevisförsök: varför når den inget i dag
   (taket, glaset, solens vinkel)? Solfläckar på golvet är det som mest liknar ett foto, men kulören ska stämma först.

Mått (mätaren finns som skript från 14 dec och ska in i repot som en mätare, inte ligga kvar i en tillfällig mapp):
vägg i ljus ΔE högst 6, vägg i skugga högst 10, skillnad i gul-blå ton mellan två väggar med samma kulör högst 2,
golv och möbler fortfarande högst 10. Samma tolv ytor som i tabellen, före och efter.

## § 4 Väggvyn

**4a. Väggvyn bär utseendet.** Kulören i full täckning (en vägg ska ha samma färg som pricken man valde den med),
golvet som en remsa i golvets färg och mönster under väggen, taket i sin färg, skåp och möbler i sin färg. Mått och
text står redan utanför väggytan, så läsbarheten håller. Omålad vägg förblir papper. Inga skuggor och inget ljus:
väggvyn är en ritning, och ritningen är färgsatt.

**4b. Väggvyn visar rummets hela sida.** Ja, Carl har rätt, och så ritar en arkitekt en invändig vy.

- **En sida per håll.** Alla rummets kanter som vetter åt samma håll är en sida, plant projicerade i den ordning de
  ligger. Ett rätvinkligt rum har fyra sidor hur många språng det än har. En sned vägg (mer än 10° från hållen) är en
  egen sida i sin sanna längd. Vardagsrummet går från 13 sidor till 4.
- **Djupet visas med linje och fotavtryck, aldrig med ton.** Där väggen hoppar in eller ut står en tunn lodrät linje
  med måttet ("600 in"). Under vyn ligger sidans fotavtryck ur planen i samma skala, så att man ser vad som sticker
  fram. Ton går inte: väggvyn bär nu kulören (4a), och en ton får aldrig betyda två saker.
- **Öppningar är hål, rumsgränser är öppet.** Dörr, fönster och passage som i dag. En bit av sidan utan vägg ritas
  tom till taket med raden "Öppet mot Kök · 3 290". Sidan "Ingen vägg" försvinner som egen sida.
- **Måttkedjan:** överst hela sidans längd, därunder bitarna mellan sprången, sedan öppningarna som i dag. Bitarna
  summerar till sidan. Språngets djup står vid linjen och räknas inte in.
- **Snutten är ett filter, inte en vy.** Klick på en bit markerar den (raden säger biten och bär kulören, regeln
  "Väggen är en, ytan är rummets"). I raden: "Visa bara den här väggen". Esc går tillbaka till hela sidan. Samma
  mönster som "Visa bara möbeln" i 3D. Dubbelklick är Väggdetaljer, som överallt.
- **Skymmer en bit en annan** på samma håll (en vägg som går in i rummet framför en annan) ritas den närmaste, och den
  bakom nås med filtret. Sällsynt; ingen egen mekanik förrän vi sett det i en riktig ritning.
- **Bläddringen:** "Vardagsrum · norra sidan · 1 av 4", i väderstreck som vyn redan använder.

**Canvasens VaggSida (v43) håller som princip, inte som ritning.** Den visar två bitar i samma plan med en linje där
tjockleken byts, och "Markera hela sidan". Den visar inte språng, öppningar, rumsgränser, fotavtrycket eller kulör
och golv. Den ritas om som ett nytt ritblad (det gamla ligger kvar) med en riktig sida: Vardagsrummets längsta sida i
UX-rond D eller Gotlandsgatan, i tre lägen (hela sidan, en bit markerad, bara den väggen) och bredvid "I dag".

## § 5 Gå runt är den fjärde vinkeln

Vyväljaren blir **Ritning · Väggvy · 3D · Gå runt**. Skälet: Gå runt är just en vinkel på samma bostad (inifrån, i
ögonhöjd), och de tre andra står redan där. En delad knapp gömmer den bakom en pil, och en meny på hover bryter
husregeln. Under huven är det samma scen som 3D, så bytet mellan dem laddar inget om.

- Man börjar i det markerade rummet, annars i rummet man senast tittade på, annars innanför ytterdörren. Aldrig tätt
  intill en vägg: mätningen visade att hallen i dag börjar med näsan i väggen.
- Knappen i 3D:s rad tas bort när valet står i vyväljaren (en väg in, inte två olika). Rummets meny behåller "Gå runt".
- På mobilen finns valet också: att gå runt är att granska.
- Liten ändring, men den flyttar ett val i en vyväljare: ritas som ett litet ritblad först.

## § 6 "Ingen fotoreal" står kvar, och får ett mål

Beslutet från 13 okt gällde tre saker: fotograferade texturer, möbelkatalog och betald rendering. Inget av det
behövs för det Carl ber om, och alla tre står kvar som nej. Det som saknades var ett mål för vad 3D SKA vara:

**Känns igen, inte fotograferad.** Provet är igenkänning: lägg fotot bredvid vyn, säger ägaren "det är mitt
vardagsrum"? Det som bär igenkänningen, i den ordning jag tror att det väger (min bedömning, inte mätt):
1. rummets form och öppningar (finns, ur importen)
2. ljuset: vitt är vitt (§ 3)
3. golvet: material, riktning och ton (finns till stor del)
4. väggarnas kulör (finns i datan, förstörs av ljuset i dag)
5. de stora möblerna på rätt plats i rätt färg (delvis byggt)
6. foder, lister och tak (delvis byggt)
7. textil och småsaker

**Ytmaterial ritas, de fotograferas inte.** Golvets läggning i 3D är redan planens egen ritning målad som textur
(`floorPattern.ts`). Samma väg för resten: träets ådring som en svag tonskillnad bräda för bräda, kakel som ritade
fogar, textil som matt färg. Då är det en ritning med fotonas material, den går att dra om, och planen, väggvyn och
3D ritar ur samma funktion (§ 2). Fotograferade texturer skulle ge en vy de andra inte kan följa.

## § 7 Fotona

- **Foder i trä: egen liten fråga, inte mer i dagens prompt.** `read-room-photos` rörs inte; stöket ligger på
  tröskeln 0,75 och ska inte bära fler frågor. I stället en fråga per rum med foton: "vilken yta har fodren runt
  dörrar och öppningar: vitmålat · trä · syns inte". Fotot säger vad, ritningen vet var öppningarna sitter. Svaret blir
  ett förslag ("Fodren ser ut att vara trä. Ändra i Vardagsrum?"), aldrig en ändring. **Mäts innan något byggs:**
  frågan körs två gånger på Gotlandsgatans rum och fotosviten; under nio av tio rätt och lika byggs den inte.
- **Skrubb med dörr: väntar.** Sedd i en bostad. Husregeln från 27 nov säger att en ny rad ska komma ur ett fel vi
  sett i en riktig import, och ett fall är för lite för en fråga som ska peka ut rätt garderob. Rättas för hand tills
  den setts en gång till; kortet står kvar.
- **Möbler efter källa** (Carls beslut 14 dec, canvasen MoblerKalla): passar regeln rakt av. Lagret "Möbler från
  fotona" är ett läge för bostaden, så det som är släckt i planen är släckt i väggvyn, 3D och Gå runt.
- **Fotoparen (underlag c) är inte gjorda.** De kräver Gotlandsgatan, som debug-webbläsarens konto inte ser. De är
  måttet på hela domen, så de görs före steg 1: foto 08, 10, 11, 13 bredvid samma vinkel i Gå runt och väggvyn.
  Ett oberoende prov utöver Carls öga: en agent som bara får ett foto och fyra bilder ur Gå runt ska peka ut rätt
  rum. Det är en modell som dömer och alltså en källa, inte ett bevis.

## § 8 Stegen i ordning

| # | Action | Goal | Evidence | Measure |
|---|---|---|---|---|
| 0 | Fotoparen på Gotlandsgatan, och pixelmätaren in i repot | det finns ett före att jämföra mot | saknas i dag | fyra par sparade; mätaren ger tabellen i § 1 |
| 1 | Ljuset: miljöbilden bort, neutralt fyllnadsljus, sedan tonmappningen (§ 3) | vita rum är vita, samma kulör ser lika ut på alla väggar | uppmätt: ΔE 7–18, miljöljuset av ger samma pixel åt alla håll | ΔE högst 6 i ljus, 10 i skugga, tonskillnad högst 2, golv högst 10 |
| 2 | Väggvyn bär utseendet (§ 4a) | kulören man väljer är den man ser; väggvyn liknar rummet | uppmätt: 55 % täckning, inget golv, inget tak | väggvyns färg lika med datan för varje sorts yta |
| 3 | Rita VaggSidaHel och Gå runt i vyväljaren på canvasen | Carl kan ändra innan kod skrivs | husregeln Förslag först | Carls ja eller ändringar |
| 4 | Bygg hela sidan (§ 4b) | ett rum bläddras på fyra sidor | uppmätt: 13, 12 och 9 sidor i tre rum | sidor per rum lika med antal håll; ingen sida "Ingen vägg"; bitarna summerar till sidan |
| 5 | Gå runt som fjärde vinkel (§ 5) | Gå runt hittas utan att leta | Carls ord 14 dec; upplevt | blind granskare som ombeds "gå runt i lägenheten" klickar rätt först |
| 6 | Ritade ytmaterial: trä, kakel, textil (§ 6) | golv och ytor liknar fotonas material | min bedömning | fotoparen; planen, väggvyn och 3D ritar ur samma funktion |
| 7 | Foder ur fotona: mät, bygg sedan (§ 7) | träfoder kommer som förslag | sett i en bostad; antagande att modellen ser det | nio av tio rätt och lika i två körningar, annars inget bygge |
| 8 | Möbler efter källa, lagret i alla vyer | annonsens möbler stör inte, egna foton ger en möblerad bostad | Carls beslut 14 dec | Carls ja på MoblerKalla; lagret släckt i en vy är släckt i alla |

**Plan B för gruppen:** når steg 1 inte måtten utan att golven bränns ut får väggar en egen ljusstyrka (kortets
Plan B). Blir hela sidan (steg 4) svårläst i rum med många språng behålls dagens sidor som filtret och hela sidan
blir en översikt utan grepp. Senare, utan nummer: solen genom fönstren (§ 3 punkt 4) och skrubben (§ 7).

Steg 1 och 2 ändrar inget i uppbyggnaden och byggs direkt, med prov på localhost:5002. Steg 3 kan ritas samtidigt.
Steg 4 och 5 väntar på Carls ja på canvasen. Allt bygge är arbetshäst-jobb.

## § 9 Det som ändras i reglerna (på Carls ja)

- Ny: **Vyerna visar samma bostad** (§ 2).
- "En rumssida är en vägg": väggvyn visar rummets hela sida per håll, språng som linje med mått och fotavtryck under,
  snutten som filter (§ 4b). Ersätter meningen om "en tunn lodrät linje bara där något skiljer", som blir ett fall av det.
- "Gör inget fult" får raden: 3D ska kännas igen, inte se fotograferad ut; ytmaterial ritas (§ 6).
- "Vyn är en vinkel": vinklarna är fyra, Gå runt står i vyväljaren (§ 5).

## § 10 Efter Carls genomgång av Gotlandsgatan (14 dec kl 22): det fotona såg ska hamna någonstans

Dömt på omdömesmodellen samma kväll, efter att kopian rättats för hand (79eb280a) och fotoparen tagits om.

- **Action:** fyra små byggen och ett facit, i ordning A–E nedan, och en regel som säger var det fotona såg tar vägen.
- **Goal:** den som lägger in en planbild och foton får en bostad som stämmer utan att rätta den för hand. På
  Gotlandsgatan krävdes 16 handgrepp efter flödet; målet är högst 4.
- **Evidence:** sedd. Carls nio anmärkningar mot fotona, var och en kollad mot fotoläsningens svar och mot koden (§ 10.1).
  Allt kommer ur EN bostad; att det gäller fler är min bedömning tills en andra bostad körts (Plan B).
- **Measure:** antal handgrepp från nyimport + fotoflöde till facit på Gotlandsgatan (A räknar dem), före och efter varje steg.
- **Plan B:** ger en andra bostad (Furusundsgatan eller Rindögatan, foton i `~/PA/Documents/Boende`) andra fel än de
  här, byggs bara A, C och E, som är billiga och ofarliga, och B och D prövas om mot den bostaden innan de byggs.

### § 10.1 Vad genomgången visade

| Carls anmärkning | Visste verktyget? | Varför kom det inte in |
|---|---|---|
| Överskåp över bänken | ja, fotot: "Överskåp ×3" | låg i listan "Att rita in, från fotona"; ingen tryckte Lägg in |
| Ugn under hällen | ja, fotot: "Spis med ugn" | samma lista; planens spis-symbol blev en häll |
| Köksfläkt | ja, fotot | samma lista |
| Element under fönstren | ja i köket (listan), nej i sovrummet | samma lista; sovrumsfotot nämnde inget element |
| Skåp vid sovrumsfönstret finns inte | nej | mäklarritningens möbelsymbol stod som sanning |
| Skrivbord och stol står i lilla rummet | ja, foto 11: "ett rum med skrivbord och stol" | fri text som ingen läser; symbolen stod kvar i sovrummet |
| Öppning mot hallen, ingen dörr | ja, foto 11: "utan dörrblad" | fri text; fältet sa ändå "door" |
| Takfärgen 10–15 cm ned | halvt, foto 14 frågade "målad taklist?" | inget fält för svaret; valen var 1–2 cm |
| Toaletten i dörren | ja, kontrollen finns för alla ritningar | frågan hade bara Ta bort saken · Ta bort dörren, inget rätt svar |

Mönstret: av nio saker visste verktyget sju. Tre vägar läcker. (1) Det såg saken och väntar på ett tryck per sak i en
panel man måste hitta. (2) Det skrev saken i fri text och ingen kod läser den. (3) En symbol på mäklarens ritning
väger tyngre än ett foto. Ingen av dem är ett läsfel. Felet ligger efter läsningen.

### § 10.2 Regeln: det fotona såg hamnar någonstans (Carls ja 14 dec kväll)

Allt fotoläsningen säger om ett rum slutar på ett av tre ställen, och aldrig i en text som ingen läser:

1. **I ritningen**, när platsen följer av något ritningen redan har: fläkten över hällen, ugnen under den,
   överskåpen över underskåpens rad, elementet under rummets fönster. Det är ingen gissning, det är en relation
   (regeln "Handen säger vad man menar": relationen först). De går in i klump, förvalt Ta med, ett Ångra.
2. **Som en fråga**, när fotot säger emot sorten på något ritningen har: dörr eller öppning, kantigt eller runt,
   skåp eller skrubb. En fråga per sak med fotot bredvid (regeln "Annonsen säger vad, du säger ja" tillåter redan detta).
3. **I rummets lista**, när platsen inte går att veta: lösa möbler, och fasta saker utan något att hänga upp dem på.

Det här ändrar inte "Fotona säger vad, ritningen säger var". Det skärper den: en fast sak placeras aldrig på en
gissad plats, men en plats som ritningen själv pekar ut är inte gissad. Raden i `applyPhotoProposal.ts` ("never
placed from a photo") skrivs om till det.

### § 10.3 Besluten, i den ordning de byggs

**A. Facit först (arbetshäst, litet).** Den handrättade kopian är nu det bästa facit vi har för hela kedjan planbild
+ foton. Frys den: skriv ut rummens fasta saker, öppningarnas sort, taklinjer och toalettens vägg till
`Eval/Annonser/Gotlandsgatan 71 (Tradition)/facit-efter-foton.json`, och en räknare som kör nyimport + fotosvar
(de sparade, `photo-answers.json`, inga nya modellanrop) och räknar handgreppen till facit. I dag 16: sju saker att
lägga in, två sorter att byta (dörren, väggens höjd), en sak att flytta (toaletten), fyra möbler att ta bort eller
flytta, två taklinjer. Utan räknaren vet vi inte om B–E hjälper. Regeln "Importen bevisas genom efterarbetet".

**B. Lägg in där det hör hemma (arbetshäst, medel).** Listan "Att rita in, från fotona" får en knapp överst:
"Lägg in 5 där de hör hemma", för de rader som har en relation i ritningen. Fyra relationer, inga fler i första
snittet: över hällen (fläkt), under hällen (ugn), över underskåpens rad (överskåp, så många fotot räknade, från
hällen och utåt, aldrig över fönster eller högskåp), under fönstret (element; ett fönster i rummet = säkert, flera =
ett per fönster upp till fotots antal). Det som inte har en relation står kvar som i dag med Lägg in · Stryk.
Samma knapp i telefonens fotoflöde, där raden i dag säger "Sågs, ritas på datorn". Ger 7 av 16.

**C. Fotots kopplingar frågar om dörrens sort (arbetshäst, litet).** Säger ett foto "utan dörrblad" eller "öppning"
om vägen till ett namngivet rum, och ritningen har exakt en dörr mellan de två rummen: frågan "Fotot visar en öppning
utan dörr mot Hall" med fotot, Gör till öppning (förvalt) · Behåll dörren. Orden läses ur svarets text, som det runda
bordet (`roundSeen`), ingen ändring av prompten och alltså ingen ny risk i läsningen. Fler än en dörr mellan rummen:
ingen fråga. Fyller kortet photos-correct-the-plan. Ger 1 av 16, och är mönstret för punkt 2 i regeln.

**D. Mäklarritningens lösa möbler följer samma gräns som annonsens (väntar på Carls ja på MoblerKalla).** Beslutet
14 dec (kort photos-loose-furniture-by-source) gäller fotonas möbler. Genomgången visar att planbildens
möbelsymboler är samma sak: skrivbordet, stolen och två bokhyllor stod fel, sängen mot fel vägg, fyra av fyra
kontrollerade. Vid en mäklarlänk läggs planbildens lösa möbler i lagret "Annonsens möbler", förvalt av, precis som
fotonas. Kök, sanitet, garderober märkta G och allt annat som följer med vid en flytt står kvar. Ingen ny mekanism,
kortet får raden. Ger 4 av 16.

**E. Frågan "står i dörren" får rätt svar (arbetshäst, litet).** Raden i "Se över ritningen" har Ta bort saken ·
Ta bort dörren. Finns en fri vägg i samma rum där saken ryms: första valet blir "Flytta till väggen bredvid", och
planen visar var den hamnar innan man trycker. Ger 1 av 16, och gäller alla ritningar, inte bara importer.

**Inte nu, och varför:**
- *Ugn under varje häll och element under varje fönster utan källa.* Det är ett antagande om bostaden, inte något
  någon sett. Med foton löser B det; utan foton är det användarens sak. En bostad med golvvärme får annars element
  hon måste ta bort.
- *Fotoläsningen fångar taklinjen.* Ett nytt fält ändrar prompten, signalen är svag när tak och vägg är vita, och
  vi har en bostad att mäta på. Valen är rättade (15 · 100 · 150 mm), raden finns. Tas upp igen när tre bostäder
  med färgat tak finns att mäta mot.
- *G som skåp eller skrubb.* Ett fall. Blir ett eget kort med låg prioritet: en garderobssymbol med en dörröppning
  framför sig är en fråga, inte ett skåp.
- *Väggens höjd över skrubbdörren (2 400).* Ett fall, orsaken inte utredd. Kort, ingen dom.

Efter A–E: 16 handgrepp blir 3 (väggens höjd, två taklinjer), plus de tryck som B, C och E kostar. Målet högst 4.

**Carls ja 14 dec kväll:** "vi kör på detta och enligt dina rekommendationer för varje, med hänsyn till att vi
optimerar för ett så stabilt universellt verktyg som möjligt, ej enbart för att trimma verktyget mot just
gotlandsgatan". Ordningen blir Plan B från början: A, C, E byggs; B och D prövas mot en andra bostad innan bygge,
och varje relation i B måste hålla i båda.

### § 10.4 Det som ändras i reglerna (på Carls ja)

- Ny: **Det fotona såg hamnar någonstans** (§ 10.2).
- "Fotona säger vad, ritningen säger var" får meningen: en plats som följer av något ritningen har är inte en gissning.
- Kortet photos-loose-furniture-by-source: planbildens lösa möbler räknas som annonsens.

### § 10.5 Byggt 14 dec natt (arbetshästen), och vad den andra bostaden ändrade

- **A, facit och räknare:** `src/lib/planFacit` + `evals/plan-facit.mjs`; kedjan i `e2e/planner-listing-link.spec.ts`
  med `RF_LISTING_DIR` (planbild och foton ur sparade svar, den gröna knappen i varje steg). Gotlandsgatan: 21
  handgrepp. Räknaren hittade direkt ett fel som ingen sett: de sparade svarens rumsnamn ("Kök") mot importens
  ("KÖK") gjorde att alla 34 foton gick till det första rummet som erbjöds. Fotots namn skrivs nu om till
  ritningens stavning där svaret kommer in: 21 → 19, och varje rum får sina foton.
- **C, dörrens sort:** mätt före bygge. Sortfältet hade fel 5 av 11 på Gotlandsgatan (rätt 9 av 9 i hem A), och
  "öppen dörröppning" eller "ingen dörrblad syns" beskriver lika ofta en uppslagen dörr (sovrummets, som är en dörr).
  Därför räknas bara uttryckliga ord ("utan dörrblad", "öppning utan dörr") och sorten öppning. Dagens import ritar
  redan Gotlandsgatans hall–vardagsrum som öppning, så frågan flyttar inte siffran här; den är skyddsnätet.
- **E, ur dörren:** Se över ritningen föreslår först "Flytta till väggen bredvid": närmaste plats i samma rum där
  saken ryms hel, fri från dörrar och 400 mm framför dem. Gotlandsgatans wc landar innanför dörren. Kvar: planen
  visar inte platsen innan man trycker.
- **B, prövat mot hem A innan bygge:** fläkt över hällen, ugn under hällen och överskåp över raden höll; element
  under fönstret föll (hallens element, inget fönster) och står kvar i listan. Fotots antal överskåp går inte att lita
  på (Gotlandsgatan räknade ett av tre): raden bestämmer antalet, fotot bara om de finns.
- **B på Gotlandsgatan:** Lägg in 3 i köket (fläkten, två överskåp): 19 → 16. Ugnen gick inte in, något står
  redan under hällen i nyimporten, och då rör regeln inget. Det tredje överskåpet saknar underskåp att stå över.
- **D väntar:** bara en sparad annons finns att pröva mot, och Carls ja på MoblerKalla saknas.
