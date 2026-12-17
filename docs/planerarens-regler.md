# Planerarens och appens UX-regler, hela texten

Flyttat ur CLAUDE.md 2026-12-09, ordagrant. CLAUDE.md bär varje regel som en till tre rader under samma fetstilta namn;
här står skälen, exemplen, rättelserna och underlagen. En ny regel skrivs hit med hela texten och får högst tre rader i
CLAUDE.md. Ordningen är kronologisk, som reglerna kom till.

- **Planerarens tre pelare (Carl 2026-10-11):** smarta funktioner, basala förväntade funktioner från
  branschens verktyg, och visuell stil. Varje planerar-kort i BACKLOG.md bär `pelare-smart`,
  `pelare-basal` eller `pelare-visuell`; håll balansen synlig när du föreslår nästa steg.
- **Gör inget fult.** Renofine är ett medvetet skandinaviskt verktyg: hårfina linjer, få färger,
  arkitektens ritspråk (se `~/PA/Documents/Boende/Furusundsgatan 14/Renovering/Ritningar`), inga
  fyllda ikoner eller skuggor på ritytan. Titta på det du byggt i en skärmbild innan du säger klart;
  ser det ut som en standardkomponent som inte hör hemma, är det inte klart.
- **Import bygger bara det man kan rita själv (Carl 2026-10-14).** Allt en import skapar ska gå att rita
  för hand med samma verktyg, och varje importerad del ska gå att markera, flytta och ta bort för sig.
  Inga specialväggar eller specialrum som bara importen kan göra: en öppen spis eller halvrund pelare
  blir ett objekt i biblioteket. En zon är en golvyta som skiljer sig från rummets; rummet har alltid
  sitt eget golv och en zon skapas bara när vi vet varför den finns.
- **Ett rum lever innanför sina väggar (Carl 2026-10-19).** Rummet går till väggarnas insidor och delas bara där
  något ritat delar det: en dörr eller öppning med tröskellinje, en osynlig rumsgräns, eller en linje användaren
  klipper med (Dela rum). Ett glapp i väggen utan tröskellinje är EN yta, så som arkitekten ritade den. Det markerade
  rummets kontur ritas ovanpå väggarna och fångar aldrig klick.
- **Köket är ett eget rum (Carl 2026-10-26).** Utom när det är uppenbart inbyggt i vardagsrummet (samma rum, samma
  väggar). Finns en avgränsande vägg, en väggände eller en öppning delas köket av med en osynlig rumsgräns; en öppning
  i en väggrad avgränsar redan tydligt. Gäller importen (bild och PDF) lika väl som ritandet.
- **Väggmodellen: få saker att greppa, enkel geometri (Carl 2026-10-27).** En vägg är rak, har en tjocklek och en höjd.
  Ett T är alltid två väggar: balken delas inte vid stammen. Väggar i linje med samma tjocklek och höjd slås ihop av sig
  själva när de ritas; på en import föreslår "Se över ritningen" det (Rätta), och "Slå ihop väggarna" frågar vilken
  tjocklek som gäller när de skiljer. Två parallella väggar med olika djup är ett språng, alltså väggar med hörn, aldrig en
  vägg. Det som ska bli färre är det man greppar: klick = väggen, "Markera hela kedjan" i raden = väggarna ände mot
  ände (stannar där tre möts). Dubbelklick öppnar Väggdetaljer som förut: den vägen till väggvyn kan folk redan, och
  dubbelklick = kedjan tog bort den för varje vägg i ett rum (27 okt). Ändrar ett hack golvet är det
  väggar med hörn; ändrar det inte golvet är det en nisch. En lägre vägg (halvvägg) är en vanlig vägg med lägre höjd, och
  planen skriver höjden vid den i tunn text ("h 2 150"). En väggsida som vetter mot två rum (balken i ett T) ska kunna ha
  ett band per rum. Underlag: BACKLOG `planner-refine-after-import-2026-10-27`.
- **Importen bevisas genom efterarbetet (Carl 2026-10-27).** En import är värd något först när det den lämnar går att
  göra färdigt snabbare än att rita själv. Tester av efterarbetet börjar alltid i en importerad ritning, aldrig på tomt blad.
- **En placeringsregel räknas innan den byggs.° (Carl 2026-12-16: "regler som vi kan anta är korrekta i 8-9 fall av 10").**
  Hur saker står i ett hem bor i `docs/placeringsregler.md`, en rad per regel med hur ofta den stämde på riktiga ritningar
  (minst åtta hem). Stämmer den nästan alltid och saken redan är läst gör importen det själv, i importens eget Ångra-steg.
  Stämmer den i 8 till 9 fall av 10, eller måste något läggas till, blir det en fråga i "Se över ritningen" med det troliga
  svaret först. Annars är det ingen regel: den skrivs under "Föll". Skäl: "diskhon står under fönstret" låter självklart
  och stämde i 2 av 16 kök; "elementet under fönstret" föll i det andra hemmet. En regel rör aldrig det någon ställt.
- **Mobilen granskar, datorn ritar (Carl 2026-10-20).** På telefon är planeraren till för att granska ritningen,
  se detaljer och få instruktioner visuellt (mått, vad som ska sitta var, status), aldrig för att bygga ritningar.
  Inga ritverktyg på mobil; bygg inte touch-ritande. Underlag: `docs/beslut-granskning-2026-10-20.md` § 3.
  **Undantag (Carl 2026-11-26): fotona.** Telefonen är vägen in för Foton fyller rummet: gå rum för rum, fota,
  bekräfta rummets ytor och möbler, svara på frågorna. Ett tryck på ett förslag är att granska, inte att rita;
  allt är valfritt och djupet (flytta, ändra, mått) görs på datorn. Underlag: BACKLOG `photos-fill-the-room-2026-11-26`.
- **Esc gör en sak i alla ritverktyg (omdömesmodellen 2026-10-27, Carl kan ändra).** Esc behåller det som är färdigt,
  släpper det ofärdiga (gummibandet, en ensam startpunkt) och går till Markera. En skriven siffra som inte bekräftats
  rensas av första Esc. Mät och Kalibrera ritar inget och rörs inte. Underlag: `docs/beslut-fable-2026-10-27.md` § 3.
- **En väggs längd är insidan på den sida man ser den från (omdömesmodellen 2026-10-27).** Det man mäter med tumstock.
  Mittlinjen är inställningen "Mittlinjen", aldrig default och aldrig tyst: varje siffra som inte är insidan säger vad den
  är ("väggmitt", "utvändigt"). En glasvägg delar aldrig ett rum: golvet fortsätter och man ser igenom. Fliken till
  planeraren heter Ritning på dator som på telefon, och ordet öppnar ritningen. Underlag: samma dokument § 1, 2, 4.
- **Ekonomins fem ord (omdömesmodellen 2026-10-27).** Kundpris (det kunden betalar; firma ex moms, hemägare inkl. moms,
  alltid märkt), Kostnad (det firman betalar: arbetets kostnadsandel + UE + material), Vinst (kundpris − kostnad, kronor),
  Marginal (vinst / kundpris, procent), Påslag (procentsatsen på UE och material, aldrig en summa, aldrig tom). Ordet
  "Resultat" används inte. En formel per ord, i `shared/budgetCalc.ts`, för alla flikar. Hemägaren ser aldrig Kostnad,
  Vinst, Marginal eller Påslag. Underlag: samma dokument § 6.
- **Pengar har riktning (omdömesmodellen 2026-11-04).** Kundpris går från kund till firma, Kostnad från firma till
  leverantör och UE. De två riktningarna adderas eller jämförs aldrig på samma rad, och ordet "Spenderat" används inte:
  raden säger riktningen (firman: Kundpris · Kostnad · varav betalt; kunden: Avtalat · Fakturerat · Betalat). Samma krona
  har en källa: en betald order gör sina rader betalda. Underlag: `docs/beslut-fable-2026-11-04.md` § 1.
- **"Resten räknas fram" hålls genom att räknandet syns, aldrig genom påhittade siffror (omdömesmodellen 2026-11-04).**
  Det första rummet på eget blad öppnar Mängder av sig självt och teckenförklaringen summerar planen. Inga priser och inga
  timmar för hemägaren (27 okt § 7 står); firman får kronor ur sitt eget pris. Underlag: samma dokument § 2.
- **En vägg längs flera rum (omdömesmodellen 2026-11-04).** Längden är hela insidan utan rumsnamn; varje rums avsnitt
  säger sin del ("2 000 mm i det här rummet"). Rummet vid en sida väljs ur hela sidan, aldrig ur stickprov. Underlag:
  samma dokument § 3.
- **Ritningen visar samtalet om arbetet, den äger inget eget (omdömesmodellen 2026-11-06).** En tråd per arbete, läst från
  arbetskortet, Från fältet och ritningen; inga trådar på objekt eller rum (0 använda). Planen markerar det som väntar på dig
  (rapport, fråga, klart utan svar) i instruktionernas ritspråk och släpper det när saken är avgjord, aldrig "nytt" (ingen
  lässtatus). Att svara är att granska, så telefonen får samma kort. Underlag: `docs/beslut-fable-2026-11-06.md`.
- **Arbetets tråd har en adress och tre läsare (omdömesmodellen 2026-11-06).** Adressen är `comments.task_id`; firman läser
  allt, kunden det som inte är dolt för kund, hantverkaren allt om jobbet utom firmans interna. "Intern" betyder bara firman,
  varken kunden eller hantverkaren; till hantverkaren ensam = svara på hans rad. Underlag: `docs/beslut-fable-2026-11-06-trad.md`.
- **Hantverkaren hör där han talar (omdömesmodellen 2026-11-08).** Allt som sägs om hans jobb står på ett ställe, under hans
  skrivruta, oavsett vy; rums- och listvyn är instruktioner och visar inget samtal. Hans "nytt" är "sedan du var här sist"
  (länken är en person, servern vet besöket), aldrig lässtatus. Byggarens kort säger vem som läser innan man skriver, och låset
  heter vad det gör: Bara firman. Underlag: `docs/beslut-fable-2026-11-08-hantverkaren-hor.md`.
- **Ett kort följer Modulreglerna som en sida (omdömesmodellen 2026-11-08).** Arbetskortet har tre band i fast ordning: det
  som väntar på dig (försvinner när tomt), arbetet, samtalet (alltid, sist, skrivrutan som kortets slut). Vem som är på jobbet
  står under titeln; en länk är inte ett konto. En mekanism per betydelse: "Bara firman" i tråden, inget eget fält för interna
  anteckningar. Underlag: `docs/beslut-fable-2026-11-08-arbetskortet.md`.
- **Nya flöden är en iPhone-installation (Carl 2026-11-26).** Varje nytt importsteg, frågeformulär eller flöde körs
  genom ui-proffs och copywriter innan det ritas: en sak i fokus per steg, svaret är ett tryck (förvalt Ta med, bredvid
  Hoppa över och Ändra), bilden förklarar och texten frågar i en mening, inga långa hjälptexter. Det säkra bekräftas i
  klump, det osäkra frågas ett i taget. Regler och exempel: `~/.claude/skills/ui-proffs/logg.md` 2026-11-26.
- **Fotona säger vad, ritningen säger var (omdömesmodellen 2026-11-27, väntar på Carls ja).** Ett foto ger ytor, material
  och vilka saker som finns, aldrig läge eller riktning: lösa möbler blir rummets lista att ställa ut, de ritas inte ut på
  en gissad plats. En kontroll av en tolkning är värd något först när den kommer ur en annan källa än läsningen (bläcket,
  bokstäverna i rutorna, en siffra i annonsen), aldrig samma modell en gång till på samma bild. Underlag:
  `docs/beslut-fable-2026-11-27-foton-import.md`.
- **Det fotona såg hamnar någonstans (omdömesmodellen 2026-12-14 kl 22, Carls ja samma kväll: "optimera för ett universellt verktyg, inte för Gotlandsgatan").** Allt fotoläsningen
  säger om ett rum slutar på ett av tre ställen. (1) I ritningen, när platsen följer av något ritningen redan har:
  fläkten över hällen, ugnen under den, överskåpen över underskåpens rad. Elementet under fönstret prövades och
  föll i hem A (hallens element, inget fönster): det stannar i rummets lista. De går in i
  klump med Ta med förvalt och ett Ångra. (2) Som en fråga, när fotot säger emot sorten på något ritat (dörr eller
  öppning, kantigt eller runt), en per sak med fotot bredvid. (3) I rummets lista, när platsen inte går att veta
  (lösa möbler, fasta saker utan något att hänga upp dem på). Aldrig bara i en fri text som ingen kod läser.
  Skärper "Fotona säger vad, ritningen säger var": en plats som ritningen själv pekar ut är ingen gissning.
  Ursprung: Carls genomgång av Gotlandsgatan 14 dec, nio anmärkningar varav verktyget visste sju och ingen kom in
  (överskåp, ugn, fläkt och element låg i en lista; "utan dörrblad" och "rum med skrivbord" stod i fri text).
  Underlag och besluten A–E: `docs/beslut-fable-2026-12-14-vyerna-visar-bostaden.md` § 10.
- **Läst en gång, måtten får ändras (omdömesmodellen 2026-12-11, väntar på Carls ja).** En bild tolkas en gång. Det som
  ges efteråt (boarean, en skala, ett foto, annonsens text) ändrar måtten eller ställer en fråga; det tolkar aldrig om
  det som redan lästs, och det skriver aldrig över något användaren bekräftat eller ändrat. Skälet: Gotlandsgatan 11 dec,
  samma bild gav 3 eller 1 garderober och fönster eller dörr i köket av att skalan ändrades 2 %, för att varje regel i
  mm flyttar sig med skalan. Byggt för sakerna (`atArea`, `readAs`, `tests/unit/fixtureReadAs.test.ts`). Varje annons
  vi bemästrat är ett facit som bara får bli bättre. Underlag: `docs/beslut-fable-2026-12-11-maklarlanken.md` § 1.
- **Annonsen säger vad, du säger ja (omdömesmodellen 2026-12-11, väntar på Carls ja).** Det annonsens text ger (boarea,
  antal rum, takhöjd, material i löptexten) är antaganden: de står i en lista sist i importen, "Ur annonsen", en rad
  per antagande med var det står, det säkra i klump och det osäkra en fråga i taget. Texten säger som fotona vad,
  aldrig var. Ett foto får ifrågasätta sorten på något som redan finns på planen ("fönster, inte dörr?"), aldrig
  flytta det eller lägga dit något nytt. Underlag: samma dokument § 2–3.
- **En meny per sak, två vägar in (omdömesmodellen 2026-11-27, väntar på Carls ja).** Raden vid ett klick visar sakens
  vanligaste val; ⋯ och högerklick öppnar samma meny. Menyn handlar bara om det man klickade på: det som gäller planen,
  en vägg eller verktygen står där det hör hemma. Fler än åtta rader grupperas. Underlag: BACKLOG `room-menus-review-2026-11-27`.
- **En rumssida är en vägg (omdömesmodellen 2026-11-27, väntar på Carls ja).** Det importen säkert läst fel rättar den
  själv (lika väggar i linje delade vid ett T blir en); det ritningen är otydlig om blir en fråga i "Se över ritningen",
  en per sak, aldrig i Rätta alla (olika tjocklek i linje, ett glapp importen stängt med en osynlig gräns). Väggvyn visar
  rummets hela sida, med en tunn lodrät linje bara där något skiljer. Underlag: `docs/beslut-fable-2026-11-27-vaggar-i-linje.md`.
- **Verktygsraden skapar, saken ändras där den står (omdömesmodellen 2026-11-27, väntar på Carls ja).** Raden till vänster
  har bara det som ritar något nytt. Det man gör med en sak som finns (dela väggen, ändra storlek, lägga till det som hör
  till) bor vid saken: raden vid klicket, ⋯ och högerklick, handtagen; samma meny i planen och i väggvyn. Appen delar
  aldrig en vägg själv, men användaren får ("Dela väggen här"), och en delad vägg föreslås inte ihopslagen. Sidans
  handtag ändrar ett mått, hörnets håller formen. Underlag: `docs/beslut-fable-2026-11-27-verktyg-och-objektmeny.md`.
- **Vyn är en vinkel, inte ett verktyg (omdömesmodellen 2026-11-30, väntar på Carls ja).** Det man gör med en sak som
  finns (markera, flytta, storlek, färg, material, det som hör till, ta bort) går i plan, väggvy och 3D med samma meny,
  samma ord och samma ordning; Utseende står först. Verktygsraden är densamma i alla vyer: ett verktyg som bara går
  uppifrån (vägg, rum) göms aldrig utan byter själv till Ritning, där man tittade, med en rad som säger det och
  vägen tillbaka. Dubbelklick betyder
  Detaljer i alla vyer. Underlag: `docs/beslut-fable-2026-11-30-paritet-och-verifiering.md` § 4–5.
- **Vyerna visar samma bostad (omdömesmodellen 2026-12-14, Carls ja samma kväll).** Importen och fotona ger en tolkad
  bostad. Planen ser den uppifrån, väggvyn från en rumssida, 3D utifrån och Gå runt inifrån. Det en vy vet om en yta
  eller en sak (kulör, material, mönster, foder, list, form, om lagret är tänt) hämtar den ur samma beskrivning som de
  andra. En vy får visa mindre detalj, aldrig en annan sanning, och ingen vy har egna förval för utseende (väggvyns
  kulör i 55 % täckning och 3D:s varma miljöbild var sådana). I 3D är fyllnadsljuset neutralt och bara solen har färg:
  en målad vägg i dagsljus visas i sin kulör. 3D ska kännas igen, inte se fotograferad ut: ytmaterial ritas med samma
  funktion som planen, de fotograferas inte. Väggvyn visar rummets hela sida per håll; väggsnutten är ett filter.
  Gå runt är den fjärde vinkeln och står i vyväljaren. Underlag: `docs/beslut-fable-2026-12-14-vyerna-visar-bostaden.md`.
- **Provat betyder att någon annan hittade det (omdömesmodellen 2026-11-30, väntar på Carls ja).** Det folk väntar sig
  står i `docs/forvantningslistan.md`: en förväntan är det två av tre referensprogram gör lika, och varje ruta är grön,
  röd eller ett undantag med sin regel. Ett fynd är delat när två olika slags provare träffar det (e2e, blind
  granskare, riktig mus, människa); samma modell flera gånger är en källa. "Bättre än" sägs bara om en uppgift som
  gjorts i det andra programmet. Underlag: samma dokument § 1–3.
- **Sorten bor i biblioteket, formen på saken (omdömesmodellen 2026-11-30, väntar på Carls ja).** Biblioteket har ett
  kort per sort; form (Kantig · Rund) är en rad under Typ, och handtagen gör kvadrat och oval. Sökningen hittar former
  ("runt bord"). Realism byggs genom grammatiken (delar, kanter, material, ljus), aldrig med färdiga modeller som inte
  går att dra om. Underlag: BACKLOG `library-shape-variants-2026-11-30`.
- **Lyft är en flytt, inte ett mått (omdömesmodellen 2026-11-30, väntar på Carls ja).** I 3D lyfts en sak med en egen
  pil ovanför den, aldrig med ett måtthandtag; den landar kant i kant på det som står under. Skivor byggs ihop: en
  skiva knuffas inte ut ur en annan skiva. Platsbygge är inget eget flöde: skivor + lyft + "Gör till en möbel". Läget
  (ligger, på väggen) följer av var saken står; bara "Ställ på kant" är ett val, i raden vid klicket. Underlag: BACKLOG
  `build-in-3d-lift-and-boards-2026-11-30`.
- **Handen säger vad man menar, programmet gör det exakt (omdömesmodellen 2026-12-01, väntar på Carls ja).** Ingen ska
  behöva träffa en millimeter med musen i 3D. Exakthet kommer ur relationen (det står mot något), sedan siffran, sist
  handen. Snäppen visar sitt mål innan man släpper och väljer efter dragriktningen; det som går att räkna dras inte
  ("Hyllplan mellan"); "Rätta till" stänger små glapp inom en tolerans, direkt och med ett Ångra, och säger vad den
  gjorde. Det som ligger utanför toleransen är en avsikt och rörs aldrig. Underlag: BACKLOG
  `build-in-3d-feel-quantize-2026-12-01`.
- **Möbelvyn är valfri, lösa skivor är fullvärdiga (omdömesmodellen 2026-12-02, Carl: kör).** "Visa bara möbeln" är ett
  filter på 3D som finns, aldrig en egen vy eller ett steg: det dolda är borta även för snäpp och krock, platsen i planen
  ändras aldrig. Allt som går i möbelvyn går också med lösa skivor i öppna rummet, och inget föreslår gruppering av sig
  självt. Vägar in: "Egen möbel" i biblioteket, "Bygg vidare på bara de här" på markerade skivor. Underlag: BACKLOG
  `custom-object-manual-2026-12-01`.
- **Ett handtag per handling, och väggens siluett formas i väggvyn (omdömesmodellen 2026-12-02, Carl: kör).**
  Flera markerade saker har en lyftpil över hela markeringen, aldrig en per del; delens egen pil kommer med andra klicket.
  Möbelvyn visar bara möbeln: väggen den sitter på är en hårfin linje på golvet, och vyn har inga egna knappar (Esc är
  knappen). En vägg med lutande eller rundad överkant är fortfarande en vägg: överkanten dras i väggvyn med samma grepp
  som hörnen i planen. Underlag: BACKLOG `custom-object-manual-2026-12-01`, Dom 2 dec kväll.
- **Hover visar, klick väljer, raden är menyn (omdömesmodellen 2026-12-03, Carl: kör).** Samma grammatik i
  alla vyer: hover tänder delen under musen med sin siffra och ändrar aldrig något; klick markerar saken, ett klick till
  går in till delen (överkant, hörn); raden vid klicket handlar om det man klickade på. Inga menyer som fälls ut av hover.
  En väggs höjd och övre hörn dras i väggvyn och i 3D med samma grepp (rättar 2 dec: inte bara väggvyn). Väggverktyget
  ritar också i 3D, på golvet, med riktningen låst mot husets väggar och längden i steg eller som siffra; Rum byter
  fortfarande till Ritning. Underlag: BACKLOG `wall-top-profile-2026-12-02`, Dom 3 dec.
- **Rutan markerar saker, aldrig väggen bakom (omdömesmodellen 2026-12-11, Carl: kör).** I 3D ritar Shift + dra en
  ruta på skärmen, var dragningen än börjar; Shift betyder redan "mer i markeringen" (Shift + klick här, Shift + ruta i
  Ritning). Kameran skjuts med Cmd + dra, höger musknapp och två fingrar; den förlorade Shift + dra. Rutan tar bara
  saker, aldrig vägg, golv, rum, dörr eller fönster: i 3D står väggen bakom allt man ringar in, så handen kan inte
  välja bort den. Åt höger tar den det som ligger helt i rutan, åt vänster det den rör (streckad ram), mätt på sakens
  låda som den syns. Bara det man ser: en sak vars mitt står bakom en vägg från ögat tas inte, annars följer
  grannrummets möbler med. En möbel kommer hel; i "Visa bara möbeln" tas delarna. Det rutan tar markeras medan man
  drar, Esc lämnar tillbaka markeringen som den var. Ritningens ruta ändras inte. Håll inne och dra avslogs (en
  tidsgräns syns inte). Samma dag: Mät (T) i 3D, med fästpunkter i lådornas hörn och kantmitt och väggytornas ändar
  och mitt vid golv och tak, bara punkter man ser; Cmd fritt, Shift rakt åt ett håll. Underlag: BACKLOG
  `box-select-in-3d-2026-12-11`.
- **En öppning är en öppning hela vägen upp (omdömesmodellen 2026-12-03, väntar på Carls ja).** Ett grepp byter aldrig
  sort på saken i sitt ändläge: en öppning dragen upp till taket är fortfarande en öppning, och dras den ner kommer
  överstycket tillbaka. "Till taket" sparas som en relation, inte en siffra, och följer väggens höjd och överkant. Två
  väggar med glapp är det när bitarna skiljer sig eller någon ritat det så. Ett fönster med rum på båda sidor heter
  Innerfönster av sig självt; inget eget objekt. Underlag: BACKLOG `opening-size-in-3d-2026-12-03`.
- **3D gör allt som handlar om en sak man ser; en linje på golvet ritas uppifrån (omdömesmodellen 2026-12-03 kväll, väntar
  på Carls ja).** Dörr, fönster och öppning sätts in i 3D, väggar ritas i följd, Delete och Esc gör som i planen. En vägg
  flyttas med ett pilpar vid foten, aldrig med ett drag i väggens yta. Rummets hörn, Dela rum, zoner, rundat planhörn,
  text och import går bara uppifrån, och verktyget byter själv dit. Menyns rader beskrivs en gång och ritas i alla vyer.
  Underlag: `docs/beslut-fable-2026-12-03-plan-3d-matt-och-genvagar.md` § 1.
- **Ett mått som syns går att dra och skriva (omdömesmodellen 2026-12-03 kväll, väntar på Carls ja).** Är måttet
  framräknat (bänkskivans bredd ur skåpen) ändrar draget det som avgör det, och raden säger vad som hände. Varje sorts
  sak beskriver sina mått på ett ställe (`measuresOf`), och ett test kräver skrivkommando och grepp för vart och ett. En
  tangent som inte gör något är ett fel: ⌘C på en bänkskiva ger en lös skiva och säger det. Underlag: samma dokument § 2.
- **Köket: i nivå i funktion, aldrig i sortiment (omdömesmodellen 2026-12-03 natt, väntar på Carls ja).** Rummet kommer
  först och köket ställs in i det; orden är branschens (passbit, täcksida, sockel), måtten fria, inget kräver ett fabrikat.
  Det som går att räkna fylls i av sig självt (passbit, täcksida, sockel, bänkskiva). En kontroll är ren geometri eller en
  rekommendation med källa, aldrig tycke, och den bor i "Se över ritningen". Köket slutar i dokument för dem som bygger
  (installationsblad, kökets lista), inte i en beställning. Underlag: `docs/kok-paritet-2026-12-03/dom.md`.
- **3D visar rummet som det står, och en rad i taget (omdömesmodellen 2026-12-06, väntar på Carls ja).** En dörr i 3D
  har ett stängt blad; slagbågen ritas på golvet när dörren är markerad. En öppning ritas aldrig över väggens överkant
  men behåller sin sort och sitt mått när väggen sänks: draget säger det och "Se över ritningen" får raden. Klick på en
  vägg visar väggens rad, rummets rad visas när rummet är markerat; hela rummet målas med frågan efter första väggen.
  Menyn vid en sak ryms på skärmen: kulören är en rad, två fasta fällor (Bygg och ordna, Mer), Radera fast längst ner.
  Underlag: BACKLOG `blind-3d-hall-findings-2026-12-04`, `menu-fits-screen-and-rail-icons-2026-12-06`.
- **Rumstypen fyller i hyllan, kontrollerna och listan (omdömesmodellen 2026-12-06, väntar på Carls ja).** Ingen
  planerare per rum: rumstypen styr vad som står överst i biblioteket, vilka kontroller "Se över ritningen" kör och vad
  Mängder räknar. En rumstyp finns bara om den ändrar något där, och den är ett förval, aldrig ett lås. Saker beskrivs
  med mått, sort och material, aldrig ett märke. Svenska regler tas som mängder och rekommendationer med källa och år
  (högst tio), aldrig som "godkänd". Proffsverktygen är referens för bladet, inte för modellen. Underlag:
  `docs/paritet-rumstyper-2026-12-06/dom.md`.
- **Vyn säger var handen är, en regel säger var saken hamnar (omdömesmodellen 2026-12-07, Carl: kör).** Dra,
  ställa ut och ändra storlek går genom en och samma placeringsregel i plan, väggvy och 3D, i fast ordning: väggen,
  grannen, aldrig in i något, vila på det som står under, och raden säger vad saken stannade mot. En vy anropar aldrig
  snäpp- eller krockreglerna själv. En rad underskåp har en bänkskiva, och en lös skiva som vilar på raden får valet
  "Gör till radens bänkskiva" i raden vid klicket. Underlag: `docs/beslut-fable-2026-12-07-en-placeringsregel.md`.
- **En flytt flyttar: den vrider inte, delar inte och byter inte rum av sig själv (omdömesmodellen 2026-12-08, Carl: kör).**
  Placeringsregeln får veta tre saker utöver handens punkt: enheten (saken, möbeln eller markeringen flyttas
  stelt som en), läget (vridningen behålls; bara det som sitter med ryggen mot en vägg vänder sig mot nästa vägg) och
  ursprunget (saken står kvar på sin sida av väggen; genom en vägg bara med Cmd). Sorten bor i datan: regelns fil frågar aldrig vilken sort saken är.
  Ett flyttfel lagas som en lag i `tests/unit/placementLaws.test.ts` som prövar alla sorter, aldrig som ett `if` för en
  sort. Underlag: `docs/beslut-fable-2026-12-08-placeringens-tre-fragor.md`.
  **Rättelse 11 dec (omdömesmodellen, Carl: kör):** "genom en vägg bara med Cmd" blev för hårt, eftersom ett skåp som
  hamnat i vardagsrummet inte gick att dra tillbaka till sovrummet, och inget sa att Cmd fanns. Det som skiljer "mot
  väggen" från "till nästa rum" är vad handen pekar på, inte hur länge den håller: handen på golvet i ett annat rum tar
  saken dit om den får plats klar från väggen (raden säger "Flyttas till Sovrum 3"); handen på eller i väggen stannar
  den mot väggen, och raden säger "Stannar mot väggen · peka på golvet i nästa rum för att flytta dit". I 3D är en hand
  på väggens yta på väggen, aldrig på golvet bakom (`3d/utils/handOnFloor.ts`). Ut ur bostaden går fortfarande bara med
  Cmd. Klipp ut är en flytt: Klistra in lägger saken där pekaren står; en kopia hamnar bredvid originalet som förut,
  utom när pekaren står i ett annat rum. Att hålla kvar handen länge avslogs: lika svårt att hitta som Cmd, och varje
  tvekan vid en vägg skulle byta rum. Lagar i `tests/unit/crossRoomLaws.test.ts`, e2e `planner-move-to-another-room`.
  **Tillägg 16 dec (Carl: "dra ett matbord och placera det mellan denna öppning"):** en öppning utan dörr är luft upp till sin
  höjd. Det som får plats flyttas genom den och får stå i den; öppningens sidor, väggen över den och en dörr stoppar som förr.
  Lagar i `tests/unit/wallPassages.test.ts`.
  **Tillägg 17 dec (Carl: hyllan med böckerna till en 45-gradersvägg "vridas enligt den nya önskade väggens riktning"):**
  "det som sitter med ryggen mot en vägg" läses där flytten började, inte där saken är just nu. En hylla som släpper sin
  vägg mitt i rummet vänder sig ändå mot nästa vägg den förs till, ensam, som Alt-kopia och flera hyllor med sina böcker
  (planen räknar en sådan enhet från där den hängde, som vridgreppet gör). Lagar L10 och L11 i `placementLaws.test.ts`.
- **Börja i det folk gör av sig själva (Carl 2026-12-15).** "Tror användare i första försöker aktivt manuellt markera
  alla skåp istället för att leta efter magisk 'markera alla skåp' knapp." Innan något nytt ritas: skriv vad en person provar
  först, och låt just det fungera. En genväg får finnas bredvid, aldrig i stället. Underlag: `docs/beslut-fable-2026-12-15-det-folk-gor-av-sig-sjalva.md`.
- **I Gå går man dit man trycker (omdömesmodellen 2026-12-15, väntar på Carls ja).** Ett tryck på golv man ser går dit, dra
  tittar, på alla enheter. Undantag från "klick väljer", bara för golvet och bara i Gå. Hjälpen är en rad som försvinner efter
  första steget. Underlag: samma dokument § 2.
- **Bostaden har inga egna inställningar (omdömesmodellen 2026-12-08, Carl: kör).** Det som gäller hela
  bostaden är det rummen har gemensamt: ett val i ett rum följs av frågan "Samma i 5 andra rum? Ja · Välj…", som
  skriver rummens egna värden i ett steg. Rumstypen avgör vilka rum som står utanför frågan (våtrum för golvlist),
  och ett rum utan val får bostadens vanligaste som förslag, aldrig av sig självt. Golvlist, foder och taklinje hör
  till rummet och öppningen och räknas i Mängder; de är inte objekt. En sort får ett kort i biblioteket när den ändrar
  greppen eller kaplistans rad, annars är det raden Form på saken (pelare och stav: Rund · Halvrund · Kvartsrund ·
  Kantig), och sökordet pekar på formen. Underlag: `docs/beslut-fable-2026-12-08-hela-bostaden.md`.
- **Väggen är en, ytan är rummets (omdömesmodellen 2026-12-09, väntar på Carls ja).** En vägg längs flera rum delas
  aldrig för kulörens skull. Markeringen skiljer på de två: konturen runt hela väggen är det som flyttas, tonen ligger
  bara på den del av den klickade sidan som hör till rummet där klicket landade, och raden säger delen ("mot Sovrum 1 ·
  2 689 mm") och bär kulören. En ton betyder aldrig både "flyttas" och "målas". Underlag:
  `docs/beslut-fable-2026-12-09-vagg-langs-flera-rum.md`.
- **Ordlistan: ett verb per handling, på alla språk (omdömesmodellen 2026-12-10, Carl: kör).** Svenskan är
  hantverkarens ord, inte översatt programengelska; engelskan följer det proffsverktyg säger. Lägg till · Add (ny rad
  eller sak i en lista). Lägg in · Add (en fil, ett foto, en ritning). Sätt in · Insert (byggs in i en vägg: dörr,
  fönster). Ta bort · Remove (ur ritningen eller listan, Ångra tar tillbaka). Radera · Delete (borta för gott, ingen
  Ångra). Ändra · Edit (inte Redigera). Markera · Select (peka ut saker). Välj · Choose (ett alternativ bland flera).
  Byt mot… · Replace with…. Detaljer · Details (sakens panel, inte Egenskaper). Gränsen mellan Ta bort och Radera går
  vid Ångra: planerarens meny säger Ta bort. Skäl: räkningen 10 dec fann "Ta bort" 91 gånger mot "Radera" 6, engelskan
  "Delete" för båda och "Put" för Sätt in. Hålls av `tests/unit/vocabulary.test.ts`, med ett tak per avvikelse som bara
  får sänkas; en ny text som bryter mot listan gör testet rött.
- **Fakta i raden, verb i menyn (omdömesmodellen 2026-12-10, Carl: kör).** Det en sak ÄR (mått, kulör, skick, sort,
  belopp, datum) visas där saken står och ändras med ett klick på värdet; den nya läser det som en etikett, proffset
  skriver i det. Det man GÖR med saken står i sakens enda meny (⋯ och högerklick, samma i alla vyer). Gäller lika för
  en tabellrad: cellerna är fakta, radens ⋯ är verben. Raden har bara två verb, Ta bort och ⋯, plus sortens eget
  vanligaste (Rotera på möbler, Vänd på dörrar). Menyn har högst åtta rader på en nivå; resten ligger under en
  förälder med ›, som öppnas med klick, aldrig med hover. Tangenten står till höger på raden. "Senast" får stå överst:
  högst två rader ur undermenyerna, per sort, tom från början, aldrig Ta bort, och den ändras bara när något väljs ur
  en undermeny. Raden, menyn, detaljpanelen och tabellens kolumner läser samma beskrivning av saken, så de inte kan
  glida isär. Ingen meny som ordnar om sig själv och inget proffsläge. Förslaget:
  https://claude.ai/artifact/NAmwRYwZACnW1YzgHhbe37#artboard-KlickRad2 (steg 3 i en-sanning-per-sak).
- **Immediate feedback** for all actions (toast or visual)
- **Loading states** for async operations
- **Undo/Redo** for destructive actions
- **Swedish UI** with English code/comments

