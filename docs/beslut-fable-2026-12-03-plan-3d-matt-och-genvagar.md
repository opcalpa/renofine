# Domar 3 dec kväll: plan mot 3D, mått överallt, skåpet, genvägar, väggfärg, teckenförklaringen, bygglistan

- **Action:** omdömesmodellen dömer sju kort som väntat på dom, så att arbetshästen kan bygga dem i ett pass.
- **Goal:** Carl ritar en hall med halvvägg, dörr och innerfönster helt i 3D; varje mått han ser går att dra och
  skriva; och arbetshästen har en ordnad lista där varje rad säger vad som byggs direkt och vad som ritas först.
- **Evidence:** korten och `docs/plan-mot-3d-2026-12-03.md` (inventerat i koden 3 dec); stickprov i koden i kväll
  (3D:s tangenter, bänkskivans panel, objektpanelens ordning). Allt om vad folk väntar sig är min bedömning där inget
  annat sägs.
- **Measure:** hallen ritas i 3D av Carl och av en blind provare utan vybyte; en blind provare gör bänkskivan
  1 000 bred och 650 djup i 3D utan att leta.
- **Plan B:** per paragraf nedan. Gemensamt: det som inte byggs får en rad i `docs/forvantningslistan.md` som
  undantag med sin regel.

Allt nedan väntar på Carls ja. § 3 bygger på en minnesrad, inte på Carls egna ord: den ska han läsa först.

## § 1 Plan mot 3D: fem byggen, sex undantag

**Grundsatsen: 3D gör allt som handlar om en sak man ser. Det som är en linje ritad på golvet ritas uppifrån.**
Skälet är den regel vi redan har (1 dec): ingen ska behöva träffa en millimeter i perspektiv. En vägg, en dörr och
en möbel har en kropp att ta i. Ett rumshörn, en delningslinje och en golvzon har ingen: de är streck på ett plan
man ser snett, och varje drag i dem blir en gissning om djup.

**De tretton raderna är inte tretton luckor.** Rad 8, 10, 11 och 12 är samma lucka: planen och 3D har var sin
meny (`EditorContextMenu` och `ObjectMenu3D`/`WallMenu3D`), så varje nytt menyval måste byggas två gånger och
glöms i den ena. Lagas menyn en gång försvinner fyra rader, och nästa menyval hamnar i båda av sig självt.

### Byggs, i den här ordningen
1. **Sätt in dörr, fönster och öppning i 3D.** Två vägar in, som i planen: verktygsradens Dörr/Fönster/Öppning
   stannar i 3D (i dag byter de vy), och väggens meny får "Sätt in en dörr här" och "Sätt in ett fönster här" på
   punkten man klickade. Med verktyget valt visar hover öppningen på väggen med avstånden till ändarna, ett klick
   sätter den, och den står markerad med sina grepp. Samma steg om 50 och samma regler som flytten (aldrig bredare
   än väggen, Innerfönster av sig självt). Öppningen får samtidigt planens meny på högerklick och ⋯, med Typ och
   Vänd i raden. Först, för att hallen i Measure inte går utan den.
2. **Tangenterna som i planen.** Delete tar det som är markerat: möbel, öppning, vägg. Esc släpper en sak i taget:
   det man håller på att ställa ut eller rita, sedan möbelvyn, sist markeringen. (Rättat samma natt: möbelvyn före
   markeringen, för att raden säger "Visa rummet igen (Esc)" och möbeln nästan alltid är markerad där. Ett tryck
   ska hålla det löftet, och markeringen står kvar.) Shift-klick lägger till
   väggar och öppningar i markeringen, inte bara möbler. ⌘A markerar allt som syns. R vrider 90°, F vänder en
   dörr, O öppnar biblioteket, bara i vridläget (kontrollera att gå-läget inte använder samma tangenter).
3. **En meny, skriven en gång.** Menyns rader per sorts sak (vägg, öppning, möbel, golv) beskrivs på ett ställe
   som ren data: namn, grupp, vad raden gör, och i vilka vyer den inte finns. Planen, väggvyn och 3D ritar samma
   lista. Då kommer Spegla, Byt mot, Spara som mall, Kopiera/Klistra in, Fasning, Slå ihop väggarna, Markera hela
   kedjan och väggtyp i raden med till 3D utan att byggas var för sig. Ordningen följer 30 nov: Utseende först.
4. **Rita väggar i följd.** Väggverktyget i 3D fortsätter från änden på väggen man just ritade tills Esc, som i
   planen. En fri väggände får planens "+" (fortsätt härifrån). Ingen Tab för vinkel i 3D: riktningen är redan låst
   längs eller vinkelrätt mot husets väggar (dom 3 dec), och ett tangentspråk till hittar ingen.
5. **Flytta en vägg med ett grepp, aldrig med ett drag i väggen.** En markerad vägg får ett pilpar vid foten,
   vinkelrätt mot väggen: samma grammatik som lyftpilen (ett handtag per handling). Draget flyttar väggen i sidled
   i steg om 50, grannväggarna följer som i planen (samma kommando), och rummets innermått på vardera sidan står
   bredvid och går att skriva. En fri väggände får ett grepp som ändrar längden. Ett drag direkt i väggens yta
   flyttar ingenting: kortet `object-move-too-easy-3d` finns för att saker flyttade sig av misstag, och en vägg som
   glider drar med sig rum och skåp.

### Undantag: går bara uppifrån, och säger det
Verktyget byter själv till Ritning med raden och vägen tillbaka (30 nov § 4). Varje rad skrivs i förväntningslistan.

| Sak | Regel |
|---|---|
| Rutmarkering | dra i tomma ytan vrider vyn (står sedan förut) |
| Rummets hörn, Dela rum, Slå ihop rum, golvzoner | streck på golvet ritas uppifrån; i 3D ändras rummet genom sina väggar |
| Flytta ett hörn där väggar möts | två riktningar på en gång i perspektiv; flytta en av väggarna i stället |
| Rundat planhörn | radien är en figur i planen; 3D:s "Rundat" gäller överkanten man klickat på |
| Rum-verktyget | står (dom 3 dec) |
| Text, former, import, kalibrera | hör till bladet, inte till huset |

**Mät i 3D** väntar som förut (förväntningslistan rad 65, förslag på canvasen först). Avstånden som visas vid en
markerad sak täcker det vanligaste behovet tills dess. Min bedömning.

**Delete på ett rum i 3D byggs inte.** Ett klick på golvet i 3D handlar om golvets yta; att samma klick plus
Backspace tar bort rummet vore ett dyrt misstag för något ingen gör medan de tittar på det.

**Plan B:** hittar den blinda provaren inte greppet för att flytta väggen (steg 5), får raden vid klicket
"Flytta väggen" som tänder greppet. Blir menyn i steg 3 större än två dagar: bygg raderna var för sig i ordningen
öppning, vägg, möbel, och skriv det på kortet.

## § 2 Mått överallt

**Regeln (ny rad i CLAUDE.md): ett mått som syns går att dra och skriva. Är det framräknat ändrar draget det som
avgör det, och raden säger vad som hände.**

1. **Registret: ja, som beskrivning, inte som ombygge.** Varje sorts sak beskriver sina mått på ett ställe
   (`measuresOf(sak)`): vad måttet heter, hur det läses, vilket kommando som skriver det, var greppet sitter, och om
   det är framräknat ur något annat. Raden vid klicket och rubriken under namnet ritas ur den listan, med dubbelklick
   för att skriva, så de blir rätt för varje ny sort utan egen kod. Greppen som finns och fungerar (möbler,
   öppningar, väggens överkant) skrivs **inte** om. I stället ett enhetstest: för ett exempel av varje sort ska
   varje mått i listan ha både ett skrivkommando och ett grepp, annars rött. Det ger regeln tänder utan att röra
   det Carl just provat. Bänkskivan är första nya sorten in.
2. **Bänkskivans bredd och djup.** Bredd = skåpraden + utstick vänster + höger; Djup = skåpens djup + överhäng.
   - **Dra kanten:** vänsterkanten ändrar utsticket åt vänster, högerkanten åt höger, framkanten överhänget. Handen
     säger vilken sida.
   - **Skriv Bredd:** skillnaden läggs på sidan som är fri (inte mot vägg eller högskåp). Är båda fria: åt höger.
     Raden säger det direkt: "Sticker ut 200 åt höger", ett Ångra.
   - **Skriv Djup:** blir överhäng fram.
   - **Under skåpens mått går inte:** "Skivan följer skåpen: 800 är minst. Ta bort ett skåp för en kortare skiva."
   - Varningen över 300 mm utstick (ben eller konsol) står kvar.
3. **Kopiera en bänkskiva ger en lös skiva.** ⌘C på bänkskivan lägger en vanlig skiva med samma mått, tjocklek
   och material på urklippet, och Klistra in säger "Inklistrad som lös skiva. Skivan över skåpen följer skåpen."
   Skälet: en tangent som inte gör något är ett fel, och det man får går att rita för hand (samma regel som
   importen). Kan en lös skiva inte bära bänkskivans material i dag: säg i stället raden "Bänkskivan följer skåpen
   under. Kopiera skåpen så följer skivan med", och skriv materialet som eget kort.
4. **Avstånd från mittlinjen är ett fel mot en regel som redan finns (27 okt), ingen ny fråga.** Avstånden till
   väggens ändar mäts från hörnets insida. I 3D: på sidan kameran ser. I planen: på samma sida som väggens längd i
   raden redan mäts på. Kan en siffra inte vara insidan säger den vad den är ("väggmitt").

**Plan B:** kortets egen (bara skrivbara Bredd och Djup i panelen) om kantgreppen i 3D tar mer än en dag.

## § 3 Skåpets panel och färdiga sorter (Carl läser först: byggd på minnesraden "Mått/Front högre upp + färdiga sorter")

1. **Front blir en egen rad direkt under Mått.** I dag ligger Front inne i "Färg och utseende", efter Avstånd,
   Bänkskiva, Sidopanel med flera (sett i `ObjectDetailsPanel`). För ett skåp är luckor eller lådor det man
   bestämmer först efter bredden. Kulör, material, sockel och handtag står kvar i Färg och utseende.
2. **Front visar färdiga val som små bilder:** en lucka, två luckor, tre lådor, låda över lucka. "Anpassa raderna"
   står kvar bakom. Kontrollera först vilka snabbval som redan finns.
3. **"Underskåp med lådor" är inget eget kort i biblioteket.** Regeln 30 nov: sorten bor i biblioteket, formen på
   saken. Lådor eller luckor är skåpets front, som Rund är bordets form. Men sökningen hittar det: "lådskåp",
   "underskåp med lådor", "lådhurts" ger Underskåp och ställer ut det med tre lådor redan valt. (För bordet ställs
   det inte ut runt i dag: samma lagning.)

**Plan B:** säger Carl att han menade egna kort i biblioteket: två kort till (Underskåp med lådor, Högskåp med
lådor), aldrig fler än att kategorin Kök ryms på en skärm.

## § 4 Fler smarta genvägar: ordningen

Mönstret: programmet vet vad sakerna är för varandra och gör nästa steg exakt. Rangordnat efter hur mycket dragande
det tar bort i Carls köksuppgift och hur lite som måste gissas. Min bedömning, inte uppmätt.

1. **"Fyll till väggen".** Ett markerat skåp i en rad får raden "Fyll till väggen": samma sorts skåp i
   standardbredder tills väggen tar emot, sista glappet blir en passbit, bänkskivan följer, ett Ångra. Det räknas,
   det gissas inte: var hon och spis ska stå frågar den inte om, dem byter man in efteråt (Byt mot).
2. **Handtag och sockel på alla fronter.** Samma fråga som kulören 1 dec (`SiblingOfferBar`), två värden till.
   Minst bygge av alla.
3. **Front på flera skåp på en gång.** Front-raden i panelen för flera markerade.
4. **"Väggskåp ovanför raden".** En markerad rad får överskåp i samma bredder på standardhöjd. Mitt tillägg, antagande.

Stryks: "bänkskiva över hela raden" (finns redan, skivan räknas ur skåpen). Parkeras: "samma som i köket" (oklart
vad som ska följa med; kommer tillbaka när väggfärgen i § 5 är byggd, för det är troligen samma sak) och hyllhål
(hör till skruvhålen i § 7).

**Measure:** Carls kök tidtaget före och efter 1 till 3. **Plan B:** sparar 1 mindre än en tredjedel av tiden
byggs inte 4.

## § 5 Väggfärg

1. **Vitt är planens utgångsläge, ingen knapp.** Arvet finns redan i två led (väggsidan ärver rummet). Det får ett
   led till: planen har en väggfärg, förvald vit, som alla rum ärver tills rummet får en egen. "95 procent har vitt
   överallt" stämmer då utan ett klick.
2. **"Samma i alla rum" är frågan vi redan har.** Byter man väggfärg i ett rum erbjuder samma rad som för
   köksfronterna: "Samma väggfärg i alla rum". En mekanism per betydelse, ingen ny meny.
3. **Väljaren:** projektets egna kulörer först (finns), sedan fyra till sex vita och ljusa, sedan "Fler" med sök på
   kod eller namn. Ny uppbyggnad av en kontroll: ritas på canvasen före bygget.
4. **Vilka kulörer per marknad: inget byggs på gissning.** Arbetshästen tar fram listan med källa per kulör
   (tillverkarnas egna topplistor). Min minnesbild att NCS S 0500-N och S 0502-Y är de svenska standardvita är ett
   antagande tills en källa står bredvid.
5. **Fråga till Carl, en mening:** "ändras inte riktigt": syns inte färgen du väljer på väggen (ett fel), eller är
   det valen som inte känns riktiga? Det första lagas före allt annat här.

**Plan B:** hittas inga källor för topplistor: bara de neutrala NCS-vita plus projektets egna, och inget "populärt".

## § 6 Teckenförklaringen

1. **Står kvar nere till vänster, men som en rad.** "Golv 91,7 m² · 7 golv" som öppnas uppåt vid klick och minns
   sitt läge. Höger hörn går inte: där öppnas detaljpanelerna. Krocken med verktygsraden i låga fönster blir en rad
   hög i stället för en halv skärm.
2. **Startar ihopfälld på dator.** Modulreglerna: läget krymper till en rad. Raden summerar fortfarande planen, så
   beslutet 4 nov (räknandet syns) står. Grepp först alla e2e som läser förklaringen öppen (`openDemoPlanner`,
   planner-phasing:34).
3. **Raderna är vägar in, med grammatiken från 3 dec:** hover tänder ytorna i planen och ändrar inget; klick
   markerar dem och ramar in dem, så att panelen för flera kan byta golv på alla på en gång; ett rumsnamn i raden
   ramar in det rummet. Samma i El och Rivs/nytt.
4. **Inte i väggvyn eller 3D.** Förklaringen är bladets nyckel till ritspråket; i 3D syns materialet självt.
   Undantag med den regeln i förväntningslistan.

Litet bygge, ingen ny uppbyggnad: byggs direkt och provas lokalt. **Plan B:** saknar Carl den öppna listan: den
minns redan sitt läge, så inget mer behövs.

## § 7 Möbelns bygglista (kortet custom-object-manual, frågorna 3 till 5)

1. **Första versionen är en kaplista med bild, inte en monteringsanvisning.** En A4: möbelns namn, bilden ur
   möbelvyn med delarna märkta A, B, C, sedan en rad per del: bokstav, liten kontur, längd × bredd × tjocklek,
   antal (lika delar en gång med "× 3"), material. Sist kommentaren. Inga monteringssteg: ordningen vet vi inte,
   och ett påhittat steg är värre än inget. Det snickaren och brädgårdens kapservice behöver är listan.
2. **Vägen in:** möbelns meny och raden bredvid kaplistan i panelen: "Skriv ut bygglistan (PDF)". Inte en knapp i
   möbelvyn (dom 2 dec: vyn har inga egna knappar).
3. **Material per skiva, kommentar på möbeln.** Ett fält på möbeln, inget per skiva.
4. **Skruvhål parkeras** tills någon har byggt en möbel efter en utskriven lista. Carl sa själv "bara för dem som
   verkligen vill".
5. Ny sida: ritas på canvasen före bygget.

**Measure:** Carl skriver ut hyllan och kan beställa kapningen utan att öppna appen. **Plan B:** räcker kaplistan
i panelen som den är: bara "Skriv ut" på den, ingen bild.

## Arbetshästens pass, i ordning

Allt byggs lokalt ovanpå de 33 opushade. Inget pushas: det mesta syns, så Carl provar på localhost:5002 först.

| # | Bygge | Ur | Stopp |
|---|---|---|---|
| 0 | Kör klart de två e2e som inte hann (planner-3d-edit + ett till) | läget 3 dec | |
| 1 | Sätt in dörr/fönster/öppning i 3D, öppningens meny, Typ och Vänd i raden | § 1.1 | |
| 2 | Delete, Esc, Shift-klick, ⌘A, R/F/O i 3D | § 1.2 | |
| 3 | Avstånden från insidan, 3D och planens guider | § 2.4 | |
| 4 | `measuresOf` + testet; bänkskivans Bredd/Djup dras och skrivs; kopiera ger lös skiva | § 2.1–3 | |
| 5 | En menybeskrivning för plan, väggvy och 3D | § 1.3 | |
| 6 | Väggar i följd och "+" på fri ände i 3D | § 1.4 | |
| 7 | Flytta vägg med pilparet, väggändens grepp | § 1.5 | |
| 8 | Handtag och sockel på alla fronter; Front på flera | § 4.2–3 | |
| 9 | Teckenförklaringen som rad, raderna som vägar in | § 6 | |
| 10 | Front under Mått, bilderna, sökorden | § 3 | Carl bekräftar § 3 först |
| 11 | "Fyll till väggen" | § 4.1 | |
| 12 | Rita på canvasen: väggfärgsväljaren (§ 5.3), bygglistan (§ 7) | | bygge först på Carls ja |
| 13 | Kulörlistan med källor | § 5.4 | |
| 14 | Undantagen in i förväntningslistan; blind granskning "rita en hall med halvvägg, dörr och innerfönster" i 3D, i en importerad ritning | § 1 | |

Efter varje större steg: e2e för området (visa urvalet med `--list` först), sedan nästa. Hela sviten och golden
när disken har plats (3,5 GB ledigt i kväll). Det som syns läggs i en numrerad provlista till Carl i slutrapporten.

Kvar från 26 nov och inte med i passet: Carls eget prov av fotona, blind granskning av fotoflödet
("foton av sovrummet och planritningen som PDF, få in dem"), designfrågorna på `photos-confirm-smarter-2026-11-26`.
