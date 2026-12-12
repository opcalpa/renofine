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

## 2. Delarna (grammatiken), en rad per del

| Rad | Val | Förval |
|---|---|---|
| Form | Rak · Inklämd i hörn · På väggens ände | följer läget |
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
