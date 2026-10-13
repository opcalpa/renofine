# Planeraren som satsning — beslut 2026-10-13

*Beslutat av Carl 2026-10-13 på omdömesmodellens förslag, efter fem dagars bygge
(103 av 108 commits 7–12 okt rörde planeraren). Den här filen ersätter två
tidigare ställningstaganden och gäller före dem:*

- *Minnet `reference_floorplanner_strategy` (juni 2026): "planeraren är en feature,
  inte kärnvärdet; jaga aldrig fotoreal-3D". Första halvan är upphävd, andra
  halvan står kvar (se "Vad vi inte bygger").*
- *`docs/vitamin-eller-smartstillande-2026-08.md`, raden "Planritning / canvas =
  Vitamin, utvecklas inte vidare förrän någon betalar". Upphävd. Etiketten var
  rätt mätt mot augusti-koden; satsningen som gjorts sedan dess är ett medvetet
  val, inte drift.*

---

## Beslutet

Planeraren är en av Renofines bärande satsningar, på samma nivå som
kvittotolkningen. Den byggs vidare med tre pelare i balans (smart, basal,
visuell, se CLAUDE.md) och med samma krav som resten av appen: löften som
testas, inget fult på ritytan, ett ångra-steg per handling.

Skälet är inte att 3D säljer möbler (det gör det inte för oss). Skälet är att
en ritning som blir ett projekt är dörren in för hemägaren utan arkitekt och
grunden för det proffsen faktiskt saknar: att ritningen ger något ifrån sig,
en materiallista, en offert, ett kund-ja.

## Vad proffsen kallar "kan inte leva utan" (och vad vi vet)

Webbsvepet 2026-10-12 nådde inte Reddit, Houzz eller Capterra, så underlaget
är tunt. Det som hade belägg (SketchUp-forumet, Software Advice-recensioner):

1. Funktionen som kallas "den bästa" är den som **producerar något ur
   ritningen**: kaplista, materiallista, offert. Inte finare ritning.
2. Vanligaste klagomålen: brant inlärning, rendering bakom betalvägg, begränsad
   katalog, "kan inte ändra flera väggar samtidigt".
3. 3D för kunden: "kunder kan inte läsa planer; 3D ger dem en riktig känsla".

Slutsats: justering, snäpp och flermarkering är pelare-basal, de hindrar folk
från att lämna men får ingen att byta. Det som får en firma att byta är
**ritning → materiallista → offert → kundens ja**. Det är också vad
juni-strategin sa att planeraren ska mata (mått in i estimeringen), och det
hänger ihop med första painkillern (gjort men aldrig fakturerat).

**Öppen fråga som inte får gissas i kod:** vilka dagliga funktioner proffsen
värderar högst. Den besvaras av fem samtal med köks-/badrumsfirmor med
planeraren som demo, enligt `docs/intervjukit-2026-08.md`. Inga feature-kort
ur gissningar; bara `user-research`-kort.

### Ändring 2026-10-13 em (Carl): funktion före samtal, för planeraren

Carl: inga samtal med firmor förrän planeraren är top notch, "annars kommer de aldrig byta från
nuvarande lösningar". De fem samtalen (`user-research-planner-pros-five-calls`) är parkerade tills
Carl säger till. Det ändrar augustihållningen "samtal före kod" (`feedback_thor_user_research_first`)
**för planeraren**: här styr i stället facit, alltså Jossis riktiga blad (`elevation-parity-jossi-kitchen-bathroom`),
som mått på "top notch". För resten av appen gäller samtal före kod som förut. 3D-känslan är också
parkerad tills plan och väggvy (2D) sitter.

## Vad vi inte bygger

Möbelkatalog i 3D, fotorealistisk renderare, foto-texturer, renderingskrediter.
Det är HomeByMes och Planner 5D:s affär och deras näst vanligaste klagomål.
"Känsla för rummet" byggs med det vi redan har: ljus, tak, ögonhöjd och
grammatikens fronter i 3D.

## Ordningen (beslutad)

1. **Kvalitetssäkring först** (arbetshästen, ~2 dagar). 3D har noll e2e-täckning
   (Playwrights Chrome saknar WebGL, lösning: mjukvaru-GL), import-kärnorna
   `src/lib/rasterPlan` och `vectorPlan` saknar enhetstester (repot saknar
   vitest), `planner-last-save-wins-across-sessions` är det enda öppna kortet
   som rör det löfte användaren litar på ("din ritning sparas"), och
   `sv.json:1755` påstår "realistisk visualisering" som 3D inte levererar.
   Två kända flakes (`planner-opening-details`, zoom-testet).
2. **Visuellt** (~3 dagar): dagsljus genom fönstren från rätt väderstreck,
   tak och ögonhöjd som standard i ett rum, sedan grammatikens fronter
   (dörrar, handtag, bänkskiva) på lådorna i 3D. Senare: en 3D-ögonblicksbild
   kunden kan öppna (Kundvy).
3. **Proffsens funktioner**: fem samtal. Under tiden verifieras om planeraren
   matar SmartEstimate i dag (kodläst, inte antaget).

## Eval-grind för pelare-visuell

Varje visuell ändring döms i ett fast rum (Köket, Furusundsgatan 14) från tre
kamerapositioner, före och efter, sparat i
`~/PA/Documents/Projekt/Renofine/Design/Granskning/`, bedömt av Carl.
"Done" på ett visuellt kort mäts mot känslan i bilden, inte mot att koden
ritar rätt. Det är därför 0 av 46 öppna planerarkort i dag är pelare-visuell
fast känslan saknas: allt visuellt mättes mot ritningen.

## Mätt läge 2026-10-13

- 240 Playwright-test totalt, 78 i planeraren, alla gröna seriellt 2026-10-12.
- 46 öppna planerarkort: 20 basal, 15 smart, 1 visuell, 10 utan pelare.
- 6 TypeScript-fel i `RoomElevationView.tsx` (äldre, orelaterade), 307 i repot.
- Löften utåt om planeraren: en handfull i18n-strängar, inget på startsidan.
