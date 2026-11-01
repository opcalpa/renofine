# Beslut 2026-11-01: Nytt projekt, och väggen som är längre än man tror

*Omdömesmodellens beslut på Carls "kör nu med fable", efter dagens bygge (bugg 1–3, besluten 1–4,
kort 1 och den blinda granskningen av markeringsraden). Varje beslut står på kodens nuläge:
`RenaidaProjectDialog.tsx`, `renaidaProjectFlow.ts`, `CreateProjectDialog.tsx`, `wallSplit.ts`,
`PhaseQuickActions.tsx`. Allt nedan är exekvering för arbetshästen.*

## Sammanfattning

| # | Fråga | Beslut | Storlek |
|---|---|---|---|
| 1 | Nytt projekt: namnfält som primär väg, Renaida som val? | **Nej. Renaida förblir den enda primära vägen.** Det granskarna led av var tre saker runt Renaida, inte Renaida: namnet som ingen frågar om och ingen ser gå att ändra, sex frågor utan utgång, och fel knapp efter skapandet. De tre rättas. Ingen namnruta, ingen tredje väg. | liten ×3 |
| 2 | Ska Tjocklek, Höjd och Väggtyp kunna gälla "bara biten mot Kök", som Rivs? | **Ja, med samma delning som Rivs/Nytt.** Ett klick frågar först (Väggtyp, Rivs, Nytt); en skriven siffra läggs på hela väggen och toasten låter dig snäva in ("Bara mot Kök"). Väggmodellen håller: biten blir en egen vägg ände mot ände. | medel |
| 3 | Kvittens (granskningens skav 3) | Raden och högerklickets rubrik säger **alla rum väggen gränsar till**; Väggtyp bockar den rad som gäller; "Markera hela kedjan" förklarar sig när den saknas. | liten |

## 1. Nytt projekt

**Vad som är sant i koden.** Dialogen börjar redan med "Beskriv jobbet" (fritext, röst eller foto,
`describe`-steget) och faller till chipfrågorna (typ, omfattning, kund, proffsposter, yta, adress,
budget) bara när beskrivningen inte gav något eller hoppas över. Namnet frågas aldrig: det härleds ur
typen ("Badrumsrenovering") och blir **"Renoveringsprojekt"** när typen är "Annat". Det går att ändra
i förhandsvisningen (`renaida-project-name`), men fältet ser ut som en rubrik tills man råkar klicka på
den. Efter skapandet är den fyllda knappen "Direkt till offert", "Öppna projektet" är avslaget. Den
gömda formulärdialogen (`CreateProjectDialog`: namn, adress, datum, budget, fil) finns kvar bakom
`?setup=`.

**Varför inte namnfältet som primär väg.** Landningen lovar "Beskriv jobbet. Få hela projektet."
Det löftet är Renofines skillnad mot alla verktyg som börjar med en tom ruta, och det är Renaida som
håller det. En primär "Nytt projekt" med namnfält skulle säga något annat än landningen tre sekunder
efter att man klickat på den. Granskarna var dessutom inte långsamma för att Renaida fanns, utan för
att de svarade på sex frågor i rad utan att se en utgång, och sedan landade på fel knapp. Det är
utgångar och kvittens som saknas, inte en annan ingång.

**Beslut, tre saker:**

1. **Namnet står, frågas aldrig.** Från första svaret visar förhandsvisningen namnet som rubrik, prefyllt
   av det som är känt: typ och adress ("Kök · Odengatan 45"), annars beskrivningens första ord, aldrig
   "Renoveringsprojekt". Fältet har en synlig penna och texten "klicka för att ändra" under sig på
   första skärmen, inte bara som title. Samma sak på telefonens granskningsruta.
2. **En utgång från varje fråga.** Efter beskrivningen eller typfrågan finns under chipsen en rad "Skapa
   projektet nu, fyll i resten senare" som hoppar till granskningen med det som är känt. Den som vill rita
   är framme på två klick; den som vill ha offerten svarar vidare. "Hoppa över" per fråga står kvar.
3. **Efter skapandet är "Öppna projektet" den fyllda knappen.** "Förbered offerten till Anna" visas som
   avslaget val bara när en kund namngetts; "Granska & justera kalkylen" försvinner ur rutan (den nås i
   projektet, det är samma kalkyl). Skäl: den fyllda knappen ska leda dit arbetet fortsätter för alla
   roller; offerten är ett av stegen, inte målet, och båda granskarna ville till ritningen.

**Inte beslutat, eget kort:** "Öppna projektet" gav 4 sekunder tom sida. Det är ett laddningstillstånd
som saknas, ingen flödesfråga.

**Vad som INTE görs:** ingen "Skapa bara med ett namn"-länk, ingen tredje väg. Den gömda formulär-
dialogen får ligga kvar gömd tills ett användartest säger något annat.

## 2. Väggen som är längre än man tror

**Vad som hände.** Väggen mellan kök och hall var efter importen och Rätta en vägg på 6 200 mm som
också går förbi badrummet (det är väggmodellens regel: väggar i linje med samma tjocklek är en vägg).
Granskaren bytte den till Lättvägg 70 mm och fick, tyst, nya ytor i Badrum och Sovrum. Rätt resultat
("bara biten mot Kök, väggen delas") finns i dag bara under Rivs/Nytt, som redan har delningen
(`wallParts`, `applyPhaseToPart`, "Bara biten mot {{room}} (väggen delas)").

**Beslut.** Tjocklek, Höjd och Väggtyp får samma delning som Rivs/Nytt, och en regel som täcker alla
former av inmatning:

- **Ett klick kan fråga först.** Väggtyp-raderna (Yttervägg, Innervägg, Lättvägg, Skiljevägg) öppnar,
  när väggen har delar mot flera rum, samma lilla lista som Rivs: "Bara biten mot Kök (väggen delas)",
  "… mot Badrum", "Hela väggen". Har väggen inga delar läggs valet på direkt, som i dag.
- **En skriven siffra läggs på hela väggen, och toasten snävar in.** Tjocklek 70 eller Höjd 1 200
  gäller hela väggen (man kan inte fråga mitt i skrivandet utan att tappa siffran). Toasten säger
  "Hela väggen är 70 mm nu, mot Kök, Hall och Badrum" med knapparna "Bara mot Kök" (en per rum, högst
  tre) och "Ångra". "Bara mot Kök" delar väggen och ger bara den biten det nya värdet, ett ångrasteg.
- **Väggmodellen håller.** Biten med annan tjocklek eller höjd blir en egen vägg ände mot ände
  (CLAUDE.md 27 okt: ett språng är väggar, aldrig en vägg), och den slås inte ihop igen eftersom
  "Slå ihop" kräver samma tjocklek och höjd. En halvvägg mot ett rum är exakt samma sak med höjden.

Det är inte två mekanismer för en betydelse: regeln är en, "klick frågar före, siffra ångras efter",
och den följer av att siffror skrivs och klick klickas.

## 3. Kvittens, så att man ser vad man gjorde

Granskningens tredje skav var att ändringar inte syns. Tre små saker, alla i markeringsraden:

- **Raden och högerklickets rubrik säger alla rum.** "Längd 6 200 mm invändigt mot Kök, Hall och Badrum"
  och rubriken "Vägg mot Kök, Hall och Badrum" när väggen gränsar till flera rum (i dag "mot Kök" och
  "Vägg i Hall", två olika svar på samma fråga). Då ser man före bytet att väggen är längre än man tror.
- **Väggtyp bockar den rad som gäller** (tjockleken matchar förvalet) och Skiljevägg-raden visar sitt
  läge, så Lättvägg syns som vald efter valet.
- **"Markera hela kedjan" förklarar sig när den saknas:** en grå rad i ⋯, "Inga väggar ände mot ände
  med den här", i stället för tystnad. Samma rad in i högerklickets Markera ▸, bredvid "likadana".

Speglingen av ett lådskåp som inte syns, och "Utförande: Hel 1 850" efter höjden 1 900, är egna
småkort; de rör objektpanelen, inte raden.

## Ordning för arbetshästen

1. § 3 kvittens (liten, rör bara raden och menyn, inga datamodeller).
2. § 2 delningen för Tjocklek/Höjd/Väggtyp (medel; återanvänd `wallParts` och `applyPhaseToPart`,
   generalisera den senare till "lägg värdet på biten").
3. § 1 de tre sakerna i Renaida-dialogen (liten ×3) och buggkortet om den tomma sidan.

Varje punkt får blind granskning före "klart" enligt CLAUDE.md, och golden före push.
