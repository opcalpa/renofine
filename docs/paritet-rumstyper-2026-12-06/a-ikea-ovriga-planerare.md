# IKEA:s övriga planerare (utom köket): faktaunderlag till paritet per rumstyp (6 dec 2026)

- **Action:** inventering (arbetshästen 6 dec) av IKEA:s planerare utöver köksplaneraren: PAX, badrum, förvaring (BESTÅ,
  PLATSA, ELVARLI, BOAXEL m.fl.), rumsplanerarna (vardagsrum, sovrum, kontor m.fl. via IKEA Kreativ) och ute. Köket står i
  `docs/kok-paritet-2026-12-03/underlag.md` och görs inte om här.
- **Goal:** omdömesmodellen kan döma per rumstyp vad Renofine bygger, bygger på sitt sätt eller hoppar över, med källa per
  rad i stället för minnesbilder av IKEA.
- **Evidence:** IKEA:s egna hjälpsidor och planerarlistor (SE, AT) säger vilka verktyg som finns och hur de sparas, men lite
  om beteendet inne i verktygen (de är JS-appar som inte gick att läsa som text). Beteendet kommer mest ur tredjepartsguider,
  flera svaga eller gamla (2019). Reddit och svenska forum gav inga träffar i sökningen.
- **Measure:** Carl öppnar PAX- och badrumsplaneraren och bockar av raderna under "Ej verifierat, prova för hand".
- **Plan B:** går raderna inte att bekräfta för hand: behandla dem som antaganden och döm bara på de dokumenterade raderna.

Hämtdatum för alla källor: 6 dec 2026. Säkerhet: **dokumenterad** = IKEA:s egen sida; **genomgång** = tredjepartsguide
som beskriver verktyget; **sett i recension** = användarröst eller recension; **antagande** = slutsats ur länkstruktur
eller sökutdrag, inte bekräftad på sidan. "(svag)" = källan är tunn, gammal eller ser autogenererad ut.

## A. Gemensamt för planerarna

| # | Funktion | Källa (rå URL) | Säkerhet |
|---|---|---|---|
| 1 | Sverige listar 33 verktyg: 6 rumsplanerare (kök, badrum, vardagsrum, sovrum, matsal, kontor), IKEA Kreativ, 14 förvaringskonfiguratorer, 5 soffkonfiguratorer, SKÅLSTA bord och stol, bänkskiveräknare, madrassguide | https://www.ikea.com/se/en/planners/ | dokumenterad |
| 2 | Österrike har dessutom planerare för hall, barnrum, trädgård och balkong, skrivbordskonfigurator, LASTARE, GULDDRAGARE, KNOXHULT, UPPÅKRA | https://www.ikea.com/at/en/planners | dokumenterad |
| 3 | Rumsplanerarna beskrivs som verktyg för "en detaljerad planritning av rummet, med fönster, uttag och rör" | https://www.ikea.com/at/en/planners | dokumenterad |
| 4 | Tre tekniska familjer syns i adresserna: förvaring i `addon-app/storageone/<serie>`, badrum, ute och skrivbord i `addon-app/space/platform`, vardagsrum, sovrum, kontor, matsal, hall och barnrum i `home-design/?appContext=planner&room=…` (Kreativ) | https://www.ikea.com/at/en/planners ; https://www.ikea.com/se/en/planners/ | antagande (ur länkarna) |
| 5 | Spara: "Finish" → sammanfattning → "Save for Later" ger en sexsiffrig designkod; koden söks i sökrutan på ikea.com; koden kan hittas i ett år | https://www.ikea.com/se/en/customer-service/knowledge/articles/115358b6-6d8c-4c8e-g07d-egbg0dbg3cc0.html | dokumenterad |
| 6 | Designer med kod sparas inte i IKEA Family-profilen; Kreativ sparas i stället i profilen, utan kod | samma | dokumenterad |
| 7 | Motsägelse mellan landssidor: en sida säger att PAX, PLATSA, BESTÅ, SMÅSTAD, EKET, BILLY, IVAR, LÅDMAKARE, BROR, KALLAX sparas både i inloggningen och med kod; en annan (AT) säger att de flesta (PAX, BESTÅ) inte sparas i profilen | sökutdrag från https://www.ikea.com/se/en/customer-service/knowledge/articles/8fc7f425-42cc-46e4-geef-g0eg5g334f73.html och https://www.ikea.com/at/en/customer-service/knowledge/articles/3d6e6e34-290g-43f9-bg04-0b5g7b2666be.html (sidorna gav ingen text vid hämtning) | antagande (sökutdrag) |
| 8 | Ändras en sparad design ändras koden; en tappad kod kan IKEA inte återskapa | sökutdrag, samma sidor som rad 7 | antagande (sökutdrag) |
| 9 | Spara alternativt via inloggning i IKEA Family; "boka tid med en specialist" | https://www.ikea.com/se/en/customer-service/knowledge/articles/106bce38-cfcb-4043-b8d6-6f38ccec353b.html | dokumenterad |
| 10 | Beställa (ENHET kök, samma familj av planerare): Finish → översikt → lägg i varukorgen, eller spara i inköpslista (kräver inloggning) → beställ online eller skapa plocklista för varuhuset | https://www.ikea.com/se/en/customer-service/knowledge/articles/915d28fe-2b0e-404b-b8eg-5edecce9c9g7.html | dokumenterad för ENHET; antagande för övriga |
| 11 | Ingen låsning vid order dokumenterad för de här planerarna (köksplanerarens lås gäller köket) | okänt | okänt |

## B. PAX (garderob)

| # | Funktion | Källa (rå URL) | Säkerhet |
|---|---|---|---|
| 1 | Webbapp, ingen nedladdning; "pröva idéer och genomför dem snabbt" | https://www.ikea.com/us/en/planners/pax-planner/ | dokumenterad |
| 2 | Färdiga PAX-kombinationer att utgå från, eller bygg från noll | https://www.ikea.com/us/en/rooms/bedroom/how-to/how-to-design-your-perfect-pax-wardrobe-pub8b76dda0 | dokumenterad |
| 3 | Visar stommar, dörrar, handtag och belysning i ett virtuellt rum | samma | dokumenterad |
| 4 | Lägg i inköpslista (ta med till varuhuset) eller i varukorgen | samma | dokumenterad |
| 5 | Ange utrymmets bredd, höjd och djup; mät max bredd, höjd, djup före | https://www.ikea.com/us/en/customer-service/knowledge/articles/0c0512b8-56aa-4cc4-964f-f1e40a3abb11.html ; https://eathealthy365.com/the-features-of-the-ikea-pax-planner/ | dokumenterad (mät) / genomgång (ange) |
| 6 | Markera fönster, dörrar, element, uttag så designen undviker dem | https://eathealthy365.com/the-features-of-the-ikea-pax-planner/ (2025-09-29) | genomgång (svag) |
| 7 | Stommar i höjd och djup dras in och snäpper mot väggen och mot varandra | samma | genomgång (svag) |
| 8 | Inredning KOMPLEMENT: hyllor, lådor, klädstänger i olika höjder, utdragbara byxhängare, trådkorgar | samma | genomgång (svag) |
| 9 | Planeraren spärrar delar som inte får plats | https://eathealthy365.com/a-guide-to-using-the-ikea-pax-planner/ (2025-10-12) | genomgång (svag) |
| 10 | Krockvarning (en låda som slår i ett gångjärn) | https://eathealthy365.com/the-features-of-the-ikea-pax-planner/ | genomgång (svag) |
| 11 | Visar hur mycket som går att hänga när lådor läggs till eller tas bort | https://www.nbcnews.com/better/lifestyle/everything-you-need-know-about-buying-installing-ikea-closet-system-ncna1037216 (2019) | sett i recension |
| 12 | Gångjärns- eller skjutdörrar, stil, färg, handtag | eathealthy365 (båda artiklarna) | genomgång (svag) |
| 13 | 3D där dörrar öppnas och lådor dras ut för att se att de går fria | https://eathealthy365.com/the-features-of-the-ikea-pax-planner/ | genomgång (svag) |
| 14 | Löpande totalpris (utan frakt, montering, moms) | samma | genomgång (svag) |
| 15 | Artikellista med artikelnummer och priser, inklusive skruv; skriv ut eller spara som PDF | eathealthy365 (båda) | genomgång (svag) |
| 16 | Ingen automatisk sparning; ingen lagerkoll i planeraren | https://eathealthy365.com/a-guide-to-using-the-ikea-pax-planner/ | genomgång (svag) |
| 17 | Inget eget stöd för snedtak (rådet är att använda lägsta höjden); PAX finns bara i två höjder | https://eathealthy365.com/the-features-of-the-ikea-pax-planner/ ; sökutdrag IKEA NL-artikel https://www.ikea.com/nl/en/customer-service/knowledge/articles/4e71e6d4-933f-47fc-bc7b-gg6c6d3bbgd9.html | genomgång (svag) / antagande (sökutdrag) |
| 18 | Räknar inte med golvlist: väggen antas plan | https://eathealthy365.com/a-guide-to-using-the-ikea-pax-planner/ | genomgång (svag) |
| 19 | Fungerar dåligt på telefon, bäst på dator | eathealthy365 (båda) | genomgång (svag) |
| 20 | Designkod att ta med till varuhuset | https://www.nbcnews.com/better/lifestyle/everything-you-need-know-about-buying-installing-ikea-closet-system-ncna1037216 ; A rad 5 | sett i recension / dokumenterad |
| 21 | Boka gratis planeringstid; "du bestämmer hur mycket hjälp du vill ha" | https://www.ikea.com/us/en/planners/pax-planner/ | dokumenterad |
| 22 | Planeringstjänst (CA): gratis, 1 h, online eller i varuhus; ger 3D, elevationsritningar och en färdig order | https://www.ikea.com/ca/en/customer-service/services/pax-wardrobe-planning-service-pubff07af1e | dokumenterad |

## C. Badrumsplaneraren (GODMORGON, ENHET m.fl.)

| # | Funktion | Källa (rå URL) | Säkerhet |
|---|---|---|---|
| 1 | Gratis webbverktyg; 3D-layout av badrummet; pröva färger, ytor, kombinationer | https://www.ikea.com/ca/en/customer-service/knowledge/articles/db621dcc-ged8-418e-891d-375c533130ec.html | dokumenterad |
| 2 | Översikt över kostnader och produktlistor; spara och använd vid köp online eller i varuhus | samma | dokumenterad |
| 3 | Sverige: starta egen ritning eller utgå från badrumsidéer; planeringskod under "Finish"; "Save for Later" ger länk eller mejl med design och kod | https://www.ikea.com/se/en/customer-service/knowledge/articles/81dca5a0-aa06-445e-a652-8df2b240d2cc.html | dokumenterad |
| 4 | Gratis planeringsmöte, ca 45 min, online eller i varuhus; ger 3D-ritning och inköpslista; ändra eller godkänn; beställ i varuhus eller online | samma | dokumenterad |
| 5 | Mätchecklista före mötet: höjd, bredd, djup, uttag, dörrar, fönster, foto av rummet | samma | dokumenterad |
| 6 | Rummet formas genom att dra väggarna med musen | https://www.netzwelt.de/anleitung/158589-ikea-planer-so-richtet-badezimmer.html (2019, gamla planeraren) | genomgång (gammal) |
| 7 | Byt väggkakel ("Wände ändern") och golv ("Boden ändern") | samma | genomgång (gammal) |
| 8 | Fasta delar (badkar, dusch, wc) läggs in och spärrar yta | samma | genomgång (gammal) |
| 9 | Galleri med färdiga badrum att starta från | samma | genomgång (gammal) |
| 10 | 2D/3D-växling; gå runt med pilar; flytta, ta bort, duplicera | samma | genomgång (gammal) |
| 11 | Totalpris som uppdateras; billigare alternativ visas | samma | genomgång (gammal) |
| 12 | Sammanfattning → artikellista → köp i varuhus eller allt i varukorgen | samma | genomgång (gammal) |
| 13 | Spara utan inloggning, med sparkod | samma | genomgång (gammal) |
| 14 | Bara dator, inte telefon | samma; Hornbach-guide (sökutdrag) https://www.hornbach.at/projekte/tipps-zur-badplanung-und-renovierung | genomgång (gammal) / antagande |
| 15 | Produktregel: ENHET TVÄLLEN-handfat kan inte stå direkt mot ett ENHET högskåp (överhäng). Om planeraren varnar för det: okänt | https://www.ikea.com/se/en/customer-service/knowledge/articles/81dca5a0-aa06-445e-a652-8df2b240d2cc.html (länkad artikel) | dokumenterad (regeln) / okänt (varning) |
| 16 | Badrumsplaneraren ligger i samma app-plattform som ute och skrivbord (`space/platform`) | https://www.ikea.com/se/en/planners/ | antagande (ur länken) |
| 17 | Väggvy, mått på ritning, VVS-placering, kakelmängd, PDF: inget belagt | okänt | okänt |

## D. Förvaring: BESTÅ, PLATSA, ELVARLI, BOAXEL (och samma familj)

| # | Funktion | Källa (rå URL) | Säkerhet |
|---|---|---|---|
| 1 | BESTÅ: bygg egen kombination från noll; räknar pris; skriv ut eller spara produktlistan | sökutdrag ur IKEA:s BESTÅ-köpguide https://www.ikea.com/my/en/files/pdf/8f/9a/8f9a2fef/besta_buying_guide_a4-edited_jan26.pdf | antagande (sökutdrag, PDF ej öppnad) |
| 2 | BESTÅ: 3D-konfigurator online, personal kan hjälpa | https://www.ikea.com/us/en/planners/besta-planner/ (sökutdrag) | antagande (sökutdrag) |
| 3 | BESTÅ-regler som produkt: 1 upphängningsskena per 60 cm stomme, 2 per 120 cm; minst 5 cm till taket; skenan går inte till TV-bänkar. Om planeraren lägger till skenan själv: okänt | https://www.ikea.com/us/en/p/besta-suspension-rail-silver-color-70488318 ; https://www.ikea.com/es/en/customer-service/knowledge/articles/c35b781f-f049-4980-8cd2-128e286eded1.html | dokumenterad (regeln) / okänt (planeraren) |
| 4 | BESTÅ: köpare har köpt skenor i onödan till TV-bänk | recensioner på produktsidan, sökutdrag, samma URL som rad 3 | sett i recension (sökutdrag) |
| 5 | PLATSA: utgå från en befintlig garderob på webben eller börja från noll | sökutdrag IKEA NL https://www.ikea.com/nl/en/customer-service/knowledge/articles/4e71e6d4-933f-47fc-bc7b-gg6c6d3bbgd9.html | antagande (sökutdrag) |
| 6 | PLATSA marknadsförs för snedtak och under trappor; om planeraren har snedtak: okänt | https://www.ikea.com/se/en/p/platsa-wardrobe-w-6-doors-white-fonnes-white-s39425352 | dokumenterad (produkten) / okänt (planeraren) |
| 7 | PLATSA: specialist kan granska färdig design | sökutdrag https://www.ikea.com/nl/en/planners/ | antagande (sökutdrag) |
| 8 | ELVARLI: "välj hur du vill kombinera ELVARLI" (stolpar och enheter, öppen förvaring) | sökutdrag https://www.ikea.com/nl/en/planners/ | antagande (sökutdrag) |
| 9 | BOAXEL: kombinera skenor, inläggsbotten, stänger, lådor, korgar "så det passar ditt utrymme" | https://www.ikea.com/ph/en/planners/boaxel-planner (sökutdrag) | antagande (sökutdrag) |
| 10 | Samma spara-flöde som A rad 5 (kod, ett år) | A rad 5 | dokumenterad |
| 11 | Varningar, auto-fyll, väggfäste i listan, PDF med mått: inget belagt för BESTÅ, PLATSA, ELVARLI, BOAXEL | okänt | okänt |

## E. Rumsplanerarna: IKEA Kreativ (vardagsrum, sovrum, kontor, matsal, hall, barnrum)

| # | Funktion | Källa (rå URL) | Säkerhet |
|---|---|---|---|
| 1 | Rumsplanerarna för vardagsrum, sovrum, kontor, matsal, hall och barnrum öppnar Kreativ (`home-design`) med en rumstyp och möblerat läge | https://www.ikea.com/se/en/planners/ ; https://www.ikea.com/at/en/planners | antagande (ur länkarna) |
| 2 | Över 50 virtuella visningsrum, möblerade eller tomma, utan skanning | https://www.ikea.com/be/en/customer-service/knowledge/articles/2ba818a0-533e-4826-beb7-0832946deb8c.html | dokumenterad |
| 3 | Skanna rummet i IKEA-appen (LiDAR) → 3D; utan LiDAR vidvinkelfoto | samma; https://www.ikea.com/ie/en/customer-service/knowledge/articles/b2399d09-872g-4c18-852d-d24371e735b2.html | dokumenterad |
| 4 | Skanning bara i appen; design fortsätter i appen eller på webben | sökutdrag IKEA-hjälp om skanning (samma IE-länk) | dokumenterad (sökutdrag) |
| 5 | Sudda bort befintliga möbler ur bilden (AI) | https://www.ikea.com/be/en/customer-service/knowledge/articles/2ba818a0-533e-4826-beb7-0832946deb8c.html ; https://www.ikea.com/us/en/newsroom/corporate-news/ikea-launches-new-ai-powered-digital-experience-empowering-customers-to-create-lifelike-room-designs-pub58c94890 | dokumenterad |
| 6 | Webben: rumsbyggare där man skriver in rummets mått; form, storlek, väggfärg, golv, dörrar och fönster | https://www.ikea.com/be/en/customer-service/knowledge/articles/2ba818a0-533e-4826-beb7-0832946deb8c.html ; sökutdrag https://www.ikea.com/au/en/home-design/living-room/ | dokumenterad / antagande (AU-utdrag) |
| 7 | Rummets mått går inte att ändra efter att rummet skapats ("kommer snart") | https://www.ikea.com/ie/en/customer-service/knowledge/articles/28c782c5-0036-4ff1-b1fd-20846237ee09.html | dokumenterad |
| 8 | Produkter kan inte skalas om, alltid skalenliga | samma; https://www.ikea.com/us/en/customer-service/knowledge/articles/9141b674-4cg8-494g-8c12-1cf3e9c5b41f.html | dokumenterad |
| 9 | Handlingspanel vid markerad sak: vrid, byt, duplicera, ta bort | https://www.ikea.com/ie/en/customer-service/knowledge/articles/28c782c5-0036-4ff1-b1fd-20846237ee09.html | dokumenterad |
| 10 | Skanningens mått ca 97 % rätt enligt IKEA | https://www.ikea.com/us/en/customer-service/knowledge/articles/9141b674-4cg8-494g-8c12-1cf3e9c5b41f.html | dokumenterad (IKEA:s egen siffra) |
| 11 | Stöds inte: textilier, takmonterat (pendellampor), hela kök (hänvisar till köksplaneraren) | https://www.ikea.com/be/en/customer-service/knowledge/articles/2ba818a0-533e-4826-beb7-0832946deb8c.html | dokumenterad |
| 12 | Sovrum (dec 2024, UK/US/CA): "Dress the Bed" (bäddning), "Smart Item Placement" med en regelmotor som föreslår logiska platser, rensa bort saker | https://www.ingka.com/?p=161472 | dokumenterad |
| 13 | Sparas i IKEA-profilen (inloggning), inte med kod | https://www.ikea.com/se/en/customer-service/knowledge/articles/115358b6-6d8c-4c8e-g07d-egbg0dbg3cc0.html | dokumenterad |
| 14 | Kunder delar designer via mejl och sociala kanaler | https://www.ingka.com/?p=161472 | dokumenterad (svag: delningsfunktion ej beskriven) |
| 15 | Webb och app (iOS, Android); samma kärna, några funktioner bara på ena | https://www.ikea.com/be/en/customer-service/knowledge/articles/2ba818a0-533e-4826-beb7-0832946deb8c.html ; https://www.ikea.com/ie/en/customer-service/knowledge/articles/28c782c5-0036-4ff1-b1fd-20846237ee09.html | dokumenterad |
| 16 | Kreativ i 29 marknader (dec 2024) | https://www.ingka.com/?p=161472 | dokumenterad |
| 17 | Pris, varulista, PDF, boka hjälp ur Kreativ: inget belagt | okänt | okänt |

## F. Ute (trädgård och balkong)

| # | Funktion | Källa (rå URL) | Säkerhet |
|---|---|---|---|
| 1 | "Plan your garden & balcony" finns i Österrike, i samma plattform som badrummet, startar från noll | https://www.ikea.com/addon-app/space/platform/latest/at/en/?forceStartFromScratch=true#/room/outdoor (länkad från https://www.ikea.com/at/en/planners) | dokumenterad (att den finns) |
| 2 | Ny, gratis 3D-planerare: ange måtten på uteplats eller balkong, ställ ut utemöbler | sökutdrag https://www.ikea.com/at/en/rooms/outdoor/ (sidan gav ingen text vid hämtning) | antagande (sökutdrag) |
| 3 | Spanien: "Start the 3D planner" på utesidan | sökutdrag https://www.ikea.com/es/en/rooms/outdoor/ | antagande (sökutdrag) |
| 4 | Finns inte i Sveriges planerarlista 6 dec 2026 | https://www.ikea.com/se/en/planners/ | dokumenterad |

## G. Övriga konfiguratorer (kort)

| # | Funktion | Källa (rå URL) | Säkerhet |
|---|---|---|---|
| 1 | Soffkonfiguratorer: VIMLE, SÖDERHAMN, KIVIK, JÄTTEBO, LILLEHEM (+ UPPÅKRA i AT) | https://www.ikea.com/se/en/planners/ ; https://www.ikea.com/at/en/planners | dokumenterad (att de finns) |
| 2 | Skrivbordskonfigurator ("kombinera produkter till ett eget skrivbord") | https://www.ikea.com/at/en/planners | dokumenterad (att den finns) |
| 3 | SKYTTA: skjutdörrar och rumsavdelare golv till tak | https://www.ikea.com/se/en/planners/ | dokumenterad (att den finns) |
| 4 | Madrassguide som frågeformulär | https://www.ikea.com/se/en/planners/ | dokumenterad |

## Ej verifierat, prova för hand

1. PAX: varnar planeraren för krockar (låda mot gångjärn) eller spärrar den bara delen? Fyller den i något själv (väggfäste, gångjärn, dämpare)?
2. PAX: finns PDF med mått och elevation, eller bara artikellista? Sparas i inloggningen eller bara kod (källorna motsäger varandra)?
3. Badrum (nuvarande `space/platform`): rita väggar, dörr och fönster, kakel och golv, VVS-symboler, väggvy, mått på utskrift. Allt belagt är från 2019.
4. Badrum: varnar planeraren för TVÄLLEN mot högskåp eller andra fria mått (framför wc, dörrsving)?
5. BESTÅ: lägger planeraren till upphängningsskenor och väggfästen själv, och vägrar den skena på TV-bänk?
6. PLATSA: går snedtak att ange i planeraren?
7. Kreativ webb: går väggar att rita fritt eller bara rektangel/mall? Visas pris och varulista? Går det att ändra måtten efteråt i dag?
8. Ute: finns planeraren i Sverige under annan väg, och vad gör den (mått, underlag, skugga)?
9. Låses någon av de här designerna vid order eller när personal öppnar dem (som köket)?

## Mest uppskattat (med bevis)

| # | Påstående | Bevis (rå URL) | Säkerhet |
|---|---|---|---|
| 1 | Kreativ har "över sju miljoner aktiva designers per år" | https://www.ingka.com/?p=161472 | dokumenterad (IKEA:s egen siffra, dec 2024, ej oberoende) |
| 2 | Kreativ tidigt: över 40 000 aktiva designer och över 10 000 skanningar per månad; ca 20 % sparar minst en design | YPulse efter Digiday, https://www.ypulse.com/newsfeed/2022/11/09/ikeas-artificial-intelligence-tech-is-helping-them-grow-their-presence-online/ | sett i artikel (2022, sökutdrag) |
| 3 | PAX-planeraren "underbar" men "ryckig, inte den smidiga upplevelse man väntar sig av IKEA"; uppskattad funktion: ser hur mycket som går att hänga när lådor läggs till | https://www.nbcnews.com/better/lifestyle/everything-you-need-know-about-buying-installing-ikea-closet-system-ncna1037216 | sett i recension (2019, en person) |
| 4 | PAX och BESTÅ lyfts av IKEA själv som de två förvaringsplanerarna i par ("personlig garderob med PAX, vardagsrum med BESTÅ") | sökutdrag IKEA-planerarsidor, t.ex. https://www.ikea.com/us/en/planners/ | antagande (urval i IKEA:s marknadsföring, inte användning) |
| 5 | Badrumsplaneraren: tjeckisk recension ger 10/10 för resultatet, "realistisk bild och totalkostnad" | https://www.testado.cz/recenze-ikea/ | sett i recension (svag, säljande ton) |
| 6 | IKEA-appen (där Kreativ och skanningen bor): 4,6 av 5 på 24 000 betyg i svenska App Store; de synliga recensionerna nämner inte planeraren | https://apps.apple.com/se/app/ikea/id1452164827?l=en | dokumenterad (betyget gäller hela appen) |
| 7 | Vilken planerare som används mest (utom köket) | okänt: ingen siffra hittad. Köket: mål 1,75 miljoner köksprojekt per år till FY26, https://www.ingka.com/?p=164003 | okänt |
| 8 | Reddit och svenska forum om PAX, badrum, BESTÅ | okänt: sökningarna gav inga trådar | okänt |
