# Fotona säger vad, ritningen säger var: elva frågor avgjorda (omdömesmodellen 2026-11-27)

Carls frågor efter proven 26–27 nov, kort `photos-confirm-smarter-2026-11-26` punkt 1–11. Förslag, inte beslut:
Carl säger ja, ändrar eller nej per paragraf.

**Action:** fotona slutar ställa ut möbler och fyller bara det de kan se; importen får tre kontroller ur en annan källa än läsningen; mäklarlänken provas för hand innan något byggs.
**Goal:** Carl (och hans syster) lägger in en mäklarbild och foton och behöver inte rätta något appen "hittat på": det som ritas stämmer, det appen inte vet står som en lista att ta ställning till.
**Evidence:** sedd 27 nov: Gotlandsgatan-skärmbilden körd genom läsaren (`evals/run-picture-import.mjs`), siffror i § 10. Carls prov: möblerna "helt fel". Resten min bedömning.
**Measure:** Gotlandsgatan i facit: 4 garderober, 1 spis, 1 diskho, 1 wc, 1 tvättställ, kapprum över 4 m². Carls nästa fotoprov: noll möbler att flytta bort.
**Plan B:** ger bokstavsläsningen (§ 10b) inte rätt antal på tre mäklarbilder: stryk den och fråga i "Se över ritningen" i stället. Saknar Carl möblerna i planen: "Ställ ut alla" på listan, fortfarande hans tryck.

## § 5 + 9 Fotona säger vad som finns, aldrig var det står
Ett foto ger ingen plats och ingen riktning. En soffa mitt i rummet åt fel håll är inte ett halvt rätt svar, det är ett
fel som får de rätta svaren (golvet, färgen) att se lika opålitliga ut. Därför:
- **Lösa möbler ritas inte ut.** De blir rummets lista "Sågs i fotona: dubbelsäng, skrivbord, stol", i samma mekanism som
  redan bär "Från fotona, att rita: balkongdörr" (`photoReminders`). En mekanism per betydelse.
- **På datorn** har varje sak i listan "Ställ ut": saken hamnar på pekaren, som ett drag ur biblioteket. Du ställer den där
  den står. Listan krymper när saker ställs ut eller stryks.
- **På telefonen** är möblerna en rad att bekräfta eller stryka ("3 möbler till rummets lista"), inget mer.
- Soffan i sovrummet (ett foto i fel grupp) blir då en rad att stryka, inte en soffa att leta upp och ta bort.
Det Carl bad om 26 nov var möbler per rum. Det får han. Utplaceringen var vårt tillägg, och det höll inte.

## § 10 Rita, jämför, rätta: ja, men jämförelsen måste komma ur en annan källa än läsningen
Carls idé: efter tolkningen jämför verktyget det ritade med originalbilden och rättar. Riktningen är rätt. Formen avgör:
låter man samma modell titta en gång till på samma bild missar den samma saker (lärdomen från Hornbach-kvittot,
`feedback_self_verification_has_a_ceiling`). En kontroll är värd något först när den vet något läsningen inte visste.

**Sett 27 nov, Gotlandsgatan-skärmbilden genom appens riktiga bildimport** (rättat samma dag av arbetshästen: första
tabellen kom ur `evals/run-picture-import.mjs`, som inte frågar efter bokstäverna; appen gör det):

| Vad bilden visar | Vad appen gav | Klass av fel |
|---|---|---|
| G, G, G, SK, K/F, TM, ST | rätt sort på rätt plats (bokstäverna läses och används redan) | inget |
| G i hallens skåp (mellan badrum och vardagsrum) | saknas | en bokstav utan ruta: skåpet är inritat med väggar, läsaren ser ingen ruta |
| Spis (fyra plattor) | ingen spis; 3 diskhoar i köket | formgissning |
| WC och handfat i badrummet (2,8 m²) | 3 handfat, ingen wc | formgissning |
| Köksbänken längs väggen | ingen bänk | saknas |
| inget | en murstock i sovrummets hörn | skräp ur ett tjockt väggparti |
| Kapprum upp till ytterdörren | 1,9 m², avklippt; namnet står ovanför rummet | en tunn linje togs för vägg |
| Inga mått | skala gissad, ≈ 65 m² | bilden har ingen siffra |

Tre kontroller, var och en ur en egen källa:
- **a. Namnet ligger i rummet.** Står ett rumsnamn till största delen utanför sitt rum, eller är rummet en bråkdel av vad
  namnets plats antyder, är rummet avklippt. Regel, ingen modell. Rättas genom att rummet växer till nästa riktiga vägg,
  och syns som en rad i "Se över ritningen" om det inte går.
- **b. Bokstäverna i rutorna är facit.** Görs redan (läses med läge, en fast tabell, gäller före formgissningen). Kvar: en
  bokstav utan ruta (hallens G) blir ett objekt på bokstavens plats i stället för att tappas.
- **c. Antalet stämmer.** En wc i badrummet, en diskho i köket. Fler av samma sort i ett litet rum än rimligt blir en
  fråga i "Se över ritningen", aldrig en tyst rättning.

**Längderna är inget jämförelsefel.** Bildens proportioner läses ur pixlarna och är rätt. Det som är fel är skalan, och
den är gissad för att bilden saknar siffror. Boten är ett tal: boarean. Appen frågar redan efter den och skriver ≈ tills
den finns. Kommer bilden ur en mäklarannons står talet i annonsen (§ 11).

**Byggs inte:** en modell som fritt "rättar" ritningen efter en andra titt. Det bryter mot "Import bygger bara det man kan
rita själv" och går inte att mäta.

## § 11 Mäklarlänken: ja som väg in, men bevisad för hand först
För vem: den som just köpt och ska renovera (Carls syster). Mellan kontrakt och tillträde har man annonsen men inte
lägenheten, och det är då man planerar. Den som bara funderar på att köpa är en annan produkt och väntar.
- **Steg 1, för hand (arbetshästen, en kväll):** systerns annons: planbilden och fotona sparas ned och läggs in via
  Lägg in som i dag, boarean skrivs in. Carl ser resultatet. Blir det inte bra för hand blir det inte bättre automatiskt.
- **Steg 2, bara om steg 1 imponerar:** ett fält i Lägg in, "eller klistra in länken till annonsen". Användaren hämtar
  sin egen bostads annons till sitt eget projekt: planbilden, boarean, antal rum, adressen, och fotona för läsning.
  Fotona sparas inte (som i dag). Ingen genomsökning, inget register över annonser, och en sajt som säger nej får nej:
  då står "ta en skärmbild av planritningen" kvar, och den vägen fungerar redan.
- **Rättigheter (min bedömning, inte juridik, Carls beslut):** bilderna är mäklarens och fotografens. Att läsa dem på
  användarens begäran för hens egen planering är en sak; att spara, visa för andra eller använda dem i marknadsföring är
  en annan och görs inte. Hemnet förbjuder automatisk hämtning; börja med mäklarnas egna sidor.

## § 1 Raden visar sin yta i planen
Sedan 26 nov ritas raderna i planen medan de bekräftas, så det mesta av frågan är löst. Kvar: på datorn tänder pekaren
över en rad sin yta i planen (golvet, rummets väggar, taket som ram). Trycket behåller sin enda betydelse: Ändra. På
telefonen täcker kortet planen, där ändras inget.

## § 2 "Delat hos": en fråga i slutet, bara för det som saknas
Ingen väljare på varje rad. När omgången är klar och andra namngivna rum saknar tak eller väggfärg: en rad,
"6 rum saknar tak och väggfärg. Samma som i Rum 2?" med Ja och Hoppa över. Fyller bara tomma rum, skriver aldrig över.
Golv frågas inte: golv skiljer sig mellan rum, och fotona tar dem rum för rum.

## § 3 Rum som bryts: fotot hör till rummet det är taget i
Det man skymtar genom en öppning är dåligt underlag och ritas inte in i grannrummet. Golvet närmast kameran är rummets.
Prompten säger det, korridorfotot (ser in i HALL 1 med stengolv) blir ett fall i facit, och ändringen går genom grinden.

## § 4 Skåpluckor: raden säger vilka skåp, och hittar inte på några
Raden färgar de skåp rummet redan har ritade, och heter efter dem: "Luckor på kommoden", "Luckor på köksskåpen". Har
rummet inga skåp ritade blir det en rad i listan (§ 5): "Sågs i fotona: kommod". Byta själva objektet görs i
Objektdetaljer på datorn, där det redan går. Inga egna skåptyper per rum: biblioteket har dem.

## § 6 Klart-läget: belöningen är ritningen, 3D när hela hemmet är ifyllt
Slutet visar hela planen utzoomad med de ifyllda rummen i sina golv, och "3 av 9 rum har golv och färg". När alla
namngivna rum har ytor: knappen "Se hemmet i 3D". Den knappen byggs först när Carl sett 3D med fotonas ytor och tycker
att det håller (testwebbläsaren saknar grafik, så bara han kan döma det).

## § 7 Renaida börjar med verktygets läge
Avgjort 26 nov (§ 4 i `beslut-fable-2026-11-26-renaida-vagen-in.md`), står kvar. Byggs sist.

## § 8 Samma sak på flera ytor: klart
Samma material med nästan samma färg blir en färg och ett namn av sig självt (byggt 26 nov), och Ändra visar de lästa
färgerna först. Ingen koppling att sköta för hand.

## Ordning (arbetshästen)
0. Pushen av det som är byggt, efter Carls prov.
1. § 5 + 9: möbler till listan. Störst effekt på förtroendet, minst kod.
2. § 10 a–c med Gotlandsgatan i facit.
3. § 3 och § 4 (prompt + grind, radnamn).
4. § 2 och § 6: ritas på förslags-canvasen först (ny uppbyggnad av slutvyn).
5. § 1, § 7.
6. § 11 steg 1 för hand, när 1–2 är inne (annars provas länken på en läsare vi vet är svag).
