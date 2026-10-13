# Ritningar som lager: ett rumsplan, flera blad

*Analys på omdömesmodellen 2026-10-13, efter Carls riktning samma dag: "Jossi har gjort en floor plan
som visar golv på en version, el plan på en annan … göra de olika versionerna till toggle-bara filter
som applicerar olika typer av praktisk info ovanpå samma planritning". Underlag: de sju bladen i
`~/PA/Documents/Boende/Furusundsgatan 14/Renovering/Ritningar/` (Layout, Flooring, Ceiling/RCP, Kitchen,
Bathroom, WC, Bänkskiva) och Carls två skärmbilder från en bänkskiveleverantörs ritverktyg. Koden
kodläst samma dag (vad som finns / saknas står under varje avsnitt).*

Principen gäller före allt annat: **vi bygger inte ett verktyg som visar upp Jossis ritningar. Genom
hennes ritningar bygger vi ett verktyg som fungerar på många sorters ritningar, skisser och
mäklarskärmbilder, och som är kul och smart att rita i från noll.** Jossis blad är estetiken och
ribban, inte specifikationen.

---

## 1. Vad Jossis blad faktiskt är

Alla hennes planblad är **samma plan** (väggar, öppningar med dörrsvängar, rumsnamn, fast inredning)
plus **ett lager praktisk information** och en legend för just det lagret:

| Blad | Lager ovanpå basplanen | Legend/noter |
|---|---|---|
| **Layout** | rumsnamn, garderober (G), vitvaror (F, RF, DW, OWEN), tvättmaskin, badrumsfixturer, **vågig linje = arbetsområdet** (det renoveringen omfattar), pilar vid entréerna | "all dimensions in mm, verify on site" |
| **Flooring** | golvmaterial som skraffering per yta (fiskben = befintligt slipas, grått = nytt matchande, prickigt = matta, rutnät = klinker, "fallande" = natursten), **GOLVVÄRME** som text per rum, skåp streckade ovanpå golvet | legend med fem mönster |
| **RCP/Electrical** | taklampor (hårkors), spotlights (små kors), vägglampor (halvcirklar på vägg), strömbrytare, uttag, TV, handdukstork, **streckade bågar från brytare till lampa**, spotskena i köket, downlights i skåpen | – |
| **Kitchen** | plan 1:20 av köket med **måttkedjor** (600, 400, 350, "dim set on site"), **snittmarkeringar A–A, B–B**, noter med hänvisningslinje ("renova outlets 130 mm from wall to centre"), **elevation AA + BB + detalj C 1:10** | – |
| **Bathroom** | plan + **fyra elevationer (en per vägg)** + **reflekterad takplan** på ett blad; kakel som rutnät till 2 200, målat ovanför, spegel, kommod, badkar, handdukstork, uttag på 150 över bänk, "built down ceiling for recessed downlights" | – |
| **Bänkskiva** | **kaplista**: varje skivbit som rektangel med mått, "håltagning för diskho och blandare", stänkskivor 3 430×150 och 620×150, tjocklek 20 mm | – |

Tre saker att ta med sig:

1. **Lagren är presentation, inte separata ritningar.** Datat är ett. Det är exakt vår modell redan:
   en plan med former, och `ViewSettingsPopover` har redan toggles för rutnät, väggmått, rumsareor,
   ytmönster (golv & vägg), färgkoder och objekt. Ett "blad" är en **förinställning av toggles + en
   legend för det som syns**. Ingen ny datamodell för själva filtren.
2. **Varje blad svarar på en yrkesgrupps fråga.** Golv = golvläggaren, RCP = elektrikern, Kitchen =
   snickaren + stenleverantören, Bathroom = plattsättaren + rörmokaren. Det är samma tanke som
   Arbetarvyn: visa den som ska göra jobbet bara det hen behöver.
3. **Bänkskiva.pdf är det mest värdefulla bladet för affären.** Det är en ritning som *producerar
   något* (en beställning till stenleverantören). Strategibeslutet 2026-10-13 säger att det är sådant
   som får en firma att byta verktyg, inte finare ritning.

## 2. Bladen som filter i Renofine

**Förslag: en "Blad"-väljare i planeraren** (ovanför ritytan, bredvid 2D/3D), med fasta blad som är
förinställningar över befintliga toggles plus en legend:

| Blad | Visar | Döljer | Legend |
|---|---|---|---|
| **Planritning** | väggar, öppningar, rumsnamn, fast inredning, lösa möbler | golvmönster, el, måttkedjor | – |
| **Golv** | golvmönster + golvzoner + golvvärme + befintligt/nytt (allt finns i floor_spec sedan 11–12 okt), skåp streckade | lösa möbler, el | golvlegenden (finns: `FloorLegend`) |
| **El & tak** | el-objekt (finns), taklampor, spots, brytare, uttag, **bågar brytare→lampa (saknas)**, takhöjder/sänkt tak (saknas) | golvmönster, möbler | el-symboler |
| **Mått** | måttkedjor på väggar (finns som "väggmått"), **måttkedjor längs skåprader (saknas i plan, finns i väggvyn)**, rumsareor | mönster, el | – |
| **Rumsblad** (per rum) | plan + alla väggvyer + takplan för ETT rum, som Jossis Bathroom | allt utanför rummet | kakel/kulör-legend |

Mekanism: ett **bladregister** (namn, vilka toggles, legendkälla), läst av en vy, inte en hög `if`
per blad. Per `feedback_agent_readable_architecture` är registret det Renaida svarar med när någon
frågar "varför syns inte golvvärmen?".

**Vad som saknas i datat för att bladen ska bli Jossis** (kodläst 2026-10-13):

- **Golvzon över rumsgräns.** Jossis grå kökszon (nytt golv) går in i vardagsrummet. Våra zoner bor
  inuti ett rum (`floorZones` i rumsformen). Antingen tillåta en zon som spänner över rum, eller låta
  vardagsrummet få en zon "samma som köket". *Fråga till Carl.*
- **Brytare → lampa.** Inget sådant samband finns i el-objekten. Jossis streckade bågar är det en
  elektriker läser först. Ett `controls: [lampId]` på brytaren räcker; ritas som en tunn streckad
  båge i El-bladet.
- **Arbetsområde.** Den vågiga linjen finns inte hos oss. En polygon-anteckning "ingår i jobbet" är
  också det som avgränsar en offert. *Fråga till Carl: är detta något firmorna använder?*
- **Snittmarkeringar A–A i planen** som pekar på väggvyerna. Vi har väggvyerna; markeringen saknas.
- **Noter med hänvisningslinje.** Vi har text, inte text + linje till en punkt. Jossi använder dem
  överallt ("ventilation cut on site").
- **Takplan**: sänkt tak (yta), spotskena (linje med spots), downlights i skåp. Inget av det finns.

## 3. Bänkskivan (beslut och nästa steg)

**Carls beslut 2026-10-13:** skivan ska läsas som **en lång enhet ovanpå de separata skåpen**. Det är
redan så den är byggd (13 okt: `metadata.worktop` på varje underskåp i raden, en skiva per rad i
väggvy och 3D). Hans fråga gäller utseendet i plan: marmorådrad, prickig som sten, eller slät med
tydlig häll och diskho?

**Bedömning:** båda hans skärmbilder har rätt, för olika blad.

- **I planen (arkitektens språk, Jossis Layout/Kitchen):** slät. En **enda kontur** över hela raden
  (med överhänget som en hårfin linje utanför skåpfronterna), diskho och häll ritade som urtag ovanpå
  (de prims finns i grammatiken: diskho med kran, häll med fyra ringar). Skåpens delningslinjer under
  skivan **streckade** (dolda linjer, så ritar Jossi skåpen under golv i Flooring). Ingen textur som
  standard, det blir fult i 1:50.
- **Med toggle "Ytmönster" på, och i 3D:** materialets mönster, genererat som golvmönstren
  (`floorPattern.ts` → CanvasTexture): **ådrat** (marmor/kvartsit), **prickigt** (granit/terrazzo,
  fint prickigt för kvartskomposit), **ådring** (trä), slät (laminat, rostfritt). Mönstret tar
  materialets eller vald kulör. Svaret på "marmor eller prickigt" är alltså: det bestäms av
  materialet, och materiallistan får bli: laminat, trä, **marmor/ådrad sten, granit/prickig sten**,
  komposit, rostfritt.
- **Tjocklek per material:** Jossis sten är 20 mm, laminat är 30. Standard ska följa materialet.
- **Klick i planen:** skivan är inte ett eget klickmål där (den täcker skåpen helt). Skåpet förblir
  det man klickar; Bänkskivedetaljer nås via en rad "Bänkskiva: sten · 1 800 →" i Objektdetaljer för
  ett underskåp, och via skivan i väggvy/3D som i dag.

**Hörn och öar:**

- **Vinkelrad (L):** två rader på väggar som möts i ett hörn blir **en skiva** (en polygon) i plan och
  3D. Jossis kaplista visar att den *beställs* i bitar (830, 1 100, 2 000) med skarvar, så posten är
  en skiva med `pieces[]`. Leverantörens verktyg (Carls bild 2) ritar exakt det: en L-form, lila kant =
  synlig/polerad kant, cirklar = skarvar.
- **Köksö:** skåp ska gå att ställa fritt i rummet (snäpp mot vägg är standard, Carl). Raderna räknas
  då på **riktning + rygglinje** i stället för vägg-id (3D gör redan så, `sceneWorktops.ts`;
  panelen kräver fortfarande en vägg och ska sluta göra det). Två rader rygg mot rygg = en ö-skiva
  över båda; **barhäng** på ryggsidan (300 mm) som val. Fler tankar: skåp som släpps i rummet bör
  snäppa **parallellt med närmaste vägg** (annars står ön 3° snett, det syns direkt i 3D), snäppa
  kant i kant mot andra fria skåp (kantsnäppet finns), och "Köksö" bör finnas som ett paketobjekt
  (två rader underskåp rygg mot rygg, 900×2 400) som ett drag. Väggvyn för en ö är en öppen fråga
  (ingen vägg att titta mot); 3D täcker behovet tills vidare.

**Kaplistan (det som ger affären):** en genererad "Bänkskiva"-sida som Jossis: varje bit som rektangel
med mått, urtag för diskho/häll, blandarhål, stänkskivor (höjd på posten, 150 standard), tjocklek,
material, summa löpmeter. Det är en beställning till stenleverantören och en rad i offerten.

## 4. Universellt: korpus före bygge

Allt ovan ska fungera på fler källor än Jossis vektor-PDF. Det vi kan säga om ritningsfamiljerna:

| Familj | Exempel | Väg i koden i dag | Vad den kräver |
|---|---|---|---|
| **Arkitekt-PDF (vektor)** | Jossis sju blad | `vectorPlan/` (väggar, rum, fixturer, hörn) | flerblads-import som slår ihop lagren (se nedan) |
| **Mäklarskärmbild (raster, ren)** | Hemnet-planer: tjocka svarta väggar, grå fyllning, rumsnamn + m² | `rasterPlan/` (frön, celler, `toPlanWalls`) byggd för handskisser | en egen testfamilj; troligen lättare än skisser men m²-texten ska läsas (den är facit för skalan!) |
| **Handskiss (raster, smutsig)** | H1–H4 | `rasterPlan/` + modellfrön | kortet `raster-import-hand-drawn-seeded-growth` |
| **Foto av pappersritning** | mobilbild, perspektiv, skuggor | ingen | perspektivrättning före raster-vägen |
| **Köksplanerare-utskrift** | IKEA/Marbodal-PDF | ingen | fixturer dominerar, väggarna är tunna |

**Flerblads-import:** Layout + Flooring + RCP av samma plan delar väggarna. Importera alla tre →
rikta in på väggarna (samma CAD-origo, troligen samma sidtransform) → varje blad matar sitt lager:
skrafferingar → golvzoner, symboler → el-objekt, streckade boxar → skåp under något. Mäts på Jossis
tre blad INNAN UI byggs (`feedback_measure_the_signal_before_you_gate_on_it`).

**Korpus:** innan något av detta byggs behöver vi 10 mäklarskärmbilder (Carl), Jossis sju, H1–H4, två
köksplanerare-utskrifter och tre mobilfoton, med ett eval-skript per familj (som
`evals/run-floorplan-raster-sketch.mjs`) som mäter: rum rätt namngivna, väggfel i mm, objekt hittade.
Facit för mäklarplaner finns gratis i bilden: m² per rum.

## 5. Vad importen lär oss för den som ritar från noll

Carls krav: det ska vara kul, intuitivt och smart att bygga helt själv. Det importen ger:

1. **Samma vokabulär.** Importen översätter till VÅRT bibliotek (kortet
   `import-objects-and-surfaces-translated-to-our-library`). Det betyder att en importerad plan och en
   handritad plan är samma sak för alla blad, kaplistor och offerter. Ingen "importerad" andra klass.
2. **Bladen är gratis.** Den som ritar väggar, släpper skåp och sätter golv får Planritning, Golv, El och
   en kaplista utan att veta vad ett RCP är. Det är "Jossis stil utan Jossi".
3. **Paket och kommandon** (finns: köksrad ⌥K, överskåp ⌥U; föreslås: Köksö, badrumspaket) gör att
   från-noll-flödet går på minuter. Det är också det som gör demon rolig.
4. **Export som ritning** (A3, skala, ritningshuvud med projekt/adress/datum/rev, legend, skalstock,
   norrpil) är vad som gör att något ritat från noll kan skickas till en snickare och se ut som
   Jossis. I dag finns bara offert-/faktura-PDF.

## 6. Frågor till Carl (besvaras innan korten byggs)

1. **Dolda linjer i plan:** skåpens delningar under skivan streckade (arkitektkonvention), eller
   heldragna som nu?
2. **Material:** dela "sten" i ådrad (marmor) och prickig (granit)? Standardtjocklek 20 mm för sten?
3. **Köksö:** barhäng 300 mm på ryggsidan som standardval? Snäpp parallellt med närmaste vägg?
4. **Golvzon över rumsgräns** (kökets grå golv in i vardagsrummet): tillåta, eller "samma som köket" i
   vardagsrummet?
5. **Bågar brytare → lampa:** ritas i El-bladet? (elektrikerns första blick)
6. **Arbetsområdet** (vågig linje): vad betyder den hos Jossi, och vill firmorna ha den?
7. **Bladnamn:** Planritning / Golv / El & tak / Mått / Rumsblad?
8. **Vilket blad betalar firman för** (planblad, rumsblad med väggvyer, kaplista)? → in i de fem
   samtalen.
9. **Mäklarskärmbilder:** har du tio att ge korpusen?
10. **Bänkskiveleverantörens verktyg** (dina skärmbilder): vilken tjänst är det? Deras export
    (L-form, lila kant, skarvcirklar) är en bra förlaga för kaplistan.

## 6b. Carls svar samma dag (beslut)

1. **Streckade** delningar under skivan i planen.
2. **Få, motiverade skivmönster**, inte överarbetat: laminat (slät, standard), **marmor** (ådrad),
   **sten** (prickig), **trä** (ådring), **rostfritt** (slät). Skivan ska bära produktinfo som allt
   annat material: fabrikat, produkt, **produkt-URL** och inköpskoppling. Kodläst: kulörposten har
   fabrikat + produkt men ingen URL; inköpskopplingen finns via room_items. URL läggs på posten
   EN gång (`PaintSpec`/materialpost) så golv, kulör, skiva och objekt får den samtidigt.
3. **Köksö:** alternativ om bygget är vanligt. Det viktiga är att man **kan rita allt manuellt som
   egna skivor** i olika material (som Carls specialbyggda kökssoffa): "det är ju bara custom skivor
   av olika sorters material man kan rita ut". Snäpp parallellt med närmaste vägg är bra, så länge
   exakta avstånd går att ange manuellt. Kodläst: eget objekt har bara material skiva/trä och inget
   fält för avstånd till vägg.
4. **Golvzon får gå mellan rum.** Carls följdfråga: delas den vid rumsgränsen eller inte, när samma
   golv löper fritt? Svar nedan (§6c).
5. **Bågar brytare→lampa: ja.** Symbolerna är branschstandard (se §6c).
6. **De vågiga linjerna är inte zoner utan revisionsmoln** (se §6c).
7. Bladnamnen ok. Mått: toggle i alla blad, inte eget blad (§6c).
8. Frågan "vilket blad betalar firman för" var fel ställd. Carls svar: **en optimerad kombination av
   all data som fördelas som digitala instruktioner till varje inblandad byggare**, i text och bild.
   Bladen är alltså per yrkesgrupp, och det är fördelningen som är produkten, inte ett enskilt blad.
9. Skärmbilderna var slumpvalda från Google. Fler mäklarbilder och mer av Jossis material kommer.

## 6c. Svar tillbaka (omdömesmodellen)

**Golvzon mellan rum.** Zonen är en egen yta oberoende av rummen. Rummens kvadratmeter räknas som i
dag (rumspolygonen), zonens kvadratmeter per rum som snittet zon ∩ rum, och Golv-bladets legend
visar båda: "Nytt golv, ek: Kök 12,4 + Vardagsrum 3,1 = **15,5 m²**". Ingen linje ritas där samma golv
löper fritt (Jossis grå yta har ingen). En **hårfin tröskellinje** ritas bara där golvet byter eller
en riktig tröskel finns. Golvläggaren ser en yta och en summa; hemägaren ser m² per rum. Jossis
streck-prick-linjer i dörröppningarna är rumsgränser utan vägg (de finns hos oss sedan importen).

**El-symboler.** Jossi ritar enligt svensk elritningsstandard (SS-EN 60617 / SEK handbok 406): taklampa
= cirkel med kors, strömbrytare = cirkel med ett streck (två streck = trapp/kron), vägguttag =
halvcirkel på väggen med ett streck per uttag, vägglampa = halvcirkel med kors, och **streckad
koppling från brytare till den lampa den styr**. Det är det elektrikern läser, så vi följer det rakt
av. Kodläst: vi har uttag, brytare, dimmer, USB/data/TV-uttag och taklampa; saknar vägglampa, spot,
spotskena, och själva kopplingen. Kopplingen lagras på brytaren (`controls: [lampId]`), ritas i
El-bladet, och en brytare utan lampa (eller lampa utan brytare) markeras i bladet som "ej kopplad",
det är elektrikerns första fråga.

**Revisionsmoln.** Den vågiga "pratbubblan" är CAD-konventionen *revision cloud*: den omsluter det
som ändrats sedan förra revisionen. Belägg i hennes egna blad: Layout rev A säger "mirrored layout to
bathroom, added door, revised number of wardrobes in corridor" och molnen ligger exakt runt badrummet
och korridorens garderober; Flooring rev A "carpet and no heating to hall 2" → moln runt hall 2 +
badrummet; Bathroom rev A "mirrored layout & new position to entrance" → hela bladet i moln. Det är
en feature vi kan ge gratis: **planen får versioner, och skillnaden mellan två versioner ritas som
moln + en revisionsrad i ritningshuvudet**. Byggaren ser direkt vad som ändrats sedan hen fick
ritningen. Kodläst: ingen versionshistorik för planen finns i dag.

**Mått.** Inte ett blad. Väggmått är en toggle redan; måttkedjor längs skåprader (som i Jossis
kökplan) läggs till som del av samma toggle. Standard: av i Planritning (hemägarens blad), på i
Rumsblad (snickarens). Bladen blir: **Planritning · Golv · El & tak · Rumsblad**, med Mått och
Ytmönster som toggles ovanpå vilket som helst.

**Egna skivor i alla material.** Carls princip gör materiallistan till EN vokabulär: samma fem
material (plus skiva/målat) med samma mönster för bänkskiva, eget objekt och i förlängningen
hyllor, bänkar, kökssoffor. Eget objekt får dessutom: exakt avstånd till vägg och till grannobjekt som
fält, stapling (höjd över golv finns), och mönstret i väggvy/3D. Då blir "custom bygge" riktigt: en
kökssoffa är tre skivor trä + en dyna.

## 7. Ordning (förslag)

Uppdaterad efter Carls svar, allt arbetshäst-jobb i den här ordningen:

1. **Bänkskivan färdig som enhet**: plan-kontur med urtag + streckade delningar, fem material med
   mönster bakom Ytmönster och i 3D, produkt-URL på materialposten, hörn (L), öar och fria rader,
   kaplista med stänkskiva.
2. **Egna skivor i alla material** + avstånd till vägg/granne som fält (samma vokabulär).
3. **Golvzon mellan rum** med m² per rum och summa i legenden.
4. **Blad-väljaren**: register + Planritning/Golv/El & tak/Rumsblad, Mått och Ytmönster som toggles.
5. **El enligt standard**: vägglampa, spot, spotskena, koppling brytare→lampa, "ej kopplad".
6. **Korpusen** när Carls bilder kommer; mät innan flerblads-import byggs.
7. **Planversioner + revisionsmoln**, sedan **export som ritning** med revisionsrad.

*Läge 2026-10-13 em: 1–4 klara (bladen till steg 1), 5 pågår. Väggvyn fick ett eget andra varv efter
facit mot Jossis kök och badrum: `vaggvyn-som-universellt-verktyg-2026-10.md` (fem mekanismer, med
ordning). Dess punkt 1, värd-relationen, går före vitvaru- och våtrumskorten.*
