# Paritet per rumstyp: översikt till omdömesmodellen (6 dec 2026)

- **Action:** fyra inventeringar (arbetshästen 6 dec) sammanställda till en rad per rumstyp: vad referenserna gör,
  om det hänger på ett märke, vad Renofine gör i dag, och var luckan är. Inga domar här.
- **Goal:** omdömesmodellen kan svara på Carls fyra frågor (paritet med IKEA, märkesagnostiskt, smarta funktioner per
  rumstyp, ska SketchUp/Revit med) utan att leta själv, och dömer varje rad till bygg / bygg på vårt sätt / hoppa över.
- **Evidence:** a till d i den här mappen, varje rad med källa och säkerhet; köket i `docs/kok-paritet-2026-12-03/`.
  Mycket om IKEA utanför köket och om Cedreo/RoomSketcher är sökutdrag eller svaga guider (märkt i filerna). Reddit
  är inte sökt. Ingen leverantör publicerar användning per funktion: "mest uppskattat" är recensioner och forum.
- **Measure:** domen citerar radnummer här (t.ex. "b A4", "d 3.14") och inget kort som skrivs ur domen visar sig
  redan byggt.
- **Plan B:** räcker underlaget inte för en rumstyp: Carl provar den planeraren för hand (listorna "Ej verifierat" i a
  och b) och fyller på samma fil, ingen ny.

Filerna: `a-ikea-ovriga-planerare.md` (IKEA utom kök), `b-ovriga-planerare-per-rum.md` (andra planerare, per rumstyp,
märkesbunden ja/nej), `c-proffsverktyg.md` (SketchUp, Revit, Chief Architect, Cedreo, ArchiCAD utöver grundredigeringen),
`d-renofine-idag.md` (koden, fil:rad). Radhänvisningar nedan = fil + radnummer i filens tabell.

## Det underlaget visar (fakta, inte domar)

1. **Det rumsspecifika finns nästan bara hos tillverkarna.** Allmänna planerare (Planner 5D, RoomSketcher, HomeByMe,
   Floorplanner) har inga regler per rumstyp; deras "smarta" är generellt: AI-möblering, planigenkänning, skanning (b G1 till G16).
   Regler per rum hittas hos Trex/TimberTech (altan), Elfa/EasyClosets (garderob), Svedbergs/Gustavsberg (bad), Cedreo (vind).
2. **Många av tillverkarnas smarta regler är inte märkesbundna i sig**, bara i sitt sortiment: räcket försvinner under en
   viss höjd och materiallistan räknas om (b A4), stommens dimension (b A3), taket skär väggarna och knäväggens höjd (b D1, D2),
   boyta/biyta per rum (b D3), snedvägg på dubbelklick (b D6), mängder ur planen med egen prislista (b G12).
3. **Ingen hittad planerare kontrollerar svenska regler** (fall mot golvbrunn, tätskikt, räckeshöjd, trappmått enligt BBR).
   GVK och Boverket finns som regler, inte som funktioner (b B14 till B16). Proffsverktygen har ingen byggregelkontroll heller (c K4).
4. **IKEA har ingen egen planerare för vardagsrum, sovrum, kontor, hall eller barnrum:** de öppnar Kreativ (a E1, antagande
   ur länkar). Kreativ är foto/skanning + möblering, mått går inte att ändra efteråt (a E7), inga kök, inga takprodukter (a E11).
   Egna planerare finns för kök, PAX, badrum och förvaring (a A1). Ute finns inte i Sverige (a F4).
5. **IKEA:s administrativa mönster är detsamma i alla planerare:** designkod ett år, varulista, pris, köp/plocklista, gratis
   planeringsmöte med personal (a A5, A9, A10, B21, C4). Ingen delning mellan personer, inga roller, ingen version.
6. **Proffsverktygen delar fyra saker:** dokumentation med auto-mått och väggvyer (c A6, A10, A11), mängdlistor (c B1, B5, B8),
   faser befintligt/rivs/nytt (c C1 till C4), och kunden tittar i telefonen (c J1, J4, J5). Klagomålen: pris och prenumeration
   (SketchUp), inlärning (Chief, Revit), automatik man måste kontrollera (Chief), ingen vektor-PDF-import (SketchUp).
7. **Renofines rumstyp styr nästan inget i dag:** bara hur ytan räknas och räckesförslaget på balkong (d 1.10, 1.11).
   Biblioteket, Mängder, checklistor och förval är samma i alla rum (d 1.18). Köket är klart mest automatiserat (d 3.1 till 3.9).

## Per rumstyp

Kolumnen Renofine = d-raden. "Inget" = d visar frånvaro i koden. Säkerheten står i källfilen.

| Rumstyp | Det referenserna gör som sticker ut | Märkesbundet? | Renofine i dag | Lucka (fakta) |
|---|---|---|---|---|
| **Kök** | se `docs/kok-paritet-2026-12-03/` (35 IKEA-rader, dom K1 till K9) | delvis | mest automatiserat: fyll till väggen, överskåp, bänkskiva, täcksida, sockel, kaplista (d 3.1 till 3.9) | domens K1 till K9: passbit som del, kökskontroller, VVS-punkter, hörnskåp, blandare (d 2.2, 3.2, 3.10) |
| **Badrum / våtrum** | kakel med fogrutnät och flytt av sättning (b B2), snedvägg (b B1), PDF med inköpslista och ritningar till installatör (b B7), frihetsmått rött (b B11, B12, marknadsföring); IKEA: planeringsmöte, kostnad (a C2, C4) | kakel ja, regler nej | 15 objekt + golvbrunn (d 2.3), kakelband per sida (d 3.12), väggvy ur arkitektens blad (d 3.13), värd för tvättställ/spegel (d 3.15), rumsblad PDF (d 4.7) | våtrumsregler (tätskikt m², fall, IP-zoner) bara i kort (d 1.19, 3.14, kort room-type-field-and-rules); inga frihetsmått |
| **WC** | samma som bad; fri yta 75 × 75 cm framför WC som regel (b B13, kontroll okänd) | nej | toalett, vägghängd WC, spolplatta (d 2.3); typen gissas < 4 m² (d 1.13) | inga frihetsmått, inga våtrumsregler |
| **Tvättstuga** | AI föreslår placering av vitvaror (b T1, Planner 5D); Vedum bara inspiration (b T2) | nej | tvättmaskin, torkskåp (d 2.6); typen laundry finns (d 1.1) | ingen torktumlare i biblioteket (d 2.6); inget kort (d 5.17) |
| **Garderob / klädkammare** | mått först, färdiga lösningar per behov, plocklista, pris i realtid (b K1 till K5); PAX: inredning, krockvarning, "hur mycket går att hänga" (a B8 till B11, svaga) | ja (sortimentet), nej (mått först, kapacitet) | garderob med dörrar ur bredden, 4 skåp (d 2.7); insidan byggs med skivor, Hyllplan mellan, kaplista (d 2.8, 3.27, 3.28) | ingen färdig insida (hyllor, stång, lådor) som val (d 2.8); importen missar vita garderober (d 5.7) |
| **Sovrum** | Kreativ: "Smart Item Placement", bäddning (a E12); Planner 5D möblerar efter rumstyp (b S1) | delvis | dubbel- och enkelsäng (d 2.9); typen gissas ur säng (d 1.5) | ingen regel om fri yta vid säng hos någon (b S2) |
| **Vardagsrum / TV-rum** | AI-möblering (b V1, V2, recensent: felplacerar ibland) | nej | 10 objekt (d 2.10) | ingen TV-regel hos någon (b V3); ingen möblering av sig själv |
| **Hemmakontor** | skrivbordskonfigurator (a G2); inga regler hos någon (b O1) | ja | skrivbord, stol, datauttag (d 2.12) | ingen hos någon har ergonomi/dagsljus |
| **Hemmabibliotek** | bara hyllkonfiguratorer (b L1) | ja | bokhylla (d 2.7), skivor och hyllplan (d 3.27) | ingen hos någon |
| **Spelrum** | rumsstorlek ur biljardbord och kölängd, bara fristående kalkylatorer (b P1, P2) | nej | inga spelobjekt | ingen planerare gör det |
| **Hall** | ingen hos någon (b H1); IKEA hallplanerare bara i AT (a A2) | | sittbänk, hallmatta (d 2.13); smalt rum = hall (d 1.13) | ingen hos någon |
| **Barnrum** | ingen hos någon (b C1) | | | ingen hos någon |
| **Uterum** | Halle-konfigurator: mått, tak, grund (b U1, U2, återförsäljarsida); bygglov kollas med kommunen (b U3) | ja | ingen typ (blir other) | ingen |
| **Altan / trädäck / soldäck** | Trex: stomme, räcke av under viss höjd, flera nivåer, materiallista, pris med och utan arbete, ritning till byggnadsnämnden (b A1 till A6); TimberTech: mallar, jämför förslag, länk till entreprenör (b A11 till A13); Chief: Deck-rum får stomme, trappa ett klick (c G5, G6) | regler nej, sortiment ja | uteord blir balcony, uteyta (d 1.6, 1.10); räcke 1,1 m som erbjudande (d 1.11) | inga ute-objekt, ingen stomme, ingen altan-typ (d 2.14, 5.18) |
| **Balkong** | IKEA ute (a F1, ej Sverige) | | räcke, uteyta (d 1.10, 1.11) | inga utemöbler (d 2.14) |
| **Trappa** | RoomSketcher: typer, räcke per sida, öppning i bjälklaget (b R1, R2); komfortregel 2 × steg + djup (b R5) | nej | fem typer, steg ur längden, varning utanför bekväm trappa, säger till när den går genom vägg (d 2.15, 2.25, 3.32) | öppningen i planet ovan, L/U ur importen (d 5.12) |
| **Vind / snedtak** | Cedreo: taket skär väggarna, knävägg, boyta/biyta per rum (b D1 till D3); Svedbergs snedvägg (b D6); Magicplan kan inte (b D5); PAX saknar snedtak (a B17) | nej | väggens överkant lutande/rundad (d 3.22) | inget snett innertak som yta, ingen knävägg, inget kort (d 5.16) |
| **Förråd / garage** | Planner 5D, HomeByMe garageplanerare (b F1, F2) | nej | storage räknas som biarea (d 1.10); garage ur namnet (d 1.7) | inga garageobjekt |
| **Bastu** | inget sökt | | aggregat, lave (d 2.5) | inte sökt hos referenserna |

Fler rumstyper som Carl kan vilja lägga till (inte sökta): groventré, walk-in-closet (= garderob), pannrum, källare,
gästrum, matsal (IKEA har en, a A1), relax/spa, ateljé/verkstad, gym, musikrum, hemmabio (= TV-rum).

## Administrativt (alla rum)

| Funktion | IKEA | Övriga planerare | Proffsverktygen | Renofine i dag |
|---|---|---|---|---|
| Spara | designkod ett år, Kreativ i profilen (a A5, A6) | konto (b A7) | fil / moln (c J2) | autospara (d 4.1) |
| Versioner | nej | TimberTech jämför förslag (b A13) | revisioner (c J2) | revisionsbokstav, moln, skillnad (d 4.2 till 4.4) |
| Dela | designkod, mejl (a C3, E14) | länk till entreprenör/familj (b A9, A13) | kund i telefonen (c J1, J4, J5) | roller none/view/edit, hantverkarlänk (d 4.20, 4.21) |
| Varulista / mängder | ja, med artikelnummer (a B15, C2) | materiallista (b A1, A12, K3) | schedules, materiallista, friskrivning (c B1, B5, B8, B9) | Mängder per rum och plan, kopierbara (d 3.20, 4.9) |
| Pris | löpande totalpris (a B14, C11) | realtid (b K5), med/utan arbete (b A6), egen prislista (b G12) | priser 0 tills ifyllda (c B8) | firmans à-priser, offert ur ritningen (d 4.10, 4.11) |
| PDF / ritning | artikellista, köket ritningar (a B15) | ritning till byggnadsnämnd (b A2), PDF till installatör (b B7) | blad med auto-mått, väggvyer (c A1, A6, A10) | PDF i skala, rumsblad, kaplista (d 4.6 till 4.8) |
| Hjälp av människa | gratis planeringsmöte (a B21, B22, C4) | designer gör förslag (b K6) | | |
| Köpa / beställa | varukorg, plocklista (a A10) | återförsäljare (b B4, K3) | | inköpsrad i Budget (d 4.13) |
| Faser | | | Revit/ArchiCAD inbyggt, Chief med filer (c C1 till C5) | befintligt/rivs/nytt (d 3.34) |
| Arbetet på bygget | | | | arbeten, instruktioner, tråd, väntar på dig (d 4.14 till 4.19) |
| Telefon | Kreativ app, övriga dator (a B19, C14, E15) | Magicplan skanning (b G11), övriga dator (b A8, B5) | tittare i telefon (c J4) | läsläge + foton rum för rum (d 4.22, 4.23) |
| Skanning / import | LiDAR i appen (a E3) | LiDAR (b G11), AI Convert (b G3, G4) | spåra PDF för hand (c I1, I2), punktmoln (c I9) | vektor-PDF, bild, el-symboler, väggvyblad (d 3.36 till 3.39) |

## Frågor till omdömesmodellen (Carls, 6 dec)

1. Paritet med IKEA: mot vilka planerare (kök, PAX, badrum, förvaring, Kreativ) och vad betyder paritet när IKEA:s värde
   delvis är sortimentet och planeringsmötet?
2. Märkesagnostiskt: hur hålls det (köksdomens regel "i nivå i funktion, aldrig i sortiment" som förlaga), och gäller den
   för garderobens insida, kakel och altanens stomme?
3. Smarta funktioner per rumstyp: vilka av raderna ovan blir regler i Renofines regelfunktion (d 1.10), och vad gör
   rumstypen när den nästan inget styr i dag (d 1.18)? Vilka rum får ingenting, eftersom ingen referens har något?
4. Ska SketchUp, Revit, Chief Architect med som referens? De står redan i förväntningslistan för grundredigering;
   frågan gäller dokumentation, mängder, faser och tak/altan.
5. Svenska regler (våtrum, räcke, trappa): ingen gör det. Är det en lucka att ta, eller ett ansvar att inte ta?
