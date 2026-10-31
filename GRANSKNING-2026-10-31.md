# Granskning 2026-10-31: renofine.com (landningssidan) mot den gemensamma briefen

Granskad LIVE på omdömesmodellen 2026-10-31, i 1280 px och 390 px (hela skärmdumparna lästa, demon körd,
knapparna klickade), mot `~/PA/Documents/Projekt/_GRANSKNING-LANDNINGSSIDA.md`, skillarna ui-proffs,
copywriter och tvatta-text, `.claude/skills/design-profile.renofine.md` och projektets CLAUDE.md.
Facit för jämförelse: `~/Developer/carlpalmquistdotcom/GRANSKNING-2026-10-31.md`.
Inget är ändrat. Fixarna körs på arbetshästen efter "kör".

Kod som bär sidan: `src/pages/Index.tsx`, `src/components/landing/**`, strängarna i `landingV2.*` i
`src/i18n/locales/{sv,en,de,fr,es}.json` (de fem andra språken faller tillbaka på engelska).

## 1. Dom: SLIPA

Sidan visar produkten innan den beskriver den (Renaida-demon i hjälten, "Börja rita, utan konto"),
ljuger inte om pris eller mognad ("vi är inte många än") och håller sig inom profilen. Det som drar
ner: hjälten har två primära knappar och två småtexter som motsäger varandra (en minut mot två),
33 tankstreck per språk, fyra siffror och tre påståenden som inte tål "visa mig", och på telefon,
där 82 % av besökarna kommer in, fångar demon sidscrollen och planerarens dörr saknas.

## 2. Topp-3 fixar, i ordning

### Fix 1. Hjälten: en primär handling, en siffra, en rubrik som säger vad man får (1 h)

Nu ovanför vecket (1280 px): svart "Kom igång — gratis" i menyn, svart "Kom igång — gratis" i hjälten,
svart "Visa min plan" (tonad tills man skrivit), grön skicka-pil i demon, plus "Titta på ett exempel".
Två småtexter under varandra säger samma sak med olika siffror:
"Kostnadsspann, ROT och tidsplan på under en minut · inget konto" och
"Inga kontokrav · Beskriv ditt projekt på 2 minuter · Avsluta när du vill".

Efter:
- Primär = "Visa min plan" (besökarens egna ord, den dörr PlanStarter byggdes för). "Kom igång" bor
  bara i menyn. "Titta på ett exempel" blir textlänk under fältet.
- EN småtext: "Plan, kostnadsspann och ROT på under en minut. Inget konto."
- Rubriken "Renoveringens första AI-kollega." säger vad vi är, inte vad du får, och "första" är ett
  påstående utan täckning (se B). Ögonblicket: en som sitter med ett kök i huvudet, på telefonen,
  från Facebook. Tio varianter kokade ner till:
  1. **"Beskriv jobbet. Få hela projektet."** (förstaval: verb först, säger vad som händer, bär Renaida
     i pillen "Möt Renaida, din AI-kollega")
  2. "Säg vad du ska renovera. Renaida gör resten till ett projekt." (som en vän säger det)
  3. "Från 'måla om köket' till plan, budget och ROT på en minut." (konkret siffra, lång)
- Brödtext: "Renaida gör rum, arbeten och budget av det du skriver eller fotar. Offert, ROT, tidsplan
  och kundvy ingår." (nuvarande text med tankstrecket och "allt på ett ställe" struket)
- Mobil: samma ordning. I dag landar tummen på svart "Kom igång", fältet ligger under, och demon
  (stjärnan) börjar under vecket.

### Fix 2. Tvätta texten: 33 tankstreck per språk, en negationsram, tre tretal (1 h)

`landingV2` i sv.json har 33 tankstreck (en 33, de 29, fr 30, es 30); 20 rader syns på desktop.
Knapparna "Kom igång — gratis" (tre ställen), "Skapa konto — gratis", "Skapa mitt projekt — gratis",
pillen "MÖT RENAIDA — DIN AI-KOLLEGA", FAQ-rubriken, fyra funktionsrubriker, demons repliker och
beta-bannern "Publik beta — Hjälp oss bli bättre!" (`beta.message`, dessutom utropstecken).
Regeln: komma, kolon, punkt eller vanligt bindestreck. Exempel:
- "Kom igång — gratis" → "Kom igång gratis"
- "Beskriv jobbet — få ett färdigt projekt" → "Beskriv jobbet, få ett färdigt projekt"
- "Fota kvittot — hon bokför det" → "Fota kvittot, hon bokför det"
- "Klart — där föddes projektet, på under en minut." → "Klart. Projektet finns, på under en minut."
- "Publik beta — Hjälp oss bli bättre! Ge feedback" → "Publik beta. Säg vad som skaver: Ge feedback"
- Negationsram i funktionsingressen: "Inte ett verktyg som 'stödjer' ditt arbete, utan ett som gör det
  med dig." → "Renaida gör grovjobbet. Du bestämmer." (och stryk "du behåller kontrollen", samma sak)
- Tretal för rytmens skull: "utan kostnad, utan tidsgräns, utan kort" → "gratis, utan kort, så länge
  betan pågår"; "Inget att lära sig, inget krångel." → stryk; "Inga kort, inga krångel" → "Inga kort"
  (och "inga krångel" är dessutom fel genus).
- Aforismer: "Det är där du vinner nästa kund." (Kundvy-rubriken) → stryk andra meningen;
  "en försäkring mot lock-in är en försäkring mot dålig produkt" (FAQ) → "Hela arkivet som PDF och
  Excel, när du vill."; "Vi tror att data är ditt" → stryk (spegel).
- Superlativ: "Bygg branschens vassaste projektkontor." → "Ditt nästa projekt, i Renofine." eller
  bara "Prova med nästa projekt."; "perfekt vid framtida försäljning" → "till den dag du säljer".
- Typografi: funktionerna använder svenska ”citattecken”, grundarcitatet engelska “ ”. Ett av dem.
Fixas i en Edit-sväng per locale-fil; e2e `planner-*` rör inte de här strängarna.

### Fix 3. Sanning: fyra siffror och tre påståenden som inte tål "visa mig" (30 min + ett beslut)

Siffror i statistikbandet (`StatsBand.tsx`):
- "47 inbyggda funktioner": ingen räkning finns i repot. Stryk eller räkna och länka listan.
- "7 språk": appen har 10 UI-språk (`SUPPORTED_LANGUAGES` i `src/i18n/config.ts`), menyn visar 10
  flaggor, carlpalmquist.com säger fem. En siffra överallt: 10.
- "1 app istället för Excel, mejl och pärmar": ett påstående utklätt till statistik.
- "0 kr" är sant och står redan i prisdelen.
  Rekommendation: ta bort bandet. Ett band med fyra siffror där en är sann är en mall, inte ett bevis.
  Vill Calle ha siffror: "10 språk · 0 kr under betan · under 1 minut till planen" som en rad.
Påståenden:
- "Renoveringens första AI-kollega." (h1): går inte att belägga. Löses av fix 1.
- "något ingen byggare i Sverige har gett dem förut" (Kundvy): stryk bisatsen, "insyn utan att störa
  dig" räcker.
- "Mobilapp" i prislistan: det är en webbapp med manifest (PWA). "Funkar i mobilen" är sant.
- FAQ "Hur lång är onboarding-tiden? 30 minuter till 2 timmar ... startmöte": finns inget startmöte
  som erbjuds på sidan (bara "Boka 15 min demo"). Skriv om till det som finns: "Beskriv jobbet eller
  släpp in en offert-PDF så står projektet på en minut. Vill du gå igenom det tillsammans: boka 15 min."
- "Skicka offert på 10 min": okej om Calle gjort det själv; annars "Skicka offert från ritningen".

## 3. Fynd per punkt A till F (bara det som slog)

### A. Fem sekunder
- Produkt: ja (AI-kollega för renovering). För vem: nej. Pillen säger "din AI-kollega", personabandet
  säger "alla som renoverar" med fem personas (Byggfirman, Arkitekten, Hemägaren, Projektledaren,
  Specialisten). CLAUDE.md säger tre roller. Fem personas = ingen. Se D.
- Vad gör jag nu: fyra svarta/gröna knappar ovanför vecket (fix 1). Mobil: "Kom igång" först, fältet
  sedan, demon under vecket.
- Rubriken har ett adjektiv i förklädnad ("första") och säger inte vad man får (fix 1).

### B. Sanning
- Se fix 3. Dessutom: "Titta på ett exempel" landar i demot med en hjälpruta "Projektöversikt" som
  måste OK:as innan man ser något, och planerarens demo öppnar rutan "Ytplanering" med tipset
  "Ritverktyget öppnar du med pilen bredvid Yta" (`sv.json:7534`), som är inaktuellt sedan fliken
  heter Ritning (Carl 2026-10-27). Det är inte landningssidan, men det är landningssidans löfte som
  bryts i första klicket.
- Grundarcitatet är märkt "Från grundaren" och säger "vi är inte många än": PASS, behåll.
- "Boka 15 min demo" leder till en riktig kalenderlänk: PASS.

### C. AI-tecken
- Tankstreck: 33 per språk (fix 2). Utropstecken: beta-bannern (fix 2). "Hej!" i demons hälsning får
  stå kvar, det är en hälsning.
- Negationsram: funktionsingressen (fix 2). "på minuter istället för en kväll i Excel" och "Ett
  knapptryck istället för långa mejltrådar" är tillåtna ("i stället för" inuti en lösning).
- Tretal och parallellism: tre ställen (fix 2). "Rum, arbeten och en budget" är innehåll, inte rytm.
- Lyxord: "upplevelsen" i rollrutan "Vi anpassar upplevelsen för dig." → stryk raden, rubriken
  "Hur ska du använda Renofine?" bär sig själv. Samma ruta säger "Professionell"; projektets ord är
  "Proffs" (minnet feedback_proffs_terminology).
- Superlativ: "vassaste" (fix 2). "Projektkontoret som byggare faktiskt vill använda" (sidfoten) är ett
  påstående om oss; "Gjort i Stockholm." räcker.

### D. Avskalat men genomarbetat
- Nio synliga block före det första hopfällda (FAQ): hjälte, personaband, statistikband, funktioner
  (fem), kundvy, grundaren, pris, FAQ, slut-CTA. Briefen säger tre. Förslag: hjälte, funktioner, pris
  synliga; personabandet bort (se nedan), statistikbandet bort (fix 3), grundarcitatet in under priset
  som en rad med bild, kundvyn blir det sjätte funktionskortet (samma mekanism som de fem andra).
- Två etikettmekanismer för samma plats: Pill ("FUNKTIONER", "KUNDVY", "PRIS") och mono-kicker
  ("BYGGT FÖR ALLA SOM RENOVERAR", "FRÅN GRUNDAREN"), och ingen alls på "Vanliga frågor" och
  slut-CTA:n. En mekanism, på alla eller ingen.
- Personabandet är en logotyp-remsa utan logotyper: fem namn i serif med mono-undertext. Det ser ut som
  "kunder" men är "målgrupper", och det säger fem där produkten har tre. Stryk, eller gör om till en
  rad "För byggfirman, hemägaren och hantverkaren. Var sin vy." under rubriken.
- "Läs mer" fyra gånger säger inte vad klicket gör (det öppnar demots flik). "Se budgeten i exemplet",
  "Se offerten i exemplet", "Se tidsplanen i exemplet". Planerarens "Börja rita, utan konto" är
  förebilden.
- Hjälptext som möbler: två småtexter i hjälten (fix 1); fältet har rubrik, placeholder och småtext
  (tre rader för en ruta). Rubriken "Vad ska du renovera?" kan vara placeholdern.
- Visa produkten före beskrivningen: PASS för Renaida (levande demo i hjälten). FYND för planeraren,
  den bärande satsningen (beslut 2026-10-13): `public/screenshots/Planner.png` (22 okt) visar rum
  fyllda i mättat grönt, blått, lila och gult. Den levande planeraren ger rummen ljusa, dämpade toner.
  Skärmdumpen säljer en starkare färgsättning än produkten har. Ta en ny från demot, eller lägg in
  samma korta inspelning som carlpalmquist.com redan har (`/videos/renofine-ritverktyg.mp4`).
  (Rättat under exekveringen: första versionen sa "grå linjer utan fyllning", vilket var hjälprutans
  mörkläggning, inte planeraren.)
- Hjälte mot strategi: hjälten säljer Renaida, strategin (10-13) säger planeraren är satsningen, och
  carlpalmquist.com leder med "planning and running". Carls val, inte mitt; min rekommendation är att
  behålla Renaida-demon som hjälte (den rör sig, den är besökarens egna ord) och ge planeraren första
  funktionsplatsen med rörlig bild i stället för skärmdumpen.

### E. Mobil (390 px)
- Horisontell scroll: ingen. Knappar: 48 px (primär), 41 px (chips). PASS.
- Demon fångar sidscrollen: efter ett chip-klick är samtalet 648 px i ett fönster på 297 px med inre
  scroll (`RenaidaLive.tsx` rad 335, `overflowY: auto`, `maxHeight: 560`). Tummen fastnar i kortet
  och knappen "Skapa mitt projekt" ligger inne i den inre scrollen. Lösning: på mobil ingen inre
  scroll (kortet växer med innehållet), på desktop `overscroll-behavior: contain`.
- Fältets placeholder klipps: "T.ex. måla om varda" (fältet är 157 px brett bredvid knappen). Kortare
  placeholder ("Måla om köket…") eller knappen under fältet.
- Funktionskorten tappar brödtext och knapp på mobil: bara bild + rubrik. "Börja rita, utan konto"
  finns inte på telefon, vilket stämmer med "mobilen granskar, datorn ritar" (Carl 2026-10-20), men
  då ska kortet säga det: "Rita på datorn, titta här."
- Kundvyn på mobil visar bara titlarna "Realtids-progress", "ROT-saldo i realtid",
  "Inköp-godkännanden", "Säljvärde-dokumentation". Utan sina rader är de jargong (mamma-testet faller).
  Skriv titlarna så de bär sig själva: "Kunden ser hur långt ni kommit", "ROT-saldot uppdateras
  självt", "Godkänn inköp med ett tryck", "Historiken följer adressen".
- Personabandet scrollar i sidled och klipps mitt i "Hemäga": ser ut som ett fel.
- Flaggan i menyn visar 🇬🇧 på en svensk sida (båda bredderna). Orsak: `PublicNav.tsx` rad 42 letar
  `i18n.language === 'sv'` men värdet är `sv-SE`; `i18n.resolvedLanguage` är rätt nyckel. Bugg.

### F. Konsekvens med carlpalmquist.com
Kortet i `src/pages/index.astro` (`projects`) säger: "Software for planning and running home
renovations. Three kinds of users ... Five languages. A drawing tool for floor plans. An AI helper that
reads a quote PDF ..." Landningssidan säger: "Renoveringens första AI-kollega", 7 språk, fem personas.
- Antal användartyper: sajten har rätt (tre, enligt CLAUDE.md). Landningen fel.
- Språk: båda fel. Appen har 10. Rätta på båda.
- Positionering: sajten säger "AI helper", landningen "AI-kollega" och leder med den. Välj ett ord:
  "AI colleague" på sajten, det är så Renaida säljs.
- Koden bär dessutom gamla fallback-texter (`HeroSection.tsx`: "Hela renoveringen i en app."), som
  aldrig visas men förvirrar nästa läsare. Hygien, i samma sväng som fix 2.

## 4. En rad till carlpalmquist.com

Svenska (för landningens meta-beskrivning och Om oss):
"Renofine planerar och driver renoveringen: beskriv jobbet eller rita bostaden, så gör Renaida projekt,
budget och ROT av det. Byggaren, hemägaren och hantverkaren får var sin vy. Tio språk."

English (för kortets `intro`, ersätter första meningarna):
"Software for planning and running a home renovation. Describe the job or draw the flat, and Renaida, the
AI colleague, turns it into rooms, tasks, a budget and the Swedish tax deduction. The builder, the
homeowner and the tradesperson each get their own screens. Ten languages."

## 5. Ordning för arbetshästen efter "kör"

1. Fix 2 (strängarna, fem locale-filer + `beta.message`, gamla fallbacks i koden).
2. Fix 1 (hjälten: knappordning, en småtext, ny h1 enligt Calles val av variant).
3. Fix 3 (statistikbandet bort eller en rad, "Mobilapp", FAQ-svaret, Kundvy-bisatsen).
4. E: inre scroll i demon, placeholdern, flaggbuggen, Kundvy-titlarna, personabandet.
5. D: etikettmekanismen, "Läs mer"-raderna, ny bild/film av planeraren.
6. F: carlpalmquist.com-kortet (eget repo).
Verifiera: `npm run test:golden` grönt, skärmdump 1280 + 390 läst, blind granskning av hjälten
("du vill ha en plan för ditt kök, vad klickar du på?").
