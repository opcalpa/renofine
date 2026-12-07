# Hörnet som snäppmål, spisen i hörn med golvskydd, och platsbygge ur ett foto

Omdömesmodellen 2026-12-07, på Carls frågor samma dag. Väntar på Carls ja.

- **Action:** tre beslut: (1) ett hörn är ett snäppmål för alla saker och formen följer läget för de sorter som har
  en hörnform, (2) spisen får raden Golvskydd, (3) ett foto ger receptet till ett platsbygge, ritningen ger måtten.
- **Goal:** Carl ställer sin spis i hörnet med ett drag och ser teglet framför den; en användare får en grovskiss av
  sin platsbyggda hylla ur ett foto och rättar den i stället för att rita tio skivor.
- **Evidence:** sett i fotona (IMG_0278, 0280, 0281, 0282) och i koden (`buildingRules.ts`, kortet
  `Platsbyggd hylla som ett objekt`). Att skissen sparar tid är ett antagande tills provet i § 3 är gjort.
- **Measure:** § 1–2: en blind provare ställer en öppen spis i ett hörn i plan och i 3D utan att skriva en siffra.
  § 3: Carl rättar skissen av sin hylla på kortare tid än han ritar den från tomt.
- **Plan B:** § 3: tar rättningen längre tid än att rita, bygg i stället kortets steg 2 (parametrar på gruppen) och
  släpp fotovägen.

## 1. Hörnet är ett snäppmål, och formen följer läget

**Vad fotona visar.** Carls spis står i ett inåtgående hörn: mellan TV-väggen och skorstensstocken som sticker ut
vid väggens ände (IMG_0281). Bibliotekets "Öppen spis i hörn" är alltså rätt sort. Det som saknas i ritningen är
stocken: den är ett objekt (Skorstensstock finns), inte en tjockare vägg.

**Beslut.**
1. **Ett hörn är två lodräta ytor som möts i rät vinkel i rummet:** vägg mot vägg, vägg mot byggdel (skorstensstock,
   pelare), vägg mot högskåpets sida. Ett utåtgående hörn (väggände) är inget hörn här; där gäller kant i kant.
2. **Alla golvstående saker snäpper mot hörnet,** kant i kant mot båda ytorna, när man släpper dem där eller drar
   dem dit. Snäppet visar sitt mål innan man släpper (regeln 1 dec). Det går genom placeringsregeln
   (`settleMove`, kortet `one-placement-rule-all-views-2026-12-07`), inte som en egen väg per vy.
3. **Formen följer läget för de sorter som har en hörnform** (samma tanke som "läget följer av var saken står",
   30 nov). En öppen spis som släpps i ett hörn blir hörnspis; dras den ut blir den rak igen. Spöket visar hörnformen
   före släppet. Raden Form (Rak · Hörn) finns kvar, så man kan välja Rak fast den står i hörnet.
4. **Sidan följer hörnet.** Vilken vägg som är till vänster avgörs av hörnet, så hörnspisen speglas av sig själv.
   "Spegla" i raden gör det för hand.
5. **En sort i biblioteket.** "Öppen spis" är ett kort; "Öppen spis i hörn" blir formen Hörn på samma sak
   (regeln 30 nov: sorten bor i biblioteket, formen på saken). Sökningen hittar fortfarande "hörnspis".

**Vilka saker.** Tre beteenden, en mekanism:

| Beteende | Saker | När |
|---|---|---|
| Kant i kant i hörnet | allt som står på golvet | steg 1 |
| Byter till hörnform | öppen spis; sedan dusch (två glassidor i stället för tre), hylla, underskåp där två rader möts (hörnskåp) | spisen i steg 1, resten ett i taget |
| Ställs snett över hörnet | kamin, fåtölj, tv-bänk | ett val i raden ("Ställ snett i hörnet"), senare |

Hörnsoffa och hörnbadkar byter inte form: de är egna sorter man väljer i biblioteket.

## 2. Golvskydd på spisen

Raden **Golvskydd** på Öppen spis (och Kamin): Tegel · Sten · Plåt · Glas · Inget.
- **Går ut framför:** ett mått, förval 250 mm (Carls). Dras och skrivs som andra mått.
- **Upphöjt:** Tegel ligger en sten upp (65 mm), de andra i golvnivå. Ett mått, går att ändra.
- **Kant:** Rak · Rundad. På hörnformen följer golvskyddet den sneda fronten; Rundad ger kvartscirkeln på Carls foto.
- Ritas i planen (hårfin kontur, tegel som förband), i väggvyn och i 3D. Mängder räknar ytan i m².
- **Regeln:** golvet framför en eldstad ska skyddas med obrännbart material. Måtten (ofta 300 mm framför en kamin,
  mer framför en öppen härd) kommer ur tillverkarens anvisning och sotarens besked, inte ur en källa vi kan citera
  i dag. Därför: ingen kontroll i "Se över ritningen" förrän en källa med år finns. Förvalet är Carls mått.
- Spisens egen form (rundad kupa, hylla i sten, stocken upp till taket) är ett senare steg: Front Sned · Rundad.

## 3. Platsbygge ur ett foto

**Går det?** Ja, som grovskiss. Ur IMG_0282 går det att läsa: en ekhylla från bänkskivan till taket, sex fack i
höjd, två av facken delade med vinfack till höger (ungefär en tredjedel av bredden), under den två vita lådor,
stenskiva som fortsätter ut som bardisk med eksida och ett öppet fack i änden.

**Det fotot inte ger:** mått. Bilden är tagen snett; bredden blir fel med tio procent eller mer, och djupet syns inte.

**Beslut (förlänger "fotona säger vad, ritningen säger var", 27 nov).**
1. **Fotot ger receptet:** fack i höjd och bredd, delare, lådor, luckor, material. **Ritningen ger lådan:** platsen,
   bredden mellan grannarna (högskåpet och väggen), höjden till taket, bänkhöjden. Saknas ett mått frågas ett:
   "Hur bred är hyllan?"
2. **Resultatet är lösa skivor i en grupp** ("Egen möbel"), samma som man ritar för hand (regeln 14 okt, kortet
   `Platsbyggd hylla`). Varje skiva går att markera, flytta och ta bort. Ingen ny objekttyp.
3. **Vägen in:** markera platsen i ritningen (eller ett tomt objekt där), "Fyll ur ett foto". Det säkra tas med i
   klump, det osäkra frågas ett i taget ("Vinfack till höger?"). Regeln 26 nov.
4. **Mätaren är delar, inte millimeter:** rätt antal fack, delare och lådor. Ett facit på minst tio platsbyggen
   innan något lovas; signalen mäts på riktiga foton före en grind.
5. **Provet först, ingen kod:** receptet för Carls hylla skrivs för hand ur fotot, byggs med appens egna kommandon,
   och Carl rättar det. Går rättningen fortare än att rita från tomt är vägen värd att bygga. Annars Plan B.

**Ärlig bedömning:** nyttan är störst där platsbygget är regelbundet (hyllor, garderobsinredning). En bardisk med
sned sida blir en låda som användaren får forma själv.
