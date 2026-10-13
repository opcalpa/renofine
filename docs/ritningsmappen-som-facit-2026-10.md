# Ritningsmappen som facit: mappimport, speglar, skiss till objekt, rundade former

*Analys på omdömesmodellen 2026-10-13 kväll, tredje varvet efter `vaggvyn-som-universellt-verktyg-2026-10.md`.
Carls fyra reflektioner samma kväll: importera en hel ritningsmapp som tillsammans bygger upp hemmet
i flera lager; hur tydliga blir speglar i plan och väggvy; kökssoffan från skiss, AI-tolkad och
översatt till verktyget, byggd lite i taget; rundade former (funkisens hörn, utsticket under
balkongdörren). Underlag: de 19 filerna i `~/PA/Documents/Boende/Furusundsgatan 14/Renovering/Ritningar/`
(Layout, Flooring, RCP, Kitchen, Bathroom, WC, Bänkskiva, Köks soffa rev A, skissen, fotot av kommoden),
och koden kodläst samma kväll (importvägarna, `sheets.ts`, geometrityperna, grupperna, det ocommittade
våtrumsarbetet).*

## 0. Slutsatsen först

Mappen är inte en feature. Den är **facitet för de fem mekanismerna**: när värd-relationen, gruppen,
snittet, väggprofilen och anteckningarna finns, går Carls mapp att läsa in fil för fil, och varje fil
landar i ett lager som redan finns. Innan dess är mappimporten en demo som ritar bilder ovanpå varandra.
Så ordningen i väggvy-analysen står kvar, och de fyra reflektionerna fördelar sig så här:

| Reflektion | Vad den egentligen är | Kort |
|---|---|---|
| Importera mappen | klassificera, rikta in, läsa per blad; väggvyerna ger höjderna | `drawing-folder-builds-the-home` (ersätter `multi-sheet-import-merge-layers`) |
| Speglar | ritas redan rätt i väggvyn; planen behöver glaslinjen; lampan på spegeln är värd-relationen | en rad i `bathroom-wet-room-objects`, resten i `object-host-relation` |
| Soffan från skiss | gruppen av skivor (beslutad) + en läsare som ger skivlistan | `sketch-to-site-built-object` ovanpå `site-built-shelf-as-one-object` |
| Rundade former | radie per hörn på alla polygoner, en mekanism | `rounded-corners-on-polygons` |

## 1. Mappen: tre lager som finns, tre läsare som saknas

**Vad som finns (kodläst).** Tre importvägar, alla en fil och en sida i taget: vektor-PDF till
redigerbar plan (`VectorImportDialog`, `vectorImport.ts`, `src/lib/vectorPlan/`, ingen AI), underlägg +
kalibrering + spårning (`UnderlayPicker`, `traceLayer.ts`, edge-funktionen `process-floorplan` med
GPT-4o), och den gamla AI-importen som alltid skapar en ny plan. Bladen finns som filterförval
(`editor/sheets.ts`: Planritning, Golv, El & tak), inte som egen data, exakt som
`ritningar-som-lager` ville. Takplan och Rumsblad saknas ännu.

**Vad Carls mapp innehåller, sorterat efter vilket lager varje fil matar:**

| Fil | Lager | Läsare som krävs | Finns |
|---|---|---|---|
| Layout | väggar, rum, öppningar, fast inredning | vektorplan | ja |
| Flooring | golvzoner per mönster, "FLOOR HEATING" per rum | skraffering → zon + text → golvvärme | nej |
| Ceiling/RCP | el-objekt, bågar brytare → lampa, spotskena | symbol → el-objekt (standarden byggd 13 okt) | nej |
| Kitchen, Bathroom, WC | **objekt på vägg med höjd**, nischer, kakelband, noter, snitt | elevation → `wallRelative` (vägg, läge, bredd, höjd, underkant) | nej |
| Bänkskiva | kaplista | redan härledd ur skåpen; importen behöver bara materialet | ja |
| Köks soffa rev A, skissen | ett platsbyggt objekt | skiss → skivlista (§3) | nej |
| Kommod WC (foto) | referens, inte data | ingen | – |

Det nya mot kortet `multi-sheet-import-merge-layers` är raden för väggvyerna. **Planbladen ger
bredder, väggvyerna ger höjderna.** Jossis Kitchen AA säger att överskåpen sitter på 1 400, uttagen på
1 140, hyllan har sex plan och två sidor. Utan den läsaren blir ett importerat kök en rad lådor i
standardhöjd; med den är det Jossis kök. Och den läsaren skriver rakt in i de fem mekanismerna: ugnen
hamnar *i* skåpet (värd), hyllan blir *en* grupp, nischen är en väggprofil, måttkedjan läses mot vår
kedja. Det är därför mappen är facitet.

**Mekanismen är "Släpp din mapp" en gång till.** Projektet har redan en mappimport för dokument
(klassificering per filtyp, Granska-steg, `docs/dokumenttyper-2026-09.md`). En ritningsmapp går samma
väg: varje fil klassificeras till *blad av plan* (Layout/Golv/El), *väggvy av rum* (Kitchen, Bathroom,
sida 1 av 4) eller *objektritning* (soffan), riktas in mot basplanens väggar (samma CAD-origo hos Jossi,
annars kalibreringen som finns), och skickas till sin läsare. Det som saknar läsare blir ett
**underlägg knutet till bladet**: Flooring-PDF:en ligger under Golv-bladet, RCP under El & tak, Kitchen
AA under väggvyn för kökets norra vägg. Det ger Carls "växla mellan elritning och golv" den dag mappen
släpps, är ärligt (det är en bild, inte data), och är exakt det kalibrerade underlägg som spårningen
redan kräver. Läsarna kommer sedan en i taget och ersätter bilden med objekt.

**Ordning inom kortet:** (0) klassificering + underlägg per blad och per väggsida; (1) golvläsaren
(skraffering → zon, text → golvvärme) mätt på Flooring; (2) el-läsaren mätt på RCP; (3) väggvy-läsaren,
*efter* värd-relation och grupp, mätt på Kitchen AA och Bathroom AA–DD. Varje läsare mäts med ett
skript på Jossis blad innan UI byggs (`feedback_measure_the_signal_before_you_gate_on_it`), som
raster-evalen. **Motbevisförsök:** är flermapps-set för ovanligt för att bära kostnaden? Ja för
hemägare, nej för firmorna: när en arkitekt varit inblandad är det precis bladen proffsen offererar
efter, och läsarna är samma kod som behövs för ett enda blad. Det som inte ska byggas: en AI som
"tolkar hela mappen" i ett svep. Varje fil har en känd sort och en deterministisk läsare; modellen
frågas bara det den kan svara på (vilken sort är filen, vilket rum, vilken vägg).

## 2. Speglar: tre ytor, tre svar

Spegeln finns i det ocommittade våtrumsarbetet (`plumbing.ts` MIRROR, LIT_MIRROR; `bathRules.ts`).
Carls fråga var hur tydlig den blir.

- **Väggvy:** rätt redan. En pappersvit rektangel med två korta reflexstreck i hörnet, LED-list om
  belyst (`bathRules.ts:245`). Det är arkitektens konvention, Jossis Bathroom ritar spegeln som en tom
  rektangel med två lampor på.
- **Plan:** en 20 mm djup låda på väggen blir ett streck utan betydelse (`bathRules.ts:114`). Konventionen
  i plan är en hårfin rektangel med **glaslinjen** som en andra linje mot rummet; namn visas vid val.
  En rad i grammatiken, hör till `bathroom-wet-room-objects`.
- **3D:** ingen reflekterande yta (`slabFinish` är det enda materialet). Jossis foto av WC-kommoden
  visar hur spegeln bär rummet, men Carl har parkerat 3D-känsla, och en spegelyta i three.js är just
  känsla. Står kvar parkerat.

Det som faktiskt gör spegeln till Jossis är lampan *på* spegeln (fotot: lampan sitter monterad på
glaset, över kakelbandet). Det är `object-host-relation`, redan P1. Inget eget kort.

## 3. Soffan från skiss: gruppen först, läsaren sedan

Carls soffa (Köks soffa rev A): 2 840 lång, sits 520 djup, 650 hög med 70 mm kant, ben 25 mm,
ribbor 30 mm med 7 mm spalt, en rundad ände. Skissen var ett L, bygget blir ett I längs långväggen.

**Modellen är redan beslutad.** `site-built-shelf-as-one-object` (Carl 13 okt) säger att platsbyggt är
*en grupp skivor med inbördes mått*, och att soffan, hyllan, elementskyddet och elskåpet är samma sak.
`custom-slabs-in-every-material` är klart: egna skivor i sex material med exakt avstånd till vägg och
granne. Så "bygga pö om pö" är gruppen: lägg en skiva, lägg nästa, gruppen mäter om sig. Den rundade
änden är §4.

**Vad AI-tolkningen är, och inte är.** Importprincipen (Carl 12 okt) gäller: fråga modellen vad som
står där, låt måtten komma ur vår vokabulär. För ett platsbyggt objekt finns ingen biblioteksform, så
måtten måste komma ur *ritningen*. Två källor, samma kontrakt:

- **Vektor-PDF (Jossis rev A):** siffrorna är text i filen (2840, 520, 650mm, 7mm, 30mm, 25). Inget
  gissas; läsaren parar text med linjer och ger en skivlista i mm.
- **Handskiss (PNG):** modellen ger skivorna och proportionerna ("sits, rygg, tre ben, rundad vänster
  ände"); användaren skriver de mm hon vet. Samma Granska-rad som i importen: "Sits 2 840 × 520 × 25 ✓".

Resultatet är i båda fallen en **skivlista i gruppens vokabulär**, aldrig en bild som placeras ut.
Mätning före UI: ett skript som kör de två filerna (soffan rev A, Kitchen detalj C med ekhyllan) genom
Claude vision och räknar hur många skivor och mått som blir rätt. Kodläst: ingen edge-funktion skapar
objekt i dag (`MissingObjectRequest` skickar text till inkorgen; `process-floorplan` läser planer med
GPT-4o). Läsaren blir en ny funktion på Claude.

**Ordning:** gruppen (steg 1 i `site-built-shelf-as-one-object`, på `groupId`) måste finnas innan
läsaren har något att skriva till. Läsaren är kortet `sketch-to-site-built-object`.

## 4. Rundade former: en radie per hörn, inte en ny väggtyp

**Kodläst:** väggar är två punkter, rum är polygoner med raka kanter, egna objekt är raka polygoner
(`CustomObjectDrawTool`, `metadata.footprint`), grammatiken har rect/poly/circle/ellipse men ingen båge.
Den enda kurvan är ett gammalt bezier-anteckningsobjekt i v1. Vektorimporten plattar bort kurvor
(`vector-import-curved-wall-corners`: "rakt hörn i stället för avfasat, bågen ritas inte som vägg").

**Vad funkisen har:** rundade ytterhörn på väggkroppar (Jossis Layout, de två norra hörnen), D-formade
nischändar vid fönstren, utsticket under balkongdörren med mjuk böj, soffans rundade ände. Allt detta är
**hörn med radie**, inte väggar som böjer längs sin längd. Det är en avgörande skillnad: en radie per
hörn går att lägga på de polygoner som redan finns, en böjd vägg är en ny geometrityp som varje vy, snäpp
och area-beräkning måste förstå.

**Modell:** `cornerRadiusMM` per hörnpunkt på tre ställen: rummets polygon, väggkroppens kontur (hörnet
mellan två väggar), och det egna objektets fotavtryck. Internt plattas radien till segment (6–8 per
båge) för area, offset till insidan och snäpp, så ingen befintlig matematik ändras; ritningen i plan
använder bågen. Väggvyn påverkas inte (ett rundat ytterhörn ändrar inte väggsidan; ett rundat objekt
ser ut som en låda framifrån). 3D extruderar den plattade polygonen, som fotavtrycket redan gör.
Importen får då lägga tillbaka bågarna den i dag kastar: en kurva i väggkonturen blir en radie på
hörnet. UI: ett handtag på hörnet i Rita eget objekt och på rumshörnet, samma gest.

**Steg 2, bara när någon visar den:** vägg böjd längs sin längd (burspråk, rundat trapphus) som
`bulgeMM` på väggen. Inte nu.

**Motbevisförsök:** kan utsticket under balkongdörren ritas som ett eget objekt med raka hörn, och
hörnen som de är? Ja, och det är därför kortet är P2 och inte P1: inget av Carls rum går *inte* att
rita. Men det ritas fel, och "gör inget fult" gäller särskilt det som syns först när man går in i rummet.

## 5. Ordning, sammanvägd med väggvy-analysen

Kön från `vaggvyn-som-universellt-verktyg` står kvar oförändrad i topp. De nya korten läggs in där de
har sina beroenden klara:

1. `object-host-relation` (P1), sedan vitvaror och våtrum genom den; spegelns glaslinje i plan följer med.
2. `wall-niche-and-glass`.
3. `elevation-free-objects-and-section-lines` steg 1.
4. `site-built-shelf-as-one-object` steg 1 på `groupId`.
5. **`rounded-corners-on-polygons`** (ny): en mekanism, tre polygoner, importen lägger tillbaka bågarna.
6. **`sketch-to-site-built-object`** (ny): mätskript på soffan och ekhyllan först, sedan läsaren.
7. **`drawing-folder-builds-the-home`** (ny, ersätter `multi-sheet-import-merge-layers`): steg 0
   (klassificering + underlägg per blad och väggsida) kan byggas när som helst efter blad-väljaren;
   läsarna i ordningen golv, el, väggvy, var och en mätt på Jossis blad före UI.

Allt är arbetshäst-jobb. Mappen sist är inte en nedprioritering: den är det test som visar att
mekanismerna var universella, och den går inte att köra innan de finns.
