# Proffsverktygen utöver grundredigeringen: faktainsamling (6 dec 2026)

- **Action:** en inventering av vad SketchUp (med LayOut, 3D Warehouse, tillägg), Revit, Chief Architect/Home Designer, Cedreo och ArchiCAD gör utöver de grundläggande redigeringshandlingarna, med källa per rad och vem funktionen riktar sig till.
- **Goal:** när omdömesmodellen dömer vad Renofine ska ha kan den skilja det proffsverktygen har gemensamt (dokumentation, mängder, faser, rumsytor) från det en enskild tillverkare marknadsför, och se vad hemägare och småfirmor faktiskt klagar på.
- **Evidence:** officiella hjälpsidor (help.sketchup.com, help.autodesk.com, chiefarchitect.com/homedesignersoftware.com, help.graphisoft.com), tillverkarnas produktsidor, användarforum (forums.sketchup.com, ChiefTalk, Archinect, Graphisoft Community) och recensionssajter (Capterra, G2). Det mesta är läst genom sökverktygets utdrag ur sidan, inte genom att öppna sidan; Capterra svarade 403 när sidan öppnades direkt. Reddit gav inga träffar.
- **Measure:** varje rad går att föra in i ett paritetsbeslut utan ny sökning, och raderna märkta "forum" eller "marknadsföring" går att skilja från dem märkta "officiell".
- **Plan B:** bär en rad ett beslut men vilar på forum eller marknadsföring provar vi funktionen i programmet (provversion) och skriver vad vi såg, märkt som sett.

Grundredigeringen (markera, flytta, kopiera, Esc, spegla, material, grupper, navigera) står i `docs/forvantningslistan-referenser.md` och upprepas inte här.

Hämtat 6 dec 2026. Hjälpsidorna kommer från olika årsversioner (Revit 2014 till 2027, ArchiCAD 17 till 28, Chief X8 till X18).

**Säkerhetsskala:**
- **officiell** = tillverkarens hjälpsida eller manual (beskriver hur funktionen fungerar).
- **marknadsföring** = tillverkarens produkt- eller säljsida (påstående, inte beskrivning).
- **forum** = enskild användare eller moderator; anekdot.
- **recension** = recensionssajt (Capterra, G2), läst som sökutdrag; omdömen och betyg kan ha ändrats.
- Tillägget "(utdrag)" = innehållet kommer ur sökverktygets sammanfattning av sidan, sidan är inte öppnad i sin helhet.

Program förkortas: SU = SketchUp, LO = LayOut, RV = Revit, CA = Chief Architect, HD = Home Designer, CE = Cedreo, AC = ArchiCAD.
Målgrupp: proffs = arkitekt/byggfirma/konstruktör, amatör = hemägare/hobby, båda.

## A. Dokumentation: planritningar, mått, sektioner, vyer, PDF/utskrift

| # | Funktion | Program (vilka har den) | Målgrupp | Källa | Säkerhet |
|---|---|---|---|---|---|
| A1 | Ritningsblad i ett eget program (LayOut): modellvyer placeras på papper, mått och text läggs på bladet | SU Pro/Studio (LO ingår inte i gratis- eller webbversionen) | proffs | https://help.sketchup.com/en/layout/marking-dimensions | officiell (utdrag) |
| A2 | LayOut ingår i Pro och Studio, säljs inte separat | SU | proffs | https://sketchup.trimble.com/products/layout | marknadsföring (utdrag) |
| A3 | Mått i LO som sitter på modellens kanter följer med när modellen ändras (associativa mått), kräver objektsnäpp | SU/LO | proffs | https://help.sketchup.com/en/layout/marking-dimensions | officiell (utdrag) |
| A4 | Planritning görs med ett snittplan i SU (ofta ca 1,2 m över golv), sparas som scen och skickas till LO | SU/LO | båda | https://sketchup.trimble.com/en/blog/article/creating-plan-your-sketchup-model-layout | marknadsföring/blogg (utdrag) |
| A5 | Snittplan med fyllning av snittytan (Section Fill), felsökning av ej slutna ytor, "Create Group from Slice" | SU | båda | https://help.sketchup.com/en/sketchup/slicing-model-peer-inside | officiell (utdrag) |
| A6 | Automatiska yttermått runt planen: yttersta linjen totalmått, nästa linje lokaliserar ytter- och innerväggar; går inte om väggarna har glapp | CA, HD | båda | https://www.homedesignersoftware.com/support/article/KB-01002/using-the-dimension-tools.pdf | officiell (utdrag) |
| A7 | Ändras ett automatiskt mått för hand blir det ett manuellt mått som inte skrivs över | CA, HD | båda | https://www.homedesignersoftware.com/support/article/KB-01002/using-the-dimension-tools.pdf | officiell (utdrag) |
| A8 | Inställning för vilket väggskikt måtten mäter till (yta, kärna, mitt) | CA | proffs | https://www.chiefarchitect.com/support/article/KB-00658/specifying-which-wall-layer-dimensions-locate.pdf | officiell (titel + utdrag) |
| A9 | Räcken mäts inte av automatiska yttermått som standard ("No Locate") | CA | proffs | https://www.chiefarchitect.com/support/article/KB-00092/locating-railings-using-auto-exterior-dimensions.pdf | officiell (utdrag) |
| A10 | Automatiska väggvyer (elevationer) inne och ute, med automatiska etiketter för skåp, fönster, dörrar | CA Premier | proffs | https://cloud.chiefarchitect.com/1/pdf/marketing/x17-detailed-features-list.pdf | marknadsföring/funktionslista (utdrag) |
| A11 | Väggvy av skåp med automatiska mått (Auto Elevation Dimensions), luckor och lådor lokaliseras | CA, HD | båda | https://www.chiefarchitect.com/support/article/KB-00580/creating-a-cabinet-detail.html | officiell (utdrag) |
| A12 | Sektioner och fasadritningar (cross-sections, elevations), el- och tomtplan | CE | båda | https://www.cedreo.com/features | marknadsföring (utdrag) |
| A13 | Användarna önskar automatiska yttermått i fasadvyn, finns inte | CA | proffs | https://hometalk.chiefarchitect.com/topic/9157-auto-exterior-dimensions-unavailable-in-elevation-view | forum (titel) |

## B. Mängdförteckning, schedules, materiallistor, kostnad

| # | Funktion | Program | Målgrupp | Källa | Säkerhet |
|---|---|---|---|---|---|
| B1 | Generate Report: tabell ur modellens objekt, grupperad per komponentnamn med antal; summering av numeriska fält; export som CSV; mallar sparas (.grt) | SU (desktop) | båda | https://help.sketchup.com/en/sketchup/generate-report | officiell (utdrag) |
| B2 | Generate Report räknar inte ihop åt en, man får exportera till Excel | SU | amatör | https://forums.sketchup.com/t/is-there-a-simple-takeoff-calculator/241578 | forum (utdrag) |
| B3 | Tillägg för mängdavtagning (Quantimo, gratis alfa) | SU | båda | https://forums.sketchup.com/t/quantimo-quantity-takeoff-for-sketchup-free-plugin-alpha/349004.md | forum (utdrag) |
| B4 | Tillägget Profile Builder 3 bland tillverkarens "topp 10" (profiler och sammansatta delar) | SU | proffs | https://blog.sketchup.com/home/top-10-sketchup-extensions-to-boost-productivity | marknadsföring/blogg (utdrag) |
| B5 | Schedules och Material Takeoff: tabellvyer över element och deras material (volym, yta, kostnad), sortera och gruppera, listas under Schedules/Quantities | RV | proffs | https://help.autodesk.com/cloudhelp/2023/ENU/Revit-DocumentPresent/files/GUID-F8270A42-CA71-46C7-B145-85EC2CB8E4A1.htm | officiell (utdrag) |
| B6 | Revit 2026: fler kategorier i flerkategori-schedules (t.ex. listverk, takrännor) | RV | proffs | https://help.autodesk.com/cloudhelp/2026/ENU/Revit-WhatsNew/files/GUID-132887E1-6562-4175-98B6-60CAF6CC064D.htm | officiell (utdrag) |
| B7 | Volymer och ytor som Revit räknar kan vara ungefärliga | RV | proffs | https://help.autodesk.com/cloudhelp/2018/ENU/Revit-API/Revit_API_Developers_Guide/Revit_Geometric_Elements/Material/Material_quantities.html | officiell (utdrag) |
| B8 | Automatisk materiallista ur modellen; priser är 0 tills man fyller i; kan visa en kolumn för arbetskostnad | CA, HD | båda | https://www.homedesignersoftware.com/support/article/KB-00453/estimating-material-costs.html | officiell (utdrag) |
| B9 | Tillverkaren lämnar ingen garanti för listans riktighet; jämför med manuell avtagning före offert eller beställning | CA, HD | båda | https://www.homedesignersoftware.com/support/article/KB-00453/estimating-material-costs.html | officiell (utdrag) |
| B10 | Yrkeskalkylatorer använder inte den inbyggda materiallistan, de exporterar till kalkylprogram | CA | proffs | https://chieftalk.chiefarchitect.com/topic/37354-estimating-from-material-list/ | forum (utdrag) |
| B11 | Takpannor saknades i materiallistan; lösningen var att räkna för alla våningar | CA | båda | https://hometalk.chiefarchitect.com/topic/10075-roof-shingles/ | forum (utdrag) |
| B12 | Ytrapport: boyta, användbar yta, golvyta, fönsteryta, tomt, byggnadsyta; uppdateras direkt och kan läggas in i presentationen | CE | båda | https://cedreo.com/floor-plan-software/surface-area-table/ | marknadsföring (utdrag) |
| B13 | Inga priser eller kostnadsberäkning nämnda på Cedreos funktionssida | CE | | https://www.cedreo.com/features | ej hittat (se Ej verifierat) |

## C. Faser: befintligt, rivs, nytt

| # | Funktion | Program | Målgrupp | Källa | Säkerhet |
|---|---|---|---|---|---|
| C1 | Faser: varje element har "skapad i fas" och "riven i fas"; status befintligt, nytt, rivet, tillfälligt räknas fram mot vyns fas | RV | proffs | https://help.autodesk.com/cloudhelp/2023/ENU/Revit-DocumentPresent/files/GUID-BDCE1B94-58D0-401B-863B-2708D36D54EA.htm | officiell (utdrag) |
| C2 | Fasfilter per vy: Show Demolition, Show Complete, New + Existing; befintligt i halvton, rivet streckat, nytt normalt | RV | proffs | https://help.autodesk.com/cloudhelp/2023/ENU/RevitLT-DocumentPresent/files/GUID-DB104358-4D5A-494E-ACAE-BB8B4E72E572.htm | officiell (utdrag) |
| C3 | Renoveringsstatus per element (Existing, To be Demolished, New), standard Existing; renoveringsfilter visar, gömmer eller ändrar utseende per status; filtren sparas i mallen | AC (ej i Start Edition) | proffs | https://help.graphisoft.com/AC/27/INT/_AC27_Help/050_ViewsVB/050_ViewsVB-121.htm | officiell (utdrag) |
| C4 | Filtret "After Demolition" = rivningsplanen utan det som rivs | AC | proffs | https://help.graphisoft.com/START/27/INT/_AC27_Help/050_ViewsVB/050_ViewsVB-127.htm | officiell (utdrag) |
| C5 | Ingen inbyggd fasstatus: remodelers använder separata planfiler (befintligt, rivning, nytt) eller lageruppsättningar; en "As-Built Mask" (CAD-block av befintligt) visas under ny design | CA | proffs | https://chiefarchitect.com/support/article/KB-02208/showing-the-as-built-in-a-remodel-plan.html | officiell (utdrag) + forum |
| C6 | Rivningsväggar markeras med CAD-linjer eller väggskraffering | HD | amatör | https://www.homedesignersoftware.com/support/article/KB-01170/showing-demolition-walls-in-a-plan.pdf | officiell (titel + utdrag) |
| C7 | Fallgrop: en vägg ersatt med rivningsvägg i rivningslagret försvinner ur befintlig-lagret | CA | proffs | https://chieftalk.chiefarchitect.com/topic/47594-demo-plan-best-practice/ | forum (utdrag) |
| C8 | SketchUp: inga faser; Revit-faser hanteras vid import (fasfilter Show Complete) | SU | | https://help.sketchup.com/pt-br/revit-phases-sketchup | officiell (utdrag) |

## D. Lager/taggar och scener/sparade vyer

| # | Funktion | Program | Målgrupp | Källa | Säkerhet |
|---|---|---|---|---|---|
| D1 | Taggar styr synlighet (öga per tagg), mappar för taggar; fungerar bäst på grupper och komponenter | SU | båda | https://help.sketchup.com/sketchup/controlling-visibility-tags | officiell (utdrag) |
| D2 | Scener sparar kamera, stil, synliga taggar, snittplan; "Apply Tags to Scene" | SU | båda | https://help.sketchup.com/sketchup/creating-scenes | officiell (utdrag) |
| D3 | Användare förvirrade när taggkombinationer inte hålls isär mellan scener | SU | amatör | https://forums.sketchup.com/t/help-with-tags-scenes/337283 | forum (utdrag) |
| D4 | Lager och lageruppsättningar styr vad som syns per ritning (rumsetiketter, rivning, befintligt) | CA, HD | båda | https://chieftalk.chiefarchitect.com/topic/12496-layers-and-layer-sets/ | forum (titel) |
| D5 | Sparade kameror (väggvy, rumsvy) som kan återställas | CA, HD | båda | https://www.chiefarchitect.com/support/category/20/cameras.html | officiell (kategori) |

## E. Komponenter, parametriska objekt, bibliotek

| # | Funktion | Program | Målgrupp | Källa | Säkerhet |
|---|---|---|---|---|---|
| E1 | 3D Warehouse: "miljontals modeller", världens största 3D-bibliotek; ingen officiell siffra publiceras | SU | båda | https://sketchup.trimble.com/products/3d-warehouse | marknadsföring (utdrag) |
| E2 | Ingen offentlig statistiksida för 3D Warehouse | SU | | https://forums.sketchup.com/t/3dwh-overall-statistics-available/87457 | forum (utdrag) |
| E3 | Enskilda modeller har stora nedladdningstal (en dörr ca 970 000) | SU | båda | https://www.architectmagazine.com/technology/3d-warehouse-the-top-10-searches-in-sketchups-massive-online-library_o/ | press (utdrag) |
| E4 | Dynamic Components: komponenter med attribut och val (Component Options); bara Pro; finns inte i webbversionen | SU Pro | proffs | https://help.sketchup.com/en/sketchup/dynamic-component-predefined-attributes | officiell (utdrag) |
| E5 | Extension Warehouse: "Top Extensions" rangordnas efter nedladdningar | SU desktop | båda | https://help.sketchup.com/en/extension-warehouse/extension-warehouse-interface | officiell (utdrag) |
| E6 | Tillverkarens topp 10-tillägg: V-Ray, Profile Builder 3, S4U Make Face, Lumion LiveSync, Unreal, Add Height from Datum, Solid Inspector2, FredoTools, Bezier Spline, CleanUp3 | SU | båda | https://blog.sketchup.com/home/top-10-sketchup-extensions-to-boost-productivity | marknadsföring/blogg (redaktionell lista, ej nedladdningstal) |
| E7 | Tillägg (Ruby) körs inte i webbversionen; inte heller Sandbox (terräng) | SU Free/Web | amatör | https://help.sketchup.com/pl/sketchup-web/web-features | officiell (utdrag) |
| E8 | Bibliotek med möbler, inredning, texturer och material | CE | båda | https://www.cedreo.com/features | marknadsföring (utdrag) |
| E9 | Skåp placeras inte automatiskt och tillverkarblock saknas (kökssäljares klagomål) | HD | proffs | https://www.capterra.com/p/218525/2020-Design-Live/reviews/?page=2 | recension (utdrag, enskild) |

## F. Rumsytor och auto-mått på rum

| # | Funktion | Program | Målgrupp | Källa | Säkerhet |
|---|---|---|---|---|---|
| F1 | Rumsetikett visar invändiga mått som standard, yta kan visas i stället; makron för mått, invändig yta, standardyta, volym | CA | båda | https://chiefarchitect.com/support/article/KB-00009/displaying-the-square-footage-of-a-room.html | officiell (utdrag) |
| F2 | "Standardyta" mäts till innerväggarnas mitt och ytterväggens utsida; "invändig yta" till väggytan | CA | proffs | https://www.chiefarchitect.com/support/article/KB-00687/displaying-room-dimensions-room-area-and-room-volume-using-macros.html | officiell (utdrag) |
| F3 | Rum kräver helt slutna väggar utan glapp för att få etikett och yta | CA | båda | https://chiefarchitect.com/support/article/KB-00009/displaying-the-square-footage-of-a-room.html | officiell (utdrag) |
| F4 | Recensent: frustrerande att behöva sluta ett rum för att få mått | CA | proffs | https://www.softwareadvice.com/architecture/chief-architect-profile/reviews/ | recension (utdrag, enskild) |
| F5 | Rum och ytor färgläggs efter namn, yta eller avdelning med färgschema och teckenförklaring | RV | proffs | https://help.autodesk.com/cloudhelp/2023/ENU/Revit-DocumentPresent/files/GUID-6D127F73-26FE-472D-9A28-65FCC0848A8D.htm | officiell (utdrag) |
| F6 | Zoner med uppmätt och beräknad yta (avdrag för väggar, pelare); ytan uppdateras inte alltid av sig själv, "Update Zones" körs | AC | proffs | https://help.graphisoft.com/AC/26/INT/_AC26_Help/040_ElementsVB/040_ElementsVB-142.htm | officiell (utdrag) + forum |
| F7 | Delad zon visar fel yta tills den ändras för hand | AC | proffs | https://community.graphisoft.com/t5/Documentation/Zone-Area-Calculation-Bug/m-p/383908 | forum (utdrag) |
| F8 | Rumsyta visas så snart ett rum skapas; rumsnamn | CE | båda | https://cedreo.com/floor-plan-software/surface-area-table/ | marknadsföring (utdrag) |

## G. Trappor, tak, snedtak, terräng, altan

| # | Funktion | Program | Målgrupp | Källa | Säkerhet |
|---|---|---|---|---|---|
| G1 | Automatiska tak (valm, sadel) ur ytterväggarna; takverktyg i funktionslistan | CA, HD | båda | https://www.chiefarchitect.com/support/article/KB-00758/generating-automatic-hip-and-gable-roofs.pdf | officiell (titel + utdrag) |
| G2 | Manuella takverktyg och redigerbar stomme (bjälklag, takstolar, balkar) i Pro-nivån | HD Pro, CA | proffs | https://homedesignersoftware.com/products/home-designer-pro | marknadsföring (utdrag) |
| G3 | Recensent: svårt att rita för hand när det automatiska taket blir fel | CA | proffs | https://www.capterra.com/p/80035/Chief-Architect/reviews/ | recension (utdrag, enskild) |
| G4 | Tak ur fotavtryck: rita sluten slinga, välj vilka kanter som ger lutning, ange lutning; lutningspilar | RV | proffs | https://help.autodesk.com/cloudhelp/2020/ENU/Revit-Model/files/GUID-4EE804D4-CF0B-46C9-AE61-339B78E4EA8D.htm | officiell (utdrag) |
| G5 | Altan: ett rum definierat som Deck får automatisk stomme (stolpar, bärlinor, reglar, trall), kan redigeras | CA, HD | båda | https://chiefarchitect.com/support/category/226/decks.html | officiell (utdrag) |
| G6 | Trappa från altan ner till marken med ett klick (Click Stairs); trappa i sluttande terräng, terränghål | CA, HD | båda | https://chiefarchitect.com/support/article/KB-00755/drawing-stairs-down-from-a-deck-or-porch.html | officiell (utdrag) |
| G7 | Terräng ur höjdkurvor eller från platt rutnät (Sandbox), forma med Smoove | SU desktop | båda | https://help.sketchup.com/en/sketchup/creating-terrain-scratch | officiell (utdrag) |
| G8 | Svaga terrängverktyg och få grund- och planalternativ; krångliga knep med tak | CE | båda | https://capterra.com/p/177284/Cedreo/reviews/ | recension (utdrag) |
| G9 | Trapp- och takverktyg i Revit (stair by component) | RV | proffs | | ej hittat (se Ej verifierat) |

## H. Rendering och presentation

| # | Funktion | Program | Målgrupp | Källa | Säkerhet |
|---|---|---|---|---|---|
| H1 | AI Render (Diffusion): bild ur vyn och en textprompt, stilförval, reglage för hur nära ritningen; inbyggd på iPad och webb, tillägg på desktop | SU | båda | https://help.sketchup.com/en/using-ai-render | officiell (utdrag) |
| H2 | Forumtråd "Why is AI render so bad?"; återkommande fel: kameran flyttar sig, färger och texturer följer inte med | SU | båda | https://forums.sketchup.com/t/why-is-ai-render-so-bad/348065.md | forum (titel + utdrag) |
| H3 | Fotorealistisk inredningsbild "på under 5 minuter", automatisk inramning och ljus | CE | båda | https://cedreo.com/remodeling-software/ | marknadsföring (utdrag) |
| H4 | Rendering via tillägg (V-Ray, Lumion, Unreal), inte inbyggt | SU | proffs | https://blog.sketchup.com/home/top-10-sketchup-extensions-to-boost-productivity | marknadsföring/blogg |

## I. Import: PDF, DWG, foto, skanning

| # | Funktion | Program | Målgrupp | Källa | Säkerhet |
|---|---|---|---|---|---|
| I1 | PDF importeras som bakgrund (Back Drawing Group) att rita över; bara 2D; mät och placera väggar med mått efteråt | CA | båda | https://www.chiefarchitect.com/support/article/KB-00940/importing-a-pdf-file.html | officiell (utdrag) |
| I2 | Bild eller PDF av planritning: importera, skala om, spåra med vägg-, fönster- och dörrverktyg | CA, HD | båda | https://www.chiefarchitect.com/support/article/KB-00018/tracing-over-an-imported-file-to-create-a-3d-floorplan.html | officiell (utdrag) |
| I3 | DWG/DXF: "CAD to Walls" gör parallella linjer till väggar, räcken, fönster och dörrar | CA | proffs | https://www.chiefarchitect.com/support/article/KB-00170/using-cad-to-walls-from-an-imported-dwg-dxf.html | officiell (utdrag) |
| I4 | Användare: lättare att spåra över DXF:en för hand än att använda CAD to Walls; skalan stämde inte | CA | båda | https://hometalk.chiefarchitect.com/topic/8872-importing-a-dwg-file-and-converting-cad-to-walls/ | forum (utdrag) |
| I5 | Importera plan som JPG, PNG, PDF, DWG, DXF och spåra för hand; ingen automatisk tolkning nämnd | CE | båda | https://cedreo.com/remodeling-software/ | marknadsföring (utdrag) |
| I6 | Desktop: PDF bara som bild/textur, inte som vektorer; vektor-PDF-import är en återkommande önskan sedan 2020 | SU | båda | https://forums.sketchup.com/t/request-for-a-pdf-importer-was-time-to-join-the-rest-of-the-cad-world/319170 | forum (utdrag) |
| I7 | iPad: flera sidor ur en ritningsuppsättning in på en gång, skala per sida | SU iPad | båda | https://blog.sketchup.com/home/upgraded-document-based-workflows-in-sketchup-for-ipad | marknadsföring/blogg (utdrag) |
| I8 | 3D Buildings via Add Location: grundmodell av befintlig byggnad | SU | båda | https://sketchup.trimble.com/en/blog/article/supercharge-design-sketchup-context-3D-buildings | marknadsföring/blogg (utdrag) |
| I9 | Scan Essentials: punktmoln (RWP, LAS/LAZ, E57, PLY) inklusive iPhone/iPad-LiDAR via PLY; bara Windows; i Studio (och Pro Scan enligt hjälpen) | SU Studio | proffs | https://help.sketchup.com/en/scan-essentials-sketchup | officiell (utdrag) |
| I10 | Scan-to-Design bara på iPad med LiDAR, inte iPhone | SU iPad | båda | https://forums.sketchup.com/t/scan-essential-for-iphone/342063 | forum (utdrag) |

## J. Samarbete, delning, kommentarer, versioner, mallar

| # | Funktion | Program | Målgrupp | Källa | Säkerhet |
|---|---|---|---|---|---|
| J1 | Dela modell via Trimble Connect: tittare navigerar, mäter, kommenterar och ser ändringar i realtid; kommentarspanel | SU (betalda planer) | båda | https://help.sketchup.com/en/connect-and-collaborate | officiell (utdrag) |
| J2 | Spara igen till Trimble Connect = ny revision; versionshistorik i webbläsaren | SU | båda | https://help.sketchup.com/en/accounts-and-administration/trimble-connect-sketchup-desktop | officiell (utdrag) |
| J3 | Hobbyanvändare: filer i Trimble Connect kändes "låsta" bakom prenumerationen | SU | amatör | https://forums.sketchup.com/t/files-held-hostage-behind-increased-subscription-costs/347855 | forum (titel + utdrag) |
| J4 | 3D Viewer: exportera vy till konto, dela länk, kunden tittar i gratis app (iOS, Android) eller webbläsare, kan bäddas in | CA Premier/Interiors, HD 2019+ | båda | https://www.chiefarchitect.com/support/article/KB-03068/ | officiell (utdrag) |
| J5 | BIMx: modell plus ritningar till kundens telefon eller webblänk, utan app för webbvägen | AC | proffs | https://graphisoft.com/solutions/BIMx | marknadsföring (utdrag) |
| J6 | Molnsamverkan: flera redigerar samma molnmodell samtidigt; kräver separat tjänst (BIM Collaborate Pro) | RV | proffs | https://help.autodesk.com/cloudhelp/2026/ENU/Revit-Cloud/files/GUID-ABFFFEE6-2C6D-4779-B508-A1C4BC0C4885.htm | officiell (utdrag) |
| J7 | Markeringar (redlines) på 2D-vyer i Autodesk Docs, ärendehantering | RV + Autodesk Docs | proffs | https://help.autodesk.com/cloudhelp/ENU/Docs/files/About_Autodesk_Docs.html | officiell (utdrag) |
| J8 | Renoveringsinställningar sparas i projektmall så att nya projekt får dem | AC | proffs | https://help.graphisoft.com/AC/27/INT/_AC27_Help/050_ViewsVB/050_ViewsVB-121.htm | officiell (utdrag) |
| J9 | Rapportmallar för Generate Report (.grt) | SU | båda | https://help.sketchup.com/en/sketchup/generate-report | officiell (utdrag) |

## K. Regler och kontroller (krock, kod)

| # | Funktion | Program | Målgrupp | Källa | Säkerhet |
|---|---|---|---|---|---|
| K1 | Interference Check: hittar geometriska krockar mellan två urval eller mot länkad modell; rapport kan exporteras; Navisworks rekommenderas för mer | RV | proffs | https://help.autodesk.com/cloudhelp/2023/ENU/Revit-Collaborate/files/GUID-890A9FE0-EFF4-4CFB-9E81-B0DE1A132BEC.htm | officiell (utdrag) |
| K2 | Krockkontrollen flaggar avsiktliga anslutningar (rör mot armatur) | RV | proffs | https://revizto.com/en/revit-clash-detection-identifying-resolving-clashes | leverantörsblogg (utdrag) |
| K3 | Solid Inspector2 (tillägg) hittar fel i solida grupper | SU | båda | https://blog.sketchup.com/home/top-10-sketchup-extensions-to-boost-productivity | marknadsföring/blogg |
| K4 | Byggregelkontroll (kod) inbyggd | ingen hittad | | | ej hittat |

## Pris och omdöme (bakgrund till klagomålen)

| # | Uppgift | Program | Källa | Säkerhet |
|---|---|---|---|---|
| P1 | Från 19,99 USD/mån och användare, gratisversion finns; 4,5 av 5 (1 046 omdömen) | SU | https://capterra.com/p/211798/SketchUp/ | recension (utdrag) |
| P2 | Pro månadsvis ca 1 199,88 USD/år, ungefär dubbla årspriset (juli 2025) | SU | https://forums.sketchup.com/t/price-increases-another-increase-every-year/329950/55 | forum (utdrag) |
| P3 | Ingen evig licens (Classic) sedan ca 5 år; Make (gratis desktop) uppdateras inte | SU | https://forums.sketchup.com/t/is-there-still-a-way-to-get-a-classic-llicense-for-sketchup-pro/348944.md | forum (utdrag) |
| P4 | Premier 3 295 USD engång; 4,4 av 5 (68 omdömen) | CA | https://www.capterra.com/p/80035/Chief-Architect/ | recension (utdrag) |
| P5 | Home Designer Suite 129 USD, Pro 595 USD, engångsköp; 9 omdömen, lätthet 3,8, kundtjänst 3,0 | HD | https://www.capterra.com/p/152727/Home-Designer/reviews/ | recension (utdrag) |
| P6 | Från 129 till 139 USD/mån (källorna skiljer); 4,4 av 5 (44 till 54 omdömen) | CE | https://www.capterra.com/p/177284/Cedreo/pricing/ | recension (utdrag) |
| P7 | Från 251 USD/mån och användare (årsavtal) | RV | https://revizto.com/resources/blog/revit-alternatives-competitors | leverantörsblogg (utdrag) |

## Mest uppskattat

Inget av programmen publicerar användningsstatistik per funktion. Ingen tillverkarundersökning om vad användarna gör med SketchUp hittades; forumens omröstningar är små och gamla (https://community.sketchucation.com/post/1330164, forum). Det som följer är vad recensioner och forum återkommer till, inte mätt användning.

1. **SketchUp: att komma igång och 3D Warehouse.** Recensenter säger att grunderna går fort att lära (https://www.capterra.com/p/211798/SketchUp/reviews/?page=6, recension, utdrag). 3D Warehouse marknadsförs som världens största bibliotek, och enskilda modeller har hundratusentals nedladdningar (E1, E3). Säkerhet: recension och marknadsföring.
2. **Chief Architect: det automatiska.** Byggare värdesätter automatiska tak, stomme och materiallista för att det sparar tid (https://zoftwarehub.com/products/chief-architect/reviews, recensionssajt, utdrag); en småföretagare på Capterra använder det dagligen för att det är lätt för byggare (https://www.capterra.com/p/80035/Chief-Architect/reviews/, recension, utdrag). Säkerhet: recension, få källor.
3. **Cedreo: lätt att lära, bilderna, biblioteket.** Det recensenterna oftast nämner (https://capterra.com/p/177284/Cedreo/reviews/, recension, utdrag).
4. **Dela med kunden i telefonen.** Chief 3D Viewer, BIMx och Trimble Connect gör alla samma sak: kunden tittar och (SketchUp) kommenterar utan programmet (J1, J4, J5). Att tre tillverkare byggt det är sett; hur mycket det används är inte uppmätt.
5. **Revit och ArchiCAD: faser och schedules** är det renoveringsguider bygger på (https://www.autodesk.com/autodesk-university/article/Major-Renovation-Work-in-Revit-The-Survival-Guide, utdrag). Riktar sig till proffs; ingen källa om hemägare.

## Vanligaste klagomål

1. **Pris och prenumeration (SketchUp, starkast belagt).** Hobbyanvändare skriver öppna brev om att lämna för prismodellen (https://forums.sketchup.com/t/open-letter-time-to-say-goodbye-to-sketchup-as-an-enthusiastic-non-professional-because-of-the-pricing-model/183816?page=2), frågar efter en hobbylicens (https://forums.sketchup.com/t/hobbyist-level-subscription/345790, https://forums.sketchup.com/t/suggestion-hobby-license/241653?page=3) och säger att 2023 års prissättning ligger utom räckhåll (https://forums.sketchup.com/t/is-it-me-or-is-the-new-2023-pricing-model-beyond-the-reach-of-most-personal-hobby-people-like-me/239357). Andra i samma trådar försvarar priset. Säkerhet: forum, många trådar.
2. **Gratisversionen saknar det som gör jobbet (SketchUp).** Webbversionen har inga tillägg, ingen Sandbox, inga Dynamic Components och ingen LayOut, och får inte användas kommersiellt (E7, https://forums.sketchup.com/t/layout-and-free/71450; tråd "Free version of sketchup is HORRIBLE", https://forums.sketchup.com/t/free-version-of-sketchup-is-horrible/203589). Säkerhet: officiell + forum.
3. **LayOut är långsamt och ritningsdelen svår (SketchUp).** Många trådar om att LayOut är för långsamt för stora projekt (https://forums.sketchup.com/t/layout-too-slow-to-use/119318, https://forums.sketchup.com/t/layout-is-too-slow-any-alternatives-for-presenting-plans-to-clients/206137); en recensent från AutoCAD tycker plan och sektion är svårare än 3D (https://www.capterra.com/p/211798/SketchUp/reviews/?page=3). Säkerhet: forum + recension.
4. **Inlärningskurvan (Chief Architect, Revit).** Chief: det mest återkommande i recensioner, brant för den utan CAD-vana (Capterra, G2, Software Advice, utdrag). Revit för småfirmor: dyrt, för stort för villor, månader av lägre produktion under omställningen (https://archinect.com/forum/thread/150328779/revit-lt-for-single-family-residential, https://archinect.com/forum/thread/149950725/small-office-trying-to-switch-to-revit-how-did-you-do-it). Säkerhet: recension + forum.
5. **Automatiken går inte att lita på utan kontroll (Chief Architect).** Materiallistan är bara så bra som modellen och tillverkaren friskriver sig (B9, B10, B11); när det automatiska taket blir fel är det svårt att rita för hand (G3); rum kräver slutna väggar för mått och yta (F3, F4); CAD to Walls ger sämre resultat än att spåra för hand (I4). Säkerhet: officiell + forum + enskilda recensioner.
6. **Ingen riktig PDF-import (SketchUp).** Önskad sedan 2020; desktop tar PDF bara som bild (I6). Säkerhet: forum.
7. **Cedreo: smalt för proffs.** Få grund- och planalternativ, svag terräng, uppfattas som mer för hemägare än för entreprenörer, högt pris för vad man får (G8). Säkerhet: recension, få omdömen.
8. **Ytberäkning som inte uppdateras (ArchiCAD).** Zonytor kräver "Update Zones" och delade zoner visar fel (F6, F7). Säkerhet: officiell + forum.

## Ej verifierat

- **Användningssiffror per funktion:** inget av programmen publicerar dem; ingen användarundersökning med andelar hittades. "Mest uppskattat" bygger på recensioner och forum.
- **Reddit:** sökningen gav inga Reddit-träffar; ingen Reddit-källa används.
- **Capterra och G2 i sin helhet:** sidorna svarade 403 vid direkt hämtning; betyg, antal och citat kommer ur sökutdrag och kan ha ändrats.
- **Revit:** trappor (stair by component), rumstaggar med yta, mallar (project templates), utskrift till PDF: inga sidor hämtade.
- **SketchUp:** mallar (templates), utskrift/PDF-export ur LayOut, Live Components (nyare parametriska komponenter): ingen källa hittad.
- **Home Designer:** exakt vilka nivåer (Suite, Architectural, Pro) som har altan, trappor och automatiska tak: jämförelsematrisen (https://cloud-hd.chiefarchitect.com/1/pdf/product-info/2025/comparison-matrix.pdf) hittades men lästes inte.
- **Cedreo:** kostnadsberäkning, versioner, kommentarer och delning med kund: inget hittat på funktionssidan; PDF-import är bara belagd i marknadsföring.
- **ArchiCAD:** schedules/förteckningar (Interactive Schedule), Teamwork, PDF-import, Start Edition-begränsningar utöver renoveringsfiltret: ej sökt.
- **Byggregelkontroll (kod):** ingen inbyggd funktion hittad i något av programmen; inte bevisat att den saknas.
- **Chief Architect 3D Viewer gratiskonto:** en forumtråd från 2016 nämner gräns på tre filer; aktuella villkor ej kontrollerade.
- **Pris:** Revit-priset kommer från en konkurrents blogg, inte Autodesk; SketchUp-priser varierar med rabatter och årtal i forumtrådarna.
