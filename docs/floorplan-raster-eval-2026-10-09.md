# Rastervägen mätt mot tre testfall (2026-10-09)

Vägen: Underlag → ladda upp bild → "Rita av lagret (stegvis)" → `traceLayer.ts` → edge-funktionen `process-floorplan` → rimlighetsspärren (`planPlausibility.ts`) → `TraceLayerPanel`.
Exakt 3 betalda modellanrop, ett per fall, inget omförsök. Rådata, panelens text, skärmdumpar och poängtabeller ligger i
`~/PA/Documents/Projekt/Renofine/Floorplan-natt-2026-10-09/raster-eval/` (B1-…, B3-…, C-…).

## Uppmätt

### B1, mäklarplan 2 rok utan mått (648×814 px)

| | Facit | Modell | Spärr | Efter mått |
|---|---|---|---|---|
| Rum | 6 + balkong | 8 (Kök och Matplats som två rum) | AVVISAD (`identical-rooms`) | ej nått |
| Namn | 7 | 7 av 7 lästa | | |
| Grannskap | 7 | 3 av 7 rätt (Badrum, Entré/hall, Kök/matplats, Balkong fel placerade) | | |
| Skala | ingen i bilden, får ej gissas | ingen tyst gissning: inget lades in | | |

Alla koordinater ligger på ett 50-px-raster. Spärren fångade det, men på en tillfällighet (tre rum råkade bli 150×200 px).

### B3, entréplan med tryckta mått (1290×1460 px)

| Rum | Facit (b×h m) | Modell, gissad skala | Efter ett mått (Vardagsrum b = 3,60) | ±10 % |
|---|---|---|---|---|
| Vardagsrum | 3,60 × 5,00 | 2,74 × 1,64 | 3,60 (ref) × 2,16 | ref / nej |
| Matsal | 3,60 × 3,80 | 2,74 × 2,19 | 3,60 × 2,88 | ja / nej |
| Kök | 3,50 × 2,80 | 2,19 × 1,64 | 2,88 × 2,16 | nej / nej |
| Sovrum | 3,50 × 2,90 | 1,64 × 2,19 | 2,16 × 2,88 | nej / ja |
| WC | 1,40 × 1,00 | 3,29 × 2,19 | 4,32 × 2,88 | nej / nej |
| Hall, bredd | 1,00 | 2,19 | 2,88 | nej |

Spärr: GODKÄND. 2 av 10 oberoende mått inom ±10 %, och båda är sammanträffanden: svaret är ett 3×3-rutnät i jämna hundratal px (100…1200) som inte ligger på ritningens väggar (se `B3-03-avritat.png`). Sovrum hamnar på fel sida, WC blir planens största rum. Panelen visade "≈" och erbjöd "Ange ett mått", så skalan gissades inte i tysthet.

### C, Fall A som rasterbild (`plan_grid.png`, 2034×1458 px)

| | Facit | Modell | Spärr | Efter ett mått (Rum 1 bredd 1975 mm) |
|---|---|---|---|---|
| Rum | 9 | 2 (RUM 1, KÖK) | GODKÄND | 2 |
| Rum 1 | 5,41 m² | 3,87 m² | | 3,90 m² (−28 %) |
| Kök/vardagsrum | 43,7 m² | 5,42 m² | | 5,46 m² (−88 %) |
| Övriga 7 rum | 49,3 m² | saknas | | saknas |
| Inom ±10 % | | | | 0 av 9 |

Väggarna är tre rektanglar på 100-px-raster. Spärren släppte igenom därför att totalytan vid gissad skala bara var 9,3 m² (regeln "för få rum" kräver mer än 30 m²), och spärren körs inte om efter "Ange ett mått".
Mått-steget kördes på en uppspelning av samma modellsvar (dev-servern laddade om sidan efter det skarpa anropet). Siffrorna före måttet var identiska i båda körningarna.

### Två appfel som syntes på vägen (inte modellens)

1. **Väggsteget skriver om redan inlagda rum.** C: RUM 1 3,87 → 1,24 m² (= en inre väggslinga), KÖK 5,42 → 9,28 m² (= hela ytterkonturen), plus ett extra "Rum 13" 0,62 m². B3: "WC" fick ytterkonturens polygon, 29,74 m². Resultatet på canvasen blir alltså sämre än modellens eget svar. Orsaken är inte utredd.
2. **Spärren bedömer i gissad skala och körs inte om.** C passerade på att 9 rum i en 93 m²-plan såg ut som en 9 m²-plan med 2 rum.

### Modell och upplösning, verifierat i koden

- `supabase/functions/process-floorplan/index.ts` anropar OpenAI `gpt-4o` via chat completions, `detail: 'high'`, `temperature 0.1`, `max_tokens 16384`. Den driftsatta versionen (v11) är identisk med repot (kontrollerat 2026-10-09).
- Klienten (`traceLayer.ts` `fitForVision`) skickar bilden i egen upplösning och krymper bara över 6000 px långsida eller 14 MB. Inget av testfallen krymptes (B1 648×814, B3 1290×1460, C 2034×1458 skickades orörda).
- Bilden märks alltid `data:image/png` även när klienten har gjort om den till JPEG.
- Systemprompten har ett exempel med koordinater på jämna hundratal (100, 300, 400). Svaren i B3 och C ligger på exakt sådana hundratal.

## Bedömning

- **Svaret är en schablon, inte en avläsning.** Tre av tre fall (och B2 i går) ger rektanglar på ett jämnt raster. Modellen läser texten i bilden (namnen var rätt i B1 och B3) men inte geometrin. Att exemplet i prompten har samma hundratal är troligen en del av förklaringen, men det är inte testat.
- **Upplösningen förklarar inte allt.** Enligt OpenAI:s dokumentation skalar `detail: high` ner bilden till högst 2048 px och sedan kortsidan till 768 px innan modellen ser den. För B1 (648 px bred) gör det ingen skillnad, och B1 blev ändå ett raster. Låg upplösning gör det sämre för stora ark (C sågs som cirka 1071×768), men det är inte huvudfelet.
- **För Carls mål "handskiss fotad med mobilen → plan"**: dagens väg levererar inte det. På rena, tryckta mäklarplaner gav den rätt namn men fel geometri, och en handskiss i mobilfoto är svårare (perspektiv, skuggor, ojämna linjer). Det som fungerar är vägen runt modellen: användaren ritar eller anger mått, appen skalar om.
- **Spärren är nödvändig men fångar bara en del.** Den fångade 1 av 3 schabloner.

## Ärliga alternativ (ej testade)

| Alternativ | Vad det kostar | Vad det löser | Risk |
|---|---|---|---|
| Kakelindelning (dela arket i rutor, ett anrop per ruta) | flera betalda anrop per ark, plus sömmar att foga ihop | mer pixlar per vägg | löser inte schablonbeteendet, som syntes även på en liten bild (B1) |
| En modell som läser högre upplösning | byte av leverantör eller modell i edge-funktionen, nytt eval | mindre upplösningsförlust | okänt om geometrin blir avläst i stället för gissad; måste mätas mot samma tre fall |
| Klassisk linjedetektering i webbläsaren för tryckta planer | eget bygge (tröskling, Hough eller liknande, slutna slingor till rum), inga anrop | exakt geometri på rena tryckta planer; samma princip som vektorvägen | klarar dåligt foton och handskisser; text och möbler stör |
| Modellen som namnsättare ovanpå | ett billigt anrop: "vilket namn står i den här ytan?" | utnyttjar det modellen faktiskt klarade (namnen) | kräver att geometrin kommer från något annat (linjedetektering eller användaren) |

Två saker oavsett väg: ta bort hundratalsexemplet ur prompten och mät igen, och kör spärren på nytt efter "Ange ett mått".

## Testprojektet

Testprojektet `39fcba06…` hade 67 former före och 67 efter, kontrollerat genom omladdning i en ny flik. Under körningen sparades 16 former (C-lagret med avritning) till databasen en kort stund, när en avbruten CDP-anslutning tog bort skrivspärren. De raderades med `shape.delete`, och efter autosparning och omladdning var antalet 67 igen. De tre uppladdade bilderna ligger kvar i projektets lagring, men inget lager pekar på dem.
