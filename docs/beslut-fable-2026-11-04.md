# Beslut på de tre parkerade frågorna 2026-11-04

*Omdömesmodellens beslut, förmiddag 4 nov, på Carls "kör med fable". Underlag: kortet
`landing-scene-numbers-disagree-2026-11-03`, blind granskning 2 av startsidan (3 nov), Väggdetaljer i scenen,
och ett prov på eget blad på :5002 i dag (rita ett rum, namnge det Kök, öppna panelen). Varje beslut står
på kodens nuläge (file:line i texten). Allt nedan är exekvering för arbetshästen.*

## Sammanfattning på en skärm

| # | Fråga | Beslut | Storlek |
|---|---|---|---|
| 1 | Ska betalda inköp räknas som Spenderat? | **Pengar har riktning.** Kundpris går kund → firma, Kostnad går firma → leverantör. De adderas eller jämförs aldrig på samma rad, och ordet Spenderat försvinner: raden säger riktningen. En betald order är **Kostnad, betald**, och räknas där. Demots 0 kr är ett seedfel (raderna heter `paid` men har `paid_amount` 0). | medel |
| 2 | Vad ska eget blad räkna fram? | **Räknandet ska synas, inte siffror hittas på.** Det första rummet öppnar Mängder av sig självt; teckenförklaringen summerar hela planen. Inga priser eller timmar för hemägaren (27 okt § 7 står). Firman skriver sitt pris och får summan för hela bostaden. | medel |
| 3 | Vägg längs tre rum: "7 500 mm invändigt mot Kök" | **Hela insidan utan rumsnamn** när flera rum ligger längs sidan. Varje rums avsnitt bär sin del ("2 000 mm i det här rummet"). Rummet vid väggen väljs ur hela sidan, aldrig ur tre stickprov. | liten |

## Besluten

### 1. Spenderat: pengar har riktning

**Nuläge.** Budgetens läsvy (`ReadOnlyBudgetView.tsx:30`, visas när `permissions.budget === "view"`: kund,
inbjuden hemägare, och den låsta scenen) skriver "Spenderat" = `totals.paid` = `tasks.paid_amount` +
`materials.paid_amount`. I den redigerbara vyn heter samma kolumn **Kostnad** för firman och **Betalat** för
hemägaren (`BudgetTabCore.tsx:169`). Inköp räknar Betalt ur `purchase_orders.paid_at`
(`computePurchaseTotals`). Appens "Markera betald" på en order sätter `paid_amount = price_total` och
`status = 'paid'` på raderna (`PurchaseOrderDetailSheet.tsx:287`), så i ett riktigt projekt stämmer de två
flikarna. Seeden (`20261028010000:222-227`) skriver `'paid'` utan `paid_amount`: Colorama 4 403 kr är betald
i Inköp och 0 kr i Budget. Demots faktura F-2026-001 är skickad, inte betald.

**Varför ordet är fel.** Spenderat är inte ett av ekonomins fem ord (27 okt § 6). Det säger inte vems pengar.
För kunden betyder det "vad jag betalat firman" (0 kr, fakturan är inte betald), för firman "vad jag betalat ut"
(4 403 kr). Samma rad kan inte bära båda, och i läsvyn ser kunden i dag firmans utbetalningar.

**Beslut.**
- **Pengar har riktning.** Kundpris går från kund till firma; Kostnad går från firma till leverantör och UE.
  De två riktningarna adderas eller jämförs aldrig på samma rad. Ett betalt inköp är Kostnad som är betald.
- **Läsvyn säger riktningen, per läsare:**
  - *Firmans ögon* (ägare eller kollega med läsrätt, och scenen på startsidan, där fliken bredvid heter Kundvy och
    stegtexten säger "arbetena prissätts per rum"): **Kundpris · Kostnad · varav betalt**. "Varav betalt" är
    betalda inköp och betalda UE-fakturor, samma siffra som Inköps Betalt. Ingen vinst eller marginal i läsvyn.
  - *Kundens ögon* (customer_view, inbjuden hemägare): **Avtalat · Fakturerat · Betalat · Kvar att betala**, ur
    offert och fakturor. Aldrig `materials.paid_amount` eller `tasks.paid_amount`: det är firmans Kostnad.
  - *Hemägaren som själv köper* (eget projekt, OwnerBudgetTab): Betalat räknar hennes material som i dag. Oförändrat.
- **Samma krona har en källa.** En trigger: `purchase_orders.paid_at` satt ⇒ raderna får `paid_amount =
  price_total` och `status = 'paid'`; nollad ⇒ tillbaka. Inköp och Budget kan då inte skilja sig. Seeden sätter
  `paid_amount` på Colorama-raderna, och det levande demot rättas en gång.
- Kvar på samma kort: demots inköp kopplas till materialbudgetens rader i `seed_demo_content()` så "Kvar mot
  budget" får något att räkna; Tillägg 3 840 in i fördelningens total; material i fördelningen.

### 2. Eget blad: räknandet ska synas

**Nuläge (provat i dag).** "Rita upp bostaden" öppnar Min ritning med "Rita ett rum / Ladda upp en ritning".
Ett rum ritat och namngivet Kök ger: en notis och teckenförklaringens "Golvyta 11,2 m²". Inget mer. Dubbelklick
på rummet öppnar panelen med raden "Mängder 32,4 m² vägg · 13,5 m list"; ett klick till ger Golv, Vägg netto,
Golvlist, Taklist och Artiklar med antal (`RoomTakeoffRow.tsx`, `RoomArticles.tsx`). Hemägaren ser inga priser
(27 okt § 7); firman skriver pris per rad och får summan ex moms, sparad i webbläsaren. Rubriken lovar "Resten
räknas fram", och den blinda granskaren såg ingenting räknas.

**Vad som inte ändras.** § 7 står: inga påhittade priser för hemägaren. Inte timmar heller: en timme räknad ur
en standardtakt är lika påhittad som en krona, och hemägaren läser den som ett löfte. Rubriken står.

**Beslut.**
- **Det första rummet öppnar sin panel av sig självt, med Mängder uppfällt överst** (golv m², vägg m², golvlist
  och taklist m, sedan Artiklar). Räknandet sker framför besökaren, på första rummet, utan klick. Så länge bladet
  är eget och osparat står Mängder uppfällt även för nästa rum.
- **Teckenförklaringen summerar hela planen:** "Golv 11,2 m² · Vägg 32,4 m² · List 13,5 m", uppdaterad per rum.
  Det är bostadens mängder, det rubriken lovar.
- **Firman får kronor ur sitt eget pris.** I rollen Firma står prisrutorna tomma tills ett pris skrivs; det
  sparas i webbläsaren (finns) och summeras för hela bostaden i "Mängder för hela planen" (22 okt-frågan:
  ja). "Spara min ritning" säger att priserna följer med till prislistan, och gör det.
- **Hemägarens väg till kronor är firman:** raden under Artiklar står ("Priserna sätter firman som lämnar
  offert"), och Spara-dialogen säger vad som händer sedan. Arbetshästen verifierar först vad Spara min ritning
  skapar i dag (arbeten ur rummen eller bara rum); lovar inget som inte sker.
- Blind granskning efteråt: "Jag vill se vad appen räknar fram om jag ritar mitt kök." Målet är att granskaren
  skriver mängderna i sin rapport utan att ha letat.

### 3. En vägg längs flera rum

**Nuläge.** Väggdetaljers rubrik läser `wallLengthReadout` (`wallLengthReadout.ts:17`), som tar rummet ur
`roomsBesideWall` (`wallSides.ts:84`): tre stickprov vid ¼, ½ och ¾, minsta rummet vinner. På Vasastans
västervägg träffar proven Kök och Vardagsrum, aldrig Hall, så rubriken säger "7 500 mm invändigt mot Kök".
Underraden säger redan "mellan Kök, Hall och Vardagsrum" ur `faceRooms` (var 100 mm). Siffran 7 500 är rätt:
insidans längd hörn till hörn. Planens etiketter per rum (2 000, 1 100, 4 000) är rätt och rörs inte.

**Beslut.**
- **Längden är hela insidan, och rummet nämns bara när sidan har ett rum.** Flera rum: "7 500 mm invändigt",
  rummen står i underraden som i dag.
- **Varje rums avsnitt bär sin del:** under "Mot Kök" står "2 000 mm i det här rummet", det tumstocken ger där.
  Från väggvyn i ett rum och i väggens rad (`WallLengthButton`) är det rummets del som läses: "2 000 mm i Kök ·
  hela väggen 7 500 mm".
- **Rummet vid en sida väljs ur hela sidan** (`faceRooms`, längsta delen), aldrig ur tre stickprov.
  `roomsBesideWall` byter inre till det, så ingen annan rad kan namnge ett rum väggen knappt rör.
- Väggmodellen 27 okt står: balken i ett T är en vägg, delarna är per rum.

## Till CLAUDE.md (tre rader)

- Pengar har riktning: Kundpris kund → firma, Kostnad firma → leverantör. Aldrig på samma rad; ordet Spenderat
  används inte. Samma krona har en källa.
- "Resten räknas fram" hålls genom att räknandet syns, aldrig genom påhittade siffror.
- En vägg längs flera rum: längden är hela insidan utan rumsnamn; varje rums del i rummets avsnitt.
