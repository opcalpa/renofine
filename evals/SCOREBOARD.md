# Resultattavla: bildvägen (mäklarbild → rum, dörrar, fönster)

En rad per körning och korpus. Kör om efter varje regeländring i `src/lib/rasterPlan/` och lägg en ny rad
överst; skriv aldrig över en gammal. Kortet `picture-import-held-out-scoreboard-2026-10-19` i BACKLOG.md
beskriver processen (held-out först, rotation, trösklar med bildnamn).

Korpus:
- **dev**: Killinge ×3 (`Mäklarbilder/Killinge *.png`, frön `evals/corpus/maklarbilder-seeds.json`). Reglerna är byggda mot den.
- **dev** sedan 19 okt sent även ho02, ho03, ho06, ho10 (en per stil, roterade; frön `evals/corpus/dev-seeds.json`).
- **dev** sedan 25 okt även `Mäklarbilder/Treor 3 rok.png` (Carls trea, ihåliga väggar, inredning i samma tunna linje; facit med storleksförhållanden, hall, öppen yta, inredning och uppmätt skala). Evalet skriver `form:` och `SHAPE|` för bilder vars facit har `ratios`/`hall`/`openPlan`/`mmPerPx`.
- **held-out**: ho01, ho04, ho05, ho07, ho08, ho09, ho11, ho12 (ursprungligen ho01–ho12) (`~/PA/Documents/Projekt/Renofine/Eval/Mäklarbilder held-out/`, källor i `KALLOR.txt`,
  frön `evals/corpus/heldout-seeds.json`, modellens dörr-/fönsterrutor `evals/corpus/openings-asked.json`). Tre mäklarstilar plus en 3D-rendering. Ingen av dem har m² utskrivet.
- facit: `evals/corpus/picture-facit.json` (rum, dörrar, fönster, trappa, murstock; held-out-poster bär `heldOut: true`).

Kommando (gratis med sparade frön; `--ask --pixels` läser namnen på nytt för ca 3 öre per bild):

    npx tsx evals/run-picture-import.mjs <bilder…> --seeds evals/corpus/heldout-seeds.json

Mått:
- **namn**: facitnamn som finns bland de lästa rummen (gammalt mått, räknar inte dubbletter).
- **rum, form**: rum vars polygon fyller sina väggar utan att rinna in i grannen, bedömt för ögat på överlägget.
  Skriptets räknade "rum" säger bara att namnet kom med.
- **dörrar / fönster**: antal öppningar av slaget, högst facit per bild. Antal, inte plats: en dörr på fel ställe
  räknas som rätt. På planer som ritar dörrar utan dörrblad (ho09–ho12) räknas dörr + passage mot facits dörröppningar.
- **murstock**: svart block (`solidBlocks`) på bilder vars facit har en.
- **skala**: hur många bilder som fick sin skala ur något annat än en gissning.

| datum | commit | korpus | bilder | namn | rum, form | skräprum | dörrar | fönster | murstock | skala ej gissad |
|---|---|---|---|---|---|---|---|---|---|---|
| 2026-12-12 | **rummen slutar vid sina väggar** (Gotlandsgatan via länken, Carl 11 dec): en ruta som mest är fylld vägg är ingen rumsyta och ingen ficka (`cells.ts`); två rum som möts på öppet golv förbi en öppning mellan två väggändar möts i väggens linje, och linjen blir ett snitt (`doorGaps.ts` `meetAtWallEnds`); ett hem utan väg ut får hallens enda dörrbreda fönster som ytterdörr (`entrance.ts`). Nytt mått i evalet: `WALLIN` = fylld vägg innanför rummens konturer, m² | alla 12 + Killinge ×3 + Treor + Gotlandsgatan 71 (ny, frön `annonser-seeds.json`), appens väg (`--openings`) | 17 | 122/125 | **vägg i rum 18,9 → 8,5 m²**, 10 bilder bättre, 7 lika, 0 sämre (Gotlandsgatan 3,2 → 0,4; ho08 2,1 → 0,2; ho12 3,4 → 1,2); ho01 Vardagsrum får sin L-form, Kök + Matplats 13,4 m² | 1 | 72/88 (var 73: dörren 11 px innanför ett fönster på ho12 och passagen i ytterväggen på ho11 var nischfelet) ; Gotlandsgatan: entrén dörr, köksdörren i fönstret borta | 75/94 oförändrat; ±2 på 9/12 (var 10: ho06 tappar ett "fönster" som låg i innerväggen kök/vardagsrum) | 1/5 | 1/17 |
| 2026-10-27 | **den ihåliga öppna spisen** (`pictureFixtures.ts` `hearths`): en ram vars insida är en fylld rektangel mot ena sidan och två lika trapetser (eldstaden i perspektiv) blir en murstock i rummet runt den, också när de ihåliga väggarna svalt den så att den ligger i inget rum | samma 16, appens väg | 16 | (oförändrat) | Treor form 9/9 (oförändrat), inredning **11/11** (var 10/11) | 0 | (oförändrat) | (oförändrat) | (oförändrat: kolumnen räknar svarta block) | 0/16 |
| 2026-10-26 | **balkongens fasad** (hålet vid balkongen): på en läst bild är kanten mellan balkong och inomhusrum alltid en fasadvägg, på linjen bilden ritar längs balkongen och så djup som rummen lämnar (`balconyFacade.ts`); sträckan där rummets sida av väggen saknar linje är balkongdörren, bara när balkongen saknar dörr och i det som återstår när andra hål skurits bort; ett hack grundare än en fasad i balkongens kontur slätas ut. Evalet skickar nu balkongerna som appen gör | samma 16, appens väg | 16 | 115/117 + 8/8 | Treor **form 9/9, 0 tunna gränser**, fasaden hel utan vitt, balkongdörren ≈ 0,8 m där den är ritad (även i appen, som läser bilden mindre); ho01 uteplatsens fasad en vägg med fönstret i (tunna gränser 1 → 0); ho04 balkongfasaden en vägg | 0 | 72/88, ±1 på 6/12 (oförändrat) | 76/94, ±2 på 10/12 (Treor 5 → 6: det lilla fönstret i fasaden ovanför balkongen) | 1/5 | 0/16 |
| 2026-10-26 | **öppningarna och inredningen i Treor** (blind granskning 25 okt): en dörrbred öppning i väggen som modellen inte såg läggs in där den är enda vägen mellan två inomhusrum (dörr in i sovrum/bad/WC/tvätt/förråd, annars öppning; aldrig mot balkong/uteplats/veranda), en modelldörr avklippt vid en väggände tar öppningens linje, en dörrlåda längre än 1,8 m längs väggen är ingen dörr; en ruta som till hälften är utsida bakom en vägg får ett snitt (fasadens steg); köket slås ihop med vardagsrummet bara när det är öppet längs minst två sidor (Carl 26 okt); WC, dusch, spis (grå häll), kyl/frys (K/F) | samma 16, appens väg | 16 | 115/117 + 8/8 | Treor **form 9/9, 0 tunna gränser**, inredning **10/11** (var 7/11), gången in i köket en öppning, badet en dörr, köket följer fasadens steg; ho12 förrådet, kallförrådet, pannrummet och tvättstugan får sina dörrar; ho09 hall–vardagsrum en öppning; ho01 Kpr–Kök en öppning | 0 | **72/88, ±1 på 6/12** (var 71, 6/12; ho10 12→11, ho12 8→11, ho02 7→9, ho03 6→5) | **76/94, ±2 på 10/12** (oförändrat) | 1/5 | 0/16 |
| 2026-10-25 | **bara mäklarbilder (PNG) läses väggar-först** (`thinPen`; en PDF läses som ritad, Lazuli-fixturen tappade annars sitt kök); första varvet med alla dörröppningar stängda ger vilka tunna linjer som skiljer två namngivna rum (bara raka linjer, inte ramar), andra varvet släpper resten; en ihålig vägg måste ha två raka, obrutna linjer (text och garderobsrader fylls inte); sovrum, bad, förråd slås aldrig ihop med öppen yta | samma 16, appens väg | 16 | 115/117 + 8/8 | Treor **form 9/9** (kök 9,4 med båda bänkarna, sovrum 2 < sovrum 1, gången i entrén), resten för ögat som raden 25 okt nedan; ho01 Kök + Matplats ett rum (öppen plan) | 0 | **45/59, ±1 på 4/8** | **50/64, ±2 på 6/8** | 1/4 | 0/16 |
| 2026-10-25 | inredningen i den tunna pennan blir objekt (`pictureFixtures.ts`): slutna konturer i rummen, klassade av `classifyFixtures` på form och rum; bara det som säger vad det är läggs in (inga namnlösa lådor); en svart ruta i köket är spisen, ingen murstock | samma 16 | 16 | (oförändrat) | (oförändrat) | 0 | (oförändrat) | (oförändrat) | 1/4 | 0/16 |
| 2026-10-25 | alla dörröppningar stängs före tillväxten (på planer vars väggar lästs), väggändens tjocklek läses en bit in, två namn i samma öppna golv blir ett rum (inte över en ritad linje, även grå) | samma 16, appens väg | 16 | 115/117 + 8/8 (sammanslagna namn räknas som lästa) | Treor **form 8/9** (alla storleksförhållanden rätt, gången hör till entrén, matplats i vardagsrummet, skalan 11,8 mot uppmätt 10,8–12,8); sammanslagningar: Treor Vardagsrum+Matplats, ho01 Vardagsrum+Matplats+Kök, ho09 Vardagsrum+Matsal, ho02 Sällskapsrum+TV-rum+Öppen spis och Tvätt+Dusch, ho12 Badrum+Dusch, ho10 Sovrum+Lönngång (den sista fel); Killinge, ho07 orörda tack vare de grå linjerna | 0 | 40/59, ±1 på 5/8 | 48/64, ±2 på 6/8 | 1/4 | 0/16 |
| 2026-10-25 | ihåliga väggar fylls, tunn penna (inredning, text, slag) släpps före tillväxten, fönster och ytterkant hålls stängda, läckta dörrar upp till 7 väggtjocklekar | alla 12 + Killinge ×3 + Treor (ny dev, Carl 25 okt), appens väg (`--openings`) | 16 | 115/117 + 8/8 | **för ögat bättre på 9 av 15**: ho04 utan skräprum utanför huset (? 16 och ? 15 borta), ho07 KLK och KATTVIND i sina rum, ho09 hallen och vardagsrummet åtskilda, ho11 trappan inget rum, Killinge Entré Matrum 25 → 12 och köket med bänkarna, Bottenplan garaget stannar på bladet; **sämre**: ho12 Gästrum/Gym rinner ner i gången (16 m²), ho01 gången under Kpr blir vit; Treor form 1/8 → 4/8 (sovrum 2 < sovrum 1, köket med båda bänkarna) | 0 namnade skräprum | 43/59 held-out, ±1 på 5/8 (var 4/8) | 47/64, ±2 på 6/8 (var 48) | 1/4 | 0/16 |
| 2026-10-20 | fönster leder bara in i namnlös yta utan namngivet rum vid sig (efter blind granskning 3) | alla 12 + Killinge ×3, sparade svar; + ho04 live ×2 i appen | 15 | 115/117 | sparade svar: oförändrat mot raden nedan; **live ho04: 11 rum, annexet borta** (granskning 3 såg 12) | 2 | 66/88, ±1 på 7/12; live ho04 7 och 8 dörrar (granskaren 6): modellen varierar per körning | 74/94, ±2 på 10/12; live ho04 6 och 7 | 1/5 | 0/12 |
| 2026-10-20 | namnlös yta utan väg in är inget rum (beslut C; halsen ett rum kapades vid räknas inte, fönster räknas) | alla 12 + Killinge ×3, appens väg | 15 | 115/117 | ho04: namnlöst 15,4 m² utanför huset borta (2,0 kvar); allt annat oförändrat, ho08:s hall och ho12:s trapphus kvar | 2 | 66/88, ±1 på 7/12 (oförändrat) | 74/94, ±2 på 10/12 (oförändrat) | 1/5 | 0/12 |
| 2026-10-20 | dörrregeln i appen (beslut A, **shippad vid 7/12: undantag, skäl på kortet**) | alla 12 + Killinge ×3, appens väg (`--openings`) | 15 | 115/117 | (oförändrat) | 2 | 66/88 (75 %), ±1 på 7/12; Killinge 6/5/1 oförändrad | 74/94, ±2 på 10/12 | 1/5 | 0/12 |
| 2026-10-20 | typstorlekar för små rum (beslut C), utan kpr | alla 12 + Killinge ×3, appens väg | 15 | 93/103 rum | ho04 Bastu 29,3 → 13,2 (+ namnlöst 15,4 utanför, bladets ram stänger in den), ho12 Förråd 16,1 → 11,6; ho01, dev och Killinge oförändrade (kpr borttagen: kapprummet är entrén, Peab 50 kvm tappade namnet) | – | 49/88, ±1 på 2/12 | 76/94, ±2 på 10/12 | 1/5 | 0/12 |
| 2026-10-20 | `--door-rule` (beslut A, EJ i appen: grinden 8/12 missad) | alla 12 + Killinge ×3, modellens dörrar när ≥ 3 rutor | 15 | 93/103 rum | (oförändrat) | – | 65/88 (74 %), ±1 på **7/12** (ho01–04, 08–10); Killinge oförändrad (modellen ser 1/2/0 ⇒ geometrin) | 74/94, ±2 på 10/12 | 1/5 | 0/12 |
| 2026-10-19 | hybriden i appen (fönster) | alla 12, appens väg (`--openings`) | 12 | 92/94 | (oförändrat) | – | 47/88, ±1 på 2/12 (geometrin, oförändrat) | 76/94 (81 %), ±2 på 10/12 bilder | 1/5 | 0/12 |
| 2026-10-19 | hybriden i appen (fönster) | dev Killinge ×3, appens väg | 3 | 22/23 | – | 0 | 6/5/1 (oförändrat) | 6/9/1 (var 6/8/1) | – | 0/3 |
| 2026-10-19 | evalet --openings | alla 12, modellens rutor (`--openings`) | 12 | 92/94 | (oförändrat) | – | 56/88 (64 %), ±1 på 6/12 bilder | 76/94 (81 %), ±2 på 10/12 bilder | 1/5 | 0/12 |
| 2026-10-19 | evalet --openings | alla 12, dagens regler (samma frön) | 12 | 92/94 | (oförändrat) | – | 48/88 (55 %), ±1 på 2/12 bilder | 40/94 (43 %), ±2 på 3/12 bilder | 1/5 | 0/12 |
| 2026-10-19 | skåpkodsfiltret | dev ho02/03/06/10, nya frön | 4 | 36/36 | – | 1 (var 9) | – | – | – | 0/4 |
| 2026-10-19 | 23f2fa81 | held-out | 12 | 92/94 | ≈64/103 (62 %) | 10 | 48/88 (55 %) | 38/94 (40 %) | 1/5 | 0/12 |
| 2026-10-19 | 23f2fa81 | dev | 3 | 22/23 | (21/23 enligt kortet) | 0 | ej facit | ej facit | ej facit | 0/3 |

## Held-out 2026-10-19 per bild

| bild | stil | rum, form | dörrar | fönster | anmärkning |
|---|---|---|---|---|---|
| ho01 | svartvit, tjocka väggar | ≈9/12 | 8/9 | 9/10 | Uteplats blir en liten ruta, Trädäck saknas; murstocken hittad |
| ho02 | svartvit, tjocka väggar | ≈9/11 | 12/7 | 4/8 | 5 dörrar för många; Tvätt halv |
| ho03 | tunna dubbellinjer | ≈7/8 | 1/6 | 1/6 | dörrblad och fönster i tunn linje läses inte |
| ho04 | tunna dubbellinjer | ≈6/9 | 1/8 | 0/7 | Dusch blir eget rum, uteytan blir ett namnlöst rum på 16 m² |
| ho05 | 3D-rendering, inga namn | 0/9 | 0/8 | 0/7 | inga namn ⇒ inga frön ⇒ inget alls |
| ho06 | grå golv, versaler | ≈5/9 | 3/9 | 1/5 | K/F och TM/TT (vitvaror) blir rum |
| ho07 | grå golv, versaler | ≈4/8 | 5/9 | 3/3 | Klk och Kattvind tar fel yta |
| ho08 | grå golv, versaler | ≈4/4 | 7/3 | 4/4 | 4 dörrar för många; namnlös hall är rätt |
| ho09 | grå väggar, handstil, inga dörrblad | ≈6/9 | 7/6 | 3/14 | WC och Serveringsrum krymper till 0,4/1,0 m² |
| ho10 | grå väggar, handstil, inga dörrblad | ≈4/8 | 12/7 | 3/11 | G, L, Hyllor (garderober) blir rum: 6 skräprum |
| ho11 | grå väggar, handstil, inga dörrblad | ≈4/5 | 2/6 | 2/8 | trappan blir ett namnlöst rum |
| ho12 | grå väggar, handstil, inga dörrblad | ≈6/11 | 5/10 | 8/11 | Förråd rinner till 15 m², Dusch/Badrum byter plats |
