# Förväntningslistan v1 (2 dec 2026, undantagen uppifrån inlagda 4 dec)

- **Action:** en rad per vardaglig handling: vad de flesta referensprogram gör (förväntan) och vad Renofine gör i Plan, Väggvy och 3D.
- **Goal:** en röd ruta blir ett kort med `pelare-basal`, en grön ruta blir ett e2e-test, och "bättre än" sägs bara där vi provat båda.
- **Evidence:** referensernas kolumner med källänkar står i `docs/forvantningslistan-referenser.md` (48 handlingar, 151 av 192 rutor med länk till programmets egen hjälp, hämtat 2 dec). Renofines kolumner är **ur koden och tidigare e2e, inte provade klickvis** (märkt *k*); provbanan (beslut 30 nov § 3) gör dem till *p*.
- **Measure:** varje rad har ett läge; antalet röda sjunker och inga gröna blir röda utan att ett test säger det.
- **Plan B:** en rad där referenserna inte har majoritet är inte en förväntan; den blir ett eget beslut (omdömesmodellen) och står under "Ingen majoritet".

Regel (beslut 30 nov § 2, Carl: fyra referenser): förväntan = det flertalet av referenserna som har handlingen gör lika.
Läge: **grön** = vi gör som förväntan · **röd** = vi gör inte det · **undantag** = medvetet annorlunda, regeln står bredvid ·
**byter vy** = verktyget tar dig till planen (§ 4) · **?** = inte känt förrän provat.

## Tabellen

| Handling | Förväntan | Plan | Väggvy | 3D | Läge |
|---|---|---|---|---|---|
| **Markering** | | | | | |
| Markera en sak | Klick | klick *k* | klick *k* | klick *k* | grön |
| Lägg till i markering | Shift+klick | Shift+klick *k* | Shift+klick *k* | Shift+klick *k* | grön |
| Ta bort ur markering | Shift+klick på markerad | ? | ? | ? | ? |
| Rutmarkering | Dra i tomma ytan | dra *k* | dra *k* | — (dra vrider kameran) | undantag 3D: dra = vrida vyn |
| Fönster mot korsande ruta | Åt höger helt inuti, åt vänster korsande | ? | ? | — | ? |
| Markera allt | Cmd/Ctrl+A | Cmd+A *k* | ? | ? | ? |
| Markera likadana | Finns, i högerklicksmenyn | "Markera likadana" i menyn *k* | i menyn (4 dec, samma lista) *k* | i menyn *k* | grön |
| Esc avmarkerar/avbryter | Esc | Esc behåller det färdiga, går till Markera *k* | ? | Esc lämnar möbelvyn, annars ? | ? |
| **Flytta** | | | | | |
| Flytta genom att dra | Dra det markerade | dra *k* | dra *k* | dra *k* | grön |
| Flytta skrivet avstånd | Skriv siffran medan man drar, Enter | ? | ? | ? | ? |
| Knuffa med pil | Pil knuffar markerat | pil *k* | ? | pil, efter kamerans riktning *k* | grön (väggvy ?) |
| **Kopiera** | | | | | |
| Tangent + dra kopierar | Alt/Option+dra | Alt-dra *k* | ? | Alt-dra (hyllplan) *k* | grön (väggvy ?) |
| Cmd+C / Cmd+V | Kopiera, klistra | ja *k* | ? | ja *k* | grön (väggvy ?) |
| Duplicera | Finns (Cmd+D bara Figma) | Cmd+D + menyn *k* | menyn (4 dec) *k* | Cmd+D + menyn (4 dec) *k* | grön |
| Flera kopior i rad | Upprepa med samma avstånd | ? | ? | ? | ? (kandidat till kort) |
| **Vrida, spegla, storlek** | | | | | |
| Vrida i fasta steg | Ja (90° med knapp, 15° fritt) | Rotera 90° i raden *k* | ? | Rotera 90° i menyn, vridhandtag med 45°-magnet *k* | grön |
| Vrida skriven vinkel | Ja | ? (Detaljer) | ? | ? | ? |
| Spegla | Längs vågrät/lodrät axel | ? | ? | ? | ? (kandidat till kort) |
| Storlek med handtag | Handtag på saken | ja *k* | ja *k* | ja *k* | grön |
| Behåll proportioner | För få källor | — | — | — | ingen förväntan (beslut 27 nov: hörnhandtag håller formen, väntar på ja) |
| Skriven storlek | Skriv mått | på måttet / Detaljer *k* | Detaljer *k* | fria mått i 3D *k* | grön |
| **Ta bort och ångra** | | | | | |
| Ta bort | Tangent, meny | Delete + meny *k* | ? | Delete + meny *k* | grön (väggvy ?) |
| Ångra / gör om | Cmd+Z | Cmd+Z *k* | Cmd+Z *k* | Cmd+Z *k* | grön |
| **Högerklick och dubbelklick** | | | | | |
| Dubbelklick på objekt | Gå in och redigera | Detaljer *k* | Detaljer *k* | Detaljer *k* | grön |
| Dubbelklick på dörr/fönster | (som objekt) | Öppningsdetaljer *k* | Öppningsdetaljer *k* | Öppningsdetaljer (2 dec) *k* | grön |
| **Färg och material** | | | | | |
| Färg på ett objekt | Färga saken direkt | Utseende i högerklicket (2 dec) *k* | panelen | Utseende i menyn (2 dec) *k* | grön (väggvy: bara panelen) |
| Material/kulör på en väggsida | En sida i taget | Väggdetaljer *k* | Väggdetaljer *k* | "Kulör på den här sidan" i väggens meny (2 dec) *k* | grön |
| Material på golv | Samma som väggsidan | Golvdetaljer *k* | golvets dubbelklick *k* | klick på golvet (remsan) *k* | grön |
| **Grupper och isolering** | | | | | |
| Gruppera / dela upp | Finns | "Gör till en möbel" *k* | ? | "Gör till en möbel" *k* | grön (väggvy ?) |
| Gå in i grupp, ändra en del | Andra klicket går in | andra klicket *k* | ? | andra klicket *k* | grön |
| Isolera / göm allt annat | Finns (3D/CAD) | — | — | "Visa bara möbeln" (2 dec) *k* | grön |
| **Navigera** | | | | | |
| Zooma | Scrollhjulet, mot markören | ja *k* | ja *k* | ja *k* | grön |
| Zooma så allt syns | Finns | ? | ? | "Återställ vy" *k* | ? |
| Zooma till markering | Finns | ? | ? | ? | ? |
| Centrera vyn på en punkt | Dubbelklick flyttar vyn dit (2/3) | — | — | dubbelklick på vägg/golv, "Titta närmare" i väggens meny *k* | grön |
| **Rita och mäta** | | | | | |
| Rita vägg med skriven längd | Skriv siffran medan man ritar | ja *k* | — | ja, på golvet, i följd tills Esc, "+" på fri ände (4 dec) *k* | grön (väggvy —) |
| Snäpp till punkter | Ändpunkt, mittpunkt | fyrkant/triangel *k* | ? | kant mot kant *k* | grön |
| Mått syns medan man drar | Ja | ja *k* | ? | ja (avstånd över/under) *k* | grön |
| Mätverktyg | Tillfälligt mät-verktyg | Mät (T) *k* | ? | byter vy *k* (förslag "Mät i 3D" väntar på ja) | grön / byter vy |
| Måttlinje (bestående) | Finns | ? | måttkedjor *k* | — | ? |
| **Låsa, gömma, justera** | | | | | |
| Låsa en sak | Per sak | ja *k* | ? | ? | ? |
| Gömma en sak | Per sak, i högerklicket | ? | ? | ? | ? (kandidat till kort) |

## Går bara uppifrån: undantag med sin regel (dom 3 dec § 1, inlagt 4 dec)
Verktyget byter själv till Ritning med en rad som säger det och vägen tillbaka (30 nov § 4). Varje rad är ett medvetet
undantag, inte en röd ruta.

| Handling | 3D | Regel |
|---|---|---|
| Rutmarkering | dra i tomma ytan vrider vyn | 3D:s drag är kameran (står sedan förut) |
| Rummets hörn, Dela rum, Slå ihop rum, golvzoner | byter vy | streck på golvet ritas uppifrån; i 3D ändras rummet genom sina väggar |
| Flytta ett hörn där väggar möts | — | två riktningar på en gång i perspektiv; flytta en av väggarna med ⟷ i stället (4 dec) |
| Rundat planhörn | — | radien är en figur i planen; 3D:s "Rundat" gäller överkanten man klickat på |
| Rum-verktyget | byter vy | dom 3 dec |
| Text, former, import, kalibrera | byter vy | hör till bladet, inte till huset |
| Teckenförklaringen | visas inte | bladets nyckel till ritspråket; i 3D syns materialet självt (§ 6.4) |
| Delete på ett rum | byggs inte | ett klick på golvet i 3D handlar om golvets yta; att ta bort rummet då vore ett dyrt misstag |
| Ordning främst/bakerst | inte i menyn | ordningen på bladet; i ett rum står saker där de står (`editor/menu/menuSpec.ts`) |

Menyns rader per vy och skälet till varje rad en vy saknar står i `editor/menu/menuSpec.ts`, testat i
`tests/unit/menuSpec.test.ts`.

## Ingen majoritet: egna beslut
| Handling | Vad referenserna gör | Vårt beslut |
|---|---|---|
| Högerklick: vad står först | Bara SketchUp anger ordningen (egenskaper först) | Utseende först (beslut 30 nov § 5, byggt 2 dec) |
| Dubbelklick på vägg/yta i 3D | Floorplanner: kameran går dit · SketchUp: markerar ytan (Orbit: centrerar) | Centrerar vyn som förut; Väggdetaljer i väggens meny. "Dubbelklick = Väggdetaljer" byggdes inte: Carl ville det provat mot referenserna först, och 2 av 3 centrerar på dubbelklick. |
| Orbit och panorera: vilken knapp | Vänster, mitten, Shift+mitten | Som i dag |
| Följer markeringen med mellan vyer | Ingen källa | Väggvy → 3D följer väggen (kod); provas |

## Nästa
1. Provbanan (`.claude/ux-rond.md`) fyller *?* och gör *k* till *p*.
2. Röda och kandidater blir kort med `pelare-basal`: flera kopior i rad, spegla, gömma en sak, skriven vinkel.
3. Gröna med *p* får sitt e2e, en i taget.
