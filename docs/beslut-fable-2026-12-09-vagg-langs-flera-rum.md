# Dom 9 dec: en vägg längs flera rum är en vägg, men klicket säger vilken yta man står vid

Omdömesmodellen, 2026-12-09. Väntar på Carls ja. Kort: `wall-along-rooms-select-per-room-2026-12-09`.

- **Action:** väggen förblir en sak att greppa; markeringen i 3D och raden vid klicket visar dessutom den del av
  väggsidan som hör till rummet man klickade i, och kulören väljs där.
- **Goal:** Carl klickar korridorväggen inifrån sovrum 1, ser att bara sovrum 1:s yta är tänd och byter kulör på den,
  utan att undra om sovrum 2 och 3 följer med och utan att leta upp högerklicket.
- **Evidence:** sedd: Carls fråga 9 dec med två skärmbilder (väggen 7 930 mm, hela längan blå i varje sovrum och på
  korridorsidan). Sedd i koden: datan och högerklicket klarar det redan, vänsterklicket kastar bort vad det vet (se § 1).
  Min bedömning, inte uppslaget: att proffsverktyg håller väggen hel och målar per yta.
- **Measure:** en blind provare får "måla sovrum 2:s vägg mot korridoren grön" i 3D och gör det med vänsterklick, utan
  att något annat rum ändras och utan att fråga.
- **Plan B:** hittar provaren ändå inte kulören i raden, eller läser den tända ytan som "bara den biten flyttas", tas
  ytans ton bort igen och raden får bara texten "mot Sovrum 2". Väggen delas aldrig upp som utväg.

## 1. Vad som redan finns (läst i koden 9 dec)

| Sak | Läge | Var |
|---|---|---|
| En kulör och ett band per rum på samma väggsida | finns sedan 27 okt | `types.ts` `sides.<sida>.byRoom`, `wallSides.ts` `faceRooms` |
| 3D ritar väggsidan delad där rummet byter, Mängder räknar per rum | finns | `3d/utils/sceneModel.ts`, `takeoff/roomWallFinishes.ts` |
| Högerklick i 3D: "Väggen mot Sovrum 1", kulören skrivs för det rummets del | finns | `3d/WallMenu3D.tsx`, `wallFace.ts` `faceRoomAt` |
| Vänsterklick i 3D: vet sida och läge längs väggen, men sparar bara väggens id | luckan | `ThreeDFloorPlan.tsx` `onClick={(side, t, adding) => … selectShape(wall.id)}` |
| Markerad vägg tonas blå på alla sex ytor | luckan | `3d/scene/WallMesh.tsx` (`all = [selected × 6]`) |
| Raden vid klicket: Vägg · Längd · Tjocklek · Höjd, ingen kulör, inget rum | luckan | `3d/scene/SelectionRow3D.tsx` |

Carl har alltså rätt på båda punkterna: det är rätt att väggen är en, och det är fel att allt lyser. Felet är inte att
väggen är hel utan att en och samma blå ton får betyda två saker: "det här flyttas" och "det här målas".

## 2. Domen

**D1. En vägg, ett grepp. Ingen ändring.** Väggen längs korridoren är en vägg med en längd, en tjocklek och en höjd
(väggmodellen 27 okt: balken i ett T delas inte). Tre bitar skulle ge tre saker att flytta, tre höjder att hålla lika
och en skarv som "Se över ritningen" sedan föreslår ihopslagen. Appen delar aldrig väggen för färgens skull.

**D2. Markeringen skiljer på väggen och ytan.** Ett klick markerar väggen som förut, men ritar två saker:
väggens kontur som hårfin linje runt hela väggen (det som flyttas och raderas), och markeringens ton bara på den del av
den klickade sidan som hör till rummet där klicket landade (det som målas). Övriga rum längs väggen och väggens andra
sida behåller sin egen kulör. Från korridoren är delen hela sidan; från sovrum 1 är den 2 689 mm.
Det här är regeln från 3 dec ("klick markerar saken, ett klick till går in till delen") med ett undantag som följer av
3D: klicket landar alltid på en yta, så delen är känd redan vid första klicket och behöver inget andra.

**D3. Raden säger ytan och bär kulören.** Efter Längd · Tjocklek · Höjd får raden en grupp till:
"mot Sovrum 1 · 2 689 mm" och en kulörruta. Rutan öppnar samma kulörval som högerklicket och skriver samma ställe
(`paintWallSide` med rummets id). Det är regeln från 4 nov ("varje rums avsnitt säger sin del") flyttad dit handen är.
Väggens längd står kvar utan rumsnamn. En vägg utan rum på den sidan (fasadens utsida) får ingen grupp.

**D4. Frågan efteråt är den som finns.** Efter första kulören: "Samma på resten av Sovrum 1?" (hela rummet målas med
frågan, 6 dec). Ingen ny fråga om de andra rummen längs väggen: de är andra rum, och vill man ha samma kulör där
frågar "Samma i N andra rum?" (8 dec) redan när valet görs för rummet.

**D5. Samma i väggvyn och planen, i den mån de behöver det.** Väggvyn visar redan ett rums sida, så där är ytan given.
Planens rad säger redan "går mot Kök och Badrum"; den får ingen ton på ytan (planen ritar inte ytor) och lämnas.

**D6. "Dela väggen här" är fortfarande användarens verktyg** när bitarna verkligen ska bli olika väggar (annan
tjocklek eller höjd). Det nämns inte i samband med kulör.

**D7. Tonen följer klicket, inte kameran (Carls följdfråga 9 dec).** Klick från korridoren: hela korridorsidan tonad.
Klick inifrån sovrum 1: bara sovrum 1:s del tonad. Vrider man sedan vyn till andra sidan syns konturen runt väggen men
ingen ton där, för den sidan är inte vald. Ett nytt klick på den sidan flyttar tonen dit.

**D8. Dubbelklick på en vägg öppnar Väggdetaljer, också i 3D (rättar 2 dec).** I dag centrerar dubbelklicket vyn på en
vägg men öppnar Detaljer på golv och saker; Carl dubbelklickade 9 dec och väntade sig Detaljer (sedd). Regeln
"Dubbelklick betyder Detaljer i alla vyer" (30 nov) gäller utan undantag. Panelen öppnas på den klickade sidan och
rummet (`setWallDetailsId(wall.id, side, roomId)` finns). Att titta närmare finns kvar som "Titta närmare" i menyn.
Raden vid klicket får också "Detaljer", som planens rad har.

**D9. Golvlisten nås från väggen, hör till rummet, och frågan är den som finns.** Högerklick på en väggyta får raden
"Golvlist i Sovrum 1 ›" (samma val som i Väggdetaljer och Rumsdetaljer, en mekanism). Valet skrivs på rummet, och
följs av frågan från 8 dec: "Samma i 5 andra rum? Ja · Välj…". Ja = alla rum, Välj… = flera, inget svar = bara detta.
Våtrum står utanför frågan. "Ingen golvlist längs den här väggen" är väggytans eget val och ställer ingen fråga.
Mönstret gäller allt som hör till rummet men syns på väggen (golvlist, taklinje, kulör): raden bär rummets namn.

**D10. Frågan om fler är en stege, beskriven en gång per egenskap (Carl 9 dec: golvlisten var bara ett exempel).**
Varje egenskap som brukar delas säger på ett ställe hur långt den brukar gå: ytan → resten av rummet → andra rum.
Efter ett val ställs EN fråga, nästa steg på stegen, med samma tre svar överallt: Ja · Välj… · (inget svar = bara här).
Efter Ja kommer nästa steg, om det finns ett. Samma fråga oavsett väg in (högerklick, raden, Detaljer), för att
frågan hör till egenskapen och inte till panelen. Rumstypen avgör vilka rum som står utanför (våtrum för golvlist och
väggfärg, bara kök för handtag).

| Egenskap | Bor på | Stegen |
|---|---|---|
| Väggfärg | rummets del av väggsidan | resten av rummet → andra rum |
| Kakel, panel (band) | rummets del av väggsidan | resten av rummet |
| Golvlist, taklinje, takfärg, golv | rummet | andra rum |
| Foder, dörrblad, trycke | öppningen | rummets andra dörrar → alla dörrar |
| Handtag, sockel, front | skåpet | raden → rummets skåp |
| Uttagens höjd och sort | uttaget | rummets uttag → alla rum |

I dag finns två mekanismer: `utils/siblings.ts` ("Samma i resten av rummet?", allmän) och frågan från hela bostaden
(egna texter för golvlist och taklinje). De blir en: tabellen ovan som data (`spreadOf`, som `measuresOf` för mått), en
komponent som ritar frågan, och ett test som kräver frågan för varje rad i tabellen på varje väg in. En ny egenskap
får frågan genom en rad i tabellen, aldrig genom en ny dialog.

## 3. Bygget (arbetshästen, efter Carls ja)

1. Spara sida och läge med markeringen: ett fält i uiStore (`wallFaceAt: { wallId, side, t } | null`), sätts i
   vänsterklicket i `ThreeDFloorPlan.tsx`, nollas när markeringen byts. Shift-klick och dubbelklick som i dag.
2. `WallMesh.tsx`: markerad vägg ritas med egen kulör, kontur som hårlinje, och tonen på delen ur `faceRooms`
   (sidan delas i scenen redan när `byRoom` finns; den markerade väggen delas alltid).
3. `SelectionRow3D.tsx`: gruppen "mot <rum> · <mm>" och kulörrutan (`PaintSwatches`, `paintWallSide`), genom
   `menuSpec` så raden beskrivs en gång.
4. Test: enhetstest för delen ur klicket (tre rum längs en sida, klick i varje); e2e med riktig mus: klick i
   sovrum 2, kulör i raden, de andra rummens `byRoom` orörda. Sedan blind granskning med Measure-meningen.
5. D8: dubbelklicket i `ThreeDFloorPlan.tsx` öppnar Väggdetaljer, e2e som väntar sig centrering rättas (grep först).
   D9: raden `skirting` i `menuSpec` för `wall`, ritad med `WallSkirtingRow`:s val och frågan från hela bostaden.
6. D10 är ett eget bygge efter 1–5 (eget kort): `spreadOf`-tabellen, en frågekomponent, testet. Väggfärg och golvlist först.
7. Stopp för Carls prov på localhost:5002 före full svit. Litet bygge, ingen ny uppbyggnad av vyn: ingen canvas först.

Rör inte: `wallSides.ts` (datan räcker), väggmodellen, importen.
