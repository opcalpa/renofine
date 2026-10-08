# Ritningen som blir ett hem — byggplan och testkontrakt (2026-10-08)

Mål (Carls /Goal): det ska vara enkelt att importera en befintlig plan som
översätts till vårt verktyg, se den i 2D, väggvy och 3D, och snabbt laborera
med material, dörrar och fönster, så att man kan testa idéer i sitt eget hem
eller i ett objekt man tittar på (t.ex. en skärmdump från en Hemnet-annons).

Avgränsning (beslutad 2026-10-08): ingen video/foto → 3D-scan, ingen
möbelkatalog i 3D, ingen fotorealism. Målet är "ritningen som blir ett
projekt", inte ett roligare Planner 5D.

## Vad testet 2026-10-08 visade (Furusundsgatan 14, arkitektens Layout rev A)

- **Vektor-PDF → geometri för hand** (Python, `~/PA/Documents/Projekt/Renofine/Floorplan-vektor-2026-10-08/`):
  87,5 m², 10 rum, skalsäkert (vitvaror 600 mm, väggar 180 mm, badrum ~28 kvm
  golv+vägg mot profilens ~30). 2D ✅, väggvy ✅, 3D ✅ efter fix `a0e50a03`
  (golven speglades mot väggarna).
- **Appens egen väg** (Underlag → Kalibrera → Rita av lagret), körd av en agent:
  kalibrering 0,1 % fel ✅. Avritning: **skräp** — fyra identiska kvadrater,
  arkets ram som "Vardagsrum" 171 m², 6 av 10 rum saknas. Orsak: A1-arket
  rastreras till 1600×1130 px (~10 mm/px), väggarna blir 1–2 px, gpt-4o
  hittar på en schablon och ingen spärr märker det.
- **Skalstocken på ritningen är felmärkt** ("1 m" är ritad som 2 m). Den som
  kalibrerar mot den får allt 50 % för litet. Rimlighet räcker inte som facit.

## Facit (ground truth)

Fall A, Furusundsgatan 14 (vektor, 1:20, A1) — invändiga mått i mm, ur vektorerna:

| Rum | B × H | m² |
|---|---|---|
| Rum 1 | 1975 × 2739 | 5,4 |
| Rum 2 | 3590 × 2731 | 9,8 |
| Rum 3 | 2080 × 2766 | 5,8 |
| Vardagsrum | L-form, 6612 × 4964 | 30,5 |
| Kök | 5708 × 1812 | 10,3 |
| Korridor | L-form, 7500 × 2100 | 9,2 |
| Hall 2 | 1653 × 3229 | 5,3 |
| Badrum | 2775 × 1539 | 4,3 |
| WC | 881 × 1392 | 1,2 |
| Hall 1 | L-form, 3374 × 2230 | 5,7 |
| **Totalt** | | **87,5** |

Polygoner i mm: `geom.json` i mappen ovan. Rumshöjd 2 700. Ytterväggar 180.

Fall B, Hemnet-skärmdump (raster, lågupplöst, med tryckta rumsmått eller
boarea): väljs av testagenten från en annons med tryckta mått. Facit = de
tryckta måtten + angiven boarea. (Carls egna Hemnet-bilder ligger i
`~/PA/Documents/Boende/Furusundsgatan 14/Bilder/Original/`.)

Fall C, handskiss/foto av en utskriven plan: facit = fall A:s mått (fota
plan_grid.png eller PDF:en på skärm).

## Eval-trappan (maskinen dömer nivå 1–2, Carl nivå 3–4)

| Nivå | Kriterium | Dömer |
|---|---|---|
| 1 | Rätt antal rum. Varje rum ±10 % area, totalt ±5 %. Inga två rum med identisk geometri (schablon). Inget rum större än 60 % av arket. | maskin |
| 2 | 2D, väggvy och 3D renderar utan fel; 3D ramar in hela planen vid öppning; golv ligger inom sina väggar (skärmdumps-diff). Dörrar/fönster ur ritningen syns i alla tre vyer. | maskin + Carl veckovis |
| 3 | Ett rum får golvmaterial och väggfärg på under 30 s från planvyn, och det syns i 3D. Dörr/fönster går att lägga till på under 30 s. | Carl |
| 4 | "Speglar den mitt hem?" | Carl, sedan intervjuer |

## Byggordning (arbetshästen, en skiva i taget, nivå 1-evalet körs efter varje)

1. **Vektor-PDF → väggar/rum direkt** (ny väg i Underlag-menyn: "Läs väggar ur
   PDF"). pdf.js ger vektorbanorna i webbläsaren (`page.getOperatorList()`),
   ingen edge-funktion behövs. Skala ur sidstorlek + angiven skala (1:20,
   1:50, 1:100 — fråga användaren, föreslå den som ger 600 mm-moduler).
   Rumsdetektion: slutna rektilinjära ytor ur linjenätet (samma princip som
   `build.py`, men utan handavläsning). Det här är den väg varje arkitekt-
   och BRF-ritning tar. Ingen AI.
2. **Raster: upplösning + rimlighetsspärr.** Rastrera till ≥ 4000 px på
   längsta sidan (eller tile:a), och innan "Add them?" visas: avvisa svar
   med identiska rum i rad, rum > 60 % av arket, färre än 3 rum på en plan
   > 30 m². Säg "Jag kunde inte läsa planen" i stället för att gissa.
3. **Avritningspanelen:** "Name Room"-dialogen får inte öppnas medan panelen
   är öppen. Okalibrerat lager varnar oavsett startbredd (inte bara 10 000).
4. **3D:** kameran ramar in planens bbox vid öppning (fit-to-bounds), och vid
   planbyte. Golvfärg/material från rummets `floor_spec`/`color`, väggfärg
   från `wall_spec`. Dörrar/fönster ur `door_line`/`window_line` syns som
   öppningar i väggarna (OpeningMesh finns).
5. **Material snabbt:** från planvyn, markera rum → "Golv" / "Väggar" →
   välj ur en kort lista (parkett, klinker, mosaik, målat, kakel) → 3D
   uppdateras. Inga dialoger med 9 fält.
6. **i18n:** svenska i hela planritaren (testkontot visade engelska).

## Loopen "som en mänsklig användare"

Två agenter per varv, båda på arbetshästen:

- **Kritikern** får bara det en användare har: en fil (A, B eller C), appen i
  Chrome (debug-port 9002, återanvänd fliken), och uppdraget "rita upp det
  här hemmet och gör vardagsrummet till parkett med en ny dörr". Den skriver
  en rapport i fast format: steg · gick det · hur lång tid · vad jag inte
  förstod · skärmdump. Den får inte läsa källkod före testet.
- **Fixaren** läser rapporten + facit, bygger nästa skiva, kör nivå 1-evalet
  (skript mot `floor_map_shapes` vs `geom.json`) och e2e, committar bakom
  eval-grind (SIL-regeln: bygg + klara tröskeln → commit, annars block).

Kadens: ett varv per skiva. Carl tittar på nivå 2–3 veckovis. Cowork-loopen
(Drive-inbox) kan ta kritikerrollen när vakten är omskriven till Drive — kräver
Carls ja till Cowork, inte live i dag.

Rapporter och skärmdumpar sparas i
`~/PA/Documents/Projekt/Renofine/Floorplan-vektor-2026-10-08/` (eller ny
datummapp per varv), aldrig bara i scratchpaden.
