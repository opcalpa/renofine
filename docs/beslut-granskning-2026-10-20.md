# Beslut efter granskningen 2026-10-20

*Omdömesmodellens rekommendation till Carl, kväll 20 okt. Underlag: `docs/granskning-vision-gap-2026-10-20.md`
(åtta kartläggare, levande tester). Varje påstående nedan som bär ett beslut är kontrollerat mot kod,
prod-databas eller PostHog i kväll; där granskningen hade fel sökväg står den rätta här.*

## Sammanfattning på en skärm

| # | Beslut | Rekommendation | Storlek |
|---|---|---|---|
| 1 | P0-säkerhet | Profilläckan är stängd i kväll. Resten (öppna modellfunktioner, bildproxy, Pinterest-nyckel, Replay) är exekvering: gör den först, före allt nytt. | ~1 dag |
| 2 | Figurschema och version | Ja, men den billiga formen: spara hela figuren med en **blocklista** i stället för dagens handskrivna tillåtlista, rundturstest över alla fält, `schema_version` på raden. zod senare, när AI-kommandona behöver det. | ~1 dag |
| 3 | v1:s öde (mobilen) | Ta bort v1. Ge v2 bara titta/panorera/zooma på telefon ("rita på en dator"), inte en ritmodell för touch nu. mm-bytet görs som `schema_version 2` vid läsning, inte som stor datamigrering. | 3–5 dagar |
| 4 | Produkt- och platsrelationer | Dela på frågan. Platsen (härlett rum, en status, länk i panelen): ja, nu. Produkttabell: **nej, inte förrän en användare har produktdata.** | 2 dagar / 0 |
| 5 | Typkontroll som grind | Ja, som spärrhake: felräkning per katalog får aldrig växa, och `editor/` hålls på noll (6 fel i dag). | ½ dag |

Ordning: 1 → 2 → 5 → 4 (plats) → 3. Ungefär en och en halv vecka med arbetshästen. Allt är exekvering
efter detta dokument; inget behöver omdömesmodellen förrän 3 är klart och frågan om touch kommer tillbaka.

## Vad som styr omdömet

Tre fakta väger tyngre än granskningens vägkarta:

1. **Ingen utomstående ritar.** Alla 669 figurer som rörts senaste 90 dagarna ligger i 18 projekt som ägs av
   Carls egna konton eller testkonton. Inga externa, inga anonyma gäster (prod-DB i kväll).
2. **Telefonen används inte för planeraren.** PostHog senaste 90 dagarna: planerarsidor 345 visningar av 8
   personer på desktop, 14 visningar av 5 personer på mobil, varav 10 är demot. Inget ritande på telefon
   går att belägga. (Prod-appen var oinstrumenterad i maj; siffrorna är sedan dess, så de kan vara låga,
   men proportionen är entydig.)
3. **Carls beslut 13 okt står:** planeraren är bärande, "top notch" före samtal med firmor. Alltså ska
   grunden under planeraren bli pålitlig innan fler funktioner läggs på den, inte efter.

Den tyngsta risken i granskningen är inte en bugg utan en vana: varje nytt fält som läggs på figuren sparas
inte om ingen minns att skriva in det i `shapeToRow`. Det har hänt tre gånger (rotation, `sides`, nu `hidden`
och `groupId`). Så länge det mönstret finns blir varje planerarfunktion en risk för tyst förlust. Därför
kommer beslut 2 före allt annat utom säkerheten.

## 1. P0-säkerhet: gjort och kvar

**Gjort i kväll (arbetshästen):** `profiles` syns bara för dem du jobbar med (projekt, adresser,
meddelanden, demot, admin). En anonym demobesökare läste 29 e-postadresser före; nu 2 (demots seedade).
Hitta proffs läser ett proffskort med bara företagsfält. Mätt på alla 36 användare: ingen tappar någon
appen visade. Svarstiden är som före (0,2 s) efter en omskrivning; första versionen gav 3 s, se
minnesnoten `feedback_profiles_policy_set_once`.

**Kvar (kort `security-p0-rest-2026-10-20`):** `translate-comments` svarar utan inloggning, `help-bot`
utan gräns, `proxy-image` hämtar valfri URL och skriver med servicenyckel, `send-project-invitation`
bygger länk ur `Origin`, Pinterest-hemligheten ligger i bundlen (rotera den först, sedan flytta),
Sentry Replay visar text omaskerad. En gemensam `requireUser()` plus en limiter i `_shared/` löser de
fyra första på en gång. Demots enda teammedlem var Carls eget gmail-konto med telefonnummer; bytt 20 okt mot en seedad
projektledare på @renomate.demo.

För användaren: ingen främling kan längre läsa ditt telefonnummer, och snart kan ingen köra vår AI gratis
på vår nota.

## 2. Figurschema och version: ja, i den billiga formen

**Läget, verifierat.** `src/components/floormap/utils/shapeRow.ts` (inte `editor/utils/` som granskningen
skrev) räknar upp 44 fält för hand. `FloorMapShape` har 68. Det som aldrig når databasen i dag:
`hidden`, `groupId`, `isGroupLeader`, `opacity`, `strokeWidth`, `textStyle`, `fontSize`, `textRotation`,
`hasBackground`, `dimensions3D`, `position3D`, `rotation3D`, `assets`, `templateInfo`, `attachedToWall`,
`startShapeId/endShapeId` med ankare. Inget rundturstest finns. Baseline-signaturen byggs ur samma lista,
så en ändring i ett bortglömt fält räknas inte ens som en ändring.

**Två vägar.**

- *zod-schema per figurtyp* (granskningens förslag): rätt på sikt, 1–2 dagar, och det blir sex scheman
  att hålla i takt med en typ som redan är bred. Vinsten (validering vid läsning, AI-parametrar) behövs
  först i Fas F.
- *Genomsläpp med blocklista:* `shape_data` = hela figuren minus runtime-fält (`selected`, `planId`,
  `id`, `type` och det som har egna kolumner). Nya fält sparas per definition. Ett enhetstest går
  igenom varje nyckel i `FloorMapShape` och kräver `load(shapeToRow(s)) ≈ s`. Timmar, inte dagar.

**Rekommendation:** blocklistan nu, zod när AI-kommandona (Fas F) behöver runtime-scheman; då finns
rundturstestet redan och säger om schemat tappar något. Lägg `schema_version integer default 1` på
`floor_map_shapes` i samma veva: den kostar inget och är nyckeln till beslut 3.

Samma arbetspass ("ingen tyst dataförlust") tar även: `room_id`-kaskaden byts till SET NULL för allt som
inte är rummets egen polygon (DATA-02, bekräftad i migrationen 20260319090000), aldrig full skrivning
utan bekräftad baseline (DATA-03), rumsraden raderas som effekt i samma historiksteg så Cmd+Z inte lämnar
ett dött `roomId` (DATA-04), och en sparstatus i v2 ("Sparat / Sparar / Kunde inte spara") plus varning
när man lämnar med osparat. Acceptans: granskningens test 8 och 12 gröna mot testkontot, i golden.

För användaren: det du döljer, grupperar eller stilar är kvar när du kommer tillbaka, och att ta bort
ett rum tar inte med sig möblerna.

## 3. v1:s öde: ta bort den, utan att bygga touch först

**Läget.** v2 på ≥768 px, v1 på telefon (`editor/flag.ts`). v2 har ingen touch-hantering alls (inget
`pointerType`/`touch` i `ToolController`). v1 är ~13 000 rader (`UnifiedKonvaCanvas` 4 422,
`PropertyPanel` 1 562, `store.ts` 1 306, tio shape-filer, `MobileCanvasToolbar`) och 112 av de 306
typfelen. `units.ts` säger själv att mm-bytet väntar på att v1 tas bort.

**Varför inte "ge v2 en touch-modell och ta sedan bort v1"** (granskningens Fas B): en touch-modell för
ritande (dra vägg med finger utan att panorera, pinch som inte flyttar, handtag stora nog) är ett
projekt på veckor, och ingen ritar på telefon i dag. Att låta den vägen blockera borttagningen av v1
betyder att dubbla motorer, px-world och 112 typfel ligger kvar under hela planerarsatsningen.

**Rekommendation, i tre steg:**

1. **v2 på telefon i tittläge.** Panorera med ett finger, zooma med två, tryck markerar och visar
   panelen i läsläge. Ritverktygen är dolda med raden "Rita på en dator; här kan du titta och mäta."
   Det är en dag, och det är ärligare än v1, som låter hemägaren rita med en motor som inte kör
   rumsförsoningen.
2. **Ta bort v1** med `PropertyPanel`, `MobileCanvasToolbar`, legacy-katalogerna i biblioteket och
   `flag.ts`. `AIFloorPlanImport.tsx` importerar från v1 och måste pekas om eller tas bort.
3. **mm via version, inte via migrering.** `schema_version 1` = px-world (0,1 mm per enhet),
   `schema_version 2` = mm. Laddaren konverterar version 1 vid läsning, sparningen skriver alltid 2.
   Ingen stor migrering över 352 migrationers data, ingen natt med kopia; raderna byter version när de
   ändå sparas. `mmToWorld/worldToMm` blir identitet när alla rader är 2, och CLAUDE.md:s "mm" blir sant.

**Vad detta avgör för produkten, och som Carl bör säga ja till uttryckligen:** Renofines planerare är
ett desktopverktyg. Telefonen är för att titta på ritningen och för fältet (rapporter, foton), inte för
att rita. Visionen säger "hemägare utan arkitekt", och hemägare har telefoner; men beläggen säger att de
ritar vid en dator när de ritar. Touch för ritande blir ett `user-research`-kort som öppnas när en
telefonanvändare faktiskt försöker, inte före.

För användaren: på mobilen ser du samma ritning som på datorn, med rätt mått, och den säger rakt ut var
du ritar.

## 4. Produkt och plats: dela på frågan

**Platsen (TWIN-01/02/03): ja, nu.** `placeObject.ts:89-98` stämplar `roomId` vid placering och inget
uppdaterar den vid flytt (bekräftat live: uttaget 8 m utanför rummet är kvar "i Kök"). Installerad-status
finns både i `metadata.installStatus` (v2-panelen) och `room_items.install_status` (arbetarvyn), utan synk.
Åtgärden är liten och gör tvillingen sann åt båda håll: härled rummet i `roomItemSync` vid varje commit
(punkt-i-polygon mot rummets insida, en funktion, en tolerans), skriv `roomId`-patchen i samma
historiksteg, spegla till `room_items.room_id`; låt panelen läsa och skriva `room_items.install_status`
och ta bort metadata-kopian; montera `ObjectRoomItemSection` i v2-panelen. Acceptans: granskningens
test 11, och "markera installerad på datorn, arbetarvyn ser det".

**Produkttabellen (PROD-01): nej, inte än.** Verifierat i prod: `room_items.detail` innehåller en enda
nyckel (`finish`) på en rad; `materials` har ingen `product_url`-kolumn; ingen användare har lagt in en
produkt någonstans. En `products`-tabell i dag är en tom tabell med ett schema vi gissat. Det strider mot
"samtal före kod" för allt utanför planeraren, och mot junibeslutet att inte bygga möbelkatalog.
Det som däremot är gratis och rätt: utse `room_items` till det enda stället för "vad är det här"
(`detail` jsonb bär namn, länk, pris tills vidare) och sluta skriva produkttext på de andra fyra ställena.
När första firman klistrar in en artikel med pris blir `detail` kolumner, och då vet vi vilka.

För användaren: drar du uttaget till badrummet hamnar det i badrummets lista, och det hantverkaren
bockar av i fält syns på din ritning.

## 5. Typkontroll som grind: spärrhake, inte stor städning

**Läget, mätt i kväll:** 306 fel. `components/floormap` 118, varav `editor/` **6** och v1-filerna 112;
`components/project` 85; resten spritt. `typecheck-strict.sh` stoppar bara koder som kraschar vid körning.

**Rekommendation:** gör `typecheck-strict.sh` till en spärrhake. En incheckad baseline med felräkning per
toppkatalog; bygget stoppar om någon katalog har fler fel än baseline, och baseline får bara skrivas
ned. Första steget: rätta de 6 i `editor/` och sätt `editor/`, `lib/vectorPlan`, `lib/rasterPlan` till
noll. v1-borttagningen (beslut 3) tar 112 fel gratis. `components/project` (85) städas aldrig som
projekt; den krymper när filer ändå rörs, och spärrhaken ser till att den aldrig växer.

För användaren: inget synligt, men färre "det bara slutade fungera" efter en ändring någon annanstans.

## Vad som inte ändras av detta dokument

- Granskningens Fas D (väggvy och 3D ur samma väggsidemodell), E (yrkespolish) och F (AI mot
  kommandoregistret) står kvar som de är; de kommer efter ovanstående och efter facit mot Jossis blad.
- "Samtal med firmor" är fortsatt parkerade på Carls beslut 13 okt. Men när 1–5 ovan är gjorda är
  planeraren det granskningen kallar "minsta trovärdiga produkt", och då är frågan om samtalen värd
  att ställa igen.
- Ingen procentsiffra på mognad; granskningens skäl gäller.

## Nästa steg, konkret

1. Arbetshästen tar `security-p0-rest-2026-10-20` (beslut 1).
2. Sedan passet "ingen tyst dataförlust" (beslut 2) med test 8 och 12 i golden.
3. Spärrhaken (beslut 5).
4. Platsen (beslut 4).
5. Tittläge på telefon, bort med v1, mm via version (beslut 3). Blind granskning på 390 px före "klart".

**Carl beslutade samma kväll:** mobilen är bara för att granska, se detaljer och få instruktioner visuellt,
inte för att bygga ritningar (regel i CLAUDE.md). Demots teammedlem är bytt mot den seedade projektledaren
"Sara Holm" på @renomate.demo (migration `20261020150000`).
