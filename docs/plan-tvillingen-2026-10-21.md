# Planen: vinna proffsdesignern och nybörjaren med en tvilling som känns verklig

*Omdömesmodellen 21 okt 2026 kväll, på Carls uppdrag. Ersätter inte `docs/planeraren-som-satsning-2026-10.md`
(satsningen, vad vi inte bygger) utan är ordningen under den. Korten i BACKLOG.md är sanningen per sak; den här
filen säger i vilken ordning och varför.*

## Målet i Carls ord

"Göra verktyget mer övertygande för nya designanvändare och erfarna designer här och nu." Och: "allt nytt jag vill
planera för mitt hem ska kunna skissas och planeras i sin digitala tvilling, men då måste den också kännas och
upplevas som så verklighetstrogen som möjligt." Export väntar tills funktionen sitter: "om inte funktionaliteten
sitter så finns ju inget att exportera."

Två läsare dömer, på olika sätt:
- **Den erfarna designern** dömer på fem minuter: gör verktyget exakt det jag gör, finns grunderna jag tar för
  givna (snäpp, flermarkering, fasning), och ritar det som på mitt blad (Jossis kök och bad är facit).
- **Nybörjaren** dömer på känslan: ser mitt hem ut som mitt hem, kan jag ställa in något och se att det blev rätt,
  utan att lära mig ett CAD-program.

## Hierarkin (nivå under nivå; ingen nivå hoppas över)

| Nivå | Vad | Varför först | Kort |
|---|---|---|---|
| 0 | **Håller** | Ett verktyg som tappar ett klick eller ett ångra-steg tappar designern | `planner-stability-sprint` (pass 3 rest, pass 7), öppna fynd i `planner-user-test-2026-10-14`, `plan-review-after-tool-updates-2026-10-21` (ritningen överlever verktygets förbättringar: fynd med Visa/Rätta, efter våg 2) |
| 1 | **Grunderna** | Det branschens verktyg har och som man tar för givet | `planner-cad-basics-polish` (rest), `planner-multiselect-bulk-actions-all-views` A–B, `phasing-existing-demolish-new`, `kalibrera-om-hela-planen`, `planner-view-switch-three-names`, `planner-room-view-menu` |
| 2 | **Tvillingen känns verklig** | Det nybörjaren och kunden ser; "gör inget fult" | `planner-3d-wall-junction-flicker` steg 2, `plan-ceiling-lamps-cover-fixtures` (1)–(2), `kitchen-integrated-appliances-facit`, `cabinet-plinth-height-and-run` (rest), `skirting-as-room-surface`, `object-host-ceiling-and-bath`, `rounded-corners-on-polygons` steg 2, `surfaces-and-objects-in-all-three-views` (golv/tak), `planner-3d-edit-objects` |
| 3 | **Tvillingen är hela hemmet** | Allt som finns i ett hem ska gå att rita, och varje ny ritning förfinar samma modell | `library-stairs-and-recurring-objects-2026-10-19` (A–C), `diy-object-is-a-board` (hålen), `twin-drawings-accumulate-2026-10-20` (ursprung på väggar/rum), `home-twin-from-drawings-2026-10-19`, `drawings-folder-builds-the-twin` |
| 4 | **Nybörjarens väg in** | Rita utan konto, hitta ritningen, förstå vyerna | `guest-can-draw` steg 6–7, `show-menu-groups-and-detail`, pass 7 upptäckbarhet |
| 5 | **Det som kommer ut** | Sist, när 0–3 sitter | `room-sheet`, `sheet-export-with-title-block`, `takeoff-from-the-drawing`, `plan-versions-and-revision-clouds` |

**Byggs inte nu (står kvar från satsningsbeslutet och mm-arbetet):** fotoreal-3D, möbelkatalog, renderingskrediter,
touch-ritande på telefon, mm steg 5 (editorns interna enhet; parkerad med skäl 21 okt), de fem samtalen med firmor
(Carl: funktion före samtal), export (nivå 5), importens läsfel för mäklarbilder (eget spår, inte designerns väg).

## Arbetssättet (svaret på "fler agenter eller fler chattar?")

- **En huvudsession** (den här) håller omdömet: ordningen, merge till main, golden efter varje merge, kortens
  status i BACKLOG.md. Fler Renofine-chattar i iTerm ger krockar i git-index och en planerare som byggs från två
  håll i samma filer; det gör vi inte.
- **Byggagenter i egna arbetsträd** (git worktree, egen gren, egen dev-server på egen port) på arbetshästen, med
  **disjunkta filområden** så merge är trivial. Max fyra åt gången. Varje agent: verifierar kortets nuläge i koden
  först, bygger, enhetstester + typspärrhake + e2e + golden på sin port, **blind granskning** med en färsk agent som
  bara får Carls önskan och porten, skärmbilder före/efter i `Design/Granskning/2026-10-21-<område>/`, committar på
  sin gren, pushar aldrig, rör aldrig BACKLOG.md eller databasen.
- **Huvudsessionen** mergar gren för gren, löser i18n-krockar, kör golden, uppdaterar korten, pushar i batch och
  bevakar Cloudflare till grönt. Det Carl ska döma (skärmbilder, beslut) samlas i "Väntar på Carl" nedan.
- **Mått på framsteg:** golden grön vid varje push · blind granskning per levererad feature · Coworks
  regressionsmanus (`Planerartest-2026-10-14/uppdrag-4.md`) körs efter varje våg och andelen godkända steg ska stiga.

## Vågorna

**Våg 1 (startad 21 okt kväll), fyra agenter, disjunkta områden:**
- **A. Håller och grunderna** (editor/tools, snapping, OverlayLayer, kontextmeny, verktygsrad): hover-kontur,
  snäppmarkörer med form + vinkelrätt/förlängning, "markera likadana", Ctrl+scroll mot pekaren (F213), el-symboler
  läsbara + brytaren snäpper (F109), nisch syns i 2D (F120), väggdetaljer upptäckbara (F119), etiketter/tooltips på
  verktygen (F104), väggdrag längs normalen får indikation (F209), sökindexet hittar funktioner (pass 7), skrivet
  mått = insida om det inte redan är så (C-F03).
- **B. 3D** (3d/): väggskarvar utan flimmer (steg 2, väggen kortas till den andras yta), dra objekt över golvet
  och lägg till ur biblioteket i 3D (skiva 1+2), laddningsindikator (CW-F07).
- **C. Köket och ljuset som Jossi ritar** (objectLibrary kök/vitvaror/belysning, grammatik, väggvy): ugnen tar över
  fronten, kyl/frys hel/halv/kombi som typ, dörrsväng som egenskap streckad i planen, mikro (F111), täcksidor på
  radens ändar, belysning som designobjekt (verklig storlek på Planritning och i 3D, symbol på El & tak).
- **D. Hemmet** (objectLibrary byggnadsdelar, ny grammatik, väggvy-prims, ny 3D-mesh): trappa rak + spiral enligt
  svensk ritkonvention med steg ur måtten, murstock, skåpkoder S/L/ST/SK/KS/TS, köksö kontrollerad.

**Våg 2 (klar 21 okt sent, tre agenter):** måtten är insidan · fasning befintligt/rivs/nytt (steg 1–4, 6) · 3D-grepp (skiva 3)
+ flermarkering i 3D (skiva D; A–C var redan klara). **Våg 2b (klar 21 okt natt):** Se över ritningen (sort 1) · sockeln under
skåpet · rundade hörn steg 2 (utom 3D) · fasningens rest · väggvyns vyväljare · 3D-resterna. **Våg 3a (klar 21 okt natt,
tre agenter):** 3D-passet (rundade väggar i 3D, kameran från väggvyn, fasning i 3D och på objekt, Ben, Se över ritningen
sort 4) · golvsockel per rum + golv och tak som ytor i tre vyer · ursprung på väggar/rum/öppningar med plan rev A → rev B
och skalfel före fråga. Kvar från nivå 2: värd steg 3 (tak, kommod, spegel) · kalibrera om hela planen · badkaret och
andra lådor får form.

**Våg 3b (klar 22 okt natt):** krockfrågan inkopplad i väggvyn · ritningsmappen bygger tvillingen · skivans hål ritas ·
gästmejlen + händelserna · Visa-menyn med grupper · trappa L/U, bastulave, panna.

**Våg 3c (klar 22 okt natt, autonomt):** grunderna ur användartestet + "planen är ritad i fel skala" · taket som värd,
tvättställ i kommoden, våtrummets form i 3D · nybörjarens väg in (gästen ritar sitt rum, får länken).

**Våg 4 (klar 22 okt natt, autonomt):** rumsbladet · export A3/A4 i skala med ritningshuvud + kaplistan som blad · planversioner
med revisionsmoln · mängdning per punkt för el/VVS + hela planens mängder + offertens objektrader. "Det som kommer ut" finns i
första form.

**Våg 5, städvågen (klar 22 okt morgon, autonomt):** revisionsraden och molnen på exportbladet, 1:25/två sidor · nattens
ritverktygs- och 3D-fynd lagade vid roten · panelerna över ritytan, gästens "Min ritning", artikellistan med firmans priser.
**Alla fem nivåer levererade i första form.**

**Våg 6 (22 okt fm):** demot skriver inte till databasen · planeraren på läsarens språk · Rivs på en del av en lång vägg ·
väggens band som rad i arbetarvyn · regressionsvarv 4:s blockerare (Ångra ×10 raderade ritningen) lagad vid roten.
**Regressionsvarv 4** (Code mot prod, `Planerartest-2026-10-14/rapport-code-4.md`): 9/17, nollpunkten för siffran.
**Våg 7, designvågen (22 okt em, ur Carls test av Furusundsgatan-mappen):** ritytan som ritbord (blad, bord, rutnät som tokens,
bleka rum, tomt läge, "Ta bort allt" frågar om det osynliga) · importens granskning som panel till vänster med det berörda
markerat, en skillnad i taget, kön synlig, "så kollar du själv" · Lager som hemmets träd till vänster med detaljerna till höger
och "Hör till" i varje panel.

**Nästa (i ordning):** Coworks varv 5 (uppdrag-5.md, köad i bryggan) → fynden i kort · Carls svar på kortens öppna frågor ·
`import-overlapping-rooms-and-area-2026-10-22` (HALL 2 på Furusundsgatan: fri ficka ur grunden överlappar, 151 m² i en lägenhet
på 93) · `e2e-own-database-2026-10-22` före nästa nattjobb · importspåret (korpus och evals) · resterna i korten.

## Carls beslut 21 okt kväll (på de fem frågorna)

1. **Vyväljaren: Plan · Vägg · 3D**, alltid synliga. "Vägg" utan valt rum går till senast visade vägg, annars
   säger den "peka på ett rum". "Gå runt" är ett kameraläge inne i 3D, inte en fjärde vy.
2. **Rummets vyer samlas på ETT ställe:** högerklick på ett rum ger Väggvy · 3D · Gå runt för det rummet, och
   vyväljaren följer markerat rum (Vägg = rummets första vägg, 3D = kameran mot rummet). Inga extra knappar i
   panelens huvud.
3. **3D-ljuset är parkerat i nuvarande form.** Carl: "ljus är en extrem nice to have som kanske endast behövs om
   man renderar". Bygget och funktionerna först; inget mer ljusarbete, inget tas bort.
4. **Sockeln ligger under skåpet** (9,9 fall av 10): skåpkroppen står PÅ sockeln, så sockelhöjden ändrar
   bänkskivans höjd. Befintliga ritningar behåller sin totalhöjd (870 = 720 kropp + 150 sockel).
5. **Kortkommandon = branschstandard** (SketchUp/Revit/AutoCAD, intuitivt för proffs och nybörjare): **M = flytta**
   (markera och dra), **T = mät** (SketchUp:s måttband), kortkommandodialogen och tooltips visar dem.

## Väntar på Carl
- Efter varje våg: skärmbilderna i `Design/Granskning/2026-10-21-*/` ("gör inget fult" döms i bild).
