# Beslut på de parkerade frågorna 2026-10-27

*Omdömesmodellens beslut, kväll 27 okt, på Carls "kör fable jobbet". Underlag: kvalitetskortet 22 okt
(tio Fable-beslut), regressionsvarv 4 och 5 (F406, F505), Yta-frågan från 27 okt. Varje beslut står på
kodens nuläge i kväll (fyra kartläggare, file:line i texten). Allt nedan är exekvering för arbetshästen;
inget behöver omdömesmodellen igen förrän Carl vill ändra ett beslut.*

Två punkter som stod som "väntar på Carl" i minnet var redan klara och faller bort: momsen (23 okt,
`20261023090000_after_rot_includes_vat.sql`) och demots rörliga datum (23 okt, `20261023080000_reanchor_public_demo_dates.sql`).
Dubbelklick på vägg är redan avgjort (Väggdetaljer, CLAUDE.md 27 okt).

## Sammanfattning på en skärm

| # | Fråga | Beslut | Storlek |
|---|---|---|---|
| 1 | Yta-fliken på datorn | Fliken heter **Ritning** och ordet öppnar ritningen. Rumslistan blir undermenyvalet "Rum". Samma som telefonen sedan 21 okt. | liten |
| 2 | F406 vilken längd är väggens | **Insidan på den sida man ser väggen från**, det man mäter med tumstock. Mittlinjen är ett val i inställningen, aldrig en tyst siffra. Varje siffra som inte är insidan säger vad den är: "väggmitt", "utvändigt". | liten |
| 3 | F505 Esc i väggverktyget | **En Esc räcker:** den behåller det som är ritat, släpper det ofärdiga och går till Markera. Gäller alla ritverktyg. Enda undantaget: en skriven siffra som inte bekräftats rensas först. | liten |
| 4 | Glasvägg delar badrummet | **En glasvägg delar aldrig ett rum.** Golvet fortsätter, man ser igenom, det är samma rum i allas huvuden. Ingen ny knapp. | liten |
| 5 | Hemägarens "väntar på dig" är tomt | Att betala läser **byggarens fakturor** (inte bara AI-lästa leverantörsfakturor). Ny bricka **Att godkänna** (ÄTA, offert). Demot får en väntande ÄTA. | medel |
| 6 | Ekonomins ord | **Fem ord, en formel var:** Kundpris, Kostnad, Vinst, Marginal, Påslag. "Resultat" försvinner. Planering och Budget räknar vinst med samma funktion. | medel |
| 7 | Kronor i ritverktyget för hemägaren | **Inga påhittade priser.** En rad säger var kronorna kommer ifrån. | kopia |
| 8 | CAD-vanor | Hjulet flyttar, ⌘+hjul zoomar, som i Figma. **Behålls.** Objektfångst finns redan. Skärmen är arbetsyta, exporten är ritningen. | kopia |
| 9 | Mobilen | Väggvyn på telefon visar ritverktyg: **fel mot regeln, rättas.** Avstånd säger mot vad. Takhöjden får en sanning. | liten ×3 |
| 10 | Filer tomt i demot | Tomläget säger vad Filer är till för och pekar på fotona. Inga uppladdade exempelfiler nu. | kopia |
| 11 | Tysta knappar | Varje `if (!user) return` i en knapp går via `explainNeedsAccount`. Laddare får vara tysta. 14 ställen. | mekanisk |
| 12 | Demots el-data | Bänkuttagen i köket och uttaget vid handfatet sitter på **1 100 mm**, inte 200. | liten |
| 13 | Moms-resterna | Seeden skriver pris + moms − ROT och `vat_total`. Arbetsdetaljens Ekonomi visar hemägaren inkl. moms. | liten |
| 14 | Namndialogens chip | **Klick på chipen = sparat.** | liten |

Ordning för arbetshästen: 9a (regelbrott) → 3 → 1 → 2 → 4 → 5 → 13 → 11 → 6 → 14 → 9b → 9c → 12 → 7 → 10 → 8.
Golden grönt före varje push. Varje punkt med användarväg får blind granskning (regeln 16 okt).

## Vad som styr omdömet

1. **Carls tre pelare och "få saker att greppa".** Varje beslut som kan tas utan ny knapp tas utan ny knapp (4, 3).
2. **Mobilen granskar, datorn ritar.** Ett regelbrott (9a) går före allt nytt.
3. **Säg vad som händer, inte hur det funkar.** Där en siffra eller ett ord kan läsas på två sätt får det en
   etikett (2, 6) eller tas bort (6 "Resultat").
4. **Inget påhittat.** Inga priser utan källa (7), inga exempelfiler som låtsas vara uppladdade (10).
5. **Konsekvens över enskild vana.** Esc gör samma sak i alla verktyg (3); fliken heter samma på telefon och dator (1).

## Besluten

### 1. Fliken heter Ritning, ordet öppnar ritningen

**Nuläge.** Fliken "Yta" (`projectDetail.spacePlanner`) öppnar rumslistan när man klickar på ordet
(`ProjectDetail.tsx:2058-2067`, `handleMenuSelect` faller till `rooms`). Ritningen nås via pilen eller hover
(`HoverTabMenu.tsx:80-98`) och valet "Ritning". Telefonen har sedan 21 okt fliken "Ritning" som öppnar ritningen
direkt (`MobileBottomNav.tsx:30`); kortet skrev "datorn behåller Yta tills vidare". Sara (nybörjare, 22 okt) hittade
inte ritverktyget. Översikten har ingen bricka till ritningen.

**Beslut.** Fliken heter Ritning på datorn också. Klick på ordet = `subtab floorplan`. Undermenyn behåller "Rum"
(rumslistan) och "Ritning". Tillbaka-etiketten `nav.mobileNav.plans` ("Yta") blir "Ritning". Djuplänkar med
`subtab=rooms` fungerar som förut. Alla `setActiveTab('spaceplanner')` som i dag förutsätter rumslistan kontrolleras
(nio ställen, `ProjectDetail.tsx` 1324–2634).

**Skäl.** Planeraren är den bärande satsningen (13 okt). "Yta" klarar inte mammatestet: ingen vet vad som händer
när man klickar. Telefonen tog beslutet redan; två namn för samma sak är en sak till att greppa.

**Vakt.** e2e: klick på fliken Ritning visar `editor-v2-canvas` utan mellansteg; undermenyn Rum visar rumslistan.
Blind granskning: "du vill rita om ditt badrum, vad klickar du på?"

### 2. F406: väggens längd är insidan på den sida man ser den från

**Nuläge.** Planen skriver insidan sedan 21 okt (`faceLength.ts`, kortet `dimensions-inside-not-centreline`), med
inställningen "Måtten visar: Insidan / Mittlinjen". Men **Väggdetaljer** skriver mittlinjen i rubriken utan ord
(`WallDetailsPanel.tsx:107,197`) och läser inte inställningen. **Väggverktygets** gummiband och skrivna längd är
mittlinjen (`WallTool.ts:55-86`, overlay "{n} mm ⏎") utan ord. **Väggvyn** mäter rummets innersida utan ord
(`RoomElevationView.tsx:2765`). Så 2 200 (insida) / 2 350 (mitt) / 2 500 (utsida) är samma 150-vägg sedd från tre
ställen, varav bara planen säger vilket.

**Beslut.**
- Väggens längd = insidan på den sida man ser den från, det man mäter med tumstock. Mittlinjen är inställningen
  "Mittlinjen", aldrig default, aldrig tyst.
- Väggdetaljer följer inställningen och säger sidan: "2 200 mm invändigt mot Kök"; vägg mellan två rum:
  "Kök 2 200 · Hall 2 500"; läge Mittlinjen: "2 350 mm väggmitt".
- Väggverktyget ritar fortfarande i mittlinjen (det finns inget rum än att mäta insidan av) men etiketten säger det:
  "2 350 mm väggmitt ⏎". Rumsverktyget är redan vägen för "exakt så stort på insidan". Geometrin ändras inte.
- Väggvyn lämnas: den står i ett rum och visar rummets sida, det är insidan per definition.

**Skäl.** Carl beslutade 21 okt att ritningen inte skriver mittlinjer. Väggdetaljer bröt mot det tyst. Ett tal utan
etikett som skiljer sig från planens är det som skapade F406.

**Vakt.** unit: vägg 2 350 c/c med 150-väggar i båda ändar, rum på ena sidan ⇒ Väggdetaljer "2 200 mm invändigt mot
{rum}"; läge Mittlinjen ⇒ "2 350 mm väggmitt". Cowork varv 7 går förbi stegets F406.

### 3. F505: en Esc räcker, i alla ritverktyg

**Nuläge.** Väggverktyget: första Esc avslutar kedjan och behåller väggarna men stannar i verktyget; andra Esc går
till Markera (`WallTool.ts:146-162`, golden `planner-first-click.spec.ts:84-96`). Kedja startad från plus-handtaget
går däremot till Markera direkt (Carl 16 okt). Dörr, fönster, objekt, Dela rum släpper på första Esc. Rumsverktyget
och formerna stannar när en startpunkt finns. Hjälptexten lovar redan "Avsluta det du ritar och gå tillbaka till
markera" (`KeyboardShortcutsDialog.tsx:39`).

**Beslut.** Esc gör en sak i alla ritverktyg (vägg, rum, linje/rektangel/cirkel, eget objekt, golvzon): behåller
det som är färdigt, släpper det ofärdiga (gummibandet, en ensam startpunkt) och går till Markera. Enda undantaget:
en skriven siffra som inte bekräftats rensas av första Esc, verktyget och kedjan står kvar. Mät och Kalibrera rörs
inte (de ritar inget). Hjälptexten stämmer då som den står.

**Skäl.** Fem av sju verktyg och Carls plus-handtag gör redan så. Hemägarens nästa avsikt efter en kedja är att
titta på eller markera det ritade; i väggverktyget blir det klicket en ny vägg. Proffset har W för att komma tillbaka.
"Esc avslutar, förstör aldrig" (löfte 14 okt) står kvar: inget ritat försvinner.

**Vakt.** Golden `planner-first-click` C-F28 ändras: efter EN Esc är `shapeCount` 1 **och** `tool-select` aktiv. Nytt
steg: en punkt satt, Esc ⇒ 0 former, Markera. Rum: startpunkt, Esc ⇒ Markera.

### 4. En glasvägg delar aldrig ett rum

**Nuläge.** Rum härleds ur alla väggar utom `partition` (`wallGraph.ts:90-91`). Sorterna är vägg, glasvägg, räcke,
rumsgräns, skiljevägg (`wallKind.ts:17`). Glas delar alltså rum, och badrummet blev 4,1 + 0,7 m² runt duschen.
Lösningen i dag är att byta sort till Skiljevägg, "Står i rummet men delar det inte".

**Beslut.** Glasvägg räknas som skiljevägg när rum härleds: `loopWalls` filtrerar bort `glass` också. Sorten Glasvägg
behåller allt annat (material, väggvy, 3D). Ingen ny knapp. Halvväggar (vanlig vägg med lägre höjd) delar fortfarande
som förut; tipset "Gör det till ett rum" finns för dem. Vill någon ha ett glas som rumsgräns ritar hen en rumsgräns.

**Skäl.** I bostäder är glasväggen nästan alltid en duschvägg eller ett glasparti i samma rum. Golvet fortsätter under
den och man ser igenom; ingen kallar duschen ett rum. En regel utan knapp slår ett val som man måste hitta.

**Vakt.** unit: badrum 2 000 × 2 500 med glasvägg från vägg till vägg ⇒ ett rum, 5,0 m²; byt sorten till vägg ⇒ två rum.
Se över ritningen får inget nytt fynd av det.

### 5. Hemägarens "väntar på dig": byggarens faktura och sakerna att godkänna

**Nuläge.** Brickan Att betala läser `purchase_orders` med `source = 'ai_invoice'` obetalda
(`UnpaidInvoices.tsx:46-63`), alltså bara leverantörsfakturor firman läst in. Byggarens egna fakturor till kunden
(tabellen `invoices`, demots "Delfaktura 1 – 50 %", status sent, förfaller om 13 dagar) syns inte i någon
väntar-modul. Ingen modul för godkännanden finns i registret; ÄTA-godkännande ligger inne i arbetsdetaljens Ekonomi
(`EconomyTab.tsx:702`). `NeedsActionSection.tsx` importeras av ingen.

**Beslut.**
- Att betala för hemägaren/kunden = byggarens skickade, obetalda fakturor (`invoices`), med belopp att betala inkl.
  moms efter ROT (samma `toPay` som brickan). Firmans vy behåller leverantörsfakturorna.
- Ny väntar-modul **Att godkänna**: ÄTA med status väntande, offert med status skickad. Försvinner när tom (väntar-regeln).
  Rang för hemägaren: Att godkänna → Att betala → budget (CLAUDE.md Modulregler).
- Demot: seeden får en väntande ÄTA ("Flytta eluttag i köket", ~4 800 kr inkl. moms) så flödet går att se. Delfakturan
  syns av sig själv genom första punkten.

**Skäl.** Hemägarens hela värde av översikten är "vad väntar på mig". I dag är svaret alltid ingenting, också när en
faktura förfaller om 13 dagar.

**Vakt.** e2e mot demot som hemägare: Att betala visar Delfaktura 1 med belopp; Att godkänna visar ÄTA:n; godkänn ⇒
brickan försvinner. Unit på `toPay`.

### 6. Ekonomins ord: fem ord, en formel var

**Nuläge.** Planering "Resultat" = vinst (arbete × (1 − kostnadsandel) + påslag på UE och material),
`PlanningTaskList.tsx:1521-1546`, med tooltip som kallar det "Vinst". Budget "Resultat" = budget − kostnad per rad
(`cellRenderers.tsx:384`), där material- och inköpsrader får "–" och summorna hoppar inköp
(`useBudgetFilters.ts:248-268`). Därför 35 200 mot 98 800. Budget "Kostnad" = betalt, annars uppskattat
(`budgetCalc.ts:44-45`). "Summor 144 753" är planerat, "offert 134 000" är avtalat; ingen rad säger det. PÅSLAG
visas tomt när det är 0.

**Beslut.** Fem ord i hela appen, varje med en formel på ett ställe (`shared/budgetCalc.ts`):
- **Kundpris**: det kunden betalar. Firman ser ex moms, hemägaren inkl. moms, alltid märkt.
- **Kostnad**: det firman betalar: arbetets kostnadsandel + UE + material (planerat tills det är inköpt, sedan inköpt).
- **Vinst**: kundpris − kostnad, i kronor. Ersätter "Resultat" i både Planering och Budget. Material räknas med.
- **Marginal**: vinst / kundpris, i procent.
- **Påslag**: procentsatsen man ställer in på UE och material. Aldrig en summa, aldrig tom: "0 %".
Budgetens fot heter "Summa planerat" och får "Avtalat (offert) 134 000" bredvid. Firmans bricka säger "fakturerat av
avtalat, ex moms". Fast pris skrivs "fast pris" där timmar × timpris inte gäller.

**Skäl.** Samma ord med två formler i två flikar är det enda sättet att få en firma att misstro siffrorna. Hemägaren
ska aldrig se Kostnad, Vinst, Marginal eller Påslag (läckan stängd 22 okt; detta cementerar ordlistan).

**Vakt.** unit: samma demo-arbete ger samma Vinst i Planering och Budget; materialinköp 10 753 syns i Kostnad i båda.
Ordlistan i CLAUDE.md.

### 7. Kronor i ritverktyget: inga påhittade priser

**Nuläge.** Mängderna visar priser för firmor ur firmans prislista (`RoomArticles.tsx`, `price_items`); hemägaren
ser bara antal. Carls prismodell 15 okt: priset bor i firmans prislista.

**Beslut.** Inga priser för hemägaren. Raden under mängderna säger: "Priserna sätter firman som lämnar offert.
Mängderna följer med när du delar ritningen." Inget mer nu.

### 8. CAD-vanor: behåll hjulet, säg hur det funkar

**Nuläge.** Hjul flyttar, ⌘/Ctrl + hjul zoomar mot pekaren (`EditorCanvas.tsx:587-603`). Objektfångst finns:
ändpunkt, mittpunkt, vinkelrät, T, förlängning, linjering (`SnapEngine.ts`). Måttkedja på markerad vägg finns.

**Beslut.** Behåll Figma-konventionen (trackpad på laptop är normalfallet, också för proffs). Lägg raden
"Hjul flyttar · ⌘ + hjul zoomar" i kortkommandodialogen. Ingen inställning. Skärmens stil (fyllda väggar, inga
linjevikter) är arbetsytan; exporten håller arkitektnivå och är det som läses. Ingen ändring på skärmen.

### 9. Mobilen

**a. Väggvyn på telefon visar ritverktyg (fel mot regeln 20 okt).** `FloorMapEditor.tsx:54-55` sätter `viewOnly` på
telefon men skickar det inte till `RoomElevationView` (`:343-356`); rälsen `elevation-v2-rail`, Öppning, Objekt, Mät,
import och Spara saknar grind. **Beslut:** telefonen ser väggvyn med pilar, zoom och detaljer, ingen räls, inget
bibliotek, inget Spara. Vakt: e2e `planner-phone-view` får ett steg i väggvyn.

**b. "Avstånd vänster 450 · höger 0" säger inte mot vad.** `objectGaps.ts` vet grannen (nästa enhet, öppning, hörn).
**Beslut:** raden skriver det: "450 till Diskmaskin · 0 till väggen". Mobil och dator.

**c. Takhöjd 2 400 mot 2,60 m.** Planens panel läser väggarna (`CeilingDetails.tsx`), rumsformuläret läser kolumnen
`rooms.ceiling_height_mm`; synken är enkelriktad och villkorad (`roomTableSync.ts:85-93`). **Beslut:** en sanning:
när rummet är ritat är takhöjden väggarnas, och rumsformuläret visar den som läst ("läses från väggarna, ändra på
väggen") i stället för ett eget fält; när rummet inte är ritat gäller det skrivna. Samma regel som Carls nollställning
18 okt: ett tal ska peka på något.

**d. El-symboler ~6 px utan etikett.** Visuell pelare, P3: minsta skärmstorlek för symboler på telefon som för text.
Tas när visuella vågen går.

### 10. Filer tomt i demot

**Nuläge.** Seeden lägger inga filer, bara foton (Pexels) i `photos`. Tomläget säger "Inga filer eller mappar".
Lagringsobjekt kan inte seedas i en migration.

**Beslut.** Tomläget i demot säger vad som hamnar här ("ritningar, offerter, fakturor och foton från bygget") och
pekar på fotona under Från bygget. Inga exempelfiler nu; riktiga exempelfiler tas i Filer/Granska-omdesignen.

### 11. Tysta knappar

**Nuläge.** 60 träffar på `if (!user) return`; 14 sitter i knappar och säger ingenting (PurchaseRequestsTab:518,
AtaApprovalSection:24, UploadFileDialog:103, PlanningTaskList:1038, MaterialFileAttachment:80, EconomyTab:218,
InvoiceListSection:58, CalculationsSection:138, CreateInvoice:318, CreateInvoiceV2:412, CreateQuote:729,
CreateQuoteV2:873, quoteService:495, applyProposals:667).

**Beslut.** Regel: en grind i en knapp går via `explainNeedsAccount` ("Exemplet går inte att ändra · Skapa konto").
En grind i en laddare får vara tyst. De 14 rättas i en commit. Filer över 1 000 rader delas när de rörs, ingen
storstädning.

### 12. Demots el-data: bänkuttag på 1 100

**Nuläge.** Alla fyra dubbeluttag har `elevationBottom 200` (`supabase/fixtures/demo-kitchen-bath.json`, migration
`20261021090000`), fast kommentaren säger "ovanför bänkskivan" och diskhon står på 900.

**Beslut.** Kökets tre bänkuttag och badrummets uttag vid handfatet får `elevationBottom 1 100`. Ny migration som
uppdaterar demots rader (aldrig ändra den gamla), fixturen rättas.

### 13. Moms-resterna

**Nuläge.** `seed_demo_content` skriver `total_after_rot` = pris − ROT (112 880, 56 440) utan `vat_total`
(`20260821090000:318,339`), så nya demokopior får fel belopp. Arbetsdetaljens Ekonomi visar hemägaren `task.budget`
(ex moms) utan etikett (`EconomyTab.tsx:282-287`).

**Beslut.** Ny migration ersätter seeden: pris + moms − ROT och `vat_total` sparas. Hemägaren ser i Ekonomi
"{kundpris × 1,25} kr inkl. moms". Regeln står redan i minnet: proffs ex moms, hemägare inkl. moms, alla belopp märkta.

### 14. Namndialogens chip

**Nuläge.** Chipen fyller bara fältet (`NameRoomDialog.tsx:111-121`); Spara, Enter eller klick utanför krävs.

**Beslut.** Klick på en chip sparar och stänger. Fältet finns kvar för egna namn med Enter.
"Klickbara listor säger vad klicket gör": chipen är svaret på frågan "Namnge rummet".

## Till CLAUDE.md (principer, tre rader)

Se CLAUDE.md User Experience, tillägg 27 okt märkta "(omdömesmodellen 2026-10-27)": Esc-regeln, väggens längd,
glasväggen, Ritning-fliken, ekonomins fem ord.
