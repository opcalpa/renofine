# Spisen sitter i väggen: stommen går ut i rummet, eldstaden går in

Omdömesmodellen 2026-12-12, på Carls fråga samma dag (skärmbild: "Öppen spis i hörn" som en grå låda i 3D).
Bygger vidare på `beslut-fable-2026-12-07-horn-spis-och-foto-till-platsbygge.md` § 1–2. Väntar på Carls ja.

- **Action:** spisen får ett mått "Går ut i rummet", eldstaden går av sig själv in i väggen bakom, och stommen byggs
  av riktiga delar i 3D (stomme, hylla, eldstad med tegel och ved) i stället för en låda med målad framsida.
- **Goal:** Carl ställer en spis mot en vägg eller i ett hörn och den ser inbyggd ut i plan, väggvy och 3D, utan att
  han ritar om väggen. Han drar i framsidan för att bestämma hur långt ut den går.
- **Evidence:** sett i IMG_0280/0281 (Carls spis: putsad stomme i hörnet, stenhylla med rundat hörn, välvd öppning,
  tegel i eldstaden, tegel på golvet). Sett i koden: 3D ritar i dag en låda med väggvyns teckning som bild på
  framsidan (`frontTexture.ts`), och väggar kan redan ha en nisch i alla vyer (`sceneModel.ts`, `openingKind: 'niche'`).
  Att murade spisar nästan alltid är inbyggda och bara kaminer står fritt är min bedömning, inte en uppmätt siffra.
- **Measure:** en blind provare får "ställ en öppen spis i vardagsrummet så att den ser inbyggd ut" och gör det i 3D
  utan att skriva en siffra. Carl känner igen sin egen spis i 3D bredvid IMG_0281.
- **Plan B:** blir det härledda hålet i väggen rörigt (väggskarvar, hörn): eldstaden hålls inom stommens eget djup
  och "Går ut i rummet" får ett minsta mått på 250 mm. Då rörs inte väggen alls.

## 1. Stommen är ett objekt, hålet är härlett

1. **Spisen är fortfarande en sak** som ställs, flyttas och tas bort som allt annat. Den står med ryggen mot en vägg
   eller i ett hörn (placeringsregeln är orörd, inget överlapp med väggen).
2. **Måttet Djup heter "Går ut i rummet"** på spisen. 0–900 mm, förval 300 för rak (i dag 600), 900 kvar för hörn.
   Det dras i stommens framsida i plan och 3D och skrivs i raden. Vid 0 är bara öppningen och hyllan kvar på väggen.
3. **Eldstaden går in i väggen bakom, av sig själv.** Den är upp till 400 mm djup: först stommens eget djup, resten in
   i väggen, och minst 50 mm vägg står alltid kvar. Det är samma sak som en nisch (ett hack som inte ändrar golvet),
   men den sparas inte som en öppning: varje vy frågar "vilka spisar står mot den här väggen" och ritar hålet. Flyttas
   spisen följer hålet med, tas den bort är väggen hel. Väggen delas aldrig, längd och rumsyta ändras inte.
4. **Tunn vägg är inget fel.** Mot en 100 mm innervägg blir eldstaden grundare. Ingen varning, ingen fråga om
   rökkanal. Vill man ha en riktig murstock finns Skorstensstock som objekt, eller så låter man stommen gå ut mer.
5. **Inget val "Inbyggd ja/nej".** En spis mot en vägg är inbyggd. Det som står fritt är en kamin, en egen sort.

## 1b. Tre former: rak, inklämd i hörn, på väggens ände (Carl 12 dec, rättelse)

Carls spis (IMG_0280/0281 och skärmbilderna 12 dec kl 11.36) sitter inte i ett innerhörn. Den sitter på **spetsen av en
innervägg** (väggens ände, ett utåtgående hörn): stommen kläder in väggänden och är tjockare än väggen, eldstaden
öppnar sig snett ut från spetsen och går in i väggänden, hyllan går längre åt vänster längs TV-väggen och ovanför
hyllan fortsätter bara väggen (rättat 12 dec em). Teglet på golvet går runt spetsen. Domen 7 dec § 1 läste fotot fel
(innerhörn mellan TV-väggen och en skorstensstock); det som står där om spisen ersätts av detta.

| Form | Står | Eldstaden går | Snäpper |
|---|---|---|---|
| Rak | ryggen mot en vägg | rakt in i väggen bakom | mot väggen |
| Inklämd i hörn | mot två väggar i ett innerhörn | mot hörnet, ryms oftast i stommen | i innerhörnet |
| På väggens ände | runt en väggände | snett in i väggänden | vid en väggände (ny snäppunkt) |

För väggens ände: måtten är hur långt ut från väggens sida (förval 600), hur långt längs väggen (900) och hur långt förbi
änden (200). Väggänden är solid i stommen, så eldstadens djup tas ur stommen; väggen kortas inte och delas inte.
Raden Form får tre värden; formen följer läget som för hörnet (släpps vid en väggände blir den "På väggens ände").

**Tjockt hörn med hörnglas (Carl 12 dec, fem exempelbilder kl 14.11–14.13).** Ingen fjärde form: det är Front = **Rak
hörna** (ett rätvinkligt block i stället för snett eller rundat) och Öppning = **Hörnglas**, som bara går att välja med
rak hörna. Blocket går då 500 förbi väggänden (i stället för 200) och minst 700 ut, så att en insats med glas åt två håll
(550 + 450, 450–1 000 över golvet) ryms helt i hörnet och elden syns både framifrån och från sidan. Samma val fungerar
inklämt i ett innerhörn: blocket blir fyrkantigt och glaset sitter i dess yttre hörn (bild 4 och 5).

## 1c. Spisen följer väggen runt ett ytterhörn (Carl 12 dec natt, dom 13 dec, väntar på Carls ja)

Carls bild 12 dec kl 23.57: spisen står på vänster vägg fram till ett utåtgående hörn och har bara sin egen tjocklek
på höger sida. I verkligheten går den runt hörnet, lika mycket åt båda hållen, med rundad spets och eldstaden snett ut
ur spetsen. Hans önskan om draget: en rak spis som dras längs väggen mot hörnet lägger sig till slut runt det, och
dras den vidare blir den rak igen längs nästa vägg.

- **Action:** spisen blir ett band längs väggens yta som får vika runt ett ytterhörn; formen "På väggens ände" i § 1b
  ersätts av **Runt hörn**, som också täcker väggänden.
- **Goal:** Carl kan ställa sin egen spis som den står hemma med ett drag, utan att välja form i en rad först.
- **Evidence:** hans bild och ord 12 dec (sedd); att draget känns rätt är min bedömning tills han provat.
- **Measure:** han drar en rak spis förbi ett ytterhörn på :5002 och säger att den gör det han väntade sig.
- **Plan B:** känns bytet i draget ryckigt tas magneten bort och Runt hörn väljs bara i raden Form.

**Besluten**

1. **En sak, tre lägen, samma mått.** Rak, I hörn (innerhörn) och Runt hörn (ytterhörn) är samma spis. Runt hörn
   byter inte fotavtryck som innerhörnet gör: längden längs väggen behålls och delas på två vingar (rak 1 200 blir
   600 + 600 räknat från hörnet), Går ut i rummet behålls (300). Tillbaka till rak är vingarnas summa längden igen.
   Yta, Hylla, Golvskydd, höjd och kulör rörs aldrig av ett formbyte.
2. **Draget: hörnet är en magnet, inte en glidbana.** Spisens mitt fångas av ytterhörnet inom 350 mm (samma räckvidd
   som innerhörnet, `CORNER_REACH_MM`) och spisen ligger då lika mycket åt båda hållen. Utanför räckvidden är den rak
   på den sida handen är, och stannar med sin ände mot hörnet. Det finns alltså inget läge "lite runt hörnet" i
   draget; det är med flit, för att ett band som glider millimetervis runt ett hörn ger tusen former som ingen menar.
   Snäppet visar målet före släpp, raden vid handen säger "Runt hörnet", Cmd släpper magneten, ett Ångra för allt.
3. **Olika långa vingar skrivs, de dras inte fram i flytten.** Mått får två rader när spisen står runt ett hörn:
   "Längs vänster vägg" och "Längs höger vägg" (sedda från rummet), och varje vinges ände har sitt handtag. Carls
   spis med längre hylla längs TV-väggen blir 900 + 400.
4. **Spetsen bär fronten och eldstaden.** Raden Front gäller båda hörnformerna: Sned, Rundad, Rak hörna. Eldstaden
   öppnar sig i spetsens front, snett ut i rummet, och går in i väggens hörn bakom med samma regel som § 1.3 (högst
   400 djup, 50 mm vägg kvar, härlett, aldrig sparat). Fronten är minst 600 bred: räcker inte Går ut i rummet till
   tar snedden eller bågen mer av vingarna, av sig själv.
5. **Väggänden är samma form.** En vinge som inte får plats på sin sida (en innerväggs ände är 100–200 mm) fortsätter
   runt nästa hörn, så att stommen kläder in änden. Ingen egen form, inga egna mått ("förbi änden 200" i § 1b utgår).
   Hörnglas kräver Rak hörna som förut, och blocket blir då så stort som insatsen behöver.
6. **Raden Form:** Rak · I hörn · Runt hörn, värdet följer läget. Väljs Runt hörn i raden flyttas spisen till
   närmaste ytterhörn i rummet (ett Ångra); finns inget är valet grått med raden "Rummet har inget utåtgående hörn".
7. **Hyllan och golvskyddet följer konturen.** Hyllan 30 utanför varje sida som inte ligger mot vägg, golvskyddet
   runt de sidor som vetter mot rummet, rundad kant rundar spetsen. Mängder räknar golvskyddets yta ur samma kontur.
8. **Hyllan väljs per sida (Carl 13 dec).** Runt ett hörn får raden Hylla valet Var: Båda sidor · Vänster ·
   Höger, delat vid hörnets diagonal. Carls spis: Rundad, hylla bara på vänster sida. Rak spis och innerhörn har inget
   Var.
9. **Brasöppningen sitter alltid mitt i fronten, lika mycket åt båda väggarna (Carl 13 dec).** Den följer inte
   vingarnas längd. Dess mått står i raden Öppning: Bredd och Höjd (underkant 120 över golvet som förut). De dras i 3D och
   i väggvyn: ett grepp på sidokanten ändrar bredden lika åt båda håll, ett på överkanten höjden, och måttet syns vid
   handen. Rak hörna: Bredd gäller åt varje håll runt hörnet. Öppningen ryms alltid i fronten och under hyllan; dras den
   större stannar den där, och raden säger det.
10. **Placeringsregeln:** ytterhörnen blir ett snäppmål bredvid innerhörnen (`cornerFit.ts`: `outsideCorners` intill
   `insideCorners`), och spisen tar det i samma steg 0 i `settleMove`. Fotavtrycket är ett L, så "aldrig in i något"
   gäller som förut och väggen delas inte.

**Ordning:** ritas först på canvasen "Renofine – förslag" (spetsen Sned och Rundad i plan och 3D, draget i tre lägen,
väggänden). På Carls ja: R1 ytterhörnet med två långa sidor (kontur, eldstad, hylla, golvskydd, magnet, Mått), R2
väggänden, R3 Front Rundad för båda hörnformerna. R1 rör 3D-geometri och placeringsregeln: lagtest i
`placementLaws.test.ts` och `/code-review high` före push.

**Det jag valde bort:** att göra innerhörnet till samma band (det är byggt, har eget fotavtryck 900 × 900 och Carl har
inte bett om det), och fri glidning runt hörnet (punkt 2).

## 2. Delarna (grammatiken), en rad per del

| Rad | Val | Förval |
|---|---|---|
| Form | Rak · I hörn · Runt hörn (§ 1c, ersätter På väggens ände) | följer läget |
| Front (bara hörn) | Sned · Rundad · Rak hörna | Sned |
| Går ut i rummet | mått, dras | 300 / 900 |
| Öppning | Rak · Välvd · Hörnglas (bara med rak hörna) | Rak |
| Hylla | Ingen · Sten · Trä (40 tjock, 30 utanför stommen) | Sten |
| Yta | Puts (väggens kulör) · Tegel · Sten · Betong | Puts |
| Ovanför hyllan | Bara väggen (väggen fortsätter som vanligt) · Stommen till taket (indragen) | Bara väggen |
| Golvskydd | finns (material, mått, upphöjt, kant) | Tegel 250 |

Åtta rader, alltså fullt. Eldstadens insida (mörkt tegel) och veden (fyra klabbar på ett järn) är ingen rad: de finns
alltid. Carls spis blir: På väggens ände · Rundad · Välvd · Sten · Puts · Ovanför hyllan bara väggen · Golvskydd tegel, rundad kant (Carl 12 dec em: i lägenheten byggs bara delen under och stenskivan ut, ovanför flödar väggen).

## 3. Vyerna

- **Plan:** stommen som i dag (kontur, ton). Eldstadens trapets ritas vit in i väggens fyllning, så hålet syns.
- **Väggvy:** öppningen (rak eller välvd), hyllan som en skiva med överhäng, veden som hårfina linjer, golvskyddets band.
- **3D:** riktiga delar. Stomme i ytan man valt, hylla som egen skiva, eldstaden som ett mörkt rum med tegel,
  vedtraven, väggens hål bakom. Inga skuggor eller glöd: den ska se murad ut, inte tänd.

## 4. Ordning

| Steg | Sak | Storlek | Rör |
|---|---|---|---|
| S1 | 3D av delar: stomme, hylla, eldstad inom stommen, ved, Yta | mellan | `3d/scene/ObjectMesh.tsx`, ny `3d/utils/fireplaceForm.ts`, `grammar/buildingRules.ts` |
| S2 | "Går ut i rummet" + hålet i väggen i plan, väggvy, 3D | mellan | `3d/utils/sceneModel.ts`, `editor/objects/hearth.ts`, `render/ObjectsLayer.tsx`, `details/FireplaceRows.tsx` |
| S3 | Öppning Välvd, Front Rundad, Hylla, Till taket | mellan | grammatiken + raderna |

S1 ger mest för ögat och rör inte väggen. S2 rör 3D-geometrin: `/code-review high` före push.
Före S1 ritas tre spisar (rak inbyggd, hörn sned, Carls rundade) på canvasen "Renofine – förslag".

## 5. Regeln (skrivs i CLAUDE.md och planerarens-regler.md på Carls ja)

**Spisen sitter i väggen.°** Stommen är ett objekt som går ut i rummet med ett mått; eldstaden går av sig själv in i
väggen bakom som ett härlett hack, aldrig en sparad öppning och aldrig en delad vägg. Rökkanal frågas inte.
