# Väggvyn som universellt verktyg: fem mekanismer, inte femton objekt

*Analys på omdömesmodellen 2026-10-13 em, andra varvet efter facit mot Jossis kök och badrum
(`elevation-parity-jossi-kitchen-bathroom`, utfört samma dag på arbetshästen). Carls fråga: hur kan
köket och badrummet återskapas så att verktyget når sin vision om ett universellt, flexibelt verktyg?
Underlag: Kitchen.pdf och Bathroom.pdf, facitets skärmbilder i
`~/PA/Documents/Projekt/Renofine/Design/Granskning/2026-10-13-facit-jossi/`, och motorn kodläst
(`RoomElevationView.tsx`, `elevation/`, `objectLibrary/grammar/`, `types.ts`).*

## 1. Vad facitet sa, och vad det inte sa

Facitets slutsats var: "det som saknas är våtrumsobjekten och integrerade vitvaror, inte motorn".
Det stämmer för de här två rummen. Men frågan är nu en annan: inte "kan vi rita Jossis badrum" utan
"kan vi rita vilket badrum som helst". Då är svaret att motorn har fem hål, och varje nytt objekt
som läggs till utan att hålen täpps blir ett specialfall i någon vy. Det är precis det kortet
`object-library-intake-flow` varnar för: "det som gör objekt dyra är att varje vy har egna
specialfall".

Så här ser Jossis två blad ut om man sorterar elementen efter *vilken mekanism* de kräver, i stället
för efter objekt:

| Mekanism | Jossis element som kräver den | Finns i dag |
|---|---|---|
| **Objekt i objekt** (värd) | ugn i ugnsskåpet, fläkt i överskåpet, uttag inne i hyllan, toppskåp på kylen, tvättställ nedsänkta i kommoden, lampor på spegeln, spolplatta ovanför WC | Nej. Enda värden är en vägg (`wallRelative.wallId`). |
| **Väggen har profil** | nischer över karet (med mått), låg vägg i linje med bänken, glasvägg | Delvis: väggen har `heightMM` (låg vägg går). Nisch, urtag och glas saknas; en väggsida är en platt rektangel med ett nedre band. |
| **Vyn är ett snitt, inte en vägg** | elevation BB (hyllan från sidan), snittmarkeringar A–A i planen, ekhyllan mot glasväggen, köksön | Nej. En sida per väggsträcka; objekt utan vägg-id ritas aldrig (`segmentObjects` returnerar `[]` utan vägg). |
| **Grupp som ett objekt** | platsbyggd ekhylla (tio skivor), kökssoffan, täcksidor | Delvis: `groupId`/`isGroupLeader` finns men bara för mallar; ingen grupp har mått eller kaplista. |
| **Ritningens anteckningar** | måttkedja 13·800·13·600 under skåpen, noter med hänvisningslinje, revisionsmoln, ritningshuvud | Nej. Väggvyn har väggens höjdmått och bandets etikett; en not är ren text. |

Allt annat på bladen (fronter, sockel, bänkskiva, kakelband, uttag med höjd, dörrar, toppskåp) finns
redan, och ser i facitets skärmbilder ut som Jossis linjespråk. Det är därför andra varvet handlar
om mekanismer: objekten är billiga när mekanismen finns och dyra när den saknas.

## 2. De fem mekanismerna

### 2.1 Värd: ett objekt kan sitta i eller på ett annat objekt

Det här är det viktigaste hålet, för det står bakom Carls princip (a) från kortet
`kitchen-integrated-appliances-facit`: *aldrig dubbla lager ovanpå varandra*. I dag kan den principen
bara byggas som ett specialfall per par (ugn+skåp, ho+skiva, mikro+överskåp, tvättställ+kommod, lampa+
spegel). Med en värd-relation blir den EN regel.

**Modell:** ett objekt får `host: { id, kind: 'wall' | 'object' | 'ceiling' | 'floor' }` med läge
relativt värden. Väggen är redan en värd (`wallRelative`), så det är en generalisering, inte en ny
idé. Ett barn följer sin värd när den flyttas, kopieras och tas bort, och **tar över sin del av
värdens front** i väggvy och 3D (grammatiken får en lista "urtag" från barnen, ritar fronten runt
dem). Taket som värd ger downlights, spotskenor och nedsänkt tak på en gång, och är det som saknas för
att `plan-ceiling-lamps-cover-fixtures` och takplanen i `plan-sheets-as-filters` ska bli rätt.

**Vad det ger direkt:** ugnen i skåpet, kyl med toppskåp, hon i skivan, tvättställ i kommoden, lampor
på spegeln, fläkt i överskåp, uttag inne i hyllan (Jossi: "renova outlets to inside of shelf"),
spolplatta över WC. Åtta av facitets rader, en mekanism.

### 2.2 Väggen har profil: nisch, urtag, glas

En nisch är en öppning som inte går igenom. Öppningar finns redan (dörr, fönster, med `sillHeightMM`
och bredd); en nisch är samma post med `through: false` och `depthMM`. Då ritas den i väggvyn som ett
urtag med mått (Jossis två nischer 300 höga över karet), i planen som ett hack i väggen, och i 3D som
ett hål i väggens mesh. Samma post ger urtag för spegelskåp och infällda hyllor.

Glasvägg = väggens material (väggen har redan `heightMM`; den saknar ett material som väggvyn ritar
annorlunda). Låg vägg finns redan. Ett band per väggsida räcker tills en kund visar något annat;
Jossis "kaklad hylla bakom kommoden" är ett eget objekt, och stänkskivan hör till bänkskivan.

### 2.3 Vyn är ett snitt genom rummet, inte en vägg

Jossis elevation BB tittar på ekhyllan *från sidan*, genom rummet, och planen bär snittmarkeringarna
A–A och B–B som säger var man står. Vår vy är "vägg N i rum R" och visar bara objekt som har just den
väggens id. Det är därför en köksö, en halvö, en hylla mot en glasvägg eller ett fristående badkar
aldrig syns i väggvyn (kortet `worktop-corners-and-islands` lämnade medvetet "väggvy för en ö").

**Modell i två steg.** Steg 1 (litet, stort värde): väggsidan visar alla objekt i rummet som står
inom ett djup från väggen, projicerade på väggens linje efter sin position, inte efter sitt vägg-id.
Objekt närmare betraktaren ritas framför. Då syns ön, det fria karet och hyllan mot glasväggen, och
`segmentObjects` slutar kräva `wallRelative`. Steg 2: en snittlinje är ett eget objekt i planen
(två punkter + blickriktning), väggvyerna är de automatiska snitten precis innanför varje vägg, och
en egen snittlinje ger BB-vyn. Snittmarkeringarna i planen kommer då gratis ur samma data.

### 2.4 Grupp som ett objekt

Redan beslutat i `site-built-shelf-as-one-object` (Carl: platsbyggt med mm-precision, bredare än
hyllan). Tillägg från kodläsningen: `groupId` + `isGroupLeader` finns i `types.ts` och `store.ts`
(`getShapesInGroup`, `selectGroup`) men används bara av mallar. Steg 1 i kortet (gruppera egna
skivor) kan återanvända dem i stället för att bygga en ny gruppmodell. Gruppen behöver två saker
mallarna inte har: ett mått (bredd/djup/höjd ur skivorna) och en kaplista (som bänkskivans).

### 2.5 Ritningens anteckningar: härledda först, skrivna sedan

Det som skiljer en ritning från en skiss är anteckningarna, och de är av två slag:

- **Härledda ur datat**, gratis när de väl är byggda: måttkedja längs objektraden i väggvyn
  (13·800·13·600·600·600·800, det en snickare bygger efter), snittmarkeringar (ur 2.3), "ej kopplad"
  på El-bladet (byggs nu), höjd över golv på uttag (finns). Väggvyn har i dag bara väggens höjdmått
  och öppningskedjan; **kedjan längs objekten är det enskilt viktigaste för att vyn ska gå att bygga
  efter**, och den är billig: samma kod som öppningskedjan, över objektens kanter och gliporna.
- **Skrivna av användaren**: not med hänvisningslinje (text + ankare på ett objekt eller en punkt),
  revisionsmoln (ur planversioner, se `ritningar-som-lager` §6c), ritningshuvud och skalstock vid
  export. Dessa väntar: de kräver ankare (ett objekt, en vägg, en punkt) som överlever att planen
  ändras, och det är värt att bygga en gång, inte per not-typ.

## 3. Två saker som syns i skärmbilderna

1. **Höjdetiketterna skräpar.** Varje objekt med höjd över golv får "↑1.40 m" under sig, alltid
   (`RoomElevationView.tsx:3398`). I köket står fem "↑1.40 m" under överskåpsraden och "↑1.14 m" under
   varje uttag. Jossi måttsätter en gång per rad och med en måttlinje. Etiketten bör synas för valt
   objekt och när Mått är på, annars inte. En rad kod, "gör inget fult".
2. **Takhöjd sätts vägg för vägg.** Badrummets 2 250 krävde fyra Väggdetaljer. `wall.setHeight` tar
   redan `ids[]`, så "Samma i resten av rummet" (som kakelbandet har) är en knapp, inte en modell.
   Taket som värd (2.1) gör på sikt takhöjden till en rumsegenskap, men knappen behövs nu.

## 4. Ordning

Allt arbetshäst-jobb, efter att el-kortet (`electrical-symbols-standard-and-switch-links`, pågår i
en annan session) är committat. Ordningen följer regeln *mekanism före objekt*: de två P1-korten med
objekt (vitvaror, våtrum) byggs *genom* 1 och 2, inte före.

1. **`object-host-relation`** (2.1). Sedan `kitchen-integrated-appliances-facit` (ugn, kyl med
   toppskåp, varianter hel/halv, gångjärn) och `bathroom-wet-room-objects` genom den.
2. **`elevation-dimension-chain-along-objects`** (2.5, härledd). Liten, gör vyn byggbar.
3. **`wall-niche-and-glass`** (2.2). Nischen i våtrumskortet flyttar hit.
4. **Två rader:** `elevation-height-labels-on-demand`, `room-ceiling-height-same-in-rest-of-room` (3).
5. **`elevation-free-objects-and-section-lines`** steg 1 (2.3). Steg 2 när ön eller BB-vyn efterfrågas.
6. `site-built-shelf-as-one-object` på `groupId` (2.4), sedan noter med ankare och planversioner.

**Motbevisförsök för hela analysen:** är det här att bygga arkitektur i stället för att skeppa objekt?
Testet är facitets egen siffra: 15+ saknade objekt på två rum, och varje objekt kostar en timme för
att varje vy har egna specialfall. Med 2.1 på plats är ugnen i skåpet en grammatikregel och en
definition; utan den är den tre specialfall (väggvy, 3D, plan). Mekanismerna är det som gör
`object-library-intake-flow`:s "en fil, ett test" sant.
