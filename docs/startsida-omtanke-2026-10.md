# Startsidan: omtänkning eller inte (2026-10-12)

Frågan Carl ställde: startsidan känns som dåtidens SaaS (löften, siffror, elva sektioner).
Borde den vara sparsmakad, "show, don't tell", med Renaida live och planeraren som lockbete,
eller en rollväxlare där varje användartyp får sin egen liveversion?

## Vad som är sant i dag (verifierat 2026-10-12)

**Sidan.** 7 100 px hög på desktop, elva sektioner: hero, rollremsa, statsband
("1 app · 0 kr · 47 funktioner · 7 språk"), fyra funktionsrader, kundvy, grundarcitat,
pris, FAQ, slut-CTA, sidfot. Heron har TVÅ dörrar som konkurrerar:

1. "Renaida live": en chatt med fyra förskrivna svar (badrum, kvitto, offert, "vad kan du").
   Skriver besökaren något eget får hen "skapa ett konto så bygger jag ditt projekt".
   Det är ett löfte i demo-kläder, och det modernaste sättet att vara dåtidens SaaS.
2. "Vad ska du renovera?": riktig inmatning till den riktiga motorn. Leder bort från
   startsidan till /start och visar "Din renoveringsplan".

**Planen finns, och den är bra.** `RenovationPlanView` (byggd 2026-08-26, kortet
`gast-planen-som-saljartefakt`) visar kostnadsspann, ROT, yrkesordning i veckor,
"det här glöms oftast bort" och "det här frågar en byggare dig" (med proffs-variant:
"det här behöver du fråga kunden"). Det ÄR show-not-tell. Det ligger bara bakom en
navigering, under en fejkad chatt.

**Trafiken sedan ombyggnaden (PostHog, 2026-08-27 till 2026-10-12, renofine.com):**

| Steg | Personer |
|---|---|
| Besökare totalt | 49 |
| Såg startsidan | 38 |
| Mobil | 8 |
| Skrev i "Vad ska du renovera" | 4 |
| Fick en plan | 3 |
| Klickade vidare från planen | 2 |
| Skapade konto | 1 |
| Aktiverade | 1 |

Inga Facebook-inlägg sedan juli. Trafiken är i praktiken noll. Jämför 813 besökare
på 90 dagar i somras, där tre FB-inlägg var all trafik.

## Diagnos

1. **Carl har rätt om formen.** Sidan är mallen: statsband, rollremsa, alternerande
   funktionsrader, citat, FAQ. "47 funktioner" är exakt den sortens siffra han reagerar på.
2. **Men formen är inte flaskhalsen. Ingen kommer.** 38 personer på 46 dagar. En massiv
   omtänkning gör dörren vackrare i ett tomt hus, och går inte att mäta. Startsidans jobb
   just nu är inte att konvertera anonym trafik. Det är att vara (a) det Carl visar i ett
   samtal på 30 sekunder, i byggarens telefon, och (b) det han kan posta och länka.
3. **Wow kommer inte från sidan.** Wow är när outputen är uppenbart mer än inputen, på
   under 20 sekunder, utan konto. Det finns redan (planen). Det ska vara det första och
   enda man ser.
4. **Den fejkade chatten läcker förtroende.** Den ser ut som produkten men är ett manus.
   Den som provar med egna ord avslöjar det på första försöket. Ta bort den, eller gör den
   till den riktiga motorn.

## Om rollväxlaren

Emot, av tre skäl:
- Tre skyltfönster att hålla imponerande är tre gånger underhållet, och vi har inte
  trafik nog att lära oss vilket som fungerar.
- Personifiering per roll finns redan (rollmodalen + gästflödet). 36 av 36 som gick
  igenom den i somras lämnade. Problemet var aldrig att de inte fick välja roll.
- Rollen avslöjas av vad man skriver. "Jag fick en offert från en snickare" är en
  hemägare. "Kunden vill ha kök och bad, ROT på arbetet" är ett proffs. Låt inmatningen
  växla, inte en knapp. Planen har redan proffs-varianten av frågorna.

## Om planeraren som lockbete för designers

Planeraren är den visuellt starkaste tillgången i appen, och den är show-not-tell av
naturen. Men den är desktop, den lockar en tredje målgrupp, och CEO-ställningen sedan
2026-08-28 är firmaägaren med 2 till 5 anställda och läckaget som painkiller. Det är ett
val, inte ett tillägg: en hero kan sälja en sak. Bestäm målgrupp först, hero sedan.

## Alternativ

**A. Ett fönster (rekommenderad).** Sidan är en skärm. Rubrik, en ruta, och planen
renderas direkt på startsidan, inte efter en navigering. Under planen: en rad
("Gratis under beta · inget konto · spara planen") och en länk "Alla funktioner".
Allt annat flyttar till /funktioner. Mobil först. Mest borttagning; planen finns.

**A+. En ruta, två sorters input.** "Beskriv jobbet, eller släpp ett kvitto." Text ger
planen (hemägarens wow). Ett kvitto ger raden på fakturan med påslag (proffsens wow, och
exakt läckaget). Samma ruta, outputen avslöjar rollen. Kräver att kvittotolkning fungerar
för gäst; verifiera innan löfte.

**B. Planeraren som affisch.** Levande rityta inbäddad på startsidan: rita en vägg, se
3D. Störst wow, dyrast, desktop, annan målgrupp.

**C. Rollväxlare.** Tre liveversioner. Emot, se ovan.

**D. Minsta steget.** Behåll sidan, byt bara heron: ta bort manus-chatten, rendera planen
inline. En kväll. Testar Carls hypotes utan att riva något.

## Rekommendation

D först, sedan A. Och koppla det till ett distributionssteg samma vecka (ett FB-inlägg,
eller tio byggare som får länken i ett samtal), annars finns inget att mäta. Mät: andel
som skriver i rutan, andel som sparar planen.

Beslut som är Carls: målgruppen för heron (firmaägaren eller hemägaren/designern), och
om kvittodörren (A+) ska byggas före eller efter samtalen.
