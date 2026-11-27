# En rumssida är en vägg: fem frågor avgjorda (omdömesmodellen 2026-11-27)

Carls frågor 27 nov efter Rum 4 (vägg 5 och 6) och Rum 5 (glapp i hörnen). Förslag, inte beslut: Carl säger ja,
ändrar eller nej per paragraf. Kort: BACKLOG `import-beam-split-at-tee-2026-11-27`.

**Action:** importen slår själv ihop det som säkert är en vägg, frågar om det som kan vara två, och väggvyn visar rummets hela sida.
**Goal:** efter en import klickar Carl på en rumssida och får en vägg, och i väggvyn ser han hela sidan. Det han får frågor om är bara det ritningen själv är otydlig om.
**Evidence:** sedd 27 nov i Carls plan (Furusundsgatan 14): 9 skarvar med samma tjocklek vid T, 1 par med 100 och 150 mm, 3 osynliga rumsgränser som stänger glapp i Rum 5. Resten min bedömning.
**Measure:** samma PDF importerad på nytt: 0 skarvar mellan lika väggar, högst en handfull frågor, och Rum 4:s högra sida syns hel i väggvyn.
**Plan B:** ger ihopslagningen vid import fel på korpusen (rum som ändras, dörrar som flyttar): den stryks ur importen och raden "Väggar ritade i bitar" står kvar som enda väg, som i dag.

## § 1 Säkert fel rättas, tvetydigt frågas
Carls egen regel 27 nov, och den avgör resten:
- **Samma linje, samma tjocklek och höjd, delad där en annan vägg möter (ett T): fel.** Inget går förlorat när bitarna
  blir en, så importen gör det själv, i samma Ångra-steg, och säger det i raden "Rättat i importen" (som den redan gör
  med dubbelritade väggar). Det följer väggmodellen 27 okt: balken delas inte vid stammen.
- **Samma linje, olika tjocklek eller höjd: tvetydigt.** En fråga per par i "Se över ritningen" (byggt 27 nov).
- Hindret arbetshästen fann (en ny version av ritningen jämförs vägg för vägg mot hur väggarna lästes) är teknik, inget
  skäl att låta felet stå: den ihopslagna väggen minns hela sin lästa linje, och den nya versionens bitar slås ihop på
  samma sätt innan jämförelsen. En ren funktion, testad på korpusen före och efter.
- Planer som redan är importerade får inget gjort bakom ryggen: där står raden "Väggar ritade i bitar (9 skarvar)" kvar,
  ett tryck för alla.

## § 2 En efter en eller alla på en gång
- **Lika bitar:** aldrig en efter en. Nya importer gör det själva (§ 1), gamla planer har en rad och ett tryck.
- **Olika tjocklek:** en rad per par, Rätta eller Låt vara. Ingen "slå ihop alla olika": varje par är ett omdöme om
  huset, och en knapp som plattar till alla gör riktiga skillnader osynliga. Carls plan har ett sådant par. Visar en
  riktig import fler än fem tar vi om frågan.
- **Dela igen går redan:** ändra tjocklek, höjd, väggtyp eller Rivs/Nytt på en bit ("Bara mot Rum 4") klipper väggen
  där, och Ångra tar tillbaka en ihopslagning. Ett fritt "dela väggen här" byggs inte: en vägg är två först när något
  skiljer dem (beslut 1 nov § 2).
  **Ändrat samma kväll:** Carl frågade efter saxen igen. "Dela väggen här" byggs, se
  `docs/beslut-fable-2026-11-27-verktyg-och-objektmeny.md` § 2.

## § 3 Glapp som importen stängde med en osynlig gräns ska bli en fråga
Rum 5 i Carls plan: tre osynliga rumsgränser (uppe till vänster en sned på 350 mm, nere två på 240 mm). Importen lade dem
för att rummet skulle bli helt. Därför räknas väggändarna som hopsatta, och "Se över ritningen" frågar aldrig.
- **Ny rad:** en osynlig gräns som importen lagt mellan två väggändar, kortare än en dörr (under 600 mm):
  "Här saknas en bit vägg, 240 mm. Importen stängde rummet med en osynlig gräns. Rätta ritar väggen."
- **Rak över (nertill i Rum 5):** Rätta gör gränsen till en vägg, lika tjock som den tunnare grannen.
- **Sned (uppe till vänster: ändarna ligger 158 mm i sidled och 314 mm i längd från varandra):** aldrig en sned vägg.
  Två parallella väggar med olika läge är ett språng: väggen på rummets sida växer fram, och en kort tvärbit sätter
  ihop dem. Kan appen inte avgöra vilken som växer: bara Visa var, ingen Rätta.
- Aldrig i Rätta alla (det är ett omdöme om huset). 600 mm och bredare är en öppning och frågas som i dag.
- **Först mäts det:** samma PDF genom dagens import. Lämnar den fortfarande glappen rättas läsningen, och raden är
  reserven. Carl har rätt i ordningen: bättre från start, fråga som backup.

## § 4 Väggvyn visar rummets hela sida
- Öppnad från ett rum, eller från en vägg som vetter mot ett rum, visar väggvyn **alla väggar i linje längs den
  sidan av rummet, ände mot ände, som en vägg**. Längden är hela insidan (regeln "En vägg längs flera rum").
- **En tunn lodrät linje bara där något skiljer:** tjocklek, höjd, eller en vinkel. Vid linjen i tunn text det som
  skiljer ("100 | 150 mm"). Lika bitar får ingen linje: de är en vägg som råkar vara ritad i två.
- Färg och kakel som sätts i vyn gäller hela sidan om man inte markerat en bit. Klick på en bit markerar den.
- Ny uppbyggnad av en vy: ritas på förslags-canvasen före bygge (arbetshästen ritar, Carl säger ja).

## § 5 Andra rättningar
"Se över ritningen" har redan: öppna hörn, dubbla väggar, väggar i bitar, sneda väggar, väggstumpar, rum som
överlappar, socklar, rum utan foton. Nytt 27 nov: olika tjocklek i linje (byggt) och § 3. Inget mer läggs till nu:
varje ny rad ska komma ur ett fel vi sett i en riktig import, inte ur en lista.

## Ordning (arbetshästen)
1. § 3 mätningen och raden (Rum 5 är provet).
2. § 1 ihopslagning vid import med revisionen, mätt på korpusen.
3. § 4 på canvasen, sedan bygge efter Carls ja.
