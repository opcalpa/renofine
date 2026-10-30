# Vad av det som redan är bestämt gör Renofine till ett verktyg man litar på? Rangordning 30 okt 2026

Carl 30 okt: "Renofine ska inte längre upplevas vara ett vibecodat bygge som imponerar med coola funktioner
såsom ritningsimporter, men som sedan inte riktigt kan användas eller justeras av en erfaren designer."
Frågan: av allt som redan är identifierat och beslutat i BACKLOG.md (201 öppna kort), vad höjer upplevelsen
för den som ritar, den som får instruktioner ur ritningen, och den som ska se instruktioner inne i
ritningen? Inte skalning, inte nya funktioner: ren upplevelse och leverans till direktanvändare.

Omdömesmodellen, efter läsning av varje öppet planerar-, import- och arbetarkort (status todo/doing/partial).

## Måttstocken

Tre personer dömer, i den ordningen:

1. **Den erfarna designern** som öppnar ritverktyget i fem minuter. Hon dömer på om siffrorna säger vad de
   mäter, om det hon ritar förblir det hon ritade, om trappan och faserna (befintligt, rivs, nytt) beter sig
   som i hennes vanliga verktyg, och om demot ser ut som något en köksdesigner ritat.
2. **Hantverkaren och hemägaren** som får ritningen levererad: ser de VAR instruktionen gäller, inte bara
   vad, och hittar firmaägaren den vy hantverkaren ser innan länken skickas?
3. **Den som importerade** sin ritning: går den att göra färdig snabbare än att rita själv (Carl 27 okt)?

Det som inte dömer: skalning, MCP, nya objektfamiljer, nya importkällor. De står i parkeringen längst ned.

## Nivå 1: det designern dömer på inom fem minuter

| # | Kort | Kvar att göra | Storlek |
|---|------|---------------|---------|
| 1 | `cowork-7-efterarbete-2026-10-28` F802, F804 + legenden som summerar demo + import (står i fyra kort: `import-first-visit-friction` 5, `blind-review-gate` 5, `blind-review-stages` 6, `import-questions-v2` M) | Varje siffra säger vad den mäter: väggyta brutto/netto märkt, "Kakel 10,6 m² till 2 050 mm", "Målning 3,4 m²: taket", takhöjd ≠ räckeshöjd. Legenden visar EN plan (den du tittar på) eller per plan, aldrig summan av två. | S |
| 2 | NYTT `stairs-as-a-tool-killinge-2026-10-30` (Carls fynd 30 okt) | Antal steg ur längden vid stegdjup 270 (våningshöjden ger steghöjden, varning utanför 150–200), så en förminskad trappa får färre steg, inte ihoptryckta. Snittlinjen hårfin med liten brytning och förklarad i panelen; behålls (arkitektens konvention) men får aldrig se ut som en blixt. Halvplanstrappa: våningshöjd 1 200–1 500 ska ge en kort trappa som ser rätt ut. | S–M |
| 3 | `phasing-existing-demolish-new` (partial) | Rivs/Nytt i högerklick och flytande verktygsrad på vägg och objekt; bladen (steg 5); väggvyns ritspråk för rivet. En renoveringsritning utan tydlig fas är en skiss. | M |
| 4 | `demo-kitchen-fixture-gaps-2026-10-21` + demots svenska namn (`floorplanner-ui-is-hardcoded-swedish` öppet) | Underskåp under ho och häll, kylen innanför väggen, kyldörren inte in i badrummet; demots rumsnamn på läsarens språk. Demot är första intrycket för varje besökare. | S |
| 5 | `planner-merge-rooms-2026-10-20` rest + `task-room-unlink-saknas` | "Behåll väggen" (partition) när två rum slås ihop; fria rum (importens) går att slå ihop; arbete ↔ rum går att koppla loss. Tre "går inte att ångra"-lukter. | S |
| 6 | `planner-user-test-2026-10-14` öppna: F107 vinkelväggar, F111 mikro + högskåp med ugn, F118 måttkedjan, F102 projektnamnets första tecken | Verifiera F107 mot dagens 15°-snäpp innan bygge; F102 kräver repro i riktigt projekt. | S–M |
| 7 | CTO: golden i CI (`planner-stability-sprint`, Carls beslut om Actions-minuter) + `e2e-own-database-2026-10-22` | Utan det är varje nattfix ett myntkast nästa natt. Det är det som gör 1–6 bestående. | M |

👤 Efter nivå 1: designern ser siffror hon kan lita på, en trappa som beter sig som en trappa, faser som i
hennes vanliga verktyg och ett demo utan hål i köksraden. Hon stannar.

## Nivå 2: instruktionen lämnar ritningen och kommer fram

| # | Kort | Kvar att göra | Storlek |
|---|------|---------------|---------|
| 8 | `cowork-7` F808 + F809 (+ önskan "Visa i ritningen") | Arbetets Översikt visar miniritningen med rummet/väggen markerad och kaklet, med knappen "Visa i ritningen"; hantverkarvyn går att förhandsvisa från Delning bredvid Kundvy (vyn finns i Team-raden, den hittas inte). | S–M |
| 9 | `work-instructions-callout-layer` (Carls idé 13 okt) | Reglaget "Instruktioner" i plan, väggvy och 3D: hårfina textrutor i marginalen med streckad linje och prick på det de gäller; samma rutor översatta i Arbetarvyn. Designbesluten står nedan. | M–L |
| 10 | `cowork-7` F803 (Carls val) | Ritningens mängder når firmans budget (kakelrader 0 kr är ett synligt fel) och hemägarens "Be om offert". Rekommendation nedan. | M |
| 11 | `surface-and-object-product-links` | Produktlänk + "Beställning: koppla/skapa" på objekt, kulör, golv, band, sockel. Det hantverkaren klickar på i fält; det som gör "köpt men aldrig fakturerat" synligt för material. | M |
| 12 | `worker-freetext-translation` (doing) + `worker-read-receipt` + `worker-status-aggregate` | Fri text i instruktionerna på hantverkarens språk; "öppnad / ej öppnad"; ett ställe per hantverkare. Ägarens trygghet = att se vad motparten ser. | S + S + M |
| 13 | `planner-3d-customer-snapshot` | En sparad 3D-vy kunden öppnar i Kundvyn. Säljvärde, efter 8–12. | M |

👤 Efter nivå 2: hantverkaren ser VAR på väggen kaklet slutar och vilken not som gäller vilket skåp, i sitt
språk; firmaägaren har sett exakt det innan länken gick iväg; budgeten visar ritningens kakel i kronor.

## Nivå 3: det importerade går att göra färdigt (Carls princip 27 okt)

| # | Kort | Kvar att göra | Storlek |
|---|------|---------------|---------|
| 14 | NYTT `picture-import-killinge-entreplan-gaps-2026-10-30` | WC-rummet bredvid badrummet (fickan tas som fixtur, inte rum), köksbänk + spis (bänken ritas tunn med ho- och hällsymboler, detektorn hittar den inte), diskhon på fel plats, trappan i bildvägen (känd lucka i `library-stairs`). Mäts på held-out, aldrig mot Killinge ensam. | M |
| 15 | `planner-refine-after-import-2026-10-27` rest + `import-questions-v2` S3/M | Väggsteget får säga nej till en vägg; det som läggs in tonas ned medan etappen frågar; nytt Cowork-varv i en importerad ritning. | M |
| 16 | `elplan-import-rooms-merged` G / `drawings-folder-builds-the-twin` | Panelen "Ritningarna": varje blad med vad det gav grunden. Bara om mappen är en väg Carl själv går. | L |

## Parkerat (bra idéer som inte dömer upplevelsen nu)

`mcp-planeraren-rita-via-claude-code` (Carls verktyg, inte användarens) · `diy-sketch-vision` ·
`ventilation-sheet-and-objects` · `elevation-free-objects-and-section-lines` steg 2 (snittlinje A–A) ·
`site-built-shelf-as-one-object` steg 2 · `object-library-3d-and-el-template` · `import-us-electrical-symbols` ·
`import-sale-plans-floor-and-junk` · `picture-import-hand-sketches` (importsidan, doing) · `import-corpus-and-evals`
(importsidan) · `floorplan-quality-epic`/`floorplan-regularize` (augusti-kort, överspelade av vectorPlan/rasterPlan;
bör stängas som ersatta) · `renaida-worker-assistant` · `paminnelse-vid-dagens-slut`.

## Tre beslut som annars stoppar nivå 2

**F803, vems mängder (Carls val, rekommendation):** firmans budget först, hemägarens förfrågan direkt efter med
samma funktion. Skäl: kakelrader på 0 kr i budgeten är ett fel en betalande firmaägare ser varje dag; hemägarens
"Be om offert" är gästtratten som i dag ger noll konton. En funktion (`takeoff` → budgetrader), två läsare.

**Instruktionslagret, de tre öppna designfrågorna (omdömesmodellen 30 okt, Carl kan ändra):**
1. *En modell eller fyra källor?* Fyra källor läses av EN adapter (`instructionsOf(plan)` ger
   `{ text, anchor: objekt | väggsida | rum, trade? }`), ingen ny tabell. Texten bor kvar där den skrivs i dag
   (`shape.notes`, `wall.sides`, rumsinstruktionerna); lagret ritar, lagrar inte.
2. *Filter per yrkesgrupp?* Ja, via bladen som redan finns (el-bladet visar el-noter): reglaget "Instruktioner"
   i Visning visar alla; ett blad visar sina.
3. *Hur många rutor tål en vy?* Upp till ~8 fria rutor i marginalen med streckad linje; däröver numrerade
   prickar på detaljen och en numrerad lista i marginalen, som Jossis blad. Aldrig text ovanpå ritytan.

**Trappans snittlinje (Carls "blixt"):** behålls, för den är det en arkitekt känner igen, men hårfin, med en
brytning på 2–3 mm i pappersskala, och panelen säger vad den är ("Trappan ritas bruten där den passerar 1,1 m
över golvet; delen ovanför streckad"). Carl kan välja bort den i Visning om han ändå vill.

## Acceptans för hela listan

En blind granskning med personan "erfaren inredningsarkitekt" som får Killinge Entreplan importerad och
uppdraget "gör ritningen färdig och skicka instruktionerna till plattsättaren": hon ska nå målet utan att
fråga vad en siffra betyder, utan att en trappa ser fel ut, och plattsättaren ska se var kaklet slutar.
Byggs på arbetshästen i ordningen 1 → 7, sedan 8 → 13, sedan 14 → 16.
