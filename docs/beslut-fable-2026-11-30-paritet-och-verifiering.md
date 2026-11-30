# Samma verktyg i tre vyer, och hur vi vet att verktyget är bra (omdömesmodellen 30 nov, förslag)

- **Action:** två frågor från Carl 30 nov döms ihop: hur vi verifierar att planeraren är skön, självklar och har det
  folk väntar sig av de stora programmen, och om plan, väggvy och 3D ska kunna samma saker.
- **Goal:** Carl kan säga "det här är provat" om en sak och mena att någon annan än byggaren hittade den, och han
  kan byta färg på tolv skåp eller en vägg där han står och tittar, utan att gå tillbaka till planen.
- **Evidence:** sett i koden 30 nov (tabellen i kortet `view-parity-plan-wall-3d-2026-11-30`) och i bildimporten
  15 okt, som klarade eval, e2e och skärmbild men föll på Carls första klick. Resten är min bedömning.
- **Measure:** inom en vecka finns en lista med minst 40 rader där varje rad är grön, röd eller ett medvetet
  undantag, och en blind granskare byter kulör på en vägg i 3D utan hjälp.
- **Plan B:** ger listan inga fynd som Carl håller med om efter två ronder läggs den ner och vi går tillbaka till
  blind granskning per funktion. Används inte menyerna i 3D (PostHog, en månad) byggs inte dörrar och fönster.

## § 1 Tre frågor, tre källor
"Är verktyget bra" är tre frågor, och ingen av dem kan besvaras av den som byggde (regeln från 27 nov: en kontroll
är värd något först när den kommer ur en annan källa).

| Fråga | Källa som inte är vi | Vad som räknas |
|---|---|---|
| Har det det man väntar sig? | De etablerade programmens egna hjälpsidor | Samma handling ger samma utfall, rad för rad |
| Hittar man utan att bli visad? | En granskare som bara fått önskan | Första klicket rätt, antal klick, var hen tvekade |
| Är det skönt? | En hand på en riktig mus, och en människa | Hopp, lagg, turer till panelen; Carls och andras ord |

"Bättre än de stora" är en fjärde fråga och den svåraste: den sägs bara om en uppgift som faktiskt gjorts i det
andra programmet, med klick och tid för båda. Annars säger vi "lika" eller ingenting (minnet: inga påhittade
konkurrensjämförelser).

## § 2 Förväntningslistan: en tabell, och den är också paritetslistan
En fil, `docs/forvantningslistan.md`. En rad per handling ("markera flera", "kopiera bredvid", "skriv en längd",
"byt färg", "ångra"). Kolumner: vad tre referensprogram gör, och vad Renofine gör i Plan, Väggvy och 3D.
- **Carl 30 nov: Revit läggs till som fjärde referens** (proffsens program). En förväntan är då det flertalet av
  dem som har handlingen gör lika.
- **En förväntan är det två av tre referenser gör lika.** Det ett enda program gör är dess egenhet, inte ett krav.
- **Referenserna (min bedömning, Carl kan byta):** Floorplanner (närmaste konkurrenten i form), SketchUp (det
  3D-program byggfolk har rört) och Figma/Canva (hur alla under femtio väntar sig att markera, dra och kopiera).
  AutoCAD och Revit är inte med: våra användare är inte CAD-ritare, och det de väntar sig därifrån (skriv en längd,
  snäpp, räta vinklar) kommer in via SketchUp.
- **Varje ruta är grön, röd eller undantag.** Ett undantag har sin regel bredvid sig ("väggar ritas i plan, § 4").
  En röd ruta blir ett kort med `pelare-basal`. En ruta utan källänk till referensens hjälpsida är inte ifylld.
- **Gröna rutor blir e2e, en i taget,** så en förväntan som en gång höll inte tyst slutar hålla.
- Start: 40 rader, inte 400. Raderna väljs ur det Carl redan snubblat på (27 nov: saxen, hörnhandtaget, menyn med
  bara Avbryt; 30 nov: färg i 3D) och ur referensernas kortkommandolistor.

Därför är Carls två frågor en: pariteten mellan vyerna är de tre sista kolumnerna i samma tabell.

## § 3 Provbanan: samma tolv uppgifter för alla som provar
En lapp med tolv vardagsuppgifter som börjar i en importerad ritning (regeln 27 okt), utan knappnamn: "gör köket en
meter bredare", "byt färg på överskåpen", "ta bort väggen mot hallen". Samma lapp ges till fyra slags provare:

1. **e2e** svarar: går det alls?
2. **Blind granskare** (arbetshästen, bara önskan): hittar en förstagångsanvändare vägen?
3. **Riktig mus** (ux-ronden eller Cowork): hoppar, laggar eller skymmer något?
4. **Människa** (Carl, sedan två till ur kretsen, tjugo minuter var): vad säger de högt?

**Ett fynd är delat när två olika slags provare träffar det.** Tre körningar av samma modell är en källa, inte
tre. Carls egen reaktion räcker ensam för ett kort, men märks "Carls". Det agenterna inte kan döma är känslan: de
räknar klick och ser hopp, men "skönt" avgörs av en hand. Det ska sägas rakt i varje rapport.

Carl dömer med bilden framför sig (ux-rondens rapport: håller med eller inte), han behöver inte prova allt själv.
När: hela banan körs inför en större push (som nu, 73 commits) och annars var fjortonde dag. Blind granskning per
funktion står kvar som i dag. Lappen bor i `.claude/ux-rond.md`, ingen ny mekanism.

## § 4 Vyn är en vinkel, inte ett verktyg
Regeln från 27 nov ("verktygsraden skapar, saken ändras där den står, samma meny i planen och i väggvyn") gäller
också 3D. Full paritet är inte målet; gränsen går så här:

- **Det man gör med en sak som finns går i alla tre vyer, på samma sätt:** markera, flytta, ändra storlek, byta
  färg, material och typ, lägga till det som hör till, ta bort. Samma meny, samma ord, samma ordning, ett ångra-steg.
- **Lägga till objekt går i alla tre** (gör det redan).
- **Det som bygger huset ritas i plan, och verktyget tar dig dit (Carl 30 nov kväll: byt vy i stället för att gömma).**
  Verktygsraden är densamma i alla tre vyer. Väljer man Vägg, Rum eller ett annat verktyg som bara går uppifrån,
  byter appen själv till Ritning med verktyget redan i handen. Inget göms och inget gråas.
  - **Planen öppnas där man tittade.** Rummet som stod mitt i 3D-bilden står mitt i planen, så bytet läses som att
    kameran lyfter rakt upp. Steg två: kameran lyfter på riktigt (en kort rörelse) innan bladet byts.
  - **Bytet sägs i en rad, med vägen tillbaka:** "Väggar ritas uppifrån · Tillbaka till 3D". Raden står kvar medan
    verktyget är i handen och till första klicket efteråt. Esc gör det Esc alltid gör (behåller det färdiga, går
    till Markera) och byter inte vy: två hopp man inte bett om är ett för mycket (min bedömning, provas blint).
  - **Verktygets tips säger det innan klicket:** "Vägg · ritas i Ritning".
  - **Ett verktyg flyttar bara när det inte går i vyn.** Går det (objekt i alla tre, öppning i väggvyn) stannar man.
    Öppning i 3D byter till planen tills den går att sätta på väggens yta i 3D.
  - Förväntningslistans rutor får ett fjärde värde: grön, röd, undantag eller **byter vy**.
- **Telefonen granskar fortfarande.** Pariteten gäller datorn.

## § 5 En meny, tre vyer
I dag finns tre menyer (planens, väggvyns, ObjectMenu3D) som glidit isär. De blir en komponent som alla tre vyer
öppnar, så en ny rad aldrig kan hamna i bara en vy. Detsamma gäller verktygsraden: en rad, tre vyer (§ 4).

- **Ordning i menyn, lika överallt:** Utseende (Färg, Material eller Front) · Mått och plats (Detaljer) · Hör till ·
  Markera likadana · Radera. Utseende först för att det är det man vill ändra när man ser saken (min bedömning).
- **Flera markerade:** Utseende först, sedan de sju justera-raderna som en grupp "Justera" (regeln: fler än åtta
  rader grupperas). På Carls bild tränger justeringen ut allt annat.
- **Färg och Material öppnar valet på stället** (samma PaintPicker som panelen), inte hela panelen. Ett val gäller
  alla markerade och är ett ångra-steg.
- **Mönster finns där ytan har ett:** golvets läggning och kakel. Skåp har front, inte mönster.
- **Väggen i 3D får sin meny,** den saknas helt i dag. Klicket träffar en sida, så raden säger den sidan:
  "Kulör på den här sidan", sedan Väggdetaljer, Rivs, Dela väggen här.
- **Dubbelklick betyder Detaljer i alla vyer.** I 3D centrerar det i dag kameran på en vägg (våg 4) men öppnar
  Golvdetaljer på ett golv: en gest, två betydelser. Kameran får raden "Titta närmare" i menyn.
- **Dörr och fönster i 3D** får samma meny som i planen, sist, och bara om menyerna används.

## Ordning
1. Arbetshästen skriver förväntningslistan v1 (40 rader, källänkar) och provbanan, och fyller i Renofines kolumner
   genom att prova, inte ur koden.
2. Arbetshästen ritar "En meny, tre vyer" på förslags-canvasen (skåp, vägg, golv, flera markerade). Bygge på Carls ja.
3. Bygge i den här ordningen: samma verktygsrad i 3D och väggvyn med vybytet → gemensam menykomponent med Utseende överst → väggens meny i 3D → dubbelklick =
   Detaljer → väggvyn får samma meny → dörr och fönster i 3D.
4. Första hela provbanan körs på det som väntar på push.
