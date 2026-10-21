# Enheterna i en figur: underlag för mm-bytet (granskningens beslut 3, steg 3)

*Arbetshästen, natt 21 okt. Kartläggning som bara läst koden; inget ändrat. Skälet till att steget
inte gjordes i natt: figuren blandar enheter, och ett fält som räknas om fel skriver tyst fel mått i
riktiga ritningar.*

## Läget

- `pixelsPerMm` är i praktiken konstant 0,1 (ingen anropar `setScaleSettings`), så 1 världsenhet = 10 mm.
- `shapeToRow` (`utils/shapeRow.ts`) skriver `schema_version = 1` och lägger allt annat i `shape_data`
  utan omräkning. `shape_data.points` är en kopia av `coordinates` (rum: `{points:[...]}`, dubbelt nästlat).
- Migrationen `20261020220000` säger redan "2 = millimeter, räknas om vid läsning".
- `types.ts` huvudkommentar ("1 px = 1 mm") är fel; `editor/core/units.ts` är auktoriteten.

## Vilka fält som är vad

**VÄRLD (ska ×10 vid version 2):** `coordinates.*` i alla varianter (x1..y2, left/top/width/height,
cx/cy/radius, points[], bezier start/control/end, symbol/text/bild x/y/width/height), `floorZones[].points[]`,
`metadata.placementX/placementY`, `fontSize` (världsrum, inte skalad med ppm).

**MM (lämnas):** `thicknessMM`, `heightMM`, `sides.*.lower.heightMM`, öppningens `metadata.widthMM/heightMM/sillHeightMM`,
`metadata.railingFrom.*`, hela `wallRelative.*`, `dimensions3D.*`, `position3D.z`, `metadata.footprint[]`
(objektlokalt), `customWidthMM/customDepthMM`, `elevationHeight/elevationBottom`, `cornerRadiiMM`,
`boardHoles[].*MM`, `plinthMM`, `pendantMM`, `metadata.depth`, `typicalHeightFromFloor`, `templateInfo.*`.

**Annat (lämnas):** `positionOnWall` (andel 0..1), `strokeWidth` (skärm-px), grader (`rotation`,
`textRotation`, `metadata.rotation`), radianer (`rotation3D`), `area` (m²), opacitet, id:n, antal.

**Oklart, avgörs före bytet:**
1. `position3D.x/y`: deklarerat mm, enda skrivaren (`store.ts` `updateObjectFrom3D`) skriver världsvärden och har
   inga anropare; läsaren (`3d/utils/sceneObjects.ts`) läser mm. Troligen död: ta bort före bytet.
2. `metadata.lengthMM/widthMM/areaMM/radiusMM/perimeterMM` på figurnivå (`utils/geometry.ts`
   `calculateShapeMetadata`): mm-namn med världsvärden, inga anropare. Ta bort före bytet.

## Läsare utanför editorn som måste följa med

| Läsare | Antar | Vid version 2 |
|---|---|---|
| `supabase/functions/get-worker-data/wallRoomResolution.ts` | VÄRLD hårdkodat ("1 unit = 10 mm", sonder 12/30 enheter) | **går sönder**: normalisera rader först |
| `supabase/functions/get-worker-data/index.ts` | världs-punkter och placering, mm för wallRelative | normalisera |
| `src/components/worker/RoomMiniMap.tsx` | världsenheter, bakgrund 10000 brett hårdkodat | normalisera (eller skalfritt) |
| SQL-trigger `sync_room_floor_plan_position` | kopierar `shape_data->'points'` till `rooms.floor_plan_position` | rummen läses i världsenheter av `useRoomForm`, `roomPlacement`, `roomTableSync`, `RoomHeroV2`: triggern måste räkna om eller läsarna normalisera |
| SQL `seed_demo_floor_plan` / `seed_demo_content` | världsgeometri, mm för tjocklek/höjd | sätt `schema_version` 1 uttryckligen (default 1 räcker så länge den inte ändras) |
| `src/services/planInheritance.ts` | kopierar `shape_data` ordagrant; miniatyrer skalfria | kopiera `schema_version` med |
| `src/components/room-instructions/useRoomInstructionsData.ts` | väljer kolumnen `points` som inte finns | **troligen redan trasig**, kolla oberoende av bytet |
| `dataExportService`, `feed/utils`, `roomItemLink`, `worker-ask-question` | ingen geometri | inget |

## Föreslagen ordning (när Carl är vaken)

1. Ta bort de två döda oklara (position3D-skrivaren, `calculateShapeMetadata`).
2. En ren funktion `toMmRow/fromMmRow` med fältlistan ovan + rundturstest över varje nyckel (som `shapeRow.test.ts`).
3. Läs version 2 överallt (klient-loader, `get-worker-data`, minikartan, rumstriggern) FÖRE någon skrivare skriver 2.
   Pusha och låt det ligga ett dygn.
4. Först då: sparningen skriver 2. Kör mot testkontot, jämför mått före/efter på Carls testritning.
5. In-memory-bytet (`mmToWorld` = identitet) är ett eget, senare steg: alla skärmkonstanter `n / zoom` måste
   ses över (faktor 10).

## Läge 21 okt eftermiddag (arbetshästen): steg 1–3 klara, steg 4 väntar

- **Rättelse av "Oklart" 2:** `metadata.lengthMM` på väggar är RIKTIGA millimeter (257 rader i prod; editorn skriver
  dem i `wall.typeLength` och skalningen i `commands.ts`). Fältet hör till MM-listan. Det döda var bara funktionen
  `calculateShapeMetadata`, som är borttagen.
- **Steg 1:** `updateObjectFrom3D`/`updateObjectFrom2D` (inga anropare), `position3D`/`rotation3D` (0 rader i prod),
  `calculateShapeMetadata` och hela `floormap/utils/supabase.ts` (gamla laddaren/sparningen utan plan, inga anropare) borta.
- **Steg 2:** `src/lib/shapeUnits.ts` (`shapeDataInMm`, `shapeDataInWorld`, version 2 = mm) med tvilling
  `supabase/functions/_shared/shapeUnits.ts` (+ `inWorldUnits` för en select). `shapeToRow(…, version)` kan skriva 2;
  `rowToShape` läser båda. Test: `tests/unit/shapeUnits.test.ts` (fält för fält, tvillingen, rundtur v1 = v2) och
  `shapeRow.test.ts` (varje nyckel genom version 2).
- **Steg 3, läsarna:** planladdaren (`rowToShape`), `planInheritance` (kopian behåller sin version, miniatyrerna
  normaliseras), `get-worker-data` (alla tre hämtningarna, deployad 21 okt; minikartan och väggupplösningen får världsenheter
  därifrån), rumstriggern (`20261021140000`, pushad: version 2-punkter delas med 10 in i `rooms.floor_plan_position`,
  provad på en riktig rad i rullad transaktion). Seed-funktionerna skriver version 1 (standardvärdet) och påverkas inte.
- **Steg 4 (kvar):** sätt `SHAPE_SCHEMA_VERSION = MM_SCHEMA` i `shapeRow.ts`. Tidigast ett dygn efter att klienten med
  läsarna är pushad och ute på Cloudflare (en öppen flik med gammal kod läser annars en mm-rad som världsenheter, ×10).
  Planen sparar bara ändrade figurer, så en plan blir blandad 1/2 en tid; alla läsare tar det per rad.

## Steg 4 klart 21 okt kväll (Carl: "push, fixa sedan steg 4")

- Läsarna pushades först (9224def3, Cloudflare grön), sedan skriver `shapeToRow` version 2. Carl valde att inte vänta
  ett dygn. Det som skyddar mot en gammal öppen flik: `20261021160000` vägrar skriva om en mm-rad som version 1, så den
  gamla flikens sparning nekas ("Inte sparat") i stället för att göra en tio gånger för stor figur permanent.
- Millimetrarna sparas med fyra decimaler, så en rad som sparas igen blir exakt samma tal (ingen drift i sista decimalen).
- Provat mot s2hemagare (acceptanstest 8 + 12): 11 rader i version 2, rummens punkter i mm (5275) och
  `rooms.floor_plan_position` i världsenheter (527,5), allt tillbaka efter omladdning. Golden 47/47.
- Kvar (eget steg 5): in-memory-bytet (`mmToWorld` = identitet), som kräver att alla `n / zoom` ses över.
  Befintliga version 1-rader blir version 2 först när figuren ändras; ingen massmigrering behövs.
