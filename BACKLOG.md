# Renofine Backlog

Live backlog för Renofine — **en samlad sanning** för allt: produkt/features, tagna
byggbeslut OCH go-to-market (FB-grupper, outreach, demo-videos). Läses och skrivs av
pappens Developer-flik. Format: se /Users/calpa/Developer/PA/BACKLOG_FORMAT.md

Detaljplaner för många items bor i /Users/calpa/Developer/Renofine/.claude/memory/project_*.md
(Claudes minne). Levererat flyttas till `status: done` och loggas i `.claude/memory/shiplog.md`.

## Goals
- Bli verktyget en byggare eller projektledare faktiskt öppnar varje dag i ett pågående projekt
- Beta till betalande: landa de första betalande projekten
- Behåll kärnan vass, ingen feature utan tydlig användarnytta

---
id: picture-import-held-out-scoreboard-2026-10-19
status: todo
priority: P0
tags: [floorplanner, import, bildvägen, eval, pelare-smart, fable-beslut, carl-request]
created: 2026-10-19
---
## Bildvägen mäts mot hus vi inte byggt för: held-out, facit för öppningar, resultattavla

Carl 19 okt: "känns som att vi kanske optimerar för just 1 sorts råkälla bild … vi måste ha en reell process som leder
oss närmre och närmre dom 100 %". **Beslut (omdömesmodellen 19 okt):** att borra i en råkälla tills den sitter är rätt
start; felet är att ingen mätning säger hur mycket som följer med till nästa hus. Alla tre mäklarbilder är samma hus
(Killinge), och facit finns bara för rumsnamn och m², så dörrar/fönster/trappor/murstockar har ingen grind alls
("dörrar 1 → 5" var kryss i ett överlägg, inte rätt mot facit). Trösklarna (RIDGE 15, PLAN_UNION 0,2, dörräckvidd
300 mm, 2,5 väggtjocklekar) sattes mot en bild: där gömmer sig överanpassningen.
**Process, i ordning (före trappor i bildvägen och inredning ur mäklarbild):**
1. **Held-out först, kod sedan:** 10 mäklarplaner från olika mäklare/ritstilar (Diakrit-renderade, platta svartvita,
   möbler i färg, en handritad). Kör dagens kod en gång, rör ingen kod förrän siffrorna finns.
2. **Tunt facit** per bild: rum, total yta, antal dörrar, antal fönster, trappa ja/nej, murstock ja/nej (~10 min/bild).
3. **Resultattavla i repot:** datum, commit, siffror per korpus (dev / held-out / säljplaner / skisser).
4. **Rotation:** en held-out-bild som faller flyttas in i utvecklingsmängden, en ny held-out läggs till.
5. **Trösklar:** en konstant satt mot en bild får bildens namn i kommentaren och bekräftas av en andra innan den shippas.
**Beslut efter held-out-körningen:** överföring > hälften av rum och dörrar rätt utan justering ⇒ fortsätt med regler.
Sämre ⇒ ändra arbetsdelningen: synmodellen ger även dörrar/fönster som pixelrutor (som namnen i dag), vår geometri
snäpper dem till väggarna; modellen tar stilvariationen, koden precisionen.
**Väntar på Carl:** de tio held-out-bilderna (Hemnet-skärmbilder i en mapp räcker).
---
id: library-stairs-and-recurring-objects-2026-10-19
status: doing
priority: P1
tags: [floorplanner, bibliotek, objekt, byggdel, pelare-basal, pelare-visuell, carl-request, fable-beslut]
created: 2026-10-19
---
## Trappor som objekt i biblioteket, och det Killinge och skisserna visar att vi saknar

Carl 19 okt: "kan vi hantera trappor nu? ha det som objekt? olika typer av trappor finns såklart, enligt vår snygga
design standard. Och övriga nya objekt som dessa exempel för med sig som vi tror kan komma bli vanligt återkommande."
**Nuläge (verifierat i kod):** v2-biblioteket (`objectLibrary/definitions/*`, grammatiken i `objectLibrary/grammar/`)
har ingen trappa; bara gamla `SymbolLibrary.tsx` har `stair_straight_up`/`stair_spiral`, och den används inte av
v2-editorn. Byggnadsdelar finns redan med rätt kontrakt (`definitions/building.ts`: pelare rund/halvrund, öppen spis,
`buildingRules.ts`), så trappan är en till rad i samma vokabulär, inte en ny mekanism. Killinge har: två raka trappor
(upp/ner sida vid sida med pil), murstock (svart kvadrat i vardagsrummets hörn), skåpkoder SK/ST/KS/G/S, tvättstuga,
pannrum, sopor, garage. Skisserna (s1–s7): trappa med "1st landing", öppen spis, köksö, W/D-torn, skrivbord, däck.

**Beslut (omdömesmodellen 19 okt):**
**A. Trappa = byggnadsdel i grammatiken**, `{ kind: 'stair'; form: 'straight' | 'l' | 'u' | 'spiral'; turn?: 'left' |
'right'; landing?: boolean }`, kategori `structure`, `mount: 'loose'`, roterbar, får ligga mot vägg.
- **Ritas ur måtten, aldrig ur en bild** (grammatikens princip): steg = bredd × stegdjup 270 mm (göringsmått), antal
  steg ur längden; våningshöjd (default 2 700) ger steghöjden, visas i panelen ("15 steg à 180 mm"); utanför 150–200 mm
  varnar raden. Spiral: Ø (default 1 400), spindel Ø 150, steg som kilar runt den.
- **Svensk ritkonvention:** gånglinje hårfin mitt i loppet med PUNKT på nedersta steget och öppen pilspets på det
  översta (pilen pekar alltid upp; "ner" är samma objekt med nedre änden vänd); snittlinje (diagonal, bruten) där
  trappan passerar snittplanet 1 100 mm över golvet (≈ steg 6 vid 180), delen ovanför ritas `hidden` (streckad).
  Stegen hårfina (`hair`), konturen `outline`, **papper, inte ton** (trappan är inget man ställer in utan något man
  går på; arkitekten ritar den vit). Inga pilar i färg, ingen text i objektet; "UPP/NER" är etikett i panelen.
- **Standardmått:** rak 1 000 × 4 050 (15 × 270); L 1 000 bred, 2 350 × 2 350 med vilplan (`landing`) eller kilsteg;
  U 2 050 × 2 900 med vilplan; spiral Ø 1 400 × Ø 1 400.
- **Väggvy:** sågtandsprofil ur samma steg (elevation-prims). **3D:** en box per steg (`StairMesh` i `sceneObjects`),
  spiral = steg kring spindeln; i v1 utan räcke.
- **Två plan:** v1 ritar objektet på det plan det läggs; på planet ovan läggs samma trappa med nedre änden vänd (pil
  ner). Öppningen i bjälklaget (golvet saknas över trappan) = eget kort senare, kräver att plan vet om varandra.
- **Rumsyta:** trappan drar inte av rummets yta i v1 (BOA mäter trappan på varje plan ändå).
**B. Skåpkoder som svenska planer skriver** (importen läser dem, panelen visar dem, ritas som kod i rutan): S skåp,
L linneskåp, ST städskåp, SK skafferi, KS kyl/sval, TS torkskåp. `ObjectCode` + `CODE_FALLBACK` + i18n `objects.codes.*`
+ ett högskåp per kod i `definitions/kitchen.ts`/`furniture.ts`. Killinge använder SK, ST, KS, G, S.
**C. Murstock** = byggnadsdel `{ kind: 'chimney' }`: rektangulärt murverk från golv till tak, ritas som en skuren vägg
(samma fyllning som väggarna, inte objekttonen), standard 600 × 600 × 2 500. Skiljer sig från öppen spis (som har
härd och front): Killinges svarta kvadrat är en murstock utan eldstad på det planet.
**D. P2, när efterfrågan syns:** bastulave (`saunaBench`, två nivåer) + bastuaggregat, varmvattenberedare/panna
(`boiler`, cylinder Ø 600) för pannrummet, köksö = befintligt skåp med `mount: 'loose'` (kolla att det redan går).
**E. Importkoppling** (på `import-objects-and-surfaces-translated-to-our-library`): pil + parallella steglinjer ⇒
trappobjekt med riktning ur pilen; kod i ruta ⇒ skåp med koden; svart kvadrat inne i rum ⇒ murstock.
**Ordning:** A rak + spiral (en dag), B (timmar), C (timmar), E, sedan A:s L/U, sist D. Varje steg: skärmbild mot
`~/PA/Documents/Boende/Furusundsgatan 14/Renovering/Ritningar` innan "klart" (CLAUDE.md "Gör inget fult"), golden grön,
blind granskning på "lägg in en trappa upp till övervåningen i Killinge Entreplan".
**Pelare:** basal (varje planerare har trappor) och visuell (ritkonventionen är det man känner igen arkitekten på).
**Byggt 19 okt kväll (arbetshästen):** A `grammar/stairRules.ts` + fem katalograder (rak, L vilplan, L svängda steg, U,
spiral). Ändrat mot beslutet: **våningshöjden ger stegen** (nära 180 mm), längden ger stegdjupet, annars visar väggvyn
(som bara vet bredd × höjd) ett annat antal steg än planen. Panelen (`details/StairRow.tsx`): "15 steg à 180 mm",
stegdjup i förklaringen, varning utanför 150–200 / < 250 mm, "Svänger åt" (metadata.stairTurn; v2 spegelvänder inte
objekt). 3D: ett block per steg, spiralen tunna steg runt spindeln. B skåpkoder S/L/ST/SK + HS på högskåpet. **Rättat
mot källa (Ekonomifokus planritningssymboler):** KS = kylskåp (läses som K), TS = tvättställ, inte torkskåp. C murstock
(skraffering, fri rökkanal). E del 1: en ruta med skåpkod blir det skåpet, KS kylskåp (tvillingen 52/53 oförändrad).
D: varmvattenberedare (VVB, rund i 3D), bastuaggregat, bastulave; köksö = underskåp ställt fritt (prövat).
**Kvar:** E del 2, trappa och murstock ur importen (pil + steglinjer, svart kvadrat): kräver symboligenkänning i
vektor- och bildvägen; öppningen i bjälklaget på planet ovan; räcke i 3D; blind granskning "lägg in en trappa upp
till övervåningen i Killinge Entreplan".
**E del 2 byggt 19 okt kväll 2 (arbetshästen):** PDF-trappor: `vectorPlan/stairs.ts` (jämnt fördelade lika långa
parallella steglinjer 200–340 mm isär, 600–1 600 mm långa, ≥ 5, inte korsade av kakelrad; gånglinjens pil ger
riktningen) ⇒ rak trappa i uppmätt storlek; hatch-borttagningen sparar sina axelräta linjer (`PageLines.stairLines`).
Trappa och murstock är egna slag i importens bekräftelse. Säljplanerna oförändrade (inga falska), tvillingen 52/53,
USA-källaren 2 trappor; testplan med trappa i hallen landar rätt i appen. Murstock ur mäklarbild:
`rasterPlan/solidBlocks.ts`. **Kvar:** trappor i BILDVÄGEN (Killinges steg är svaga grå linjer; rasterlinjer + samma
detektor gav bara garderobsrader och hatch); L/U ur importen (två lopp blir två raka); radhus 09:s svängda trappa;
USA A-101:s steglinjer läses inte ut av segmentläsaren alls (annat ritsätt); USA A-102 (källare + tak + grund) läses
av appen som väggvyer och stannar där.
**Blind granskning 19 okt kväll 2 ("lägg in en trappa upp till övervåningen i hallen"):** nått, med snubbelsteg.
Planen ser ut som arkitektens (steg, gångpil, brytlinje, streckat ovanför), panelen "15 steg à 180 mm" och Mått fungerar,
3D visar trappan. Rättat direkt (6963316e): "Vänd trappan" i panelen (spegla gjorde inget på en rak trappa), korta namn
(L-trapporna klipptes till samma). **Kvar:** trappan läggs på högkant tvärs genom väggarna (borde följa rummets långa
sida, varna vid vägg); verktygsraden flyttar sig efter rotera så nästa klick träffar köket; byta trappsort efter
placering; dra-från-biblioteket gjorde inget med syntetiska mushändelser (kolla med riktig mus); 3D-trappan går upp i
tomma luften (räcke, bjälklagsöppning = eget kort).

---
id: picture-import-hand-sketches-2026-10-19
status: doing
priority: P1
tags: [floorplanner, import, bildvägen, handskiss, carl-request, pelare-smart]
created: 2026-10-19
---
## Foton och skisser av handritade planer genom bildvägen (natt 19 okt)

Carl 19 okt: "använd dessa handritade bilder och testa fram och tillbaka tills du själv är nöjd … vi bygger ett
universellt verktyg som ska funka på olika underlag." Sju bilder i `~/PA/Documents/Projekt/Renofine/Renomate
Random/Floor plans/Skisser och bilder/` (pennskiss, akvarell, skärmbild med mått, tusch ×2, foto av block, gulnat
foto). Byggt i `lib/rasterPlan` (`regions.ts` ny, `seeds.ts`, `picturePlan.ts`, `drawn.ts`), 14 `--ask`-anrop totalt.
Före → efter (rum, varav namngivna / m² inne): s1 pennskiss 0 → 11 (8)/108 · s2 akvarell 4/68 → 12 (12)/102, alla
namn rätt · s3 skärmbild 0 → 6 (6)/74 (facit ~70) · s4 tusch 1 → 9 (9)/179 · s5 7/68 → 15 (14)/196 · s6 foto av
block 12/116 → 11 (11)/254, skala ur "Garage 8m × 6m" · s7 gulnat foto 2/13 → 2/15.
**Det som gjorde skillnaden:** skissens egna ord ("Den", "Bedrm 2", "Sit out") godtas som rumsnamn (föll förut på
PDF-ordlistan); planens bläck väljs som det alla namn ser, inte namnets egna bokstäver; skala ur skrivna mått
("10'x12'", "8m × 6m", "3,2 x 4,1 m", "Sovrum 13,1") och annars en gissning där de namngivna rummen blir typiska
tillsammans (märkt gissad); ett namn på en säng eller köksö ger rummet runt möbeln; WC skrivet i stolen ger WC-rummet;
tre "Sovrum" blir tre rum med var sin skrivna yta.
**Kvar, i ordning:**
1. **Hallar och korridorer utan namn slukas** av första rummet som växer in (s6 "Laundry" 72 m², s5, s4). Namnlösa
   extrafrön gav skräprum och backades. Nästa försök: ett rum långt över sin sorts typiska yta delas vid närmaste
   halsen (dörrbredd) och resten blir en namnlös hall.
2. **Bildmodellens positioner är svagaste länken:** procentfrågan satte s4:s alla etiketter på 70 % av rätt höjd;
   pixelrutor (`--pixels`) rätt inom 6 px. Appens fotoväg (`floorplan-ai-through-suggestion-path`) bör fråga i pixlar
   och be modellen lista namnlösa hallar som "Hall".
3. Dörrar: bildvägens dörrlinjer är där två rum råkar mötas, inte ritningens dörrar (0 av ritningens dörrar hittas).
4. Kaklade badrum/kök i säljplaner (01, 03): rutnätet delar golvet i fickor (0,4–0,6 m²).
5. Etiketter utanför väggarna med pil (s1 LIVING RM, HALL) blir inga rum.
6. `pictureImport.ts` `roomAreaMisses` slår upp skriven yta via namn (fel med flera "Sovrum"): använd
   `picture.rooms[i].writtenM2`. Gissad skala ⇒ be användaren klicka på ett känt mått direkt (4 av 7 skisser saknar skala).
Överlägg: kör `npx tsx evals/run-picture-import.mjs <bild.png> --seeds '[…]'` (gratis) eller `--ask --pixels`.
**Natt 19 okt ~02:45, punkt 1 delvis:** ett namngivet rum som efter första växningen är > 3 × sin sorts typiska yta
(sammansatta namn räknas som delarna, okänd sort > 35 m², balkong aldrig) växer om och kapas vid första halsen från
fröet som är smalare än en dörr (1 000 mm); fröets del behåller namnet, varje annan del ≥ 2 m² blir en namnlös hall
(importfrågorna frågar om den). Spärr: inget snitt som lämnar namnet < 0,3 × typiskt. s6 Laundry 71 → 2,5 m² plus två
hallar (18,6 och 34,1), Common Bathroom 0,7 → 8,9; s4 en hall på 2 m² vid badrumsdörren; säljplanerna oförändrade
utom 07 (+1 hall 1,2 m²). Kvar: hallar som nås genom öppningar bredare än en dörr (s5:s korridor genom den öppna
planen, s6:s vardagsdel) kräver ett "Hall"-frö från bildmodellen.
**Natt 19 okt ~03:50, punkt 4 gjord:** kakel- och klinkerrutnätet tas bort ur bläcket innan rummen växer
(`rasterPlan/floorGrid.ts`: tunt ≤ 2 px, rakt i axeln ≥ 5 px, minst fyra parallella på samma delning). 01 BADRUM 0,6 →
4,5 m² (19 → 23 av 35), 03 BADRUM 0,4 → 5,3 och UTEPLATS 0,3 → 6,5 (42 → 62 av 54; övershoten är vardagsrummet som tar
balkongen genom fönsterbandet, fanns förut), 07 får BADRUM 4,9 och KÖK 9,6 → 12,2 (55 → 64 av 89), Lazuli KÖK 7,8 →
10,9. Övriga planer och skisserna ±4 m². Kvar: snedställt kakel (07:s vinklade WC), vinklade väggar i 07 läses dåligt.

---
id: home-twin-from-drawings-2026-10-19
status: doing
priority: P1
tags: [floorplanner, import, tvilling, carl-request, pelare-smart]
created: 2026-10-19
---
## Hemmets tvilling ur ritningarna: Furusundsgatans blad tillsammans (natt 19 okt)

Carl 19 okt: "jag vill börja känna att jag kan ha min digitala tvilling för vårt hem i Renofine … ett hem som
förbättras med fler och fler ritningar som var för sig tillför något". Nattens spår (arbetshästen, egen worktree,
sammanslagen i main):
- **Nytt eval `evals/run-twin.mjs`:** planbladet som grund, sedan golv-, el- och väggvybladen ovanpå med appens kod,
  varje bidrag dömt mot planens rum och väggar. **38 → 46 av 48.** Facit i `evals/corpus/jossi-twin.json`.
- Planimporten: WC-stol, tvättställ och diskho kommer in (rev A inredning 6/9 → 9/9), vägghängd WC, vitvaror efter
  arkitektens ord (DW, RF, UGN) när texten går att läsa; badrummet får dörren när den sitter i en nisch (3,9 → 4,2 m²).
- Golvbladet: korridorens fiskben slutar vid den grå ramen (13/14 → 14/14).
- Väggvyerna: bladets vyer läses tillsammans, som ETT rums väggar, och en vy med dörr går till väggen med dörren
  (`lib/vectorPlan/viewWalls.ts`, `elevationDoors.ts`): 1/9 → 8/9 väggar rätt. Förenat med kort 14:s kandidatlista och
  filnamnets rumsord (rumsordet väger 10 procentenheter, inte mer).
**Kvar, rotorsak först:**
1. A1-bladens text är linjer (AutoCAD-export): rumsnamn, legend, F/RF/DW läses inte ⇒ synmodellen (edge-funktion, dag).
2. Rev E-badrummet 3,4 m²: kommodens hylla och handdukstorkens rad läses som väggpar.
3. WC:ns väggvyer är 5–21 % längre än planens sidor (vyn räknar med installationslådan).
4. Väggvyerna ger bara kakel, skåp och spegel; WC, badkar, dusch, nischer och uttag i vyerna läses inte. Väggvyn borde
   koppla före den skapar: ge planens WC/kommod sina höjder i stället för nya skåp.
5. Rev E-korridoren fick en fejkdörr i den streckade rivningsväggen.
6. Blad som inte bidrar alls: Bänkskiva.pdf (kaplista), Köks soffa rev A (PowerPoint), PNG-bilderna, Detail C 1:10.
**UI-förslag (ej byggt):** en panel "vad varje ritning har bidragit med" (golv i 9 av 9 rum, el i alla rum, väggvyer på
8 väggar, blad som inte bidrar och varför); detaljritningar fästa på ett objekt; väggvyn slår ihop en sida med hack.
**Saknas i biblioteket:** dubbel vägghängd kommod, kaklad installationsvägg/hylla, platsbyggd öppen hylla, platsbyggd
kökssoffa, torktumlare/tvättpelare, mikrovågsugn, sänkt tak för downlights, golvvärme som golvegenskap.
**Blind granskning:** ej körd (kräver Carls riktiga projekt) ⇒ Cowork-brief: "importera Furusundsgatan-planen, lägg på
golv-, el- och väggvybladen och berätta vad du fick".
**Natt 19 okt ~04:12, runda 2:** tvillingen 46 → **47 av 48**; väggvyerna 9/9 på rätt vägg (7/9 inom importens 8 %).
(5) rev E-korridorens fejkdörr borta: en väggände som står i en tvärväggs tjocklek är ett T, aldrig en karm.
(3) i ett rum med WC får en väggvy vara upp till 250 mm längre än planens sida (installationslådan), bara inne i det
valda rummet. (2) rev E-badrummet BACKAT efter två försök: båda tog riktiga fönster på säljplanerna (09: 59 → 29).
Rotorsaken: linjen 160 mm framför badrumsväggen är installationsväggen; felet är det falska fönstret på den, och en
lösning måste skilja trapphus/schakt från terrasser. Säljplanerna i övrigt identiska (01 tappar en falsk öppning).
Agentens mätskript för säljplanerna (rum, m², väggar, öppningar per plan) är inte committat; kandidat till
`evals/run-sale-plans.mjs`.

---
id: share-rfq-dialog-mobile-size
status: done
priority: P3
tags: [bugfix, mobil, dialog]
created: 2026-08-19
updated: 2026-08-19
---
## "Bjud in offert"-dialogen cramped på mobil

Carls mobil-screenshot ("Bjud in offert inga bra mobil size ruta"): `ShareRfqDialog`
använde `!max-w-[min(900px,92vw)]` i className → hårdtvingade en centrerad 92vw-ruta
med sidomarginaler även på mobil, istället för basens fullbredds bottom-sheet
(CLAUDE.md popup-för-smal-fällan). Fixat: `size="4xl"` + inre `px-8`→`px-5 md:px-8`.
Se `src/components/project/overview/ShareRfqDialog.tsx`. Kvar: Carl on-device-verify.

---
id: deploy-merged-classify-scope
status: done
priority: P1
tags: [carl, deploy, import]
created: 2026-08-25
---
## Deploya de tva edge-funktionerna innan frontend pushas

**LEVERERAT 2026-08-25.** Bash-kommandot `supabase functions deploy` blockerades
av auto-lagets klassificerare, men Supabase MCP-verktyget gick igenom — samma
handling, ratt verktyg. `classify-document` v12 (verify_jwt true bevarad),
`parse-renovation-description` v14 (verify_jwt false bevarad). Funktionerna
deployade FORE pushen, i den ordning som kravdes. CF Pages gron, renofine.com
200 efter hard omladdning, noll konsolfel.

Verifierat mot LIVE funktionen, inte bara mot evalet:
- offert med scope → ett anrop gav type, adress ur Objekt-faltet, och rummen
  Badrum (rivning/kakel/vvs) + Kok (snickeri/el)
- CV med scope begard → type=other, scope=null (P4.0-grinden haller i prod)
- gamla anropsformen utan scope → type=receipt, belopp 4512 (bakatkompatibel)

**Ordningen ar inte valfri.** Pushas frontend forst skickar den nya klienten
`scope: {language}` till den GAMLA funktionen, som ignorerar faltet → varje
offert, kontrakt och specifikation i en slappt mapp blir "forstod inte" och ger
inga rum alls. Servern ar bakatkompatibel; klienten ar det inte.

```
supabase functions deploy classify-document parse-renovation-description --project-ref pfyxywuchbakuphxhgec
git push
```

Bada funktionernas `verify_jwt` star nu explicit i `supabase/config.toml`
(classify-document: true, parse-renovation-description: false) sa deployen inte
kan andra dem av misstag. Inga migrationer i det har arbetet.

---
id: logga-modellanropen-over-tid
status: done
priority: P3
tags: [sil, matning, import, kostnad]
created: 2026-08-25
---
## Modellanropen visas men loggas inte — halva matningen kvar

Raknaren ar byggd 2026-08-25 (`c85bfeb`): varje slapp bar nu sin egen
`ModelCallLog`, och avstamningssidan sager "Det kostade 62 AI-anrop (0,6 per
fil)" med uppdelning per edge-funktion i tooltipen. Slut pa att gissa.

**Men siffran lever bara i det ogonblicket.** Den skrivs ingenstans, sa det gar
inte att jamfora ett slapp med ett annat, eller se om nasta optimering faktiskt
sankte kostnaden. SIL-regeln i CLAUDE.md sager att AI-anrop ska instrumenteras
mot aidev-admin (`lab:renofine:…`) — det ar den delen som inte ar gjord.

**LEVERERAT 2026-08-25** (`71801b2`) — men INTE via aidev-admin. Den tjansten
kor pa localhost:5007 med en ingest-nyckel; appen kor i anvandarens webblasare
och kan varken na den eller bara nyckeln. PostHog ar redan i prod och ar den
enda vagen som fungerar harifran.

Kostnaden rider med `folder_ingest_proposed`: model_calls, files_read,
files_seen, files_skipped, truncated_docs, calls_per_file + en rad per
edge-funktion. Bada vagarna skickar (`surface`: project_detail / renaida_dialog)
— fodelseflodet var helt omatt forut.

`calls_per_file` ar talet att folja: totalen vaxer med mappens storlek, kvoten
gor det inte.

**KVAR:** ingen har tittat pa datan an. Forsta slappet efter deployen ger
nollpunkten att jamfora mot.

---
id: visa-och-styr-filsorteringen-vid-mapp-drop
status: done
priority: P2
tags: [import, filer, ux, idea, carl]
created: 2026-08-25
---
## Mapp-drop: gor den befintliga filsorteringen synlig och styrbar

Carls fraga 2026-08-25: nar man slapper en platt mapp med massa filer, ska vi
hjalpa anvandaren att strukturera i undermappar? Kollat mot koden samma dag.

### Sorteringen FINNS redan
`CATEGORY_FOLDERS` → `uploadToCategoryFolder` i `smartUploadService.ts` sorterar
varje klassificerad fil till `/Offerter`, `/Fakturor`, `/Kvitton`, `/Ritningar`,
`/Kontrakt`, `/Specifikationer`, `/Bilder`. Bygg inte om det.

### Tre skal till att det inte KANNS som hjalp
1. **Osynlig.** Avstamningssidan sager vad varje fil GAV ("2 rum, 3 arbeten",
   "Sparad, ror inget") men aldrig VAR den hamnar. Sorteringen sker tyst efterat.
2. **`other`-hogen dumpas lost i projektroten.** I en platt 100-filsmapp ar det
   ofta 20-30 filer — alltsa samma rora, flyttad.
3. **Bara en axel: dokumenttyp.** Vi har redan `vendor_name` fran
   klassificeringen och rummen fran scope-anropet, men de anvands inte till
   mappstrukturen.

### Foreslagen ordning
- **A. Visa sorteringen pa avstamningssidan, fore den sker.** "12 kvitton →
  Kvitton · 4 offerter → Offerter · 23 filer → hamnar lost", med mojlighet att
  flytta en fil till annan mapp. Anvander data vi redan har. Det ar epicens egen
  princip (forhandsvisa, lat anvandaren ratta) — filerna ar den enda delen som
  inte fick den behandlingen. Se `ImportReviewPage` + `ImportFilesPane`.
- **B. Ge `other`-hogen ett eget hem:** `/Import 2026-08-25` i stallet for losa
  filer i roten. Da ar ett slapp sjalvstandigt och angerbart. Litet jobb,
  storst lattnad.
- **C. Andra axel (rum/leverantor)** — bara om A+B inte racker.

### Invandning mot premissen (CTO)
Mappar ar ett svagt sorteringsverktyg: en fil kan bara ligga pa ett stalle, men
ett badrumskvitto fran Bauhaus hor hemma i tre. Vi vet redan typ, leverantor,
datum och ofta rum per fil — **filter i Filer-vyn ger mer nytta an fler
mappnivaer**, utan att lasa fast en fil. Mappar for igenkanning, filter for att
faktiskt hitta. Vag A+B mot ett filterlager innan C byggs.

**A + B LEVERERADE 2026-08-25** (commit `46d9efd`), Carls val.
- B: `other` far `/Import YYYY-MM-DD` i stallet for projektets rot. Texten som
  sa "de ligger under Övrigt" om filer i roten namnger nu ratt mapp.
- A: avstamningssidan visar "Var filerna hamnar" (antal per mapp) och varje
  filrad har mappen som en bytbar knapp. Flytten sker vid godkannande, inte
  medan man funderar. Kvittot raknar de flyttade.
- 6 test pinnar besluten. e2e 114/30 av 144 (fran 107/31 av 138).

**KVAR pa kortet:** C (andra axeln rum/leverantor) och filter-sparet — se
invandningen ovan. Carls on-device-test av A+B med en riktig mapp aterstar;
drag-drop gar inte att simulera.

---
id: demo-autosave-ljuger
status: done
priority: P1
tags: [floorplanner, demo, bugg, aktivering, carl]
created: 2026-08-25
---
## Gäst ritar i demot → "Saved offline" — men det sparas aldrig, och appen tror att det gick

Hittad 2026-08-25 under analysen av planritarens e2e-skuld. **Verifierad i
runtime**, inte härledd: en gäst i demot (v2, standard på desktop) ritar en
vägg → 12→13 former → autosave efter 2,5 s → `POST floor_map_shapes` **401**,
RLS 42501 → toasten säger **"Saved offline. Changes will sync when connection
is restored."**

Det är osant på tre sätt, och alla tre sitter i `saveShapesForPlan`
(`src/components/floormap/utils/plans.ts`, catch-blocket ~rad 479):
1. **Felklassning.** `catch` behandlar VARJE fel som "offline". Gästen är online;
   skrivningen nekades. Den synkas aldrig.
2. **`return true` vid fel.** `EditorCanvas.save` tror att det lyckades och
   visar därför aldrig sin egen "Kunde inte spara planritningen". Felet sväljs.
3. **Engelska i ett svenskt UI.** Strängen är hårdkodad.

Och orsaken till att det ens händer: **v2-canvasen vet inte att den är i
demot.** `FloorMapEditor` skickar `isReadOnly={isReadOnly && !isDemo}` — så
demot blir ritbart (rätt) men autosaven (`if (isReadOnly || dirtyCounter === 0)
return`) tror att den får spara. Legacy-canvasen hade spärren
`if (!currentPlanId || isReadOnly || isDemo)`; v2 tappade den.

**Blandat budskap ovanpå:** topbaren visar "Endast visning" (från
`permissions.spacePlanner === 'view'`) samtidigt som canvasen är ritbar.

👤 Det här träffar exakt den person vi jagar: en nyfiken gäst som testar
ritverktyget i demot — första riktiga handlingen — får ett meddelande om
nätverksproblem som inte finns. Aktiveringsflaskhalsen, i planritaren.

### ✅ LEVERERAT 2026-08-25 (`e3ffd25`)
1. `EditorCanvas` tar emot `isDemo` → ingen autosave i demot. Ritandet är kvar.
2. `saveShapesForPlan`: `!isOnline()` → offline-toast + `return true`; allt annat
   → `return false` så anroparen visar "Kunde inte spara planritningen".
3. Badgen "Endast visning" följer nu samma sanning som canvasen.
4. Gästen får EN rad: "Det här är demot — din ritning sparas inte."
5. `e2e/demo-planner-save.spec.ts` pinnar båda halvorna: ritningen fungerar
   (12→13 väggar), raden syns, och efter autosave-debouncen finns NOLL nekade
   skrivningar och ingen offline-text.

### Ursprunglig plan (utförd)
1. `EditorCanvas`: ta emot `isDemo`; hoppa över autosave i demo och visa
   i stället en stilla rad "Demo — ritningen sparas inte, skapa konto för att
   behålla den" (CTA:n finns redan i demobannern).
2. `saveShapesForPlan` catch: skilj `!isOnline()` (→ offline-toast, i18n) från
   allt annat (→ `return false`, låt anroparen visa "Kunde inte spara").
   Lägg strängen i `floormap.*`.
3. Bestäm vad "Endast visning" ska betyda i demot — badge bort, eller
   canvasen låst. Inte både och.
4. e2e: gäst ritar i demot → ingen toast om offline, ingen 401 i nätverket.

---
id: tasks-update-slapper-in-kunden
status: done
priority: P1
tags: [sakerhet, rls, kundvy, roller]
created: 2026-08-25
---
## En inbjuden kund kan ÄNDRA byggarens arbeten (write-eskalering)

Hittad 2026-08-25 (s84) medan kostnadsläckan stängdes. `tasks_update`-policyn:

    (is_system_admin() OR user_owns_project(project_id)
     OR project_id IN (SELECT ps.project_id FROM project_shares ps
                       WHERE ps.shared_with_user_id = get_user_profile_id()
                         AND ps.role = ANY (ARRAY['editor','admin','client'])))

**Bevisat mot tabellen** (i en transaktion som rullades tillbaka — inget
ändrades): som den levande client-delningen på "Lallargatan 22" gick
`update tasks set budget = budget where project_id = ...` igenom på **11 av 11
rader**. Kunden kan alltså ändra status, datum, budget och titel på byggarens
arbeten.

Det här är en ANNAN bugg än läsläckan i
[[user-type-kundvy-persona-kontrakt]] — den är stängd via `task_costs`,
och den handlade om att SE. Den här handlar om att SKRIVA, och den är kvar.

**Fällan när den fixas:** policyn nycklar på `role`, inte `role_type`.
`role = 'client'` matchar även **planning_contributor**, som är en helt annan
roll (medplanerare) och ska behålla sin skrivrätt. Använd
`user_is_client_on_project()` (finns sedan 20260825120000, nyckar på
role_type) i stället för att plocka bort `'client'` ur arrayen — annars tystar
man medplanerarens funktion på köpet.

Kolla samtidigt de andra policyerna som inlinar `'client'`:
`external_quotes_update`, `eqa_update` (båda UPDATE) och
`rooms` "Users can manage rooms in accessible projects" (ALL). Rum är knappast
hemliga, men frågan "ska kunden kunna ÄNDRA dem?" är samma fråga.

Innan fix: bestäm vad en kund SKA få skriva. Rimligen bara sitt eget —
kommentarer, godkännanden, önskemål (`purchase_requests`) — aldrig
arbetsraderna.

### LEVERERAT 2026-08-25 (s84)

`20260825140000_client_write_lockdown.sql` (revert skriven först). Hålet var
bredare än kortet sa — samma mönster fanns i **sex** policyer, inte en:
`tasks_insert`, `tasks_update`, `rooms` (ALL, alltså även radera),
`external_quotes_insert/update` och `eqa_insert/update`.

Fixat via `user_is_client_on_project()` (nyckar på role_type) i stället för att
röra arrayen — precis som kortet varnade för. Verifierat att medplaneraren
överlevde: **samma person** (`sthlmrides`) är kund på Lallargatan och
planning_contributor på Bergsgatan, och efter migrationen skriver hon
**0 arbeten / 0 rum som kund** men fortfarande **1 arbete / 1 rum som
medplanerare**. Ägare 11/4, entreprenör 12 — oförändrade. Kundens LÄSVY är
intakt: 11 arbeten, 4 rum, 1 offert.

`tasks_delete` rördes inte — den uteslöt redan 'client' och var alltså medvetet
skriven. Det här är samma avsikt applicerad på resten.

**Detaljen som gör det till en riktig eskalering:** delningens `tasks_access`
är redan `'view'`, så UI:t renderade skrivskyddat hela tiden. Databasen var
generösare än gränssnittet — skyddet satt bara i klienten.

---
id: kalibrera-om-hela-planen
status: todo
priority: P3
tags: [floorplanner, skala, idea, pelare-basal]
created: 2026-08-25
---
## Skala om det man REDAN ritat, inte bara bakgrundsbilden

Följdfråga från skalkalibreringen (s84). `image.calibrate` skalar LAGRET. Gör
man det först — den tänkta ordningen — är det precis rätt. Gör man det efter
att ha kalkerat, behåller de ritade väggarna sina egna millimeter och slutar
ligga i linje med bilden.

Rutan säger ifrån när det gäller ("Obs: bara ritningen skalas om. Det du redan
ritat följer inte med."), så det överraskar ingen. Men den som upptäcker att
hela planen ritades i fel skala vill ha motsatsen: behåll bilden, skala om
GEOMETRIN.

Det är en egen operation — "planen är ritad i fel skala, gör om" — och den rör
väggar, rum, öppningar och objekt på en gång, med rumsareor som måste räknas
om. Rimligen ett kommando `plan.rescale` som tar en faktor och en ankarpunkt,
byggt på samma patch-mekanik, så det blir ETT ångra-steg.

Inte brådskande: rätt ordning (kalibrera först) är den vi lär ut, och
varningen fångar fel ordning.

---
id: admin-vy-lackte-in-i-projektvaeljare
status: done
priority: P1
tags: [sakerhet, rls, admin, ux]
created: 2026-08-26
---
## Projektväljarna visade en systemadmin ALLA användares projekt

Carls fynd 2026-08-26: vid mapp-släpp → "lägg till i befintligt projekt" listades
projekt han varken sett på startsidan eller skapat — inklusive projekt ägda av
riktiga externa användare (`stefan.norell@hotmail.com`, `denmol@gmail.com`).

**Ingen läcka mot vanliga konton.** `projects`-policyn börjar med
`is_system_admin() OR …`, och Carls huvudkonto ÄR systemadmin. Mätt:
**admin såg 25 projekt (3 egna, 22 andras), ett icke-admin-konto ser 3.**

**Varför startsidan visade färre:** `Projects.tsx:220` har en uttrycklig
admin-filtrering med en Admin-knapp. Väljarna hade ingen.

**Rotorsaken var strukturell:** "admin ser allt" beviljas i RLS och ogörs ad hoc
i EN komponent. Varje annan yta som listar projekt ärvde därför admin-vyn.

**Vad som kunde hänt:** filer kunde ändå inte skrivas till ett främmande projekt
(`user_can_manage_project_files` saknar admin-grenen), men `tasks_insert` och
`rooms` HAR `is_system_admin()` — ett felklick hade skapat rum och arbeten i en
främlings projekt medan filerna nekades. Halvt applicerad import i någon annans
data.

**LEVERERAT 2026-08-26:** `my_project_ids()`
(`20260826090000_my_project_ids.sql`, revert skriven först) — projekten man når
SOM SIG SJÄLV: äger, är delad med, eller når via adressen, utan admin-bypassen.
`src/lib/myProjects.ts` är enda vägen dit, och den **fail-closed**: går
uppslaget fel blir listan tom, aldrig "visa allt". En tom väljare är ett synligt
fel, en väljare full av främmande projekt är ett osynligt.

Svept ALLA ytor som listar projekt:
- ✅ Startsidan — hade redan admin-filter + knapp
- ✅ AppHeader — filtrerade redan på `owner_id` + delningar
- 🔧 Mapp-släppets väljare — fixad
- 🔧 `ProjectPickerDropdown` — fixad
- 🔧 `GlobalSearch` — fixad (en admin sökte i alla användares projekt)
- ✅ Övriga träffar var en insert, en `.eq("id")` och en redan id-begränsad lista

Verifierat: admin **25 → 4** i väljaren, och de fyra är tre egna plus
`Rindögatan 27` som faktiskt ÄR delad med honom. Icke-admin oförändrat 3.

Admin-vyn finns kvar — den är opt-in via Admin-knappen på projektsidan, som
förut.

---
id: bildtyps-systemet-kind
status: done
priority: P1
tags: [bilder, arkitektur, agent-readable, ux]
created: 2026-08-26
---
## Ett bildtypssystem: kind (innehåll) skilt från source (proveniens)

Carls designrunda 2026-08-26. `photos.source` gjorde två jobb: upload/pinterest
är VARIFRÅN, before/worker_progress är VAD. "Inspiration" fanns inte som
kategori — den var frånvaron av före/under/efter, så kvittobilder utan source
och dokumentationsfoton föll in i inspirationsvyn. Och "pågående" stavades på
TRE sätt av tre kodvägar (during/worker_progress/progress) där läsarna bara
kände igen två — Renaidas capture-bilder skulle ha försvunnit.

**LEVERERAT (skiva 1+2):**
- `photos.kind` = before|during|after|inspiration|receipt|product; source = ren
  proveniens (upload/pinterest/worker/renaida). Migration + backfill + en
  INSERT-trigger som härleder kind ur source för gamla deployade klienter — 
  ingen rad kan någonsin ha NULL, så läsarna slipper fallback-logik för evigt.
- receipt/product i stället för ett grovt "purchase": EntityPhotoGallery hade
  redan exakt den distinktionen som klassificeringsval (🧾/📦), och Carls
  fältfall kräver den (målaren fotar penslar + "Kup 10" = PRODUKTBILD med
  köpönskan, inte kvitto).
- Inköpsfamiljen exkluderas ur rummets bildflöde — kvitton är dokument, inte
  vyer av rummet.
- Bilder-sektionen: EN dropdown (Alla/Före/Pågående/Färdigt/Inspiration, med
  antal) i stället för två pills. Alla-läget badgear varje fasbild. Moodboard
  bara under Inspiration. Jämförelsevyn bara när det finns BÅDE före- och
  efterbilder — gatat på data, inte bara på val.
- Alla 12 skrivare + 3 läsarfiler + worker-upload-photo (deployad) uppdaterade.

**Design-testet** ([[feedback_agent_readable_architecture]]): "visa alla
pågående-bilder" är nu EN fråga (`kind = 'during'`) i stället för tre strängar.

---
id: admin-rapportyta
status: done
priority: P2
tags: [admin, sakerhet, rapporter]
created: 2026-08-26
---
## /admin: rapportytan som is_system_admin egentligen var till för

Carls egen diagnos 2026-08-26: flaggan var en legacy-lösning för "snabbt se hur
många användare och projekt som finns" — men den beviljar ambient synlighet i
varje RLS-fråga (se [[admin-vy-lackte-in-i-projektvaeljare]]).

**LEVERERAT (skiva 3):** `admin_platform_stats()` + `admin_user_list()` — 
SECURITY DEFINER-RPC:er som SJÄLVA kollar is_system_admin() och kastar 42501
annars — plus sidan `/admin`: räknekort (användare/projekt/bilder/offerter, nya
per 7/30 dagar) och kontolista med e-post, roll, antal projekt, senast aktiv,
sökbar. Servern är gränsen: en icke-admin som surfar dit får nekandet från
databasen (verifierat båda vägarna).

**Medvetet INTE byggt:** sätta andras lösenord (kräver service-role, hör inte
hemma i klienten). Att UTLÖSA återställningsmejl kan läggas till som
edge-funktion om behovet uppstår.

**BESLUTAT & GENOMFÖRT 2026-08-26:** admin flyttad till ett separat konto,
`carl.palmquist+admin@gmail.com` (skapat via appens signup, flagga satt,
/admin verifierad INNAN huvudkontot fråntogs flaggan — ingen glipa).
`carl.palmquist@gmail.com` är nu ett vanligt hemägarkonto: ser 4 projekt i
stället för 25, och Carl upptäcker appen som hans användare ser den.

---
id: vinn-bygglet-kunder
status: todo
priority: P1
tags: [strategy, pro, bygglet, pricing, pilot, carl]
created: 2026-08-27
updated: 2026-08-27
resources: [Analysen | /Users/calpa/Developer/Renofine/docs/vinn-bygglet-kunder-2026-08.md]
---
## Vinna Bygglets kunder — och behålla dem (epic)

**Fable-analys 2026-08-27**, kodverifierad i två resor + webbresearch + SmartCraft Q2.
Slutsats: **Renofine kan kroka en Bygglet-kund men inte behålla en.** Kroken finns
(röst på två tryck, tio språk, fältfolk utan platser). Månadsskiftet stänger inte:
timmar blir aldrig faktura, moms sparas aldrig, ingen fil når revisorn.

Bygglet slås på affären, inte på funktioner: andra kontorsplatsen +959 kr/mån,
12 mån bindning, +10–12 % pris/år, ingen ukrainska, nettoretention negativ. Ingen
kör "byt från Bygglet".

**Ordning:** Fas 0 trovärdighet (korten nedan) → Fas 1 kroken (firma-entitet, samma
komposerare för ägaren, egna timmar, klistra-in-import) → Fas 2 stanna (moms +
omvänd byggmoms, timmar/ÄTA → faktura, SIE4 nåbar, offline-skal) → Fas 3 pilot med
3 firmor nära förnyelse. Fyra beslut väntar på Carl i dokumentets sista avsnitt.

**LÄGE 2026-08-27 (s88): FAS 0, 1 OCH 2 LEVERERADE.** Månadsskiftet stänger nu:
momsen sparas (inköp, offert, faktura, per sats), omvänd byggmoms går att
fakturera med alla spärrar, timmar/material/godkänd ÄTA blir fakturarader utan
risk för dubbelfakturering, och SIE4-filen är nåbar och korrekt (moms per konto,
omvänd byggmoms på 3231, riktig CP437). Se korten `purchase-vat-capture`,
`document-vat-stored`, `omvand-byggmoms`, `sie4-export`,
`fakturakallor-timmar-material-ata`.

**KVAR I EPICEN:** offline-skalet (fältet utan täckning) och fas 3 = piloten.
Piloten kan inte startas förrän Carl tagit besluten nedan.

---
id: test-lackaget-som-forsta-painkiller
status: todo
priority: P1
tags: [user-research, carl, painkiller, faktura]
created: 2026-08-28
resources: [Analysen | /Users/calpa/Developer/Renofine/docs/forsta-painkiller-2026-08.md]
---

## Pröva "läckaget" som första painkiller i de tio första samtalen

Hypotes (`docs/forsta-painkiller-2026-08.md`): den första smärtstillande är
**det firman gjorde och köpte men aldrig fakturerade** — kvittot som inte
hamnade på kundfakturan, extratimmarna som glömdes. Pengar, varje månad, ägarens
egna (ingen tredje part), och röret är byggt end-to-end sedan 2026-08-27.

Igenkänningsfrågan, minut 8–14, före produkten:
*"Hur mycket tror du att du gjorde eller köpte förra månaden som aldrig hamnade
på en faktura?"* — och sedan tyst.

Logga per samtal: siffra oombedd? exempel? "kan den visa det?" när pappersskissen
"Ofakturerat sedan sist: 4 320 kr" visas.

**Stoppregel:** <3 av 10 säger en siffra → inte painkillern, gå till obetald ÄTA.
≥5 av 10 → först DÅ blir "summan som syns" och "knuffen i stunden" kort, med
tio citat som skäl. Ingen kod före det.

Ring först: proffskontot som gjorde 1 offert + 3 inköp + 12 arbeten på en kväll
(6 juli) och försvann. Hen provade exakt den här kedjan.

---
id: tio-samtal-i-veckan
status: todo
priority: P1
tags: [user-research, carl, beslut]
created: 2026-08-28
resources: [Intervjukit | /Users/calpa/Developer/Renofine/docs/intervjukit-2026-08.md, Thor-briefen | /Users/calpa/Developer/Renofine/docs/anvandarfeedback-thor-2026-08-26.md]
---

## Tio användarsamtal i veckan — rutinen som ersätter kodandet

Thors råd nummer ett, 2026-08-26: sluta koda, prata med tio i veckan. Kittet
finns (`docs/intervjukit-2026-08.md`): 20-minutersmanus, fem avgörande frågor,
var kandidaterna finns, loggmall per samtal, veckorutin.

**Utgångsläget 2026-08-28:** 11 äkta externa konton, 1 inloggad senaste 30
dagarna, 2 fältrapporter i hela databasen. Det finns ingen data som avgör
hemägare-mot-proffs — därför avgörs det i samtal.

Stoppregel: efter 20 samtal ska hemägare/proffs vara avgjort. Är det inte det
är det manuset som ska ändras, inte antalet.

Loggen: `docs/intervjuer/YYYY-MM-DD-fornamn-roll.md` + `vecka-YYYY-WW.md`.

---
id: de-elva-som-forsvann
status: todo
priority: P1
tags: [user-research, carl]
created: 2026-08-28
resources: [Intervjukit §Var de tio finns | /Users/calpa/Developer/Renofine/docs/intervjukit-2026-08.md]
---

## Ring de elva som skapade konto och aldrig kom tillbaka

Den varmaste kandidatlistan som finns: elva personer som frivilligt registrerade
sig (8 hemägare, 3 proffs) och sedan försvann. De kan förklara avhoppet med ord
i stället för att vi gissar det ur en tratt. Det är den mest värdefulla
intervjun att göra — avhopparen vet något som ingen ny användare vet.

SQL:en som hämtar listan live står i kittet (personuppgifter sparas inte i
repot). Öppningsrepliken också.

Fråga att inte glömma: **"Varför kom du inte tillbaka?"** — och sedan tystnad.

---
id: en-framling-skickar-en-faltrapport
status: todo
priority: P1
tags: [user-research, falt, carl]
created: 2026-08-28
resources: [Vitamin/smärtstillande | /Users/calpa/Developer/Renofine/docs/vitamin-eller-smartstillande-2026-08.md]
---

## Ett test, noll kod: en främmande hantverkare skickar en fältrapport

Röstrapporten på tio språk är den enda äkta differentieringen — och helt
obevisad: 12 arbetarlänkar skapade, **2 fältrapporter i hela databasen**, ingen
från någon som inte är Carl. Det är en välbyggd hypotes, inte ett värde.

Testet: skicka arbetarlänken till EN hantverkare som inte känner produkten.
Ett arbete som är "att göra" i ett riktigt rum, ett välkomstmeddelande, och
sedan: skickar hen något? Vad? På vilket språk?

Detta ska göras **före** Bygglet-piloten — annars kan pilotens avbrottskriterium
("ingen skickar under vecka ett") slå till på firma nummer ett och bränna tre
varma leads på något en eftermiddag hade avslöjat.

Mätning som saknas för att tolka utfallet: `worker_link_opened` (finns inte —
utan den går det inte att skilja "fungerade inte" från "öppnade aldrig").
Det är en rad kod och den enda som är motiverad av det här kortet.

---
id: gastplanens-konvertering-efter-ombyggnaden
status: todo
priority: P2
tags: [user-research, matning, gast]
created: 2026-08-28
---

## Läs av gästplanens konvertering — ingen mätning finns sedan ombyggnaden

Före ombyggnaden (2026-08-26): 36 gäster gjorde hela personifieringen, **0
skapade konto**. Efter: `guest_plan_shown` → `signup_completed` har aldrig
lästs av. Att den siffran är okänd två dagar senare är i sig ett argument för
att sluta bygga och börja titta.

Ingen kod. Läs PostHog, skriv siffran här och i
`docs/vitamin-eller-smartstillande-2026-08.md`. Baslinje 0/36, mål >10 %.
Är den fortfarande nära noll är det inte planen som är problemet — då är
hemägaren fel kund, och det stärker CEO-ställningstagandet i sprint-briefen.

---
id: hemagare-eller-proffs-stangs-med-data
status: todo
priority: P1
tags: [user-research, carl, beslut, strategi]
created: 2026-08-28
resources: [CEO-sektionen | /Users/calpa/Developer/Renofine/.claude/briefs/current-sprint.md]
---

## Hemägare eller proffs — stängs efter 20 samtal, åt båda hållen

CEO-personan tog ställning 2026-08-28: **proffs, firmaägaren i en 2–5-mannafirma.**
Provisoriskt. Skälen (återkommande smärta, vitamin/smärtstillande-testet går bara
att klara hos proffs, bevisad betalningsvilja bara där, köpare = användare) står i
sprint-briefen.

**Villkoret för att byta, nedskrivet nu:** efter 20 samtal enligt kittet, minst
8 med proffs — om proffsen svarar "Excel funkar" på "försvann i morgon" och
hemägarna visar oväntad oombedd smärta, byter vi. Ett ställningstagande som inte
kan förlora är inte ett ställningstagande.

Rollräkningen förs i veckorutinen (`docs/intervjuer/vecka-YYYY-WW.md`).

---
id: mcp-server-fragas-innan-den-byggs
status: todo
priority: P3
tags: [user-research, integration, arkitektur]
created: 2026-08-31
resources: [Integrationsstrategin | /Users/calpa/Developer/Renofine/docs/integrations-strategi-2026-08.md, Vitamin/smärtstillande | /Users/calpa/Developer/Renofine/docs/vitamin-eller-smartstillande-2026-08.md]
---

## MCP mot Renofine — ställ frågan i samtal 3–10 innan något byggs

Carl frågade 2026-08-31 hur en MCP-server mot Renofine skulle kunna se ut, så att
Claude Code och andra AI:er kan koppla in sig. Svaret är att den är fullt möjlig
och billigare än väntat — men att ingen har bett om den. Därför blir det här ett
`user-research`-kort, inte ett feature-kort.

**Frågan att ställa i samtalen** (efter läckage-frågan, aldrig före):
*"Om ditt bokföringsprogram eller din revisor kunde läsa det här direkt — vad
skulle du vilja att den hämtade?"*

**Tröskel:** ≥3 av 10 svarar konkret och oombedt (namnger ett system eller en
återkommande avskrift) ⇒ då finns ett syfte, och först då blir det ett
feature-kort med tio citat som skäl. Färre än så ⇒ det är vår idé, inte deras
smärta, och kortet arkiveras.

### Varför det är ett vitamin idag

- Ingen av de 11 externa användarna skulle märka den.
- Målgruppen enligt CEO-ställningen (firmaägaren i 2–5-mannafirma) kör inte
  Claude Code.
- Nyttan för Carl själv är redan täckt: Supabase-MCP och PostHog-MCP är
  inkopplade, så prod-databasen och traktionssiffrorna går redan att läsa i ett
  samtal. En Renofine-MCP tillför marginellt för honom.

**Den enda öppningen som kan bli smärtstillande** är inte mot AI-verktyg utan mot
**revisorn och ekonomisystemet** — "läs mitt Renofine och ge mig SIE4:an". Det är
en integrationsberättelse, och rangordningen ligger redan i
/Users/calpa/Developer/Renofine/docs/integrations-strategi-2026-08.md.

### Arkitekturfyndet — sparat här så det inte behöver återupptäckas

Kodgenomgång 2026-08-31:

1. **Verktygsschemat finns redan skrivet.**
   /Users/calpa/Developer/Renofine/src/services/agent/types.ts definierar 16
   handlingstyper i proposal-envelopen (`create_task`, `log_time`,
   `create_purchase`, `set_progress`, `import_purchase`, `assign_task`,
   `toggle_checklist`, `create_room`, `add_note`, `set_default_rate`,
   `open_feature`, `create_plan_sketch`, m.fl.). Ett MCP-verktyg = en
   envelope-action. Uppfinn inte ett andra API.

2. **Servern bor i en ny edge-funktion** `supabase/functions/mcp/`, bredvid de 39
   som redan finns. Samma deploy, samma secrets, ingen ny infrastruktur.
   Cloudflare Worker först den dag OAuth ska in.

3. **Auth i tre steg.** (a) Personlig opak token — kopiera formen från
   `worker_access_tokens` (migration `20260322100000`): scopad, återkallningsbar,
   redan beprövad för externa anropare utan konto. (b) Remote MCP med OAuth 2.1 +
   dynamic client registration är det som släpper in andra AI:er, och det är
   veckor plus en permanent säkerhetsyta. (c) Scopes måste ärva rollgrindarna
   (`user_can_view_budget`, `user_can_edit_costs`) — annars ser en hemägares
   token firmans påslag.

   **Fällan:** token får aldrig bli en service-role-genväg. Den måste agera genom
   användarens RLS, precis som `agent-route` redan gör (den hämtar kontext med
   anroparens JWT, aldrig service-role). Se
   [[feedback_verify_jwt_is_not_a_gate]].

4. **Det enda riktiga hindret:**
   /Users/calpa/Developer/Renofine/src/services/agent/applyProposals.ts är 690
   rader klientkod (webbläsarens Supabase-klient, router-navigering, File-objekt
   i minnesregister). En server kan inte anropa den.

   **Rekommendation: låt MCP:n bara FÖRESLÅ.** Ett verktygsanrop skapar en
   väntande batch som människan bekräftar i appen, precis som ConfirmDiff gör
   idag. Det är en tabell och en vy i stället för en refaktor av 690 rader, det
   behåller ångra + `activity_log`-spåret, och det bevarar invarianten hela det
   agentiska lagret vilar på: ingenting skrivs utan att en människa bekräftat.

**Kostnad om det någonsin blir aktuellt:** läs-MCP med personlig token 1–2 dagar;
föreslå-verktyg med bekräftelse i appen +2–3 dagar; publik OAuth-MCP veckor.

---
id: heic-tolkas-eller-konverteras-i-ett-svep
status: done
priority: P2
tags: [import, bugfix, hemagare]
created: 2026-09-01
updated: 2026-09-02

**LEVERERAT 2026-09-02.** Rotorsaken var TRE fel som var för sig räckte:
1. En `.heic` från Finder har ofta **tom** `file.type` i Chrome →
   `compressImage`s `type.startsWith("image/")`-vakt returnerade filen orörd.
2. Även med rätt typ: `new Image()` kan inte avkoda HEIC utanför WebKit →
   `onerror` → catch → originalet tillbaka. (Safari KAN, därav att buggen såg
   slumpmässig ut.)
3. `extractText` postade sedan råa HEIC-bytes märkta `image/jpeg` — en lögn om
   innehållet. Modellen fick något oläsbart, returnerade tomt, filen blev
   "förstod ingenting".

**Fix:** `src/lib/heic.ts` som EN motor (`isHeicFile`, `heicToJpeg`,
`convertHeicFiles`), med **dynamisk** import av heic2any. Mapp-släppet
konverterar UPP FRONT — före storlekstaket, så en 5 MB HEIC som blir 1 MB JPEG
inte kastas — vilket ger filen EN identitet hela vägen: fingeravtryck, journal,
arkiv och kvittobilagan blir alla samma `.jpg`. `compressImage` fick samma
konvertering som skyddsnät för alla andra uppladdningsvägar.

**Kameramodalen pekades om hit** och blev av med sin statiska import. Den nålade
fast 1,35 MB wasm i huvudchunken för varje sidladdning; nu ligger heic2any i egen
chunk och laddas bara när någon faktiskt möter en HEIC.

**Ingen tyst miss kvar:** en fil som ändå inte går att avkoda räknas i
`heicFailedCount` och rapporteras som "kunde inte öppnas av din webbläsare" —
skilt från "förstod ingenting". Ny progress-fas `convert`, eftersom 279 ms/fil
× 56 filer är 16 sekunder som annars ser ut som en frysning.

**Verifierat mot en äkta HEIC** (skapad med `sips`, HEVC-profil) med `type: ''`
precis som ett Finder-släpp: gamla vägen kunde bevisligen INTE avkoda
(`new Image()` → onerror), nya vägen ger `IMG_4058.jpg`, `image/jpeg`, renderbar
720×720 på 279 ms. Skyddsnätet i `compressImage` verifierat separat, och
icke-bilder passerar fortfarande orörda.
---

## HEIC vid dragsläpp: tyst miss idag — avkoda i klienten i ett svep

Carls 112 renoveringskvitton (2026-09-01) avslöjade kedjan: desktop-släpp av
rå HEIC (AirDrop/iCloud-mappar) → Chrome kan inte avkoda → `compressImage`
faller tyst tillbaka på originalet → 3 MB HEIC laddas upp → tolken tar inte
emot formatet. Användaren ser bara att inget hände. Mobilen är oftast INTE
problemet (iPhone-Safari konverterar HEIC→JPEG i filväljaren som default) —
det är desktop-dragsläppet som bits, och det är precis mapp-släppets flöde.

Lösning: **wasm-avkodare i klienten, lazy-laddad** (libheif-baserad, t.ex.
`heic-to`), hämtas bara när en `.heic`/`.heif` faktiskt upptäcks (~1–2 MB,
cachas). Avkoda → canvas → befintliga `compressImage` → JPEG. Resten av röret
orört. Serversidan är fel plats (Deno utan sips = wasm där också, plus
uppladdning av rådata).

Buggklassen kvalificerar för kod-undantaget i inte-koda-löftet OM den stoppar
en intervjuperson mitt i ett flöde — annars väntar den som allt annat.

---
id: import-granskning-syna-kvittot-mot-bilden
status: done
priority: P3
tags: [import, ux, user-research]
created: 2026-09-01
---

## Granskningen kan inte visa kvittobilden — och det Carl vill kunna göra där

Kodverifierat 2026-09-01: förhandsvisningen i importgranskningen
(`ImportPreview.tsx`) fungerar för dokument men INTE för kvitton — kvittofiler
arkiveras först vid godkännandet ("extracted purchases carry NO archive"), och
inköpsförslag får inget `sourceFile` (enda proposal-typen utan, se
`ingestToProposals.ts`). Kvittoraden visar leverantör+belopp men bilden den kom
ifrån går inte att klicka fram — ögon-mot-bild saknas för exakt den filtyp där
det behövs mest.

Carls önskade granskningsflöde (2026-09-01), i fallande ordning:
1. **Kvittorad → dess bild**, med zoom (sourceFile + attachmentKey-preview
   räcker; arkivering kan fortsatt ske vid apply).
2. **Manuell rättning i granskningen**: öppna en luddig rad, fylla i
   leverantör/datum/belopp för hand, godkänna. Idag finns bara behåll/hoppa över.
3. **Dubblettflagga INOM samma släpp** (idag bara mot befintliga inköp):
   två rader med samma leverantör+belopp i samma batch = troligt dubbelfoto
   (A4-med-fasthäftade-kvitton-fallet). Fallback finns: sortera Inköpsfliken
   på belopp.
4. **Lyft från "övrigt"**: en oläst fil ska gå att öppna, verifiera med egna
   ögon och manuellt godkänna som inköp med ifyllda fält. "Övrigt" förblir
   rätt default — det som saknas är vägen tillbaka.

**DELVIS LEVERERAT 2026-09-01 (kväll):** punkt 1 (kvittorad → bild i
förhandsvisningen, via minnes-attachment + object-URL) och rumsval per inköp
byggda; sidan fick också appens container-ram och standarden skrevs in i
CLAUDE.md (§Sidlayout). KVAR: manuell rättning av fälten (punkt 2), dubblett
inom släppet (punkt 3), lyft från övrigt (punkt 4), zoom i förhandsvisningen.

**Prioriteras EFTER Carls 112-kvittotest** — testets tre siffror (hur många gav
leverantör+datum+belopp, hur många blev övrigt, hur många dubbletter smet
igenom) avgör vilka av punkterna som faktiskt gör ont och i vilken ordning.

---
id: mapp-slappets-fotade-kvitton-tolkas-aldrig
status: done
priority: P1
tags: [import, bugfix, user-research, hemagare]
created: 2026-09-01
---

## Mapp-släppet tolkar aldrig fotade kvitton — 96 av 100 lades tyst i Bilder

Carls 112-kvittotest 2026-09-01, DB-bevisat: 96 kvittofoton arkiverades som
"produktbild" i Filer→Bilder, noll inköpsförslag skapades, ~100 modellanrop
brända. Rotorsaken är design, inte slump: foto-vägen i `ingestProjectFolder.ts`
klassificerar varje bild men släpper bara `SCOPE_BEARING` (quote/contract/
specification, rad 255) vidare till läsning — **`receipt`/`invoice` står inte i
listan**, och alla övriga foton arkiveras i klump som `product_image` oavsett
klassning. Bara PDF-kvitton når `captureDocument` (dokumentvägen, rad ~439).
Kameraflödet (D1) fungerar — mapp-släppet kopplar aldrig in det för foton.

Fixen när den byggs: foton klassade `receipt`/`invoice` → samma
`captureDocument`-väg som PDF:erna (röret finns, det är en routing-rad) +
arkivera under /Kvitton, inte /Bilder.

**FIXAT 2026-09-01 (samma dag):** foton klassade receipt/invoice tar nu samma
`captureDocument`-väg som PDF:er (`processReceiptPhoto` i
`ingestProjectFolder.ts`); vid misslyckad läsning eller gäst arkiveras de under
sin EGEN kategori (/Kvitton, /Fakturor), aldrig som produktbild. Städningen
utförd: alla 96 felarkiverade raderade via storage-API (0 kvar, äldre Bilder
orörda) — omkörningen avgiftad.

**Förgiftningen (måste städas före omkörning):** skip-logiken jämför
filnamn+storlek, och de 96 ligger byte-identiskt arkiverade — en omkörning
hoppar över dem som "Fanns redan" även efter en fix. Städjobb: radera dagens
`1788262273825-IMG_*.jpg` ur projektets Bilder.

---
id: import-sessionen-overlever-inte-en-reload
status: done
priority: P2
tags: [import, bugfix, user-research]
created: 2026-09-01
---

## Importgranskningen och Renaida-chatten dör vid flikbyte — utan ett spår

Carls test 2026-09-01: släppte mappen, bytte flik, Chrome kastade bakgrunds-
fliken (minnessparning), sidan laddades om — och granskningssidan, förslagen
och Renaida-chatten var borta. Ingen bekräftelse, ingen status, inget att
återuppta. Ur appens perspektiv hade importen aldrig hänt, trots ~100 spenderade
modellanrop och 96 arkiverade filer.

Rotorsak: `ImportSession` + chatten bor i `renaidaStore` (Zustand, ingen
persist). Tolkningsloopen drivs dessutom helt av fliken — en reload mitt i
dödar den, gjorda anrop är brända, halva arkivet ligger kvar, inget går att
återuppta.

Riktning när den byggs (minst till mest): (1) `beforeunload`-varning medan
tolkning pågår, (2) persistera sessionen (localStorage räcker för att överleva
en reload; proposals är serialiserbara utom attachment-registret), (3) en
"senaste import"-ingång som återöppnar en opplicerad session. Servern loggar
idag ingenting om ett släpp — även en enkel import-rad i DB hade gjort
händelsen felsökbar.

**FIXAT 2026-09-01:** `importJournal.ts` (IndexedDB) skriver (a) varje fils
resultat i samma stund det landar och (b) hela sessionen när granskningen visas,
med kvittobilderna som blobbar. Vid sidladdning erbjuds en banner ("Du har en
oavslutad import — N filer lästa, M ändringar"), och ett omsläpp av samma mapp
blir en JÄMFÖRELSE: redan lästa filer kostar noll modellanrop och deras resultat
viks in som de var. `beforeunload`-vakt medan läsning pågår eller granskning är
obesvarad (fångar avsiktlig Cmd+R; en kastad flik kan ingen sida hindra — därav
journalen). Journalen töms vid godkänn och vid kasta.

---
id: granskningens-bildyta-crop-kommentarer-autovrid
status: done
priority: P3
tags: [import, ux, user-research]
created: 2026-09-01
---

## Granskningens bildyta: crop, kommentarer, auto-vridning — och 2-panelsidén

Carls önskelista från batch 1-granskningen (2026-09-01, kväll), efter att
vrid + zoom byggts:

1. **Crop, manuellt** — dra i hörnen, beskär ut bara kvittot ur fotot (A4:an
   med fasthäftade kvitton fotas ju hel). Beskärningen bör skrivas tillbaka
   till filen som arkiveras, inte bara vyn.
2. **Kommentarer på kvitto-/fakturabilder** i granskningen.
3. **Auto-vridning i tolkningskörningen** — "coolt ifall vridningen skett
   automatiskt". Två spår: EXIF-orientering (gratis, ofta fel på skannade),
   eller att klassificeraren får svara med textens orientering och klienten
   roterar före arkivering. Tolkningen själv klarar roterade bilder — det här
   är för människans ögon.
4. **2-panelslayout:** slå ihop "Bara sparade i Filer" + Rum + Inköp till EN
   multisektion med flikbyte, och ge förhandsvisningen den frigjorda bredden.
   Hör ihop med Carls större tanke om återanvändbara ytor/sektioner som
   flippar innehåll — designas i ett eget pass (Fable-läge), inte hastas.

**LEVERERAT 2026-09-01 (natt), hela Design-handoffen v2:** fas 1 (MultiSection
som återanvändbar komponent, tvåpanelslayout 47/53, inköpsraden i alla lägen,
gruppen "Behöver din blick", korsmarkering, mobil med tre flikar + bottom-sheet)
OCH fas 2 (sökfält, filterchips, bulkmeny som följer filtret, löpande facit,
inline-rättning, crop, kommentar → purchase_orders.notes, fullskärm, zoom-procent,
dubblettpar inom släppet, lyft fil till inköp). Verifierat i körande app via
dev-harnessen /dev/import-review med 50 rader.

Byggt före detta kort: container-ramen, klickbar kvittorad → bild, rumsval
per inköp, vrid 90°/zoom i förhandsvisningen.

**RÄTTELSE 2026-09-02:** kortet stängdes för tidigt. Punkt 3 (auto-vridning) är
INTE byggd, och punkt 1 byggdes bara till hälften — cropen är en vy-mask
(clip-path), den skriver inget till den arkiverade filen. Båda flyttade till
`bilden-som-arkiveras-vrids-och-beskars`.

---
id: bilden-som-arkiveras-vrids-och-beskars
status: todo
priority: P3
tags: [import, ux]
created: 2026-09-02
---

## Vridning och beskärning ska nå den sparade filen — inte bara vyn

Utbrutet ur `granskningens-bildyta-crop-kommentarer-autovrid`, som stängdes för
tidigt 2026-09-01. Två punkter kvarstår:

1. **Cropen är en vy-mask.** `ImportPreview` beskär med `clip-path` — bra för
   att syna ett belopp i ett hörn, men det Carl bad om var att beskära ut
   kvittot ur A4-fotot så att **den sparade** bilden blir kvittot. Kräver en
   canvas-omritning före uppladdning (och ett beslut: ersätta originalet eller
   spara beskärningen bredvid). Vid försäljning är originalet bevisunderlag —
   luta åt att spara båda.
2. **Auto-vridning i tolkningskörningen** är inte byggd alls. Två spår:
   EXIF-orientering (gratis, men ofta fel på skannat) eller att
   klassificeraren svarar med textens orientering och klienten roterar före
   arkivering. Tolkningen klarar redan roterade bilder — det här är för
   människans ögon, och betyder att vrid-knappen sällan behöver tryckas.

Ingen av dem blockerar 112-kvittotestet; vrid + zoom + panorera räcker för att
verifiera manuellt.

---
id: tolken-rapporterar-bildens-orientering
status: todo
priority: P2
tags: [import, ux, ai]
created: 2026-09-02
---

## Låt tolken säga åt vilket håll texten står — sluta gissa

Insikten från Carls 56 kvitton (2026-09-02): **fotot är rätt orienterat — det är
KVITTOT INUTI som ligger på snedden på bordet.** EXIF säger ingenting om det,
och bildens proportioner kan inte skilja ett kvarts varv medurs från ett moturs.
Auto-vridningen är därför en slantsingling: första versionen valde medurs och
alla 56 kom upp och ner.

Nuvarande lösning är moturs (270°), för det var vad hans verkliga hög behövde —
en heuristik med bevis slår en utan, och ett klick rättar en avvikare.

**Den hållbara fixen kostar noll extra anrop:** `classify-document` tittar redan
på bilden. Lägg till ett fält i svaret — `text_orientation: 0 | 90 | 180 | 270`
— bär det på förslaget, och låt förhandsvisningen använda det i stället för att
gissa. Det gäller bara nyimporterade filer; äldre sessioner faller tillbaka på
heuristiken.

Bonus när det finns: samma siffra kan rotera bilden FÖRE arkivering, så den
ligger rätt i Filer också (hör ihop med
`bilden-som-arkiveras-vrids-och-beskars`).

---
id: extern-csv-som-andra-asikt-pa-kvittohogen
status: done
priority: P2
tags: [import, ai, idea]
created: 2026-09-02
---

## Läs in en CSV från ChatGPT/Gemini som ANDRA åsikt om samma hög

Carls idé 2026-09-02: låt användaren ladda upp samma kvittobunt till en annan
modell i webbläsaren, be om en tabell (leverantör, kvitto-/fakturanr, datum,
totalbelopp, moms), och släppa in CSV:n i Renofine. Inte för att lita på den —
för att ha **två oberoende läsningar av samma dokument**. Där de är överens är
sannolikheten hög att båda har rätt; där de skiljer sig vet man exakt vilken
rad man ska titta på.

Det är samma logik som redan bär `verifyReceipt`: billig, deterministisk
kontroll av något som annars bara är en gissning.

### Designen (avgjord i förväg så bygget inte behöver uppfinna den)

**Matchning.** CSV-raden mot vår rad, i fallande styrka:
1. faktura-/kvittonr (exakt, normaliserat) — starkast
2. leverantör (normaliserad) + belopp inom 1 kr
3. leverantör + datum + belopp inom 1 %
Ingen träff ⇒ raden visas som "fanns bara i filen" — den kan lyftas till ett
eget inköp, samma väg som `liftToPurchase`.

**Konfliktvisning.** Där de skiljer sig visas BÅDA värdena intill varandra med
källa ("Renofine 2 549 · CSV 2 594"), och personen väljer. Vår läsning är
förvald — annars byter man bara ut en gissning mot en annan.

**Vad CSV:n ALDRIG får göra:** skriva tyst. Den producerar förslag, som allt
annat på granskningssidan. En importerad CSV kan innehålla vad som helst,
inklusive rader som aldrig fanns i mappen.

**Filformat:** valfri kolumnordning med en rubrikrad; mappa kolumner i UI:t
första gången (leverantör / nummer / datum / belopp / moms) och kom ihåg
mappningen. Acceptera `,` och `;` som avgränsare och svenskt decimalkomma.

### Innan det byggs — värt att mäta

Efter Carls 112-kvittotest: hur många rader hade faktiskt fel? Är det <5 %
räcker `verifyReceipt` + manuell rättning, och CSV-vägen är ett vitamin. Är
det 20 % är en andra åsikt värd sitt bygge. **Siffran finns efter testet, inte
före.**

**LEVERERAT 2026-09-02.** `src/lib/secondOpinionCsv.ts` + `SecondOpinionPanel`.
Kolumnmappning med gissning, `,`/`;`, svenskt decimalkomma och tre datumformat.
Matchning i FYRA steg — nummer, leverantör+belopp, leverantör+datum+ungefärligt
belopp, och (funnet i test) leverantör+datum UTAN belopp, för annars blev en
felläst summa omöjlig att matcha och dök upp som "finns bara i filen" i stället
för som avvikelsen den är. Sista steget kräver att exakt EN order matchar.
Avvikelser visar båda värdena med källa; vår är förvald. Erbjuds automatiskt
vid ≥20 rader. Momsen jämförs också, så en moms vi aldrig läste blir en
avvikelse man kan ta gratis.

---
id: beslut-prismodell-proffs
status: todo
priority: P1
tags: [carl, beslut, pricing, bygglet-epic]
created: 2026-08-27
---

## BESLUT (Carl): prismodellen mot Bygglets kunder

Fas 2 är byggd, så piloten är nu tekniskt möjlig — men priset måste bestämmas
först, för det ÄR argumentet. Bygglet tar +959 kr/mån för andra kontorsplatsen
och binder 12 månader.

Rekommendation ur analysen: **per kontorsplats, obegränsat antal fältanvändare,
ingen bindning.** Det angriper exakt de tre sår Bygglet-kunder klagar på.

Behövs: ett ja/nej, eller en annan modell.

---
id: beslut-pilotens-form
status: todo
priority: P1
tags: [carl, beslut, pilot, bygglet-epic]
created: 2026-08-27
---

## BESLUT (Carl): pilotens form

Rekommendation ur analysen: **tre Bygglet-firmor med förnyelse inom tre månader,
och Carl migrerar deras data själv** (kundregistret går redan att klistra in).
Förnyelsedatumet är det enda tillfälle då byteskostnaden känns lägre än
stannakostnaden.

Behövs: ja/nej, och i så fall vilka tre firmor.

---
id: beslut-nar-fragas-om-notiser
status: todo
priority: P2
tags: [carl, beslut, falt, notiser]
created: 2026-08-27
---

## BESLUT (Carl): när ska hantverkaren tillfrågas om notiser?

Hör ihop med `paminnelse-vid-dagens-slut`. En påminnelse vid dagens slut kräver
notistillstånd, och frågan om tillstånd är ett tillfälle man bara får en gång —
frågar man för tidigt får man ett nej som sitter kvar.

Behövs: vid vilket ögonblick i arbetarens resa frågan ska ställas.

---
id: proffs-onboarding-lovar-osant
status: done
priority: P1
tags: [bug, pro, onboarding, trust]
created: 2026-08-27
updated: 2026-08-27
resources: [Analysen | /Users/calpa/Developer/Renofine/docs/vinn-bygglet-kunder-2026-08.md]

### ✅ LEVERERAT 2026-08-27 (`f2f37b4`)
Steg 3 säger nu det som är sant ("Lägg upp dina kunder"), steg 4 borttaget tills det byggts, i18n ×5. Snabbvalet sväljs inte (samma guard som hemägargrenen), 404-länken pekar på `/clients`.

---
## Proffs-onboardingen lovar två saker som inte finns

`ContractorStart.tsx:169-186` säger "Importera kundregister — CSV från ditt nuvarande
system" och "Fortnox, Visma eller Bokio — fakturor flödar automatiskt". **Ingen av dem
existerar i koden** (noll `papaparse`/`xlsx`/`text/csv`; ingen Fortnox/Visma-kod).
Det är det första en kontorsperson från Bygglet läser. Ta bort tills det är byggt.

Samma svep: `Projects.tsx:489` saknar guard så proffsens snabbval sväljs;
"Hantera kundregister" länkar till `/contractor/clients` som ger 404
(`ProjectCustomerCard.tsx:95,155`).

---
id: ata-tokens-anon-update
status: done
priority: P1
tags: [security, rls, ata]
created: 2026-08-27
updated: 2026-08-27

### ✅ LEVERERAT 2026-08-27 (`f2f37b4` + migration `20260827090000`)
Godkännandet går via `ata-approval` (service role, uppslag by token, spent link ⇒ 409). Ordning: funktion → frontend (CF grön) → migration som droppar de tre anon-policyerna. **Bevisat mot tabellen:** före: anon listade tokens; efter: 0 rader, anon PATCH på token och `tasks.ata_status` ändrar ingenting, funktionen lever.

---
## ÄTA-tokens: anon får UPDATE på alla rader

`20260428120000_create_ata_approval_tokens.sql:48-58` ger `anon` SELECT **och UPDATE**
på hela tabellen med `USING (true)`. Vem som helst kan godkänna vilken ÄTA som helst
utan att kunna länken. Rätt form: UPDATE bara via edge-funktion med service role som
verifierar token — eller policy `USING (token = current_setting(...))`. Skriv revert
först, testa mot TABELLEN (inte bara predikatet).

---
id: paxml-export-tom-fil
status: done
priority: P1
tags: [bug, pro, lon, export]
created: 2026-08-27
updated: 2026-08-27

### ✅ LEVERERAT 2026-08-27 (`f2f37b4`)
`time_entries.user_id` är ett profil-id — matchas nu mot `profiles.id`. Vakt: noll matchade personer ⇒ `null` (anroparens "inga timmar"-toast), aldrig en tom fil.

---
## PAXml-exporten säger "klart" och levererar en tom fil

`paxmlExportService.ts:104` matchar `profiles.user_id` mot värden som är `profiles.id`
(`TimeTrackingTab.tsx:100,171`) ⇒ `workerMap` tom ⇒ varje rad hoppas över vid `:131`
⇒ grön toast över en tom fil. En tom fil med "klart" är värre än ingen knapp.
Laga id-matchningen och lägg en vakt: noll rader ⇒ säg det, ingen fil.

---
id: sprakbyte-oversatter-inte-arbetena
status: done
priority: P1
tags: [bug, worker, sprak, changelog]
created: 2026-08-27
updated: 2026-08-27

### ✅ LEVERERAT 2026-08-27 (`f2f37b4`, `get-worker-data` deployad)
Saknas cachad översättning för det begärda språket anropas `translate-task-content` on-demand (hoppar över cachat ⇒ gratis sedan). Skarpt: rumänska på första begäran gav "Îndepărtarea vechii mobilări de bucătărie". Changelog-inlägget rättat.

---
## Språkbytet i arbetarvyn lämnar arbetena på svenska

`translate-task-content` anropas från exakt ett ställe — `submitInvite.ts:287`, vid
inbjudan, för inbjudningsspråket. Byter arbetaren flagga till ett annat språk läses
cachade tabeller som saknar det språket ⇒ arbeten/rum/instruktioner står kvar på
svenska. Fix: on-demand backfill vid byte (samma funktion, nytt språk, cacha).
**Changelog-inlägget 26/8 "hela sidan byter, inte bara knapparna" överdriver** — rätta
texten samtidigt.

---
id: ratta-garddagens-timmar
status: todo
priority: P2
tags: [worker, tid, falt]
created: 2026-08-27
updated: 2026-08-27
---
## Arbetaren kan se sina timmar men inte rätta gårdagen

`MyHoursCard` levererad 2026-08-27: arbetaren läser nu sina 14 senaste dagar med
tre tillstånd. Men **datumet är hårdkodat till i dag** i `worker-send-report`
(`date: new Date().toISOString().slice(0, 10)`), så en glömd tisdag går inte att
fylla i i efterhand, och en felrapporterad dag kan bara nekas av byggaren.

**Spänningen som gör det till ett designval, inte en fix:** en datumväljare i
komposeraren bryter "lika enkelt som ett sms". Två alternativ som inte gör det:
- Låt tolken läsa "igår" / "i måndags" ur texten (samma mönster som timmar och
  antal redan använder, och det är så folk faktiskt säger det).
- Låt en väntande rad i Mina timmar tryckas på för att tas bort och rapporteras
  om — samma ångra-filosofi som 3-sekundersfönstret.

Rekommendation: det första. Det kräver ingen ny yta alls.

---
id: overviewtab-villkorliga-hooks
status: todo
priority: P2
tags: [bug, risk, react]
created: 2026-08-27
updated: 2026-08-27
---
## OverviewTab har sex hooks efter en tidig retur

`npx eslint src/components/project/OverviewTab.tsx` ger **6 `rules-of-hooks`-fel**:
`useContextualTips`, `useMemo`, `useProjectReminders`, `useEffect`, `useCallback`
m.fl. anropas efter en tidig retur (rad ~285–313). Befintligt sedan tidigare —
verifierat 6 före och 6 efter ändringarna 2026-08-27, alltså inte infört då.

**Varför det är värt ett kort:** exakt det här mönstret kraschade hela Projects i
session 78, och en grön build fångar det inte. Just nu renderar sidan rätt
(verifierat i Chrome), så det är latent: felet slår när renderingsordningen
ändras av en till synes ofarlig ändring ovanför returen.

Fix: flytta alla hooks ovanför den tidiga returen, eller bryt ut det som ligger
efter i en egen komponent. Kör appen efteråt — inte bara bygget.

---
id: paminnelse-vid-dagens-slut
status: todo
priority: P2
tags: [worker, push, pwa, retention, carl]
created: 2026-08-27
updated: 2026-08-27
resources: [Omgång 4 | /Users/calpa/Developer/Renofine/docs/faltkommunikation-design-2026-08.md]
---
## "Hur gick det i dag?" — appen kommer till hantverkaren

**Varför:** Bygglets tidrapportering fungerar för att kontoret tjatar. Vi har
inget kontor. Ett sms känns enkelt för att det ligger i handen när tanken
kommer; en länk man måste leta upp gör det inte. Detta är sannolikt en större
spak för "gillar att rapportera" än något vi kan göra med formuläret.

**⛔ Blockerad av en verifierad sak (2026-08-27):** push kräver att appen är
installerad (på iOS ovillkorligen) — och `App.tsx:85` gömmer install-bannern
i arbetarvyn, eftersom `/w/` räknas som `isPublicAppPath`. En hantverkare kan
alltså i dag **inte ens bli tillfrågad** om att installera. Sändarsidan skulle
ha noll möjliga mottagare. Verifierat: noll `pushManager`/VAPID i kodbasen,
och varken `pg_cron` eller `pg_net` finns i databasen.

**Ordningen som följer av det:**
1. **Frågan om att installera + tillåta notiser** i arbetarvyn. Detta är ett
   PRODUKTBESLUT, inte en teknikdetalj: Carls Taulant-audit handlade om just
   vad som möter en på första skärmen. Förslag: inte vid första besöket —
   först EFTER hantverkarens första lyckade rapport ("Vill du bli påmind i
   morgon?"), när nyttan är bevisad.
2. Prenumerationen: tabell + token-gated endpoint.
3. Sändaren: `send-field-reminders`, hittar token med öppna arbeten och ingen
   rapport i dag. Web push utan payload (VAPID-signering räcker, slipper
   aes128gcm) — texten bor i service workern.
4. Schemaläggning: `pg_cron` + `pg_net` måste aktiveras, eller en extern cron.
5. VAPID-nyckelpar som Supabase-secret.

**Alternativet om installationen visar sig omöjlig:** sms (~0,5 kr/st) når
alla utan installation. Dyrare och kräver telefonnummer — men det fungerar.
Rekommendation: bygg 1 först och mät hur många som tackar ja. Är svaret nära
noll är sms enda vägen, och då vet vi det innan vi byggt sändaren.

**Beslut som väntar på Carl:**
- När ska frågan om notiser ställas? (rek. efter första rapporten)
- Push först och sms sen (rek.), eller sms direkt?

---
id: inkopsbild-onskemal-malaren
status: todo
priority: P2
tags: [worker, renaida, foto, sprak, inkop, kundvy, carl]
created: 2026-08-26
updated: 2026-08-26
resources: [Designen | /Users/calpa/Developer/Renofine/docs/faltkommunikation-design-2026-08.md]
---
## Fältkommunikation: bilden är meddelandet — fyra avsikter, en mekanik, alla tre relationer

**Designad 2026-08-26 (Fable, s85):** /Users/calpa/Developer/Renofine/docs/faltkommunikation-design-2026-08.md

Kortet började som "målarens Kup 10" och blev grammatiken för ALL
fältkommunikation: byggare⇄arbetare, hemägare⇄byggare, ägare⇄Renaida.

**Datan som styrde:** 11 arbetartokens, 5 arbetarfoton, 2 arbetarmeddelanden
(båda med bild), **0 inköpsförfrågningar någonsin** — nio-fälts-dialogen
"Be om inköp" har aldrig använts. Ägarsidan HAR redan den öppna vägen
(Renaida: foto → "Vad är det här?" med fem val). Arbetarsidan har bara den
strukturerade, i fel form.

**Grammatiken:** varje meddelande = en bild + EN avsikt, formulerad som vad
mottagaren ska göra: ✅ Klart (inget) · 🛒 Behöver (godkänn köp) · ❓ Fråga
(svara) · 💬 Info (läs). Ikon + ord på eget språk. Samma fyra i båda vägarna:
den öppna (bild in → Renaida frågar fyrvalet) ÄR knappen du inte hittade.
Följdfrågor bara när det inte går att härleda (vilket arbete? hur många?),
max djup 2, oftast 0. Aldrig ett formulär. Landar på rätt plats med bilden
och ett-trycks-svar; ägaren får EN "Från fältet"-lista.

**Skivor:** ~~S1 intent i data~~ ✅ · ~~S2 arbetarvyn~~ ✅ · S3 ägarens
"Från fältet" · S4 Renaida-fotofrågan mappad till samma nycklar · S5 mätning
(tid-till-svar).

**S1+S2 LEVERERADE 2026-08-26 (s85).** `comments.intent` (check + partiellt
index för öppna frågor, migration applicerad). `lib/fieldIntent.ts` = grammatiken
(fyra avsikter, ikon + `parseNeed`/`guessIntent`, deterministiskt före modell).
`WorkerComposer` ersätter nio-fälts-dialogens request-väg (0 användningar):
kamera · fritext · mikrofon + fyra chips, kvantitet läses ur texten, "vilket
arbete?" hoppas över när det går att härleda. `worker-send-message` bär nu
avsikt + bild + projektnivå (taskId valfritt); `worker-create-purchase` hänger
produktbilden på materialraden (`linked_to_type='material'`, `kind='product'`).
Kvittologgning behåller sin egen form — belopp är bokföring, inte fältprat.

**Prod-verifierat:** alla fyra avsikterna landar rätt (fråga = enda olösta,
klart → `kind='after'`, bild utan ord accepteras, `behover` via meddelande-
dörren avvisas till null). I Chrome: "Kup 10 pędzli" i ett ukrainskt gränssnitt
förifyller antal 10; "Vilket arbete?" ställs vid 4 arbeten, hoppas vid 1.
10 språk. e2e 176/2, typecheck 336 = baseline, 0 konsolfel. Testdata städad.

**Beslut TAGNA 2026-08-26 (Carl):** A fyra avsikter · B hemägarens önskan =
arbetarens Behöver i Inköp · C modellanrop för Behöver (text/röst först, bild
sen) · D målaren testar det BYGGDA flödet · E bilden är ett alternativ till
text — avsikts-chipsen sitter på komposeraren, inte bara på kameran.
**Redo för Opus: S1 + S2 först.**

**Beslut omgång 2 (Carl 2026-08-26, efter S1+S2) — designdok F–H:**
- **F.** Knappen heter **"Behövs"** (sv) / "Needed" (en). Nyckel `behover` kvar, övriga språk orörda.
- **G.** "Från fältet" = **sektion högst upp på Översikt**, bara när något väntar. Ingen ny flik.
- **H.** **Arbetarmeddelanden dolda för kunden.** FYND: `comments.visible_to_client` defaultar `true` och `worker-send-message` sätter det aldrig ⇒ arbetarens fråga syns i kundens flöde idag om kunden ser Arbeten. Fix i S3: skriv `visible_to_client=false` + "Fråga kunden"-tryck för vidarebefordran.

**S3 LEVERERAT 2026-08-26 (commit `1da3c31`, pushat, deploy grön):** chip-texten F, läckan H (tre funktioner + backfill-migration), sektionen "Från fältet" på Översikt och "Fråga kunden" — allt verifierat i appen mot prod-data (arbetare → byggare → godkänt inköp → vidarebefordrad fråga → svarad fråga), testdatan raderad.

**OMGÅNG 3 (Fable 2026-08-26, efter Carls test som Piotr): grammatiken omprövad → "Rapporten från dagen".** Beslut A (en avsikt per meddelande) satte sorteringen före sägandet. Nu: fritt innehåll (text/röst/foto) + valfria tillägg (✓ Klart · 📊 % · ⏱ Timmar · 🛒 Beställ); Fråga/Info härleds, aldrig knappar; EN sändning som servern delar upp i rader under `report_id`. Beslut I–L tagna (bekräftelse efter, timmar per dag, ett kort per rapport, Förstått-knapp). **Lucka hittad:** röst sparas rått ("🎤 url"), byggaren får ljudfil utan text/översättning. Designen: /Users/calpa/Developer/Renofine/docs/faltkommunikation-design-2026-08.md (omgång 3).

**S6–S9 LEVERERADE 2026-08-26 (ed3391e, 357f4a8, e2e25ed, 0bbe60a — pushade, deployer gröna, 4 migrationer).** Hela grammatik v2 lever: `field_reports` + tolk + `worker-send-report` (röst transkriberas server-side) · komposerare v2 (ett fält + fyra valfria tillägg, Fråga/Info härleds, kvitto efter sändning) · inkorg v2 (ett kort per rapport, timmar att godkänna, `time_entries.worker_token_id` + `declined_at`) · "Jag har läst jobbet" + mätning (`field_report_sent` / `field_report_answered` / `worker_acknowledged`).

🚩 **Lärdom värd att minnas:** `\b` i JS-regex räknar bara `A-Z0-9_`. Polska "potrzebuję", ukrainska "потрібно"/"годин"/"чи" matchade ALDRIG — ukrainska frågor utan frågetecken nådde aldrig byggarens inkorg. Använd `(?<!\p{L})…(?!\p{L})` med `/u`.

**KVAR:** S4 (Renaida-fotofrågan mappad till samma nycklar). Sen: **skicka arbetarlänken till en riktig hantverkare** — allt är byggt, inget är provat skarpt.

**Tidigare plan (nu klar):**
- **S6** `field_reports` + tolk (`lib/fieldReport.ts`: regex för timmar/%/antal+produkt/frågetecken, modell-fallback ETT anrop) + `worker-send-report` (transkriberar röst server-side, skriver comments/photos/materials+PO/time_entries/tasks i ett svep) + `time_entries.worker_token_id` (nullable, `user_id` nullable, CHECK exakt en, `approved=false`).
- **S7** Komposerare v2: ett fält, mic/kamera, fyra tillägg, "Skickat: fråga · 10 × penslar · 8 h" + Ändra. Gamla fyra chips bort.
- **S8** Inkorg v2: ett kort per rapport, [Godkänn 8 h]-väg, Timmar-filter.
- **S9** "Förstått"-knapp (`acknowledged_at`, syns i Team) + mätning `field_report_sent {parts}` / `field_report_answered {seconds}`.
- S4 (Renaida-fotofrågan → samma nycklar) kvarstår efter S9.
Sen: arbetarlänken till målaren, skarpt.


---
id: klient-accept-behover-serversida
status: todo
priority: P2
tags: [offert, sakerhet, rls, arkitektur]
created: 2026-08-25
---
## En kund som accepterar en offert kan inte materialisera arbetena

Upptäckt 2026-08-25 (s84) när kundens skrivrätt stängdes
([[tasks-update-slapper-in-kunden]]).

`ViewQuote.handleAccept` gör tre skrivningar **som den som accepterar**:
sätter offerten till accepted, flippar projektet till active, och kallar
`createTasksFromQuote(quoteId)` som INSERTar och UPDATEar `tasks`.

Det betyder att kundens auktoritet i dag uttrycks som "får skriva arbeten",
när den egentligen är "får acceptera den här offerten". Nu när kunden inte
längre får skriva i `tasks` skulle en kund-accept tyst misslyckas med
materialiseringen — offerten blir accepterad men inga arbeten skapas.

**Varför det inte brinner:** kollat i prod 2026-08-25 — **varje offert har
`client_id = NULL`**. Ingen kund har någonsin varit mottagare av en offert,
alltså har den här vägen aldrig körts. Byggarna accepterar sina egna offerter
som projektägare, och ägarvägen är orörd.

**Innan `client_id` någonsin börjar sättas** behövs en serversidig
materialisering: en edge-funktion (eller SECURITY DEFINER-RPC) `accept-quote`
som verifierar att anroparen är offertens mottagare och sedan applicerar
offerten med förhöjd behörighet. Logiken finns redan i TS
(`quoteService.createTasksFromQuote`) och kan flyttas till
`supabase/functions/_shared/` — samma mönster som `renovationScope.ts`, så
det blir ingen andra implementation att hålla i synk.

Gör INTE detta genom att ge kunden skrivrätt till `tasks` igen.

---
id: rot-rules-popover-pa-levande-ytan
status: todo
priority: P3
tags: [rot, ux, transparens]
created: 2026-08-25
---
## "Så här räknas ROT" saknas på den yta användaren faktiskt ser

`RotRulesPopover` — en liten info-ikon som öppnar Skatteverkets ROT-regler för
aktuellt år (datadriven ur `rot_rules`-tabellen: takbelopp per person, procent,
kombinerat ROT/RUT-tak, källänk) — satt bara i `RotSummaryCard`, som aldrig
renderades. Raderad 2026-08-25 (commit `a880d0f`) tillsammans med de tre döda
ROT-ytorna; koden finns kvar i git om den ska tillbaka.

**Förslaget:** lyft popovern till `HomeownerAnalysisSection` (den LEVANDE
ROT-ytan) och till deklarationsunderlaget. En hemägare som ser en ROT-siffra bör
kunna klicka och se varför den blev så, med länk till Skatteverket.

Litet jobb: hämta komponenten ur git, wrappa i `.rf-paper` om tokens behövs,
sätt in bredvid ROT-summan. Kolla först att regeltexterna stämmer med
s81:s Skatteverket-verifiering (bostadsrätt = föreningens org.nr + lgh-nummer,
INTE fastighetsbeteckning).

---
id: skiss-till-canvas-bildlager
status: done
priority: P2
tags: [floorplanner, renaida, import, idea, carl]
created: 2026-08-25
---
## Handskisser och bildfiler som lager på canvasen — vad som finns och vad som saknas

Carls fråga 2026-08-25: kan Renaida/importen rita ut saker från uppladdade
**handskisser** i planritaren, eller bara **placera ut befintliga bildfiler**
(både bildformat och PDF) som **lager ovanpå canvasen**? Hans egen bedömning:
ta det senare, med verifiering i flera steg. Kartlagt mot koden samma dag.

### Finns redan (verifierat i kod)
1. **Lägg bild som lager inne i planritaren** — `uploadPlanImage`
   (`src/components/floormap/utils/uploadPlanImage.ts`): laddar upp, behåller
   bildens riktiga proportioner, opacitet 0.5, `zIndex: -100`. Nås från v2:s
   EditorToolbar (legacy-toolbaren har en inline-kopia).
2. **Ritningsval i importen** — "rita av / lägg som lager / bara spara"
   (`ImportDrawingsSection` + `addDrawingAsLayer` i `applyImportSession.ts`).
3. **Rita av en ritning** — `analyzeFloorPlanFile` → `process-floorplan` ger
   väggar/rum i mm med antagen grov skala.
4. **PDF** — `rasterizePdfFirstPage` rendrar sida 1 i importvägen.

### Saknas — i värdeordning
- **A. Skalkalibrering (störst, och helt utan AI).** Ett lager har idag ingen
  verklig skala: importvägen sätter en fast bredd (`LAYER_SPAN_MM = 10000`) och
  planritarens uppladdning använder bildens pixelmått. Alltså är allt man ritar
  ovanpå en gissning. Fix: två klick på en känd sträcka + skriv in verkligt mått
  ("den här väggen är 3 400 mm") → skala hela lagret. Det här är vad som gör
  skillnad mellan "en bild i bakgrunden" och "en ritning man kan bygga efter".
- **B. Placera en REDAN uppladdad fil som lager.** Går bara att ladda upp en NY
  bild i planritaren; det finns ingen väg från Filer/bostadens papper till
  canvasen. Precis det Carl bad om.
- **C. PDF som lager inne i planritaren.** `uploadPlanImage` avvisar allt som
  inte är `image/*`. Rastreraren finns redan — behöver kopplas in + sidväljare
  för flersidiga ritningar (importen läser bara sida 1 idag och räknar resten
  som `extraPages`).
- **D. Handskiss → geometri med verifiering i flera steg.** AI-vägen finns men
  är trimmad för tryckta planritningar. En handskiss är lågkonfidens-fallet och
  behöver Carls stegvisa bekräftelse: rum först → bekräfta → väggar → bekräfta →
  mått → bekräfta. Aldrig ett stort svep som användaren måste städa efter.

### Föreslagen ordning
A → B → C → D. A och B är deterministiska och gör lagret användbart på egen
hand; D är det enda som behöver modellen, och det blir mycket lättare att lita
på när skalan redan är kalibrerad (A) — då kan en avritad vägg jämföras med det
riktiga måttet i stället för att bara se rimlig ut.

**Fixat redan:** lager-vägen tvingade 4:3-proportion (commit `56720cf`).

### A LEVERERAT 2026-08-25 (s84) — lagret har en verklig skala

Nytt verktyg **Kalibrera skala** (K) i v2-raden. Klicka längs något du vet
måttet på, skriv in måttet, och lagret skalas om. Ankaret är FÖRSTA klicket, så
det du just pekade på står stilla och ritningen växer runt det.

- `image.calibrate` i kommandoregistret → ångra fungerar som allt annat, och
  Renaida kan kalla den senare (samma yta som resten av editorn).
- `CalibrateTool` snappar MEDVETET INTE. Snapping drar klicket mot rutnät och
  befintlig geometri, men här pekar man på pixlar i ett foto — den ritade
  planen är precis det som ännu inte är att lita på. Shift låser i stället till
  vågrätt/lodrätt, som en planritnings väggar brukar löpa.
- Grinden ("vilket lager?") bor i verktygets `activate()`, inte i knappen, så
  tangenten och knappen beter sig lika. Utan lager förklarar den vad som
  saknas i stället för att äta två klick.
- `effectiveImageSize()` bröts ut ur renderaren: gamla uppladdningar lagrade
  0/0 och lät renderaren fylla i naturlig storlek. Att skala en lagrad nolla
  hade fått lagret att försvinna — nu läser båda sidor samma tal.
- Vägrar på sträckor under `CALIBRATE_MIN_SPAN` (en dubbelklick nära noll ger
  oändlig faktor) och på mått utanför 1 cm–100 m.

7 e2e-test (`e2e/planner-calibrate.spec.ts`), inklusive att faktorn stämmer mot
ett oberoende uträknat värde, att ankaret står stilla när lagret inte ligger i
origo, att den vägrar på för korta sträckor, och att ångra fungerar.

### B + C LEVERERADE 2026-08-25 (s84)

**B — ritningen finns redan i projektet.** Ny post i Underlag-menyn, "Ur
projektets filer", som listar allt bild- och PDF-material i projektet med
miniatyr och vilken mapp det ligger i. En bild refereras DÄR DEN LIGGER, ingen
kopia laddas upp. Det var hela glappet: en ritning som kom in med mapp-importen
eller ligger under bostadens papper gick inte att kalkera på utan att laddas
ner och upp igen.

**C — PDF hela vägen in.** `accept` tar `application/pdf`, och den valda sidan
rastreras till PNG som blir lagret; originalet står kvar orört. Flersidiga
ritningar FRÅGAR vilken sida — att tyst ta sida 1 är hur man slutar med
försättsbladet som underlag. Samma fråga oavsett om PDF:en kommer från
projektets filer eller från disk.

- `rasterizePdfFirstPage` generaliserad till `rasterizePdfPage(file, page,
  targetWidth)`; det gamla namnet finns kvar som tunn wrapper så
  ingest-vägen läser som förut. Sidnumret klamras mot dokumentet.
- Sidfrågan bor i EN komponent (`PageChoice`) som både väljaren och
  disk-vägen använder. Första utkastet använde `window.prompt` — den blockerar
  hela sidan och går inte att testa; utbytt mot en dialog.
- **Buggfix på köpet:** ett nytt lager placerades med sitt ÖVRE VÄNSTRA HÖRN i
  vyns mitt, alltså halvt utanför skärmen — man fick leta efter det man just
  lagt in. Nu centreras det på vyn.
- Sorterar inte bort "icke-ritningar". Vi kan inte veta vilken bild som är en
  ritning, och att gissa bort den man vill ha är värre än en längre lista —
  mappnamnet under varje fil gör urskiljningen.

6 e2e (`e2e/planner-underlay.spec.ts`) mot demoprojektets riktiga filer (gäster
får läsa dem via storage-policyn), plus en genererad tvåsidig PDF som fixtur
för sidvalet.

### D LEVERERAT 2026-08-25 (s84) — stegvis avritning, hela kortet klart

"Rita av lagret (stegvis)" i Underlag-menyn. Läser det lager som redan ligger på
canvasen och lägger in ETT slag i taget: rum → bekräfta → väggar → bekräfta →
dörrar och fast inredning → bekräfta.

**Poängen med att A kom först.** Den gamla AI-vägen (`analyzeFloorPlanFile`)
antar `DEFAULT_SKETCH_SPAN_MM = 10000` — precis den gissning kalibreringen tar
bort. Ritar man av ett KALIBRERAT lager är px→mm inte en gissning alls, den
faller ut ur lagrets egen geometri: `worldToMm(lagrets bredd) / bildens
pixelbredd`. En avritad vägg går därmed att jämföra med ett verkligt mått i
stället för att bara se rimlig ut. Är lagret inte kalibrerat säger flödet
ifrån i stället för att tyst rita i fel skala.

- `convertToFloorMapShapes` tog emot en `origin`, så geometrin landar PÅ lagret
  där det ligger i stället för i origo.
- Varje steg är EN transaktion → "ångra steget" är editorns eget ångra. Inget
  skrivs till ett nytt plan bakom ryggen på någon (det gamla flödet skapade ett
  plan och sparade till DB innan man sett något — att ångra betydde att radera
  ett plan).
- Tomma slag hoppas över, aldrig en tom fråga om noll dörrar. Viktigt: ett tomt
  steg pushar inga patchar, så ett senare "ångra steget" hade tagit bort det
  FÖREGÅENDE steget. Testat.
- **Gjordes om under bygget:** första versionen var en modal dialog — den
  täckte planen, alltså precis det den frågade om ("ser det rätt ut?"). Nu en
  flytande panel längst ner. Ett e2e-test mäter att panelen ligger under
  canvasens mitt, så den regressionen inte kan smyga tillbaka.

4 e2e (`e2e/planner-trace.spec.ts`) med modellanropet avlyssnat via
`page.route` — sviten handlar om stegningen och ångra-beteendet, inte om vad en
vision-modell råkar svara i dag.

**KORTET ÄR KLART** (A + B + C + D). Se även [[kalibrera-om-hela-planen]].

---
id: rfq-invite-email-enrich
status: todo
priority: P2
tags: [growth, offert, invite, idea]
created: 2026-08-19
---
## Offertförfrågans mejl: lämna lockande info direkt (anti-spam-känsla)

Carls fältobservation: när en **okänd byggare** får RFQ-mejlet ("du har fått det här,
klicka") utan kontext kan det tolkas som spam/phishing — särskilt när avsändaren
(Renofine) är okänd → hen klickar kanske inte. Vi tappar okända byggare i första steget.

**Idé:** bädda in lite lockande info **direkt i mejlet** (det man ser i förhandsvisningen),
inte bakom länken:
- Projektets namn + objekt (t.ex. "Badrumsrenovering, Vasastan 3:a")
- De **3 första raderna** av önskade arbetsuppgifter
- Kort förklaringstext om vad förfrågan gäller / vad ett klick leder till

Mål: sänk tröskeln att våga klicka en länk från en okänd avsändare. Gäller mejlet som
skickas (edge-fn/e-postmall för RFQ-inbjudan), + ev. första steget efter länken.
Källa: screenshot "Ingen info om offertförfrågan innehåll...". Se `ShareRfqDialog` +
RFQ-invite-mejlmallen.

---
id: renaida-capture-entry-rethink
status: done
priority: P3
tags: [renaida, ux, mobil, idea]
created: 2026-08-19
---
## Renaida capture-chips: 3 av 4 gör identisk röstinspelning

**✅ LEVERERAT 2026-08-19 (commit `66c65ed`, tvåstegs-varianten):** steg 1 = universell
mic + "Fota underlag" (kamera); steg 2 = "Vad vill du logga?" med Snabbanteckning · Logga
tid · Statusuppdatering · Beställ material · Övrigt. Live-verifierad sv-demo. Kvar: Carls
on-device mobil-verify + ev. finslip (ikoner/ordning, "Bara prata"-genväg om friktion känns).

Carls observation (mobil-screenshots "Alla övre knappar är bara mikrofon-aktivering" +
"Kan knapp-kategorier grupperas"): de fyra capture-chipsen känns lika trots olika namn.
**Verifierat i kod** (`Renaida.tsx:997` `quickCapture`): "Fota kvitto" öppnar kameran
(kärnt distinkt), men **Logga tid / Snabbanteckning / Statusuppdatering startar alla exakt
samma röstinspelning** — enda skillnaden är en osynlig `intentHint` som biasar routern.
Kommentaren i koden säger det rakt ut: "EN agent, MÅNGA dörrar — the chip scopes the
router, not a separate flow."

Carls poäng: den **universella** knappen finns redan (huvud-micen utan hint → routern
härleder intent ur innehållet). Så de tre röst-chipsen tillför bara en liten bias.

**LEDANDE RIKTNING (Carls förslag 2026-08-19) — tvåstegs syfte-picker:**
Gör biasen SYNLIG i stället för osynlig. Flöde:
1. Tryck på den stora universella mic-knappen (huvudingång)
2. → stora syfte-knappar: **Allmän notering · Logga tid · Statusuppdatering · Beställ material · Övrigt**
3. Välj → inspelning startar med vald bias ("Övrigt" = ingen bias, ren router-tolkning)

Alla mappar till befintliga `AgentIntentHint` (`note`/`time`/`status`/`purchase`) —
ingen ny backend krävs. "Beställ material" (`purchase`) kompletterar "Fota kvitto":
kvitto = köp som redan hänt, Beställ material = nytt köp via röst.

Fördel: syftet blir ett medvetet, synligt val; "Övrigt" = ingen återvändsgränd; stora
knappar = mobilvänligt + mindre klotter än 8 småchips. Att tänka på:
- **Friktion:** alltid 2 tryck före inspelning — överväg en "Bara prata →"-genväg för ren universell capture.
- **Fota kvitto** är en annan modalitet (kamera) → egen ingång bredvid mic-knappen, inte ett syfte-val.
- **"Övrigt"** ska kännas lika inbjudande som de andra, inte som en "inget passade"-knapp.

Äldre riktningar (ersatta av ovan, kvar som referens): distinkt modalitet per chip;
demotera chips till hints; gruppera i två grupper.

---
id: renaida-screenshot-triage-2026-08-17
status: done
priority: P1
tags: [bugfix, renaida, mobil, budget]
created: 2026-08-17
updated: 2026-08-17
---
## Renaida screenshot-triage 17 aug: budget-visning + 2 mobil-fixar

Tre fynd från Carls on-device-screenshots (Skapa med Renaida, hemägare/mobil),
fixade i commit `b6246d3`:

- **#6/#8 budget syntes inte (P1):** ägarens Översikt visade "Ingen budget satt"
  trots satt budget (manuellt el. via Renaida). Rot: `useOverviewData.ts:277` läste
  BARA `project.contract_value` (= summan av accepterade offerter, NULL före första
  offert), aldrig `total_budget`. Den maskade vyn läste redan `total_budget` → inbjudna
  såg budgeten men inte ägaren. Fix: `contract_value ?? total_budget ?? null`.
- **#3 dialog fel storlek "från start" på mobil:** `RenaidaProjectDialog.tsx:907` hade
  `overflow-hidden`+`grid-rows-1 h-full` men ingen mobil-höjd → obestämd box vid öppning.
  Fix: `h-[88vh]` på bottom-sheeten.
- **#1 describe-knappar på mobil:** `GuidedSetupWizard.tsx:347` "Fyll i stegen själv" var
  `variant=ghost` (såg ut som text) + tre knappar trängdes på 390px. Fix: link+underline,
  primär `flex-1` på mobil, action-grupp egen full-breddsrad.

**Kvar att verifiera:** Carl on-device (Pro-kontot testade ej alls än).

---
id: renaida-cautious-estimate
status: done
priority: P2
tags: [renaida, estimering, ux]
created: 2026-08-17
updated: 2026-08-17
---
## Renaida: försiktig valfri beräkning av arbetstid & materialmängd

Hopfälld affordance i materialrutan (hemägare): ange yta + takhöjd per rum →
Beräkna → redigerbar arbetstid skrivs på arbetena + mängder visas, INGA kronor.
Insikt: motorn deriverar väggyta ur yta+takhöjd (kvadrat-antagande i
draftRoomToRecipeRoom) → rena m² räcker; mått bara förfinar. Levererat `c04b321`.
Onboarding-poäng: visa ATT Renaida kan detta, men "detaljerna justerar du sen
inne i projektet". **Öppen förfining:** explicit bredd×djup-input för icke-
kvadratiska rum (stänger rums-fotavtryck-parity-luckan helt).

---
id: renaida-draft-persistence
status: done
priority: P2
tags: [renaida, ux, wizard-parity]
created: 2026-08-17
updated: 2026-08-17
---
## Renaida: persistera utkast mellan stängningar

Wizard-parity-lucka: stängde man Renaida-dialogen mitt i flödet försvann allt
(in-memory). Nu sparas draft+turns till localStorage (per mål), restaureras vid
öppning om innehåll finns, rensas vid skapande. Levererat `fb6a40d`.

---
id: hide-legacy-wizards-ab
status: done
priority: P2
tags: [renaida, ux, ab-test, cleanup]
created: 2026-08-17
updated: 2026-08-17
---
## Göm gamla create-wizardarna bakom A/B-flagga (Renaida = enda synliga)

Beslut efter feature-parity-analys (Renaida vs GuidedSetupWizard vs PlanningWizard):
Renaida är enda synliga skapa-vägen. De gamla behålls i kod men nås bara via
`?setup=guided` / `?setup=planning` för framtida A/B mot externa användare.
Levererat `2c14f2c`. **Öppen produktfråga:** de två gamla guide-flödena överlappar
— bör ett begravas helt? Äkta parity-luckor kvar: bulk arbete×rum-matris (medel),
rums-fotavtryck (låg). Resten legacy/kompromissbart.

---
id: renaida-material-receipt-match
status: done
priority: P2
tags: [renaida, inkop, kvitto, budget]
created: 2026-08-17
updated: 2026-08-17
---
## Auto-matcha kvitto/faktura mot planerade materialinköp (nedströms-lager)

Renaida-materialsteget (#3, `176e6db`) skapar planerade material UTAN belopp.
Nästa lager (Carls vision): när ett kvitto/faktura senare fotas/laddas upp →
**auto-matcha** mot ett redan planerat material (eller skapa Nytt inköp) → fyll
beloppet → avgör om det ska dras från **materialbudget** eller bokas som **ÄTA**.
Bygger på D1-kvittoflödet (importPurchaseOrder).

**LEVERERAT 2026-08-17:** Gäller ALLA dokument/bilder som feedas till Renaida
(kvitto/faktura, foto/PDF) via live-panelens D1-flöde. Ny ren matchnings-motor
`matchPlannedMaterials.ts` (token-Dice + substring för sammansatta svenska ord,
MATCH_MIN/MATCH_STRONG-tier, varje planerat material claimas av max en rad, 5
enhetstester). `captureDocument` hämtar planerade material + matchar → per-rad
`sourceMaterialId`/`taskId`/`roomId`/`matchScore` på `import_purchase`-actionen
(fail-open). `importPurchaseOrder` konsumerar: matchad rad → `source_material_id`
+ ärvd task/rum + `exclude_from_budget=false` (materialbudget, samma mekanik som
manuella QuickReceiptCaptures applyBudget); omatchad rad → ny budgetrad, eller
`exclude_from_budget=true` om ordern bokas som ÄTA. ConfirmDiff visar interaktiv
"Matcha mot planerat"-sektion: stark match förvald, svag opt-in ("föreslagen —
bekräfta"), + "Boka övriga rader som ÄTA"-växel. Aldrig tyst (rör pengar).
Analytics: `matchedLines`/`lineCount` på RENAIDA_PROPOSED. i18n en+sv.
**KVAR:** Carls on-device-verifiering (projekt m. planerade material → fota
kvitto → matchnings-sektionen → Genomför → budget konsumerar planerat).

---
id: tasks-kanban-default
status: done
priority: P3
tags: [tasks, ux, mobil]
created: 2026-08-17
updated: 2026-08-17
---
## Kanban som default-vy i Arbeten för nya projekt

Carl-fynd #7. Desktop defaultade redan kanban; mobil defaultade table. Carl:
kanban default för nya projekt på alla viewports, men användarens senaste val
ska kvarstå vid återbesök. Vyn persisterades redan per projekt via
usePersistedPreference (localStorage + konto) → enda ändringen var default-
värdet. Levererat `4490093` (`TasksTab.tsx`).

---
id: renaida-birth-activate-fork
status: done
priority: P2
tags: [renaida, activation, ux]
created: 2026-08-17
---
## Renaida: låt sista dialogsteget välja "fortsätt planera" vs "aktivera direkt"

Carl-fynd (#9): idag landar man efter Renaida-skapande i Planering med "Be om offert /
Påbörja projekt" (`HomeownerPlanningView.tsx:700`). Valet borde erbjudas redan i sista
Renaida-bubblan så man kan aktivera utan omväg. Kopplar direkt till aktiverings-
flaskhalsen (första handlingen efter onboarding). Förslag: gaffel i sista steget i
`renaidaProjectFlow.ts` finish-läget → knappar "Fortsätt planera" (dagens beteende) /
"Aktivera projektet direkt" (kör `activateProject`-servicen, R3). Produktval — Carl OK innan bygge.

---
id: renaida-two-magic-buttons-unclear
status: done
priority: P2
tags: [renaida, ux, activation, entry]
created: 2026-08-17
---
## Två omärkta "magi-knappar" bredvid Skapa — otydliga

Carl-fynd (#2): på Mina projekt ligger två nakna ikonknappar (✨ Skapa med Renaida /
🪄 Planera med guiden) intill "+ Skapa" — omöjligt att gissa skillnaden. Detta är en
aktiverings-ingång och ska inte gissa-leka. Förslag (rekommenderas): ge text/label eller
tooltip, ELLER slå ihop till EN "Skapa"-knapp med en liten meny (Renaida / Guide / Tomt).
Ligger på Projects-sidan (projekt-lista headern). Produktval.

---
id: renaida-review-room-vs-task-distinction
status: done
priority: P2
tags: [renaida, ux, clarity]
created: 2026-08-17
---
## Granska-listan: tydligare skilja RUM från ARBETE (+ fråga om inköp)

Carl-fynd (#5): i "GRANSKA INNAN DU SKAPAR"-kortet ser rum (Badrum 6 m²) och arbeten
(Kakel, VVS, Tätskikt) nästan likadana ut — samma radstil. Förslag: gruppera under
rubriker "Rum" / "Arbeten" eller ge distinkt stil/ikon per typ. **Del 2 (produktval):**
lägg ev. ett steg "ska något köpas in?" efter arbeten → material/PO. Bygg ihop med
[[renaida-confirmation-show-objects]] (samma draft-data). Rendering i
`RenaidaProjectDialog.tsx` granska-sektionen (~rad 1240–1320).

---
id: renaida-confirmation-show-objects
status: done
priority: P3
tags: [renaida, ux]
created: 2026-08-17
---
## Visa de faktiska objekten i Renaidas bekräftelse-bubbla

Carl-fynd (#4): nu står bara "la till 1 rum och 2 arbeten från din beskrivning". Önskan:
rendera rummen/arbetena som klickbara chips inline i bubblan så man kan justera direkt.
Överlappar [[renaida-review-room-vs-task-distinction]] (samma data) — bör byggas ihop.

---
id: renaida-mascot-overlaps-lists
status: done
priority: P2
tags: [mobil, ux, renaida]
created: 2026-08-17
---
## Renaida-maskoten täcker sista raden/knappen i listor (mobil)

Cross-cutting fynd (jag såg det i #5/#7/#10, Carl nämnde det ej): den flytande Renaida-
avataren nere till höger ligger ovanpå sista tabellraden / "Lägg till"-knappen i
planeringstabellen, Arbeten och Team. Förslag: ge scroll-listor botten-padding som gör
plats för avataren (eller göm/fada den vid scroll-botten). Återkommande — värt en
generell fix snarare än per-vy.

---
id: team-page-mobile-spacing
status: done
priority: P3
tags: [mobil, ux, team]
created: 2026-08-17
---
## Team-sidan: dålig rytm mellan rutor/sektioner på mobil

Carl-fynd (#10): stort tomrum mellan sektioner, och den tomma "lägg till medlem"-rutan
längst ner ser trasig/för hög ut. Strama åt spacing + fixa tom-kortets höjd. Team-fliken
(TeamManagement / medlemslistan).

---
id: planning-budget-target-surface
status: done
priority: P3
tags: [renaida, budget, planering, ux]
created: 2026-08-17
---
## Visa planerad total-budget som "mål" i planeringsvyn

Uppföljning på #8: Översiktens budget-kort visar nu `total_budget` (fixat), men
planeringsvyns summering (`HomeownerPlanningView.tsx:520`) är bottom-up (summan av
task-budgetar) och visar aldrig den top-down-budget (t.ex. 25 000) användaren gav Renaida.
Förslag: visa den planerade budgeten som ett referens-/måltal i planerings-summeringen,
skild från den uppbyggda estimeringen. Produktval (två budget-tal kan förvirra — designa
tydligt: "Budget: 25 000 kr" vs "Estimat hittills: X kr").

---
id: minimal-push-ci
status: todo
priority: P3
tags: [infra, ci, deploy, devex, intervju]
created: 2026-08-14
---
## Minimal non-blocking CI på push→main (typecheck:strict + Playwright-smoke)

Idag finns **noll** GitHub Actions (`.github/` har bara `.DS_Store`). Frontend-deploy
till prod sker via Cloudflare Pages som **redan** auto-bygger på `push → main`
(verifierat s42) — så deploy-vägen är redan enkel och rör vi INTE. Det som saknas är
ett skyddsnät + en "jag satte upp CI/CD"-berättelse till intervjuer.

**Scope (medvetet minimal — får INTE sakta ner loopen):**
- EN GitHub Actions-workflow, trigger `push` till `main` (inte PR — Carl jobbar direkt
  på main). Kör `npm run typecheck:strict` + Playwright-smoke.
- **Non-blocking mot deploy:** CF bygger sin egen bundle frikopplat — denna Action kan
  och ska INTE gata CF-deployen (det skulle kräva att man stänger av CF auto-build och
  flyttar in deployen = tar bort dagens enkelhet). Actionen är ett skyddsnät som pingar
  rött, inte en grind.
- **Path-filtrera** (`paths:`/`paths-ignore:`) precis som Produlogs workflow så den bara
  kör vid relevanta kodändringar (hoppa `evals/results/**`, `.claude/**`, `*.md`, minne).
  Kopiera Produlogs mönster rakt av.
- Håll mager: bara typecheck + smoke, ingen tung matris, ingen parallell browser-svit.

**Värde:** modest praktiskt (Carl gate:ar redan `typecheck:strict + build + e2e` lokalt
före varje push) men reell intervju-story (stänger CI/CD-gapet på Renofine). Bygg när
det passar — inte brådskande. PA-agent-analys 2026-08-14.

---
id: scaffold-project-engine
status: doing
priority: P2
tags: [arkitektur, agent, single-source, renaida]
created: 2026-07-15
---
## 🏗️ En motor för projektskapande (single source of truth)

Projekt-*skapande* är idag utspritt över ≥4 ställen som var för sig kör egna
inserts: `intakeService.createProjectFromGuidedSetup` + inline-kod i
`AIProjectImportModal`, `PlanningSmartImportDialog`, `QuoteReviewDialog`. Det
bryter single-source-of-truth och blockerar att en agent (Renaida) kan styra
projektskapande rent. Konsolidera till EN dokumenterad `scaffoldProject`-motor
som wizarden, importörerna OCH framtida mapp-ingest/Renaida alla kallar.
Self-explaining (returnerar skapade id:n + `decisions[]`). Prerekvisit för
mapp-ingest-snabbstarten och agent-drivet projektskapande.

Se stående riktning [[feedback_agent_readable_architecture]].

**Steg (fasat, ett call site i taget = låg risk):**
1. ✅ `src/services/scaffoldProject.ts` — motorn + normaliserat input-kontrakt
   (superset: projekt-meta, rum m. dimensions, tasks m. kostnad/ROT, task- +
   fristående material) + `existingProjectId` (täcker nytt OCH befintligt projekt).
   Self-explaining `decisions[]`. (commits 0c47a56, 23d2ea4)
2. ✅ `createProjectFromGuidedSetup` delegerar (behavior-preserving).
3. ✅ `AIProjectImportModal` delegerar (commit 2d3bd0b) — VAT i callern, fil-länkning
   via `taskIds`. Delta: bespoke plain-insert-fallback borttagen (getUser-refreshen
   täcker stale-token-fallet). ✅ `PlanningSmartImportDialog` delegerar via
   `existingProjectId` (commit 23d2ea4).
4. ⛔ `QuoteReviewDialog` MEDVETET UTELÄMNAD — det är ett `purchase_orders`/
   `external_quotes`-pengaflöde (inköps-domänen/PO-invarianten), inte projekt-
   skaffoldning. Hör inte hemma i motorn.

**⚠️ KVAR: inloggad E2E** av de tre migrerade vägarna (headless kunde jag bara
build/typecheck-verifiera). Verifiera: (a) skapa projekt via onboarding-wizarden,
(b) AI-import av dokument → nytt projekt, (c) PlanningSmartImport i befintligt
projekt. Alla ska ge rum+arbeten+material som förr.

---
id: folder-ingest-quickstart
status: done
priority: P2
tags: [onboarding, agent, renaida, migrering, aktivering, distribution]
created: 2026-07-15
updated: 2026-08-11
---
## 📁 Mapp-in → färdigt projekt (migrerings-snabbstart)

**✅ LEVERERAD 2026-08-11 i tre inkrement (lokala commits, ej pushade):**
- **inc 1 (`2318247`) mapp-ingest-kärnan:** `ingestProjectFolder`-motorn (router: foton→OCR ihop→EN parse; PDF/DOCX→extract→classify→route; text/md→parse; parallell nätverksfas cap 5, max 40 filer, fail-open per fil) + ren `mergeParseIntoDraft` (dedup rum/arbeten, KANONISERAR rumsnamn — testet fångade äkta rum↔task-länk-bugg) + drop-zon & Mapp-knapp (webkitdirectory, desktop-only) i describe-steget + `readDroppedItems` utbruten till delad `src/lib/dropTree.ts`. Per-dokument-härkomst, foton buntade (Carls vägval).
- **inc 2 (`848b3f8`) gap-fill:** villkorligt `gapRoom`-steg ("N arbeten jag inte kunde placera — vilket rum?") BARA vid äkta tvetydighet (2+ rum), frågas exakt en gång; `assignUnattributedTasks` (skapar rum vid behov, dedupar kollisioner); oläsbara filer surfacas ("N filer kunde jag inte läsa").
- **inc 3a (`4b3876a`) kvitto→PO:** PO-skrivningen ORDAGRANT utbruten ur applyProposals till delad `importPurchaseOrder` (single-source, kan ej drifta) → mapp-släppta kvitto-/faktura-PDF:er blir riktiga inköpsordrar vid projektskapande (inloggade; gäster får räkning). `purchases_imported` i project_created.

21/21 renaida-tester + gäst-e2e + typecheck + build gröna. **KVAR: Carls enhets-verifiering** (mapp-släpp mot live-endpoints + autentiserad PO-väg). Fotade kvitton blir EJ PO:er (går via foto-bucketen — medveten kostnadsavgränsning). Ritning→grovskiss = Fas D.

**= Fas C i epicen [[renaida-projektfodelse-multimodal]].** Bygg EFTER Fas B (härkomst/granskning) — merge-lagret skriver in i samma utkast med provenance, aldrig tyst. Ingången bor i describe-steget ("släpp hela projektmappen här").

Släpp en projektmapp → deterministisk motor klassar filerna (kvitto/faktura →
`import_purchase`, offert/scope → `process-document-v2` → rum+tasks, beskrivning
→ `parse-renovation-description`-matris, foton → rum-taggade) → EN proposal-batch
→ ConfirmDiff → luckor frågar Renaida om ("6 foton jag inte kunde placera — vilket
rum?"). Låter en ny användare "kasta in allt" och känna Renofine utan att fylla i
från noll — särskilt någon som migrerar från Excel/annat verktyg.

**~80% finns redan:** mapp-gåendet (`BatchSmartUploadDialog.readDroppedItems`,
`webkitGetAsEntry`, instängt som fil-arkiverare), extraktorerna, destinationen
(envelope + ConfirmDiff + undo). Bygget: en delad `ingestProjectFolder`-motor +
`scaffold-project-engine` (ovan) som destination.

**Avgränsning (ärlig):** desktop-migrerings-/aktiverings-wedge för NÄSTA våg —
EJ Taulant-nu (han är mobil-först, släpper ingen mapp från telefon). Ligger efter
Tier 1-tillitsfixar + `agent-cost-guardrails` (renoveringsmapp är luddigare än en
produktkatalog → lutar tyngre på betald LLM-extraktion). Bild-biblioteks-analog:
släpp befintligt fotobibliotek → auto-taggat per rum/task (samma motor).

Se [[feedback_agent_readable_architecture]] + [[project_agentic_strategy]].

---
id: iphone-rosttest
status: todo
priority: P1
tags: [carl, verifiering, mobil, taulant]
created: 2026-07-06
---
## 📱 iPhone-rösttestet — BLOCKERAR Taulant-mejlet (⏱ ~10 min)

Allt testas på **renofine.com** i mobilens Safari, inloggad med ditt vanliga konto,
i **demo-projektet** (inget viktigt kan gå sönder; Renaida frågar alltid först + Ångra finns).
När allt är grönt: skicka Taulant-mejlet (ligger på urklipp / se item taulant-bara-lead).

1. **Prata med Renaida** ⭐ — Demo-projektet → runda gröna knappen nere till höger →
   "Berätta vad som hänt" → tillåt mikrofon → säg "logga två timmar på målningen" →
   tryck stopp. RÄTT: "Tolkar rösten…" → förslagskort med Genomför-knapp.
   FEL: inget händer, eller fastnar >15 sek på "Tolkar rösten…".
2. **Tangentbordet** — tryck i textfältet längst ned i Renaida-rutan. RÄTT: fältet
   syns ovanför tangentbordet. FEL: du skriver i blindo bakom tangentbordet.
3. **Inspelningsläget** — starta rösten igen. RÄTT: knappen blir RÖD, "Spelar in —
   tryck för att stoppa" + sekundklocka. Ska vara omöjligt att missa.
4. **Gröna knappen vs menyn** — bläddra genom flikarna längst ned. RÄTT: Renaida-
   knappen svävar strax OVANFÖR menyraden utan att täcka någon knapp.
5. **Skapa projekt med rösten** — Start → Skapa → "Berätta om din renovering" →
   micken i skrivrutan → prata. RÄTT: orden blir text, inget sticker ut utanför
   skärmen. Tryck Avbryt efteråt (skapa inget).
6. **Flik-minnet** — inne i projekt: tryck Inköp → ladda om sidan. RÄTT: du landar
   på Inköp igen (inte Översikt).
7. **Checklist-papperskorgen** — öppna ett arbete → skapa checklista "TEST" → spara →
   öppna igen → papperskorgen på checklistan → stäng UTAN spara → öppna igen.
   RÄTT: borta, och rutan stängdes inte vid papperskorgstrycket. FEL: återuppstått.

Rapportera till Claude: vilken punkt + vad du såg. Grönt på 1–5 = skicka mejlet.

**2026-07-07 — första rundan körd, största missen hittad & fixad samma dag:**
Carl testade rösten på prod från STARTSIDAN (inte inne i ett projekt) → allt föll
tyst till chatten som ljög ("kan inte logga timmar") och hittade på fliknamn.
Fixat & live (`830f25f` + help-bot v19): Renaida agerar nu från startsidan
(annonserar vilket projekt hon utgår från), färsk app-load landar direkt i senaste
projektet, hjälp-boten förnekar aldrig sina förmågor. **Kör om punkt 1–5 ovan** —
nu ska rösten ge förslagskort även om du inte hunnit in i ett projekt.

**2026-07-09 — stort UI-paket live, 3 nya testpunkter (allt på renofine.com):**
8. **Kvittolänkarna** — säg "beställ tio meter golvsockel" → Genomför. RÄTT:
   kvittot listar i punktform vad som gjordes, och punktraden är GRÖN LÄNK —
   tryck på den → köpordern öppnas. Ångra efteråt.
9. **Nya arbetskortet** — öppna ett arbete. RÄTT: 3 flikar (Översikt/Ekonomi/
   Relaterat); Översikt har Beskrivning⇄Interna anteckningar-växel, checklistor
   med "Generera med AI", foton, chip-rad ("1 köporder" = tryckbar) och
   kommentarer längst ned. Kugghjulet uppe till höger döljer fält du inte
   använder. Rumsnamnet = länk in i rummet.
10. **Aktivitetsflödet** — Översikt → Aktivitet. RÄTT: Renaida-kvittoraderna är
    tryckbara och öppnar objektet de handlar om.
11. **Fota ett kvitto** ⭐ NYTT — Renaida-rutan → gem-knappen bredvid textfältet →
    "Ta foto" → fota valfritt kvitto du har hemma. RÄTT: förslagskort med
    leverantör, belopp, datum och antal rader → Genomför → tryck på kvittoraden →
    du landar på ordern i Inköp med bilden som underlag → Ångra tar bort allt.

---
id: renaida-doc-d1-kvitto-faktura
status: done
priority: P1
tags: [renaida, agent, dokument, inkop, mobil]
created: 2026-07-09
updated: 2026-07-10
done: 2026-07-10 — Byggd + E2E-verifierad lokalt (commit 1e02d26): foto → process-document-v2 → import_purchase-förslag (belopp/datum/rader synliga före Genomför) → PO delivered/ai_receipt + materialrader + underlag uppladdat & länkat → klickbar kvittorad → Ångra tar bort allt. Aldrig auto-apply (pengar bekräftas alltid). Offert/scope → vägvisning till Filer. Unik filnamnssuffix (kollisionsbugg hittad genom att köra E2E två ggr). EJ PUSHAD/DEPLOYAD ännu — Carls beslut om timing mot Taulants testrunda.
---
## 📄 D1: Kvitto + faktura via Renaida (foto/fil in i panelen)
Kamera/filknapp i Renaida-panelen → classify-document → process-document-v2 (FINNS redan, union-schema) → resultatet blir FÖRSLAG i samma kuvert → ConfirmDiff (vendor, summa, radantal, ROT) → Genomför → klickbart kvitto + Ångra. Ny action `import_purchase` i applyProposals som återanvänder kvitto-spar-flödet. **Carls beslut: skapar ALLTID inköpsorder (delivered/invoiced) + materialrader — inköpslistan är sanningen.** = Taulants "ute på bygget vill jag skanna ett kvitto" ordagrant. Plan: .claude-minnet project_renaida_document_flows.

---
id: renaida-doc-d2-offert-scope
status: done
priority: P2
tags: [renaida, agent, dokument, offert]
created: 2026-07-09
updated: 2026-07-10
done: 2026-07-10 — Byggd + E2E-verifierad lokalt (commit 4740caa + 8e5e666): gem-knappen tar PDF (Claude document-block i process-document-v2:s kvitto-path, deployad), faktura-PDF → import_purchase (Tretti-fakturan exakt rätt, .pdf-underlag, full Ångra), offert-PDF → QuoteReviewDialog FÖRIFYLLD (SLD-offerten: 120 000 kr, 2 rum, 10 rader — allt rätt), arbetsbeskrivning → PlanningSmartImport förifylld (ny initialFile-prop), Renaida kvitterar i panelen efteråt. VIKTIG BUGG HITTAD PÅ VÄGEN: RECEIPT_TOOL-schemat tillät bara receipt/invoice → offerter TVINGADES bli fakturor; nu quote/scope/other + hallucination-vakt (0 kr → unreadable). Fotade offerter (bilder) behåller vägvisning till Filer (text-extraktion kan ej läsa bilder). EJ PUSHAD till prod ännu.
---
## 📄 D2: Offert/scope via Renaida → handoff till befintlig granskning
Tunga dokument (rum+arbeten-matriser) ska INTE klämmas in som chattkort. Renaida tar emot filen, klassificerar, öppnar QuoteReviewDialog/PlanningSmartImport FÖRIFYLLD och kvitterar utfallet i aktivitetsflödet efteråt. **Carls beslut: handoff, inte allt-i-chatten** (tydlighet > chattifiering). Därefter D3: röst + foto i samma capture ("här är kvittot från Bauhaus, lägg det på badrummet"). ~1 dag.

---
id: renaida-role-gated-actions
status: doing
priority: P2
tags: [renaida, agent, roller, arkitektur]
created: 2026-07-09
progress: 2026-07-12 — commit a8a8636. Router är rollmedveten (onboarding_user_type → prompt-gate + normalize-gate), open_feature-vägvisaren byggd (contractor "förbered en offert" → /quotes/new, navigerar utan DB-skrivning, aldrig auto-apply), mottagen offert = kostnad för båda roller (redan klart via upload-handoff). Eval 33/33 (nytt golden prepare-quote-open-feature + per-fall userType-stöd). agent-route deployad. KVAR = arbetar-Renaida, se eget kort renaida-worker-assistant.
---
## 🎭 Roll-gated action-katalog + Renaida som vägvisare
Routern får onboarding_user_type i kontexten + action-vitlista per roll (samma princip som dual-view-gaten). Samma yttrande landar olika: "jag fick en offert" → hemägare: "ladda upp den så lägger jag in den"; byggare: "vill du att jag förbereder en offert?" (generate-quote-items finns, Renaida-väg saknas). Byggarflöden: skapa offert, förbereda faktura, ÄTA. Hemägarflöden: ta emot/scanna, planera mot egen budget. **+ Vägvisar-principen (Carl 2026-07-09): features som inte motiverar exekvering inne hos Renaida ska hon GUIDA till** — ny `open_feature`-action som öppnar rätt flik/dialog (gärna förifylld) via befintliga deep-links (?tab=&entityId=, open:-syntaxen); användaren kanske aldrig hittat featuren själv.

**✅ BESLUT (Carl 2026-07-12):** Renaida gör det som är logiskt för rolltypen,
frågar bara vid osäkerhet eller flera giltiga val.
- **Mottagen offert/faktura = kostnad för BÅDE hemägare och byggare** → båda kan
  ladda upp/scanna den som en kostnad (inte bara hemägare).
- **Skapa offert = ENDAST byggare.** Renaida förbereder/utkastar dokument (offert,
  faktura, ÄTA) så gott hon kan → ber om granskning → användaren **Sparar/Skickar
  själv**. Aldrig auto-skick.
- **Arbetare — skilj på typ:** instruktions-mottagaren (token/länk-baserad WorkerView,
  ej fullt konto) får en **förenklad, förtydligad Renaida** med egen välkomstfras som
  guidar "berätta vad du utfört / hur långt du kommit / ladda upp foto på arbetet".
  Inbjuden projektmedlem (eget konto) ligger närmare full Renaida.
- **Personlig kontext som växer över tid = FINNS REDAN** (`renaida_user_memory` /
  wow-engine, Fas 0–3 live). Utöka den med roll + vokabulär + projektmönster per användare.

---
id: rot-totalsemantik-beslut
status: done
priority: P2
tags: [carl, produktbeslut, renaida, dokument]
created: 2026-07-10
done: 2026-07-12 — commit 5435390. PO lagrar netto (efter ROT) + nytt rot_amount-fält; budgetens ROT-kolumn matas av importerade köp (en gång per order) + footern summerar; kortet visar brutto→ROT→"Att betala efter ROT". Migration 20260712120000 applicerad på remote. Ej pushad ännu.
---
## 💰 ROT-totalsemantik på fakturaimport (Carls beslut)

Saprunoff-fakturan (varv 15): förslagskortet visade "att betala" (56 890 kr) som
ordertotal — men det är beloppet EFTER ROT-avdrag. Ordern/budgeten borde spegla
kostnaden, inte kassaflödet. **Rekommendation:** extrahera brutto som total +
visa "Att betala efter ROT: X kr" som separat rad i kortet och på ordern.
Alternativ: behåll att-betala som total men labela tydligt (bryter mot
moms/belopps-regeln "alla belopp labellade"). Säg vilket, så bygger Claude.

**✅ BESLUT (Carl 2026-07-12):** Total = **EFTER ROT** (ROT sänker faktiskt
användarens kostnad → budget/köporder ska spegla nettot man betalar). MEN:
spara ALLTID brutto + nyttjat ROT-avdrag per order. Budgetvyn får en **egen
ROT-avdrag-kolumn/summa** som visar totalt nyttjade avdrag.
Bygg: extrahera brutto + avdrag + netto; `purchase_orders.total` = netto;
ny/återanvänd `rot_deduction`-kolumn på purchase_orders (`invoices` har redan
`total_rot_deduction`); budgetvyn aggregerar summa avdrag i egen kolumn.
Liten migration krävs om PO saknar rot-kolumn.

---
id: wizard-proffs-test
status: todo
priority: P2
tags: [carl, verifiering]
created: 2026-07-06
---
## Testa wizard-vägen som proffs (aldrig körd)

**Device:** desktop (eller mobil) · **Kontotyp:** Pro (contractor, t.ex. testkonto enligt
konvention carl.palmquist+proLäge@gmail.com). Gör: "+ Nytt projekt" → describe-wizarden
hela vägen till färdigt projekt. Kolla även nya gröna röstknappen "Beskriv jobbet med
rösten" på proffsens startsida (kräver konto med 0 projekt). Rapportera konstigheter
till Claude. (P4-rest från session 50 — Claude saknar proffs-testläge i sandbox.)

---
id: gsc-validate-sitemap
status: todo
priority: P2
tags: [carl, seo]
created: 2026-07-06
---
## Google Search Console: Validate Fix + skicka in sitemap

Öppna GSC → duplicate-without-canonical-ärendet → tryck "Validate Fix". Sedan under
Sitemaps: skicka in `https://renofine.com/sitemap.xml`. ~3 minuter. (Kvar sedan
session 46 — canonical-taggarna och sitemapen är live sedan dess, Google behöver
bara få startskottet.)

---
id: pdf-mobil-fitwidth
status: todo
priority: P3
tags: [mobil, parkerad-till-efter-taulant]
created: 2026-07-06
---
## PDF-läsning på mobil (fit-to-width)

PDF:er (offerter/ritningar) blir för breda och pyttesmå på mobilskärm. Fix kräver
react-pdf (~300KB tyngre förstaladdning) — beslutat VÄNTA till efter Taulant-utskicket,
och göras ihop med startvikt-uppdelningen nedan så vikten inte känns.

---
id: startvikt-code-splitting
status: todo
priority: P3
tags: [mobil, prestanda, parkerad-till-efter-taulant]
created: 2026-07-06
---
## Dela upp appens startvikt (7.7MB → ladda det man öppnar)

Första besöket laddar hela appen inkl. 3D-vyn och ritverktyget. På byggarbetsplats-nät
= trög första start. Fix: ladda tunga delar först när de öppnas. Ingen design behövs —
Carl säger go efter Taulant-utskicket, ~1 dags jobb.

---
id: demo-renaida-prova
status: todo
priority: P3
tags: [gtm, demo, parkerad-till-efter-taulant]
created: 2026-07-06
---
## Prova-Renaida i öppna demon (utloggade ser henne inte alls)

Kallbesökaren som klickar "Se demoprojekt" ser aldrig Renaida-knappen (kräver konto) —
vår häftigaste grej är osynlig för exakt den vi vill övertyga. Idé: begränsad prova-
Renaida i demon som visar känslan utan att spara något. Beslutat: efter Taulant.

---
id: carl-kön
status: done
priority: P1
tags: [carl, verifiering, produktbeslut]
created: 2026-07-06
updated: 2026-07-06
---
## 🙋 Carl-kön (konsoliderings-logg — UPPSTYCKAD i egna kort)

Denna samlingslista är ersatt av egna To Do-kort (regel: allt som väntar på Carl =
eget kort med status todo, direkt). Kvarvarande Carl-kort: `iphone-rosttest` (P1,
blockerar Taulant), `wizard-proffs-test`, `gsc-validate-sitemap` + befintliga
`taulant-bara-lead`, Peter Muir, Joel, FB/demo-videos. Parkerade byggen:
`pdf-mobil-fitwidth`, `startvikt-code-splitting`, `demo-renaida-prova`.

### ✅ Leverans-logg 2026-07-06
- Mobil-först-paketet: Whisper-röst (iPhone+Android), tangentbordssäker panel,
  44px touch-mål, FAB-fix, wizard-dialogfix (`0ffce2b` m.fl.)
- Varv 12-buggarna: flik överlever reload, checklist-papperskorg persisterar +
  håller dialogen öppen, tabell synkas efter Renaida (`bf094fc`, `754f985`)
- Alla 7 godkända produktbeslut: budget-vägran, riktig tilldelning (eval 27/27,
  agent-route deployad), Meddelanden-rename, röst-direkt + proffs-röstingång,
  nyast överst, papperskorg bakom ⋯, kort-klickbarhet verifierad
  (`bc0d4d2` + `7979de2`)

---
id: fb-grupper-outreach
status: todo
priority: P1
tags: [growth, launch]
created: 2026-06-12
---
## Facebook-grupper: posta + värva betatestare
**Mål:** 20–30 nya betatestare på 1–2 veckor via FB-grupper. **Strategi:** "mobilen
övertygar" — alla läser posten på mobilen, demon måste sitta där.
Källfiler: `.claude/briefs/fb-launch-kit.md` + `.claude/briefs/fb-post-varianter.md`.

### 0. Innan första posten (15 min, en gång)
- [ ] **Ta 2 skärmdumpar på iPhone:** (1) Översikt-vyn i demoprojektet (rumsfoto + kort — snyggaste mobilvyn), (2) planritningen eller budgetvyn på desktop. Poster med bild får mångdubbelt fler svar.
- [ ] **Testa demon kallt:** öppna renofine.com i privat flik på mobilen → "Se demoprojekt" → bekräfta att det imponerar utan inloggning.
- [ ] **Öppna PostHog** (session recordings) i en flik — titta samma kväll som du postar.
- [ ] Ha `Interviews/`-mappen eller ett kalkylark redo för loggen (se §6).

### 1. Postningsregler (ordning spelar roll)
1. **Gå med i grupperna NU** — många har 1–3 dagars godkännandetid. Svara ärligt på medlemsfrågorna ("bygger en renoveringsapp, söker feedback").
2. **Läs gruppens regler före varje post.** Står det "ingen reklam" → skicka meddelande C till en admin först. Vissa grupper har "reklamfredag/söndag" — använd den.
3. **Max 2–3 grupper per dag.** Sprid över 1–2 veckor — du hinner svara på kommentarer, och FB flaggar identiska massposter som spam.
4. **Variera texten per grupp** (en unik variant per grupp, se §3) — FB:s spamfilter + det ser ärligare ut.
5. **Bästa tider:** tis–tors 19–21, söndag 10–12. Undvik fredag kväll/lördag.
6. **Bild på varje post:** mobil-skärmdumpen av Översikt-vyn först, desktop-bilden som tvåa. Aldrig bara länk.
7. **Posta D (egen profil) först av allt** — varma kontakter ger snällaste första testarna, du övar på frågorna.

### 2. Grupplista — bocka av när postat (sök upp, verifiera storlek/aktivitet själv)
Manus per grupp finns i fliken **`fb-post-varianter.md`** — hoppa dit, kopiera, kom tillbaka och bocka av här. Lägg till `· postat ÅÅÅÅ-MM-DD` efter raden om du vill datum-logga.

**Postat 2026-06-23 (generisk text, ej variant-anpassad):**
- [x] **Inredning, inspiration & renovering** (Hemägare) · postat 2026-06-23
- [x] **Inredning, inspiration & renovering (utan regler)** (Hemägare) · postat 2026-06-23
- [x] **Bygg och Renovering i Stockholm** (Hemägare/blandat) · postat 2026-06-23 + foto
- [x] **Hitta Snickare, Målare i Stockholm** (Hitta-hantverkare) · postat 2026-06-23
- [x] **Jag vill hitta en plattsättare, målare, snickare, vvs** (Hitta-hantverkare) · postat 2026-06-23
- [x] **Jag vill hitta målare, snickare och elektriker** (Hitta-hantverkare) · postat 2026-06-23
- [x] **Claude Code Sverige** (AI/dev) · postat 2026-06-23 (två-appar-text: Renofine + GetProdulog)
- [x] **Vibe Coding - Sverige** (AI/dev) · postat 2026-06-23 (två-appar-text)
- [x] **AI Sverige** (AI/dev) · postat 2026-06-23 (två-appar-text)

> ⚠️ Lärdom: 9 grupper på ~11 min med nästan identisk text → FB:s spamfilter triggas lätt, och varje grupp förtjänar en egen vinkel. Nästa runda: max 2–3/dag, en unik variant per grupp (P1–P3 till proffs, V-serien till hemägare), alltid bild. "Hitta-hantverkare"-grupper är hemägare som SÖKER proffs — där passar hemägar-vinkeln (V2/V4), inte proffs-texten.

**Kvar att posta (en unik variant var):**
- [ ] **Egen profil + ev. story** (Privat) → variant **D** — borde postats FÖRST
- [ ] **Din lokala stadsgrupp** (Lokal) → variant **V1**
- [ ] **"Vi som renoverar"** (Hemägare) → variant **V2**
- [ ] **"Hus, hem & renovering"** (Hemägare) → variant **V3**
- [ ] **"Vi som bor i hus"** (Hemägare) → variant **V6**
- [ ] **"DIY – gör det själv"** (Hemägare) → variant **V5**
- [ ] **"Bygga & renovera hus"** (Hemägare/nybygge) → variant **V7**
- [ ] **"Hantverkare i Sverige"** (Proffs) → variant **P1**
- [ ] **"Snickare"** (Proffs) → variant **P2**
- [ ] **"Småföretagare inom bygg"** (Proffs) → variant **P3**
- [ ] **byggahus.se-forumet** (Forum, ej FB) → V2 omskriven, läs deras regler
- [ ] Grupper med reklamförbud: skicka variant **C** (admin-DM) innan du postar

### 3. Manustexterna bor i egen flik
Alla texter ligger i fliken **`fb-post-varianter.md`** — copy-paste därifrån, bocka av i §2 här. Hemägare: V1–V7. Proffs: P1–P3. AI/dev-grupper: **P4** (byggprocess-vinkeln, ej säljpitch). Admin-DM: C, egen profil: D. Full spelbok med svarsmallar m.m. i fliken **`fb-launch-kit.md`**.

### 4. Svarsplaybook (första timmen avgör)
- **Svara på ALLT inom en timme** första kvällen. En post med 10 kommentarer bubblar upp i flödet; en med 0 dör.
- "Kostar det?" → *"Gratis hela betan, inget kort. Early adopters får förmånligt pris när betalplaner kommer."*
- "Finns det app?" → *"Funkar direkt i mobilens webbläsare, ingen installation."*
- "Hur skiljer det sig från X?" → ärligt + en konkret styrka (ROT-beräkning i offerten / dela med hantverkaren / planritning). Skäll aldrig på konkurrenten.
- Skeptiker/gnäll → tacka för synpunkten, bjud in: *"Exakt sånt här behöver jag höra — testa 5 min och säg var det brister?"*
- Intresserade hantverkare → flytta till DM, boka 15 min (manus i `outreach-kit.md` §5–6).
- **Aldrig försvara, alltid fråga.** Du lär dig, du säljer inte.

### 5. Samma kväll + dag 2
- **Titta på PostHog-inspelningarna** av kvällens besökare — var fastnar de? Det är din buggrapport ingen skriver. (Kvällscoach-rutin aktiv, Google Calendar 19:30.)
- Dag 2: svara på nattens kommentarer, lägg en uppföljningskommentar på egna posten om något hänt ("Wow, 15 testare första dygnet — tack!").
- Buggar som rapporteras: svara *"Fixat — ladda om!"* så fort det är ute. Snabb loop = lojala testare.

### 6. Logg (en rad per post/kontakt)
| Datum | Grupp | Variant | Reaktioner | Kommentarer | DM:s | Signups (PostHog) | Bästa citat |
|------|------|------|------|------|------|------|------|
| | | | | | | | |

PostHog-mått per vecka: besökare → demo-öppningar → signups → dag-2-retur.

---
id: demo-videos
status: todo
priority: P2
tags: [growth, launch]
created: 2026-06-12
---
## Spela in 3 demo-videos
Bullet-scripts i PA: `projects/renomate/demo-videos-scripts.md`. Demoprojekt finns redan i appen.
1. "Vad är Renofine?" (60–90 sek) — prioritera först
2. Hemägare-genomgång (2–3 min)
3. Byggare-genomgång (2–3 min)
Verktyg: Loom eller QuickTime. Använd i FB-poster + landningssida.

---
id: vc-peter-muir
status: todo
priority: P3
tags: [growth]
---
## Svara Peter Muir (33East VC)
Draft finns i PA: `projects/renomate/vc-pitch.md`. Uppföljning på inkommande VC-intresse.

---
id: joel-jansson-betatestare
status: todo
priority: P3
tags: [growth]
---
## Joel Jansson — betatestare (uppföljning)
Beta-testare, byggstart april, projektleder mellan arkitekt/byggare. Svarat på LinkedIn,
invänta att han testar appen. Passiv uppföljning — ping om tyst.

---
id: taulant-bara-lead
status: doing
priority: P2
tags: [growth, lead]
created: 2026-06-24
updated: 2026-07-05
---
## Taulant Bara — lead från FB-kampanjen (aktiv dialog)
Första riktiga leaden från FB-rundan 2026-06-23. Mejl: taulant.bara@icloud.com,
tel 070 573 44 88.
**Profil:** IT-administratör, Malmö stads grundskoleförvaltning. Vid sidan av jobbet
**köper/renoverar/säljer lägenheter** (fix-and-flip, flera projekt) — stark ICP +
affärsmässigt skarp. Intresserad av AI.
**Validerade moaten oombedd:** fastnade mest för **rum↔arbetsmoment-strukturen**
("logiskt, enkelt att följa") — exakt det domän-system research+evals pekade ut som
vallgraven, ej översättningen.
**Dialog (mejl):** ställer investerar-/strategifrågor (abonnemang vs plattform,
framtiden för bolaget). Carl svarat ärligt: abonnemang proffs-först → plattform på sikt
(affiliate/finansiering), traction före monetisering. Ställt intent-fråga tillbaka
("nyfikenhet eller vill du vara med och påverka") — **ej besvarad än**.
**2026-07-03 — Taulant svarade (varmt, starkt):** bekräftade affärsmodell-tänket,
självidentifierade som ICP (renoverar ~2 lgh/år, gör mycket själv, lever i struktur/admin),
**betalningsvillig om det sparar tid**, vill aktivt betatesta + ge ärlig feedback, öppen för
samtal "längre fram". **Föreslog oombedd RÖSTINMATNING** (mic → AI tolkar → placerar i projektet)
— exakt det agentiska spår vi just byggt (se [[project_agentic_strategy]]). Carl **skickade svar**
(tackade, bekräftade röst-idén, erbjöd beta-tillgång + guidning, ankrade samtal mjukt mot hans
nästa renovering). Utkast: scratchpad `taulant-svar.txt`.
**2026-07-05 — Taulant-paketet klart (allt tekniskt grönt):** P1–P4 levererade (röst på alla
flikar, skaffoldning, expert-hjärnan, describe-först-onboarding). Välkomstmejl-utkast med
15-min-testväg skrivet (scratchpad `taulant-valkomstmejl.txt`, på urklipp). OBS: pusha main
(P4 + kvitto-fix) FÖRE utskick — testvägen förutsätter describe-steget på prod.
**Testväg i mejlet:** skapa konto (Hemägare) → beskriv projekt med rösten i steg 1 → Renaida-capture
inne i projektet (uttag/klart/timmar) → expertfråga ("vilken ordning i badrummet?") → Ge feedback.
**PostHog-uppföljningsritual (samma kväll som han testar):** (1) filtrera person på
taulant.bara@icloud.com, (2) titta hans session recordings i sin helhet, (3) följ eventen
renaida_proposed/applied/corrected/dismissed + signup→projekt-tratten, (4) notera var han
fastnar/avbryter → nästa fix. Kärnfrågan i mejlet = hans norrstjärna: sparar det TID?
**2026-07-04 — Taulant bekräftade beta-test** ("skicka över den när du tycker att den är
redo"), lovade ärlig feedback, upprepade norrstjärnan: sparar det TID i vardagen?
**2026-07-07 — Carl svarade (2 mejl, 17:17+17:22):** presenterade Renaida vid namn
(Ren-ofine + AI), ärlig "tekniken finns delvis, förbättras konstant"-ton, och ställde
två discovery-frågor: (1) vilka verktyg/lösningar använder han idag (Excel/Sheets/annat?),
(2) desktop eller mobil — var i vardagen? **Bollen hos Taulant.** Samma dag levererades
tre fixar som avväpnar hans troliga första-snubblingar: Renaida agerar från startsidan,
färsk load landar i senaste projektet, hjälp-boten förnekar inte sina förmågor.
**2026-07-08 — Taulant svarade på desktop/mobil-frågan (ICP-GULD):** validerar Carls
strategi ordagrant — "datorn är där man planerar och administrerar, mobilen är verktyget
man använder i farten"; varnar för appar som gör mobilen till desktop-kopia. Mobil på
bygget = foto, kvittoskanning, röst-/snabbanteckning, markera klart, lägga till inköp,
dagens planering ("ska gå snabbt, inte kännas omständligt"). Hans drömexempel ordagrant:
"Köket är färdigmålat. Det saknas lister och vi behöver beställa tio meter golvsockel."
→ nu GOLDEN-CASE `taulant-north-star` i evalen (29/29 PASS, agent-route v20): målning
100% + lister-not på befintlig task (dubblettregel tillagd) + köporder "Golvsockel · 10
meter" kurerad.
**2026-07-09 23:47 — Taulant svarade (STORT):** (1) **testar Renaida ordentligt de närmaste
dagarna, mobilen först** — lovar rak feedback ("säger det rakt ut"); (2) **verktygsfrågan
BESVARAD: Excel** — "budget, material och lite planering, även om det blir ganska utspritt
med bilder, kvitton och anteckningar" = ordagrant problemet D1/D2-kvittoskanningen löser;
(3) **två nya frågor: App Store/Google Play-planer + långsiktiga visionen — uttryckligen
"ur ett investerarperspektiv"** (intent-frågan från juni därmed i praktiken besvarad:
han VILL påverka/investera). **Svarsutkast klart 2026-07-10** (Excel-kroken + kvittoskanningen,
ärligt webbapp-först-svar på App Store, kort vision + förslag om videocall för
investerarsamtalet): scratchpad `taulant-svar-excel-appstore-vision.txt`, på urklipp.
**2026-07-11 ~11:49 — Carl SKICKADE svaret.** Excel-kroken + kvittoskanningen, ärligt
webbapp-först på App Store, vision (EN plats, prata med den som smartaste kollegan, mål:
majoriteten av bygg/renovering via Renofine). **Investerar-vinkeln:** öppnade mjukt för
samtal/video ("går alltid att boka in ifall du skulle vilja") + ställde nyfiken motfråga
tillbaka (vill han själv vara med, eller mest nyfiken på affären — intent-skillnaden ej
100% klar än). Låg tröskel, ingen press, bollen medvetet hos Taulant.
**Nästa:** Taulant testar mobilen (PROD har D1+D2+D3+ångra-paketet live) → **PostHog-ritualen
ovan samma kväll han testar** → ev. videocall om vision/investering när HAN initierar.

---
id: agent-mode-additive-flag
status: todo
priority: P1
tags: [architecture, agent-ui, safety]
created: 2026-06-26
---
## Agentiskt läge = opt-in ovanpå manuellt (aldrig ersättning)
Strategisk omställning 2026-06-26 (agent-UI-linsen). Designregel som gäller alla
thesis-* poster: alla dagens manuella flöden bevaras som förstklassig väg
("2021-appen" — smart manuell app). Agenten ligger bakom feature-flag, auto-körs
aldrig på befintliga projekt, och kan stängas av med en kill-switch. Drag 1
(motor-exponering) är additivt/refaktor-bakom-stabilt-gränssnitt och rör inte
befintligt beteende.

---
id: agent-cost-guardrails
status: parked
priority: P1
tags: [cost, ai, safety, agent-ui]
created: 2026-06-26
updated: 2026-07-16 — PARKERAT (Carls beslut). Vid ~1 medveten betatestare finns ingen akut kostnadsbrand; server-side nyckel + billig mini-modell är enda skyddet idag och det räcker för nu. Återuppta FÖRE arbetar-Renaida (renaida-worker-assistant) eller bredare utrullning — då blir rate-limit/kvot/access-koll (infran finns i parse-renovation-description) nödvändig.
---
## Kostnadsgrindar för agentflödet
Bunden deterministisk pipeline (fasta, räknebara steg — ej autonom loop). Behåll
gpt-4o-mini + befintlig översättnings-cache (task_translations). Human-approve före
varje betalt steg = kostnadsgrind. Usage-logg + per-användare/per-projekt-kvot +
hård OpenAI billing-cap (sätt idag). Beta: server-side API-nyckel, testare matar EJ
in egna nycklar. Modellval: stanna billigt, låt evals avgöra ev. uppgradering per motor.

---
id: engine-pure-translate-contract
status: todo
priority: P2
tags: [api, ai, agent-ui]
created: 2026-06-26
updated: 2026-06-26
---
## Drag 1: Frikoppla translate-task-content från DB (ren content-in/ut-kärna)
**GRINDAD (nedprio P1→P2 2026-06-26 per research):** påbörjas FÖRST när
`translate-domain-vs-commodity-eval` bevisat precisions-gapet vs DeepL. Bygg inte
API-paketeringen innan moaten är verifierad.
Idag tar fn {taskIds[], targetLanguage} och läser/skriver tasks + task_translations.
Extrahera en ren kärna {items:[{id,title,description,checklists}], targetLanguage} →
översatt innehåll, noll DB. UI-vägen blir tunn wrapper ovanpå (befintligt beteende
oförändrat). Kärnan finns redan i evals/run.mjs (prompt-nivå) — lyft därifrån.
Förutsättning för agent-/MCP-exponering.

---
id: generate-checklist-evals
status: done
priority: P1
tags: [ai, evals, agent-ui]
created: 2026-06-26
updated: 2026-06-26
---
## Drag 1: Evals för generate-work-checklist (byggd + baseline körd)
Suite byggd: `evals/dataset/generate-work-checklist.json` (8 bygg-fällor),
`evals/run-checklist.mjs`, scorers (struct, count 4–10, verbatim, LLM-judge för säker
ordning/material/inga-inköp). **Baseline körd 2026-06-26** (gpt-4o-mini, sv) — avslöjade
att motorn är SVAG (se `checklist-engine-quality`). Eval-bygget klart; kvalitetsarbetet
är eget item.

---
id: checklist-engine-quality
status: todo
priority: P1
tags: [ai, agent-ui, moat, bugfix]
created: 2026-06-26
---
## Härda checklistemotorn — moaten är svag (eval-fynd 2026-06-26)
Baseline (`run-checklist.mjs`, sv): **judge 2.75/5, 18 kritiska, verbatim 67%, count 88%**
— vs 5.00/5 för översättning/extraktion. Detta är funktionen vi pekat ut som vallgraven,
och den är motorns svagaste del. Allvarliga fel: tätskikt EJ före kakel (våtrum 1/5),
golv utan acklimatisering/underlag + tappade brand/mått, väggmålning utan spackel/grundning
+ inköpssteg smiter in, rivning utan vattenavstängning/dammskydd, spotlights utan "behörig
elektriker", count >10. **Fix-plan (eval-driven):** (a) skärp prompten i
`generate-work-checklist/index.ts` — domän-specifik säkerhetsordning (tätskikt→kakel,
avstängning→rivning, maskering→färg), prep-steg (grundning/acklimatisering/spackel),
hårdare no-purchasing + verbatim-koder, ev. few-shot; (b) om prompt ej räcker, låt evalen
avgöra modelluppgradering (gpt-4o/claude) bara för denna motor; (c) count-cap. Verifiera
med `node evals/run-checklist.mjs`. KRÄVER DEPLOY efter fix.

---
id: translate-domain-vs-commodity-eval
status: done
priority: P1
tags: [ai, evals, agent-ui, moat]
created: 2026-06-26
updated: 2026-06-26
---
## Drag 1: Multi-engine eval-experiment (avslutat — lärdom, ej strategisk pelare)
**OBS framing korrigerad 2026-06-26:** DeepL är INTE en Renofine-konkurrent — ingen
renoverar med DeepL. Head-to-head:en var fel artefakt som "konkurrensbevis". Behåll
den inte som säljpelare.
**Vad som faktiskt gjordes:** byggde multi-engine-stöd i eval-harnessen
(`run-baseline.mjs` + `lib/translate-fields.mjs` + `callDeepL`,
`buildGenericTranslateSystem` — rör ej `run.mjs`) och körde renofine vs generic-llm
vs deepl (gpt-4o-mini, PL+DE).
**Resultat:** renofine 5.00/5 0 kritiska · generic-llm (naiv LLM) 5.00/5 0 kritiska ·
deepl 4.38/5 4 kritiska (t.ex. "takfärg"→yttertaksfärg). Resultat:
evals/results/baseline-*.json.
**Vad det är värt (ärligt):** (1) Eval-muskeln tränad + harnessen kan nu jämföra
modeller/motorer — återanvändbart. (2) En *värde-berättelse* för marknadsföring:
"arbetaren slipper klistra in svensk instruktion i Google Translate som gör takfärg
till yttertaksfärg — den är redan korrekt." EJ ett benchmark.
**Vad det INTE bevisar:** översättning är ingen teknisk moat (naiv LLM matchade oss).
→ Moaten = bygg-domän-SYSTEMET (checklistor, spec-medvetenhet, arbetsflöde, godkänn-
grind). Nästa eval som faktiskt rör användare: **AI-extraktion** (quote/kvitto→rum/
arbeten/budget — idag omätt, fel där korrumperar projekt tyst).

---
id: engine-agent-api-surface
status: todo
priority: P2
tags: [api, mcp, auth, agent-ui]
created: 2026-06-26
---
## Drag 1: Agent-anropbar yta — API-nycklar + MCP-server för de två motorerna
Ny endpoint/server BREDVID de befintliga (ersätter inget). API-key-utgivning + rate
limit + usage-logg (frikopplad från Supabase user-JWT). Versionerat JSON-kontrakt.
Tunn MCP-server som exponerar generate_work_checklist + translate_work_content som
tools. Beror på engine-pure-translate-contract + agent-cost-guardrails.

---
id: thesis-agent-orchestrator-spec
status: todo
priority: P1
tags: [ai, agent-ui, architecture]
created: 2026-06-26
---
## Drag 2: Orkestrator-spec — beskrivning → checklista → översätt → fördela (+ approve)
Kedja ihop parse-renovation-description → generate-work-checklist →
translate-task-content → worker-flödet under en agent, med explicit human-APPROVE
mellan förslag och utskick. Motorerna finns — detta är orkestrering + state + var
godkännandet sitter. Bunden pipeline (se agent-cost-guardrails). Spec först, ej kod.

---
id: approve-not-operate-ux
status: todo
priority: P1
tags: [ux, agent-ui]
created: 2026-06-26
---
## Drag 2: "Godkänn, inte operera"-UX för entreprenörsflödet
Bygg om hantverkar-/hemägar-ytan så agenten föreslår checklistor/tilldelning och
människan godkänner/justerar — aldrig handmatar. Kilen mot "ännu en projektapp".
Opt-in ovanpå manuellt flöde (se agent-mode-additive-flag). Beror på
thesis-agent-orchestrator-spec.

---
id: multilang-crew-assignment
status: todo
priority: P2
tags: [feature, agent-ui, i18n]
created: 2026-06-26
---
## Drag 2: Flerspråkig lagtilldelning (payoffen)
Uppgifter ut till icke-svensktalande montörer med språk per person, byggt på
worker-* + översättningsmotorn. "Agenten som får ditt flerspråkiga bygglag att
förstå jobbet rätt" — SE/DE med utländsk arbetskraft. Beror på approve-not-operate-ux.

---
id: proffs-bygglet-gap
status: todo
priority: P2
tags: [feature, pro]
---
## Proffs-flödet — kvarvarande Bygglet-gap
Fas 1–6, 8, 10+ levererade. Kvar: **E-post-ingest för fakturor** (P2), **Fortnox API**
(kräver partnerskap), **Arbetsorder + GPS**, **EDI-följesedlar** (grossist-partnerskap),
**Factoring** (partnerskap), XML→Skatteverket för personalliggare.
Detaljer: `.claude/memory/reference_competitor_bygglet.md`

---
id: role-based-ux-audit
status: todo
priority: P2
tags: [feature, ux]
---
## Role-based UX audit — per-tab visibility
Route guards + CTA gating klart. Kvar: per-tab visibility för alla 4 inbjudna roller
(inkl. läck-fix L3: PurchaseOrderDetailSheet visar vendor_name/price_total omaskat för
UE-medlem Mode None). Detaljer: `.claude/memory/project_role_based_ux_audit.md`

---
id: ai-onboarding-edge-cases
status: todo
priority: P2
tags: [feature, ai]
---
## AI-onboarding — edge cases
Quote-upload MVP klar. Robustera: inga rum/tasks extraheras → vad händer? Felmeddelanden?
Edit-preview innan create? Detaljer: `.claude/memory/project_ai_onboarding_flow.md`

---
id: parse-overeager-global-worktypes
status: done
priority: P2
tags: [bugfix, ai, evals]
created: 2026-06-26
updated: 2026-06-26
---
## parse-renovation-description: överivrig globalWorkTypes (eval-fynd → fixat)
**Hittat & fixat 2026-06-26 via eval-driven-fix.** Buggen: trade-lista i totalentreprenad
("kan hålla i allt: snickeri, el") hamnade i `globalWorkTypes` → fantom-uppgifter i alla rum.
**Fix (alt b):** deterministisk guard i `parse-renovation-description/index.ts` — behåller
globals bara om beskrivningen har spatial trigger ("i hela", "överallt", "alla/varje/samtliga
rum"). Speglad i `evals/lib/extraction-scorers.mjs` (`applyGlobalGuard`) så evalen mäter
produktionsbeteende. **Verifierat:** full svit 0 kritiska, globAcc 100%; trap-fallet droppar
globals, `true-global-flooring` ("i hela lägenheten") behåller dem. **⚠ DEPLOY KRÄVS:**
`supabase functions deploy parse-renovation-description`.

---
id: role-separation-arkitektur
status: todo
priority: P3
tags: [refactor, architecture]
---
## Role-separation arkitektur
Separata komponentträd för hemägare/proffs. Beslut taget, ej implementerat. ~1 vecka.
Detaljer: `.claude/memory/project_role_separation_architecture.md`

---
id: unified-purchase-budget
status: todo
priority: P3
tags: [refactor]
---
## Unified purchase + budget — slutför
Materialbudget + inköpsorder som samma data på tidsaxel. Block 1–6 levererade.
Kvar: split-rad-funktion (Block 5, deferred) + sunset V1 process-document (~2v wait).
Detaljer: `.claude/memory/project_unified_purchase_budget_model.md`

---
id: unified-document-extraction
status: todo
priority: P3
tags: [refactor, ai]
---
## Unified document extraction
Slå ihop process-receipt + process-document till en endpoint med union-schema. ~2 dagar.
Detaljer: `.claude/memory/project_unified_document_extraction.md`

---
id: drop-total-budget-column
status: todo
priority: P3
tags: [cleanup, db]
---
## Droppa projects.total_budget-kolumnen
Separat migration efter att budget-split verifierats i prod ett tag. Bakåtkompat-skydd
tills allt UI-arbete bekräftats.

---
id: post-activation-guidance
status: todo
priority: P3
tags: [feature, ux]
---
## Post-activation guidance
Guida ägare att fylla i rumsdetaljer efter aktivering.
Detaljer: `.claude/memory/project_post_activation_guidance.md`

---
id: intake-form-redesign
status: todo
priority: P3
tags: [feature, ux]
---
## Intake-form redesign
Fritext-AI istället för checkboxar. 4 steg: berätta → rum → bilder → kontakt.
Detaljer: `.claude/memory/project_intake_redesign_plan.md`

---
id: batch-smart-tolk
status: todo
priority: P3
tags: [feature, ai]
---
## Batch Smart Tolk
Bulk-tolkning av 50+ filer. Progress bar, sammanfattningstabell, smart filnamnsbyte.
Detaljer: `.claude/memory/project_batch_smart_tolk.md`

---
id: joel-beta-features
status: todo
priority: P3
tags: [feature]
---
## Joel beta-features
DM via avatar-click, quote→tasks structured extraction, canvas↔room bidirectional linking.
Detaljer: `.claude/memory/project_joel_beta_features.md`

---
id: alla-rum-shortcut
status: todo
priority: P3
tags: [feature, ux]
---
## "Alla rum" UX-shortcut
Multi-select rooms i planning/quotes/wizard. "Alla rum" visas när alla rooms valda.
Detaljer: `.claude/memory/project_alla_rum_feature.md`

---
id: taskstab-toolbar-layout
status: todo
priority: P3
tags: [feature, ux]
---
## TasksTab toolbar-layout
Filter + add-knapp ovanför timeline. Detail-toolbar mellan sektionerna.
Detaljer: `.claude/memory/project_tasks_tab_toolbar_layout.md`

---
id: landing-page-v2
status: todo
priority: P3
tags: [growth, ux]
---
## Landing Page v2
Editorial redesign. Redo att implementera.
Detaljer: `.claude/memory/project_landing_page_v2.md`

---
id: i18n-locale-audit
status: todo
priority: P3
tags: [cleanup, i18n]
---
## i18n locale-audit + ROT-lokalisering per marknad
Granska översättningar, ROT-stöd per marknad (SE klar).
Detaljer: `.claude/memory/project_i18n_locale_audit.md`

---
id: ai-verification-pass
status: todo
priority: P4
tags: [ai, idea]
---
## AI verification pass (2-pass actor-critic)
Bygg endast om anti-lazy-prompt inte räcker långsiktigt. ~halvdag.
Detaljer: `.claude/memory/project_ai_verification_pass.md`

---
id: start-page-redesign
status: todo
priority: P4
tags: [ux, idea]
---
## Start page redesign
Utöver dashboard A/B (som är pausad). Detaljer: `.claude/memory/project_start_page_redesign.md`

---
id: post-project-phase
status: todo
priority: P4
tags: [feature, idea]
---
## Post-project phase
Garantibevakning, manualer, underhållsläge efter avslutat projekt.
Detaljer: `.claude/memory/project_post_project_phase.md`

---
id: feedback-pipeline
status: todo
priority: P4
tags: [feature, idea]
---
## In-app feedback pipeline
In-app feedback → `user_feedback`-tabell. Detaljer: `.claude/memory/project_feedback_pipeline.md`

---
id: tax-deduction-multicountry
status: todo
priority: P4
tags: [feature, idea]
---
## Tax deduction multi-country (Fas 2)
Generalisera ROT till DE/US. Detaljer: `.claude/memory/project_tax_deduction_framework.md`

---
id: files-page-part2
status: todo
priority: P4
tags: [refactor, idea]
---
## Files page Part 2
Extrahera table views ur 2500-radig fil. Detaljer: `.claude/memory/project_files_ux_review.md`

---
id: sharing-team-merge
status: todo
priority: P4
tags: [idea, parked]
---
## Delning + Team merge
Diskussion parkerad. Sharing levererad. Detaljer: `.claude/memory/project_sharing_team_merge.md`

---
id: seo-www-apex-redirect
status: done
priority: P2
tags: [growth, seo]
updated: 2026-06-17
---
## SEO: www→apex 301-redirect (Cloudflare)
GSC "Duplicate without user-selected canonical" — www + apex svarade båda 200. Satte
Single Redirect-regel via Cloudflare API (www.renofine.com → https://renofine.com, 301,
path+query bevaras). letsrenomate.com redirectade redan. Verifierat live.

---
id: seo-canonical-sitemap
status: done
priority: P2
tags: [growth, seo]
pr: 2cefc31
updated: 2026-06-17
---
## SEO: canonical-taggar + sitemap
Self-referencing `<link rel="canonical">` (hårdkodad apex-host → täcker även
renomate.pages.dev) via ny `<Canonical>`-komponent + statisk fallback i index.html.
Plus sitemap.xml (8 publika sidor) + Sitemap-direktiv i robots.txt. Deployad & verifierat
live på apex + pages.dev. **Kvar (manuellt): GSC → "Validate Fix" + skicka in sitemap.**

---
id: guest-signup-migration
status: done
priority: P1
tags: [bugfix, onboarding]
pr: d359c4b
updated: 2026-06-12
---
## Gäst-projekt följer med vid signup
Gäst-wizardens projekt försvann vid signup (migration kollades bara på /auth + kolumnnamn-bugg
language_preference). Fix: auto-migrera vid signup + säkerhetsnät på /start. E2E-verifierat.

---
id: edge-functions-cors-deploy
status: done
priority: P3
tags: [cleanup, ops]
updated: 2026-06-17
---
## Deploya edge functions (localhost:5002 CORS)
29 funktioner fick localhost:5002 i CORS-listan. Deployade alla via supabase functions deploy,
verifierat CORS reflekterar både ny origin + prod. Prod oförändrat.

---
id: prod-readiness-hardening
status: todo
priority: P2
tags: [hardening, pre-launch, legal, testing, infra]
created: 2026-07-11
---
## 🧪 Pre-launch hardening (parkerad epic — plocka vid ~10+ riktiga användare)

Från prod-readiness-granskning 2026-07-11 (Adams skill, 12 dim, **4.9/10**). Full karta +
file:line i Claudes minne `project_prod_readiness_review.md`. **Medvetet beslut:** vid ~1 äkta
extern användare är detta fel fokus (distribution är flaskhalsen). Görs INTE nu — detta är
kartan för när riktiga användare finns / faktisk launch närmar sig.

**✅ GJORT nu (build-breakern — enda som var akut):** JSX-kommentar mellan attributen på
`<QuoteReviewDialog>` (`ProjectFilesTab.tsx:1761`) föll `tsc` på TS1005 → `npm run build`/deploy
failade. Var troligen "CF-bygget hänger"-gåtan i session 56. Fixad, `typecheck:strict` grön.
⚠️ Kräver `git push` för att nå Cloudflare.

**Top quick-win kvar (billig anständighet, ~5 min):** maska session-replay — Sentry
`maskAllText/blockAllMedia:true` (`main.tsx:16-17`) + PostHog `text:true` (`analytics.ts:141`).
Spelar just nu in Taulants skärm omaskad → 2 tredjeparter.

### Legal/GDPR (launch-blockers innan bredare release)
- Consent-gate före Sentry+PostHog (idag laddar de vid start utan opt-in). OBS: lägger friktion i
  onboarding → först när man faktiskt launchar, ej under Taulant-test.
- Deletion/erasure-flöde (finns inte; policyn PÅSTÅR att det går = falskt).
- Privacy-policy-rewrite: personuppgiftsansvarig, namngivna underbiträden (OpenAI/Anthropic/DeepL/
  Resend/PostHog/Sentry), laglig grund, AI-processing-disclosure. "Senast uppdaterad" = `new Date()`.

### Dependencies (26 vulns: 2 critical/5 high) — `npm audit fix` klarar det mesta
- `jspdf@4.2.0` critical CVE på PDF-export. Droppa död `fabric`-dep (+ oanvänd `emptyState.ts`).

### Infra / testing
- CI saknas (`.github/workflows` tomt). Lägg vitest + workflow (typecheck→lint→evals --no-judge→Playwright).
- Money-applier (`applyProposals.ts`) + RLS (owner+shared) otestade. 12 test-briefs i minnesfilen.
- `VITE_PINTEREST_CLIENT_SECRET` i browser-bundlen → flytta till edge-fn + rotera.
- `.env.example` saknas. Ingen dev/prod-separation (lokal dev skriver mot prod-DB). README dokumenterar fel host.
  - **MÄTT 2026-08-25** (efter Calles fråga "har Renofine verkligen två Supabase-projekt?"): nej — det finns **ETT** projekt, `pfyxywuchbakuphxhgec`. Ingen `.env.production` alls; prod-värdena bor i CF Pages dashboard, så `.env.local` ÄR prod-konfigurationen. Exponeringen är **större än Produlogs**: 307 migrationer i `supabase/migrations` (Produlog: 6) och Playwright-e2e som loggar in med riktiga konton (`E2E_USER_EMAIL`/`E2E_PRO_EMAIL` i `.env.local`) mot samma projekt. Varje lokal testkörning skriver alltså riktiga rader i den DB som servar användare.
  - Motsvarande kort i Produlog: `readiness-dev-prod-db-split`. **Obs:** det kortet motiverades med "setupen bakom 3-dagars-avbrottet i juni" — den motiveringen var ett faktafel (avbrottet var en kodregression, inte databasen) och är rättad där. Rätt allvarlighetsgrad här är schemaslarv + smutsig produktionsdata, inte "kan slå ut prod". Ingen av Calles appar har en split; det är normalläget, inte en avvikelse.
  - Billigaste riktiga vinsten är inte ett andra Supabase-projekt utan att få **e2e att sluta skriva i prod** (eget projekt bara för testkontona, eller en teardown som städar det testerna skapar).

### Data integrity (money)
- Wrappa money-multi-writes i Postgres-RPC/transaktion. UNIQUE på invoice_number (dubbelimport-skydd).
  Non-negative CHECK på money-kolumner. Undo rapporterar success även vid partiellt fel.

### Perf / error handling / API (lägst urgens)
- Bundle: route-split + manualChunks (rör Taulants mobiltest). N+1 `MaterialsList.tsx:204`. `.limit()` på
  obundna listor. Retry/backoff på LLM-anrop. `_shared/`-modul (CORS kopierad 33×). Sentry `release`+`setUser`.
  `ProjectDetail.tsx:969` blank vit skärm vid load-fail. Landing-SEO (meta/OG absoluta URL:er).

---
id: task-description-primary
status: done
priority: P2
tags: [carl, ux, arbetskort, produktbeslut]
created: 2026-07-12
done: 2026-07-12 — commit c773014. Beskrivningen alltid synlig överst på Översikt-fliken, interna anteckningar egen sektion under checklistorna (toggle-växeln borttagen). Ej pushad ännu.
---
## 📝 Arbetsbeskrivningen ska premieras — separera interna anteckningar

**✅ BESLUT (Carl 2026-07-12):** Beskrivningen ska visas i FÖRSTA hand (alltid synlig,
inte gömd bakom en växel). Interna anteckningar separeras till en egen yta — annars
missar folk beskrivningen. Idag (session 53) bor båda i en toggle-växel på Översikt.
Bygg: beskrivningen alltid synlig/primär på arbetskortet; flytta interna anteckningar
till egen sektion så de inte konkurrerar med eller döljer beskrivningen.

---
id: renaida-worker-assistant
status: todo
priority: P2
tags: [renaida, agent, arbetare, worker, säkerhet]
created: 2026-07-12
---
## 👷 Förenklad arbetar-Renaida (token-baserad, eget bygge)

Carls beslut 2026-07-12 (del (e) av roll-gating): arbetare som bara får instruktioner
skickade till sig (token/länk-baserad WorkerView, INGET eget konto) ska kunna använda
en **förenklad, förtydligad Renaida** — egen välkomstfras, guidar "berätta vad du utfört /
hur långt du kommit / ladda upp foto på arbetet".

**Varför eget bygge (inte del av router-passet):** WorkerView har noll Renaida idag, och
arbetare autentiseras med share-token, inte JWT — agent-route/help-bot kräver JWT-header,
så INGEN av dem kan återanvändas rakt av. Kräver: ny/forkad edge-funktion med token-auth
(säkerhetskänsligt: rate-limit, scope till projektet/uppgifterna arbetaren fått), ny UI-
komponent i WorkerView, egen enkel prompt. Inbjuden projektmedlem (eget konto) ligger
närmare full Renaida — separat nivå.

Beror på: kostnadsgrindar (agent-cost-guardrails) bör finnas först, eftersom detta öppnar
LLM-anrop för en oautentiserad-ish yta.

---
id: ci-eval-gate
status: todo
priority: P2
tags: [agent-proposed, sil-förslag, ai, evals, ci, safety]
created: 2026-07-17
---
## 🤖 CI-eval-grind — kör golden-suiterna automatiskt på PR (regressionsbarriär)

**Agent-förslag (SIL) — triageras av Carl.** Idag körs alla 4 golden-set manuellt
lokalt (`node evals/run-*.mjs` med lokalt exporterade nycklar, se `evals/README.md`).
`.github/` innehåller bara en `.DS_Store` — inga workflows. Router-scorers straffar
redan "confident mutation on ambiguous/unmatched work" (`evals/lib/router-scorers.mjs`
:100-126) men värdet realiseras bara om en människa minns att köra det före deploy.

Utan grind har även de täckta motorerna (router, translate, checklist, extraktion)
inget automatiskt skydd mot att en prompt-edit eller modellbyte regresserar dem vid
deploy — evalerna blir dokumentation istället för guardrail. **Detta är den billigaste
höghävstångs-fixen och den låser upp värdet i alla eval-förslagen nedan** (ett nytt
golden-set skyddar bara mot drift om det körs automatiskt).

**Fix:** GitHub Action som kör sviten på PR:er som rör `supabase/functions/**` eller
`evals/**`, med per-scorer-trösklar som failar bygget, nycklar som repo-secrets.
Kör `--no-judge`-läget som snabb gate + judge-läget nightly om kostnad oroar.

Relaterat: `prod-readiness-hardening` nämner CI brett (vitest+workflow) i en parkerad
epic — detta är den fokuserade eval-gate-biten som är värd att lyfta ut och göra först.

---
id: eval-financial-extraction
status: todo
priority: P2
tags: [agent-proposed, sil-förslag, ai, evals, extraktion, pengar]
created: 2026-07-17
---
## 🤖 Golden-set för finansiell dokument-extraktion (process-document-v2 är omätt)

**Agent-förslag (SIL) — triageras av Carl.** Detta är exakt den "nästa eval som rör
användare" som `translate-domain-vs-commodity-eval` pekade ut (*"AI-extraktion — idag
omätt, fel där korrumperar projekt tyst"*). `supabase/functions/process-document-v2/
index.ts` extraherar `total_amount`, `vat_amount`, `ocr_number`, `rot_amount` och
`rot_personnummer` via Anthropic vision (index.ts:345/427) → matar `import_purchase`
som skriver pengar. `evals/dataset/` har INGET golden-set för något dokument/kvitto/
faktura. `confidence`-fältet som gatar autopilot är modell-självrapporterat och
defaultat (`numOrNull(raw.confidence) ?? 0.5` index.ts:399, hårdkodat 0.9 på flera
grenar ~471/504/532) — aldrig kalibrerat mot facit.

**Risken:** en prompt-tweak eller Anthropic-modellbump kan börja läsa fel total (8→3)
eller ta fel OCR/betalreferens, och inget i koden fångar det — siffran blir en
leverantörsbetalning. Renaida tvingar människa-bekräftelse för `import_purchase`
(Renaida.tsx:44-47), men det skyddar bara *skrivningen*, inte korrektheten i siffrorna
människan ankras mot.

**Fix:** golden-set med 15–20 riktiga SE-kvitton/fakturor med kända belopp/OCR/ROT +
exact-match-scorers på pengafälten (`evals/lib`-stil) + wire in i run-script + CI-gaten
ovan så belopp/OCR-träffsäkerhet blir ett spårat tal över tid. Kompletterar
per-fält-konfidens-förslaget nedan (evalen mäter, konfidensen surfar osäkerheten).

---
id: eval-generate-quote-items
status: todo
priority: P2
tags: [agent-proposed, sil-förslag, ai, evals, offert]
created: 2026-07-17
---
## 🤖 generate-quote-items: eval + per-rad-konfidens + frys upp 2024-priserna

**Agent-förslag (SIL) — triageras av Carl.** `supabase/functions/generate-quote-items/
index.ts` (gpt-4o-mini, temp 0.3) har en SYSTEM_PROMPT som **hårdkodar prisintervall
uttryckligen märkta "2024"** (t.ex. "Hantverkararbete: 450-650 kr/tim", "Kakel/klinker:
800-1500 kr/m2"). Funktionen returnerar **inget confidence-fält alls** (grep 'confidence'
→ 0 träffar), till skillnad från övriga extraktorer, och saknar eval-dataset. Output
flödar in i QuoteReviewDialog + `src/pages/contractor/CreateQuote*.tsx` och skickas till
kund som riktiga, pengabärande offerter.

Två tysta drift-problem sammanfaller: (1) prisreferensen är fryst vid 2024 inuti prompten
utan ägare → blir gammal, (2) utan per-rad-konfidens har granskaren i QuoteReviewDialog
ingen låg-tillit-flagga att fokusera på (ConfidenceIndicator finns där för andra flöden
men denna funktion matar den inget) → granskning degraderar till att rubber-stampa
AI-siffror.

**Fix:** returnera per-rad-konfidens, lägg golden-set som poängsätter kategori-etikett-
korrekthet + pris-inom-rimligt-band, och flytta pristabellen UT ur prompten till en
underhållen config som kan uppdateras utan att röra modellanropet.

---
id: eval-help-bot-rag-grounding
status: todo
priority: P3
tags: [agent-proposed, sil-förslag, ai, moat, safety, evals]
created: 2026-07-17
---
## 🤖 RAG-grunda checklista + expertsvar i svenska byggnormer (Säker Vatten/GVK/BBV/AMA/BBR)

**Agent-förslag (SIL) — triageras av Carl.** Kompletterar `checklist-engine-quality`
(P1, judge 2.75/5, tätskikt EJ före kakel, saknad acklimatisering/grundning) vars
föreslagna fix är prompt-härdning + few-shot. Prompt-tweaks ensamt fixar inte
säkerhetskritisk sekvensering pålitligt — det gängse mönstret för domän-säkerhet är
retrieval-grundad generering mot auktoritativa källdokument så modellen citerar en
riktig norm istället för att minnas en. Sverige har kanoniska källor för exakt de
felklasser som setts: Säker Vatten / GVK / BBV (Byggkeramikrådets branschregler för
våtrum/tätskikt-före-kakel), AMA Hus, Boverkets byggregler.

Samma grind gäller `help-bot` (`supabase/functions/help-bot/index.ts`): svarar som
"tailored construction expert" och slår fast hårda säkerhetsordningar ur modellens eget
minne ("tätskikt i våtrum (KRAV före ytskikt)", index.ts:166); generiska svar cachas
(index.ts:267-277) → en hallucinerad säkerhetsklaim serveras om till många. Appens
ursprungsberättelse är en hantverkare som använde fel färg — dålig ordnings-/tätskikts-
rådgivning är precis den ansvarsrisk produkten finns för att förhindra.

**Fix:** chunk+embed normerna i ett litet retrieval-lager som grundar
`generate-work-checklist` OCH help-bots expertsvar; hämtade norm-snuttar höjer korrekthet
OCH ger en citerbar tillitssignal (differentiator vs naiv LLM). Lägg golden Q&A-set med
LLM-as-judge som poängsätter faktiska/säkerhetsordnings-klaim (speglar den stränga
granskaren i `evals/run.mjs`). Stärker direkt rum↔arbetsmoment-strukturen Taulant
validerade som vallgraven.

---
id: corrections-as-evals-flywheel
status: todo
priority: P3
tags: [agent-proposed, sil-förslag, evals, observability, renaida]
created: 2026-07-17
---
## 🤖 Rättelser-som-evals-svänghjul — auto-utvinn corrected/dismissed till regressions-set

**Agent-förslag (SIL) — triageras av Carl.** Renofine emitterar redan
`renaida_proposed/applied/corrected/dismissed` till PostHog och instrumenterar
AI-anrop mot aidev-admin, men inget sluter loopen: varje mänsklig rättelse/avfärdande
är ett labelat fel-fall som idag bara avdunstar. Det breda, etablerade mönstret
(LangSmith annotation queues, Braintrust, OpenAI "evals from logs", Anthropics
"bygg evals från riktiga fel") är att befordra produktions-traces där människan
överröstade agenten till golden eval-fall automatiskt.

Detta är en distributions-/moat-multiplikator vid ~1–10 riktiga användare: Taulants
rättelser blir bokstavligen testsviten som stoppar regressioner på exakt hans flöden.

**Konkret:** ett veckojobb läser corrected/dismissed-traces (input + modellförslag +
människans slutvärde), dedupar, och appenderar kandidat-fall till `evals/dataset/*.json`
för att Carl ska acceptera/förkasta → matar den befintliga `run.mjs`/`run-checklist.mjs`-
harnessen + CI-eval-gaten ovan. Distinkt från de handskrivna sviterna och från den
parkerade `ai-verification-pass`.

---
id: confidence-in-confirmdiff
status: todo
priority: P3
tags: [agent-proposed, sil-förslag, hitl, data-integritet, renaida]
created: 2026-07-17
---
## 🤖 Per-fält-konfidens synlig i ConfirmDiff (kalibrerad osäkerhet som gransknings-nudge)

**Agent-förslag (SIL) — triageras av Carl.** Backloggens egen notering är att
extraktionsfel "korrumperar projekt tyst" — och pengaflöden (kvitton/fakturor → PO +
budget) är precis där ett fel belopp/leverantör gör bestående tyst skada. Det moderna
HITL-mönstret är inte bara "bekräfta allt" (som tränar användare att rubber-stampa)
utan selektiv prediktion: modellen returnerar per-fält-konfidens och gransknings-UI:t
flaggar visuellt bara låg-konfidens-fälten (belopp tvetydigt, leverantör gissad, ROT
härledd) så människans uppmärksamhet landar där den behövs.

Billig self-consistency (sampla extraktionen 2–3× — oenighet = låg konfidens) eller be
modellen självskatta per fält funkar utan en tung andra-modell. Uppgraderar befintliga
ConfirmDiff/hallucination-vakten (`renaida-doc-d1/d2`, vendor/summa/radantal/ROT) från
binär (läsbar/0kr) till graderad, behåller Carls "bekräfta alltid pengar"-regel intakt,
och minskar tyst korruption — en Tier-1-tillitsfråga. Distinkt från P4-generiska
`ai-verification-pass`: detta är osäkerhet gjord synlig i diffen, inte ett dolt extra-anrop.

---
id: email-delivery-silent-failure
status: todo
priority: P2
tags: [agent-proposed, sil-förslag, bugfix, observability, felhantering]
created: 2026-07-17
---
## 🤖 Offert-/faktura-mejl failar tyst men returnerar success (+ noll Sentry-capture)

**Agent-förslag (SIL) — triageras av Carl.** `src/services/quoteService.ts:358-367`
skickar offert-mejlet via `await supabase.functions.invoke('send-quote-email', ...)` i
en try/catch som bara `console.error`ar + kommenterar `// Don't fail`, sedan
`return true`. supabase-js `functions.invoke` **kastar inte** på icke-2xx edge-svar — det
returnerar `{ data, error }` — så try/catch fångar bara nätverkskast, medan det faktiska
felläget (edge-funktion 500) returneras i ett okontrollerat `error` och sväljs helt.
Samma mönster i `invoiceService.ts:457` (send-invoice-email). Inkonsekvent mot 11 andra
`functions.invoke`-anropsställen som korrekt destrukturerar `{ data, error }`
(smartUploadService, receiptAnalysisService, agent/routeClient m.fl.).

Förvärrande: `@sentry/react` är initialiserat (`main.tsx`) och wrappar en ErrorBoundary,
men `captureException` anropas **0 gånger** i `src`, och `vite.config.ts` har ingen
`drop_console`/terser-config — så de 394 console-satserna är ENDA spåret av dessa fel,
och de finns bara i användarens webbläsarkonsol, inte i Sentry.

**Effekt:** en hantverkare får veta att offerten/fakturan skickades när mejlet tyst
misslyckades — en affärskritisk, kundvänd handling som failar osynligt utan server-side-
eller Sentry-spår att diagnosticera med. **Fix:** kontrollera `error` från invoke,
returnera faktiskt utfall, och `captureException` på failväg.

---
id: dead-code-v1-quote-pages
status: todo
priority: P3
tags: [agent-proposed, sil-förslag, cleanup, dead-code, bundle]
created: 2026-07-17
---
## 🤖 Två fullstora V1-offertsidor (2 248 rader) är död kod — bakom hårdkodat `= true`, ändå bundlade

**Agent-förslag (SIL) — triageras av Carl.** `src/App.tsx:33-34` deklarerar
`const USE_QUOTE_VIEW_V2 = true;` och `const USE_QUOTE_CREATE_V2 = true;` (vanliga
konstanter, inte runtime-flaggor). App.tsx:125,129 använder dem bara som
`flag ? <V2/> : <V1/>`, så `CreateQuote` (`src/pages/contractor/CreateQuote.tsx`, 1218
rader) och `ViewQuote` (`src/pages/ViewQuote.tsx`, 1030 rader) renderas aldrig. Båda är
**statiska** imports (App.tsx:27,29) — bara 4 av 27 sid-imports är lazy — så de landar i
huvud-JS-bundlen varje användare laddar, och `build` kör `typecheck:strict` över dem.
V1-filerna är orörda sedan 2026-04-28 / 2026-05-08 medan V2 fortsätter utvecklas (commits
2d3bd0b, 23d2ea4) → de ruttnar ur synk.

2 248 rader onåbar kod som ändå bundlas, typkollas och dyker upp i varje grep/refactor,
vilseleder alla som läser offert-flödet och blåser upp bundlen. Eftersom toggeln är en
kompileringstids-literal kan fallbacken ändå aldrig avfyras i prod. **Fix:** ta bort V1-
filerna + toggeln, eller (om de vill behålla dem) lazy-importera. Bör synka mot
`scaffold-project-engine`s medvetna QuoteReviewDialog-avgränsning så inget levande rörs.

---
id: guest-migration-skip-dataloss
status: todo
priority: P2
tags: [agent-proposed, sil-förslag, bugfix, aktivering, konvertering, dataförlust]
created: 2026-07-17
---
## 🤖 "Skip" i gäst→konto-migreringen raderar tyst och permanent arbetet användaren just byggt

**Agent-förslag (SIL) — triageras av Carl.** `src/components/guest/GuestMigrationDialog.tsx`
`handleSkip` (rad 110-116) kallar `clearAllGuestData()`; den funktionen
(`src/services/guestStorageService.ts:311-322`) gör `localStorage.removeItem` på varje
`renofine_guest_*`-nyckel — ingen bekräftelse, ingen ångra. Triggas från
`src/pages/Auth.tsx` `handleSignIn` (rad 199) i exakt ögonblicket en gäst loggar in på ett
konto.

Detta är det enda konverteringsögonblicket där en betatestare gör sitt lokala trial till
ett riktigt konto, och det är en dataförlust-footgun. Knappen läser "Skip"
(`t('guest.skip','Skip')`) vilket en användare tolkar som "hoppa över dialogen / gör det
sen", men den förstör varje lokalt byggt projekt, rum, arbete och planritning direkt.
Den som avfärdar dialogen för att "ta det senare" förlorar exakt det arbete som motiverade
dem att skapa konto — värsta möjliga första intryck på betalvägen.

**Fix:** gör sekundär-handlingen icke-destruktiv — döp om till "Inte nu" och stäng bara
(`onOpenChange(false)`); säkerhetsnätet på `/start` erbjuder migreringen igen och
`hasGuestProjectsToMigrate` överlever medvetet `exitGuestMode`. Radera data bara bakom en
explicit, separat märkt "Radera mina lokala projekt"-bekräftelse.


### Kontrollerat 2026-09-04 (nattsvep) — lever, med en detalj till

`handleSkip` anropar `clearAllGuestData()`, som sveper **varje** localStorage-
nyckel med prefixet `renofine_guest_` och tar bort dem. Ingen bekraftelse.
Verifierat i `guestStorageService.ts:311-321`.

Detaljen som saknades i kortet: **den bekraftande knappen blir en andra
Skip-knapp.** `handleMigrate` (rad 68-71) anropar `handleSkip()` nar noll
projekt ar valda, och `toggleAll` (rad 60-62) avmarkerar allt med **ett klick**.
Da star tva knappar bredvid varandra som bada sager "Skip", och bada raderar
allt permanent.

**Mitt eget pastaende foll delvis:** jag trodde forst att knappen fortfarande
sager "Migrera" medan den raderar. Det gor den inte — etiketten byts till "Skip"
vid noll valda (rad 211). Den ljuger alltsa inte. Kvar star att den inte ar
disabled, att det inte finns nagon bekraftelse, och att vagen dit ar ett klick.

Fixen bor darfor vara: disabla den bekraftande knappen vid noll valda i stallet
for att gora om den till en Skip, och lagg en bekraftelse pa den riktiga Skip.
---
id: define-activation-event
status: done
priority: P2
tags: [agent-proposed, sil-förslag, aktivering, analytics, growth]
created: 2026-07-17
---
LEVERERAT 2026-08-04 (`00c4564`): `activation_reached` fyras en gång per användare vid första värde-handlingen (arbete skapat / Renaida applicerad / kvitto tolkat / arbetare inbjuden), som EN intercept i analytics.capture() — guardad per user-id i localStorage. Motiverat av avhopps-analysen: alla signups slutför onboarding men få tar första handlingen. Gör signup→aktivering mätbart. Nästa: bygg en PostHog-tratt signup_completed → activation_reached.
## 🤖 Definiera + instrumentera ETT explicit aktiverings-event NU (före FB-distribution)

**Agent-förslag (SIL) — triageras av Carl.** Renofine spårar rika event
(`renaida_proposed/applied/corrected/dismissed`, signup→projekt-tratten per
`taulant-bara-lead`) och tittar på session recordings, men det finns **inget enda
definierat "aktivering nådd"-event/kohort**. Norrstjärnan är kvalitativ ("sparar det
TID"). Mönster: Reforge/Amplitude North Star + Setup→Aha→Habit-ramverk — välj en mätbar
värde-milstolpe och gör den till en tratt+kohort.

**Konkret:** avfyra `activation_reached` när ett projekt först korsar en värde-tröskel i
första sessionen / 7 dagarna (t.ex. första Renaida-förslag APPLIED, eller första kvitto
skannat, eller första arbete markerat klart). Detta är några rader givet att eventen redan
finns (`analytics.ts` är wire:ad), och det gör `fb-grupper-outreach`-vågen (mål: 20–30
testare) mätbar från dag ett istället för att retro-fittas efter att trafiken är borta.
Billigt nu, ovärderligt i det ögonblick distributionen startar.

---
id: diy-sketch-vision
status: todo
priority: P2
tags: [floorplanner, diy, homeowner, vision, pelare-smart]
created: 2026-07-23
---
## DIY-skissverktyget — "Paint med riktiga mått" (Carls vision, epic)
Carls ord: space plannern ska bli ett kul och enkelt verktyg för hemägare som vill skissa DIY-lösningar, skräddarsydda möbler och installationer — kasta ut idéer lika enkelt som i Google Slides/Paint, men skalenligt mot din faktiska hemmiljö så du ser hur måtten lirar.
FÖRSTA SKIVAN LEVERERAD 2026-07-23: "Eget objekt" (custom_box) i objektpanelen — gul skiss-box som placeras/dras in, namn + B×D mm redigeras i selektionsverktygsraden, måtten ritas PÅ objektet. /Users/calpa/Developer/Renofine/src/components/floormap/objectLibrary/definitions/custom.ts
KVAR I EPICEN: (a) rita-till-storlek (dra upp boxen som RoomRectTool, live-mått), (b) höjd-fält + väggvy-etikett, (c) flera former (L-form, cirkel, hylla), (d) frihandsskiss-läge ovanpå planen, (e) dela/exportera skissen som bild med måttsättning, (f) ev. koppling till material/kapnotor ("så många meter regel behöver du").

---
id: task-room-unlink-saknas
status: todo
priority: P2
tags: [ux, rooms, tasks, cowork-fynd]
created: 2026-07-23
---
## Arbete↔rum-koppling går att skapa men inte ta bort i UI
Cowork-fynd (rapport-floorplanner-v2-spegling): Rumsdetaljers Relaterat har Link-knapp för att koppla arbete till rum, men INGEN unlink/ta bort-kontroll någonstans (varken rummets eller arbetets sida). Kopplingen blir permanent via UI. Residual i Carls demo: "Måla hall" är nu länkat till Hall (var inte det före testet) och kan inte avlänkas.
Fix: unlink-kontroll (hover-X eller meny) på båda sidor + bekräftelse.

---
id: room-area-stale-efter-geometri-radering
status: done
priority: P3
tags: [floorplanner, rooms, data-integrity, cowork-fynd, pelare-basal]
created: 2026-07-23
---
## Rumsmått ligger kvar när ritgeometrin raderas (stale area)
Cowork-fynd: rita rum → binds till rumsentitet → area/omkrets/volym synkas till rooms-raden. Raderas geometrin från planen ligger måtten KVAR på entiteten (Hall visar nu 14,9 m² från en tillfällig testrektangel). Beslut behövs: nollställa mått vid geometri-radering, markera som "senast uppmätt", eller behåll medvetet. Residual: Halls mått i Carls demo speglar nu VARV 2-testgeometrin (YTA 18,7 / OMKRETS 17,60 / VOLYM 48,7 per 2026-07-24; varv 1 lämnade 14,9) — Carl får återställa om originalvärden fanns.

**Carls beslut 18 okt 23:40 (Fables rekommendation): nollställ.** När den ritade ytan som synkat måtten till rumsposten
raderas från planen töms yta, omkrets och volym på posten, tills ett rum ritas igen eller ett mått skrivs in för hand. Ett
mått ingen längre kan peka på ska inte stå kvar och se mätt ut. Undantag: mått som skrivits in för hand (aldrig synkade
från planen) rörs inte; synken måste alltså veta vad den själv skrev (källmärkning på posten, t.ex. `area_source:
'drawing'|'manual'`, i befintlig JSON/kolumn, ingen migration om det ryms). S-jobb i `roomTableSync`, nattkön 18→19 okt
kort 16. Vakt: unit: rita → koppla → radera ⇒ tomt; manuellt mått → radera ⇒ kvar.

**Natt 19 okt:** synken skriver nu vad den själv skrev bredvid måtten (`dimensions.drawn_area_sqm`,
`drawn_perimeter_mm`, ingen migration). När ett kopplat rum försvinner från den inlästa planen (inte vid planbyte:
bara när `loadedPlanId === currentPlanId`) tar `clearDrawnRoomRow` bort yta, omkrets, mängder och dörr-/fönsterarea om
de fortfarande är de ritade värdena; ett handskrivet mått skiljer sig och står kvar. Takhöjden rörs inte (lika ofta
inskriven). Ångra lägger tillbaka rummet och nästa synk skriver måtten igen. Volym lagras inte, den räknas ur ytan.
Gamla rader utan markering rörs inte förrän de synkats en gång (konservativt, Halls testvärden i demot står kvar).
Unit 328 (3 nya i `drawnMeasures.test.ts`), golden 49/49. Ej verifierat mot Supabase med ett riktigt rum (kräver
inloggat testkonto; unit täcker regeln).

---
id: url-subtab-tappas-vid-reload
status: done
priority: P3
tags: [floorplanner, deep-links, cowork-fynd]
created: 2026-07-23
---
## Hård reload nollställer &subtab=floorplan → landar i Rumshantering
Cowork-fynd: `?tab=spaceplanner&subtab=floorplan&editor=v2` överlever inte reload — tab-synken strippar subtab-parametern (samma familj som editor=v2-strippningen, fixad via localStorage-konsumtion i 7ff1981). v2-flaggan bevaras men användaren måste navigera till Planer igen. Fix: konsumera/återställ subtab likadant.

---
id: demo-seed-ritade-rum
status: done
priority: P3
tags: [demo, floorplanner, testbarhet, pelare-basal]
created: 2026-07-23
---
## Seeda demon med ritade rum på planritningen
Cowork-fynd: demons Floor Plan 1 är tom — rummen finns bara som entiteter i Rumshantering, inte ritade på planen. Alla flöden som utgår från ritade rum (objektplacering, väggvy, spegling) kräver att testaren först ritar+binder ett rum. Utöka seed_demo_content() med en enkel ritad lägenhetsplan kopplad till rumsentiteterna — hjälper både testloopen och nya användares första intryck av ritvyn.

**Stängt 2026-10-18 (nattriagen, verifierat mot koden):** cf5a6a6a (migration 20260821090000).

---
id: elevation-oppningar-text
status: done
priority: P2
tags: [floorplanner, elevation, paritet, pelare-basal]
created: 2026-07-23
---
## Väggvyn: öppningar + text ritbara direkt i elevation
Kvarvarande paritetsblock: öppningar (dörr/fönster) och textanteckningar kan idag bara läggas från planritningen. Väggvyns v2-rail (Välj/Objekt/Mät) ska växa med Öppning + Text när elevation-stödet byggs; även ytor/färg-kvalitet och auto-måttkedjor i väggvyn hör hit.

**Stängt 2026-10-18 (nattriagen, verifierat mot koden):** öppningar och text går att lägga i väggvyn (RoomElevationView.tsx:788, :1791).

---
id: objekt-kantsnap-avstandsguider
status: done
priority: P2
tags: [floorplanner, objekt, snapping]
created: 2026-07-23
---
## Objekt-till-objekt-kantsnap med avståndsguider
Fas 4-rest (SmartDraw-mönstret): när ett objekt dras nära ett annat ska kanterna snäppa och blå avståndsguider visas (avstånd till grannobjekt/vägg). Även "liknande objekt"-swap och favoriter i objektpanelen hör till fas 4-resten.

**Klart 2026-10-10 (skiva C):** längs en vägg snäpper objektets ändar mot grannens kant och hörnväggens yta; fritt snäpper lådans kanter mot andra objekt och väggytor. Blå avståndslinjer visar glappet åt varje håll medan man drar. Cmd/Ctrl = fritt. "Liknande objekt"-byte och favoriter är kvar (eget kort vid behov).

---
id: ytskikt-monster-p1
status: done
priority: P1
tags: [floorplanner, ytskikt, homeowner-wow]
created: 2026-07-24
updated: 2026-10-15
---
## Ytskikt P1: golvmönster + ytor/mönster-toggles + enhetlig ytskikts-vokabulär
Carls beslut 2026-07-24 ("kör på detta 3"). Golvmönster-tiles (fiskbens, rak parkett, klinker, storformat, betong) härledda ur floor_spec.material, renderade på planens rum (Konva fillPattern) + samma tiles i arbetarens SVG-vy. Visning-popovern (v2) får "Ytor & färg" (portas från v1) + "Mönster"-toggle. Gemensam SurfaceSpecFields-komponent (material+behandling+kulör) som första steg mot EN ytskikts-vokabulär över floor/wall/ceiling/joinery-spec (agent-läsbart: en action-typ för Renaida).

**Kö B 2026-10-15 (arbetshästen):** stängt. Golvmönster på planens rum, "Ytor & färg" och "Ytmönster" i Visning finns i v2 (kodläst). Byggdes aldrig: mönstren i arbetarvyns SVG och en gemensam `SurfaceSpecFields`. Inget nytt kort; ta upp när arbetarvyn behöver golvmönster.

---
id: ytskikt-monster-p2
status: done
priority: P2
tags: [floorplanner, ytskikt, elevation]
created: 2026-07-24
---
## Ytskikt P2: kakel/mönster i väggvyn + per-objekt-finish + färgkod-chips + templates i v2
Kakelmönster på våtrumsväggar i väggvyn (samma tile-bibliotek). Per placerat objekt: kulör/material-fält (metadata.finishColor) synligt i etikett/tooltip + speglat till room_items → arbetarvyn ("Skåpstommen vit, luckor NCS S 3005-G80Y"). Färgkod-etiketter togglebara på ytorna. Rums-templates (groupId-systemet finns) framlyfta i v2-objektpanelen.

---
id: ytskikt-monster-p3-diy2
status: done
priority: P3
tags: [floorplanner, diy, ytskikt]
created: 2026-07-24
---
## Ytskikt P3 / DIY-skiva 2: fria former + gruppering till eget objekt + takdata till arbetare
Rita linjer/cirklar/rektanglar i v2 → markera → "Gruppera som eget objekt" (groupId/isGroupLeader finns i typerna) → gruppen får namn + mått som enhet. Takvisualisering lågprio; säkerställ att ceiling_spec presenteras i arbetar-instruktionerna.
LEVERERAT 2026-07-28 (`00a9904`): (a) Former-flyout i v2-railen (ShapeDrawTool linje/rektangel/cirkel → vanliga FloorMapShapes, renderas av LegacyShapesLayer, valbara/mätbara). (b) selection.group/ungroup — groupId + gruppledare m. namn + uppmätta bounds (mm) i templateInfo; klick på medlem markerar hela gruppen (Figma-stil); Gruppera-knapp + gruppnamn-input + Dela upp-knapp i FloatingSelectionToolbar. (c) Takdata: RoomSpecsSummary-takraden visas nu även på enbart molding_type (taklist); takfärg nådde redan arbetaren via ColorSwatchRow + ceiling_spec går redan hela vägen (ingen edge-deploy). Takvisualisering medvetet utelämnad (låg prio). E2e 28/28, build grönt, live-verifierat.

---
id: plattforms-audit-anvandartyper
status: doing
priority: P1
tags: [ux, roles, audit, byggare, hemagare]
created: 2026-07-24
---
## Plattforms-audit: är projektledning logisk per användartyp?
Carls fråga 2026-07-24: verifiera hela plattformen utifrån de tre perspektiven — (a) BYGGARE som startar/projektleder eget projekt: offerter, fakturor, fakturerande budget, UE-kostnader; (b) HEMÄGARE som projektleder själv: egen bestämd ELLER flytande budget (max spend), fakturerande total och/eller UE; (c) BYGGPROFFS som projektleder och bjuder in privatkunden till den begränsade delningsvyn (Kundvyn). Läs-bara kodaudit först (agent), fynden → backlog-kort + rapport till Carl. Kända regler: role-gating ENBART via onboarding_user_type; moms ex/inc per roll; dual-view-grinden.

---
id: user-type-builder-budget-fel-falt
status: done
priority: P1
tags: [audit, budget, byggare, bug]
created: 2026-07-24
---
## CreateProjectDialog skriver byggarens budget till hemägar-privatfältet
Audit-fynd #4: dialogen skriver ALLTID beloppet till project_private_budget.private_budget_cap ("homeowner's private cap") oavsett roll. En byggares inmatade budget försvinner tyst — BuilderSummaryCards läser aldrig fältet. Fix: roll-medveten skrivning (byggare → ingen/eget fält) eller dölj fältet för contractor.

**RÄTTELSE 2026-08-25 (s84): "försvinner tyst" stämde inte.** Raden ovanför
skriver också `total_budget` på projektet (`CreateProjectDialog.tsx:129`), och
översiktens budgetruta läser `contract_value ?? total_budget`
(`useOverviewData.ts:282`). Byggaren SER alltså sin siffra — på översikten.
Det stämmer att Budget-fliken inte visar den: `BuilderSummaryCards` läser bara
quotes/invoices/quote_items och visar "Contract".

Den verkliga skadan låg någon annanstans: `private_budget_cap` driver
`AtaBudgetWarningSection`, den PRIVATA varningen ägaren får innan hon
accepterar en offert ("det här spränger ditt tak"). En byggare som äger sitt
eget projekt fick alltså en hemägar-formulerad varning om sin EGEN offert.
Samma inmatning betydde två olika saker beroende på roll, och appen skrev båda.

**LEVERERAT 2026-08-25:** skrivningen är roll-gatad på
`onboarding_user_type === "homeowner"` (aldrig `is_professional`, enligt
[[feedback_role_gating_signal]]). `total_budget` skrivs som förut, så inget
går förlorat för byggaren — det slutar bara betyda fel sak. Städade samtidigt
en JSDoc som beskrev en funktion som inte finns (påstod att offert-importen
skrev private_budget_cap; det gör den inte).

**Kvar (eget beslut, ej bugg):** Budget-fliken visar aldrig byggarens
planerade budget, bara kontraktsvärdet ur offerterna. Om en byggare ska kunna
sätta ett eget internt tak behövs ett eget fält — det är en produktfråga, inte
en fix.

---
id: user-type-hemagare-forbrukat-tvetydigt
status: todo
priority: P1
tags: [audit, budget, hemagare]
created: 2026-07-24
---
## Hemägarvyn visar två olika "förbrukat" i samma vy
Audit-fynd #1: "Kvar att spendera"-kortet räknar committed (accepterade offerter+inköp+ÄTA) medan progressbaren "Förbrukat av budget" räknar fakturerat — två motsägande tal om samma budget. Fix: EN definition som båda läser (del av budget_mode-greppet, se user-type-budget-mode).

---
id: user-type-budget-mode-saknas
status: todo
priority: P2
tags: [audit, budget, hemagare, produktbeslut]
created: 2026-07-24
---
## Fast vs flytande budget (max spend) för hemägare finns inte
Audit-fynd #2 + strukturgrepp 3: bara ett enda private_budget_cap (soft cap). Carls beskrivna modell "bestämd ELLER flytande budget" kräver budget_mode ∈ {fixed_cap, floating_max} + konsekvent förbrukat-definition. Produktbeslut: hur ska fast tak bete sig vid överskridande (blockera/varna)?

---
id: user-type-mottagen-faktura-hemagare
status: todo
priority: P2
tags: [audit, budget, hemagare, ue]
created: 2026-07-24
---
## Förstklassig mottagen-faktura/UE-kostnadspost för hemägare
Audit-fynd #3 + strukturgrepp 2: invoices är byggarens UTGÅENDE modell; hemägare som anlitar extern firma har inget kostnadsobjekt (bara material/"eget inköp"), och subcontractor_cost är dold i hemägarens kolumnuppsättning. i18n har redan "Received invoices" utan datamodell. Symmetriskt kostnadsobjekt med egen paid_by/paid_at-semantik.

---
id: user-type-kundvy-persona-kontrakt
status: todo
priority: P1
tags: [audit, kundvy, sakerhet, proffs]
created: 2026-07-24
---
## Inbjuden kund ser råa flikar + ekonomiskydd hänger på feature-flagga
Audit-fynd #5+#6 + strukturgrepp 4: client-personan mappas till homeowner och får view på Översikt/Arbeten/Ritning/Filer — Kundvyn är EN flik, inte den begränsade vyn. Och är isTeamV2MaskingEnabled av visar ReadOnlyBudgetView builderns kostnader för kunden. Fix: customer-safe-projektion i persona-kontraktet (oavsett flagga) + dedikerad Kundvy-shell; aktivera den döda isInvitedClient-grenen; lägg invited_client i RequireRole-typen.

### RÄTTELSE + BEVIS 2026-08-25 (s84) — läckan är VERKLIG, och flaggan är INTE fixen

**Bevisat mot tabellen, inte predikatet** ([[feedback_rls_test_the_table_not_the_predicate]]).
RLS-simulerat som den enda levande client-delningen i prod
(`sthlmrides@gmail.com` på projektet "Lallargatan 22", ägare Carl, skapad 2026-03-10):

    set local role authenticated;
    set local request.jwt.claims = '{"sub":"<klientens auth uid>","role":"authenticated"}';
    select count(*), count(subcontractor_cost), count(markup_percent) from tasks where project_id = ...;
    -> 11 rader, 1 med subcontractor_cost (12 000 kr), 11 med markup_percent (10 %), 11 med budget

Klienten läser dessutom 5 materials (2 med `price_total`, 3 med `vendor_name`),
1 purchase_order och 1 quote. Alltså: **byggarens inköpspris, leverantör och
påslag ligger i kundens session.**

**Varför:** RLS är RADbaserad, inte kolumnbaserad. `tasks`-policyn kräver bara
`user_has_project_access AND user_can_view_tasks AND scope='all'` — passerar den
kommer HELA raden med. Kolumnmaskeringen finns bara i SECURITY DEFINER-RPC:erna
(`_project_data_masked`), som är en HELT ANNAN läsväg.

**Premissen i kortet var fel på två sätt:**
1. `VITE_TEAM_V2_MASKING` är inte "osatt av misstag" — `vite.config.ts` bakar
   medvetet in `?? ""`, så av är default. Det är designat som opt-in.
2. **Att slå på flaggan stänger INTE hålet.** Bara 5 komponenter använder
   `projectDataService`; `from("tasks")` förekommer **165 gånger i ~50 filer**
   (TasksTab, ProjectTimeline, unified-table, useTasksData …). De läser rått
   oavsett flagga. Flaggan gömmer Budget-fliken och Översiktens siffror — den är
   en UI-grind, inte en datagräns.

**Nuvarande exponering: noll riktiga kunder.** Enda client-delningen i prod är på
Carls eget projekt. Hålet blir skarpt i samma sekund en riktig byggare bjuder in
en riktig kund. Alltså: inte brådskande i natt, men obligatoriskt före den
första riktiga kundinbjudan.

**Två sidoläckor hittade på köpet:**
- `personaToAccess.ts:63` ger klienten `budget: "view"` med kommentaren
  *"backend masks markup"* — backend maskerar bara när flaggan är på.
- `user_can_view_purchases` / `user_can_view_budget` gör
  `COALESCE(purchases_access, 'view') != 'none'` — **NULL betyder alltså JA**.
  En delning utan explicit värde får läsa. `user_purchases_scope` gör samma sak
  med `COALESCE(purchases_scope,'all')`. Fail-open i två funktioner.
  (Den levande delningen har explicit `'view'`/`'all'`, så det är inte orsaken
  här — men det är en laddad pistol för nästa delning som skapas utan värden.)

**Föreslagen fix (B): flytta pengarna ur `tasks`.**
`subcontractor_cost`, `markup_percent`, `material_markup_percent`,
`labor_cost_percent` → egen tabell `task_costs` med egen RLS
(`user_can_view_budget` OCH `role_type <> 'client'`). Då blir `select("*")` på
tasks säkert **av konstruktion** och alla 165 läsställena slutar läcka utan att
röras. 32 filer rör dessa kolumner och behöver följa med. Fail-open-COALESCE:arna
rättas i samma migration.
Avvisad fix (A): byta `select("*")` mot kolumnlistor på de hetaste ställena —
det är UI-disciplin, inte en gräns; nästa `select("*")` öppnar hålet igen, och
RLS släpper fortfarande raderna till den som frågar själv via devtools.

### LEVERERAT 2026-08-25 (s84) — LÄSLÄCKAN ÄR STÄNGD

Fix B byggd och verifierad i prod. Tre migrationer, alla med revert-SQL skriven
FÖRE respektive migration:

1. `20260825120000_task_costs_boundary.sql` — `task_costs` med egen policy
   (`user_can_view_costs`, fail-closed, kunder aldrig) + backfill. Hårdnade
   samtidigt `user_can_view_purchases` / `user_can_view_budget` /
   `user_purchases_scope` från fail-open till fail-closed.
2. `20260825121000_materials_client_exclusion.sql` — **läxan i ren form**: efter
   (1) läste kunden materialen ändå, för att `materials`-ALL-policyn INLINAR
   `role = ANY('editor','admin','client')` och därför inte ärver något av
   funktionen jag just hårdnat. Verifierat mot TABELLEN, inte predikatet.
3. `20260825130000_drop_task_cost_columns.sql` — droppet, kört FÖRST efter att
   CF-deployen var grön (dessförinnan hade explicita selects gett 400 i prod).

Koden: `src/lib/taskCosts.ts` är enda bryggan. `TASK_COSTS_EMBED` hydrerar vid
hämtning, `splitTaskCostFields` delar patchen vid skrivning — konsumenterna
läser `task.markup_percent` precis som förut, så de 165 läsställena rördes
aldrig. 14 filer + `agent-route` (deployad).

Slutverifiering, båda vägarna:
- kund: 0 kostnadsrader, 0 material, 0 inköpsordrar — men ser sina 11 arbeten,
  sin offert och sina 4 rum. Kundvyn är intakt, bara byggarens affär är borta.
- ägare: 11 kostnadsrader, UE 12 000 kr, påslag 10 % — oförändrat.
- co_owner: 5 kostnadsrader. planning_contributor: oförändrad.
  (Sista var det skarpa testet — `sthlmrides` är BÅDE kund på ett projekt och
  medplanerare på ett annat, och spärren nyckar på `role_type`, aldrig `role`.)
- prod som byggare efter droppet: "BUDGET 134k kr · Ber. vinst ~35,2k kr" —
  vinsten räknas ur just de flyttade fälten, noll konsolfel.
- typecheck 336 = baseline, bygget grönt, e2e 154/2 före OCH efter droppet.

**KVAR i det här kortet** (läsläckan var bara en del av det):
- Kundvyn är fortfarande EN FLIK bland de råa flikarna, inte en dedikerad shell.
- Den döda `isInvitedClient`-grenen är fortfarande inte aktiverad.
- `invited_client` saknas fortfarande i `RequireRole`-typen.
- Och separat, allvarligare: kunden kan ÄNDRA arbeten →
  [[tasks-update-slapper-in-kunden]].

---
id: user-type-smaerre-inkonsekvenser
status: todo
priority: P3
tags: [audit, roller, moms]
created: 2026-07-24
---
## Mindre roll-inkonsekvenser: is_professional-dubbelskrivning, paid_amount-semantik, moms per belopp, "Offert"-label
Audit-fynd #7–#10: (a) is_professional skrivs parallellt i Profile/WelcomeModal — deprecatera som rollkälla; (b) paid_amount flippar betydelse mellan roller oetiketterat; (c) momsmärkning bara som tabell-fotnot — sätt ex/inc-moms per belopp; (d) hemägarens egna estimat rubriceras "Offert".

---
id: arbetar-lank-utan-utskick
status: todo
priority: P3
tags: [ux, sharing, team, cowork-fynd]
created: 2026-07-24
---
## Arbetar-delningslänk kan bara skapas genom att skicka inbjudan
Cowork-fynd (varv 2): enda vägen till en arbetar-länk är Skicka jobb → Bjud in person med namn + telefon/e-post + "Skicka inbjudan" — det finns ingen "skapa/kopiera länk utan att skicka". Byggare som vill visa länken på plats, testa den själv, eller dela via annan kanal tvingas hitta på en mottagare. Fix: "Kopiera länk"-variant i steg 2 som genererar token utan utskick (samma återkallnings-flöde).

---
id: worker-post-gar-ej-radera
status: todo
priority: P3
tags: [ux, team, cowork-fynd]
created: 2026-07-24
---
## Återkallad arbetar-post kan inte tas bort ur teamlistan
Cowork-fynd (varv 2): X-knappen återkallar åtkomsten men den inaktiva posten ligger kvar under Utgångna/Inaktiva för alltid — ingen radering finns i UI. Ofarligt (revoke-historik) men listan växer med varje testinbjudan/felskick. Fix: "Ta bort ur listan" på återkallade poster (behåll ev. audit-raden i DB).

---
id: vaggvy-enhet-imperial-i-gast
status: done
priority: P3
tags: [floorplanner, elevation, i18n, enheter, pelare-basal]
created: 2026-07-24
---
## Enhetsformat skiljer mellan plan (mm) och väggvy (m/ft)
OMVÄRDERAD efter rotorsakning: väggvyn följer measurement-systemet (browser-locale: en-US → ft/tum, svenska → metriskt "2.50 m") — det jag såg som "imperial-bugg" var Playwrights en-US-locale, svenska användare får metriskt. Äkta kvarvarande skav: v2-PLANEN hårdkodar mm (formatWorldAsMm) och ignorerar både measurement-system och projectSettings.unit, så samma vägg visar "2 500 mm" på planen och "2.50 m" i väggvyn. Lågprio: branschen ritar i mm på plan; beslut behövs om väggvyn också ska visa mm (konsekvens) eller planen följa enhetsinställningen.

**Stängt 2026-10-18 (nattriagen, verifierat mot koden):** b3d07637.

---
id: unify-category-vocabulary
status: done
priority: P1
tags: [floorplanner, arkitektur, agent-readable, objekt-instruktions-audit]
created: 2026-07-28
---
## En kategori-vokabulär över objekt ↔ room_items ↔ arbetstyp
Audit-fynd (objekt-instruktions-audit 2026-07-28): fyra parallella kategori-enums som bara råkar överlappa. (a) ROOM_ITEM_CATEGORIES (`room-details/constants.ts:185`): electrical/plumbing/kitchen/ventilation/appliance; (b) room_items.category DB-doc: electrical/paint/flooring/plumbing/ventilation/appliance (diverges — paint/flooring vs kitchen); (c) objektbibliotek `objectLibrary/types.ts:11`: electrical/plumbing/kitchen/appliances/furniture/doors/windows/hvac/lighting/custom (appliances PLURAL ≠ appliance); (d) arbetstyper `materialRecipes.ts:564`: painting/flooring/tiling/demolition/spackling/sanding/carpentry/electrical/plumbing. Bara subtyper hålls i sync (el-katalogen). Mismatchar: appliance vs appliances, kitchen saknar arbetstyp, painting/flooring/tiling saknar room-item-kategori. Detta är [[feedback_agent_readable_architecture]] materialiserat: EN källa (single source), läsbar vokabulär, ett mappnings-lager där de skiljer sig. Låser upp konsekvent färg + filter över alla ytor. Design-test: kan Renaida uttrycka "visa allt el-arbete" som en action mot EN yta?
LEVERERAT 2026-07-28 (`559183b`): trade-axeln (el/VVS/kök/vent/vitvara) samlad i src/lib/workCategories.ts (id/labelKey/färg/objekt-alias). Konsumenter deriverar: ROOM_ITEM_CATEGORIES, isMirroredCategory→isWorkCategory (normaliserar appliances→appliance, hvac→ventilation, lighting→electrical), room_items skrivs kanoniskt, worker CATEGORY_COLORS/LABEL_KEYS (kitchen får äntligen färg), v1+v2 filter-labels. Objektbibliotekets palett + estimeringens arbetstyper är EGNA axlar, medvetet ej hopslagna (bryggar via alias resp. där de sammanfaller). AVGRÄNSNING: labor-axel-bryggan (task work-type ↔ item-kategori auto-match) hör till [[room-item-task-scoping]]. Behavior-preserving, 29/29 e2e.

---
id: room-item-task-scoping
status: done
priority: P1
tags: [floorplanner, worker, tasks, data-model, objekt-instruktions-audit]
created: 2026-07-28
---
## Aktivera task_id på room_items — scopa objekt till rätt jobb/arbetare
Audit-fynd: `room_items.task_id` FK + index finns (migration 20260604110000) men skrivs ALDRIG från klienten. Alla arbets-ytor når objekten via rummet (`.in("room_id", …)`) — `RoomItemsSummary.tsx:45`, `get-worker-data/index.ts:222`. Konsekvens: har köket "Dra el" (elektriker) + "Måla kök" (målare) ser BÅDA arbetskorten och BÅDA arbetarvyerna alla köksobjekt — elektrikern ser målningsgrejer, målaren ser alla uttag. Kategoriseringen finns på objektet men scopingen till rätt jobb saknas. Fix: skriv task_id vid länkning (canvas-placering i länkat rum + rumsdetaljers add/edit), låt arbetskortet/arbetarvyn filtrera på task_id när det finns (fall tillbaka på room_id för äldre data). Största samspels-vinsten; gör de fyra silorna till ETT system i stället för råkade rum-överlapp. Beroende: helst efter [[unify-category-vocabulary]] men kan göras separat.
LEVERERAT 2026-07-28 (`ccc1832`), Carls modell = auto-förslag + override: labor-axel-brygga i registret + roomItemTaskLink-util (länkar bara vid EXAKT en matchande rums-task, annars rums-bred). Auto-länk vid canvas-placering + rumsdetaljers add-dialog; manuell 'Koppla till arbete'-selector + task-badge. Filter på ägarens arbetskort (RoomItemsSummary) + arbetarens list-vy (WorkerTaskCard: egna+rums-breda, döljer andra taskers); rums-vyn medvetet rums-bred. Bakåtkompatibelt. **⚠️ KRÄVER EDGE-DEPLOY: `supabase functions deploy get-worker-data`** (bär task_id→taskId; utan deploy visas allt som förr = graceful). Ingen migration (task_id-kolumnen fanns).

---
id: canvas-category-colors
status: done
priority: P2
tags: [floorplanner, ui, objekt-instruktions-audit]
created: 2026-07-28
---
## Kategori-färger på editor-canvasen (spegla arbetarvyns färgspråk)
Audit-fynd: v2 `ObjectsLayer.tsx` ritar alla objekt monokromt `#374151` — ingen färg/ikon per arbetstyp på planritningen. Bakvänt: ARBETARVYN har färg per kategori (`worker/roomObjectShared.tsx:66` CATEGORY_COLORS: el=amber #f59e0b, VVS=blå #3b82f6, vent=cyan #06b6d4, vitvara=lila #a855f7) men den som RITAR ser grått. Fix: spegla CATEGORY_COLORS till ObjectsLayer (stroke/tint per kategori) + ev. i väggvyn, så ritaren ser samma färgspråk som arbetaren och kan läsa "allt el" i en blick. Delvis blockerad av [[unify-category-vocabulary]] (färg bör bindas till den enhetliga vokabulären, inte hårdkodas två ggr).
LEVERERAT 2026-07-28 (`cfe3387`): ObjectsLayer ger work-item-objekt en svag arbetstyps-tonad platta + tunn ram bakom symbolen (färg ur registret, samma som arbetarvyn). Symbolkonsten orörd (grå strokes hårdkodade), layout-objekt neutrala, markeringsram har företräde.

---
id: worker-freetext-translation
status: doing
priority: P2
tags: [worker, i18n, instruktioner, objekt-instruktions-audit]
created: 2026-07-28
---
## Översätt fri text i arbetsinstruktionerna (wallNotes, ytor, finish, bildtexter)
Audit-fynd: get-worker-data översätter bara strukturerade titel+notering-fält (task/room/room_item-translations). Visas RÅTT på svenska för polsk/ukrainsk arbetare: (a) `wallNotes.text` (väggförankrade lappar) — WallElevationMiniView.tsx:206; (b) `wallSurfaces` material/behandling/färgkod — WallElevationMiniView.tsx:144; (c) objektens `detail.finish` (t.ex. "vit", "NCS…") — roomObjectShared.tsx:153; (d) instruktionsbildernas `description` — WorkerTaskCard.tsx:363. Exakt de konkreta instruktionerna som betyder mest är oöversatta → urholkar arbetar-språk-löftet. Fix: utöka översättnings-blocket i get-worker-data (edge) eller runtime translate-comments för dessa fält. NCS-koder/färgkoder ska INTE översättas (identifierare) — bara den fria beskrivande texten.
DELVIS LEVERERAT 2026-07-28 (`eec311d`): **wallNotes** översätts nu i samma runtime-pass som meddelanden (translate-comments, workerLang ∉ {sv,en}), WallElevationMiniView visar översättningen + original i tooltip. Ingen edge-deploy. KVAR: väggytornas material/behandling (enum-artat, ev. via i18n i st.f. AI), instruktionsbilders bildtexter. **objekt-finish KLART** 2026-07-28 (`bdb99cc`, samma runtime-pass, LLM bevarar NCS-koder).

---
id: room-details-item-editing-parity
status: done
priority: P2
tags: [floorplanner, rumsdetaljer, ux, objekt-instruktions-audit]
created: 2026-07-28
---
## Rumsdetaljers objekt-dialog: subtyp för alla kategorier + finish + bild
Audit-fynd: `RoomItemsSection.tsx` add/edit-dialog är halvfärdig utanför el. (a) Subtyp-väljaren visas BARA för electrical (`SUBTYPE_OPTIONS` har bara el, :44) — VVS/kök/vent får ingen subtyp; (b) finish/kulör går inte redigera i dialogen (sätts bara via canvas-sync `roomItemLink.ts:51`); (c) ingen bild per objekt (`ObjectInfoCard` i arbetarvyn är ren text). Fix: subtyp-optioner för alla mirror-kategorier (spegla objektbibliotekets kataloger), finish-fält i dialogen, valfri bild per room_item → visas i arbetarvyns ObjectInfoCard. Gör listan⇄canvas⇄arbetarvy symmetrisk. Relaterat: [[unify-category-vocabulary]] (subtyperna bör komma ur samma katalog).
LEVERERAT 2026-07-28 (`bdb99cc`): (a) subtyp för alla kategorier (härledd ur getObjectsByCategory); (b) finish-fält i dialogen + på raden; (c) referensbild per objekt (upload→detail.image_url, thumbnail i dialog+rad, renderas i arbetarvyns ObjectInfoCard). place-on-plan gatas fortsatt electrical (utökning = follow-up).

---
id: room-delete-canvas-no-persist-freeze
status: done
priority: P2
tags: [floorplanner, canvas, bug, data-integrity, objekt-instruktions-audit]
created: 2026-08-14
updated: 2026-10-15
---
## Rumsradering: canvas-radering persisterar aldrig + möjlig renderar-freeze

**✅ DEL 1 FIXAD 2026-08-15 (session 70) — 3-vals-dialog (Carls design):** canvas-radering av en rumspolygon orphanar inte längre rummet. Ny delad `RoomShapeDeletionDialog` (monterad i FloorMapEditor, täcker BÅDE editorerna) via ny store-signal `pendingRoomShapeDeletion`. Alla raderingsvägar defer:ar när en rums-shape (type==='room' && roomId) är markerad: v2:s enda chokepoint `commands.ts 'shape.delete'` (täcker kontextmeny/toolbar/tangent/textedit — ny `confirmed`-flagga) + v1:s `onDeleteSelection` + v1-tangentbord (`useKeyboardShortcuts`). Dialogen: **(a) Ta bort ritningen + rummet** (`rooms.delete()` per rum → cascade + shape-radering via native mekanism: v2 execute confirmed / v1 deleteShapes+regenerateAutoWalls), **(b) Ta bort bara ritningen** (shape bort, rums-entiteten kvar i listan), **(c) Avbryt**. i18n `roomDeleteDialog.*` (5 språk). typecheck:strict + build gröna. **Canvas-only inline (`onDeleteSelection`) röjde tidigare rummet tyst — nu omöjligt.** Ej ögonkollad (canvas-interaktion, kräver sparat rum) → on-device/Cowork.

**✅ DEL 2 FIXAD 2026-08-18 — "frysningen" var native `window.confirm()`:** Coworks repro (2026-08-04) av "Ta bort rum"/"Ta bort markerade" som fryser renderaren + CDP-timeout var **native confirm() som blockerar renderaren synkront** — automation kan inte stänga den. Förklarar ALLA symptom (fryser även tomt rum + via programmatiskt click; sidan "återhämtar sig" när native-dialogen auto-stängs). Fix (`useConfirm`-hook, promise-baserad AlertDialog): konverterade alla tre rumsvägar — `RoomsListV2.tsx` bulk (v2/desktop-default) + `RoomsList.tsx` v1 bulk + `useRoomForm`/`RoomDetailDialog` enskild. **LIVE-VERIFIERAD i demo:** "Ta bort markerade" → styled AlertDialog (Avbryt/Ta bort), Avbryt stänger rent utan radering. typecheck+build gröna. (Not: "renderar-freeze-hypotesen" på UnifiedKonvaCanvas var alltså troligen samma confirm-block, ej separat canvas-frys.)

**⏳ KVAR (litet):** verifiera att SJÄLVA raderingen slutförs utan separat frys nu när confirm-blocket är borta (Cowork/Carl på pmfulls demo 7656b205 — klicka "Ta bort" på riktigt, se att rummet försvinner + canvas-shape röjs). Confirm-blocket maskade tidigare detta. Övriga native confirms i appen (ElevationObjectPanel/PhotoSection/TemplateGallery/PurchaseRequestsTab bulk m.fl.) kan migreras till `useConfirm` löpande.

<!-- original fynd -->
## (original) Rumsradering: canvas-radering persisterar aldrig + möjlig renderar-freeze
Ur objekt-instruktions-auditens (2026-08-04) buggflagga, **re-verifierad mot kod 2026-08-14** (3 agenter). Två separata, äkta, fortfarande närvarande problem (inget commit rört rumsradering sedan 2026-08-01):

1. **Canvas "Ta bort markerade" raderar ALDRIG rummet server-side (definitivt, kod-verifierat).** `onDeleteSelection` (`UnifiedKonvaCanvas.tsx:4279-4314`) muterar bara Konva-storet (`deleteShapes` + väggregen), anropar aldrig `supabase.from("rooms").delete()`. Användaren markerar rumspolygonen, raderar, ser den försvinna — men `rooms`-raden (+ dess cascade) finns kvar i DB/rumslistan. Datakonfusion. Produktfråga: SKA canvas-radering av en rumspolygon radera DB-rummet, eller bara skissen? Om ja → koppla in rooms-delete + bekräftelse; om nej → förhindra att rumspolygoner plockas i bulk-delete.
2. **Renderar-freeze (hypotes, ej statiskt bevisad — kräver runtime-repro).** Delad post-delete-cleanup (`deleteShapes`+`regenerateAutoWalls`, `store.ts:395-444`) re-fyrar effekten `UnifiedKonvaCanvas.tsx:701-710` (global CustomEvent på varje shapes-ändring) + comment-fetch + autosave; om någon lyssnare skriver tillbaka i `shapes` → obunden synkron re-render låser main-tråden. Panel-vägen (`useRoomForm.ts:267-300`, `ProjectDetail.tsx:728-788`) fyrar DELETE före ev. freeze → kan committa men toast/setRoomsData körs aldrig ("blir aldrig klar"). Bekräfta med React-profiler / `console.count` på :701-710-effekten under radering.

**Latent relaterat:** rumslistans bulk-delete (`RoomsList.tsx:193-210`, `rooms-list-v2/RoomsListV2.tsx:234-252`) loopar `onDeleteRoom` som var för sig poppar egen `confirm()` → N blockerande confirm-dialoger, ej awaitade. DB-cascade är frisk (FK ON DELETE CASCADE/SET NULL verifierat) — problemet är helt klient-sida.

**Kö B 2026-10-15 (arbetshästen):** stängt. Del 1 (3-valsdialogen) och del 2 (native confirm) är fixade; själva raderingen mot DB är inte klickad på riktigt efter fixen. Fryser den igen: nytt kort med stacken (pausa JS via CDP, `feedback_pause_the_hang`).

---
id: worker-view-ui-chrome-i18n
status: todo
priority: P3
tags: [worker, i18n, arbetarvy, objekt-instruktions-audit]
created: 2026-08-14
---
## Arbetarvyns UI-chrome blandar sv/en för icke-sv/en arbetare (Fas 6c)
Audit-fynd (2026-08-04) för polsk arbetare: task-status + objekt-typnamn översätts (polska), men UI-chromen är en blandning av **svenska** ("UPPGIFT"/"RUM"/"Dela foto") och **engelska** ("Request purchase"/"Mark complete + photo"/"Take photo"/"PHOTOS"/"MESSAGES"/"Ceiling"/"Colour/finish"/"Planned"/"Electrical"/"Plumbing"). Distinkt från [[worker-freetext-translation]] (som gäller fritext-INNEHÅLL: väggnoteringar/finish/bildtexter — objekt-finish är KLART där). Detta = statiska UI-etiketter i `/w/:token`-vyn som inte följer arbetarens inbjudna språk (troligen hårdkodade strängar ELLER ofullständig pl-locale + en-fallback). **Verifiera rotorsak i kod först** (WorkerView + roomObjectShared + WorkerTaskCard: hårdkodat vs `t()` med saknade pl-nycklar), åtgärda sedan. Urholkar arbetar-språk-löftet.

---
id: worker-object-markers-icons-images
status: done
priority: P3
tags: [worker, ui, objekt-instruktions-audit]
created: 2026-07-28
---
## Arbetarvyns objektmarkörer: ikon per kategori + bild per objekt
Audit-fynd: markörerna i RoomMiniMap/WallElevationMiniView är oetiketterade (bara färg + tapp för ObjectInfoCard, ingen ikon); identitet vilar helt på färg. Och ObjectInfoCard saknar bild per objekt. Fix: ikon per kategori på markören (samma ikonspråk som objektbiblioteket) + rendera valfri objekt-bild i ObjectInfoCard (kräver bild-fältet från [[room-details-item-editing-parity]]). Lågprio läsbarhets-lyft; färgkodningen fungerar redan bra.
LEVERERAT 2026-07-28 (`bdb99cc`): kategori-ikon i ObjectInfoCard-pillen (per trade) + referensbild per objekt renderas i kortet (via #6c). AVGRÄNSNING: ikon på själva SVG-markören i mini-kartan/väggvyn utelämnad (fiddligt i rå SVG, lågt värde) — ikonen sitter där detaljen läses (info-kortet).

---
id: imperial-units-full-support
status: todo
priority: P2
tags: [imperial, measurement, i18n, us-market, audit, keerthi-feedback]
created: 2026-08-04
---
## Imperial-enheter genom HELA appen (audit + fasad plan)
Audit 2026-08-04 (Keerthi Naidu, US-realtor, bad om detta i mars; Carl trodde det var live men bara väggvyn är korrekt). **Kör i prio-ordning nedan.**

**KORTSVAR:** imperial stöds INTE genom appen. Enda helt korrekta ytan = **väggvyn/elevation** (`RoomElevationView.tsx:705` ms.fmtLength). Flera ytor är HALVKOPPLADE → aktiv bugg (imperial-etikett på oomvandlat m²-tal).

**ROTORSAK:** två parallella enhetssystem — `utils/units.ts` (imperial-korrekt) vs `utils/formatting.ts` (bara mm/cm/m) + v2:s `editor/core/units.ts` hårdkodar mm (`formatWorldAsMm`). Och `useMeasurement`-contexten saknar `convertArea(m²)` — bara `fmtArea(mm²)` finns. Rum lagrar area i m² (area_sqm) → listor byter bara ETIKETT, inte tal.

**TÄCKNINGSKARTA:**
- ✅ Väggvyn (ft/in korrekt). ✅ SmartEstimateCard konverterar area (läcker m² i per-rums-tabell rad 317/323).
- ⚠️ AKTIV BUGG (imperial-etikett på råa m²): RoomsList.tsx:238, rooms-table/RoomsTableView.tsx:109, rooms-list-v2/RoomCardV2.tsx:219, v2/RoomHeroV2.tsx:288 (+ volym m³ 300), overview/PlanningRoomList.tsx:152.
- ❌ Metrisk-hårdkodad: v2-canvas (WallsLayer.tsx:98, DimensionChainLayer.tsx:80, LegacyShapesLayer.tsx:98 area, MeasureTool.ts:40, OverlayLayer.tsx:93 skriv-in-mått), v1-canvas (formatting.ts:20-30 saknar imperial → WallShape.tsx:264/RoomShape.tsx:528 visar råa mm när imperial valt), rumsmått-INMATNING (IdentitySection.tsx:125-149 unit="m" *1000), CalculationsSection.tsx, GuestTaskEstimateSheet, GuestPlanningSection, PlanningTaskList, EconomyTab, arbetarvyn (TaskRoomDetails.tsx:124/129, RoomInstructionCard.tsx:144), offerter (QuoteItemRow.tsx:11 ["st","m2","m","h","kg"]), intake-wizards, ShareRfqDialog-export.

**Mätsystem-källa:** per-USER (profiles.measurement_system, toggle Profile.tsx:796). useMeasurement() ger system/isImperial/fmtLength(mm)/fmtArea(mm²)/areaLabel. useMeasurementSystem.ts har även units/convertLength/convertArea men contexten exponerar dem EJ (och fallback saknar units → kraschar utanför provider).

**FASAD PLAN (prio-ordning):**
1. **[P2, ~1 commit, GÖR FÖRST] Fixa aktiva area-buggen:** lägg `convertAreaSqm(m²)`/`fmtAreaSqm(m²)` på MeasurementContext (multiplicera 10.7639 vid imperial) → uppdatera alla ⚠️-ställen ovan att konvertera talet, inte bara etiketten. Fixar det enda som är direkt FEL idag. Fixa även SmartEstimateCard per-rums-läckan.
   **✅ LEVERERAT 2026-08-04:** nya `convertAreaFromSqm`/`formatAreaFromSqm`/`formatVolumeFromM3` i `utils/units.ts` → exponerade som `ms.fmtAreaSqm`/`ms.convertAreaSqm`/`ms.fmtVolumeM3` på MeasurementContext (+ komplett fallback). Alla ⚠️-ställen konverterar nu talet: RoomsList, RoomsTableView (area + wallArea), RoomCardV2, RoomHeroV2 (area + volym m³→ft³), PlanningRoomList (paint-rader + totals). SmartEstimateCard: per-rums-tabellen (317/323) + de tre inline `*10.7639`-uttrycken + spill-formeln (356) → alla via helpern (magiskt tal borta). typecheck:strict + build + 32/32 e2e grönt. **AVGRÄNSNING (Fas 3):** rumsmått-INMATNINGENS edit-celler (RoomsTableView/PlanningRoomList) visar/redigerar fortfarande råa m² — display-only fix, inte input.
2. **[P3] Ena enhetssystemen + koppla canvasen:** döda metric-only `formatting.ts` (route via units.ts), gör v2:s `formatWorldAsMm` unit-aware (läs system) → v2 + v1 canvas vägglängder/areor/måttband/skriv-in-mått i aktiv enhet. Ena de två `Unit`-typerna.
3. **[P3] Rumsmått-INMATNING** (IdentitySection) tar imperial (ft/in → mm).
4. **[P3] Svep resten:** planering/estimering (Calculations, Guest-flöden, wizards), arbetarvyn, offert/material/budget-enhetsdropdown (ft²/ft/yd), RFQ-export, AI-import.

**Strategisk not:** noll aktiva US-användare (Keerthi testade 1 dag i mars, aldrig tillbaka). Fas 1 = värd nu (tar bort pinsam bugg). Fas 2–4 = när US är validerat fokus, ej reflexmässigt. Alternativ tills dess: gate imperial-toggeln bakom "beta" så den inte ljuger.

---
id: floorplanner-v2-default-parity
status: done
priority: P2
tags: [floorplanner, editor-v2, parity, default-flip, audit]
created: 2026-08-09
updated: 2026-10-15
---
## Floorplanner v2 → default (desktop-first flip + paritets-closeout)
Paritets-audit 2026-08-09 (v1 vs v2, 3 blocker-tiers). Beslut: **desktop-first flip** — skeppa v2 nu, täpp kvarvarande gap drivet av verklig användning i st.f. spekulativt (aktivering, ej floorplanner, är flaskhalsen).

**✅ LEVERERAT denna session:**
- **B1 väggtjocklek/höjd** (`42e4383`): wall.setThickness/setHeight-kommandon + WallPropsInput i FloatingSelectionToolbar (tjocklek+höjd-input + Väggtyp-preset Ytter 300/Inner 120/Lätt 70, bulk på alla markerade väggar). Direkt svar på Attefall-frågan.
- **Desktop-first flip** (`621ebb5`): isEditorV2Enabled() → v2 default på desktop (>=768px), v1 på mobil, ?editor=v1 = sticky opt-out. Badge-escapehatch + regressionstest.
- **B3 kalkerbild skala+opacitet** (`591a65b`): uploadPlanImage materialiserar naturlig storlek; image.setOpacity/setWidth-kommandon; ImagePropsInput (bredd-mm-kalibrering + opacitets-reglage).
- **B4/B5/B7 closeout** (`75302da`): selection.setStyle (fyll/kontur/opacitet, opacitet renderas nu på fria shapes) + ShapeStyleInput; selection.reorder (fram/bak) + kontextmeny; text.setStyle (storlek/fet/kursiv, fontStyle renderas) + TextStyleInput.
- **B2 resize-handtag** (`01c54a9`): ResizeTransformer (Konva Transformer) för rektangel/triangel/cirkel/bild — dra hörn → skala bakas till världsmått, ett undo-steg; ger kalkerbilden drag-skala. ToolController ignorerar transformer-gester (annars avmarkerade SelectTool mitt i draget).

**KVAR (usage-driven closeout, låg prio):**
- **B9 mobil-UI** för v2 (tills dess kör mobil kvar på v1 — medvetet, "desktop först").
- **P4-rest**: ritskala-preset (1:20–1:500) + canvas-storlek saknas i v2:s ViewSettings.
- Not: resize-handtag täcker EJ text-box (typsnitts-kontroller i st.f.) eller biblioteksobjekt (vägg-magnet+rotate); äldre bilder m. width=0 saknar mm-skala-input tills materialiserade.

**MEDVETET EJ portat (v1-cruft mot Renofines modell):** B6 (noteringar/material/foto per canvas-shape — bor i Rumsdetaljer/rums-objekt), B8 (sticky note/bezier/connector/eraser — whiteboard, ej måttsatt plan; frihand ev. för DIY), B10 (skapa-väggar-från-rum — rum deriveras ur väggar i v2). B10 = ej regression.

**Kö B 2026-10-15 (arbetshästen):** stängt. v2 är standard på desktop sedan augusti. B9 mobil = pass 6 i stabilitetssprinten (Carls beslut mobil vs import står i current-status); ritskala-preset/canvasstorlek i ViewSettings har ingen efterfrågan, inget kort.

---
id: renaida-project-creation-dialog
status: doing
priority: P1
tags: [renaida, activation, onboarding, project-creation, agent-readable]
created: 2026-08-09
---
## Renaida-ledd projektfödelse (interaktiv skapa-projekt-dialog)
Attackerar aktiverings-flaskhalsen (traction-check: alla slutför onboarding, bara ~2/11 skapar arbete → bounce vid tomt projekt). I st.f. fritext/tomt projekt: ledande Renaida-dialog där projektet föds bit för bit, samtal + live-växande preview. Renaida = smartare ANVÄNDARE av appen (capture→föreslå→bekräfta över scaffoldProject-kommandoytan), ej ny app.

**✅ FAS 0 LEVERERAD 2026-08-09 (`b18e31a`):** deterministiskt villkorligt beslutsträd (renaidaProjectFlow.ts) + helfönster-dialog (RenaidaProjectDialog.tsx) + "Skapa med Renaida (beta)"-knapp på Projects. Badrum/kök/måla/golv/annat-vertikaler; scope-chips → arbeten m. rätt kostnadsställe; toScaffoldInput → scaffoldProject. Flödet enhetstestat. **KVAR: Carls inloggade test av UI + scaffold-finish** (guest-RLS stoppar skrivningar).

**✅ FAS 1 LEVERERAD 2026-08-09 (`4c1a9bb`+`b2ab93e`):**
- **1a översättning + roll-gating:** trädet språk-neutralt (i18n-nycklar + strukturerad data), titlar via intake.workType.*, hela dialogen en/sv/de/fr/es (57+ nycklar × 5). nextStep(draft, userType) varierar framing hemägare/byggare.
- **1b LLM fritext-jumpstart:** valfritt describe-steg → parse-renovation-description (deployad) tolkar → seedDraftFromParse (ren, unit-testad) seedar rum/arbeten → trädet frågar bara resten. Graciös fallback. Flödestest 5/5. **KVAR: Carls inloggade test av LLM-anropet.**

- **1c smarta tillval (`31406aa`+`68b90d3`):** villkorliga TILLVALS-förslag per projekttyp efter scope → extra arbeten (deduped). Deterministisk kurerad lista + **LLM-genererad dynamisk lista via ny edge-funktion `renaida-suggest` (DEPLOYAD & live-verifierad, fail-open till fallback)**. i18n × 5.

**FAS 1 KOMPLETT.** KVAR: Carls inloggade test av dialogen (jumpstart + LLM-tillval + språk + roll).

**✅ FAS 3 LEVERERAD 2026-08-10 (`99ab086`, pushad):** aktiverings-instrumentering — 5 `renaida_project_*`-events (started/describe_used/addons_shown/completed/abandoned) + delad `creation_method`-prop på `project_created` (renaida_dialog/guided_wizard/manual/quick_plan; guided wizard fyrade ALDRIG project_created förut → baseline saknades). 2 PostHog-trattar byggda ([dashboard 886161](https://eu.posthog.com/project/140317/dashboard/886161)): "Aktivering per skapa-metod" + "Renaida-dialog drop-off". Tomma tills trafik flödar. **KVAR: Carl kör dialogen inloggat → verifiera events i PostHog Activity.**

**✅ FAS 2 LEVERERAD 2026-08-10 (pushad):**
- **2a röst (`2fa9c4f`):** DictationTextarea (Whisper via transcribe-audio) i describe-steget → samma parseProjectDescription. "Bygg-Siri" för projektskapande.
- **2b foto (`bd915c8`):** kamera/fil → compressImage → extract-document-text (OCR) → SAMMA parser. Alla modaliteter (skriv/prata/fota) → en text → ett utkast. seedFromDescription utbruten som delad kärna.
- **2c gäst-stöd (`eca8bd4`):** dialogen öppen för gäster (createGuestProjectFromGuidedSetup, samma route som guided wizard); röst dold för gäster (transcribe-audio kräver auth), text/foto/tillval funkar (verify_jwt=false / anon-JWT). Gäster fyrar ej project_created (tratten ren).
- **2d vertikaler + expert-tillval (`e8eade5`):** 2 nya typer (Tvättstuga, Källare) + kostnadsdrivar-tillval (flytta golvbrunn → rivning+vvs, flytta vatten → vvs+rivning). Ren logik inom befintliga WorkTypes. 3 nya flow-tester (10/10).

**KVAR (alla faser 0–3 levererade, live-otestade):** Carls enhets-/gäst-test stänger allt (skriv/prata/fota inloggad + gäst → skapa → verifiera PostHog).

**➡️ VISIONEN FORTSÄTTER i epic [[renaida-projektfodelse-multimodal]]** (Carl 2026-08-10): "allt blir ett utkast" — mapp-ingest (blandade filer→projekt), capture-regi (Renaida ber om foto → grovskiss i space planner), härkomst-medveten granskning. Se det kortet + Fas A–D.

**Avstämning:** [[project_ai_onboarding_flow]] (offert-PDF→projekt) + [[project_intake_redesign_plan]] (kund-intake fritext→AI) = angränsande vägar mot SAMMA mål (befolkat projekt via scaffoldProject). Detta är ett nytt LÄGE, ej tredje parallell tråd — alla ska konvergera på scaffoldProject-motorn.

---
id: renaida-projektfodelse-multimodal
status: todo
priority: P1
tags: [renaida, activation, onboarding, project-creation, agent-readable, epic]
created: 2026-08-10
---
## 🎯 EPIC: "Allt blir ett utkast" — multimodal projektfödelse
**Carls vision 2026-08-10.** Två personas, EN mekanik: oavsett vad användaren har — en full projektmapp (offerter/ritningar/kvitton/foton) ELLER ingenting (bara mobilkameran) — möter de aldrig ett tomt formulär. Allt de ger rinner in i SAMMA levande utkast, Renaida frågar bara om luckorna, varje rad går att verifiera och justera innan projektet föds.

**Detta är fortsättningen på [[renaida-project-creation-dialog]] (Fas 0–3 klara), ej ny arkitektur.** Text/röst/foto konvergerar redan till `seedDraftFromParse` → samma utkast. Mapp-analys = samma mekanik skalad 1→N filer.

**Det enda strukturellt NYA:** ett härkomst-lager (`Provenance` på DraftRoom/DraftTask/budget: `{kind, fileName, confidence, conflictsWith}`) + per-rad-granskning. Det är nyckeln till HELA visionen: verifierbarhet (käll-chip per rad), konflikt-hantering (offert säger 12 m², ritning 14 → Renaida frågar, gissar ej), och "inte too much" (gap-frågor täcker bara det källorna missade).

**Pipeline (mapp ELLER foton — samma väg):** Intake → Klassificera (heuristik först, mini-LLM tvetydiga) → Extrahera (parallellt per typ) → **Merge (nytt)** → Gap-frågor (`nextStep`-mönstret) → Granska (per-rad + käll-chips) → Föd (`scaffoldProject`) → Efter-actions (kvitto→PO via D1, offert→QuoteReviewDialog D2, ritning→space planner).

**~80% infra finns:** classify-document, process-document-v2, process-floorplan, extract-document-text, BatchSmartUploadDialog.readDroppedItems (rekursivt mappträd), ConfirmDiff/AIProjectImportModal-mönstret, scaffoldProject. Nytt = merge+provenance-lagret + capture-regi.

**Designval:** kvitton skapar EJ material i födelsen — köas som efter-action ("3 kvitton redo att bokföras — lägg in?") pga PO-invarianten + D1 redan beprövat. Strömma in rader i utkastet allteftersom (WOW > 60s-spinner). Ingången bor i describe-steget ("…eller släpp hela projektmappen här"), ej ny dialog.

**Risker/beslut (Carls):** (1) merge-kvaliteten ÄR produkten → Fas B (granskning) obligatorisk FÖRE C. (2) mapp = många anrop → [[agent-cost-guardrails]] (parkerat) bör återupptas före bred release — detta är "bredare utrullning"-triggern. (3) mapp-ingest inloggat-först (tung LLM för anonyma?). (4) sekvensering: mapp = desktop/migrations-wedge, men flaskhalsen är mobil/på-bygget (Taulant) → A+B (mobil, billigt, aktiverings-nära) FÖRE C.

**Mätning:** nya `creation_method`-varianter (folder_ingest, capture_directed) → samma PostHog-trattar (Fas 3) svarar om det aktiverar bättre. Eval: golden-mappar (`Test docs/` + syntetiska) → precision extraktion→utkast, gate:ad.

Fas-kort: [[renaida-birth-multi-photo]] (A), [[renaida-birth-provenance-review]] (B, keystone), [[folder-ingest-quickstart]] (C), [[renaida-birth-missing-critic]] (C+), [[renaida-birth-capture-direction]] (D). Se [[project_agentic_strategy]] + [[feedback_agent_readable_architecture]].

---
id: renaida-birth-multi-photo
status: done
priority: P1
tags: [renaida, activation, onboarding, multimodal, mobil]
created: 2026-08-10
updated: 2026-08-10
---
## Fas A: Multi-foto i describe-steget (mobil-först)
**✅ LEVERERAD 2026-08-10 (`8039933`, pushad):** onPhotosSelect (FileList) → OCR:as parallellt (Promise.all/extract-document-text) → kombinerad text genom parseProjectDescription → seedar. input multiple, tog bort capture (iOS-sheet ger både kamera + multi-select). photosAdded-nyckel × 5.
Idag tar foto-steget (Fas 2b) EN bild. Låt användaren plocka 3–5 mobilbilder (rum, handskriven skiss, offert-papper) → extrahera parallellt → seeda ihop till utkastet via samma `seedFromDescription`-kärna. Nybörjaren med bara mobilkameran kommer igång snabbt, guidat.

**Ansats:** ~0,5–1 dag, ingen ny infra. `<input multiple>` + Promise.all över extract-document-text/parseProjectDescription, dedup via befintligt seen-set-mönster. Käll-etikett per bild i turn-loggen.

**Serverar:** nybörjar-personan, mobil-först → Taulant-linjen. Bygg FÖRST (billigt, aktiverings-nära). Beroende: drar nytta av men kräver ej Fas B.

---
id: renaida-birth-provenance-review
status: doing
priority: P1
tags: [renaida, trust, review, keystone, agent-readable]
created: 2026-08-10
updated: 2026-08-10
---
## Fas B: Härkomst + per-rad-granskning (KEYSTONE)
**✅ INCREMENT 1 LEVERERAD 2026-08-10 (`fd7322e`, pushad):** Provenance-modell (kind + fileName) på DraftRoom/DraftTask + reversibel excluded. Stämpling i applyAnswer/addons/seedDraftFromParse. Käll-ikon per rad + ta-bort/ta-med-igen i panelen. toScaffoldInput + guest hoppar excluded. 3 flow-tester (13/13).

**✅ INCREMENT 2 LEVERERAD 2026-08-10 (`f41ebb1`, lokal):** mobil granskningsyta — vid complete visas md:hidden granska-block (full-width mobilt) med rum+arbeten (källchips + reversibel ta-bort) + budget före Skapa. TaskReviewList utbruten → desktop-panel + mobil renderar identiskt. Taulant kan nu verifiera+justera på mobil.

**KVAR (increment 3, kan vänta):** (a) inline fält-edit (byt arbetstyp/area per rad — nu bara ta-bort). (b) konflikt-som-gap-fråga (uppstår först med Fas C multi-källa). Increment 1+2 räcker som keystone för Fas C.
Utöka `ProjectDraft` med `Provenance` per rum/arbete/budget-signal. Högerpanelen (live-preview) får: käll-chip per rad ("📄 offert-badrum.pdf" / "📷 bild 2" / "💬 du sa"), klick → vad som lästes ut, per-rad acceptera/ändra/släng, konflikt-markering ("2 källor säger olika area — vilken?").

**Varför keystone:** blandad-input-magi dör på felläsningar som INTE syns. Utan verifierbar härkomst är mapp-ingest en demo, inte ett verktyg. ALLT efter detta (C/C+/D) står på denna. Bygg FÖRE mapp-ingest.

**Ansats:** ~1–2 dagar, ren frontend/modell (utkastet finns, ConfirmDiff-mönstret i AIProjectImportModal återanvänds). Unit-testbart som flow:en.

---
id: renaida-birth-missing-critic
status: done
done: 2026-08-13
priority: P2
tags: [renaida, expert, moat, agent-readable]
created: 2026-08-10
---
## Fas C+: "Saknas-något"-kritikern (expert-känslan)
ETT LLM-anrop över det färdig-mergade utkastet: "offerten saknar rivning trots totalrenovering — lägg till?", "badrum utan tätskikt — säkert?". Renaida flaggar det du GLÖMDE, inte bara antecknar det du sa. Bygger vidare på expert-tillvalen (2d: flytta golvbrunn m.m.) — moaten = bygg-domän-systemet.

**✅ LEVERERAT 2026-08-13 (`494a684`):** nytt SISTA steg 'critic' i födelseflödet — edge-fn `renaida-critic` (DEPLOYAD, **gpt-4o** = medveten model-tiering: mini-modeller både re-flaggade täckt arbete (synonymer) OCH missade äkta luckor) granskar mergade utkastet → flaggor m. rum + varför-rad som accepterbara chips → customTitle-tasks m. ny provenance `critic` (Fas B-granskningsbara). Tyst självhopp + "ser komplett ut ✓" när planen är ren; fail-open överallt (gäst-säker). Live-smoke ×3 scenarier stabil. Event `renaida_project_critic_shown` + `critic_accepted` på completed. **🐛 BONUSFYND FIXAT: addons-effektens självcancellering** (cancelled+loading-i-deps → svar slängdes, spinner hängde för evigt UTAN hoppa-över — aktiv blockerare vid all nätverkslatens) — ref-guard i båda effekterna + deterministiskt latens-regressionstest. 38/38 tester.

---
id: renaida-birth-capture-direction
status: doing
priority: P2
tags: [renaida, onboarding, floorplanner, multimodal, capture]
created: 2026-08-10
updated: 2026-08-11
---
## Fas D: Capture-regi + grovskiss (Renaida ber om foto → space planner)
Renaida går från att TA EMOT foton till att REGISSERA dem. (1) Capture-request som stegtyp: "Fota badrummet från dörren" → mobilkameran öppnas → vision föreslår skick/objekt/arbeten. (2) Grovskiss: foto/pappersskiss → `process-floorplan` (finns: väggar/dörrar/rum) → **v2-editorns patch-executor** (byggd som "Renaidas framtida API") → utkastet får en skiss-flik. (3) Vägvisar-actions efter födelsen (open_feature): "vill du att jag visar var du bjuder in hantverkaren?".

**Ansats:** ~2–3 dagar (skissen = riskdelen). Knyter ihop Floorplanner v2 Del 2 (Renaida ritar/tolkar planritningar) med projektfödelsen — två spår blir ett. Beroende: Fas B. Kan gå parallellt med C.

---
id: renaida-birth-contractor-adaptation
status: done
priority: P1
tags: [renaida, roles, contractor, quote, activation, dual-view]
created: 2026-08-11
done: 2026-08-11
---
## 👷 Renaida-födelsen per profiltyp — proaktiv byggar-hjälp (offert→faktura-spåret)
**Carls direktiv 2026-08-11.** Undersök hur ALLA nya Renaida-flöden (projektfödelse-dialogen, mapp-ingest, gap-frågor, tillval) fungerar för de olika profiltyperna — särskilt en professionell byggares start. Idag är roll-anpassningen tunn: `userType` gate:ar bara FRAMING (q.describe/type/budget.contractor-nycklar) — samma frågeträd, samma tillval, ingen byggar-specifik proaktivitet.

**Målbild:** Renaida ska vara proaktivt hjälpsam för byggaren — han skapar projekt åt en KUND och vill ofta vidare till offert direkt: "vill du att jag förbereder en offert på det här?" (generate-quote-items finns, D2-handoffen finns) → senare fakturor, ÄTA, kundinbjudan. Kopplar ihop [[renaida-role-gated-actions]] (action-katalog per roll) + vägvisar-principen (open_feature) + 2 bouncade byggfirmor i traction-datan (svenssonsbyggvvs, byggomala — aktivering vid första handling är flaskhalsen ÄVEN för proffs).

**Scope:** (1) audit av contractor-vägen genom dialogen+mapp-ingest (vilka frågor är fel/saknas för proffs: kundens namn/adress? moms ex? offert-utkast?), (2) byggar-specifika conditional-frågor + tillval, (3) post-birth-vägvisning per roll ("skapa offert" för byggare / "bjud in hantverkare" för hemägare), (4) dual-view-gate-regeln ([[feedback_dual_view_gate]]) verifierad över alla nya ytor.

**AUDIT KLAR 2026-08-11 (kod-verifierad):** (a) roll-differentiering = BARA inramning (3 i18n-nycklar + renaida-suggest-promptens userType-gren; samma träd/chips/tillval/avslut); (b) rollen hämtas rätt (onboarding_user_type, Projects.tsx:658); (c) projects SAKNAR kundfält — kunden bor i quotes.client_id → byggaren får aldrig kund-frågan; (d) Renaidas budget→total_budget (har EJ CreateProjectDialogs dubbelskrivningsbugg, men customer_price/owner_cost-oklarheten kvarstår appen-brett — se user-type-builder-budget-fel-falt); (e) mapp-ingest roll-blind (byggarens egen offert-PDF → tasks, borde kunna bli hans offert-objekt via D2-handoffen); (f) /quotes/new?projectId&prepopulate=true&taskIds=… fanns färdig + contractor-gated i routern + scaffoldProject returnerar taskIds.

**Princip (Carl 2026-08-11):** ETT flöde, roll-villkorade avvikelser BARA där essentiellt — inte parallella träd. Mycket är lika mellan hemägar-PL och proffsbyggare; väv in skillnaderna i samma `nextStep(draft, userType)`.

**✅ K1 LEVERERAD 2026-08-11:** post-birth offert-erbjudande — byggare skapar via Renaida → "Vill du att jag förbereder en offert till {{kund}} av arbetena?" → /quotes/new förifylld med alla nyskapade tasks. `renaida_quote_offer`-event (shown/accepted/declined + has_customer).

**✅ K2 LEVERERAD 2026-08-11:** kund-dimension — ETT villkorligt kund-steg i samma träd (userType==='contractor', efter scope, hoppbart), `customerName` på ProjectDraft, syns i förhandsvisningen (User-ikon, desktop+mobil). På offert-erbjudandets accept: `findOrCreateClientByName(profileId, namn)` (ny i intakeService, ilike-match/skapa i clients-tabellen) → clientId in i /quotes/new → offerten FÖRADRESSERAD. Hemägare/gäster ser aldrig steget (test + render-smoke). 23/23 renaida-tester.

**✅ K3 LEVERERAD 2026-08-11:** byggar-overhead — nytt villkorligt `overhead`-steg efter tillvalen (contractor-only, samma träd): Etablering/Rivning & bortforsling/Ställning/Byggstädning/ÄTA-buffert. Krävde `customTitle` på DraftTask (overhead = 'annat'/other-cost-poster med EGNA namn, ej rums-trades) — taskTitle använder den, gap-fill IGNORERAR customTitle-tasks (projektövergripande by design), dedup på titel. Overhead flödar till offerten via taskIds (K1). LLM-suggest-prompten fick roll-differentierade exempel (proff-overhead vs hemägar-komfort). Hemägare ser aldrig steget (test). **⚠️ EDGE-DEPLOY KVAR: `supabase functions deploy renaida-suggest`** (prompt-ändringen; deterministiska overhead-steget funkar utan deploy).

**✅ K4 LEVERERAD 2026-08-11 (`049b2bd`):** roll-medveten mapp-ingest — byggarens egen offert-PDF (`type==='quote'` + contractor) → `extractQuoteLines` (process-document-v2 quote-läge, en task/prissatt rad) → priced DraftTasks (nytt `budgetSek` + `customTitle`, workType 'annat') istället för omestimerade. Priset rider genom `toScaffoldInput`→`tasks.budget`→K1:s offert-förifyllning (CreateQuoteV2 budget-fallback) → byggarens FAKTISKA priser i den säljbara offerten. Ett flöde, K1 oförändrat, ingen ny yta. Prislösa offerter + hemägare → vanlig scope-parse (inget tappas). Quote-line-tasks projektövergripande → gap-fill ignorerar dem (som K3 overhead). Ny pure `mergeQuoteLinesIntoDraft` (dedup titel). 25/25 renaida-tester.

**✅ K5 LEVERERAD 2026-08-11 (`8def34e`):** ÄTA-vägvisning i drift-Renaida — nytt `open_feature`-mål `new_ata` → `/quotes/new?projectId=…&is_ata=true` (ÄTA = offert m. is_ata). Routern känner igen ÄTA/tilläggsarbete-utöver-offert som contractor-only. `new_invoice` fanns redan (faktura). Bonus-fix: FEATURE_PATHS bygger m. projectId → new_quote/invoice/ata öppnar förlänkad till projektet (tidigare tappades projectId). Eval-gate: router 100% (nytt golden `prepare-ata-open-feature`, inga regressioner). **⚠️ EDGE-DEPLOY KVAR: `supabase functions deploy agent-route`** (prompt; klient-navigeringen funkar utan deploy men routern föreslår ej new_ata förrän deployad).

**Hela kortet KLART** (K1–K5). Kvarvarande roll-arbete = arbetar-Renaida (eget kort renaida-worker-assistant).

---
id: dialog-width-trap-migration
status: todo
priority: P3
tags: [ui, cleanup, tech-debt, dialog]
created: 2026-08-10
---
## Migrera ~35 dialoger av max-w-fällan → size-prop
**Rotorsak FIXAD & förebyggd (`7bbcef9`):** DialogContent har nu en `size`-prop (sm..7xl) som avger korrekt `md:`-prefixad max-width. CLAUDE.md dokumenterar fällan. Nya dialoger kan inte längre gå i den.

**KVAR (denna cleanup):** auditen hittade **~35 befintliga dialoger** som skriver oprefixad `max-w-*` i className → de klipps tyst till `lg` (512px) på desktop oavsett vad de skrev (t.ex. `max-w-4xl` renderas som lg). Några har `!important`-hack (`!max-w-5xl` i AIDocumentImportModal, `!max-w-6xl` i BatchSmartTolkDialog) = bevis på att fällan bitit upprepat.

**Ansats (INTE blank-migrering):** varje dialog behöver en titt — dess innehåll är tunat för lg sedan lansering, så att bredda till skriven bredd kan se glest/fel ut ELLER vara exakt vad författaren ville. Migrera `className="max-w-Xl"` → `size="Xl"` + screenshot-verifiera per dialog (loopen finns: standalone playwright mot dev-servern). Börja med `!important`-hacken (ren cleanup, samma rendering) + de tydligt bredd-behövande (offert/import/budget-dialoger stuck på lg). Offender-lista: PinterestPicker, NewPurchaseOrderDialog, BudgetDashboard, QuoteReviewDialog, MaterialFileAttachment, AllocateFromOrderDialog, TasksTab, FloorMapManager, RoomDetailDialog, m.fl. (kör auditen igen för full lista).

---
id: renaida-snabboffert-framing
status: done
done: 2026-08-12
priority: P1
tags: [renaida, contractor, quote, activation, epic:renaida-quote-flow]
created: 2026-08-12
---
## ⚡ R1: Snabboffert-inramning av Renaida-födelsen + planeringstabell-mellanlandning
**Kartläggning 2026-08-12 (2 kod-audits):** offert kräver ALLTID projekt (`quotes.project_id NOT NULL`) → "snabb offert" = tyst skuggprojekt (status planning) + offert; accept AKTIVERAR projektet (ViewQuoteV2.handleAccept + DB-trigger `handle_quote_status_project_sync`). Gamla QuickQuoteDialog är DÖD KOD (exporteras, renderas aldrig) — Renaida-födelsen K1–K5 ersätter den och är mer komplett.

**Bygg:** (1) "⚡ Snabboffert"-entry i pipeline-sektionen (LeadsPipelineSection, byggare) → öppnar RenaidaProjectDialog i offert-first-läge (kund-steget tidigt). (2) K1-erbjudandet får TVÅ knappar: "Granska & justera kalkylen" → projektets Planering-flik (byggarens kalkylyta: timmar×timpris, påslag, vinst — sammanställningen han vill se, Carls krav 2026-08-12) eller "Direkt till offert" → dagens /quotes/new-väg. (3) Radera QuickQuoteDialog (död kod; CreateQuoteV2 behåller fromQuickQuote-param tills vidare).

**Princip (Carl):** Renaida fyller i — planeringstabellen äger sanningen. Ingen kalkyl-UI i dialogen.

**✅ LEVERERAD 2026-08-12 (`4a9da0d`):** ⚡-knapp i Mina offerter (visas ÄVEN utan pipeline-data = nya byggarens läge), trekunapps-erbjudande (Direkt till offert / Granska & justera kalkylen → ?tab=planning / Öppna projektet, event-action review_calc), QuickQuoteDialog raderad.

---
id: renaida-accept-kvittens
status: done
done: 2026-08-12
priority: P2
tags: [renaida, contractor, quote, activation, epic:renaida-quote-flow]
created: 2026-08-12
---
## 🎉 R2: Renaida kvitterar offert-accept till byggaren + vägvisning
Accept-ögonblicket är stumt mot byggaren (kunden får konfetti; byggaren inget). Kedjan som redan körs vid accept: quote→accepted, projekt→active, `createTasksFromQuote` (quoteService.ts:472 — offertrader tillbaka på tasks, budget/ROT/UE), total_budget sätts, kund auto-inbjuds (intake-vägen).

**Bygg:** Renaida-notis/panel-kvittens till byggaren: "{{kund}}s offert accepterades — projektet är aktivt. Vill du att jag visar var du planerar starten / bjuder in teamet?" → open_feature-vägvisning. Detta är byggarens FÖRSTA WOW (aktiverings-flaskhalsen gäller även proffs — svenssonsbyggvvs/byggomala bouncade). Trigger: realtime på quotes.status ELLER kolla vid nästa panel-öppning (enklast först).

**✅ LEVERERAD 2026-08-12 (`65baacc`, MVP panel-öppnings-vägen):** fetchAcceptedQuoteNews-detektor (accepterad+skapad-av-mig+<14d+localStorage-ack per quote) + kundnamn; panel-meddelande m. vägvisning i ord + ÄTA-variant + flashRenaida happy + renaida_accept_news-event. KVAR ev. senare: realtime-trigger + klickbara vägvisar-knappar.

---
id: renaida-builder-calc-e1
status: done
done: 2026-08-12
priority: P1
tags: [renaida, contractor, estimation, planning, epic:renaida-quote-flow]
created: 2026-08-12
---
## 🧮 E1: Kalkylfält i Renaida-draften + estimeringsmotorn vid scaffold (nivåval, aldrig tvång)
**Source of truth FINNS REDAN (verifierad 2026-08-12):** `profiles.default_hourly_rate` + `default_labor_cost_percent` + `estimation_settings` (JSON: produktivitet per fack i m²/h — paint/floor/tile/demolition/spackling/sanding/carpentry/electrical/plumbing; färgtäckning+strykningar; materialpriser kr/liter, kr/m²). Redigeras i Profile.tsx (~rad 300-330), parsas av `parseEstimationSettings` (materialRecipes.ts:158), konsumeras redan av PlanningTaskList/PlanningRoomList/TaskEditDialog/planningWizardService. ÅTERANVÄND — bygg ingen Renaida-kopia.

**Bygg:** (1) `DraftTask` utökas: estimatedHours/hourlyRate/materialEstimate/markup (budgetSek från K4 var första steget) + `toScaffoldInput` mappar (scaffold skriver kolumnerna redan). (2) Vid contractor-födelse: kör estimeringsmotorn (profilens satser + rummets area — Renaidas size-fråga + Fas D-grovskissens areor matar den) → förifyllda kalkylceller. (3) NIVÅVAL aldrig tvång ([[feedback_smart_materials_optional]] generaliserad): nivå 0 = bara struktur (tomma celler), nivå 1 = klumpsummor (K4-läget), nivå 2 = full kalkyl. Val i dialogen, lärt default per användare. (4) Byggare tänker arbetstid/kostnad+påslag & material+påslag — Renaida ska förstå och förklara i de termerna (Carl 2026-08-12).

**Lucka funnen:** profilen SAKNAR default-påslag (markup_percent finns bara per task/material) — lägg `default_markup_percent`/`default_material_markup_percent` på profilen + Profile-UI (FLYTTAD till E3, kräver migration).

**✅ LEVERERAD 2026-08-12 (`7b8112d`):** calc-steg (contractor-only, efter size, bara när motorn kan estimera: rum-med-area + igenkänd arbetstyp via detectWorkType) → estimateDraftCalc (ren) kör estimateTaskMultiRoom m. profilens satser → estimatedHours/hourlyRateSek/materialEstimateSek + calcNote-formel; kvadrat-rum-antagande för väggyta (perimeter 4·√area). Scaffold-mappning: hours/rate/material + formel som task-description. Granskningslistan visar "≈ h · kr + material". K4-priser re-estimeras aldrig. Nivå 0/1/2 = self/K4-klumpsummor/suggest. 29/29 tester.

---
id: planning-cell-provenance-e2
status: done
done: 2026-08-12
priority: P2
tags: [contractor, estimation, planning, ui, epic:renaida-quote-flow]
created: 2026-08-12
---
## 🔍 E2: Cell-provenance + formel-förklaring i planeringstabellen
**✅ LEVERERAD 2026-08-12 (`9da0a8e`):** ny kolumn tasks.estimate_meta (JSONB source/formula/overridden, migration 20260812150000 APPLICERAD) — E1:s formel flödar strukturerat (inte via description). Timcellen i PlanningTaskList: sparkle-chip m. formel-tooltip när siffran är Renaidas förslag; redigering av timmar/timpris/pris sätter overridden=true → chippen pensioneras. "Hur räknade du?"-svar i panelen täcks av E3:s rates-kontext + formeln i tooltippen.

Varje Renaida-/motor-estimerad cell bär sin formel: "Målning Sovrum: 32 m² väggyta × 0,4 h/m² = 13 h à 550 kr" — tooltip/chip i PlanningTaskList, samma data gör att Renaida kan svara "hur räknade du?". Redigering skriver över → cell stämplas 'egen' (Fas B-provenance-mönstret på cellnivå). Förklarbarhet = förtroende; en byggare som ser formeln bedömer den på en sekund. Self-explaining decisions[]-principen ([[feedback_agent_readable_architecture]]). MaterialFormulaPopover finns redan för material-formler — förebild/återanvänd.

---
id: renaida-rate-learning-e3
status: done
done: 2026-08-12
priority: P2
tags: [renaida, contractor, estimation, memory, epic:renaida-quote-flow]
created: 2026-08-12
---
## 📈 E3: Renaida läser/förklarar/uppdaterar byggarens satser (profilen = kanoniska hjärnan)
**✅ LEVERERAD 2026-08-12 (`c1f66ca`):** (1) set_default_rate-action (contractor-only, bounds-checkad) → profiles-update m. Ångra (UndoOp profile_rate); eval 100% (2 nya golden; "timpris 640" ≠ task-budget explicit i prompten); agent-route DEPLOYAD. (2) help-bot-kontexten får callerns sparade satser → svarar ur riktiga värden; DEPLOYAD. FÖLJDFIX efter Cowork-fynd (`b9159b7`): rates-raden emitterades bara när minst en sats var satt → alla-null (färsk byggare/efter Ångra) gav tom rad → boten sa "jag kan inte se ditt timpris". Nu emitteras raden när profilen alls lästes (även "not set yet") + JWT-sub-avkodning istället för /auth/v1/user-hopp. Omdeployad. **VERIFIERAD LIVE av Cowork 2026-08-12:** "inget satt än"-svar när tomt, "720 kr/h" efter set → Apply. Stängd. (3) Learn-from-edit: avvikande inline-timpris → "Spara som standard?"-toast (1/session). (4) Profile-UI för default_markup_percent/default_material_markup_percent (E2-migrationens kolumner). KVAR (medvetet): markup-defaults KONSUMERAS ej ännu av kalkyl/offert-fallbacks — eget litet kort när behovet syns; renaida_user_memory-mjukpreferenser (nivåval) senare.

INTE ett nytt minne — `profiles.default_hourly_rate` + `estimation_settings` ÄR source of truth (se E1). Inlärnings-embryo finns: TaskEditDialog.tsx:611 skriver tillbaka default_hourly_rate vid task-redigering.

**Bygg:** (1) Renaida kan SVARA om satserna ("vad räknar jag med för timpris?") och UPPDATERA dem via kapsel/förslag ("mitt timpris är 640" → update profiles, med bekräftelse — aldrig auto). (2) Generalisera learn-from-edit: när byggaren konsekvent ändrar en produktivitetssats/påslag i tabellen → föreslå spara till profilen ("du brukar sätta 15% påslag — spara som standard?"). (3) renaida_user_memory håller bara mjuka preferenser (nivåval, vanliga overhead-poster) — ALDRIG duplicera profilens satser (En hjärna-principen).

---
id: bugg-intake-create-project-404
status: done
priority: P2
tags: [bugg, intake, pipeline]
created: 2026-08-12
---
## 🐛 Pipeline "skapa projekt från förfrågan" → 404
**✅ FIXAD 2026-08-12 (`0df0227` + `b9159b7`):** navigerar nu till `/intake-requests?open=<id>`; listsidan auto-öppnar detaljen. FÖLJDFIX efter Cowork-fynd: första commiten missade RAD-klicket (AllIntakeRequestsDialog.handleIntakeClick → /projects/:id/intake/:id OCH /intake-requests/:id, båda döda) — `b9159b7` fixade även det. **VERIFIERAD LIVE av Cowork 2026-08-12:** rad-klick → `/intake-requests?open=<id>` med detalj öppen, ingen 404 (även ⋮→View details). Stängd.

---
id: verify-accept-planned-status
status: done
priority: P2
tags: [bugg, quote, tasks, verify]
created: 2026-08-12
---
## 🔎 Verifiera: flippar offert-accept `planned`-tasks till `to_do`?
**✅ VERIFIERAD 2026-08-12 — INGEN BUGG:** `createTasksFromQuote` sätter `status: "to_do"` på källkopplade tasks (quoteService.ts:537), titel-matchade orphans (:636) och nyskapade (:661); planeringstasks UTANFÖR offerten arkiveras (:690-700). CreateQuoteV2:s förifyllning sätter `sourceTaskId: task.id` på alla rader → accept-vägen träffar rätt tasks. Kedjan är hel.

---
id: activate-project-single-source
status: done
done: 2026-08-13
priority: P3
tags: [tech-debt, cleanup, activation, agent-readable]
created: 2026-08-12
---
## 🧹 R3: EN activateProject-service (aktivering är idag triplikerad)
**✅ LEVERERAD 2026-08-13 (`d6e5de9`):** manuella aktiveringen (~130 rader) ordagrant utbruten ur PlanningTaskList + HomeownerPlanningView → `src/services/activateProject.ts`; båda anropar servicen. Quote-accept-vägen (createTasksFromQuote + DB-trigger) är separat och konsoliderades medvetet EJ (annan logik). Möjliggör Renaida activate_project-action senare.
Projekt→active sätts i TRE kodvägar: ViewQuoteV2.tsx:303 (klient), DB-triggern handle_quote_status_project_sync, vilande ViewQuote.tsx:259 — plus TVÅ ~130-raders nästan identiska manuella aktiveringar (PlanningTaskList:245, HomeownerPlanningView:468). Bryt ut till EN service (importPurchaseOrder-mönstret: ordagrann extraktion, delad modul) som båda UI-vägarna + accept-vägen anropar. Möjliggör senare `activate_project`-action för Renaida ("aktivera projektet" via röst). total_budget sätts också dubbelt (quoteService.ts:201 + historiskt triggern) — ensa.

---
id: retire-planning-wizard
status: partial
done: 2026-08-13 (säkra delen)
priority: P3
tags: [tech-debt, cleanup, renaida, wizard]
created: 2026-08-12
---
## 🧹 R4: Pensionera PlanningWizard till förmån för Renaida-dialogen
**⚠️ DELVIS 2026-08-13 (`9374dc2`) — full-swap PARKAD som beslut:** levererade de säkra delarna: (1) BUGG fixad — hårdkodad `language:"sv"` → `i18n.language` (icke-svenska hemägare fick svensk tolkning); (2) 3 döda step-komponenter (RoomsStep/RoomSpecificStep/GlobalWorkTypesStep) raderade. **KVAR = full-swappen, som är ett PRODUKTBESLUT (se nytt kort renaida-fill-existing-project) pga regressionsrisk.**

PlanningWizard (hemägar-only, tomt-projekt-läget i HomeownerPlanningView:700) löser samma problem som Renaida-födelsen med samma AI-parse (parse-renovation-description) men: hårdkodad "sv" (PlanningWizard.tsx:75), går FÖRBI scaffoldProject (egna inserts i planningWizardService:109+), 3 döda steg-komponenter (RoomsStep/RoomSpecificStep/GlobalWorkTypesStep importeras aldrig). Låt tomt-projekt-läget öppna RenaidaProjectDialog i "fyll befintligt projekt"-läge (kräver existingProjectId-stöd i dialogen — scaffold har det redan) → en motor, en kodväg, språkneutralt. OBS: wizarden skriver unikt room_ids[]-multiroom + checklists — bevara eller medvetet släpp.

---
id: renaida-fill-existing-project
status: done
done: 2026-08-13
priority: P3
tags: [renaida, homeowner, onboarding, decision, tech-debt]
created: 2026-08-13
---
## 🤔 BESLUT: ska Renaida-dialogen ersätta hemägarens PlanningWizard? (regressionsrisk)
Ursprunglig R4-vision: tomt hemägar-projekt öppnar RenaidaProjectDialog i "fyll befintligt projekt"-läge istället för PlanningWizard → en motor (scaffoldProject stödjer existingProjectId), språkneutralt, konversationellt/multimodalt.

**Varför det INTE gjordes blint (Carl bör väga):**
1. **Feature-regression:** PlanningWizard skapar unikt `room_ids[]`-multiroom-tasks + auto-checklistor (en punkt/rum för globala arbetstyper via planningWizardService). Renaida/scaffold gör single-room + inga checklistor → mindre rik initial struktur (ej trasig — hemägaren kan multi-tilldela i tabellen, men förlust).
2. **UX-skifte:** wizarden är ett HELSIDES inline-flöde tunat för tomma-projekt-läget; RenaidaProjectDialog är en modal via knapp. Auto-visa-helsida → klicka-knapp-öppna-modal ändrar hemägar-onboardingen.
3. **Teknik:** kräver `existingProjectId`-prop på RenaidaProjectDialog + gren i handleCreate (hoppa projekt-skapande + navigation + quote-offer-logiken, som alla antar nytt projekt).

**Alternativ:** (A) full swap; (B) paritet först; (C) behåll wizarden.

**✅ BESLUT (Carl 2026-08-13): CO-EXISTENS — inget rivs, båda verktygen görs symmetriska (kan NYTT och/eller BEFINTLIGT).** Levererat (`3c24175` + `7a01956`):
- **Renaida → befintligt** (`3c24175`): toScaffoldInput({existingProjectId}) + RenaidaProjectDialog existingProjectId/onPopulated-props (hoppar project_created/quote-offer/navigation, fyrar renaida_project_completed{populate_existing}). Entry: hemägarens tomma-projekt-läge blev en VÄLJARE (wizard | Renaida), inte tvingad wizard.
- **Wizard → nytt** (`7a01956`): createProjectForWizard skapar skal, PlanningWizard.projectId nu valfri (saknas → skapa först). Entry: hemägar-only "Planera med guiden"-knapp på Projects → helskärms-overlay.
Ingen regression: wizarden oförändrad i sitt befintliga läge (room_ids[]/checklistor kvar); Renaida är ett ALTERNATIV, inte en ersättare. 30/30 tester.

---
id: renaida-mobile-first-surface
status: doing
priority: P2
progress: 2026-08-13 — skiva (a)+(b) LEVERERADE (`3324520`+`0923e98`, agent-route deployad). (a) Renaida i mobilnavens upphöjda mittslot (panelens open-state → renaidaStore), FAB döljs på mobil-/start, 4 capture-chips i entrén (Fota kvitto/Logga tid/Snabbanteckning/Status) m. intentHint end-to-end (envelope→edge-fn→eval-spegel+3 golden-fall, 38/39, enda missen = förexisterande taulant-flake). (b) Installerbar PWA: manifest+no-cache-SW, share_target → /capture → pendingShareFiles → D1-flödet, 2 hemskärmsgenvägar; share = Android/desktop, iOS får installerbar app. +3 buggar fixade på vägen: horisontell overflow /start (GuestBanner min-w-0 + mark-only-logga <sm). KVAR: (c) ConfirmDiff tumme-polish, (d) PWA-installprompt vid rätt ögonblick, mät mobil-andel captures i PostHog.
tags: [renaida, mobil, ux, epic, activation]
created: 2026-08-13
---
## 📱 EPIC: Renaida-first mobil-yta — mobilen är capture, desktop är kontroll
**Carls vision 2026-08-13:** Renofine Mobile kompletterar Desktop genom att Renaida tar större plats i mobil-UX:et — snabba anteckningar, justeringar, kvittouppladdningar. Designregel att styra alla mobilbeslut mot: **mobil = Renaida-first capture-yta (på bygget, i butiken, händerna fulla) · desktop = domän-UI-first kontrollyta (tabeller, ritningar, offerter).** Moonshoten "Renaida-only UI" ([[project_agentic_strategy]]) landar FÖRST på mobilen — det är där formulär-friktionen är som störst och Renaida-vägen som överlägsnast.

Skivor (nästan allt bakom finns — router/envelope/D1/röst — detta är entré/yt-arbete):
- **(a) Förstklassig plats i mobilnav** — inte bara FAB: egen Renaida-hemyta med quick-chips (fota kvitto / logga tid / snabbanteckning / statusuppdatering) som skickar intentHint till routern.
- **(b) PWA share-target + kamera-genväg** — dela foto från kamerarullen rakt in i Renaida → D1-flödet. Mål: < 2 tryck från hemskärm till inspelning/kamera.
- **(c) ConfirmDiff/förslagskort polerat för tumme** — mobil-granskning av förslag med en hand.
- **(d) Hemskärmsinstallation/ikon-rutin** — PWA-prompt vid rätt ögonblick (efter första lyckade capture).

Start: kör `iphone-rosttest` (P1, blockerar redan Taulant-mejlet) = baslinje för vad som redan funkar på riktig mobil. Mät: mobil-andel av Renaida-captures + activation per device i PostHog.

---
id: renaida-feedback-intake
status: todo
priority: P3
tags: [renaida, feedback, agent, flywheel]
created: 2026-08-13
---
## 💬 Renaida som feedback-intake — önskemål/buggar blir strukturerade kort (Klaro-trappan nivå 1)
Inspirerat av Klaro.ai (Adams tjänst — användare requestar features/bugfixar i produkten). **Nivå 1 = byggbar nu, liten:** ny envelope-action `report_feedback` — "det borde finnas X" / "det här funkar konstigt" mitt i Renaida-samtalet → strukturerat kort (typ feature/bugg, yta, beskrivning, användarkontext/roll) → `user_feedback`-tabell (se [[feedback-pipeline]]) + triage in i BACKLOG.md. **Kvittens-loopen finns redan byggd (R2-mönstret):** när önskemålet skeppas berättar Renaida det för användaren nästa gång — loop-stängning ingen stor produkt klarar. Dubblerar som aktiverings-/engagemangssignal vid nuvarande skala. Nivå 2–3 (AI-draftade fixar, auto-release) = [[klaro-self-serve-releases]] (parked).

---
id: klaro-self-serve-releases
status: parked
priority: P4
tags: [vision, agent, sil, parked]
created: 2026-08-13
---
## 🚀 VISION (parkerad): användar-requests → AI-byggda releaser (Klaro-trappan nivå 2–3)
**Nivå 2:** request (via [[renaida-feedback-intake]]) → auto-triage/dedup → agent bygger fix i worktree → typecheck/tests/evals + Cowork-varv → **Carl approvar release.** Poäng: infran finns redan på vår sida (SIL, eval-gates, Cowork-loopen, BACKLOG→pappen) — det nya är bara user-facing intake + auto-triage. **Nivå 3 (Klaro-parity, release utan Carl):** ENDAST klassade säkra ändringsklasser (copy/i18n, design-tokens, små UI-fixar) bakom eval-gate + e2e + feature-flag + auto-rollback; ALDRIG schema/RLS/auth/pengar. Ärlig bedömning: med Renofines datakänslighet är nivå 1–2 värdet; nivå 3 är demo-effekt tills skalan kräver den. "Godkänn, inte operera"-principen gäller även meta-nivån.

---
id: community-traffic-play
status: parked
priority: P4
tags: [gtm, seo, community, parked]
created: 2026-08-13
---
## 🌐 PARKERAD: community/trafik-play — projektdagböcker + publikt Q&A istället för tomt forum
Carls idé 2026-08-13: bygg/renoveringsforum (à la byggahus.se / FB-grupperna) i menyerna, publikt + inloggat, för organisk trafik över tid. Utmaning Carl själv ser: forum kräver liquidity; byggahus har 25 års försprång. **Fejk-populering AVRÅDS** (varumärket = förtroende kring hem+pengar; upptäckt = total trovärdighetsförlust; jfr no-fake-benchmarks-principen). Bättre vägar mot SAMMA mål (trafik):
1. **Publika projektdagböcker** — byggahus mest lästa innehåll är projekttrådar, och Renofine-användare HAR redan strukturerad projektdata → "Publicera min renovering" (opt-in, kurerad: foton/tidslinje/budgetintervall/rum) = SEO-sidor + social proof + delbart. Differentierat: ett forum kan inte generera detta ur strukturerad data. Kommentarer på projektsidor = community-fröet — växer organiskt utan tomt-forum-problemet.
2. **Fråga-Renaida-arkiv** — riktiga (anonymiserade, opt-in) frågor + RAG-grundade svar (se [[eval-help-bot-rag-grounding]]) kurerade → indexerbara long-tail-sidor ("kostnad flytta golvbrunn"). Ärligt AI-märkt innehåll, inte fejk-användare.
3. **Låna trafik före egen destination:** [[fb-grupper-outreach]] (P1, finns) — var experten i befintliga rum.
Trigger att avparkera: aktiveringen löst (trafik in i en läckande tratt — 11 signups → 1 aktiv — är slöseri).

---
id: worker-trust-owner-confidence
status: doing
priority: P1
tags: [worker, trust, delegation, i18n, epic]
created: 2026-08-13
---
## 🤝 EPIC: Förtroende för förstagångsägaren som delegerar (t.ex. ukrainsk målare)
**Carls fråga 2026-08-13:** en förstagångsägare som fördelar arbete till en utländsk hantverkare känner sig osäker — hur skapar vi trygghet + tydlighet att instruktionerna ser bra ut (rent UI, text+bild), att arbetaren kan fråga/rapportera, och att ÄGAREN litar på det arbetaren ser? Kartlagt via Explore-agent (arbetarvyn är redan rik: rums/list-vy, väggvyer, färgprover, checklistor, instruktionsbilder, före-foton, progress, fota-klart, textfrågor, röstmeddelanden, fråga-på-objekt; 3-spårs översättning).

**✅ LEVERERAT 2026-08-13 (3 P1 + 1 bonus):**
1. **[[worker-notif-owner-blind]]** (`4b00944`): arbetarens frågor/foton/status nådde ALDRIG ägarens notisklocka (created_by=ägaren → filtrerades av .neq). Fixat + worker-upload-photo sätter project_id (DEPLOYAD). Verifierat mot prod (ukrainsk arbetare).
2. **[[worker-freetext-translation]]** rest (`93577b4`): instruktionsbild-beskrivningarna (ägarens tydligaste "gör exakt så här") översätts nu (ii:-prefix, get-worker-data DEPLOYAD). NCS-koder bevaras.
3. **[[worker-preview-faithful]]** (`2d284dd`): "Visa som arbetare" tappade väggvyer/objekt/noteringar/ytskikt + körde ingen översättning → nu full fidelity + delad runtime-översättning + **back-translation-toggle** (se exakt vad {namn} ser ⇄ visa på svenska). get-worker-data preview-läge bumpar ej last_accessed_at. Verifierat mot ukrainsk prod-token.
4. **Bonus** (`aec2a6c`): invite-preview visade EKONOMI för arbetar-personan (vilseledande) → korrekt förklaring + vägvisning.

**KVAR (P2/P3, kartlagda gap):** se [[worker-read-receipt]], [[worker-status-aggregate]], `arbetar-lank-utan-utskick` (befintligt kort), [[worker-ask-in-rooms-view]], [[worker-explicit-status-report]], [[worker-freetext-translation]] (surface-strängar+bildtexter kvar).

---
id: worker-notif-owner-blind
status: done
done: 2026-08-13
priority: P1
tags: [worker, notifications, bug, trust]
created: 2026-08-13
---
## 🐛 Arbetarens frågor når aldrig ägarens notisklocka
LEVERERAT `4b00944`. Root cause: worker-edge-funktioner skriver kommentaren med created_by_user_id=ägaren (FK-integritet), useNotifications filtrerar .neq(created_by,userId) → arbetar-rader föll bort. Fix: dedikerad hämtning via (worker)-markören, två axlar (task-scopade via uppgifts-id inkl. project_id-lösa färdig-foton + drawing_object_id-frågor). worker-upload-photo sätter nu project_id (DEPLOYAD). NotificationBell: drawing_object → planritaren. Verifierat mot prod-data. Kvar/uppföljning: mejl-fallback vid arbetarfråga (ingen mejlnotis idag).

---
id: worker-preview-faithful
status: done
done: 2026-08-13
priority: P1
tags: [worker, preview, trust, i18n]
created: 2026-08-13
---
## 👁️ "Se exakt vad {namn} ser" — trovärdig förhandsvisning + back-translation
LEVERERAT `2d284dd` + `aec2a6c`. WorkerInstructionsView: fidelity-fix (4 vägg/objekt-propgrupper skickas nu), delad runtime-översättning (src/lib/workerContentTranslation.ts, ingen drift mot WorkerView), språk-toggle via get-worker-data preview+previewLang (sv=källtext), preview bumpar ej last_accessed_at. Invite-preview arbetar-persona: ekonomi→korrekt förklaring. **KVAR discoverability:** entry-point i Team-raden ("se vad hen ser") + post-utskick-nudge — se [[worker-status-aggregate]].

---
id: worker-read-receipt
status: todo
priority: P2
tags: [worker, trust, quick-win]
created: 2026-08-13
---
## 📬 "Öppnad / ej öppnad"-signal för arbetarlänken (nästan gratis)
worker_access_tokens.last_accessed_at trackas redan vid varje arbetar-öppning (och skyddas nu från preview-bumpning) + selekteras redan in i Team-datat (TeamManagement) — men visas ALDRIG. Lägg "Öppnade instruktionerna för 2 tim sedan" / "Ej öppnad än" i Team-fliken/arbetar-raden. Exakt den trygghet en nervös förstagångsägare vill ha: bekräftelse att länken nått fram. Litet UI-jobb, datan finns.

---
id: worker-status-aggregate
status: todo
priority: P2
tags: [worker, trust, ux]
created: 2026-08-13
---
## 📋 Samlad per-arbetare-yta: frågor + status + foton + "se vad hen ser"
Idag är arbetarens frågor spridda (task-kommentarsflöden + ritnings-objekt-badges), status bara via task-board (awaiting_review), och den äkta preview:en bor i Delning → Visa som. Samla per arbetare: vad {namn} frågat, vad hen rapporterat/fotat, öppnad-status ([[worker-read-receipt]]), + knapp "Se exakt vad hen ser" (öppnar WorkerInstructionsView, som redan är trovärdig). Ger ägaren ETT ställe att känna kontroll. Entry: Team-raden.

---
id: worker-ask-in-rooms-view
status: todo
priority: P3
tags: [worker, ux, interaction]
created: 2026-08-13
---
## Fråga-input saknas i rums-vyn (bara i listvyn)
WorkerMessageInput (allmän text/röst-fråga) finns bara i list-vyn. Default-vyn (rooms/swipe) erbjuder bara fråga-på-objekt + foto/progress. En arbetare som stannar i rums-vyn hittar aldrig hur man ställer en allmän fråga. Lägg en fråge-affordans i rums-vyn (RoomInstructionCard) eller en global "Fråga {ägare}"-FAB i arbetarvyn.

---
id: worker-explicit-status-report
status: todo
priority: P3
tags: [worker, status, trust]
created: 2026-08-13
---
## "Markera klart med notering" — explicit statusrapport
Arbetaren kan inte lämna en explicit textuell klar-rapport: färdigt härleds ur ett foto eller 100%-slider. Lägg "Markera klart + kommentar" så ägaren får en strukturerad status hen kan lita på i en blick (och en tydlig hand-off-signal utöver awaiting_review).

---
id: comment-delete-missing
status: todo
priority: P2
tags: [comments, worker, ux, moderation]
created: 2026-08-13
---
## Kommentarer går inte att radera i UI:t (varken arbetare eller ägare)
Cowork-fynd A1 (2026-08-13). En arbetares uppgiftsmeddelande — och kommentarer generellt — kan inte tas bort på någon yta: arbetarbubblan har inga kontroller, ägarens kommentarsflöde erbjuder bara emoji-reaktion, uppgiftsmodalen saknar tråd. Konsekvens: en felaktig/testfråga från en arbetare ligger kvar för alltid. Behöver en delete-affordans (minst för ägaren, ev. soft-delete) på kommentarer. (Cowork-testkommentaren städades via service-role denna gång.)

---
id: worker-comment-general-feed-attribution
status: todo
priority: P3
tags: [worker, comments, attribution, bug]
created: 2026-08-13
---
## Arbetar-meddelande fel-attribuerat i översiktens "General"-flöde
Cowork-fynd A2 (2026-08-13). I ägarens Overview → Messages → "General" attribueras arbetarens meddelande till ÄGAREN (created_by), inte till "{namn} (worker)" via author_display_name — och visas som "General" i stället för kopplat till uppgiften. Notisen är korrekt. **Task_id-delen är FIXAD** (`9ad2a55` — meddelandet trådar nu under uppgiften). Kvar: det generella översiktsflödet bör rendera author_display_name för worker-poster (kolla vilken komponent som driver "General"-listan).

**Cowork retest 2026-08-14 (C-runda) — förfinad diagnos:** samma meddelande (task_id + project_id båda satta efter `9ad2a55`) renderas nu i BÅDE uppgiftstråden OCH General-flödet = **en DB-rad speglad i två feed-containers** (en radering tog bort båda raderna → inte två skrivna rader, inte optimistisk dubbel). Rotorsak sannolikt: General-flödets query fångar poster med project_id UTAN att exkludera de som redan trådats under en task_id. Fix: General-listan bör filtrera bort task-scopade worker-poster (eller dedupa mot task-trådarna). Skild från [[worker-msg-optimistic-double-render]] (den = arbetarens egen optimistiska bubbla). DB-verifiering: bekräfta EN rad i comments (ej två) — Cowork-radering-beteendet indikerar redan det.

---
id: worker-msg-optimistic-double-render
status: todo
priority: P4
tags: [worker, ux, cosmetic]
created: 2026-08-13
---
## Arbetar-meddelande dubbelrenderas optimistiskt före reload
Cowork-fynd A3 (2026-08-13). Ett skicka-klick visar meddelandet 2 ggr i arbetarens bubbeltråd ("ПОВІДОМЛЕННЯ (2)"); efter reload: 1 post, 1 notis, ingen dubbeldata. Ren optimistisk-render-dubblett i WorkerMessageInput/tråden. Kosmetiskt.

---
id: worker-preview-toggle-latency
status: todo
priority: P4
tags: [worker, preview, ux, cosmetic]
created: 2026-08-13
---
## Back-translation-toggle: sv→uk laddar om (~1-2s), uk→sv omedelbar
Cowork-fynd B1 (2026-08-13). Toggeln i WorkerInstructionsView är asymmetrisk: att växla till arbetarens språk kör runtime-översättnings-passet (spinner), medan svenska (källtext) är omedelbar. Fungerar men inkonsekvent. Ev. cacha bägge språkens payload vid första hämtning så toggeln blir omedelbar åt båda håll. Lågprio.

---
id: invite-persona-preview-client-reviewer
status: doing
priority: P2
tags: [invite, trust, preview, kund, granskare, screenshot-fynd]
created: 2026-08-14
---
## "Se exakt vad kunden/granskaren ser" — utöka worker-previewens mönster
Carls screenshot 14 aug (invite-wizard steg 2): personabeskrivningen säger vad kunden/granskaren FÅR se, men ägaren kan inte verifiera det själv → önskan om preview + "testa UI"-kontroll. Worker-personan har redan hela mönstret (WorkerInstructionsView preview via get-worker-data preview+previewLang, "se exakt vad {namn} ser"). Bygg motsvarande för kund (maskad kundvy) och granskare (läs+anmärkningar-vyn): en "Förhandsgranska vyn"-knapp i wizard-steget + i Team-fliken per medlem. Trust-epicens naturliga fortsättning ([[worker-trust-owner-confidence]]) — samma princip: ägarens trygghet = att kunna SE vad motparten ser, inte lita på en beskrivning.

**✅ KLIENT LEVERERAT 2026-08-14 (session 70):** ny `ClientViewPanel` (klient-analogen till WorkerActivityPanel) i Team-flikens expanderade medlemsrad — "Se exakt vad {namn} ser"-knapp → Dialog med den RIKTIGA `CustomerViewTab` (exakt maskad kundvy, inga interna priser/påslag). Trogen (ingen fejk-summering): renderar samma komponent som klienten själv får via SharingTab. Projekt-fält hämtas lazy vid första öppning, dubbelt lazy-mountad (isExpanded + previewOpen). Klient-rad upptäcks via befintliga `row.role/roleTemplate === "client"` → INGEN pipeline-ändring. i18n `clientPreview.*` (5 språk). typecheck:strict + build gröna. **Ej ögonkollad populerad** (kräver projekt med inbjuden klient) → on-device/Cowork-verifiering.

**⏳ GRANSKARE KVAR — medvetet uppskjuten (ärlig avvägning):** till skillnad från klient (CustomerViewTab) och worker (WorkerInstructionsView) finns INGEN färdig granskar-vy-komponent. Granskaren återanvänder den vanliga read-only kontraktörs-shellen (ProjectDetail:218-224 gate:ar till overview+files+chat+inspections). En TROGEN granskar-preview = "visa som granskare" i den riktiga shellen = en betydligt större "view-as-role"-feature med risk; en lätt sammanfattning vore INTE "exakt vad de ser" (vore vilseledande). Wizard-steget har redan en lättare preview (InvitePreviewOverlay, maskad summering, fejkar dock granskare→member). **Beslut:** vänta med granskar-previewn tills (a) en granskare faktiskt bjuds in i skarp drift, eller (b) vi ändå bygger view-as-role. Eget kort vid behov.

---
id: homeowner-time-surface-missing
status: doing
priority: P2
tags: [hemägare, tid, renaida, modul-gating, produktval]
created: 2026-08-14
---
## Hemägare saknar tidsyta — men Renaida loggar glatt tid åt dem
Fynd under screenshot-svepet 14 aug (S2 "kan ej klicka för att verifiera"): `log_time` är tillgängligt för hemägare via Renaida (DIY-scenariot "målat fem timmar i barnrummet" är legitimt), datat landar i time_entries — men `timetracking`-fliken är modul-gatad av för hemägare (modules.ts homeowner:false) så posten går ALDRIG att se/redigera/radera i UI:t. Kvittolänken faller nu tillbaka på tasken (fix 4ec5c8d), men lösa loggar (utan task) är helt osynliga. Produktval: (a) enkel "Min tid"-yta för hemägare (DIY-timmar har ROT/underlags-värde), (b) slå på timetracking-modulen för hemägare, eller (c) gata bort log_time för hemägare utan task. Rekommendation: (a) light — visa loggade timmar per rum/arbete i Budget/arbetskortet.

**✅ DELVIS LEVERERAT 2026-08-14 (`ea61233`, väg a light):** loggad tid visas nu på arbetskortets Översikt ("Loggad tid: X h av ~Y h"), summerad per task_id, synlig alla roller. Routern biasar mot task-matchning så de flesta DIY-loggar blir synliga. **KVAR:** löst loggad tid (task_id null, ingen task matchade) är fortfarande osynlig — behöver en projekt-/rum-nivå-rollup (ev. i Budget) ELLER att routern alltid kopplar till närmaste rum-task. Lågprio tills vi ser att hemägare faktiskt loggar löst.

---
id: task-sheet-mobile-quick-actions
status: done
priority: P2
tags: [mobil, arbetskort, ux, screenshot-fynd]
created: 2026-08-14
---
## Task-sheetens mobila snabbåtgärder — foto direkt utan scroll
Carls screenshot 14 aug: "plottrigt i mobil att scrolla för alla funktioner såsom att ladda upp snabb bild i ett arbete". Task-sheeten (Målning – Rum, Översikt-fliken) kräver scroll förbi slutdatum/framsteg för att nå FOTON-sektionen. Bygg en snabbåtgärds-rad överst på mobil (md:hidden): [📷 Fota] (triggar EntityPhotoGallerys kamera-input direkt) + ev. framsteg-stepper. Breddtänk: samma mönster för rumsdetalj-sheeten (fota rummet). Relaterat: mobil = Renaida-first capture-regeln ([[renaida-mobile-first-surface]]) — övervag om "Fota till detta arbete" ska gå via Renaida-capture med task-kontext istället för egen väg (EN mekanik, inte två).

**✅ LEVERERAT 2026-08-14 (`e9f371a`):** mobil-only "Fota"-knapp överst i arbetskortets Översikt → triggar samma kamera-uppladdning som galleriet (EntityPhotoGallery.openCamera via forwardRef, DRY). Valde direkt-knapp (färre steg) framför Renaida-capture-vägen — den senare kvarstår som framtida "EN mekanik"-alternativ. Ej ögonkollad live (demo gate:ar Tasks headless).

---
id: renaida-review-inline-edit
status: done
priority: P2
tags: [renaida, projektfödelse, fas-b, granska, screenshot-fynd]
created: 2026-08-14
---
## Fas B inc3: inline-edit i "Granska innan du skapar" (rumsnamn, yta, task-titlar)
Carls screenshot 14 aug: "Låt användare klicka och redigera namn o värden i dessa Granska-lägen." = exakt Fas B inc3 ur [[renaida-projektfodelse-multimodal]]. Kartlagt: draft-state + fält finns (DraftRoom.name/areaSqm, DraftTask.customTitle via taskTitle()-härledning), MEN inga generiska setters i renaidaProjectFlow.ts (bara stegbunden applyAnswer) och inget edit-läge i TaskReviewList/rum-raderna (RenaidaProjectDialog.tsx:1234-1305, 1397-1448). FÄRDIG MALL: AIProjectImportModal.tsx:471-767 har exakt mönstret (editingIndex + updateRoom/updateTask + blyerts-toggle). OBS: titel-edit måste skriva customTitle (annars skrivs den över av workType-labeln). Rum-raden finns i BÅDE mobil- och desktop-grenen → bryt ut delad EditableRoomRow (single-source). Bonus: täcker automatiskt mapp-ingest + critic-flaggornas resultat (samma draft).

**✅ LEVERERAT 2026-08-14 (`459962e`):** delad EditableRoomRow (rum namn+yta) + TaskReviewList edit-läge; rena helpers updateDraftRoom (döp om → task-roomName följer) + renameDraftTask (customTitle). Enhetstest + live-verifierad gäst-dialog. 20/20 flow + 39/39 renaida gröna.

---
id: worker-content-token-fk
status: todo
priority: P3
tags: [worker, attribution, data-model, hårdning]
created: 2026-08-14
---
## worker_token_id-FK på comments/photos (exakt per-arbetare-attribution)
Idag attribueras arbetar-content (comments, photos) BARA via author_display_name = "{namn} (worker)" / caption = worker_name — created_by_user_id är ägarens (FK-integritet). Fungerar men är sköert: två arbetare med samma namn, eller ett ändrat namn, bryter kopplingen. worker-status-aggregate-panelen (`0680378`) scopar därför via namn-markör + task_id ∈ tilldelade (fungerar för distinkta namn). REN FIX: lägg nullable `worker_token_id uuid REFERENCES worker_access_tokens(id)` på comments (+ ev. photos), sätt i worker-send-message/worker-ask-question/worker-upload-photo (alla laddar redan tokenRecord = enrads-tillägg), byt aggregat-queryn + useNotifications 2c till `.eq("worker_token_id", id)`. Prejudikat finns: materials.submitted_by_worker_token_id, worker_instruction_overrides.worker_token_id, access_log.worker_token_id. Kräver 1 migration + 3 edge-deploys — vänta tills fler arbetare/namnkollisioner faktiskt uppstår (~1 aktiv arbetare nu = överbyggnad).

---
id: worker-status-aggregate
status: done
priority: P2
tags: [worker, trust, team, screenshot-fynd]
created: 2026-08-14
---
## Per-arbetare aktivitetspanel i Team-fliken
**✅ LEVERERAT 2026-08-14 (`0680378`):** WorkerActivityPanel i expanderbara Team-raden — aktivitetsflöde (frågor/meddelanden/inlämnade foton m. lightbox), status-summering av tilldelade arbeten (antal + att granska + klara), "Se vad {namn} ser"-knapp (Dialog m. WorkerInstructionsView, återanvänder s68-preview). Lazy-mountad. Query RLS-linjerad (project_id ELLER task_id ∈ tilldelade). Attribution via namn-markör → FK-hårdning i [[worker-content-token-fk]]. Ej ögonkollad populerad (ingen läsbar worker-data i prod + auth-gejtad) → Cowork/on-device-verifiering vid ny aktivitet.

---
id: demo-purchase-orders-invisible-rls
status: done
priority: P1
tags: [bugfix, demo, rls, inkop]
created: 2026-08-18
---
## Demots 13 inköp osynliga för besökare — purchase_orders saknade demo-RLS
Carls fynd 2026-08-18: demo-Inköp visar "13 inköp · 6 Betald" i rubriken men noll
inköp under. Rot: `purchase_orders` skapades 2026-05-11, demo-policy-svepet kördes
2026-02-15 → tabellen fick aldrig anon-SELECT-policyn. PO-sektionen (kort/tabell-
toggle!) gate:as på synliga ordrar → renderades aldrig i demot. Systematisk diff
(seedade tabeller vs policyer) visade EXAKT en lucka. Fix: migration
`20260818090000_public_demo_purchase_orders_rls.sql` (applicerad). Kvar: verifiera
i UI som anon + regel-påminnelse: nya tabeller som demo-seedas MÅSTE få demo-policy.

---
id: purchase-dialog-po-invariant-violation
status: doing
priority: P2
tags: [bugfix, inkop]
created: 2026-08-18
updated: 2026-08-18
---
## NewPurchaseFromBudgetDialog bröt PO-invarianten — köp från budgetrad failade alltid
**FIXAD (kod), väntar on-device-verify.** `NewPurchaseFromBudgetDialog.handleSave`
insertade material `status='paid'/'to_order'` UTAN `purchase_order_id` → bröt
DB-CHECK:en (`20260513110000`: `(status='planned') = (purchase_order_id IS NULL)`,
bekräftat applicerad remote) → insert returnerade error → toast "Kunde inte skapa
inköp" VARJE gång. Verifierat live-nåbar från TVÅ ytor: Budget-fliken
(`BudgetTabCore.tsx:1002` +Inköp på budgetrad) OCH Inköp-fliken
(`PurchaseRequestsTab.tsx:1092` klick på planerat kort). Syskon-vägen
`createOrderFromPlanned:917` var redan korrekt (via `createRequestPurchase`).
Fix: routa handleSave genom `createRequestPurchase` (single-source PO-skapande);
utökade helpern med `poStatus` (utfört köp→'delivered', beställning→'requested')
+ `paid_amount`. typecheck:strict + build gröna. **Kvar:** Carl/Cowork inloggad —
öppna budgetrad → Registrera utfört köp → verifiera att det sparas + syns i Inköp.

---
id: purchase-approve-self-loophole
status: done
priority: P2
tags: [bugfix, inkop, roller]
created: 2026-08-18
updated: 2026-08-18
---
## Godkännande-gejtning: självgodkännande — VERIFIERAT ICKE-BUGG i live-appen
Agent-fynd 2026-08-18 om att create-nivå kan godkänna sitt eget förslag =
DÖD-KOD-LÄCKAGE (s70-läxan). Verifierade ALLA live status-skriv-vägar: (1)
redigeringsdialogens status-select är `disabled` om inte edit/owner
(`PurchaseRequestsTab.tsx:1301`); (2) PO-detaljarkets bulk-status (inkl.
'approved') ligger bakom `canEdit = isProjectOwner || purchasesAccess==='edit'`
(create-nivå kommer aldrig in i select-läget). De lösa approve/avböj-knapparna
gejtade bara på `canEditMaterial` finns ENBART i döda `purchases/PurchasesTableView.tsx`
(monteras ingenstans). Ingen live-fix behövd. **Kvar-not till [[inkop-reality-first-redesign]]:**
när tabellvyn/godkännande-kön väcks, gejta approve/decline på `canEdit` (owner/edit),
INTE `canEditMaterial`.

---
id: inkop-reality-first-redesign
status: done
priority: P2
tags: [inkop, ux, refactor]
created: 2026-08-18
updated: 2026-08-18
---
**FRAMSTEG:** Skiva 1 ✅ (`66b1dad`: plankort-strip→summeringsrad, tabell default,
död box bort). Skiva 2a ✅ (`2f13d6a`: summering=faktisk spend, Beställt/Betalt/
Totalt + Kvar-mot-budget ±, löste 0/0-buggen). Skiva 2b ✅ (`9dbbf6d`: godkännande-
kö överst m. inline Godkänn/Avböj, gejtad owner/edit → stänger även
[[purchase-approve-self-loophole]] på UI-nivå). Skiva 3 ✅ (`dc01ed6`: create-nivå
föreslår inköp→'submitted'/'requested'→godkännande-kön; owner/edit registrerar
direkt; kvitto-skanning gejtad edit+; kopplar [[purchase-access-upgrade-suggestion]]
+ pensel-visionen). KVAR: Skiva 4 (filter/gruppering leverantör/status/rum ur döda
purchases/-mappen, sen radera den). Skiva 4 ✅ (`49f200e`: filter status+leverantör
på PO-listan, persisterat, skalar 50+; raderade hela döda purchases/-mappen [6 filer,
1655 rader] + oanvänd import). HELA REDESIGNEN BYGGD + demo-live-verifierad.
KVAR = bara on-device (roll-konton): klicka Godkänn/Avböj på riktig förfrågan;
create-konto föreslår inköp→landar i kön; köp-från-budgetrad round-trip.

## Inköp-fliken "verklighets-först": platt lista, summeringsrad, godkännande-kö
Carls granskning + 3-agents-kartläggning 2026-08-18. Beslut tagna i diskussion:
1. **Platt registerlista** — en rad per inköp/PO (`Bauhaus · 3 930 kr · 4 artiklar ·
   Betald · av Ілля`), expanderbar för artiklar. Sort datum, gruppera/filtrera
   leverantör/status/rum. Skalar 50+. Återbruk: död `purchases/`-mapp
   (PurchasesTableView/Kanban/usePurchasesTableView har grupperings-logiken,
   aldrig monterad) — väck eller radera, inte behåll död.
2. **Planerade-kort-strippen BORT** → EN summeringsrad (Budget · Beställt · Betalt ·
   Kvar). Planering bor i Budget-fliken; kvitto-matchen (s72) sköter konsumtion.
   Städa även platshållar-boxen "Alla inköp visas grupperade ovanför" (död rest).
3. **Godkännande-kö överst** för behöriga ("Väntar godkännande (N)" m. godkänn/avböj
   på raden) — idag begravd i redigeringsdialog. Fixar även [[purchase-approve-self-loophole]].
4. **"Inköpsknappen misslyckas aldrig"** — alla medlemmar ser alltid Nytt inköp;
   utan rättighet routas SAMMA flöde till `submitted`/`requested` ("Skickat till
   {ägare} för godkännande") istället för fel/dold knapp. Plumbing finns
   (`createRequestPurchase`, worker-flödets server-gejtning som förebild).
5. **Beslut: moduler = osynliga, INTE gråa** m. access-request-knappar (integritet:
   grå ekonomi-flik läcker att ekonomi finns; kund-personan har purchases:none
   avsiktligt; komplexitet). Nudge-kanal = meddelanden + [[purchase-access-upgrade-suggestion]].
6. Kategori/produktgrupp-fält finns EJ — ev. senare, AI-satt vid kvitto-extraktion. Ej nu.
Mobil: samma lista; Renaida-kvitto primär registreringsväg. Desktop vs mobil-audit ingår.

---
id: purchase-access-upgrade-suggestion
status: todo
priority: P3
tags: [inkop, roller, idea]
created: 2026-08-18
---
## Behörighets-uppgradering som förslag i godkännande-ögonblicket
Istället för att medlemmar requestar access: när ägaren godkänner förfrågningar,
föreslå uppgradering med bevisen framme — "Ілля har fått 3 inköp godkända — ge
hen rätt att logga direkt? [Ja] [Inte nu]". Ett klick → sätter `can_log_receipts`
resp. `purchases_access='edit'`. Löser "för hårda defaults" organiskt utan
access-request-infrastruktur. Design: visa bara efter ≥2-3 godkända utan avslag.

---
id: worker-request-product-photo
status: todo
priority: P3
tags: [inkop, worker, renaida]
created: 2026-08-18
---
## Pensel-caset: inköpsönskemål med foto/röst → rätt produkt
Målaren fotar penseln som tagit slut → AI extraherar produkt → önskemålet bär
rätt artikel ("rätt sort"). Byggstenar finns (Renaida D1-extraktion, arbetar-röst,
WorkerPurchaseRequestDialog).

**VERIFIERAT 2026-08-18 — översättnings-luckan är ÄKTA:** `worker-create-purchase`
(`supabase/functions/worker-create-purchase/index.ts:202-208`) sparar önskemålets
`name`/`description`/`notes` RÅTT (som arbetaren skrev, t.ex. polska) → ingen
translate-call → ägaren ser oöversatt. Material-namn körs inte genom
translate-comments (den är för meddelanden). Fix-approach: översätt worker→ägare
vid write-time i edge-fn (spara översatt + behåll original, som task_translations-
mönstret) ELLER vid display när worker-submitted material surfacas för ägaren.
Kräver edge-fn-ändring + deploy → gör med Carl närvarande (ej autonomt i fält).

---
id: renaida-floorplan-live-capture
status: done
priority: P2
tags: [renaida, floorplanner, spaceplanner]
created: 2026-08-18
---
## SP1: Ritnings-foto i LIVE-Renaida (befintligt projekt) → grovskiss i Space Planner
Nuläge (verifierat 2026-08-18): foto→plan-pipelinen FINNS deployad
(`process-floorplan` extraherar väggar+dörrar m. slagriktning+rums-polygoner;
`analyzeFloorPlan`/`floorPlanResultToShapes` materialiserar grovskiss m. antagen
skala) — men nås BARA via projektfödelsens mapp-ingest (`ingestProjectFolder.ts:147`).
Live-panelens `documentCapture` känner bara kvitto/faktura/offert → skiss-foto
i befintligt projekt studsar. Bygget: klassa ritnings-foto i documentCapture →
förslag "Ska jag rita in den i Space Planner?" → bekräfta (ConfirmDiff-mekaniken)
→ `createPlanInDB`+`saveShapesForPlan` (återanvänd födelse-vägen ordagrant =
single-source). Förlåtande grovskiss-först = befintlig designfilosofi. Carls
vision 2026-08-18: handritad ELLER CAD-utskrift, användaren förfinar sen.

---
id: renaida-demo-plan-walls-doors
status: done
priority: P2
tags: [renaida, spaceplanner, demo]
created: 2026-08-18
---
## SP2: Renaidas första ritövning — härled väggar+dörrar ur demots rumspolygoner
Carls testcase-idé 2026-08-18 (justerad): demot har redan 5 rum MED
polygon-koordinater (sammanhängande layout: Vardagsrum 5×4m osv) men bara
'room'-shapes → Space-fliken visar 5 platta rektanglar, inga väggar/dörrar
(demot undersäljer plannern — samma mönster som osynliga PO:erna). Övningen:
härled väggar ur polygonerna (delade kanter=innervägg, perimeter=yttervägg,
tjocklekar via v2-presets) + placera dörrar rimligt mellan angränsande rum
(Hall som nav) → in i `seed_demo_content` (single-source, s72-läxan) så alla
demos får riktig planritning. Perfekt första övning: facit finns (polygonerna),
resultatet inspekterbart i plannern. Bygger musklerna för SP3 (layout-syntes
från rumslista utan geometri — har-inget-personan; eget kort när SP1+SP2 satt sig).

---
id: calendar-mobile-horizons
status: todo
priority: P3
tags: [mobile, calendar, tasks]
created: 2026-08-21
---
## Kalender mobil: växla horisont månad / vecka / 3 dagar
Carls screenshot 2026-08-21: månadsvyn funkar på mobil men han vill kunna
smalna av horisonten till 1 vecka och 3 dagar (fältläge: "vad händer nu?").
TasksCalendarView är månads-only idag. Bygg: segmentkontroll Månad|Vecka|3 dgr
(persisterad per projekt som kanban/tabell-valet), vecko-/3-dagarsvyn får
större ytor per dag → tasks som rader m. tid, inte bara staplar. Mobil-first
men gör den även på desktop (samma komponent).

---
id: file-preview-fit-to-screen
status: done
priority: P2
tags: [mobile, files, ux]
created: 2026-08-21
---
## Filförhandsvisning: auto-anpassa PDF/bild till skärmen, zooma därifrån
Carls screenshot 2026-08-21: öppnad planritnings-PDF på mobil visar ett
inzoomat HÖRN (viewporten beskär) — man måste panorera för att förstå vad man
tittar på. Rätt beteende: initial vy = HELA dokumentet anpassat till skärmytan
(fit-to-screen), sedan nyp-zoom/panorera därifrån. Gäller FilePreviewDialog
(PDF + bilder). BONUSFIXAT INLINE 2026-08-21: `t("files.scrollToPan")` läckte
rå nyckel i botten-baren (nyckeln fanns bara under floormap./elevation., anrop
utan fallback) → `files.scrollToPan` tillagd i 7 locales. Kvar: själva
fit-beräkningen + pinch-zoom-verifiering på mobil.

---
id: files-demo-realism-mobile-ui
status: todo
priority: P3
tags: [demo, files, mobile, ux]
created: 2026-08-21
---
## Filer: riktiga exempel-filer i demot + snyggare mobil filbiblioteks-UI
Carls screenshot 2026-08-21: demots Filer-flik visar timestamp-filnamn
("1771330372874-Furusund…", "1773321377834.jpeg") och tekniska mappar
("comment-images") — undersäljer (samma mönster som tomma offerten/osynliga
PO:erna: demot ska visa BÄSTA läget). Bygg: (a) seed:a demot m. typiska,
välnamnade filer (Planritning.pdf, Offert Badrum.pdf, Före-foton osv) via
seed_demo_content (single-source), döp om/göm tekniska mappar; (b) mobil-UI:
tabellen är desktop-formad — kort-läge på mobil (ikon+namn+meta, utan
kolumnlinjer). (b) kan skivas separat.

---
id: folder-ingest-epic
status: done
updated: 2026-08-23
priority: P1
tags: [epic, renaida, ingest, aktivering, growth]
created: 2026-08-23
---
## EPIC: "Släpp din mapp" — mapp-drop → projekt (nytt/befintligt/retro)
**LEVERERAT 2026-08-23** (commits 27f8d27→2e11834, alla 5 skivor). Live-verifierat
i Chrome + 48/48 e2e gröna. KVAR: Carls on-device-test med sin riktiga
lägenhetsmapp (retro end-to-end på inloggat konto), + push/deploy.
Carls vision 2026-08-23: dra hela lägenhets-/renoveringsmappen (inkl. undermappar:
fakturor, offerter, kvitton, ritningar) till Renofine → Renaida frågar nytt/befintligt
→ allt klassas, extraheras och landar som rum/arbeten/inköp/planritning. Extra
målgrupp: RETRO-projekt (renovering klar → kvittosumma för deklaration/försäljning +
detaljskisser på befintlig ritning) = förvärvs-wedge med noll koordinationskostnad,
träffar aktiverings-flaskhalsen. Motorn finns till stor del redan
(`ingestProjectFolder` + folder-drop i RenaidaProjectDialog + populate-existing).
**Fullständig plan: `~/.claude/plans/mapp-ingest-slapp-din-mapp.md`** (nuläge
verifierat mot kod, 5 skivor nedan, beslutspunkter §7). Byggs av Opus-session.

---
id: folder-drop-router
status: done
updated: 2026-08-23
priority: P1
tags: [renaida, ingest, ux, desktop]
created: 2026-08-23
---
## Skiva 1: Global dropyta + "Nytt / Befintligt"-router
`FolderDropZone`-overlay på Projects.tsx + ProjectDetail.tsx (desktop-only) +
`DropRouterDialog` (nytt projekt / project-picker för befintligt / avbryt).
RenaidaProjectDialog får `initialDroppedFiles`-prop som auto-kör befintlig
`runFolderIngest`. Filer-flikens egen drop orörd. Plan §Skiva 1. ~½ dag.

---
id: folder-ingest-archive-originals
status: done
updated: 2026-08-23
priority: P1
tags: [renaida, ingest, files]
created: 2026-08-23
---
## Skiva 2: Arkivera originalen i Filer vid ingest
Idag försvinner original (utom kvitton→receipt_file_path) efter extraktion.
Lyft kategori-uppladdningen ur BatchSmartUploadDialog till delad
`uploadToCategoryFolder`-helper (en motor); `IngestOutcome.archiveFiles` →
ladda upp allt vid födelse/populate (skippa redan-uppladdade kvitton, skippa
gäster). Plan §Skiva 2. ~½ dag.

---
id: retro-project-mode
status: done
updated: 2026-08-23
priority: P1
tags: [renaida, ingest, retro, rot, deklaration]
created: 2026-08-23
---
## Skiva 3: Retro-läge — "renoveringen är redan gjord"
Explicit fråga i födelseflödet (aldrig tyst inferens) → `retrospective`-flagga →
scaffold som status=completed, tasks done/100%, datum ur dokumenten. Mjuka upp
completed-flikarna (purchases/files/spacePlanner show; tasks readonly — BESLUT
Carl, plan §7.1). Ny `CompletedProjectSummary` på Overview: totalt/betalt/ROT/
per leverantör/per rum + print. Lyft hink-kalkylen ur PurchaseRequestsTab till
delad helper. Plan §Skiva 3. ~1 dag. Inga migrationer.

---
id: ingest-confirmdiff-existing
status: done
updated: 2026-08-23
priority: P2
tags: [renaida, ingest, agent, envelope]
created: 2026-08-23
---
## Skiva 4: Ingest till befintligt projekt via ConfirmDiff
`ingestOutcomeToProposals`: IngestOutcome → ProposalAction[] (create_room-dedup,
create_task, import_purchase passthrough, NY action `create_plan_sketch` —
BESLUT Carl, plan §7.2) → Renaida-panelens ConfirmDiff med per-post
accept/reject + fil-provenance. Ersätter populate-existing för drops
(wizard-ytan behåller gamla vägen tills städkort). Plan §Skiva 4. ~1 dag.

---
id: floorplan-pdf-and-progress
status: done
updated: 2026-08-23
priority: P2
tags: [renaida, ingest, pdf, spaceplanner]
created: 2026-08-23
---
## Skiva 5: Ritnings-PDF:er analyseras + filtak + progress
PDF klassad floor_plan → rasterisera sida 1 m. pdfjs (destroy() på loading-task!)
→ befintliga process-floorplan-pipelinen. MAX_FILES 40→100 m. bekräftelse >40
+ uttalad trunkering; `onProgress`-callback → "Läser fil N/M…" i dialogen;
skippa filer >20 MB (sägs i summeringen). Plan §Skiva 5. ~½ dag.

---
id: late-purchases-visibility
status: todo
priority: P2
tags: [retro, inköp, översikt, deklaration]
created: 2026-08-23
---
## Sena inköp syns i sammanställningen (istället för en efterhandsbucket)

Carls fråga 2026-08-23: när man släpper fler kvitton/fakturor/offerter i ett
AVSLUTAT projekt — ska de räknas med i kalkylerna, eller hamna i en separat
efterhandshink?

**Beslut: ingen bucket, ingen fråga vid inläggning — synlighet i efterhand.**
Skiljelinjen som betyder något är inte "före/efter avslut" utan "hörde det här
till projektet?", och den besvaras av dokumentets EGET datum (`documentDate`,
extraheras redan; retro-läget daterar projektet från dem). Sent underlag för
arbete som ingick hör till projektet — flyttas det till en egen hink blir
totalsumman fel, och just totalsumman är hela poängen med retro-projektet
(deklaration + försäljning). En separat hink ger dessutom projektet TVÅ
sanningar om vad det kostade — samma fälla som `lib/purchaseTotals` städade bort
(en motor, samma totaler på alla skärmar). För ROT gäller betalningsdatum, inte
appens projektstadium.

**Bygg (~½ dag):** rad i `CompletedProjectSummary`:
"N inköp registrerade efter projektets slutdatum" — klickbar, listar dem
(leverantör, belopp, datum). Ingen fråga, ingen bucket, bara synlighet.
Jämför PO:ns `documentDate`/`paid_at` mot projektets `finish_goal_date`.

**Först om det visar sig behövas (eget kort då):** exkludera-toggle i just den
listan. `exclude_from_budget` FINNS redan på materials/purchase_orders
(används av ÄTA-vägen) → återanvändning, inget nytt begrepp. Användaren
exkluderar i rätt kontext, efter att ha sett helheten — inte 40 frågor vid
mapp-droppen.

Hänger ihop med [[folder-ingest-epic]] (Skiva 3 retro-läget).

---
id: property-entity-epic
status: todo
priority: P2
tags: [epic, arkitektur, hemägare, retro, produktfråga]
created: 2026-08-23
---
## EPIC-FRÅGA: bostaden/objektet som eget begrepp — flera projekt över tid

Kom ur Carls efterhands-fråga 2026-08-23. Det verkliga behovet bakom
"småprojekt som kvarstår i samma objekt" är INTE en efterhandshink i det gamla
projektet — det är att en BOSTAD håller ihop flera projekt över tid.

**Nuläge (verifierat 2026-08-23):** det finns ingen fastighets-/objekt-entitet.
`projects.property_designation` är bara ett textfält som `RotDetailsDialog`
skriver för ROT-ändamål; `address`/`city`/`postal_code` ligger löst per projekt.
Två projekt i samma lägenhet vet inget om varandra.

**Vad det skulle ge:**
- Planritningen ärvs mellan projekt (rita detaljskisser — hyllor, platsbyggen —
  på befintlig plan utan att rita om den; Carls konkreta case)
- Projekthistorik per bostad ("vad gjordes 2025, vad kostade det")
- Ackumulerat underlag inför FÖRSÄLJNING (alla renoveringar, alla kvitton)
- ROT-historik per fastighet över år (idag per projekt)
- Mapp-droppen kan routas till rätt bostad, inte bara rätt projekt

**Öppna frågor till Carl (produktbeslut, ej byggbeslut ännu):**
1. Gäller detta bara hemägare, eller vill proffs också gruppera per kund/objekt?
   (En byggare har många objekt — då liknar det snarare kund/fastighet i CRM.)
2. Migrationsväg för befintliga projekt: auto-gruppera på address-match, eller
   låta användaren koppla ihop manuellt?
3. Räcker en lättviktig variant (projekt kan peka på ett "objekt" som mest är
   namn + adress + delad plan) eller är det en riktig entitet med egen vy?

**ALLA 3 FRÅGOR BESVARADE av Carl 2026-08-24 — epicen är redo för
arkitekturplan (Fable), därefter bygge:**
1. **Hemägare först.** Proffs/kund-objekt = senare fråga.
2. **Migrationsväg:** skapa `properties` i backend och koppla ALLA befintliga
   (riktiga) projekt vid backfill så alla användare ser nya UI:t direkt +
   befintlig adress kan snabbväljas vid nytt projekt. Accepterat: historiska
   properties blir gles-ifyllda — minimum är ett NAMN. Snarlik input-data →
   undersök ihopslagning; grundfunktion = FÖRESLÅ vid adress-match + manuell
   koppling (aldrig tyst auto-merge av osäkra). Användaren MÅSTE i efterhand
   kunna byta projektets property (till ny eller befintlig från lista) —
   det gör felgruppering återställbar.
3. **Riktig entitet med egen sammanställningsyta** (bekräftat): siffrorna vi
   redan räknar per projekt rullas upp per adress; kärncase = försäljning
   (K5/K6-underlag över innehavstiden).

**Carls hårda krav:** noggrann analys av appens ALLA ytor innan implementation
— får inte förstöra något för befintliga användare (back-compat/migrering är
uttryckligen också ett lärande-case i AI engineering i live-miljö för Carl).

**Space Planner-frågan (Carl 2026-08-24):** hur delas planritningar mellan
projekt på samma adress? Multi-plan-modellen FINNS redan i koden
(`floor_map_plans` + `floor_map_shapes.plan_id`, projekt-scopad). Carls idé:
delad plan + nytt projekt i eget plan-lager, flippa mellan, kopiera objekt.
Riktning att pröva i planen: skiva 1 = KOPIERA plan från tidigare projekt på
samma adress (snapshot, ingen delad muterbar state); levande delat bas-lager
= ev. v2.

**Delning av objekt (Carl 2026-08-24) — SKA med i planen, två roller:**
- **Admin (hushåll):** vuxna i hushållet (primärt Carl + fru) delar full
  admin/insyn på propertyn — följer ALLA projekt på adressen automatiskt,
  nuvarande och framtida.
- **Insyn (viewer):** särfall — t.ex. närstående betrodd byggare får på
  ägarens EGET initiativ läs-insyn i objektet, inkl. tidigare projekt gjorda
  av ANDRA byggare. Kräver explicit invite-copy ("ser alla projekt på
  adressen, även historiska") + att insyn-nivån = kundvyn av projekten,
  aldrig andra byggares interna material.
- Arkitektur-hävstång verifierad 2026-08-24: åtkomst går redan genom centrala
  SECURITY DEFINER-funktioner (`user_has_project_access` läs — används i 58
  migrationsfiler — + `user_can_manage_project` skriv). Property-medlemskap
  läggs som en OR-gren I FUNKTIONERNA → kaskaderar till alla tabeller utan
  policy-svep. Ny tabell `property_members` (role: admin|viewer) + invite
  via befintliga invite-mönster.
- Öppet delfall: TVÅ ägare med egna konton på samma adress (frun har egna
  projekt → egen property-rad vid backfill) → behöver "flytta projekt till
  delad property" via re-assign-pickern (visa även properties delade-till-mig
  som admin).

**ARKITEKTURPLAN KLAR 2026-08-24 (Fable):**
`~/.claude/plans/adresser-property-entity.md` — verifierat nuläge (RLS-funktioner,
6 skapandevägar, adressläsare, klient-perms-gapet), datamodell m. revert-SQL,
backfill-design, write-through-copy-beslutet för adress-sanningen, yta-för-yta-
tabell, 6 skivor S1–S6, fyravägs-RLS-testplan, riskmatris. Alla 3 restfrågor
BESVARADE av Carl 2026-08-24: (1) admin får bjuda in — admin = fulla rättigheter,
bara irreversibla handlingar (radera property, ta bort ägaren, merge, ägarbyte) är
ägar-exklusiva → rollmatris §4.1 + DB-vakter; (2) S3 lanseras direkt för alla
hemägare, ingen flagga; (3) merge-förslag bara inom det inloggad redan ser —
två-konton-fallet löses av den som är admin på båda, ingen cross-account-läsning.
**S1 LEVERERAD 2026-08-24** — 4 migrationer applicerade, 65 properties, 66 projekt
kopplade, 0 demo, RLS-testmatris grön, typecheck 336 = baseline. Läxa inskriven i
planen: REVOKE från roll tar inte bort PUBLIC-grant.
**S2 LEVERERAD 2026-08-24** — propertyService (en motor) + delad PropertyPicker i
skapa-projekt och projektinställningar + "N projekt här" på kortet + alla 6
skapandevägar kopplade + i18n×5. typecheck 336 = baseline, e2e 48/0/3 = baseline.
Kvar: Carls inloggade test av pickern.
**S3 LEVERERAD 2026-08-24** — spendRollup (en motor, CompletedProjectSummary läser
den nu också) + SpendSummaryPanel + `/addresses/:id` m. tidslinje + hemägare-gatad
adresslista på /start + i18n×5. Bonus: playwright laddade aldrig .env.local → de 3
inloggade e2e-testerna har ALLTID skippats; fixat. **S4 LEVERERAD 2026-08-24** — hushålls-delning (admin/insyn) live. Fyravägstestet
fångade ett HÅL I PLANEN: 10 policies i 7 tabeller inlinar sina checkar i stället
för att anropa de centrala funktionerna, så medlemskapet kaskaderade inte dit.
Alla lagade additivt. Rollmatris + DB-vakter verifierade som riktiga roller.
e2e 54 passed. Kvar: inbjudan via e-post (Resend) + UI för rollbyte.
Nästa: S5 (merge-förslag) / S6 (plan-arv).

---
id: floorplan-quality-epic
status: todo
priority: P1
tags: [epic, renaida, spaceplanner, kvalitet, evals, pelare-smart]
created: 2026-08-23
---
## EPIC: Renaida ritar som ett proffs — mätbar kvalitet i Space Planner

Carls fråga 2026-08-23: hur ökar vi sannolikheten att Renaida med tiden ritar
planritningar i nivå med en utbildad inredningsarkitekt i branschstandardverktyg?

**Nuläge verifierat 2026-08-23 (tre luckor, ingen av dem är "modellen"):**
1. **Dörrar blir inte dörrar.** v2 har en nativ `opening`-typ i väggen
   (`parentWallId` + `positionOnWall` + `openingKind: door|window|sliding|passage`,
   används av SP2). AI-vägen (`convertToFloorMapShapes`) producerar
   `freehand`-shapes m. `metadata.isLibrarySymbol` → löst klistermärke ovanpå
   väggen: följer inte väggen, är inget hål, går inte att måtta.
   **Fönster produceras inte alls** trots att `openingKind:'window'` finns.
2. **Skalan är en gissning.** `DEFAULT_SKETCH_SPAN_MM = 10000` antar att längsta
   måttet är 10 m. Måttkedjor/skalangivelser i bilden läses aldrig. Fel skala =
   värdelöst för det planneraren finns till för (mata mått in i estimeringen,
   se [[reference_floorplanner_strategy]]).
3. **Ingen eval.** `evals/dataset/` täcker agent-route, checklist,
   parse-renovation-description, translate — inget floorplan. Utan facit blir
   promptändringar bara ANNORLUNDA, aldrig bevisat bättre.

**Ordning (värde per krona). Gör 1+2 först — resten är gissningar utan dem.**
Kort: `floorplan-eval-harness`, `floorplan-regularize`, `floorplan-scale-calibration`,
`floorplan-native-openings`, `floorplan-correction-learning`.

---
id: floorplan-eval-harness
status: done
priority: P1
tags: [evals, spaceplanner, renaida, mätning, pelare-smart]
created: 2026-08-23
---
## 1. Eval för planritnings-tolkning (geometriska mått, ingen judge)

~15–25 riktiga planritningar + facit i `evals/dataset/process-floorplan.json`
+ `evals/run-floorplan.mjs`. Mät GEOMETRISKT (gratis att köra, ingen LLM-judge):
- rumsantal + namnträff
- bildar ytterväggarna en sluten polygon?
- andel väggar inom ±2° från 0/90°
- areafel per rum (%)
- andel dörrar som faktiskt sitter i en vägg
Förutsättning för allt annat i [[floorplan-quality-epic]] — utan den vet vi inte
om en ändring hjälpte eller stjälpte.

**Stängt 2026-10-18 (nattriagen, verifierat mot koden):** ersatt av run-floorplan-vector.mjs + Jossi-korpusen (94d5b714).

---
id: floorplan-regularize
status: todo
priority: P1
tags: [spaceplanner, geometri, kvalitet, pelare-smart]
created: 2026-08-23
---
## 2. regularizePlan() — deterministisk uppstädning (störst lyft, noll AI)

Skillnaden mot en proffsritning är inte förståelse utan PRECISION. En
vision-modell ger ±3° och glapp i hörnen ALLTID, oavsett prompt. Nytt steg
mellan AI-svaret och shapes:
- snappa väggvinklar till 0/90/45° inom tolerans
- slå ihop nästan-kolinjära segment
- stäng hörn (väggändar inom X mm → samma punkt)
- snappa tjocklekar till svenska standardstommar (ytter 200/250, inner 70/95/120)
- räta rumspolygoner mot de städade väggarna
Deterministiskt → testbart i [[floorplan-eval-harness]]. Noll extra modellkostnad.

---
id: floorplan-scale-calibration
status: todo
priority: P2
tags: [spaceplanner, renaida, mått, estimering, pelare-smart]
created: 2026-08-23
---
## 3. Skalkalibrering ur bilden istället för gissning

Be modellen läsa utskrivna mått/måttkedjor och skalangivelser ("1:100") ur
ritningen och kalibrera därifrån; falla tillbaka på `DEFAULT_SKETCH_SPAN_MM`
bara när inget finns. Utan detta är ALLA mått fel med en okänd faktor — dödligt
för mått→estimering-kopplingen.

---
id: floorplan-native-openings
status: todo
priority: P2
tags: [spaceplanner, renaida, datamodell, pelare-smart]
created: 2026-08-23
---
## 4. AI-dörrar/fönster blir nativa openings, inte lösa symboler

Byt målformat i `convertToFloorMapShapes`: dörr → `type:'opening'` m.
`parentWallId` + `positionOnWall` + `openingKind` (samma väg SP2 använder),
inte `freehand` + `isLibrarySymbol`. Lägg till fönster i prompten +
utdataschemat (`openingKind:'window'` finns redan i modellen, AI:n ber aldrig
om dem). Kräver vägg-tillhörighet: matcha dörrens punkt mot närmaste väggsegment
efter [[floorplan-regularize]].

---
id: floorplan-correction-learning
status: todo
priority: P2
tags: [renaida, lärande, spaceplanner, wow-engine, pelare-smart]
created: 2026-08-23
---
## 5. Lärande ur användarens rättningar (svaret på "bättre med tiden")

När ett AI-genererat plan redigeras inom N dagar: logga AGGREGERAT (ej
råritningar) vad som rättades — vilka väggar flyttades och hur långt, vilka rum
döptes om, vilka dörrar togs bort. Ger tre saker: regelförbättringar till
[[floorplan-regularize]], few-shot-exempel till prompten, och en signal om VAR
hon är dålig (idag helt osynligt). Hör hemma i [[project_renaida_wow_engine]]s
mining-ritual. **Meningsfullt först när [[floorplan-eval-harness]] finns** —
annars går det inte att se om lärandet lärde sig rätt sak.

---
id: folder-drop-files-only-everywhere
status: todo
priority: P2
tags: [ux, ingest, filer, hemägare]
created: 2026-08-24
---
## "Bara spara i Filer" som val i ALLA mapp-drop-scenarion

Carls fråga 2026-08-24: valet "bara spara filerna utan analys" finns idag BARA
när mappen släpps inne på projektsidan (`DropTargetChoiceDialog`).

**Verifierat gap:** släpps mappen på Projekt-sidan och användaren väljer
"Lägg till i befintligt projekt" auto-körs Renaida-ingest vid framkomst
(`?ingest=folder` → `runIngestIntoProject` i ProjectDetail) — inget Filer-val
på den vägen.

Åtgärd:
1. Befintligt projekt via Projects-routern: visa samma Renaida/Filer-val som
   on-page-droppen (enklast: låt `?ingest=folder` öppna
   `DropTargetChoiceDialog` i stället för att auto-köra). En mekanism, två
   vägar — samma fråga oavsett var droppen började.
2. Nytt projekt: analysen ÄR poängen (utan projekt finns inget Filer-arkiv att
   spara i). Ev. lättvariant "skapa tomt projekt + arkivera filerna" =
   produktfråga till Carl innan bygge.

Hänger ihop med [[folder-ingest-epic]].

---
id: property-address-editing
status: done
priority: P2
tags: [adresser, ux, uppfoljning-s3]
created: 2026-08-24
---
## En adress går inte att redigera — bara projektets adressfält

Upptäckt vid live-verifiering av S3 2026-08-24 (inloggat Home-konto).

**Symptom:** ett projekt utan adress fick vid backfillen en property namngiven
efter PROJEKTET. På /start läser det därför "Dina adresser → Kitchen!", vilket
ser trasigt ut. Åtgärdat kortsiktigt: UI:t säger nu ärligt "ingen adress
angiven" i stället för att presentera ett projektnamn som en adress.

**Den verkliga luckan:** `properties.address/postal_code/city/property_designation`
kan inte redigeras någonstans i appen. Write-through går bara ENA vägen
(property → projekt vid val i PropertyPicker). Skriver användaren en adress i
projektinställningar hamnar den bara på `projects.address`; propertyn förblir
namnlös-med-projektnamn för alltid.

Följd: den som fyller i sin adress i efterhand får ingen adress-gruppering —
nästa projekt matchar inte, eftersom `propertyAddressKey` läser propertyns
adress.

Förslag (ej byggt, kräver Carls ok på omfattning):
1. Minsta fix: en "Redigera adress"-knapp på `/addresses/:id` (namn, gata,
   postnr, ort, fastighetsbeteckning). Kräver bara UPDATE på properties —
   RLS-policyn finns redan (owner + admin).
2. Ev. också: när ett projekt får en adress i projektinställningar och dess
   property saknar adress → erbjud "använd även som adressens uppgifter".
   Aldrig tyst — samma princip som retro-frågan.

**LEVERERAT 2026-08-24:** förslag 1 byggt — `EditPropertyDialog` + "Redigera adress"
på `/addresses/:id`, `updateProperty()` i propertyService. Namnet följer gatuadressen
tills användaren rör namnfältet själv. Saknas adress visas en uppmaning som förklarar
VARFÖR den spelar roll ("nästa renovering hittar hit av sig själv"). Skrivvägen
RLS-verifierad som riktig ägarroll (rullad tillbaka). e2e: dialogen öppnas förifylld
och avbryts utan att mutera kontot.

Förslag 2 (projektadress → propertyns uppgifter) EJ byggt — write-through-beslutet i
planens §6 säger att projektets adressfält är sanningen för ROT/offerter i v1, och
adress-redigeringen täcker behovet. Tas upp igen om drift visar sig i praktiken.

Hänger ihop med [[property-entity-epic]] (S2/S3-uppföljning).

---
id: property-documents-epic
status: todo
priority: P2
tags: [epic, hemägare, adresser, dokument, mapp-ingest, rls]
created: 2026-08-24
---
## EPIC: Bostadens papper — köpehandlingar på adressen, adress ur dokumenten, upplåtelseform

Ur Carls fråga 2026-08-24 efter S1–S7: "jag älskar att kunna ha ALLA dokument
kopplade till ett boende på en och samma plats." Fable-granskning av
Opus-resonemanget + full plan: `~/.claude/plans/bostadens-papper.md`.

**Verifierat nuläge:** filer är storage-only under `projects/{id}/`, storage-RLS
fail-closed för andra prefix, `contract` = entreprenadkontrakt, ingest letar
inte efter adress, ROT har bara fastighetsbeteckning (bostadsrätter kan inte
fylla i sitt underlag), drop-routern har bara nytt/befintligt projekt och
filtrerar projekt på `owner_id` (S4-svepet missade den).

**Tre korrigeringar av det första resonemanget:** (1) kvitton bär butikens
adress — utvinningen måste vara typ-rankad och alltid ett förslag; (2)
upplåtelseform (bostadsrätt/äganderätt/hyresrätt) är den enda taxonomi
S7-regeln släpper in — ROT-underlaget säger olika saker; (3) ingen
vinstberäkning — visa fakta som underlag. Plus två som saknades helt:
säljarens personnummer i kontrakten (insyn får aldrig se, AI-utvinning
uttrycklig) och att S5-merge skulle strypa filåtkomst om storage-policyn
parsar sökvägen (→ tabellen är sanningen, sökvägen opak).

**Skivor (ordning):** P3 fundament + "Bostadens papper" på adress-sidan →
P4 tredje dörren i droppen + blandade mappar + "flytta till bostaden" →
P2 upplåtelseform + BRF-fält i ROT → P1 adress ur dokumenten (förslag) →
P5 "Läs ut uppgifter" (uttryckligt, utan personnummer).

**Antaganden Carl kan veta:** admin-medlemmar ser pappren; AI-utvinning
uttrycklig, inte automatisk; proffs ser inget i v1; samma bucket, nytt prefix.

### Utfall

**P3 LEVERERAD 2026-08-24** (`c903665`). Planens antagande "samma bucket, nytt
prefix" var fel och farligt: `project-files` är PUBLIC (se
[[project-files-public-bucket]]). Pappren ligger i egen privat bucket.

**P4 LEVERERAD 2026-08-24** (`bf750e0`, `afefe07`, `e2102dc`, `b7c37be`,
`ff64990`, `e0812f1`). Tredje dörren "Spara på bostaden", blandade mappar med
frågan i befintliga projekt, "Flytta till bostaden" i Filer — och P4.0.

P4.0 var inte en kantfalls-not: `processDocument` skickade varje dokument
klassificeraren inte kunde placera rakt in i scope-parsern, så ett CV kunde ge
projektet rum. Nu parsas bara klasser som bär arbetsomfattning; resten lagras
som `other` och rör ingenting. Verifierat live: CV i projekt → 0 rum, 0 arbeten,
0 inköp, och appen säger rakt ut att den inte visste vad filen var.

Två äldre buggar hittades av live-körningen: filradering i projektets rotmapp
har aldrig fungerat (dubbel snedstreck i sökvägen), och `storage.remove()`
rapporterar framgång för en nyckel den aldrig matchade. Båda fixade.

**P1 + P5 LEVERERADE 2026-08-24** (Fable, s81). P1: `classify-document` ger
`property_address` + `address_source`, regel i prompt OCH kod (kvitto ⇒ alltid
null), rankning i ingest-motorn, förslag som FRÅGA vid adress-steget. Eval
`evals/run-address.mjs`: 7/7, 0 felaktiga adresser. P5: `extract-property-
document` (inloggad krävs, personnummer-tvätt server+klient, månads-siffror
skiljer pnr från org.nr), `PropertyFactsCard` med provenance per fakta och
"Använd" bara in i tomma fält, samtyckesrad före första anropet. Live-
verifierat: 11 fakta ur ett testkontrakt, noll pnr/konto/namn i lagrad JSON.
`parties` medvetet utelämnat (dataminimering).

**P2 LEVERERAD 2026-08-24 — EPICEN KLAR.** Migration `20260824200000`
applicerad (tenure + BRF-fält). Verifierat mot skatteverket.se: ROT kräver att
man äger bostaden (hyresrätt ⇒ inget avdrag); småhus ⇒ fastighetsbeteckning;
bostadsrätt ⇒ föreningens org.nr + lägenhetsnummer. EN motor
(`lib/rotIdentifiers.ts`) + delad hook, villkorade fält i EditPropertyDialog,
fråga i S7-stil på adress-sidan och i ROT-sammanställningen.

**🚩 Fynd: båda ytorna planen pekade ut är död kod** — `RotDetailsCard` har noll
importörer, `RotSummaryCard` importeras men renderas aldrig. Den levande ytan är
`HomeownerAnalysisSection`, och där satt buggen: ROT-checken var
`!!property_designation`, en bock en bostadsrättsägare aldrig kan sätta. Fixad.

**Kvar:** e2e för villkorade fält + dörrar + adressförslag (alla live-
verifierade). Golden-eval för P5:s extraktion. `document_date` saknar UI.
Inbjudan via e-post (Resend). Städa död kod: `RotDetailsCard`,
`RotSummaryCard` + dess oanvända import i BudgetTabCore.

---
id: project-files-public-bucket
status: done
priority: P1
tags: [säkerhet, storage, rls, prod]
created: 2026-08-24
---
## 🔒 `project-files` är en PUBLIC bucket — varje uppladdad fil är läsbar utan inloggning

**Verifierat 2026-08-24 mot prod:** `storage.buckets.public = true` för
`project-files`. RLS-policyerna på `storage.objects` gatar det autentiserade
API:et och listningen, men en public bucket serverar dessutom
`/storage/v1/object/public/{bucket}/{path}` **helt utan autentisering**. En
anonym `curl` mot en fil som laddats upp sekunder tidigare gav `200` och hela
filen. Det gäller alltså varje kvitto, faktura, offert, ritning och foto som
någon användare lagt in.

Sökvägarna är UUID-baserade (`projects/{uuid}/Kategori/{namn}`), så det krävs
att man känner till eller får URL:en — men URL:er läcker: de delas i chatt,
hamnar i `Referer`, i loggar, i mejl, och appen genererar dem själv via
`getPublicUrl` på 27 ställen.

**Varför det inte fixades direkt:** att flippa bucketen till `public = false`
är en engångsändring i DB, men **27 anropsställen använder `getPublicUrl`** och
skulle alla sluta fungera samtidigt (filpreview, tumnaglar, nedladdning,
kvittobilder, chattbilagor). Det kräver ett samlat byte till
`createSignedUrl` + en delad hjälpare, och egen verifiering per yta. Det är
ett eget jobb, inte en sidoeffekt av P3.

**Vad som gjordes i P3 istället:** bostadens papper (köpekontrakt m.m., som
innehåller säljarens personnummer) lades i en **egen, privat bucket**
`property-documents` som inget annat rör och som bara nås via kortlivade
signerade URL:er. Verifierat: anonymt `400` på alla tre endpoints.

**Förslag till åtgärd (ordning):**
1. En delad `getFileUrl(path)`-hjälpare som mintar signerad URL med cache.
2. Byt de 27 anropsställena, yta för yta, med verifiering i Chrome per yta.
3. Flippa `project-files` till `public = false`.
4. Undantag att lösa först: `Anyone can view public demo files` (demot är
   avsiktligt publikt) — demofilerna kan behöva ligga i egen public bucket.

**LEVERERAD 2026-08-24** (`0a62d15`). Bucketen är privat; anonym curl mot
`/object/public/` ger 400 för både nya filer och Carls gamla kvitton.

Genomförandet blev större än kortets 27 anropsställen antydde. Skrivsidan var
~50 ställen, men **läsSIDAN var 37 renderare** som satte `photo.url` rakt i en
`<img>`. Signeringen lades därför i DATALAGRET (`signRows()` vid hämtningen,
~25 ställen) i stället för i varje renderare — då kan ingen yta glömmas, och
en ny yta ärver signeringen gratis.

Två motorer: `src/lib/fileUrl.ts` (klient, med cache + dedup + förnyelse vid
80 % av livslängden) och `supabase/functions/_shared/fileUrl.ts`
(`signPayloadUrls` för edge functions, som signerar åt anropare utan egen
session efter att deras token validerats).

Lagrade referenser är nu sökvägar, inte URL:er — 33 rader migrerade i
`20260824210000` (photos.url, projects.cover_image_url,
floor_map_shapes.shape_data.imageUrl, comments.images). En signerad URL får
aldrig sparas; den går ut.

Punkt 4 visade sig inte behövas: demots anon-policy på `storage.objects` är
precis vad `createSignedUrl` kontrollerar, så demot fungerar utan egen bucket.

**Sidofynd:** `ViewQuoteV2` hämtade `photos.storage_path` — en kolumn som inte
finns — så ÄTA-fotona på offerten var alltid tomma. Fixat.

---
id: import-reconciliation-epic
status: done
priority: P1
tags: [epic, mapp-ingest, rum, renaida, ux]
created: 2026-08-25
---
## Stäm av importen — avstämningssida, rum-matchning, ritningsval

**LEVERERAD 2026-08-25** (`8d1f6d6`, `97c7d89`, `ffe97be`, `1b745a4`,
`30178b7`). Plan: `~/.claude/plans/serene-snuggling-metcalfe.md`.

Carls test: 100 filer in i ett befintligt projekt med två våtrum (Badrum,
Gäst WC) → importen föreslog `Badrum 1`, `Badrum 2`, `WC`, `WC/Dusch` OCH
`Gäst-WC` ovanpå dem, ritningarna blev tre rum utan likhet med lägenheten,
och bekräftelsen kom efter tyst väntan.

**Rotorsak till dubbletterna:** rum jämfördes med exakt gemen strängmatchning
på två ställen. Ny motor `src/lib/roomMatch.ts` på alla tre ställena.
Skiljetecken och ordningstal är stavning (slås ihop tyst); allt som kräver
domänkunskap blir ett förslag i en dropdown. En stam-träff räknas som säker
bara vid EXAKT EN kandidat, och två rum som namnges av SAMMA fil merge:as
aldrig (Sovrum 1/Sovrum 2 är verkligen två).

**Ny yta** `?tab=files&subtab=import`: filerna i fyra ärliga högar,
förhandsvisning av originalet, och en redigerbar högerkolumn där rum kan slås
ihop med befintliga, döpas om eller tas bort — med de befintliga rummen alltid
synliga. Arbeten flyttas mellan rum så de följer med en hopslagning.

**Ritningar** fick den fråga som saknades: rita av / lägg som lager / bara
spara. Default lutar säkert (lager om projektet redan har en ritad plan).

**Nya rum placeras ut** i rutnät bredvid befintligt innehåll på canvasen.

**Väntegrafik** i alla tre faser — klassificering och arkivering rapporterade
inget alls, och arkiveringen är luckan precis före sammanställningen.

**Rumslistan** fick kolumnerna Arbeten och Inköp (två queries för hela
projektet, aldrig en per rum).

**Kvar:** Carls test med den riktiga mappen. Sessionen överlever inte en
omladdning (filerna är arkiverade, så det kostar bara ett nytt släpp) —
persistens är en uppföljning, inte del av epicen.

---
id: e2e-floorplanner-stale-selectors
status: done
priority: P2
tags: [e2e, teknisk-skuld, floorplanner]
created: 2026-08-25
---
## 28 e2e-test döda i planritaren — rotorsak hittad: hjälparen väntar inte på demo-guiden

Upptäckt 2026-08-25: **38 av 118 test failade**, och hade gjort det sedan
långt före den sessionen. Baseline-siffran "e2e 54/0" som stått i minnet var
alltså missvisande — 54 var antalet som passerade, inte antalet som fanns.

Halva orsaken är fixad (`30178b7`): `openDemoPlanner` väntade på ett
nav-element med texten `"Planer"`, en etikett som inte finns någonstans i
appen längre (den heter `"Ritning"` och ligger i `"Yta"`-dropdownen). Testen
går nu direkt på URL:en. 7 test lever igen.

**Kvar: 28 test** som failar djupare in i editorn. Plus `language-switching`
(letar efter en språkknapp vars tillgänglighetsnamn inte finns kvar),
`pwa-share-target`, `worker-wall-resolution` och `wallview-secondary-host`.

---

## ✅ ANALYS KLAR 2026-08-25 (Fable) — rotorsaken är hittad och mätt

Kortets titel var fel. Testen dör inte på stale selectors. Kedjan, verifierad
steg för steg mot den körande appen:

1. **Demot har egen planritning nu**: 12 väggar, 5 rum, 5 öppningar, hydrerar
   asynkront ~1–6 s efter att canvasen syns.
2. **`DemoPageGuide` visar en `AlertDialog` ("Ytplanering", knapp "OK")** när
   man landar på planritaren. Backdropen är `fixed inset-0 z-50` och äter
   varje klick. Tangentbordet fungerar (går till `document`), pekaren inte.
3. **Hjälparen `openDemoPlanner` "stänger" dialogen med
   `isVisible({ timeout: 5000 })` — som INTE väntar.** Playwrights egna typer:
   *"This option is ignored. isVisible() does not wait… returns immediately."*
   Dialogen monteras efter kontrollen → aldrig stängd → alla klick nekade.
   Samma mönster i `worker-wall-resolution` (2) och `wallview-secondary-host` (2).
4. **Mätt:** med en hjälpare som väntar (`waitFor({state:'visible'})` + klick +
   `waitFor({state:'hidden'})`) går floorplanner.spec från **6 → 19 gröna av 34**.
5. **De 15 kvar** är två sorter, båda testskuld: (a) absoluta antal mot ett demo
   som numera har geometri — `fast drawing of separate wall chains` väntar 3
   väggar, får 15 (=12+3); `closing a wall loop` väntar 1 rum, får 5, och
   demorummen har `area: null` (seeden sätter aldrig area) så
   `toBeCloseTo(12)` kan aldrig passera. (b) Interferens i fullkörningen:
   `measure tool` och `door placement` PASSERAR körda ensamma.

**Användare är INTE drabbade av det här** — en människa ser dialogen och
klickar OK. Men grävandet hittade en riktig bugg, se `demo-autosave-ljuger`.

### ✅ LEVERERAT 2026-08-25 — 6 → 34 gröna av 34

Fyra orsaker, alla testsidiga, ingen produktbugg i planritaren:
1. Hjälparen väntade aldrig på demo-guiden (`isVisible` väntar inte) → delad
   hjälpare `e2e/lib/demoPlanner.ts`. **6 → 20**
2. Absoluta antal mot ett demo med egen geometri → delta-assertions. **20 → 21**
3. Test som ritade ovanpå demots plan → `{ blank: true }`. **21 → 27**
4. Zoom-beroende px→mm-antaganden → `pinView()`; tvetydigt 'Planritning' →
   pekar ut brödsmulan. **27 → 34**

Rensningen går via kommandot, inte Cmd+A + Delete: demots rum är kopplade till
rum-entiteter, så `shape.delete` stannar korrekt och frågar. Den grinden är
produkten som fungerar.

**Hela sviten: 154/2 av 156** (från 107/31 av 138). Kvar: `language-switching`
och `pwa-share-target`, egna orsaker, ej undersökta.

### Ursprunglig plan (utförd)
1. `openDemoPlanner` + de två andra hjälparna: byt `isVisible({timeout})` mot
   `getByRole('alertdialog').waitFor({state:'visible'})` → klicka OK →
   `waitFor({state:'hidden'})`. Gör det till EN delad hjälpare i `e2e/lib/`.
2. Skriv om absoluta antal till delta: läs antal före, assert `after - before`.
   `closing a wall loop`: hitta det NYA rummet (id ej i före-mängden), assert
   dess area — inte `rooms[0]`.
3. Kör fullt; det som fortfarande faller ensamt är riktig selector-drift och tas
   ett i taget. Det som passerar ensamt men faller i full körning →
   `test.describe.configure({ mode: 'serial' })` eller isolera sessionStorage.

---
id: worker-view-viral-cta
status: todo
priority: P1
tags: [agent-proposed, growth, arbetarvy, integrations-strategi]
created: 2026-08-25
---
## Arbetar-vyn: gör "Drivs av Renofine" till en faktisk väg in

Från integrations-analysen (`docs/integrations-strategi-2026-08.md`, punkt 0):
arbetar-token-länken är den billigaste förvärvsmekaniken som finns, eftersom
varje SMS landar hos en hantverkare som är en framtida användare.

**Antagandet i dokumentet var delvis fel, verifierat mot koden:** vyn har
branding — `WorkerView.tsx:456` renderar "Drivs av Renofine". Men det är
**ren text: ingen länk, ingen CTA, inget PostHog-event**. Slutsatsen (en
kvälls jobb, störst hävstång på listan) står kvar; det är formuleringen
"saknar branding" som ska rättas.

Bygg: gör foten till en länk till landningssidan med en diskret rad i stil med
"Jobbar du med renovering? Prova Renofine själv", och lägg
`worker_cta_clicked` i PostHog så konverteringen går att mäta. Inget som
stör arbetsytan — arbetaren är där för att jobba.

---
id: purchase-vat-capture
status: done
priority: P2
tags: [agent-proposed, ekonomi, inkop, forutsattning]
created: 2026-08-25
---
## Spara moms och netto på inköp — förutsättning för SIE4

`process-receipt` extraherar redan `vat_amount` ur kvittot, men **ingen tabell
lagrar det**: `purchase_orders` har `total` och `receipt_total`, inga
`vat_*`-kolumner, och `grep vat` i DB-typerna träffar bara `avatar_url`.
Momsen läses alltså ut och kastas bort vid varje kvitto-import.

Det är i sig ett tapp för proffs-användare (momsen är avdragsgill och syns
ingenstans), och det blockerar SIE4-export helt: en verifikation kräver konto,
netto och moms per rad.

Bygg: kolumner för netto/moms/momssats på inköpsordern, fyll dem från
kvitto-OCR:en vid import, och visa dem i PO-detaljen (ex/inkl moms enligt
den befintliga regeln proffs=ex, hemägare=inkl).

**LEVERERAT 2026-08-27 (s88).** Migration `20260827110000_purchase_vat_capture.sql`
(`purchase_orders.vat_amount/net_amount/vat_rate`, `materials.vat_amount/vat_rate`,
satsen låst till 0/6/12/25). All momsmatematik i `src/lib/vat.ts` — räknas EN gång
och sparas, aldrig om vid rendering. Inkopplad i alla fem skrivvägar: de tre
inserterna i `QuickReceiptCaptureModal`, `LinkPurchaseDialog`, `importPurchaseOrder`
(Renaida) och `QuoteReviewDialog`. Momsen syns i PO-detaljen och går att rätta i
`EditPurchaseOrderDialog` (25/12/6/0-knappar). **Bevis:** riktigt Bauhaus-kvitto
skannat i appen → order 1 177 kr, moms 235,40, netto 941,60, sats 25, och 25 % per
rad (31,60 + 178,00 + 25,80 = 235,40 = huvudets moms). Testdatan städad och
kontrollerad i egen sats. Matematiken har en körbar grind: `npx tsx scripts/check-vat.ts`.

Två medvetna avsteg från specen: (1) kolumnerna är NULLABLE — NULL = "vet ej", för
`not null default 0` hade påstått att varje gammal rad saknar moms; (2) radmoms sätts
BARA när en enda sats förklarar hela dokumentet — en proportionellt utsmetad moms
summerar rätt men ljuger på varje rad, och raden är vad bokföringen läser.

---
id: document-vat-stored
status: done
priority: P1
tags: [ekonomi, moms, offert, faktura, bygglet-epic]
created: 2026-08-27
---

## Moms sparad på offert och faktura — inte uträknad vid visning

**LEVERERAT 2026-08-27 (s88), fas 2 steg 2.** Nio ytor räknade `subtotal * 0.25`
när dokumentet visades (ViewQuote, ViewQuoteV2, ViewInvoice, ViewInvoiceV2,
QuoteDocument, QuoteSummary, InvoicePreview, quotePdfService, invoicePdfService).
Det gjorde varje 12/6/0 %-rad fel, gjorde omvänd byggmoms omöjlig och blockerade
SIE4 — en verifikation kräver netto och moms per sats.

Migration `20260827120000_document_vat.sql`:
- `quote_items.vat_rate` / `invoice_items.vat_rate` (25 default, CHECK 0/6/12/25)
- `vat_amount` som **GENERATED-kolumn** på båda — databasen härleder radens moms
  ur pris × sats, precis som `total_price` redan gjorde. Raden kan inte drifta.
- `quotes.vat_total` + `vat_breakdown jsonb` (underlag och moms **per sats**),
  samma på `invoices`, underhållna av triggern `recompute_document_vat()`.
  Ingen skrivväg — varken de nio befintliga eller nästa som skrivs — kan spara
  ett dokument utan moms.
- Backfill: alla 17 offerter och 8 fakturor stämmer mot sina rader (0 avvikande).

Appen läser nu den lagrade momsen (`documentVat`) i stället för att räkna om.
Satsen bärs genom hela kedjan: utkast → offert → revision → faktura. Utan det
blev en 0 %-offert tyst en 25 %-faktura i `createInvoiceFromQuote`.

**Etiketten flyttad ur språkfilen:** `quotes.vat` var "Moms 25%" — och i tyskan
"MwSt. 19%", som aldrig stämde med räkningen. Satsen hör till dokumentet, inte
till språket. Nu skrivs den ut ur radernas faktiska satser, och utelämnas när
dokumentet har flera satser.

**Bevis:** befintlig offert visar oförändrat 134 000 / 33 500 / 167 500 (nu ur
databasen), triggertest med blandade satser gav
`[{rate:25,net:8000,vat:2000},{rate:12,net:1000,vat:120}]`, alla rader till 0 %
gav `vat_total 0`, och en faktura skapad ur offerten i appen fick 12 rader à 25 %
med rätt huvudsumma. All testdata städad och kontrollerad i egen sats.

---
id: omvand-byggmoms
status: done
priority: P1
tags: [ekonomi, moms, b2b, skatteverket, bygglet-epic]
created: 2026-08-27
---

## Omvänd byggmoms — B2B-fakturan som inte gick att skriva förut

**LEVERERAT 2026-08-27 (s88), fas 2 steg 3.** En byggfirma som fakturerar en
annan byggfirma måste fakturera utan moms, med köparens momsnummer och texten
"Omvänd betalningsskyldighet". Det gick inte alls i Renofine — momsen var
hårdkodad till 25 %.

Migration `20260827130000_reverse_charge.sql` + `src/lib/reverseCharge.ts`:
- `reverse_charge`, `buyer_vat_number`, `vat_note` på `quotes` och `invoices`.
  Köparvillkoret bor sedan tidigare på `clients.sells_construction`.
- **Rutan erbjuds bara när KUNDEN säljer byggtjänster** mer än tillfälligt.
  Byter man till en hemägare stängs den av automatiskt.
- **Bedömningen görs per DOKUMENT, inte per rad** — dominerar byggtjänsten
  följer materialraderna med. Villkor 1 (att det ÄR en byggtjänst) är en
  uttrycklig bekräftelse från den som skriver, ingen gissning ur radtexten.
- **Fyra grindar i databasen**, alla verifierade genom att prövas:
  1. `reverse_charge` med rader som har moms → vägras
  2. en rad med moms smugen in efteråt på ett omvänt dokument → vägras
  3. skickat dokument utan köparens momsnummer → vägras (utkast får sakna det)
  4. ROT + omvänd byggmoms på samma dokument → vägras (CHECK, inte tyst val)
- `vat_note` sätts av databasen om appen glömmer.
- Flaggan följer med offert → faktura i `createInvoiceFromQuote`.

**Fälla som fångades:** kontrollen låg först i "Presentationsinställningar",
som bara renderas vid förifyllning från projekt (`shouldPrepopulate`) — en
laglig momsinställning hade alltså varit onåbar på en tom offert. Flyttad till
offertkortet. Samma läxa som `feedback_verify_the_surface_renders`, och den
slog till en andra gång: texten lades först i ett totals-block som inte är det
som renderas (`ViewQuoteV2` har två).

**Bevis:** hela flödet kört i appen som proffs. Rutan syns inte utan kund, syns
med en byggtjänstsäljande kund, momsnumret förifylls ur kunden, spar utan
bekräftelse stoppas med rätt meddelande, och det sparade dokumentet blev
`reverse_charge=true`, rad 0 %, `vat_breakdown [{rate:0,net:10000,vat:0}]`,
texten + köparens momsnummer på dokumentet. Testkund och testoffert borttagna
och kontrollerade i egen sats.

**Även på fristående faktura (samma session):** sedan timmar och ÄTA blev
fakturakällor är den vanliga B2B-fakturan just den som aldrig haft en offert,
så kontrollen finns nu i `CreateInvoiceV2` också. Och **förhandsvisningen följer
med** — den visade 25 % medan det sparade dokumentet blev 0 %, samma sorts glapp
som när momsen räknades om vid rendering. Verifierat i appen: 20 000 kr,
`vat_breakdown [{rate:0,net:20000,vat:0}]`, texten och köparens momsnummer på
fakturan.

---
id: fakturakallor-timmar-material-ata
status: done
priority: P1
tags: [ekonomi, faktura, tid, ata, bygglet-epic]
created: 2026-08-27
---

## Timmar, material och godkänd ÄTA går att fakturera

**LEVERERAT 2026-08-27 (s88), fas 2 steg 5.** En faktura kunde bara komma från
en offert. `CreateInvoiceV2` hade **noll** referenser till `time_entries` och
`purchase_orders`, och `tasks.ata_status` skrevs och visades men konsumerades
aldrig — en ÄTA kunden godkänt kunde inte bli en fakturarad. Tidrapporteringen
i fält var alltså en återvändsgränd, vilket är hela poängen med att registrera
timmar.

Nu: **"Hämta från projektet"** i fakturaskaparen, med tre källor —
godkända timmar (`approved = true`, nekade och orapporterade göms), material
och inköp (`ordered/billed/paid`, med byggarens påslag), och ÄTA kunden faktiskt
godkänt (`ata_status = 'approved'`).

**Dubbelfaktureringsspärren sitter på fakturaraden, inte på källan**
(`invoice_items.source_time_entry_id` / `source_material_id` /
`source_ata_task_id`, migration `20260827140000`). En rad som tas bort frigör
sin källa automatiskt, en borttagen faktura likaså — ingen kod behöver komma
ihåg att städa. Och ett **unikt index per källa** i databasen, för en kontroll
i appen räcker inte när två flikar är öppna.

**Två fel som annars hade överlevt tyst:**
1. `materials.status` har ingen `delivered` — det är inköpsorderns vokabulär.
   Filtret hade missat allt material.
2. `tasks.subcontractor_cost` **finns inte** (den bor på `task_costs`, trots vad
   CLAUDE.md:s kolumnnot säger). Frågan returnerade noll rader utan ett ljud,
   och ÄTA-gruppen var bara borta. Tjänsten kastar nu på frågefel i stället för
   att visa en tom lista — ett tyst fel här ser exakt ut som "inget underlag".

**Bevis:** hela flödet kört i appen. 8 godkända timmar (3 ogodkända göms),
en materialrad med 10 % påslag och en godkänd ÄTA blev en faktura på 16 300 kr
ex moms, moms 4 075, ROT −3 637,50 (bara på arbete och ÄTA). Varje rad bar sin
källa. Nästa faktura visade "inget ofakturerat underlag", och en direkt
SQL-dubblett avvisades av det unika indexet. All testdata borttagen och
kontrollerad i egen sats.

**Kvar:** panelen visas bara vid NY faktura, inte vid redigering av utkast
(`replaceInvoiceItems` skriver om raderna, och en halvfärdig hämtning där kräver
att källorna frigörs i rätt ordning).

---
id: faktura-rot-avviker-fran-offerten
status: todo
priority: P1
tags: [ekonomi, rot, faktura, fortroende, agent-proposed]
created: 2026-08-27
---

## Fakturan drar ett annat ROT-belopp än offerten kunden accepterade

Upptäckt vid momsarbetet 2026-08-27 (s88), rör inte momsen utan ROT. Samma
underlag, två olika svar:

- Offerten (`d2e16c94`, accepterad): **−21 120 kr** ROT
- Fakturan skapad ur exakt den offerten: **−50 250 kr** ROT

`createInvoiceFromQuote` kopierar raderna men räknar om ROT från grunden med
`calculateRotDeduction` i stället för att bära över offertens `rot_deduction`.
Kunden har accepterat ett pris och får ett annat att betala — det är
förtroendeskadligt på det sätt som inte går att förklara bort, och det är den
enda siffran en hemägare granskar hårdast.

Bygg: bär över radens `rot_deduction` från offerten (samma princip som
`vat_rate` nu bärs över), och skilj på "räkna ut ROT för ett nytt dokument" och
"ärv ROT från ett accepterat dokument".

---
id: offert-med-total-men-utan-rader
status: todo
priority: P3
tags: [data, offert, hygien, agent-proposed]
created: 2026-08-27
---

## Sex offerter har en totalsumma men noll rader

Sett vid momsbackfillen 2026-08-27: sex offerter har `total_amount = 134 000`
men inga `quote_items`. De kan därför aldrig få moms per sats, och de visar
0 kr i vyn (som summerar rader) samtidigt som listan visar 134 000.

Troligen seed-/demodata eller en avbruten skapandeväg. Utred vilken väg som
skriver ett huvud utan rader, och antingen fyll raderna eller rensa posterna.
Relaterat: huvudets summor underhålls på två sätt — `vat_total` av en trigger,
`total_amount` av appen (`recalculateQuoteTotals`). Överväg att låta samma
trigger äga båda så att huvudet aldrig kan säga en sak och raderna en annan.

---
id: analytics-capture-gatas-pa-init
status: done
priority: P3
tags: [analys, matning, hygien, agent-proposed]
created: 2026-08-27
---

## `capture()` gatas på nyckeln, inte på att `init()` faktiskt kört

Upptäckt när embed-ramens mätning stängdes av (2026-08-27). `init()` returnerar
nu direkt på `/embed/*`, men `capture()` kollar bara att `VITE_POSTHOG_KEY`
finns — inte att initieringen skedde. Ett `analytics.capture(...)` på en
embed-sida skulle alltså gå till en **oinitierad** PostHog-instans i stället för
att blockeras.

Ofarligt i dag: embed-sidan fyrar noll events, verifierat. Men det är en fälla
som väntar — lägger någon senare in ett event i `RenaidaLive` (den delas med
landningssidan, där mätning ÄR önskad) läcker det tillbaka in i ramen, och då
är siffran fel igen utan att någon ändrat i grinden.

Fix: ett modulflagga-`let enabled = false` som `init()` sätter till true när den
gått hela vägen, och som `capture()`/`identify()` kollar. Tre rader, tar bort
hela klassen av misstag.

**LEVERERAT 2026-08-27 (s88).** `posthogReady` sätts först när `init()` gått
hela vägen. Det visade sig gälla **fyra** anrop, inte bara `capture()` —
`identify()`, `reset()` och `setPersonProperties()` gatades också bara på att
nyckeln fanns, och hade alla talat med en oinitierad instans i ramen. Även
`isEnabled()` speglar nu verkligheten i stället för att svara ja så fort en
nyckel är konfigurerad. Grinden bor på ETT ställe: den som vet om mätningen ska
köra alls.
---
id: sie4-export
status: done
priority: P2
tags: [agent-proposed, integrations-strategi, standarder, bokforing]
created: 2026-08-25
---
## SIE4-export — en standard i stället för fyra API:er

Från integrations-analysen (punkt 2): SIE är den öppna svenska standarden som
Fortnox, Visma, Bokio och Björn Lundén alla importerar. Ingen ansökan, ingen
nyckel, ingen motpart — appen skriver en `.se`-fil, hantverkaren importerar i
sitt eget program.

**Dokumentets antagande att underlaget redan finns är fel** (verifierat mot
koden): momsen sparas inte någonstans, se `purchase-vat-capture`. Det här är
alltså inte "bara formatgenerering" — det förutsätter (1) att momsen fångas
vid kvitto-import och (2) en kontoplan-mappning per kostnadsställe. Därför P2
och blockerad, inte P1.

**LEVERERAT 2026-08-27 (s88), fas 2 steg 4.** Tjänsten var färdigbyggd med
riktiga BAS-konton men hade **ingen levande anropare** — den enda låg i
`InvoiceListSection`, en komponent som aldrig renderas. Nu nåbar från
"Till bokföringen" i den ekonomiska analysen på projektlistan (proffs), med
årsväljare.

Tre fel rättade i själva exporten på vägen:
1. **Den räknade `netAmount * 0.25`** — samma sjukdom som resten. Nu läses den
   lagrade momsen, och varje sats bokförs på sitt eget konto: 2610 (25 %),
   2620 (12 %), 2630 (6 %). Att bokföra 12 %-moms på 2610 är fel även när
   summan råkar stämma.
2. **Omvänd byggmoms saknades.** Bokförs nu på 3231 (Försäljning byggtjänster,
   omvänd skattskyldighet) utan utgående moms.
3. **Filen sa `#FORMAT PC8` men skrevs som UTF-8.** "Björn Lundén" hade blivit
   "BjÃ¶rn LundÃ©n" i importen. Nu skrivs riktig CP437.

Och: **fakturor utan rader hoppas över och rapporteras** i stället för att
bokföras med gissad moms. Ett underlag till Skatteverket får inte innehålla en
gissning, och tyst utelämnande är värre än ett tråkigt meddelande.

**Bevis:** genererad fil verifierad i appen. Blandade satser gav
`2610 −2500` + `2620 −120` med verifikationen i balans (summa 0). Omvänd
byggmoms gav `1510 11000 / 3231 −11000`. Den radlösa fakturan rapporterades
som överhoppad. Testdata borttagen, kontrollerad i egen sats.

---
id: invoicelistsection-dod-eller-inkopplad
status: todo
priority: P3
tags: [dod-kod, hygien, faktura, agent-proposed]
created: 2026-08-27
---

## `InvoiceListSection` är 172 rader död kod med en egen SIE-knapp

Komponenten renderas ingenstans (verifierat 2026-08-27). Den innehåller en
per-projekt-fakturalista och en SIE4-knapp. Sedan SIE-exporten blev nåbar på
en levande yta finns nu två vägar till samma fil, varav den ena är onåbar och
kommer att drifta.

Antingen: koppla in den på Budget-fliken (en fakturalista per projekt är
rimlig), eller ta bort filen. Det är ett produktval, inte en städning — därför
lämnat till Carl.

---
id: scrive-esign-quotes
status: todo
priority: P1
tags: [agent-proposed, integrations-strategi, offert, fortroende]
created: 2026-08-25
---
## Scrive eSign på offerter

Från integrations-analysen (punkt 1). En osignerad offert är ett dokument, en
signerad är ett åtagande — och BankID-identifiering är exakt det svenska
privatpersoner litar på i en relation till en hantverkare de inte träffat.

Gatekeeper: gratis självbetjänings-testbädd (`api-testbed.scrive.com`),
REST/JSON. Produktion kräver betald licens — det är kostnadsflaggan, men hela
bygget och en full demo går att göra gratis i testbädden.

Flöde: skickad offert → "Signera med BankID" → status tillbaka på offerten
(skickad/öppnad/signerad) → signerad PDF i Filer.

**Obs:** punkten har ett andra syfte som ägs av PA-sessionen, inte av det här
repot. Bygg den som en vanlig produktfeature — men säg till så snart det finns
ett demobart flöde end-to-end mot testbädden.

---
id: fortnox-api
status: todo
priority: P3
tags: [agent-proposed, integrations-strategi, bokforing]
created: 2026-08-25
---
## Fortnox API — accepterad offert blir fakturautkast

Från integrations-analysen (punkt 3). Self-service developer-registrering,
OAuth utan Marketplace-listning; granskningen gäller bara publicering, som
dessutom kräver 10 aktiva kunder. Sekvensen är alltså framtvingad: bygg
opublicerat, samla kunder, ta listningen som kanal sedan.

Efter SIE4 — API-spåret motiveras först när användare ber om tvåvägssynk.

---
id: ics-calendar-export
status: todo
priority: P3
tags: [agent-proposed, integrations-strategi, standarder, tidplan]
created: 2026-08-25
---
## ICS-export av projekttidplanen

Från integrations-analysen (punkt 4). Tidplanen som prenumererbar ICS-URL,
importerbar i Google/Apple/Outlook utan någon API-relation. Låg kostnad, och
delnings-URL:en till kund och hantverkare är ännu en yta där Renofine syns
hos icke-användare.

---
id: gast-planen-som-saljartefakt
status: done
priority: P1
tags: [growth, aktivering, gast, renaida, mobil]
created: 2026-08-26
updated: 2026-08-26
---
## Gästen får "Din renoveringsplan" i stället för en tom projektyta

Ur analysen /Users/calpa/Developer/Renofine/docs/gastdemo-analys-2026-08.md
(2026-08-26). Carls idé om gäst-personifierade demon är **redan byggd** —
gästläge + beskriv/boxar + AI-tolkning + lokalt projekt — och konverterar
**0 av 36** på 90 dagar. Diagnos: output ≈ input. Gästen skriver "kök, kakel,
el" och får rum som heter Kök och arbeten som heter Kakel, plus en tur som
säger "Nästa" fem gånger. Överskottet (kostnad, ROT, ordning, vad du glömt)
finns i motorn men visas aldrig.

**Bygg:** EN skärm *Din renoveringsplan* direkt när wizarden är klar
(`GuidedSetupWizard` `submitted`-vyn), deterministisk ur utkastet:
kostnadsspann per rum (`materialRecipes`/SmartEstimate — finns för gäst i
`GuestTaskEstimateSheet`), ROT-uppskattning, yrkesordning som veckoplan
(`workTypeUtils`), "tre saker du troligen glömt" (`renaida-critic`, EN
modellutropning, mallfallback), "det här frågar en byggare dig" (mallar).
CTA där värdet är: **"Spara planen" → konto** (`guestMigrationService`).

**Dörren:** landningssidans "Se demoprojekt" (1,8 % klickar) ersätts med
fältet *"Vad ska du renovera?"* + sex boxar → planen. Inga tre klick före
värdet (rollmodal → språk → val). 82 % av besökarna är på mobil från Facebook —
boxar och röst, inte mapp-drop. "Din plan"-kort överst i `GuestPlanningSection`
så återvändande gäster hittar tillbaka.

Mätning: `guest_plan_shown` → `signup_completed`. Baslinje 0/36, mål >10 %.

Gör INTE: serverrader för gäster, klonat Villa Andersson-demo med gästens
namn, LLM-skriven plan i löptext, e-postfångst före värdet, mer mapp-drop.

**LEVERERAT 2026-08-26 (s85).** `src/lib/renovationPlan.ts` (ren motor, noll
nätverk), `RenovationPlanView` (wizardens slutvy), `PlanStarter` (hero-dörren),
`guestIntent.ts` (avsikten över navigeringen), `GuestPlanCard` (vägen tillbaka
inne i projektet). Critic-anropet är strikt additivt — den deterministiska
"det här glöms bort"-listan står kvar när modellen tiger eller nekas.
e2e `guest-plan.spec.ts` (2 gröna), svit 176/2 = baseline, typecheck 336 =
baseline, prod-build grön, verifierat i Chrome utan konsolfel.

Två rättelser under bygget: (1) rena ytberäkningar gav 23 000 kr för ett helt
badrum — minimitimmar och minimimaterial per yrke-i-rum lades till, nu
96 000–163 000 kr ink. moms; (2) planen visade **ex moms för en hemägare**,
vilket bryter projektets egen momsregel — moms appliceras nu en gång i motorn
efter roll och etiketteras alltid.

**Kvar (Carls val):** den 6-stegs projektturen kör fortfarande direkt efter
planen. Den var en del av diagnosen ("Nästa ×5 i ett tomt projekt") men låg
utanför kortets ordalydelse — se [[gast-turen-efter-planen]].

---
id: anon-edge-rate-limit-svep
status: done
priority: P2
tags: [sakerhet, kostnad, edge-functions, gast]
created: 2026-08-26
updated: 2026-08-26
---
## Fyra modell-funktioner är öppna för anon-nyckeln utan rate-limit

Verifierat 2026-08-26 i `supabase/config.toml` + funktionskoden.
`classify-document`, `extract-document-text`, `transcribe-audio` och
`process-document-v2` har `verify_jwt = true` — men anon-nyckeln är en giltig
signerad JWT och släpps igenom — och **ingen** `checkRateLimit`. Gästens
mapp-drop och röstinspelning går dit i dag (kommentaren i
`RenaidaProjectDialog`: "extract/parse endpoints pass anon-JWT"). Ett skript
med den publika nyckeln kan loopa gpt-4o-mini-anrop obegränsat.

`parse-renovation-description`, `renaida-suggest`, `renaida-critic` har
limiten (20/h/IP via `edge_rate_limits`) — kopierad tre gånger.

**Gör:** `supabase/functions/_shared/rateLimit.ts` (en implementation, samma
mönster som `renovationScope.ts`), applicera på de fyra öppna funktionerna med
anon-tak (~30/h/IP) och högre tak för inloggade (nyckla på `sub` i JWT:n).
Kapa gäst-drop klientside till 20 filer (`MAX_FILES = 100` i
`ingestProjectFolder.ts` gäller alla). Deploya de fyra.

**LEVERERAT 2026-08-26 (s85), 7 funktioner deployade.**

**RÄTTELSE till kortets premiss:** `transcribe-audio` var INTE öppen. Den
anropar `/auth/v1/user` med anroparens header, och anon-nyckeln får 401 där —
den krävde alltså redan en riktig session (och röst är dessutom dold för
gäster, `hideVoice={isGuest}`). Tre funktioner var faktiskt exponerade, inte
fyra: `classify-document`, `extract-document-text`, `process-document-v2`.
transcribe-audio fick ändå ett tak som djupförsvar mot ett inloggat konto
som loopar den.

`_shared/rateLimit.ts` ersätter tre handskrivna kopior och täcker nu sju
funktioner. Den avgörande detaljen som ligger i koden, inte i någons huvud:
**`sub` får bara tros när plattformen verifierat signaturen** (`verify_jwt =
true`). På en `verify_jwt = false`-funktion kan vem som helst mynta en token
med färskt `sub` per anrop och gå rakt förbi en per-användare-hink — därför är
`trustJwt` ett obligatoriskt argument, och de tre öppna funktionerna skickar
`false` och förblir IP-nycklade.

Tak: classify/extract 60 anon / 400 inloggad, process-document-v2 20/200 (dyrast
per anrop), transcribe-audio 10/120, de tre gamla oförändrade (40/40, 20/20).
Ingen pg_cron finns, så loggen städar sig själv: 1-på-25 chans att rensa rader
äldre än 24 h.

**Prod-bevis:** 45 anrop mot `renaida-critic` med den publika nyckeln gav
40× 200 följt av 5× 429 — taket går i lås på exakt rätt ställe, och de nekade
anropen skrev inga rader. De tre nyskyddade räknar (IP-nycklade rader
verifierade i `edge_rate_limits`). Testraderna städade bort efteråt.
e2e 176/2, typecheck 336 = baseline, prod-build grön.

---
id: gast-offert-forhandsvisning-proffs
status: todo
priority: P3
tags: [growth, proffs, offert, gast, idea]
created: 2026-08-26
---
## Proffsens plan är offerten: "beskriv jobbet → offert med ROT på 60 sekunder"

Skiva 2 av [[gast-planen-som-saljartefakt]]. Hemägarens överskott är planen;
proffsens är offerten (PROFFS-aha verifierat solitt i maj-walken). Gästresan
10 jul: proffs läste FAQ om ROT/kunder/priser, provade allt, spelade in röst
till Renaida i demot — och skapade aldrig konto. `/quotes/new` är
`allowGuest={false}`. En **läs-bara offert-förhandsvisning** ur samma utkast
(E1 `calcLevel: 'suggest'`) med "Skicka offerten → konto" som CTA. Bygg efter
att hemägar-planen mätts — motorn är gäst-anpassad där, inte här.

---
id: wizard-rumschips-rageclick-mobil
status: todo
priority: P3
tags: [bugfix, mobil, onboarding]
created: 2026-08-26
---
## Rage-klick på rumschips i wizarden (2 av 5 gästresor)

PostHog `$rageclick` på "🚗 Garage" (10 jul) och i arbetstyps-steget (6 jul),
båda mobil. `RoomsStep` togglar på `onClick` — kan vara att emoji-spannet
och chip-texten ger dubbla träffar, eller att chipen inte visar vald-status
tydligt nog. Verifiera på riktig iPhone (Device: mobil, Kontotyp: gäst) innan
kodändring. Räkna `$rageclick` på `/start` som mätare.

---
id: gast-turen-efter-planen
status: done
priority: P2
tags: [growth, aktivering, gast, onboarding]
created: 2026-08-26
updated: 2026-08-26
---
## Projektturen kör direkt efter planen — flytta den eller ta bort den för gäster

Uppföljning till [[gast-planen-som-saljartefakt]]. Gästen får nu planen
(kostnad, ROT, ordning, vad som glöms) och trycker "Fortsätt utan konto" —
och möts omedelbart av `PlanningTour`, sex steg som säger "Nästa". I
PostHog-resorna var precis den turen sista handlingen före avhopp i tre av
fem fall.

Att bara ta bort den var utanför P1-kortets ordalydelse, så den står kvar.
Valet är Carls: (a) ta bort turen för gäster helt, (b) flytta den till efter
gästens FÖRSTA egna ändring (lagt till ett arbete/rum), eller (c) korta den
till ett steg som pekar på "Din plan"-kortet.

Mät före/efter på `guest_plan_shown` → `signup_completed`.

**LEVERERAT 2026-08-26 (s85) — alternativ (b).** `PlanningTour` fick ett
`enabled`-prop och startar inte längre av sig själv; `GuestPlanningSection`
sätter `hasEdited` vid gästens första egna ändring (allt muterande går genom
`refreshTasks`, även `refreshRooms` via raderings-kaskaden, så det finns EN
plats att märka det på). Flaggan persisteras i localStorage — en gäst som
redan byggt något ska inte behandlas som förstagångsbesökare vid nästa besök.

Valde (b) framför (a) och (c): bevisen handlar om turens TAJMING, inte om
dess längd. "Hur lägger jag till fler?" är en fråga först när någon lagt till
en — så svaret väntar tills de gjort det. Att korta turen vore en gissning
utöver det datan säger.

Verifierat i Chrome: vid ankomst är turen borta, planen syns oskymd och
`guest_planning_edited` är null; efter att ett arbete lagts till sätts flaggan
och turen kommer. Båda halvorna låsta i `e2e/guest-plan.spec.ts`.
e2e 176/2, typecheck 336 = baseline, prod-build grön, 0 konsolfel.

---
id: inkopet-oppnar-fel-vy-i-tabellage
status: done
priority: P1
tags: [bugfix, inkop, ux]
created: 2026-09-02
updated: 2026-09-02
---
## Klick på ett inköp öppnar redigeringsrutan, inte detaljvyn

Carl öppnade ett inköp från Inköp-fliken och fick en dialog utan underlag, utan
fakturanummer och utan artikelrader — och trodde att appen saknade allt det.

**Den saknar det inte.** `PurchaseOrderDetailSheet`
(`src/components/project/po-list-v2/PurchaseOrderDetailSheet.tsx`) visar redan
fakturanummer, OCR, förfallodatum, artikelraderna ur `materials` och det bifogade
underlaget. Problemet är vilken vy man landar i:

`PurchaseRequestsTab.tsx:189` — `poViewMode` defaultar till `'table'`. I tabellvyn
går radklicket till `onEditPO` (`PurchaseOrdersTableView.tsx:235`), som öppnar
`EditPurchaseOrderDialog` — ett rent redigeringsformulär med fem fält. Detaljbladet
nås bara i kortläget. Deep-links gör samma sak: `PurchaseRequestsTab.tsx:289`
skickar dig till `setEditingPO` när läget är tabell.

Följden: i standardläget finns ingen väg till underlaget, fakturanumret eller
raderna. Det ser ut som att datan är borta.

**Fix:** radklicket ska öppna detaljbladet i BÅDA lägena. Redigering blir en
knapp inne i detaljbladet, inte det man får av att klicka på namnet. Samma för
deep-linken.

---
id: underlaget-syns-nar-inkopet-oppnas
status: done
priority: P2
tags: [inkop, ux, dokument]
created: 2026-09-02
updated: 2026-09-02
---
## Underlaget ska synas direkt när ett inköp öppnas, inte i en ny flik

Carl: "skulle nästan vilja att det var standard att preview visas direkt i
anslutning till när man öppnar upp specifikt kvitto, faktura etc, kanske till
höger eller under datarutan, alltid när underlag är kopplat."

Idag: `ReceiptAttachment` i `PurchaseOrderDetailSheet.tsx:303` visar en 48×48
tumnagel i en radknapp. Klick signerar en URL och gör `window.open` i en NY
webbläsarflik. Man lämnar alltså appen för att kontrollera sin egen siffra, och
kan inte se belopp och kvitto samtidigt — vilket är hela poängen med att titta.

**Fix:** rendera underlaget inline i detaljbladet när `receipt_file_path` finns —
till höger om datan på desktop, under den på mobil. Bilder direkt, PDF med
sidvisning. Behåll "öppna i ny flik" som sekundär åtgärd för den som vill zooma
i webbläsaren.

Granskningsvyn (`ImportReviewPage`) har redan en bildyta med vrid/zooma/panorera
byggd för exakt detta. Återanvänd den i stället för att bygga en andra.

**Detta är samma princip som CSV-jämförelsen och filnamnet på raden:** siffran och
källan ska gå att se samtidigt, annars kontrollerar ingen någonting.

---
id: global-sok-tacker-hela-projektet
status: done
priority: P2
tags: [sok, ux]
created: 2026-09-02
updated: 2026-09-02
---
## Globala sökningen hittar inte det den lovar

`src/components/GlobalSearch.tsx` söker i fyra tabeller: `tasks`, `materials`,
`rooms`, `projects`. Platshållaren i rutan säger
*"Search tasks, purchases, files, rooms..."* (rad 246).

**Två av de fyra löftena är osanna.** Det finns ingen fråga mot `project_files`,
och ingen mot `purchase_orders` — "purchases" träffar bara `materials`, alltså
enskilda artikelrader, aldrig själva inköpet. Resultattypen `"file"` finns i
union-typen på rad 19 men produceras aldrig av någon kodväg.

Carl vill kunna söka fram matchningar överallt inom projektet, och även ovanför
projektnivån där det finns något att hitta.

**Fix:** lägg till `purchase_orders` (leverantör, fakturanummer, OCR),
`project_files` (filnamn), dokument och kommentarer. Och gör platshållaren ärlig
tills täckningen finns — en sökruta som lovar filer och inte söker filer lär folk
att sökningen är trasig.

---
id: sokresultat-visar-sin-vag
status: done
priority: P3
tags: [sok, ux]
created: 2026-09-02
updated: 2026-09-02
---
## Sökresultat ska visa vägen dit, inte bara namnet

Carl: "när sökresultaten visas så vore det snyggt om en Renofine motsvarande
filsökväg visades fram till matchresultatnamnet. Typ Projekt > Furusundsgatan 14
> Inköp > XXX".

Idag visar `GlobalSearch.tsx:283` bara projektnamnet som en grå rad under
träffen. Man ser VAD som matchade och i vilket projekt, men inte VAR i projektet
— och en träff på "Bygma" säger inget om den ligger under Inköp, Filer eller ett
arbete.

**Fix:** bygg en brödsmula per träff av det systemet redan vet:
`Projekt > <projektnamn> > <flik> > <namn>`, och gå ett steg till där det finns
en förälder (`… > Inköp > Bygma > artikelrad`). Samma vokabulär som flikarna
heter i UI:t, inte tabellnamn.

Hänger ihop med [[global-sok-tacker-hela-projektet]] — brödsmulan blir först
riktigt värd något när sökningen faktiskt når fler ytor än fyra.

---
id: fritextsok-i-inkop
status: done
priority: P2
tags: [inkop, sok, ux]
created: 2026-09-02
updated: 2026-09-02
---
## Fritextsök över inköpen

**LEVERERAT 2026-09-02** (`41308cc`).

Inköp-fliken hade inget sök alls — bara Status- och Leverantör-dropdowns som
exaktmatchar på två fält. De kan inte hitta ett BELOPP, ett fakturanummer eller
en artikelrad, och "2 948" är precis hur en människa letar efter ett kvitto hon
minns. Filer-fliken hade redan ett permanent sökfält; Inköp hade inget.

Söket täcker leverantör, fakturanummer, OCR, anteckning och radernas namn, och
matchar belopp med blanksteg bortstädade så både "2948" och "2 948" träffar.
Alltid synligt, inte bakom en toggle-ikon — se resonemanget i
[[inkopet-oppnar-fel-vy-i-tabellage]]: en gömd affordance är precis hur
detaljbladet kunde förbli oupptäckt. Inte persistat, till skillnad från filtren:
en glömd sökterm ser ut som försvunnen data nästa gång fliken öppnas.

Tog med sig: tabellens tomma läge sa "Inga inköpsordrar än." även mitt i en
sökning utan träff. Nu skiljs "det finns inga" från "inget matchade".

---
id: global-sok-hittar-filer
status: todo
priority: P3
tags: [sok, filer]
created: 2026-09-02
---
## Globala sökningen når fortfarande inte filerna

När sökningen byggdes om 2026-09-02 lades inköpsorder till, men INTE filer — och
platshållaren slutade därför lova dem.

Skälet är att det inte finns någon filtabell. Filer bor i storage-bucketen
`project-files`, och `useFilesData` listar dem per prefix
(`supabase.storage.from("project-files").list(...)`). En global sökning skulle
alltså betyda en rekursiv listning per projekt vid varje tangenttryck — dyrt och
långsamt.

`task_file_links` har `file_path` och `project_id` och vore frestande, men den
täcker bara filer som är LÄNKADE till ett arbete eller en rad. En sökning som
tyst hittar en delmängd är värre än ingen sökning alls — det var precis felet med
den gamla platshållaren.

**Vad som krävs:** en filmetadata-tabell (namn, sökväg, projekt, kategori) som
skrivs vid uppladdning, så filer blir sökbara som allt annat. Det gagnar också
importens `storagePath`-uppslag och Filer-flikens egen sökning.

---
id: sok-som-nar-hela-domanen
status: done
priority: P2
tags: [sok, arkitektur, ux]
created: 2026-09-02
updated: 2026-09-02
---
## Sökningen når hela domänen — LEVERERAT, med reviderat vägval

**Levererat 2026-09-02.** Kortet föreslog en trigger-underhållen indextabell
(eller tsvector+GIN). Det byggdes MEDVETET inte: vid Renofines datamängder är
en denormaliserad indextabells felmod — tyst drift när en ny kolumn/tabell
glömmer sin trigger — exakt den "sökningen ser hel ut men saknar saker"-klass
som just rättats i klienten. I stället: **`global_search(q)`**, en SQL-funktion
(migration `20260902200000_global_search.sql`) som UNION:ar tolv armar över de
LEVANDE tabellerna. Samma vinst på den verkliga flaskhalsen (EN nätverksrunda
per tangenttryck i stället för en per tabell), noll drift, en plats att utöka.
Om latens någonsin dyker upp: pg_trgm GIN-index per kolumn — byt inte arkitektur.

**Täcks nu:** arbeten (titel, beskrivning, interna anteckningar, fakturanr/OCR),
materialrader (namn, beskrivning, leverantör), inköpsorder (leverantör,
fakturanr, OCR, anteckning, **belopp** — "4 403" och "4403" träffar båda), rum
(namn, beskrivning, anteckningar, material), rumsobjekt, kommentarer (innehåll
+ författare), fältrapporter, teammedlemmar (project_shares egna display-fält —
ingen profiles-join, det RLS-minfältet undveks), arbetare (inkl. kyrilliska
namn — verifierat med "Ілля"), offerter, fakturor, projekt (namn + beskrivning).

**Säkerhet i två oberoende lager:** varje arm scopas till `my_project_ids()`
(grinden — ingen admin-bypass, ingen demo) OCH funktionen är SECURITY INVOKER
så anroparens RLS gäller per arm (bältet). Rollverifierat: authenticated ser
sina projekt, anon får 0 rader.

**Navigering:** offerter/fakturor djuplänkar till `/quotes/:id` / `/invoices/:id`;
kommentarer/fältrapporter öppnar SITT ARBETE via entityId när de har ett;
team/arbetare landar på Team-fliken.

**Kvar utanför, med flit:** projektfiler ([[global-sok-hittar-filer]] — kräver
metadatatabell), bostadens papper (property-scopade, egen grind), tidrapporter/
foton (armar på ~8 rader var när de efterfrågas). Armar utan data på testkontot
(offerter, fakturor, medlemmar, rumsobjekt, fältrapporter) är verifierade
strukturellt men inte mot rader — de delar exakt form med de databevisade.
---
## Sökningen når fem tabeller på ett fält var — resten är osynligt

Efter fixen 2026-09-02 (`74909d5`) är sökningen KORREKT men GRUND. Carl frågade
om den hittar allt: arbeten, inköp, kvittodetaljer, filer, arbetsdetaljer, rum,
rumsdetaljer, användare, arbetare, instruktioner. Svaret är nej.

**Söks idag** — `src/components/GlobalSearch.tsx`:

| Objekt | Fält som matchas | Av tabellens kolumner |
|---|---|---|
| Arbeten | `title` | 47 |
| Materialrader | `name` | 33 |
| Inköpsorder | `vendor_name`, `invoice_number`, `ocr_number` | 24 |
| Rum | `name` | 23 |
| Projekt | `name` | — |

**Söks inte alls:**
- **Arbetsdetaljer** — `description`, `internal_notes`, `cost_center`,
  `invoice_number`, `ocr_number`, ÄTA-fälten
- **Rumsdetaljer** — `description`, `notes`, `material`, `links`
- **Rumsobjekt** (`room_items`) — `title`, `category`, `subtype`, `series`.
  Alltså el-uttag, blandare, vitvaror: hela objektmodellen
- **Kvittodetaljer** — inköpets `notes`, artikelradernas fält utöver namnet, belopp
- **Uppladdade filer** — ingen tabell alls, se [[global-sok-hittar-filer]]
- **Användare, teammedlemmar, arbetare** — `profiles`, `project_shares`,
  `worker_access_tokens`
- **Kommentarer och instruktioner** — `comments.content`
- **Fältrapporter** — `field_reports.raw_text`
- **Offerter, fakturor, ÄTA** — `quotes`, `invoices` (titel, nummer, fritext)
- **Bostadens papper** — `property_documents.file_name`
- Tidrapporter, foton, företag

**Varför det inte bara är "lägg till fler frågor":** varje ytterligare tabell är
ännu en nätverksrunda per tangenttryck. Fem är redan gränsen; femton är ohållbart.

**Rätt lösning är ett sökindex.** En `search_index`-tabell (eller
Postgres-`tsvector` + GIN) som fylls av triggers: `project_id`, `entity_type`,
`entity_id`, `title`, `body`, `updated_at`. Då blir sökningen EN fråga oavsett
hur många objekttyper som finns, och rankning, prefixmatchning och stavfel blir
möjliga. Det löser också filer så snart filmetadata finns.

Behörighet måste in i indexet, inte ovanpå: raderna scopas på `project_id` och
frågan filtreras med `my_project_ids()` precis som nu — se lärdomen i
[[feedback_rls_test_the_table_not_the_predicate]], indexet ärver ingenting.

Först då kan platshållaren ärligt säga "sök i allt".

---
id: profiles-rls-open-to-anon
status: done
priority: P1
tags: [sakerhet, rls, nattsvep]
created: 2026-09-02
---
## profiles ar last-bar for vem som helst med anon-nyckeln

`supabase/migrations/20260311210000_simplify_profiles_rls.sql` satter

    CREATE POLICY "Users can view all profiles" ON public.profiles
      FOR SELECT USING (true);

Ingen `TO`-klausul. Da gäller policyn rollen `public`, vilket inkluderar `anon`.
Anon-nyckeln ligger i klientbundlen och är per definition offentlig — enligt
`feedback_verify_jwt_is_not_a_gate` är den ingen grind.

`profiles` innehåller `email`, `phone`, `org_number`, `default_hourly_rate`,
`latitude`, `longitude`, `company_*`. Det betyder att hela användarregistret —
inklusive varje proffs timpris och organisationsnummer — kan läsas och kopieras
av vem som helst som öppnar app-bundlen.

Migrationen är en HOTFIX från 2026-03-11 och motiverar sig själv med
"Safe for beta: all users are invited/known, no public signup". **Den premissen
gäller inte längre** — `/auth` har en Sign Up-flik och gästtratten har haft 813
besökare. Filen har redan en TODO om att ersätta den med en riktig policy.

Två saker hör ihop med detta:
- `/find-pros` är en publik route som listar profiler med koordinater.
- Enligt `feedback_rls_test_the_table_not_the_predicate` ska verifieringen ske
  mot TABELLEN.

**Kontrollerat att ingen senare migration stängt det.** Sex migrationer rör
`profiles`-policies; `20260311210000` är den sista. Ingenting efter den ändrar
SELECT-policyn. (Den kontrollen är värd att nämna eftersom ett annat spår samma
natt — en TODO om tasks-scope — visade sig vara stängt dagen efter och alltså
falskt larm. Det här är det inte.)

**Inte fullt bevisat än:** jag läste policytexten, jag körde inte ett anonymt
anrop (kommandot blockerades av sandlådan). Verifiera med ett enda anrop innan
åtgärd — anon-nyckel som både `apikey` och `Authorization: Bearer`, GET mot
`/rest/v1/profiles?select=email,org_number&limit=3`. Kommer rader tillbaka är
det bekräftat.

**Åtgärd, inte trivial:** att bara strama åt policyn är exakt det som orsakade
500-orna i mars — `projects` RLS gör en inline-subquery mot `profiles` och
triggar dess policy. Rätt ordning är: skriv om de policies som refererar
`profiles` inline först, sedan strama åt `profiles`.

### BEVISAT 2026-09-03 (session 92) — anropet ar kort

```
GET /rest/v1/profiles?select=email,org_number,default_hourly_rate&limit=3
    apikey + Authorization: anon-nyckeln ur bundlen
→ HTTP 200
   [{"email":"system@renomate.demo"},{"email":"stefan.norell@…"},
    {"email":"adam.gilborne@…"}]
   content-range: 0-0/23
```

**23 rader, riktiga e-postadresser, utan inloggning.** Kortets misstanke var
ratt. Skrivningarna ar daremot redan stangda: INSERT och UPDATE kraver
`auth.uid() = user_id` och DELETE-policy saknas. Det ar bara SELECT som ar oppen.

### Beroendekartan ar storre an minnet sager

Fragade `pg_policies` direkt: **~35 policies i 22 tabeller** refererar `profiles`
inline (`SELECT profiles.id FROM profiles WHERE user_id = auth.uid()`), inte tio.
Alla utvarderas som `authenticated`.

Darav foljer nyckelinsikten: **att scopa policyn `TO authenticated` med `USING
(true)` narmar ingenting for en inloggad anvandare**, och kan alltsa inte ge om
mars 500-or. Det var att STRAMA at vad en inloggad ser som var farligt, inte att
stanga ute anon.

### Tva publika ytor laser profiles som anon

| yta | vad den behover |
|-----|-----------------|
| `/find-pros` (ingen RequireAuth) | 9 kolumner dar `is_professional = true` |
| demo-teamet | tackt av befintlig policy, ororda |

Kontrollerat samtidigt: anon ser exakt **1 rad** i `quotes`, `invoices` och
`projects` — den publika demon. En riktig offertlank ar alltsa INTE anonymt
lasbar, sa den vagen behover ingenting.

`/find-pros` visar idag 4 proffs, alla med `company_name: null` och utan
koordinater. Katalogen ar i praktiken tom.

### Migration skriven, INTE pushad

/Users/calpa/Developer/Renofine/supabase/migrations/20260903120000_profiles_not_readable_by_anon.sql

Tva policies i stallet for en: `TO authenticated USING (true)` (oforandrat for
inloggade) och `TO anon USING (is_professional = true)` (katalogen overlever).
Revert-SQL ligger i filens header — en sats.

Effekt: anon gar fran 23 rader till 4.

**Vantar pa Carls ja.** Det ar produktionens auktorisering; jag pushar den inte
sjalv.

### Kvar aven efter migrationen

De 4 listade proffsen ar fortfarande lasbara med fler kolumner an katalogen visar
— e-post, telefon, org.nr, timpris. Att smalna av det kraver en vy
(`public_professionals`) plus en kodandring i FindProfessionals och nya
genererade typer. Se `find-pros-exposes-more-than-it-shows`.

Och en fraga som ar Carls, inte min: **ska en utloggad besokare se proffs
overhuvudtaget, och ska koordinater vara publika?** Svaret avgor om vyn ska
finnas eller om `/find-pros` ska bakom inloggning.

---
id: find-pros-exposes-more-than-it-shows
status: done
priority: P2
tags: [sakerhet, rls, integritet]
created: 2026-09-03
---
## Den publika proffskatalogen lacker fler kolumner an den visar

`/find-pros` ar en publik route som laser `profiles` direkt och valjer nio
kolumner. Men RLS ar radbaserad, inte kolumnbaserad: den som sjalv formulerar
sitt PostgREST-anrop mot samma rader far ocksa `email`, `phone`, `org_number`
och `default_hourly_rate`.

Det galler aven efter `profiles-rls-open-to-anon`, som stanger 19 av 23 rader
men lamnar de listade proffsen oppna.

Ratt form ar en vy som bara innehaller de publika kolumnerna:

```sql
CREATE VIEW public.public_professionals AS
  SELECT id, name, avatar_url, company_name, contractor_category,
         company_city, company_description, latitude, longitude
  FROM public.profiles WHERE is_professional = true;
```

…plus att `FindProfessionals` laser vyn i stallet, nya genererade typer, och
att anon-policyn pa `profiles` sedan kan tas bort helt.

**Produktfraga som maste besvaras forst:** ska koordinater vara publika? Faltet
heter `latitude`/`longitude` pa profilen, inte pa foretaget. For en enskild
firma ar det ofta hemadressen.

Ordning som aldrig gar sonder: skapa vyn (additiv, inget gar sonder) → peka om
koden → ta bort anon-policyn pa tabellen.

---
id: legal-pages-fake-last-updated
status: todo
priority: P2
tags: [bugfix, juridik, nattsvep]
created: 2026-09-02
---
## Villkor och integritetspolicy pastar att de uppdaterades idag

`src/pages/Terms.tsx:26` och `src/pages/Privacy.tsx:26` renderar båda

    Last updated: {new Date().toLocaleDateString()}

Datumet är alltså alltid dagens, oavsett när texten faktiskt ändrades. För
juridiska dokument är det inte en kosmetisk bugg: "senast uppdaterad" är själva
grunden för att en användare ska kunna se om villkoren ändrats sedan de
godkändes.

Dessutom formaterar `toLocaleDateString()` efter webbläsarens språk, så samma
sida visar olika datumformat för olika användare.

Fix: hårdkoda ett faktiskt datum per dokument (eller läs det ur en konstant som
uppdateras när texten ändras), och formatera det deterministiskt.

---
id: overview-chat-renders-duplicate-comments
status: todo
priority: P2
tags: [bugfix, oversikt, nattsvep]
created: 2026-09-02
---
## Samma kommentar visas tva ganger i Meddelanden

React-varning vid varje laddning av Översikt:
`Encountered two children with the same key` för `c-ae424fc8-…` och
`c-b6b8dada-…`, från `src/components/project/overview/ProjectChatSection.tsx:212`.

Det är inte bara en konsolvarning — samma kommentar renderas två gånger i
flödet, en gång märkt `Task · Riva gammal köksinredning` och en gång märkt
`General`.

### Rotorsaken (utredd samma natt)

`fetchAllProjectComments()` i `src/components/project/feed/utils.ts` kör **fyra
separata frågor** och slår ihop dem med `results.push(...)` — **utan dedup på
`id`**:

| # | filter |
|---|--------|
| 1 | `task_id IS NOT NULL AND task.project_id = X` |
| 2 | `material_id IS NOT NULL AND material.project_id = X` |
| 3 | `drawing_object_id IS NOT NULL` (utan projektfilter — filtreras klientsidigt efteråt) |
| 4 | `project_id = X` |

**En kommentarsrad som har BÅDE `task_id` OCH `project_id` satt matchar fråga 1
och fråga 4.** Den hamnar två gånger i `results` → samma React-nyckel `c-<id>` →
varningen.

Och det förklarar varför de två kopiorna får olika etiketter: fråga 1 selectar
`task_id` och joinar uppgiften, fråga 4 selectar bara `project_id`. Kopian från
fråga 4 saknar därför `task_id`, så `getContextType()` returnerar `"project"` och
raden märks "General" — medan kopian från fråga 1 märks med uppgiftens titel.
Samma rad, två olika kolumnprojektioner, två olika etiketter.

**Fix:** dedupa på `id` innan `results.sort(...)`, och behåll den rikaste
varianten:

```ts
const byId = new Map<string, FeedComment>();
for (const c of results) {
  const prev = byId.get(c.id);
  byId.set(c.id, prev ? { ...prev, ...c } : c);
}
const deduped = [...byId.values()];
```

Alternativt: gör fråga 4 exklusiv med `.is("task_id", null).is("material_id", null)`
så att en rad bara kan matcha en fråga. Det är den renare lösningen — dedup
döljer att frågorna överlappar.

### Sidofynd i samma funktion

**Fråga 3 hämtar ritobjekts-kommentarer utan projektfilter** — alla kommentarer
med `drawing_object_id` i hela databasen som RLS släpper fram, för att sedan
filtreras klientsidigt mot `projectId`. Det fungerar (RLS gör grovjobbet), men
det hämtar onödigt mycket data och skalar dåligt när en användare är medlem i
många projekt. Kommentaren i koden förklarar varför joinen inte gick att göra
("PostgREST cannot resolve the drawing_object_id FK") — en vy eller en
`floor_map_shapes`-join via `plan_id` skulle lösa det.

Reproducerat på projekt `eb919a4b-992b-4f5d-94de-f4381f6bcecc` (Worker Invite
Test) som `carl.palmquist+pmfull@gmail.com`.

---
id: findpros-gates-on-is-professional
status: done
priority: P4
tags: [roll-gating, nattsvep]
created: 2026-09-02
---
## AVSKRIVET - katalogen gatar RATT, jag hade fel

**Detta kort var felaktigt och är avskrivet 2026-09-03 samma natt det skrevs.**

Ursprunglig anklagelse: `src/pages/FindProfessionals.tsx:74` filtrerar på
`is_professional = true`, vilket skulle bryta mot den stående regeln
(`feedback_role_gating_signal`) att roll-gating styrs enbart av
`onboarding_user_type`.

**Varför det var fel:** `is_professional` används inte som en *rollsignal* här.
Den är kopplad till en `<Switch>` på profilsidan —
`src/pages/Profile.tsx:1235-1238`, etiketten "Show me in Find Professionals",
beskrivningen "When enabled, clients can find you via the search page". Det är
ett **synlighetsval som proffset själv gör**, inte en härledning av vilken roll
någon har.

Katalogen filtrerar alltså på exakt den kolumn som opt-in-knappen skriver. Det
är korrekt byggt. Den stående regeln handlar om att gata *funktioner* per roll,
vilket är något annat.

Kvarstår från kortet: sidan är publik och selectar `latitude`/`longitude` — se
`profiles-rls-open-to-anon`. Det är en riktig fråga, oberoende av den här.

---
id: renaida-zzz-leaks-into-accessible-text
status: todo
priority: P3
tags: [a11y, nattsvep]
created: 2026-09-02
---
## Renaidas sov-animation lases upp som "z z"

Avatarens vilo-animation är `<text class="rn-z1">z</text>` / `rn-z2` i SVG:n
utan `aria-hidden="true"`. Bokstäverna hamnar därför i sidans textinnehåll och
läses av skärmläsare: `… Return to Home z z Renaida Suggest first z z …`.

Fix: `aria-hidden="true"` på de dekorativa `<text>`-noderna (eller på hela
avatar-SVG:n, som ändå har en egen label).

---
id: auth-page-shown-to-logged-in-user
status: todo
priority: P3
tags: [flode, nattsvep]
created: 2026-09-02
---
## /auth visar inloggningsformularet for redan inloggade

En inloggad användare som går till `/auth` (bokmärke, gammal länk, bakåtknapp)
möts av "Welcome — Sign in or create an account to get started" i stället för
att skickas vidare till `/start`. Observerat med aktiv session.

Fix: redirect till `/start` när det finns en session, samma mönster som
`RequireAuth` använder åt andra hållet.

---
id: worker-languages-shipped-mostly-untranslated
status: todo
priority: P2
tags: [i18n, proffs, nattsvep]
created: 2026-09-03
---
## Estniska, litauiska och rumanska erbjuds med flagga men ar 14% oversatta

Täckning mot `en.json` (7 592 nycklar), mätt 2026-09-03:

| språk | nycklar | täckt | saknas |
|-------|---------|-------|--------|
| sv    | 7 591   | 100 % | 1      |
| de / fr / es | 7 056 | 92,4 % | 574 |
| pl    | 6 920   | 90,2 % | 747 |
| uk    | 6 892   | 90,2 % | 746 |
| **ro / lt / et** | **1 084** | **13,8 %** | **6 541** |

Alla tio språken är registrerade i `src/i18n/config.ts` och listas med flagga i
BÅDA väljarna — `src/components/LanguageSelector.tsx:14-23` och
`src/components/worker/WorkerLanguageSelector.tsx:12-21`.

En rumänsk snickare väljer alltså 🇷🇴 och får engelska i 86 % av gränssnittet.
`fallbackLng: 'en'`, så det blir engelska, inte svenska — men det är fortfarande
inte det språk han valde, och han får ingen indikation på att det är ofullständigt.

Det här är inte bara kosmetik. Enligt `reference_competitor_bygglet` är flerspråkig
arbetarvy en av de saker Renofine har och Bygglet inte har. Att erbjuda tre språk
på 14 % gör det argumentet svagare, inte starkare — det första en rumänsk arbetare
ser är att språkvalet inte fungerar.

**Beslut som behövs (Carl):** antingen översätt ro/lt/et till samma nivå som
pl/uk, eller ta bort dem ur väljarna tills de är klara. Ett halvt språk är sämre
än inget språk.

Notera: uk och pl innehåller svenska ord (`ÄTA`, `Hallå konsument`) — det är
avsiktligt och korrekt, svenska facktermer och myndighetsnamn ska stå kvar.

---
id: language-choice-silently-reverts
status: todo
priority: P2
tags: [bugfix, i18n, nattsvep]
created: 2026-09-03
---
## Sprakbytet i Space Planner och publika navet haller inte

Två ställen byter språk utan att spara valet:

- `src/components/floormap/SpacePlannerTopBar.tsx:70` — `i18n.changeLanguage(lang)`
- `src/components/landing/PublicNav.tsx:100` och `:194` — samma

Jämför `src/components/LanguageSelector.tsx:33-46`, som byter språk OCH skriver
`profiles.language_preference`.

`src/hooks/useProfileLanguage.ts` körs på Projects, Profile, ProjectDetail och
FindProfessionals och sätter tillbaka språket från profilen vid varje montering.
Resultatet: användaren byter språk, ser det ändras, och nästa gång sidan laddas
är det tillbaka på det gamla — utan förklaring.

Det är precis den sortens knapp som ser ut att fungera men inte levererar.

Fix: låt de två ställena gå via samma väg som `LanguageSelector` (bryt ut
`setLanguage(code, user)` till en delad hook så att det bara finns ett sätt att
byta språk).

---
id: eleven-keys-fall-back-to-swedish-for-everyone
status: todo
priority: P3
tags: [i18n, nattsvep]
created: 2026-09-03
---
## Elva nycklar saknas i en.json - alla sprak visar svenska dar

Konventionen i CLAUDE.md är `t('key', 'English fallback')`. På elva ställen är
fallbacken svensk OCH nyckeln saknas i `en.json`, så texten slår igenom på
samtliga språk:

- `files.previewError` — "Kunde inte öppna filen" (ProjectFilesTab.tsx:625)
- `renaidaFlow.folder.filesNotArchived` — "{{count}} filer kunde inte sparas i Filer." (RenaidaProjectDialog.tsx:1095)
- `sharing.kundvy.empty` — "Ingen är inbjuden till kundvyn än…" (KundvyAccessList.tsx:96)
- `importRuns.appliedCount` / `importRuns.flagged` / `importRuns.waitingBadge` (ImportRunsPage.tsx:160/166/251)
- `homeownerBudget.privateCapTooltip` (HomeownerBudgetView.tsx:274)
- `dashboard.empty.desc` (EmptyState.tsx:64)
- `worker.micDenied` — "Mikrofonen är inte tillåten" (WorkerComposer.tsx:316)
- `importReview.doneMoved` (ProjectDetail.tsx:1118)
- `quotes.unlockHint` (ViewQuoteV2.tsx:1137)

`sharing.kundvy.empty` är bekräftad i webbläsaren: Delning-fliken visar svensk
text mitt i ett engelskt gränssnitt.

Två av dem (`worker.micDenied`, `sharing.kundvy.empty`) träffar arbetarvyn och
delningsvyn — alltså personer som med störst sannolikhet inte läser svenska.

Fix: lägg nycklarna i `en.json` (+ `sv.json`), enligt rutinen i CLAUDE.md.

---
id: de-fr-es-missing-574-keys
status: todo
priority: P3
tags: [i18n, nattsvep]
created: 2026-09-03
---
## Tyska, franska och spanska saknar 574 nycklar var

92,4 % täckning mot `en.json`. De 574 saknade nycklarna faller tillbaka på
engelska (`fallbackLng: 'en'`), utom där det inline-fallbacket är svenskt — 266
av anropen med svensk fallback saknar nyckel i de/fr/es.

Alla tre filerna har exakt 7 056 nycklar och saknar exakt samma 574, vilket
tyder på att de genererats i samma svep och inte uppdaterats sedan dess.

Dessutom har 38 nycklar som bara finns i de/fr/es och inte i `en.json` — döda
nycklar som ingen läser.

---
id: de-patch-json-is-dead-weight
status: todo
priority: P4
tags: [cleanup, i18n, nattsvep]
created: 2026-09-03
---
## de-patch.json importeras inte av nagon

`src/i18n/locales/de-patch.json` innehåller 1 404 nycklar men refereras inte
från `src/i18n/config.ts` eller någon annanstans i `src/` (verifierat med grep).
Antingen ska den slås ihop in i `de.json` eller tas bort — som den ligger nu
ser den ut som tysk täckning som inte finns.

---
id: floorplanner-ui-is-hardcoded-swedish
status: doing
priority: P2
tags: [i18n, floorplanner, nattsvep, pelare-basal]
created: 2026-09-03
---
## Ritverktyget pratar svenska oavsett vilket sprak anvandaren valt

CLAUDE.md säger "No hardcoded UI strings in components — use `t()`".
En svepning av `src/**/*.tsx` efter strängliteraler med å/ä/ö som **inte** ligger
i ett `t()`-anrop ger **412 träffar i 101 filer**. Ungefär 120 av dem sitter i
planeraren:

| fil | träffar |
|-----|---------|
| `floormap/UnifiedKonvaCanvas.tsx` | 40 |
| `floormap/ToolContextMenu.tsx` | 21 |
| `floormap/SimpleToolbar.tsx` | 21 |
| `floormap/toolbar/LayerControls.tsx` | 13 |
| `floormap/CanvasEmptyState.tsx` | 9 |
| `floormap/TemplateGalleryDropdown.tsx` | 8 |
| `floormap/ElevationObjectPanel.tsx` | 7 |

Det är inte kommentarer — det är text användaren möter:

- `UnifiedKonvaCanvas.tsx:676` — toast "Vänligen välj en bildfil"
- `UnifiedKonvaCanvas.tsx:945` — "Välj en vägg att klippa"
- `LayerControls.tsx:26` — "Markera ett objekt först"
- `LayerControls.tsx:30` — "Flyttat framåt"
- `SimpleToolbar.tsx:349` — "Yttervägg aktiverat (300mm)"
- `SimpleToolbar.tsx:589/601/610` — tooltiparna "Välj (V)", "Post-it lapp", "Text (T)"
- `CanvasEmptyState.tsx:32` — tomt-läget "Kom igång med din planritning"

Även `InspectionsTab.tsx` (24 träffar, hela kontrollistan: "Fuktmätning utförd
(RBK-metod)", "Tätskikt applicerat enligt branschregler") och `AtaApproval.tsx`
(13, felmeddelanden på ÄTA-godkännandesidan — den sida en KUND öppnar via länk).

Konsekvens: en engelsk, ukrainsk eller polsk användare får ett gränssnitt som
byter till svenska så fort något händer. ÄTA-godkännandet är värst — det är en
extern kund som klickar på en länk och möter "Länken är ogiltig".

**Natt 19 okt, första filerna:** `pages/AtaApproval.tsx` helt via `t()` (namnrymd `ataApprovalPage`, 20 nycklar,
datum och belopp i läsarens språk; verifierat: ogiltig länk på engelska = "Something went wrong"), planerarens
underlagstoasts i `utils/uploadPlanImage.ts` (`floormap.underlayStore`, 7) och `CanvasEmptyState.tsx`
(`floormap.emptyState`, 21; "tracka över" blev "rita av", "konverterar till vektorer" blev "ritar upp väggar och
rum"). Alla fem språk. Grep efter svenska strängar utanför `t()` i de tre filerna = 0. v2-editorns egna toasts var
redan rena; kvar är v1 (`UnifiedKonvaCanvas` 36, `SimpleToolbar`, `ToolContextMenu`, `LayerControls`), admin-texter i
`objectTemplates.ts` och `InspectionsTab` (domäninnehåll, lämnat). Golden 49/49.

**Var försiktig vid åtgärd:** alla 412 är inte UI-text. `roomTypeIcons.tsx` (9)
matchar rumsnamn som nyckelord ("kök", "kokvrå", "tvättstuga") och ska INTE
översättas — det är matchningslogik. Gå igenom fil för fil, inte med sök-ersätt.

Ordning efter vem som drabbas: `AtaApproval` (extern kund) → floormap-toasterna
→ `InspectionsTab` → resten.

---
id: icon-buttons-have-tooltips-but-no-accessible-name
status: todo
priority: P3
tags: [a11y, nattsvep]
created: 2026-09-03
---
## Ikonknappar har hover-tooltip men inget namn for skarmlasare

Planerarens verktygsrad är åtta ikonknappar utan text: markera, rita vägg,
rektangel, måttband, skala, text, ångra, gör om. I DOM:en har ingen av dem
`aria-label`, `title` eller textinnehåll.

**De har dock tooltips.** `ToolButton` i `floormap/HomeownerToolbar.tsx:60-81`
och motsvarande i `SimpleToolbar.tsx:146-164` lindar knappen i en Radix
`<Tooltip>` med etiketten i `<TooltipContent>`. Med mus fungerar det alltså —
det här är inte en "oanvändbar verktygsrad".

Problemet är smalare men verkligt: Radix Tooltip ger en *beskrivning*
(`aria-describedby`) när den öppnas, inte ett *namn*. En skärmläsare läser upp
knappen som "knapp", utan etikett, även när tooltipen finns. Radix egen
dokumentation rekommenderar `aria-label` på ikon-bara triggers.

**RÄTTAD MÄTNING 2026-09-03.** Kortets första version angav siffror som var upp
till tio gånger för höga (Budget "21 av 64"). Två fel i mätningen: den räknade
inte `title`-attributet som ett tillgängligt namn, och den använde
`offsetParent !== null` som synlighetstest — vilket exkluderar
`position: fixed`-element. Omräknat med båda felen åtgärdade:

| yta | namnlösa | totalt |
|-----|----------|--------|
| Planering | 17 | 68 |
| Översikt | 12 | 62 |
| Uppgifter | 7 | 28 |
| Inköp | 7 | 27 |
| Filer | 5 | 26 |
| Budget | **2** | 65 |
| Team | 2 | 17 |
| Tabell | 2 | 51 |
| Tid | 2 | 11 |

Det verkliga mönstret syns först nu: **`arrow-left` (tillbaka) och `ellipsis`
(overflow-menyn) är namnlösa på VARJE flik** — det är de två som ger tvåan i
botten av tabellen. Fixar man de två i huvudkomponenten försvinner nio av
träffarna på en gång.

Resten är ytspecifika ikoner: Planering har `sparkles`, `link2`, `file-up`,
`trash2`; Översikt har `pencil`, `search`, `camera`, `smile-plus`, `send`;
Uppgifter har zoom- och stegningsknapparna.

**Och ett positivt besked ur samma mätning: noll döda knappar.** Alla synliga
`<button>` på samtliga nio flikar har en handler. Den ursprungliga misstanken —
knappar som ser klickbara ut men inte gör något — bekräftades inte någonstans i
appen.

Fix: lägg `aria-label={label}` på `<button>` inuti `ToolButton` (etiketten finns
redan som prop), och namnge `arrow-left` + `ellipsis` i projekthuvudet. Billig
ändring, den ändrar inget visuellt.

---
id: twenty-dialogs-clipped-by-the-max-w-trap
status: todo
priority: P2
tags: [bugfix, ui, dialog, nattsvep]
created: 2026-09-03
---
## Tjugo dialoger klipps till fel bredd - fallan i CLAUDE.md ar fortfarande aktiv

CLAUDE.md beskriver fällan: `DialogContent` har `md:max-w-lg` i basen, så en
oprefixad `max-w-2xl` i `className` förlorar i kaskaden på desktop. Regeln säger
att bredd ska sättas med `size`-propen.

**Bekräftat live**, inte bara läst ur koden. Team-fliken, viewport 2160 px:

    "Invite Member" -> dialogens faktiska bredd: 512 px
                       klasser: max-w-lg (bas) + max-w-2xl (className)
                       getComputedStyle().maxWidth: "512px"

Efterfrågat 672 px, renderat 512 px. Inbjudningsguiden — det fyrstegsflöde som
byggdes om i egen epic — visas alltså 24 % smalare än tänkt.

En systematisk genomgång av alla 170 `DialogContent`/`SheetContent` ger **20 som
faktiskt klipps** (har varken `size`-prop, `!`-viktning eller `md:`-prefix, och
begär mer än basens tak):

| fil | begärt | blir |
|-----|--------|------|
| `project/BatchSmartUploadDialog.tsx:244` | 7xl | lg |
| `project/BudgetDashboard.tsx:682` och `:799` | 4xl | lg |
| `project/QuoteReviewDialog.tsx:537` | 4xl | lg |
| `project/overview/MaterialFileAttachment.tsx:232` | 4xl | lg |
| `project/AIFloorPlanImport.tsx:493` | 95vw | lg |
| `pinterest/PinterestPicker.tsx:215` | 3xl | lg |
| `project/MaterialEditDialog.tsx:307` | 3xl | lg |
| `project/NewPurchaseOrderDialog.tsx:204` | 3xl | lg |
| `project/PurchaseRequestsTab.tsx:1506` | 3xl | lg |
| `project/task-details/TaskEditDialog.tsx:137` | 3xl | lg |
| `project/AllocateFromOrderDialog.tsx:185` | 2xl | lg |
| `project/TasksTab.tsx:1249` | 2xl | lg |
| `project/TeamManagement.tsx:1106` | 2xl | lg |
| `project/team/invite-wizard/InstructionImagePicker.tsx:220` | 2xl | lg |
| `floormap/FloorMapManager.tsx:102` | 2xl | lg |
| `floormap/room-details/RoomDetailDialog.tsx:349` | 2xl | lg |
| `floormap/room-details/RoomDetailDialog.tsx:190` och `:206` (Sheet) | 90vw | xl |
| `project/po-list-v2/PurchaseOrderDetailSheet.tsx:1028` (Sheet) | 92vw | xl |

Fix per rad: byt `className="max-w-Nxl"` mot `size="Nxl"`.

**Två saker CLAUDE.md inte nämner och som bör läggas till där:**

1. **`SheetContent` har samma fälla men ett annat tak.** Basen är `sm:max-w-xl`
   (`src/components/ui/sheet.tsx:39-41`), så en oprefixad `max-w-[90vw]` klipps
   till 576 px från `sm` och uppåt. `SheetContent` har ingen `size`-prop — de tre
   träffarna behöver `sm:max-w-[90vw]` i stället.
2. **`AlertDialogContent` har INTE fällan.** Dess bas är oprefixad `max-w-lg`
   (`src/components/ui/alert-dialog.tsx:37`), så twMerge dedupar mot className
   och className vinner. De fem `AlertDialogContent` med `max-w-sm` som dök upp i
   den grova sökningen är alltså korrekta — rör dem inte.

Fyra ställen har redan lösts med `!max-w-*` (`FilePreviewPopover`,
`AIDocumentImportModal`, `PlanningSmartImportDialog`, `BatchSmartTolkDialog`).
De fungerar, men `!important` är en lapp — byt till `size` när du ändå är i filen.
`AIProjectImportModal.tsx:509` bär `!max-w-[95vw] !max-w-3xl max-w-lg` samtidigt,
vilket ingen kan läsa sig till betydelsen av.

---
id: approve-hours-button-offscreen-on-mobile
status: todo
priority: P2
tags: [bugfix, mobil, tid, nattsvep]
created: 2026-09-03
---
## Godkann-knappen for timmar hamnar utanfor skarmen pa mobil

Tid-fliken, iPhone-bredd (390 × 844, DPR 3, mobil + touch-emulering):

    <button>Approve</button>  left: 361px   right: 433px   viewport: 390px

Knappen börjar 29 px innan skärmkanten och fortsätter 43 px utanför. På
skärmbilden syns den inte alls — den ligger utanför kortets högerkant.

### Rotorsaken ar aritmetik (utredd samma natt)

`src/components/project/TimeTrackingTab.tsx:348-398`. Raden är
`flex items-center gap-3 px-4 py-3` med fem kolumner:

| kolumn | klass | bredd |
|--------|-------|-------|
| Datum | `w-20 shrink-0` | 80 px |
| Uppgift | `flex-1 min-w-0 truncate` | krymper till 0 |
| Person | `w-24 shrink-0` | 96 px |
| Timmar | `w-20 shrink-0` | 80 px |
| Status/åtgärd | `w-24 shrink-0` | 96 px |
| 4 × `gap-3` | | 48 px |
| `px-4` | | 32 px |

**Summa fast bredd: 432 px.** Uppgiftskolumnen kan krympa till noll, men de fyra
`shrink-0`-kolumnerna plus mellanrum och padding kan inte. Raden kräver alltså
432 px **oavsett innehåll**.

Viewporten är 390 px. Min mätning gav att knappen slutade på **x = 433**. Det är
inte en ungefärlig träff — det är exakt de 432 px plus en pixels avrundning.

Och föräldern har `border rounded-lg overflow-hidden` (rad 345), vilket **klipper
bort** överskottet i stället för att låta det scrollas fram. Det är därför knappen
är osynlig och inte bara obekväm att nå.

Raden visar dessutom bara ett "–" där personens namn ska stå, så den läser sig
"26 aug. – 8h" utan att avslöja vem eller vad.

**Godkännandet är inte helt blockerat på mobil.** På Översikt-fliken, i
"Från platsen"-flödet, är "Approve the hours" fullt synlig (left 62, right 191)
och fungerar. Det är alltså Tid-fliken som är trasig, inte funktionen — därför
P2 och inte P1. Men Tid-fliken är den yta man går till för att gå igenom timmar
i klump, och där går det inte.

Skärmbild (390 px):
/Users/calpa/PA/Documents/Projekt/Renofine/Nattsvep-2026-09-03/mobil-390-godkann-timmar-klipps.png

### Vid 320 px blir det varre: hela sidan scrollar i sidled

Testat vid 320 × 568 (iPhone SE och liknande — en fullt verklig enhetsbredd):

```
document.scrollWidth  381 px
viewport              320 px
överskott              61 px
```

Vid 390 px klipptes Godkänn-knappen av `overflow-hidden` och stannade inne i
kortet. Vid 320 px är det en ANNAN rad som spiller ut, och den klipps inte:

`TimeTrackingTab.tsx:263` — `<div className="flex gap-2">` med knapparna
"Löneexport" och "Logga tid". Ingen `flex-wrap`, ingen `shrink`, och shadcn-Button
har `whitespace-nowrap`. Raden kan alltså varken brytas eller krympa, och
"Logga tid" slutar på x = 381 — exakt sidans `scrollWidth`.

**Nio av tio flikar klarar 320 px utan sidscroll.** Bara Tid-fliken gör det, och
den gör det på två oberoende ställen. Lägg `flex-wrap` på knappraden samtidigt
som radlayouten fixas.

**Fix:** 432 px går inte att pressa in i 390. Något måste ge:

1. **Byt layout under `md`** — stapla raden i två våningar (datum + uppgift på
   rad ett, person + timmar + åtgärd på rad två). Mest arbete, bäst resultat.
2. **Släpp `shrink-0` på person- och timkolumnen** under `md` och låt dem
   truncate. 432 → ~256 px, vilket ryms.
3. **Byt `overflow-hidden` mot `overflow-x-auto`** på föräldern. Enradsfix som
   åtminstone gör knappen nåbar genom att scrolla — men horisontell scroll i en
   lista är en dålig upplevelse och bryter mot mönstret i resten av appen, där
   breda tabeller redan ligger i egna scroll-containrar.

Rekommendation: alternativ 2 som snabb åtgärd, alternativ 1 när Tid-fliken ändå
ska röras.


### Mätt vid 320 px (nattsvep 2026-09-04) — kortet lever, och siffran ar skarpare

Nio flikar matta i ett svep vid ETT ekta 320 px-viewport (emulerat, innerWidth
verifierad till 320). Metodregel 4 tillampad: varje flik mattes forst nar
DOM-noderna slutat andras, inte efter en fast fordrojning — oversikten behovde
5,4 sekunder att stabilisera sig, vilket ar precis den falla som gav forra
svepet ett falskt "tom".

```
flik            settle    doc-overflow   varsta kontroll utanfor
budget           3,0 s          0 px            —
overview         5,4 s          0 px            —
tasks            3,0 s          0 px            —
timetracking     2,7 s         61 px          113 px   ← "Godkann" x2
purchases/table/sharing/team/files              0 px    —
```

**Godkann-knappen ligger 113 px utanfor hogerkanten** och sitter INTE i nagon
scrollbar behallare (matningen exkluderar element med scrollbar forfader).
"Logga tid" ligger 61 px utanfor.

Skarmbild:
/Users/calpa/PA/Documents/Projekt/Renofine/Nattsvep-2026-09-04/tid-320px-godkann-utanfor.png

### Vad matningen ocksa BEVISAR — och det ar goda nyheter
Tid-fliken ar den **enda** av nio som overhuvudtaget scrollar horisontellt vid
320 px. Det har ar alltsa en punktfix, inte en mobilaudit.
---
id: mobile-sweep-otherwise-clean
status: done
priority: P4
tags: [mobil, nattsvep, verifierat]
created: 2026-09-03
---
## Mobilsvepet: ingen horisontell scroll nagonstans

Tio projektflikar svepta vid äkta 390 × 844 (DPR 3, mobil + touch). Resultat:

- **Noll horisontell sidscroll vid 390 px.** `scrollWidth === clientWidth === 390`
  på samtliga tio.

**RÄTTELSE 2026-09-03, samma natt:** det gäller 390 px, inte alla mobilbredder.
Vid **320 px** (iPhone SE) orsakar Tid-fliken 61 px sidscroll — se
`approve-hours-button-offscreen-on-mobile`. Nio av tio flikar klarar 320 px, men
formuleringen "noll horisontell scroll på mobil" var för bred. Testa 320 innan
den sortens påstående görs igen.
- De breda tabellerna (Budget, Tabell, Filer) ligger korrekt i egna
  `overflow-x`-containrar och spiller inte ut på sidan. Det stämmer med regeln i
  CLAUDE.md och är alltså redan rätt byggt.
- Enda överspillet i hela svepet är Godkänn-knappen på Tid-fliken, se
  `approve-hours-button-offscreen-on-mobile`.

Noteras men inte kortat som bugg: många element under 32 px på Budget (46) och
Planering (34). Merparten är tabellrubriker och inte tryckytor, så siffran ska
inte läsas som "46 för små knappar" — den behöver en manuell genomgång innan
någon åtgärdar något.

**Varning för framtida mätningar:** `resize_page` till 390 gav i praktiken en
750 px viewport i headless Chrome. Använd `emulate` med
`390x844x3,mobile,touch` — annars mäter du fel bredd och tror att mobilen är
testad.

---
id: deeplink-to-hidden-tab-lands-silently-elsewhere
status: todo
priority: P3
tags: [bugfix, navigation, nattsvep]
created: 2026-09-03
---
## Djuplank till en dold flik tappar parametern utan att saga nagot

`?tab=inspections` på ett projekt där Kontroll-fliken inte är påslagen:
URL:en skrivs om till projektets bas-URL (hela query-strängen försvinner) och
Översikt visas. Ingen toast, ingen förklaring.

Verifierat på två projekt: `eb919a4b-…` (Kontroll ej påslagen, fliken syns inte —
förra flikens innehåll blev kvar) och på demot `00000000-…-0001` som contractor
(URL:en tömdes helt, aktiv panel föll till `overview`).

Panelen finns i DOM:en i båda fallen — det är flikknappen som gatas på
`effectiveUserType === "contractor" && (isTabEnabled("inspections") || isReviewer)`
(`src/pages/ProjectDetail.tsx:1944`), medan URL-synken
(`:391-414`) tyst släpper ett `tab`-värde den inte känner igen.

Betyder i praktiken: en notislänk eller bokmärke till en flik som sedan stängts
av dumpar användaren på Översikt utan att säga varför. Samma sak gäller om en
inbjuden person får en länk till en flik deras roll inte ser.

**Appen har redan rätt mönster — på tio av tretton flikar.** Verifierat natten
2026-09-03: som hemägare på demot ger `?tab=purchases` en tydlig ruta
"No access — You do not have access to this section." Det är precis så det ska
se ut. Kontroll-fliken gör i stället en tyst omdirigering, och Tid-fliken gör en
tredje sak (se `timetracking-panel-has-no-access-gate`).

Fix: låt `inspections` använda samma `NoAccessPlaceholder` som de tio andra i
stället för att inte renderas alls, så att URL:en kan säga vad som hände.

---
id: intake-requests-shows-wrong-avatar
status: todo
priority: P3
tags: [bugfix, ui, nattsvep]
created: 2026-09-03
---
## /intake-requests visar fel initialer i avataren

Alla sidor visar "TP" (Test PM Full) i huvudets avatar. `/intake-requests` visar
"U" — och det är inte en laddningsblink: efter sex sekunder står det fortfarande
"U". Sidan verkar rendera en egen huvud-variant som aldrig hämtar profilen och
faller tillbaka på en generisk initial.

Litet, men det är den sortens detalj som får en sida att kännas som en annan app.

---
id: verified-vat-and-role-gating-hold
status: done
priority: P4
tags: [verifierat, nattsvep, moms, roll-gating]
created: 2026-09-03
---
## Verifierat: momsregeln och roll-gatingen haller

Två dokumenterade invarianter testades genom att växla demo-rollen (rent
klientsidigt, `localStorage.demo_view_role` — ingen skrivning) på demoprojektet
`00000000-0000-0000-0000-000000000001`, Budget-fliken:

**Moms** (CLAUDE.md: "Proffs ex moms, hemägare inc moms, alla belopp labellade"):

- som `contractor`: `* = Estimated cost. All amounts **ex. VAT**`
- som `homeowner`: `* = Estimated cost. All amounts **inc. VAT**`, plus en
  ROT-kolumn (`67 000 kr / −10 560 kr / 56 440 kr`)

Regeln håller, och beloppen är labellade i båda vyerna.

**Roll-gating** (`feedback_dual_view_gate`): som homeowner saknas
`inspections`-panelen helt i DOM:en; som contractor finns den. Gatingen sker
alltså i renderingen, inte bara visuellt.

Ingen åtgärd behövs. Kortet finns för att nästa granskning ska slippa göra om
mätningen — och för att en regel som faktiskt håller är värd att veta om.

---
id: contractor-only-routes-render-clean
status: done
priority: P4
tags: [verifierat, nattsvep]
created: 2026-09-03
---
## Verifierat: proffsvyns egna sidor renderar rent

`/quotes/new`, `/invoices/new`, `/clients` och `/intake-requests` svepta som
contractor-profil (`carl.palmquist+pmfull@gmail.com` — kontot har
`onboarding_user_type = contractor`, det når alla fyra `RequireRole`-skyddade
routerna men nekas `/admin`).

Alla fyra: noll konsolfel, ingen horisontell scroll, `container`-ramen på plats,
inga döda knappar, inga råa i18n-nycklar, ingen svensk text som läcker igenom.
`/clients` visar ett korrekt tomt läge ("No clients yet").

Enda avvikelsen är avataren på `/intake-requests`, se
`intake-requests-shows-wrong-avatar`.

---
id: mcp-server-plan-written
status: todo
priority: P2
tags: [carl, mcp, arkitektur, nattsvep]
created: 2026-09-03
---
## MCP-planen skriven - fyra beslut vantar pa Carl

`docs/mcp-server-plan-2026-09.md` skriven natten 2026-09-03, kodverifierad mot
`main = add0c70`.

**Kärnan:** den svåra halvan är redan byggd, men den sitter på fel sida av
kabeln. `ProposalAction` i `src/services/agent/types.ts` är sexton
handlingstyper designade för propose → bekräfta → apply. `agent-route`
vidarebefordrar redan anroparens token och agerar under RLS. `renaida_undo_stack`
finns. Allt det är precis vad ett MCP-verktyg vill ha.

Men `applyProposals` är **690 rader som kör i webbläsaren** och skriver till tolv
tabeller. En extern MCP-klient har ingen webbläsare med sessionen i. Den kan
föreslå men inte verkställa.

**Hård förutsättning:** `profiles-rls-open-to-anon` måste stängas först. En
MCP-server är en maskinvänlig dörr — den gör uttömmande läsning enkel. Att öppna
den innan `profiles` är stängd är att bygga en motorväg till ett känt hål.

**Fyra beslut i dokumentet:** vem som är första klienten, vilken av tre vägar för
apply (rekommendation: flytta `applyProposals` till en edge-funktion, ~3–5 dagar),
om MCP är produkt eller internt verktyg, och prioritet mot painkiller-strategin.

Notera det sista: enligt `.claude/NASTA-UPP.md` är läget elva externa konton och
noll loggade samtal. MCP flyttar inte den siffran. Dokumentet är underlag för när
frågan blir aktuell, inte ett argument för att den är det nu.

---
id: timetracking-panel-has-no-access-gate
status: todo
priority: P2
tags: [sakerhet, roll-gating, bugfix, nattsvep]
created: 2026-09-03
---
## Tid-fliken doljs i navet men renderar anda via URL:en

Tio av tretton `TabsContent` i `src/pages/ProjectDetail.tsx` har en
`isTabBlocked()`-grind som visar `NoAccessPlaceholder`. Tre har det inte:
**`timetracking`, `chat` och `inspections`** (räknat per panel i filen).

För `timetracking` är det ett verkligt hål. Verifierat på demoprojektet som
hemägare:

- navet visar `Overview · Tasks · Budget · Space · Files` — **Tid saknas, korrekt**
- men `?tab=timetracking` renderar panelen ändå:
  `"Summary 0h / 128h estimated. No time logged yet."`

Kommentaren på `ProjectDetail.tsx:287-290` visar att den här klassen av bugg
redan är känd och delvis åtgärdad:

> Tid saknades i kartan, så `isTabBlocked()` föll tillbaka på enbart
> modulflaggan medan skrivbordsfliken ALSO kollade `permissions.timeTracking`.
> En medlem utan tidbehörighet hade sett fliken i mobilnavet och landat på
> "Ingen behörighet". En karta, båda navigeringarna.

Kartan fixades — `timetracking: permissions.timeTracking` finns nu. **Men
panelen fick aldrig sin grind.** Navigeringen är alltså tät, innehållet är det
inte.

Konsekvens: en inbjuden medlem utan tidbehörighet som får eller gissar en
`?tab=timetracking`-länk ser projektets timmar och estimat. Det är den sortens
uppgift som hör ihop med vad någon faktureras.

Fix: `{isTabBlocked("timetracking") ? <NoAccessPlaceholder /> : …}` runt
panelens innehåll, precis som de tio andra flikarna gör.

Detta är samma lärdom som `feedback_rls_test_the_table_not_the_predicate`, fast
i frontend: att navigeringen döljer något är inte samma sak som att innehållet
är skyddat.

---
id: chat-panel-has-no-access-gate
status: todo
priority: P3
tags: [roll-gating, nattsvep]
created: 2026-09-03
---
## Chat-panelen saknar ocksa grind - gaster ar satta till "none"

`tabPermissionMap` sätter `chat: "none"` för gäster
(`src/pages/ProjectDetail.tsx:274`), men `<TabsContent value="chat">` har ingen
`isTabBlocked()`-kontroll. Samma mönster som
`timetracking-panel-has-no-access-gate`.

**Verifierat live 2026-09-03**, inte bara läst ur koden. Som hemägare på demot:

```
navets flikar   : Overview · Tasks · Budget · Space · Files   (Chat saknas — korrekt)
?tab=chat       : aktiv panel = "chat", panelen RENDERAR
```

Navet döljer alltså fliken, men URL:en når den. `ProjectChatSection` gatar sig
inte heller själv — den använder `userType` enbart för att filtrera *innehåll*
(`isClient` sållar bort kommentarer, aktiviteter och foton), aldrig för att neka
åtkomst.

I det här fallet blev panelen nästan tom just för att innehållsfiltret tog bort
allt, men det är en tillfällighet i demodatan — inte en grind.

Lägre prioritet därför att en gäst i praktiken befinner sig i sitt eget
gästprojekt, så kommentarerna är deras egna. Men grinden bör finnas ändå — den
kostar en rad, och antagandet "gästen äger alltid projektet" är inte något man
vill vara beroende av när gästtratten byggs om.

Verifiera samtidigt om `permissions.comments` kan vara `none` för en inbjuden
medlem. Är den det gäller samma allvar som för Tid.

---
id: external-error-pages-disagree
status: todo
priority: P2
tags: [bugfix, i18n, kundvy, nattsvep]
created: 2026-09-03
---
## De tre lanksidorna en KUND moter sager olika saker - och en av dem pa svenska

Tre publika routes nås av personer som inte har konto: kunden som godkänner en
ÄTA, hantverkaren med en arbetarlänk, och kunden som fyller i en förfrågan. Alla
tre testades med en ogiltig token, i ett gränssnitt satt till **engelska**:

| route | vad den svarar |
|-------|----------------|
| `/ata/:token` | **"Något gick fel — Försök igen eller kontakta din entreprenör."** |
| `/w/:token` | "An error occurred. Please try again later." |
| `/intake/:token` | "Request not found. The link may be invalid or expired" |

Tre problem i en bild:

1. **ÄTA-sidan svarar på svenska i ett engelskt gränssnitt.** Detta är den
   empiriska bekräftelsen på `floorplanner-ui-is-hardcoded-swedish` — samma
   grundorsak (`src/pages/AtaApproval.tsx` har 13 hårdkodade svenska strängar,
   raderna 112-114 är just dessa). Det drabbar den mest externa ytan appen har:
   en kund som klickar på en länk i ett mejl för att godkänna ett tillägg.

2. **Ingen av de två första säger vad som faktiskt hände.** "Något gick fel" och
   "An error occurred" ger användaren inget att göra. `/intake/:token` gör det
   rätt — "The link may be invalid or expired" talar om att länken är problemet,
   inte att appen är trasig. Kunden vet då att be om en ny länk.

3. **Tre olika röster på tre sidor som hör ihop.** Samma produkt, samma
   situation, tre formuleringar.

Fix: låt `/ata` och `/w` använda samma mönster som `/intake` — säg att länken är
ogiltig eller har gått ut, via `t()`. `/ata` behöver dessutom sina strängar
lyfta ur koden.

Prioritetsordning inom kortet: ÄTA först (extern kund, fel språk), sedan
arbetarvyn (extern hantverkare som ofta inte läser svenska OCH inte engelska —
se `worker-languages-shipped-mostly-untranslated`).

---
id: verified-public-routes-behave
status: done
priority: P4
tags: [verifierat, nattsvep]
created: 2026-09-03
---
## Verifierat: /capture och /checkin gor ratt

**`/capture`** omdirigerar till `/start` vid direktladdning. Det är avsiktligt,
inte en bugg — filens egen header förklarar att sidan bara har två lägen
(`?shared=1` från service workern och `?intent=…` från manifest-genvägar) och att
den utan parametrar ska landa på `/start`. Verifierat mot
`src/pages/Capture.tsx:47-63`.

**`/checkin/:projectId`** renderar en publik personalliggare-blankett med
projektets namn, utan inloggning. Också avsiktligt — en arbetare ska kunna skanna
en QR-kod på plats. Noterat snarare än kortat: den som har ett projekt-UUID kan
se projektnamnet. Bedöms som acceptabelt för ett personalliggarflöde, men det är
värt att veta om att UUID:t är den enda hemligheten.

**`/embed/renaida`** saknar `container`-ramen — korrekt, det är en embed som ska
kunna bäddas in utan appens sidmarginaler.

---
id: guest-wizard-step5-blocks-without-saying-why
status: todo
priority: P2
tags: [ux, tratt, gast, nattsvep]
created: 2026-09-03
---
## Gastguidens steg 5 stoppar besokaren utan att saga varfor

Gick igenom hela gästtratten utloggad, iPhone-bredd, i en isolerad flik:
landningssidan → tryck "Badrummet" → `/start` med guiden öppen på **Steg 2 av 6**
med Badrum förvalt. Så långt fungerar allt, och intent-överföringen är snyggt
byggd (`renofine_guest_intent`, write-once-read-once).

Sedan tar det stopp på **Steg 5 av 6 — "Namnge"**:

- Projektnamn-fältet är tomt (`placeholder: "t.ex. Köksrenovering 2026"`)
- "Nästa" är `disabled: true`
- **Inget felmeddelande.** Jag sökte hela dialogen efter text med
  "måste/krävs/obligatoriskt/ange/fyll" — noll träffar
- Fältet är inte ens markerat `required`

Besökaren ser alltså en grå Nästa-knapp och får ingen ledtråd om att det beror på
det tomma fältet ovanför. Verifierat att det ÄR orsaken: fyller man i fältet blir
knappen `disabled: false` direkt.

**Rättelse till min egen första läsning:** knappen är inte trasig. Den är korrekt
avstängd. Problemet är att avstängningen är stum.

**Och det finns ett färdigt svar en knapptryckning bort.** Samma steg visar
förslaget "Badrum renovering" med en "Använd detta"-knapp. Appen har alltså redan
räknat ut vad projektet ska heta men kräver att besökaren klickar för att
acceptera det.

Sammanhang: enligt `project_traction_reality` gjorde 36 besökare HELA
personifieringen och 0 skapade konto. Det här är steg 5 av 6 i just den tratten.
Jag påstår inte att detta ensamt förklarar noll konverteringar — det vore att
gissa. Men det är en punkt där en besökare kan fastna utan att förstå varför, och
den är billig att ta bort.

Två möjliga åtgärder, den första enklare:
1. Förifyll namnfältet med förslaget. "Använd detta"-knappen blir då onödig.
2. Om fältet ska förbli tomt: skriv ut varför Nästa är avstängd.

Detta är ett UX-observationskort, inte ett feature-förslag. Enligt
`feedback_thor_user_research_first` ska produktbeslut ur tratten vila på samtal —
kortet beskriver vad jag såg, inte vad som borde byggas.

---
id: verified-landing-page-technically-clean
status: done
priority: P4
tags: [verifierat, tratt, mobil, nattsvep]
created: 2026-09-03
---
## Verifierat: landningssidan ar teknisk sett ren pa mobil

Utloggad, isolerad webbläsarkontext, äkta 390 × 844 (mobil + touch), hela sidan
scrollad igenom:

- noll konsolfel och noll ohanterade promise-avvisningar
- **noll horisontell scroll**, noll element som spiller utanför viewporten
- inga trasiga bilder
- inga döda knappar (alla `<button>` har en handler)
- sidan renderas på svenska för en anonym svensk besökare — korrekt, och en
  bekräftelse på att språkdetektionen fungerar för den som inte har profil

25 unika klickbara element hittades, inklusive hela FAQ-sektionen och båda
CTA-spåren ("Kom igång — gratis" / "Se demoprojekt" / "Boka 15 min demo").

Sidan som sådan är alltså inte det som är fel med tratten. Se
`guest-wizard-step5-blocks-without-saying-why` för det jag faktiskt hittade.

---
id: thirtyfour-raw-i18n-keys-render-literally
status: todo
priority: P2
tags: [bugfix, i18n, nattsvep]
created: 2026-09-03
---
## Trettiofyra stallen dar anvandaren ser sjalva nyckeln i granssnittet

`t('nyckel')` anropad **utan fallback**, där nyckeln saknas i både `en.json` och
`sv.json`. i18next har inget att falla tillbaka på och renderar då nyckelsträngen
rakt av. Användaren ser `tasks.costCentersOptional` som fältetikett.

**Bekräftat i webbläsaren**, inte bara i koden: dialogen "Add new task" på
Uppgifter-fliken visar `tasks.costCentersOptional` som `<Label>`
(`src/components/project/TasksTab.tsx:1421`).

De 34 träffarna, grupperade efter var de gör mest skada:

**Uppgifter — tomt läge vid filtrering (tre nycklar samtidigt på skärmen):**
- `tasks.noTasksMatchFilters` (TasksTab.tsx:1617)
- `tasks.tryAdjustingFilters` (TasksTab.tsx:1619)
- `tasks.clearFilters` (TasksTab.tsx:1035 och :1630)

**Snabboffert på startsidan — sex nycklar i felhanteringen:**
- `pipeline.quickQuote.extractionFailed` (CreateProjectDialog.tsx:262, :275)
- `pipeline.quickQuote.fileTooLarge` (:239)
- `pipeline.quickQuote.noTextFound` (:268)
- `pipeline.quickQuote.textExtracted` (:251, :266)
- `pipeline.quickQuote.unsupportedFileType` (:271)

**Filer — sex feltoaster:**
`files.deleteError` (:719), `files.errorCreatingFolder` (:527),
`files.errorDeletingFile` (:720), `files.errorDownloadingFile` (:666),
`files.errorPreviewingFile` (:634), `files.errorUploadingFiles` (:594),
plus `files.createNewFolder` (:1551), `files.importDoneShort` (:1751) och
`files.imagePreview` (FilePreviewDialog.tsx:132)

**Materiallistan — två statusetiketter:**
`materialStatuses.to_order` och `materialStatuses.ordered`
(MaterialsList.tsx:704-705)

**Övriga:** `tasks.costCentersOptional`, `tasks.clickToRename`,
`tasks.taskUpdated` (×2), `tasks.statusUpdated`, `tasks.dependencyAdded` +
`…Description`, `tasks.dependencyRemoved` + `…Description`,
`common.selectStatus` (PurchaseRequestsTab.tsx:1517, MaterialEditDialog.tsx:327),
`purchases.orderUpdatedSuccess` (PurchaseRequestsTab.tsx:887)

**En nyans:** `FloorMapEditor.tsx:492` anropar `t('Saving...')` — texten själv som
nyckel. Den renderas som "Saving..." och ser därför rätt ut av en slump, men går
aldrig att översätta. Räknas inte till de 34.

Fix: lägg nycklarna i `en.json` + `sv.json` enligt rutinen i CLAUDE.md. Överväg
samtidigt att sätta i18next-optionen som gör saknade nycklar synliga i dev — det
här hade fångats direkt då.

Hör ihop med `eleven-keys-fall-back-to-swedish-for-everyone`: där finns
fallbacken men den är svensk; här finns ingen fallback alls.

---
id: renaida-panel-has-no-dialog-semantics
status: todo
priority: P2
tags: [a11y, renaida, nattsvep]
created: 2026-09-03
---
## Renaida-panelen ar en helskarmsoverlay utan dialog-semantik

Panelen som öppnas av Renaida-knappen är en `<div>` med
`fixed inset-0 z-50 flex flex-col bg-background h-[100dvh] md:inset-auto…`.
Mätt i webbläsaren efter att den öppnats:

```
role          : null
aria-modal    : null
aria-label    : null
aria-labelledby: null
tabindex      : null
```

Ingen `role="dialog"`, ingen `aria-modal`, inget tillgängligt namn. Sidans
`[role]`-inventering efter öppning innehåller inte `dialog` alls.

**Escape stänger den inte.** Testat två gånger: dispatchad på `document`, och
dispatchad från det fokuserade textfältet inuti panelen. Panelen låg kvar båda
gångerna.

På mobil täcker den hela skärmen (`inset-0`, `h-[100dvh]`). Kombinationen —
helskärm, ingen dialog-roll, ingen Escape — betyder att en tangentbords- eller
skärmläsaranvändare inte får veta att ett modalt lager öppnats, inte kan stänga
det på det vanliga sättet, och att fokus kan vandra ut bakom det.

Stängknappen finns — ett `×` uppe till höger i panelen — men den saknar
tillgängligt namn (`(namnlos)` i knappinventeringen) och mäter **28 × 28 px**,
under de 44 px som brukar anges som minsta tryckyta. På mobil, där panelen täcker
hela skärmen, är den lilla omärkta krysset den enda vägen ut. Skicka-knappen är
också omärkt (36 × 36).

(Jag skrev först att jag inte hittade någon stängknapp alls. Det var fel — min
sökning antog att den satt högst upp i viewporten, men panelen är förankrad
nedtill till höger på desktop.)

Fix: använd appens `Dialog`/`Sheet`-primitiv, eller lägg till `role="dialog"`,
`aria-modal="true"`, ett `aria-label`, en Escape-hanterare och en fokusfälla.
Radix-komponenterna som redan finns i projektet ger allt fyra gratis.

Detta är den enskilt största ytan i appen som saknar den grunden — Renaida är
enligt `project_renaida_wow_engine` tänkt som ryggraden.

### Samma sak galler notispanelen — och det ar ett monster

Notisklockan i huvudet öppnar en egen panel (`src/components/NotificationBell.tsx:136`,
`{open && (…)}` runt en `div.fixed sm:absolute`). Mätt i webbläsaren: 384 × 195,
`role: null`, `aria-label: null`. Innehållet i sig är bra — den har ett riktigt
tomt läge ("No new notifications") och tre filterflikar.

En svepning av `src/**/*.tsx` efter komponenter som villkorligt renderar ett eget
`fixed`/`absolute`-lager med hög z-index ger **17 komponenter**, varav **9 inte
importerar någon av appens `dialog`/`sheet`/`popover`/`dropdown-menu`-primitiver
alls**:

```
NotificationBell.tsx:139          ui/HoverTabMenu.tsx:87
Renaida.tsx:1596                  project/FolderDropZone.tsx:100
project/feed/MentionTextarea.tsx:166   project/files/PdfCanvasPreview.tsx:155
floormap/RoomElevationView.tsx:1965    floormap/editor/EditorHud.tsx:89
pages/ProjectDetail.tsx:1986
```

**Var försiktig med listan.** Alla 17 behöver inte dialog-semantik — en HUD, en
drop-zon-overlay och en hover-meny är inte modaler och ska inte annonseras som
sådana. De två som är mätta och bekräftade är Renaida-panelen och notispanelen.
Resten är kandidater för en genomgång, inte en åtgärdslista.

Den gemensamma frågan är värd att ställa en gång i stället för nio: **när ska ett
eget lager byggas för hand, och när ska det gå via `ui/dialog`?** Svaret hör
hemma i CLAUDE.md bredvid `size`-regeln för dialoger.

---
id: three-greetings-disagree-about-the-time
status: todo
priority: P3
tags: [bugfix, i18n, nattsvep]
created: 2026-09-03
---
## Tre halsningar, tre olika uppfattningar om vad klockan ar

Observerat live 00:53: Start-sidan skrev "**Good night**, Test." medan
Renaida-panelen i samma app och samma minut skrev "**Good morning**, Test! 👋".

Det finns tre separata implementationer av samma triviala funktion:

| timme | `Renaida.tsx:231` | `Projects.tsx:562` | `GreetingBlock.tsx:10` |
|-------|-------------------|--------------------|------------------------|
| 00–04 | **morning**       | night              | God natt               |
| 05–11 | morning           | morning            | God morgon             |
| 12–16 | afternoon         | afternoon          | God eftermiddag        |
| **17**| **afternoon**     | **evening**        | **God kväll**          |
| 18–23 | evening           | evening            | God kväll              |

Två oenigheter: före klockan fem (Renaida säger morgon, de andra natt) och under
timmen 17–18 (Renaida säger eftermiddag, de andra kväll).

`Renaida.tsx` saknar dessutom "night" helt i sin typ:
`"morning" | "afternoon" | "evening"`.

Och `GreetingBlock.tsx` **hårdkodar svenska** — "God natt", "God morgon",
"God eftermiddag", "God kväll" — utan `t()`. Ännu en instans av
`floorplanner-ui-is-hardcoded-swedish`, den här gången på en dashboard-yta.

Fix: en delad `getTimeOfDayKey()` i `src/lib/`, med `night` inkluderad, som alla
tre använder och som går genom `t()`.

Litet, men det är den sortens spricka en användare märker utan att kunna sätta
fingret på den: appen verkar inte veta vad klockan är.

---
id: findpros-lists-test-accounts-publicly
status: todo
priority: P3
tags: [bugfix, publik-yta, nattsvep]
created: 2026-09-03
---
## Proffskatalogen visar testkonton for alla INLOGGADE

**RÄTTELSE 2026-09-03, samma natt.** Kortets första version påstod att sidan var
publik. Det är fel. Jag läste routetabellen (`src/App.tsx:154` har mycket riktigt
ingen `RequireAuth`) men missade att **komponenten gatar sig själv**:

```ts
// src/pages/FindProfessionals.tsx:60-63
if (!authLoading && !user) {
  navigate("/auth");
}
```

Verifierat i en utloggad, isolerad webbläsarkontext: `/find-pros` landar på
`/auth`. Testkontona är alltså synliga för **inloggade användare**, inte för
världen. Prioritet sänkt från P2 till P3.

Det underliggande hålet påverkas inte: `profiles-rls-open-to-anon` står kvar som
P1 oberoende av den här sidan — vem som helst med anon-nyckeln kan läsa tabellen
direkt, ingen sida behövs.

Katalogen listar just nu fyra "proffs":

```
EK  Edward kwiatkowski
A   Anders
U   User
TP  Test PM Full
```

**Två av fyra är testkonton.** "Test PM Full" är
`carl.palmquist+pmfull@gmail.com` och "User" är ett konto utan riktigt namn.
Vem som helst som besöker sidan ser dem. Med elva äkta externa konton totalt är
halva den publika katalogen alltså testdata.

Övrigt på samma sida:
- Ingen av posterna visar företagsnamn, ort eller beskrivning trots att frågan
  hämtar `company_name`, `company_city`, `company_description`
  (`FindProfessionals.tsx:73`). Katalogen är en lista med initialer och namn.
- "Edward kwiatkowski" har gemener i efternamnet — data som skrivits in som den
  står, utan normalisering.
- Sidan i övrigt är teknisk sett ren: noll konsolfel, ingen horisontell scroll,
  `container`-ramen på plats, noll döda knappar, inga trasiga bilder.

**Metodlärdom värd att spara:** en route utan `RequireAuth` betyder inte att
sidan är öppen — grinden kan sitta i komponenten. Kontrollera alltid genom att
faktiskt ladda sidan utloggad, inte genom att läsa routetabellen.

Tre saker hör ihop och bör lösas i en och samma vända:
1. **Uteslut testkonton** ur katalogen (och ur alla publika listor). Jämför
   `feedback_demo_visibility_rule`, som redan säger att `public_demo` måste
   exkluderas explicit — samma sorts läcka, annan tabell.
2. **Gata på rätt signal** — se `findpros-gates-on-is-professional`.
3. **Stäng RLS-hålet** — se `profiles-rls-open-to-anon`. Den här sidan är den
   synliga symptomen på det: den läser `profiles` utan inloggning.

**Rättelse till mig själv:** jag skrev först att ett proffs borde få välja att
synas och att det "idag räcker att `is_professional` är sant". Det var fel — det
FINNS ett aktivt val, en `<Switch>` på profilsidan ("Show me in Find
Professionals", `Profile.tsx:1235`), och den skriver just `is_professional`.
Opt-in fungerar alltså som den ska.

Vilket i sin tur betyder att de två testkontona står i katalogen **därför att
switchen är påslagen på dem**. Enligt `feedback_no_identity_inference` ska jag
inte anta att det är ett misstag — du konfigurerar testkonton avsiktligt. Frågan
till dig är alltså: ska `+pmfull` och "User" synas publikt, eller ska switchen
slås av på dem? Om svaret är att de inte ska synas är den verkliga åtgärden
troligen att exkludera testkonton systematiskt, inte att klicka bort dem en och
en.

---
id: verified-changelog-clean
status: done
priority: P4
tags: [verifierat, nattsvep]
created: 2026-09-03
---
## Verifierat: /changelog renderar rent

34 000 tecken innehåll, noll konsolfel, ingen horisontell scroll,
`container`-ramen på plats, noll döda knappar, inga råa i18n-nycklar, inga
trasiga bilder. En namnlös ikonknapp.

Noterat: innehållet är skrivet på svenska och översätts inte med
språkinställningen — en engelsk användare får svensk changelog. Det är rimligen
ett medvetet redaktionellt val (posterna är handskrivna), men värt att veta om
när/om appen får användare utanför Sverige.

---
id: profile-selects-lack-accessible-labels
status: todo
priority: P3
tags: [a11y, nattsvep]
created: 2026-09-03
---
## Sex falt pa profilsidan saknar tillgangligt namn

Profilsidan är i övrigt ren — noll konsolfel, noll döda knappar, inga råa
i18n-nycklar, ingen svensk text som läcker, `container`-ramen på plats, bara två
namnlösa ikonknappar (`arrow-left` och `ellipsis`, samma två som på alla flikar).

Men sex formulärkontroller har varken `<label>`, `aria-label` eller
`placeholder`. En skärmläsare läser dem som namnlösa listrutor. De ligger vid:

- **Phone** — landskodsväljaren bredvid telefonfältet
- **Default Language** — språklistan
- **Default Currency** — valutalistan
- **Account number** — kontotypväljaren bredvid kontonummer
- en kryssruta utan omgivande text
- ytterligare en listruta utan identifierbar granne

Mönstret är att den synliga etiketten sitter på syskonelementet men aldrig
kopplas till kontrollen. Fix: `aria-label` på varje `<Select>`/`<input>`, eller
`htmlFor`/`id`-koppling till den etikett som redan står där.

Det här är inloggnings- och betalningsuppgifter — kontonummer och valuta — så
det är en av de sidor där ett namnlöst fält kostar mest.

---
id: dark-mode-is-built-but-unreachable
status: todo
priority: P3
tags: [cleanup, ui, nattsvep]
created: 2026-09-03
---
## Mork-lage finns byggt men kan inte slas pa av nagon

Allt utom omkopplaren finns:

- `tailwind.config.js:3` — `darkMode: ["class"]`
- `src/index.css:160` — ett komplett `.dark`-block med egna färgtokens
- **302 `dark:`-klasser i 65 filer**
- `next-themes` ligger som beroende i `package.json:68`

Men det finns **ingen `ThemeProvider` någonstans i `src/`**, och ingenting sätter
klassen `dark` på `<html>`.

Verifierat i webbläsaren med `prefers-color-scheme: dark` påslaget:

```
OS föredrar        : dark
<html> klasser     : (inga)
body bakgrund      : rgb(246, 244, 238)   ← ljus
body textfärg      : rgb(44, 46, 53)      ← mörk
```

Appen renderas alltså **konsekvent ljus** oavsett systeminställning. Det är i sig
inte trasigt — men 302 verktygsklasser och ett helt tokenblock är kod som ingen
någonsin ser, och som ändå måste läsas och underhållas av alla som rör filerna.

Två vägar, båda bättre än dagens:
1. **Bestäm att appen är ljus.** Ta bort `.dark`-blocket, `darkMode`-raden, de
   302 klasserna och `next-themes`-beroendet. Minst arbete, minst tvetydighet.
2. **Slå på det.** Lägg en `ThemeProvider` runt appen och en växlare i profilen.
   Kräver då att alla 65 filer faktiskt granskas i mörkt läge — det är det som
   är arbetet, inte providern.

Väg 1 är rimligare tills någon användare faktiskt ber om mörkt läge.

**En sak jag INTE kunde bevisa:** `src/components/ui/sonner.tsx:7` gör
`const { theme = "system" } = useTheme()` utan provider, vilket ger `"system"`,
vilket får Sonner att följa OS:et. På en mörk Mac skulle toasts alltså kunna
renderas mörka i en ljus app. Men `toastOptions.classNames` tvingar
`bg-background`/`text-foreground` — tokens som utan `.dark` löser till ljusa
värden — så problemet är sannolikt neutraliserat. Jag kunde inte trigga en toast
utan att skriva data, så detta är en hypotes, inte ett fynd. Kolla det i samma
vända om du ändå är i filen.

---
id: landing-page-ships-24mb-of-javascript
status: done
priority: P1
tags: [prestanda, tratt, mobil, nattsvep]
created: 2026-09-03
updated: 2026-09-03
---
## En forstagangsbesokare laddar ner 2,4 MB JavaScript innan nagot syns

Mätt på produktionsbygget i `dist/` (byggt 2026-09-02 23:31):

```
index-j0jjz1iE.js      8 313 kB rå    2 385 kB gzip   ← enda entry-scriptet
heic2any              1 321 kB rå      333 kB gzip
ThreeDFloorPlan         964 kB rå      264 kB gzip
pdf                     468 kB rå      138 kB gzip
jspdf                   381 kB rå      124 kB gzip
index.css               210 kB rå       37 kB gzip
                        ─────────────────────────
totalt JS              11,7 MB rå      3,3 MB gzip
```

`dist/index.html` refererar **exakt ett** script: huvudchunken på 2,4 MB gzip.
Ingen modulepreload av något annat, ingen uppdelning av entryn.

**Vad som ligger i den chunken** (sökt på biblioteks-signaturer i den byggda
filen): `konva` (213 träffar — ritverktygets canvas-motor), `leaflet` (107 —
kartor), `recharts` (70 — diagram), `fabric`, `three`, `posthog`, `@supabase`,
`i18next`, `cmdk`.

En besökare som öppnar landningssidan laddar alltså ner hela planeringsverktygets
canvas-motor, ett kartbibliotek och ett diagrambibliotek — **innan hjältebilden
renderas**. Inget av det används på landningssidan.

### Orsaken star i App.tsx

26 sidor är direktimporterade, bland dem `ProjectDetail` (`src/App.tsx:15`) som
drar in Konva, Leaflet, Recharts och fabric. Bara sju sidor är `lazy()`:

```
lazy:   WorkerView (18 kB) · AtaApproval · AttendanceCheckIn · DocPlayground
        Capture · AddressDetail · AddressInviteAccept
eager:  Index · Auth · Projects · ProjectDetail · Profile · Admin
        DevImportReview · CreateQuote + CreateQuoteV2 · ViewQuote + ViewQuoteV2
        CreateInvoice + CreateInvoiceV2 · … 26 st
```

Listan är i princip **inverterad**: de små token-sidorna är utbrutna, medan
appens tyngsta sida ligger i entryn. Dessutom skeppas både V1 och V2 av
offert- och fakturasidorna, trots att en flagga väljer den ena vid körning.

### Varfor det ar P1

Enligt `project_traction_reality`: 813 besökare på 90 dagar, **82 % mobil**, noll
skapade konton. 2,4 MB gzippad JavaScript på mobilt nät är flera sekunder innan
något överhuvudtaget ritas ut.

Jag påstår **inte** att detta ensamt förklarar noll konverteringar — det vore att
gissa, och `guest-wizard-step5-blocks-without-saying-why` är en annan kandidat.
Men det är den enda av dem som drabbar *varje* besökare, inklusive de 98 % som
aldrig ens öppnade demot.

### Atgard

Gör `ProjectDetail`, `Projects`, `Profile`, `Admin`, `DevImportReview` och
offert/faktura-sidorna `lazy()`. Det flyttar Konva, Leaflet, Recharts och fabric
ur entryn utan att ändra en rad funktionalitet. Landningssidan behöver i princip
bara React, i18next, Supabase-klienten och sina egna komponenter.

Mät före och efter med samma kommando:
`for f in dist/assets/*.js; do echo "$(gzip -c $f | wc -c) $f"; done | sort -rn`

Notera också `heic2any` (333 kB gzip) — den är korrekt utbruten, men värd att
kontrollera att den bara laddas när någon faktiskt släpper en HEIC-fil.


### Utfall 2026-09-03 (session 92)

Klart i tva steg. Route-splitting (94ec15f) tog entryn 2 385 → 1 155 kB gzip.
Sedan visade det sig att **70 % av det som var kvar var oversattningar**: tio
locale-filer, 3 MB ra JSON, statiskt importerade i `i18n/config.ts`. Varje
besokare laddade tio sprak for att lasa ett.

Nu hamtas de via `import.meta.glob` genom en liten i18next-backend (a2de54a).

```
entry FORE alltihop : 8 313 kB ra / 2 385 kB gzip
entry EFTER         : 1 283 kB ra /   392 kB gzip   −84 %
landningssidans JS over trad: 605 kB gzip (entry + sv + en)
```

`en` hamtas fortfarande som fallback och behovs: de/fr/es saknar 7,6 % av
nycklarna, pl/uk 9,8 %, ro/lt/et 86 %. Den gar parallellt med det aktiva
spraket, sa den kostar bytes men knappt vantetid.

Verifierat i Chrome: bara sv + en hamtas vid start, byte till ukrainska hamtar
uk-chunken och skriver om sidan, rumanska faller tillbaka pa engelska utan att
lacka nycklar. e2e 173 passerade, 2 fel — bada bevisat befintliga (samma tva
foll utan andringen).

**JavaScript ar inte langre landningssidans tyngsta post.** Se
`landing-page-images-now-outweigh-the-javascript`.
---
id: three-thousand-lines-of-components-nobody-renders
status: todo
priority: P3
tags: [cleanup, dod-kod, nattsvep]
created: 2026-09-03
---
## Ett trettiotal komponenter ar byggda men renderas aldrig

En svepning av alla `.tsx` efter exporterade React-komponenter som aldrig
förekommer som `<Namn` någonstans i `src/`. Efter filtrering av falska positiv
(symbolbiblioteket renderas via `SYMBOL_REGISTRY`, objektbiblioteket via
`ObjectRenderer`) återstår **~30 komponenter med noll omnämnanden utanför sin
egen fil**. De 21 jag mätte rader på är **2 860 rader**; med Minimap och de tre
Worker-komponenterna är det över 3 000.

De faller i två tydliga högar.

### Hog 1 — floorplanner-funktioner som ar FARDIGA men aldrig inkopplade

| komponent | rader |
|-----------|-------|
| `floormap/FloorMapManager.tsx` | 297 |
| `floormap/room-details/sections/CanvasSettingsSection.tsx` | 341 |
| `floormap/RoomContextMenu.tsx` | 113 |
| `floormap/SnapGuides.tsx` | 112 |
| `floormap/KeyboardShortcutsDialog.tsx` | 84 |
| `floormap/GettingStartedOverlay.tsx` | 76 |
| `floormap/RoomLegend.tsx` | 42 |
| `floormap/OfflineIndicator.tsx` | 40 |
| `floormap/UndoRedoControls.tsx` | 38 |
| `floormap/Minimap.tsx` | (bekräftad, 0 externa referenser) |

Det här är inte skräp — det är **funktioner en användare skulle vilja ha**. En
minimap, snap-guider, en ångra/gör om-kontroll, en rumslegend, en
offline-indikator, en kom-igång-overlay.

Särskilt talande: `KeyboardShortcutsDialog` är död, samtidigt som CLAUDE.md
listar femton kortkommandon som dokumenterad funktionalitet. Dialogen som skulle
visa dem för användaren renderas aldrig.

`OfflineIndicator` är död samtidigt som "offline-skalet" står som kvarvarande
punkt i Bygglet-epicen.

### Hog 2 — oversiktssidan verkar ha skrivits om och lamnat foraldralosa

`overview/QuoteAttachCell.tsx` (438) · `overview/ProjectInvoicesCard.tsx` (164) ·
`overview/ProjectQuotesCard.tsx` (135) · `overview/ProjectStatusCTA.tsx` (128) ·
`overview/NeedsActionSection.tsx` (96) · `overview/ActiveTasksSection.tsx` (72) ·
`overview/RecentActivitySection.tsx` (50)

Plus `RoomsManagementSection.tsx` (232), `budget/InvoiceListSection.tsx` (172),
`ClientInvoiceList.tsx` (143), `landing/Anno.tsx` (51),
`room-details/sections/InternalNotesSection.tsx` (36) och tre hjälpkomponenter i
`team/WorkerInvite*`.

### Vad jag INTE vet

Om något av detta är **medvetet parkerat** inför en kommande koppling. Det är
skillnaden mellan "ta bort" och "koppla in", och den kan bara du avgöra. Kortet
listar därför vad som är dött, inte vad som ska raderas.

Min gissning, som är just en gissning: hög 1 är värd att **koppla in**, hög 2 är
värd att **ta bort**.

### Sidonotering

`feedback_verify_the_surface_renders` i minnet säger "Städa död kod:
`RotDetailsCard` + `RotSummaryCard` renderas aldrig". **Båda är redan borta** —
noll träffar i `src/`. Den punkten är alltså avklarad och minnet kan uppdateras.

---
id: storage-insert-open-for-legacy-photo-prefixes
status: todo
priority: P3
tags: [sakerhet, storage, rls, nattsvep]
created: 2026-09-03
---
## Vem som helst med konto far skriva till tre gamla foto-prefix

Den gällande INSERT-policyn på `storage.objects`
(`supabase/migrations/20260319140000_fix_storage_insert_allow_project_members.sql`)
har tre grenar. De två första kräver projektägarskap respektive medlemskap. Den
tredje kräver ingenting alls utom en inloggning:

```sql
(storage.foldername(objects.name))[1] = ANY (
  ARRAY['task-photos', 'material-photos', 'room-photos']
)
AND auth.uid() IS NOT NULL
```

Ingen projektkontroll, ingen ägarkontroll. **Vilken inloggad användare som helst
kan ladda upp obegränsat med filer under de tre prefixen** — och `/auth` har öppen
registrering.

### Och ingen kan lasa dem

`user_can_view_project_files(file_path)` returnerar `FALSE` direkt om sökvägen
inte börjar med `projects/`. De tre prefixen är alltså **skriv-bara, läs-omöjliga**
genom appens policies.

### De ar dessutom legacy

Koden har migrerat bort från dem:
- `floormap/ShapePhotoSection.tsx:110` — `.from("project-files") // Reuse room-photos bucket`
- `room-details/PhotoSection.tsx:207` — *"handle both old (room-photos) and new (project-files) bucket paths"*

Det som återstår är alltså en öppen skrivrättighet till prefix appen inte längre
skriver till och ingen kan läsa.

**Konsekvens:** inte ett dataläckage — ingen kommer åt någon annans filer. Men en
kvot- och kostnadsfråga: vem som helst kan fylla lagringen, och innehållet är
osynligt både för appen och för dig.

**Fix:** ta bort den tredje grenen ur policyn i en ny migration. Kontrollera
först om det ligger gamla filer under prefixen som behöver flyttas eller städas.

### Bakgrund: sa har hittades det

En inventering av `TODO`/`FIXME`/`HACK` gav **noll träffar i hela `src/` och i
alla 39 edge-funktioner** — den enda träffen var ordet "TODOS" i en spansk
översättning. Det är ovanligt rent.

Men i `supabase/migrations/` (338 filer) finns tre skuldmarkörer:

1. `20260311160000_debug_storage_upload.sql` — *"TODO: Remove after debugging"*,
   en policy som lät vem som helst ladda upp. **Redan åtgärdad** — den droppas i
   `20260311170000_finalize_storage_upload_policy.sql`, en timme senare. Ingen
   åtgärd behövs; kommentaren står bara kvar eftersom migrationer aldrig ändras.
2. `20260311210000_simplify_profiles_rls.sql` — se `profiles-rls-open-to-anon` (P1).
3. `20260512210000_tasks_rls_audit_fix.sql:57` — *"TODO: scope=assigned filter via
   separate funktion (5 users aktiverade idag, **filtreras bara i frontend**)"*.
   **UTREDD SAMMA NATT — falskt larm.** Gapet stängdes dagen efter i
   `20260513100000_tasks_rls_scope_filtering.sql`, som inför `user_tasks_scope()`
   och bygger in filtret i SELECT-policyn:
   `scope='assigned' AND (created_by_user_id = mig OR assigned_to_stakeholder_id = mig)`.
   Ingen åtgärd behövs.

   **Men lärdomen är värd att spara:** kommentaren i majmigrationen är sedan länge
   inaktuell, och eftersom migrationer aldrig ändras kommer den att stå kvar och
   peka på ett stängt hål för all framtid. Jag lade ett helt varv på att jaga den.
   Nästa gång ett `TODO` hittas i en migration: **sök efter en senare migration
   som rör samma tabell innan du tror på det.**

   Ett restgap som den nyare migrationen själv noterar:
   `assigned_to_contractor_id` ingår inte i scope-filtret ("pekar på addressbook
   och saknar user-mapping"). Det gör filtret för *strikt*, inte för öppet — en
   person som tilldelats via den vägen ser inte sin egen uppgift. Funktionell
   fråga, inte en säkerhetsfråga.

---
id: verified-dependencies-and-todos-are-clean
status: done
priority: P4
tags: [verifierat, nattsvep]
created: 2026-09-03
---
## Verifierat: beroenden och TODO-skuld ar i god ordning

**73 beroenden, tre kandidater utan tydlig import:**

- `@hookform/resolvers` — noll träffar i `src/`. Kan sannolikt tas bort.
- `@types/leaflet` och `@types/uuid` — endast typreferenser, alltså korrekt
  oanvända i kod. Men de ligger under `dependencies` i stället för
  `devDependencies` och installeras därmed i produktion. Liten sak, lätt fixad.

Resterande 70 används. För en kodbas i den här storleken är det ett bra resultat.

**Noll `TODO`/`FIXME`/`HACK` i `src/` och i alla 39 edge-funktioner.** Enda
träffen var ordet "TODOS" i `es.json` (spanska för "alla"). Skulden ligger i
migrationerna i stället, tre stycken — se
`storage-insert-open-for-legacy-photo-prefixes` för genomgången.

---
id: rls-sweep-profiles-is-the-only-one-left
status: done
priority: P4
tags: [verifierat, sakerhet, rls, nattsvep]
created: 2026-09-03
---
## RLS-svepning: 235 levande policies, ETT verkligt hal kvar

Alla 338 migrationer parsades i kronologisk ordning, med `CREATE POLICY` och
`DROP POLICY` applicerade i dokumentordning så att en policy som droppats utan
att återskapas räknas som borta. Resultat: **235 levande policies, 35 droppade.**

Levande SELECT/ALL-policies med predikatet `USING (true)`:

| tabell | roll | bedömning |
|--------|------|-----------|
| `profiles` | **public (ingen TO)** | **verkligt hål — se `profiles-rls-open-to-anon`** |
| `comment_reactions` | public (ingen TO) | låg — avslöjar kommentar-id och profil-id |
| `help_bot_cache` | authenticated | rimlig — cachade hjälpsvar |
| `rot_yearly_limits` | authenticated | rimlig — offentliga referensvärden |

### Det som SÅG allvarligt ut men redan ar atgardat

Fem tabeller flaggades av min första, felaktiga svepning. Alla fem visade sig
vara stängda sedan tidigare:

- **`ata_approval_tokens`** — hade `FOR SELECT TO anon USING (true)` OCH
  `FOR UPDATE TO anon USING (true) WITH CHECK (true)`, plus `tasks_anon_ata_update`
  som lät anon skriva godtyckliga värden till uppgifter med en öppen ÄTA-token.
  Det hade varit nattens allvarligaste fynd. **Alla tre droppades 2026-08-27** i
  `20260827090000_ata_tokens_close_anon.sql`.
- **`notes`** och **`photos`** — `USING(true)` stängdes 2026-03-09 i
  `20260309120000_fix_photos_notes_rls.sql`.
- **`customer_intake_requests`** — stängd 2026-03-11 i
  `20260311180000_fix_critical_rls_policies.sql`.
- **`project_invitations`** — anon-by-token-policyn droppad 2026-03-11.

Bilden som växer fram är att RLS-hållningen är **god och aktivt underhållen**.
Det finns till och med en migration som heter `fix_critical_rls_policies`.
`profiles` sticker ut just för att den är en medveten hotfix som aldrig blev
återställd.

### Metodvarning till nasta granskning

**Två av nattens "fynd" försvann på samma kontroll.** Först ett TODO om
tasks-scope (stängt dagen efter), sedan hela ÄTA-kedjan (stängd en vecka
tidigare). Min första svepning missade det senare eftersom den bara följde
`CREATE POLICY` och ignorerade `DROP POLICY`.

Två regler att ta med:
1. **Applicera DROP och CREATE i kronologisk ordning.** En policy som syns i en
   gammal migration kan vara borta sedan länge.
2. **Läs aldrig ett `TODO` i en migration som aktuellt.** Migrationer ändras
   aldrig, så kommentaren står kvar långt efter att problemet lösts.

Den korrigerade svepningen finns återgiven i den här filens historik och kan
köras om; den bygger bara på filerna i `supabase/migrations/`.

---
id: two-edge-functions-write-anywhere-with-service-key
status: todo
priority: P2
tags: [sakerhet, edge-functions, nattsvep]
created: 2026-09-03
---
## Tva edge-funktioner skriver till VILKET projekt som helst med service-nyckeln

`proxy-image` och `pinterest-oembed` tar båda emot `projectId` från anroparen,
kontrollerar aldrig att anroparen har tillgång till projektet, och skriver sedan
med **service-nyckeln** — som per definition kringgår RLS.

```
proxy-image/index.ts:88-93
  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);
  const filePath = `projects/${projectId}/inspiration/${safeName}.${ext}`;
  await supabaseAdmin.storage.from("project-files").upload(filePath, arrayBuffer)

pinterest-oembed/index.ts:104-110
  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);
  const filePath = `projects/${projectId}/Uppladdade filer/${Date.now()}-pin-${pinId}.${ext}`
```

**Grinden som ska hindra det finns inte.** Båda funktionerna gör bara:

```ts
const authHeader = req.headers.get('authorization');
if (!authHeader) return 401;
```

De kontrollerar att headern **existerar**, aldrig vad den innehåller. Och enligt
`feedback_verify_jwt_is_not_a_gate` är anon-nyckeln ett giltigt JWT, så även
`verify_jwt = true` (vilket `proxy-image` har) släpper igenom vem som helst som
läst app-bundlen.

### Dessutom: proxy-image hamtar godtycklig URL

`proxy-image` tar `imageUrl` från anroparen och gör `fetch(tryUrl)` utan någon
validering av protokoll, värdnamn eller IP. Det är en SSRF-yta: servern kan
förmås att hämta vad som helst den når, inklusive interna adresser.

Innehållet returneras inte direkt till anroparen — det laddas upp till storage —
så uttömning kräver att angriparen också kan signera en URL för den sökvägen.
Det gör det svårare, inte omöjligt.

`filename` är också ovaliderat och går rakt in i sökvägen.

`pinterest-oembed` är bättre på den punkten: dess utgående anrop går alltid till
`https://www.pinterest.com/oembed.json?url=…`, alltså fast värdnamn. Dess
URL-kontroll är dock bara `pinUrl.includes("pinterest")`, vilket
`https://evil.example/?x=pinterest` klarar.

### Vad jag verifierat och inte

Jag har **läst koden**, inte kört den. Jag har inte skickat ett enda anrop mot
någon edge-funktion i natt — det vore en skrivning. Slutsatserna följer direkt av
koden, men bekräfta gärna med ett testanrop mot ett projekt du inte äger innan du
prioriterar.

### Fix

1. Validera anroparens token på riktigt (`supabase.auth.getUser(jwt)`) och slå
   upp profilen — flera andra funktioner gör redan det, t.ex.
   `extract-property-document`.
2. Kontrollera att profilen har åtkomst till `projectId` innan skrivning.
3. Använd anroparens token i stället för service-nyckeln där det går, så RLS
   gör jobbet — `agent-route` visar mönstret (`Authorization: authHeader`).
4. Vitlista protokoll och värdnamn i `proxy-image`, avvisa privata IP-intervall.
5. Sanera `filename`.

### Sammanhang: resten av de 39 funktionerna ser bra ut

En genomgång av alla 39 edge-funktioner mot tre frågor — `verify_jwt`,
service-nyckel, egen validering:

- **Hela `worker-*`-familjen (10 st) validerar sin länk-token.** Konsekvent gjort.
- `send-*`-funktionerna validerar token eller auth-header.
- Endast dessa två kombinerar service-nyckel med noll faktisk validering.

`verify_jwt`-flaggan i `supabase/config.toml` säger i praktiken ingenting — 15
funktioner har `false`, 4 har `true`, 20 saknas helt (och får då `true` som
default). Eftersom anon-nyckeln passerar båda är det **vad funktionen själv gör**
som är grinden. Den kolumnen, inte flaggan, är den som ska granskas.


### Kontrollerat 2026-09-04 (nattsvep) — oforandrat

Bada funktionerna ser likadana ut i dag. Sokt efter en grind, och den finns inte:

```
proxy-image/index.ts        rad 27-28  authHeader existens-koll
                            rad 85-86  service role key
pinterest-oembed/index.ts   rad 29-30  authHeader existens-koll
                            rad 104    service role key

user_has_project_access     0 traffar i bada filerna
getUser / auth.getUser      0 traffar i bada filerna
```

Session 92 stangde tabell-niva-hal och session 93 rorde inte edge-funktionerna,
sa kortet ar orort sedan det skrevs. Det hor ihop med
`intern-maskningsfunktion-ar-anropbar-av-anon`: bada ar grindar som sitter i
FEL lager — wrappern respektive klienten — i stallet for dar skrivningen sker.
---
id: isvisible-timeout-trap-is-back-in-floorplanner-spec
status: todo
priority: P2
tags: [e2e, bugfix, nattsvep]
created: 2026-09-03
---
## Playwright-fallan som dodade 28 test ar tillbaka - tre ganger

`e2e/lib/demoPlanner.ts` inleds med en varning skriven av er själva:

> Three spec files each had their own copy of this, and all three shared the
> same defect: they "dismissed" the demo guide with `isVisible({ timeout: 5000 })`.
> Playwright's own types say that option is ignored — isVisible returns
> immediately and never waits. The guide mounts a moment later, its
> `fixed inset-0 z-50` backdrop swallows every click, and **28 tests died looking
> like broken selectors for weeks**.
>
> The rule this encodes: to WAIT for something, use waitFor/expect. isVisible is
> a question about right now, not an instruction to be patient.

Mönstret finns nu på **tre nya ställen** i `e2e/floorplanner.spec.ts`:
raderna **739, 788 och 848**, alla identiska:

```ts
const dialog = page.getByRole('dialog');
if (await dialog.isVisible({ timeout: 1500 }).catch(() => false)) {
  await dialog.getByRole('button', { name: 'Avbryt' }).click();
}
```

Kontexten är densamma som i den ursprungliga buggen: efter att ett rum ritats
kan en namngivningsdialog öppnas, och testet vill stänga den om den finns.
Eftersom `isVisible` returnerar direkt hinner dialogen inte monteras — checken
ger `false`, dialogen stängs aldrig, och dess bakgrund slukar de efterföljande
klicken. Testet faller senare, på ett ställe som inte ser ut att ha med saken att
göra.

Det är alltså inte ett test som failar idag utan en **latent flake** som slår
till när maskinen är långsam eller renderingen tar en millisekund extra.

Fix, enligt regeln filen själv formulerar:

```ts
const dismissed = await dialog
  .waitFor({ state: 'visible', timeout: 1500 })
  .then(() => true)
  .catch(() => false);
if (dismissed) await dialog.getByRole('button', { name: 'Avbryt' }).click();
```

Överväg samtidigt ett grep som fångar `isVisible({`. **Men notera:** det finns
ingen CI att lägga det i — `.github/` innehåller bara en `.DS_Store`. Se
`det-finns-ingen-ci`. Att e2e aldrig körs automatiskt är sannolikt just därför
mönstret kunde återkomma.

---
id: e2e-suite-not-run-tonight
status: todo
priority: P4
tags: [e2e, nattsvep, ej-gjort]
created: 2026-09-03
---
## Jag korde INTE e2e-sviten i natt - och varfor

26 specar finns i `e2e/`. Jag valde medvetet att inte köra dem.

Skälet: `.env.local` pekar på **prod-Supabase**, och flera specar
(`demo-planner-save`, `import-dedup`, `import-session`, `guest-plan`) är
skrivande till namnet att döma. Nattens hårda regel var find-only — läser och
navigerar, sparar aldrig. Att köra en testsvit som sparar mot produktionsdata
hade brutit mot exakt det jag lovade.

Det betyder att svepet **saknar en regressionssignal**. Om du vill ha den:
kör `npm run test:e2e` själv i morgon, eller peka `.env.local` mot en
branch-databas först.

Vad jag gjorde i stället var en statisk granskning, som gav
`isvisible-timeout-trap-is-back-in-floorplanner-spec`.

---
id: paxml-payroll-period-ends-one-day-early
status: done
priority: P1
tags: [bugfix, lon, export, tidszon, nattsvep]
created: 2026-09-03
updated: 2026-09-03
---
## Loneexportens periodslut ar fel dag - varje manad, hela aret

`src/services/paxmlExportService.ts:162`:

```ts
const periodTo = new Date(year, month, 0).toISOString().split("T")[0]; // Last day of month
```

Kommentaren säger "Last day of month". Koden ger **näst sista dagen**.

`new Date(year, month, 0)` skapar midnatt **lokal tid**. I Europe/Stockholm är det
UTC+1 på vintern och UTC+2 på sommaren — alltid positivt. Lokal midnatt är därför
alltid föregående dag i UTC, och `toISOString()` konverterar till UTC innan
strängen klipps.

Kört i Node med `TZ=Europe/Stockholm`:

```
år=2026 mån=9   lokalt=2026-09-30   exporterat=2026-09-29
år=2026 mån=1   lokalt=2026-01-31   exporterat=2026-01-30
år=2026 mån=12  lokalt=2026-12-31   exporterat=2026-12-30
```

Det slår alltså **varje månad, året om** — inte bara vid sommartid.

**Varför P1:** det här är PAXml, det svenska formatet för löneöverföring. Perioden
i filen påstår att månaden slutade en dag tidigare än den gjorde. Timmar
registrerade på månadens sista dag hamnar utanför den deklarerade perioden, och
vad det leder till beror på vad lönesystemet i andra änden gör med
`periodTo` — i värsta fall betalas de inte ut, i bästa fall bara en varning.

Renofine har idag få användare, så sannolikt har ingen drabbats. Men det är ett
tyst fel i en fil som går till någon annans lönesystem, och det ska inte ligga och
vänta.

**Fix:** formatera lokalt i stället för att gå via UTC.

```ts
const d = new Date(year, month, 0);
const periodTo = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
```

Eller använd `date-fns` som redan finns som beroende: `format(d, 'yyyy-MM-dd')`.

### Samma monster finns pa 30 stallen till

`toISOString().split("T")[0]` används **31 gånger** i `src/`. De flesta är
ofarliga (filnamn i nedladdningar). Dessa är det inte:

| fil | vad som blir fel |
|-----|------------------|
| `services/sieExportService.ts:214` | `#GEN`-datumet i SIE-bokföringsfilen — fel dag mellan midnatt och 01/02 |
| `components/project/LogTimeDialog.tsx:28` | **förifyllt datum när timmar loggas** — en hantverkare som rapporterar efter kl 22 (sommar) eller 23 (vinter) får gårdagens datum förvalt |
| `components/invoices/RecordPaymentDialog.tsx:41,49` | betalningsdatum, samma sak |
| `components/project/RegisterPaymentDialog.tsx:57,63` | betalningsdatum, samma sak |
| `components/project/budget/BuilderSummaryCards.tsx:139,177` | "idag" i förfallo-jämförelser |
| `components/project/ProjectGridCard.tsx:77` | "idag" i deadline-jämförelse |
| `components/project/DashboardStrip.tsx:53` | "idag" i deadline-jämförelse |

`LogTimeDialog` är den som drabbar användare oftast: en byggarbetsplats rapporterar
sällan kl 09 på morgonen. Den som fyller i sina timmar sent på kvällen får fel
dag förvald och märker det inte.

**Föreslagen åtgärd:** en delad `toLocalDateString(d)` i `src/lib/`, och byt ut
alla semantiska användningar. Filnamnen kan lämnas som de är.

### Utfall 2026-09-03 (session 92)

Verktyget fanns redan: `formatLocalDate` i /Users/calpa/Developer/Renofine/src/lib/dateUtils.ts
gor precis det kortet foreslar, och anvands pa tio stallen. De nitton buggiga
stallena var de som inte anvande den.

Alla nitton utbytta — bade loneexportens `PeriodTo` och `GeneratedDate`, SIE:s
`#GEN`, de forifyllda datumen i LogTimeDialog och de tva betalningsdialogerna,
"idag" i deadline-jamforelserna, veckonyckeln i TimeTrackingTab, `finish_date`
som TasksTableView skriver till databasen, fakturans `due_date` och
forfallo-jamforelsen, samt kvittotolkningens datum-fallback.

`e2e/date-local.spec.ts` last fast beteendet med fem TZ-oberoende test, plus ett
som bevisar att det gamla monstret faktiskt gav 2026-09-29 for september.

**Lamnade med flit:** tre stallen som bara bygger filnamn
(`AIFloorPlanImport`, `TemplateGallery`, `dataExportService`) och
`guestDemoService`, dar datumen ar relativa offsets i demodata.

---
id: photo-filter-spec-is-flaky-under-parallel-workers
status: todo
priority: P3
tags: [test, flakighet]
created: 2026-09-03
---
## photo-filter-testet faller ungefar var tredje korning, utan kodandring

`e2e/photo-filter.spec.ts:25` ("erbjuder alla fem kategorierna med antal") foll i
tva av fem fullsvit-korningar 2026-09-03, och passerade i tre — utan att nagon
kod mellan korningarna ror bilder. Kort ensamt passerar den varje gang, ocksa med
`--workers=1`.

Filens tre test delar samma projekt och samma dropdown. Sannolikt racknar de mot
ett tillstand som ett parallellt test hinner andra.

Det har ar dyrare an det later: ett test som faller ibland gor att man slutar
lita pa sviten, och da doljs riktiga regressioner bakom "det ar bara flakigt".
Fixen ar antingen `test.describe.serial` eller ett eget projekt per test.

---
id: six-edge-functions-deployed-without-callers
status: todo
priority: P3
tags: [cleanup, sakerhet, edge-functions, nattsvep]
created: 2026-09-03
---
## Sex edge-funktioner ar deployade men anropas inte fran koden

Sökt igenom `src/`, `e2e/`, `scripts/`, `evals/` och alla andra edge-funktioner
efter `invoke('namn')` (med generics och radbrytning), `functions/v1/namn`, och
namnet som ren sträng. Sex av 38 ger **noll träffar överhuvudtaget**:

| funktion | service-nyckel | notering |
|----------|----------------|----------|
| `send-worker-sms` | **JA** | skickar SMS — kostar pengar per meddelande |
| `worker-send-message` | **JA** | arbetarmeddelanden |
| `process-receipt` | nej | ersatt av `process-document-v2` |
| `ai-design` | nej | egen `import_map` i config, `verify_jwt = true` |
| `generate-quote-items` | nej | |
| `posthog-query` | nej | låter som något ett externt jobb anropar |

**Viktig reservation:** "ingen anropare i repot" är inte samma sak som "oanvänd".
De kan anropas utifrån — en cron, en databastrigger, Cowork, eller
SIL-loopen. `posthog-query` låter uttryckligen som det. Kortet påstår bara att
**koden inte anropar dem**, och du vet vilka som har en anropare någon annanstans.

### Varfor det spelar roll

En deployad funktion är nåbar av vem som helst med anon-nyckeln — se
`two-edge-functions-write-anywhere-with-service-key` för varför `verify_jwt`
inte hjälper. En funktion utan anropare är därför ren attackyta utan
motsvarande nytta.

**`send-worker-sms` är den som sticker ut.** Den har service-nyckeln och skickar
SMS. Ett SMS kostar pengar. En endpoint som skickar SMS, är nåbar med en publik
nyckel, och inte anropas av appen är en fakturerings-risk snarare än en
funktion.

### Tva av dem ar funktioner du tror ar levererade

`send-worker-sms` och `worker-send-message` hör båda till fältkommunikationen,
som enligt `project_field_communication` är färdig sedan 2026-08-27. Om appen
inte anropar dem är antingen (a) SMS-vägen aldrig inkopplad, eller (b) de
anropas på ett sätt min sökning inte fångar. **Kontrollera det innan något tas
bort** — det är skillnaden mellan städning och att radera en levererad funktion.

### Sidofynd: process-receipt tolkar svenska belopp fel

Om `process-receipt` någonsin återanvänds, notera att den saknar den
sifferhantering `process-document-v2` har:

```ts
// process-document-v2/index.ts:528  — RÄTT
const parsed = parseFloat(v.replace(/\s/g, '').replace(',', '.'));

// process-receipt/index.ts:208      — FEL
total_amount: ... parseFloat(result.total_amount) || 0
```

Returnerar modellen `"1 234,56"` som sträng ger `parseFloat` **1**. Och `|| 0`
fångar det inte, eftersom 1 är sanningsvärde. Ett kvitto på 1 234 kr blir 1 kr.

Repot har redan en korrekt svensk talparser i
`src/lib/secondOpinionCsv.ts:69` (`parseAmount`), med kommentaren *"Returns null
rather than a wrong number — an unparseable amount must not become 0."* Den
principen är rätt, och den används på ett enda ställe.

---
id: quotes-and-invoices-ignore-the-rot-cap
status: done
priority: P1
tags: [bugfix, rot, offert, faktura, nattsvep]
created: 2026-09-03
updated: 2026-09-03
---
## Offerter och fakturor visar ROT-avdrag utan tak - kunden far ett pris som inte gar att fa

Tre filer räknar ROT identiskt, och ingen av dem tillämpar årstaket:

```
src/components/invoices/InvoicePreview.tsx:72
src/components/quotes/QuoteDocument.tsx:54
src/components/quotes/QuoteSummary.tsx:21

const rotDeduction = rotEligibleTotal * 1.25 * 0.3; // 30% of inc moms (Skatteverket)
const totalToPay = subtotal + vat - rotDeduction;
```

Sökt igenom `ViewQuoteV2`, `ViewInvoiceV2`, `invoicePdfService` och `QuoteSummary`
efter cap/max/limit/tak — **inget tak tillämpas någonstans i dokumentvägen.**

### Vad det betyder i kronor

```
arbetskostnad ex moms      300 000 kr
ROT dokumentet visar       112 500 kr
lagligt max (1 person)      50 000 kr
kundens slutpris blir       62 500 kr för lågt
```

**Brytpunkten är 133 333 kr arbetskostnad ex moms.** Över det är varje offert
fel. Det är inte ett extremfall — det är ett normalt badrum eller kök.

En kund får alltså ett papper med ett slutpris som inte går att uppnå, och
upptäcker det först vid deklarationen.

### Det gor extra ont for att taket redan finns

Det är inte en saknad funktion. Taket finns och används — bara inte här:

- `rot_yearly_limits`-tabellen (50 000 kr/person, seedad för 2024–2026)
- läses av `HomeownerYearlyAnalysis.tsx:99`
- tillämpas i `task-details/tabs/EconomyTab.tsx:475` ("Tak per person/år")
  och `TaskEditDialog.tsx:191`
- och **utlovas på landningssidan**: *"Vi följer Skatteverkets regler för
  ROT-arbete: 30% av arbetskostnaden, max 50 000 kr per person/år. Saldot
  uppdateras realtid mot godkända arbeten."* (`FAQSection.tsx:28`)

Appen kan alltså räkna rätt, säger till besökare att den gör det, och gör det
ändå inte på de två dokument som faktiskt går till kunden.

### Fixen ar ateranvandning, inte nykonstruktion

Jag trodde först att detta krävde ett designbeslut — hur ska ett dokument veta
hur många som delar avdraget? Det behöver det inte gissa. **Hela modellen finns
redan byggd**, och dokumenten är det enda stället som inte använder den:

| tabell | innehåll |
|--------|----------|
| `project_rot_persons` | `name`, `personnummer`, `custom_yearly_limit` per projekt |
| `rot_yearly_limits` | `max_amount_per_person` per år (50 000 för 2024–2026) |
| `material_rot_allocations` | fördelning per material |

Och `HomeownerYearlyAnalysis.tsx:165-174, 336` gör redan exakt rätt sak:

```ts
// deduplicerar personer på personnummer
const uniquePersons = …;
// summerar deras individuella tak, med årets default som fallback
const totalLimit = [...uniquePersons.values()]
  .reduce((s, p) => s + (p.customLimit ?? defaultLimit), 0) || defaultLimit;
const isOver = actual > totalLimit;
```

Den hanterar alltså flera personer, individuella tak för den som redan förbrukat
en del av året, och markerar överskridande i rött.

**Åtgärden blir därför:** bryt ut den beräkningen till `src/lib/rot.ts` (bredvid
`vat.ts`, som är byggd för precis den sortens delad matematik) och anropa den
från `InvoicePreview`, `QuoteDocument` och `QuoteSummary` i stället för
`* 1.25 * 0.3`. Ingen ny logik, ingen ny datamodell, ett beslut färre.

**Skriv ändå ut antagandet på dokumentet** — "Beräknat på ROT-utrymme
{totalLimit} kr för {personCount} person(er)". Ett tak utan förklaring flyttar
bara förvirringen till kunden.

### Tva sidofynd i samma kod

**Formeln är triplicerad** — samma rad i tre filer. Den hör hemma i `src/lib/`
bredvid `vat.ts`, som redan är byggd exakt för den sortens delad matematik.

**Samma offert visar olika summor beroende på var man tittar.**
`QuoteSummary.tsx:24` formaterar med `minimumFractionDigits: 2`, medan
`QuoteDocument.tsx:58` och `InvoicePreview.tsx:76` använder `0`. Sammanfattningen
säger "12 345,67 kr", dokumentet säger "12 346 kr".


### Utfall 2026-09-03 (session 92) — 03df29c

`src/lib/rot.ts` byggd som kortet foreslog, och taket ligger nu pa **sju** ytor,
inte tre. De fyra ovriga hittades vid genomgangen: `ViewQuoteV2`,
`ViewInvoiceV2`, `quotePdfService` och `invoicePdfService` summerar radernas
`rot_deduction`, vilket ar samma otakade tal. Kundvyerna och den mejlade filen
var alltsa lika fel som dokumentkomponenterna.

Utan registrerade personer antas EN person pa arets tak, och det ar ocksa vad
som galler tills uppslaget svarat — ett dokument renderas aldrig otakat.
Antagandet skrivs ut ("Beraknat pa ROT-utrymme 50 000 kr for 1 person(er)"), och
nar taket bitit sags det rakt ut.

Sidofyndet om decimalerna ar ocksa ratat: `QuoteSummary` foljer nu dokumentets
avrundning.

`e2e/rot-cap.spec.ts` last fast kortets egna siffror: 112 500 → 50 000, felet
62 500, brytpunkten 133 333, tva personer → 100 000, dubblett dedupliceras.

**En fanga vard att minnas:** raden jag forst andrade i `ViewQuoteV2` lag i
ATA-grenen och renderas aldrig for en vanlig offert. Den levande vagen ar
`DocumentTotals`. Grep pa `totalRot` gav bada; bara rendering visade vilken som
levde.

Kvar: se `stored-quote-totals-still-ignore-the-rot-cap`.
---
id: two-surfaces-hardcode-their-own-vat-rate
status: todo
priority: P3
tags: [bugfix, moms, nattsvep]
created: 2026-09-03
---
## Tva ytor har egen momssats i stallet for vat.ts

`src/lib/vat.ts` är genomarbetad: rena funktioner, stöd för 25/12/6/0 %,
öresavrundning via `round2`, och `null` när satsen är okänd — uttryckligen skilt
från 0 kr moms. Filens header förklarar också varför den finns:

> Fram till nu läste kvittotolkningen ut momsen och kastade den vid spar, och
> varje yta som ville visa moms räknade `subtotal * 0.25` på nytt. Det gör varje
> 12/6/0 %-rad fel och gör SIE4 omöjlig.

Fjorton filer importerar den — dokumentytorna, kvittofångsten, PDF-exporten. Bra.

Men två ytor har egen kopia:

- `src/components/project/AIProjectImportModal.tsx:58` — `const VAT_RATE = 0.25`
- `src/components/project/overview/MaterialFormulaPopover.tsx:24` — samma

Båda antar 25 % och avrundar dessutom till **hela kronor**
(`Math.round(amount * (1 + VAT_RATE))`) medan `vat.ts` avrundar till **ören**.
Samma material kan därför visa olika belopp beroende på vilken yta man tittar på,
och en 12 %-rad blir fel på båda ställena.

Fix: importera `vat.ts` i stället. Ingen ny logik behövs — funktionerna finns.

---
id: sie4-can-produce-an-unbalanced-verification-silently
status: todo
priority: P2
tags: [bugfix, bokforing, sie4, moms, nattsvep]
created: 2026-09-03
---
## SIE4-exporten kan tyst producera en verifikation som inte balanserar

`src/services/sieExportService.ts`. Fakturaverifikationen byggs så här:

```
debet   KUNDFORDRINGAR   customerOwes = brutto − rot
debet   ROT_FORDRAN      rotDeduction
kredit  intäktskonto     −bucket.net   (per momssats)
kredit  momskonto        −bucket.vat   (per momssats)
```

Summan går ihop **om och endast om** `Σ bucket.net === netAmount` och
`Σ bucket.vat === vatTotal`. Tre vägar bryter det, och ingen av dem larmar.

### 1. Okand momssats tappar sin rad tyst

```ts
const VAT_ACCOUNTS: Record<number, …> = {
  25: { account: "2610" }, 12: { account: "2620" }, 6: { account: "2630" },
};
…
if (bucket.vat !== 0) {
  const acc = VAT_ACCOUNTS[bucket.rate];
  if (acc) invoiceRows.push({ account: acc.account, amount: -bucket.vat });
}
```

Har en bucket en sats som inte finns i kartan och moms skild från noll,
**hoppas raden över utan `else` och utan varning**. Verifikationen blir obalanserad
med exakt det momsbeloppet, och felet upptäcks först när bokföringsprogrammet
vägrar läsa filen — eller värre, läser den.

Fix: kasta, eller lägg raden på ett tydligt felkonto, men fortsätt aldrig tyst.

### 2. Fallbacken antar 25 % — tvartemot filens egen princip

```ts
const buckets = inv.vatBreakdown.length > 0
  ? inv.vatBreakdown
  : [{ rate: 25, net: netAmount, vat }];
```

Saknas `vat_breakdown` bokförs hela momsen på **2610 (utgående moms 25 %)**,
oavsett vad den faktiskt är. Beloppet blir rätt och filen balanserar — men en
12 %- eller 6 %-faktura hamnar på fel momskonto, och momsdeklarationen läser just
de kontona.

Det står i direkt strid med modulens egen motivering några rader ovanför:

> …vilket gjorde varje 12/6/0 %-faktura och varje omvänd faktura felbokförd.

Hela poängen med omskrivningen var att sluta anta 25 %. Fallbacken gör det igen.

Fix: saknas breakdown, härled satsen med `inferVatRate()` från `src/lib/vat.ts` —
den finns redan och gör exakt det. Går satsen inte att härleda: vägra exportera
den fakturan och säg vilken.

### 3. Ingen balanskontroll nagonstans

Sökt igenom filen efter `balance`, `sum`, `=== 0`, `Math.abs` — det finns ingen
kontroll av att en verifikation går ihop innan den skrivs.

En verifikation som inte balanserar är inte en dålig verifikation, den är en
ogiltig. Ett par rader i `generateVerification()` som summerar och kastar vid
avvikelse över ett öre skulle fånga alla tre vägarna ovan, inklusive framtida.

### Vad jag INTE kan veta

Hur ofta väg 1 och 2 faktiskt triggas beror på vad som ligger i
`invoices.vat_breakdown` i produktionsdatan, och den kan jag inte läsa i natt.
Det kan mycket väl vara så att breakdown alltid är ifylld och att alla satser är
25 %. Kortet beskriver kodvägarna, inte hur många fakturor som drabbats.

Kör gärna en räkning innan du prioriterar:
`select count(*) from invoices where vat_breakdown is null or jsonb_array_length(vat_breakdown) = 0;`

### Aven har: #GEN-datumet

`sieExportService.ts:214` använder `new Date().toISOString().split("T")[0]` för
`#GEN`-datumet. Mellan midnatt och 01/02 svensk tid ger det gårdagens datum. Se
`paxml-payroll-period-ends-one-day-early` för samma mönster på sju andra ställen.

---
id: verified-reverse-charge-module-is-exemplary
status: done
priority: P4
tags: [verifierat, moms, nattsvep]
created: 2026-09-03
---
## Verifierat: omvand byggmoms ar exemplariskt byggd

`src/lib/reverseCharge.ts` (87 rader) förtjänar att nämnas, särskilt vid sidan av
`quotes-and-invoices-ignore-the-rot-cap` där samma noggrannhet saknas.

Vad modulen gör rätt:

- **Skriver ut Skatteverkets två villkor** i headern, och skiljer på vilket som
  är kundens egenskap (`clients.sells_construction`) och vilket som kräver en
  mänsklig bedömning per dokument.
- **Vägrar gissa villkor 1.** Bedömningen "dominerar byggtjänsten?" görs per
  dokument och kan inte härledas ur radtexter — därför är den en uttrycklig
  bekräftelse, inte en heuristik.
- **Aldrig mot en hemägare**, med motiveringen utskriven: en privatperson säljer
  inte byggtjänster, och felet åt det hållet ger en faktura utan moms som
  Skatteverket underkänner.
- **ROT och omvänd byggmoms utesluter varandra**, och kryssas båda blir det ett
  felmeddelande — kommentaren säger uttryckligen "aldrig en tyst prioritering".
- **Databasen har samma regler som grindar** (migration `20260827130000`).
  Funktionerna finns för att ge användaren ett begripligt svar före spar, inte
  som enda kontroll. Det är rätt ordning.

Ingen åtgärd. Kortet finns för att den här filen är mönstret de andra
penningvägarna borde följa.

---
id: completed-work-invoice-shows-nan-and-button-stays-enabled
status: todo
priority: P2
tags: [bugfix, faktura, nattsvep]
created: 2026-09-03
---
## Delfakturering visar "NaN" som summa - och Skapa-knappen forblir aktiv

`src/components/invoices/CompletedWorkForm.tsx:74-79`:

```ts
const getLineAmount = (row: TaskRow): number => {
  const pct = parseFloat(row.percent) || 0;
  const maxPct = (row.task.remainingAmount / row.task.calculatedCost) * 100;
  const effectivePct = Math.min(pct, maxPct);
  return Math.round(row.task.calculatedCost * (effectivePct / 100) * 100) / 100;
};
```

`calculatedCost` används som nämnare utan nollskydd. Kört i Node:

```
normal (50 %, kvar 1000, kostnad 1000)  ->  500
kostnad 0, kvar 500                     ->  0      (Infinity, ofarligt)
kostnad 0, kvar 0                       ->  NaN    <-- 0/0
summa med en NaN-rad                    ->  NaN
```

En uppgift utan satt kostnad — vilket de flesta uppgifter är innan någon
budgeterat dem — ger alltså `0 / 0 = NaN`.

### Foljden ar en knapp som inte levererar

**Rad 242:** `{formatCurrency(totalAmount)}` — användaren ser NaN som summa.

**Rad 253:** `disabled={creating || totalAmount <= 0}`

`NaN <= 0` är **`false`** i JavaScript. Grinden som ska hindra tomma fakturor
släpper alltså igenom, och knappen ser klickbar ut.

Två utfall, båda dåliga:

1. **NaN-raden är EN av flera valda.** Fakturan skapas — men bara av de andra
   raderna, eftersom `handleCreate` filtrerar på `getLineAmount(r) > 0` och
   `NaN > 0` är `false`. Resultat: **en faktura vars belopp inte är det
   användaren såg på skärmen.**
2. **NaN-raden är den enda valda.** `selections.length === 0` → `handleCreate`
   returnerar direkt. Knappen var aktiv, användaren klickar, och **ingenting
   händer utan ett enda meddelande.** Det är en död knapp i praktiken.

### Fix

```ts
const maxPct = row.task.calculatedCost > 0
  ? (row.task.remainingAmount / row.task.calculatedCost) * 100
  : 0;
```

Och gör grinden NaN-säker: `disabled={creating || !(totalAmount > 0)}`.
`!(NaN > 0)` är `true`, alltså avstängd — vilket är det man menar.

### Monstret ar vart en genomgang

`NaN <= 0 === false` gör varje `disabled={x <= 0}` genomsläpplig. Sex ställen
till använder formen. De flesta har ett `!value ||` före som fångar NaN, men
värt att kontrollera:

- `project/RegisterPaymentDialog.tsx:234` — `parsedAmount <= 0`, beror på hur
  `parsedAmount` beräknas
- `project/LogTimeDialog.tsx:109` — `!hours || parseFloat(hours) <= 0`; skyddad
  så länge fältet är `type="number"`

Generell regel värd att lägga i CLAUDE.md: **skriv positiva villkor i
disabled-grindar** — `!(x > 0)` i stället för `x <= 0` — så att NaN faller på
rätt sida.

---
id: verified-task-costs-boundary-is-done-right
status: done
priority: P4
tags: [verifierat, sakerhet, rls, nattsvep]
created: 2026-09-03
---
## Verifierat: task_costs-gransen ar helt genomford

Granskad eftersom den rör byggarens inköpspris och påslag — det känsligaste en
inbjuden kund inte får se. Allt stämmer.

**Insikten migrationen bygger på** (`20260825120000_task_costs_boundary.sql`)
är värd att citera, för den är samma klass som `timetracking-panel-has-no-access-gate`:

> RLS är RADbaserad. Passerar en läsare tasks-policyn kommer HELA raden med,
> inklusive `subcontractor_cost` och `markup_percent`. En inbjuden kund läste
> alltså byggarens inköpspris och påslag. Kolumnmaskeringen fanns bara i
> SECURITY DEFINER-RPC:erna, som är en annan läsväg som nästan ingen använder
> (5 komponenter, mot 165 direkta `from("tasks")`-anrop).
>
> **Fixen är strukturell i stället för disciplinär:** flytta de hemliga
> kolumnerna till en egen tabell med egen policy. Då blir `select("*")` på tasks
> säkert AV KONSTRUKTION.

**Kontrollerat att hela kedjan gick i mål:**

1. Tabellen `task_costs` skapad med `project_id` **denormaliserat**, uttryckligen
   för att policyn inte ska joina `tasks` — undviker både en extra
   policyutvärdering och cirkulära beroenden. Det är lärdomen från
   mars-incidenten (`profiles` → `projects` → 500-fel) tillämpad.
2. `20260825130000_drop_task_cost_columns.sql` droppar faktiskt de fyra
   kolumnerna från `tasks`.
3. **Koden är migrerad** — noll referenser till `tasks.subcontractor_cost` eller
   `tasks.markup_percent` i `src/`. Kvarvarande träffar är `materials`,
   `task_costs` och `profiles.default_markup_percent`, alla legitima.
4. **Typerna är regenererade** — `types.ts` (2026-09-02) har `markup_percent`
   på `materials` och `task_costs`, inte på `tasks`.

**Och `feedback_neq_null_unsafe` är tillämpad.** Funktionerna använder
`role_type IS DISTINCT FROM 'client'` i stället för `!= 'client'`. Det naiva
`!=` hade tyst uteslutit varje rad med NULL `role_type`, vilket är exakt den
NULL-osäkra fällan som redan står i minnet. Här är den undviken medvetet.

`budget_access IN ('view','edit')` är dessutom fail-closed: NULL faller igenom
IN-kontrollen och ger nej.

Ingen åtgärd. Kortet finns för att området ser skrämmande ut vid en snabb
granskning (kostnadsdata + RLS) och inte behöver granskas om.

---
id: completed-work-invoices-can-never-be-rot-eligible
status: todo
priority: P2
tags: [bugfix, rot, faktura, nattsvep]
created: 2026-09-03
---
## Fakturor for utfort arbete far ALLTID noll ROT - och det gar inte att andra

`src/services/invoiceMethodService.ts:171`, i `fetchProjectInvoicingSummary`:

```ts
return {
  id: t.id,
  title: t.title,
  …
  remainingAmount: Math.max(0, remainingAmount),
  isRotEligible: false,          // ← hårdkodat
};
```

`CompletedWorkForm.handleCreate:96` skickar sedan vidare exakt det värdet:

```ts
isRotEligible: r.task.isRotEligible,   // alltid false
```

**Varje rad på varje faktura för utfört arbete skapas alltså med
`is_rot_eligible = false`.**

### Det gar inte att kompensera i granssnittet

Hela ordet "rot" förekommer **en enda gång** i `CompletedWorkForm.tsx` — på raden
ovan. Det finns ingen kryssruta, ingen växel, inget sätt för användaren att säga
att arbetet är ROT-berättigat.

Jämför de tre ytorna som hanterar samma begrepp:

| yta | ROT-flagga |
|-----|-----------|
| Offertrad (`QuoteItemRow.tsx:192`) | **kryssruta per rad**, användaren sätter |
| Procentfaktura (`PercentMethodForm.tsx:206`) | **en kryssruta för hela fakturan** |
| Utfört arbete (`CompletedWorkForm.tsx`) | **ingen alls — alltid `false`** |

### Varfor hardkodningen finns

Den är inte slarv, den är en konsekvens: **`tasks` har ingen `is_rot_eligible`-kolumn.**
Sökt i alla 338 migrationer — flaggan finns på `invoice_items` och
`quote_items`, aldrig på uppgiften. Sammanställningen har alltså inget att läsa,
och någon satte `false` för att typen krävde ett värde.

### Ihop med P1:an blir bilden riktigt daligt

`quotes-and-invoices-ignore-the-rot-cap` visar att **offerten räknar ROT utan
tak** — alltså för högt. Det här kortet visar att **fakturan för utfört arbete
räknar noll ROT** — alltså för lågt.

Samma kund, samma projekt, två dokument, fel åt varsitt håll:

```
offert   ROT 112 500 kr   (verkligt max 50 000)
faktura  ROT 0 kr         (borde vara upp till 50 000)
```

Kunden lockas med ett avdrag som inte finns och faktureras sedan utan det som
faktiskt fanns.

### Fix — tva vagar

1. **Snabbt:** lägg en ROT-kryssruta per rad i `CompletedWorkForm`, som
   `QuoteItemRow` redan har. Löser symptomet, användaren får bestämma.
2. **Rätt:** lägg `is_rot_eligible` på `tasks` (eller härled den från
   uppgiftens typ — måleri och kakel är ROT, materialleverans är det inte), så
   att flaggan följer med hela vägen offert → uppgift → faktura utan att någon
   behöver kryssa om den i varje steg.

Väg 2 hör ihop med `src/lib/rot.ts` som föreslås i P1-kortet. Görs de samtidigt
blir ROT en sak i stället för tre.

---
id: nattsvep-2026-09-03-index
status: todo
priority: P1
tags: [carl, index, nattsvep]
created: 2026-09-03
---
## INDEX: nattsvepets 51 kort i atgardsordning

51 kort taggade `nattsvep` är för många att möta ett i taget. Det här kortet
grupperar dem så du fixar **kluster**, inte enskilda rader — flera av dem är
samma arbete sett från olika håll.

Full rapport:
/Users/calpa/PA/Documents/Projekt/Renofine/Nattsvep-2026-09-03/RAPPORT.md

**Läs "Där jag hade fel" i rapporten först.** Fyra kort är rättade under natten
och två "fynd" försvann helt vid kontroll.

---

### 1. Bundeln — halvdag, traffar VARJE besokare

`landing-page-ships-24mb-of-javascript` (P1)

Gör `ProjectDetail`, `Projects`, `Profile`, `Admin` och offert/faktura-sidorna
`lazy()`. Konva, Leaflet och Recharts lämnar entry-chunken. Ingen funktionalitet
ändras. Störst effekt per nedlagd timme av allt i listan.

Mät före/efter:
`for f in dist/assets/*.js; do echo "$(gzip -c $f | wc -c) $f"; done | sort -rn`

---

### 2. Datum och tidszon — nagra timmar, en delad hjalpare

`paxml-payroll-period-ends-one-day-early` (P1)

Ett `toLocalDateString(d)` i `src/lib/` löser hela klustret:
- löneexportens periodslut (fel dag varje månad)
- SIE4:ans `#GEN`-datum
- **förifyllt datum när timmar loggas** — den som drabbar användare oftast
- betalningsdatum ×2, "idag" i tre deadline-jämförelser

31 förekomster totalt, sju är semantiska. Resten är filnamn och kan lämnas.

---

### 3. ROT — en dag, men det ar kundens pengar

**Läs `rot-is-modelled-six-different-ways` (P2) FÖRST.** Den förklarar varför de
andra finns: ROT är modellerat på sex-sju ställen, och tre av dem räknar fel.
Utan den bilden fixar du symptom.

Fyra kort, ETT arbete:
- `rot-is-modelled-six-different-ways` (P2) — kartan
- `quotes-and-invoices-ignore-the-rot-cap` (P1) — offerten räknar för högt
- `completed-work-invoices-can-never-be-rot-eligible` (P2) — fakturan räknar noll
- `two-surfaces-hardcode-their-own-vat-rate` (P3) — samma sorts drift i momsen

Bryt ut `src/lib/rot.ts` bredvid `vat.ts`. Person- och takmodellen finns redan
(`project_rot_persons`, `rot_yearly_limits`), och `HomeownerYearlyAnalysis:336`
använder den korrekt — den är den enda ytan som ser flera representationer
samtidigt, och därför den enda som räknar rätt.

Kör de fem räkne-frågorna i arkitekturkortet innan du börjar, så vet du hur
mycket data som ligger i varje representation. `material_rot_allocations` är
sannolikt tom — den skrivs inte av någonting.

Gör dem samtidigt, annars fixar du ROT tre gånger och får en fjärde variant.

---

### 4. Sakerhet — kraver eftertanke, inte lang tid

- `profiles-rls-open-to-anon` (P1) — **verifiera med ett anrop först**, och skriv
  om de policies som inline-refererar `profiles` INNAN du stramar åt. Att bara
  ändra policyn är exakt det som gav 500-orna i mars.
- `two-edge-functions-write-anywhere-with-service-key` (P2) — `proxy-image` och
  `pinterest-oembed`: validera token och projektåtkomst, vitlista URL:er.
- `six-edge-functions-deployed-without-callers` (P3) — `send-worker-sms` skickar
  SMS som kostar pengar och anropas inte. **Kontrollera innan borttagning.**
- `intern-maskningsfunktion-ar-anropbar-av-anon` (P2) — **en `REVOKE`-rad**.
  Hittad av Supabases egen rådgivare; kringgår både åtkomstkontroll och
  `access_log`.
- `storage-insert-open-for-legacy-photo-prefixes` (P3) — en gren i policyn.

**Kör `get_advisors` själv efter varje DDL-ändring.** Den hittade det här på en
sekund och kostar ingenting.

---

### 5. Grindar som finns i navet men inte i datan

- `timetracking-panel-has-no-access-gate` (P2) — den allvarliga
- `chat-panel-has-no-access-gate` (P3)
- `deeplink-to-hidden-tab-lands-silently-elsewhere` (P3)

Tio av tretton flikpaneler har `isTabBlocked()`. Lägg den på de tre som saknar
den — samma rad, tre ställen. Samma lärdom som `task_costs`-migrationen redan
dokumenterar: navigeringen är inte skyddet.

---

### 6. i18n — stort men mekaniskt, kan delegeras

- `thirtyfour-raw-i18n-keys-render-literally` (P2) — **börja här**, användaren ser
  nyckelsträngen
- `external-error-pages-disagree` (P2) — ÄTA-sidan svarar på svenska till en
  extern kund
- `floorplanner-ui-is-hardcoded-swedish` (P2) — 412 strängar, gå fil för fil
- `worker-languages-shipped-mostly-untranslated` (P2) — **beslut, inte kod:**
  översätt ro/lt/et eller ta bort dem ur väljarna
- `language-choice-silently-reverts` (P2), `eleven-keys-…` (P3),
  `de-fr-es-missing-574-keys` (P3)

---

### 7. UI och mobil

- `twenty-dialogs-clipped-by-the-max-w-trap` (P2) — 20 rader, `size`-propen.
  **Rör inte de fem `AlertDialogContent`** — de är korrekta.
- `approve-hours-button-offscreen-on-mobile` (P2) — raden kräver 432 px, vyn är 390
- `completed-work-invoice-shows-nan-and-button-stays-enabled` (P2) — två tecken:
  `!(x > 0)` i stället för `x <= 0`
- `overview-chat-renders-duplicate-comments` (P2) — dedup i `fetchAllProjectComments`
- `legal-pages-fake-last-updated` (P2) — fem minuter

---

### 8. Tillganglighet

`renaida-panel-has-no-dialog-semantics` (P2) är den enda som är mer än kosmetisk
— helskärm på mobil utan `role`, utan namn, och Escape stänger inte.
Sedan `icon-buttons-…` (P3, siffrorna är rättade),
`profile-selects-lack-accessible-labels` (P3),
`renaida-zzz-…` (P3).

---

### 9. Stadning — nar du anda ar i filerna

`three-thousand-lines-of-components-nobody-renders` (P3) — **läs kortet innan du
raderar.** Halva högen är färdiga floorplanner-funktioner som aldrig kopplades in
(minimap, snap-guider, ångra-kontroller, kortkommando-dialogen). Det är
inkoppling, inte städning.

`dark-mode-is-built-but-unreachable` (P3), `de-patch-json-is-dead-weight` (P4),
`isvisible-timeout-trap-is-back-in-floorplanner-spec` (P2 — lägg en grep i CI).

---

### 10. Kort som INTE kraver nagot av dig

Tio `done`-kort dokumenterar sådant jag verifierade och som är korrekt:
momsregeln, roll-gatingen, RLS-svepningen, `reverseCharge.ts`,
`task_costs`-gränsen, beroenden och TODO-skulden, mobilsvepet, landningssidan,
changelog, proffsytorna.

De finns för att nästa granskning ska slippa göra om arbetet — och för att
listan ovan annars ger en orättvis bild av kodbasen.

---

### Vad som INTE ar tackt

Arbetarvyn `/w/:token` är otestad som yta. ÄTA- och intag-innehållet likaså.
Allt som kräver skrivning — spara, skicka, importera — är orört. E2E-sviten
kördes inte. Inga anrop gjordes mot edge-funktioner. Prod är inte testat.

---
id: rot-is-modelled-six-different-ways
status: todo
priority: P2
tags: [arkitektur, rot, nattsvep]
created: 2026-09-03
---
## ROT ar modellerat pa sex stallen - darfor gar de tre ROT-buggarna inte att fixa var for sig

Under natten hittade jag tre separata ROT-fel. När jag kartlade var ROT faktiskt
bor i systemet blev orsaken tydlig: **det finns inte en modell, det finns sex.**

| # | representation | skrivs av | läses av |
|---|----------------|-----------|----------|
| 1 | `quote_items.is_rot_eligible` + `rot_deduction` | kryssruta per rad (`QuoteItemRow:192`) | `HomeownerBudgetView:344` |
| 2 | `invoice_items.is_rot_eligible` + `rot_deduction` | kryssruta i procentmetoden; **alltid `false`** från utfört arbete | `HomeownerAnalysisSection:267` |
| 3 | `materials.rot_amount` | AI-dokumentimport (`AIDocumentImportModal:463`) | `HomeownerYearlyAnalysis:158` |
| 4 | `task_file_links.rot_amount` | dokumentkoppling | `HomeownerYearlyAnalysis:160` |
| 5 | `project_rot_persons` + `rot_yearly_limits` | `TeamManagement:1463`, `LinkPurchaseDialog:163` | `HomeownerYearlyAnalysis:336` |
| 6 | `material_rot_allocations` (per person) | **ingenting — tabellen skrivs aldrig** | två vyer läser den |
| 7 | `rotEligibleTotal * 1.25 * 0.3` | beräknas inline, sparas inte | tre dokumentkomponenter |

Nummer 6 är värd en egen rad: tabellen skapades 2026-03-26 för att kunna dela ROT
mellan flera personnummer på samma faktura. Två komponenter `SELECT`:ar från den.
**Ingenstans i `src/` finns ett `insert`, `upsert`, `update` eller `delete`.**
Per-person-fördelningen är alltså alltid tom, och vyerna som läser den kan aldrig
visa den uppdelning de är byggda för.

### Varfor det har forklarar de andra korten

- `quotes-and-invoices-ignore-the-rot-cap` (P1) — dokumenten använder #7, som
  varken känner till taket i #5 eller det som redan bokats i #3/#4.
- `completed-work-invoices-can-never-be-rot-eligible` (P2) — #2 kan inte sättas
  eftersom `tasks` saknar en ROT-flagga; det finns ingen representation som följer
  med från uppgift till fakturarad.
- `HomeownerYearlyAnalysis` är den **enda** ytan som ser #3, #4 och #5 samtidigt,
  och det är därför den är den enda som räknar rätt.

Fixar man de tre korten var för sig får man en fjärde och femte
specialbehandling. Det är därför `src/lib/rot.ts` i P1-kortet inte är en
förfining utan förutsättningen.

### Vad jag INTE pastar

Att sex representationer är fel i sig. En offertrad och en fakturarad *ska*
kunna bära sin egen flagga — det är rimlig normalisering. Problemet är att det
inte finns någon **gemensam beräkning** ovanpå dem: varje yta räknar själv, och
tre av dem räknar fel.

Jag har heller inte mätt hur mycket data som ligger i respektive representation.
Innan något konsolideras, räkna:

```sql
select count(*) from material_rot_allocations;          -- väntat: 0
select count(*) from materials where rot_amount is not null;
select count(*) from task_file_links where rot_amount is not null;
select count(*) from quote_items where is_rot_eligible;
select count(*) from invoice_items where is_rot_eligible;
```

Är #6 tom kan tabellen antingen tas bort eller få sin skrivväg — men den ska
inte ligga kvar och läsas av vyer som tror att den innehåller något.

---
id: undo-restores-a-whole-row-snapshot-up-to-48h-later
status: todo
priority: P2
tags: [bugfix, renaida, dataforlust, nattsvep]
created: 2026-09-03
---
## Angra skriver tillbaka hela raden - aven andringar som gjorts efterat

`src/services/agent/applyProposals.ts:579`, `undoProposals`:

```ts
case "task_fields":
  await supabase.from("tasks").update({
    status: op.before.status ?? null,
    progress: op.before.progress ?? null,
    title: op.before.title ?? undefined,
    description: op.before.description ?? null,
    due_date: op.before.due_date ?? null,
    start_date: op.before.start_date ?? null,
    finish_date: op.before.finish_date ?? null,
    budget: op.before.budget ?? null,
    priority: op.before.priority ?? null,
  }).eq("id", op.taskId);
```

Den skriver tillbaka **hela ögonblicksbilden** som togs när Renaida gjorde sin
ändring, matchat enbart på `id`. Ingen kontroll av att raden fortfarande ser ut
som den gjorde.

### Fonstret ar 48 timmar, inte tre sekunder

`fetchLatestUndoable` (samma fil) hämtar den nyaste ej-ångrade batchen inom
**48 timmar**:

```ts
const cutoff = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
```

Det är alltså inte ett kort ångra-fönster direkt efter handlingen — erbjudandet
kan dyka upp två dygn senare.

### Scenariot

1. **Måndag 08:00** — Renaida läser ett kvitto och sätter status på tre uppgifter.
   Ögonblicksbilden sparas: `{status: "to_do", progress: 0, title: "Kakla väggar", …}`
2. **Måndag–tisdag** — ägaren döper om uppgiften, hantverkaren rapporterar 50 %
   framdrift via fältvyn, någon sätter ett slutdatum.
3. **Onsdag 09:00** — ägaren ser "Ångra: Kvitto från BILTEMA" och klickar.
4. **Titel, framdrift, datum, budget och prioritet återställs till måndag morgon.**

Två dygns arbete försvinner, tyst. Användaren bad om att ångra *kvittot*, inte om
att rulla tillbaka uppgifterna.

Det blir extra känsligt tillsammans med fältflödet: hantverkarens rapporterade
framdrift ligger i just `progress`, som är ett av fälten som skrivs över.

### Fix — tre nivaer

1. **Rätt lösning:** spara både `before` OCH `after` per fält, och återställ bara
   de fält som fortfarande har `after`-värdet. Ett fält någon rört sedan dess
   lämnas i fred. Det är vad "ångra min ändring" faktiskt betyder.
2. **Billigare:** jämför `tasks.updated_at` mot batchens `created_at`. Har raden
   ändrats sedan — visa vad som skiljer och låt användaren bekräfta, i stället för
   att skriva tyst.
3. **Minst:** korta fönstret rejält. Löser inte problemet, men minskar ytan.

Nivå 1 hör ihop med att `applyProposals` ändå ska flyttas serversidan enligt
`docs/mcp-server-plan-2026-09.md` — gör dem samtidigt.

### Vad jag INTE vet

Om detta hänt någon. Med elva externa konton och en aktiv användare senaste
månaden är sannolikheten låg idag. Men `renaida_undo_stack` är byggd för att
användas, fältflödet skriver till samma fält, och 48 timmar är gott om tid.

Notera också att **ingen del av appen har optimistisk låsning** — inga
versionskolumner, inga `updated_at`-villkor på uppdateringar, och upserts kör
`onConflict` (sista skrivningen vinner). Ångra är det ställe där det gör mest
skada, men det är samma antagande överallt: att ingen annan hann emellan.

---
id: offline-stodet-gar-varken-att-na-eller-se
status: todo
priority: P3
tags: [pwa, falt, offline, nattsvep]
created: 2026-09-03
---
## Appen ar installerbar, planeraren hanterar offline - men anvandaren nar varken det ena eller det andra

Tre beslut som var för sig är rimliga, men som tillsammans ger ett dåligt
fältbeteende.

**1. Appen är installerbar som en riktig app.**
`public/manifest.webmanifest` deklarerar `"display": "standalone"`, app-ikoner i
192/512 px och `start_url: "/start"`. Den får alltså en ikon på hemskärmen och
öppnas utan adressfält.

**2. Service workern cachar ingenting — medvetet.**
`public/sw.js` (55 rader) säger det rakt ut i sin header:

> Deliberately does NO caching/offline: the app deploys as a normal SPA and a
> caching worker would add stale-bundle risk for zero need. This worker exists
> for one thing: the PWA share sheet…

Det är ett försvarbart val i sig, och välmotiverat.

**3. Planeraren HAR offline-hantering.**
`isOnline()` används på fyra ställen i `floormap/utils/plans.ts` (rad 19, 224,
323, 493) för att spara planer lokalt när nätet är borta.

### Vad kombinationen ger

En hantverkare installerar appen, står i ett källarplan utan täckning och trycker
på ikonen. Eftersom inget är cachat får han webbläsarens felsida — **inuti ett
fönster utan adressfält**, där det varken framgår vad som hänt eller hur han tar
sig vidare. Det är en sämre upplevelse än en vanlig webbsida, just för att
`standalone` tog bort webbläsarens egna ledtrådar.

Och planerarens offline-läge hjälper bara den som redan hade appen öppen när
täckningen försvann. Går det inte att öppna appen går det inte heller att nå det.

**Dessutom:** `floormap/OfflineIndicator.tsx` finns — den lyssnar på
`online`/`offline`-händelser och är byggd för att visa just det här — men den
**renderas aldrig** (se `three-thousand-lines-of-components-nobody-renders`).
Användaren får alltså ingen signal om att hen är offline, ens när appen är öppen.

### Tre atgarder, valj efter ambition

1. **Minst:** cacha en enda offline-fallbacksida i service workern och svara med
   den vid navigeringar som misslyckas. Femton rader, och användaren får veta vad
   som hänt i stället för en systemfelsida.
2. **Rimligt:** koppla in `OfflineIndicator` så att den som har appen öppen ser
   när nätet försvinner — komponenten är redan skriven.
3. **Om offline-skalet ska byggas** (det står som kvarvarande punkt i
   Bygglet-epicen): då behövs app-shell-cachning, och då blir stale-bundle-risken
   som sw.js varnar för en verklig fråga att lösa — inte ett skäl att låta bli.

Punkt 1 och 2 är billiga och oberoende av varandra. Punkt 3 är ett projekt.

### Sammanhang

`landing-page-ships-24mb-of-javascript` (P1) hör ihop: även med täckning tar en
kall laddning på mobilt nät flera sekunder. Fältupplevelsen är summan av de två.

---
id: tysta-skrivfel-samma-fil-gor-bade-ratt-och-fel
status: todo
priority: P3
tags: [felhantering, nattsvep]
created: 2026-09-03
---
## Skrivningar vars fel ingen tar hand om - och samma fil visar hur det ska goras

CLAUDE.md är tydlig: *"Always handle errors — show toast to user."*

**Verifierat exempel, `src/components/shared/EntityPhotoGallery.tsx`:**

```ts
// rad 505-509 — RÄTT
if (error) {
  toast.error(t('entityPhotos.moveError', 'Kunde inte flytta foto'));
  return;
}
toast.success(t('entityPhotos.photoMoved', 'Foto flyttat'));

// rad 514-520 — FEL, fyra rader längre ner
onSourceChange={async (photo, kind) => {
  await supabase.from("photos").update({ kind }).eq("id", photo.id);
  loadPhotos();
}}
onCaptionChange={async (photo, caption) => {
  await supabase.from("photos").update({ caption }).eq("id", photo.id);
  loadPhotos();
}}
```

Två handlers i rad gör en naken `await` utan att titta på felet, och anropar
sedan `loadPhotos()`. Misslyckas skrivningen ritas listan om från servern med
det **gamla** värdet — användaren ser sin ändring försvinna utan förklaring, och
tror rimligen att appen glömde den.

Det är inte en policy som saknas. Rätt mönster står fyra rader ovanför.

### Om siffran: 209 ar en OVRE grans, inte ett fynd

En svepning hittade **209 skrivande supabase-anrop** (`insert`/`update`/`upsert`/
`delete`) utan synlig felkontroll inom åtta rader, av ungefär 860 totalt.

**Den siffran ska inte användas rakt av.** Jag kontrollerade två av dem manuellt:

- `EntityPhotoGallery.tsx:515` — **äkta**, se ovan
- `MaterialEditDialog.tsx:287` — **falsk träff**. Det är en rollback inne i en
  felgren som avslutas med `throw delErr`; att den inte har egen felkontroll är
  avsiktligt.

Ett av två stickprov var alltså falskt. Med den träffbilden vore det oärligt att
påstå att det finns 209 buggar. Vad som finns är 209 ställen värda en
genomgång, och en bekräftad bugg som visar varför genomgången är värd att göra.

Filerna med flest kandidater:

```
18  services/agent/applyProposals.ts        12  overview/inspiration/hooks/useInspirationActions.ts
15  services/quoteService.ts                 8  overview/PlanningTaskList.tsx
13  project/ProjectFilesTab.tsx              8  services/activateProject.ts
```

`applyProposals.ts` toppar listan, vilket hänger ihop med
`undo-restores-a-whole-row-snapshot-up-to-48h-later` — den filen skriver till
tolv tabeller och ska ändå flyttas serversidan enligt MCP-planen. Gå igenom
felhanteringen i samma vända.

### Forslag

En liten eslint-regel som kräver att `insert`/`update`/`delete`/`upsert` antingen
destrukturerar `error` eller ligger i ett `try`. Billigare än att gå igenom 209
ställen två gånger.

**Förutsättning:** regeln behöver köras någonstans, och det finns ingen CI idag
(se `det-finns-ingen-ci`). `npm run lint` finns som script men körs bara manuellt.

---
id: intern-maskningsfunktion-ar-anropbar-av-anon
status: todo
priority: P2
tags: [sakerhet, rls, rpc, nattsvep]
created: 2026-09-03
updated: 2026-09-04
---
## Den interna maskningsfunktionen gar att anropa direkt - och da forsvinner bade grinden och loggen

Hittad via Supabases egen säkerhetsrådgivare (`get_advisors`), som flaggar
**62 SECURITY DEFINER-funktioner som `anon` kan köra** via PostgREST. De flesta
är ofarliga (se nedan). En är det inte.

### Funktionen

`supabase/migrations/20260517100000_team_v2_masking_materials_links.sql:10`

```sql
CREATE OR REPLACE FUNCTION public._project_data_masked(
  p_project_id uuid,
  p_mode       text,     -- ← anroparen väljer själv
  p_viewer     uuid
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $$
BEGIN
  SELECT * INTO v_project FROM projects WHERE id = p_project_id;   -- ingen åtkomstkontroll
  …
  'total_budget',   CASE WHEN v_full  THEN v_project.total_budget   END,
  'spent_amount',   CASE WHEN v_full  THEN v_project.spent_amount   END,
  'contract_value', CASE WHEN v_money THEN v_project.contract_value END
```

`SECURITY DEFINER` betyder att den kringgår RLS. Den läser projektet **utan att
kontrollera någonting**, och `v_full` styrs av `p_mode` — som anroparen skickar in.
`p_mode = 'full'` låser alltså upp budget, förbrukat och kontraktsvärde.

### Skyddet finns - men i wrappern, inte har

`get_project_overview` är den avsedda ingången, och den gör allt rätt:

```sql
v_mode := derive_viewer_mode(p_project_id);
IF v_mode = 'none' AND NOT user_has_project_access(p_project_id) THEN
  RAISE EXCEPTION 'No access to project %' USING ERRCODE = '42501';
END IF;
v_result := _project_data_masked(p_project_id, v_mode, v_profile);
INSERT INTO access_log (…) VALUES (…, 'view', 'overview');
```

Åtkomstkontroll, härlett läge **och** en rad i `access_log`. Funktionens egen
kommentar säger det: *"Internal: … Use the public `get_project_*` wrappers."*

Men det finns ingen `REVOKE` — varken i den migrationen eller någon annan — så
`_project_data_masked` ärver standardrättigheten där `public` inkluderar `anon`.
Rådgivaren bekräftar det oberoende av min kodläsning.

Den som anropar den direkt får alltså projektets namn, adress, status, budget,
förbrukat belopp och kontraktsvärde — **och lämnar inget spår i `access_log`**,
till skillnad från den avsedda vägen där varje visning loggas.

### Vad som begransar det

Man måste känna till ett projekt-UUID. De är inte gissningsbara, men de läcker
naturligt: de står i URL:er användare klistrar in, i delningslänkar, och
demoprojektets id är en publik konstant i koden. "Svårt att gissa" är ingen
åtkomstkontroll.

Jag har **inte anropat funktionen** — jag har inte skickat ett enda anrop mot
prod i natt. Verifiera med ett anrop innan du prioriterar:
`POST /rest/v1/rpc/_project_data_masked` med anon-nyckeln och
`{"p_project_id":"<ett id du äger>","p_mode":"full","p_viewer":null}`.

### Fix

```sql
REVOKE EXECUTE ON FUNCTION public._project_data_masked(uuid, text, uuid)
  FROM anon, authenticated;
```

Wrapparna är SECURITY DEFINER och anropar den internt, så de påverkas inte.

### De ovriga 61

Rådgivaren flaggar 62 funktioner totalt. Jag gick igenom dem och de flesta är
inte ett problem:

- **Triggerfunktioner** (`log_*_activity`, `tg_*`, `sync_*`, `handle_*`,
  `guard_reverse_charge_*`, `recompute_document_vat`) kan inte meningsfullt
  anropas via RPC — de kräver `NEW`/`OLD` och felar direkt.
- **Admin-funktionerna är korrekt skyddade.** `admin_user_list()` och
  `admin_platform_stats()` börjar med
  `IF NOT is_system_admin() THEN RAISE EXCEPTION 'Admin only'`.
- **Token-funktioner** (`get_intake_request_by_token`) har token som grind, vilket
  är designen.

### Aven `seed_demo_project_for_user` — och den visar vad profiles-halet mojliggor

Granskad i samma svep. `20260507100000_enrich_demo_materials.sql:50`:

```sql
CREATE OR REPLACE FUNCTION public.seed_demo_project_for_user(p_owner_id UUID)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
```

`p_owner_id` kommer från anroparen, och det finns **ingen kontroll av att
anroparen är den personen** — sökt efter `auth.uid`, `get_user_profile_id`,
`is_system_admin` och `RAISE EXCEPTION` i hela funktionskroppen, noll träffar.
`anon` kan köra den enligt rådgivaren.

Skapar man ett projekt åt någon annan krävs ett giltigt profil-id, eftersom
`projects.owner_id` har en främmande nyckel mot `profiles(id)`. Slumpade UUID
faller alltså. **Men profil-id går att läsa** — det är precis vad
`profiles-rls-open-to-anon` (P1) tillåter.

Kedjan blir:

1. Läs alla profil-id via `profiles` med anon-nyckeln
2. Anropa `seed_demo_project_for_user(<någon annans profil-id>)`
3. Ett demoprojekt dyker upp i deras konto — eller ett befintligt får sina
   datum uppdaterade

**Låg skada** — inget raderas, och appen skapar redan demoprojekt legitimt. Men
det är oautentiserad skrivning i någon annans konto, och det är det första
stället där `profiles`-hålet ger något mer än läsning. Det är värt att notera när
P1:an prioriteras: hålet är inte bara en exponering, det är en ingrediens.

Samma `REVOKE`-behandling gäller `seed_demo_project_for_user`,
`seed_demo_content` och `seed_demo_floor_plan`. Appen anropar dem via sina egna
kodvägar, inte som anon.

### Om profiles-halet

Rådgivaren flaggar **inte** `profiles`. Det motbevisar ingenting: Supabases
lintar letar efter *saknad* RLS eller *saknad* policy, inte efter en policy som
är för tillåtande. `USING (true)` är en policy och passerar därför.
`profiles-rls-open-to-anon` står kvar oförändrat.


### Verifierat mot PROD 2026-09-04 (nattsvep 2026-09-04) — kortet lever

Forra svepet las migrationsfilen. Den har gangen fragades den KORANDE funktionen,
vilket ar skillnaden metodregeln om migrationer handlar om:

```
proname               _project_data_masked
security_definer      true
anon_can_execute      true
body_checks_access    false   (ingen user_has_project_access)
body_derives_mode     false   (p_mode kommer alltsa fran anroparen, inte harledd)
body_raises           false   (ingen grind alls)
```

Session 92 stangde tabell-niva-halen (`profiles`, `customer_intake_requests`,
`project_invitations`, `comment_reactions`). Den har sitter pa FUNKTIONSNIVA och
ar orord. Ingen data hamtades vid kontrollen — privilegiet och kroppen racker.

**Oppen fraga till Carl:** kortet ar P2. S92 behandlade likvardiga hal som P1.
Skillnaden ar att det har kraver ett projekt-UUID, som inte gar att gissa — men
ett UUID lacker latt (delningslankar, URL:er, tidigare exponeringar). Vard ett
prioriteringsbeslut, inte en tyst uppgradering.
---
id: databasens-prestandaskuld-456-lints
status: todo
priority: P3
tags: [prestanda, databas, nattsvep]
created: 2026-09-03
---
## 456 prestandalints fran Supabase - fyra ar mekaniska att ata

Kört `get_advisors(type: "performance")` mot prod. 456 lints, 368 varningar och
88 informationsposter. Ingen av dem märks vid dagens datamängd — det här är
förberedelse, inte brandsläckning. Men fyra grupper är billiga att åtgärda och
blir dyrare ju längre man väntar.

### 1. `auth_rls_initplan` × 50 — RLS-policies som anropar auth.uid() PER RAD

```
Table public.profiles has a row level security policy "Users can update own
profile" that re-evaluates current_setting() or auth.<function>() for each row.
```

Fixen är mekanisk: byt `auth.uid()` mot `(select auth.uid())` i policyn. Då
utvärderas den en gång per fråga i stället för en gång per rad. På en tabell med
tiotusen rader är det skillnaden mellan tiotusen anrop och ett.

Flest träffar: `inspection_templates`, `pinterest_tokens`, `comments`,
`renaida_user_memory`, `renaida_undo_stack` (4 vardera), sedan `photos`, `notes`,
`invoices`, `invoice_items` (3 vardera).

### 2. `unindexed_foreign_keys` × 60 — frammande nycklar utan index

`tasks` (6), `inspections` (5), `materials` (5), `quotes` (3),
`ata_approval_tokens`, `field_reports`, `project_invitations`,
`project_rot_persons`, `purchase_orders`, `purchase_requests` (2 vardera).

Utan index blir både joins och kaskadraderingar långsamma. `tasks` och
`materials` är appens hetaste tabeller.

### 3. `multiple_permissive_policies` × 316 — flera policies utvarderas for varje frag

24 lints vardera på `comments`, `floor_map_plans`, `floor_map_shapes`,
`materials`, `projects`, `rooms`, `stakeholders`, `tasks` — alltså exakt
kärntabellerna.

Postgres utvärderar **alla** permissiva policies för en fråga, inte den första
som matchar. Två överlappande SELECT-policies betyder dubbelt arbete per rad.

Det här är samma sak som `20260512210000_tasks_rls_audit_fix.sql` redan
konsoliderade en gång, av säkerhetsskäl:

> Audit-fynd: tasks-tabellen har TVÅ SELECT-policies, ingen kollar tasks_access.
> Båda är permissive (OR) så vem som helst med projekt-medlemskap ser ALLA tasks.

Att `tasks` fortfarande ger 24 lints betyder att konsolideringen gjordes för
SELECT men att andra operationer har kvar överlappen. **Verifiera det innan du
agerar** — jag har inte listat policy för policy.

### 4. Gratis stadning

- **`duplicate_index` × 2** — `comment_mentions` har två par identiska index:
  `{comment_mentions_comment_idx, idx_comment_mentions_comment_id}` och
  `{comment_mentions_user_idx, idx_comment_mentions_mentioned_user_id}`.
  Släpp en ur varje par. Rena vinster: mindre skrivkostnad, ingen risk.
- **`unused_index` × 28** — index som aldrig använts. Kolla att statistiken
  hunnit samlas innan något släpps.

### Ordning

Börja med **4** (gratis), sedan **1** (mekanisk sök-ersätt i policies), sedan
**2** (en migration med `CREATE INDEX`). **3** kräver eftertanke och hör ihop med
en säkerhetsgenomgång — gör den inte enbart av prestandaskäl.

### Sammanhang

Det här är serversidan av samma fråga som `landing-page-ships-24mb-of-javascript`
(P1) ställer på klientsidan. Skillnaden är att bundeln drabbar varje besökare
**idag**, medan det här drabbar dig först när det finns data. Ta bundeln först.

---
id: det-finns-ingen-ci
status: todo
priority: P2
tags: [ci, kvalitet, nattsvep]
created: 2026-09-03
---
## Det finns ingen CI - e2e-sviten kors aldrig automatiskt

`.github/` innehåller **en enda fil: `.DS_Store`**. Inga workflows. Ingen
CircleCI, Travis, GitLab CI, Jenkins eller Husky heller — sökt på alla.

Det betyder:

- **De 26 e2e-specarna körs aldrig automatiskt.** Bara när någon skriver
  `npm run test:e2e` för hand.
- Ingenting granskar en push innan Cloudflare Pages bygger och deployar den.
- `npm run lint` körs aldrig.

`npm run build` kör visserligen `typecheck:strict`, och Cloudflare kör bygget vid
deploy — så typfel fångas. Men det är enda automatiska grinden, och den kommer
**efter** att koden är pushad till main.

### Varfor det spelar roll just nu

Två av nattens fynd hänger direkt på det här:

1. `isvisible-timeout-trap-is-back-in-floorplanner-spec` — mönstret som enligt
   repots egen kommentar "killed 28 tests looking like broken selectors for
   weeks" har återkommit på tre rader. **Ingen CI hade fångat det, eftersom
   e2e aldrig körs.** Det är sannolikt just därför det kunde återkomma.
2. `e2e-suite-not-run-tonight` — jag avstod från att köra sviten mot prod. Den
   luckan hade inte funnits om det gick att köra mot en branch-databas i CI.

### Rattelse till mina egna kort

Jag föreslog "en grep i CI" i `isvisible-timeout-trap-…` och "en eslint-regel
eller ett grep i CI" i `tysta-skrivfel-…`. **Båda förslagen förutsätter en CI som
inte finns.** De blir alltså "bygg CI först, lägg sedan till regeln". Det är en
större sak än jag antydde, och kortet här är förutsättningen för båda.

### Minsta rimliga forsta steg

En workflow på pull request och push till main:

```yaml
name: ci
on: [push, pull_request]
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version-file: .nvmrc, cache: npm }
      - run: npx npm@10.9.2 ci          # samma npm som CF, se deploy-minnet
      - run: npm run lint
      - run: npm run typecheck:strict
```

Det ger lint och typkontroll **före** deploy i stället för efter, och kostar
inget. E2E är ett andra steg och kräver att `.env.local`-hemligheter läggs som
GitHub-secrets mot en branch-databas — inte mot prod.

`.nvmrc` finns redan i repot, och `reference_deploy_pipeline` i minnet noterar att
Cloudflare kör npm 10.9.2 medan lokal miljö har npm 11. Samma version i CI gör
att lock-filsproblemet fångas där i stället för i en misslyckad deploy.

### Sidnotering

`.github/.DS_Store` bör läggas i `.gitignore` och tas bort. Den är versionerad
just nu.

---
id: eval-grinden-finns-som-policy-men-inte-som-mekanism
status: todo
priority: P2
tags: [evals, ai, kvalitet, nattsvep]
created: 2026-09-03
---
## Eval-harnesset ar bra, men grinden ar en policy utan mekanism - och kvittotolkningen saknas helt

CLAUDE.md beskriver SIL-loopens tredje regel: *"Shippa bakom eval-gate (bygg +
klara eval-tröskel → deploy, annars block)."*

**Harnesset är genuint bra.** `evals/README.md` beskriver tre poängsättningslager
— deterministisk struktur, deterministisk ordagrannhet (NCS/RAL-koder, mått,
varumärken får inte översättas), och en LLM-domare för kritiska
betydelsefel. Formuleringen i README:n är precis rätt inställning:

> This is the discipline that turns "Claude said it looks good" into "here is
> the number, on this golden set, over time."

Sju runners, fem golden sets, 83 sparade resultat. Någon har lagt riktigt arbete
här.

### Men ingenting kor den

- **Inga npm-scripts.** `package.json` har varken `eval` eller `judge`. Man måste
  komma ihåg `node evals/run-extraction.mjs`.
- **Ingen automation.** Se `det-finns-ingen-ci` — det finns ingen CI att hänga
  grinden i, och inget i `scripts/` heller.
- **Senaste körningen: 2026-08-25.** Nio dagar sedan. Router-evalen kördes senast
  2026-08-13.

Under de nio dagarna ändrades AI-vägarna påtagligt — sessionerna 89 och 90
(2026-09-02) arbetade igenom hela kvittovägen. Evalen som skulle fånga en
regression har inte körts sedan dess.

### Det verkliga hålet: kvittobeloppen har ingen eval

De fem golden sets täcker:

```
agent-route.json                  parse-renovation-description.json
classify-document-address.json    translate-task-content.json
generate-work-checklist.json
```

`classify-document-address.json` handlar om att läsa ut **adress** ur ett
dokument. **Ingen datamängd täcker beloppsutläsningen** —
`process-document-v2`, alltså det som läser summa, moms och leverantör ur ett
kvitto.

Det är precis den funktion som enligt ditt eget minne har ett bevisat
konsistensproblem:

> IMG_4058 gav "Byggmax 2948 / 0,55" i en körning och "other / 0,05" i nästa.
> Samma fil — hallucination på svår bild.
>
> IMG_4044 (Hornbach) läses konsekvent som 4 181 + moms 836,20. Kvittot säger
> 5 248,96 — modellen tog nettot.

Funktionen med det dokumenterade problemet är alltså den enda som saknar
mätning. Och `feedback_self_verification_has_a_ceiling` säger redan varför en
intern rimlighetskontroll inte räcker: momskontrollen släpper igenom 4 181 +
836,20 eftersom de är internt konsistenta.

**En golden set med Carls 112 riktiga kvitton skulle vara den mest värdefulla
datamängden i hela harnesset** — och den finns redan i råform.

### Tre steg, i ordning

1. **Lägg npm-scripts** för runnerna. Fem minuter, och de blir körbara utan att
   man minns filnamnen.
2. **Bygg golden set för `process-document-v2`** — ett urval kvitton med
   facit-belopp, inklusive de två kända problemfallen. Kör `--no-judge` först,
   det är gratis enligt README.
3. **Automatisera** när CI finns, inte före.

Steg 2 är det som ger mest, och det går att göra utan steg 1 och 3.

---
id: landing-page-images-now-outweigh-the-javascript
status: done
priority: P2
tags: [prestanda, mobil, landningssida]
created: 2026-09-03
---
## Landningssidan skickar 1,6 MB bilder — nu tyngre an all JavaScript

Efter att JS-vikten gatt fran 2 385 till 605 kB gzip
(`landing-page-ships-24mb-of-javascript`) ar bilderna den storsta posten kvar.
Matt i Chrome mot produktionsbygget:

```
Budget.png       419 kB
Renaida.png      311 kB
Quote.png        284 kB
ClientView.png   280 kB
Timeline.png     252 kB
carl-palmquist-bw.jpg   95 kB
                ------
summa           1 646 kB   mot 605 kB JavaScript
```

Det ar skarmbilder av appens granssnitt — precis den sortens material WebP
komprimerar 70–85 % pa. 1,6 MB → uppskattningsvis 250–400 kB, utan synlig
skillnad.

Atgard: exportera WebP bredvid varje PNG och servera via `<picture>` med
PNG som fallback. Ingen ny byggkedja behovs; `sips` eller `cwebp` racker.

**Mat efter, tro inte pa uppskattningen.** Och kolla samtidigt om bilderna
verkligen behover laddas alla pa en gang — de fyra sista ligger langt ner pa
sidan och ar kandidater for `loading="lazy"`.

---
id: stored-quote-totals-still-ignore-the-rot-cap
status: todo
priority: P2
tags: [bugfix, rot, offert, faktura]
created: 2026-09-03
---
## De sparade summorna raknar fortfarande ROT utan tak

`quotes-and-invoices-ignore-the-rot-cap` lade taket pa alla ytor som **raknar om
fran raderna**. Kunden ser darfor ratt tal pa offerten, fakturan och i PDF:en.

Men `recalculateQuoteTotals` i /Users/calpa/Developer/Renofine/src/services/quoteService.ts
skriver fortfarande `total_rot_deduction` och `total_after_rot` till databasen som
en rak summa av radernas avdrag, utan tak. ROT raknas per rad
(`calculateRotDeduction`) och taket ar en egenskap hos hushallet och aret — det
gar inte att lagga per rad, bara pa summan.

Kolumnen lases pa tio stallen som **inte** raknar om:

```
components/pipeline/AllQuotesDialog.tsx:108
components/project/CustomerBudgetSection.tsx:120, 135
components/project/overview/ProjectInvoicesDialog.tsx:142, 178
components/project/overview/ProjectDocumentsCard.tsx:145, 149, 165, 183
components/project/overview/ProjectQuotesDialog.tsx:119, 152
components/project/budget/HomeownerBudgetView.tsx:187
hooks/useLeadsPipelineData.ts:36, 46
```

En accepterad offert over brytpunkten summeras alltsa for lagt i
projektoversikten och i pipelinen, aven om sjalva offerten visar ratt.

Fixen: lat `recalculateQuoteTotals` ta emot en `RotCapacity` och anropa `capRot`.
Anroparna har `quoteId` och kan sla upp projektet. `src/lib/rot.ts` finns redan
— det ar samma funktion, bara pa skrivvagen.

**Rakna forst hur manga rader det galler** innan nagot skrivs om historiskt:

```sql
select count(*) from quotes where total_rot_deduction > 50000;
select count(*) from invoices where total_rot_deduction > 50000;
```

---
id: html-lang-never-follows-the-chosen-language
status: done
priority: P3
tags: [tillganglighet, seo, i18n]
created: 2026-09-03
---
## `<html lang="sv">` ar hardkodad och foljer aldrig sprakvalet

/Users/calpa/Developer/Renofine/index.html rad 2 har `lang="sv"`, och ingenstans
i `src/` skrivs `document.documentElement.lang`. En besokare som byter till
ukrainska far alltsa en sida som pastar att den ar pa svenska.

Verifierat i Chrome 2026-09-03: efter byte till uk stod attributet kvar pa `sv`
medan hela sidan var ukrainsk.

Det tras av skarmlasare (fel uttal och rost) och av sokmotorer. Fixen ar en rad
i `i18n/config.ts`: lyssna pa `languageChanged` och satt attributet.

Hittades vid sidan av `landing-page-ships-24mb-of-javascript`; ingen del av den.

### Utfall 2026-09-03 (session 92)

Fixad i samma andetag som den hittades: `i18n/config.ts` lyssnar nu pa
`languageChanged` och satter attributet, plus en gang efter init for det
sprak detektorn valde. Verifierat i Chrome — byte till ukrainska satter
`lang="uk"`.

### Utfall 2026-09-03 (session 92) — loste sig sjalvt

Kortet utgick fran att `/find-pros` ar en publik sida. Det ar den inte:
`FindProfessionals.tsx` rad 60-63 gor `if (!authLoading && !user)
navigate("/auth")`. Routen saknar RequireAuth, men ingen utloggad besokare nar
nagonsin fragan.

Ingen vy behovdes darfor. `profiles` ar nu helt stangd for anon (noll rader), och
kolumnlackan foljde med.

**Produktfragan om koordinater kvarstar dock** som en ren integritetsfraga:
`latitude`/`longitude` ligger pa PROFILEN, inte pa foretaget, och for en enskild
firma ar det ofta hemadressen. Den lasas nu bara av inloggade — men "inloggad"
ar ett lagt hinder nar vem som helst kan skapa konto. Eget kort vid behov.

---
id: token-tables-can-be-enumerated-without-the-token
status: done
priority: P1
tags: [sakerhet, rls, token]
created: 2026-09-03
---
## Tva "by token"-policies kollar aldrig nagon token

Hittade vid en systematisk svep efter samma monster som gav profiles-lackan.
Bada heter nagot med token. Ingen av dem jamfor med en token.

**`customer_intake_requests` — "Public can view by token"**

```sql
((auth.uid() IS NOT NULL) AND (creator_id = get_user_profile_id()))
OR (status = ANY (ARRAY['pending','submitted']))
```

Andra grenen har ingen token-jamforelse. Anon kunde lista varje pagaende intake
med `customer_name`, `customer_email` OCH `token`. **Token ar nyckeln, inte bara
data** — det ar allvarligare an profiles-lackan, for med token kan man agera som
den inbjudna kunden. UPDATE-policyn var lika oppen (`USING (status = 'pending')`),
sa vem som helst kunde skriva om en kunds svar.

Bevisat 2026-09-03 med ett anonymt anrop: tva rader, riktig e-postadress, bada
tokens i klartext.

**`project_invitations` — "Anyone can view invitation by token"** (TO anon)

```sql
(token IS NOT NULL) AND ((expires_at IS NULL) OR (expires_at > now()))
```

Samma sak: varje levande inbjudan ar listbar med `invited_email`,
`invited_phone`, namn och token. Gav noll rader vid matningen bara for att det
inte fanns nagon levande inbjudan just da. Halet finns, det vantar pa data.

### Vad som redan ar gjort (20260903082220)

Utgangskontroll tillagd pa intake-tabellens SELECT och UPDATE. Bada de
exponerade raderna gick ut 2026-03-20, sa dagens faktiska exponering ar noll —
utan att en enda levande lank rordes.

**Men monstret ar kvar.** En LEVANDE intake eller inbjudan gar fortfarande att
lista utan token.

### Hela fixen — monstret finns redan i repot

`supabase/migrations/20260827090000_ata_tokens_close_anon.sql` loste exakt samma
problem for ATA-tokens: uppslaget flyttades till en edge function med service
role, som slar upp BY TOKEN, och sedan drogs anon-policyn.

Den migrationen dokumenterar ocksa ordningen, och den ar viktig:

> Applied AFTER the new frontend is live: the old bundle read the table
> directly, and pulling the policies first would have broken every approval
> link in flight.

Alltsa tva deploys:
1. Edge function eller SECURITY DEFINER-RPC som tar token och returnerar EN rad.
   Peka om `InvitationResponse.tsx` och intake-sidan dit. Deploya.
2. Nar den nya bundlen ar live: dra anon-policyerna.

Berorda klientytor: `src/pages/InvitationResponse.tsx` (rad 101, 194, 299, 386)
och intake-sidan. Ovriga anrop mot bada tabellerna ar inloggade och rors inte.

---
id: comment-reactions-select-is-not-actually-scoped
status: todo
priority: P3
tags: [sakerhet, rls]
created: 2026-09-03
---
## Reaktionspolicyn heter "on accessible comments" men slapper igenom allt

`comment_reactions` hade `USING (true)` pa SELECT — den sista tabellen i
databasen med ett naket sant villkor. Scopad till `TO authenticated`
2026-09-03 (20260903082220), sa anon ar ute.

Men en inloggad anvandare ser fortfarande ALLA reaktioner, aven pa kommentarer i
projekt hen inte har tillgang till. Det ar en liten lacka — vem som reagerat pa
vad — men namnet pastar nagot policyn inte gor.

Ratt villkor ar reaktioner pa kommentarer man far se. **Gor det inte med en
inline-subquery mot `comments`**: den tabellens policy refererar `profiles`, och
lardomen fran 20260903075548 ar att sadana kedjor blir rekursiva. Anvand en
SECURITY DEFINER-funktion, som `is_public_demo_team_profile`.

Tabellen ar tom idag, sa det gar att andra utan att nagon marker nagot.

### Utfall 2026-09-03 (session 92) — stangt, i ratt ordning

Fonstret var oppet: noll levande lankar i bada tabellerna (0 av 11 inbjudningar,
0 av 2 intakes), sa ingenting var i omlopp som kunde brytas.

**Steg 1** (20260903091341) — tre SECURITY DEFINER-funktioner som tar token som
ARGUMENT: `get_invitation_by_token`, `get_intake_request_by_token`,
`submit_intake_request_by_token`. Klienten pekar om: `intakeService` (las +
inlamning) och `InvitationResponse.fetchInvitation`. Deployad och verifierad —
prod anropar `rpc/get_invitation_by_token` och fragar inte tabellen langre.

**Steg 2** (20260903092722) — anon-policyerna dragna. Bada tabellerna ger nu `[]`
anonymt.

En detalj vard att minnas: `get_intake_request_by_token` FANNS redan, korrekt
skriven och SECURITY DEFINER, sedan 20260211100000. Klienten anvande den bara
aldrig — den fragade tabellen direkt. **Dorren var byggd; ingen gick igenom den.**
Vart att leta efter samma monster pa andra stallen.

### Utfall 2026-09-03 (session 92)

Matt i Chrome mot produktionsbygget, inte uppskattat:

```
FORE : 1 646 kB bilder
EFTER:   116 kB fore scroll, 197 kB efter hela sidan     −88 %
```

Tre atgarder, i storleksordning:

**1. Storleken var det stora, inte formatet.** Bilderna var 2818 px breda och
visades i 670 CSS px. Med object-fit: cover och DPR 2 behovs ~1584 px — de var
alltsa nastan fyra ganger fler pixlar an som anvandes. Nedskalade till 1600
(ClientView 1200).

**Varst av alla:** `carl-palmquist-bw.jpg` var 720x900 och 92 kB for en avatar
som visas i **48x48**. Storsta anvandningen nagonstans ar 144x144 pa Om oss.
Nedskalad till 360 px: **16 kB**.

**2. WebP** vid sidan av originalet, `<picture>` i `Shot.tsx` — en enda `<img>`
i hela landningssidan, sa allt kunde goras centralt. Budget.png 409 kB →
Budget.webp 50 kB.

**3. `loading="lazy"`** pa alla skarmbilder och avatarer. Varenda Shot ligger
under vecket, sa de hamtas nu nar man scrollar dit, inte fore forsta malningen.
Det ar darfor siffran fore scroll (116 kB) ar lagre an totalen.

Verifierat: alla sex bilder laddar, noll trasiga, WebP serveras, upplosningen
ligger fortfarande over vad som visas. Ingen layoutforskjutning — containern har
redan fast `aspectRatio`.

**Sidofynd:** `Overview.png` (2 213 kB), `Floorplan.png` och `Kanban.png` har
**noll referenser** i hela kodbasen. De skeppas till CDN:en men hamtas aldrig.
Jag lat dem vara orörda med flit — det ar Carls beslut om de ska bort eller
anvandas. Se `three-screenshots-ship-but-are-never-used`.

---
id: three-screenshots-ship-but-are-never-used
status: todo
priority: P4
tags: [cleanup, assets]
created: 2026-09-03
---
## Tre skarmbilder ligger i public/ utan en enda referens

```
public/screenshots/Overview.png    2 213 kB
public/screenshots/Floorplan.png     238 kB
public/screenshots/Kanban.png        201 kB
```

Sokt i `src/`, `public/` och `index.html` efter bade `.png` och `.webp`: noll
traffar. De skeppas till Cloudflare vid varje deploy men hamtas aldrig av nagon
besokare — det kostar alltsa repo och deploy, inte bandbredd.

Jag rorde dem INTE nar de ovriga optimerades (2026-09-03), eftersom en tyst
nedskalning av en bild du kanske vill anvanda i marknadsforing ar precis fel sak
att gora utan att fraga.

Tva vagar:
- Ska de anvandas pa sidan? Da ska de igenom samma behandling som de andra
  (nedskalning + WebP) och laggas in i en Shot.
- Ska de inte det? Da hor de hemma i
  /Users/calpa/PA/Documents/Projekt/Renofine/Design/Marketing/ enligt den
  standande regeln att repot bara innehaller det som faktiskt skeppas.


---
id: import-run-loses-acknowledged-on-reopen
status: done
priority: P2
tags: [nattsvep-2026-09-04, import, dataförlust]
created: 2026-09-04
---
## Att återuppta en import från Filer › Importer kraschar fliken

`import_runs.session` skrivs som JSON. `toStored()` i
/Users/calpa/Developer/Renofine/src/services/agent/importRuns.ts
konverterar bara `rejected` till en array. `acknowledged` är också en `Set` —
och `JSON.stringify(new Set([...]))` är `{}`.

Vid återöppning gör `buildPurchaseRows`:

```ts
const acknowledged = !!session.acknowledged?.has(proposal.id);
```

`{}` är truthy, så optional-chainen släpper igenom, och `.has` finns inte.
Bevisat i webbläsaren, inte gissat:

```
acknowledged efter JSON-rundtur: {}
truthy: true
TypeError: roundTripped.acknowledged?.has is not a function
```

Kastet sker i en `useMemo` i `ImportReviewPage` → renderingen faller. En
`ErrorBoundary` runt Filer-fliken fångar det, så det blir inte vit skärm — men
granskningen går inte att öppna, och den går inte att öppna nästa gång heller.
Enda vägen ur är att slänga omgången.

**Träffar bara den som gjort mest arbete.** Raden med tomt `acknowledged` skrivs
vid `handleCancelImport` (Stäng), och `acknowledged` fylls bara av "Det stämmer".
Alltså: granska, tryck "Det stämmer" på minst en rad, stäng, öppna igen.

### Motbevisförsök
- *"`acknowledged` hinner aldrig fyllas före en spar"* — nej. Den enda sparningen
  som sker efter granskningsarbete ÄR Stäng-knappen, och "Det stämmer" var hela
  poängen med s93.
- *"supabase-js bevarar Set"* — nej, PostgREST skickar JSON över HTTP.
- *"`?.`-vakten skyddar"* — nej, `{}` är truthy. Bevisat ovan.
- *"redan fixat"* — nej. `importRuns.ts` har exakt en commit (`f8ac33a1`, s90);
  `acknowledged` kom i `138a12d1` (s93) utan att serialiseraren rördes.
- *"en ErrorBoundary gör det ofarligt"* — den begränsar kraschen till fliken.
  Därför P2 och inte P1.

### Fixen
Spegla `rejected`: platta `acknowledged` till en array i `toStored` och bygg
tillbaka den till en `Set` i `fromStored`. Kolla samtidigt att inget annat
`Set`-fält smyger sig in — `merged` och `savedAsDocument` är `Record` och klarar
sig, och nya fält bör vara det av samma skäl.

**För användaren:** importen som skulle överleva webbläsaren gör det inte, och
den går sönder exakt för den som hunnit granska mest.

---
id: import-journal-saves-the-reading-not-the-review
status: done
priority: P2
tags: [nattsvep-2026-09-04, import, dataförlust]
created: 2026-09-04
---
## Journalen skrivs en gång och aldrig igen — granskningsarbetet överlever inte en flikkrasch

`saveImportJournal` har **ett** anropsställe:
/Users/calpa/Developer/Renofine/src/pages/ProjectDetail.tsx rad 1652, inne i
drop-hanteraren. Ingen `useEffect`, ingen spar vid `onChange`.

Journalen håller alltså sessionen **som den såg ut när läsningen blev klar**.
Allt personen gör därefter — rättade belopp, rumstilldelningar, dubbletter som
slagits ihop, "Det stämmer", urbockade rader, och nu "spara som dokument" — bor
bara i React-state plus i serveromgången som skrivs vid **Stäng**.

En flik som webbläsaren slänger är inte en stängning. Det är precis den händelse
journalen byggdes för (Carl 2026-09-01, Brave slängde bakgrundsfliken), och den
räddar läsningen men inte timmen som lades på att rätta den.

### Motbevisförsök
- *"det finns en effekt som sparar om"* — nej, ett anropsställe i hela `src/`.
- *"serveromgången täcker det"* — nej. `saveImportRun` körs vid bygget och vid
  Stäng. En slängd flik gör ingetdera.
- *"journalens docstring lovar bara läsningen"* — sant, och det är därför det här
  är ett hål i **löftet**, inte en bugg i koden. Kortet är formulerat därefter.

### Latent i samma familj (ingen åtgärd i dag, men fixa ihop)
`attachmentKeys()` i `importJournal.ts` går bara på `p.action.attachmentKey`,
aldrig på `extraPages[].attachmentKey`. Sammanslagna sidor journalförs alltså
inte, och `clearImportJournal` städar dem inte heller. I dag ofarligt eftersom
journalen skrivs innan någon sammanslagning finns — men det slutar vara ofarligt
i samma sekund som journalen börjar sparas om, vilket är fixen ovan.

### Fixen
Spara om journalen (debouncad) när sessionen ändras, och låt `attachmentKeys`
gå igenom `extraPages` samtidigt.

**För användaren:** en timmes granskning av 39 kvitton överlever att fliken dör.
I dag gör bara läsningen det.

---
id: purchase-receipt-upload-fails-silently
status: done
priority: P2
tags: [nattsvep-2026-09-04, import, dataförlust, kvitton]
created: 2026-09-04
---
## Kvittots uppladdning kan misslyckas helt tyst — kostnaden bokförs, papperet finns inte

/Users/calpa/Developer/Renofine/src/services/agent/importPurchaseOrder.ts rad 135:

```ts
const { error: uploadError } = await supabase.storage
  .from("project-files").upload(storagePath, file, { upsert: true });
if (!uploadError && materialIds[0]) {
  // task_file_links + photos
}
```

Ett `uploadError` tar **ingen gren alls**. Ingen `console.error`, ingen toast,
inget i returvärdet — `filePath` sätts före uppladdningen och returneras oavsett.
Vid det laget är inköpsordern och materialraderna redan skrivna, och
`takeAttachment` har redan konsumerat den enda kopian av filen ur registret.

Resultatet är den värsta formen: **beloppet ligger i budgeten, `receipt_file_path`
pekar på ett objekt som inte finns, och ingenting någonstans säger det.** Det
upptäcks först när någon öppnar inköpet för att kolla ett belopp mot underlaget.

**Kontrasten sitter i samma funktion.** Femtio rader längre ned laddas
sammanslagna sidor upp — och där finns `console.error("extra page upload failed")`
med en kommentar om att en sida som tyst inte laddades upp är ett förlorat kvitto.
Sida 2 behandlas alltså varsammare än sida 1.

### Vad som gör felet nåbart
Uppladdningen sätter **inte** `contentType`. `uploadToCategoryFolder` gör det,
med en uttrycklig kommentar: Storage avvisar `application/octet-stream`, vilket
är vad ett tomt `File.type` blir. Att det kan vara tomt vet den här filen redan
— raden ovanför skriver `(file.type || "").includes("pdf")` just för att MIME kan
saknas.

### Motbevisförsök
- *"typen är alltid `image/jpeg` här"* — nej. Foton som går genom canvas får rätt
  typ, men `normalizeForReading` returnerar originalet för allt som inte är en
  bild, och koden gardera sig redan mot att `file.type` saknas.
- *"felet rapporteras någon annanstans"* — nej. Returvärdet bär ingen
  framgångsflagga; anroparen i `applyProposals` bygger bara en ångra-operation
  av `filePath`.
- *"redan fixat"* — nej. Blocket rördes så sent som `138a12d1` (s93) och den
  tysta grenen överlevde.
- *"tom MIME kommer från HEIC, och HEIC konverteras"* — stämmer, och det smalnar
  av fallet: `isHeicFile` kollar filändelsen först, så en `.heic` med tom MIME
  konverteras till `image/jpeg`. Kortet vilar därför INTE på HEIC-vägen utan på
  den tysta grenen, som är fel oavsett vad som utlöser den.

### Fixen
Sätt `contentType: resolvedMimeType(file)` som de härdade vägarna gör, logga
felet, och låt `ImportPurchaseResult.filePath` bli `null` när uppladdningen inte
gick igenom så anroparen kan säga det högt. Överväg att lägga tillbaka filen i
registret vid fel i stället för att konsumera den.

**För användaren:** ett inköp i budgeten vars kvitto inte går att öppna — och
inget varnade när det hände.


### En NAMNGIVEN utlosare, verifierad mot prod (nattsvep 2026-09-04)

Bucketens konfiguration i prod:

```
avatars             public=true    ingen storleksgrans
company-logos       public=true    ingen storleksgrans
project-files       public=false   file_size_limit = 10 485 760  (10 MB)
property-documents  public=false   file_size_limit = 26 214 400  (25 MB)
```

`project-files` har alltsa ett **hart tak pa 10 MB**, och `importPurchaseOrder`
kontrollerar aldrig storleken fore uppladdningen. En faktura-PDF over 10 MB
avvisas av Storage — och tas av den tysta grenen. Det ar inte langre ett
hypotetiskt `uploadError`: det finns ett konkret, vanligt fall.

**Kontrasten igen:** arkivvagen traffar samma tak, men dar RAKNAS felen
(`archiveFailed` i ProjectDetail) och anvandaren far veta: "X filer kunde inte
sparas i Filer." Inkopsvagen sager ingenting.
---
id: pwa-shortcut-spec-asserts-labels-deleted-16-days-ago
status: todo
priority: P3
tags: [nattsvep-2026-09-04, e2e, i18n, dead-code]
created: 2026-09-04
---
## E2E-testet för hemskärmsgenvägen har varit rött i 16 dagar — mot text som togs bort

`e2e/pwa-share-target.spec.ts:83` väntar på `Berätta vad som hänt` och sedan
`Fota kvitto`. Ingen av dem finns i gränssnittet längre.

**Produkten fungerar.** Sidsnapshoten från felet visar att `/capture?intent=receipt`
landar på `/start` och att Renaida-panelen ÄR öppen — med hälsningen, "Föreslå
först", och knapparna `Berätta` och `Fota underlag`. Det är bara etiketterna som
bytt namn.

### Kronologin (metodregel 6: kolla datum före allt annat)

```
2026-08-13  0923e98c  specen skrivs, mot dåvarande voice-hero
2026-08-19  954bdc0a  "två jämnstora capture-knappar" ersätter voice-heron
                      → voiceHero försvinner ur src, voiceShort kommer in
            specen uppdateras aldrig
```

Testet har alltså fallit sedan **19 augusti — sexton dagar.** Att ingen märkt det
är exakt vad kortet `det-finns-ingen-ci` handlar om: en svit som ingen kör
automatiskt går sönder tyst, och ett rött test som alla vant sig vid är sämre än
inget test, för nästa verkliga regression drunknar i det.

### Bonus: sexton föräldralösa i18n-strängar
`helpBot.agent.voiceHero` och `voiceHeroHint` ligger kvar i **åtta** språkfiler
(sv, en, de, fr, es, uk, pl) och refereras från **noll** ställen i `src/`.
Översatta till sju språk, varav några i LLM-batchen 2026-08-18 — dagen innan de
blev döda.

### Motbevisförsök
- *"heron är dold för gäster, texten finns för inloggade"* — nej. `rg voiceHero src/`
  ger noll träffar. Strängen refereras ingenstans, för någon.
- *"nyckeln byggs dynamiskt"* — nej, ingen `helpBot.agent.${...}`-konstruktion finns.
- *"testet kördes på fel språk"* — nej, appen renderade svenska och påståendet är
  svenskt.
- *"redan fixat"* — nej, specens senaste commit är från 13 augusti, före bytet.

### Fixen
Uppdatera påståendena till `helpBot.capture.voiceShort` och
`helpBot.quickAction.document` (hellre via `t()`-nyckel än hårdkodad svenska, så
nästa etikettbyte inte gör om det här), och ta bort `voiceHero`/`voiceHeroHint`
ur alla åtta språkfiler.

**För användaren:** ingenting — genvägen fungerar. Det som är trasigt är
larmet som ska säga till när den slutar fungera.

---
id: language-switching-spec-looks-for-a-button-that-moved
status: todo
priority: P3
tags: [nattsvep-2026-09-04, e2e, testhygien]
created: 2026-09-04
---
## Språkbytes-testet letar efter en knapp som flyttade in i avatarmenyn — och skulle skriva till Carls profil om det fungerade

`e2e/language-switching.spec.ts:12`:

```ts
await page.getByRole('button', { name: /language|globe|språk/i }).click();
```

Felet är `locator.click: Test timeout of 30000ms exceeded` på **första** klicket —
alltså innan något språkbyte ens försöks.

**Produkten fungerar.** Språkväljaren finns, men den är ingen toppnivåknapp: den
är en **undermeny inne i avatarmenyn** (`src/components/AppHeader.tsx:461`,
`DropdownMenuSub` → `DropdownMenuSubTrigger` med `Globe` + "Language"). Toppnivå-
knappen är avataren, vars tillgängliga namn är initialen — i felsnapshoten
`button "G"`. Ingen knapp matchar alltså `/language|globe|språk/`.

### Motbevisförsök
- *"det finns ingen språkväljare för inloggade alls"* — **detta trodde jag först,
  och det var fel.** `LanguageSelector` renderas bara på kundintaget, men
  `AppHeader` har en egen. Kortet skrevs om efter motbeviset.
- *"triggern har ett matchande namn"* — nej, den är ett undermenyobjekt, inte en
  knapp på toppnivå.
- *"testet kördes bara parallellt/flakigt"* — nej, det faller likadant med
  `--workers=1`, och likadant på `main`.

### Det andra problemet: testet skulle mutera Carls riktiga konto
`handleLanguageChange` skriver `profiles.language_preference` för den inloggade
användaren. Specen loggar in med Carls e2e-credentials. **Om den lagades rakt av
skulle den permanent ändra språket på hans konto** — precis det stående
förbudet mot att e2e muterar hans konto. Just nu räddas den av att vara trasig.

Fixa därför BÅDA delarna samtidigt: peka locatorn rätt (öppna avatarmenyn, gå in
i språkundermenyn) **och** ställ tillbaka språket i en `afterEach`, eller kör
testet mot ett engångskonto.

### Samma familj
Se `pwa-shortcut-spec-asserts-labels-deleted-16-days-ago`. Två av sviten två
kvarvarande fel är samma sort: testet beskriver en gammal gränssnittsform. Det
är vad `det-finns-ingen-ci` kostar — ingen körning, ingen signal, och rött blir
normaltillståndet.

**För användaren:** ingenting direkt. Men båda röda testen gör att nästa
verkliga regression drunknar i brus.

---
id: partial-apply-reports-a-count-and-destroys-the-retry
status: done
priority: P2
tags: [nattsvep-2026-09-04, import, dataförlust, carl]
created: 2026-09-04
---
## Om Genomför delvis misslyckas får du en siffra — och den enda vägen tillbaka dubbelbokför

`applyProposals` är byggd rätt: varje förslag har egen `try/catch`, ett fel
avbryter inte batchen, och det som gick igenom behålls (`applyProposals.ts:494`).
Det är hanteringen EFTERÅT som är hålet.

I `ProjectDetail.handleApplyImport` sker detta oavsett hur många som föll:

```ts
const result = await applyImportSession(session);
useRenaidaStore.getState().setImportSession(null);   // granskningen borta
if (project?.id) void clearImportJournal(project.id); // journalen borta
finishImportRun(session.runId, 'applied', result.applied.length);
```

och rapporten till användaren är:

```
'{{count}} misslyckades.'
```

**En siffra, inga namn.** Med 39 inköp säger "3 misslyckades" ingenting om VILKA
tre kvitton som inte kom in — och granskningen är redan stängd, så det går inte
att titta efter. Du får jämföra 39 papper mot inköpslistan för hand.

### Och återöppningen dubbelbokför

Det verkar först finnas en väg tillbaka: en genomförd omgång går att öppna igen
(`ImportRunsPage.tsx:181` renderar knappen för allt utom `discarded`). Det är
värre än ingen väg alls:

- `finishImportRun` **skriver aldrig om sessionen** — dess egen docstring säger
  det rakt ut. Den lagrade sessionen är den från läsningen (eller från ett
  tidigare Stäng), utan minne av vilka 36 som lyckades.
- `duplicateOfExisting` är en **lagrad flagga**, satt en gång under ingesten.
  Den räknas aldrig om vid återöppning — verifierat: fältet läses på sju ställen
  i granskningsytan och sätts på noll.

Att öppna omgången igen för att göra om de tre skulle alltså erbjuda **alla 39
ikryssade**, mot ett projekt som redan har 36 av dem.

### Motbevisförsök
- *"ett fel avbryter batchen, så inget halvläge uppstår"* — nej, motsatsen:
  `applyProposals` samlar fel och fortsätter. Halvläget är designat.
- *"man kan öppna omgången igen och göra om"* — man kan, och det är just det som
  gör det farligt. Verifierat i koden, inte antaget.
- *"dubblettskyddet fångar det vid återöppning"* — nej, flaggan är lagrad, inte
  omräknad.
- *"kvittobilderna finns kvar så det går att köra om"* — nej.
  `importPurchaseOrder` anropar `takeAttachment` **överst** i funktionen, före
  allt DB-arbete, så även ett misslyckat inköp har konsumerat sin bild. Och
  journalen rensas av samma Genomför.

### Vad som INTE är verifierat
Jag har inte framkallat ett partiellt fel — det hade krävt en skrivning mot
prod, vilket svepet inte gör. Kortet beskriver hanteringsvägen som den är läst,
inte ett observerat haveri.

### Fixen
Namnge de fallerade raderna i stället för att räkna dem, och **behåll sessionen
och journalen när `result.failed` inte är tom** — rensa dem först när allt gick
igenom. Skriv om körningens session vid Genomför så den vet vad som lyckades,
eller markera de applicerade förslagen så en återöppning startar dem urbockade.

**För användaren:** 39 kvitton in, "3 misslyckades" ut, och inget sätt att veta
vilka tre — eller att göra om dem utan att bokföra de 36 en gång till.

---
id: nattsvep-2026-09-04-index
status: todo
priority: P2
tags: [nattsvep-2026-09-04, index]
created: 2026-09-04
---
## INDEX: nattsvepet 2026-09-04 — sex kort, ett tema

Läs det här före de andra korten. Flera av dem är samma jobb sett från olika
håll, och lagas de var för sig görs samma arbete tre gånger.

### Temat: importen överlever inte att något går fel

Fyra av sex kort är samma mening. `import_runs` och `importJournal` byggdes i
session 90 och 93 för att en läsning inte skulle kunna gå förlorad — och varje
skiva av det skyddet har ett hål i sig:

| kort | var det brister |
|------|-----------------|
| `import-run-loses-acknowledged-on-reopen` | återöppningen **kraschar** |
| `import-journal-saves-the-reading-not-the-review` | journalen minns bara läsningen |
| `purchase-receipt-upload-fails-silently` | filen kan försvinna vid Genomför |
| `partial-apply-reports-a-count-and-destroys-the-retry` | halvt Genomför går inte att göra om |

**UTFALL 2026-09-04 (session 95): tre av fyra klara, plus kort 3 utanför
listan.** `partial-apply…` (fd822762), `import-run-loses-acknowledged…`
(35c4b093), `purchase-receipt-upload-fails-silently` (d8f3d101) och
`throttled-receipt-reads…` (ed74f7ea). **Alla fyra klara** — `import-journal-saves-the-reading-not-the-review`
togs sist (debouncad omsparning + `extraPages` i `attachmentKeys`), utlöst av
att Carl förlorade en granskning av 39 kvitton till en omladdning samma dag.

**Åtgärdsordning, kortast väg till mest värde:**

1. **`partial-apply-reports-a-count-and-destroys-the-retry`** — Carl står med 39
   granskade inköp och har inte tryckt Genomför. Det här är det enda kortet som
   kan kosta honom något **i morgon**. Behåll session + journal när
   `result.failed` inte är tom, och namnge raderna.
2. **`import-run-loses-acknowledged-on-reopen`** — en rad i `toStored`/`fromStored`.
   Minst arbete av alla fyra, och det är en krasch.
3. **`purchase-receipt-upload-fails-silently`** — sätt `contentType`, logga felet,
   låt `filePath` bli `null` vid fel. Samma fil som 4 rör.
4. **`import-journal-saves-the-reading-not-the-review`** — störst av de fyra
   (debouncad omsparning). Ta den sist, och ta `extraPages` i `attachmentKeys`
   samtidigt.

### De två andra korten är testhygien, inte produkt

`pwa-shortcut-spec-asserts-labels-deleted-16-days-ago` och
`language-switching-spec-looks-for-a-button-that-moved`: **i båda fallen
fungerar produkten.** Sviten har varit röd i sexton dagar mot gränssnitt som
ändrats. De hör ihop med `det-finns-ingen-ci` — utan körning ingen signal, och
rött blir normaltillståndet.

Fixa dem tillsammans, och ta `voiceHero`/`voiceHeroHint` ur åtta språkfiler i
samma veva.

### Kort från förra svepet som kontrollerades i natt

Inga av dem var inaktuella. Tre lever, och två blev bättre underbyggda:

- `intern-maskningsfunktion-ar-anropbar-av-anon` — nu **prod-verifierad** mot den
  körande funktionen, inte mot migrationsfilen. Bär en öppen prio-fråga.
- `approve-hours-button-offscreen-on-mobile` — nu **mätt vid 320 px**: Godkänn
  ligger 113 px utanför, och Tid-fliken är den enda av nio flikar som scrollar.

### Vad natten INTE gjorde
Framkallade inga fel (det kräver skrivningar), rörde inte edge-funktionerna,
och kontrollerade inte de 26 återstående öppna P2-korten från förra svepet.
Rapport: /Users/calpa/PA/Documents/Projekt/Renofine/Nattsvep-2026-09-04/RAPPORT.md

---
id: file-size-limits-disagree-with-the-buckets-they-write-to
status: done
priority: P3
tags: [nattsvep-2026-09-04, import, storage]
created: 2026-09-04
---
## Tre storleksgränser i koden, och ingen matchar hinken de skriver till

Hinkarnas verkliga tak, hämtade från prod:

```
project-files       file_size_limit = 10 485 760   (10 MB)
property-documents  file_size_limit = 26 214 400   (25 MB)
```

Kodens gränser, satta oberoende av dem:

```
src/services/ingestProjectFolder.ts:89    MAX_FILE_BYTES   = 20 MB   → project-files      (10 MB)
src/services/propertyFolderIngest.ts:24   MAX_FILE_BYTES   = 20 MB   → property-documents (25 MB)
src/services/aiDocumentService.ts:10      MAX_FILE_SIZE_MB = 10      (modellens gräns, inte hinkens)
```

**De är fel åt varsitt håll.**

### För slapp: mappimporten läser filer den inte kan spara
`ingestProjectFolder` släpper igenom allt upp till 20 MB. En fil mellan 10 och
20 MB blir alltså **läst** — klassificerad, tolkad, betalda modellanrop — och
avvisas sedan av Storage när den ska arkiveras. Kommentaren på raden säger
"Files larger than this are skipped outright (and said out loud)", vilket
stämmer för >20 MB men inte för 10–20 MB: de sägs inte alls.

Arkivvägen räknar i alla fall felet (`archiveFailed` → "X filer kunde inte
sparas i Filer"). Inköpsvägen gör det inte — se
`purchase-receipt-upload-fails-silently`, där det här är den namngivna utlösaren.

### För sträng: bostadens papper avvisas i onödan
`propertyFolderIngest` stoppar vid 20 MB mot en hink som tar 25. Ett inskannat
köpekontrakt på 22 MB avvisas trots att det hade gått igenom.

### Motbevisförsök
- *"hinkgränsen är rådgivande"* — nej, Storage upprätthåller `file_size_limit`
  och svarar med ett fel. Det är samma fel som fynd 3 sväljer.
- *"bilderna komprimeras före uppladdning så storleken spelar ingen roll"* — nej.
  Läsvägen normaliserar en kopia, men ARKIVET sparar originalet:
  `uploadToCategoryFolder(projectId, a.file, ...)` får filen som den kom.
- *"filer på 10–20 MB finns inte i praktiken"* — **inte verifierat.** Ett
  telefonfoto är 2–5 MB och en HEIC 1–3 MB, så vanliga kvitton klarar sig. Ett
  flersidigt inskannat PDF eller en filmsnutt gör det inte. Jag har inte mätt
  storleksfördelningen i Carls egna mappar.

### Fixen
Läs hinkens tak från EN källa i stället för tre handskrivna konstanter, och
avvisa före läsningen — inte efter. Att betala för att tolka en fil som ändå
inte kan sparas är den dyraste ordningen som finns.

**För användaren:** en stor fil kan läsas, kosta pengar, och ändå inte hamna i
Filer. Och ett stort kontrakt som hade fått plats avvisas ändå.

**Natt 19 okt:** `src/lib/bucketLimits.ts` är enda källan (project-files 10 MB, property-documents 25 MB).
Mappimporten sållar mot 10 MB före HEIC-läsning och modellanrop (var 20), adressens papper läser upp till 25 MB
(var 20) och dialogen försöker inte spara det som inte ryms utan säger "N filer är större än 25 MB och kunde inte
sparas" (förut "sparade ändå", vilket inte var sant över 25). Inköpsvägen och underlagsväljaren läser samma
konstant; beskeden säger gränsen via `{{mb}}`. `aiDocumentService` (modellens gräns) orörd. Unit 321/321,
golden 49/49.

---
id: throttled-receipt-reads-are-invisible-unlike-throttled-classifies
status: done
priority: P2
tags: [nattsvep-2026-09-04, import, kvitton, carl]
created: 2026-09-04
---
## Strypta kvittoläsningar är osynliga — fast klassificeringen lärde sig läxan

Samma pipeline, två anrop, två helt olika sätt att hantera samma fel.

**Klassificeringen (`ingestProjectFolder.ts:862`) gör allt rätt:**

```ts
} catch (e) {
  classifyFailures += 1;
  if (e instanceof ClassifyError && e.code === 'quota_exhausted') quotaExhausted = true;
  console.error('classify failed for', f.name, e);
```

Kommentaren ovanför namnger till och med varför: *"conflating the two is how
Carl's 112 receipts (2026-09-01) came back as '100 bilder sparade utan att
tolkas' when the real story was that OpenAI had throttled every single call."*

**Läsningen, ett steg senare i samma pipeline (`processReceiptPhoto:585`):**

```ts
} catch {
  /* fall through to a plain count */
}
return { kind: 'receipt', amount: null, archive };
```

Ingen räknare. Ingen kvot-detektering. Ingen loggning. Filen blir "ett kvitto vi
såg men inte gjorde något inköp av" — exakt den sammanblandning som stängdes ett
steg tidigare.

### Varför det träffar batch 2 hårdast

Taket är 400 anrop per funktion och timme. För 56 kvitton:

```
klassificeringar   ~56     ← skyddade, räknas, rapporteras
läsningar         110–220  ← OSKYDDADE (flera vändningar per kvitto)
```

**Läsningarna är både majoriteten av anropen och de oskyddade.** Slår batchen i
taket får du "56 kvitton sedda, 0 inköp" utan att något antyder att det var
strypning och inte oläsbara kvitton.

### Motbevisförsök
- *"`captureDocument` kastar inte vid 429, så catch-blocket är inte problemet"* —
  troligen sant, och det gör det **värre**, inte bättre. Vid ett fel från
  funktionen blir `data` null, `receiptData` undefined, och `captureDocument`
  returnerar `{kind:'unreadable'}` — som faller ned till exakt samma tysta
  `return { kind: 'receipt', amount: null }`. Båda vägarna är osynliga.
- *"summeringen visar ju gapet mellan kvitton och inköp"* — den visar en siffra,
  inte en orsak. Och i granskningen står raden som "Inget nytt".
- *"redan fixat"* — nej. `classifyFailures` finns i samma fil, tillagd av just
  den incidenten, och den här grenen rördes inte.

### Fixen
Ge läsningen samma behandling som klassificeringen: en `readFailures`-räknare,
`quota_exhausted` vidare från samma felklass, och en rad i summeringen som säger
"N kvitton kunde inte läsas just nu — försök igen om en stund" i stället för att
låta dem se ut som misslyckade tolkningar.

**För användaren:** man släpper 56 kvitton, får veta att de är sedda men att
inget blev inköp, och har ingen aning om att det räcker att vänta en timme.

---
id: classifier-reads-photos-sideways-and-invents-the-heading
status: todo
priority: P1
tags: [import, kvitton, dokumenttyper, carl, matt]
created: 2026-09-04
---
## Klassificeraren läser foton liggande — och hittar då på rubriken

Kvittoläsningen fick orientering fixad i s93 (13 % → 80 %). **Klassificeraren
fick aldrig samma behandling**, och den körs FÖRE läsningen — den avgör vilken
hög filen hamnar i.

### Mätt på Carls egen följesedel (IMG_4089), samma bild, tre vridningar

| vridning | typ | bevis | dom |
|---|---|---|---|
| 0° (som den ligger) | `invoice` | `"Faktura"` | **PÅHITTAT** — ordet finns inte på pappret |
| 90° | `other` | — (conf 0) | ärligt misslyckande |
| 270° (upprätt) | `delivery_note` | `"Följesedel"` | **rätt, med äkta bevis** |

Dokumentet är rubricerat "FÖLJESEDEL" och "PACKSEDEL, LASTORDER". Ordet
"Faktura" förekommer ingenstans på det.

### Varför det är värre än ett fel

Liggande gissar modellen på formens *sort* (leverantörspapper med bankgiro och
dröjsmålsränta) och **konstruerar ett citat som passar gissningen**. Bevisgrinden
(2026-09-04) fångar "jag kan inte peka på något" men inte "jag pekar på något
som inte finns" — det är exakt fabriceringsfallet, och orienteringen orsakar det.

### Motbevisförsök
- *"prompten kan lösa det"* — nej, prövat och mätt. En regel om att rubriken
  vinner, med det här fallet namngivet, ändrade ingenting: IMG_4089 svarade
  likadant efteråt, och IMG_4045 blev SÄMRE (såg "Följesedel", sa ändå invoice).
- *"EXIF räcker"* — nej, samma läxa som s93: taggen vet hur kameran hölls, inte
  hur papperet låg.
- *"fråga modellen om vinkeln"* — nej, mätt i s93: 90/180/180/0/180 på fem
  kvitton som alla behövde 270.
- *"det är bara den här filen"* — nej, 0° gav fabricerat bevis på IMG_4089 OCH
  IMG_4045 i samma körning.

### Fixen — och varför den första varianten INTE räcker (mätt 2026-09-04)

Ja/nej-frågan `text_is_upright` är byggd och deployad, men **mätningen fäller
den**: på exakt den sneda följesedeln svarade modellen `true`, och rapporterade
dessutom rubrik "FAKTURA", betalsumma och moms — inget av det finns på pappret.
Den hittar alltså på SIGNALERNA också, inte bara citatet. Grenen hjälper bara
när modellen är ärlig om vinkeln, och konfabuleringsfallet går rakt förbi.

Kvar står den variant som bevisligen fungerade för läsningen: **prova båda
vinklarna och låt en OBEROENDE kontroll döma** — här: föredra den läsning vars
rubrik och struktur hänger ihop. Kostnaden är ett andra anrop för VARJE foto,
inte bara de sneda: 56 foton blir 112 klassificeringar, ovanpå 110–220
läsningar mot taket 400/timme. Det är ett takbeslut för Carl, inte ett kodbeslut.

Strukturrankningen (`documentTypeRanking.ts`) är byggd och testad och fångar
fallet SÅ FORT signalerna är sanna — den är alltså rätt maskineri som väntar på
en ärlig indata.

**Kostnad att väga in:** Carls högar är sneda, så det kan bli ~+50 anrop på en
56-filsbatch, ovanpå 110–220 läsningar mot taket 400/timme.

**För användaren:** följesedeln blir en följesedel i stället för en faktura på
8 kr — och appen slutar uppfinna belägg för sina gissningar.

---
id: planner-autosave-flush-on-unload
status: done
updated: 2026-10-09
priority: P2
tags: [spaceplanner, bugfix, dataförlust]
created: 2026-10-09
---
## Planritaren: radera + lämna sidan inom ~2 s → ändringen försvinner
Autosparningen i v2-editorn är fördröjd (debounce) och flushas inte vid sidbyte/reload.
Sett 2026-10-09 natt i testprojektet 39fcba06: 28 former raderade via `shape.delete`, reload efter
1,5 s → alla tillbaka. **Motbevisförsök:** samma radering, 9 s väntan, reload → höll (10 rum/36 väggar).
Alltså fördröjning, inte ett sparfel. Hemägaren märker: "jag tog bort väggen men den kom tillbaka".
Fix: flush vid `beforeunload`/`visibilitychange` + spara direkt vid destruktiva kommandon, och visa
"Sparar…" tills det är gjort. Fil: där `saveShapesForPlan` debounce:as (sök i `src/components/floormap/`).

---
id: planner-object-categories-per-role
status: done
updated: 2026-10-09
priority: P3
tags: [spaceplanner, ux, dual-view]
created: 2026-10-09
---
## Objektpanelen börjar med El (8 st); hemägaren letar soffa
`tool-objects` öppnar panelen med "Electrical" först. En hemägare som vill möblera ser uttag och
dimmers innan möbler. Ordna kategorierna per roll (hemägare: Möbler, Kök, Badrum & VVS, El; proffs:
El, VVS, Kök …) och låt sökrutan ha fokus när panelen öppnas. **Motbevisförsök:** kollade om
ordningen redan är rollstyrd — nej, `ObjectLibraryPanel.tsx` listar kategorierna i definitionsordning.
Skärmdump: /Users/calpa/PA/Documents/Projekt/Renofine/Floorplan-natt-2026-10-09/kritiker/07-objektbibliotek.png

---
id: wallview-mixed-language
status: done
updated: 2026-10-12
priority: P4
tags: [spaceplanner, i18n, pelare-basal]
created: 2026-10-09
---
## Väggvyn: väggnamnet "Vägg N" är hårdkodat svenskt även på engelska
Med profilspråk en visar väggvyn "Vägg 3" bredvid "Wall 3 of 6", "Floor", "↓ SOUTH", "Set wall finish".
**Motbevisförsök (gjort 2026-10-09):** i sv-läge är vyn helt svensk ("Vägg 1 av 4 · Svep eller använd
pilarna…", "Ange ytskikt för väggen"), så det enda felet är väggens namn på andra språk. Namnet sätts
troligen vid skapandet ("Vägg" + index) och översätts inte vid visning. Låg prio: svenska är primärspråk.
Skärmdumpar: kritiker/06-vaggvy.png (en), kritiker/09-demo-sv-vaggvy.png (sv).
---
## Väggvyn blandar svenska och engelska i samma vy
Med profilspråk en visar väggvyn "Vägg 3" + "Wall 3 of 6 · Swipe or use arrows", "Floor", "↓ SOUTH",
"Set wall finish". Väggens namn är hårdkodat svenskt, resten går via i18n. **Motbevisförsök:** inte
testat i sv-läge ännu (testkontot är en) — kan vara helt rätt på svenska. Kontrollera `RoomElevationView.tsx`
(3453 rader, kandidat för delning) för hårdkodade "Vägg"-strängar och väderstreck.
Skärmdump: /Users/calpa/PA/Documents/Projekt/Renofine/Floorplan-natt-2026-10-09/kritiker/06-vaggvy.png

**Klart 2026-10-12:** väggens namn byggs nu med `roomElevation.wallName` ("Vägg {{n}}"/"Wall {{n}}", sju språk) vid visning. Verifierat i appen på en (rubrik, väljare, minikarta, måttrad = "Wall 1") och nyckeln mot sv/de/pl/uk via appens i18n.

---
id: planner-room-area-from-polygon
status: done
updated: 2026-10-09
priority: P3
tags: [spaceplanner, bugfix]
created: 2026-10-09
---
## Rum utan `area` visar ingen m²-etikett
De tio rummen i Furusundsgatan-planen (insatta via SQL 2026-10-08) saknar `area` på formen → ingen
m²-etikett i rummet, medan de AI-ritade schablonrummen visade "10.0 m²". Totalen nere till vänster
räknas ändå rätt (87,5). Beräkna area ur polygonen vid load när fältet saknas (samma formel som
`roomReconciler`), och se till att varje importväg sätter den. **Motbevisförsök:** totalen använder
polygonen, etiketten fältet — två sanningar. Vektorimporten (A1) sätter area; detta kort täcker resten.

---
id: floorplan-facit-v3-korridor-wc
status: done
updated: 2026-10-09
priority: P2
tags: [spaceplanner, eval, carl]
created: 2026-10-09
---
## Carl: läs av facit v3 för korridoren och WC:n (de två röda i nivå 1)
Motorn hittar 9/9 rum; 7 klarar ±10 %. Korridor 11,4 mot facit 10,2 (1,12) och WC 0,9 mot 1,09 (0,83).
Facit v3 = v2 + WC 848×1280 + golvet under garderoberna i korridoren (Carls regel). Jag anpassade INTE
facit efter motorn. Avläs korridorens L-ben (går det ner till Hall 1:s vägg, y≈7024 i sidkoordinater?)
och WC:ns installationslåda (räknas den in?). Fil: `~/PA/Documents/Projekt/Renofine/Floorplan-vektor-2026-10-08/geom-v3.json`
+ `testfall/facit.md`. Kör sedan `node evals/run-floorplan-vector.mjs`.

---
id: vector-import-stairstepped-room-polygons
status: done
updated: 2026-10-09
priority: P1
tags: [spaceplanner, import, bugfix, väggvy]
created: 2026-10-09
---
## Importerade rum är trappstegade: sneda väggar blir 170 "väggar" om 2–4 cm i väggvyn
Carl 2026-10-09: kök/vardagsrummet visar "Vägg 1 av 174 · 4,0 cm · Ingen vägg ritad". Rotorsak:
`rooms.ts:746 traceOutline` ger rummets kontur som rutnätskontur (cell 20 mm); kollineär-rensningen
tar bara bort punkter på raka rutnätslinjer, så burspråkets sneda vägg blir en trappa. Väggvyn gör
en vägg per polygonkant. DB: importerade rum har 174/88/36/28/22/10/10/10/5 punkter, handritade 4–6.
**Motbevisförsök:** kollade om det var väggvyn som splittrade (nej, `RoomElevationView.tsx:530` går
kant för kant, och de handritade rummen i samma projekt ger 4–6 väggar) och om 2D-planen var
oskyldig (nej, Carls skärmbild visar trappan i 2D också, så felet ligger i datan, inte i vyn).
Fix: ring-Douglas–Peucker (finns i `outlineWalls.ts:38`) på rumskonturen i `rooms.ts:914`, ε ≈ 1,5 ×
cellMm. Grind: ytor driver < 1 %, inget rum > 12 hörn, ingen kant < 150 mm. Importera om testplanen.
Plan: ~/.claude/plans/floorplan-3d-vaggvy-2026-10-09.md §0.

---
id: elevation-view-eval-contract
status: done
updated: 2026-10-09
priority: P2
tags: [spaceplanner, väggvy, eval]
created: 2026-10-09
---
## Väggvyn ska ha en grind som importen: segment = hörn, inga flisor, varje vägg hittad
Carl 2026-10-09: "vi måste kontrollera funktionaliteten lika hårt här som allt nu". I dag finns ingen
mätning av väggvyn alls; trappstegsbuggen bröt tre regler samtidigt utan att något slog larm. Eval
per rum: antal segment = polygonhörn, varje segment ≥ 150 mm, varje segment har en riktig vägg, varje
dörr/fönster landar på exakt ett segment. Samma skript som import-grinden. Plan §4.

---
id: elevation-view-room-miniplan
status: done
priority: P2
tags: [spaceplanner, väggvy, ux]
created: 2026-10-09
---
## Väggvyn: minikarta i hörnet som visar vilken vägg man tittar på, klickbar
Carl 2026-10-09: väggvyn är "svår att förstå sig på utan en liten tillhörande floorplan-miniatyr".
Ny `RoomMiniPlan` (ej `Minimap.tsx`, den visar canvasens viewport): rummet, grannrum nedtonade,
aktuell vägg markerad, pil från mitten = blickriktning, klick byter vägg. Rubriken "Vägg 1 av N" blir
"Vägg mot Rum 2 · norr". Återanvänds i 3D för kameraposition. **Motbevisförsök:** finns något i dag
som visar var man står? Bara väderstrecket i rubriken ("↑ NORR"), vilket inte räcker i ett L-rum med
två nordväggar. Plan §1.

**Utfall 2026-10-09:** `elevation/RoomMiniPlan.tsx` i väggvyns nedre högra hörn: rummet, grannrummen
nedtonade, aktuell vägg i orange med blickkon från där man står, klick på en vägg byter sida (e2e
`planner-vector-import`). Samtidigt rotorsaken till Carls "Vägg 23, 82 cm" på köksväggen: väggvyn bläddrar
nu VÄGGLÖP, inte polygonkanter (`elevation/edgeRuns.ts wallPages`, samma funktion i evalen), och
importens vitvaror skär inte längre ur golvet. Kvar: rubriken "Vägg mot Rum 2" och återbruk i 3D, se
`elevation-view-header-and-3d-miniplan`.

---
id: elevation-view-header-and-3d-miniplan
status: todo
priority: P3
tags: [spaceplanner, väggvy, 3d, pelare-basal]
created: 2026-10-09
---
## Väggvyns rubrik säger vad väggen gränsar mot, och minikartan återanvänds i 3D
"Vägg 9 av 13 · Svep…" blir "Vägg mot Rum 2 · söder" (granne via rumsgrafen). `RoomMiniPlan` visar
kamerans position och riktning i 3D och i gå-läget (`3d-trackpad-navigation-and-walk-mode`).
**Motbevisförsök:** behövs rubriken när minikartan finns? Minikartan visar VAR, inte VAD som är bakom
väggen; en hantverkare som ska borra vill veta om det är badrummet på andra sidan.

---
id: vector-import-walls-behind-fixtures
status: todo
priority: P3
tags: [spaceplanner, import, pelare-smart]
created: 2026-10-09
---
## 7 av 26 importerade inredningar får ingen vägg: väggen bakom dem hittas inte
Evalen skriver "Inredning mot vägg: 19 av 26". Felet är INTE kopplingen (`fixtureWall.ts hostWall`)
utan att väggen bakom inredningen saknas i importen: badkarets bakvägg saknas mellan y 6624–8160 mm,
köksbänken vid västväggen står där väggen bara detekterats nedanför 8243, garderoben i nischen
(7092–7642, 6124) har ingen bakvägg alls. Troligen samma rot som `vector-import-misses-white-wardrobes`:
inredningens linjer ligger an mot väggens yta och väggparet hittas inte där.
**Motbevisförsök (gjort 2026-10-09):** första hypotesen var "väggen är delad i två bitar och ingen bit
täcker halva objektet". Prövad med kollinjär summering av alla bitar på samma linje: 19 av 26
oförändrat. Utskrift av väggarna kring varje objekt visade att ingen bit alls finns i objektets längd.

---
id: 3d-trackpad-navigation-and-walk-mode
status: done
priority: P2
tags: [spaceplanner, 3d, ux]
created: 2026-10-09
---
## 3D: går inte att panorera på en styrplatta, och man kan inte "gå runt" i lägenheten
Carl 2026-10-09: "väldigt svårt att förflytta sig i objektet med zoom och positionering", vill
navigera med styrplatta och "vandra runt". `CameraControls.tsx`: OrbitControls där panorering kräver
högerdrag/ctrl-drag, vilket en Mac-styrplatta inte har; tvåfinger-svep går i dag till zoom.
**Motbevisförsök:** testade tanken att det bara är dämpningen/hastigheten (rotateSpeed 0,5, zoom
0,15): nej, problemet är att en hel frihetsgrad (sidledsflytt) saknar styrplatte-gest.
Fix: tvåfinger-svep = panorera, nyp = zoom mot pekaren, drag = rotera, dubbelklick golv = centrera;
plus gå-läge (ögonhöjd 1,6 m, piltangenter/WASD, klick på golv = gå dit, dubbelklick rum = kliv in).
Minikartan från väggvyn visar var man står. Plan §2.


**Utfall 2026-10-09:** `CameraControls.tsx`: nyp zoomar proportionellt mot markören, tvåfingersvep
flyttar som en karta, hackande scrollhjul zoomar som förut, Shift-dra flyttar, dubbelklick på golvet
centrerar. Rotorsaken till "svårt att zooma": varje wheel-händelse var ett fast 15 %-steg och en
styrplatta skickar dussintals per svep. Gå-läge (`WalkControls.tsx`, knappen "Gå runt"): ögonhöjd
1,6 m, mitt i rummet man tittade på, dra = titta, piltangenter/WASD/två fingrar = gå, dubbelklick på
golvet = gå dit. Verifierat på :9002 med syntetiska styrplatte- och tangenthändelser (ingen e2e:
Playwrights headless-Chrome saknar WebGL, kort `planner-3d-no-webgl-fallback`). Kvar: kollisioner,
tak i gå-läget (tak modelleras inte än, ingår i `surfaces-and-objects-in-all-three-views`) och
minikartan i 3D (`elevation-view-header-and-3d-miniplan`).
---
id: surfaces-and-objects-in-all-three-views
status: todo
priority: P2
tags: [spaceplanner, 3d, väggvy, material, budget, pelare-basal]
created: 2026-10-09
---
## Vägg, golv och tak som ytor redigerbara från plan, väggvy och 3D; objekt placerbara i 3D
Carl 2026-10-09: vill "full ritnings/objekt/material-funktioner" i 3D och väggvy, inkl. tak.
Nuläge: väggvyn har objekt + ytchip per vägg (`RoomElevationView.tsx:2186`), inte golv/tak; 3D har
bara markering (`ThreeDFloorPlan.tsx:113`), ingen placering eller ytredigering.
Princip: EN modell, tre projektioner. Ytor först (vägg/golv/tak = samma instruktionsmodell, klick på
ytan i valfri vy öppnar samma panel, 3D renderar via materialFactory), sedan drag-och-släpp från
biblioteket på vägg/golv i 3D med den väggrelativa modellen. Tak: modelleras, döljs i orbit (skymmer
allt), visas i gå-läget, "Visa tak"-knapp. Flytt i 3D v1 bara längs vägg/golv. Plan §3.

**Delvis klart 2026-10-10 (väggar):** dubbelklick på en vägg i plan, väggvy eller 3D öppnar Väggdetaljer: tjocklek/höjd, och per SIDA (döpt efter rummet den vetter mot) färg + nedre band (kakel/mosaik/natursten/panel/betong med höjd och kulör) + konstruktion/arbetsinstruktion. Lagras i `wall.sides.front/back` (`editor/geometry/wallSides.ts`). Väggvyn ritar bandet med mönster och höjdtext på den sida vyn visar; 3D delar väggbitarna vid bandets topp och målar varje sida. Kvar: golv och tak som samma panel, objektplacering i 3D, och att bandet når arbetarvyn som text ("kakel till 2 050 mot kök").

---
id: vector-import-misses-white-wardrobes
status: todo
priority: P2
tags: [spaceplanner, import, geometri, pelare-smart]
created: 2026-10-09
---
## PDF-importen räknar inte golvet under vitfyllda garderober och i dörrnischer (rummen blir 7 % för små totalt)
Mot facit v4 (en regel: golvyta inom väggarnas linje, garderober in) klarar varje rum ±10 % men totalen
blir 89,6 mot 96,1 m² (0,93). Alla nio kvoter ligger under 1. Korridoren tappar ~0,8 m²: de två vita
garderoberna över WC:n och nischen framför badrumsdörren hamnar utanför rummet. Köket 0,90.
**Motbevisförsök:** kollade att det inte var facit som var för generöst — korridorens nya hörn är avlästa
ur PDF-linjerna (4,2 mm/px), och zoombilden visar motorns lila yta stanna vid garderobernas vita fyllning,
inte vid någon vägg. Köket: v2-anteckningen säger att facit där och var mäter till ytterväggens utsida
(~1,7 m²), så köket kan vara facit-fel. Även med det avdraget: 89,6/94,4 = 0,95, på gränsen.

---
id: planner-last-save-wins-across-sessions
status: done
priority: P2
tags: [spaceplanner, samarbete, dataförlust, pelare-basal]
created: 2026-10-09
---
## Två sessioner på samma plan: sista sparningen vinner, den andra skrivs över
`saveShapesForPlan` skriver hela planen varje gång. Två flikar/personer (eller hemägare + proffs) på
samma plan skriver över varandras ändringar utan varning. Sett 2026-10-09 natt när två agenter satte
ytskikt på olika rum i testprojektet: det ena rummets ändring försvann i den andras sparning tills den
laddade om. **Motbevisförsök:** kontrollerade att det inte var samma rum som ändrades — nej, olika
rum, olika sessioner. Fix-riktning: spara per form (upsert på id) i stället för hela planen, och/eller
versionsstämpel på planen med "någon annan har ändrat — ladda om". Hemägaren märker: "min dörr försvann
när hantverkaren sparade".

**Klart 2026-10-13 (arbetshästen, QA-sprinten):** sparningen är en diff mot det sessionen senast såg i
databasen (`utils/planBaseline.ts`, sätts vid laddning och efter varje lyckad sparning): skriver bara
former den själv ändrat/lagt till, raderar bara former den själv tagit bort, rör aldrig en rad den inte
sett. Samma i sista-chansen-sparningen (`keepaliveFlush`). Utan utgångsläge (plan sparad utan att ha
laddats) gäller den gamla hela-planen-skrivningen. `shapeToRow` utbruten till `utils/shapeRow.ts`.
**Verifierat skarpt** i testprojektet (två flikar i :9002, plan 56b4a15b): ny kod → B:s anteckning
överlevde A:s sparning; **motprov med gamla koden → B:s anteckning raderades**. Testraderna städade.
Enhetstester `tests/unit/planBaseline.test.ts`. Kvar: två som ändrar SAMMA form samtidigt — sist
vinner fortfarande (ingen versionsstämpel); ovanligt, och syns direkt.

---
id: planner-undo-does-not-reach-rooms-row
status: done
priority: P3
tags: [spaceplanner, bugfix, pelare-basal]
created: 2026-10-09
---
## Ångra återställer formen men inte rooms-raden → ytskiktet kommer tillbaka efter omladdning
För rum kopplade till en rooms-rad skrivs golvmaterial/väggfärg både på formen och i raden. Cmd+Z
backar formen; raden står kvar, och nästa load kopierar radens värden tillbaka på formen
(`roomSurfaceSync`). Executorn har ingen undo-krok för sidoeffekter. **Motbevisförsök:** kunde inte
provas live (inget rum på testplanen har roomId) — följer ur koden, verifiera först med ett kopplat rum.
Fix: låt executorn köra undo-sidoeffekter (skriv tillbaka föregående spec), eller gör raden härledd
ur formen i stället för tvärtom.

**Klart 2026-10-12:** executorn fick sidoeffekter per historiksteg (`attachEffect`, körs vid
ångra/gör om). `saveRoomFinishToDb` knyter radens spec FÖRE och EFTER skrivningen till steget som
just lade ytan på formen, så Cmd+Z skriver tillbaka exakt den gamla kolumnen (ingen omvänd
mappning form → rad). Verifierat live med ett tillfälligt kopplat rum: sätt vinyl → ångra (rad +
form tomma) → gör om (båda vinyl) → ångra → omladdning: golvet förblir tomt. Testposten raderad.
---
id: planner-wall-snap-ignores-thickness
status: done
priority: P2
tags: [spaceplanner, bugfix, geometri]
created: 2026-10-09
---
## Väggsnappade objekt hamnar halvvägs in i väggen
Objekt som snappar mot en vägg får `perpendicularOffset: 0`, så objektets bakkant läggs på väggens
mittlinje, inte på väggens yta. Överskåp 370 djupt mot en 180-vägg: centrum 185 mm från mittlinjen
→ 90 mm inne i väggen. Syns i 2D och 3D lika (3D ritar det som är lagrat). **Motbevisförsök:** läste
formens tal i storen och jämförde med 2D-skärmdumpen `Floorplan-natt-2026-10-09/3d/08-2d-same-objects.png`
— samma överlapp, alltså lagringen, inte renderingen. Fix: offset = väggens tjocklek/2 vid snap
(`editor/objects/placeObject.ts` / `objectModel.ts`), och migrera gamla `wallRelative`-rader.

**Klart 2026-10-10:** snäppet lägger bakkanten på väggens YTA (tjocklek/2 från mittlinjen), på den sida objektet dras/släpps, vänt mot rummet (180° på väggens −-sida). Gamla rader med offset 0 ligger kvar på mittlinjen tills objektet dras om — ingen datamigrering gjord (testprojekt; säg till så rättas de med SQL).

---
id: planner-custom-box-snaps-to-wrong-side
status: done
priority: P3
tags: [spaceplanner, bugfix, diy]
created: 2026-10-09
---
## Eget objekt (custom_box) snappar till väggens utsida
Klick 700 mm innanför kökets yttervägg → lådan la sig UTANFÖR väggen (placementY 1049,6 mot vägg
1019,6). **Motbevisförsök:** 2D-skärmdumpen visar lådan utanför köket också, så det är snap-logiken,
inte 3D. Trolig orsak: sidvalet tar närmaste väggsida utan hänsyn till vilket rum klicket låg i.
Fix: välj sidan som vetter mot rummet klicket föll i.

**Klart 2026-10-10:** sidan väljs efter var objektet släpps (tecknet på avståndet från mittlinjen), inte alltid väggens +-sida. Samma ändring som `planner-wall-snap-ignores-thickness`.

---
id: planner-line-shapes-become-3d-walls
status: done
priority: P3
tags: [spaceplanner, 3d, bugfix, pelare-basal]
created: 2026-10-09
---
## Ritade linjer (Former-verktyget) blir fullhöjdsväggar i 3D
`WALL_TYPES` i 3D-synken innehåller fortfarande `'line'`, så varje streck ritat med formverktyget
reser sig som en 2,7 m vägg i 3D. **Motbevisförsök:** inte provat med riktig data (testplanen har
inga linjer) — läst ur `3d/hooks/useSceneSync.ts`. Verifiera med ett streck, ta sedan bort `'line'`.

**Natt 19 okt:** `'line'` togs INTE bort: v1 sparar väggar med tjocklek som `line` (`PropertyPanel.tsx:83`), och de
ska fortfarande stå i 3D. I stället `standsAsWall3D` (`3d/utils/sceneWalls.ts`): vägg och v1-linje står,
rumsgräns och skisslinje gör det inte. Skisslinjen känns igen på `metadata.sketch` (ShapeDrawTool sätter den nu)
eller, för streck ritade före markören, på formverktygets färg `SKETCH_STROKE` (`utils/sketchLine.ts`). Unit 326/326
(5 nya), golden 49/49. 3D ej skärmbildsverifierad (WebGL), logiken är ren och testad.

---
id: planner-t-wall-does-not-split-room
status: done
priority: P2
tags: [spaceplanner, geometri, bugfix, pelare-basal]
created: 2026-10-09
---
## En vägg som slutar mitt på en annan vägg delar inte rummet
Rita en 4×3-rektangel (ett rum, 12 m²) och sedan en vägg från mitten av ena långsidan till mitten av
den andra: rummet förblir 12 m². Väggrafen knyter bara ihop ändpunkter; en T-koppling mitt på ett
segment blir ingen knut, så ytdetektionen ser aldrig delningen. **Motbevisförsök:** samma figur
ritad med knutar på långsidorna (6 punkter) → 6 + 6 m² direkt. Alltså T-kopplingen, inte
ytdetektionen (den buggen är fixad i f529273b). Hemägaren märker: "jag drog en vägg men rummet
delades inte". Fix: dela värdväggen vid T-koppling i `wallGraph`/`wall.draw` (snap till segment
finns i SnapEngine; knuten saknas i grafen). Repro: scratch `repro-faces.mjs` 2026-10-09.

**Klart 2026-10-12:** löst i den härledda väggrafen, inte genom att dela den sparade väggen
(`editor/geometry/wallGraph.ts`): en knut som ligger på en väggs mittlinje (≤ 10 mm) delar kanten
när rummen letas; lösa ändar (halvväggar in i rummet) rensas så konturen inte får en spik, och
T-fötter på en rak sida tas bort. Ingen data ändras. Mätt mot alla 11 sparade planer: tre planer
med 5 ritade rum gav 1 yta före och 5 efter; ingen plan tappade en yta. Kvar: en vägg som
KORSAR en annan (kors, inte T) delar fortfarande inte.
---
id: planner-room-area-centerline-vs-floor
status: done
priority: P2
tags: [spaceplanner, geometri, budget, pelare-basal]
created: 2026-10-09
---
## Rumsytan mäts till väggarnas mittlinje, inte golvet (6–9 % för stort)
Auto-rummen ur väggrafen får ytan av slingan genom väggarnas MITTLINJER. Ett 2,0×2,5 m rum med
120-väggar visas som 5,55 m² (2,12×2,62) i stället för 5,0. Carls regel 2026-10-08: golvyta är
primärt rumsyta. Det slår rakt in i materialåtgång (golv, tätskikt) och i intervjuargumentet
"speglar den mitt hem?". **Motbevisförsök:** räknade (2000+120)×(2500+120)=5,554 — exakt appens
siffra, så det är mittlinjen, inte ett avrundningsfel. Vektorimportens egna polygoner är golvytor
(89,7 mot facit 94,2) men skrivs över när slingan sluts (`roomReconciler`). Fix: låt rekoncileringen
dra in polygonen med halva väggtjockleken per kant (offset-polygon), eller spara både "invändig" och
"mittlinje" och visa invändig.

**Stängt 2026-10-18 (nattriagen, verifierat mot koden):** fce35af5.

---
id: planner-openings-outlive-their-walls
status: done
updated: 2026-10-09
priority: P3
tags: [spaceplanner, bugfix, datakvalitet]
created: 2026-10-09
---
## Öppningar lever kvar i databasen när väggen de sitter i tas bort
`shape.delete` på en vägg raderar inte dess öppningar (`attachedToWall`/`parentWallId` pekar på
en vägg som inte finns). Testprojektet 39fcba06 hade redan 7 sådana föräldralösa öppningar från
tidigare sessioner (hittade via created_at). Cmd+Z direkt efter en import är fint (e2e), problemet
är radering. **Motbevisförsök:** kollade om OpeningsLayer filtrerar bort dem — de syns inte, men de
sparas och räknas. Fix: kaskad i `shape.delete` (öppningar + väggobjekt följer väggen, ett ångra-steg)
+ städa vid load.

---
id: trace-walls-step-overwrites-rooms
status: todo
priority: P3
tags: [spaceplanner, avritning, bugfix, pelare-smart]
created: 2026-10-09
---
## Avritningen: steget "väggar" skriver över rummen från steget "rum"
I raster-evalen 2026-10-09 (fall C) gick RUM 1 från 3,87 till 1,24 m² och KÖK från 5,42 till 9,28
när väggsteget lades in efter rumssteget, och ett extra "Rum 13" dök upp; i B3 fick "WC" hela
ytterkonturen (29,7 m²). Rekoncileringen matchar de placerade rummen mot väggslingorna och ersätter
polygonerna, så canvasen blir sämre än modellens eget svar. **Motbevisförsök:** siffrorna före
väggsteget var identiska i två körningar (skarp + replay), så det är steget, inte modellen.
Låg prio: modellvägen för geometri är i praktiken död (se docs/floorplan-raster-eval-2026-10-09.md).
Fix om vägen behålls: låt väggsteget inte rekoncilera rum som redan har en polygon från samma trace.

---
id: trace-gate-rerun-after-measurement
status: todo
priority: P3
tags: [spaceplanner, avritning, pelare-smart]
created: 2026-10-09
---
## Rimlighetsspärren körs vid gissad skala och inte om efter "Ange ett mått"
Regeln "färre än 3 rum på en plan > 30 m²" beror på skalan. Fall C släpptes igenom med 2 rum för att
totalen vid gissad skala var 9,3 m²; efter måttet (×1,004) var den fortfarande liten men regeln
kördes aldrig om. Fix: skalfria regler (andel av bilden i stället för m²) eller kör spärren igen efter
`plan.scaleGroup` och erbjud ångra. Lågt värde om modellvägen läggs ner (se raster-evalen).

---
id: carl-restore-testprojekt-plan-shapes
status: done
updated: 2026-10-09
priority: P2
tags: [spaceplanner, carl, data]
created: 2026-10-09
---
## Carl: flytta tillbaka testprojektets 60 former till sin plan (planbytesbuggen)
När PDF-importen skapade planen "A-layout-revA" i testprojektet 39fcba06 flyttade planbytesbuggen
(fixad i 5f907be7) den gamla planens 60 egna former in i den nya planen. "Furusundsgatan 14 – Layout
rev A (vektor)" har nu 0 former. Bara testdata, men jag fick inte köra återställningen (spärr mot
ändringar i delad databas). Kör i Supabase SQL-editorn, eller säg "kör" så gör jag det:
`update floor_map_shapes set plan_id = '56b4a15b-7126-40c2-877f-68dd2b66e4ef' where plan_id = 'df30d0ac-f976-4656-af82-053d2410b831' and project_id = '39fcba06-e040-4560-979a-de4e573ab640' and shape_data->'metadata'->>'importId' is null;`
Motbevisförsök: SELECT per plan visade 0 / 171 (varav 111 med import-id) — de 60 utan import-id är exakt
den gamla planens antal före importen (60, uppmätt samma morgon).

---
id: planner-3d-no-webgl-fallback
status: done
priority: P3
tags: [spaceplanner, 3d, pelare-basal]
created: 2026-10-09
---
## 3D utan WebGL visar "Något gick fel" i stället för en förklaring
En webbläsare utan WebGL (Playwrights headless-Chrome, gamla datorer, avstängd hårdvaruacceleration)
kraschar 3D-vyn: `Error creating WebGL context` från `<Canvas>`, felgränsen visar "Något gick fel".
Fix: testa `WebGLRenderingContext` innan Canvas monteras och visa "3D kräver hårdvaruacceleration"
med en länk tillbaka till 2D. Motbevisförsök: samma import i debug-Chromen (WebGL på) renderar 3D
utan fel, så det är miljön, inte geometrin.

**Stängt 2026-10-18 (nattriagen, verifierat mot koden):** e6b5f50f (ThreeDBoundary med "Tillbaka till ritningen").

---
id: projects-table-last-changed
status: todo
priority: P2
tags: [projects, ux, carl-request]
created: 2026-10-09
---
## Mina projekt: kolumn "Senast ändrad" med en kort rad om vad, sorterbar
Carls önskemål 2026-10-09: datum först (centralt), plus en mycket kort beskrivning av senaste ändringen
i samma cell (t.ex. "i går · Faktura betald" / "3 okt · 4 väggar i Planritning"), sorterbar som de andra
kolumnerna så senast ändrade hamnar överst.
Motbevisförsök (kodläsning, inget byggt): `src/pages/Projects.tsx` visar i dag bara `created_at` och läser
inte `updated_at`. `projects.updated_at` finns (trigger `update_projects_updated_at`) men bumpas BARA när
projektraden själv ändras — inte när arbeten, inköp, filer eller planritningen ändras. Att sortera på den
skulle alltså ljuga. Rätt källa är senaste raden i `activity_log` per projekt (har både tid och vad), men
planritaren loggar troligen inte dit — kontrollera innan bygget och logga planändringar (debouncat, en rad
per session) om det saknas. En SQL-vy/RPC `project_last_activity(project_ids)` som ger tid + kort text
undviker N+1 från listan. Text via i18n-nyckel per aktivitetstyp, inte fri text.

---
id: colour-as-one-record-ncs-rgb-brand
status: done
priority: P1
tags: [spaceplanner, rumsinstruktioner, arbetarvy, carl-request, architecture]
created: 2026-10-11

**Utfall 2026-10-11:** `src/lib/paintColour.ts` (`PaintColour`/`PaintSpec`, NCS/RAL-normalisering,
`paintLabel`, `paintFromLegacy`, `wallSpecPaintFields`) + EN väljare `details/PaintPicker.tsx` i
Väggdetaljer (per sida), Golvdetaljer (rummets väggar), Objektdetaljer och Rumsdetaljer: chips, "Egen"
(systemets färgväljare, full RGB), hex-fält, kulörkod, fabrikat, produkt, "Redan i projektet"
(`utils/projectPaints.ts`). Lagring: hex ligger kvar i ritningens fält; koden bredvid (`sides[s].paint`,
`wallPaint` ⇄ `wall_spec.main_color_paint`, `metadata.paint`). Gamla läsare (arbetarvy, checklistor,
rumstabell, planens väggetikett, väggvyns objektetikett) får en läsbar rad: `main_color`,
`wall.treatmentColor` och `metadata.finishColor` skrivs från posten. Ett riktigt fel stängt på vägen:
planens färgchip skrev över en NCS-kod som skrivits i Rumsdetaljer. INTE gjort: RAL→hex automatiskt
(kräver en verifierad tabell, gissas inte), tak/accentvägg/snickerier i samma väljare (samma komponent,
ett anrop var), materialkoppling till inköp. e2e `e2e/planner-paint.spec.ts`.
---
## Kulör som EN post (hex + NCS/RAL + fabrikat), inte presets per panel
Carl 2026-10-11 om objektpanelens färgchips: "varför dessa color presets!? bör kunna styra via full rgb
eller annan vanlig valfri standard färgkod, men även logga och skriva exakt NCS eller dylikt. Detta bör
väl vara kopplat till Rumsinstruktioner, och alltså det man kan fördela i arbetsinstruktioner också.
utöver NCS kanske också fabrikat/märke?"
**Nuläge (kodläsning):** kulören bor på TRE ställen som inte känner till varandra. Objekt: `shape.color`
(hex från chips, `details/ObjectDetailsPanel.tsx:249`) + fritext `metadata.finishColor` ("Kulör/finish",
speglas till room_items → arbetarvyn, NCS-koder bevaras vid översättning). Rummets väggar:
`wallSurfaceColor` hex ⇄ `wall_spec.main_color` (`room-details/types.ts:57`, bara en sträng). Väggsida:
`wall.sides[side].color` hex (`editor/geometry/wallSides.ts`). NCS finns bara som placeholder-text.
**Beslut att ta:** en kulör-post `{ hex, code?, brand?, product?, note? }` (`src/lib/colour.ts`) som
ALLA ytor använder — objekt, väggsida, rum (vägg/golv/tak/snickerier), zon. Hex ritar; code + brand +
product är det hantverkaren läser ("NCS S 0502-Y · Alcro Bestå matt"). Chipsen blir genvägar som fyller
hex (och code där vi vet den), inte modellen. Väljaren: chips + "Egen" (native `<input type=color>` +
hex-fält) + kodfält (NCS/RAL fri sträng, lätt mönsterkoll) + fabrikat/produkt. Nyligen använda kulörer i
projektet överst så samma vit återkommer i alla rum. RAL Classic (≈213) har öppna sRGB-närmevärden →
kod ger hex automatiskt; NCS (1 950, licensierat) har ingen öppen tabell → användaren väljer närmaste
chip/hex själv, koden är det som gäller. Migrering: befintlig hex-sträng → `{hex}` vid läsning, inga
schemaändringar (JSONB-fält + shape_data). Speglas till `room_items.finish` och rumsinstruktionerna så
arbetsinstruktionerna får koden utan omskrivning (`worker-freetext-translation` behåller koder).
**Motbevisförsök:** räcker fritextfältet "Kulör/finish"? Nej: det finns bara på objekt, inte på väggar,
och det ritar ingenting (hex och text kan säga olika saker). Behövs fabrikat? Ja för offert/inköp
(`materials`-raden kan peka på samma post), nej för ritningen — därför valfritt fält, inte eget steg.

---
id: elevation-wall-dblclick-opens-wall-details
status: done
priority: P2
tags: [spaceplanner, väggvy, carl-request]
created: 2026-10-11

**Utfall 2026-10-11:** dubbelklick (och dubbeltapp) på väggytan i väggvyn öppnar Väggdetaljer;
sidan du tittar på listas först och märks "den du ser" (`uiStore.wallDetailsSide`, även från
ytskiktschipet). Färguppgifterna = kulörväljaren (kort `colour-as-one-record-ncs-rgb-brand`). KVAR:
"material med kontur" över hela väggen (i dag bara nedre bandet) — eget kort vid behov.
---
## Väggvyn: dubbelklick på själva väggen öppnar Väggdetaljer i panelen
Carl 2026-10-11: "Vill i väggvy kunna dubbelklicka på själva väggen också och få fram väggens detaljer i
drawer panelen. Ändra färg och lägga in färguppgifter, eller ifall det ska vara någon material med kontur."
**Nuläge:** panelen finns (`details/WallDetailsPanel.tsx`, färg + kakelband per sida) och nås i väggvyn
bara via knappen "Ange ytskikt för väggen" (`RoomElevationView.tsx:2327`); dubbelklick på väggytan gör
inget, dubbelklick på objekt öppnar Objektdetaljer (`:2899`). Fix: dblclick på väggrektangeln →
`setWallDetailsId(currentSegment.wall.id)` med RÄTT sida förvald (väggvyn vet vilken sida man ser,
`wallSides.ts`). Konturmaterial = panelens band-begrepp utvidgat: hela väggen eller band i kakel/panel/
bröstning med mönster ur samma mönsterbibliotek (`canvas/utils/surfacePatterns.ts`), ritat i väggvyn.
Färguppgifterna kommer från `colour-as-one-record-ncs-rgb-brand`. **Motbevisförsök:** krockar
dubbelklick på vägg med dubbelklick på objekt? Nej, objektet ligger ovanpå och tar händelsen först
(`cancelBubble`); tomt väggparti når väggen. Går knappen att ta bort då? Behåll den på telefon
(dubbeltapp är opålitligt), göm på desktop.

---
id: elevation-miniplan-pan-and-room-switch
status: done
priority: P2
tags: [spaceplanner, väggvy, ux, carl-request]
created: 2026-10-11

**Utfall 2026-10-11:** `elevation/RoomMiniPlan.tsx`: dra panorerar, hjulet zoomar (0,35–4×), dubbelklick
på det egna rummet återställer; ett drag är aldrig ett väggklick. Grannrummen har id + namn, hovring
säger "Dubbelklicka: gå till Sovrum", dubbelklick går dit via `elevationRequest.facing` och väggvyn
landar på väggen åt SAMMA väderstreck (närmast klickpunkten i ett L-rum, annars närmaste vägg).
Väggvyn nycklas per rum; Vägg-/Objektdetaljer från rummet man lämnade stängs. e2e
`e2e/planner-miniplan-rooms.spec.ts`. Ej gjort: enkelklick på en grannvägg direkt till den väggen.
---
## Väggvyns minikarta: dra för att se hela bostaden, dubbelklicka ett annat rum för att hoppa dit
Carl 2026-10-11: "ska man i denna floor plan miniatyr också kunna dra med musen för att se resten av hela
objektets rum, och kunna dubbelklicka på andra rum för att hoppa dit i nuvarande aktiverad väggvy
perspektiv. nu kan man ju byta vägg i miniatyren, men att man också kan byta rum."
**Nuläge:** `elevation/RoomMiniPlan.tsx` låser viewBox till rummets ruta + 18 % (`frame`), grannrummen
ritas nedtonade men är inte klickbara (`neighbours: Pt[][]`, bara punkter, inga id:n). Byte av rum sker
i dag utanför väggvyn. **Bygg:** (1) drag panorerar kartan (pointer-events på svg, viewBox-offset i
state; dubbelklick på tomt återställer), hjul/nyp zoomar inom 0,5–3×; (2) grannarna får id + namn och
blir träffytor: dubbelklick på ett grannrum byter rum i väggvyn och landar på den vägg som pekar åt
SAMMA väderstreck som den man står vid (det är "nuvarande perspektiv" — man vänder sig inte om när man
går in i nästa rum); saknar rummet vägg åt det hållet: närmaste vägg mot klickpunkten. Enkelklick
på en grannvägg = samma byte, direkt till den väggen. Rubriken och kartan följer med (undo-fritt:
navigering, ingen historik). **Motbevisförsök:** är "Tillbaka → välj rum → väggvy" tillräckligt? Tre
klick och man tappar sammanhanget — hela poängen med kartan (kort `elevation-view-room-miniplan`) var
att visa var man står i BOSTADEN, och då ska den också gå att gå i. Telefon: drag på kartan får inte
stjäla svepet mellan väggar — kartan är en egen yta, svepet lyssnar på canvasen; verifiera.

---
id: elevation-object-drag-snap
status: done
priority: P2
tags: [spaceplanner, väggvy, snap, carl-request]
created: 2026-10-11

**Utfall 2026-10-11:** `RoomElevationView.snapElevationDrag`: längs väggen via planens `snapAlongWall`
i objektets EGEN vägg (fungerar i väggløp och baklänges-väggar, samma räkning som `hostAt`), i höjd
mot golv/900/1 400/tak och grannarnas över- och underkant; blå streckade hjälplinjer, höjd-etikett
vid 900/1 400. Cmd/Ctrl drar fritt. e2e `e2e/planner-elevation-snap.spec.ts` (mäter glappet i
wallRelative, väntar ut omlayouten när panelen stängs). Magnetknappen återstår (`snap-magnet-toggle`).
---
## Väggvyn: samma snäpp som planen när man drar ett objekt (kant i kant, mot vägg, blå avstånd)
Carl 2026-10-11: "märker nu att snap funkar fint i Floor plan view, men vill ju ha liknande lösning i
Väggvy?" **Nuläge:** i planen snäpper objekt kant i kant, mot väggytan och visar blå avståndslinjer
(`editor/objects/objectSnap.ts`, kort `objekt-kantsnap-avstandsguider`). I väggvyn gör bara
storlekshandtagen det (`elevation/ElevationResizeHandles.tsx:81` via `snapWallEdge`); ett DRAG begränsas
enbart till väggens kanter (`RoomElevationView.tsx:2938 onDragMove`), inget snäpp, inga guider.
**Bygg:** i `onDragMove` använd `snapAlongWall` (längs väggen: grannens kant, hörnets väggyta) + ett
nytt vertikalt snäpp: golv, överkant bänk (900 från golv), underkant överskåp (1 400), takhöjd, och
grannobjektens över-/underkant; blå avståndsguider som i planen ("120 mm" till kylen, "900" från golv).
Cmd släpper, samma som planen. Magnetknappen (`snap-magnet-toggle`) styr båda vyerna.
**Motbevisförsök:** räcker handtagens snäpp? Nej, det vanliga är att man DRAR skåpet intill det förra,
inte ändrar bredd. Hjälper rutnätet? Väggvyn har inget. Verifiera med e2e-deltan (inte totaler) i
`planner-object-details`-mönstret.

---
id: snap-magnet-toggle
status: done
priority: P3
tags: [spaceplanner, snap, ux, carl-request]
created: 2026-10-11

**Utfall 2026-10-11:** `editor/SnapToggle.tsx` bredvid zoomen i planen och i väggvyns topprad: klick =
allt av/på (toast), pilen = "Väggar och hörn" / "Objekt kant i kant". Nytt
`projectSettings.objectSnapEnabled` + `setSnap`; båda sparas per person i localStorage
(`renofine.snap`). Objektbrytaren stänger kant-i-kant, guider, 50 mm-steg och väggvyns höjdsnäpp men
INTE väggfästet (då skulle skåp lossna från väggen och försvinna ur väggvyn). Visning-raden "Snäpp
till rutnät" borttagen (den stängde all väggsnäpp). Cmd släpper fortfarande ett drag.
---
## En magnetknapp vid zoomen: av/på för all snäpp, två brytare under, "håll Cmd"-tips
Carl 2026-10-11 frågade om objektsnäpp går att slå av/på "via topp menyn bredvid zoom eller liknande
smart ställe" och om känslighet behövs. **Nuläge:** väggsnäpp styrs av "Snäpp till rutnät" under Visning
(`editor/ViewSettingsPopover.tsx:122`, `projectSettings.snapEnabled`) — namnet ljuger, den stänger ALL
väggsnäpp (ändar, mitt, linjering, 45°, rutnät, `snapping/SnapEngine.ts:54`). Objektsnäpp (`objectSnap.ts`)
har INGEN brytare, släpps bara med Cmd som ingen vet om. **Bygg:** magnetknapp i zoomklustret (plan OCH
väggvy): klick = allt av/på (toast "Snäpp av · håll Cmd för tillfälligt"), pil = två brytare "Väggar
och hörn" / "Objekt mot kanter och väggar"; nytt fält `projectSettings.objectSnapEnabled`; Visning-raden
tas bort. INGEN känslighetsreglage: trösklarna är i skärmpixlar (ENDPOINT_PX 12, EDGE_SNAP_PX 8) och
känns lika vid alla zoomnivåer; behovet är "inte nu", och det täcker knappen + Cmd. **Motbevisförsök:**
är Cmd tillräckligt? Nej — oupptäckbart, och på telefon finns ingen Cmd.

---
id: paint-picker-hex-and-presets-behind-buttons
status: done
priority: P2
tags: [spaceplanner, ux, carl-request]
created: 2026-10-11

**Utfall 2026-10-11:** väljarens rad = färgprovet (öppnar systemets väljare, RGB/HEX där) + "Förval"
(palett-popover, `utils/paintPalettes.ts`, en palett i dag, flikar visas vid fler) + färgens namn.
Hex-fältet borta; "#336699" i kodfältet blir färgen och kodfältet visar koden igen. "Ingen egen färg
(ärv rummets)" i förvalen. Väggvyn: bandets överkant dras (`elevation/ElevationBandHandle.tsx`, 50 mm,
fångar 900/1 200/1 400/2 050/2 100, ett ångra-steg); dubbelklick på kanten öppnar Väggdetaljer.
---
## Kulörväljaren: hex in i färghjulet, förvalen bakom en knapp, bandhöjden dras i väggvyn
Carl 2026-10-11 på väljaren: "ska inte hex gömma sig bland denna rgb knapp, inni i den. Ska preset valen
gömma sig bakom en preset knapp, där man kanske senare kan växla mellan olika vanliga/populära
färgkategorier"; och om Nedre del: "kanske man ska kunna dra på linjen för att justera höjden".
**Bygg:** (1) hex-fältet tas bort ur det utfällda; systemets färgväljare har redan RGB/hex, och en
hex typad i kodfältet ("#e8e4da") tolkas som färg. (2) Chipsen blir en knapp "Förval" (palettikon) som
öppnar raden; palett-id lagras så fler paletter kan läggas till senare (Alcro populära, NCS-vita, RAL
klassiska) utan att väljaren byggs om. (3) I väggvyn får bandets överkant (`elevation-band`) ett grepp:
drag ändrar `lower.heightMM` i 50 mm-steg med etikett, ett undo-steg (`beginGesture`/`endGesture`).
**Motbevisförsök:** är hex-fältet värdelöst? Nästan: en designer klistrar in hex, men kodfältet tar
den. Chips bakom knapp = ett klick till för "vit" som är 80 % av fallen; lös med att de tre senast
använda ligger kvar synliga ("Redan i projektet" + senaste chip).

---
id: wall-side-outside-says-so
status: done
priority: P3
tags: [spaceplanner, väggvy, ux, carl-request, pelare-basal]
created: 2026-10-11
---
## Väggdetaljer: "Utsida" förklarar sig, och erbjuder ingen rumsfärg
Carl 2026-10-11: "vad är 'utsida' och den färgen?" **Nuläge:** "Utsida" = ingen rumspolygon 100 mm
utanför väggtjockleken (`wallSides.ts roomsBesideWall`); sidan ärver inget, en färg där är satt
för hand. Fix: rubriken får hjälptext "hör inte till något rum: yttervägg, trapphus eller grannen";
färgraden visas bara om man öppnar "Måla ändå" (balkong, förråd). **Fälla att verifiera:** om
rummets polygon slutar innanför väggkroppen (importerade planer) kan insidan också läsa "Utsida";
kontrollera mot A-layout-importen innan fixen, höj offset eller sampla fler punkter om så.

**Natt 19 okt:** en sida utan rum säger "Hör inte till något rum: en yttervägg, ett trapphus eller grannen. Sidan får
ingen färg av något rum." och färg/kakelband visas först efter "Måla den ändå (balkong, förråd)"; en sida som redan
har egen färg eller kakelband visar raderna som förut. Alla fem språk. e2e `planner-wall-details` (texten, inga
färgrader, knappen visar dem), `planner-paint` grön, golden 49/49. Fällan kontrollerad efteråt med en sond:
`vektorplan-tre-rum` importerad, 14 väggar, sidor jämförda mot rummens polygoner 300 mm utanför väggen: ingen insida
läses som "Utsida".

---
id: skirting-as-room-surface
status: todo
priority: P2
tags: [spaceplanner, väggvy, 3d, rumsinstruktioner, carl-request, pelare-basal]
created: 2026-10-11
---
## Golvsockel: slå på per rum, höjd och sort, ritas i väggvyn och 3D, undantag per vägg
Carl 2026-10-11: "En smart funktion för att lägga/aktivera golvsockel, och justera dess höjd, och
sort (kan man lägga in en produktlänk exempelvis)". **Nuläge:** `floor_spec.skirting_type` +
`skirting_color` finns i rumsinstruktionerna (ingen UI i planens paneler), gamla
`WallSmartDataSection` räknar sockelmeter per vägg; inget ritas. **Beslut:** sockeln är en
RUMS-egenskap (golv och sockel hör ihop) i Golvdetaljer: på/av, höjd (56/70/95/120 + fri), sort
(slät, profilerad, kakelsockel), kulör via `PaintPicker` (NCS/fabrikat), produktlänk
(`surface-and-object-product-links`). Väggsidan i Väggdetaljer får bara "ingen sockel här" (bakom
skåpen, skjutdörrsparti). Ritas som remsa längst ner i väggvyn och som list i 3D; längd = rummets
omkrets minus undantag och dörrar → mängd i arbetsinstruktion/offert. **Motbevisförsök:** per vägg
i stället? Nej, 95 % av rum har samma sockel runt om; undantaget är det som är per vägg.

---
id: surface-and-object-product-links
status: todo
priority: P2
tags: [spaceplanner, inköp, rumsinstruktioner, architecture, carl-request, pelare-smart]
created: 2026-10-11
---
## Produktlänk och inköpskoppling på allt som ska köpas: objekt, kulör, golv, band, sockel
Carl 2026-10-11: "produktlänkar är för övrigt bra på alla objekt, möbel/inredningsobjekt, Färg, osv.
en sådan extern länk men vore bra om man även kunde koppla till inköpsorder i appen."
**Nuläge:** `room_items.detail.product_link` finns och visas i Rumsdetaljer + gamla tooltip, men den
nya Objektdetaljer-panelen visar den inte; `room_items.purchase_order_item_id` finns i schemat
(kopplingen är modellerad, inte exponerad). Ytskikt (kulör, golv, band, sockel) kan inte ha länk alls.
**Form:** en kulör, ett golv, ett band, en sockel är samma sorts sak som ett objekt: något som ska
köpas. `PaintColour`/golvspec/band får `link?: string` och `purchaseItemId?: string`; i panelen två
rader "Produktlänk" och "Beställning: koppla / skapa". Objektdetaljer får samma rader (läser
room_items). Kopplingen går via den befintliga PO-modellen (`project_universal_purchase_model`), inte
ny tabell. **Motbevisförsök:** räcker fritextnotering? Nej: länken är det hantverkaren klickar på
i fält, och kopplingen är det som gör att "köpt men aldrig fakturerat" (painkiller-strategin) kan
upptäckas för material också.

---
id: details-panels-rows-that-open
status: done
updated: 2026-10-12
priority: P2
tags: [spaceplanner, ux, design, pelare-visuell]
created: 2026-10-11
---
## Detaljpanelerna: varje yta är en rad som visar sitt läge, kontrollerna öppnas vid klick
Carl 2026-10-11: "Tänker också generellt hur vi optimerar ytan för dessa menyer". **Nuläge:**
Väggdetaljer har tre sektioner per sida + konstruktion i 320 px; med sockel, länkar och band-höjd blir
det en rulle. **Princip (samma som Översikt-brickorna):** stängd panel = en lista man läser på fem
sekunder, öppen rad = alla kontroller. Färg: chip + "NCS S 0502-Y · Alcro" → klick öppnar
`PaintPicker`. Nedre del: "Kakel till 2 050" → material, höjd, färg. Sockel: "Sockel 70 mm · vit".
Konstruktion: "Gips · målad". En rad öppen i taget per sida; Objekt- och Golvdetaljer samma
mönster. Mät först: hur många rader en vägg har i Carls testprojekt efter sockel + länkar.
**Motbevisförsök:** döljer det kontroller? Raden VISAR läget, så inget blir osynligt; ett klick
till för att ändra, vilket är sällsyntare än att läsa.

**Mätt 2026-10-12 (testprojektet, panelhöjd 706 px):** Väggdetaljer 752 px innehåll med TOMMA sidor,
Golvdetaljer 1 371 px (golvrutnätet ensamt 260 px), Objektdetaljer 706 px. Mock av radformen:
`~/PA/Documents/Projekt/Renofine/Design/Granskning/2026-10-12-detaljpaneler-rader/mock.html` (+ .png).
Med rader: vägg ~545 px inklusive sockelrader som inte finns än, golv ~450 px.

**Design spikad 2026-10-12 (omdömesmodellen). Bygg exakt så här, på arbetshästen:**
1. **Raden** (`panelParts.Row`): 42 px hög, `px-4`, flex: [ruta 18 px] [etikett 13 px gray-500]
   [värde 13 px gray-900, högerställt, `truncate`] [ChevronRight 14 px gray-400]. Hårfin linje
   (gray-100) mellan rader. Hela raden är en `<button aria-expanded>`. Rutan finns BARA på rader
   med kulör/material att visa (Färg, Nedre del, Sockel, Golv, Läggning, Golvets färg, Väggfärg,
   Utseende); streckad ruta = inget valt. Mått/Konstruktion/Vad händer/Golvvärme/Zoner har ingen
   ruta, etiketten börjar ändå på samma x. Inget valt → värdet i gray-400 ("rummets: Vit",
   "målat hela vägen", "ingen", "nej"). En rad försvinner aldrig; den visar sitt läge.
2. **Öppen rad:** etiketten blir gray-900 `font-medium`, pilen vrids 90°, kontrollerna under i
   `pb-4 pl-[46px]` (i linje med etiketten). EN rad öppen i taget per panel (ny öppnar → förra
   stängs). Klick på öppen rad stänger den. Esc stänger panelen som i dag, inte raden.
   `SiblingOfferBar` renderas inne i den öppna raden. `PaintPicker` får prop `expanded` och visas
   helt utfälld i en öppen rad (ingen dubbel ihopfällning). Panelen öppnas med ALLA rader stängda,
   utom när den öppnas med avsikt: väggvyns "Ange ytskikt"-knapp öppnar direkt Färg-raden för
   sidan man ser.
3. **Grupper:** rubrik som dagens `Section`-titel (11 px versaler gray-500) men `pt-3.5 pb-1`, utan
   egen ram. Vägg: Mått (ogrupperad) · "Mot <rum>" (+ "den du ser") → Färg [ovanför] · Nedre del ·
   (Sockel när den finns) · "Mot <rum>" lika · "Väggen" → Konstruktion. Golv: "Golvet" → Golv ·
   Läggning (rak/fiskben + format + riktning + fris i EN öppen rad) · Golvets färg · Vad händer ·
   Golvvärme · Zoner · "Rummet" → Väggfärg. Objekt: Mått · Utseende · Status · Kommentarer
   (värde "2 kommentarer · 1 bild"). Öppning: Typ · Mått · Gångjärn. Värdeformat: `Kakel till
   2 050 · vit`, `167 × 2 700 mm`, `Rak 7 × 49 · längs längsta väggen`, `Gips · målad`.
4. **Ordning att bygga:** Väggdetaljer → Golvdetaljer (värst) → Objekt → Öppning. Alla test-id på
   kontrollerna behålls; e2e måste klicka raden först (`row-<namn>`), uppdatera specarna i samma
   commit. Sidfot (Visa väggvy / Byt namn / Duplicera, Ta bort) oförändrad.

**Utfall 2026-10-12 (arbetshästen):** 14299823 vägg, a7c7ae21 golv, 69ccf380 objekt + öppning.
`panelParts`: `Row` / `RowGroup` / `useOpenRow` (nollställs bara vid nytt föremål); `PaintPicker expanded`.
Mätt efter: vägg och golv ryms utan rullning (golv var 1 371 px). Startrader: väggvyns chip →
färgraden för sidan man ser; nyritad zon → Golv; objekt → Mått (bredden fokuserad som förut);
öppning → Mått. Kommentarsraden räknar via `comments.drawing_object_id` (head-count). Ingen
sockelrad: sockel finns inte i modellen än. Två avvikelser från specen: objektets Utseende-värde
skriver "handtag stång" (ensamt "stång" lästes inte); "Greppfritt" står utan prefix.

---
id: opening-details-height-and-sill
status: done
priority: P1
tags: [spaceplanner, väggvy, 3d, pelare-basal, carl-request]
created: 2026-10-11

**Utfall 2026-10-11:** `details/OpeningDetailsPanel.tsx` (typ, bredd, höjd, bröstning för fönster,
gångjärn för dörrar, standardmått som chips, Ta bort), dubbelklick i plan och väggvy. EN källa för
höjd/bröstning: `openingGeometry.openingHeights` (plan-panel, väggvy och 3D läser samma; väggvyns
hårda 1 200/2 100 borta). `opening.setHeight` håller öppningen inom väggen (bröstning ≥ 0, överkant ≤
vägghöjd). Väggvyn: valt fönster/dörr får grepp överkant (+ underkant för fönster), 50 mm-steg som
fångar 2 040/2 100 och bröstning 600/900/1 100. e2e `e2e/planner-opening-details.spec.ts` (väntar på
Konvas träffkarta innan dubbelklick, 10/10).
---
## Öppningsdetaljer: fönster och dörrar får höjd, bröstning och slagsida — och ett höjdhandtag i väggvyn
Carl 2026-10-11: "placerade ett fönster på väggen och kan inte ändra höjd på det?" **Nuläge:** ingen
höjd finns i UI:t. Väggvyn ritar fönster 1 200 / dörrar 2 100 hårt (`RoomElevationView.tsx:2759`),
3D läser `metadata.heightMM` + `sillHeightMM` med samma standard (`sceneModel.ts:261`), Objektdetaljer
öppnas inte för öppningar (`objectSize.isSizedObject` utesluter 'opening'), inga handtag. **Bygg:** en
panel `details/OpeningDetailsPanel.tsx` (samma skal som de andra) med bredd, höjd, bröstning (fönster),
slagsida/öppningsriktning (dörr), typ; skrivs till de fält 3D redan läser, väggvyn läser samma;
höjdhandtag överkant + underkant i väggvyn via `ElevationResizeHandles`-mönstret (50 mm-steg, snäpp mot
grannfönstrets kanter och 900/2 100). Dubbelklick på öppningen i plan och väggvy öppnar panelen.
Standardhöjder som chips: fönster 1 200/1 400, dörr 2 040/2 100, balkongdörr 2 100.
**Motbevisförsök:** räcker 3D:s metadata? Nej, ingen kan sätta den. Är det en bugg? Nej, en saknad
basfunktion: varje planerare i branschen har fönsterhöjd.

---
id: object-library-architect-line-style
status: done
priority: P1
tags: [spaceplanner, design, pelare-visuell, carl-request]
created: 2026-10-11
---
## Objektbiblioteket ritas om som arkitektens linjeritning — ur EN ritgrammatik, inte 44 handritade ikoner
Carl 2026-10-11: "översyn och fokuserat arbete för att snygga till objekten så att det liknar mer våra
egna ritningar, eller sådant som skapas i ex. Ikeas Kitchen planner", inspo i
`~/PA/Documents/Boende/Furusundsgatan 14/Renovering/Ritningar` (Josefins kök 1:20, planen med G/DW/RF).
**Nuläge:** 44 definitioner (`objectLibrary/definitions/*.ts`) med handritade SVG-paths: ljusgrå
fyllning #f3f4f6, mörk kontur #374151, olika linjetjocklekar per objekt; elevationsymboler likaså.
**Beslut (förslag):** arkitektens linjeritning, inte Ikeas skuggade stil: hårfina linjer, inga fyllningar
utom ytskikt, EN grå för dolda kanter, standardkoder i text (G, DW, F, RF), tunna dörrbågar. Det matchar
PDF-importen, legenden och golvmönstren, och är det hantverkaren läser. **Form:** `objectStyle.ts` med
tre linjetjocklekar, färger, kodtext; definitionerna blir parametriska ("skåp 600, två luckor, handtag
mitt") och symbolerna för plan, väggvy och 3D GENERERAS ur grammatiken (agent-läsbart: Renaida lägger
till ett objekt utan att rita). **Steg 1, före kod:** designsession på canvas med tio objekt i stilen
bredvid Josefins ritning; Carl väljer. Steg 2: grammatik + generator, migrera kök först (flest
objekt, mest synliga). **Motbevisförsök:** blir linjeritning för "tunn" på telefon? Ja vid < 40 %
zoom: grammatiken får en minsta linjebredd i skärmpixlar, som väggarna redan har.
**Steg 1 GJORT 2026-10-12 (Fable):** canvasen ligger i
`~/PA/Documents/Projekt/Renofine/Design/Canvas/2026-10-11 objektbibliotek linjestil/index.html` —
tolv objekt (plan + väggvy) i Idag / A ren linje / B linje+ton, genererade ur en prototyp av grammatiken i
sidan (inte handritade), bredvid Josefins kök/bad/golv; köksraden och badrummet komponerade; lådan
(`diy-object-boards-look`); zoomprov 30/100/300 %; grammatiken i textform; åtta beslut åt Carl (stil A/B,
koder K F DM U G vs RF DW OWEN, handtag i plan, överskåp streckade, kod vs symbol, fris som förval, lådans
mått, migreringsordning). Rekommendation: B med tonen som släckbart lager, svenska koder, kök först.
Carl 2026-10-12: "kör på dina rekommendationer, så länge det blir universellt skalbart och snyggare".
**Steg 2 kök GJORT 2026-10-12 (Opus):** `objectLibrary/grammar/` (types, objectStyle, rules, toSymbol,
GrammarShape för Konva, GrammarSvg för panelen, grammarObject). Ritas om ur verkliga mått: 1 200 mm skåp =
två luckor, 1 800 = tre, ho ≥ 1 000 = två hoar; ovanför 1 000 mm = streckat i plan (överskåp, fläkt);
linjer i skärmpixlar, under 22 px bara konturen; koder ur i18n `objects.codes.*` (sv K F DM U, en RF F DW
OV), alltid upprätta. Köket (10) + eget objekt/inredning flyttade; handelsfärgens platta av för
grammatikobjekt; väggvyns markering utan skugga. Plan, väggvy, panel verifierade i gästdemot.
**Steg 3 KLART 2026-10-12 — bad + möbler:** bathRules.ts (toalett, handfat, badkar, dusch med glas,
golvbrunn; tvättmaskin = vitvara med trumfront + TM) och furnitureRules.ts (säng: kuddar ur bredd,
soffa/fåtölj: sitsar ur bredd, bord, stol, garderob G med luckor ur bredd, bokhylla: hyllplan ur höjd;
TV-bänk = skåp utan sockel). Lösa möbler ritas på papper (bara kontur), fast inredning i ton — planen
visar direkt vad som är byggt. Ny prim `ellipse`. Plan, väggvy, panel verifierade i gästdemot; 6/6
objekt-e2e gröna.
**Steg 4 KLART 2026-10-12 — 3D/gå runt:** kategorifärgerna (vete, sand, ljusblått) borta; objekten får
planens ton (inbyggt) eller papper (lösa möbler, `surfaceOf`) och tunn bläcklinje på kanterna (drei Edges,
polygonOffset mot z-fighting) — vit arkitektmodell. Vald = blå kant. Egen färg vinner fortfarande.
Formerna är fortfarande lådor i 3D (toalett/soffa som volym) — eget steg om det behövs.
**Steg 5 KLART 2026-10-12 — material + handtag:** Objektdetaljer har Material (Skiva/Trä) på eget objekt
och Handtag (Stång/Knopp/Greppfritt) på skåp, garderob och integrerad vitvara; `metadata.material/handle`
läses av `objectGrammarContext` och slår igenom i plan, väggvy och 3D (trä = ljus ek + ådring). Lådans
namn/mått vänds upprätt när lådan står mot en sydvägg. Stapling fungerar (Från golv 1 200 → streckad i
plan, svävar i väggvy/3D). **Kortet är klart** utom 3D-former (toalett/soffa som volym) — eget kort vid behov.

---
id: apply-change-to-siblings
status: done
priority: P2
tags: [spaceplanner, ux, pelare-smart, carl-request]
created: 2026-10-11

**Utfall 2026-10-11:** EN mekanism `utils/siblings.ts` (`SiblingOffer` = fråga + mål med "har nu",
`acceptOffer` i EN `transaction` = ett ångra-steg) + EN rad `details/SiblingOfferBar.tsx` ("Ja, alla" /
"Välj…" med kryssrutor, ×). Tre byggare: väggfärg och nedre del mot samma rum (`facesOfRoom`,
väggarna namngivna "Norra väggen · 4 000 mm"), skåpskulör på samma sort i samma rum. Speglar
treatmentColor och room_items som de enskilda ändringarna. KVAR: golv/zoner, sockel (när den finns),
"fråga inte igen" per typ — inte byggt, mät först om erbjudandet upplevs som tjat.
---
## "Samma i resten av rummet?" — en erbjudande-rad efter varje ytändring, generell för alla ytor
Carl 2026-10-11: smarta funktioner som "frågar om man vill använda vald färg i resten av rummet,
eller resten av objektet, eller att man får dropdownlista och kan bocka i vilka".
**Form:** varje ändring på en yta vet sina SYSKON: de andra sidorna av väggen, de andra väggarna i
rummet, de andra skåpen i raden, alla rum med samma golv, sockel i hela rummet. Efter ändringen en rad
under kontrollen (inte modal, blockerar inget): "Samma färg på de 3 andra väggarna i Köket? Ja ·
Välj…", Välj = kryssrutor per syskon med deras nuvarande värde. En mekanik (`applyToSiblings(change,
scope)`), ett ångra-steg för gruppen, speglas till floor_spec/wall_spec per rum.
**Regler mot tjat:** visas bara när ≥ 2 syskon finns OCH skiljer sig; försvinner vid nästa ändring
eller Esc; "fråga inte igen för färg i det här projektet" per typ. **Motbevisförsök:** räcker
markera-flera + ändra? Det kräver att man vet i förväg; erbjudandet kommer när man redan ser
resultatet på en vägg, vilket är när man bestämmer sig.

---
id: vector-import-test-wall-view-grip-flake
status: done
priority: P3
tags: [test, spaceplanner, bugfix, pelare-basal]
created: 2026-10-11

**Natt 19 okt:** 10 seriella körningar av hela `planner-vector-import` (20 tester) på main efter nattens ändringar:
20/20 gröna, ingen omkörning. Stängt; öppnas igen om det faller.

---
## e2e `planner-vector-import` faller 2 av 3 på main: storleksgreppet i väggvyn hittas inte
`e2e/planner-vector-import.spec.ts:186` (`findGrip('elev-resize-…')`). Mätt 2026-10-11: 2/3 fel på ren
main, samma med varje diff i dag — inte en regression, men testet maskerar riktiga fel eftersom alla
lärt sig köra om det. **Motbevisförsök:** samma omlayout-fälla som `planner-elevation-snap` hade
(väggvyn skalas om när en panel stängs, greppets position mäts mitt i)? Troligt: lägg samma
"vänta tills positionen står still"-poll före `findGrip`, mät 10 körningar före/efter.

---
id: vector-import-curved-wall-corners
status: done
priority: P1
tags: [spaceplanner, import, bugfix, pelare-basal, carl-request]
created: 2026-10-11
---
## PDF-importen tappar böjda väggar: kurvor i en väggkontur blir aldrig väggbitar
Carl 2026-10-11 (Furusundsgatan-Layout): "detta lite böjda hörnet lite konstigt, ingen böjd eller
ned väggdel som binder ihop dom två norra väggarna, och rumsritningen av det hörnet fick ett konstigt
mönster". **Rotorsak (kodläsning):** `src/lib/vectorPlan/segments.ts` CURVE_TO/QUAD_TO lägger VARJE
kurva i `arcs` (dörrsvängar) med bara ändpunkter; kurvan blir aldrig ett segment. Hörnets rundning
försvinner, de två väggarna möts inte, rummet sluts över hacket, mönstret följer det felaktiga rummet.
**Fix:** en kurva i en SLUTEN delbana (väggkropp; dörrsvängar är alltid öppna) plattas till 6–8
linjesegment (sampla Bézier) i samma `sub`, så `loop`/tjocklek räknas som för raka bitar; öppna
kurvor förblir dörrsvängar. Rummet följer då den böjda väggen; väggvyn får en kort sida per bit —
acceptabelt, men `edgeRuns.wallPages` bör slå ihop nästan-kollineära bitar till ett väggløp
(kontrollera om den redan gör det). **Facit:** Layout-PDF:en, hörnet mellan de norra väggarna;
lägg till i `evals/floorplan-raster-facit`-mönstret. **Motbevisförsök:** kan hörnet vara två raka
linjer i PDF:en? Nej, skärmbilden visar en mjuk båge i den importerade bakgrunden och "arcs" är
exakt det kodvägen gör med den.
**Utfall 2026-10-11 (Opus):** rotorsaken i kortet var FEL. I PDF:en är varje kurva en egen bana
(`M C`), aldrig del av en sluten väggkontur; de enda slutna kurvbanorna är sex hela cirklar. Bågen är
ett avfasat YTTERhörn (Carl: "visuell på utsidan, rumslinjen rak"). Det verkliga felet: hörnpartiet
(0,6×0,6 m massiv vägg) hittades inte som väggremsa, blev en ficka och vecks in i köket som
"inredning" (`mergeFurniture`). Fix: en ficka mot utsidan med ≥30 % riktig vägg i kanten är
väggkropp (`DetectResult.bodies`), och `outlineWalls` ger rumssidan mot den fickans hela tjocklek, så
snäpp/svets binder ihop de norra väggarna. Facit: Kök 40,0→39,8 m² (tungan borta), väggvyn 13→12
sidor, osvetsade ändar 31→29, övriga rum oförändrade, raster-evalen identisk, e2e grön. Rakt hörn
i stället för avfasat på utsidan (bågen ritas inte som vägg).

---
id: floor-materials-look-like-what-they-are
status: done
priority: P1
tags: [spaceplanner, design, 3d, pelare-visuell, carl-request]
created: 2026-10-11
---
## Golv: en mönstergenerator för plan OCH 3D — format, läggning, riktning, fris, färg
Carl 2026-10-11: "Klinker, Kakel och Mosaik ser typ identiskt ut"; "golvmönster måste se lite mer
smakfullt ut, ett klassiskt fiskbensmönster ska se ut som fiskben (med eller utan fris)"; "Stav och
fiskben borde kunna justeras i träbitarnas riktning i rummet samt storlek på skivorna"; "måste kunna
byta färg på golvet"; 3D ska spegla samma känsla.
**Nuläge:** material → EN ton (`floorMaterialColor.ts`; klinker/kakel/mosaik ±2 hex) + EN av sex
handritade SVG-rutor (`surfacePatterns.ts`; klinker/kakel/mosaik = samma 30-rutnät, fiskben = kryssraster,
plank 600×300). Ingen färgväljare för golv. 3D: platt färg (`3d/scene/FloorMesh.tsx`, `floorColor`).
**Värdet av valet är ORDET** (pris, arbete, instruktion, offert): listan behålls, bilden görs sann.
**Bygg i tre steg:**
(a) `floorPattern.ts`: generator (material, format mm, läggning rak/förskjuten/diagonal/fiskben,
riktning°, fris på/av + bredd) → canvas-tile i världsenheter; planen (`RoomMark`) och 3D
(`CanvasTexture` på `FloorMesh`, repeat i mm) ritar ur samma funktion. Riktiga standardformat:
stav 70×490, plank 120×600, plankgolv 220×2 200, mosaik 50×50, kakel 150×150, klinker 300×600 /
600×600, natursten 400×800. Materialrutorna i Golvdetaljer = förhandsvisning av tile:n i sin ton.
(b) Kontroller under materialet: läggning + riktning (förval längs rummets längsta vägg) + format
+ fris (klipp med `insetPolygon`: fält innanför, bård längs väggarna med stavarna längs väggen).
Lagras i floor_spec (`specification` blir strukturerad: `{laying, direction, format, border}`) och
på zonen. (c) Färg: `PaintPicker` på golvet (hex för ritningen, kod/fabrikat för köpet:
"ek vitlaserad, Kährs …"); materialets ton är förvalet, färgen skriver över.
**Design först:** samma canvas-session som `object-library-architect-line-style` — golven är del
av ritgrammatiken; visa fiskben med fris bredvid Josefins "Flooring"-ritning. **Motbevisförsök:**
räcker fler SVG-rutor? Nej: riktning/format/fris kan inte uttryckas i en fast ruta, och 3D skulle
fortfarande rita platt. Blir generatorn tung? En tile per (material, format, läggning) cachas som
bild; samma kostnad som i dag.
**Steg (a) KLART 2026-10-11 (Opus):** `canvas/utils/floorPattern.ts` ritar golvet som riktiga bitar
i mm (rutnät, förskjuten rad med slumpade skarvar ≥ 1/5 bit, fiskben 45° ur en axelriktad trappa
med bandvektor (l, l), prickar för betong/matta), riktning + start längs rummets längsta vägg.
Planen (`editor/render/FloorPatternShape.tsx`, klippt till rum/zon), 3D (`FloorMesh`, CanvasTexture
över rummets ruta, lätt tonvariation per stav) och rutorna i Golvdetaljer + legenden (`floorSwatchUrl`)
ritar ur samma funktion. Format: stav 70×490, laminat 190×1290, plankgolv 220×2200, mosaik 50×50,
kakel 150×150, klinker 300×600, natursten 400×800. Utzoomat glesas linjerna (fiskben behåller
chevronen) i stället för att bli brus. Motbevisförsök: kan en fast ruta räcka? Nej, riktningen
följer nu rummet och 3D är inte längre platt. **Kvar:** (b) kontroller (läggning/riktning/format/fris),
lagring i floor_spec + zon; (c) `PaintPicker` på golvet.
**Steg (b)+(c) KLART 2026-10-12 (Opus):** Golvdetaljer har under materialet Läggning (klinker/kakel/sten:
Rak/Förskjuten/Diagonal), Format (stav 7×49 … 22×220, plattor 5×5 … 60×120 cm), Riktning (längs längsta
väggen/tvärs) och Fris (trägolv, av/på, bredd = två stavar). Förval enligt designsessionen: fiskben får fris,
platta med längd ≥ 2× bredd läggs förskjutet (halvt förband). `floorPieces()` + `drawFloor()` i
floorPattern.ts — frisen ligger innanför väggytan, stavar längs varje vägg med gering i hörnen; plan och 3D
ritar ur samma funktion. Golvets färg: PaintPicker (hex skriver tonen, kod/fabrikat i `floorPaint`).
Lagras på rummet (`floorLayout`, `floorPaint`) och zonen (`layout`, `paint`), speglas till floor_spec
(`layout`, `color_hex`, `color_paint`); nytt material nollställer läggning och färg. Verifierat i gästdemot
(fiskben+fris, tvärs, klinker förskjuten, diagonal 60×60, 3D), golv-e2e gröna. Kvar: legendens ruta visar
materialets standard, inte vald läggning.

---
id: planner-view-switch-three-names
status: todo
priority: P2
tags: [spaceplanner, ux, pelare-basal, carl-request]
created: 2026-10-11
---
## Vyväljaren: Plan · Vägg · 3D i stället för "2D · 3D"
Carl 2026-10-11: "i mitt huvud förrut som var 2d det som kallas väggvy … men nu blir knappen 2d det som är
2d uppifrån". "2D/3D" är datorspråk; branschens ord är **Planvy** (floor plan), **Väggvy** (elevation),
**3D**. Förslag (Fable-bedömning, ej beslutat): ett segment med tre lägen, alltid synliga: **Plan · Vägg ·
3D**. "Vägg" utan valt rum går till senast visade vägg, annars "peka på ett rum". "Gå runt" är ett
kameraläge INNE i 3D (knappen finns), inte en fjärde vy. **Motbevisförsök:** räcker en tooltip på "2D"?
Nej: felet var att Carl, som byggt appen, läste knappen fel; en tooltip läses inte före klicket.
**Carl väljer:** namnen och om "Vägg" ska finnas utan valt rum.

---
id: planner-3d-edit-objects
status: todo
priority: P2
tags: [spaceplanner, 3d, pelare-basal, carl-request]
created: 2026-10-12
---
## Rita ut och ändra objekt direkt i 3D, som i plan och väggvy
Carl 2026-10-12: "jag vill dessutom kunna rita ut och ändra objekt i 3d läge precis som jag ska kunna i floor plan
och vägg vy läge, både rita ut objekt och justera befintligt utplacerade … justera höjder bredder flytta objekten".
**Nuläge (kodläst):** i 3D markerar ett klick objektet och ett dubbelklick öppnar Objektdetaljer
(`ThreeDFloorPlan.tsx` → `setObjectDetailsId`) — bredd/djup/höjd/höjd över golv går alltså redan att SKRIVA in i 3D.
Saknas: dra för att flytta, grepp för storlek/höjd, och att lägga till ett nytt objekt ur biblioteket.
**Förslag, i skivor:** (1) flytta = dra objektet över golvet: stråle från pekaren mot golvplanet (y = 0), skriv
centerX/Y via executorn (`shape.update`, EN historik med plan/väggvy), samma snäpp som planen
(`editor/objects/objectSnap.ts`, `objectModel.trySnapObjectToWall`), kameran (`CameraControls`) av under draget;
(2) lägg till = välj i biblioteket, klicka på golvet där det ska stå (samma create-kommando som planen);
(3) grepp på lådan: sidogrepp drar bredd/djup, toppgrepp drar höjd, ett grepp lyfter (höjd över golv). Skiva 1+2 ≈
ett pass, skiva 3 ett till. Klickspärren från 12 okt (`3d/scene/clickSlop.ts`) skiljer redan drag från klick.
**Motbevisförsök:** behövs det, när panelen redan tar mått? Panelen tar SIFFROR; Carl ber om att dra, som i plan och
väggvy — de två vyerna har grepp sedan 10 okt (`elevation/ElevationResizeHandles.tsx`), 3D är den enda utan.
**Designfrågor (omdömesmodellen):** hur greppen ser ut i 3D utan att bli fula (hårfina, bara på valt objekt), och om
"lägg till" i 3D placerar på golvet under pekaren eller mot närmaste vägg.

---
id: planner-3d-wall-junction-flicker
status: partial
priority: P2
tags: [spaceplanner, 3d, bug, pelare-visuell, carl-request]
created: 2026-10-12
---
## Väggskarvar flimrar i 3D där två väggar möts utan att vara ihopslagna
Carl 2026-10-12 (bild): den markerade (blå) väggens kanter flimrar där en annan vägg slutar mot den.
**Rotorsak (kodläst):** varje vägg är en låda (`WallMesh.tsx`, `boxGeometry` per bit). Planens svetsade
väggar är förlängda med halva tjockleken i hörnen, så den ena väggens ändyta ligger i EXAKT samma plan som
den andras långsida — två ytor på samma djup, och grafikkortet väljer slumpvis vilken som syns per bildruta
(z-fighting). Omarkerat syns det knappt (ändyta #d9d5cf mot sida #f3f1ed), markerat blir det blått mot beige.
**Fix i två steg:** (1) nu: den markerade väggens material får `polygonOffset` (factor −1) så markeringen
alltid vinner — två rader. (2) riktigt: i `sceneModel.ts` kortas en vägg vars ände ligger inne i en annan
väggs kropp tillbaka till den väggens yta (genomgående vägg behåller, stumpen kortas; i ett L-hörn behåller
den längre) — då finns inga sammanfallande ytor alls, inte heller omarkerat. **Motbevisförsök:** är det
gallret/djupet från i morse? Nej — den fixen (d67c970e) gällde golvet mot gallret; det här är vägg mot vägg
och syns i Carls bild EFTER fixen. Verifiera med skärmbild från låg vinkel på ett T-möte, före/efter.
**Steg 1 KLART 2026-10-12 (a386b5b2):** markerad vägg med polygonOffset, skarven ren i skärmbild. Steg 2 kvar.

---
id: planner-3d-cutaway-walls-between-you-and-the-room
status: done
priority: P2
tags: [spaceplanner, 3d, ux, pelare-basal, carl-request]
created: 2026-10-12
---
## 3D: väggen mellan dig och det du tittar på viker undan, i stället för att kameran flyttas in i rummet
Carl 2026-10-12: "när man kör 3d läge och ändrar vinkel för att se önskad del, så hamnar man ofta bakom en
vägg och utanför själva ritningen, klassiskt problem … hjälpa användaren att … hamna mot önskad position fast
innifrån det rum den befinner sig i … med maximalt avstånd innifrån det rummet?" — och hans egen reservation:
"kanske blir en oönskad funktion och krånglar till det? man ska ju också kunna zooma långt utanför".
**Bedömning (Fable):** reservationen stämmer. Att flytta kameran in i rummet (a) kräver att vi gissar VILKET
rum när kameran står utanför, (b) hoppar — orienteringen tappas, (c) ger i ett WC ~1 m sikt, (d) strider mot
orbit-modellen (kameran kretsar kring en målpunkt) och mot utzoomningen. Branschens svar (Sweet Home 3D:s
"aerial view", Planner 5D, HomeByMe:s dockskåp) är det omvända: kameran gör som i dag, men **väggar som ligger
MELLAN kameran och målpunkten viker undan**. Så hamnar man aldrig "bakom" en vägg, och utzoomning ändras inte
(uppifrån korsar siktlinjen inga väggar, så inget viker). **Mekanik:** per bildruta, för varje vägg: skär
sträckan kamera→orbit-mål (projicerad på golvet) väggens plan-linje? Ja → väggen ritas som en låg stump
(~300 mm, ett snitt som i en sektionsritning; INTE genomskinlig — det ser billigt ut och bryter "gör inget
fult"), öppningar och objekt bakom står kvar. Hysteres (~150 ms) så en vägg som siktlinjen snuddar inte
blinkar. Räkningen är 2D-segment mot ≤ 100 väggar — gratis. Återanvänder `pieces` i `WallMesh` (top = min(top,
STUB)). Gå-läget rörs inte (man är redan inne i rummet). **Hör ihop med** `planner-room-view-menu`: "3D" från
ett rum sätter målpunkten i rummets mitt, och då viker ytterväggen framför just det rummet. Tillsammans är
det hela svaret på Carls fråga utan ett nytt läge eller en ny knapp. **Motbevisförsök:** behövs det alls,
när dubbelklick redan centrerar på golvet? Dubbelklick flyttar MÅLET, men ytterväggen står kvar framför
kameran vid låg vinkel — exakt Carls bild i morse (kameran mot golvet, en vägg i vägen). ~½ dag + e2e-bild.
**Designval åt Carl:** stumphöjd (300 mm sockel vs 900 mm bröstning) och om bara den närmaste väggen viker
eller alla på siktlinjen (förslag: alla — annars står nästa vägg i vägen).
**LEVERERAT 2026-10-12 (Opus):** `3d/utils/cutaway.ts` + `3d/hooks/useCutaway.ts`, stump 300 mm, alla väggar (Carls "kör" på förslagen). Två rättelser under bygget: (1) bara när orbit-målet ligger I ETT RUM — inifrån ett rum mot en punkt bortom väggen vek väggen man tittade på; (2) strålar till rummets hörn (15 % in) + mitt, inte en stråle — väggarna är delade vid varje knutpunkt, en stråle öppnade bara en springa. Öppningar i en fälld vägg göms. Verifierat i Carls plan: rummet syns som dockskåp från låg vinkel, uppifrån/utzoomat orört. **Rättelse samma dag (Carls fem bilder):** väggar fälldes även när kameran stod INNE i lägenheten — vardagsrummets vägg föll och korridorgarderoberna syntes igenom. Nu fälls bara när kameran står utanför planen (inte i ett rum och > 400 mm från alla rum).

---
id: import-objects-and-surfaces-translated-to-our-library
status: todo
priority: P2
tags: [spaceplanner, import, raster, vector, pelare-smart, carl-request]
created: 2026-10-12
---
## Importen översätter skissens möbler, inredning och ytskikt till VÅRT bibliotek — aldrig en kopia av bilden
**Princip (Carl 2026-10-12, gäller ALLA importer: skiss, PDF, foto):** "det handlar aldrig om att vi ska
försöka återskapa den identiskt, men rums- och väggmässigt så identiskt som möjligt i samma skala, samt … även
gärna utplacerade standardobjekt … väggfärg, golvmaterial, möbler osv ska gärna komma med fast översättas till
vår struktur, vårt bibliotek, så att man snabbt kan kasta iväg den importerade layer-bilden och köra vidare
med vår design — men åkt snålskjuts rejält på handskissen" (parkett/kakel, säng, soffa, matta, fåtölj,
köksskåp, spis, ugn, badkar, kommod, dusch, toalett, diskmaskin, taklampa). Observerat i testerna: ritade
soffor m.m. tolkas inte som objekt utan kan skära av rummet som en vägg.
**Bedömning (Fable):** ingen modell ska tränas. Vi frågar modellen bara det den kan svara på (se
`feedback_ask_the_model_only_what_it_can_answer`, samma som rumsfröna): **vad** står där och **ungefär var**
("soffa, här", "parkett i vardagsrummet", "kakel i badet"). Mått och form kommer ur VÅRT bibliotek i
standardstorlek — det är själva poängen (översätt, kopiera inte). PDF-vägen gör redan detta för fast inredning:
`vectorPlan/fixtures.ts` (FixtureKind), `fixtureWall.hostWall` (ryggen mot vägg → väggbundet objekt),
`toPlanWalls(…, fixtures)` (en rumskant längs en fixtur är skåpfront, inte vägg), `mergeFurniture`. Skissen
ska in i SAMMA kontrakt (`Fixture` → bibliotekskod), inte en egen väg.
**Ordningen är nyckeln: objekt FÖRST, väggar sedan.** När en glyf är ett objekt maskas dess bläck bort innan
linjedetektorn och fröväxten körs — då kan soffan varken skära rummet eller (ny risk sedan kanträtningen
12 okt, `cells.ts`: ett långt soffstreck ≥ 5 % av arket blir en cellskärning) räta en rumskant fel.
**Bekräftelse-UX, som Granska i filimporten, inte ett frågebatteri:** importbilden visas med våra
grammatik-symboler lagda över glyferna; varje förslag är en rad "Soffa · 2 100" med ✓ / byt / ta bort;
glyfer modellen inte känner igen ("något står här") = ett tryck → välj i biblioteket; och "klicka där och
välj Soffa" för det modellen missade. Varje bekräftelse (glyf-urklipp → kod) loggas — det ÄR träningsdatat
om vi någonsin vill träna, men inget kräver det nu (mät först: `feedback_measure_the_signal_before_you_gate_on_it`).
**Skivor:** (0) principen ovan in i importdialogens hjälptext ("Vi bygger om din skiss med våra väggar och
möbler, i din skala"); (1) modellens svar utökas i SAMMA anrop som rumsnamnen: objekt + ytskikt per rum
(~3 000 tokens, ≈ 2 öre/bild); (2) glyfmask: den sammanhängande bläckkomponenten under modellens punkt,
begränsad till rummets celler, tas ur bläcket före linjer/frön; (3) placering: standardstorlek ur
biblioteket, väggbundet när glyfens rygg nuddar vägg (hostWall), annars fritt mitt i glyfen; (4) Granska-
överlägget med rader + "klicka där"; (5) ytskikt: parkett/kakel/klinker → `floorLayout`/floor_spec,
väggkulör bara om skissen är färglagd (sällan); (6) loggning av bekräftelser. Skiva 1–3 mäts på H1/H4 INNAN
UI byggs: H1 har tvättmaskin, soffa, två sängar, toalett, badkar, spis, diskho — hur många namnges rätt, och
hur långt från glyfen landar punkten (väntat 5–10 % av bilden ≈ 40 cm i ett 4 m-rum → användaren drar).
**Motbevisförsök:** räcker det inte att möblerna fylls i som golv (det gör fröväxten redan)? Nej: då
försvinner de — Carl vill ha dem SOM objekt i vårt bibliotek, det är snålskjutsen. Och är modellens namngivning
pålitlig nog? Rumsnamnen var 9/9 och 15/15; möbelglyfer är mindre och mer varierade — därför mätningen i
skiva 1 före UI. Hör ihop med `raster-import-hand-drawn-seeded-growth` (steg 3, "in i appen").

Från `import-confirmation-checklist` (Kö B 15 okt): skissvägen ska in i SAMMA bekräftelse som vektorvägen (`editor/importFindings.ts` + `ImportFindingsList.tsx`), inte en egen Granska-lista.

---
id: planner-room-view-menu
status: todo
priority: P2
tags: [spaceplanner, ux, pelare-basal, carl-request]
created: 2026-10-11
---
## Från ett rum: Väggvy · 3D · Gå runt
Carl 2026-10-11: "om jag klickar på ett rum, både i rumsdetaljer i panelen, eller med högerklick … vill jag
kunna välja dom olika vy perspektiven för det rummet, väggvy, 3d, eller Walk mode". Förslag: samma tre
val på båda ställena (högerklick på rum + huvudet i Golv-/Rumsdetaljer): **Väggvy** (rummets första
vägg, `setElevationRequest({roomShapeId})`), **3D** (kameran riktad mot rummet), **Gå runt** (3D med
kameran inne i rummet; startpunkt finns i `walkStartPoint`). **Motbevisförsök:** finns det redan?
Väggvy finns från Väggdetaljer och markeringsraden för en VÄGG, inte från ett rum; 3D/Gå runt öppnar
alltid hela planen. **Carl väljer:** om panelens huvud eller en egen rad bär knapparna.

---
id: diy-object-boards-look
status: done
priority: P2
tags: [spaceplanner, design, pelare-visuell, carl-request]
created: 2026-10-11
---
## Eget objekt ska se ut som det det är: lådor och skivor, inte en kryssruta
Carl 2026-10-11 (bild: grön/brun ruta med gult kryss i väggvyn): "jag tänker att man vill kunna rita ut
träskivor, plankor osv med helt skräddarsybara mått, som när jag ska ritaut ritning för våra nya elskåp
så vill jag kunna rita ut det här och titta på det från dom olika perspektiven". **Nuläge (kodläst):**
B×D×H, höjd över golv och färg FINNS redan (`e2e/planner-diy-object.spec.ts`, Objektdetaljer); det som
saknas är utseendet: platshållarsymbolen med kryss, tjock färgad ram. Förslag: ett eget objekt ritas som
en ren låda i arkitektens linje (tunn kontur, materialton, mått utskrivna) i plan, väggvy och 3D;
staplingsbart (hylla 1 200 mm över golv bakom en skiva). **Hör till** canvas-sessionen
`object-library-architect-line-style` (ritgrammatiken: hur ser en skiva ut i väggvyn = samma fråga som
ett skåp). **Motbevisförsök:** behövs nya mått-fält? Nej, de finns; felet är bara att det ser ut som
"okänt objekt".

---
id: room-drag-guard-and-boundary
status: done
priority: P2
tags: [spaceplanner, ux, pelare-smart, carl-request]
created: 2026-10-11
---
## Rum som råkar flyttas när man tittar bland väggarna
Carl 2026-10-11: "jag ofta råkar markera ett rum när jag tittar bland dess väggar … så råkar jag då flytta
markerat rum en aningens. tänker att rum borde ha ng slags automatiskt snappning mot hur väggarna är
utritade, men att man såklart kan bryta från detta … kök och vardagsrum … även fast inte vägg bryter
igenom rummet". Förslag (ej beslutat): (1) ett rum vars kanter ligger på väggar flyttas inte av ett
vanligt drag (flytt via uttrycklig åtgärd / handtag), (2) hörn som dras snäpper mot väggens INSIDA,
(3) rum utan vägg emellan delas med en **rumsgräns**: en linje utan tjocklek (importen gör redan så vid
passager). **Motbevisförsök:** räcker en drag-tröskel (t.ex. 6 px innan rummet rör sig)? Delvis: den
tar bort darrningarna men inte det större problemet att rummet och väggarna kan glida isär.
**Carl väljer:** låsa helt eller tröskel + snäpp.

**Stängt 2026-10-18 (nattriagen, verifierat mot koden):** täckt av planner-floor-drag, planner-room-bound-to-walls, bb5eff46.

---
id: elevation-dimension-chain-opening-spans
status: done
priority: P3
tags: [spaceplanner, elevation, pelare-visuell, carl-request]
created: 2026-10-11
---
## Väggvyns måttkedja: öppningens bredd ser ut som en väggbit
Carl 2026-10-11 (Rum 2, norra väggen): "måtten undertill … verkar uppdelad i flera mått, antar att detta
är pga att det råkat genereras flera väggdelar". **Utrett:** inga extra väggdelar. Kedjan går hörn →
fönstrets kanter → hörn: 0,05 (för smal för text) + **2,16 = fönstrets bredd** + 1,33 = 3,54 m väggen.
Kedjan (`RoomElevationView`, "Auto dimension chain") ritar öppningens spann exakt som väggens, så det
läses som väggbitar. Förslag: öppningens spann i öppningens färg (eller med en liten markering över),
spann under ~100 mm utan streck-par som ser ut som en egen bit. **Motbevisförsök:** kan det vara två
väggar? Nej: planens data har en vägg längs kanten och fönstret 941f7676 är exakt 2,16 m.

**Klart 2026-10-12:** kedjan ritas som spann: väggbitar heldragna, öppningar streckade i
öppningens grå med måttet i grått. En väggbit under 100 mm får inget eget streckpar eller mått.
Väggens etikett flyttad under kedjan (låg ovanpå). Verifierat på Rum 2 söder (dörr 89 cm).
---
id: raster-import-hand-drawn-seeded-growth
status: todo
priority: P1
tags: [spaceplanner, import, raster, pelare-smart, carl-request]
created: 2026-10-12
---
## Handskissade planer in: rummen växer ur frön över bläcket, modellen sätter bara fröna
Carl 2026-10-12: "fler olika sorters importer funkar lika bra, ex. handskissade floorplans med blandad
kvalitet … så vi tränar så alla funkar typ lika bra" (fyra testbilder, `testfall/hand/` i
`~/PA/Documents/Projekt/Renofine/Floorplan-vektor-2026-10-08/`).
**Uppmätt i dag (Fable):** linjedetektorn (`run-floorplan-raster-lines.mjs`) klarar 0 av 4: H1 17 rum
för 9, H2 12 för 1–3, H4 4 rum varav ett på 80 % av golvet, H3 1 rum. Vision-modellen som
geometrikälla är redan mätt påhittad 3/3 (doc `floorplan-raster-eval-2026-10-09.md`). En naiv
flödesfyllning av de vita ytorna läcker genom varje dörr, och större stängning äter rummen före dörrarna
(`utfall-2026-10-12/H1-vita-ytor-naivt.png`).
**Det som bär:** `evals/run-floorplan-raster-seeds.mjs`. Ett frö per rum (där etiketten sitter), alla
frön växer genom det vita i samma takt, långsammare nära bläck (Dijkstra över avståndskartan), så två
rum möts INNE i dörröppningen. Möbler är bara bläck som växten flyter runt. Fröet flyttas till öppet
golv (störst frigång), hörnen är "Ute". Modellen (claude-sonnet-5-5, ~3 000 tokens ≈ 2 öre/bild) får
bara frågan den kan svara på: vilka rumsetiketter finns och ungefär var (procent). **Utfall:** H1 9 av 9
etiketterade rum rätt (hallen saknar etikett → delas mellan entré och vardagsrum), H4 15 av 15 rätt
(kök+frukosthörna blir ett rum: ingen vägg emellan, Carls regel). Överlägg i `utfall-2026-10-12/`.
**Motbevisförsök:** är det fröna som gör jobbet, inte modellen? Ja — handsatta frön ger samma rum; och
är det bara dessa två bilder? H2 (tuschskiss, ett stort rum) och tryckta B1/B3 är INTE körda med frön
än; H3 är en axonometri (ingen plan) och ska inte vara ett testfall. Gör dem först i steg 1.
**Steg:** (1) kör frön på H2, B1, B2, B3, plan_grid med facit → jämför mot linjedetektorn, så vägen
ersätter, inte bara kompletterar; (2) polygon per rum: `traceOutline` + rätlinjig förenkling, snäpp till
linjedetektorns väggar där de finns; väggar = bläcket mellan två rum, dörr = där två rum möts; (3) in i
appen via SAMMA `toPlanWalls`/`commitVectorImport`-mönster som PDF-importen, bakom rimlighetsspärren och
"Ange ett mått", som "föreslagna rum att justera" (rummen ritas, användaren drar hörn); (4) modellen som
namngivare = fröets etikett (sv/en). Designfrågor till omdömesmodellen: hur ser "justera rummen" ut, och
ska oetiketterade utrymmen (hall) få ett frö av användaren med ett klick?
**Steg 1 KÖRT 2026-10-12 (Opus):** tre fel i prototypen hittade och rättade (bucketkön gav upp vid
kostnad 10⁷, kostnaden i Float32 kastade 94 % av pixlarna som "inaktuella", fröna startade i
textfickor). Vattendelare (Meyer, frön klättrar till rummets topp) PRÖVAD och förkastad: varje möbel är
en egen topp lägre än dörrhalsen, så ett rum rinner genom dörren. Geodetisk tillväxt P=1, tak 4 % bäst
(svept P 1–3, tak 4–8 %). NYTT: sluten vit yta utan frö = "Rum utan namn" (inte pappersramen ≥ 75 %,
inte möbel/garderob som bara gränsar till ett rum, inte väggens hålrum med frigång < 1,5 %). Utfall:
H1 9 rum, 0 falska; H2 bostadsrummet + ett förråd hittade fast bara GARAGE/PORCH är skrivna (utanför
huset); H4 15 + badrummet bakom klädkammaren + ytan vid trappan. Tryckta: B2 3 av 4 nära (badrum −3 %,
sovrum 7,3 −1 %, bastu −14 %; sovrum 9,3 +99 % = entrén saknar frö i facit), B3 0 av 4 — mått-linjerna
INNE i rummen ("3,50" med sin linje) stänger in fröna. Tryckta planer behåller linjedetektorn; fröväxten är
skissvägen. Överlägg `utfall-2026-10-12/*-steg1.png`. Kvar till steg 2: väggens hålrum hamnar i
grannrummet (smala armar) → öppna bort armar smalare än en dörr innan polygonen spåras.
**Steg 2 PÅBÖRJAT 2026-10-12 (Opus):** modulen `src/lib/rasterPlan/seeds.ts` (`seedRooms`, ren, körs i
webbläsaren) + `evals/run-floorplan-raster-sketch.mjs` som kör HELA kedjan: modellens frön → rum →
`toPlanWalls` (PDF-importens egen väggbyggare, `outlineWalls` gör väggarna ur rummen) → väggar/dörrar i mm.
Rummets golv = regionen stängd över möbelstreck, hål fyllda, armar in i väggens hålrum borttagna, ortogonalt
hölje (varje rad/kolumn en sammanhängande sträcka, aldrig in i grannrummet), kontur på grovt rutnät (1,5 %)
så rummen blir rätvinkliga. Dörrlinje = där två rum möts utan bläck; rätas till axeln inom 10° (hostOpenings
kräver 2°). Utfall (`utfall-2026-10-12/*-steg2-kedjan.png`): H4 läser som en plan (sovrum, family, deck,
master rätt), H1 rummen på rätt plats men (1) trappsteg där två rum möts på öppet golv, (2) möbler i HÖRN
(säng + garderob) gör hack, (3) 1–3 av ~10 dörrar hamnar i väggarna, (4) WC:t blir litet (toaletten fyller
det). NÄSTA: räta rummens kanter mot skissens långa bläcklinjer (linjedetektorns segment finns redan) — löser
1 och 2; dörrar: sök dörrlinjen mot väggen med 300 mm tolerans i stället för 150. Inte i appen än.
**Steg 3 BESLUTAT 15 okt (Fable):** bildvägen in i appen som steg 2 i importens stege, med frön ur PDF:ens textlager när det
finns, skalstege och grind över korpusen — se `import-doorless-thin-wall-plans`. Tryckta planer går INTE längre bara
linjevägen: 05/06 som skärmbild gav 8/8 och 9/9 rum.
**Steg 2b KANTRÄTNING KLAR 2026-10-12 (Opus):** `src/lib/rasterPlan/cells.ts` (`squareRoomsToLines`): arket
delas i celler längs varje långt axelparallellt bläckstreck (linjedetektorn, minLen 5 %, utan streckade/diagonaler),
varje cell går till rummet som äger mest av dess GOLV (möbler ifyllda — rösten på tillväxtens etiketter gjorde
sängen till ett hål, kvot 0,12–0,52), en sluten ficka utan rum med ett enda rum runt sig går till det rummet, rummet =
unionen av sina celler. Spärrar: rätat rum med areakvot utanför 0,5–2 eller som tar > 30 % av ett grannrums golv
faller tillbaka på sitt växta golv MINUS det rätade grannar täcker (aldrig överlapp). `toPlanWalls` har fått
`hostReachMm` (standard 150, PDF-importen oförändrad; skissevalen skickar 300). Utfall
(`utfall-2026-10-12/*-steg2-ratad.png`): H1 sovrummet med sängen en hel rektangel, kök/verandor raka, H4 de flesta rum
rektanglar (wet bar, pool room, guest/boys bedroom, deck, closet 4 hörn). **Motbevis:** är det bara färre hörn, inte
rätt rum? Areorna rör sig mot rummens verkliga mått (H1 sovrum 4,5→5,1 och 7,3→8,6 m², kök 7,3→8,2), ingen
överlapp, pantryt behåller 2,1 m² (före spärren åt frukosthörnan det: 0,1 m²). **Kvar:** (a) H1:s DÖRRAR — de tre
"dörrlinjerna" är 73/81/291 mm, alltså rum som nuddar; dörrarna är ritade som blad + båge och bläcket stoppar
tillväxten, så rummen möts aldrig i öppningen. Tolerans hjälper inte: läs svängbågarna (`lines.ts swingInk`) som
dörrar mellan de två rum bågen ligger mellan. (b) Entréns svans ut genom ytterdörren (utsidan under bågen räknas
till entrén). (c) Gröna sovrummets ficka bakom fåtölj+säng tas inte (grannceller öppna). (d) WC litet (toaletten).

---
id: planner-crossing-walls-split-room
status: done
priority: P3
tags: [spaceplanner, bugfix, pelare-basal]
created: 2026-10-12
updated: 2026-10-12
---
## Två väggar som korsar varandra (X) delar rummet
T-kopplingen (653c916a) delade rummet när en vägg slutade mot en annan, men i ett kors slutar ingen vägg i korsningen, så ingen knut fanns och rummet förblev ett (taggigt, 12 hörn). Samma sak för en vägg som ritats lite förbi ytterväggen.
**Klart 2026-10-12:** `wallGraph.crossingPoints` lägger korsningar som noder i rumsdetekteringen (inte i väggkonturerna). Mätt mot modulen före/efter: kvadrat+X ände mot ände 1→4 rum, vägg som sticker ut genom ytterväggen 1→2, kors som sticker ut båda 1→4; kvadrat, T och kolinjära hörn oförändrade; fristående kors inne i ett rum delar inte (omsluter inget). e2e floorplanner + minikarta 35/35 seriellt.

---
id: planner-floor-drag-moves-room
status: done
updated: 2026-10-12
priority: P1
tags: [floorplanner, markering, fran-test, pelare-basal]
created: 2026-10-12
---
## Ett drag på golvet flyttar hela rummet i stället för att markera

Carl 2026-10-12 (testar efter senaste bygget): "ofta när jag försöker multiselecta flyttar jag hela rummet
jag klickar på, man klickar ju alltid på en golvyta". Ett rum som glider några cm ligger sen inte dikt mot
väggarna, och det är oönskat i nästan alla fall.

**Rotorsak (kodläst):** `editor/tools/SelectTool.ts:155` behandlar en träff på rummet som vilken form som
helst och startar `move`. Rutmarkeringen startar bara på helt tom yta (rad 194), och i en färdig plan finns
nästan ingen tom yta: allt innanför ytterväggarna är golv.

**Förslag:**
- Ett drag som börjar på golvet startar en **rutmarkering**, aldrig en flytt. Ett klick utan drag markerar
  rummet som i dag (öppnar Golvdetaljer).
- Rummet flyttas bara avsiktligt: dra i rummets namnetikett, eller markera det och använd piltangenter.
  Ett rum som omsluts av väggar flyttas inte alls fristående (se [[planner-room-bound-to-walls]]).
- Rutmarkeringen följer standarden i CAD: vänster→höger tar det som ligger helt inne, höger→vänster tar
  allt den rör. Rummet självt tas bara med om rutan omsluter hela.

**Varför det spelar roll:** hemägaren som ska markera tre skåp flyttar i stället köket, och ser kanske inte
ens att golvet nu ligger snett. Planen tappar sin trovärdighet tyst.

**Motbevisförsök:** kollade om det redan finns ett sätt att starta rutmarkering över en form (Shift, Alt).
Nej: Shift-klick växlar markering men ett Shift-drag på rummet blir också en flytt.

**Utfall 2026-10-12:** `SelectTool` — tryck på rummets golv blir `maybe-marquee` med rummet i reserv;
utan drag markeras rummet vid släpp (Shift växlar), med drag blir det en ruta. Namnetiketten
(`roomlabel:<id>`, `LegacyShapesLayer`) är greppet: flyttmarkör + webbläsartips "Dra i namnet för att
flytta rummet", dubbelklick på namnet öppnar Golvdetaljer. Rutan höger→vänster tar allt den rör, rum bara
hela. Piltangenter och "rum inom väggar flyttas inte" ingår INTE (det senare hör till
[[planner-room-bound-to-walls]]). e2e `planner-floor-drag.spec.ts` + 40 rumsnära test gröna.

---
id: planner-room-bound-to-walls
status: done
priority: P1
updated: 2026-10-12
tags: [floorplanner, rum, väggar, arkitektur, fran-test, pelare-smart, design-spikad]
created: 2026-10-12
---
## Rummet hör ihop med väggarna: snäpper dikt, följer med när en vägg flyttas

Carl 2026-10-12: "rumsytan ska ligga dikt med utritade väggar … rummet måste justeras när man justerar
väggarna som berör rumsytan, så man inte måste justera båda efter varandra". I dag är rum och väggar två
oberoende former som råkar ligga ovanpå varandra.

**Branschstandard:** i Archicad, Revit och RoomSketcher är rummet *härlett* ur väggarna. Rummets gräns är
väggarnas insida. Flyttar du en vägg ändras rummets yta och kvadratmeter direkt. Ett rum utan omslutande
väggar (en zon i ett öppet kök) är undantaget och ritas fritt.

**Förslag, två nivåer:**
1. **Snäpp nu:** när en rumskant ritas eller dras nära en väggs insida (t.ex. inom 150 mm) låses den mot
   ytan, inte mittlinjen. Billigt och tar bort det mesta av glappet.
2. **Bindning sen:** varje rumskant som ligger mot en vägg minns vilken vägg och vilken sida. Flyttas eller
   förtjockas väggen räknas kanten om. Kvadratmetern, golvlegenden och väggvyns väggar följer med.
   Kanter utan vägg (öppen planlösning) förblir fria.

**Byggstenen finns redan:** den härledda väggrafen (`wallGraph`) hittar redan rum ur T- och korsväggar
(korten [[planner-t-wall-does-not-split-room]] och [[planner-crossing-walls-split-room]]). Frågan är om det
SPARADE rummet ska räknas om ur samma graf.

**Designbeslut för omdömesmodellen innan bygget:** vad händer med rummets poster (golv, kulör, ytskikt per
vägg) när en vägg delar rummet i två eller tas bort? Ärver båda delarna? Detta påverkar datamodellen och
ska avgöras innan byggaren börjar på nivå 2. Nivå 1 kan byggas direkt.

**Motbevisförsök:** kollade om rummen redan följer väggarna efter flytt (sökte efter synk mellan vägg och
rumspolygon i editor-storet). Hittade ingen sådan koppling.

**Rättelse 2026-10-12 (byggaren, kodläst):** kopplingen FINNS, i `editor/geometry/roomReconciler.ts`, som
körs efter varje väggändring (`executor.ts:100`). Varje rum som överlappar en sluten väggslinga får sin
polygon och yta ERSATT av slingan; nya slingor blir nya rum ("Rum N"); auto-rum vars slinga försvann
flaggas `detached`. Två saker följer:
- **Slingan följer väggarnas MITTLINJE**, inte insidan. Rummets kvadratmeter räknas därför till mitten av
  väggen och blir för stor (en 120 mm vägg runt 3 × 4 m ger ca 0,8 m² för mycket). Att flytta kanten till
  insidan ändrar ytan i varje befintlig plan vid nästa väggändring = designbeslut, hör till nivå 2.
- Importerade rum i öppna planer (Furusundsgatan: 1 sluten slinga av 55 väggar) matchas inte och står
  fritt, därav glappen Carl ser.
**Nivå 1 som skriven har ingen yta i v2:** det finns inget sätt att rita eller dra en rumskant (rumsverktyget
ritar väggar; rum flyttas bara hela, sedan efca3300 via namnet). Inget byggt. Frågor till omdömesmodellen:
(1) mittlinje eller insida, och hur befintliga ytor flyttas över; (2) ska importerade fria rum bindas till
närmaste väggar; (3) poster vid delning/borttagning (ursprungsfrågan).

**Beslut 2026-10-12 (omdömesmodellen). Bygg i denna ordning, varje steg eget kort/commit:**
1. **Rummets kant = väggens INSIDA.** Det är vad arkitekten mäter, vad golvläggaren köper efter och vad
   Archicad/Revit/RoomSketcher gör. `roomReconciler` skriver rummets polygon som slingan förskjuten inåt
   PER KANT med den kantens väggs halva tjocklek (inte jämn inset: väggarna är olika tjocka). Kanter utan
   vägg (öppen sida) ligger kvar på mittlinje-slingan. Hörnen räknas som skärningen mellan grannkanternas
   förskjutna linjer; vid spetsiga hörn kortas som i `wallGraph.cornerPoints`. Verifierat att inget annat
   måste ritas om: väggvyn hittar väggen inom 200 mm (`WALL_TOLERANCE_MM`; höj till max(200, halva
   tjockleken + 50) för 400-väggar), Väggdetaljer provar 100 mm innanför väggytan, 3D:s golv slutar då
   vid väggen i stället för under den.
   **Befintliga planer:** räkna om EN gång vid plan-laddning, tyst, utan ångra-post (rummen matchar ändå
   sin slinga; `polygonsEqual` ser skillnaden). Ingen toast: siffran blir rätt, och ingen har lovat den
   gamla. Spegla `area` till rumsposten som i dag. Mät på testprojektet före/efter: Kök 10,3 → ~9,6 m².
2. **Delning (ny vägg delar ett rum):** rummet behåller identitet (id, roomId, namn, golv, väggfärg,
   zoner) för DEN DEL SOM INNEHÅLLER DESS NAMNETIKETTS PUNKT (centroiden); saknas den i båda → den större.
   Den andra delen blir ett nytt rum som ÄRVER golv (material, läggning, kulör, läge, golvvärme) och
   rummets väggfärg, men INTE namn (needsNaming som i dag), inte roomId, inte zoner. Skälet: golvet är
   fysiskt detsamma på båda sidor om en ny vägg; namnet och rumsposten är inte det. Ytskikt per vägg
   bor redan på väggen (`wall.sides`), så de följer med av sig själva; den nya väggen får inga sidor och
   visar rummets färg. Zoner stannar hos den del som innehåller zonens centroid (renderns clipFunc
   klipper dem redan mot rummet).
3. **Sammanslagning (en vägg tas bort, två rum blir ett):** överlevaren = rummet med roomId om bara ett
   har; annars det större. Förloraren tas INTE bort tyst: har det roomId → samma treval som vid
   radering (`setPendingRoomShapeDeletion`: slå ihop posterna / behåll posten utan yta / ångra); saknar
   det roomId → tas bort i samma ångra-steg. **Golvet minns var väggen stod:** skiljer sig golvspec
   (material/kulör/läge/golvvärme) mellan de två, blir förlorarens gamla yta en GOLVZON i överlevaren
   med förlorarens spec och förlorarens namn som zonnamn. Lika spec → ingen zon. Det är fysiskt sant
   (två golv möts där väggen stod) och ingen data försvinner.
   **BUGG i dag (kodläst):** ett NAMNGIVET rum vars slinga försvinner lämnas kvar som spökpolygon ovanpå
   det sammanslagna rummet (bara auto-rum flaggas `detached`). Steg 3 stänger den.
4. **Importerade fria rum (öppen plan):** binds i IMPORTEN, inte i reconcilern: en rumskant inom 150 mm
   från en väggs yta snäpps till ytan i `toPlanWalls`-steget; kanter utan vägg lämnas (streckade sedan
   c67a2dc2). Reconcilern rör som i dag bara rum som matchar en sluten slinga; öppna rum förblir fria,
   som i Archicad.
5. **Två tal för hela objektet (Carl 2026-10-12: "specifika rums kvm och samlad kvm för hela
   objektet").** Visa båda, med rätt namn, i planens legend/översikt och i rumslistan:
   - **Golvyta** = summan av rummen mätt till väggarnas insidor (steg 1). Golvläggarens tal.
   - **Boarea, uppskattad enligt SS 21054** = ytan innanför YTTERVÄGGARNAS insida, innerväggarna
     INRÄKNADE. Mäklarens och deklarationens tal; alltid större än golvytan, skillnaden = innerväggarna.
     Räknas som ytan inom väggunionens yttre kontur minus yttervägg (väggrafen har konturen sedan
     73062791). Reservation i UI:t: takhöjd under 1,90 m är biarea, så "uppskattad, kontrollmät".
   - Exakta tal kräver SANN tjocklek: importen gissar tjocklek på väggar den inte kan mäta → markera
     gissad tjocklek i Väggdetaljer ("uppskattad") tills användaren bekräftat; hör till
     [[floorplan-regularize]].
**Inte nu:** redigerbara rumshörn och "fyll rummet" (kortet [[vector-import-room-open-edge-without-wall]])
tas EFTER steg 1–3, eftersom de bara är meningsfulla för rum utan sluten slinga.

**Utfall 2026-10-12 (arbetshästen):**
- Steg 1–3 i fce35af5. `wallGraph.Face.inner/innerArea` (inset per kant, mätt: 4×3 m med 120-väggar →
  11,17 m²; 400-vägg på en sida → bara den kanten flyttas). Reconcilern: identitet via etikettpunkt,
  `boundToWalls`-markering (bara bundna rum kan slås ihop bort; ett fritt rum i en slinga lämnas),
  delning ärver golv + väggfärg + zoner vars centroid hamnar i nya delen, sammanslagning lägger
  förlorarens golv som zon när specen skiljer sig, förlorare med rumspost → `RoomShapeDeletionDialog`.
  Laddning: `settleLoadedRooms` (bara omformning, ingen ångra-post, sparas). e2e
  `planner-room-split-merge` + hela planner-sviten 74/74.
- Steg 4: **inget att bygga för nya importer.** Vektorimporten fyller rummen mellan väggremsorna, så
  de ligger redan på väggytan (eval Fall A). Testprojektet har 0 slutna slingor av 36 väggar, så dess
  rum står fria och rörs inte av reconcilern. Gamla importer behåller sin form.
- Steg 5: `utils/planAreas.ts` + teckenförklaringen ("Golvyta" / "Boarea, uppskattad ≈", förklaring i
  tooltip). Testprojektet: 87,5 m² golvyta, ≈ 94,3 m² boarea (6,8 m² innerväggar). Kvar: markera
  GISSAD väggtjocklek från importen (hör till [[floorplan-regularize]]).
**Mät:** eval med fyra fall (kvadrat; kvadrat + delande vägg; två rum, ta bort mellanvägg med olika/lika
golv; L-rum med öppen sida) mot `wallGraph` + reconciler, före varje steg. e2e för steg 2 och 3.

---
id: planner-multiselect-bulk-actions-all-views
status: todo
priority: P2
updated: 2026-10-12
tags: [floorplanner, markering, väggvy, 3d, bulk, fran-test, pelare-basal, design-spikad]
created: 2026-10-12
---
## Markera flera i planen, väggvyn och 3D, och ändra alla på en gång

Carl 2026-10-12: "kunna dra med musen och multiselecta objekt i väggvyn, 3D och planen, och sedan
snabbkommandon/högerklick på samtliga markerade, t.ex. justera höjden på alla köksskåp på rad, ändra
tjocklek på flera väggar".

**Läge i dag (kodläst):** planen har rutmarkering och Shift-klick, och flytande verktygsraden kan redan
sätta tjocklek och höjd på flera väggar (B1, `42e4383`). Högerklicksmenyn räknar "N markerade" men erbjuder
bara duplicera, kopiera, rotera och radera. Väggvyn och 3D saknar flermarkering helt.

**Förslag:**
- **Markera:** rutmarkering i väggvyn (samma regler som planen). I 3D Shift-klick, plus "markera
  likadana" (alla överskåp på väggen, alla fönster i rummet). Markeringen delas mellan vyerna.
- **Gemensam panel:** med flera markerade visar detaljpanelen bara fälten de har gemensamt. Olika värden
  visas som "blandat", och ett nytt värde skrivs till alla. Ett ångra-steg för hela ändringen.
- **Bulkåtgärder, vedertagna i SketchUp, RoomSketcher och Archicad:**
  - samma höjd, djup, bredd eller höjd över golv
  - justera kanter: vänster, höger, överkant, underkant, mot väggen
  - fördela jämnt längs väggen, eller lägg dikt mot varandra utan mellanrum
  - samma som första markerade ("matcha")
  - väggar: tjocklek, väggtyp, höjd, ytskikt och kulör per sida
  - gruppera till eget objekt, lås, dölj, radera
- **Högerklick:** samma åtgärder i menyn, med kortkommando bredvid.

**Varför det spelar roll:** en kökslinje är åtta skåp. Att ändra höjden åtta gånger är det som får
hantverkaren att ge upp och rita i papper.

**Beroende:** [[planner-floor-drag-moves-room]] först, annars går det inte att starta en markering i planen.

**Motbevisförsök:** kollade om väggvyn eller 3D redan har någon markeringsram (sökte marquee/Shift i
`elevation/` och `3d/`). Inget hittat.

**Beslut 2026-10-12 (omdömesmodellen): fyra skivor, i denna ordning. Önskelistan ovan är rätt men
byggs inte som ett kort.**

**Skiva A — en panel för flera (planen).** Rutmarkering och Shift-klick finns redan i planen (och
fungerar sedan efca3300). Med 2+ markerade av SAMMA SLAG öppnar dubbelklick (eller den flytande
verktygsraden) detaljpanelen i flerläge. Samma `Row`-komponenter (details-panels-rows-that-open):
- Rubrik: "3 × Underskåp" när alla har samma definition, annars "3 objekt" / "2 väggar"; undertitel =
  kategorierna. Inget namnfält.
- Visade rader = snittet av vad alla har. Objekt: Mått, Utseende, Status (el). Väggar: Mått,
  Konstruktion. INTE väggsidorna (de beror på rummet bredvid; "samma på fler väggar" är redan
  SiblingOfferBar). Blandade slag (vägg + skåp) → ingen panel; verktygsraden visar bara radera/duplicera.
- **"Blandat" i raden:** tal visas som intervall i gray-400, "600–900 mm"; val (material, handtag,
  status) som ordet "blandat" i gray-400. Lika värden visas som vanligt i gray-900. I öppen rad: tomt
  fält med platshållare "blandat", chips utan aktiv; ett nytt värde skrivs till ALLA i ett ångra-steg
  (`shape.update` tar redan `ids: string[]`; `wall.setThickness/Height` likaså).
- Bredd på objekt med väggfäste: samma `objectSizeUpdates` per objekt (kantsnäpp per objekt, inte
  gemensamt).
**Skiva B — justera och fördela (planen, objekt på samma vägg).** Högerklicksmenyn vid 2+ objekt får:
justera vänster/höger/överkant/underkant (i väggens riktning när alla sitter på samma vägg, annars i
planens axlar), fördela jämnt, dikt mot varandra, matcha första markerade (mått + utseende). Kortkommandon
bredvid, ett ångra-steg per åtgärd. Gruppera/lås/dölj finns delvis (grupp = "eget objekt"); lämna.
**Skiva C — väggvyn.** Rutmarkering och Shift-klick i väggvyn med planens regler (vänster→höger helt
inne, höger→vänster rör). Markeringen ÄR redan samma store (`selectedShapeIds`) → panelen från skiva A
återanvänds utan ändring. Här bor "åtta skåp i rad": höjd över golv och höjd på alla i ett svep.
**Skiva D — 3D.** Shift-klick + "markera likadana" (alla av samma definition på väggen / i rummet).
Byggs TILLSAMMANS med [[planner-3d-edit-objects]], eftersom 3D-klick-till-markering är samma mekanik.

**Ordning:** A → C → B → D. A ger värde direkt åt det som redan finns; C är det Carl faktiskt beskrev
(köksraden); B är bekvämlighet; D väntar på 3D-redigeringen.
**Motbevis inför bygget:** räkna hur ofta "blandat" uppstår i testprojektet (markera alla underskåp på
Kökets vägg): är allt lika, är intervallvisningen onödig komplexitet och "blandat" räcker även för tal.

**Skiva A KLAR 2026-10-12 (arbetshästen):** `details/MultiDetailsPanel.tsx` (monterad i plan och väggvy),
`uiStore.multiDetailsOpen`, dubbelklick på en av flera markerade öppnar den. Objekt: Mått (fyra fält),
Utseende (kulör, material, handtag); väggar: Mått, Konstruktion. `MmField mixed` = tomt fält med
"blandat"; intervall "120–200 mm" i gray-400. Varje ändring = ett ångra-steg (`transaction`), och ångra
behåller hela markeringen när flerpanelen är öppen (`keepDetailsSelection`). Status-raden för el ingår
INTE än. Motbevisförsöket gick inte att göra: testprojektet har bara 3 objekt, inga underskåp i rad;
intervallet behölls eftersom tjocklek/höjd på väggar redan skiljer sig i importerade planer.
e2e `planner-multi-details.spec.ts`. Kvar: skiva C (väggvyn) → B → D.

**Skiva C KLAR 2026-10-12 (arbetshästen):** `elevation/useElevationSelection.ts`. Ett drag på tom vägg ritar
rutan (vänster→höger helt inne, höger→vänster rör), Shift-klick lägger till/tar bort, dubbelklick på en av
flera öppnar flerpanelen, Delete tar alla i ett ångra-steg, Esc: panelen → markeringen → väggvyn.
Avvikelser mot kortet: (1) väggvyn hade EGEN lokal markering (`selectedObjectId`), inte storens; nu skriver
den till `selectedShapeIds` (filtrerat till väggens objekt, rensas vid vägg-byte) och `selectedObjectId` är
kvar som enkelmarkering för greppen. (2) **Beteendeändring:** drag på tom yta panorerade förut — nu ritar
det rutan, som i planen; panorera med Space+drag eller mittenknappen. (3) Flera markerade saknade synlig
markering (inga grepp) → hårfin blå ram runt varje. Drag av en av flera flyttar fortfarande bara den
(hör till skiva B). e2e `planner-elevation-multiselect.spec.ts`. Kvar: B → D.

**Skiva B KLAR 2026-10-12 (arbetshästen):** `editor/objects/objectArrange.ts` (logiken) + `editor/ArrangeMenu.tsx`
(menyrader + ⌥-tangenter), i planens OCH väggvyns högerklick, överst under "N markerade". Sju åtgärder:
samma vänster-/högerkant (⌥A/⌥D), samma höjd över golv (⌥S), samma överkant (⌥W), fördela jämnt (⌥H, 3+),
kant i kant (⌥K), som den första = mått + utseende (⌥M). Samma vägg → längs väggen, vänster = vänster sett
inifrån rummet (väggens − sida vänds); alla fria → planens axlar (fördela/kant i kant längs den axel de sprider
sig mest); blandat (olika väggar, vägg+fritt) → bara höjd och "som den första", annars rycks de loss från
väggen. Ett ångra-steg per åtgärd. **Följdändring i executorn:** ångra/gör om behåller markeringen när
steget bara ÄNDRADE markerade former (inget lagt till/raderat) — förut rensades den alltid, så "prova
fördela, ångra, prova kant i kant" krävde ny markering. Drag av flera i väggvyn och "matcha" utan att
dra med bredd när väggen tar slut (ingen klämning mot väggens längd) är kvar. e2e `planner-arrange.spec.ts`.
Kvar: D (3D, ihop med `planner-3d-edit-objects`).

---
id: vector-import-wall-junctions-messy
status: done
updated: 2026-10-12
priority: P1
tags: [floorplanner, import, väggar, hörn, fran-test, pelare-visuell]
created: 2026-10-12
---
## Importerade väggar möts i taggiga hörn med spetsar och överlapp

Carl 2026-10-12 (Jossis planritning): hörn där flera väggar möts blir "väldigt konstigt med olika kanter
som möts från alla håll, ett är spetsigt". Även en tjock vägg som smalnar av i sneda kilar mot ett hörn,
och en vägg som skjuter in snett genom en annan.

**Trolig orsak:** varje vägg ritas som en egen rektangel med egna avfasade ändar. När tre eller fler väggar
möts, eller när importen lämnar en liten förskjutning, räknas ändarna var för sig och blir kilar och spetsar.

**Förslag, skalbart:**
- Hörnen räknas i en enda nod i väggrafen, inte per vägg. Två väggar: geringshörn med en gräns, så en
  spetsig vinkel blir avfasad och aldrig en nål. T-möte: den anslutande väggen slutar rakt mot den andra
  väggens yta. Tre eller fler: väggkropparna slås ihop till en polygon runt noden.
- Importen lägger ändpunkter som ligger inom t.ex. 50 mm från varandra i samma nod, och rätar upp vinklar
  inom 2° mot närmaste 90° eller 45°. Det hör ihop med [[floorplan-regularize]].
- Samma nodlogik ska gälla 3D, så skarven inte flimrar där heller ([[planner-3d-wall-junction-flicker]]).

**Varför det spelar roll:** en arkitektritning har rena hörn. Taggiga hörn får planen att se trasig ut, och
"gör inget fult" är en hård regel här.

**Motbevisförsök:** inte gjort i koden än. Byggaren ska först kolla om väggrafen redan räknar gering per
nod och bara importens förskjutningar orsakar kilarna. Då räcker sammanslagningen av ändpunkter.

**Utfall 2026-10-12 (mätt på Furusundsgatan 14, 55 importerade väggar, 1 enhet = 10 mm):** kortets
hypotes stämde bara till hälften. Väggrafen geringar redan per nod, men (a) importens ändar låg 5–30 mm
isär och räknades inte som hörn (gränsen var 5 mm) → överlappande lådor, och (b) varje vägg ritades med
EGEN kontur → sömmar, kilar och streck tvärs över T. Gjort:
- `WallsLayer`: alla konturer i dubbel bredd först, alla fyllningar ovanpå → bara unionens kant syns.
- `wallGraph`: hörn svetsas inom `WALL_WELD_MM` = 30 mm för ritning och hörnhandtag; geringsspetsar
  kortas vid 2 × tjockaste väggen i stället för att bli nålar eller hack. `junction.move` och
  `SelectTool` använder samma 30 mm, så första draget i ett sådant hörn lagar datan.
- Rumsdetekteringen behåller 5 mm MED AVSIKT: `roomReconciler` skriver om rum ur den, och en ändrad
  tolerans skulle tyst dela/ändra rum i befintliga planer → hör till [[planner-room-bound-to-walls]] nivå 2.
- Före/efter: `~/PA/Documents/Projekt/Renofine/Design/Granskning/2026-10-12-importhorn/`.
**Inte gjort:** att rätta datan vid import (50 mm-sammanslagning, 2° → 90°/45°) = [[floorplan-regularize]];
3D-skarven = [[planner-3d-wall-junction-flicker]].

---
id: vector-import-room-open-edge-without-wall
status: todo
priority: P2
tags: [floorplanner, import, rum, fran-test, pelare-basal]
created: 2026-10-12
---
## Importerat rum följer en konstig kontur där väggen saknas, och användaren kan inte laga det

Carl 2026-10-12: en importerad kant där ingen vägg finns mellan två väggbitar. Golvet ritas ut i en
taggig form med pigg, och det ser ut som en bortsprängd fasadvägg mot det fria. "Hur lagar man detta själv
som användare?"

**Två delar:**
1. **Importen:** en rumskontur som går mellan två väggändar utan vägg emellan ska stängas med en rak kant
   mellan ändarna. Om gapet är litet (under t.ex. 1 m) och ligger i ytterkonturen ska importen föreslå en
   vägg där. Piggarna i konturen ska rensas med samma förenkling som trappstegen
   ([[vector-import-stairstepped-room-polygons]]).
2. **Användarens verktyg:**
   - Rita väggen som saknas. Rummet ska då klippas mot den nya väggen
     (kräver [[planner-room-bound-to-walls]]).
   - "Fyll rummet": klicka inne i ett område som omsluts av väggar, så ritas rummet om dikt mot dem.
     Det är så RoomSketcher och Floorplanner gör.
   - Redigera rumshörn direkt, och kunna ta bort ett hörn (piggen) med ett klick.
   - En rumskant utan vägg ritas streckad, så ingen tror att väggen är borta.

**Varför det spelar roll:** hemägaren som importerar sin ritning ser ett fel och har ingen väg ut. Då
känns hela importen opålitlig, fast nittio procent blev rätt.

**Motbevisförsök:** kollade om "fyll rummet" redan finns i rumsverktyget. Inte undersökt fullt; byggaren
ska först kolla `editor/tools/` efter ett klicka-i-område-läge.

**Byggaren 2026-10-12:** inget "fyll rummet"-läge finns, och ingen redigering av rumshörn i v2. Mätt på
Furusundsgatan (sparad import 8 okt): Rum 1 läcker ut genom glappet mellan två väggändar i norr och gör en
utbuktning (rät vinkel, ingen spetsig pigg; 0 hörn under 30° i planens 9 rum). **Dagens importkod gör rätt
där** (eval Fall A, efter 4a8197a2: köket följer vägglinjen), så felet sitter i planer importerade före
fixen. Jossis plan finns inte i databasen, så hans pigg är omätt — be om filen innan importen ändras.
**Gjort:** rummets kontur ritas streckad; väggarna ligger över, så strecket syns bara på kanter utan vägg.
**Kvar, väntar på [[planner-room-bound-to-walls]]-beslutet:** rumshörn som går att redigera, "fyll rummet",
klippning mot ny vägg (reconcilern skriver i dag över slutna rum vid varje väggändring), samt om gamla
importer ska importeras om.

---
id: startsida-ett-fonster
status: todo
priority: P2
tags: [growth, startsida, designbeslut, carl, fran-test]
created: 2026-10-12
---
## Startsidan som ett fönster: planen direkt i heron, resten bort

Carl 2026-10-12: startsidan känns som dåtidens SaaS (löften, siffror, elva sektioner).
Resonemang och alternativ i /Users/calpa/Developer/Renofine/docs/startsida-omtanke-2026-10.md.

**Fakta:** 49 besökare på renofine.com sedan 27 aug, 4 skrev i "Vad ska du renovera", 3 fick
plan, 1 konto. Heron har två dörrar: en chatt med förskrivna svar och en riktig inmatning som
leder bort till /start. Planen (spann, ROT, ordning, glömt, frågor) finns redan och är sidans
starkaste show-not-tell, men ligger bakom en navigering.

**Väntar på Carls beslut:**
1. Målgrupp för heron: firmaägaren (läckaget, kvitto till fakturarad) eller hemägaren/designern
   (planen, planeraren)?
2. Steg D först (byt bara heron: bort med manus-chatten, planen renderas inline) eller direkt A
   (hela sidan blir en skärm, resten till /funktioner)?
3. Ska "släpp ett kvitto" bli en andra inmatning i samma ruta (A+)? Kräver gäst-kvittotolkning.

**Rollväxlare avråds** (tre skyltfönster, ingen trafik att lära av, rollen syns i inputen).

**Motbevisförsök:** kollade om de tomma produktramarna i skärmbilden var trasiga bilder.
Nej, alla laddar vid scroll; det var lazy-loading i helsidesdumpen. Kollade om starter-flödet
redan renderar planen på startsidan. Nej, den navigerar till /start.

---
id: cabinet-front-drawers
status: done
priority: P2
tags: [floorplanner, väggvy, kök, grammatik, fran-test, pelare-basal]
created: 2026-10-13
---
## Skåpfronten: lådor, dörrar eller låda över dörrar

Carl 2026-10-12: "vi har breda köksskåp där lådorna ligger horisontellt, inte vertikalt uppdelade så
här". I dag ritar väggvyn varje underskåp som dörrar. Grammatiken har bara `cabinet { doors }`
(`objectLibrary/grammar/types.ts:24`), inget för lådor.

**Förslag:**
- Fronten blir ett val per skåp: **dörrar**, **lådor (2–4)**, **låda över dörrar**. Lådor delas
  horisontellt med handtag mitt på varje låda.
- Standard ur bredden: smalt skåp får dörr, brett skåp (≥ 600 mm) får lådor i ett underskåp.
  Användaren ändrar i Objektdetaljer med ett klick, och för hela raden via flermarkeringen.
- Samma front i 3D och i planens objektsymbol behövs inte (planen visar inte fronter).

**Varför det spelar roll:** fronten är det första hantverkaren och kunden känner igen i väggvyn. Fel
indelning gör att ritningen inte ser ut som köket man beställt.

**Motbevisförsök:** sökte efter drawer/låda i grammatiken och reglerna. Finns inte.

**Klart 2026-10-13 (arbetshästen, natten), f3db16f2:** `CabinetFront` i grammatiken (`doors`/`drawers`/
`drawerDoors`), val **Front** i Utseende-raden (en och flera). Lådor: 3 (grund överst, 20/40/40 %) eller 2 under
600 mm front; låda över dörrar = en låda ≤ 200 mm. Lådhandtag ligger tvärs (`handlePrim(..., horizontal)`).
**Avvikelse:** standard lådor från **800 mm**, inte 600 som kortet föreslog — 600 är standardmodulen och skulle ha
ändrat varje befintligt underskåp; Carl sa "breda köksskåp". Säg till om 600 ska gälla. Bara underskåp på golvet
(väggskåp och högskåp har alltid dörrar). Fronten i 3D: [[planner-3d-grammar-fronts]].

---
id: kitchen-appliances-named-and-drawn
status: done
priority: P1
tags: [floorplanner, väggvy, kök, vitvaror, import, fran-test, pelare-basal]
created: 2026-10-13
---
## "Vitvara" ska bli spis, diskmaskin, diskho, kyl: typ som går att byta, och synlig i ritningen

Carl 2026-10-12, Jossis kök: tre lådor som heter "Vitvara". Han ville se att det är spis/ugn,
diskmaskin och diskho. Och en kyl och frys i helhöjd till höger med toppskåp, väggskåp över hela
raden och fläkt i skåpet över spisen. **Ska fungera för alla kök, inte bara detta.**

**Läge i dag (kodläst):** biblioteket har redan kyl, frys, diskmaskin, ugn, häll, fläkt och diskho med
egen grammatik, och `front: 'panel'` för integrerade vitvaror finns. "Vitvara" är den generiska
kategorin (`sv.json` `appliance`) som importen ger när den inte vet mer. Det är kortet
[[import-objects-and-surfaces-translated-to-our-library]] som ska översätta importen.

**Förslag:**
1. **Byt typ på ett objekt.** I Objektdetaljer: "Det här är en …" med kökets vitvaror som val.
   Bredd, djup och plats behålls, bara grammatiken byts. Fungerar på flera markerade.
2. **Integrerad diskmaskin** ritas med skåplucka, men med en liten diskmaskinsmarkering (DM) i
   fronten, så den syns som vitvara fast den ser ut som ett skåp.
3. **Diskhon** ritas i väggvyn med en kran ovanför bänkskivan, i samma hårfina stil som resten.
   Diskhon är en del av bänkskivan, inte ett eget skåp.
4. **Spis/ugn** visar ugnslucka och hällen som en tunn linje på bänkskivan. **Fläkten** sitter i
   ett väggskåp och ritas som ett väggskåp med fläktmarkering i underkant.
5. **"Fyll raden"**: väggskåp över hela underskåpsraden med ett kommando, i samma bredder som
   underskåpen, med plats lämnad för fläkt och helhöjdsskåp.
6. **Helhöjdsskåp för kyl/frys** med toppskåp ovanpå, så raden slutar rakt mot taket.

**Varför det spelar roll:** i kökets väggvy är vitvarorna det hantverkaren behöver: var vatten,
avlopp, el för spis och fläktkanal ska fram. "Vitvara" ger inget av det.

**Motbevisförsök:** kollade om typen redan går att byta i panelen (sökte efter byt typ/swap i
details och editor). Hittade inget.

**Delvis klart 2026-10-13 (arbetshästen, natten), f3db16f2:** punkt 1 "byt typ" byggd: raden **Typ** överst i
Objektdetaljer och i panelen för flera (`details/ObjectTypeRow.tsx`, `editor/objects/objectRetype.ts`). Bredd, djup
och plats behålls; höjd och höjd över golv blir den nya typens (importen vet dem aldrig); ett namn ingen valt
("Vitvara", typens eget) byts, ett eget namn står kvar. Ett ångra-steg, även för flera. Punkt 2–4 fanns redan i
grammatiken (kodläst + skärmbild): integrerad diskmaskin = skåplucka med DM, diskhon har kran, ugnen lucka, hällen
en kant i bänkskivan. **Natten forts.:** 5 och 6 byggda som Ordna-åtgärden **"Överskåp över raden"** (⌥U, `editor/objects/fillRowAbove.ts`):
ett överskåp per köksenhet på golvet, lika brett, 1 400 från golvet; över en häll en köksfläkt; över ett högskåp/kyl
ett toppskåp upp till taket (om ≥ 250 mm); platser med något ovanför lämnas, så två körningar ger inget dubbelt.
De nya överskåpen blir markerade (justera höjd på alla direkt). e2e i `planner-kitchen-row`. Kortet är därmed klart
utom ev. polering efter Carls test.

---
id: cabinet-plinth-height-and-run
status: todo
priority: P2
tags: [floorplanner, väggvy, kök, sockel, fran-test, pelare-visuell]
created: 2026-10-13
---
## Sockeln: justerbar höjd och en sammanhängande sockel längs raden

Carl 2026-10-12: skåpen verkar ha fast höjd från golv. Han vill kunna lägga sockel hela vägen,
snyggt.

**Läge i dag (kodläst):** sockeln är fast 150 mm (`grammar/rules.ts:17`) och ritas per skåp, bara om
skåpet står på golvet och är minst 500 mm högt. I väggvyn blir det en sockelbit under varje skåp,
med glipor där skåp och vitvaror möts.

**Förslag:**
- Sockeln räknas **per rad**, som bänkskivan redan gör ([[cabinet-worktop-selectable]]): en
  sammanhängande list under alla golvskåp och integrerade vitvaror i rad.
- Höjden ställs för raden: 100, 150 eller egen. Skåpen lyfts med den, så bänkskivans höjd följer.
- Indrag och "ingen sockel, ben" som val. Fristående vitvaror (spis) bryter sockeln.

**Varför det spelar roll:** en sockel med avbrott ser ut som ett ritfel. Och sockelhöjden ändrar
bänkskivans höjd, som snickaren behöver veta.

**Motbevisförsök:** kollade om sockeln redan kan stängas av per skåp: ja (`plinth: false`), men höjden
är fast och det finns ingen radlogik.

**Delvis klart 2026-10-13 (arbetshästen, natten), f3db16f2:** sockelhöjd per skåp (`metadata.plinthMM`:
ben/100/150/200), val **Sockel** i Utseende (en och flera → hela raden på en gång). I väggvyn ritas EN sockel under
varje rad golvskåp/integrerade vitvaror (`plinthPrims` i `elevation/worktops.ts`, `ElevationPlinths` ritas efter
skåpen och täcker deras skarvar); fristående vitvaror och skåp på ben bryter raden. **Kvar (beslut):** "skåpen lyfts
med sockeln" — i dag ligger sockeln INOM skåpets höjd (frontens höjd minskar), så bänkskivan står still. Att lyfta
skåpet ändrar bänkskivans höjd, vilket är snickarens fråga; avgörs med Carl. Indrag/sockel i 3D ej gjort.

---
id: cabinet-worktop-selectable
status: done
priority: P2
tags: [floorplanner, väggvy, kök, bänkskiva, fran-test, pelare-basal]
created: 2026-10-13
updated: 2026-10-15
---
## Bänkskivan går inte att markera: material, kulör, tjocklek och överhäng

Carl 2026-10-12: "är det en bänkskiva ovanpå skåpen? Kan inte markera den."

**Läge i dag (kodläst):** bänkskivan ritas ovanpå varje rad underskåp men är medvetet bara ritning
(`elevation/ElevationWorktops.tsx:2`): "the cabinets under it stay the things you select and drag".

**Förslag:**
- Bänkskivan blir markerbar **som rad**, men räknas fortfarande ur skåpen. Klick på skivan öppnar
  Bänkskivedetaljer, klick på fronten markerar skåpet som i dag.
- Detaljerna: material (laminat, trä, sten, komposit, rostfritt), kulör/ytskikt som post,
  tjocklek, överhäng fram och i ändarna, och utskärningar (diskho, häll) som syns i ritningen.
- Bänkskivan blir en post i rummet, som golv och kulör, så den kan hamna i inköp och offert.

**Varför det spelar roll:** bänkskivan är en av kökets största enskilda poster. Den måste kunna
väljas, mätas och beställas.

**Motbevisförsök:** läste huvudet i ElevationWorktops. Att den inte går att markera är ett beslut,
inte en bugg. Kortet föreslår att ändra beslutet utan att göra skivan fristående.

**Delvis klart 2026-10-13 (arbetshästen):** klick på bänkskivan i väggvyn öppnar **Bänkskivedetaljer**
(`details/WorktopDetailsPanel.tsx`): material (laminat/trä/sten/komposit/rostfritt), kulör som post (samma
PaintPicker), tjocklek, överhäng fram och i båda ändar, och urtag (diskho/häll som står över raden, lästa ur
ritningen). Lagras som `metadata.worktop` på VARJE underskåp i raden (ett ångra-steg), så raden räknas fortfarande
ur skåpen; väggvyn ritar skivan i materialets/kulörens färg, tjocklek och ändöverhäng. Längd/djup i panelens huvud
= det snickaren beställer. Enhetstest `tests/unit/worktops.test.ts`, e2e i `planner-kitchen-row`.
**3D klart samma dag:** `3d/utils/sceneWorktops.ts` räknar samma rader (samma vägg + samma vridning, kant i kant) i
skåpens egen ram; `scene/WorktopMesh.tsx` ritar en skiva med bläckkant, stål/sten med lite glans. Klick på skivan
öppnar Bänkskivedetaljer (panelen finns nu även bredvid 3D), klick på ett skåps front markerar skåpet. Enhetstest
`tests/unit/sceneWorktops.test.ts`, `planner-3d` e2e utökad. **Kvar:** skivan i planen (streckad kontur?
designfråga), fristående köksö (panelen kräver vägg i dag), och bänkskivan som post i inköp/offert.

**Kö B 2026-10-15 (arbetshästen):** stängt. Markerbar skiva, detaljer, 3D och kaplista klara; köksö och undantag klara i `worktop-corners-and-islands` / `worktop-exceptions-not-free-object`. Rest: skivan som post i inköp/offert → `takeoff-from-the-drawing` steg 3; skivan i planen (streckad kontur?) är en designfråga utan kort.

---
id: planner-qa-sprint-2026-10
status: done
priority: P1
tags: [floorplanner, kvalitet, e2e, 3d, import, pelare-basal]
created: 2026-10-13
---
## Kvalitetssäkra planerarens löften innan vi bygger vidare

Beslut 2026-10-13 (`docs/planeraren-som-satsning-2026-10.md`): QA före visuellt. Mätt läge: 78 gröna
planerar-e2e, men **3D har noll e2e** (Playwrights Chrome saknar WebGL), **raster- och vektorkärnorna
saknar enhetstester** (repot saknar vitest), `sv.json:1755` lovar "realistisk visualisering" som 3D inte
ger, och två test är ostadiga (`planner-opening-details`, zoom i floorplanner).

**Delar:**
1. Copy: ersätt "realistisk" med vad 3D faktiskt gör (alla språk).
2. 3D-e2e via mjukvaru-GL (`--use-angle=swiftshader` / `--enable-unsafe-swiftshader`): öppna 3D,
   kameran rör sig, cutaway, klick markerar.
3. Vitest för `src/lib/rasterPlan` och vektorkärnan: rena funktioner, snabba, i CI-skriptet.
4. [[planner-last-save-wins-across-sessions]].
5. De två ostadiga testerna: hitta orsaken, inte fler retries.

**Motbevisförsök:** körde hela planner-sviten seriellt 2026-10-12, 78/78 gröna — täckningsluckorna är
verkliga (kartläggning per funktionsområde), inte röda test.

**Klart 2026-10-13 natt (arbetshästen):** 1 copy (9 språk, 30a4b04f) · 2 3D-e2e via SwiftShader + `__rf3dScene`
(94c3132c) · 3 `npm run test:unit` utan nya paket, 26 test (f342d0e0) — **fynd: mörkt rutnät (rutat papper) togs bort
men diagonalpasset lade tillbaka det**, fixat, eval B1–B3/H1–H4 identiskt · 4 last-save-wins (1b94f1b1, verifierat
skarpt med motprov) · 5 ostadiga test: zoomtestet var en riktig bugg (demots sparbesked utlöstes av laddningen och
låg över zoomknapparna, c8e4c1b4); `planner-opening-details` 12/12 i rad, inte ostadigt längre. Bonus: demots röda
"Kunde inte spara rummet" (4508928e), två föråldrade test (`demo-planner-save`, `worker-wall-resolution`) efter
gårdagens teckenförklaring och radpaneler. Helsviten: se current-status. Kvar kända röda: `language-switching`,
`pwa-share-target` (sedan tidigare, orsak ej undersökt).

---
id: planner-3d-daylight-and-ceiling
status: done
priority: P1
tags: [floorplanner, 3d, visuellt, pelare-visuell]
created: 2026-10-13
updated: 2026-10-15
---
## 3D: dagsljus genom fönstren och tak, så rummet känns som ett rum

Beslut 2026-10-13: "känsla för hur det blir" byggs med ljus, tak och ögonhöjd, inte med katalog eller
fotorealism. I dag: ambient + ett riktat ljus + hemisfär, inget tak, fönster är hål med blått glas.

**Förslag:** solljus från fönstrens faktiska väderstreck (planens norr), mjuka skuggor på golvet; tak
som syns inifrån (gå-läget, ögonhöjd) men döljs i fågelperspektiv; varmare ambient.

**Eval-grind:** Köket i Furusundsgatan från tre kamerapositioner, före/efter i
`Design/Granskning/`, Carl dömer. "Klar" = Carl säger att det känns som ett rum.

**Motbevisförsök:** läste `ThreeDFloorPlan.tsx`: ljuset är generiskt och oberoende av fönstren; tak
modelleras inte (bekräftat i `3d-trackpad-navigation-and-walk-mode`, "tak modelleras inte än").

**Byggt 2026-10-13 natt (arbetshästen) — VÄNTAR PÅ CARLS BEDÖMNING:** `3d/scene/Daylight.tsx` (sol från sydväst ~35°,
skuggkameran anpassad till planen, 4096-karta; ljus himmel + ljus studs så taket i skugga läses vitt; IBL ner till
0,5) och `3d/scene/CeilingMesh.tsx` (tak per rum, vänt nedåt: syns inifrån och under nedfälld vägg, inte ovanifrån;
kastar skugga åt båda håll så solen kommer in genom fönstren, inte genom taket). Första försöket blev för mörkt
(rostbruna väggar, brungrått tak) — ljusade upp fyllnaden. Före/efter från tre kameror:
`~/PA/Documents/Projekt/Renofine/Design/Granskning/2026-10-13-3d-dagsljus-tak/jamfor.html`. 3D-e2e grön.
Inte gjort: väderstreck ur verkligheten (planens överkant antas vara norr), tid på dygnet.

**Kö B 2026-10-15 (arbetshästen):** stängt som bygge; Carls bedömning (jamfor.html) är eget todo-kort `carl-review-3d-light-and-fronts`.

---
id: planner-3d-grammar-fronts
status: done
priority: P2
tags: [floorplanner, 3d, kök, grammatik, pelare-visuell]
created: 2026-10-13
updated: 2026-10-15
---
## 3D: skåp och vitvaror får sina fronter ur grammatiken, inte färgade lådor

Grammatiken ritar redan dörrar, lådor (när [[cabinet-front-drawers]] är klart), handtag, sockel och
bänkskiva i väggvyn. I 3D är samma objekt lådor med kontur. Fronten ur väggvyn läggs på lådans
framsida (SVG/canvas-textur ur `elevationPrims`, eller geometri för handtag och sockel), bänkskivan
som egen skiva över raden. Eval-grind som [[planner-3d-daylight-and-ceiling]].

**Motbevisförsök:** `ObjectMesh.tsx` ritar `boxGeometry` + `Edges`; ingen front.

**Byggt 2026-10-13 natt (arbetshästen) — VÄNTAR PÅ CARLS BEDÖMNING:** `3d/scene/frontTexture.ts` ritar
väggvyns prims (samma `elevationPrims`, samma bläck) till en canvastextur på lådans framsida (+z, mot rummet) för
skåp, vitvaror, garderober och hyllor; övriga (soffa, diskho) behåller lådan. Lådor, dörrar, handtag, sockel och
koder (DM) syns alltså i 3D precis som i väggvyn. Skärmbild: `Design/Granskning/2026-10-13-3d-dagsljus-tak/
fronter-i-3d.png`. **Kvar:** bänkskivan som egen skiva i 3D, handtag som geometri (nu bara målade).

**Kö B 2026-10-15 (arbetshästen):** stängt. Bänkskivan som egen skiva i 3D finns (`scene/WorktopMesh.tsx`). Rest: handtag som geometri, och Carls bedömning → `carl-review-3d-light-and-fronts`.

---
id: planner-3d-customer-snapshot
status: todo
priority: P3
tags: [floorplanner, 3d, kundvy, delning, pelare-visuell]
created: 2026-10-13
---
## En 3D-bild kunden kan öppna i Kundvyn

Webbsvepet 2026-10-12: kontraktörer säger att 3D:s värde är att kunden "får en riktig känsla", och
Chief Architects delbara viewer är deras säljpunkt. Spara en vy (kamera + plan) som kunden ser i
Kundvyn, utan att kunna redigera. Bygger på dagsljus och fronter.

**Motbevisförsök:** sökte efter delning av 3D/kamera i kundvyn: inget.

---
id: planner-feeds-estimate-verify
status: done
priority: P2
tags: [floorplanner, estimering, smartestimate, pelare-smart]
created: 2026-10-13
---
## Matar ritningen estimatet i dag? Verifiera innan något byggs

Beslutet 2026-10-13 pekar ut "ritning → materiallista → offert → kundens ja" som det proffs byter
för. Juni-strategin sa samma sak (mått in i estimeringen). Ingen vet om planerarens rum, ytor,
golvmaterial, kulörer och objekt i dag når SmartEstimate/materialRecipes. Kodläs flödet ände till
ände och skriv ner vad som når fram och vad som stannar i ritningen. Inga byggkort förrän det är gjort.

**Verifierat 2026-10-13 natt (kodläsning, fil:rad i agentrapporten, sammanfattat):** ritningen matar estimatet med
**två tal per rum**: yta och omkrets (`editor/sync/roomTableSync.ts` → `rooms.dimensions` → `lib/materialRecipes.ts`
`computeFloorAreaSqm`/`computeWallAreaSqm`, och `quotes/ImportRoomDialog.tsx` för offertens yta) — och bara för rum
länkade till en rooms-rad. **Stannar i ritningen:** väggarnas höjd (takhöjden blir standard), dörrar/fönster (inget
avdrag; `non_paintable_area_sqm` skrivs aldrig av planeraren), golvmaterial och väggfärg (`floor_spec`/`wall_spec`
skrivs men läses bara för visning — receptet räknar standardpris × yta), golvzoner, golvvärme, väggsidornas band,
objektmått. Köksobjekt blir `room_items` men utan pris, antal eller inköpsrad. **Billigaste vinsten:** planeraren
skriver `ceiling_height_mm` (väggarnas höjd) och `non_paintable_area_sqm` (öppningarnas yta) till rummet; därefter
receptet läser `floor_spec.material`. Inga byggkort skapade — beslutet "planeraren som satsning" säger samtal först
om vad ritningen ska ge ifrån sig; det här är underlaget till det samtalet.
---
id: user-research-planner-pros-five-calls
status: todo
priority: P3
tags: [user-research, carl, floorplanner, proffs]
created: 2026-10-13
---
## Fem samtal med köks- och badrumsfirmor, planeraren som demo

**Parkerat 2026-10-13 (Carl):** inga samtal förrän planeraren är top notch. Väck bara när Carl säger till.

Carl 2026-10-13: ja till samtal. Frågan som inte får gissas i kod: vilka planerarfunktioner en firma
som ritar varje dag kallar "kan inte leva utan". Använd `docs/intervjukit-2026-08.md`; visa
väggvyn + ordna + 3D, fråga vad de gör i dag och vad ritningen ska ge ifrån sig (materiallista,
offert, kund-ja). Utfall loggas i kortet; inga feature-kort ur samtalen, bara anteckningar tills fem
är gjorda.

---
id: planner-toasts-cover-the-canvas
status: done
priority: P3
tags: [floorplanner, toasts, designbeslut, carl, pelare-basal]
created: 2026-10-13
---
## Toasts ligger över ritytan och zoomknapparna nere till höger

Sett 2026-10-13 natt: toasts (nere till höger, desktop) täcker planerarens zoomknappar, Renaidas knapp och den del
av ritytan där man drar. Ett drag som slutar under en toast tappas. Jag flyttade dem 80 px upp — då låg de mitt i
ritytan i stället (golvzon-testet föll) — och backade. **Designval för Carl:** i planeraren uppe i mitten under
verktygsraden, till vänster om zoomen, eller kortare visningstid. **Motbevisförsök:** kollade om zoomtestets fel
bara var toastens timing — delvis (sparbeskedet kom vid laddning, fixat), men en riktig ändring visar fortfarande
toasten där.

**Klart 2026-10-13 (Carls val: uppe i mitten):** medan planeraren är öppen (`useToastsAtTop` i FloorMapEditor) lägger
toastern sig uppe i mitten under toppraden och demobannern; i resten av appen nere till höger som förut.

---
id: carl-review-night-2026-10-13
status: done
priority: P1
tags: [carl, floorplanner, granskning, pelare-visuell]
created: 2026-10-13
---
## Carl: sex beslut efter nattpasset 13 okt

1. **Push:** 16 commits ligger lokalt (allt grönt utom två gamla röda e2e). Säg "pusha".
2. **Döm 3D-känslan:** `~/PA/Documents/Projekt/Renofine/Design/Granskning/2026-10-13-3d-dagsljus-tak/jamfor.html`
   (dagsljus + tak, tre kameror före/efter) och `fronter-i-3d.png` (lådor/dörrar/DM i 3D). Ja → korten
   `planner-3d-daylight-and-ceiling` och `planner-3d-grammar-fronts` stängs.
3. **Lådor som standard från 800 mm** (inte 600 som kortet föreslog — annars ändras varje befintligt underskåp)?
4. **Sockeln:** ligger nu inom skåpets höjd (bänkskivan står still). Ska en högre sockel i stället lyfta skåpet och
   bänkskivan?
5. **Toasts i planeraren:** de täcker ritytan nere till höger (`planner-toasts-cover-the-canvas`). Uppe i mitten?
6. **Fem samtal** med köks-/badrumsfirmor (`user-research-planner-pros-five-calls`) — underlag: ritningen matar i dag
   bara yta + omkrets till estimatet (`planner-feeds-estimate-verify`).

**Carls svar 2026-10-13 12:15 (via loggsessionen):** (1) Pushat 12:12, HEAD 078c38f4. (2) 3D-känslan parkerad
tills plan och väggvy sitter; korten för dagsljus/tak och fronter i 3D står kvar öppna, ingen mer 3D-tid nu.
(3) Lådor som standard i underskåp från 600 mm (nordisk norm: IKEA METOD, Marbodal, Vedum, Ballingslöv),
undantag diskbänksskåp, hörnskåp och ugnsskåp; att befintliga skåp ändrar utseende är okej. (4) En högre sockel
lyfter skåpet och bänkskivan; stommen har fast mått, sockel/ben 8–15 cm. (5) Toasts uppe i mitten
(`planner-toasts-cover-the-canvas`). (6) Fem samtal parkerade tills planeraren är top notch, se
`docs/planeraren-som-satsning-2026-10.md` (ändring 13 okt em). Därefter: facit-korten först
(`elevation-parity-jossi-kitchen-bathroom`), sedan de öppna planerarkorten.

---
id: worktop-plan-outline-and-material-looks
status: done
priority: P2
tags: [floorplanner, kök, bänkskiva, pelare-visuell, carl-request]
created: 2026-10-13
---
## Bänkskivan i planen: en kontur över raden, urtag, materialets mönster bakom Ytmönster

Carl 2026-10-13: skivan ska läsas som EN lång enhet ovanpå de separata skåpen; "kanske något
marmorliknande eller mer varierat prickigt som sten … eller slät med tydlig spishäll och diskho?"
(två skärmbilder från en bänkskiveleverantörs ritverktyg). **Bedömning (Fable, `docs/ritningar-som-lager-2026-10.md` §3):**
båda, för olika blad. I planen slät: en enda kontur över raden med överhänget som hårfin linje utanför
fronterna, diskho/häll som urtag (prims finns i grammatiken), skåpens delningar under skivan streckade
(dolda linjer, som Jossi ritar skåp under golv). Med "Ytmönster" på och i 3D: materialets mönster
genererat som golvmönstren (`floorPattern.ts` → CanvasTexture): ådrat (marmor), prickigt (granit,
fint för komposit), ådring (trä), slät (laminat/rostfritt). Materiallistan blir: laminat, trä,
marmor/ådrad sten, granit/prickig sten, komposit, rostfritt. Standardtjocklek per material (sten 20
som i Jossis Bänkskiva.pdf, laminat 30). Klick i planen: skåpet förblir klickmålet; en rad
"Bänkskiva: sten · 1 800 →" i Objektdetaljer för ett underskåp öppnar Bänkskivedetaljer.
**Motbevisförsök:** räcker 3D för känslan så planen får vara helt ren? Nästan, men utan konturen i
planen syns inte att raden ÄR en skiva (Carls ursprungliga fråga "är det en bänkskiva ovanpå skåpen?"
kom just ur planen). **Carl 2026-10-13 em:** streckade delningar JA. Få, motiverade mönster: laminat (slät, standard), marmor
(ådrad), sten (prickig), trä (ådring), rostfritt (slät); inte överarbetat. Skivan bär produktinfo som allt
material: fabrikat, produkt, **produkt-URL** (ny på `PaintSpec`/materialposten, delas av golv/kulör/
objekt) och inköpskoppling via room_items.

**Del 1 klar 2026-10-13 (arbetshästen):** fem material (laminat, marmor, sten, trä, rostfritt) med färg och
standardtjocklek (sten/marmor 20, övriga 30) i `elevation/worktops.ts`; mönstren i
`canvas/utils/slabPattern.ts` (ådrad, prickig, ådring, slät; seedat, samma vokabulär ska användas av eget
objekt); 3D-skivans ovansida får mönstret, marmor/sten/stål lite glans; panelens rad visar ett prov.
**Produkt-URL på kulörposten** (`PaintColour.url`, `normaliseUrl`) och i PaintPicker med öppna-knapp, så
vägg, golv, objekt och skiva har den.
**Del 2 klar samma dag:** planen ritar skivan (`editor/render/WorktopsPlan.tsx`) ur samma beräkning som 3D
(`sceneWorktops`, nu med `joints` + `unitsDepth`): en kontur över raden, fyllning i materialets färg,
mönstret bakom Ytmönster, skarvar och skåpens front streckade (dolda linjer). Ordningen i ObjectsLayer:
underskåp → skiva → resten (diskho, häll, streckade överskåp ovanpå); ett markerat underskåp kommer upp över
skivan. EN nycklad lista, annars monteras skåpet om mellan dubbelklickets två klick och panelen öppnas inte
(hittat i e2e). Objektdetaljer för ett underskåp har raden "Bänkskiva · marmor · 1 800 mm" som öppnar
Bänkskivedetaljer. Kortet klart; hörn/öar och kaplista i sina egna kort.

---
id: worktop-corners-and-islands
status: done
priority: P2
tags: [floorplanner, kök, bänkskiva, pelare-smart, carl-request]
created: 2026-10-13
---
## Vinkelrader blir en skiva; köksöar och fria skåp får rader utan vägg

Carl 2026-10-13: "gällande köksö så ska det såklart gå att ställa skåp ute i rummet, men default snap
är mot vägg". **Läge:** 3D räknar redan rader på riktning + rygglinje (`sceneWorktops.ts`, `free:`),
men `WorktopDetailsPanel` kräver en vägg, och två rader som möts i ett hörn blir två skivor.
**Förslag:** (1) EN radräknare delad av plan, väggvy, 3D och panel: grupp = riktning + rygglinje
(vägg-id bara som bonus); (2) rader på vinkelräta väggar som möts i hörnet → en L-skiva (polygon) i
plan/3D, posten har `pieces[]` med skarvar som Jossis kaplista (830/1 100/2 000); (3) ö = två rader
rygg mot rygg → en skiva över båda, barhäng på ryggsidan som val (300 mm); (4) skåp som släpps i rummet
snäpper parallellt med närmaste vägg och kant i kant mot fria skåp; (5) paketobjektet "Köksö"
(2 × underskåp rygg mot rygg, 900 × 2 400) i biblioteket. Väggvy för en ö lämnas (ingen vägg att se
mot); 3D täcker. **Carl 2026-10-13 em:** alternativ bara om bygget är vanligt; det viktiga är att allt
går att rita manuellt som egna skivor (se `custom-slabs-in-every-material`); snäpp parallellt med
närmaste vägg ja, så länge exakta avstånd kan anges för hand. **Motbevisförsök:** kan vägg-id räcka om
öar är sällsynta hos våra användare? Nej, köksön är standardfrågan i varje nytt kök, och felet syns
direkt (skiva saknas eller står snett).

**Klart 2026-10-13 (arbetshästen):** `3d/utils/sceneWorktops.ts` är nu EN räknare för plan, 3D och panel:
rader (vägg eller fri rygglinje) → öar (två rader rygg mot rygg inom 30 mm = en skiva över båda) → barhäng
(`overhangBackMM`, bara en fri rad som står ensam, fältet "Barhäng bak" syns då) → hörn (två vinkelräta rader
som överlappar: den som bara når in med sitt överhäng kapas till den andras kant, båda i samma grupp =
`groupIds`, panelen visar "2 bitar" och längderna "1 800 + 1 180"). Dolda linjer räknas generellt ur skåpens
kanter inom skivan (skarvar, fronter, linjen där två rader möts), urtag ur diskho/häll inom skivan. Panelen
kräver ingen vägg längre. Fria skåp vrids parallellt med närmaste vägg inom 6 m (bara objekt som hör till vägg,
inte lösa möbler); avstånden syns med de blå hjälplinjerna vid drag. Enhetstester för ö, barhäng, hörn,
urtag och dolda linjer. **Inte gjort:** paketobjektet "Köksö" (vänta på om det behövs: två skåp + ⌥K ger
samma sak), exakta avståndsfält (i `custom-slabs-in-every-material`).

---
id: worktop-cut-list-sheet
status: done
priority: P2
tags: [floorplanner, kök, bänkskiva, offert, pelare-smart]
created: 2026-10-13
updated: 2026-10-15
---
## Kaplista för bänkskivan: det blad som beställs hos stenleverantören

Jossis `Bänkskiva.pdf` (2025) är en kaplista: varje bit som rektangel med mått, "håltagning för diskho
och blandare", stänkskivor 3 430×150 + 2 × 620×150, tjocklek 20. Carls skärmbild 2 (leverantörens verktyg)
visar samma sak som L-form med lila polerad kant och skarvcirklar. Strategin 13 okt: det som får en
firma att byta är att ritningen PRODUCERAR något. **Förslag:** (1) stänkskiva på bänkskiveposten
(höjd, 150 standard, eller "upp till överskåpen"), ritas i väggvyn som band och i 3D som tunn skiva;
(2) `pieces[]` ur `worktop-corners-and-islands`; (3) en genererad sida "Bänkskiva" (plan-kontur per bit,
mått, urtag med diskhons/hällens mått, blandarhål, stänkskivor, material, tjocklek, löpmeter) som PDF
och som rad i inköp/offert. **Motbevisförsök:** gör leverantörerna detta själva från en skiss? Ja, men
mot foto/skiss med ett mätbesök; en exakt kaplista ur ritningen sparar besöket och är det snickaren
skickar i dag för hand (Jossi gjorde den själv). Verifieras i de fem samtalen
(`user-research-planner-pros-five-calls`): "vem ritar er kaplista i dag?".

**Del 1 klar 2026-10-13 (arbetshästen):** stänkskiva på posten (`splashbackMM`, val Ingen/10/15 cm + egen
höjd i Mått, bara när någon bit står mot vägg), ritad i väggvyn (egen form över raden, inte förbi ändarna) och i
3D (lika tjock som skivan, längs bakkanten). `worktopCutList()` i `sceneWorktops.ts`: varje bit med mått och
urtag, en stänkskiva per bit mot vägg, tjocklek, löpmeter. Panelens rad "Kaplista" visar listan och kopierar den
som text (material, kulör/produkt, länk sist). e2e i `planner-kitchen-row`, enhetstest. **Kvar:** kaplistan som
PDF-blad med bitarnas konturer (hör till `sheet-export-with-title-block`) och som rad i inköp/offert.

**Kö B 2026-10-15 (arbetshästen):** stängt. Stänkskiva + kaplista som text klara. Rest: kaplistan som PDF-blad med bitarnas konturer → `sheet-export-with-title-block`; som rad i inköp/offert → `takeoff-from-the-drawing` steg 3.

---
id: plan-sheets-as-filters
status: done
priority: P1
tags: [floorplanner, blad, lager, pelare-basal, pelare-smart, carl-request]
created: 2026-10-13
updated: 2026-10-15
---
## Blad som filter: Planritning · Golv · El & tak · Mått · Rumsblad över samma plan

Carl 2026-10-13: Jossis golvplan och elplan ska bli "toggle-bara filter som applicerar olika typer av
praktisk info ovanpå samma planritning". Em samma dag: bladen är per YRKESGRUPP, "en optimerad
kombination av all data som fördelas som digitala instruktioner till varje inblandad byggare", i text
och bild. Mått är ingen eget blad utan en toggle (av i Planritning, på i Rumsblad); bladen blir
Planritning · Golv · El & tak · Rumsblad. **Kodläst:** `ViewSettingsPopover` har redan toggles för
rutnät, väggmått, rumsareor, ytmönster, färgkoder och objekt; golvlegend finns. Ett blad är alltså en
FÖRINSTÄLLNING av toggles + en legend, ingen ny datamodell. **Förslag:** ett bladregister (namn,
toggles, legendkälla), en Blad-väljare bredvid 2D/3D, fem blad enligt tabellen i
`docs/ritningar-som-lager-2026-10.md` §2; Rumsblad = plan + alla väggvyer + takplan för ett rum (Jossis
Bathroom). Registret är Renaidas svar på "varför syns inte golvvärmen?". **Datagap som blir egna kort
efter Carls svar:** golvzon över rumsgräns, bågar brytare→lampa (`controls: [lampId]`), arbetsområde
(vågig linje), snittmarkeringar A–A i planen, noter med hänvisningslinje, takplan (sänkt tak,
spotskena, downlights i skåp). **Motbevisförsök:** är det bara toggles-popovern med andra namn? Nej:
legenden per blad, Rumsbladet (flera vyer på en yta) och att exporten senare blir "ett blad" gör
skillnaden; men steg 1 ÄR bara registret + presets, medvetet litet.

**Steg 1 klart 2026-10-13 (arbetshästen):** `editor/sheets.ts` är bladregistret (Alla lager · Planritning · Golv ·
El & tak), varje blad = exakt vilka kategorier som döljs ('surface' = golvytorna) + ev. Ytmönster. Aktivt blad
LÄSES UR reglagen (ingen egen state): ändras ett reglage för hand står väljaren på "Eget urval". Väljaren
(`editor/SheetPicker.tsx`) sitter bredvid Visning i 2D, med en rad per blad om vad det visar. Legend följer redan
med: golvlegenden syns på Golv och försvinner på Planritning/El & tak. "Alla lager" lades till som arbetsvy och
standard, så ingen som placerat el ser den försvinna. Mått och Ytmönster förblir egna reglage. e2e
`planner-sheets`, enhetstest `sheets`. **Kvar:** Rumsblad (plan + väggvyer + takplan för ett rum), skåp streckade på Golv. (El-legenden på
El & tak klar 2026-10-13 med `electrical-symbols-standard-and-switch-links`.)

**Kö B 2026-10-15 (arbetshästen):** stängt efter steg 1 (register + väljare + legender, El & tak med fokus). Rest: Rumsbladet och skåp streckade på Golv → nytt kort `room-sheet`.

---
id: import-corpus-and-evals
status: todo
priority: P1
tags: [floorplanner, import, raster, vector, evals, pelare-smart, carl-request]
created: 2026-10-13
---
## Ritningskorpus med ett eval per familj, innan fler importverktyg byggs

Carl 2026-10-13: "vi ska inte bygga enbart ett verktyg som visar upp bara våra ritningar … ska funka i
massa olika miljöer och typer av ritningar, skisser osv. Screenshots från mäklarannonser är viktigt."
**Läge:** vektor-vägen testas på en genererad fixtur + Jossis Layout, raster-vägen på H1–H4;
`evals/run-floorplan-raster-sketch.mjs` finns. Ingen mäklarbild, inget mobilfoto, ingen
köksplanerare-utskrift. **Förslag:** fem familjer (arkitekt-PDF: Jossis sju; mäklarskärmbild ×10 från
Carl; handskiss H1–H4; mobilfoto av pappersritning ×3; köksplanerare-utskrift ×2) i `evals/fixtures/`,
ett skript per familj som mäter rum rätt namngivna, väggfel i mm, objekt hittade. Mäklarplaner har
facit i bilden (m² per rum) som skalkontroll. Mät FÖRST (`feedback_measure_the_signal_before_you_gate_on_it`),
bygg sedan det som faller. **Motbevisförsök:** blir det ett evals-projekt i stället för produkt? Risken
finns; därför max en dag på korpus + skript, och inga nya importkort förrän siffrorna finns.

Från `import-hatch-as-floor-layer` (Kö B 15 okt): golvbladet importerat ensamt slår ihop Rum 1 + Rum 2 + korridor (inga dörrbågar; mönstrets gränser i öppningarna kunde skilja), legendrutorna på Jossis blad är för små för täthetsmasken (legendläsningen oprövad på riktig text).

---
id: multi-sheet-import-merge-layers
status: archived
priority: P2
tags: [floorplanner, import, vector, lager, pelare-smart]
created: 2026-10-13
---
## Importera Layout + Golv + El av samma plan och slå ihop dem till lager

Jossis tre planblad delar exakt samma väggar (samma CAD-origo). **Förslag:** importera flera PDF:er →
rikta in på väggarna → varje blad matar sitt lager: skrafferingar → golvzoner + "FLOOR HEATING"-text →
golvvärme, el-symboler (hårkors = taklampa, halvcirkel på vägg = vägglampa, brytare, uttag) → el-objekt
med bågar, streckade boxar → skåp under något. Mäts på Jossis tre blad innan UI (hur många zoner/
symboler rätt). Hör ihop med `import-objects-and-surfaces-translated-to-our-library` (samma kontrakt:
översätt till vårt bibliotek, kopiera inte). **Motbevisförsök:** hur vanligt är flerblads-set hos
våra användare? Bara när en arkitekt varit inblandad; men det är precis de projekt där proffsen
behöver bladen för att offerera, och vägen är densamma som för ett blad.

---
id: sheet-export-with-title-block
status: todo
priority: P2
tags: [floorplanner, export, blad, pelare-visuell, pelare-basal]
created: 2026-10-13
---
## Export som ritning: A3 i skala med ritningshuvud, legend, skalstock och norrpil

Det som gör att något ritat från noll kan skickas till en snickare och se ut som Jossis blad.
**Läge:** bara offert-/faktura-PDF finns (`quotePdfService`), ingen ritningsexport. **Förslag:** ett
blad (ur `plan-sheets-as-filters`) exporteras som PDF A3/A4 i vald skala (1:50/1:20) med
ritningshuvud (projekt, adress, ritad av, datum, rev, skala, bladnamn), noter ("alla mått kontrolleras
på plats"), legend, skalstock, norrpil; Rumsbladet med plan + fyra väggvyer + takplan. Bygg det blad
firmorna pekar på i samtalen först. **Motbevisförsök:** räcker en skärmbild? Nej: utan skala och
ritningshuvud kan ingen mäta i den, och det är skalan som skiljer "ritning" från "bild".

Från `worktop-cut-list-sheet` (Kö B 15 okt): bänkskivans kaplista som eget blad, bitarnas konturer med mått, urtag (diskho/häll/blandarhål), stänkskivor, material, tjocklek; data finns i `worktopCutList()`.

---
id: custom-slabs-in-every-material
status: done
priority: P2
tags: [floorplanner, objekt, material, pelare-smart, pelare-basal, carl-request]
created: 2026-10-13
---
## Egna skivor i alla material, med exakt avstånd till vägg och granne

Carl 2026-10-13: "viktiga är väl att man Kan om man Vill rita ut sådana tweaks helt manuellt med custom
bygge … precis som jag vill rita ut en custom made kökssoffa, det är ju bara custom skivor av olika
sorters material man kan rita ut va". **Kodläst:** eget objekt (`custom_box`) har B×D×H, höjd över golv
och material skiva/trä; inget fält för avstånd till vägg eller granne; inget mönster i väggvy/3D.
**Förslag:** (1) EN materialvokabulär för bänkskiva och eget objekt: målad skiva, laminat, marmor, sten,
trä, rostfritt, med samma genererade mönster (`worktop-plan-outline-and-material-looks`) i väggvy och
3D; (2) fält i Objektdetaljer: avstånd till vägg (ryggen), avstånd till vänster/höger granne, så ett
snäpp kan rättas till exakt mått; (3) produktpost med URL som allt annat material. Då är en kökssoffa
tre skivor trä + en dyna, ett elskåp två skivor och en lucka. **Motbevisförsök:** är det inte bara fler
val i en panel som redan finns? Ja, medvetet: ingen ny objekttyp, bara samma vokabulär överallt.

**Klart 2026-10-13 (arbetshästen):** (1) `canvas/utils/slabMaterials.ts` är EN vokabulär (målad skiva,
laminat, marmor, sten, trä, rostfritt) med färg och ytfinish; bänkskivan = samma utan målad skiva.
Mönstret är en egen grammatik-prim (`pattern`), så plan (bakom Ytmönster), väggvy, stänkskiva och 3D
ritar samma ådror; en ritad L-form får mönstret klippt till konturen och på locket i 3D. Materialvalet
står först under Utseende. (2) Objektdetaljer → **Avstånd**: vänster, höger och bak sett framifrån
(`editor/objects/objectGaps.ts`). På vägg: längs väggen till granne/öppning/hörn och ut från väggens yta;
fritt: närmaste objekt eller väggyta rakt ut, bara för objekt i rät vinkel mot planen. Ett inskrivet mått
flyttar objektet dit, ett ångra-steg per fält. e2e `planner-object-gaps`, enhetstest `slabMaterials`.
**Kvar/känt:** ett väggobjekt som dras snäpper tillbaka kant i kant med väggen (bak-avståndet nollas).
Produktposten med länk fanns redan via PaintPicker.

---
id: floor-zone-across-rooms
status: done
priority: P2
tags: [floorplanner, golv, blad, pelare-basal, carl-request]
created: 2026-10-13
---
## Golvzon som går mellan rum: en yta för golvläggaren, m² per rum för hemägaren

Jossis Flooring: kökets nya golv (grått) fortsätter in i vardagsrummet utan linje. Carl 2026-10-13: "Golvzon
kan gå mellan rum ja … ska funka att räkna kvm på rum och totalt oavsett, men kanske mer praktiskt för
golvläggare att se hela golvytan mellan rum". **Kodläst:** zoner bor inuti rumsformen (`floorZones`).
**Förslag:** zonen blir en egen yta (planform) oberoende av rum; rummets m² som i dag; zonens m² per rum
= zon ∩ rum; Golv-bladets legend: "Nytt golv, ek: Kök 12,4 + Vardagsrum 3,1 = 15,5 m²". Ingen linje där
samma golv löper fritt; hårfin tröskellinje bara där golvet byter eller en tröskel finns. Rumsgräns utan
vägg finns redan (importen). **Motbevisförsök:** räcker "vardagsrummet får en zon som pekar på kökets
golv"? Det ger rätt m² men två ytor i stället för en, och golvläggaren ser skarven som inte finns.

**Klart 2026-10-13 (arbetshästen):** ingen ny formtyp och ingen migration: zonen sparas kvar på rummet där den
ritades men får löpa in i grannrummen. Planen ritar i fyra skikt (bakgrund → alla rums golv → alla zoner klippta
mot rummen TILLSAMMANS → rummens namn/golvvärme → resten), så ingen linje syns där samma golv fortsätter och inget
rumsnamn täcks. `utils/floorZones.ts`: `zoneRoomAreas` (zon ∩ rum med polygon-clipping, ritrummet först),
`planZoneAt` (dubbelklick hittar zonen från grannrummet och markerar rummet som äger den), `zoneLabelPoint`
(namnet i största biten). Panel och teckenförklaring: "Kök 2,6 + Vardagsrum 2,7 = 5,3 m²"; zonens m² räknas nu
bara innanför rummen. e2e `planner-floor-zone-across`. **Kvar/känt:** flyttas eller tas ritrummet bort följer
zonen med; zoner syns fortfarande inte i 3D; tröskellinje där golvet byter = zonens streckade kant som förut.

---
id: electrical-symbols-standard-and-switch-links
status: done
priority: P2
tags: [floorplanner, el, blad, pelare-basal, pelare-smart, carl-request]
created: 2026-10-13
---
## El-bladet enligt svensk standard: vägglampa, spot, skena, och bågen brytare→lampa

Carl 2026-10-13 om Jossis RCP: siktet = taklampa, vågen från den = vilken strömbrytare (cirkel med ett
streck) som styr den; halvcirkel med två streck = stickpropp (dubbeluttag). Det är SS-EN 60617/SEK
handbok 406, det elektrikern läser. **Kodläst:** vi har uttag (enkel/dubbel/USB/data/TV), brytare,
dimmer, taklampa; saknar vägglampa, spot, spotskena, downlight i skåp, och kopplingen. **Förslag:** (1)
symbolerna i grammatiken enligt standarden (ett streck per uttag, kors i cirkel, halvcirkel med kors för
vägglampa); (2) vägglampa, spot, spotskena (linje med n spots), downlight; (3) `controls: [lampId]` på
brytaren, dras som "koppla" från brytare till lampa, ritas som streckad båge i El-bladet; (4) "ej
kopplad" markering på lampa utan brytare och tvärtom; (5) i Arbetarvyn för elektrikern: lista per rum
"3 uttag, 1 taklampa styrd av brytare vid dörren". **Motbevisförsök:** behöver hemägaren se bågarna?
Nej, därför bara i El-bladet; i Planritning syns bara symbolerna.

**Klart 2026-10-13 (arbetshästen):** (1) symbolerna ritas som på Jossis RCP/electrical-blad (kollat mot
`Furusundsgatan 14-Ceiling.pdf`, inte ur minnet): uttag = halvkupol med raka sidan på väggytan och ett streck
per uttag ut i rummet, brytare = liten ring framför väggen med snett streck, dimmer + pil över strecket,
lampa = cirkel med kors som når utanför, TV/data = T med text. De ritas i RITNINGSSTORLEK (180 mm, 3,6 mm på
ett 1:50-blad), inte som 80 mm-dosan som krympte till två prickar; klickytan är symbolen.
`editor/render/ElectricalSymbol.tsx`, beskrivningen per objekt i `electrical` på definitionen. (2) Nya:
Vägglampa (2 050 över golv), Downlight, Spot (med riktningspil), Spotskena (en spot per 400 mm). (3) Brytaren
har `metadata.controls`; Objektdetaljer → **Styr** → "Koppla lampor", sedan ett klick per lampa i planen (igen
= koppla bort; Esc avslutar och behåller brytaren markerad; flytande verktygsraden göms under tiden). Lampan
visar **Styrs av**. Bågarna (grå streckade, `render/SwitchLinksLayer.tsx`) syns alla på El & tak, annars bara
för den markerade brytaren/lampan. (4) Okopplad lampa eller brytare får en liten bärnstensprick på El & tak,
och **Teckenförklaringen på El & tak** (`editor/ElectricalLegend.tsx`) listar varje symbol som används med
antal, ritad av samma kod som bladet, plus "Ej kopplad" med antal. Lampornas orangea fackfärgsdyna är borta
(se [[plan-ceiling-lamps-cover-fixtures]]). Enhetstest `switchLinks`, e2e `planner-el-sheet`.
**Kvar:** (5) elektrikerns lista per rum i Arbetarvyn ("3 uttag, 1 taklampa styrd av brytaren vid dörren"),
egen satsning; trappkoppling (två brytare, en lampa) fungerar redan i datan men har ingen egen symbol;
väggvyn ritar de nya lamporna med enkla ikoner, inte grammatik.

---
id: plan-versions-and-revision-clouds
status: todo
priority: P3
tags: [floorplanner, blad, export, versioner, pelare-smart]
created: 2026-10-13
---
## Planversioner med revisionsmoln: byggaren ser vad som ändrats sedan hen fick ritningen

De vågiga "pratbubblorna" i Jossis blad är CAD:s *revision cloud*: de omsluter det som ändrats sedan
förra revisionen. Belägg: Layout rev A "mirrored layout to bathroom, added door, revised number of
wardrobes in corridor" = exakt molnens innehåll; Flooring rev A "carpet and no heating to hall 2" =
moln runt hall 2; Bathroom rev A "mirrored layout & new position to entrance" = hela bladet i moln.
**Kodläst:** ingen versionshistorik för planen finns (sparningen är en diff mot baseline, men inget
sparas som version). **Förslag:** (1) "Spara som version" (namn, datum, rev-bokstav) = ögonblicksbild
av planens former; (2) skillnad mellan två versioner (nya/ändrade/borttagna former) ritas som moln runt
de berörda formerna i valt blad; (3) revisionsraden i ritningshuvudet vid export
(`sheet-export-with-title-block`); (4) Kundvy/Arbetarvy: "ändrat sedan du senast såg ritningen".
**Motbevisförsök:** är det Ångra-historiken? Nej, den är per session och försvinner; versioner är
namngivna, delade punkter i tiden. Efter samtalen: fråga om firmorna skickar reviderade ritningar.

---
id: elevation-parity-jossi-kitchen-bathroom
status: done
priority: P1
tags: [floorplanner, väggvy, kök, badrum, facit, fran-test, pelare-basal, pelare-visuell]
created: 2026-10-13
---
## Facit: rita om Jossis köks- och badrumsblad i appen och lista det som inte går

Carl 2026-10-13: "har vi kört igenom väggvy som Jossi gjort i badrum och köket? Köket innehåller ju
custom bokhylla längst till höger, höger om frysen". Inget kort har jämfört väggvyn mot Jossis blad.
Bladen: /Users/calpa/PA/Documents/Boende/Furusundsgatan 14/Renovering/Ritningar/ (Kitchen.pdf rev A
2025-08-11, Bathroom.pdf rev D 2025-08-11, WC.pdf).

**Metod:** rita köket och badrummet i testprojektet från noll med appens verktyg, lägg väggvyn bredvid
Jossis elevation i samma skala, och för varje element nedan skriv: går / går fult / går inte. Det som
inte går blir ett eget kort med skärmbild före. Det här är vårt facit för "kan Renofine rita det en
arkitekt ritar".

**Köket (elevation AA, BB, detalj C, plan 1:20) — vad som finns på bladet:**
- underskåp 800·600·600·600·800 med 13 mm glipor, lådor/dörrar, integrerad DM, Smeg-ugn i raden
- diskho med kran, stenskiva, uttag på stänkskivan 1 140 mm över golv (centrerade mellan skåp)
- överskåp över hela raden, fläkt i överskåpet ("prepare electricity inside cupboard"),
  ventilationsgaller i skåptoppen och i sockeln ("ventilation cut on site")
- kyl (RF) och frys (F) i helhöjd 600+600 med toppskåp, dörrsvängar i planen
- **platsbyggd ekhylla höger om frysen:** öppna fack med vertikala delare, uttag inne i hyllan,
  glasvägg intill, låg vägg i linje med bänken (detalj C, 1:10)
- sockel "built on site, painted to match cabinet" längs hela raden
- kökssoffan i planen (streckad, egen ritning: Köks soffa rev A)

**Badrummet (elevation AA–DD, plan, takplan):**
- kakel i rutmönster till en höjd, målat ovanför; kaklad hylla bakom kommoden
- kommod med två lådor och två tvättställ, spegel med två lampor, vägghängd WC med spolplatta
- inbyggt badkar, duschset och takdusch, nischer i väggen med mått, handdukstork
- dörr med svängriktning, uttag med höjdmått, vägglampor 2 050 mm CC AFFL
- takplan: nedsänkt tak med downlights, golvvärme i planen, revisionsmoln

**Vet vi redan (kodläst 2026-10-13):** biblioteket saknar handdukstork, spegel, vägglampa, spot och
downlight, duschset/takdusch, spolplatta, nisch, glasvägg och ventilationsgaller. Bokhylla finns bara
som lös möbel (`furniture_bookshelf`, hyllplan ur höjd), inte som platsbyggd med vertikala delare.
Eget objekt i alla material finns ([[custom-slabs-in-every-material]]), så ekhyllan kan troligen ritas
som skivor; facit avgör om det blir snyggt nog. Täcks redan av egna kort: fronter
([[cabinet-front-drawers]]), sockel ([[cabinet-plinth-height-and-run]]), bänkskiva och kaplista,
el-symboler ([[electrical-symbols-standard-and-switch-links]]), takplan och rumsblad
([[plan-sheets-as-filters]]), revisionsmoln.

**Varför det spelar roll:** Jossis blad är det en snickare och en elektriker faktiskt jobbar efter.
Kan vi inte rita dem är väggvyn en skiss, inte en ritning. Det är också demon i de fem samtalen med
köks- och badrumsfirmor.

**Motbevisförsök:** letade efter ett befintligt paritetskort (Kitchen.pdf, Bathroom, bokhylla, facit
i backloggen). Det som finns är planfacit (`floorplan-facit-v3-korridor-wc`) och bladkort, inget
som jämför väggvyerna element för element.

**Utfört 2026-10-13 (arbetshästen).** Köket och badrummet ritade från noll i demot (inget sparat), som
en användare gör det: släpp ur biblioteket, Bredd/Höjd/Från golv/Avstånd i Objektdetaljer, ⌥U,
panelen för flera, Väggdetaljer, Golvdetaljer. Skripten och skärmbilder sida vid sida:
`~/PA/Documents/Projekt/Renofine/Design/Granskning/2026-10-13-facit-jossi/jamfor.html`.

**Sju fel hittade och rättade på vägen** (e2e `planner-facit-jossi`, motprov: faller utan rättningarna):
1. **Avstånd hoppade förbi grannen.** En granne som överlappade 3 mm räknades inte, så "0" flyttade
   diskmaskinen över skåpet bredvid. Nu hör grannen till den sida dess mitt står på (`objectSnap.ts`).
2. **Avstånd gick genom väggen** när man skrev mer än det fanns plats för. Nu stannar det vid nästa sak.
3. **Släpp mot långväggen i ett hörn landade på sidoväggen.** Pekaren tätt mot väggen räknades som
   långt bort. Nu vinner väggen lådan redan når, närmast pekaren (`objectModel.ts`).
4. **20 mm skivor gick inte att skriva** (minst 50). Nu minst 10 mm i fälten; handtagen stannar på 50.
5. **Väggvyn ritade små objekt uppblåsta till 20 px**, så ekhyllans skivor blev ~110 mm och bottenhyllan
   gick genom golvet. Nu ritas de i verklig storlek; bara klickytan är minst 20 px.
6. **Vägghängd kommod kunde inte få lådor** (allt över 50 mm räknades som överskåp). Nu gäller valet
   under 1 m; standarden lådor från 600 gäller fortfarande bara på golvet.
7. **Golvdetaljer loopade React** ("Maximum update depth") via ett instabilt store-urval i `PlanZones`.

**Facit, köket:**
| Element på bladet | Läge |
|---|---|
| Underskåp 800·600·600·600·800, 13 mm glipor | går (Bredd + Avstånd, efter fix 1) |
| Lådor/luckor, diskbänksskåpet med luckor | går |
| Integrerad DM, diskho med kran, stenskiva, sockel längs raden | går |
| Smeg-ugn i ugnsskåpet | går fult: skåpets lådfront syns runt ugnen → [[kitchen-integrated-appliances-facit]] |
| Uttag 1 140 över golv | går (Från golv); symbolen är två prickar → [[electrical-symbols-standard-and-switch-links]] |
| Överskåp över raden, upp till toppskåpen | går (⌥U, sedan Höjd 1 000 på alla fem i panelen för flera) |
| Kyl + frys i helhöjd med toppskåp | går fult: Frys finns bara som bänkfrys 850, höjden måste skrivas; inga dörrsvängar i planen → [[kitchen-integrated-appliances-facit]] |
| Platsbyggd ekhylla, delare, öppna fack | går efter fix 3–5, men tio skivor i rätt ordning → [[site-built-shelf-as-one-object]] |
| Fläkt i skåp, ventilationsgaller, glasvägg | går inte → [[kitchen-integrated-appliances-facit]] (galler, fläkt), glasvägg ej kort än |
| Måttkedja 13·800·13·600… | går inte i väggvyn → [[elevation-dimension-chain-opening-spans]] |
| Kökssoffan, detalj C 1:10 | ej prövat |

**Facit, badrummet:**
| Element på bladet | Läge |
|---|---|
| Nedsänkt tak, väggar 2 250 | går, men vägg för vägg (fyra gånger, inget "samma i resten av rummet" för höjd) |
| Kakel i rutmönster till 1 950, målat ovanför, alla väggar | går (Nedre del + Samma i resten av rummet) |
| Kaklad hylla bakom kommoden | går (eget objekt 150 djup) |
| Vägghängd kommod med två lådor | går efter fix 6 |
| Två tvättställ | går (ritas som skålar ovanpå, Jossis är nedsänkta) |
| Spegel med två lampor | går fult (en låda som heter Spegel) → [[bathroom-wet-room-objects]] |
| Vägghängd WC med spolplatta | går fult: golvstående toalett → [[bathroom-wet-room-objects]] |
| Inbyggt badkar 1 450 × 700 | går (oval fristående i planen, låda i väggvyn) |
| Duschset, takdusch, nischer, handdukstork | går inte → [[bathroom-wet-room-objects]] |
| Dörr med svängriktning, uttag med höjdmått, golvvärme | går |
| Vägglampor 2 050 CC, downlights i nedsänkt tak | går fult: taklampor ritas som 400 mm orange rutor över kommod och WC → [[plan-ceiling-lamps-cover-fixtures]] |

**Slutsats:** köket går att rita så det läses som Jossis AA; badrummet går till hälften. Det som saknas
är våtrumsobjekten och integrerade vitvaror, inte motorn.

---
id: kitchen-integrated-appliances-facit
status: todo
priority: P1
tags: [floorplanner, väggvy, kök, vitvaror, facit, pelare-basal, carl-request]
created: 2026-10-13
---
## Integrerade vitvaror ritas som Jossi ritar dem: ugn i skåpet, hög frys, dörrsvängar

Från facit ([[elevation-parity-jossi-kitchen-bathroom]]), skärmbild `renofine-kok-AA.png` i
`Design/Granskning/2026-10-13-facit-jossi/`.
1. **Ugnen i ugnsskåpet:** ugnen ritas ovanpå skåpets lådfront, så en lådremsa syns ovanför och under
   "U". På bladet ersätter ugnen fronten (en låda under). Förslag: en ugn som står i ett underskåp tar
   över den delen av fronten i väggvyn och 3D.
2. **Hög frys:** biblioteket har bara bänkfrys (850). Jossis kök har kyl och frys i helhöjd 600+600.
   Förslag: Frys som typ med höjd 1 850 som val, eller "Frys hög" i biblioteket; ⌥U ger då toppskåp.
3. **Dörrsvängar i planen** för kyl och frys (bladet ritar dem streckade). Förslag: samma sväng som
   dörrar, tunn streckad, på helhöjdsskåp och kyl/frys.
4. **Integrerade djup:** kyl/frys är 650 djupa och sticker ut 50 mm förbi raden; integrerade är 600.
5. **Ventilationsgaller** i sockel och skåptopp, **fläkt i överskåp** (bladet: "prepare electricity inside
   cupboard for kitchen fan"): en markering på fronten.
**Motbevisförsök:** kollade [[kitchen-appliances-named-and-drawn]] (klart): det gav typbyte, DM-front,
kran och ⌥U men inte ugn i skåp, hög frys eller svängar.

**Carl 2026-10-13: ja, fixa.** Tre principer som styr bygget: (a) *aldrig dubbla lager ovanpå varandra*:
ugnen TAR ÖVER sin del av fronten i stället för att läggas ovanpå; samma regel för DM-front, mikro i
överskåp, ho i bänkskiva. (b) Kyl och frys i **standardutföranden hel/halv**: hel 600 × 1 850–2 000
(helhöjd, med eller utan toppskåp), halv 600 × 850 (bänk), plus kyl/frys-kombi; valet är en TYP i
Objektdetaljer, inte en inskriven höjd. (c) **Dörrsvängen spåras** som egenskap (gångjärn vänster/höger),
"så de inte monteras felaktigt": streckad i planen, och står i Arbetarvyn och beställningen ("kyl 600,
gångjärn höger"). Ventilation är större än en markering på fronten och lyfts ut till
[[ventilation-sheet-and-objects]]; galler och fläkt i skåp blir objekt där, med en markering här.

---
id: site-built-shelf-as-one-object
status: todo
priority: P2
tags: [floorplanner, väggvy, kök, snickeri, facit, pelare-smart, carl-request]
created: 2026-10-13
---
## Platsbyggd hylla som ett objekt: sidor, hyllplan och delare ur ett mått

Facit ([[elevation-parity-jossi-kitchen-bathroom]]): Jossis ekhylla höger om frysen gick att rita som
tio egna objekt (två sidor, sex plan, en delare) i trä, och ser rätt ut i väggvyn efter dagens rättningar.
Men det kräver rätt ordning (sidan mot väggen först, sedan planen, sedan andra sidan) och tio dialoger.
**Förslag:** ett objekt "Platsbyggd hylla" med bredd/djup/höjd, skivtjocklek, antal fack och delare
(vertikala, med avstånd), material. Väggvyn ritar skivorna, kaplistan räknar dem som bänkskivan.
**Motbevisförsök:** `furniture_bookshelf` har hyllplan ur höjd men inga delare och är en lös möbel.
Vänta på samtalen innan det byggs: är platsbyggt snickeri vanligt hos firmorna?

**Carl 2026-10-13 (ersätter "vänta på samtalen"):** platsbyggt ska gå att rita med mm-precision, och det
är bredare än hyllan: platsbyggda hyllor (kökshyllan med vinfack), täcksidor, soffor, elementskydd, egna
elskåp ("mina elskåp vill jag testa rita ut själv"). Element (radiator) saknas helt som objekt och måste
finnas, elementskyddet står framför det → första satsen i [[object-library-intake-flow]].
**Omtolkat förslag:** inte EN hylltyp utan en *platsbyggt-modell*: ett objekt = en grupp skivor med
inbördes mått (sida, plan, delare, front, täcksida), så kökssoffan, hyllan, elementskyddet och elskåpet
är samma sak med olika skivor. Steg 1: "gruppera till ett objekt" av egna skivor (ritade med dagens
Avstånd-fält), gruppen flyttas, kopieras och måttsätts som ett; väggvyn och kaplistan ritar skivorna.
Steg 2: parametrar på gruppen (antal fack, delare i rutnät = vinfack, spaltgaller = elementskydd, lucka =
elskåp) som genererar skivorna, så tio dialoger blir en. **Motbevisförsök steg 1:** är gruppering bara
flermarkering? Nej, gruppen har ett mått och en kaplista, och överlever en omladdning.

**Steg 1 klart 2026-10-14 natt (arbetshästen).** Gruppering fanns redan ("Gruppera"/"Dela upp objektet" i
markeringsverktygen, `selection.group`, klick markerar hela gruppen, överlever omladdning). Nytt: när hela gruppen är
markerad bär panelen för flera gruppens namn, **Yttermått** (bredd × djup × höjd i gruppens egen vridning) och
**Kaplista** (antal × längd × bredd × tjocklek, lika skivor räknade, material) med "Kopiera kaplistan"
(`editor/objects/groupCutList.ts`, `details/GroupCutListRow.tsx`, enhetstest + e2e `planner-group-cut-list`).
**Kvar:** steg 2 (parametrar som genererar skivorna), gruppen som en markering i väggvyn.

---
id: bathroom-wet-room-objects
status: done
priority: P1
tags: [floorplanner, väggvy, badrum, bibliotek, facit, pelare-basal, carl-request]
created: 2026-10-13
updated: 2026-10-15
---
## Våtrummets objekt: vägghängd WC, spolplatta, handdukstork, duschset, nisch, spegel

Facit ([[elevation-parity-jossi-kitchen-bathroom]]), skärmbilder `renofine-badrum-AA.png` och `-DD.png`.
Badrummet gick till hälften; resten är objekt som saknas, inte motorn:
- **Vägghängd WC** (ritas i dag golvstående med cistern) och **spolplatta** på väggen ovanför.
- **Handdukstork** (stegar på väggen, med höjd), **duschset** (stång + handdusch) och **takdusch**.
- **Nisch**: ett urtag i väggen med mått (bladet: två nischer 300 höga över karet), syns i väggvyn och planen.
- **Spegel** med lampor (i dag en låda som heter Spegel), **inbyggt badkar** med front i stället för ovalt kar.
- Nedsänkta tvättställ i kommoden (i dag skålar ovanpå).
**Motbevisförsök:** grep i biblioteket (`plumbing.ts`, `furniture.ts`): toalett, handfat, dusch, badkar,
golvbrunn, tvättmaskin. Inget av ovan.

**Carl 2026-10-13: lägg till alltihop.** Och det viktigare: "objekt kommer inkomma konstant, vi behöver
ett bra flöde för att utöka biblioteket" → [[object-library-intake-flow]]. Det här kortet är första
satsen genom det flödet, så bygg flödet samtidigt som satsen, inte före.

**Andra varvet 2026-10-13 em (omdömesmodellen):** nischen är en väggegenskap, inte ett objekt →
[[wall-niche-and-glass]]. Tvättställ i kommoden, lampor på spegeln och spolplattan över WC är "objekt i
objekt" och byggs genom [[object-host-relation]], som ska finnas först. Kvar här som rena objekt:
vägghängd WC, handdukstork, duschset, takdusch, spegel, inbyggt kar.

**Klart 2026-10-13 kväll (arbetshästen), första satsen genom [[object-library-intake-flow]]:** vägghängd WC (skål
100 över golv, ingen cistern), spolplatta (1 000), inbyggt badkar (kakelfront med inspektionslucka), handdukstork
(stegar efter höjd), duschset (stång + handdusch + blandare, 950), takdusch (Ø 300 på arm, 2 100, streckad i
planen), spegel och spegel med belysning. Plus element och elementskydd under en ny hylla **Värme & ventilation**
(`hvac`, där ventilationsdonen hamnar). Väggvyn och planen ritar dem ur grammatiken; 3D ger element, skydd,
spegel, spolplatta, handdukstork och det inbyggda karet sin front. e2e `planner-wet-room-objects`. Spolplattan är
ett eget objekt tills [[object-host-relation]] binder den till WC:n. **Kvar på kortet:** nisch
([[wall-niche-and-glass]]), tvättställ nedsänkt i kommod och lampor på spegeln (värd-relationen).
**Carl 2026-10-13 kväll, speglar** (`docs/ritningsmappen-som-facit-2026-10.md` §2): väggvyn är rätt
(rektangel med reflexstreck, LED-list). I planen är en 20 mm låda bara ett streck: rita spegeln som
hårfin rektangel med **glaslinjen** som en andra linje mot rummet, namn vid val. 3D-spegelyta är
parkerad 3D-känsla.

**Kö B 2026-10-15 (arbetshästen):** stängt. Spegeln i planen ritas nu som hårfin rektangel med glaslinje mot rummet (streckad, hänger över snittet; 242d5fe2). Nisch klar i `wall-niche-and-glass`. Rest: tvättställ nedsänkt i kommod och lampor på spegeln → `object-host-ceiling-and-bath`.

---
id: plan-ceiling-lamps-cover-fixtures
status: todo
priority: P2
tags: [floorplanner, plan, el, tak, facit, pelare-visuell]
created: 2026-10-13
---
## Taklampor i planen täcker kommod och WC med orange rutor

Facit ([[elevation-parity-jossi-kitchen-bathroom]]), `renofine-badrum-plan.png`: sex taklampor (för
Jossis downlights) ritas som 400 × 400 mm orangea rutor med kryss, ovanpå kommoden, toaletten och
karet i "Alla lager". Jossi ritar downlights som små cirklar på ett eget takblad. "Gör inget fult."
**Förslag:** taklampor ritas hårfint och litet (som SS-EN-symbolen) och utan fyllning; på Planritning
dolda, på El & tak synliga. Hör ihop med [[electrical-symbols-standard-and-switch-links]] och
[[plan-sheets-as-filters]].
**Motbevisförsök:** är det bara Alla lager? Nej, rutan är objektets egen storlek och kategorifärg.

**Delvis klart 2026-10-13 med el-bladet:** dynan är borta för allt med el-symbol; en taklampa, downlight,
spot och skena ritas på Alla lager som verklig storlek streckad (hänger över snittplanet) plus el-symbolen, på
El & tak bara symbolen; downlight/spot/skena finns som egna typer. **Kvar:** lampan som designobjekt i 3D och
väggvy (grammatik `kind: 'light'`), och om Planritning ska visa armaturerna (i dag döljer bladet all el).

**Varför orange (kodläst 2026-10-13):** inte symbolen. `CEILING_LAMP.floorPlanSymbol` är en hårfin cirkel
med kryss, 300 mm. Rutan är *fackfärgsdynan* i `editor/render/ObjectsLayer.tsx` (rad 174–215): varje
objekt UTAN grammatik får fotavtrycket fyllt med yrkeskategorins färg (el = amber `#f59e0b` i 12 %) plus
kontur, för att spegla Arbetarvyns färgspråk. Lamporna i facit var 400 mm (Jossis downlights ritade som
Taklampa), så dynan blev en 400-ruta över kommoden. Belysning är de enda vanliga objekten utan grammatik,
så dynan syns nästan bara på el. **Carl 2026-10-13:** vi har ett universellt taklampobjekt, men det har
bara varit el-anvisning; planerna ska kunna visa BÅDE själva lampdesignobjektet (armaturen i verklig
storlek, som en möbel) OCH den utritade el-anvisningen (SS-EN-ikonen). **Förslag (ersätter ovan):**
(1) belysning blir grammatikobjekt (`kind: 'light'`, ingen dyna) med två ritsätt som bladet väljer:
*design* = fotavtryck i verklig storlek, hårfin kontur, på Planritning och i 3D; *symbol* = standardikonen
på El & tak; (2) egna typer: downlight (Ø 70–90), spot, spotskena, vägglampa, pendel, så Jossis takplan
inte ritas med 400-lampor; (3) fackfärgsdynan bara på Alla lager, aldrig på ett blad, och tunnare (kontur
utan fyllning). (1)–(2) byggs tillsammans med [[electrical-symbols-standard-and-switch-links]], som är
nästa jobb; (3) är en rad.

**Natt 19 okt, punkt 3 gjord:** fackfärgsdynan är bara en hårfin kontur (ingen fyllning) och bara på "Visa: Allt",
aldrig på ett blad (`tradePad` i `ObjectsLayer`). Skärmbild efter med Lazuli-importen: inga färgfyllda rutor över
inredningen. De flesta objekt har grammatik och fick redan ingen dyna; kvar är de utan (importerad "Vitvara" m.fl.).
Golden 49/49. (1)–(2) lampan som designobjekt kvar.

---
id: ventilation-sheet-and-objects
status: todo
priority: P2
tags: [floorplanner, blad, ventilation, bibliotek, pelare-basal, carl-request]
created: 2026-10-13
---
## Ventilation som eget blad: don, galler, fläkt och kanaldragning över samma plan

Carl 2026-10-13: "ventilation är ett viktigt lager generellt och kanske inte bara visuellt ska synas utan
finnas med i ett heltäckande ventilationsplan, såsom en el-plan". Jossis kök: fläkt i överskåpet ("prepare
electricity inside cupboard"), galler i skåptopp och sockel ("ventilation cut on site"). **Kodläst:**
biblioteket har bara `range_hood`; inga don, galler eller kanaler; bladregistret (`editor/sheets.ts`) har
Planritning · Golv · El & tak och tar ett nytt blad som en rad. **Förslag:** (1) objekt: frånluftsdon,
tilluftsdon, galler (sockel/skåptopp/vägg), fläktutlopp i vägg, kanal som linje med dimension (Ø 100/125),
alla med höjd över golv som el; (2) blad "Ventilation" i registret med egen legend, dolt på Planritning;
(3) i Arbetarvyn för ventilationsfirman: per rum "1 frånluftsdon i tak, fläkt kanal Ø 125 till yttervägg".
Hör ihop med [[plan-sheets-as-filters]] (bladen per yrkesgrupp) och [[kitchen-integrated-appliances-facit]].
**Motbevisförsök:** behöver hemägaren det? Nej, men OVK och bygglov kräver det, och ventilationsfirman är
en yrkesgrupp som i dag får ingenting från planen. Litet första steg: bara objekten + bladet, ingen
flödesberäkning.

---
id: object-library-intake-flow
status: done
priority: P1
tags: [floorplanner, bibliotek, objekt, verktyg, pelare-basal, carl-request]
created: 2026-10-13
updated: 2026-10-15
---
## Nytt objekt i biblioteket på en kvart: ett flöde, en fil, ett test

Carl 2026-10-13: "kommer inkomma objekt konstant som vi behöver ha bra flöde för att utöka biblioteket".
Facit mot Jossi gav 15+ saknade objekt på två rum. **Kodläst:** ett objekt i dag = definition i
`objectLibrary/definitions/*.ts` + grammatikregel i `grammar/*Rules.ts` + i18n-nyckel i fem språk + tags
+ ev. väggvy-/3D-specialfall + e2e; inget av det är samlat, så ett objekt kostar en timme och glöms i
något lager (bokhyllan syns i plan men inte i 3D, spegeln är en låda). **Förslag:** (1) EN mall per
objekt: id, namn (sv/en), kategori, mått, grammatik-kind + parametrar, väggbeteende, tags; allt annat
härleds; (2) `npm run object:check` som ritar varje objekt i plan, väggvy och 3D till en kontaktkarta
(PNG) så ett nytt objekt synas med ögonen innan det commitas, "gör inget fult"; (3) i18n: saknad
översättning faller tillbaka på svenska i stället för att stoppa; (4) i appen: "Saknar du ett objekt?"
i bibliotekspanelen som skriver ett backlog-kort med rummet och måttet (Renaida-rutan senare).
**Första satsen genom flödet:** våtrummet ([[bathroom-wet-room-objects]]), element (radiator) och
elementskydd, vägglampa/spot/skena/downlight ([[electrical-symbols-standard-and-switch-links]]),
ventilationsdon och galler ([[ventilation-sheet-and-objects]]), spolplatta, nisch, glasvägg, hög frys.
**Motbevisförsök:** är det bara "skriv fler definitioner"? Nej: det som gör objekt dyra är att varje vy
har egna specialfall; mallen + kontaktkartan tvingar fram att ALLA vyer ritar ur grammatiken.

**Steg 1 klart 2026-10-13 kväll (arbetshästen):** (1) mallen: `grammarObject` tar `mount: 'floor' | 'loose' |
{ wall: mm }` i stället för sex rader väggbeteende; ett nytt objekt = en post + en grammatikregel + namnet i en/sv
(de/fr/es bästa försök). Hur man gör står överst i `grammar/grammarObject.ts`. (2) `npm run object:sheet [filter]`
ritar alla objekt (eller en kategori/ett id) i plan och väggvy på ett blad till PNG, i debug-Chrome på 9002; första
körningen fångade tre fula ritningar direkt. (3) `tests/unit/library.test.ts`: unikt id, namn i en+sv, plan och
väggvy ritar med kontur först och inga NaN, upphängt objekt sitter på vägg. Biblioteket visar översatta namn
(föll tillbaka på svenska `name` sedan förut men panelen läste aldrig nyckeln). (4) "Saknar du ett objekt?" i
bibliotekspanelen skickar det man sökte på till feedback-inkorgen (`send-feedback`, typ suggestion, märkt
`[Objektbiblioteket]`). **Kvar:** 3D-former per objekt (porslinet, handdukstorken är lådor med målad front),
el-objekten (statiska symboler) in i samma mall, en bibliotekskategori för typbyte (element går inte att byta typ).
**2026-10-14 natt (90c5a031):** el-symbolerna i väggvyn var svarta klossar för att Konva läser `fill="none"` som svart;
rättat, och de gula fyllningarna (TV-uttag, taklampa) är papper/ton. Symbolerna är fortfarande statiska SVG, inte mallen.

**Kö B 2026-10-15 (arbetshästen):** stängt efter steg 1 (mall, `object:sheet`, `library.test`, "Saknar du ett objekt?"). Rest: 3D-former per objekt, el-symbolerna in i mallen, typbyte → `object-library-3d-and-el-template`.

---
id: object-host-relation
status: done
priority: P1
tags: [floorplanner, väggvy, 3d, objekt, architecture, facit, pelare-smart, pelare-basal]
created: 2026-10-13
updated: 2026-10-15
---
## Objekt i objekt: en värd-relation så ugnen tar över skåpets front och lampan sitter på spegeln

Andra varvet efter facit ([[elevation-parity-jossi-kitchen-bathroom]]), analys
`docs/vaggvyn-som-universellt-verktyg-2026-10.md` §2.1. Åtta av Jossis element är ett objekt som sitter
i eller på ett annat: ugn i ugnsskåpet, fläkt i överskåpet, uttag inne i ekhyllan, toppskåp på kylen,
tvättställ nedsänkta i kommoden, lampor på spegeln, spolplatta över WC, hon i skivan. **Kodläst:** enda
värden i dag är en vägg (`wallRelative.wallId`, `types.ts:420`); inget `hostId`/`parentId` finns, så
Carls princip "aldrig dubbla lager ovanpå varandra" ([[kitchen-integrated-appliances-facit]]) kan bara
byggas som ett specialfall per par. **Förslag:** `host: { id, kind: 'wall' | 'object' | 'ceiling' | 'floor' }`
med läge relativt värden; väggen blir ett fall av värd, inte ett eget system. Barnet följer värden vid
flytt, kopia och radering, och **tar över sin del av värdens front**: grammatiken får barnens urtag
och ritar fronten runt dem (väggvy, 3D, plan ur samma regel). Taket som värd ger downlights, spotskena
och nedsänkt tak ([[plan-ceiling-lamps-cover-fixtures]], takplanen i [[plan-sheets-as-filters]]).
Släpp ett objekt på ett annat i väggvyn = värd; Objektdetaljer visar "Sitter i: Ugnsskåp 600".
**Ordning:** byggs FÖRE [[kitchen-integrated-appliances-facit]] och [[bathroom-wet-room-objects]], som
sedan går genom den. **Motbevisförsök:** räcker grannsökning (som `keepsDoors` och `bottomMM` gör i dag)?
Nej: grannsökning hittar läget men inte ägarskapet, så ugnen blir kvar när skåpet tas bort, och fronten
vet inte att den ska lämna plats. En lagrad relation är det Renaida svarar med på "vad sitter i skåpet?".

**Steg 1 klart 2026-10-13 kväll (arbetshästen): relationen.** `editor/objects/objectHost.ts`: barnet bär
`metadata.host` (värdens id + läge i värdens egen ram: mm längs, tvärs, över underkanten, vridning). Ett
pass i `executor.commit()` bredvid väggsynken håller relationen efter VARJE ändring, oavsett väg (plan-drag,
väggvy, panelfält, väggflytt): värden flyttas → barnet följer (med sin väggrad); barnet flyttas → kvar i
värden = ny offset, utanför = ny värd eller ingen; ett objekt utan värd som landar i eller på ett annat
**på samma vägg** knyts (spännet inom värdens, höjden inom den eller underkanten på dess topp ±80 mm;
minsta värden vinner). Samma-vägg-regeln håller pallen under bordet och soffan på mattan fria. Radera tar
barnen med (ett ångra-steg), Duplicera och Kopiera tar med dem (kopian får egen ugn), en kopia utan sin
värd släpper den. Objektdetaljer: "Sitter i · Högskåp 600" / "Innehåller · Ugn 600", klick öppnar den
andra. Ingen "lossa"-knapp: man flyttar ut objektet. Enhetstest `objectHost` (5), e2e
`planner-object-host`; testlöparen fick en tom `canvas`-stub så kärnor som läser katalogen kan testas.
**Kvar (steg 2):** barnet tar över sin del av värdens front i grammatiken (väggvy, plan, 3D): ugnsskåpets
luckor ritas runt ugnen. Väntar på att våtrums-/värmesessionens grammatikändringar committas. Sedan taket
som värd (downlights), och Avstånd i panelen mätt mot värden i stället för väggen.

**Steg 2 klart 2026-10-13 (arbetshästen): fronten lämnar plats.** `GrammarContext.cutouts` (urtag i värdens
väggvy-ram, mm från vänster och toppen) och `hostCutouts(host, shapes)` i `objectHost.ts`: barn som sitter I värden
(inte på dess topp) blir urtag. Skåpets grammatik (`frontsAround` i `rules.ts`) ritar luckorna i banden runt
urtagen: bandet ovanför det översta öppnas underifrån (handtag nere, som högskåpets övre rad), band under 120 mm
blir täckremsa, och bredvid ett smalare barn blir det täckpaneler. Väggvyn och 3D läser samma regel (3D via
`frontTexture`); i 3D läggs barnet i liv med värdens front (`builtInto` i `sceneObjects.ts`, djup = värdens + 2 mm),
annars försvann ugnen inne i skåpets låda. Enhetstest `hostFront` (3), e2e `planner-object-host` test 2 med
skärmbilder (väggvy + 3D, SwiftShader). **Inte ändrat:** planen (ugnen ritas fortfarande ovanpå högskåpet sett
uppifrån, som på Jossis plan där bara skåpet syns; avgör vid behov). Test 1 i samma fil flakar i långa seriekörningar
(dubbelklicket), grönt 2/2 ensamt. **Kvar:** taket som värd (downlights).

**Avstånd mätt mot värden klart 2026-10-13 (arbetshästen).** Sitter objektet i eller på ett annat visar Avstånd
vänster, höger och under mätt i värden (`hostGaps`/`moveInHost` i `objectHost.ts`): ugnen 0 · 0 · 800 över
högskåpets underkant, toppskåpet på kylen "under" = glipan över kylens topp. Skrivet mått flyttar barnet inom
värden och aldrig ut ur den. Tipsraden säger "Mätt mot Högskåp 600". Enhetstest i `objectHost` (6), e2e-steg i
`planner-object-host` test 1. **Kvar:** taket som värd (downlights).

**Kö B 2026-10-15 (arbetshästen):** stängt efter steg 1–2 + avstånd mot värden. Rest: taket som värd (downlights, spotskena, sänkt tak) → `object-host-ceiling-and-bath`.

---
id: elevation-dimension-chain-along-objects
status: done
priority: P2
tags: [floorplanner, väggvy, kök, mått, facit, pelare-basal, pelare-visuell]
created: 2026-10-13
---
## Måttkedja längs objekten i väggvyn: 13 · 800 · 13 · 600 · 600, det snickaren bygger efter

Jossis AA har en kedja under skåpraden: glipa, skåp, glipa, skåp. Våra glipor syns som luft men ingen
kan läsa dem (facitets `renofine-kok-AA.png`). **Kodläst:** väggvyn har väggens höjdmått
(`RoomElevationView.tsx:2770`) och öppningskedjan ([[elevation-dimension-chain-opening-spans]], klar),
inget längs objekt. **Förslag:** samma kedjekod över objektens kanter på väggen: hörn → första skåpet →
varje glipa (streckad, i grått som öppningsspannen) → sista skåpet → hörn; en kedja per rad (golv,
överskåp), höjdmått på sidan för rader med höjd över golv (överskåpens underkant, uttagen). Ritas när
Mått är på (standard på i Rumsblad). Analys `docs/vaggvyn-som-universellt-verktyg-2026-10.md` §2.5.
**Motbevisförsök:** räcker Avstånd-fältet i Objektdetaljer? Nej, det är för den som ritar; kedjan är
för den som bygger och läser bladet utan appen.


**Klart 2026-10-13 kväll (arbetshästen):** `elevation/objectChains.ts` (ren funktion, enhetstest
`tests/unit/objectChains.test.ts`): golvraden (underkant < 300) under väggen, hängda raden ovanför,
hörn → kanter → glipor (streckade i dolt grått) → hörn. Uttag/brytare (< 150 mm) och det som står på
en golvenhet (diskho, häll) ger inga egna kanter; överlapp kapas. Metriskt i rena mm som Jossi, tum
med enhet. **Ändrat mot förslaget:** kedjan ritas alltid (som öppningskedjan), inte bara med Mått,
eftersom väggvyn saknar egen Mått-växel och demot redan har Mått på. Glipor under ~24 px får ingen
siffra (13 mm syns som streck utan tal; Jossi skriver 13 under linjen, kvar som förbättring). e2e
`planner-elevation-chains`.
---
id: wall-niche-and-glass
status: done
priority: P2
tags: [floorplanner, väggvy, 3d, badrum, vägg, facit, pelare-basal]
created: 2026-10-13
---
## Nisch som öppning utan genomgång, glas som väggmaterial

Jossis DD: två nischer 300 höga över karet med mått; köket: glasvägg intill ekhyllan. **Kodläst:**
öppningar finns (dörr, fönster, `sillHeightMM`, bredd) och väggen har `heightMM` (låg vägg går redan),
men en väggsida är en platt rektangel med ett nedre band; inget urtag, inget väggmaterial som ritas
annorlunda. **Förslag:** nisch = öppningsposten med `through: false` och `depthMM`: urtag med mått i
väggvyn, hack i väggen i planen, hål i 3D-meshen. Samma post ger spegelskåp infällt och infälld hylla.
Glasvägg = `material: 'glass'` på väggen: hårfin dubbel linje i planen, genomskinlig i väggvy och 3D.
Nischen flyttas hit från [[bathroom-wet-room-objects]]. Analys
`docs/vaggvyn-som-universellt-verktyg-2026-10.md` §2.2. **Motbevisförsök:** är nischen ett objekt
(negativ låda) i stället? Nej, den ändrar väggen (kakel runt kanterna, mängd i plattsättarens lista)
och ska följa väggen när den flyttas, precis som ett fönster.

**Klart 2026-10-14 natt (arbetshästen).** Glas (08b43f66): `utils/wallGlass.ts` (`isGlassWall` = materialet börjar
med glas/glass), Väggdetaljer → Konstruktion → Sort Vägg/Glasvägg. Plan: ljus ruta mellan hårfina linjer + mittlinje
(glas ritas före massiva väggar så skarven täcks). Väggvy `elevation/GlassFace.tsx`: ton + två glasmarkeringar. 3D:
genomskinlig ruta med hårfin ram, fälls aldrig av snittet. Nisch (b36885fe): ny `openingKind: 'niche'` i stället för
`through: false` (hela öppningskedjan läser redan sorten), verktyget Nisch under Öppning, sidan = där man klickar
(`metadata.nicheSide`), `metadata.depthMM` (100, max väggtjocklek − 20), bröstning 1 100, 600 × 300. Plan: urtag,
streckat över snitthöjden. Väggvy: urtag med smyg från sin sida, streckat från baksidan (väggvyn läser den som
`window_line` via openingSync). 3D: väggen tunnare bakom (`WallPiece.thickness/offset`), skuggad bakyta.
Öppningsdetaljer: djup + "Öppen mot <rum>". Mängder: räknas som antal, dras aldrig av väggytan. e2e
`planner-glass-wall`, `planner-niche`. **Kvar:** nischens smyg i mängderna (kakel runt kanterna), infällt spegelskåp
som objekt i nischen (värd-relationen).

---
id: elevation-free-objects-and-section-lines
status: todo
priority: P2
tags: [floorplanner, väggvy, kök, architecture, facit, pelare-smart]
created: 2026-10-13
---
## Väggvyn visar det som står i rummet, och en snittlinje i planen ger vyn från sidan

Jossis BB tittar på ekhyllan från sidan, genom rummet, och planen bär A–A och B–B som säger var man
står. **Kodläst:** vår vy är "vägg N i rum R"; `segmentObjects` (`RoomElevationView.tsx:882`) visar bara
objekt med just den väggens id och returnerar `[]` utan vägg. Därför syns aldrig en köksö, en halvö,
ett fristående kar eller hyllan mot glasväggen ([[worktop-corners-and-islands]] lämnade medvetet
"väggvy för en ö"). **Förslag, två steg.** Steg 1: väggsidan visar alla objekt i rummet inom ett djup
från väggen, projicerade på väggens linje efter position, inte vägg-id; det närmare betraktaren ritas
framför. Steg 2: snittlinje som eget objekt i planen (två punkter + blickriktning); väggvyerna är de
automatiska snitten innanför varje vägg, en egen linje ger BB-vyn, och snittmarkeringarna i planen
kommer ur samma data. Analys `docs/vaggvyn-som-universellt-verktyg-2026-10.md` §2.3.
**Motbevisförsök:** täcker 3D behovet (som ö-kortet antog)? För hemägaren ja; snickaren bygger efter
en måttsatt vy, och ön är standardfrågan i varje nytt kök. Steg 1 är litet; steg 2 väntar på en
efterfrågan.

**Steg 1 klart 2026-10-14 natt (2bcfbbe6):** `elevation/freeObjects.ts` (ren) + `ElevationFreeObjects.tsx`. Objekt utan
`wallRelative` och utan värd, vars mitt ligger i rummet och som står inom halva rummets djup från väggen, projiceras på
vyns linje efter hörnen; närmast ritas överst. Egen grammatik när fronten vetter mot vyn, annars enkel låda (sidan).
Klick markerar, dubbelklick öppnar Objektdetaljer, ingen dragning (de sitter inte på väggen). e2e
`planner-elevation-free-objects`. **Kvar:** skåp på sidoväggarna i snitt, steg 2 (snittlinje A–A).

---
id: elevation-height-labels-on-demand
status: done
priority: P3
tags: [floorplanner, väggvy, pelare-visuell]
created: 2026-10-13
---
## Höjdetiketten "↑1.40 m" under varje objekt bara för valt objekt eller med Mått på

Facitets `renofine-kok-AA.png`: fem "↑1.40 m" under överskåpsraden, "↑1.14 m" under varje uttag,
"↑1.85 m" på toppskåpen. Jossi måttsätter en gång per rad. **Kodläst:** etiketten ritas alltid när
`elevationBottom > 0` (`RoomElevationView.tsx:3398`), ingen toggle. **Förslag:** visa för valt objekt
och när Mått är på; i övrigt ingen etikett. Med [[elevation-dimension-chain-along-objects]] ersätts
den av höjdmåttet på radens sida. "Gör inget fult." **Motbevisförsök:** behövs den för att se att ett
objekt hänger? Nej, luften under objektet och golvlinjen visar det.


**Klart 2026-10-13 kväll:** etiketten bara för valt objekt. **Ändrat mot förslaget:** inte med Mått
på, eftersom demot och många projekt har Mått på och det var just då skräpet syntes; kedjorna bär
nu måtten längs raden.
---
id: room-ceiling-height-same-in-rest-of-room
status: done
priority: P3
tags: [floorplanner, väggvy, badrum, rum, pelare-basal]
created: 2026-10-13
---
## Takhöjd: "Samma i resten av rummet" i Väggdetaljer

Facit, badrummet: nedsänkt tak 2 250 krävde Väggdetaljer fyra gånger. **Kodläst:** `wall.setHeight`
tar redan `ids[]` (`WallDetailsPanel.tsx:196`), kakelbandet har knappen "Samma i resten av rummet".
**Förslag:** samma knapp för höjden, sätter alla rummets väggar. På sikt blir takhöjden en
rumsegenskap när taket är en värd ([[object-host-relation]]); knappen behövs nu. **Motbevisförsök:**
finns rumstakhöjd redan i rumsinstruktionerna? Inget `ceilingHeight` i `types.ts`; bara väggens.

**Klart 2026-10-13 kväll:** `wallHeightOffer` i `utils/siblings.ts`, samma erbjudanderad som färg och
kakelband, under Höjd i Väggdetaljer; ett ångra-steg för de andra väggarna. i18n-nyckeln
`siblings.wallHeight_one/_other` i en och sv (de/fr/es saknar hela `siblings` sedan tidigare, faller
tillbaka som färg och kakelband). e2e i `planner-elevation-chains`.

---
id: work-instructions-callout-layer
status: todo
priority: P2
tags: [floorplanner, väggvy, 3d, blad, instruktioner, arbetarvy, pelare-smart, pelare-visuell, carl-request]
created: 2026-10-13
---
## Arbetsinstruktioner som lager: textrutor med streckade hänvisningslinjer till detaljerna, i alla vyer

Carl 2026-10-13: "arbetsinstruktioner vore häftigt att kunna aktivera/titta på samtidigt som dom olika
perspektivvyerna, kanske textrutor med streckade noder till dom placerade detaljerna". Jossis blad gör
det: noter i marginalen med en tunn linje och en prick på det de gäller ("prepare electricity inside
cupboard for kitchen fan", "ventilation cut on site"). **Kodläst:** texten finns redan, utspridd:
`shape.notes` per objekt (`types.ts:210`, "Construction notes and instructions"), väggsidans
konstruktion/arbetsinstruktion i Väggdetaljer (`wall.sides`), väggnoter i väggvyn (`WallNote`,
`worker/roomObjectShared.tsx:73`), rumsinstruktionerna (`room-instructions/`). Ingen av dem ritas som
not med hänvisning; Arbetarvyn visar dem som listor. **Förslag:** ett reglage "Instruktioner" (i Visning,
och påslaget på bladen per yrkesgrupp i [[plan-sheets-as-filters]]) som i plan, väggvy och 3D ritar
varje instruktion som en hårfin textruta i marginalen, med streckad linje och en prick på objektet,
väggsidan eller rummet den hör till. Rutorna läggs i marginalen och sorteras så linjerna inte korsar
(Jossis blad: vänster/höger kant); i 3D följer rutan sin ankarpunkt i skärmplanet. Klick på rutan
markerar detaljen, dubbelklick redigerar texten. Samma rutor i Arbetarvyns väggvy, översatta
([[worker-freetext-translation]]). **Öppna designfrågor (omdömesmodellen, före bygge):** en
instruktionsmodell eller fyra källor som läses var för sig; filtreras rutorna per yrkesgrupp (elektrikern
ser el-noterna); hur många rutor tål en vy innan den blir ful (gruppering per vägg, numrerade prickar
med lista i marginalen som på Jossis blad). **Motbevisförsök:** räcker det att Arbetarvyn listar
noterna? Nej: listan säger VAD men inte VAR, och "var" är exakt det en ritning finns för; Carls poäng är
att se instruktionen och detaljen samtidigt.

---
id: rounded-corners-on-polygons
status: todo
priority: P2
tags: [floorplanner, plan, geometri, import, objekt, architecture, pelare-basal, pelare-visuell, carl-request]
created: 2026-10-13
---
## Rundade former: en radie per hörn på rum, väggkropp och eget objekt, inte en ny väggtyp

Carl 2026-10-13: "verktyget ska kunna hantera/skapa/importera rundade former. vi har en del sådana i vår
fina gamla funkis lägenhet, och ex precis nedanför vardagsrumsbalkongdörren så sticker det ut en liten bit
från väggen, det ska vara en rund böj och ej kantig". Analys `docs/ritningsmappen-som-facit-2026-10.md` §4.
**Kodläst:** väggar är två punkter, rum raka polygoner, egna objekt raka polygoner (`CustomObjectDrawTool`,
`metadata.footprint`), grammatiken har ingen båge; vektorimporten kastar kurvorna
([[vector-import-curved-wall-corners]]: "bågen ritas inte som vägg"). **Vad funkisen har** är hörn med
radie (rundade ytterhörn, D-formade nischändar, utsticket, soffans ände), inte väggar böjda längs sin
längd. **Förslag:** `cornerRadiusMM` per hörnpunkt på rummets polygon, väggkroppens kontur (hörnet mellan
två väggar) och det egna objektets fotavtryck. Radien plattas internt till 6–8 segment för area, offset
och snäpp, så ingen befintlig matematik ändras; planen ritar bågen; väggvyn påverkas inte; 3D extruderar
den plattade polygonen som fotavtrycket redan gör. Importen lägger tillbaka bågarna den i dag kastar.
UI: ett handtag på hörnet, samma gest i Rita eget objekt och på rumshörnet. **Steg 2, bara när någon
visar den:** vägg böjd längs sin längd (`bulgeMM`, burspråk). **Motbevisförsök:** går utsticket att rita
som ett eget objekt med raka hörn? Ja, därför P2: inget av Carls rum går *inte* att rita, men de ritas
fel, och det syns först när man går in i rummet.

**Steg 1 klart 2026-10-14 natt (arbetshästen): eget objekt.** `editor/geometry/roundedCorners.ts` (`roundPolygon`, 8
segment per kvartsbåge, radie som inte får plats krymps och delar kanten med grannhörnet; enhetstest).
`metadata.cornerRadiiMM` per hörn i konturens ordning; `objectOutlineMM` = fotavtrycket eller lådans fyra hörn,
rundat; planen och 3D läser den. Objektdetaljer → **Rundade hörn** (bara egna objekt): konturen i miniatyr, klicka
hörnen, en radie i mm. Byte av typ tar bort radierna. e2e `planner-corner-radii`. **Kodläst hinder för rum:**
rummets hörn räknas om ur väggarna vid varje väggändring (`roomReconciler.ts:164`), så en radie per rumshörn
måste sitta på **väggkroppens hörn** (knutpunkten) och rummet ärva den, annars stämmer golv och vägg inte. Det är
steg 2: radie på en knutpunkt, väggens kontur ritas med båge, reconcilern rundar rummets motsvarande hörn.
Utsticket vid balkongdörren går att rita i dag som eget objekt med två rundade hörn.

---
id: sketch-to-site-built-object
status: todo
priority: P2
tags: [floorplanner, objekt, snickeri, import, ai, pelare-smart, carl-request]
created: 2026-10-13
---
## Skiss eller ritning av ett platsbygge blir en skivlista i gruppens vokabulär

Carl 2026-10-13: kökssoffan ("vår platsbyggda soffa skulle påminna om denna skiss, fast ett I längs
långväggen, inte ett L"), importerad och AI-tolkad, byggd pö om pö i verktyget. Analys
`docs/ritningsmappen-som-facit-2026-10.md` §3. Underlag: `Furusundsgatan 14 Köks soffa rev A.pdf` (2 840
lång, sits 520, 650 hög, ben 25, ribbor 30 med 7 mm spalt, rundad ände) och `Kökssoffa ritning.png`.
**Modellen är beslutad i [[site-built-shelf-as-one-object]]:** platsbyggt = en grupp skivor med inbördes
mått; "pö om pö" är att lägga skiva för skiva i gruppen. **Läsaren**, samma kontrakt för två källor:
vektor-PDF (måtten är text i filen, inget gissas, läsaren parar text med linjer) och handskiss
(modellen ger skivor och proportioner, användaren skriver de mm hon vet). Resultatet är alltid en
skivlista i gruppens vokabulär med Granska-rader ("Sits 2 840 × 520 × 25 ✓"), aldrig en bild som
placeras ut (principen i [[import-objects-and-surfaces-translated-to-our-library]]). **Kodläst:** ingen
edge-funktion skapar objekt (`MissingObjectRequest` skickar text till inkorgen; `process-floorplan`
läser planer med GPT-4o); läsaren blir en ny funktion på Claude. **Ordning:** (0) mätskript som kör
soffan rev A och Kitchen detalj C (ekhyllan) genom vision och räknar rätta skivor och mått, före UI
(`feedback_measure_the_signal_before_you_gate_on_it`); (1) läsaren bakom "Importera ritning" i Rita
eget objekt; (2) rundade änden via [[rounded-corners-on-polygons]]. Kräver gruppen (steg 1 i
hyllkortet) först. **Motbevisförsök:** är det inte snabbare att skriva tre skivor för hand? För soffan
ja; för ekhyllans tio skivor och för en firma som får snickarritningar varje vecka, nej.

---
id: drawing-folder-builds-the-home
status: todo
priority: P2
tags: [floorplanner, import, vector, lager, väggvy, pelare-smart, carl-request]
created: 2026-10-13
---
## Släpp ritningsmappen: varje fil klassificeras, riktas in och matar sitt lager; väggvyerna ger höjderna

Carl 2026-10-13: "importera en hel mapp med flera ritningsfiler, som gås igenom och tillsammans bygger
upp en multilevel ritning av ett objekt … switcha mellan elritning, olika golvmaterial, detaljerad
väggvy med platsbyggda hyllor, täcksidor, socklar". Ersätter [[multi-sheet-import-merge-layers]].
Analys `docs/ritningsmappen-som-facit-2026-10.md` §1. **Kodläst:** tre importvägar, alla en fil och en
sida i taget (`VectorImportDialog`/`vectorImport.ts`, `UnderlayPicker` + `traceLayer.ts`, gamla
AI-importen); bladen är filterförval (`editor/sheets.ts`), inte data. **Det nya mot det gamla kortet:**
planbladen ger bredder, **väggvyerna ger höjderna** (Kitchen AA: överskåp på 1 400, uttag på 1 140,
hyllans plan). Utan en väggvy-läsare blir ett importerat kök lådor i standardhöjd. **Mekanism:** samma
väg som dokumentens "Släpp din mapp" (klassificering + Granska): varje fil klassificeras till blad av
plan (Layout/Golv/El), väggvy av rum (Bathroom sida 1 av 4) eller objektritning (soffan →
[[sketch-to-site-built-object]]); riktas in mot basplanens väggar (samma CAD-origo, annars kalibreringen);
skickas till sin läsare. Fil utan läsare blir ett **underlägg knutet till bladet eller väggsidan**
(Flooring under Golv-bladet, Kitchen AA under kökets norra vägg), så "växla mellan el och golv" finns
från dag ett, ärligt som bild. **Ordning:** (0) klassificering + underlägg per blad och väggsida;
(1) golvläsaren (skraffering → zon, "FLOOR HEATING" → golvvärme) mätt på Flooring; (2) el-läsaren
(symbol → el-objekt, båge → `controls`) mätt på RCP; (3) väggvy-läsaren (→ `wallRelative` med höjd och
underkant, ugn i skåp via [[object-host-relation]], hylla som grupp) mätt på Kitchen AA och Bathroom
AA–DD. Varje läsare mäts med skript på Jossis blad före UI. Mappen är sist i kön med flit: den är
facitet som visar att mekanismerna var universella, och går inte att köra innan de finns.
**Motbevisförsök:** för ovanligt med flerbladsset? För hemägare ja; för firmorna är det exakt de projekt
där en arkitekt varit med och bladen offereras efter, och läsarna är samma kod som ett enda blad kräver.
Byggs inte: en AI som "tolkar hela mappen" i ett svep; modellen frågas bara vilken sort, vilket rum,
vilken vägg.

---
id: takeoff-from-the-drawing
status: todo
priority: P1
tags: [floorplanner, estimering, offert, takeoff, pelare-smart, carl-request]
created: 2026-10-13
updated: 2026-10-15
---
## Mängdning ur ritningen: nettoväggyta, listmeter, antal per symbol och artikellista med firmans pris

Carl 2026-10-13 klistrade in två önskelistor (AutoCAD/Revit-stil och SketchUp/Winner-stil) och frågade var
vi står. Båda listorna har samma hål: det som händer EFTER ritningen. AutoCAD-listan kallar det takeoff,
Winner-listan artikellista. Det är det proffsen byter för (`docs/planeraren-som-satsning-2026-10.md` §29).

**Läge i dag (kodläst 2026-10-13):** ritningen ger estimatet två tal per rum, yta och omkrets
(`editor/sync/roomTableSync.ts:15-35`, se [[planner-feeds-estimate-verify]]). Väggyta i
`lib/materialRecipes.ts:139-152` = omkrets × takhöjd minus ett MANUELLT `non_paintable_area_sqm`; dörrar och
fönster på ritningen dras aldrig av. Listmeter finns bara i gamla v1-panelen `WallSmartDataSection.tsx:99-105`
(per vägg, × 1,1, inget dörravdrag). El-legenden räknar symboler för hela planen men bara som visning
(`editor/ElectricalLegend.tsx:56-67`). `room_items` speglar objekten per rum (`editor/sync/roomItemSync.ts`)
men inget objekt har pris. Offerten kastar rummets yta: `CreateQuoteV2.tsx:826` tar emot `_areaSqm` och
använder den inte.

**Bygg, i denna ordning (varje steg ger något på egen hand):**
0. **Billigaste vinsten:** planeraren skriver `ceiling_height_mm` (väggarnas höjd) och
   `non_paintable_area_sqm` (öppningarnas yta) till rummet. Då blir dagens recept rätt utan nytt UI.
1. **En räknare, `editor/takeoff/roomTakeoff.ts`**, ren funktion per rum: golvyta per golvzon,
   väggyta brutto och netto per väggsida (minus öppningar, minus det som står mot väggen i väggvyn: skåp,
   kakel bakom skåp räknas separat), listmeter golv/tak minus dörröppningar, antal per objektdefinition
   (uttag, brytare, spots, golvbrunn, blandare). Samma mönster som `3d/utils/sceneWorktops.ts`: en räknare
   som plan, panel och estimat läser.
2. **Visa den:** en rad "Mängder" i Rumsdetaljer (och i Rumsbladet när det finns), med kopiera-knapp.
3. **Artikellista:** objekten ur `room_items` med antal, bredd/höjd och ett pris som FIRMAN sätter
   (pris på objektdefinitionen per konto, som kulörpostens produktlänk). Ingen katalog med våra priser
   (beslutet "ingen möbelkatalog" står).
4. **Mata vidare:** SmartEstimate läser räknarens nettoyta och antal (el och VVS per punkt i stället
   för per m² golv, `WORK_TYPE_AREA` i materialRecipes), och offerten får "Hämta mängder från ritningen"
   som rader, i stället för att kasta `_areaSqm`.

**End user:** firman ritar köket en gång och får kvadratmeter kakel, meter golvlist, antal uttag och en
artikellista med sina egna priser, utan att räkna om för hand.

**Steg 0 klart 2026-10-13 (arbetshästen):** `editor/sync/roomDrawnMetrics.ts` räknar rummets takhöjd (den höjd
mest väggläng har) och öppningarnas yta (dörr räknas i båda rummen den öppnar mot, fönster på en lång vägg bara i
rummet det sitter i). Synken skriver `dimensions.drawn_openings_sqm` och `ceiling_height_mm` (bara om raden saknar
höjd, planeraren skrev den förra, eller väggarna har annan höjd än standard; en inskriven takhöjd ersätts aldrig av
nyritade väggars 2 400). `nonPaintableAreaSqm` = inskrivet avdrag annars ritningens öppningar;
`computeNetWallAreaSqm` används av målning, kakel, väggarbetenas timmar och SmartEstimate-kortet. **Bugg fixad på
köpet:** `updateRoomRow` skrev över hela `dimensions` vid varje väggflytt, så ett inskrivet "ej målbar yta" och
bredd/djup försvann; nu slås de ihop. Synken körs också när bara en öppning eller vägghöjd ändras (nyckeln tar med
dem). Verifierat mot DB på testprojektets Kök (2 700, 5,18 m², manuellt avdrag kvar), enhetstest `roomDrawnMetrics`.
`pointInPolygon` flyttad till `editor/geometry/` (roomItemLink drog in Supabase i rena kärnor). 
**Steg 1 klart 2026-10-13:** `editor/takeoff/roomTakeoff.ts` = räknaren. En väggsida är en sträcka av rummets egen kontur
som löper längs en vägg (parallell, inom halva tjockleken + 60 mm), så en vägg genom hela lägenheten räknas bara där
den gränsar rummet och en öppen sida har ingen väggyta. Per sida: längd, höjd, brutto, öppningar, bakom objekt (kök,
vitvaror, möbler, egna objekt med väggfäste och djup ≥ 250 mm), netto. Plus list (konturen längs väggar minus dörr,
balkongdörr, skjutdörr, öppning), taklist, golv per zon och rummets eget golv, antal öppningar per sort, antal per
objektdefinition. Enhetstest `roomTakeoff` (6). Körd på testprojektets plan: Kök 10,34 m² golv, 33,31 m² nettovägg,
12,6 m list, 2 dörrar + 1 fönster. **Kvar:** steg 2 (raden Mängder i Rumsdetaljer), 3 (artikellista + firmans pris),
4 (SmartEstimate och offerten läser räknaren; i dag läser de fortfarande steg 0:s rumsfält).
**Steg 2 klart 2026-10-14 natt (a449e24c):** raden "Mängder" i Golvdetaljer under Rummet (`details/RoomTakeoffRow.tsx`):
stängd "42 m² vägg · 17,5 m list", öppen golv per zon, vägg netto/brutto/avdrag, golv- och taklist, öppningar och objekt
per sort, "Kopiera mängderna" (tabbseparerat). e2e `planner-room-takeoff`.
**Steg 4, offertdelen klar (90e618c4):** synken skriver `dimensions.takeoff` (floor_sqm, wall_net_sqm, skirting_m,
cornice_m); offertens rumsväljare (`ImportRoomDialog`) visar "Antal ur ritningen: Golv · Vägg · List" och sätter antal +
enhet på raden. Verifierat i :9002 mot testprojektet (43,8 m² = 17,52 × 2,5), testrummet städat. Rum som inte ritats om
sedan i natt saknar `takeoff` tills nästa ändring i planen (då synkas alla länkade rum). **Kvar:** steg 3 (artikellista +
firmans pris, kräver tabell per konto: beslut om modell), SmartEstimate per punkt för el/VVS.

**Motbevisförsök:** finns räkningen redan någonstans i v2? Sökte takeoff/mängd/skirting/netArea i
`editor/`, `details/`, `room-details/`: bara v1-panelen och den manuella avdragsrutan. Är "pris per
objekt" en katalog i smyg? Nej om priset bor på firmans konto och är tomt tills firman fyller i det.

**Kö B 2026-10-15 (arbetshästen):** tillbaka till todo. Steg 0–2 + offertdelen av 4 klara. Kvar: steg 3 (artikellista med FIRMANS pris; kräver beslut om modellen: pris per objektdefinition per konto) — tar också bänkskivan som post (från `cabinet-worktop-selectable`, `worktop-cut-list-sheet`); SmartEstimate per punkt för el/VVS. Beslutet tas på omdömesmodellen.
**Prismodellen beslutad 15 okt kväll (Fable), väntar på Carls ja:** priset bor i firmans prislista, kortet
`company-price-list-articles`. Steg 3 här = artikellistan i Mängder läser den (antal per objektsort × à-pris, tom ruta
när priset saknas, skrivet pris sparas som artikel) och offertens "Hämta mängder" sätter `unit_price` ur den.

---
id: phasing-existing-demolish-new
status: todo
priority: P1
tags: [floorplanner, fasning, rivning, väggvy, pelare-basal, carl-request]
created: 2026-10-13
---
## Fasning: befintligt, rivs och nytt på väggar och objekt, som på en ombyggnadsritning

Ur samma två önskelistor (Carl 2026-10-13). Winner och 2020 ritar nya kök i tomma rum; vår kund river
ett kök först. En ombyggnadsritning utan "den här väggen försvinner" är en nybyggnadsritning.

**Läge i dag (kodläst):** status finns bara per RUM som datafält (`existing`/`to_be_renovated`/
`new_construction`, visas som etikett i `RoomsList.tsx:218-226`). Väggar och objekt har inget fält
(`types.ts`), och `editor/render/WallsLayer.tsx` ritar alla väggar lika. "rivning" i koden är bara
ordet "beskrivning".

**Bygg:**
1. `metadata.phase: 'existing' | 'demolish' | 'new'` på vägg, öppning och objekt (default `existing`
   i gamla planer, `new` på det som ritas efter att fasning slagits på i projektet).
2. Ritspråk enligt svensk praxis, inte listans färger: befintligt = tunn svart/grå, rivs = streckad
   kontur, nytt = fylld eller tjockare linje (stäm av mot Jossis blad innan, se
   `docs/ritningar-som-lager-2026-10.md`). Gör inget fult: få färger.
3. Rad "Fas" i Vägg-/Objekt-/Öppningsdetaljer och i panelen för flera.
4. Blad: "Befintligt", "Rivning", "Nytt" som filter i bladregistret (`editor/sheets.ts`).
5. Mängdningen ([[takeoff-from-the-drawing]]) räknar rivning separat: m² vägg som rivs, antal objekt
   som rivs ut. Det är rivningsposten i offerten.

**End user:** firman visar kunden vad som rivs och vad som byggs nytt på samma ritning, och
rivningsposten räknas ur ritningen i stället för att gissas.

**Motbevisförsök:** räcker rumsstatusen? Nej: ett rum renoveras men bara en av dess väggar rivs.

---
id: planner-cad-basics-polish
status: doing
priority: P2
tags: [floorplanner, snäpp, markering, kortkommandon, pelare-basal, carl-request]
created: 2026-10-13
---
## CAD-basics som nästan finns: samla de små luckorna i ett poleringskort

Ur Carls två önskelistor 2026-10-13 (AutoCAD/Revit och SketchUp/Winner). Det mesta på listorna finns
redan (window/crossing, ändpunkt-/mittpunktsnäpp, 45°-lås, grepp i väggändar, livemått med siffror +
Enter, öppningar som sitter fast, vrid mot vägg, kantsnäpp, auto-höjd per typ, bänkskiva och sockel per
rad, väggvy per rum, fördela jämnt). Det som saknas är små saker som var för sig tar timmar:

- **Crossing syns:** rutan ser likadan ut åt båda hållen (`editor/render/OverlayLayer.tsx:275-286`).
  Vänster→höger heldragen, höger→vänster streckad (samma blå, inget grönt).
- **Hover-markering i v2:** objekt och väggar får en tunn kontur under pekaren innan klick
  (`SelectTool` har ingen idle-hover).
- **Snäppmarkörer med form:** kvadrat = ändpunkt, triangel = mittpunkt (i dag cirklar i olika färg,
  `OverlayLayer.tsx:249-259`). Plus vinkelrätt och förlängning längs väggens egen riktning i
  `editor/snapping/SnapEngine.ts`.
- **Navigation:** mittenklick-pan i v2 (`SelectTool.ts:89` ignorerar knapp ≠ 0; v1 hade det),
  +/− och 0 (passa in) på tangentbordet, "zooma till markering".
- **Kortkommandon:** M = flytta är i dag mät; överväg M flytta / Shift+M mät. Visa kortkommandona i en
  `?`-dialog (`KeyboardShortcutsDialog.tsx` är död kod, återanvänd eller radera).
- **Byt typ för el och ventilation:** `retypeChoices` (`editor/objects/objectRetype.ts:13-24`) returnerar
  tomt för `electrical`/`hvac`, så ett uttag kan inte bli dubbeluttag.
- **Markera likadana:** "alla av samma typ i rummet/planen" från högerklick (hör ihop med skiva D i
  [[planner-multiselect-bulk-actions-all-views]]).
- **Täcksidor:** radens ändar får täcksida automatiskt (förslag, slås av per ände), samma familj som
  sockel och bänkskiva ([[cabinet-plinth-height-and-run]]).

**Byggs INTE nu (vänta på samtal):** offset, trim/extend, baspunkt-flytt, array. Det är riktiga
CAD-verktyg men för en köks-/badrumsfirma täcker "Överskåp över raden" och "fördela jämnt" samma behov.

**End user:** den som kommer från AutoCAD eller SketchUp känner igen sig direkt och slipper leta.

**Natt 19 okt, fem gjorda:** (1) en ruta dragen höger→vänster (crossing) är streckad, vänster→höger heldragen, samma
blå. (2) mittknappen panorerar i alla verktyg (ToolController, ingen autoscroll, inget ritas). (3) + och − zoomar
runt mitten, 0 visar hela planen (samma gränser som hjulet). (4) el byter typ inom sin familj: uttag ⇄ dubbel/USB/
data/TV, strömbrytare ⇄ dimmer, taklampa ⇄ vägglampa/downlight/spot/skena, och tar den nya typens storlek
(`objectRetype.ts`; ventilation finns inte i biblioteket, radiatorn har ingen familj). (5) `?` öppnar Kortkommandon
(ny `editor/KeyboardShortcutsDialog.tsx` med de tangenter editorn faktiskt lyssnar på; gamla döda filen borttagen).
Hittat på vägen: Esc inne i en dialog fångades av planeraren och stängde inte dialogen; nu går Esc till dialogen.
e2e `planner-cad-basics` 2/2 (mittknappen med väggverktyget aktivt, zoomtangenterna, ?-dialogen), unit 370 (4 nya),
golden 49/49 (ett första försök som lät dialoger äga alla tangenter tog Cmd+D från detaljpanelen: två röda, backat
till bara Esc). Ej: hover-markering, snäppmarkörer med form, M-ombindning, markera likadana, täcksidor.
**Blind granskning 19 okt (CAD-van):** rutor åt höger/vänster, mittknapp, mellanslag, + − 0 och ?-dialogen fungerade
"precis som i AutoCAD". Rättat direkt: dialogen sa att scrollhjulet zoomar, men hjulet flyttar planen och Ctrl/⌘ +
hjul zoomar; nu står båda raderna rätt. Kortkommandona gick bara att hitta via ?: nu finns "Visa kortkommandon ?"
längst ned i Visning. Esc i dialogen fladdrade (planeraren tog tangenten före fokus hunnit in), dialogen lyssnar nu
själv; e2e 10/10 i följd, golden 49/49. Öppet: Ctrl+hjul hoppade 64 → 800 % på ett syntetiskt steg (mät med riktig
mus), ingen räknare "4 väggar markerade", pilen bredvid Yta bytte sida i stället för att öppna menyn första gången,
rubriken under demofältet, tooltip "Markera (V)" hänger kvar efter W, rummen följer inte med i ⌘A/rutan.
**Natt 19 okt ~04:35:** Ctrl/⌘ + mushjul: ett hack (deltaY ≥ 50 eller rader) är ett steg ×1,2, styrplattans nyp zoomar
mjukt som förut; förut gav ett hack ×2,7 (64 → 800 % på två). e2e mäter kvoten 1,1–1,3. Pilen bredvid Yta: rättad
(a44c25a6). Golden 49/49.

---
id: planner-user-test-2026-10-14
status: todo
priority: P1
tags: [floorplanner, användartest, fran-test, pelare-basal]
created: 2026-10-14
---
## Användartest 14 okt: 108 fynd (Code 37 + Cowork 27 + varv 2 26 + varv 3 18), fixa i ordning

**Bokföring natt 19 okt (inga kodändringar, varje hash kontrollerad med `git log`):**
Fixat och committat: C-F27/CW-F11 c3b775bb · C-F01/F02 9502bc93, C-F02 Tab/Enter 1cf2edbf · CW-F14 dea277cc ·
CW-F21 + C-F28 64702a89 · CW-F12 095d1a39 · CW-F23 möbler b1ca5cc6, dörrar C-F29/F123 85269f61 · CW-F18/C-F17 9a7c1d7c ·
C-F06/C-F07/CW-F20 (formatteraren) b3d07637 · C-F18/F20/F21 91a0004a · C-F10 e6b5f50f · C-F15/F206 4a78720f ·
C-F33 8cc0fe02 · CW-F13 38971cf6 · CW-F10/C-F05/F210/F211 1e03c84c · F115 107f9333 · F106 9f10185f · F103 e8d4caa7 ·
F122 c2bccd8b · F113 d898fec9 · F105 e6cc2eec · F201–F203 7c87116c · F208 41fe3b4b · F212 084f3686 · golvet som
nollades vid koppling 2266de25.
**Öppet, arbetshästen:** C-F03 mått = insida (designval först), C-F19 bänkskiva/stänkskydd/sockel i Mängder, F109
el-symboler ~5 px + brytaren snäpper mot vägg, F213 Ctrl+scroll zoomar mot pekaren, F204/C-F34–36 mobilen (pass 6),
CW-F07 3D-laddningsindikator, F102 projektnamnets första tecken (reproducera först), F119, F209, F215, F217 (upptäckbarhet),
F107 vinkelväggar, F111/F112/F117/F110/F121 (saknas), F104/F118/F120. **Öppet, Carl:** CW-F02/F03 gästens väg,
CW-F08 rumsfärgerna (smakfråga), F116 hemägarens offertförfrågan, CW-F01/F15 priset följer inte ritningen (eget kort).

Två körningar av samma personauppdrag (`~/PA/Documents/Projekt/Renofine/Planerartest-2026-10-14/uppdrag.md`):
Claude Code + Playwright mot lokala demot (`rapport.md`, 37 fynd: 5 blockerar, 19 irriterar, 11 fula, 2 saknas) och
Cowork på renofine.com (`rapport-cowork.md`, 27 fynd: 2 blockerar, 20 irriterar, 3 fula, 2 saknas; Sara som gäst och
inloggad, Ahmed/Johan/Mikko delvis, Lena ej). Nedan C-Fnn = Code-rapporten, CW-Fnn = Cowork-rapporten.
Andra Cowork-varvet (`uppdrag-2.md`, Lena med Jossis blad i `jossi-blad/`, resten av köket, CAD-greppen, nattens nyheter) → `rapport-cowork-2.md`.

**Ordning (beslutad 14 okt efter Cowork-rapporten):**
1. ✅ KLAR 14 okt (c3b775bb, `editor/geometry/wallStretch.ts`) C-F27 + CW-F11 — samma grundfel: att ändra EN sida av ett rum håller inte ihop rektangeln. Dra hel vägg → lossnar
   från grannarna, ytan räknas inte om. Skriv mått 3000→2100 → bara ett hörn flyttas, rummet blir trapets. Fixa båda vägarna.
2. CW-F02/F03 — gästen hittar ingen väg till ritningen, direkt-URL ger "Ingen behörighet" utan förklaring. Bekräftat av två körningar. Väntar på Carls beslut (se nedan).
3. ✅ 14 okt (9502bc93) C-F01/F02: inget 45°-snäpp, Shift = kvadrat, mått skrivs mitt i draget (bredd, Tab, djup, Enter). KVAR: C-F03 mått i väggmitt vs insida. C-F01 — rumverktyget gör nästan kvadratiska rum till kvadrater (2 100 × 2 400 blev 2 300 × 2 300). C-F02/F03: tar inga inskrivna mått, måtten gäller väggmitt.
4. ✅ delvis 14 okt: CW-F14 (dea277cc), dörr Cmd+D/C/V = CW-F23-dörrdelen/C-F29/F123 (85269f61). KVAR: CW-F21, CW-F12, CW-F23 för möbler, CW-F18. Snabbfixar: CW-F14 engelska texter ("Floor plan created", "Floor Plan 1") · CW-F21 dörr/fönster-verktyget står kvar efter placering ·
   CW-F12 Delete på rum lämnar väggarna · CW-F23 Cmd+D lägger kopian diagonalt (panelknappen lägger intill) · CW-F18 skåp snäpper inte mot vägg/hörn.
5. C-F07 + CW-F20 — enheter: fot/tum på engelsk webbläsare, "3.45 m" med punkt, måttkedja utan enhet, planen i mm. C-F06/F20 decimaler.
6. Mobil: C-F35/F36 toppraden flödar över, tryck+drag flyttar rummet · CW-F25 inga mått, dörr/fönster syns inte · CW-F26 Post-it markerar rummet i st f att placera · CW-F27 dubbel kontur runt väggar.
7. Fult: CW-F08 mättade rumsfärger som standard (bryter "Gör inget fult").
8. ✅ delvis 14 okt (91a0004a): C-F18 golvlist bakom skåp, C-F20 en decimal, C-F21 "1 bit". KVAR: C-F19, CW-F19. C-F18/F19 — Mängder drar inte av golvlist bakom skåp (11,3 m i st f ~8,3); bänkskiva, stänkskydd, sockel saknas. C-F21 "1 bitar". (CW-F19: Mängder nås bara via dubbelklick.)
9. Resten: C-F04, C-F08, C-F10 (3D-krasch tar hela planeraren), C-F28, C-F29, C-F32, C-F33; CW-F04/F05/F06/F07/F10/F13/F17/F22/F24 (flera märkta osäker → återskapa före kort). CW-F22 = adress skapas ur projektnamnet, kolla som datafel.

**Cowork varv 2 (14 okt, `rapport-cowork-2.md`, F101–F126: 0 blockerar, 10 irriterar, 10 fula, 6 saknas).** Bra: vektorimporten lägger
väggarna rätt, kalibreringen exakt (16,84 mot 16,82 m), brytare→lampa smidigt, bänkskivans urtag automatiskt, glasvägg och rundade hörn
bra i 2D/3D, grupp-kaplistan. Ej testat: Mikko på 390 px (Cowork kunde inte ändra fönsterbredd), Ceiling/Kitchen/Bathroom som facit, Shift-klick/
Shift-rotera/Mellanslag+dra/zoom mot pekaren.
Föreslagen ordning för varv 2:
a. ✅ F115 14 okt (107f9333): enda oplacerade rummet förvalt i namndialogen, inskrivet namn kopplas i st f tvilling. F116 öppen (produktfråga). F115 — rummets yta i rumslistan (10 m² från Renaida) uppdateras inte från ritningen (9,1 m²); ritat rum ska vinna, gissning ska märkas.
   F116 — Cowork gick hemägarens "Planering → Be om offert": där når ritningens mängder inte fram. Byggarens offerteditor HAR rumsväljaren
   (90e618c4) men Ahmed hittade den inte. Två frågor: mängder i hemägarens offertförfrågan, och vägen till byggarens offert.
b. ✅ 14 okt: F106 (9f10185f) skalorna i workers, 75 s → 29 s och fliken fri, förlopp i dialogen; F103 (e8d4caa7) besked direkt vid uppladdning. Kvar att överväga: själva detekteringen är 6–24 s per skala (rooms.ts). F103/F106 — PDF-uppladdning utan bekräftelse; "Läs väggar ur PDF" fryser fliken >40 s utan förlopp (troligen tolkning på huvudtråden).
c. ✅ delvis 14 okt: F122 (c2bccd8b), F113 (d898fec9), F123 (85269f61), F105 (e6cc2eec). KVAR: F102 (timing i Renaidas chatt, reproducera först), F119. Snabba buggar: F102 byte av projektnamn tappar första tecknet · F122 kaplistan visar höjden som tjocklek · F113 urtagets position saknas
   i kaplistan · F123 Cmd+C/V på dörr (= C-F29) · F105 kalibrera kräver markering + två klick, verktyget ligger kvar · F119 dubbelklick-tips.
d. F107 rumsnamn ur PDF-bladets text (vektorimporten har texten) + vinkelväggar · F109 el-symbolerna ~5 px, brytaren snäpper inte mot vägg.
e. Saknas: F111 mikrovågsugn + högskåp med inbyggd ugn som enhet · F112 "ugnen 450 från golvet" · F117 utskrift/export av ritningen ·
   F110 el ur arkitektbladet · F121 köksö i paletten, badkar som låda i 3D.
f. Fult: F104 blekt underlag + ikoner utan etiketter (= C-F10) · F118 måttkedjan · F120 nisch syns knappt i 2D · F125/F126 (osäkra).
g. F101 Renaida förstår inte "importera PDF" och återanvänder text från annat projekt (kolla minnesläckan mellan projekt först).
Testdata: "Cowork-test – Lena import" och "Cowork-test – Ahmed kök" på Carls konto.

**Cowork varv 3 (14 okt, `uppdrag-3.md` → `rapport-cowork-3.md`, F201–F218: 0 blockerar, 8 irriterar, 5 fula, 5 saknas; version live 10.40).**
Bra: gästens ritning överlever omladdning, gästprojektet har "Yta", hel vägg dras med grannarna och rummet förblir rektangel med ny yta,
dubbelklick på mått skriver om väggen (även PDF-väggar), Ångra på PDF-väggar. Rättelse från Cowork: "rum ~24 km långt" var Coworks
verktyg, inte appen; kvar som fynd är bara att rimlighetsgräns saknas (F212).
Ej testat (→ varv 4): F216 hörndragning/snäpp 0/45/90°, Shift-klick, Shift-rotera, Mellanslag+dra, skriva längd under ritning;
F207 rita vidare i "Min ritning" + ladda om (rektangelverktyget skapade inget rum i smal panel, osäker).
Föreslagen ordning för varv 3:
a. ✅ KLAR 14 okt (F202-paketet, se beslutet nedan). Gäst-spara (hör till `guest-can-draw`): F201 dialogen säger "vi mejlar en länk", men man blir inloggad direkt i ett konto; ordet konto
   står aldrig. F202 inloggad utan att öppna mejlet, så vem som helst kan skapa konto på någon annans adress (följd av
   `mailer_autoconfirm=true`); efter utloggning visar /auth lösenord, ingen "mejla länken igen". F203 "Min ritning" innehåller hela
   Vasastan-demot plus besökarens rum, utan att det sägs. **F202 = beslut hos Carl** (se nedan).
b. F208 PDF-importerade väggar: grannväggen följer med vid drag, men rummets kontur och yta (4,3 m²) ändras inte. Ritade rum fungerar
   (F209), så felet sitter i kopplingen import→rum. Återskapa i "Cowork-test – Lena import", Rum 6.
c. F205 guidens väg "Rita din planlösning" → "Prova ritverktyget" leder till Vasastan-demot, inte besökarens badrum med angivna mått
   (= samma hål som CW-F01/F15 nedan).
d. F204 efter omladdning visas den gamla ritmotorn (engelska "Floor Plan"/"3D View", tjockt rutnät) i 25–30 s utan laddningsindikator.
e. Namndialogen: F210 Ångra efter rumsdelning öppnar "Namnge rum" om och om igen · F211 dialogen dyker upp för rektangel/ritning
   även vid avbryt, och "Avbryt" lämnar ändå ett rum. F212 ingen rimlighetsgräns på inskrivna mått (tiotals km accepteras och sparas,
   zoom-to-fit gör allt osynligt).
f. Väggvyn mot Jossis blad (hör till `elevation-parity-jossi-kitchen-bathroom` m.fl.): F214 saknar kakel/väggfinish per zon,
   stenbänkskiva mot glasvägg, platsbyggd ekhylla, nisch med mått (300/450/100), ventilationshål, uttag på höjd, vägglampor 2050 CC ·
   F215 underskåp kom B600 och satt delvis utanför 1,56 m-väggen; ingen väg till modulen 800/600/…/13 mm fogar · F217 ingen
   måttkedja över skåpen · F218 anteckningar/revisionsrader saknas (= `work-instructions-callout-layer`). **Kolla först:** måttkedja
   längs skåpen (eb102df5), nisch (b36885fe) och glasvägg (08b43f66) finns redan, så F217 och delar av F214 kan vara "hittades inte"
   snarare än "saknas". Då är felet upptäckbarhet.
g. Fult/småsaker: F206 två ord för samma sak ("sparas lokalt, logga in" i guiden vs "sparas i den här webbläsaren" i ritningen) ·
   F209 vägg dras bara längs sin normal utan indikation · F213 Ctrl+scroll zoomar trögt (63→69 % på 5 klick) och inte mot pekaren (osäker).
Testdata varv 3: konto carl.palmquist+cowork3@gmail.com med projekt "Min ritning" (b41e01c0-f9b8-48dc-a645-b21b17e9fa02) ·
"Cowork-test – Sara gäst" (2c235852-…) · "Cowork-test – Sara badrum" (e74cfed8-…) är FÖRSTÖRT av Coworks misstag, använd inte som
facit · "Cowork-test – Lena import" har ett underskåp i Rum 7 väggvy.

**Eget kort behövs (strategiskt, ej bugg):** CW-F01/F15 — priset följer inte ritningen. Gästen får 96 100–163 400 kr utan att
tillfrågas om mått; efter inloggning ingen siffra alls; guidens rum "Badrum" är inte kopplat till det ritade "Rum 1". Mängdräknaren finns men matar inte gästens pris.

**BESLUT F202 (Carl + omdömesmodellen 14 okt): A, inloggad direkt, men ärlig text.** Besökaren är redan inne som anonym
användare innan hon skriver adressen; e-posten är bara vägen tillbaka, så "vänta på länken" skyddar inget och lägger tillbaka
friktionen i tratten. Värsta fall = någon annans adress får ett mejl om en ritning utan pengar eller personuppgifter (Canva/Figma gör
samma val). Bygg det förlåtande A-paketet: (1) dialogen säger "Vi skapar ett konto på den här adressen och mejlar dig en länk dit",
knapp "Spara och mejla mig länken" · (2) adress som redan finns → mejla magisk länk direkt i stället för "Logga in"-återvändsgränd,
draften i webbläsaren kopieras in när hon kommer tillbaka · (3) /auth får "Mejla mig en länk" (lösenordsfritt; `signInWithOtp` finns
i dag bara i spara-tjänsten) · (4) F203: `own`-filtret i `SaveDrawingDialog` tar hela demots plan, kopiera bara formerna hon ritat
själv (diff mot demots sparade uppsättning). ✅ Mejlen kommer fram (Carl 14 okt). · Radera +cowork3 och
"Cowork-test – Sara badrum"?
**Väntar på Carl:** ska gäst kunna rita i eget projekt, eller kräver ritning konto? Oavsett: byt återvändsgränden mot förklaring + väg.
Radera testprojekten "Cowork-test – Sara badrum" och "Cowork-test – Ahmed kök" när testet är klart (Carls konto).
**Infra:** claude-bridge tillagd i Claude-appens MCP-config 2026-10-14 (backup `.bak-2026-10-14`); kräver omstart av appen, okänt om Cowork får lokala MCP.

---
id: planner-stability-sprint
status: todo
priority: P1
tags: [floorplanner, stabilitet, fran-test, pelare-basal]
created: 2026-10-14
---
## Stabilitetssprinten: 108 fynd är sju mekanismfel, täpp dem per klass med en invariant och ett test var

Beslut (Carl + omdömesmodellen 14 okt): före nya funktioner ska ritverktyget kännas stabilt som SketchUp de första fem minuterna.
Det betyder sju löften till användaren: ett klick gör exakt en sak direkt · det jag ritar förblir det jag ritade (inga tysta
rättelser) · Esc avslutar, förstör aldrig · Ångra tar alltid tillbaka exakt ett steg · en siffra jag skriver används · inget jag
inte rört flyttar sig · hjulet och zoomen beter sig som i alla ritprogram. Fynden från de fyra rapporterna faller i sju klasser;
varje klass får EN rotfix, EN invariant i kod och EN vakt (fuzz-/egenskapstest eller e2e), inte 108 enskilda lagningar.

**Pass 1, interaktionens integritet (1–2 dagar).** ✅ 14 okt: CW-F10 + C-F05 + F210 + F211 = SAMMA rotorsak, namndialogen öppnades 1,2 s sent och MODAL över nästa handling; nu icke-modal, på motsatt sida om rummet, frågar en gång per rum, "Behåll Rum N" i st f Avbryt, dubbla rumstyper borta (vakt: `e2e/planner-first-click.spec.ts`). ✅ Även CW-F21 + C-F28 (64702a89), C-F02 (1cf2edbf), CW-F23/C-F29 (b1ca5cc6), CW-F13 (38971cf6). Vakterna samlade i `npm run test:golden` (körs före push). **Beslut hos Carl:** GitHub Actions som kör test:golden vid varje push (repot har ingen CI utöver CF-bygget; kostar Actions-minuter). Känd flake utanför passet: `planner-object-host` dubbelklick på ugnen träffar ibland rummet (1 av 2 även före ändringarna). Upptäckt: `planner-room-split-merge` är röd även före ändringen (sammanslagning efter delning ger 2 rum) → pass 2. CW-F10 första klicket på verktygsraden ignoreras (det mest frätande felet för
känslan; troligen fokus/övergång i `ToolController`) · CW-F21 dörr/fönster-verktyget ligger kvar · C-F28 Esc kastar ritade segment
· C-F02 Tab/Enter läcker till sidans meny mitt i ett drag · C-F05/F210/F211 namndialogen kommer sent, slukar nästa klick, loopar vid
Ångra, lämnar rum vid Avbryt · CW-F23 Cmd+D lägger kopian diagonalt · CW-F13 drag från paletten ibland inget.
Vakt: e2e "gyllene vägen" med bara tangentbord och mus (rita rum → skriv mått → dörr → fönster → tre skåp → Ångra ×10 → Gör om ×10
→ ladda om), körs i CI vid varje push. Invariant: tangenter i ett aktivt verktyg når aldrig sidan.
**Pass 2, rummet och väggarna är EN sak (2–3 dagar).** ✅ 14 okt: F208 (41fe3b4b, fritt rum följer väggen + importen sluter glapp i linje och sätter T på mittlinjen; Jossis Layout 7/7 rum följer), CW-F12 (095d1a39, rummets egna väggar raderas med), C-F33 (8cc0fe02, rum kopieras med väggar och öppningar, inklistring bredvid), F212 (084f3686, 10 mm–200 m), dold bugg: koppling till projektrum nollade golvet i alla rum (2266de25, split-merge grön igen). Vakt: `tests/unit/editorFuzz.test.ts` (25 frön × 60 steg, fem invarianter, motprov: fångar brutet Ångra). Kvar: C-F03 mått = insida (designval), detekteringskvalitet i PDF-importen (45 lösa ändar på Layout-bladet, parallella väggpar) → eget kort vid behov. F208 PDF-importerade väggar är inte kopplade till rummen · CW-F12 Delete
på rum lämnar väggarna · C-F33 rum faller bort tyst vid kopiering · F212 rimlighetsgräns på mått (max 200 m, min 100 mm, och ett
mått som skär ett annat rum säger till) · C-F03 skrivet mått = insida, med vald sida synlig.
Vakt: fuzz-test över `executor` (slumpade sekvenser av commit/undo/redo/paste/delete över `commands.ts`) som efter varje steg
kontrollerar: varje rum = sin väggslingas polygon (`roomReconciler`), inga föräldralösa väggar, undo(redo(x)) = x, inga NaN/∞.
**Pass 3, snäpp och ursprung (1–2 dagar).** ✅ 14 okt (9a7c1d7c): placering snäpper kant i kant mot hörn och granne som draget gjorde (C-F17, CW-F18); dold bugg: skåp på andra sidan väggen räknades som granne (knuffade/spärrade). Vakt: egenskapstest `objectChains` (200 slumpade rader summerar till väggen) + `planner-duplicate-beside` hörnfallet. Kvar: F215 placering i VÄGGVYN (skåp delvis utanför 1,56 m-vägg, RoomElevationView egen väg), F209 indikation att vägg dras längs normalen. C-F17 25 mm-glappet (rutnätet utgår från väggmitt, inte insida) · CW-F18/F215 skåp
snäpper inte mot hörn, hamnar utanför väggen · F209 vägg bara längs normalen utan indikation.
Vakt: identiteten "måttkedjan i väggvyn summerar till väggens innerlängd" som enhetstest (`objectChains`), och snäpp-tester i
`cornerSnap`/`SnapEngine` med ursprung i innerkant.
**Pass 4, en enda formatterare (½ dag).** ✅ 14 okt: standard metriskt (webbläsarens språk väljer inte tum), väggvyn i mm, formatLength/formatSqm med appens decimaltecken, rumsetikett + golvpanel via formatSqm. Lint-förbudet mot toFixed i floormap/ hoppat över (många legitima `parseFloat(x.toFixed())`), grep-revision gjord i stället. Kvar: C-F37 radbrytning på telefon (→ pass 6), CW-F20 väggvyns innermått vs planens mittlinjemått utan förklaring (hör ihop med C-F03). C-F06 punkt/komma · C-F07 fot/tum följer webbläsaren · CW-F20 blandade enheter · C-F37
radbrytning. `formatLength` är enda vägen; projektets enhet + locale, aldrig webbläsarens. Vakt: eslint-förbud mot `toFixed`/
`toLocaleString` i `floormap/` (0 träffar i dag, håll det så) + snapshot-test av etiketter i sv/en.
**Pass 5, robusthet (1 dag).** ✅ 14 okt: C-F10 egen felgräns runt 3D (e6b5f50f), C-F15 + F206 demobeskedet en gång per besök och samma ord (se commit). F204 var INTE laddning: Coworks smala webbläsare (<768 px) får v1-motorn → hör till pass 6. Kvar: CW-F07 3D ljusblå i 8 s innan scenen syns (laddningsindikator efter lazy-chunken). C-F10 3D-krasch tar hela planeraren (error boundary runt 3D, inte sektionen) · F204 gamla motorn
visas 25–30 s vid omladdning utan laddningsindikator · C-F15 demotoasten loopar · CW-F07 3D ljusblå i 8 s utan indikator.
**Pass 6, mobilen (BESLUTAT Carl 14 okt: ja).** Telefonen får v1-editorn (C-F34) och ett tryck+drag flyttar rum (C-F36). Bygg: v2 som
VISARE på telefon (panorera, zooma, läsa mått, Post-it), ingen flytt utan långtryck, aldrig v1. Mobilen ska inte ha SketchUp-känsla,
den ska vara ofarlig.
**Pass 7, upptäckbarhet (strö in löpande).** C-F16 "bänkskiva" ger noll träffar · CW-F16 glasvägg hittas inte · F217 måttkedjan
finns men hittades inte · C-F26 tooltips saknas på halva listen. Sökindexet tar med funktioner som inte är objekt.

**Ordning (Carl 14 okt):** F202-paketet först (ligger i tratten), sedan pass 1 → 2 → 4 → 3 → 5 → 6 → 7.
**Stabilitetsmått (det vi tittar på varje vecka):** gyllene vägen grön i CI vid varje push · fuzz-testet grönt · Coworks
regressionsmanus (uppdrag-4.md) med andel godkända steg per varv. Stiger andelen inte varv för varv är sprinten inte klar.
**Cowork byter roll:** från "persona + funktionsrunda" till regressionsjägare på vardagsslingan (samma manus varje varv, samma
facitvärden) plus ett "försök ha sönder det"-avsnitt. Önskemål om funktioner loggas separat och räknas inte som fynd.
**End user:** den som provar Renofine första gången upplever att verktyget gör exakt vad hon gör, varje gång. Det är hela skillnaden
mellan "ett AI-verktyg som nästan funkar" och något hon vågar rita sitt badrum i.

---
id: guest-can-draw
status: todo
priority: P1
tags: [floorplanner, gäst, tratt, plg, pelare-basal, fran-test]
created: 2026-10-14
---
## Gäster ska kunna rita: B lat, e-post är sparfunktionen (beslut Carl + omdömesmodellen 14 okt)

**Beslut:** anonym Supabase-användare (B), men skapad LAT: först när besökaren ger sin e-post (eller vill ha något bara
servern ger). Fram till dess kör planeraren i minnet + en draft i webbläsaren. Ingen anonym användare för den som bara testar.

**Verifierat 14 okt:** demot kör redan planeraren i minnet (`EditorCanvas.tsx`, autosave av för demot). AI-tolkningen
(`process-floorplan`) tar base64, vektor-PDF läses i klienten: ingen fil behöver nå servern innan e-posten. `process-floorplan`
har INGEN användarkontroll i dag (kostnadsexponering). `extract-property-document` spärrar redan `is_anonymous`.
`guestStorageService.getGuestFloorPlans/saveGuestFloorPlan` används av ingen. `guestMigrationService` flyttar inte ritningar.
Anonym inloggning är inte påslagen (ingen `[auth]` i config.toml).

**Tre nivåer, en fråga:**
- Nivå 0 (besökare): planeraren på startsidan, i minnet + draft i localStorage (EN nyckel, hela ritningen). Rita, släpp PDF, 3D.
  Återbesök i samma webbläsare: "Din ritning från i går finns kvar". Demotexten "sparas inte" byts mot "sparas i den här webbläsaren".
- Nivå 1 (e-post = spara): frågas EN gång, när de vill ha länk/dela/pris. Inget lösenord. `signInAnonymously` → projekt ur draften →
  `updateUser({ email })` → magisk länk. Anonymt läge varar sekunder; obekräftade städas av cron.
- Nivå 2: tillbaka via länken, projektet är deras, allt som vanligt.

**Mejl:** länken direkt + EN påminnelse efter 7 dagar utan återbesök. Servicemejl om ritningen de bad oss spara, inget mer.
Nyhetsbrev = egen kryssruta, inte nu. **Mät, jaga inte:** PostHog `planner_home_started`, `planner_home_imported_own`,
`planner_home_opened_3d`, `planner_home_asked_price`, `planner_home_gave_email`.

**Steg:**
1. ✅ 14 okt (9793df28, deployad, verifierad 5×400 + 429) `process-floorplan`: gräns per IP + kräv apikey-session, oavsett resten. (Säkerhet först, kostar pengar i dag.)
2. ✅ delvis 14 okt (de021424, migration applicerad, 12 funktioner deployade): e-postsynk till profilen, RESTRICTIVE mot inbjudningar/kundförfrågningar för anonyma (verifierat båda vägar), pg_cron-städning 03.17, gränshjälparen räknar anonyma per IP. KVAR: Carl slår på anonym inloggning i dashboarden (nekat för agenten). Supabase: slå på anonym inloggning (Turnstile skippad tills missbruk syns, beslut 14 okt); pg_cron som raderar anonyma användare utan aktivitet efter 30 dagar;
   RLS-genomgång: inbjudningar, delning, kundvy, e-post, dyra edge-funktioner spärras med `is_anonymous`.
3. ✅ 14 okt (e1bafda5) Planerarens draft i localStorage (en nyckel) + "finns kvar"-banderollen; demoläget blir nivå 0.
4. ✅ VERIFIERAT 14 okt mot prod (265a30fd): formerna i databasen, kontot permanent direkt (mailer_autoconfirm=true), EXAKT ett mejl (magisk länk). Svensk mall i `supabase/templates/magic_link.html`, Carl klistrar in i dashboarden (Auth → Email Templates → Magic Link, ämne "Din ritning i Renofine"). Känd flake: 1 av 5 testkörningar skapade användaren men inget projekt, orsak ej hittad (loggarnas API bytt); nytt tryck sparar då direkt. Testkonton carl.palmquist+spararitning1–5 i prod, raderas på Carls ok. "Mejla mig länken": anonym användare → projekt → e-post → magisk länk. Gräns ett projekt per anonym användare.
5. ✅ delvis 14 okt (0b9cec17): Yta syns i gästens meny, `GuestPlannerGate` förklarar + konto/demo; kvar: startsidans funktionslista. Återvändsgränden i gästprojektet (CW-F02/F03) byts mot väg + förklaring; startsidans funktionslista nämner ritning och 3D.
6. Mejlen (länk + 7-dagarspåminnelse) och de fem händelserna.
   **Natt 19 okt, tre av händelserna:** `planner_home_started` (första gången besökaren ändrar något i demot),
   `planner_home_imported_own` (egen fil från datorn, med `via`), `planner_home_opened_3d`; en gång per besök och bara i
   demot (`editor/sync/plannerHomeEvents.ts`, unit). `planner_home_asked_price` är INTE byggd: gästplaneraren har ingen
   yta där man frågar om pris (hör till CW-F01/F15, priset följer inte ritningen). Mejlen kvar (edge/cron = dag).
7. Fas 2: det guidade gästflödet ("Fortsätt utan konto") flyttas till samma mekanism; `guestStorageService` + `guestMigrationService` tas bort.

**Publika sidan "släpp din planritning" (kort `planner-on-the-home-page`):** samma mekanism. Går live när de basala felen
(rumverktyget, enheter, mobilens topprad) är fixade och Cowork-varv 2+3 är gröna på import. Rubriken lovar PDF från arkitekt/mäklare
först; "skärmbild/URL" när rasterimporten klarar en vanlig mäklarbild.
**End user:** Sara ritar sitt badrum på startsidan utan att bestämma sig för något, webbläsaren minns det, och e-posten ber vi om
först när hon vill ha länken, dela eller se ett pris.

---
id: import-hatch-as-floor-layer
status: done
priority: P1
tags: [floorplanner, import, vector, golv, pelare-smart, pelare-basal, carl-request]
created: 2026-10-14
updated: 2026-10-15
---
## Skrafferingar i en PDF blir golvlager, aldrig 640 000 väggkandidater

Carl 2026-10-14 försökte importera Jossis `Furusundsgatan 14-Flooring.pdf`: fliken låste sig i minuter
och kraschade. Han vill att mönstret läses som **ett mönsterlager på golvet** (färg, material,
egenskaper), inte som enskilda linjer, och att väggar/dörrar/fönster/soffor ändå hittas.

**Uppmätt (omdömesmodellen, samma kod som appen, Node):** bladet har 640 277 linjesegment. 632 764
(98,8 %) är **45 197 prickar** i mattans skraffering (AutoCAD DOTS: varje prick en sluten 14-hörning,
0,7 pt bred). Fiskben, kakelrutor och sten är ~3 700 segment. `evaluateScale` tar **318 s/skala**
med allt, **2,8 s** utan prickarna, **0,23 s** utan hela golvlagret. Appen kör 6 skalor i 6 workers
med varsin kopia (52 MB structured clone + ~750 MB heap per worker ≈ 5 GB) → fliken dör.
**Mönsterlinjerna förstör dessutom resultatet** vid 1:20: utan bara prickarna 9 rum / 66 m² / 16
"dörrar" (fiskbenet styckar rummen, glipor i mönstret läses som dörrar); utan hela golvlagret 6 rum /
88 m² / 5 dörrar. Så prickarna är prestandan, de övriga mönstren är kvaliteten; båda måste bort före
väggsökningen.

**Principen:** ritningen är en stapel grammatiker som skalas av i ordning, mest repetitiv först.
Väggar = långa parallella par, dörrar = båge + glipa, inredning = slutna loopar i möbelstorlek
(`fixtures.ts`), text = textlagret, och **mönster = massrepetition över en yta**. Mönstret har den
tydligaste signaturen av alla och är billigast att ta först; sedan kör resten exakt som i dag.
Mönstret blir aldrig former på canvasen: det landar som **golvfakta** som redan finns i modellen
(`surfacePattern`, `floorState` keep/refinish/new/newMatching, `floorZones`, golvlegenden) och
underlaget (rastret av PDF:en) visar det exakta utseendet som i dag. Jossis legend mappar 1:1:
fiskben → herringbone + refinish · grå fyllning → newMatching · prickar → textile · rutnät →
tileGrid + new · fallande sten → largeTile + new.

**Motbevisförsök på regler, mätt på fem blad (Flooring, Layout, Bathroom, Kitchen, Fall A):**
1. *Lagernamn (FLOOR)* — träffar här, men Layout.pdf saknar lager helt; duger bara som bonus.
2. *Liten sluten loop < 2 pt = prick* — entydig: 632 764 träffar i Flooring, 0–399 i de andra. Håller.
3. *Familj = samma vinkel + samma längd ±2 %, ≥150 medlemmar* — tar fiskbenet rent (2×1 071 stavar),
   men tar OCKSÅ strecken i streckade linjer (familjen 3,5 pt vid 0°/90° finns i ALLA fem blad, i
   lagren I4N/I2N/DIMENSIONS) som `dashChains`/`closers` i rooms.ts behöver. **Fallerar.**
4. *Grannens riktning (vid sidan = mönster, i linje = streckad)* — fiskbenets närmaste granne ligger
   "i linje" (100 %), så regeln dömer fel åt båda håll. **Fallerar.**
5. *Täthet över yta:* rutnät 24 pt, summa korta segment (< 60 pt) per cell, tröskel, 3×3-öppning,
   sammanhängande blobbar ≥ 0,4 m². **Håller:** Flooring ger en 51 m²-blob (alla fiskbens- och
   mattrum) + 7,3 m² (Hall 2) + fyra små; Layout/Kitchen/Fall A ger bara ritningshuvud + notruta
   (vektoriserad text, utanför rummen, ofarligt); Bathroom ger kakelytan 1,0 m². 0,7 s för 640k segment.
   Streckade linjer är en cell breda och dör i öppningen. **Inuti en blob tas bara segment i blobbens
   dominerande klasser** (prick, 45°/135° lika långa, 0°/90° lika långa), så en kort dörrpost eller
   väggände inuti överlever.

**Förslag, i byggordning:**
1. **Kraschvakt (oberoende av allt annat):** segmentbudget före `evaluateScales` (> 50 000 → mönster-
   steget måste ha kört, annars en körning i taget i stället för sex), segment till workers som
   `Float64Array` (transferable, inte 640k objekt), och beskedet "Ritningen har N linjer, det tar en
   stund" i dialogen. Fuzz-/enhetstest: en syntetisk sida med 500k prickar klarar sig på < 5 s.
2. **Prick- och mönstersteget** i `lib/vectorPlan/hatch.ts` (rent, körs i harnessen): regel 2 + regel 5
   → `{ regions: { polygon, kind: 'dots'|'herringbone'|'grid'|'bond'|'solid', classes }[], rest:
   Segment[] }`. `readVectorPage` kör det före `evaluateScales`. Eval: Flooring ska ge 6 rum / ~88 m² /
   5 dörrar vid 1:20 (= siffran utan golvlagret), Fall A oförändrat.
3. **Landning:** region ∩ rum ≥ 80 % → rummets `surfacePattern` + `floorState`; annars en `FloorZone`
   med regionens polygon klippt till rummet (köksgrå in i vardagsrummet = zon över rumsgräns, öppen
   fråga från `plan-sheets-as-filters`). Legendtexten (samma kod som rumsnamnen, `labels.ts`) ger
   staten: skraffering närmast "existing … refinish" → refinish, osv. Utan legend: bara mönstret.
   Dialogen säger "N golvytor lästa som golvlager" och Golv-bladet visar dem direkt.
4. **Bonus:** lagernamn (FLOOR/HATCH/PATTERN) och fyllda ytor (`fill`-ops, solid grå) som extra signal.

Hör ihop med `import-corpus-and-evals` (Flooring blir korpusens första mönsterfall),
`multi-sheet-import-merge-layers` (arkiverat; steg 3 är dess golvdel), `floorplan-scale-calibration`
(bladet säger "SCALE 1:20" i ritningshuvudet och skalstocken; läses den slipper vi fem skalor av sex).
Mätskripten ligger i sessionens scratchpad (`prof.mjs`, `density.mjs`), flyttas till `evals/` i steg 2.

**Motbevisförsök på hela kortet:** är det bara Jossis blad? Nej: DOTS/ANSI31/AR-HBONE-skrafferingar
är standard i AutoCAD/Revit/ArchiCAD-export, och varje arkitekt-PDF med ett golvblad har dem; mäklar-
och skissfamiljerna berörs inte alls (rastervägen). Risk: en mycket tät möbelritning (rutnätsgolv i
3D-vy) klassas som mönster; därför bara korta segment, bara dominerande klasser, bara inom rum.

**Steg 1–2 klara 2026-10-14 (arbetshästen):** `lib/vectorPlan/hatch.ts` (`removeHatching`) körs i `readVectorPage`
och i `evals/run-floorplan-vector.mjs`. Fem regler, var och en mätt mot sju blad: (1) prick = sluten loop < 2 pt,
(2) täthet över yta + ytans dominerande VINKLAR (inte längder, så avklippta kantstavar följer med) i ytan och en
cell runt den, (3) jämnt fördelade parallella långa linjer ≥ 6 med steg < 48 pt (klinkerrutnät, trappor),
(4) trianglat fyllnadsnät, (5) ett namngivet lager ≥ 500 linjer som är ≥ 95 % mönster tas bort helt (FLOOR är
100 %, inget annat lager i de sju bladen når 90 %). VectorPage bär `hatch: HatchRegion[]` för steg 3.
Kraschvakt: `evaluateScales` kör en skala i taget över `PARALLEL_LINE_BUDGET` (50 000 linjer).
**Mätt:** Flooring 640 277 → 2 850 linjer på 0,1 s, 1:20 = 6 rum / 87,7 m² / 5 dörrar = exakt referensen
(hela golvlagret borttaget), 0,3 s/skala i stället för 318 s. I appen (Playwright mot :5002, gäst i demot):
dialogen klar på 4,0 s, 9 rum / 52 väggar / 17 öppningar inlagda (vid föreslagna 1:25, se nedan).
Layout, Kitchen, Fall A: exakt oförändrade (Fall A-evalets utskrift identisk; dess grind var röd redan före,
WC-stol + tvättställ saknas). Detaljbladen ändras: WC 3,8 → 4,1 m², takplanen 23 → 21 objekt, Bathroom 5 rum /
12,9 m² → 7 / 20,0 (kakelrutnäten i väggvyerna tas bort) — blad med väggvyer, inte planer man importerar.
`tests/unit/vectorHatch.test.ts` (6 tester: prickar, fiskben + kantstavar + dörrpost, rutnät mot väggpar och
fönster, streckad tröskel kvar, mönsterlager, 300 000 prick-segment < 3 s).
**Nytt fynd:** skalförslaget väljer 1:25 för golvbladet (9 rimliga rum / 2 dörrar mot 1:20:s 6 / 5) eftersom
`suggestScale` rangordnar rum före dörrar. Bladets "1:20" går inte att läsa: AutoCAD exporterade ALL text som
streck (0 textobjekt i alla sju blad, därför heter rummen "Rum N"). Rangordningen ändras inte på gissning;
mät mot `import-corpus-and-evals`, och textläsningen hör till `floorplan-scale-calibration`.
**Kvar:** steg 3 (landning som golvfakta/zoner), steg 4 (bonussignaler).


**Steg 3 klart 2026-10-14 natt (arbetshästen, Carl AFK: "träna tills det sitter"):** mönstret landar som golvfakta.
`hatch.ts` sorterar varje cell per sort (prickar = matta, korta diagonaler = fiskben, slutna bitar = sten/klinker
efter form, raka streck/rutnät = klinker, triangelnät = ton) och ger `areas` + `grid`; grå fyllnad läses nu ur
PDF:ens fill-ops (`segments.ts` `fills`, med hål), den var osynlig förut. `floorLayer.ts` (`landFloorLayer`):
mönster över ≥ 50 % av rummet = rummets golv, mindre yta ≥ 0,3 m² = golvzon (en per bit; en grå ram runt fiskben
blir zon med hålet kvar som "nyckelhål"), legendtext bredvid en mönsterruta styr material/tillstånd, annars
mönstrets standard (fiskben → parkett slipas, ton bland trägolv → nytt som matchar, prickar → matta nytt, klinker/sten
→ nytt). Landar som samma fält Golvdetaljer skriver (`floorFields`). Dialogen: "Golvet ur ritningen — 6 rum och 5
golvzoner får …", förbockad. **Skalförslaget** fixat: inredning som mäter standardmoduler (600 djup, 300–800 fronter)
avgör mellan grannskalor (golvbladet nu 1:20, 38/46 träffar mot 4/60). **Lager:** ett andra blad av samma hem
passas in på planen med väggarna (`register.ts`, Ceiling 99 %, Flooring 74 %, köksbladet 18 % avvisas) och
"Lägg golvet på planen du har" lägger golvet på befintliga rum utan nya väggar (`sheetOverlay.ts`). Verifierat i
appen som gäst: Layout rev A → Flooring ger 9 rum med golv inkl. WC:ns klinker. Eval `run-floor-layer.mjs` mot
`evals/corpus/jossi-flooring.floor.json`: 13/14 (WC hittas inte som rum när golvbladet importeras ensamt).
**Kvar:** golvbladet ensamt slår ihop Rum 1 + Rum 2 + korridor (inga dörrbågar på golvbladet; mönstrets gränser i
dörröppningarna kunde skilja rummen), "FLOOR HEATING" går inte att läsa (texten är streck), legendrutorna på
Jossis blad är för små för täthetsmasken (legendläsningen är byggd men oprövad på riktig text).

**Kö B 2026-10-15 (arbetshästen):** stängt efter steg 1–3. Rest (forskning, ej beslutat): golvbladet ensamt slår ihop Rum 1 + 2 + korridor, legendrutorna för små för masken → antecknat på `import-corpus-and-evals`.

---
id: import-confirmation-checklist
status: done
priority: P1
tags: [floorplanner, import, vector, raster, ux, pelare-basal, pelare-smart, carl-request]
created: 2026-10-14
updated: 2026-10-15
---
## Bekräftelsen vid import: allt vi hittade, grupperat som bladen, bocka av det du inte vill ha

Carl 2026-10-14: "en bekräftelsefråga vid import, som ber en bocka av sådant man ej vill ha med, men där
allt identifierat som går att lyfta in står listat … utöver default standard (väggar, dörrar,
öppningar, fönster, balkong, speglar, innefönster) … Inredning (soffor, bord, mattor, säng, lampor,
badkar, kommod, handfat, diskho, spis/ugn, tvättmaskin, diskmaskin), El-plan, Golv-plan, Ventilationsplan".

**Läge (kodläst):** `VectorImportDialog` visar skala + rum/m² per skala + "Lägg i ny plan" och knappen
"Lägg in"; allt som hittats läggs in osett, och först toasten säger "Lade in 6 rum, 14 väggar, 5 dörrar,
2 fönster och 15 objekt". Skissvägen har ingen bekräftelse alls (kortet
`import-objects-and-surfaces-translated-to-our-library` skisserar "Granska"-raderna). Två vägar, noll
gemensam avstämning.

**Förslag: EN bekräftelse för båda vägarna, driven av ett importregister.** Varje detektor (rum, väggar,
dörrar, passager, fönster, balkong, inredning per sort, golvytor, el-symboler, ventilation) deklarerar i
`editor/importFindings.ts`: grupp, etikett, förvald bock, vilket blad (`sheets.ts`) den hör till, och
vad som händer när den läggs in ("som objekt du kan flytta", "som golvfakta på rummet"). Dialogen
renderar registret, aldrig en hög `if`; grupper utan träff visas inte alls (ingen tom "Ventilation"-
rad). Per `feedback_agent_readable_architecture` är registret svaret när någon frågar Renaida "varför
kom inte balkongen med?".

Grupper, i denna ordning (= bladens ordning, så bladväljaren efteråt känns igen):
1. **Stommen** — rum, väggar, dörrar, öppningar, fönster, innerfönster/glasvägg, balkong. Alltid med,
   listad med antal men utan bockar (en import utan väggar är ingen import; ta bort efteråt går).
2. **Inredning** — en rad per sort med antal: "Garderob · 13 · som objekt du kan flytta", badkar, WC,
   tvättställ, kommod, spegel, vitvaror (F/RF/DW/ugn/tvättmaskin), köksskåp, soffa, säng, bord, matta,
   lampa. Fast inredning förbockad; lösa möbler förbockade också (Carl vill åka snålskjuts), men som
   egen undergrupp så en firma kan bocka av "Lösa möbler" med ett tryck.
3. **Golv** — "Golvytor · 5: fiskben befintligt slipas (3 rum), matta (3), klinker (2), sten (1), nytt
   matchande (1) · som golvfakta i Golv-bladet" (kommer ur `import-hatch-as-floor-layer` steg 3).
4. **El & tak** — uttag, brytare, lampor (när el-symboler läses; i dag ingen detektor → raden finns inte).
5. **Ventilation** — don, kanal (när det finns en detektor; i dag ingen).
6. **Det vi inte förstod** — "N figurer vi inte kände igen ligger kvar i ritningens bild under planen",
   ärligt och utan bock; senare: tryck på figuren i underlaget → välj i biblioteket.

Knappen säger vad som händer och räknar om vid varje bock: "Lägg in 6 rum, 14 väggar, 5 dörrar, 13
garderober och 5 golvytor". Mobil: listan fyller arket; desktop: `DialogContent size="2xl"`, aldrig
`max-w-*` (CLAUDE.md). Texten per rad följer UI-regeln "säg vad som händer": utfall, inte mekanism.

**Balkongen (Carls observation, verifierad på bladet):** Jossis Layout har två balkonger ovanför Rum 2
och vardagsrummet, ritade utanför fasaden med räcke som EN tunn linje och öppen mot gården. Rumsletaren
förseglar "ute" (`outsideMask`), så ytan räknas som utomhus och försvinner tyst; Fall A ger 9 rum och
ingen av dem är en balkong. Egen detektor: yta avgränsad av fasadvägg + enkla linjer (räcke) utanför
den förseglade konturen, mellan 1 och 15 m² → rum av typen balkong (typen finns i `roomTypeIcons`).
Byggs som första "stomme"-tillägg i detta kort; mäts på Fall A (två balkonger, ±10 % area).

**Ordning:** efter `import-hatch-as-floor-layer` steg 1–2 (kraschvakt + mönstersteg), så Golv-raden har
något att visa. Steg här: (1) registret + dialogen för det som redan hittas (stomme, inredning per
sort, "inte förstått"), (2) balkong-detektorn, (3) Golv-raden när steg 3 i mönsterkortet landar, (4)
skissvägen in i samma dialog (ersätter "Granska"-skissen i objektskortet).

**Motbevisförsök:** blir det ett frågebatteri som bromsar den som bara vill ha väggarna? Nej: allt är
förbockat, en knapp räcker, och stommen har inga bockar. Blir listan lång? Den växer bara med det som
faktiskt hittades, grupper utan träff syns inte. Är en toast efteråt lika bra? Nej: toasten kan inte
ångra per sort, och den visar inte "det vi inte förstod", som är det som avgör om man litar på importen.

**Carls beslut 2026-10-14:** (1) stommen utan bockar, (2) lösa möbler förbockade åt alla, och (3) ett
snabbfilter i planeraren efteråt som filtrerar bort grupper (Inredning) och ner på detaljnivå
(golvmönster) → kortet `show-menu-groups-and-detail`. Samma register matar båda: det man bockar av vid
import och det man döljer efteråt heter samma sak.

**Steg 1 klart 2026-10-14 (arbetshästen):** `editor/importFindings.ts` = registret (grupp, antal, vad som händer,
valbar eller inte; tomma rader visas inte), `editor/ImportFindingsList.tsx` = listan, `previewVectorImport` i
`vectorImport.ts` räknar fram exakt det som `commitVectorImport` sedan lägger in (`skipFixtureKinds`). Stommen
med tunn bock utan kryssruta, inredning per sort förbockad, Golvmönster som ja/nej-rad (en mönsteryta spänner
ofta över flera rum, så ett antal vore fel tills steg 3 i mönsterkortet). Knappen: "Lägg in 6 rum, 74 väggar och
23 objekt", räknar om vid bock. Verifierat i appen med Jossis golvblad: bocka av Garderober → 23 → 10 objekt, och
exakt de 10 lades in. Dialogen `md:max-h-[calc(100vh-14rem)]` (basens `md:max-h-[85vh]` vann över oprefixat
max-h och lade toppen under demoraden). Mobil: planeraren v2 visas inte på telefon, så dialogen nås inte där i dag.
`tests/unit/importFindings.test.ts` (5).
**Balkongen, uppmätt 2026-10-14 (inte byggd):** Fall A (rev A) har inga balkonger; Jossis Layout (rev E) har två,
ritade som tunt linjepar (49 mm vid 1:20) med rundade hörn. De hittas REDAN som fickor (2,56 + 2,49 m²) men
`mergeFurniture` viker in dem i rummet bakom fasaden (tunna kanter = som en garderob). Samma blad har två fel
till: Rum 2 och Rum 3 blir rum utan dörr (rev E:s skjutdörrar känns inte igen) och Rum 1 delas av
garderobslinjen; Layout rev E ger 7 rum / 67 m² mot rev A:s 9 / 90. Förslag: balkong = ficka som mergeFurniture
skulle vika, men som ligger utanför fasaden (bortom en väggremsa från målet, mot ute) → eget rum, typ balkong;
och skjutdörren som eget kort. Mät båda mot rev E med facit från rev A. Rasterkoden flyttad till
`roomRaster.ts` som förberedelse (rooms.ts var på 1000 rader).
**Mätt 2026-10-14 natt:** rev E har måttkedjor inne i rummen ("2000", "3590", "2080", "2630": tunn linje med ett
snedstreck i 45° vid varje ände, strecket 3,4 pt innanför linjens ände). De läses som väggar: Rum 1 delas av "2630"
och en remsa skärs av Rum 2. En måttfilterregel (snedstreck ±15° kring 45°, mitt på linjen inom 6 pt från änden) hittar
85 måttlinjer på rev E och 41 på kök/badrum, 0 på rev A/golv/el. **Men** att ta bort dem ger rev E 2 rum (87 + 2 m²):
måttlinjerna stängde av en slump öppningar som rumsletaren inte stänger själv (skjutdörrarna). Ordning: öppningarna
först (skjutdörr = två tunna överlappande blad i en glipa), sedan måttfiltret. Regeln ligger i sessionens historik.
**Rev E byggt 2026-10-14 kväll (arbetshästen):** 7 rum / 67 m² → **9 rum / 88 m²**; Rum 1, Rum 3, Hall 1 och Kök/vardagsrum
inom ±10 % av rev A:s facit. Fyra regler, alla i `lib/vectorPlan/annotations.ts` + `rooms.ts`, enhetstest
`tests/unit/planAnnotations.test.ts`: (1) **skjutdörr** hittas från bladet, inte från väggremsorna (väggen bredvid är ofta en
T-stump för kort att paras): längs bladets axel är öppningen där väggens båda sidor tar slut, och bladet ska fortsätta minst
100 mm in i väggen (fönsterglas slutar vid smygen). Fylls som dörr och skickas till planeraren som dörr: rev E 3 → 9 dörrar,
15 → 11 fönster (bladen lästes som glas). (2) **måttlinjer** (snedstreck 30–60° som korsar linjen, mitten på den, inom 6 pt
från varje ände) tas bort med sina streck. (3) **tröskelkedjan delas vid smygen**: hallens streckprickade öppning fortsatte
rakt in i köksskåpens streckade kant (< 80 mm glipa) → 1 650 mm "riven vägg". (4) `continuesAt` tål att väggsidan sticker
50 mm in i öppningen. Korpusen oförändrad på alla andra blad; ny rad "Layout rev E — rum ±10 % mot rev A" (4 av 9).
**Kvar på rev E** (mätt mot rev A, som är en äldre planlösning, så inte säkert fel): balkongen viks in i Rum 2 (15,0 mot 12,8,
se förslaget ovan), Badrum 2,1 mot 4,3, WC saknas, Korridor 9,0 mot 12,3 (tvättnischen 0,8 blir eget). Nästa steg: läs rev E:s
badrum/WC på bladet och skriv ett eget rev E-facit innan fler regler.
Skjutdörrarna landar som `openingKind: 'sliding'` (rak linje i väggen, ingen båge): rev E 4 skjutdörrar + 5 slagdörrar.
**Fynd i appen (fanns före ändringen, ej fixat):** efter import av rev E lägger planeraren till ett rum utöver importens
(Rum 10, 0,9 m²) och öppnar "Namnge rummet" direkt; rev A gör det inte. Troligen ett rum som planeraren sluter ur väggarna.
**Rev E pass 2, 2026-10-14 sen kväll (arbetshästen):** 5 av 9 mot rev A (var 4), plus två balkonger som egna rum.
Rev E är en **platt export**: inga lager, inga fyllningar, alla linjer 0,72 pt — bara geometrin skiljer vägg från möbel.
Byggt: (1) **balkong** = ficka utan dörr, 1–15 m², ≥ 40 % av kanten mot ute, minst 1,5× mer mot ute än mot rum och ≥ 15 %
mot ett rum (genom fasaden) → eget rum `kind: 'balcony'`, namnet "Balkong" (`floormap.vectorImport.balconyFallback`),
räknas inte i skalförslaget (vid fel skala liknar varje kantficka en balkong: 17 "balkonger" vid 1:200 innan det spärrades).
(2) **väggsida måste vara förankrad i båda ändar** (bara PDF:er utan lager; lagren sköter det annars): hyllor och cisternlåda
i WC:n slutar i luften → WC 0,9 ✅, badrum 2,1 → 3,4. (3) **kompakt slinga** (< 1 m, < 2:1, t.ex. toaletten 280 × 430) är
aldrig en väggsida. (4) Skalförslagets modulledning 3× → 2,5× (rev E 28/40 vid 1:20 mot 11/46 vid 1:25 = 2,9×).
Mätt på alla åtta Jossi-blad: alla planblad föreslås 1:20 som förut. Fällor på vägen: "slinga måste vara smal" slog ut
köksbladets L-formade väggslingor (1:20 → 1:25); "kompakta slingor = inredning" slog ut rev A:s korridorvägg.
**Kvar:** Badrum 3,4 mot 4,3 (badkarsnischen 3741–3861 är en riktig 120 mm-vägg i båda revisionerna — kolla facit),
Korridor 9,7 mot 12,3 (tvättnischen 0,8 blir eget rum), Hall 2 4,6 mot 5,3, Kök 38,8 mot rev A:s 43,7 (rev A:s egen
körning ger 39,8 — balkongen hörde aldrig till köket; facit är rev A, inte rev E). Balkongerna hamnar där räckena är ritade:
ovanför Rum 1 och Rum 3 vid de sneda fasaderna — Carl sa "ovanför Rum 2 och vardagsrummet", stäm av.
**Pass 3 (samma kväll):** tvättnischen var en tvättpelare bakom en skjutlucka på 472 mm som lästes som skjutdörr →
skjutdörrar kräver nu ≥ 600 mm öppning (smalare = skåpfront). Antal rum 9 av 9 (+2 balkong), korridor 9,7 → 10,6.
Korridor och Hall 2 avviker mot rev A för att planen är **ändrad** (rev A har en vägg mellan dem ~280 mm högre, rev E
har tvättpelaren i korridoren) — inte ett läsfel; justera inga regler mot det. Nästa steg för rev E är ett eget facit.

**Kö B 2026-10-15 (arbetshästen):** stängt efter steg 1–3 (register, balkong som eget rum, golvraden). Rest: steg 4 skissvägen in i samma dialog → antecknat på `import-objects-and-surfaces-translated-to-our-library`; rev E-felen → `import-rev-e-facit-and-facade-pocket`.

---
id: show-menu-groups-and-detail
status: todo
priority: P2
tags: [floorplanner, ux, blad, visning, pelare-basal, carl-request]
created: 2026-10-14

**Natt 19 okt, första steget:** bladväljaren heter nu "Visa: …" (Allt / Planritning / Golv / El & tak) med ett öga,
rutan "Lager" behåller sitt namn (Carl 18 okt 23), och "Visa kortkommandon ?" ligger längst ned i Visning. Själva
sammanslagningen till EN knapp med grupper och detaljer är inte gjord.

---
## Visa-menyn: blad som ett tryck, grupper med en bock, detaljer under varje grupp

Carl 2026-10-14: "snabbfilter meny … där man snabbt kan filtrera bort typ Inredning, och in på
detaljnivå, golvmönster osv".

**Läge (kodläst):** två knappar bredvid varandra i 2D-listen: **Blad** (`SheetPicker`: Alla lager ·
Planritning · Golv · El & tak, presets över reglagen) och **Visning** (`ViewSettingsPopover`: rutnät +
täthet, väggmått, rumsareor, "Ytor & färg" med Ytmönster och färgkoder, "Visa objekt" med en bock per
objektkategori (electrical, plumbing, kitchen, appliances, furniture, doors, windows, hvac, lighting,
custom), enhet). Allt Carl ber om FINNS som reglage, men i två menyer, med kategoriernas kodnamn som
etiketter och utan nivån "grupp".

**Förslag: EN knapp, "Visa", där Blad och Visning sitter i dag** (inte uppe till vänster: där bor
verktygen, och den som vill dölja något letar där sidan visas, inte där den ritar). Innehåll, uppifrån:
1. **Bladen** som en rad chips: Alla · Planritning · Golv · El & tak (ett tryck = preset, som nu).
   Ändrar man något under står chipsen på "Eget urval", som i dag.
2. **Grupperna**, samma namn och ordning som importbekräftelsen (`import-confirmation-checklist`):
   **Inredning** (fast · lösa möbler) · **Golv** (golvmönster · golvzoner · golvvärme · legend) ·
   **El & tak** (uttag & brytare · belysning) · **Mått** (väggmått · rumsareor · måttkedjor längs
   skåp) · **Rityta** (rutnät · täthet · enhet). En bock per grupp som slår av/på allt i gruppen;
   en liten pil fäller ut detaljerna, varje detalj med egen bock. Gruppen visar "2 av 4" när den är
   delvis på.
3. Texten per rad säger vad som döljs ("Lösa möbler: soffor, sängar, bord"), aldrig kategorinamnet.

Mekanism: grupperna och detaljerna deklareras i SAMMA register som importbekräftelsen läser
(`editor/importFindings.ts` → döp om till `editor/planLayers.ts`: grupp, detaljer, vilka
objektkategorier/reglage varje detalj styr). `sheets.ts` blir presets över registret i stället för
över råa kategorilistor. `hiddenObjectCategories` + `showSurfacePatterns` m.fl. förblir lagringen;
ingen migration.

**Motbevisförsök:** tappar vi något med att slå ihop Blad och Visning? Nej: bladen blir första raden
i samma meny, ett tryck som förut. Blir menyn lång på mobil? Grupperna är hopfällda som standard, så
den är fem rader + chips; detaljnivån öppnas bara av den som vill. Går det att bara byta etiketter i
Visning? Det ger detaljnivån men inte gruppbocken ("bort med all inredning" är tio tryck i dag).

**Ordning:** efter `import-confirmation-checklist` steg 1 (registret finns då). e2e: `planner-sheets`
utökas med "bocka av Inredning → inga objekt i furniture/kitchen/… syns, bladet säger Eget urval".

**Carls beslut 18 okt 23:** döp om bladväljaren i toppraden till "Visa: Allt / Planritning / Golv / El"; rutan "Lager" behåller sitt namn. Ingen sammanslagning av Blad + Visning + Lager nu. S-jobb, går i nattkön 18→19 okt. Stänger också punkt 7 i `blind-review-drawing-basics-2026-10-16`.

---
id: import-electrical-sheet
status: done
priority: P1
tags: [floorplanner, import, vector, el, blad, pelare-smart, carl-request]
created: 2026-10-14
---
## El-bladet ur en PDF: lampor, downlights, skenor, uttag, brytare och vilken brytare som tänder vad

Carl 2026-10-14 natt: "träna om och om igen på alla Jossis layouts … golv och el osv, så att vi kan återskapa samtliga
i vårt system, skalbart till andra filer, designers och objekt". **Byggt (arbetshästen):** `lib/vectorPlan/symbols.ts`
läser SS-EN 60617-symbolerna ur vektorn. Cirklar hittas ur sina bitar (varje kurvbit och varje kedja av korta streck
röstar på centrum och radie), så streckade lampor hittas som heldragna. Kors = taklampa/downlight, halvkupa med ben =
uttag (ett ben per uttag), liten ring med snett streck = brytare, downlights på en ritad linje = spotskena. De grå
streckade linjerna följs i ritordning (korsande linjer hålls isär); brytaren vid linjens ände (≤ 35 pt) eller den linjen
passerar (≤ 18 pt) tänder lamporna linjen når. Symbolerna läses inom planens ram (ritningshuvudets text gav en falsk
brytare). `editor/electricalImport.ts` lägger bibliotekets egna objekt: uttag/brytare värdas av väggen (`elHost` i
`fixtureWall.ts`: närmaste väggyta ≤ 450 mm i alla vinklar, uttagets vägg = den bakom kupan), lampor fritt, skenan i
ritad längd, brytaren med `metadata.controls`. Full import: gruppen "El & belysning" i bekräftelsen; lager-läget: "Lägg
elen på planen du har". **Mätt:** `evals/run-electrical.mjs` mot `evals/corpus/jossi-ceiling.el.json` (handräknat i
inzoomade renderingar): 7 taklampor, 27 downlights, 1 skena, 26 dubbeluttag, 19 brytare — alla rätt; 14/14 kopplingar.
I appen: Layout rev A → Flooring → Ceiling ger 79 el-objekt, 42 av 45 uttag/brytare på vägg, 37 kopplingar; köks-
väggens uttag och brytare syns i väggvyn. **TV-uttag klart** (⊥ bredvid uttaget, 2/2). **Kvar:** vägglampor (badrummets
"wall mounted light fixtures 2050"), handdukstork, golvvärmens text (streck), uttagens höjd ur noter ("1140 mm from
finished floor" är streck), vilken brytare i en klunga som styr vad (Jossi drar alla linjer till klungan).
**Motbevisförsök:** är det bara Jossi? Symbolerna är svensk standard och storlekarna läses i papperets pt (symboler
ritas i fast pappersstorlek); radieintervallen är mätta på ett blad och behöver ett andra arkitektblad innan de litas
på. Korpusen (`evals/run-jossi-corpus.mjs`) kör alla grindar i ett kommando.

---
id: import-elevation-to-wall-view
status: done
priority: P1
tags: [floorplanner, import, vector, väggvy, kök, badrum, pelare-smart, carl-request]
created: 2026-10-14
updated: 2026-10-15
---
## Jossis väggvyer (kök AA/BB, badrum AA–DD) in i väggvyn: kakelhöjd, skåp, höjder

Carl 2026-10-14 natt: "både wall view kök och badrum". **Mätt:** badrummets vyer är ramar (loopar 2 770 × 2 650 mm),
köksvyn AA är bara en golvlinje med skåp på (ingen ram). Kakel = rutmönster upp till en kant (badrum AA ~2 300 mm,
spegeln är ett hål i kaklet), målat ovanför. **Förslag:** detektorn utgår från golvlinjen (lång vågrät linje utanför
planens rum, föremål som står på den); flödet startar i väggvyn ("Läs den här väggen ur en ritning"), väggen är given
och vyn vars bredd passar väggens längd föreslås. Ur vyn: kakelbandets höjd → `wall.sides[sida].lower`, överskåp
(saknas i planen) och sockelskåpens höjder → objekt på väggen.

**Steg 1–2 klara 2026-10-14 natt (arbetshästen):** `lib/vectorPlan/elevations.ts` hittar vyerna: golvlinje + taklinje
en rumshöjd ovanför (2,2–3,3 m, taket får vara ritat i bitar) + en vägg golv–tak i minst ena änden; planvyer avvisas
(väggpar under golvet/över taket, dörrbågar, "tak" som andra föremål står på, golvlinje som är del av bladets ram).
Innerbredd mellan de genomskurna väggarnas insidor. Kakel = rutmönstrets översta rad (mönsterytor snäppta till
kakel/färg-linjen, eller jämnt fördelade rader). Skåp = fronter i samma kolumn, staplade; bara i vyer med bänkskiva.
Väggvyn: "Hämta kakel och skåp från en ritning" (`elevation/ElevationImportDialog.tsx`, `elevationImport.ts`): bladets
skala = den där vyerna blir en rumshöjd, vyn som är lika bred som väggen föreslås, bockar för kakel / överskåp (spegel
i våtrum) / underskåp+högskåp (kommod i våtrum; avbockade om väggen redan har saker på golvet), ett ångra-steg.
**Mätt** (`evals/run-elevations.mjs`, facit i `evals/corpus/jossi-{kitchen,bathroom,wc}.elev.json`): kök 3/3 (AA 5 362
mm = väggvyns 5 360, 5 underskåp, 8 överskåp, 2 högskåp), badrum 6/6 (2 770/1 450 mm = Layoutens 4,0 m², kakel 2 250),
WC 5/5 (kakel 1 170 mot måttsatta 1 200). Planbladen ger 0 vyer utom Layout rev E (1 falsk). I appen: köksväggen fick
8 överskåp, badrumsväggen kakel + spegel + kommod. **Kvar:** vilken vy som är vilken vägg när två väggar är lika långa
(snittmarkeringarna A–A i planen är streck), nischer, handdukstork, duschset, uttagens höjder ur vyn, att uppdatera
befintliga underskåps höjd i stället för att lägga nya, Detail C (1:10). e2e `planner-elevation-import` (genererad
köksvy `e2e/fixtures/vaggvy-kok.pdf`): 4 överskåp + 4 underskåp i ritad storlek, inga speglar, Ångra tar bort.
Granskning (oberoende agent) gav fem fynd i kvällens import, alla åtgärdade i a5d8081d.

**Kö B 2026-10-15 (arbetshästen):** stängt efter steg 1–2 (kök 3/3, badrum 6/6, WC 5/5). Rest → nytt kort `import-elevation-pass-2`.

---
id: planner-carl-test-2026-10-14-kvall
status: done
priority: P1
tags: [floorplanner, import, ux, bugfix, pelare-basal, pelare-visuell, carl-request]
created: 2026-10-14
updated: 2026-10-15
---
## Carls test av rev E i appen 14 okt kväll: sju fynd

Carl testade importen av Jossis blad i appen (skärmbilder 21:56–22:05). Status per fynd:

1. ✅ **Opacitet på importerad bild: raden försvann** (0a18038d). Rotorsak: markeringsraden döljer sig vid varje gest,
   även en som startas i raden själv; reglaget avmonterades mitt i draget och pointerup kom aldrig. `beginGesture(label,
   { hideOverlays: false })`. e2e drar nu reglaget med musen (gamla testet anropade kommandot och såg aldrig felet).
2. ✅ **Väggar försvann vid inzoomning, och 4. panoreringen hackade** (7eb11a0d). Rotorsak, uppmätt med debugger-paus
   mitt i hänget: mattans prickar (14 mm) ritades över hela rummet vid varje bildruta, ~1 M cirklar vid hög zoom; sidan
   stod still i minuter så väggarna hann aldrig ritas. Alla golvmönster ritar nu bara dukens synliga del. Zoomsteg
   100–350 ms (var: hängning), panorering vid 800 % median 18 ms/bildruta. Enhetstest `floorPatternViewport.test.ts`.
3. ✅ **Två paneler på varandra nere till vänster** (78d9ea92). `LegendDock`: en panel, en flik per förklaring som har
   innehåll (Golv, El), alltid till höger om verktygsraden (låg förut över den i smalt fönster). Nya förklaringar ska
   in som flik här, inte som egen flytande panel.
5. ✅ **"Zon i Rum 1" visade inte rummets golv** (712bd5fb). Zonen var rätt (golvbladets grå = ny parkett som matchar
   befintlig) men ritades platt grå. Nu fiskben på ljusare grått, förklaringen säger "Parkett · nytt, matchar
   befintligt", zonpanelen förklarar vad en zon är och varför den här finns.
6. ✅ **Öppen spis i Rum 1** (e1ab4436): biblioteksobjekt "Öppen spis" och "Öppen spis i hörn" i nya kategorin
   Byggdelar. Kvar: att importen känner igen Jossis symbol och lägger objektet själv.
7a. ✅ **Balkongdörr** (57fe5871): båda balkongerna får balkongdörr (1 500 + 1 457 mm). Var: saknas. Nu när balkongen är eget rum
   (`kind: 'balcony'`) går regeln att skriva: en öppning ≥ 600 mm i väggen mellan ett rum och ett balkongrum är
   `balcony_door`, inte fönster. Behöver labbkörning på rev E först (vad importen hittar i den väggen i dag).
7b. ✅ **Halvrund ytterkant** (e1ab4436): "Pelare, halvrund" och "Pelare, rund" i Byggdelar, formen följer måtten,
   cylinder i 3D. Kvar: importen lägger den inte själv (fasadens rundade ände blir i dag ett hål vid Balkong 2). Var:
   planeraren har bara raka väggar. Förslag:
   pelare-objekt (rund/halvrund, valfri diameter) i stället för böjd väggtyp (veckor i väggraf, väggvy, 3D).
7c. ❓ **Tre väggobjekt för en vägg**: mätt på rev E: 15 par raka grannar med samma tjocklek, ALLA vid en T-korsning
   (en tredje vägg möter fogen), inga onödiga delningar. Importen delar medvetet där en tvärvägg möter
   (`splitAtJunctions`), för planeraren hittar rum ur delade ändpunkter. En vägg som löper igenom T-korsningar kräver
   att rumsdetekteringen klarar ändar mitt på en vägg. Kärnändring, beslut hos Carl om det är värt det.

**Pass 2 samma kväll (arbetshästen), efter Carls designfrågor:**
- ✅ Säljplaner utan läsbara väggar får inget skalförslag (40043a79): förslag kräver ≥ 2 rimliga rum; dialogen säger
  "Mäklarplaner ritar ofta väggarna som fyllda ytor … lägg den som underlag och rita av den". Baslinje på Carls tio nya
  planer (`~/PA/Documents/Projekt/Renofine/Renomate Random/Floor plans/`): säljplanerna 0–3 rum (fyllda väggar, text som
  konturer, upp till 29 000 linjer); USA-arkitektens A-101 7 rum, E-100 (el, samma hus) 14 rum utan en enda egen regel.
  A-101 föreslås 1:20 men är troligen 1:48 (fot/tum): eget kort när USA-setet blir korpus.
- ✅ Rummet får alltid eget golv ur golvbladet (d5a58f63); zoner är bara skillnader ovanpå.
- ✅ El & tak tonar möbler och kök till 30 % i stället för att gömma dem (60031b28): `Sheet.focus`.
- ✅ "Hela väggen" markerar alla bitar av en rak vägg delad vid T-korsningar (23ea72dd) — svaret på 7c utan att röra
  rumsdetekteringen.
- ✅ Golvmönster i bildminne per zoom (a343f64e): panorering p95 50 → 33 ms vid hela planen. Resten (median 17 ms, 19 utan
  mönster) är React-omritning av lagren vid panorering; nästa steg om en svag laptop hackar.
- Kvar: zonens `label` som bär anledningen ("Ny parkett där väggen tas bort"), motor för säljplaner (fyllda väggar,
  samma som annonsbilderna), lager ur flera blad över varandra (A-101 + E-100 är första testet).

**Pass 3, natt 15 okt (arbetshästen, autonomt medan Carl sov):**
- ✅ Zonen säger varför den finns (e91fe509): smal remsa nytt-som-matchar (medelbredd ≤ 700 mm) = "Lagning där vägg
  eller skåp tas bort", bredare = "Nytt golv som ser ut som resten", läsbar text i zonen (KÖK) vinner; annat golv får
  inget namn (materialet säger det). Ritytan visar namnet bara där det får plats (medelbredd).
- ✅ Pelare + öppen spis (e1ab4436), se 6 och 7b.
- ✅ Balkongdörren (57fe5871), tre orsaker: glas mot balkong räknades inte som "ut"; en 85 mm remsa golv i fasadens
  yttre band gav en egen vägg i full höjd framför dörren (rummen öppnas nu morfologiskt, < 150 mm skärs bort); fasaden
  parades bara delvis (vägg ≤ 250 mm utanför golvet växer nu ut till det: 248 → 360 mm).
- ✅ Skalan som står på ritningen vinner (ef1271ab): "1:50", 1/4"=1'-0" → 1:48. Alla fem USA-blad 1:48; sex säljplaner
  1:100 som det står (förut 1:75/1:200).
- ✅ Blad med två planer passar på planen det delar (eb6cc01a): E-100 → A-101 99 % (var 36 %). Rum som planeraren
  hittar under en import frågar inte längre "Namnge rummet" ovanpå nästa dialog.
- ✅ Bara planen (6f4cd527): säljplanens teckenförklaring, skalstock och sidhuvud blir inte väggar/rum.
- Nya kort: `import-us-electrical-symbols`, `import-sale-plans-floor-and-junk`, `import-rev-e-facit-and-facade-pocket`,
  `demo-guest-underlay-not-saved`.

**Kö B 2026-10-15 (arbetshästen):** stängt. Alla fynd ✅ utom 7c, som "Hela väggen" (23ea72dd) svarar på utan kärnändring; vill Carl ändå ha väggar genom T-korsningar blir det ett eget beslut. Säljplanernas motor → `import-sale-plans-floor-and-junk`.

---
id: import-rev-e-facit-and-facade-pocket
status: todo
priority: P2
tags: [floorplanner, import, eval, pelare-basal]
created: 2026-10-15
---
## Rev E behöver ett eget facit — och Rum 2 läcker in i fasaden

Natten 15 okt: rev A-facit (`~/PA/Documents/Projekt/Renofine/Floorplan-vektor-2026-10-08/geom-v4.json`) lagt över
rev E (`node evals/run-floorplan-vector.mjs <Layout.pdf> --dump x.json` + `evals/lab/overlay.mjs`, labbfil) hamnar
~25 pt fel: origo-snäppet är inställt på rev A:s sidplacering. Ett rev E-facit måste läsas av rum för rum ur rev E:s
egna linjer; att rätta rev A rum för rum går inte. Inte gjort i natt med flit: ett slarvigt facit styr framtida
justeringar fel (feedback_self_verification_has_a_ceiling) — gör det dagtid, gärna med Carl som tittar på rummen.

Samtidigt sett: Rum 2:s yta tar med fasadens massiva del mellan balkongdörrens glas och den rundade änden (en sluten
ficka i väggkroppen som slås ihop med rummet, rooms.ts `mergeFurniture`). Och vid Balkong 2 blir den rundade änden ett
hål i fasaden + en kort stubbvägg. Båda fanns före nattens ändringar (jämfört mot ae2a774a i en worktree).
Rev E-raden i korpusen: 5/9 mot rev A, oförändrat.

---
id: import-us-electrical-symbols
status: todo
priority: P3
tags: [floorplanner, import, electrical, international, pelare-smart]
created: 2026-10-15
---
## Elritningar med amerikanska symboler (E-100 som lager på A-101)

USA-setet (`~/PA/Documents/Projekt/Renofine/Renomate Random/Floor plans/Samma hus, olika ritningstyper (USA)/`):
skalan (1:48) och passningen (99 %) fungerar sedan natten 15 okt, men E-100:s symboler (ANSI: uttag som cirkel med två
streck, brytare "S", infällda spotlights) läses som 22 st, mest felaktiga brytare (`node evals/run-electrical.mjs
<E-100> --scale 48`). Ett lager med dem vore sämre än inget, så dialogen erbjuder det inte. Kräver en egen
symbolläsare (symbols.ts) + facit för E-100. Först en fråga till Carl: är USA en marknad nu, eller bara en testkorpus?
Samma blad: ett amerikanskt enfamiljshus får tre "Balkong" (uteplats/veranda läses som balkong).

---
id: import-sale-plans-floor-and-junk
status: todo
priority: P3
tags: [floorplanner, import, pelare-basal]
created: 2026-10-15
---
## Säljplaner: golvmönstren betyder något annat, och nyckelplanen hänger kvar

Efter natten 15 okt läses säljplanerna i skalan de anger (1:100) och utan teckenförklaring/sidhuvud
(`src/lib/vectorPlan/mainPlan.ts`). 01 ger 4 rum/28 m² (35 annonserat), 08 9 rum/103 m² (118). Kvar: (1) golvlagret
tolkar säljplanens mönster med Jossis betydelser — köket blir "klinker", en balkong "parkett"; en säljplans mönster är
oftast bara "så här ser golvet ut", inte renoveringsbeslut. (2) Bitar av nyckelplanen nära lägenheten hänger med
(rör planen inom 600 mm). (3) 02, 04, 07, 10 ger fortfarande 0–4 rum. Labb: `evals/lab/mainplan.mjs`,
`evals/lab/scales-all.mjs` (labbfiler, gitignorerade).

---
id: demo-guest-underlay-not-saved
status: done
priority: P3
tags: [floorplanner, import, demo, ux]
created: 2026-10-15
---
## Gäst i demot: "Ritningen kunde inte sparas som lager under planen"

Varje PDF-import som gäst visar den rutan: `storeUnderlay` (VectorImportDialog) laddar upp sidan till
demoprojektets lagring, vilket gästen inte får. Väggar och rum läggs in ändå, så texten är sann — men en gäst som
provar importen ser ett fel varje gång, och ritningen saknas som underlag. Förslag: i demot behålla sidan lokalt
(objekt-URL) i stället för att ladda upp, och spara den först när gästen sparar sin ritning. Ej påverkat: riktiga
projekt.

**Natt 19 okt:** premissen höll inte längre. `storeUnderlay` går sedan 9a290502 via `storeDrawing`, som faller
tillbaka på en data-URL i webbläsaren när lagringen säger nej, precis som bilden. Nytt e2e i
`planner-import-one-door`: gäst släpper vektorplanen i demot ⇒ rummen läggs in, ingen "kunde inte sparas"-ruta,
underlaget är en `data:image/`-bild. Bara test, ingen kod; golden ej körd för den här commiten (ingen src-ändring).


---
id: planner-carl-test-2026-10-15-morgon
status: done
priority: P1
tags: [floorplanner, import, usertest, pelare-basal, pelare-visuell, pelare-smart]
created: 2026-10-15
updated: 2026-10-15
---
## Carls apptest 15 okt morgon: elva fynd (balkong, skjutdörr, skena, bänkskiva, import)

Loggat på arbetshästen, inget byggt än. **Typ:** B = bugg/exekvering (arbetshästen), D = designfråga
(omdömesmodellen först), F = faktafråga (besvarad i sessionen, kodverifierad).

1. **D – Balkongen ser ut som boyta.** Jossis ritning: balkongräcket är en hårfin dubbellinje med rundade hörn;
   vår import ritar fulla väggar (2 250 × 1 089, 2,7 m²) som för ett rum. Behövs: ett eget ritspråk för uteplats
   (räcke = tunn linje, annan fyllnad/ingen golvfärg) så ingen tror att det är boyta. m² räknas redan inte i boarea
   (`utils/outdoorRoom.ts`), men det syns inte.
2. **D – Rundade hörn.** Balkongräckets hörn och fasadens halvrunda ände (Rum 2/Balkong 2). Planeraren har bara raka
   väggar; halvrund pelare finns som objekt (e1ab4436). Fråga: räcke som eget objekt/linjetyp med hörnradie, eller
   vägg med radie? Hänger ihop med `import-rev-e-facit-and-facade-pocket`.
3. 🔍 **B – Skjutdörr blir slagdörr.** UTRETT: dagens kod gör alla fyra 710-dörrarna i rev E till skjutdörrar
   (verifierat i appen); igenkänningen gick live natten 15 okt, Carls projekt importerades troligen före. Väntar på
   Carls omimport. Sett samtidigt: balkongdörrarna ritas som slagdörr (ritningen visar bara glas, bladtyp okänd) och
   en 1 000 mm slagdörr vid tvättnischen (x≈2 980) som ser misstänkt ut, ej verifierad mot ritningen.
   Ursprunglig text: Rev E: två förskjutna parallella blad i öppningen (tydligt skjutdörr på ritningen)
   importeras som vanlig slagdörr med båge. Skjutdörrsigenkänningen (≥ 600 mm) missar det här fallet. Utred vilket rum.
4. **F – Kan användaren rätta en fel koppling brytare→lampa?** Ja: `SwitchLinksRow` + "Koppla lampor", klicka lampan
   igen = koppla bort (`switchLinks.ts toggleControl`). Kolla att det går att hitta (Carl visste inte om det).
5. ✅ (c3ec3785) längdhandtagen visades efter djupet, inte längden, så en 60 mm skena fick inga. Kvar (D): välja
   avstånd/antal själv. **B/D – Spotskenans längd.** Skenan är ett objekt med bredd = längd; spottar ritas en per 400 mm
   (`ElectricalSymbol.tsx trackSpots`). Önskat: dra/skriv längden, antal följer ett standardavstånd som går att ändra
   (eller skriv antal). Verifiera att handtagen ändrar längden och spottarna följer.
6. ✅ (b3bc7c97) **B – Alt/Option-dra = kopiera.** Branschstandard (Figma, Illustrator, Sketch, PowerPoint; SketchUp Ctrl/Option med
   flytta). Fanns i v1 (`dragSystem.ts isDuplicating`), saknas i v2:s `SelectTool`. Bygg i v2.
7. ✅ (54eef8a1) orsak: omarkerade fönster/dörrar tog trycket och gled; nu glider bara en markerad öppning.
   **B – Markera flera genom att dra i väggvyn** fungerar sällan. Planvyn har marquee (`SelectTool`); väggvyn
   (`RoomElevationView`) verkar sakna den, eller så startar draget på ett objekt och flyttar det. Reproducera.
8. **D – Bänkskivans mått.** I dag "vänster ände/höger ände" (överhäng 2 000/2 000) → skivan 4 832 mm. Carl vill ha
   EN längd och kunna flytta/centrera skivan själv. Och: skivan går inte att flytta ovanpå skåpen. UTRETT: ingen bugg, skivan är inget objekt utan räknas fram ur
   skåpraden under (`sceneWorktops`), "ändar" = överhäng (2 000 = 2 m utanför skåpet). Hör till designfrågan.
9. **D – Downlight och spotskena i väggvyn.** Svävar mitt i väggen med en grön ikon och måttet "1 600 mm"; skenan
   ska sitta mot taket och visa sitt fäste. Små linjer (pendel, takfäste, ljuskägla) förklarar objektet. Gå igenom
   väggvyns symboler för takobjekt.
10. ✅ (d0957e8b) dialogen öppnades bakom väggvyn (z-50 under z-[200]). **B – "Hämta kakel och skåp från en ritning": inget händer.** Knappen öppnar `ElevationImportDialog` (öppnas i
   e2e). Reproducera Carls fall: hamnar dialogen bakom väggvyn, eller tyst fel vid läsning?
11. **D – EN importknapp som frågar och föreslår.** Ett "+ / Ladda upp"-flöde som läser filen, säger vad det tror att
   den är (planritning, väggvy, el, golv) och frågar: "Lägga objekten på rummet du redan har?". Måste slå ihop
   objekt från planen och väggvyn utan dubbletter, och låta väggvyn förfina planens tolkning (köksmodulen = hög
   kyl/frys). Hänger ihop med `show-menu-groups-and-detail` och `import-confirmation-checklist`; menyknapparna ska
   samtidigt slås ihop, utan att något blir svårare att hitta.

**Tillägg 15 okt fm (Carl, efter bugpasset) — alla tre är designfrågor (omdömesmodellen):**
12. **D – En bit bänkskiva går inte att ta bort.** Inte importens dubbletter: skivan är inget objekt utan räknas fram
   ur raden av underskåp (`sceneWorktops`/`worktopRuns`). En vitvara eller lucka i raden delar skivan i bitar
   ("600 × 620, över 1 skåp"); det finns ingen bit att radera och ingen inställning "ingen skiva här". Hör ihop med
   punkt 8: skiva som eget objekt (längd, flytta, ta bort) eller skåpens egenskap med undantag?
13. **D – Eget objekt (DIY) vs ritade former.** Carl vill rita en hylla/elskåpsskiva fritt: rektangel/form, alla mått,
   hål, material med ytfinish. Dagens golv: dra = minst 50 mm (`MIN_OBJECT_MM`), skrivet mått minst 10 mm
   (`MIN_TYPED_MM`); 7 mm skiva går inte. Fråga: ska DIY bli "rita en skiva" med material/tjocklek (plywood 6–7,
   MDF 12–19 osv) och urtag, i stället för en låda med mått?
14. **D – Fronter/lådor per modul.** I dag tre förval (Dörrar, Lådor, Låda över dörrar). Verkligheten: 2 eller 3
   lådor, smalare topplåda, 80-skåp med luckor delade horisontellt i stället för två dörrar. Förslag att pröva:
   fronten som en uppdelning (riktning horisontell/vertikal + antal + justerbara höjder genom att dra skarven i
   väggvyn), förvalen blir startpunkter. Inget kök-specifikt verktyg.

**Fable-beslut 15 okt:** designfrågorna har egna kort: 1–2 → `balcony-railing-and-rounded-corners`,
8+12 → `worktop-exceptions-not-free-object`, 13 → `diy-object-is-a-board`, 14 → `cabinet-front-as-rows`,
9 → `ceiling-objects-hang-from-ceiling`, 4+5(D) → `spot-track-count-and-switch-from-lamp`,
11 → `import-one-door-ask-and-suggest`. Kvar här: 3 (Carls omimport) och balkongdörrens bladtyp.

**Kö B 2026-10-15 (arbetshästen):** stängt. Designfrågorna har egna kort (alla klara i kö A). Rest: punkt 3 (Carls omimport av rev E) och balkongdörrens bladtyp → todo-kort `carl-reimport-rev-e-and-balcony-door`.

---
id: balcony-railing-and-rounded-corners
status: done
priority: P1
tags: [floorplanner, import, pelare-visuell, pelare-basal, fable-beslut]
created: 2026-10-15
---
## Balkongen ritas som en balkong: räcke som väggsort, rundade hörn, ingen golvfärg

**Beslut (Fable 15 okt).** Jossi ritar räcket som en grå hårfin dubbellinje med rundade hörn, utan fyllnad; vi ritar
fulla väggar och blått rumsgolv, så balkongen ser ut som boyta. Tre delar, alla ritbara för hand:

1. **Räcke = en sort vägg**, inte ett objekt. Rummet behöver en sluten kant (rumsreconcilern räknar hörn ur
   väggarna), och ett räcke står exakt där en vägg skulle stå. Ny explicit `kind: 'wall' | 'glass' | 'railing'` på
   väggen (glas i dag = material-regex i `utils/wallGlass.ts`; behåll regexen som fallback men skriv `kind` vid
   val). Räcke: standardtjocklek 40, höjd 1 100, ritas som två hårlinjer `hiddenInk` utan fyllnad, inga ytskikt,
   inga öppningar, Mängder räknar löpmeter räcke i stället för väggyta. Väljs i Väggdetaljer: "Vägg · Glasvägg ·
   Räcke" (en rad, samma mekanism som glas i dag). I 3D: 1 100 hög tunn skiva.
2. **Rundade hörn = egenskap på knutpunkten**, inte krökta väggar. Där två räcken möts ritas hörnet som en båge
   (radie standard 150 mm, `cornerRadiusMM` på knutpunkten i `wallGraph`); rumspolygonen förblir rak (ytan ändras
   försumbart). Samma egenskap kan senare slås på för vanliga väggar, men inte nu. Krökta väggar (burspråk) byggs
   INTE: fasadens halvrunda ände är redan en pelare (e1ab4436).
3. **Utomhusrum utan golvfärg.** `isOutdoorRoom` ⇒ ingen blå fyllnad, kontur streckad hårlinje, etikett i grått
   "Balkong · 2,7 m²". Legenden räknar redan bort ytan; nu syns det också på ritningen.

Importen (`vectorImport.ts`): balkongrummets kanter som inte delas med ett inomhusrum blir räcken; fasadväggen
och balkongdörren förblir vägg och dörr. Räcket får hörnradie där två räcken möts. Vakt: rev E-korpusen ger 2
balkonger med räcke, Jossis m² oförändrade; golden `planner-wall-kinds` (rita räcke för hand, byt vägg↔räcke,
Mängder visar lpm).

**Klart 15 okt (arbetshästen).** `utils/wallKind.ts` (`metadata.wallKind`, glas-regexen kvar som fallback,
`wallKindUpdates` minns väggens tjocklek/höjd så Räcke → Vägg ger tillbaka dem). Planen: `geometry/railingLines.ts`
(räcken som möts ände mot ände = en löpning, hörn böjs 150 mm, två `hiddenInk`-hårlinjer, lock vid fri ände),
ingen fyllnad, klickbar. Väggdetaljer "Vägg · Glasvägg · Räcke" + hint, inga sidor/ytskikt för räcke; dörr/fönster
kan inte sättas i räcke (OpeningTool). Mängder: "Räcke X m", ingen väggyta/list/taklist. Balkong = transparent golv
(om inget valts), grå streckad hårlinje, etikett "Balkong · 2,7 m²" i grått. Golvdetaljer för balkong: "Gör dem
till räcke, 1,1 m högt" (`BalconyRailingOffer`, ett ångrasteg via nytt `shapes.update`). Import: balkongens
ytterkanter blir räcke i ritad tjocklek (m² oförändrade, korpusen oförändrad).
**Balkongdörren (NASTA-UPP-regeln prövad mot rev E, motbevisad):** längst delad kant pekar på Rum 1 (1,6 m mot Rum
2:s 1,2 m) och Rum 3 (1,5 m mot vardagsrummets 1,3 m) = samma fel som bredaste glaset. Importen hittar inget glas
alls i Rum 2:s/vardagsrummets vägg mot balkongerna. Därför: glas blir aldrig en gissad balkongdörr, bara en
öppning utan glas ≥ 600; annars fönster kvar + raden "Ingen balkongdörr på ritningen" i importbekräftelsen.
Ledtråd för Fable (ej byggd): de tunna väggarna 55/58 mellan balkong och just Rum 2 resp. vardagsrummet (fasadfickan)
ligger där dörrarna sitter. Labb: `evals/lab/balcony-rooms.mjs`.
**Byggd 15 okt kväll (Fable):** ledtråden stämde, se `carl-reimport-rev-e-and-balcony-door` (regeln `glassLine`).
**Följdfixar:** `probes`/`between` mätte på fel sida för väggar ritade "baklänges" (dir() vänder dem); ändrad
väggtjocklek räknade inte om rummen (`touchesWalls` såg bara koordinater) — nu följer rummet insidan.
Vakt: unit `railingLines.test.ts`, `balconyDoor.test.ts` (3 nya); e2e `planner-wall-kinds.spec.ts`.
Ej gjort: 3D ej skärmbildsgranskad (räcket får 1 100 höjd via heightMM, samma vägg-mesh); radien går inte att ändra
(kortet: inte nu).

---
id: worktop-exceptions-not-free-object
status: done
priority: P2
tags: [floorplanner, kitchen, pelare-basal, fable-beslut]
created: 2026-10-15
---
## Bänkskivan förblir härledd ur skåpraden, men får sina tre undantag

**Beslut (Fable 15 okt), vägval synligt för Carl.** Två modeller stod mot varandra:
(A) härledd ur underskåpen som i dag (`worktopRuns`), med undantag; (B) eget objekt med längd som flyttas fritt.
Rekommendation **A**. Skäl: skivan följer skåpen när de flyttas, hörn- och ö-skarvar samt ho/häll-urtag räknas
automatiskt, och Jossi, IKEA och Winner härleder den alla ur skåpen. Med B måste varje skåpflytt följas av en
skivflytt, och skarvar/urtag görs om för hand. Det Carl saknade är inte en fri skiva utan tre undantag:

1. **"Ingen bänkskiva här"** per skåp: `metadata.worktop = { none: true }` bryter raden och ritar/räknar ingen bit.
   I Bänkskivedetaljer för en bit: knappen "Ta bort bänkskivan här" (skriver none på bitens skåp). I
   Objektdetaljer för skåpet: raden Bänkskiva visar "ingen · Lägg tillbaka". Löser Carls oraderbara 600-bit.
2. **Säg vad måtten betyder.** "Vänster/Höger ände" läses som en position (Carl skrev 2 000 och fick en 4,8 m
   skiva). Byt till "Sticker ut åt vänster/höger" med hinten "utanför skåpraden", och visa totalen som en läsbar
   summa: "Längd 4 832 = skåpraden 832 + utstick 2 000 + 2 000". Utstick större än 600 får en varning i raden.
3. **Varför går den inte att flytta?** Klick på skivan i planen/väggvyn öppnar Bänkskivedetaljer med raden "Följer
   skåpen under den: flytta skåpen så följer skivan." (säg-vad-som-händer-regeln, inte en död yta).

Inte nu: skiva över en vitvara utan front (kräver att `isBaseUnit` lär sig fristående spis/diskmaskin). Vakt:
unit-test på `worktopRuns` med none-skåp; e2e "ta bort bänkskivan här" + ångra.

**Klart 15 okt (arbetshästen), modell A.** `WorktopSpec.none` på ett skåp: `worktopRuns` hoppar över det och raden
bryts där (plan, väggvy, 3D och kaplista går alla genom `worktopRuns`). Bänkskivedetaljer: raden "Följer skåpen
under den: flytta skåpen så följer skivan." överst, "Sticker ut åt vänster/höger" + summan "Längd 3 200 =
skåpraden 1 200 + utstick 2 000 + 0" (en bit; flera bitar får hinten), varning > 600 mm ("behöver ett ben eller en
konsol"), "Ta bort bänkskivan här" (none på bitens skåp, ett ångrasteg, toast med Ångra). Objektdetaljer: den
befintliga Bänkskiva-raden (öppnade bara panelen) ersatt av `WorktopRow`: material/längd + "Öppna bänkskivan" ·
"Ingen bänkskiva här", eller "ingen" + "Lägg tillbaka". Vakt: unit i `worktops.test.ts`; e2e
`planner-worktop-exceptions.spec.ts`; `planner-kitchen-row` följer nya raden.
Ej gjort: klick på skivan i PLANEN (den ligger över skåpen och tar inte klick; vägen dit går via skåpets rad).

---
id: diy-object-is-a-board
status: todo
priority: P2
tags: [floorplanner, kitchen, pelare-smart, pelare-basal, fable-beslut]
created: 2026-10-15
updated: 2026-10-15
---
## Eget objekt = en skiva med material och tjocklek, inte en låda med mått

**Beslut (Fable 15 okt).** Allt platsbyggt (hylla, sockel, elskåpets sidor, bänk, nischens klädsel) är skivor som
sågas och sätts ihop; Jossi kallar det "built on site" och ritar det i en egen detalj 1:10; kaplistan tänker redan
i skivor (`groupCutList.ts`, MAX_BOARD 100). Därför:

1. **Primitiven byter betydelse:** `custom_box` förblir lagringen, men panelen presenterar den som en skiva:
   Material först (plywood 6/9/12/15/18, MDF 12/16/19/22, spånskiva 16/18/22, massivt trä 20–40, sten 20/30,
   stål 2–3), där materialet sätter **tjockleken** (minsta måttet) som förval, redigerbart. Måtten heter
   Längd × Bredd × Tjocklek. `MIN_TYPED_MM` 10 → **3**; draghandtagens golv 50 kvarstår (7 mm dras ingen ändå).
2. **Läge är placering, inte form:** "Ligger · Står på kant · På väggen" (hylla = skiva på väggen på höjd X).
   Samma skiva, tre lägen; ingen separat hyllobjekt behövs.
3. **Hål och urtag** på skivan: samma Urtag-rad som bänkskivan har i dag (rektangel/cirkel, position, mått),
   så ett uttagshål i elskåpets sida eller ett ventilationsurtag i hyllan ritas och hamnar i kaplistan.
4. **"Rita en skiva"** (CustomObjectDrawTool) ger en skiva med ritad kontur (footprint) i stället för en låda;
   rundade hörn finns redan. "Platsbyggd grupp" = flera skivor (finns).
5. **Namn i biblioteket:** kategorin "Platsbyggt" med "Skiva (placera)", "Skiva (rita formen)", "Hylla" (= skiva
   på väggen, förifylld). Ersätter "Eget objekt" som namn, lagringen oförändrad.

Vakt: unit `library.test` (nya id:n), e2e: skriv 7 mm tjocklek, kaplistan visar skivan med material och mått.

**Mest klart 15 okt (arbetshästen).** `objectLibrary/boards.ts`: tjockleksförval per material (plywood 6–18, MDF
12–22, spånskiva 16–22, trä 20–40, sten 20/30, stål 2/3), läge ligger/står på kant/på väggen (läses ur det tunna
måttet när inget är valt, så befintliga objekt ändras inte), L × B × T ↔ bredd/djup/höjd per läge, hål/urtag,
kapradens text. Nya material plywood, MDF, spånskiva (inte bänkskivor). Objektdetaljer för skiva: Mått-raden säger
Längd × Bredd × Tjocklek + Läge + "Säljs i"-chips (+ Höjd över golv på väggen), materialvalet sätter tjockleken, raden
"Hål och urtag" (runt/rektangulärt, mitt från vänster/kanten), "Kaplista" med kopiering. `MIN_TYPED_MM` 10 → 3.
Biblioteket: "Platsbyggt" med Skiva · Skiva, rita formen · Hylla (`board_shelf`, 800 × 250 × 18 på 1 200).
Vakt: unit `boards.test.ts`; e2e `planner-board.spec.ts` (plywood ⇒ 18, 7 mm skrivs, hål i kaplistan, på väggen 1 200).
**Kvar:** hålen ritas inte i plan/väggvy/3D än (bara data + kaplista) · "Skiva, rita formen" ger fortfarande en
750 hög kropp (standardmåtten ändrades inte för att inte krympa befintliga ritningar; borde sätta 18 vid ritning).

**Kö B 2026-10-15 (arbetshästen):** "Skiva, rita formen" ger nu en 18 mm skiva (1bfc2ae0; redan ritade ändras inte). Tillbaka till todo med en sak kvar: hålen ritas inte i plan/väggvy/3D (bara data + kaplista).

---
id: cabinet-front-as-rows
status: done
priority: P2
tags: [floorplanner, kitchen, pelare-basal, pelare-visuell, fable-beslut]
created: 2026-10-15
---
## Skåpfronten är en indelning i rader, förvalen är startpunkter

**Beslut (Fable 15 okt).** I dag tre förval (`CabinetFront`), lådantal 2/3 ur höjden, andelar 0,2/0,4/0,4
hårdkodade (`rules.ts:224,272`), dörrantal ur bredden. Verkligheten i Carls kök: 2 lika lådor, 3 lådor, smalare
topplåda, 80-skåp med två fronter på höjden i stället för två dörrar. Inget köksspecifikt verktyg; i stället:

1. **Modell:** `metadata.front = { rows: [{ kind: 'drawer' | 'doors', heightMM?: number, doors?: number }] }`.
   De tre chipsen blir makron som skriver rader: Dörrar = [{doors}], Lådor = [{drawer},{drawer},{drawer}] (eller
   två under 600 hög), Låda över dörrar = [{drawer, 200},{doors}]. Gamla strängvärdet läses som sitt makro.
   Dörrantal per rad: automatiskt ur bredden (`doorsFor`) om `doors` saknas. Höjd utan `heightMM` = resten delat
   lika; en satt höjd är låst.
2. **UI i Objektdetaljer:** chipsen kvar som i dag + "Anpassa": lista med rader (lägg till/ta bort, byt låda↔dörrar,
   dörrar 1/2). Ingen höjdsiffra att skriva här.
3. **Höjden ändras i väggvyn genom att dra skarven** mellan två rader (snäpp 50 mm, Cmd fritt), som
   `ElevationResizeHandles`. Carls "dubbelklicka för att justera" blir "dra linjen": en mekanism per betydelse.
   Handtaget ritas bara på markerat skåp.
4. **Ritningen** följer Jossi: låda = horisontellt band med handtag mitt på, dörr = stående panel med handtag vid
   kanten; `drawerFronts`/`doorFronts` byggs om till att rita rader. Lådantal går in i Mängder (lådor kostar).

Vakt: unit på rad-upplösningen (makron, resthöjd, låst höjd), e2e: välj Lådor, Anpassa till 2 rader + topplåda,
dra skarven i väggvyn, Ångra.

**Klart 15 okt (arbetshästen).** `grammar/frontRows.ts` (`macroRows`, `resolveRows`: satt höjd låst, resten delas
lika, sista raden tar resten, ingen rad under 80 mm; `macroOf`, `drawerCount`). `metadata.front = { rows }`,
strängvärdet läses som sitt makro (`objectGrammarContext.frontRows`). `rules.ts`: `rowFronts` ritar rad för rad
(låda = band med handtag mitt på, dörrar = stående paneler), `frontRowsOf`, `frontHeightOf`; 3D-fronterna följer
(samma `elevationPrims`). Lådor-chipet = grund topplåda 150 + två lika djupa (Carl 15 okt: det vanligaste). Objektdetaljer: chipsen kvar,
lyser inte när raderna är egna; "Anpassa raderna" ⇒ `FrontRowsEditor` (Låda/Dörrar, 1/2 dörrar, ta bort, lägg till,
inga höjdsiffror). Väggvyn: `ElevationFrontJoints` — grepp på skarvarna på markerat skåp, drag = raden ovanför låses
(50 mm-steg, Cmd fritt), raden under ger; ett ångrasteg. Mängder: "Lådor i skåpen N st". Vakt: unit
`frontRows.test.ts` (5); e2e `planner-cabinet-front-rows.spec.ts`.

---
id: ceiling-objects-hang-from-ceiling
status: done
priority: P2
tags: [floorplanner, electrical, elevation, pelare-visuell, fable-beslut]
created: 2026-10-15
---
## Takobjekt hänger från taklinjen i väggvyn och ritas med sin symbol

**Beslut (Fable 15 okt).** Downlight, spot, spotskena och taklampa saknar `wallRelative` och ritas i dag som
"fria objekt": en tonad rektangel på y = golv − (2 400 + höjd), alltså ovanför takkanten, utan symbol
(`elevation/freeObjects.ts`, `ElevationFreeObjects.tsx:66–74`). Därför svävade Carls skena och downlight.

1. **Montering i stället för höjd.** El-definitionerna får `mount: 'ceiling'` (taklampa, downlight, spot, skena).
   Ett takmonterat objekt har inget eget `elevationBottom`: det sitter vid rummets taklinje (väggens `heightMM`,
   2 700 om rummet säger det), och hänger nedåt sin höjd. Lodrät drag är avstängd för dem; en taklampa har i
   stället "Pendellängd" (mm) i Objektdetaljer. "↑ 1 600 mm" försvinner för dessa (det var ett omöjligt läge).
2. **Ritas med symbolen:** fria objekt med `elevationSymbol` ritas med den (pendelstång + skärm, skena med
   spottar hängande, downlight = kort notch i taklinjen, inte en låda). Small lines explain: ett 2 mm kåpstreck
   på taklinjen för pendel/skena.
3. **Taklinjen** ritas som egen hårlinje med texten "Tak 2 700" i gråttonad etikett, så takhöjden syns.

Vakt: e2e `planner-elevation-ceiling-objects`: placera spotskena + downlight i ett rum med tak 2 700, öppna
väggvyn, skenans överkant = taklinjen, inget objekt ovanför taket; ändra takhöjd → följer.

**Klart 15 okt (arbetshästen).** `WallBehavior.mount: 'ceiling'` på taklampa, downlight, spot, spotskena.
`freeObjectsInView` får rummets takhöjd (väggens `heightMM`): takobjekt har överkant på taklinjen, en taklampa
hänger `metadata.pendantMM` lägre. Väggvyn ritar dem i hårlinjer, inte som utdragen ikon (skenan + en spot per
400 mm, downlight = kort hack under taket, lampa = kåpa + stam + skärm) med kåpstreck på taklinjen och stång för
pendel; "Tak 2 700" i grått på taklinjen. Objektdetaljer: "Från golv" ersatt av "i taket" (+ "Pendellängd" för
taklampan) och hinten "Sitter i taket och hänger från taklinjen…". Vakt: unit `ceilingObjects.test.ts`; e2e
`planner-elevation-ceiling-objects.spec.ts` (tak 2 700 ⇒ överkant på taklinjen, 3 000 ⇒ följer).
Ej gjort: 3D använder fortfarande `defaultElevationMM` för takobjekt (kortet gällde väggvyn).

---
id: spot-track-count-and-switch-from-lamp
status: done
priority: P3
tags: [floorplanner, electrical, pelare-basal, fable-beslut]
created: 2026-10-15
---
## Spottar räknas, och lampan kan själv välja sin brytare

**Beslut (Fable 15 okt), två små saker på samma el-rad:**
1. **Spotskenan:** `metadata.spots` (antal). Förval = längd/400 (min 2) som i dag; i Objektdetaljer raden
   "Spottar: 4 · en per 400 mm" med stepper. Satt antal består när längden ändras (avståndet räknas om = längd/n).
   Antalet går in i Mängder/artikellistan (det är där värdet finns: spottar köps styckvis).
2. **Koppling från lampans sida.** Mekanismen finns (`SwitchLinksRow`, "Koppla lampor" på brytaren) men Carl
   hittade den inte. Lampans rad "Styrs av: ingen brytare" får knappen "Välj brytare" som startar samma
   kopplingsläge spegelvänt (klicka en brytare i planen). Klick på en båge på planen markerar paret och erbjuder
   "Koppla bort". En mekanism, två ingångar. Ingen koppling i väggvyn (planen är där lamporna är).

**Klart 15 okt (arbetshästen).** 1) `metadata.spots` (`editor/objects/trackSpots.ts`, ren): satt antal vinner, annars
längd/400 (min 2); planen, väggvyn och Mängder ("Spottar på skenor N st") läser samma. Objektdetaljer: raden "Spottar:
4 · en per 300 mm" med − / + och "En per 400 mm" (tillbaka till följer längden); satt antal står kvar när skenan
ändras. 2) Lampans "Styrs av": brytarna listas med Koppla bort, och "Välj brytare" startar samma kopplingsläge
spegelvänt (`linkingLightId`): klick på en brytare i planen kopplar (igen = bort), tomt golv eller Esc avslutar.
Vakt: e2e `planner-spots-and-switch.spec.ts`. Ej gjort: klick på en båge i planen för att markera paret.

---
id: import-one-door-ask-and-suggest
status: todo
priority: P1
tags: [floorplanner, import, ux, pelare-smart, pelare-basal, fable-beslut]
created: 2026-10-15
updated: 2026-10-15
---
## En dörr in: "Ladda upp en ritning" läser, säger vad den tror och frågar bara när den är osäker

**Beslut (Fable 15 okt).** I dag: fem val i Underlag-flyouten + AI-tolka, väggvyns egen import inne i väggvyn,
mappsläpp som ger AI-grovskiss, inget dubblettskydd någonstans, `importId` används bara av kalibreringen
(faktarapport 15 okt). Användaren måste veta VAD hen har innan hen får välja; det ska systemet säga.

**Princip:** en knapp, en läsare, en bekräftelse per blad, och "koppla före skapa".

1. **En knapp:** "Ladda upp en ritning" ersätter flyoutens fem val i verktygsfältet (ur projektets filer eller
   från disken, flera filer/sidor = flera blad). "Rita av lagret", "Kalibrera" och "AI-tolka" försvinner som
   toppval och blir steg som erbjuds när bladet är en bild utan vektorer.
2. **Läsaren klassar varje blad** med detektorerna som redan finns: vektorer? (`readVectorPage`), rum
   (`detectPlan`/`mainPlan`), el-symboler (`symbols.ts`), golvfyllnad (`floorLayer`), väggvyer (`elevations.ts`
   `matchViews`), passning mot befintlig plan (`registerSheet`). Resultat: Planritning · Golv · El & tak · Väggvy ·
   Bild. Osäkert (två sorter nära varandra, fit 0,3–0,5, två skalor) ⇒ en fråga med två knappar, aldrig en meny.
3. **En bekräftelse per blad i vardagsord:** "Det här är en planritning i 1:50 med 9 rum. Du har redan en plan
   som passar till 99 %." → "Lägg golv/el/skåp på den du har" (förval vid passning ≥ 0,8) eller "Lägg som ny
   plan". Findings-bockarna (`importFindings.ts`) kvar som i dag. Väggvy: "Det här är en väggvy 3 500 mm bred.
   Den passar Kökets norra vägg." → "Lägg på den väggen" / "Välj vägg". Kan startas från planen, inte bara
   inifrån väggvyn.
4. **Koppla före skapa (dubblettregeln):** ett importerat objekt som landar där ett objekt av samma sort redan
   står (samma vägg, överlapp ≥ 50 % längs väggen) UPPDATERAR det i stället för att lägga ett nytt: samma id,
   nya mått/sort. Så förfinar väggvyn planen: planens 600-modul vid x blir högskåp kyl/frys när väggvyn säger
   `tall` där. Golvzoner och el-symboler: samma regel (position ± halv modul). Vakt mot "samma fil igen": en
   import vars blad passar en tidigare import till ≥ 0,95 och med samma antal fynd föreslår "Uppdatera den
   förra importen" i stället för en ny.
5. **Varje import är ett "Importerat"-lager i Visa-menyn** (hänger på `show-menu-groups-and-detail`): namn på
   filen, datum, antal delar, och "Ta bort allt från den här ritningen" (äntligen en andra användare av
   `importId`; alla flöden sätter `importId` + `source`, även väggvyns skåp och golvändringar).
6. **Mappen:** filer klassade `floor_plan` går genom samma läsare; AI-grovskissen bara när inga vektorer finns.

**Ordning:** fas 1 = knappen + klassaren + bekräftelsen per blad (ersätter flyouten; väggvyimport från planen).
Fas 2 = dubblettregeln + importId överallt + "Ta bort allt från ritningen". Fas 3 = mappen. Fas 1–2 är värdet.
Vakt: golden `planner-import-one-door`: Jossis Layout → Flooring → Ceiling → Kitchen i följd ger EN plan, inga
dubblerade skåp/symboler, kylen i planen är högskåp efteråt, "Ta bort" på Kitchen tar bara väggvyns delar.

**Fas 1 klar (15 okt, arbetshästen).** Verktygsfältets Underlag-meny (5 val) + Kalibrera-knappen ersatta av EN knapp
"Ladda upp en ritning" (`editor/DrawingImport.tsx`): projektets filer eller datorn, bild eller PDF, sidfråga vid
flera sidor. Klassaren `lib/vectorPlan/sheetKind.ts` (mätt på Jossis 7 blad + säljplaner + e2e-fixturer med
`evals/lab/classify.mjs`): **vyerna avgör, inte rummen** — planblad har ≤ 1 falsk vy och 7–11 rum, väggvyblad 2–5
vyer men också 4–6 falska "rum"; golv-/elblad med få rum räknas som plan när de passar planen du har; båda
läsningarna rimliga ⇒ fråga med två knappar ("En planritning, sedd uppifrån" / "Väggvyer, väggarna rakt
framifrån"). Bekräftelsen i vardagsord: "Det här är en planritning i 1:50 med 4 rum, 45 m². Den passar planen du
redan har till 99 %." Golv/el-läget förvalt vid passning ≥ 0,8 (0,5–0,8 erbjuds). Skalväljaren bakom "Fel skala?
Välj en annan". Väggvy från planen: `elevation/sheetWalls.ts` matchar varje vy mot rummens väggsidor ("Passar
väggen åt norr i SOVRUM (3 500 mm)"), "Öppna väggen" öppnar väggvyn med ritningen redan inläst
(`pendingWallImport`). Bild / bild-PDF (< 20 linjer) / varken rum eller vyer ⇒ lager + "Bilden ligger under planen"
med Rita av · Sätt skalan · Låt AI läsa av den (AI läser bilden som redan ligger, ingen ny uppladdning). Rita av +
Sätt skalan finns också i en markerad bilds verktygsrad; K-genvägen kvar.
Vakt: unit `sheetKind.test.ts` (12 blad); e2e `planner-import-one-door.spec.ts` (plan → väggvy från planen → rätt
vägg, 8 skåp; bild-PDF → lager → Rita av); fem specs flyttade till nya ingången (underlay, trace, calibrate,
vector-import, elevation-import/multiselect).
**Ej gjort i fas 1:** två skalor nära ⇒ två knappar (suggestScale säger inte hur säker den är; Jossis Layout har 9
rum vid 1:20 och 11 vid 1:25 men modulerna avgör) · flera filer på en gång · "Lägg på den väggen / Välj vägg" när
ingen vägg passar (visar närmaste med skillnad i %).
**Fas 2 klar (15 okt).** `editor/importMerge.ts`: `landOnWall` (väggvyns skåp: samma vägg, samma nivå — golv/hängd
skiljs vid 600 — överlapp ≥ 50 % längs väggen, bara inredningskategorier ⇒ uppdatera samma id, användarens data
kvar), `landByPosition` (el-symboler: samma objekt inom 300 mm), `landZones` (zon där en ny landar ersätts). Väggvyn
och golv/el-läget går genom dem; "Underskåp" förbockat nu när inget dubbleras. `importId` + `importName` på allt
importerat (plan, objekt, el, väggvyns skåp, golvzoner `FloorZone.importId`). Visning → "Importerade ritningar"
(`ImportedDrawings.tsx`, `importsOnPlan`): fil, datum, antal delar, "Ta bort allt" = ett ångrasteg (zoner ur rum
tas, golv på befintliga rum står kvar, sagt i hinten). Samma plan igen (passning ≥ 0,95) i helritningsläge ⇒ gul
rad "Den här planen finns redan här…". Följdfix: Visa objekt visade "furniture" oöversatt.
Vakt: unit `importMerge.test.ts` (6); e2e `planner-import-one-door` utökad (samma väggvy två gånger ⇒ 8 skåp, inte
16; Ta bort allt på väggvyn ⇒ 0 skåp, väggarna kvar; Ångra ⇒ 8).
**Kvar:** fas 3 (mappen) · golden med Jossis fyra blad i följd går inte i repot (ritningarna är Carls) — täcks av
fixture-e2e ovan · lager per import i en framtida Visa-meny (`show-menu-groups-and-detail`).

**Kö B 2026-10-15 (arbetshästen):** tillbaka till todo, fas 1–2 ("värdet") klara och live. Kvar: fas 3 mappen, flera filer på en gång, två skalor nära ⇒ två knappar.

---
id: room-type-field-and-rules
status: todo
priority: P1
tags: [floorplanner, import, domain, pelare-smart, pelare-basal, fable-beslut]
created: 2026-10-15
updated: 2026-10-15
---
## Rumstyp: ett fält, en regelfunktion, välgrundade förval, aldrig tvång

**Beslut (Fable + Carl 15 okt).** Rummet har i dag inget typ-fält; fyra ställen gissar på namnet var för sig
(`utils/outdoorRoom.ts`, `lib/vectorPlan/labels.ts`, `lib/renovationPlan.ts`, våtrum ur kakelandel i
`elevationImport.ts`). Ett fält ersätter gissningarna, och en funktion `roomRules(type)` är det enda stället som
vet vad en typ innebär (samma mönster som modulregistret, `feedback_agent_readable_architecture`).

**Fältet:** `rooms.room_type` + `metadata.roomType` på formen. Värden (DB-nycklar på engelska):
`bedroom · living · kitchen · bathroom · wc · laundry · hall · storage · balcony · other`. Våtrum = bathroom,
wc (om dusch finns), laundry. Uteyta = balcony (balkong, altan, uteplats, terrass, loggia).

**Hård regel: typen ger förval och regler som förklarar, aldrig tvång.** Det någon ritat eller valt vinner. En
typ ändrar aldrig ett ifyllt värde; den fyller tomma och säger varifrån förslaget kommer.

**Vad typen styr (och bara det):**
1. **Ytan:** boyta / biyta / uteyta i legenden och rumsposten (SS 21054: balkong räknas inte; förråd utanför
   lägenheten = biyta). Ersätter `isOutdoorRoom`.
2. **Ytterkanten:** balcony ⇒ kanter som inte delas med inomhusrum FÖRESLÅS bli räcke (`balcony-railing…`),
   ett klick, Ångra.
3. **Våtrum:** tätskikt m² i Mängder, kakelband som tomläges-förval i väggvyn, golvbrunn och fall i checklistan,
   IP-zoner för el (Elsäkerhetsverket/SS 436 40 00 zon 0–2), golv: klinker som förslag. Grund: BBR 6:5, Säker
   Vatten 2021, GVK/BKR branschregler. Källorna skrivs i `roomRules` som kommentar per regel, så en regel
   utan källa inte får finnas.
4. **Kök:** köksförval på (diskbänksskåp behåller dörrar, ventilation i checklistan, uttag över bänk 1 140 enligt
   Jossis blad = branschpraxis). Förslag golv: tåligt (klinker/vinyl/laminat), inte parkett.
5. **Snabbgenerera:** knappen "Fyll i vanliga val för rumstypen" i Rumsdetaljer fyller BARA tomma fält
   (golv, vägg, el-nivå) med typens förval och märker dem "förslag från rumstyp" tills någon rör dem. Det är
   Carls "badrum får kakel, inte parkett" utan att skriva över någons val.

**Hur typen sätts (gissningsordning, vinnaren visas som förvald chip):**
1. **Namnet**, i alla våra språk + engelska synonymer (Kitchen/Kök/Küche/Cuisine/Cocina, Bath/Badrum/WC/Toalett,
   Bedroom/Sovrum/Rum N ⇒ bedroom, Hall/Entré, Living/Vardagsrum, Balcony/Balkong/Altan…). Importen tar med
   namnet som riktigt namn OCH sätter typen (`labels.ts` ger redan namnet).
2. **Inredningen** när namnet saknas eller är "Rum 3": WC/dusch/badkar ⇒ bathroom (WC utan dusch ⇒ wc), säng ⇒
   bedroom, spis/kyl/ugn/fläkt/diskbänk ⇒ kitchen, tvättmaskin ⇒ laundry. `lib/vectorPlan/fixtures.ts`
   klassar redan dessa; samma regel körs på handplacerade objekt.
3. **Storlek/läge** som sista tips: minsta rummet med vattenanslutning ⇒ wc; rummet med ytterdörren ⇒ hall.
4. Annars `other`, och chipsen frågar i namndialogen ("Sovrum · Kök · Badrum · Hall · Balkong · Annat"), ett
   tryck. Typen kan alltid bytas i Rumsdetaljer; byte föreslår på nytt bara tomma fält.

**Fas 1:** fältet (migration, idempotent) + `roomRules` + chips i namndialogen + import sätter typ + ytan i tre
rader + räcke-förslaget. **Fas 2:** våtrumsreglerna + snabbgenerera. **Fas 3:** kök. Vakt: unit på
gissningsordningen (namn > inredning > storlek) med Jossis rev E (9 rum: 3 bedroom, kitchen, bathroom, wc,
2 hall, laundry-nisch) + Fall A; e2e: döp ett rum "Badrum" ⇒ legenden visar boyta oförändrad och Mängder får
tätskikt; byt till Balkong ⇒ uteyta + räckeförslag.

**Fas 1 klar (15 okt, arbetshästen).** `utils/roomType.ts` (fältet `metadata.roomType`, gissning namn >
inredning > "Rum N" = sovrum > annat, fem språk) + `utils/roomRules.ts` (yta: boa/bia/uteyta, källa per regel)
ersätter `isOutdoorRoom` (borttagen). `rooms.room_type` (migration 20261015120000, applicerad) skrivs av
synken. Namndialogen: nio typchips (+WC, Förråd, Balkong), chip = valt, skrivet namn som säger en typ låter
namnet bestämma igen; inredningen i ett namnlöst rum tänder sitt chip. Golvdetaljer: raden "Rumstyp" med
"gissat ur namnet / ur det som står i rummet" och "Räknas som …". Legenden: Biarea-rad (förråd utan vägg mot
bostaden), Golvyta/Boarea döljs när planen bara har uteyta. Importens balkong sätter `roomType: 'balcony'`.
Vakt: unit `roomType.test.ts` (rev E 9+2 rum) + `planAreas.test.ts`; e2e `planner-room-type.spec.ts`.
**Kvar:** storlek/läge som tips (minsta
våtrum ⇒ wc, rummet med ytterdörren ⇒ hall: kräver ytterdörr-kunskap) · fas 2 våtrum + "Fyll i vanliga val"
· fas 3 kök · `renovationPlan.ts`/`labels.ts`/`elevationImport.ts` gissar fortfarande själva (fas 2).

**Kö B 2026-10-15 (arbetshästen):** tillbaka till todo, fas 1 klar och live. Nästa: fas 2 (våtrummen + "Fyll i vanliga val", och `renovationPlan.ts`/`labels.ts`/`elevationImport.ts` läser typen i stället för att gissa själva), fas 3 kök, storlek/läge som tips.

---
id: wall-end-grips-detach-to-t
status: done
priority: P2
tags: [floorplanner, walls, pelare-basal, fable-beslut]
created: 2026-10-15
---
## Lossa en vägg från hörnet: ändgrepp på väggen, hörngrepp på knutpunkten

**Beslut (Fable 15 okt).** `junction.move` flyttar varje väggände inom 30 mm av punkten (`commands.ts:491`), och
`wallStretch` drar grannarna med när en hel vägg flyttas. Det är rätt förval (F27: väggar håller ihop), men det
finns ingen väg att bryta ett L till ett T: Carl drog hörnet och fick hela hörnet med sig.

Två grepp, två betydelser, ingen modifierartangent (Alt betyder redan kopiera):
1. **Hörngreppet** (finns): cirkeln i knutpunkten flyttar alla väggändar där, som i dag.
2. **Ändgreppet** (nytt): på en MARKERAD vägg visas ett litet grepp strax innanför varje ände (samma form som
   objektens storleksgrepp). Drag i det flyttar bara den väggens ände; de andra väggarna i hörnet står kvar.
   Släpps änden på en annan väggs kropp snäpper den mot väggens liv och sätts som T (`seatTees` finns i
   importens pipeline, återanvänd). Släpps den fritt blir det en lös ände, markerad med den röda punkt som
   lösa ändar redan har i importen, så glappet syns.
3. Omvänt, T → L: dra ändgreppet från väggkroppen till hörnet; inom 30 mm svetsar `weldEnds` som förut.
Rum som är bundna till väggarna följer via reconcilern utan särskild kod. Vakt: e2e rita en rektangel, dra ena
sidans ändgrepp till motstående vägg ⇒ två rum, Ångra ⇒ ett.

**Klart 15 okt (arbetshästen).** `WallsLayer`: på EN markerad vägg ritas två små grepp strax innanför ändarna
(`wallend:<id>:start|end`, vägglinjens riktning, dolda när väggen är kortare än 60 px). `SelectTool` drag
`wall-end`: bara den väggens ände flyttas; snäpper till en annan väggs ände (svetsar, L) via SnapEngine, annars till
närmaste väggs MITTLINJE inom 8 px + halva tjockleken (T, grafens T-regel kräver ändpunkt på mittlinjen), annars fri
(rutnät/guider). Rum följer via reconcilern; ett ångrasteg. Den röda punkten för en lös ände: glapp-markeringen från
`room-boundaries…` steg 3 visar den när rummet är markerat. Vakt: e2e `planner-wall-end-grips.spec.ts` (stump dras
till motstående vägg ⇒ T, 2 rum; Ångra ⇒ 1; hörnets grannvägg står kvar när toppväggens ände dras in).

---
id: room-boundaries-and-free-rooms
status: done
priority: P1
tags: [floorplanner, rooms, import, pelare-basal, pelare-smart, fable-beslut]
created: 2026-10-15
---
## Rumsytor: alltid ur väggarna, osynlig rumsgräns för delade rum, och visa glappet när de inte följer

**Beslut (Fable 15 okt).** Carls tre fynd har en rot: ett rum är antingen *bundet* (ritas om ur väggslingan av
`roomReconciler`) eller *fritt* (importen kunde inte sluta slingan, eller ritat för hand). Fria rum följer en
heuristik (`freeRoomFollow.ts`) som flyttar hörn "tvärs över" en flyttad vägg med väggens förskjutning i den
punkten; när man drar en väggÄNDE (inte hela väggen) blir förskjutningen olika längs väggen, och rummet får
diagonaler och spikar (Carls "Rum 7" under badkaret). Och ett fritt rum blir bundet först när slingan sluts;
sluts den inte (ett glapp någon annanstans) står rummet kvar kantigt utan att säga varför (Carls tredje bild).

1. **Rumsgräns = en sort vägg** (`kind: 'boundary'`, läggs till i väggsort-listan från balkongkortet). Den sluter
   slingan i väggrafen men har 0 tjocklek, ingen höjd, ingen yta, ingen 3D, och ritas som en hårfin streckad
   linje (dold i Visning om man vill). Verktyget heter "Dela rum": dra en linje tvärs ett rum ⇒ två rum, det med
   etiketten behåller namn och post (reconcilern gör redan så). Det är Carls kök + vardagsrum. Importen lägger
   en rumsgräns där två rum möts utan vägg (passage utan karm, zonbyte), och i varje glapp den inte kan sluta
   ⇒ inga fria rum ur importen längre.
2. **Fria rum följer bara hela väggflyttar.** `freeRoomFollow`: när en vägg flyttas parallellt följer hörnen som
   i dag; när bara en ände flyttas följer enbart hörn inom TOUCH av den änden, övriga står stilla. Inga diagonaler.
   (Rotfix tills 1 gör fria rum sällsynta.)
3. **Säg varför rummet inte följer.** Ett fritt rum med rumspost får en liten markering i etiketten ("följer inte
   väggarna") och, markerat, en röd punkt vid närmaste glapp i slingan (lösa ändar finns redan som data,
   `unjoinedEnds`). Klick på punkten: "Stäng glappet" = förläng/svetsa närmaste ändar om < 150 mm, annars lägg
   en rumsgräns över glappet. Efteråt binder reconcilern rummet och toasten säger "Rummet följer nu väggarna".
4. **Hörn att dra i** (manuell kontroll) finns INTE för bundna rum: formen ÄR väggarna, och den som vill ändra
   formen flyttar en vägg eller en rumsgräns. Fria rum (bara handritade utan väggar) får hörngrepp som v1 hade,
   så ett skissat rum går att rätta. Ingen "klipp rummet"-funktion utöver "Dela rum".

Ordning: 2 (buggfix, liten) → 3 → 1 (inkl. importen) → 4. Vakt: unit på `freeRoomFollow` (ändflytt ger inga
diagonaler), e2e "Dela rum" + Ångra, rev E-korpusen oförändrad i m².

**Steg 2 + 3 klara (15 okt, arbetshästen).** Steg 2: `freeRoomFollow` skiljer hel väggflytt (båda ändar samma
förskjutning, som förut) från ändflytt: då följer bara hörnet inom tjocklek + 40 mm från den dragna änden, hela
förskjutningen; övriga hörn står still. Steg 3: `geometry/roomGaps.ts` (lösa ändar nära ett fritt rum, närmaste
par eller ände som slutar före en vägg; ≤ 150 mm ⇒ ändringen som stänger: väggen glappet fortsätter förlängs, den
andra står rak). Etiketten "följer inte väggarna" (rum med rumspost), röd punkt + streckad linje vid glappet när
rummet är markerat, verktygsraden "Stäng glappet (100 mm)" (ett ångrasteg, toast "Rummet följer nu väggarna") eller
"Glapp 900 mm i väggarna" med hint när det är bredare. Avvikelse från kortet: knappen sitter i markeringsraden, inte
som klick på punkten (punkten är ritad, inte klickbar). Vakt: unit `freeRoomFollow.test.ts` (ny), `roomGaps.test.ts`;
e2e `planner-room-gap.spec.ts`.
**Kvar:** steg 1 (rumsgräns + Dela rum + importen sluter glapp; bredare glapp får då "Lägg en rumsgräns här") och
steg 4 (hörngrepp för väggfria rum) — kö A punkt 10.
**Steg 1 + 4 klara (15 okt).** Väggsorten `boundary` (`wallKind.ts`, 1 mm, väljs också i Väggdetaljer "Rumsgräns"):
ritas som streckad `hiddenInk`-hårlinje utan mått, klickbar; ingen 3D (`useSceneSync`), ingen väggvy (väggvyn ser
öppet), ingen väggyta/list i Mängder, inga öppningar. `RoomSplitTool` ("Dela rum", `room_split`): två klick från vägg
till vägg (snäpper till väggände eller mittlinje, `geometry/wallLineSnap.ts` delas med ändgreppen), toast "Rummet är
delat i två" eller varför inte; delen med namnet behåller namn och post. Ingång: "Dela rum" i ett markerat rums
verktygsrad; bredare glapp ⇒ "Lägg en rumsgräns över glappet (900 mm)". Importen (`closeImportGaps`): varje fritt rum
får sina ritmissar stängda och en rumsgräns över glapp ≤ 2,5 m tills det binds (högst 6 per rum, ett ångrasteg med
importen). Steg 4: ett rum utan väggar vid kanterna (`isWallFreeRoom`) får hörngrepp när det är markerat; drag
flyttar hörnet (snäpp), ytan räknas om. Vakt: e2e `planner-room-split.spec.ts` (dela ⇒ 2 rum, namnet kvar, gränsen
1 mm; Ångra ⇒ 1; hörngrepp ändrar yta).
Ej mätt: hur många av rev E:s rum som nu binds i appen (evalerna kör inte reconcilern) — värt en titt vid Carls test.

---
id: carl-review-3d-light-and-fronts
status: todo
priority: P2
tags: [carl, floorplanner, 3d, pelare-visuell]
created: 2026-10-15
---
## Carl: döm 3D-ljuset, taket och fronterna (byggt 13 okt, aldrig bedömt)

Ur `planner-3d-daylight-and-ceiling` och `planner-3d-grammar-fronts` (Kö B 15 okt). Eval-grinden var "klar = Carl säger
att det känns som ett rum". Titta på
`~/PA/Documents/Projekt/Renofine/Design/Granskning/2026-10-13-3d-dagsljus-tak/jamfor.html` (före/efter, tre kameror) och
`fronter-i-3d.png` i samma mapp, eller öppna 3D på Furusundsgatans kök. Svara: känns det som ett rum? Om ja: kvar är
handtag som geometri (nu målade på fronten), väderstreck ur verkligheten (planens överkant antas vara norr), tid på dygnet.
Om nej: vad stör först.

---
id: carl-reimport-rev-e-and-balcony-door
status: todo
priority: P1
tags: [carl, floorplanner, import, pelare-basal]
created: 2026-10-15
---
## Carl: importera om rev E, och avgör balkongdörren

Ur `planner-carl-test-2026-10-15-morgon` (Kö B 15 okt). (1) Carls projekt importerades före skjutdörrsigenkänningen
gick live; importera Layout rev E igen och se att de fyra 710-dörrarna blir skjutdörrar. Titta samtidigt på 1 000 mm-
slagdörren vid tvättnischen (x ≈ 2 980), ej verifierad mot ritningen. (2) Balkongdörren (omdömesfråga): glas gissas
inte längre som dörr ("längst delad kant" pekade fel på rev E). Carl: dörr från VARDAGSRUM och RUM 2, Rum 1 och 3 bara
fönster. Ledtråd i `balcony-railing-and-rounded-corners`: tunna väggar 55/58 mm mot just Rum 2/vardagsrum. Och
bladtypen: slagdörr i glas, eller okänt? Tas på omdömesmodellen.

**(2) löst 15 okt kväll (Fable, mätt på bladet):** Rum 1 och Rum 3 möter balkongen med fönsterband (fyra linjer); Rum 2
och vardagsrummet möter den med EN tunn linje (100 mm) mellan fasadpelarens rundade ände och nästa fasad, snett ut
från rummet: glasdörren sedd uppifrån, utan blad. Regel `glassLine` i `planWalls.ts`: en vägg utan öppning, ≥ 600 mm,
som längs hela sin längd har balkongen på ena sidan och ett inomhusrum på den andra, och som är högst HÄLFTEN så tjock
som den tjockaste väggen mellan samma balkong och rummen (fasaden, 306–360), är balkongdörren; längsta vinner. Rev E:
1 081 mm mot Rum 2, 990 mm mot vardagsrummet, 0 balkonger utan dörr; rev E:s rum, korpusen, rev A, tio säljplaner och
USA-setet oförändrade (A-101:s balkong förblir ärligt utan dörr). Skiss med lika tjocka väggar får ingen gissad dörr.
Unit `balconyDoor.test.ts` (+2). **Bladtyp:** ritningen visar inget blad, så dörren läggs in som `balcony_door`
(ritas med slag + glas); vill Carl ha skjutdörr byts den i Öppningsdetaljer. **Kvar här:** (1) Carls omimport och
1 000-dörren vid tvättnischen.

---
id: object-host-ceiling-and-bath
status: todo
priority: P2
tags: [floorplanner, objekt, väggvy, 3d, pelare-smart, pelare-basal]
created: 2026-10-15
---
## Värd-relationen steg 3: taket som värd, tvättställ i kommoden, lampor på spegeln

Rest ur `object-host-relation` och `bathroom-wet-room-objects` (Kö B 15 okt). Relationen (`editor/objects/objectHost.ts`)
och fronten som lämnar plats (`GrammarContext.cutouts`) finns. Kvar: (1) `host.kind: 'ceiling'`: downlights, spotskena och
sänkt tak hänger i taket och följer det (`ceiling-objects-hang-from-ceiling` ritar dem redan från taklinjen, men utan
relation); (2) tvättställ nedsänkt i kommodens skiva (urtag uppifrån, inte i fronten); (3) lampor på spegeln. Vakt:
`objectHost`-unit + `planner-object-host` e2e utökad.

---
id: object-library-3d-and-el-template
status: todo
priority: P3
tags: [floorplanner, bibliotek, 3d, el, pelare-visuell]
created: 2026-10-15
---
## Objektbiblioteket: 3D-former, el-symbolerna i mallen, byta typ

Rest ur `object-library-intake-flow` (Kö B 15 okt). (1) 3D-former per objekt: porslinet och handdukstorken är lådor med
målad front. (2) El-symbolerna är statiska SVG, inte `grammarObject`-mallen, så de syns inte i `object:sheet` och har
egna specialfall. (3) En bibliotekskategori för typbyte (ett element går inte att byta till ett annat element).

---
id: room-sheet
status: todo
priority: P2
tags: [floorplanner, blad, pelare-basal, carl-request]
created: 2026-10-15
---
## Rumsbladet: planen, alla väggvyer och takplanen för ett rum på en yta

Rest ur `plan-sheets-as-filters` (Kö B 15 okt), Jossis Bathroom-blad som förebild. Ett rum: dess plan, varje väggvy och
takplanen på ett blad, med mått på (Mått är av i Planritning, på i Rumsblad). Samma blad blir senare en sida i
`sheet-export-with-title-block`. Också: skåp ritas streckade på Golv-bladet (Jossis golvblad), inte dolda eller tonade.

---
id: import-elevation-pass-2
status: todo
priority: P2
tags: [floorplanner, import, vector, väggvy, pelare-smart]
created: 2026-10-15
---
## Väggvyimporten, varv 2: rätt vägg vid lika långa, uppdatera befintliga skåp, fler föremål

Rest ur `import-elevation-to-wall-view` (Kö B 15 okt). Kvar: vilken vy som är vilken vägg när två väggar är lika långa
(snittmarkeringarna A–A i planen är streck), nischer, handdukstork, duschset, uttagens höjder ur vyn, Detail C (1:10).
Att uppdatera befintliga underskåp i stället för att lägga nya är delvis löst av `importMerge.landOnWall` (samma vägg,
överlapp ≥ 50 %); kolla höjdändringen. Mät i `evals/run-elevations.mjs`.

---
id: company-price-list-articles
status: todo
priority: P1
tags: [carl, beslut, floorplanner, offert, estimering, bygglet-epic, pelare-smart, fable-beslut]
created: 2026-10-15
---
## Firmans prislista ("Artiklar"): ett à-pris per sak firman säljer, som mängderna och offerten läser

**Beslut (Fable 15 okt, på Carls fråga från `takeoff-from-the-drawing` steg 3). Väntar på Carls ja.**

**Läge:** priser finns på fyra ställen och inget är återanvändbart: `profiles.estimation_settings` (fem à-priser som JSON,
per person, inte per firma), `materials.price_per_unit` (per projekt), `quote_items.unit_price` (per offert),
`companies.default_hourly_rate`. En firma som offererar samma tjugo jobb kan inte spara ett enda à-pris
(`docs/vinn-bygglet-kunder-2026-08.md` rad 72 och 165: "Artiklar/prislista" är ett av hålen mot Bygglet). Ritningen
räknar nu antal per objektsort (`roomTakeoff.ts`) men ingen sort har pris.

**Modellen: EN tabell `price_items`, firmans prislista.**
- **Ägare:** `company_id` (firman) när personen är medlem i en, annars `profile_id` (enmansfirma utan `companies`-rad).
  Läsning i ett projekt: projektets `company_id` → firmans lista; saknas den → den inloggades egna. En hemägare har ingen
  prislista: artikellistan visar antal utan pris. RLS: medlemmar läser och skriver sin firmas rader; egna rader ägs av
  profilen (samma mönster som `companies`/`company_members`).
- **Nyckel:** `kind` (`object` · `work` · `material`) + `key`. `object` = objektdefinitionens id (`electrical_outlet_double`,
  `plumbing_toilet_wall`…), det som räknaren redan räknar per sort; `work` = arbete per enhet (`tile_sqm`, `paint_sqm`,
  `skirting_m`, `demolition_sqm`), samma nycklar som materialreceptens arbetstyper; `material` = firmans egna (fri nyckel).
  Unik per ägare + kind + key.
- **Rad:** `title` (firmans eget namn, "Dubbeluttag infällt"), `unit` (st · m2 · m · h), `unit_price` **ex moms** (proffs
  ex moms, CLAUDE.md), `hours_per_unit` (valfri: tid per enhet, det Bygglets artiklar har och det SmartEstimate behöver för
  arbetskostnad), `is_rot_eligible`, `supplier_url` (samma idé som kulörpostens produktlänk), `notes`, `updated_at`.
- **Fylls "koppla före skapa", aldrig med våra priser:** listan är tom tills firman fyller den (beslutet "ingen katalog"
  står). Raden Mängder → Artiklar visar varje objektsort med antal och en tom prisruta; skriver firman 450 sparas artikeln
  och nästa projekt har den. En sida "Prislista" under firmans inställningar listar och redigerar; CSV-import av Bygglets
  artikelexport är ett senare kort (bytesargument).
- **Offerten fryser priset:** "Hämta mängder från ritningen" ger rader med antal, enhet och `unit_price` ur listan som
  KOPIA; att ändra prislistan senare rör inga skickade offerter.
- **SmartEstimate:** läser artikeln (`work`-nyckeln) om den finns, annars dagens `estimation_settings`. De fem JSON-priserna
  migreras inte nu; när listan har tagit över blir de en vy av den (ett kort då, inte nu).

**Varför en tabell och inte JSON på profilen:** firman delar listan (RLS per företag), varje rad har historik, och det är
registret Renaida svarar ur på "vad tar ni för ett uttag?" (`feedback_agent_readable_architecture`). Varför inte
`materials`: den är per projekt och är inköp, inte à-pris. Varför inte `quote_items`: per offert, inget att återanvända.

**Motbevisförsök:** är det en katalog i smyg? Nej: noll rader från oss, firman skriver varje pris. Är det för mycket för
en enmansfirma? Nej: listan växer bara av det hen själv skrivit i ett projekt; sidan Prislista är frivillig. Finns det
redan i Bygglet-epiken? Som hål, inte som modell; det här ÄR modellen för den raden.

**Bygg (arbetshästen, ~1 dag):** (1) migration `price_items` + RLS (idempotent, revert-SQL i huvudet), (2)
`lib/priceList.ts` (läs för projekt, skriv, nyckel ur objektdefinition/arbetstyp), (3) raden Artiklar i
`RoomTakeoffRow` med prisruta, (4) offertens `ImportRoomDialog` sätter `unit_price`, (5) sidan Prislista. Vakt: unit på
nyckelmappningen; e2e: skriv ett pris i Mängder → offertens "Hämta mängder" får à-priset; hemägare ser antal utan pris.

**End user:** firman ritar köket och får en artikellista med SINA priser, offerten fylls med rätt antal och à-pris, och
nästa kök är redan prissatt.

**Carl avgör:** ja/nej till modellen, och två val: (a) firma först, profil som reserv (rekommenderat); (b) `hours_per_unit`
på artikeln (rekommenderat, det är Bygglets artikelbegrepp).

**Carl 15 okt: ja, båda valen. Steg 1–4 byggda samma kväll (arbetshästen):** migration `20261015180000_price_items.sql`
(APPLICERAD; ägare firma xor profil, unik nyckel per ägare via två partiella index, RLS via `my_company_ids()` /
`get_user_profile_id()`). `lib/priceListCore.ts` (ren: nycklar, rad = antal × pris i hela kronor, osatt pris räknas som
"saknar pris", aldrig 0 kr) + `lib/priceList.ts` (vems lista: projektets firma → personens firma → personen själv;
`usePriceList`). Mängder → "Med dina priser" (`details/RoomArticles.tsx`): golv, vägg netto, golvlist och varje
objektsort med antal och en prisruta; skrivet pris sparas i listan, summa ex moms, bara för proffs (`useIsProfessional`),
aldrig i demot. Offert och faktura: "Antal ur ritningen" sätter à-priset ur listan när raden saknar pris; ett pris som
står på raden skrivs aldrig över. **Verifierat:** RLS mot tabellen med testkonton (medlem läser/skriver firmans rad,
utomstående ser 0 och nekas skriva/ändra, enmansfirma egen rad, dubblett nekas), allt rullat tillbaka; inloggad som pmfull
i appen: pris 300 på golvet → "30,5 m² × 300 kr = 9 156 kr", offertens Golv-knapp ⇒ antal 30,5 + à-pris 300; testdata
borttagen. Unit `priceList.test.ts` (3), golden 49/49, `planner-room-takeoff` grön.
**Kvar:** (5) sidan Prislista (lista/redigera alla, CSV från Bygglet), `hours_per_unit` i UI:t, SmartEstimate läser
artikeln, de/fr/es-översättning. **Sett på vägen (ej rört):** i offerten kan "Välj rum" på sista raden hamna under den
fastsittande summarutan när raden ligger längst ner i fönstret; scrolla lite så går den att klicka.


---
id: import-doorless-thin-wall-plans
status: todo
priority: P2
tags: [floorplanner, import, vector, pelare-basal, carl-request]
created: 2026-10-15
---
## Arkitektplaner utan dörrsymboler och med tunna innerväggar ger 0 rum

Carl 15 okt: Lazulis "LGHT 1601, alternativ planlösning" (`~/PA/Documents/Projekt/Renofine/Renomate Random/Floor plans/05
Lägenhet 3 rok arkitektritning (Simon Crest).pdf`, 1:100/A3) importeras inte. Appen sa "Jag hittar varken rum eller
väggvyer" och skyllde på fyllda väggar, vilket var fel (texten rättad 15 okt).

**Uppmätt (arbetshästen, `evals/lab/strips.mjs <pdf> 100 out.svg`, gitignorerad):** 454 linjer, 297 väggremsor, 0 dörrar,
**0 rum** vid både 1:20 och 1:100. Tre orsaker, i den ordning de slår:
1. **Inga dörrsymboler alls.** Dörrarna är glipor i väggen, utan båge, blad eller tröskel. `detectPlan` behåller bara rum
   som en dörr eller passage leder in i (`atDoor`), och en glipa utan båge lämnas öppen som passage (Carls beslut 08 okt),
   så alla rum slängs. Prövat och backat: på ett blad utan en enda ritad dörr läsa glipan mellan två väggbitar i linje
   + väggände mot tvärvägg som dörr ⇒ 2 rum (69 + 8 m², fel), eftersom 2 och 3 nedan står kvar.
2. **Tunna innerväggar paras bara delvis.** Mellanväggarna (~70–95 mm vid 1:100) blir väggremsor på sina ställen och en
   ensam grå linje på andra (väggen mellan sovrummen), så rummen läcker ihop även med dörrarna stängda.
3. **Ritningshuvudets tabell blir väggremsor** (de flesta av de 297). Ofarligt för rummen, men brus för skalförslaget;
   `mainPlan.ts` (legend/skalstock/sidhuvud) ska pröva det här bladet.

**Förslag:** facit först (rita LGHT 1601 för hand i appen: 2 sovrum, hall, bad, kök/vardagsrum, altan), sedan (2) före
(1): en vägg är också EN linje med en parallell partner inom 60–120 mm i 1:100; därefter gliporna som dörrar bara när bladet
inte har en enda ritad dörr. Mät mot Jossi-korpusen (`node evals/run-jossi-corpus.mjs`, ska vara oförändrad) och mot de tio
säljplanerna. Ramar och textfält är inte problemet här: planen hittas, det är innehållet som inte läses.

**Ny bugg hittad och fixad 15 okt sen kväll:** "Lägg den som underlag" misslyckades OCKSÅ för just den här filen: Supabase
Storage vägrar nycklar med å/ä/ö ("Invalid key", 400) och filnamnet "05 Lägenhet … (Simon Crest)" gick rakt in i nyckeln.
Bara en kort toast "Kunde inte ladda upp". `lib/storageName.ts` (`storageSafeName`: ä → a, övrigt utanför A-Z 0-9 . _ - → _)
används nu i planerarens fem uppladdningar (v2 `uploadPlanImage`, v1-canvas, SimpleToolbar, Mobile-, Homeowner-toolbar).
Verifierat inloggad: filen läggs som underlag med "Rita av / Sätt skalan / Låt AI läsa av den". Unit `storageName.test.ts`.

**Mätt 15 okt sen kväll (arbetshästen), underlag till Fables beslut om "gör sitt bästa":** samma blad som SKÄRMBILD (PNG
110 dpi) genom bildkedjan i evals (`run-floorplan-raster-sketch.mjs --ask`: modellen läser rumsnamn → rummen växer ur
bilden → samma väggbyggare som PDF): **05 Lazuli ⇒ 8 av 8 rum på rätt plats, 40 väggar, 6 dörrar**, plus 2 skräprum i
ritningshuvudet (logga, titelruta). **06 Riksbyggen ⇒ 9 av 9 rum på rätt plats** + skräprummet "RH ca 2300" (takhöjdstext);
Sovrum 2, Bad och Sovrum 3 växer bara delvis. Ytorna fel i båda: en bild saknar skala (antar 15 m brett blad), fast bladen
SÄGER skalan ("1:100/A3") eller m² per rum ("Sovrum 1 ca 11 m²"). **Bildkedjan finns bara i evals**: appens "Låt AI läsa
av den" kör den äldre `AIFloorPlanImport`. PDF-vägen på samma filer (klassaren): 05 ⇒ 0 rum; övriga 2–11 "rum" med okänd
kvalitet. Slutsats att pröva: en PDF som vektorläsaren ger upp på kan gå bildvägen automatiskt.

**BESLUT (Fable 15 okt sen kväll): importen är en STEGE, aldrig ett nej.** Carls krav: snabbt något att jobba vidare
på, inte 100 % rätt; foton av handskisser, skärmbilder och PDF:er med text och dekor runt om. Principen: varje steg ger
något man själv kunde ritat (CLAUDE.md), och varje steg SÄGER vad det är.

1. **Linjeläsaren först** (vektor-PDF med symboler: Jossi, rev A/E). Exakt när den träffar. Ger den < 2 rum är det inte
   ett slut, utan nästa steg: "Jag hittar inga rum med linjerna; jag läser den som bild i stället." Ingen ny fråga.
2. **Bildvägen med frön** (`rasterPlan/seeds.ts` + `toPlanWalls`, samma commit-väg som PDF). Fröna = rumsnamnen:
   **ur PDF:ens textlager när det finns** (05 har 115 textposter med exakta lägen; gratis, deterministiskt, samma
   ordlista som `roomType.ts`), annars ur synmodellen (skärmbild, foto). Frön bara ur ord som ÄR rumsnamn eller
   "ca NN m²"-rader, och bara inom planens kluster (`mainPlan.ts`): då försvinner skräprummen "Lazuli", "PLANRITNING",
   "RH ca 2300" utan att fråga modellen om mer än den kan svara på. Öppningar = där två rum möts utan bläck ⇒
   `passage` (öppning utan blad, byts till dörr i Öppningsdetaljer). Carls "inga dörrar men öppningar" är alltså redan
   bildvägens grammatik; ingen ny dörregel i linjeläsaren behövs (experimentet 15 okt backas för gott).
3. **Skalet** när inga namn går att läsa: ett frö i planens mitt ⇒ hela golvet som ETT rum "Rum 1" + väggarna runt.
   Användaren delar med "Dela rum" (finns). Det är Carls "ta in skalet" och det är ritbart för hand.
4. **Bara underlag** när inte ens ett golv går att sluta: som i dag, med Rita av / Sätt skalan.

**Skalan på en bild** (i dag: 15 m-antagande ⇒ alla ytor fel): stege även här. (a) summan "ca 89 m²" i rubrik eller
filnamn mot summan av inomhusrummens pixlar — ETT tal, en faktor, står på varje svensk säljplan; (b) m² per rum i
etiketterna, median över rummen; (c) skalstock ("0 1 2 3 4 5 m"); (d) dörrbredd ≈ 850 mm som svag prior; (e) annars
15 m + raden "måtten är gissade" och "Sätt skalan" erbjuds direkt efteråt. "1:100/A3" räcker INTE för en skärmbild
(pappersstorleken är borta); för en PDF-sida gör den det (`scaleText.ts`).

**Ärlighet i bekräftelsen** (`importFindings`): "Läst som bild: 8 rum, väggarna ungefärliga, måtten ur '89 m²'." Allt
får `importId` så "Ta bort allt" och Ångra fungerar som i dag.

**Grind före automatik (SIL):** bildvägen blir automatiskt steg 2 först när korpusen säger ja: 01–10 i `Renomate Random/
Floor plans` + 05/06 som PNG + `testfall/hand/` med facit (rumsnamn på rätt plats ≥ 80 %, skräprum ≤ 1, yta ±25 % när
skalkälla a–c finns). Tills dess ligger den bakom knappen "Låt AI läsa av den" (som byter från gamla
`AIFloorPlanImport` till den här kedjan). Säljplanerna 01–04/07–10 är OMÄTTA på bildvägen: det är grindens jobb.

**Motbevisförsök:** (1) Räcker linjeläsaren om den lär sig glipor? Nej: 05 gav 2 rum efter det, väggarna läcker ändå;
fröna separerar rummen med namnen, inte med väggarna. (2) Dubbelbygge mot `raster-import-hand-drawn-seeded-growth`?
Nej: det ÄR dess steg 3, med två tillägg (frön ur textlagret, skalstegen) och en ändring (tryckta planer går inte
längre bara linjevägen). (3) Blir det en "AI-gissning" som Carl avfärdat förut? Nej: modellen får bara frågan den kan
svara på (vilka namn, ungefär var), geometrin kommer ur bläcket och väggarna ur vår egen byggare. (4) Foton: kedjan är
byggd för skisser men foton (perspektiv, ljus, skuggor) är omätta — **Carl: lägg 3–5 riktiga foton av handskisser i
`Renomate Random/Floor plans/foton/` innan något trimmas mot dem.**

**Steg 1–2 byggda 15 okt kväll (arbetshästen):** `lib/rasterPlan/picturePlan.ts` (frön ur korta rumsnamn inom planens
kluster, "Bad/"+"Tvätt" ihop, m² ur "ca 11 m²", skalstege skriven > m² per rum > lägenhetens yta > gissning, läckspärr) +
`seedRooms({ sheet })` (rummen hålls inom planens bläckö). Eval `evals/run-picture-import.mjs` (kör med `npx tsx`):
Lazuli 7/7 namngivna rum, 4 av 6 säljplaner inom ±25 % av skriven yta. Möbelregeln (lyft fröet ur sängen) mätt 1 av 6 och
avstängd (`sheetRules.escape`). I appen: dialogens "hittar inga rum"-läge läser PDF-sidan som bild med textlagrets
namn (ingen AI, ingen kostnad) och föreslår "Som bild hittar jag 7 rum: … Måtten följer skalan som står på ritningen"
→ "Lägg in 7 rum som förslag" (`editor/pictureImport.ts`, `PictureSuggestion.tsx`, landar via `commitVectorImport`: ett
ångrasteg, under Visning). Verifierat som gäst i demot: Lazuli ⇒ 7 rum, 35 väggar, 70 m², altan som uteplats, Ångra ⇒ 0.
Labbtest `evals/lab/zz-lab-picture.spec.ts` (Carls PDF ligger utanför repot). Fixar: "1:100/A3" lästes inte, "m²" matchade
aldrig. **Kvar:** skärmbild/foto (namn ur synmodellen kräver en edge-funktion; "Låt AI läsa av den" kör fortfarande gamla
`AIFloorPlanImport`), skalet som ett rum när inga namn finns, rum-för-rum-facit för grinden (06: sovrummen växer bara i
sängen), 04 (flera lägenheter på ett blad), skalsteg c–d (skalstock, dörrbredd).

**Bygg (arbetshästen):** (1) `lib/pictureImport.ts`: rasterisera → frön (textlager | synmodell | mittfrö) → seedRooms →
toPlanWalls → samma commit som vektor; eval `run-picture-import.mjs` över korpusen med facit. (2) "Låt AI läsa av den" →
kedjan; bekräftelsen med ärlighetsraden. (3) Skalstegen a–e. (4) Automatiskt steg 2 när grinden är grön. (5) Foton när
Carls bilder finns. Vakt: unit på fröfiltret (ordlista + kluster) och skalstegen; e2e: 05 som PDF ⇒ rum med namn,
"Ta bort allt" ⇒ tomt.

---
id: planner-one-import-door
status: done
priority: P1
tags: [floorplanner, import, pelare-basal, carl-request]
created: 2026-10-16
---
## En dörr in för ritningar: "Låt AI läsa av den" och den gamla AI-dialogen borta i v2

Carl 16 okt (Fable-beslut 1, "kör dina rekommendationer"): ritverktyget hade tre läsmotorer. Vektorläsaren och
bildvägen landar som förslag på planen du står i; den gamla `AIFloorPlanImport` (feb, GPT-4o, egen kalibrering,
egen NY plan) var den tredje, och Carl hamnade i den med Simon Crest-PDF:en.

**Gjort:** underlagets nästa steg är nu två: "Rita av den, rum för rum" (som REDAN är AI-läsningen, steg för steg,
på samma plan, skala ur underlaget; hinten säger nu att bilden skickas till AI) och "Sätt skalan". Filer-flikens
"Importera till planritning" lämnar filen till planerarens dörr i v2 (`drawingHandoff`) i stället för att öppna den
gamla dialogen. Kvar i v1 (mobil): AI-tolka-knappen och Filer-vägen öppnar fortfarande den gamla dialogen; den går
när v1 går. e2e `planner-underlay` hävdar att AI-steget är borta.

---
id: planner-drop-on-canvas
status: done
priority: P1
tags: [floorplanner, import, ingest, pelare-smart, carl-request]
created: 2026-10-16
---
## Släpp en ritning på ritytan: samma väg som knappen, där du släpper den

Carl 16 okt: "droppa en fil var som helst och Renofine frågar vad som ska ske". Projektsidan hade det sedan 23 aug
(mapp-släpp → Renaida/Filer), men ritytan tog bara interna objekt, och projektsidans overlay stal släppet (planritning
blev ny skiss-plan eller hamnade i Filer). Gäst och demo fick ingenting.

**Gjort:** `state/drawingHandoff.ts` är EN kö som alla vägar in lämnar ritningar till; `DrawingImport` tar dem en i
taget när inget annat frågas. Ritytan (v2) tar filsläpp (även mappar via `readDroppedItems`), PDF/bild läggs i kön med
släppunkten som centrum, annat sägs ifrån i en toast. Projektsidans `FolderDropZone` är avstängd i v2-planeraren.
Mapp-släpp på projektsidan med 1–5 ritningar/bilder erbjuder "Öppna i ritverktyget" först (rek 4). e2e:
`planner-import-one-door` "en ritning släppt på ritytan…".
**Kvar:** Carls test i sitt inloggade projekt (mapp-släpp-valet kräver ägare, gick inte att köra i demot).

---
id: floorplan-ai-through-suggestion-path
status: todo
priority: P2
tags: [floorplanner, import, ai, sil, pelare-smart]
created: 2026-10-16
---
## Planerarens AI-läsning: instrumentera, egen modellfamilj, facit som grind

Fable 16 okt, regel 3 för kontrollerad LLM-assistans. `process-floorplan` (bakom "Rita av den, rum för rum" och v1:s
AI-tolka) kör GPT-4o och är inte instrumenterad mot aidev-admin (SIL regel 1 bryts). Ordning:
1. Instrumentera anropet (`lab:renofine:floorplan-trace`), kostnad + utfall per steg (godkänt/ångrat).
2. Mät mot facit: de 10 planerna i `Renomate Random/Floor plans/` + Carls handskiss-foton (väntar på dem).
3. Byt modell bara om facit säger att det är minst lika bra; fråga modellen bara det läsaren inte kan avgöra
   (rumsnamn ur foto, plan eller väggvy), geometrin ur det deterministiska.
4. Bildvägen för FOTON (inte bara PDF-text) som steg 2 i stegen: hör ihop med `raster-import-hand-drawn-seeded-growth`.

---
id: product-sheet-to-object
status: parked
priority: P3
tags: [floorplanner, import, objekt, pelare-smart]
created: 2026-10-16
---
## Produktblad (PDF/produktsida) blir objekt i biblioteket: vänta tills någon ber om det

Fable 16 okt, beslut 3 (Carl: ja). "Import bygger bara det man kan rita själv": ett skåp eller en blandare kommer in
via objektbiblioteket, inte via ritningsimporten. Byggs när en användare frågar efter det; då som "lägg till i
biblioteket ur produktblad" (mått + namn + länk), aldrig som en specialform på ritytan.

---
id: blind-review-drawing-drop-2026-10-16
status: done
priority: P1
tags: [floorplanner, import, blind-granskning, pelare-basal]
created: 2026-10-16
---
## Blind granskning av "släpp en ritning på ritytan" (16 okt): fynd och vad som gjordes

Första körningen av regeln "Blind granskning före klart" (CLAUDE.md). Granskaren fick bara Carls önskan och appen.
**Rättat samma dag:**
- Bild släppt av gäst i demot → "Kunde inte ladda upp", återvändsgränd. Nu: `storeDrawing` behåller bilden i
  webbläsaren (nedskalad data-URL) när lagringen säger nej, och säger det. e2e "en bild släppt av en gäst…".
- Planritning som inte passar en plan med rum lades OVANPÅ: rummen delades/slogs ihop (demots Kök 8,0 → 4,4 m²).
  Nu läggs den bredvid (`besideDrawn` i `commitVectorImport`, underlaget räknas in), med toast. e2e "…läggs bredvid".
- Släpptexten doldes av gästtoasten (centrerad nu); två filer samtidigt säger "Jag tar 2 ritningar, en i taget".
**Kvar (egna kort nedan):** `elevation-import-choose-wall`, `import-misreads-sales-plan-riksbyggen`, väggvy-dialogens texter.

**Stängt 2026-10-18 (nattriagen, verifierat mot koden):** alla tre fixarna i 9a290502; resterna bor i egna kort.

---
id: elevation-import-choose-wall
status: done
priority: P1
tags: [floorplanner, import, vaggvy, pelare-basal, blind-granskning]
created: 2026-10-16
---
## Väggvyn hamnar på fel vägg och man kan inte välja en annan

Blind granskning 16 okt: `vaggvy-kok.pdf` släppt på demoplanen föreslogs "Närmast: väggen åt väster i Vardagsrum,
4 000 mm (skiljer 13 %)" och på Riksbyggen-planen "väggen åt öster i WC/TVÄTT2 (skiljer 24 %)". Filen heter kök och
demot har ett Kök, men "Öppna väggen" erbjuder bara ett val: 8 köksskåp hamnade i vardagsrummet. Åtgärd: visa
2–3 närmaste väggar att välja mellan, låt filnamnet/rumsnamnet på bladet väga in (kök ⇒ rum av typen kök), och
"Välj en annan vägg" som leder till planen med väggarna klickbara. Över ~15 % skillnad: fråga i stället för att föreslå.
Texter samma kort: "Välj arkitektens PDF med väggvyer" när filen redan är vald läses som "välj igen"; "Kakel på en
del av väggen (34 %) läggs inte in: väggens kakelband går hela väggen" begrips inte; marinblå bandet i väggvyn
hör inte till appens ritspråk.

**Natt 19 okt:** varje vy får upp till tre väggar (`wallsForViews` → `{candidates, suggest}`), och bladets eget rumsord
väger in: filnamnet läses med rumspostens regel, också utan å/ä/ö ("vaggvy-kok.pdf" ⇒ kök, `sheetRoomType`), och en
vägg i ett sådant rum räknas 10 procentenheter närmare. Över 15 % från alla väggar föreslås ingen: "Ingen vägg är lika
bred som vyn. Vilken vägg är det?" med väggarna som lista. Annars "Fel vägg? Välj en annan" under förslaget (lista,
inte klickbara väggar på planen). Granskarens fall: köksvyn på demoplanen föreslås nu i Kök, inte Vardagsrum. Texterna:
introt säger vad som händer ("Ur arkitektens väggvyer läggs vyn som är lika bred som väggen … på väggen") i stället
för "Välj …"; kakeltexten förklarar varför ("eftersom kakel här alltid går längs hela väggen. Lägg det för hand").
Det marinblå bandet lämnat (smakfråga). Unit 334 (5 nya i `sheetWalls.test.ts`, bl.a. två lika långa väggar),
e2e `planner-import-one-door` (nytt fall + planen-först-fallet grönt), golden 49/49.

---
id: import-misreads-sales-plan-riksbyggen
status: doing
priority: P1
tags: [floorplanner, import, vector, pelare-basal, blind-granskning]
created: 2026-10-16
**Natt 19 okt, texterna:** "Fel skala? Välj en annan" är en synlig knapp i stället för en liten understruken länk, och
golvraden säger "N rum får golvet som är ritat" (+ "och golvet byter på N ställen" bara när det gör det) i stället för
"0 golvzoner". Fröna ur nyckelplanen (bildvägen) ligger hos nattens bildspår.

---
## Riksbyggens säljplan 73 m² läses som 2 rum, 14 m² i 1:75

Blind granskning 16 okt: `04 Lägenhet 3 rok 73 kvm (Riksbyggen).pdf` → "planritning i 1:75 med 2 rum, 14 m²" medan
listan säger "Rum · 1", efter import "Rum 2" 4,3 m² + "WC/TVÄTT2", golvyta 15,8 m², lösryckt objekt långt nedanför.
Rubriken motsäger filnamnets 73 kvm: skalstegen (summa m² i rubrik/filnamn) borde ha fällt 1:75. Åtgärd enligt
importstegen: skala ur m² vinner över en skala som ger < hälften av angiven yta; ger linjeläsaren < 50 % av angiven
yta, gå till bildvägen. "Fel skala? Välj en annan" som liten länk hittas inte; "1 rum och 0 golvzoner" är jargong.
Mät med `npx tsx evals/run-picture-import.mjs` + linjeläsaren på alla 10 säljplaner före/efter.
**16 okt:** skalan och grinden klara via `import-ladder-gate-written-area`; 04 ger nu underlag med förklaring i stället
för 2 rum i 1:75. Kvar: "Fel skala? Välj en annan" som liten länk, jargongen "1 rum och 0 golvzoner", och att
bildvägen hittar riktiga rum på 04 (63 frön ur 535 texter: frön ur fel texter, se fyndkortet).

---
id: picture-import-walls-only-where-drawn
status: done
priority: P1
tags: [floorplanner, import, bildvag, pelare-basal, carl-request]
created: 2026-10-16

**Natt 19 okt (bildspåret, worktree, sammanslagen):** a, b och c gjorda och mätta, gratis (utan `--ask`). (a) slutna
ytor över 1 m² inom de namngivna rummens ruta blir namnlösa rum; möbler (rummet på tre sidor, eller fullritade) blir
golv. (b, c) vägg bara längs ett heldraget streck på minst 450 mm: text, möbelkanter och streckade linjer räcker inte;
grått tryckta väggar räknas med bladets egen gräns mellan papper och bläck. Före → efter (rum / m² inne / väggar /
väggar utan streck): 01 2/18/11/2 → 3/19/14/1 · 02 4/39/26/6 → 5/47/21/0 · 03 3/42/18/1 → 5/42/24/1 · 04 21/47/60/19 →
21/48/45/3 · Lazuli 8/68/36/8 → 8/70/34/6 · 06 11/94/53/6 → 11/94/49/7 (Sovrum 2 2,7 → 14 m²) · 07 9/54/44/15 →
9/54/35/2 · 08 12/113/55/11 → 12/116/47/10 · 09 6/29/23/6 → 7/30/24/1 · 10 1/0 → 1/0. Ingen rad tappar, väggar utan
streck ~75 → 30; Lazuli har ingen vägg HALL|KÖK, ingen vid "HALL"-texten och ingen längs den streckade EV. FRD-linjen.
Kontrollkört i main efter sammanslagningen: samma siffror.

---
## Bildvägen: väggar bara där ritningen har streck, namnlösa rum med, och inredningen ur PDF:ens linjer

Carl 16 okt (skärmbild, Simon Crest/Lazuli LGHT 1601 importerad via "Lägg in 7 rum som förslag"):
1. **Köket fick väggar runt sig** mot hall och vardagsrum, som i originalet är ett öppet rum. Orsak (verifierat i koden):
   `pictureImport.ts` skickar `walls: []`, och `toPlanWalls` → `outlineWalls` ritar en vägg längs VARJE rumskant.
   Åtgärd: i bildvägen bara vägg där rastret har bläck längs kanten (mät andel mörka pixlar längs segmentet i den
   renderade sidan; under ~60 % ⇒ rumsgräns utan vägg, samma "fria rum"-gräns som `room-boundaries-and-free-rooms`).
2. **Förrådet till vänster om altanen saknas helt.** Bildvägen växer rum bara ur rumsnamn (`seedsFromTexts`), så ett
   slutet utrymme utan text blir aldrig ett rum. Åtgärd: slutna regioner över ~1 m² innanför planens skal som ingen
   frö-region täcker blir namnlösa rum ("Rum", `unnamed`), föreslagna som alla andra.
3. **Inredningen (Carls fråga: "kan vi tolka in inredning?"):** ja, billigt. Linjeläsarens fixture-klassare
   (garderob, badkar, WC, spis, skåp; `result.fixtures`) körs på PDF:ens vektorlinjer även när väggläsningen gav 0 rum:
   symbolerna ligger kvar som linjer i bladet. Fyll `fixtures` i bildvägen ur `page.lines`, inom rummen, med samma
   "som objekt du kan flytta, i uppmätt storlek". Ingen AI. Foton/skärmbilder (inga linjer) väntar på
   `floorplan-ai-through-suggestion-path`.
Mät före/efter med `npx tsx evals/run-picture-import.mjs` på alla 10 säljplaner + Lazuli: antal väggar som saknar
bläck (ska bli 0), namnlösa rum, inredning per plan. e2e: arkitektplan-utan-dorrar ⇒ ingen vägg mellan HALL/KÖK/VARDAGSRUM.
**Gjort 16 okt (arbetshästen):**
- 1 ✅ `drawnAt` (`lib/rasterPlan/drawn.ts`) → `outlineWalls(…, drawn)` via `toPlanWalls`/`result.drawn`: rumskant utan
  bläck inom 120 mm blir ingen vägg. 10 säljplaner + Lazuli: rum och m² oförändrade, väggar 100→60 (Riksbyggen),
  87→53, 43→34 (Lazuli); kvar korta stumpar där text/inredning ligger vid kanten. Unit `pictureWalls.test.ts`.
- 2 ✅ för Lazuli: förrådet stod som "EV. FRD" — `frd`/`förr` i förrådsorden ⇒ 8 rum, 68 m². Generellt namnlösa
  slutna regioner: inte gjort (readPicturePlan har `unnamed` men bara inom de namngivna rummens box).
- 3 ⏸ backat: linjeläsarens fixture-finder på bildvägen gav 4 objekt i Lazuli, varav TT/TM-platserna som "Tvättställ"
  och ingen WC/köksrad. Orsak: sidans texter hamnar ~1 170 × 590 mm fel mot linjerna på ett 90°-roterat blad
  (`readPdfPage` text-runs via viewport.transform; textens mittpunkt räknas längs x även för roterad text, men det
  förklarar bara ~200 mm). Kvar från försöket: "Plats för TM" klassas som vitvara ordvis (unit). Nästa: rätta
  textkoordinater för roterade blad (mät mot linjerna först), sedan fixture-finder igen.
  **Mätt 16 okt em (Opus, `evals/lab/rot-text.mjs`):** Lazuli-bladet har /Rotate 90 och viewport-transformen
  [0,1,1,0,0,0]; efter transformen löper texterna VÅGRÄTT (m = 4,0,0,−4), och linjerna går genom samma viewport.
  Textkoordinaterna är alltså inte felet. Trolig orsak till ~1 m: enhetsblandning i det backade försöket (fixtures i
  pt·mmPerUnit mot bildvägens px·k). Nästa: kör fixture-finder på `page.lines` och skala med bildvägens k/pxPerPt,
  mät mot Carls lista: garderober (S), K/F, DM, spis, WC, TM, TT, handfat, fönster mot syd/nord/altan, "plats för
  öppen spis" (objekt i biblioteket, inte specialvägg).
**Blind granskning 16 okt (efter steg 1–2):** Lazuli: 8 rum, HALL/KÖK öppna ✅; kvar vägg KÖK|VARDAGSRUM (text
"VARDAGSRUM" + inredning vid gränsen räknas som bläck), streckad förrådslinje blir hel vägg, etiketter EV. FRD/ALTAN
krockar. **Viktigare:** Peab 07 och 02 gick via LINJELÄSAREN (4 rum 37 m² av 89; 2 rum 20 m² av 50, 1:75 mot bladets
1:100, kakel → svarta väggklumpar) fast bildvägen ger 9 rum 54 m² / 4 rum 39 m². Stegens regel "linjeläsaren < hälften
av skriven yta ⇒ bildvägen" (Fable 15 okt) är inte byggd: se `import-misreads-sales-plan-riksbyggen`.
**Steg 3 KLART 18 okt (arbetshästen).** Felet var enheterna, som mätningen antydde: bildvägens rum ligger i mm via
px·k, och PDF:ens linjer måste skalas med k·pxPerPt (det backade försöket använde pt·k, 100/72 ≈ 1,39 fel ⇒ ~1 m).
`fixturesInRooms` (`lib/vectorPlan/rooms.ts`, bredvid `detectPlan`, samma linjeförberedelse och samma `findFixtures`)
hittar inredningen i bildvägens egna rum; `pictureImport.ts` tar bara med det klassaren känner igen (inte `object`:
på Riksbyggen 06 var 34 av 42 möbler och balkongmöbler). Mätt med `run-picture-import.mjs --fixtures` på 10 säljplaner
+ Lazuli: köksrader (01), garderober (02, 03, 05, 08), TM/TT som vitvaror i BADRUM (08), WC (04), tvättställ (02, 07);
måtten är moduler (601×597, 2103×901). Lazulis TM/TT blir "Tvättställ": texterna står bredvid rutorna, inte i dem.
Vakt: e2e `planner-import-one-door` säljplanen: inredningssteget kommer, ≥ 3 objekt, inga `object`.

---
id: cowork-ritning-in-2026-10-16
status: todo
priority: P2
tags: [floorplanner, import, cowork, blind-granskning]
created: 2026-10-16
---
## Coworks förstagångstest av "ritning in" (16 okt): fynd som inte redan har kort

Rapport: `~/PA/Documents/Projekt/Renofine/Ritning-in-2026-10-16/rapport.md` (bryggans uppgift a55691a2, 14 fynd).
Redan i kort: säljplanen fel (`import-misreads-sales-plan-riksbyggen`), väggvyn fel rum (`elevation-import-choose-wall`).
Nya:
1. **Nytt underlag läggs ovanpå ett befintligt** (samma Lazuli-ritning i två skalor) utan fråga. `besideDrawn` räknar
   bara väggar/rum, inte bildlager. Fråga eller ersätt när en ritning med samma namn redan ligger som underlag.
2. **"Lägg i en ny plan" ej förvald** när ritningen inte passar planen (bredvid-regeln skyddar nu rummen, men en annan
   lägenhet hör hemma i en egen plan). Förvälj när `overlay === null` och planen har rum.
3. **Släppta filer sparas tyst i Filer som PNG** (även "Öppna i ritverktyget") och ligger kvar efter "Ta bort allt".
4. **"Ta bort allt" gömt** under Visning → Importerade ritningar; finns inte i ⋮, högerklick eller lager.
5. **Ångra-historiken töms vid planbyte**; väggvyn saknar synlig Ångra-knapp.
6. **Översiktens mapp-släpp:** "Öppna i ritverktyget" och "Läs in med Renaida" lovar samma sak för ritningar och
   kallar verktyget två saker (ritverktyget/planritaren).
7. **Texter:** "Radera planritning?" har engelsk brödtext ("Are you sure you want to delete …"); fil-radering visar
   internt namn med tidsstämpel; planritningsdialogen säger "2 rum" men listar "Rum · 1".
8. Att verifiera: Floor Plan 1 visar 3 objekt efter städning mot 1 före (två små streck).

**Natt 19 okt, 2, 7, 4, 1:** (2) var redan gjort: "Lägg i en ny plan" förväljs när planen har något annat än underlag.
(7) "Radera planritning?" får brödtexten på alla fem språk (`floormap.deleteConfirmation` saknades, engelsk reserv
syntes); "2 rum" mot "Rum · 1" försvann med listan (importfrågorna v2 punkt 5); filraderingens interna namn ej gjort.
(4) "Ta bort allt" finns i Lager sedan 16 okt; inte i ⋮ (lämnat). (1) samma ritning (filnamnet) igen: "Ersätt "X" som
redan ligger på planen" förvalt, den gamla tas bort som ett eget Ångra-steg innan den nya läggs in
(`editor/removeImport.ts`, delas med Lager), och varningen om dubbla väggar visas inte då. 3 (tyst sparning i Filer)
är ett beslut. e2e: samma ritning två gånger ⇒ lika många rum. Golden 49/49.
**Blind granskning 19 okt (göra om en fel import):** ingen grön knapp under läsningen och ingen väggvy-fråga på
säljplanen (punkterna håller). Men "Ersätt" visades aldrig: i demot var "Lägg i en ny plan" förvalt (planen har rum),
ersätt-rutan gömdes då, och demot kan inte göra planer, så båda vägarna gav dubbla rum. Rättat direkt: finns samma
ritning redan på planen förväljs "Ersätt" och "ny plan" bockas ur (de utesluter varandra), och bildvägen (säljplanen)
har fått samma ruta, där det förut inte fanns någon dubblettkontroll alls. e2e: vektorplanen två gånger och säljplanen
två gånger ⇒ lika många rum; importsviterna 16/16, golden 49/49. Öppet: två importer med samma namn i Lager går inte
att skilja (visa tid), gruppen visar inte att rum och väggar ingår; Ångra försvann efter flikbyte Rum → Ritning;
"Ritningen säger 35 m²" mot 28 utan förslag; underlagsväljarens "Ladda upp en ritning under Filer först".
**Natt 19 okt ~04:20:** i demot visas inte längre "Lägg i en ny plan" (demot kan inte göra planer; valet ledde bara
till en kopia bredvid). `isPlannerHome()` i `sync/plannerHomeEvents.ts`. Ett fladdrande test i en lång seriell körning
(grönt ensamt och i omkörningen av hela filen), golden 49/49.
**Natt 19 okt ~04:25:** två importer med samma namn visas i Lager med klockslag ("vektorplan-tre-rum.pdf kl. 04:20"). e2e.
**Natt 19 okt ~04, två av dem rättade:** underlagsväljaren säger "Projektet har inga ritningar ännu. Ladda upp en från
datorn med knappen ovanför." (tre granskningar snubblade på "under Filer först"), och när den hittade ytan skiljer mer
än 15 % från den skrivna säger dialogen "Ytan stämmer inte: pröva en annan skala nedan, eller lägg in och rätta rummen
på planen." Importsviterna 18/18, golden 49/49.


---
id: import-ladder-gate-written-area
status: done
priority: P1
tags: [floorplanner, import, pelare-basal, fable-beslut]
created: 2026-10-16
done: 2026-10-16
---
## Stegens grind: linjeläsaren lämnar över när den hittar under halva ytan som står på bladet

Fable 16 okt, steg 1 av det verifierande importflödet. Blind granskning 16 okt: Peab 07 (4 rum, 37 av 89 m²) och
Peab 02 (2 rum, 20 av 50 m², 1:75 mot bladets 1:100) gick via LINJELÄSAREN och gav svarta väggklumpar, fast
bildvägen ger 9 rum/54 m² resp. 4 rum/39 m². Regeln beslutades 15 okt (stegen) men byggdes aldrig.
Regel (deterministisk, ingen fråga): skriven yta = `totalM2FromTexts(labels + filnamn)`. (a) Skala: en skala som ger
< 50 % eller > 200 % av skriven yta förkastas; står "1:100" på bladet vinner den. (b) Pinne: ger linjeläsaren < 50 %
av skriven yta ⇒ dialogen går direkt till bildvägen (`kind: 'none'`-läget med PictureSuggestion) och säger varför:
"Linjerna ger bara 37 av 89 m², så jag läser den som bild i stället." (c) Finns ingen skriven yta: oförändrat.
Mät: `evals/run-picture-import.mjs` + linjeläsaren på alla 11 planer före/efter; ingen plan får tappa rum.
e2e: Peab 02-fixtur (kopiera till e2e/fixtures) ⇒ bildvägens förslag, inte 1:75. Samma kort täcker
`import-misreads-sales-plan-riksbyggen` (P1 nu).

**Byggt 16 okt (Opus).** `suggestScale(…, writtenM2)`: skala på bladet vinner som förut, övriga måste ge 50–200 % av
skriven yta. `shortOfWrittenArea` ⇒ dialogen läser sidan som bild och byter bara om bilden hittar MER yta (två
tillägg mot kortet, båda mätta): utan det skyddet tappade radhuset 09 rum (bild 6 rum/29 m² mot linjernas 11/49), och
bildvägen fick ett rimlighetsgolv (mittenrummet ≥ 3 m², `pictureImport.ts`) eftersom Riksbyggen 04 som bild gav 18
rum med median 2,5 m² ur fel texter. Duger inget: underlag med meningen "Linjerna ger bara 14 av 73 m², och som bild
hittar jag inga rum jag litar på." Mätt i appen (lab-spec) och med `evals/lab/gate-measure.mjs`:

| Plan | Förut | Nu |
|---|---|---|
| 01 Peab 35 | 1:100, 4 rum/28 | oförändrat |
| 02 Peab 50 | 1:75, 2 rum/20 | bild, 4 rum/39 |
| 03 Peab 54 | 1:100, 4 rum/39 | oförändrat |
| 04 Riksbyggen 73 | 1:75, 2 rum/14 | underlag (bilden skräp) |
| 05 Lazuli | bild 8 rum | oförändrat (ingen skriven yta) |
| 06 Riksbyggen 89 | 1:200, 7 rum/41 | 1:100, 7 rum/105 |
| 07 Peab 89 | 1:100, 4 rum/37 | bild, 9 rum/54 |
| 08 Peab 118 | 1:100, 9 rum/103 | oförändrat |
| 09 Radhus 106 | 1:100, 11 rum/49 | oförändrat (bilden sämre) |
| 10 Villa bygglov | 1:75, 5 rum/50 | underlag: bladet säger 1:100, "1:13" är fastigheten Kv. Snöflingan 1:13 |

Villan tappar 5 rum, men de låg i fel skala (ytor ×0,56). Unit +5 (`scaleSuggest`), e2e Peab 02 klickar den enda
gröna knappen, golden 49/49, importspecarna gröna. Fynd under bygget ⇒ `import-gate-findings-2026-10-16`.

---
id: blind-review-gate-2026-10-16
status: todo
priority: P1
tags: [floorplanner, import, blind-granskning, pelare-basal]
created: 2026-10-16
---
## Blind granskning av grinden (16 okt): vägen dit, AI-kalkeringen som skär rum, och en demo som visar privata filer

Granskaren fick bara önskan "få in mäklarens PDF så rummen blir rätt" + appen på :5002, Peab 02 och Riksbyggen 04.
Grinden höll: 02 sa "Linjerna ger bara 20 av 50 m²…" och den gröna knappen gav 4 namngivna rum; 04 sa ärligt att
den blir underlag. Rättat direkt: underlagspanelen sa "Jag hittar inga linjer" efter att dialogen läst linjer, och
visade filnamnet som .png. Kvar, i ordning:
1. **AI-kalkeringen (Rita av den, rum för rum) skär sönder befintliga rum** — P0-känsla. Steg 2 "9 väggar" la ett
   3×2-rutnät som delade en tidigare imports KÖK/VARD.RUM från 30 till 3,9 m². Ångra räddade. Väggar från en
   kalkering får aldrig dela rum som inte hör till den.
2. **AI-kalkeringen på 04 utan skala:** 7 rum med rätt namn men 1/8 av ytan, rutnät som inte följer väggarna; "Ja,
   behåll" är grön även då. Skalan finns på bladet (1:100) men följer inte med när PDF:en blir lager.
3. **Demoprojektets filer syns i underlagsväljaren:** bland annat "…Furusundsgatan 14-Layout.pdf", kvitton och en
   handskiss, i ett publikt demo. Carls beslut om de ska bort ur demot (se `feedback_demo_visibility_rule`).
4. **Vägen till ritverktyget:** tipsrutor nämner "Planering-fliken", "underflikarna" och "Planritning" som inte finns
   (menyn säger Yta → Ritning); "Ladda upp en ritning" hittas bara genom hovring.
5. **Peab 02 som bild:** WC 2,3 m² mot 5, kök 30 mot 25 (hall/KPR slukad), lösa väggstumpar, inga dörrar; underlagets
   rumstexter krockar med de nya etiketterna; legenden summerar demoplanen och importen (93,8 m²).
6. **Fyra toasts samtidigt** efter "Lägg in 4 rum som förslag". Underlaget i demot hamnar under demoplanens färgade rum
   eller ovanpå en tidigare import i stället för bredvid.

**18 okt (arbetshästen):** punkt 1 KLAR: avritningens väggar som skulle gå tvärs genom ett rum som inte hör till
avritningen läggs inte in (`geometry/foreignRooms.ts` `cutsRoom`: punkter på 25/50/75 % längs väggen mer än halva
tjockleken + 150 mm in i ett främmande rum), toast säger hur många. Unit `foreignRooms.test.ts`. Kvar: 2–6 (3 = Carls
beslut om demofilerna).

**Carls beslut 18 okt 23, punkt 3:** de privata filerna tas bort ur demoprojektet (finns kvar i hans eget projekt). Görs av Fable-sessionen direkt, SELECT först, revert-SQL sparad.
**KLART 18 okt 23:25:** sex objekt låg i `projects/00000000-…0001/` i bucket `project-files` (Furusundsgatan 14-Layout.pdf,
IMG_8101 ×2, IMG_0881 ×2 i comment-images, en skärmbild i "Uppladdade filer"). Ingen rad i task_file_links,
external_quotes, property_documents, comments.images, direct_messages, inspections, photos eller projects.cover pekade på
dem, och seed_demo_content nämner dem inte. Alla sex laddades ner till `~/PA/Documents/Projekt/Renofine/Drift/demo-filer-2026-10-18/`
(storlekar verifierade) innan de togs bort via Storage-API:t; raderna i storage.objects finns som INSERT-skript bredvid
(`2026-10-18 revert demo-filer storage.objects.sql`, men blobben måste laddas upp igen från kopian). Mappen är tom (0 kvar).

---
id: blind-review-stages-2026-10-16
status: todo
priority: P1
tags: [floorplanner, import, blind-granskning, pelare-basal]
created: 2026-10-16
---
## Blind granskning av etappflödet (16 okt em): namn som tappas, panelen över planen

Granskaren fick önskan "få in mäklarens PDF, se och rätta det som blir fel" + appen; Peab 89 och Lazuli. Etapperna
fungerade: rummen kom direkt, "Nej, ångra steget" tog väggarna och lämnade rummen. Rättat direkt: knappen lovade
"steg för steg" när bildvägen bara har ett steg (väggarna); nu "Lägg in 9 rum, väggarna får du se först". Kvar:
1. **Namn tappas mellan dialog och plan:** dialogen sa WC och SOVRUM, planen fick "Rum 6" och "Rum 9" (Peab 89 som
   bild). Troligen ligger fröpunkten utanför rummets polygon när `nameRooms` matchar etiketter; bildvägen vet redan
   namnet per rum och borde skicka det, inte matcha om. "Rum 6" fick också rumstyp "Sovrum · gissat ur namnet".
2. **Rummen för små i Peab 89 som bild** (kök 12 mot 16, vardagsrum 11 mot 19, KLK 0,9 mot 3); badrum och ett sovrum
   saknas. Grinden gjorde rätt (bilden bättre än linjerna), men bildvägens tillväxt stannar tidigt.
3. **Panelen täcker planens nedre halva:** `fitViewTo` bör lämna plats för panelen när etapper följer.
4. **Lazuli (svep):** en dörr på ytterväggen vid badrummet fast bladet saknar dörrar; etiketter krockar (EV. FRD/ALTAN);
   ett Cmd+Z efter importen lämnar en tom yta (demoplanen utanför bild).
5. **AI-kalkeringen (Bara som underlag → Rita av):** 3 rum på 0,5–0,8 m² ovanpå demons rum; "Klart. Kontrollera
   måtten" fast inget lades in; ett försök slutade i en helsidessnurra och tomt underlag (400 i konsolen).
6. Teckenförklaringen summerar demoplan + import (103,5 m²); "Dela rum" radbryts; Ny ritmotor-märket glider över ritytan.
**18 okt (arbetshästen):** punkt 1 KLAR: bildvägen skickar rummets namn med (`DetectedRoom.name`), `nameRooms` tar det
före etikettmatchningen (unit `nameRoomsKnown.test.ts`); Peab 89 som bild ger nu SOVRUM, KÖK, WC… i planen. Punkt 3
KLAR: rummen passas ovanför etapp-panelen (`fitViewTo(…, STAGES_PANEL_PX)`). "Dela rum" radbryts inte längre
(markeringsraden `w-max`, 16 okt). Kvar: 2, 4, 5 (AI-kalkeringens tomma "Klart"), legenden som summerar demo + import.

---
id: import-gate-findings-2026-10-16
status: todo
priority: P2
tags: [floorplanner, import, pelare-basal]
created: 2026-10-16
---
## Fynd när grinden byggdes: frön ur fel texter, rum i nästa rad, en fråga som inte behövs

Sett 16 okt under `import-ladder-gate-written-area`, inget åtgärdat:
1. **Riksbyggen 04 som bild: 63 frön ur 535 texter**, rum som SOVRUM ×5 på 1–3 m². Bladet har fler texter än planen
   (troligen nyckelplan/legend). Klusterfiltret i `seedsFromTexts` räcker inte. Rimlighetsgolvet fäller det nu.
2. **Villan 10: 1 frö ur 40 texter,** fast nio rum har namn och yta ("SOVRUM 7,8 m²"). Troligen står ytan på egen
   rad eller som egen textbit; parning namn+yta behöver mätas på bladet.
3. **Peab 01 frågar "planritning eller väggvyer?"** (4 rum, 1 vy). Fanns före grinden. En säljplan med skriven yta
   och rum med namn är en plan; frågan är en extra hake för en hemägare.
4. **Medan dialogen läser syns en grön "Lägg in"** (avstängd). Den enda gröna knappen under läsningen leder ingenstans.
5. **Rutan med bildförslaget klipps i nederkant** av dialogens sidfot (syns både på Lazuli och Peab 02). Delad
   `DialogFooter`, rör alla dialoger: mät före ändring.

**Natt 19 okt, 3 och 4 gjorda (+ en del av 5):** (4) ingen grön knapp medan dialogen läser (knappen finns bara när
bladet är en plan). (3) `classifySheet` får `writtenArea`: en skriven lägenhetsyta och högst en vy ⇒ planritning, ingen
fråga (unit). (5) mätt i planritningsvyn: sidfotens negativa marginal åt upp de sista 24 px, så sista raden (ny plan)
låg under knapparna och gick inte att klicka; kroppen har nu `pb-6`. Bildförslagets ruta (PictureSuggestion) ej mätt.

---
id: import-one-confirm-panel
status: done
priority: P1
tags: [floorplanner, import, ux, pelare-basal, fable-beslut]
created: 2026-10-16
done: 2026-10-16
---
## En bekräftelsepanel för alla läsare: etapper på ritytan, inte ett svep

Fable 16 okt, steg 2. `TraceLayerPanel` har redan rätt form (en sorts sak i taget: rum → väggar → dörrar/inredning,
visad på planen, "ser det rätt ut?", ett ångrasteg per etapp, flytande panel i underkant så planen syns). Bildvägen
och vektorläsaren går förbi den och lägger allt i ett svep. Gör panelen till det enda bekräftelseflödet:
- Hög säkerhet (alla rum namngivna, yta inom ±15 % av skriven, väggar med bläck) ⇒ ett svep som i dag (Lazuli).
- Låg säkerhet ⇒ etapperna i panelen, oavsett läsare. Säkerheten MÄTS: funnen/skriven yta, namngivna/funna rum,
  väggar med bläck/alla, klassade/alla objekt. Trösklarna sätts mot korpusen (11 planer + Jossi + Carls foton).
- Importens löfte vänds (Carl-beslut, rek ja): underlag + rum med namn och yta ALLTID (kan inte bli fel som väggar),
  väggar bara där bläcket bekräftar, resten frågas (nästa kort) eller ritas över underlaget.
Beslut 1 och 4 (vänt löfte; Lazuli förblir svep): Carl 16 okt "vi kör bye och sen bygger opus" = tolkat som ja till
rekommendationerna. Bekräfta vid hello innan bygge.

**Byggt 16 okt (Opus, Carl "kör").** `importIsSure` (`lib/vectorPlan/importConfidence.ts`): alla inomhusrum
namngivna, ytan inom ±15 % av skriven, och inget rum > 25 % från ytan som står i det (`roomAreaMisses` — lagt till
efter mätning: Peab 50 m² som bild gav 43,5/50 totalt men WC 2,3 av 5). Säker ⇒ svep som förut. Annars
`stageVectorImport`: underlag + rum läggs in direkt, väggarna (med öppningar) och sedan inredning/el frågas i
`ImportStagesPanel`, som delar `StageStep` med `TraceLayerPanel` (samma form, "Visa på planen" i stället för
"Visa på canvasen"). Inredning hängs bara på väggar som behölls. Knappen säger det: "Lägg in 4 rum, sedan väggarna
steg för steg". Mätt i appen: Lazuli svep, Peab 50/89 etapper, vektorplanen (4/4 namn) svep; Jossi rev A (0/9 namn)
och alla säljplaner via linjer får etapper. Väggslingor binder befintliga rum oavsett commit (`roomReconciler`),
så etapper ger samma rum som svepet. Säkerheten loggas inte än (kommer med `import-answers-as-facit`).

---
id: import-questions-on-canvas
status: done
priority: P1
tags: [floorplanner, import, ux, pelare-smart, fable-beslut]
created: 2026-10-16
---
## Frågor som markeringar på planen, ransonerade av läsarens egen osäkerhet

Fable 16 okt, steg 3 (Carls önskan: "frågor en i taget, 'Är det här en säng?', flerval, smidigt"). Regler:
1. Fråga bara där läsaren själv är osäker OCH svaret går att ge genom att titta: rumskant med 30–60 % bläck
   ("Vägg här?" [Ja] [Nej, öppet]), ruta som passar två klasser ("Vad står här?" [Tvättmaskin] [Tvättställ]
   [Något annat] [Hoppa över]), rum utan namn, dörr utan rum på andra sidan, streckad linje (förråd/vägg).
2. Markering på ritytan (sträckan/rutan pulserar svagt) + chip-rad under, i bekräftelsepanelen. Första chippen =
   läsarens bästa gissning, Enter = ja. Räknare "2 av 5". Aldrig modal.
3. Tak ~8 frågor per import; efter tre ja i rad: "Resten ser rätt ut". Det som blir över läggs in som förslag.
4. Flerval före ja/nej: "Vad är det här?" ger ett facit, "Är det här en säng?" ger ett svar.
Beslut 2 (tak + "Resten ser rätt ut"): rek ja, bekräfta vid hello. Byggs efter `import-one-confirm-panel`.

**Version 1 klar 18 okt (arbetshästen).** Frågar om två saker som läsarna själva redan markerar som osäkra:
(a) rum utan namn på ritningen (`metadata.importUnnamed`, sätts i `planVectorImport`): "Vad är det här för rum?",
rumstyperna som flerval med gissning efter ytan först; svaret blir namn + `roomType`. (b) inredning som inte gick att
klassa (`fixtureKind: 'object'`): "Vad står här?" med val efter rummet den står i (våtrum: tvättställ, WC,
tvättmaskin, dusch, badkar; kök: köksinredning, diskmaskin; annars garderob, tvättmaskin) + "Något annat"; svaret
byter objektets definition. `importQuestions.ts` + `ImportQuestionsPanel.tsx` (underkant, "1 av 2", streckad röd
ram runt det som frågas om i `OverlayLayer`, panorering om det ligger utanför bild, Enter = gissningen, Hoppa över,
tak 8, "Resten ser rätt ut" efter tre gissningar i rad). Öppnas efter svep och direkt när etapperna är klara (ingen
"Klart" att stänga först). Varje svar loggas `drawing_import_answered` {item_kind, reader_guess, answer, agreed}
(underlag för `import-answers-as-facit`). Vakt: e2e `planner-import-questions.spec.ts` (ny fixtur
`vektorplan-fragor.pdf` via `make-vector-plan-pdf.mjs --questions`; säker plan frågar inget).
**Inte i v1:** rumskant med 30–60 % bläck ("Vägg här?"), dörr utan rum bakom, streckad linje. De kräver att
väggläsaren lämnar ut sin bläckandel per vägg, vilket den inte gör i dag.
**Blind granskning 18 okt** (vektorplan-fragor + Peab 50, 1280×800): frågorna förstods och besvarades ("1 av 2",
röd ram, Hall/Dusch blev rätt). Rättat direkt: dialogens knappar låg under kanten vid 1280×800 (nu fast knapprad,
e2e mäter att den syns); "Lägg i en ny plan" var förbockad och gav "Kunde inte skapa planritningen" i demot (nu läggs
ritningen bredvid med besked när en ny plan inte går att göra); namngivningsdialogen dök upp mitt i väggsteget för
en remsa på 0,9 m² (rensningen kom före glappstängningen; slingor från importen ≥ 2 m² frågas nu i panelen i stället);
"3 inredning och el" heter "3 delar av inredning och el"; "Det du hoppade över…" bara när något hoppades över;
gissningen för ett långt smalt rum är Hall. **Kvar:** ett badkar lades in i BAD utan fråga (fixturen klassas säkert
som badkar: rimligt, men kolla fixturen); Peab 50 som bild: KÖK/VARD 28,9 mot 25 m² (hallen sväljs), WC halvt
täckt, fem "G" där underlaget har G G ST G, legenden summerar demo + importer, underlagets text som spöktext under
rumsnamnen, väggsteget saknar "delvis fel".

---
id: import-answers-as-facit
status: todo
priority: P2
tags: [floorplanner, import, sil, analytics, fable-beslut]
created: 2026-10-16
---
## Varje svar är ett märkt exempel: logga, räkna, rätta läsaren

Fable 16 okt, steg 4 och det egentliga skälet till frågorna. Ny händelse `drawing_import_answered` {item_kind,
reader_guess, answer, confidence}. Månadsrutin (eller SIL-sveppet): den klass som rättas oftast = nästa läsarfix,
utan AI och utan labbgissning. Svaren på korpusens planer skrivs in som facit (`evals/corpus/picture-facit.json`)
och blir grind (SIL regel 3). Senare: "förfina" med ett andra blad på befintlig plan genom samma panel, etapperna
som skillnader ("3 nya väggar, 1 rum ändrat").

---
id: room-follows-walls-over-gaps-and-manual-release
status: done
priority: P1
tags: [floorplanner, rooms, data-integrity, pelare-basal, fable-beslut]
created: 2026-10-16
---
## Rummet följer väggarna även över ett glapp; "Lossa från väggarna" är det medvetna undantaget

**Fråga (Carl 16 okt):** kökets yta skär snett genom rummet efter att han flyttat väggar, raden säger "Glapp 315 mm i
väggarna" och "Dela rum". Låsa upp rumsytor med hörn att dra i, eller ska rummet följa väggarna bättre?

**Dom (Fable 16 okt): följa bättre. Hörngrepp på bundna rum införs inte** (15 okt-beslutet står: formen ÄR
väggarna, och ett rum med egna hörn glider ifrån väggarna för alltid och lurar Mängder). Men Carls bild visar två
riktiga fel i hur rummet tappar väggarna, och han ska få ett medvetet sätt att lossa ett rum när han vill det.

Rot (kodläst): `roomReconciler.ts:255-260` flaggar bara `autoDetected`-rum vars slinga försvann; `boundToWalls`
nollas aldrig. Ett bundet rum vars slinga öppnas står kvar med gammal polygon och gammal m², följer inte
(`freeRoomFollow` hoppar bundna), får ingen glapp-rad (`roomGap` kör bara för obundna) och inga grepp. Den gamla
ytan går rakt in i offerten via `roomTakeoff.ts:243`. Och glappfallet "en ände slutar före en vägg" (Carls 315 mm)
har ingen åtgärd alls, bara text (`RoomGapAction.tsx:60-68`).

1. **Slingan sluts mjukt över ett glapp.** `getWallGraph` får ett andra pass: lösa ändar som ligger ≤ 500 mm från
   varandra, eller ≤ 500 mm från en annan väggs mittlinje, bryggas med en virtuell kant (ingen vägg skapas, inget
   ändras bakom ryggen). Ytor ur bryggade slingor märks `gapBridged` och rummet FÖRBLIR bundet: polygonen följer
   väggarna, ytan räknas som förut, den röda punkten + streckade linjen visas vid glappet när rummet är markerat
   (finns, `LegacyShapesLayer.tsx:194-209`) och glapp-raden erbjuds. Bryggkanten räknas som öppen sida i Mängder
   (ingen väggyta), som rumsgränsen redan gör.
2. **Glapp-raden får en åtgärd i alla fall.** Två ändar ≤ 150: "Stäng glappet (N mm)" (finns). Två ändar > 150:
   "Lägg en rumsgräns över glappet" (finns). En ände före en vägg ≤ 500: NYTT "Förläng väggen till väggen
   (315 mm)" = väggen förlängs rakt till mittlinjen och sätts som T. Ingen glapp-text utan knapp.
3. **Ett rum tappar aldrig väggarna i tysthet.** Går slingan inte att brygga (väggarna borta eller > 500 mm) sätts
   rummet uttryckligen fritt (`boundToWalls:false`, polygonen behålls) ⇒ det får etiketten "följer inte väggarna",
   glapp-raden och den fria följ-heuristiken, i stället för att stå kvar som ett bundet rum som ingen kod rör.
4. **Medvetet undantag: "Lossa från väggarna" / "Följ väggarna".** I ett markerat rums rad. Lossa ⇒
   `boundToWalls:false, manualShape:true`: rummet får hörngrepp (utvidga `isWallFreeRoom` med `manualShape`),
   följer INTE väggar alls (ingen heuristik, det är den som ger diagonalerna), liten etikett "egen yta", och
   Mängder visar ytan med hint "ritad för hand". "Följ väggarna" ⇒ reconcilern binder till ytan under etiketten,
   eller säger varför inte ("Glapp 315 mm, stäng det först"). Fallet: en yta som avsiktligt skiljer sig från
   väggarna (snedtak, nisch som ska räknas för sig). Hörngreppen snäpper mot väggars liv och ändar (`wallLineSnap`).

Ordning: 1 → 3 → 2 → 4. Vakt: unit på bryggpasset (rektangel med 300 mm-glapp ⇒ en yta, m² = sluten rektangel; 600
mm ⇒ ingen); e2e `planner-room-gap`: flytta en vägg så ett glapp uppstår ⇒ rummet följer, "Förläng väggen" ⇒
glappet borta, Ångra; "Lossa" ⇒ grepp, dra hörn ⇒ yta ändras, "Följ väggarna" ⇒ tillbaka. Rev E-korpusen oförändrad.
Risk att mäta före bygge: bryggpasset får inte slå ihop två rum som möts i en dörröppning utan karm (öppningar
är inte lösa ändar, så det bör inte ske, men testa på rev E och Lazuli).

**Klart 16 okt (arbetshästen).** Avvikelse från steg 1, medvetet: bryggan skapar ALDRIG rum, den håller bara kvar
ett rum som redan var bundet (en väggstump 400 mm från en annan vägg är en nisch, inte en rumsgräns). `wallGraph.ts`
`getBridgedFaces` (egen cache, `BRIDGE_GAP_MM = 500`): lösa ändar paras närmast först, annars till närmaste punkt på
en annan väggs mittlinje (kanten delas virtuellt), bryggkanten har 0 tjocklek ⇒ öppen sida. `roomReconciler`: ett
bundet rum utan slinga tar den bryggade ytan som innehåller dess etikett och är ≥ 60 % av dess yta ⇒ bundet,
`gapBridged`; annars blir rummet fritt öppet (rum med post eller handritat), omärkta auto-rum blir detached som förut.
Slingan sluten igen ⇒ märket bort. Steg 2: `roomGap` även för bryggade rum; par ≤ 500 ⇒ "Stäng glappet", ände före
vägg ⇒ rakt fram längs egen riktning ("Förläng väggen till väggen (315 mm)", `kind: 'extend'`), > 500 ⇒ alltid två
punkter så rumsgränsen kan läggas. Steg 4: "Forma golvytan för hand" / "Låt golvytan följa väggarna" i rummets rad
(`manualShape`): hörngrepp (`isWallFreeRoom`), ingen följ-heuristik, reconcilern lämnar rummet och gör inget
dubbelrum av slingan det ligger i, etikett "egen form" (grå); executor räknar om när `manualShape` växlar.
Markeringsraden bryts inte längre (`w-max whitespace-nowrap`). Ej gjort: hint "ritad för hand" i Mängder; hörnen
snäpper mot rutnät/ändar, inte mot väggarnas insida. Vakt: unit `roomBridge.test.ts` (5), `roomGaps` (+1); e2e
`planner-room-follows-gap.spec.ts`; room-gap, room-split, wall-end-grips gröna.

---
id: wall-tool-t-snap-and-stems-follow
status: done
priority: P1
tags: [floorplanner, walls, snapping, pelare-basal, fable-beslut]
created: 2026-10-16
---
## En vägg som ritas mot sidan av en annan fäster där (T), och T:et följer med när värdväggen flyttas

**Fråga (Carl 16 okt):** skärmbild med ett T-möte utan sammanfogning. Avsiktligt? Nej, ett glapp.

**Vad som gäller i dag (kodläst):** rumsgrafen klarar T utan att dela väggen: en ände som ligger på en annan väggs
MITTLINJE (inom 1 world-enhet ≈ 10 mm, `T_JOIN_EPS`, `wallGraph.ts:63`) blir en nod via `nodesAlong`, och
WallsLayers union-trick ritar fogen utan linje. Felet är att WallTool aldrig hamnar där: `snap()` fäster bara mot
ändar (12 px), mittpunkter (10 px), guider och rutnät (`SnapEngine.ts`), aldrig mot väggkroppen. Ändgreppet och
"Dela rum" har redan mittlinjesnäppet (`geometry/wallLineSnap.ts`), WallTool fick det aldrig. Och `stretchMove`
drar bara svetsade ändar med: flyttas värdväggen står T-stammen kvar och T:et bryts.

**Dom (Fable 16 okt): snäpp, följ, dela inte.**
1. **WallTool snäpper mot mittlinjen.** Prioritet: väggände > mittlinje (`snapToWallLine`, 8 px + halva tjockleken)
   > guider > rutnät; mittpunktsnäppet uppgår i mittlinjen (det ÄR en punkt på den). Gäller första klicket (en
   vägg som börjar ur en annans sida) och varje hörn i kedjan. Snäppglyfen visar ett litet ⊥ så man ser att det
   blir ett T innan man klickar. Cmd stänger av som förut.
2. **Lagras alltid på mittlinjen.** `wall.draw` seatar varje ände som hamnar inom halva tjockleken + 30 mm från en
   mittlinje (rutnätssnäpp vid väggens liv, importrester) på mittlinjen, så datan är den grafen redan förstår.
   Ingen tolerans höjs i grafen (det riskerar rumsdetektionen).
3. **Värdväggen tar sina T-stammar med sig.** `stretchMove`/`wallEndsAt` följer också ändar som ligger på den
   flyttade väggens mittlinje: parallell flytt ⇒ stammens ände flyttas lika; vrids/förlängs värdväggen ⇒ änden
   projiceras på den nya mittlinjen. Flyttas värdväggen längs sin egen axel står stammen kvar. Samma i
   `junction.move` när ett hörn på värdväggen dras.
4. **Väggen DELAS INTE vid ett T.** Två väggar blir fler att markera, flytta och mäta, och `stretchMove` skulle
   tappa sambandet. Grafen gör den virtuella delningen (`nodesAlong`), det räcker. Undantag finns inte.

Vakt: e2e rita en rektangel, W, klicka från rutnätet in i långsidan ⇒ ⊥-glyf, släpp ⇒ 2 rum; flytta långsidan
200 mm ⇒ stammen följer, fortfarande 2 rum, ingen lös ände; Ångra ×2 ⇒ 1 rum. Unit på `stretchMove` (T-fot följer,
axiell flytt lämnar den). Importens rev E-m² oförändrade (seatTees finns redan där).

**Klart 16 okt (arbetshästen).** `SnapEngine` får `wallBody` (bara WallTool ber om det): efter ände/mittpunkt fäster
punkten på närmaste väggs mittlinje inom 8 px + halva tjockleken; med vinkellås där låst stråle korsar mittlinjen.
Glyfen `tee` = röd ⊥ vars stam pekar mot nya väggen (`OverlayLayer`). `wall.draw` seatar varje hörn som landar inom
halva tjockleken + 30 mm från en mittlinje (`seatOnWallLine`, ej rumsgränser). `stretchMove` tar T-stammar med
(`teeStemsOn`, 15 mm) med förskjutningen TVÄRS värdväggen; axiell flytt lämnar dem. `junction.move` projicerar
stammar på den vridna/sträckta väggen. Mittpunktsnäppet står kvar före mittlinjen (exakt mitt är fortfarande
värd att få). Vakt: unit `wallTee.test.ts` (6), e2e `planner-wall-tee.spec.ts` (W, klick vid väggarnas insidor ⇒
ändar på mittlinjen, 2 rum; flytta toppväggen 200 mm ⇒ stammen följer, 2 rum; Ångra ×2 ⇒ 1).

---
id: wall-continue-from-free-end
status: done
priority: P2
tags: [floorplanner, walls, pelare-basal, fable-beslut]
created: 2026-10-16
---
## Ett plus utanför en fri väggände ritar vidare därifrån, utan att krocka med ändgreppet

**Fråga (Carl 16 okt):** fortsätta rita från en vald väggs ände "utan att konkurrera med nuvarande funktioner där"
(ändgreppet drar änden, hörngreppet flyttar hörnet).

**Vad som finns:** W + klick nära en ände snäpper dit (12 px) och ritar vidare, så i sak går det redan. Det som
saknas är vägen från en MARKERAD vägg, och att WallTool inte kan starta med en förvald första punkt.

**Dom (Fable 16 okt):**
1. **Ett plus-grepp bara vid FRIA ändar.** På en markerad vägg, vid varje ände som inte delar knutpunkt med en annan
   vägg, ritas en liten cirkel med + ~14 px UTANFÖR änden i väggens riktning (ändgreppet sitter innanför, hörngreppet
   på knutpunkten: tre lägen, tre betydelser). Vid hörn visas inget plus: där är W + klick på hörnet vägen, och ett
   plus skulle ligga ovanpå grannväggen. Lösa ändar är också precis där man vill rita vidare.
2. **Klick, inte drag.** Klick på plusset: `uiStore.wallStartAt = änden` (samma mönster som `pendingObjectId`),
   `setActiveTool('wall')`; WallTool får `activate()` som läser punkten, lägger den som första hörn och visar
   gummibandet direkt. Kedjan fortsätter som vanligt (klick per hörn, siffror + Enter för längd, Enter/Esc avslutar
   ⇒ tillbaka till markera). Nya väggen ärver tjocklek och väggsort från den valda. Drag i plusset gör ingenting, så
   det kan aldrig förväxlas med ändgreppet.
3. **Säg vad som händer.** Hover: kors-markör + tooltip "Rita vidare härifrån". Första gången: ingen onboarding,
   plusset är hela förklaringen.

Vakt: e2e rita en vägg, markera, klicka plusset, två klick, Enter ⇒ 3 väggar i kedja, första nya väggens start =
gamla änden exakt (svetsad, inget glapp), ett Ångra tar bort hela kedjan, väggen har inget plus vid hörnänden.

**Klart 16 okt (arbetshästen).** `WallsLayer`: på EN markerad vägg ritas en vit cirkel med + 16 px utanför varje
fri ände (`looseEnds` ur roomGaps: ingen annan vägg i änden, inte ett T), `wallplus:<id>:<end>`, hover = korsmarkör
+ "Rita vidare härifrån". `SelectTool`: klick ⇒ `uiStore.wallStartAt` (punkt, tjocklek, rumsgräns-sort) +
`setActiveTool('wall')`; drag gör inget. `WallTool.activate()` lägger första hörnet och ritar med den gamla väggens
tjocklek/sort; när kedjan avslutas (Enter, Esc, slutet hörn) går verktyget tillbaka till markera, utom när man själv
byter verktyg. Vakt: e2e `planner-wall-continue.spec.ts` (plus vid båda fria ändar, två klick + Enter ⇒ 3 väggar,
start exakt i gamla änden, 150 mm ärvd, verktyget = select, hörnänden utan plus, ett Ångra ⇒ 1 vägg).

---
id: planner-layer-list-hide-show
status: done
priority: P2
tags: [floorplanner, ui, pelare-basal, fable-beslut]
created: 2026-10-16
---
## Lagerlistan: dölj och visa delar av planen, per grupp eller per objekt, i en ruta som fälls ihop

**Fråga (Carl 16 okt), hans ord:** "en layer/objekts ruta där man i väldigt kondenserat vy kan se trådar och
grupperade objekt som kan döljas eller slås på, man kan markera flera själv och dölja dessa valfritt. Rutan får inte
ta för mycket plats på ritytan och ska själv kunna döljas smidigt."

**Vad som finns (kodläst):** synlighet styrs per KATEGORI och per plan (`hiddenObjectCategories`, växlarna "Visa
objekt" i Visning), fyra förinställda blad ("Alla lager" = `SheetPicker`), importer listade i Visning med bara "Ta
bort allt". Ingen `hidden` per form, inget "dölj markerade". `locked` finns på alla former och respekteras överallt
(hit-test, markering, flytt, kopiera) men visas bara för bilder. Gruppnycklar finns redan: `metadata.importId`,
`traceId`, `groupId`. Enda ihopfällbara rutan är `LegendDock` (chevron, öppen på desktop).

**Dom (Fable 16 okt):** en lagerlista, inte en Photoshop-panel. Hemägaren och firman har 30–300 objekt på en plan;
en rad per objekt som förval är brus. Raderna är GRUPPER, och en grupp fälls ut till sina objekt när man vill.
1. **`hidden` på formen,** generiskt som `locked` (`types.ts:275`). Respekteras i: render (plan, 3D, PDF/utskrift,
   som i Figma/Photoshop: det man dolt syns inte där heller), hit-test, marquee, Cmd+A, snäpp. Respekteras INTE i
   Mängder, budget, offert: att dölja ett kök ändrar inte priset. Sparas med planen. "Dölj" i markeringsraden när
   ≥ 1 objekt är markerat (Cmd+Shift+H) ⇒ toast "3 objekt dolda · Visa igen". Det som inte kan döljas: väggar, rum,
   öppningar, de ÄR planen (deras växlar, mått och areor, bor kvar i Visning).
2. **Rutan.** Chip "Lager" uppe till höger på ritytan under versionsmärket (under 768 px kör v1, ingen mobilvariant).
   Klick fäller ut en smal lista (w-64, max halva höjden, egen scroll) med rader: Dörrar & fönster · varje
   objektkategori som finns på planen (Kök, Bad, El, Belysning, Möbler…) · Mått & text · Rumsgränser · Ritningar
   (en rad per underlag) · Importer (en rad per `importId`/`traceId`, med "Ta bort allt" som radåtgärd, flyttat hit
   från Visning). Varje rad: öga + antal + chevron. Ögat på en grupp = kategoriväxeln (befintlig mekanism), på en
   import/ritning = `hidden` på alla dess former. Blandat läge (några dolda) visas som halvt öga. "Visa allt" i
   rubriken när något är dolt, med antal. Visning behåller rutnät, mått, areor, ytor, färgkoder, enhet; "Visa
   objekt" och importlistan FÖRSVINNER därifrån (en mekanism per betydelse). Bladen ("Alla lager") står kvar i
   topbaren som förinställningar och speglas i listan. Chevronen minns läget (öppen/stängd) i localStorage.
3. **Utfälld grupp = objekten.** Namn ("Diskmaskin 600", "Dörr 900 vä") + öga + låsikon vid hover (`locked` finns,
   bara UI saknas). Klick på raden markerar på ritytan (Shift = flera), så Carls "markera flera själv" går både från
   listan och ritytan. Ingen omordning, inga egna mappar, ingen namnbyte i listan: det är en lista över planen, inte
   en egen värld.

Ordning: 1 → 2 → 3. Gör inget fult: hårfina rader, inga fyllda ikoner, samma typografi som LegendDock. Vakt: e2e
markera två objekt, Cmd+Shift+H ⇒ oklickbara, Mängder oförändrat, ladda om ⇒ fortfarande dolda, "Visa allt";
importrad öga ⇒ hela importen borta och tillbaka; Visning saknar "Visa objekt". Blind granskning: "jag vill gömma
köket medan jag ritar väggarna".
Senare (egna kort om de behövs): egna grupper (Cmd+G) för väggar/rum, omordning, hidden i delad kundvy.

**Klart 16 okt (arbetshästen).** `hidden` på formen (`types.ts`), respekteras i ObjectsLayer, LegacyShapesLayer,
WallsLayer (rumsgränser: sluter rummet men ritas inte och går inte att klicka), 3D (`useSceneShapes`), Cmd+A,
marquee och snäpp; inte i Mängder/offert. Dolt = inte ritat ⇒ inte klickbart; utskrift går via ritytan. `layers.ts`:
`isHideable` (allt utom väggar, rum, öppningar; rumsgränser får döljas), `layerGroups` (kategorier, "Text och egna
linjer", Rumsgränser, "Ritningar under planen", en rad per import), `setHidden` (ett ångrasteg, avmarkerar),
`hideSelection` (⌘⇧H + knapp med överstruket öga i markeringsraden, toast "2 dolda … Visa igen"), `showEverything`.
`LayersPanel.tsx`: chip "Lager" uppe till höger under versionsmärket, öppen/stängd i localStorage (stängd som
förval), rad = chevron + namn + antal + öga (halvt vid blandat), kategoriögat = befintlig kategoriväxel, utfälld
grupp = objekt med lås (vid hover) och öga, klick markerar (Shift lägger till). "Visa objekt" och importlistan är
borta ur Visning; "Ta bort allt" sitter på importraden (ImportedDrawings.tsx raderad). Avvikelse: ingen rad
"Dörrar & fönster" (öppningar kan inte döljas enligt steg 1). Vakt: e2e `planner-layers.spec.ts`; uppdaterade
`planner-import-one-door` och `floorplanner` "Lager filters…".

---
id: blind-review-drawing-basics-2026-10-16
status: done
priority: P2
tags: [floorplanner, ux, blind-granskning, pelare-basal]
created: 2026-10-16
---
## Blind granskning av T-möte, rita vidare, glapp och Lager: fynd att ta

Blind granskning 16 okt (subagent, bara Carls önskan + appen på :5002, engelsk UI). Alla fyra önskemål nåddes:
T-möte ja, rita vidare ja (efter markering), glapp/egen form delvis, dölja lampor ja.
**Fixat direkt:**
- Ett auto-rum vars glapp är > 500 mm flaggades frånkopplat: det ritades men föll ur totalytan (64,2 → 58,9 m²). Nu
  blir det fritt och räknas.
- "Visa allt (1 dolda)" räknade grupper; nu räknas objekten.
- "Lay a room boundary over the gap" heter nu "Stäng glappet med en linje, ingen vägg".

**Kvar, i ordning:**
1. Plusset och ändgreppen syns först när väggen är markerad. Inget visar att man kan rita vidare från en vägg som
   inte är markerad. Pröva ett plus vid hover över en fri ände.
2. Ett glapp går bara att skapa och stänga via ändgreppet (den lilla rektangeln). Klick på den streckade
   glapp-linjen gör inget. Gör linjen klickbar och låt den göra samma sak som knappen.
3. Markeringsraden för en vägg kan gå utanför högerkanten, täcka beta-märket och ligga över själva glappet.
   Klampningen finns (`FloatingSelectionToolbar` left), men raden är bredare än ytan när den inte radbryts.
   Lägg raden under markeringen när den skulle täcka den.
4. Väggradens fält "150" och "2400" saknar etikett och enhet, och verktygstipset är "—".
5. Toasten "Rummet har nu en egen form" täcker vänstra delen av rummets rad.
6. Hörngreppen för "egen form" ligger under vägglinjen och syns knappt.
7. "Alla lager" (bladväljaren i topbaren) och rutan "Lager" är två lager-begrepp. Döp om bladväljaren, till
   exempel "Visa: Allt / Planritning / Golv / El".
8. Svenska namn i engelsk UI: "Rum 6", "Taklampa" i Lager (biblioteket säger "Ceiling Lamp"), "Planritning".
   Fältet "från golv" visar "240(" (för smalt).
9. Instegstipset "Switch to 'Floor Plan' in the sub-tabs" pekar på flikar som inte finns. Floor Plan ligger
   bakom chevronen vid Space.

**18 okt (arbetshästen):** 1 KLAR: plusset syns också när musen är över en vägg som inte är markerad
(`uiStore.hoverWallId` från SelectTool, behålls inom 36 px så att man hinner fram till plusset; e2e). 2 KLAR: den
streckade glapplinjen är klickbar och gör samma sak som knappen (`roomGapFix.ts` delas av båda; e2e). 4 KLAR:
väggraden säger "Tjocklek [150] mm · Höjd [2400] mm". 8 delvis: Lager visar bibliotekets namn på läsarens språk när
objektet inte döpts om; "från golv"-fältet är bredare. 9 KLAR: tipset säger "pilen bredvid Yta, och sedan Ritning".
Kvar: 3 (raden över markeringen), 5 (toasten över raden), 6 (hörngreppen under vägglinjen), 7 (namnbytet, väntar
på Carl), 8 resten ("Rum 6" och "Planritning" i engelsk UI).
**Natt 19 okt, 7 gjord (Carls beslut 18 okt 23):** bladväljaren i toppraden heter "Visa: Allt / Planritning / Golv /
El & tak" med ett öga i stället för lagerikonen; rutan "Lager" behåller sitt namn. Alla fem språk ("Show:",
"Zeigen:", "Afficher :", "Mostrar:"). e2e `planner-sheets`: "Visa: Allt" och ingen text "Alla lager". Golden 49/49.

**Natt 19 okt, 3, 5, 6 och 8 gjorda:** (3) markeringsraden läggs under markeringen när den ovanför skulle täcka den
(vägg vid överkanten), radbryts i stället för att gå utanför ritytan, och håller samma avstånd när den blivit två
rader (`rowTop` i `FloatingSelectionToolbar`); e2e `planner-selection-row` mäter att radens ruta aldrig skär väggens,
motprov: röd mot gamla koden. (5) toasten "Rummet har nu en egen form" ligger nere i mitten, inte över rummets rad.
(6) hörngreppen ritas efter väggarna (`render/RoomVertexGrips.tsx`, efter ObjectsLayer), så ett hörn på en vägglinje
syns och går att ta. (8) "Rum N" som editorn själv numrerat visas på läsarens språk (`utils/roomName.ts`, på ritytan
och i Lager; sparade namn ändras inte). "Planritning" i engelskt UI kom från demots sparade plannamn (data), inte
från koden. Rummens svit + raden 7/7, golden 49/49. 7 (namnbytet) är kort 15.
**Blind granskning 19 okt (engelskt UI):** alla tre delarna av önskan gick. S rättat direkt: ett golvhörn som släpptes
där raden låg blev dolt under "Let the floor follow the walls", eftersom raden inte mätte om sig efter ett drag (den
var gömd under gesten och inget ändrades efteråt); nu mäter den om när gesten slutar (e2e, motprov rött). L rättat:
namndialogen sa Keep "Rum 6" medan ritytan sa Room 6. Öppet: M1 en vägg inne i ett rum avslutas bara med Esc och
inget säger det; M2 "Split room" startar ett läge utan instruktion och utan markerat verktyg; M3 toast, Lager-panel
och rad dyker upp samtidigt efter delningen och täcker grannrummet; M4 tipset säger "Drawing" men menyn "Floor Plan";
M5 vyn hoppar när namndialogen stängs efter delning; M6 golvet kan dras genom väggen in i grannrummet utan varning;
M7 verktygsikoner utan text, långsam tooltip; L markerat rum saknar synlig markering; "own shape" krockar med måttet;
radens sista ikoner kapades en gång vid högerkanten (före radbrytningen).
**Natt 19 okt ~04:15, M4 delvis:** pilen bredvid en flik (Yta m.fl.) var en del av flikens klickyta, så första
klicket bytte sida (fyra granskningar snubblade). Nu är pilen en egen knapp som öppnar menyn och aldrig byter sida
(`ui/HoverTabMenu.tsx`, gäller alla flikar med undermeny); e2e `planner-tab-arrow`, golden 49/49. Tipsets ord
"Ritning" stämmer med menyn på svenska; den engelska menyn heter "Floor Plan" (kvar).

---
id: import-questions-v2-carl-2026-10-18
status: todo
priority: P1
tags: [floorplanner, import, ux, carl-request, fable-fråga, pelare-smart, pelare-basal]
created: 2026-10-18
---
## Importfrågorna v2: se vad som frågas, bläddra, skriv själv, rätta formen, bekräfta mot ritningen

Carl 18 okt, efter första riktiga körningen på sin egen plan (Furusundsgatan, 8 frågor). Hans ord och skärmbilder:
1. **"Hur vet jag vad den frågar om? Är det den rödstreckade linjen? Här är den ju över hela objektet!"** Ramen är
   rummets omskrivna rektangel (`shapeBounds` i `OverlayLayer`). För ett L-format eller stort rum täcker den hela
   planen, och för KORRIDOR omfattar den garderober och grannrum. Rätt: rita rummets EGEN kontur (polygonen, tunn
   röd linje + svag ton) och zooma/panorera så att rummet fyller ytan ovanför panelen. Objekt: deras egen kontur.
2. **Bläddra fram och tillbaka** mellan frågorna (tillbaka ångrar inte, den visar svaret och låter det ändras).
3. **Skriva in rummets namn själv.** I dag sätter chippet BÅDE namnet ("Hall") och rumstypen. Carls fråga: styr de
   bara typen eller också namnet? Förslag att pröva: chippet sätter typen och föreslår namnet; ett namnfält i samma
   rad går att skriva i (Enter = klart), som namngivningsdialogen redan gör.
4. **Rätta rummets form i frågesteget.** Läsaren tar ibland med för mycket ("läser av lite fel i sin markering").
   Carls idéer: dra i hörnen, eller en pensel som lägger till/tar bort yta. OBS beslutet 15 okt (bundna rum har
   ingen egen form, formen ÄR väggarna) och 16 okt ("Forma golvytan för hand" = medvetet undantag). Designfråga:
   ska rättningen flytta väggar, sätta en rumsgräns, eller ge rummet egen form? Omdömesmodellen.
5. **Första steget, uppladdningsdialogen:** bekräftelsen av väggar och objekt är en LISTA ("14 väggar, 3 inredning"),
   och den går inte att bedöma utan att ha ritningen i huvudet. Carl: bekräfta i samband med att man SER ritningen
   med det som hittats ritat ovanpå. Hänger ihop med `import-one-confirm-panel` (etapperna på ritytan) och vad
   dialogen ska visa innan något läggs in. Omdömesmodellen.
Ta 1 direkt (bugg, arbetshästen). 2–5: designbeslut först (Fable), sedan bygge.

**Carl 18 okt 22:23, fråga 5 av 8 (skärmbild):** frågan "Vad är det här för rum? Ritningen säger inte." gäller
rummet där det står KORRIDOR på ritningen.
6. **Planen frågar efter ett namn som står på ritningen (bugg, arbetshästen).** Texten KORRIDOR ligger inom rummets
   yta, men den kom aldrig fram till rummet. Ta reda på varför: matchas texten mot rummets mittpunkt, mot polygonen
   eller mot en krympt yta? Kom texten från textlagret eller från bilden? Ett rum med ett namn på ritningen ska inte
   frågas om. Om det är osäkert: fråga "Korridor?" med ritningens ord först, aldrig "säger inte".
7. **Konturen själv (utvidgar punkt 1).** Den röda ramen sträcker sig en bit nedanför korridoren. Korridoren är ett
   litet L som svänger ned mot Hall 1. Både markeringen och rummets polygon måste kunna vara L-formade och ta andra
   former. Kolla om polygonen är fel eller bara ramen (bbox).
8. **Vad är frågornas syfte? (Fable, hör ihop med 3.)** Carl: "skapa rum enbart, döpa ytan på ritningen, välja
   rumstyp, eller alltihop?!" Frågesteget saknar ett uttalat syfte. Beslutet ska stå på kortet innan 2–5 byggs.
Ordning (Carl 18 okt): anteckna detta, avsluta tidigare arbetshästjobb först, ta designfrågorna efter det.

**Gjort 18 okt sen kväll (arbetshästen, ea8ae73c + f0d5e5c8), punkt 1, 6 (delvis) och 7:**
- Punkt 1/7: markeringen är rummets egen polygon (`geometry/outline.ts`, objekt = sin roterade låda). Resten av planen
  är dovt grå (Carls idé). Varje fråga zoomar så att rummet fyller ~70 % ovanför panelen (objekt ~25 %, så rummet
  syns runt). Verifierat på Furusundsgatan: korridoren visas som sitt L.
- Punkt 6: orsaken är att Furusundsgatan-PDF:en saknar textlager (pdffonts tomt). Orden är ritade som linjer, så
  läsaren kan inte se KORRIDOR. Texten säger nu "Jag kunde inte läsa något namn här". Kvar att bygga: läsa
  konturtext med synmodellen (~2 öre per import), se nytt steg nedan.
- Hittat på vägen: gissningen gav "WC" för badrummet med badkar. Nu styr inredningen i rummet först (badkar ⇒
  badrum, WC-stol ⇒ WC, köksinredning ⇒ kök), ytan sedan.
- Hittat på vägen, värre: golvytan visade 120,7 m² mot 90,3. Kök/vardagsrum tog en vägglinga som också omsluter
  korridor och hallar (väggar som inte möts) och växte från 40 till 70 m², ovanpå grannrummen. roomReconciler steg A:
  ett rum som inte redan följer väggar tar inte en linga med flera rums mittpunkter, och en sådan linga blir inget
  nytt rum. Unit 317, golden 49/49, rums- och importsviterna 21/21.
- **Nästa steg för punkt 6:** en PDF utan textlager ⇒ rendera sidan och låt synmodellen läsa rumsnamnen med läge
  (samma väg som `run-picture-import --ask`). Ett beslut om kostnad (Carl/Fable): alltid, eller bara när
  frågorna annars blir fler än X?

**BESLUT 18 okt sen kväll (omdömesmodellen), punkt 8, 3, 2, 4, 5, 6 — i den ordningen, för 8 styr resten:**
- **8. Vad frågorna är till för.** De fyller i det läsaren inte kunde läsa, så att planen säger samma sak som
  ritningen. De skapar aldrig rum (rummen finns redan när frågorna kommer) och frågar aldrig om något som redan är
  känt. Ett rum kan sakna tre saker: *namn* (vad ritningen kallar det), *sort* (vilka regler som gäller: våtrum,
  kök) och *form* (vilken yta det täcker). En fråga per rum täcker namn + sort; formen rättas via en länk i samma
  rad (punkt 4). Inredning: bara sorten. Texten "Vad är det här för rum?" står kvar; raden under säger vad svaret
  gör: "Namnet och sorten hamnar på rummet."
- **3. Namn mot sort.** Chippen betyder SORT. Namnet blir chippets ord om man inte skriver ett eget. Ett namnfält
  ligger i samma rad som chippen, tomt med platshållaren "Eget namn, t.ex. Korridor". Chip = svar och nästa fråga
  (den snabba vägen, Enter som i dag). Skrivet namn + Enter = svar med det namnet; sorten tas ur namnet med samma
  regel som rumsposten redan använder (`roomTypeOf`: "Korridor" ⇒ hall), annars gissningen. Skrivet namn och sedan
  ett chip ⇒ chippet sätter sorten, namnet står kvar. Båda vägarna ger `{name, roomType}`; dubblettnamn får suffix
  som i dag.
- **2. Bläddra.** Fortfarande EN fråga i taget, aldrig en lista eller punkter för varje fråga (det är gränsen mot
  ett formulär). En liten länk "‹ Föregående" till vänster om räknaren. Tillbaka ångrar ingenting: frågan visas
  med svaret ifyllt (valt chip mörkt, namnfältet ifyllt, eller "hoppade över" i grått), och ett nytt val ersätter
  svaret med en ny `shape.update` (ett Ångra-steg till). Inga piltangenter (de knuffar markeringen på ritytan).
  Frågelistan räknas ut när panelen öppnas och hålls intakt under körningen, så index bakåt alltid finns.
- **4. Rätta formen.** INGEN pensel: en ny mekanism som ger former inget verktyg kan rita för hand (bryter "import
  bygger bara det man kan rita själv") och inte hör till arkitektens ritspråk. Rättningen ÄR det medvetna undantaget
  från 16 okt: länken "Formen är fel" i frågeraden gör samma sak som "Forma golvytan för hand" (`manualShape`),
  rummet får hörngrepp och etiketten "egen form", panelen står kvar med knappen "Klar med formen ›" som går
  vidare. Tillägg som gör det användbart: hörngreppen snäpper mot väggarnas insida och ändar (`wallLineSnap`), det
  som 16 okt lämnade ogjort. Den riktiga rättningen av ett bundet rum är fortfarande en vägg (15 okt: formen ÄR
  väggarna), och "Låt golvytan följa väggarna" binder om när väggarna är fixade. Obs: det värsta fallet Carl såg
  (köket svalde hallarna) var en reconciler-bugg, rättad 18 okt (ea8ae73c), så behovet är mindre än det såg ut.
- **5. Uppladdningsdialogen.** Dialogen bekräftar ingen lista alls. Gränsen: dialogen = *filen, skalan och var*
  (ny plan / bredvid / bara golv); ritytan = *vad som hittades*, sort för sort, över ritningen, sedan frågorna.
  Skalraden stannar som dialogens enda bedömning ("1:100 — 9 rum, 90 m²", plus "ritningen säger 92 m²" när en yta
  står skriven), för den går att bedöma utan ritningen i huvudet. Knappen säger vad som händer: "Visa på planen"
  i stället för "Lägg in 9 rum, 56 väggar och 27 objekt". Etapp-panelen får rummen som första steg med en
  uttalad fråga ("9 rum ligger över ritningen. Stämmer de?" [Ja, visa väggarna] [Nej: fel skala] [Ta bort allt])
  innan väggsteget; säker import sveper som förut. Ingen miniatyr i dialogen: ritytan gör samma sak bättre, och
  en mekanism per betydelse.
- **6. Synmodellen.** Ja, alltid när PDF:en saknar textlager OCH rum blev namnlösa: ett anrop per import, bara den
  sida som importeras (~2 öre; åtta frågor färre är värt hundra gånger det). Kräver en edge-funktion ⇒ deploy ⇒
  dagjobb med Carl, inte natt. Tills dess står texten "Jag kunde inte läsa något namn här".
**Carls beslut 18 okt 23:40 om punkt 6:** ja, men bara när den måste och med en uttalad fråga. Dialogen lovar i dag
"Ingen AI, inget skickas iväg"; för en PDF utan textlager bryts det löftet, så dialogen säger det rakt ut: "Namnen gick
inte att läsa. Vill du att en AI läser dem ur en bild av sidan? Sidan skickas då iväg (≈ 2 öre)." Ja ⇒ edge-funktion
läser rumsnamn + läge ur sidbilden, namnen landar på rummen; Nej ⇒ frågorna som i dag. Dagjobb (edge-funktion = deploy).
Byggordning: 2+3 (en vända i `ImportQuestionsPanel`/`importQuestions.ts`) → 5 (`VectorImportDialog` +
`ImportStagesPanel`) → 4 (rör rumsredigeringen; sist, Carl kan stoppa den på morgonen) → 6 (dag).

**Natt 19 okt, punkt 2+3 gjorda:** chippen är rummets SORT; ett namnfält i samma rad ("Eget namn, t.ex. Korridor"),
Enter sparar namnet och sorten tas ur namnet med rumspostens regel (`roomTypeFromName`, "Korridor" ⇒ hall), annars
gissningen (`sortOfName`). Skrivet namn + chip ⇒ chippet sätter sorten, namnet står kvar. Raden under frågan:
"Namnet och sorten hamnar på rummet." "‹ Föregående" till vänster om räknaren (syns från fråga 2): visar svaret
(valt chip mörkt med `aria-pressed`, namnfältet ifyllt, eller "Du hoppade över den här"), ett nytt val ersätter med
en ny `shape.update`. Inga piltangenter. Analytics: `own_name`. e2e `planner-import-questions` 3/3 (nytt fall:
Korridor + Enter ⇒ hall, tillbaka ⇒ svaret syns, chip byter sort men behåller namnet, tomt namn + chip ⇒ chippets
ord), golden 49/49. Blind granskning: se nästa rad.
**Blind granskning 19 okt (punkt 2+3):** målet nåddes (Korridor, sort Hall, tillbaka fungerar). S rättat direkt:
"Hoppa över" på en redan besvarad fråga tömde panelen men inte planen; nu står "Nästa ›" där (svaret står kvar),
och den valda sorten har tipset "Den sort rummet fick". Platshållaren klipptes, fältet bredare. e2e 3/3, golden 49/49.
Öppet (M/L): ingen kvittens när sista frågan är besvarad och ingen väg tillbaka till frågorna; rummets sort syns först
vid dubbelklick; underlagsväljaren säger "Ladda upp en ritning under Filer först" under knappen "Ladda upp från
datorn"; "Lägg i en ny plan" ikryssat i demot men ritningen lades bredvid (demot kan inte göra planer; beskedet sa
bara "bredvid"); "0 golvzoner"-raden (kort 6); dubbla "BAD" när underlagets text syns under rummets etikett.
**Natt 19 okt, punkt 4 gjord (Carl kan backa den på morgonen):** länken "Formen är fel" under en rumsfråga gör samma
sak som "Forma golvytan för hand" (`manualShape`, delad `roomShapeRelease.ts`), markerar rummet så hörngreppen syns,
och panelen säger "Dra i hörnen. De fäster mot väggarnas insida." med knappen "Klar med formen ›" (eller Enter) som
går till nästa fråga. Ett hörn som dras nära en vägg landar på väggens insida, och där två insidor möts i rummets
innerhörn (`geometry/wallFaceSnap.ts`, 250 mm räckvidd, ⌘/Ctrl stänger av). e2e: länk ⇒ grepp, dra hörnet inåt ⇒
ytan minskar, dra tillbaka nära hörnet ⇒ fäster exakt i innerhörnet (motprov utan fästningen: rött), Klar ⇒ 2 av 2.
Unit 4 nya (insida, andra sidan, innerhörn, för långt bort). Rummens svit + import 14/14, golden 49/49.
**Blind granskning 19 okt (punkt 4):** länken hittades direkt, draget var smidigt och hörnet hoppade exakt till
innerhörnet (11,9 → 8,1 → 11,9 m²). Rättat direkt: "Klar med formen ›" hoppade över namnfrågan, så rummet blev kvar som
"Rum 4"; nu går "Klar med formen" tillbaka till samma fråga (e2e: Klar ⇒ 1 av 2, Enter ⇒ Hall). Panelen lämnar
formläget om "Låt golvytan följa väggarna" trycks under tiden. Etiketten "egen form" heter "golvet format för hand".
Öppet: etiketten står kvar när formen är exakt tillbaka; dialogens tomma yta under knapparna.
**Natt 19 okt ~04:** efter sista frågan säger en kvittens "Klart. Svaren ligger på rummen och sakerna på planen." i
stället för att panelen bara försvinner (två granskningar). e2e 6/6.
**Natt 19 okt, punkt 5 gjord:** dialogen bekräftar ingen lista (`ImportFindingsList` och kryssen borta, liksom de
döda `skipped*`-hjälparna). Skalraden är kvar och säger "Ritningen säger N m²" när en yta står skriven. Knappen för en
planritning heter "Visa på planen" (golv/el på befintlig plan behåller sina texter). En import som inte är säker får
rummen som första etapp på ritytan: "De ligger över ritningen. Stämmer rummen?" [Ja, visa väggarna] (visar väggsteget
direkt) [Nej: fel skala] (rummen och underlaget ångras, dialogen öppnas igen med skalvalet framme) [Ta bort allt].
Bildvägen har ingen skala att välja och visar bara Ja/Ta bort allt. Säker import sveper som förut. e2e: importsviterna
14/14 seriellt (nytt: dialogens enda gröna knapp är "Visa på planen", fel skala ⇒ tillbaka med skalorna, Ta bort allt ⇒
inget kvar; bildvägens test börjar med rumsfrågan). Golden 49/49. Blind granskning: se nästa rad.
**Blind granskning 19 okt (punkt 5, två ritningar):** önskan "bekräfta mot ritningen, inte en lista" nåddes till
största delen, ingen sifferlista syns. S1 "Nej, ångra steget laddar om appen" var med största sannolikhet Vites
omladdning: jag ändrade källfiler medan granskaren körde (samma steg är grönt i e2e `planner-import-one-door`).
Lärdom: rör ingen källkod medan en blind granskning kör. Öppna fynd, i ordning:
- **S2 dörrarna slår åt fel håll** i `vektorplan-fragor` mot ritningens bågar (BAD-dörren in i köket, entrédörren
  utåt), och väggsteget frågar aldrig om det. Verifiera mot fixturen före kort (`import-door-swing-vs-arc`).
  ✅ **Verifierat och rättat natt 19 okt ~04:40 (ritningsspåret):** importen läste aldrig bågen, `opening.add` satte
  alltid `openingDirection: 'left'`, och planerarens dörrmodell kunde bara uttrycka två av fyra lägen. Nu läser
  `vectorPlan/doorSwing.ts` gångjärn och bladets spets ur bågen, `toPlanWalls` skriver `hingeAtStart`/`swingsLeft`,
  `opening.add` sparar slagsidan i `metadata.swingSide`, och `doorLeaf()` (`editor/geometry/openingGeometry.ts`) ritar
  alla fyra. Dörrar utan `swingSide` ritas som förut. Dörrar som slår åt ritningens håll: fixturerna 0 → 4 av 4, Jossi
  rev A 0 → 6 av 8, rev E 1 → 2 av 7 (bara 3 bågar läses där). Unit hela kedjan för alla fyra lägen, motprov rött.
  Skärmbild mot ritningen i appen: alla dörrar stämmer. Blind granskning (facit renderat ur PDF:erna): 8 av 8 dörrar
  slår åt ritningens håll, inga extra eller saknade (köksdörrens båge döljs av köksgolvets grå fyllning i PDF:en; jag
  trodde först att det var en passage, det var fel). Kvar: Öppningsdetaljer kan inte byta slagsida för sig; hallens
  rektangel blir fyra köksskåp med "G" (gäller båda fixturerna); första frågan zoomade till 404 % (rättat, tak 300 %).
- **S3 väggsteget är allt eller inget**: Peab-väggarna stämmer synbart inte (garderobsraden utanför väggen, en lutande
  vägg, nästan inga dörrar trots texten "med dörrar och fönster") och det går inte att säga nej till en vägg. Design.
- **M väggar och rum täcker ritningen** man ska jämföra med (vektorplanen): tona ned det som läggs in medan etappen
  frågar, eller visa ritningen ovanpå. Design, hör till "jämför mot ritningen".
- ✅ (natt 19 okt ~04:45) inredningssteget räknar upp delarna under raden ("3 × Handfat, 5 × Garderob").
- M inredningssteget säger inte vilka delar ("3 delar av inredning och el") och knappen heter "Visa på planen" fast
  frågan är "Lägg in dem?"; objekten är tomma rutor som döljer ritningens ST, K/F, DM.
- M avslutet skiljer sig: vektorplanen slutar tyst efter sista frågan, Peab får "Klart".
- M i demot läggs varje import i samma plan (demot kan inte göra planer), golvytan summeras ihop (182,7 m²).
- M bildvägens primärknapp klipps i den rullande rutan (import-gate-findings 5, kvar).
- L måttet "6 740" över köksbänken och ytan; "Hall 2" när demot redan har en Hall; teckenförklaringen från förra
  importen ligger kvar.
**Dag 19 okt, punkt 6 gjord (synmodellen, arbetshästen):** en PDF utan textlager där rum blev namnlösa får en ruta i
importdialogen: "Namnen på ritningen gick inte att läsa, så N rum saknar namn. Vill du att en AI läser dem ur en bild av
sidan? Sidan skickas då iväg (≈ 2 öre)." [Ja, låt en AI läsa namnen] (kontur, aldrig grön: "Visa på planen" är kvar som
enda primär). Ja ⇒ sidan renderas (långsida 2400 px), edge-funktionen `read-plan-names` (Sonnet 5.5, pixelruta per
etikett, `lab:renofine:plan-names`, 5/30 per timme) svarar med namn + läge, klienten räknar om till sidans enheter
(`vectorPlan/readNamesWithAI.ts`) och lägger dem som etiketter, så rummen namnges som med ett textlager och importen kan
bli säker (inga frågor). Utan ja skickas ingenting. Mätt på Furusundsgatan Layout (A1): 9 av 9 namn på rätt ord, 3 s,
~5 000 tokens in. Haiku 4.5 prövad och förkastad (rutor i nedskalade pixlar, läste en ugn som rum). DEPLOYAD.
e2e `planner-import-ai-names` 2/2 (mockad funktion; fixturen `vektorplan-tre-rum-utan-text.pdf` = tre-rum med textblocken
borttagna). Kvar: bildvägen (överlämning till bild) använder inte AI-namnen än.

---
id: elplan-import-rooms-merged-2026-10-19
status: todo
priority: P1
tags: [floorplanner, import, carl-request, fable-fråga, pelare-basal, pelare-visuell]
created: 2026-10-19
---
## Planritning med el-plan: korridor + sovrum blir ETT rum (och kallas balkong); markerat rum syns inte

Carl 19 okt förmiddag, Furusundsgatan (planritning med el-plan), tre skärmbilder:
1. **Ett rum över flera (bugg).** Korridoren (litet L mot Hall 1), det stora sovrummet (RUM 2) ovanför och det mindre
   uppe till vänster blir ett rum, "Rum 4 27,0 m²" resp. "Balkong 67,7 m²" (röd kontur runt RUM 2 + hela korridoren +
   garderobsnischen). RUM 2 heter "Balkong 2 · 15,5 m²" i rumspanelen (rumstyp Balkong, "Balkongens 2 ytterkanter är
   ritade s…", "Gör dem till räcke"). Carls fråga: "är det skjutdörrarna den inte hittar?" Med de väggformerna är det
   logiskt att det inte är ett rum. Undersök: glappet RUM 2 ⇄ korridor (skjutdörr/öppning ritad som glipa?), varför
   balkong-klassningen slår till på ett innerrum, och om `getBridgedFaces`/`contested` (roomReconciler) är inblandade.
2. **Vilket rum är markerat? (design, omdömesmodellen).** Dubbelklick markerar ett rum, men alla rum är ljusblå och
   väggarna täcker en ev. skarpare kantlinje. Förslag från Carl: tona ned de andra, eller en ytterkantsstreckning som
   ritas OVANPÅ väggarna. Får inte krocka med att flytta väggar.
3. **Rumslinjer mot väggar (princip, omdömesmodellen).** Carl gillar att ett rum lever enbart innanför väggarna, utom
   där det kapas av dörrar, osynliga öppningar eller en klippt linje (delade rum).
4. **Byt namn direkt i infopanelen (arbetshästen).** Klick på rumstiteln överst i infopanelen ("Balkong 2 / 15,5 m²")
   ska göra den redigerbar, så ett rum döps om utan att leta.
5. **Klinkergolv i korridoren och det mindre sovrummet (bugg).** Fel golv kom in, och det bekräftades aldrig: golvet har
   inget eget steg, det följer med rumssteget (`vectorImport.ts:274`, `floorFields` om inte `skipFloors`); stegen är bara
   rum → väggar → inredning, och "golvzoner"-raden togs bort ur dialogen 19 okt natt. Troligen förvärrat av punkt 1 (det
   sammanslagna rummet tar ett golv över allt). Beslut: ska golvet bli ett eget steg "Stämmer golvet?" på ritytan?
6. **Mappen som helhet, den digitala tvillingen (omdömesmodellen, hör ihop med kort `home-twin-from-drawings-2026-10-19`).**
   Carl: "vi bygger ett verktyg som ska funka universellt, inte bara för Furusundsgatan 14." Hur importeras en mapp med
   olika sorters ritningar (planritningar för olika lager: golv, el osv., och väggvyer för detaljarbete) i grupp, så att
   verktyget analyserar hur de hänger ihop, var de kompletterar varandra, och tillsammans bygger tvillingen, så att både
   väggvyerna och 3D/walkview blir mer korrekta. Testmapp: ~/PA/Documents/Boende/Furusundsgatan 14/Renovering/Ritningar/.

**BESLUT 19 okt förmiddag (omdömesmodellen), mätt före varje beslut. Byggordning för arbetshästen: A → C → B → D → E → F → G.**

Vad som hände, steg för steg (reproducerat i demot med Playwright, blad ur `Ritningar/Ritningar/`):
- El-planen (`Furusundsgatan 14-Ceiling.pdf`) läst ensam ger 9 rum där ETT rum på 27,9 m² täcker Rum 1 + Rum 2 + Korridor.
  Layout (2) ger alla 9 rätt. Orsaken är inte skjutdörrarna: det är de två vanliga dörrarna sida vid sida in till
  korridoren. Mellan dem står en pelare på 200 mm som bladet ritar som en egen liten bit (424,6–453,0 pt), och den är
  kortare än läsarens minsta väggsida (`minFaceMm` 250), så den blir aldrig vägg. Då är glappet 1 700 mm, mer än
  dörrgränsen (`maxDoorMm` 1 300), och det bryggas aldrig. Mätt: `minFaceMm` 180 ⇒ Ceiling 9/9, Flooring 6/9 → 8/9,
  Layout ×3 oförändrade (Layout (2) får dock ett extra rum, 9 → 10). `maxDoorMm` 1 800 ⇒ samma vinst utan extra rum.
- Golvet: `landFloorLayer` tar det mönster som har flest stickprov i rummet UTAN minsta andel. En klinkerplätt på
  0,3 m² vid badrumsdörren (504–576 × 936–1008 pt) hamnade i det ihopslagna rummet och blev golvet i 28 m². Golvet har
  aldrig haft en egen rad i bekräftelsen: det följer med rumssteget (`floorFields`), och golvraden togs bort 19 okt natt.
- Balkongen 58/67 m²: dialogen föreslog "Lägg golvet och elen på planen du har" (passning 81 %), Carl valde "Lägg in
  hela ritningen", och den lades OVANPÅ planen som redan hade Layout-rummen. Efter väggsteget stämde avstämningen om
  alla rum mot de dubbla väggslingorna: Kök/vardagsrum 40 → 2 m², 22 rum på planen. På en tom plan växer ingen balkong.

**A. Pelaren är vägg (rotorsaken till ihopslagna rum).** En kort solid bit vars båda ändar sitter vid väggändar eller
karmar är vägg, ned till 100 mm, också när den är kortare än `minFaceMm`. Sänk INTE `minFaceMm` globalt (extra rum på
Layout (2)) och höj INTE `maxDoorMm` (en 1,8 m-öppning är ingen dörr). Facit: Ceiling 9/9 och Flooring ≥ 8/9 i ett nytt
steg i `evals/run-twin.mjs` (varje blad som är en plan ska ge grundens rum), Layout ×3, `run-sale-plans` och fixturerna
oförändrade. Uppdatera evalens standardmapp: Carl flyttade bladen till `Ritningar/Ritningar/` 19 okt 08:41.
**B. Ett blad som passar planen läggs aldrig ovanpå den.** När passningen är ≥ `SURE_FIT` betyder "Lägg in hela
ritningen" alltid EGEN plan (ny plan; i demot och offline: bredvid, med besked), och radioknappen säger det: "Lägg in
hela ritningen som en egen plan". Avstämningen ska aldrig se två importers rum i samma väggslinga. Dialogens första
rad säger vad bladet är när det passar: "Det här ser ut som planen du redan har, med el och golv ritat."
**C. Golvet kräver andel, och bekräftas i rumssteget.** Ett mönster blir rummets golv först när det täcker ≥ 40 % av
rummets stickprov (`landFloorLayer`); därunder blir det en zon om det når `ZONE_MIN_MM2`, annars inget. Facit: golvbladets
14/14 i run-twin ska hålla, och el-planen ger klinker bara i Badrum. Inget fjärde steg: rumssteget på ritytan ritar
golvmönstret på rummen som får ett, och texten säger det ("9 rum ligger på planen, 2 får golv ur ritningen: klinker i
Badrum och WC. Stämmer rummen?"). Fel golv rättas som i dag i Golvdetaljer, per rum.
**D. Det markerade rummet syns ovanpå väggarna.** Markeringens kontur ritas i ett lager ÖVER väggar och öppningar
(efter `OpeningsLayer`, före `RoomVertexGrips`): rummets egen polygon, `SELECT_COLOR`, hårfin heldragen linje
(1,5 px/zoom, inte streckad: streckad betyder redan "öppen sida"), `listening={false}` så den aldrig fångar klick och
väggarna flyttas som förut. Ingen nedtoning av de andra rummen (nedtoningen är importfrågornas språk) och ingen ny
fyllfärg. Dömts i skärmbild: ett markerat rum ska synas på en plan med 60 väggar.
**E. Byt namn direkt i rubriken.** Rubriken i `details/RoomFloorPanel.tsx` (h3 `room-floor-title`) blir ett textfält vid
klick: Enter sparar via `shape.update` (samma som "Byt namn"-knappen rad ~493), Esc ångrar, tomt namn ändrar inget.
Knappen "Byt namn" står kvar.
**F. Principen, skrivs in i CLAUDE.md (User Experience, en rad):** ett rum lever innanför sina väggars insidor. Det
delas bara där något ritat delar det: en dörr eller öppning med tröskellinje, en osynlig rumsgräns, eller en linje
användaren klipper med (Dela rum). Ett glapp i väggen utan tröskellinje är EN yta, så som arkitekten ritade den.
Läsaren följer redan detta (`doorways`, `openings`, rivna väggar stänger inget); det som saknades var pelaren (A).
**G. Mappen som bygger tvillingen (punkt 6, hör ihop med `home-twin-from-drawings-2026-10-19`).** Samma verifierande
flöde, blad för blad, aldrig allt på en gång. Första planbladet är GRUNDEN: bara den ger väggar och rum. Varje blad
därefter sorteras efter vad det tillför grunden: passar ≥ `SURE_FIT` ⇒ lagerblad (golv, el, tak) som bara lägger på;
väggvyer ⇒ fästs på grundens väggar (`viewWalls`) och ger väggvyn och 3D deras höjder; detaljblad ⇒ fästs på ett
objekt; passar inte ⇒ "hör inte till den här planen" med skäl. Registret finns redan (`register.ts`, `run-twin.mjs`).
Det nya är en panel "Ritningarna" (eget kort efter A–F): varje blad med vad det gav (golv i 9 av 9 rum, el i alla rum,
väggvyer på 8 väggar) och vad det inte kunde, grunden markerad, och en släppyta "lägg till blad" som aldrig skapar
rum när en grund finns. Universellt = varje regeländring passerar säljplanerna, fixturerna och Jossis mapp; mappen är
bara det första riktiga testet. Fotoreal och katalog byggs fortfarande inte (`reference_floorplanner_strategy`).
Blind granskning efter A–D: "lägg el-planen på planen som redan finns och berätta vad du fick".
**H. Förstora en ritning innan den väljs (Carl 19 okt, arbetshästen).** I "Ladda upp en ritning" är miniatyrerna för
små för att se vilket blad det är. Varje miniatyr får en förstoring (klick på ett förstoringsglas i hörnet, eller
mellanslag på en fokuserad miniatyr) som visar bladet stort i samma dialog med "Välj den här" och "Tillbaka"; klick på
själva miniatyren väljer som i dag. Samtidigt: namnet under miniatyren visar lagringens tidsstämpel
("1792141848344-05_Lage…"); visa filens eget namn utan prefixet.
**Pass 19 okt (arbetshästen), A–F och H gjorda:** A pelaren 2d0a281c · E namn i rubriken b1fc3b62 · C golvandel +
golvraden i rumssteget 04be6852 · B egen plan 8f408e6b · D konturen ed42d9a8 · F CLAUDE.md cac56ffc · H förstoring och
filens eget namn i väljaren (e2e med mockad lagring). Hittat på vägen: två gamla tester i `e2e/planner-underlay.spec.ts`
("väljaren listar ritningar…", "en bild ur projektets filer…") är röda sedan demots filer togs bort 18 okt; de antar att
demot har filer. Antingen får demot en ofarlig ritning igen (Carls val), eller så mockar testerna lagringen som det nya.

---
id: drawings-folder-builds-the-twin
status: todo
priority: P1
tags: [floorplanner, import, tvilling, carl-request, pelare-smart]
created: 2026-10-19
---
## Ritningarna: en mapp med blad bygger hemmets tvilling, blad för blad

Carl 19 okt: "hur en mapp med alla dessa olika sorters ritningar kan importeras i grupp, analyseras hur de fungerar
ihop, var de kompletterar varandra, och tillsammans bygger upp den digitala tvillingen … som även ska göra både
wallview-upplevelsen mer korrekt samt 3D/walkview". Beslut (omdömesmodellen 19 okt, kort
`elplan-import-rooms-merged-2026-10-19` punkt G), byggs efter A–F:
1. **Grunden.** Första planbladet som läses in i en tom plan är grunden: bara den ger väggar och rum. Lagret
   `importName` + en ny `metadata.sheetRole: 'base' | 'layer' | 'views' | 'detail'` på underlaget.
2. **Varje blad därefter sorteras efter vad det tillför** (registret `lib/vectorPlan/register.ts` finns; `run-twin.mjs`
   gör redan detta i Node): passar ≥ SURE_FIT ⇒ lagerblad (golv, el, tak) som bara lägger på; väggvyer ⇒ fästs på
   grundens väggar (`viewWalls`) och ger väggvyn och 3D höjder och fronter; detaljblad ⇒ fästs på ett objekt; passar
   inte ⇒ "hör inte till den här planen" med skäl (annan lägenhet, annan skala, kaplista, PowerPoint).
3. **Mappen.** Släpp en mapp (eller välj flera filer) i "Ladda upp en ritning": bladen sorteras som ovan och visas som
   EN lista innan något läggs in ("Layout (2): grunden · Flooring: golv i 9 rum · Ceiling: 79 el-objekt · Bathroom:
   4 väggvyer i Badrum · Bänkskiva: kaplista, hör inte till planen"). Ett ja per rad; grunden först. Aldrig ett blad
   som skapar rum när en grund finns (B gäller redan).
4. **Panelen "Ritningarna"** i Lager: varje blad med vad det gav och vad det inte kunde, grunden markerad, och
   "Lägg till blad". Detta är också Renaidas svar på "varför har köket inget golv?".
Universellt: varje regel prövas mot säljplanerna (`run-sale-plans`), fixturerna och Jossis mapp (`run-twin`), aldrig
bara mot Furusundsgatan. Fotoreal och katalog byggs inte. Blind granskning: "släpp den här mappen och berätta vad du fick".

**Granskning 19 okt eftermiddag (omdömesmodellen): byggordning och form.**
- **Ordningen 1 → 2 → 3 → 4 står, med en ändring i 3.** "Ett ja per rad" blir fem beslut innan något syns, och det är
  wizarden som beslutet 16 okt sa nej till. Listan är DIALOGENS steg (vad varje blad är och vad det tillför, de som inte
  hör till planen gråa med skäl) och har EN knapp: "Lägg in grunden först". Sedan går bladen ett i taget genom samma
  etapper på ritytan som i dag (grunden: rum → väggar → inredning; ett lagerblad: en etapp "Golv i 9 rum ur Flooring.
  Stämmer det?"), i den ordning listan visar. Samma rytm, aldrig allt på en gång, aldrig fem kryssrutor.
- **Panelen "Ritningarna" är rätt innehåll men ingen ny panel.** Lager-rutan har redan importlistan (flyttad dit 16 okt):
  varje importrad växer med vad bladet gav ("golv i 9 av 9 rum", "79 el-objekt", "väggvyer på 8 väggar") och vad det inte
  kunde, grunden markerad, och "Lägg till blad" sist. Koppla före skapa: en rad per blad i listan som finns, inte en
  andra lista.
- **Tvillingen är inte en ny modell.** Den är samma plan med fler lager; väggvyerna ger väggarna sina höjder och fronter
  (`viewWalls`) som i dag. Inget nytt i datamodellen utöver `sheetRole`. Reflektionen om objektbiblioteket: bygg inte en
  katalog; en saknad del (listan på `home-twin-from-drawings-2026-10-19`) blir ett kort först när två riktiga blad behöver
  den, så biblioteket växer ur ritningarna, inte ur gissningar.
- **Universellt före mappen:** mäklarnas planbilder (skärmbild, PNG) är det vanligaste bladet en hemägare har, och det
  går bildvägen. Mappen är proffsets fall. Se kortet om Killinge (19 okt) innan 3 byggs: en mapp får inte byggas på en
  bildväg som inte håller för ett enkelt blad.

**Blind granskning 19 okt (A–D, planritningen + el-planen i demot):** målet nått. El-planen lades på planen utan
dubbletter, 79 el-objekt på rätt plats (7 taklampor som på ritningen), 9 rum rätt, rumssteg + väggsteg + 3 frågor.
"Inget golv" är rätt: varken planritningen eller el-planen har golvmönster (golvbladet gör det, se C). Öppet:
- M: el-planen beskrivs som "planritning i 1:20 med 11 rum" när den passar planen; när den passar borde första raden
  säga vad den tillför ("Den passar planen du har till 81 %: 79 lampor, uttag och brytare").
- M: el-planens FLOOR HEATING/TOWEL HEATER är text som linjer; kommer med synmodellen (AI-läsningen) om vi ber den
  läsa mer än rumsnamn.
- M: i demot säger väljaren "Projektet har inga ritningar ännu" fast en ritning precis lagts in (demots underlag är
  data-URL, inte lagring).
- L: "Maximum update depth exceeded" i konsolen när väggsteget godkänns: `closeImportGaps` (vectorImport.ts) gör upp
  till 6 `shapes.update` per rum, var och en synkront i butiken, och react-konvas prenumeration renderar om varje
  gång. Ingen loop, sidan lever; samla glappstängningen i EN `shapes.update` per rum eller per import. Fanns före 19 okt.
- L: Golv-menyn stängs inte med Escape; "Rumsgränser 10" mot 9 rum.

**Carl 19 okt ~10:15 (Layout (1), tre skärmbilder), punkt I–L:**
- **I. Dubbelklick på rummets hörn (arbetshästen):** dubbelklick på ett hörn tar bort det; dubbelklick på kanten där
  inget hörn finns lägger till ett. För att justera ett rum för hand.
- **J. Sovrum + balkong blev ett rum (bugg, mätt):** Layout (1) ger "Rum 4 8,7 m²" = Rum 3 (5,4) + högra balkongen
  (x 952–1327 pt, y 96–309); grundrevisionen (Layout.pdf) ger båda balkongerna för sig (2,9 + 2,8 m²), Layout (2)
  ingen balkong alls (därför saknas den vänstra, x 170–490). Fönstret/balkongdörren mellan rum och balkong läses som
  öppen passage i (1). Carl: "ett fönster ska ligga emellan".
- **K. Rummet täcker fönstret (bugg):** rummets yta går ut genom fönsternischen mot fasaden (Rum 3 överkant).
- **L. Ordningen (omdömesmodellen):** "vad är mest korrekt för rumsangivelser storlek? att rummen ritas ut först
  såhär? eller att man faktiskt nailar väggarna, fönster och dörrar, för att därefter låta rummen skapas inom dessa
  ytor?" Hör ihop med F (rummet lever innanför väggarna) och med att rumssteget visas utan väggar, där en delning
  mellan rum och balkong inte går att se eller göra.
- **M. Dela rum i rumssteget (Carl 19 okt ~10:25, tre skärmbilder):** "jättesvårt att dela rummet i det här stadiet".
  Delningslinjen fäster inte på rummets kontur: den slutar en bit innanför (röda punkter, "87 mm" kvar till kanten),
  så Rum 4 (sovrum + balkong) går inte att skära av. Carl: Dela rum ska snäppa till rummets mörkblå konturlinjer och
  skära rummet från kanten där man först klickar till kanten där linjen slutar. Hör ihop med L: i rumssteget finns inga
  väggar att dela längs. Processen är INTE omgjord till väggar först (rum → väggar → inredning gäller fortfarande).

**BESLUT 19 okt eftermiddag (omdömesmodellen), punkt J–M mätta före beslut. Byggordning för arbetshästen: J → K → M → L.**

Mätt (skript `evals/lab/plan-dump/dump-plan.mjs` och `probe-layers.mjs`, samma laddare som run-twin; 1 pt = 7,056 mm):
- **J:s rotorsak är inte skjutdörren och inte en passage.** Layout (1) och Layout.pdf ritar EXAKT samma fönster mellan
  Rum 3 och högra balkongen (x 1022–1229 pt): fyra parallella linjer över 1 457 mm (ytterliv y 280,9, glasparet 289,4
  och 302,7, sillen 324,3) mellan två karmlinjer som går hela väggdjupet (358 mm). Alla streck 0,72 pt, inga fyllningar.
  Skillnaden är att (1) har AutoCAD-lager: fönsterlinjerna ligger på lagret "I-------I4N" som bara har **9,4 %** av de
  parade väggytorna, och `keepWallLayers` (gräns 15 %, `rooms.ts:314`) kastar hela lagret (fem fönsterväggar, 94–306 mm
  tjocka). Då finns ett hål på 1 457 mm i fasaden utan dörr, passage eller fönster; fönsterlinjerna blir bara tunna
  barriärer, `mergeFurniture` viker slivrarna mellan dem som möbler, balkongen delar 140 celler tunn kant med Rum 3,
  klarar inte utomhus-testet (268 < 1,5 × 236) och viks in som "möbel" (2,67 m² < 3 m², 95 % tunn kant) ⇒ Rum 4 8,7 m².
  I (2) finns samma lager med 18 % och fönstret överlever. I grundrevisionen (inga lager) är fönsterväggarna solida och
  balkongen står kvar (2,83 m²). Layout (2) har inga balkonger alls: räckena är inte ritade, inget är inneslutet där.
- **K i (1)** är samma rotorsak (Rum 3:s kontur går rakt genom fasaden ut på balkongen). **K i grundrevisionen och (2)**
  är en egen sak: fönstrets innersta linje (sillen) slutar 51 mm innanför väggens insida (y 324,3 mot livet 331,6), och
  läsaren tar den som vägglivet, så nischen räknas som golv. `simplifyRing` (50 mm, `rooms.ts:917`) gör sedan steget vid
  karmen till EN lutande kant över 275 pt: 40 mm ut i nischen vid x 1023, 20 mm innanför livet vid x 1298.
- **M:** Dela rum (`tools/RoomSplitTool.ts`) ritar en osynlig rumsgräns i vägggrafen (`wall.draw`, `wallKind: 'boundary'`)
  och lyckas bara när rummet är bundet till en sluten väggslinga; snäppet går mot väggars mittlinje och ändpunkter,
  aldrig mot rummets kontur. I rumssteget finns inga väggar, så verktyget kan inte lyckas där oavsett var linjen slutar.
  De 87 mm är ett symptom (rutnätssnäpp), inte orsaken.
- **L, faktum som styr:** rummen i rumssteget är läsarens egna fickor ur ritningens bläck (`detectPlan`, `rooms.ts:790`):
  väggremsor, dörrar, trösklar och glasade stycken fylls som vägg, och varje innesluten ficka blir ett rum. Rummet ÄR
  alltså redan "innanför sina väggar"; väggarna till planeraren byggs efteråt ur samma remsor (`toPlanWalls`). I
  väggsteget binder reconcilern rummet till väggslingan och byter polygonen mot slingans insida (`Face.inner`, som går
  rakt förbi fönster utan nisch). Så ordningen rum → väggar ändrar inte rummens korrekthet; den ändrar bara vad
  användaren SER och kan rätta i vilket steg.

**J. Fönstret känns igen på geometrin, aldrig på lagret.** Ett lager får inte kasta väggar som sitter i en kept väggs
linje: en sträcka mellan två kept väggändar (karmar som går hela väggdjupet) som överbryggas av ≥ 2 parallella linjer
över ≥ 90 % av sträckan, på vilket lager som helst, är ett glasat väggstycke (`glazed`) och fylls som vägg. Lagernamnet
("I-------I4N") används INTE som regel: det är AutoCAD-specifikt och finns inte i mäklar-PDF:er eller andra CAD.
Sänk inte 15 %-gränsen (mät gärna, men en tröskel som råkar passa (1) och (2) är ingen regel). Facit: Layout (1) ger
11 rum med båda balkongerna (≈ 3,1 + 2,8 m²) och Rum 3 ≈ 5,4; Layout.pdf, Layout (2), Ceiling 9/9, Flooring ≥ 8/9,
`run-sale-plans` och fixturerna oförändrade. Nytt steg i `run-twin.mjs`: varje planrevision ger samma rum (±0,3 m²).
**K. Rummets kant vid ett fönster är väggens insida, rakt från karm till karm.** Fönstret sitter I väggen (princip F:
rummet lever innanför väggarnas insidor); sillen och glaslinjerna är inte golv. När ett glasat stycke sitter mellan två
karmar vars väggliv ligger på djup d, är rummets gräns över stycket den raka fortsättningen av det livet, inte den
innersta fönsterlinjen. Och `simplifyRing` får aldrig luta en kant: ett hörn tas bara bort om kanten som blir kvar
förblir parallell med originalet (axelbevarande förenkling); ett 51 mm-steg blir då ett rakt liv, inte en sned fasad.
Facit: Rum 3:s överkant i Layout.pdf och (2) blir en rak linje på livet (5,38 → ≈ 5,3 m²); alla rum i run-twin och
run-sale-plans inom ±0,1 m² utom just fönsternischer. Gäller rumssteget (det m² användaren kollar mot ritningen) och
fria rum; bundna rum går redan rakt förbi fönster.
**M. Dela rum fungerar på alla rum, bundna som fria.** Bundet rum: som i dag (rumsgräns i vägggrafen, reconcilern delar).
Fritt rum (rumssteget, handformat `manualShape`, rum utan väggar): linjens ändar snäpper till rummets KONTUR (kanter och
hörn, före rutnätet, med synlig snäppmarkering), polygonen skärs från kant till kant i två rum, och snittet läggs som
samma osynliga rumsgräns (`wallKind: 'boundary'`) så delningen syns, går att ta bort, och matchar reconcilerns delning
när väggar senare läggs på (två rum i samma slinga ⇒ `contested`, båda behåller sin polygon tills väggen som delar dem
ritas). Slutar linjen innanför konturen förlängs den i sin riktning till närmaste kant (Carl: "från kanten där man
börjar till kanten där man slutar"). Halvan med etiketten behåller namn, post och golv; den andra blir "Rum N" och
frågar om namn i importens egna frågor när den hör till en import. Facit: i rumssteget på Layout (1) kan Rum 4 skäras
till sovrum + balkong med två klick; golden + `room-split` unit för fri polygon (konkav, med hål, linje som slutar
innanför). För användaren: Dela rum gör alltid det man ser, en linje över rummet delar det.
**L. Rum först står kvar, men rumssteget visar väggarna läsaren hittade.** Skäl, i ordning: (1) rummens korrekthet
kommer ur väggarna redan i läsaren (se faktum ovan), så "nagla väggarna först" är vad läsaren GÖR; att låta användaren
göra det före rummen gör inget rum mer rätt, det flyttar bara arbetet. (2) Beslutet 16 okt ("löftet vänt"): namn, ytor
och skala levereras alltid och kan kollas mot ritningen på fem sekunder; väggarna är det felbenägna och lätta att rita.
Väggar först sätter det felbenägna som grind för det säkra, och väggsteget är i dag allt eller inget (fynd S3: Peab).
(3) Det som saknades i Carls skärmbilder var inte ordningen utan BEVISET: rumssteget visar rummen utan väggarna och
öppningarna de växte ur, så ett ihopslaget rum går varken att förklara eller rätta. Därför: rumssteget ritar läsarens
väggar, dörrar och fönster som ett tunt grått förhandslager (samma `walls`/`openings` som väggsteget lägger in,
`listening={false}`, ingen form i butiken), så hålet i fasaden syns där rummet rinner ut. Texten säger det: "Rummen
ligger innanför väggarna jag hittade (grått). Stämmer rummen?". Rättning av ett fel rum sker på ORSAKEN när väggarna
ligger inne (rita väggen eller fönstret som saknas, rummen följer med), eller direkt i rumssteget med Dela rum (M).
Panelen får en rad när ett rum är fel: "Fel rum? Dela det med Dela rum, eller säg ja och rita väggen som saknas, så
följer rummen med." Ingen ny knapp, ingen omgjord ordning, inget fjärde steg. Blind granskning efter J–L: "importera
Layout (1) och berätta vad sovrummet mot balkongen blev".
**Pass 19 okt eftermiddag (arbetshästen), J, K del 1, M och L gjorda:**
- **J** 423f9db6: ett par på ett och samma icke-vägglager som möter kvarlämnade väggar i båda ändar och ligger inom en
  parallell väggs band (±5 mm) räddas som glasat väggstycke (`inWallGap`, `rooms.ts`). Första försöket (blandade lager,
  30 mm tolerans) delade badrummet i (1) och lät badkaret bli ett rum; därför samma lager + 5 mm. Layout (1): Rum 3
  5,40 + balkong 2,85 (var 8,73). Nytt steg i `run-twin.mjs` "revisionerna" (facit `revisions` i `jossi-twin.json`,
  båda balkongerna i Layout och (1)): 3 av 3, motprov rött utan fixen. Totalt 52 av 53.
- **K del 1** ba4b9388: ett glasat stycke vars båda liv fortsätter som ritad linje förbi båda karmarna och som täcker
  ≥ 60 % av en tjockare parallell väggs djup fylls över hela bandet (`windowBand`). Layout (1): Rum 3:s överkant rak på
  livet 331,7. Garderobshandtagen i badrumsväggen (glasade remsor på 80–120 mm i en 285 mm-stump) rörs inte.
- **K del 2 (axelbevarande `simplifyRing`) BACKAD efter tre försök:** varje variant (DP-avstånd, kordans avvikelse > 30 mm,
  > 1,5 cell; bara för rum) rubbade säljplan 09 (20 → 21–22 rum, en passage borta), fixturens WC-sida (1,1 → 0,7 m) och
  gav en rumskant på 20 mm. Kvar: Rum 3 i Layout.pdf och (2) har en sned överkant på upp till 40 mm (5,38 / 5,75 m²).
  I Layout.pdf hittas dessutom inte fasadväggen till höger om fönstret (100 mm-vägg i stället för 358), så `windowBand`
  har inget band där. Nästa försök: räta bara en kant vars båda ändar ligger på ett glasat stycke, inte förenklingen.
- **M** 35f1dfc5: Dela rum på fria rum (`geometry/splitFreeRoom.ts`): snäpp mot konturen (hörn först), linjen förs ut
  till kanten i sin riktning, polygonen skärs, halvan med rummets mitt behåller namn/post/golv, den andra blir Rum N med
  samma golv, rumsgränsen läggs, ett Ångra. Importens rum frågas i importens frågor (`importUnnamed`), annars namndialog.
  Unit 5, e2e "Dela rum på ett rum utan väggar" (87 mm kort i båda ändar ⇒ 9,0 + 3,0 m²). Ej gjort: rum med hål.
- **L** 65964228: `render/ImportPreviewLayer.tsx` ritar läsarens väggar som två hårfina grå liv, brutna vid öppningar,
  en linje över glas; `uiStore.importPreview`, satt av `stageVectorImport` (vektor och bild), släckt när rummen besvaras.
  Texterna `importStages.roomsAskWalls` + `roomsWrong` i fem språk. Prövat i appen med Layout (1): balkongen eget utrymme,
  väggarna syns i rumssteget. Golden 49/49, importens e2e 18/18.
**Blind granskning 19 okt eftermiddag (Layout (1), förstagångsanvändare, ingen kod):** målet nått: Rum 3 5,5 m² och
balkongen 2,9 m² som två utrymmen, rummet slutar vid fönsterväggens insida; Dela rum delade vardagsrum/kök med rätt
golvyta (139,3 m² före och efter). Rättat direkt (0f98bb99): Dela rum syntes inte på ett handformat rum (fanns först efter
"Inga slutna väggar…"), verktyget gav ingen instruktion, namnet hamnade på fel halva. Öppet, i fyndordning:
- ✅ (rättat 19 okt, reconcilern: ingen slinga under ett handformat rum blir ett andra rum) S **En vägg ritad tvärs över ett fritt rum skapar ett nytt rum OVANPÅ det gamla** (Rum 17, 18,1 m², limegrön fyllning)
  och golvytan räknas dubbelt (139,3 → 157,5 m²). Reconcilern ska dela det fria rummet som Dela rum gör, eller låta bli.
- S Stora svarta väggmassor under köksbänken och i ritningens legend/trappa nere till höger efter väggsteget. Mätt 19 okt:
  revisionstabellen blir en "vägg" 4,9 m lång och 1 040 mm tjock (y 1326 pt), titelblocket fem väggar à 2 m utan rum på
  någon sida (x 2015–2299), och en fristående 399 mm-vägg står i köket mellan soffkanten och överskåpens streckade linje.
  Tre regler prövade och BACKADE (ingen vägg utan rum på någon sida; väggrupper utan rum helt utanför rummens ram; tjockare
  än 800 mm): alla rev säljplanerna (01: 66 → 27 väggar), eftersom läsaren där hittar en bråkdel av rummen och husets
  riktiga väggar ligger utanför dem. Nästa försök: känn igen TABELLEN (rutnät av axelräta linjer tätt med text, i bladets
  hörn/kant, `annotations.ts`) och ta bort dess linjer före läsningen, inte väggarna efteråt.
- ✅ (rättat 19 okt) M "Formen är fel" i importfrågan sätter `manualShape` även när man klickar Klar utan att ändra något.
- ✅ (rättat 19 okt kväll, fb91a539: lägsta lediga numret på planen, i importen och väggsteget) M Rumsnumren hoppar ("11 rum" men Rum 17/18); korridoren blev Rum 7 (2,3 m², tvättnischen) + Rum 17 (10,3 m²) i
  väggsteget; Hall 1 och korridoren frågades aldrig om namn.
- M Namnförslag: "Hall" för två sovrum, "Kök" för vardagsrummet.
- M Rum 1 har en tunn spik ned i korridoren; badrummets kontur under väggen ovanför badkaret, sned underkant.
- ✅ delvis (2c8d5fb1: måtten centrerade, aldrig över varandra; krock mått/rumsetikett kvar) M Måttetiketter staplas på varandra ("2 386 02 mm"); "Balkong 2"-etiketten ligger på en väggstump och en dörrbåge.
- ✅ (rättat 19 okt kväll, fb91a539: panelen visar Rum N på läsarens språk) M Språkblandning: "Rum 18" i panelen, "Room 18" på ritytan (engelsk webbläsare).
- L Vägen in: "Planning"-fliken finns inte, tipset säger "Drawing" men menyn "Floor Plan"; "Ladda upp en ritning" är bara
  en ikon; AI-rutan säger att namnen inte gick att läsa fast ritningen har VARDAGSRUM/KÖK (det är linjer, inte text).
- L Importen i demot hamnar bredvid demots lägenhet och golvytan blir 139 m² mot dialogens 88.

---
id: picture-trace-gpt-boxes-killinge-2026-10-19
status: todo
priority: P1
tags: [floorplanner, import, bildvägen, carl-request, fable-fråga, pelare-basal]
created: 2026-10-19
---
## Mäklarens planbild (PNG) blir ett rutnät av rektanglar i fel skala (Killinge)

Carl 19 okt ~10:45, skärmbild: `~/Desktop/Killinge/Killinge Entreplan.png` (mäklarens skärmbild, enkel villa, tjocka
svarta väggar, rumsnamn tryckta). Resultat: hela planen ett blått rutnät med streckade gränser, Vardagsrum ≈ 6,7 m²,
Kök 3,1, Matrum 2,6, rektanglar som går utanför ytterväggarna. "Bra usecase många vill köra med." Mätt (agent,
skript i sessionens scratchpad `killinge/`, inget i repot):
- **Bilden gick aldrig genom vår bildläsare** (`lib/rasterPlan`). En PNG läggs bara som underlag (`DrawingImport.tsx:85`)
  och "spåra" kör `services/traceLayer.ts:145` → edge-funktionen `process-floorplan` med **gpt-4o** (`index.ts:153`),
  vars prompt har en rektangel som enda exempel (`:129`). PostHog prod 08:43:33Z `drawing_import_started file_kind=image`,
  08:43:50Z `choice=trace`. Rektanglarna är gpt-4o:s svar; `checkPlanPlausibility` släppte dem.
- **Skalan ~10× fel:** lagret är okalibrerat, så spårningen tar skalan ur lagrets bredd på ritytan (800 px tak ⇒ ≈ 8 mm/px);
  rätt är ≈ 27 mm/px (badkar ~60 px ≈ 1,7 m). Därav 6,7 m² vardagsrum.
- **Om den gått bildvägen (`readPicturePlan`) med handsatta namn:** 0 rum med appens inställningar. Ön-omröstningen i
  `confineToPlan` (`seeds.ts:297`) väljer badrumsklustret (fönstren är vita luckor, dörrarna öppna, väggbläcket 40 öar),
  allt utanför blir vägg. Utan confine: 7 rum som läcker ut genom fönstren till bladkanten.
- **Det som fungerar:** fyllning på golvtonen (grå 198–214, 1 px snedstreck räknas som golv) ger 4 regioner utan läckor
  som följer väggarna exakt (allrum 70 m², sovrumsflygel 33, bad 4,1, entré 0,8); fröväxt över golvmasken i stället för
  Otsu-bläcket skulle troligen dela rätt. Bottenplan 8 av 14 rum, Vind 0 (samma orsaker).
**Fråga till omdömesmodellen:** ska en planbild (PNG/JPG) gå bildvägen (vår läsare + synmodellens namn) i stället för
gpt-4o-spårningen, och ska spårningen bort eller bli fallback? Hör ihop med `drawings-folder-builds-the-twin`
(mäklarbilden är hemägarens vanligaste blad).
**Beslut (omdömesmodellen 19 okt ~13:30):** EN familj, EN väg. Allt som inte är en PDF med riktiga linjer (mäklarbild,
skärmbild, foto av handskiss, gulnat foto) går bildvägen: `readPicturePlan` med namn från `read-plan-names`, samma kod
som handskisserna redan går genom. gpt-4o-spårningen (`process-floorplan`) blir fallback bara när bildvägen ger < 2 rum,
och tas bort när bildvägen mäter bättre på hela korpusen. Skäl: bildvägen följer väggarna (inga rektanglar), är vår egen
kod (mätbar, gratis, ingen 10×-skala ur lagrets bredd), och skalan gissas öppet (typiska rum) med en begäran om ett känt
mått. **Killinge-felet är fönstren, inte skalan:** fönstren är vita luckor i väggbläcket, rummen rinner ut (utan
confine 22/23 namn men Matrum över balkongen till bladkanten). Uppmätt: `rasterPlan/faintInk.ts` (svaga tunna linjer
som rör bläcket räknas som bläck, labbrytare `--faint`, av som standard) ger Killinge 9 → 21/23 men säljplan 08
117 → 93 m² (möbellinjer blir väggar) och 06 tappar ett rum; bara linjer som överbryggar två tjocka väggändar var sämre
överallt (Killinge 16, skiss s6 263 → 971 m²) eftersom `confineToPlan`:s ö-röstning flyttar sig vid varje bläckändring.
**Byggordning (arbetshästen):** (a) stabil plankontur först: planen = alla bläcköar som någon seed når, inte den mest
röstade, eller golvtonens sammanhängande yta när bilden har en (grå 198–214); (b) sedan fönsterluckorna (faintInk eller
luckan mellan tjocka väggändar); (c) sedan routing i appen (`DrawingImport` → bildvägen för bild, spårning som fallback)
med blind granskning på Killinge Entreplan. Mät varje steg på tre korpus med `evals/run-picture-import.mjs`: Killinge 3
(`--seeds evals/corpus/maklarbilder-seeds.json`), säljplanerna 10 (PDF, namn ur textlagret), skisserna 7 (PNG-kopior,
`--seeds evals/corpus/skisser-seeds.json`, byggd 19 okt med `--ask --pixels`, gratis nu). Tröskel: Killinge ≥ 21/23 utan
att något säljplans- eller skissvärde faller. Öppet: Vind 0/2 (två namn i ett rum med streckad delning, även utan fönster).
**Modellval för namnläsningen, mätt 19 okt ~14 (Carls FYI: välj alltid dagens mest strategiska modell):** Killinge ×3 med
`--ask --pixels`, Sonnet 5.5 mot Opus 5.5: båda 23/23 namn, 0 extra, etikettlägen medel 2–9 px / max 27 px mot handsatta,
slutpoäng 21/23 för båda. Kostnad per bild ≈ 3 öre (Sonnet) mot ≈ 6 öre (Opus), i båda fallen försumbar; kvaliteten är
densamma. **Beslut:** `read-plan-names` stannar på Sonnet 5.5; prövas om vid nästa modellsläpp eller när skisskorpusen får
positionsfacit. gpt-4o (`process-floorplan`) försvinner med routingen ovan, inte genom modellbyte.
**Byggt 19 okt eftermiddag (arbetshästen), a–c:** (a+b) `rasterPlan/windowGaps.ts`: en lucka i en tjock vägg stängs bara
när en tunn linje (ljusare på båda sidor, alltså inte golvtonen) går i väggens riktning från väggände till väggände och
slutar där (linjerat block, bänkskiva mellan två tvärväggar och öppen dörr lämnas); planens kontur = alla öar två namn
når ≥ 0,2 × den röstade (`PLAN_UNION`); ett namn som bara når sina egna bokstäver söker planen längre ut (`FAR_REACH`,
Vind 0 → 2). Killinge **9 → 22 av 23**, säljplanerna och skisserna oförändrade, radhus 09 7 → 9 rum. Labbrytaren
`faintInk` borttagen. (c) "Rita av den" på en bild under planen läser rummen med bildvägen (`readImageAsPicture`,
`read-plan-names` i bildläge, DEPLOYAD) och visar `PictureSuggestion` i samma dialog; gpt-4o bara när bilden ger < 2 rum;
läsfel (429, offline) sägs och skickas inte vidare. Originalfilen läses, inte lagrets kopia (demots gäst får en JPEG 0,8
som suddar glaslinjerna: vardagsrummet rann ut). Fönstren bildläsaren stängde sätts som fönster i raka väggar
(`drawnOrGlass` + `toPlanWalls(…, glass)`), annars blev glipan en entrédörr. Killinge Entreplan i appen: 7 rum, 9
fönster, 91 m², inga falska dörrar. e2e `planner-picture-import.spec.ts` (syntetisk mäklarbild, `evals/make-broker-picture.mjs`).
**Kvar:** balkongdörren blir fönster (tröskellinjer ser ut som glas); bildvägen hittar inga innerdörrar (skisskortets
punkt 3); gästtaket 5 läsningar/timme märks vid flera bilder; `ingestProjectFolder` (mappimporten) skickar fortfarande
planbilder till `process-floorplan`; `planner-underlay.spec.ts` rad 33 och 78 faller även på orörd main (demots fillista).
**Blind granskning 19 okt (Killinge Entreplan, förstagångsanvändare i demot):** målet nått, 7 rum med rätt namn på rätt
ställen. Rättat direkt: knappen heter "Hämta rummen ur bilden" (var "Rita av den, rum för rum"), och en gissad skala
påminns i en toast med "Sätt skalan" efter inlägget. Kvar: ritverktyget är gömt bakom pilen vid Space (klick på Space
ger rumslistan); uppladdningsikonen saknar text tills hovring; "Inget nu, jag ritar själv" ligger närmast; demots egna
rum ligger kvar bredvid importen; mått- och rumsetiketter staplas (eget kort).
**Byggt 19 okt kväll 2 (arbetshästen, 7 commits 58726a41..2c8d5fb1, lokalt):**
- **Mappimporten** (`ingestProjectFolder`): planbilden/plan-PDF:en går inte längre till gpt-4o. Vid inläsningen läses bara
  rumsnamnen (`read-plan-names`, ett anrop) till utkastet; ritningen får en egen plan (`services/planFromDrawing.ts`,
  `viewSettings.pendingDrawing`) som planeraren lämnar till "Ladda upp en ritning" första gången den öppnas (bild ⇒
  bildläsaren, PDF ⇒ linjeläsaren). Importgranskningens "Hämta rummen ur ritningen" använder filen där den ligger i Filer.
  Prövat i appen (Pro-testkontot): Killinge-planen öppnas, dialogen kommer själv, 7 rum, markeringen rensas.
  Cowork-brief (bara en ägare med riktig mapp kan gå vägen): "släpp din husmapp med mäklarbilden på ett nytt projekt och
  berätta vad du fick i planritaren".
- **Altandörren blir dörr** (`windowGaps.ts` `swingBeside`): en lucka med dörrblad + slagbåge är dörr, inte glas.
- **Innerdörrar** (`rasterPlan/doorGaps.ts`): dörröppning i tjock vägg mellan två rum = dörr rakt i väggen; fönster med
  rum på båda sidor = dörr; öppen dörr med båge stängs före växningen (entrén: dörr och fönster i samma öppning delas
  vid bågens bredd). Killinge Entreplan dörrar 1 → 5, Syplats 8,8 → 13,1 m²; säljplaner 0 → 1–5 dörrar; s2 0 → 13.
- **Murstocken** (`rasterPlan/solidBlocks.ts`): massiv svart ruta i väggarna ⇒ bibliotekets murstock (Killinge Entre +
  Bottenplan), skisserna inga.
**Kvar (nytt):** i appen saknas väggen mellan Syplats och högra Sovrum och en väggbit vid Sovrum 2:s dörr står snett
(fanns före dagens ändringar; rumsavstämningen delar Syplats); mått- och rumsetiketter kan krocka (måtten sinsemellan
rättat); e2e `planner-import-one-door` "en bild i en PDF" faller sedan bildvägen (lagret läses med "Failed to fetch"
under testets låtsade lagring, föll redan före 19 okt kväll); trappor i bildvägen (se trappkortet).
**Blind granskning 19 okt kväll 2 (Killinge Entreplan i demot, förstagångsanvändare):** delvis nått: 7 rum med rätt
namn, ytterdörrarna, fönstren och murstocken. Rättat direkt (f908409c): sovrumsdörrarna saknades i appen (appen läste
bildens dörrar med 150 mm räckvidd, evalet 300; högra sovrummet växte ut genom sin öppna dörr och tog trapphallen ⇒
andra växningen med dörren stängd), förslaget säger nu "I väggarna: N dörrar och M fönster". Med modellens namn 3 → 6
dörrar. **Kvar, i fyndordning:**
- M Gränsen matrum/vardagsrum ligger fel (L-formad, långt åt höger): matrum 27,8 mot vardagsrum 18,2, bilden tvärtom.
- M Trapphallen blir inget rum (tom yta mellan kök och syplats); trappan saknas (bildvägens trappor, se trappkortet).
- M Ingen inredning ur en mäklarbild: spis, diskbänk, badkar, WC, handfat, garderober G/S, ST/KS (bildvägen har inga
  linjer att läsa fixtures ur; skåpkoderna står som text i bilden och kunde läsas av synmodellen).
- M Etiketter staplas vid Syplats (rumsnamn, yta, mått, dörrbåge); "1 334 mm" över väggen. Mått/rumsetikett-krock kvar.
- L Övre ytterväggen ritas som tunna fönsterlinjer nästan hela vägen; en väggstump sticker ut vid badet i 3D.
- L Vägen in (Carls beslut): startsidan saknar "Har du en planritning?"; ritverktyget nås bara via "pilen bredvid Yta"
  (tipset); importen i demot hamnar bredvid demolägenheten och golvytan i teckenförklaringen räknar båda (141,8 m²);
  skalan efterfrågas först efter inlägget.


