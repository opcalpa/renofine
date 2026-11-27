# Verktygsraden, saxen, hörnhandtaget och "det som hör till" (omdömesmodellen 27 nov, förslag)

- **Action:** fyra frågor från Carl 27 nov kväll döms i ett svep: proportionell storlek, dela en vägg, genomgång av
  verktygsraden, och snabbval för relaterade objekt.
- **Goal:** Carl hittar hur man delar en vägg och krymper en fåtölj utan att fråga, och en kommod får handfat,
  blandare och spegel med tre tryck i stället för tre sökningar i Objekt.
- **Evidence:** sett i koden och i Carls skärmbilder samma kväll (nedan). Att förslagen går fortare är min bedömning.
- **Measure:** en blind granskare får "dela väggen där tvärväggen möter" och "gör fåtöljen mindre" och hittar båda
  utan hjälp. Carl bygger badrummets kommod med tillbehör på under en minut.
- **Plan B:** hittar granskaren inte saxen i högerklicket flyttas den till raden vid väggen. Används "Hör till" inte
  tas gruppen bort; tabellen växer aldrig utan att någon bett om en rad.

## § 1 Verktygsraden: ingen helgenomgång
Raden har nio verktyg (Välj, Vägg, Rum, Öppning, Objekt, Mät, Text, Former, Lägg in) plus Ångra och Gör om. Det är
lagom, och inget av det Carl letade efter i kväll hör hemma där. **Regeln som förklarar varför:** verktygsraden skapar
nya saker, och det man gör med en sak som redan finns bor vid saken (raden vid klicket, ⋯ och högerklick, handtagen).
En sax eller ett skalverktyg i raden vore ett läge att gå in i och ur för något som är ett tryck. Båda Carls missar
är alltså luckor vid saken, inte i raden. En genomgång görs först om raden får ett tionde verktyg.

## § 2 Dela väggen: byggs, i väggens meny (ändrar beslutet från i eftermiddags)
I eftermiddags dömde jag att ett fritt "dela här" inte byggs: en vägg är två först när något skiljer dem. Carl har nu
frågat efter det två gånger samma dag, och den väg som finns ("Bara mot Rum 4" inne i fasvalen) hittade han inte.
Min regel skyddade appens ordning, inte användarens vilja. Ny regel: **appen delar aldrig en vägg själv, men du får.**
- Högerklick på en vägg: "Dela väggen här". Klicket är stället, så ingen sax att hämta och inget läge.
- Snittet fäster vid en tvärvägg nära klicket (inom 150 mm), annars på jämna 50 mm. Aldrig genom en dörr eller ett
  fönster: där säger raden "Flytta öppningen först".
- En delad vägg är din vilja: "Väggar ritade i bitar" föreslår inte att slå ihop den igen, och bitarna slås inte
  ihop av sig själva. "Slå ihop väggarna" gör dem till en när du vill, Ångra tar tillbaka delningen.
- Efter delningen är biten du klickade på markerad, för att nästa steg nästan alltid är att ändra eller ta bort den.

## § 3 Proportionell storlek: hörnhandtag på fristående objekt
I dag finns bara handtag mitt på sidorna. Shift håller mitten still, Cmd ger fria millimeter; inget håller formen.
- Fristående objekt (fåtölj, bord, säng, matta) får fyra små hörnhandtag. Att dra i ett hörn ändrar bredd och djup
  lika mycket i procent. Sidan gör en sak, hörnet gör den andra: ingen tangent att kunna.
- Shift betyder samma sak som på sidorna: mitten står still. Cmd: fria millimeter i stället för 50-steg.
- Objekt som står mot en vägg (skåp, vitvaror) får inga hörn: djupet är en standard och bredden är modulen.
- Höjden följer inte med. Den ändras i Detaljer.
- Hörnen ritas mindre än sidornas handtag och bara när objektet är stort nog på skärmen, annars blir en pall bara handtag.

## § 4 "Hör till": det som brukar sitta på eller vid saken
Ja, och det här är pelare-smart på riktigt: till skillnad från fotona vet ritningen var saken ska sitta.
- Objektets meny (⋯ och högerklick) får gruppen **Hör till**, högst fyra rader. Ett tryck ställer saken på rätt plats:
  handfatet mitt på kommoden, blandaren bakom det, spegeln på väggen ovanför i samma bredd.
- Raderna kommer ur en liten handskriven tabell, aldrig ur en gissning. Start, sex värdar:
  kommod eller bänk i badrum → Nedsänkt tvättställ, Blandare, Spegel, Spegellampa · toalett → Spolplatta ·
  dusch → Duschset, Golvbrunn · bänkskåp i kök → Diskho, Häll · säng → Sängbord · skrivbord → Stol.
- Det som redan sitter där föreslås inte. Har kommoden handfat står bara blandare och spegel kvar.
- Det som ställs dit är vanliga objekt ur biblioteket: de går att flytta, byta och ta bort för sig (importregeln 14 okt).
- En egen låda ("Skiva", som Carls kommod på 1 340 mm) får raderna efter rummet den står i: badrum ger badrummets.
- Inte i raden vid klicket. Blir det den mest använda gruppen flyttas första förslaget dit.

## § 5 Fynd: väggvyns högerklick visar bara "Avbryt"
Carls tredje bild. I väggvyn ger högerklick på ett objekt en meny med en enda rad, Avbryt (RoomElevationView.tsx,
"Right-click context menu"). Det bryter "en meny per sak, två vägar in": samma sak ska ha samma meny i planen och i
väggvyn. Väggvyn får objektets meny, med Hör till. Tills dess tas den tomma menyn bort: en meny med bara Avbryt lovar
något som inte finns.

## Ordning
1. § 5 ta bort den tomma menyn (litet, direkt).
2. § 2 Dela väggen här (logiken finns i wallSplit.ts; nytt är menyraden, fästet och undantaget i "Se över ritningen").
3. § 3 och § 4 ritas på canvasen först (handtagens utseende, gruppen i menyn), byggs på Carls ja.
