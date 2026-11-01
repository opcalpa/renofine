# Beslut 2026-11-01: Nytt projekt, och väggen som är längre än man tror

*Omdömesmodellens beslut på Carls "kör nu med fable", efter dagens bygge (bugg 1–3, besluten 1–4,
kort 1 och den blinda granskningen av markeringsraden). Varje beslut står på kodens nuläge:
`RenaidaProjectDialog.tsx`, `renaidaProjectFlow.ts`, `CreateProjectDialog.tsx`, `wallSplit.ts`,
`PhaseQuickActions.tsx`. Allt nedan är exekvering för arbetshästen.*

## Sammanfattning

| # | Fråga | Beslut | Storlek |
|---|---|---|---|
| 1 | Nytt projekt: namnfält som primär väg, Renaida som val? | **Ett kort, inte en konversation (reviderad).** "Nytt projekt" = släpp det du har (störst), tre valfria boxar Var, Vad, Vem (+ Mer hopfällt), Skapa. Det som släpps fyller boxarna; Renaida föreslår rum, arbeten och budget efteråt i Översikt. Ersätter chattens första steg och det gömda formuläret. Ingen namnruta. | medel |
| 2 | Ska Tjocklek, Höjd och Väggtyp kunna gälla "bara biten mot Kök", som Rivs? | **Ja, med samma delning som Rivs/Nytt.** Ett klick frågar först (Väggtyp, Rivs, Nytt); en skriven siffra läggs på hela väggen och toasten låter dig snäva in ("Bara mot Kök"). Väggmodellen håller: biten blir en egen vägg ände mot ände. | medel |
| 3 | Kvittens (granskningens skav 3) | Raden och högerklickets rubrik säger **alla rum väggen gränsar till**; Väggtyp bockar den rad som gäller; "Markera hela kedjan" förklarar sig när den saknas. | liten |

## 1. Nytt projekt (reviderad samma kväll efter Carls fråga)

**Första domen, och varför den föll.** Första versionen sa: Renaida förblir den primära vägen, rätta tre saker
runt chatten (namnet, en utgång, knappen efteråt). Carl frågade vad det enklaste sättet att skapa ett projekt
är om man inte orkar chatten, med dagens PL-praktik och hemägarens sätt att planera som grund. Svaret visade
att felet inte sitter i vad Renaida frågar utan i formen: **turordningen**. En chatt visar en fråga i taget,
man ser inte slutet, kan inte hoppa, och varje svar känns som ett åtagande.

**Hur projekt börjar i verkligheten.** Firman: jobbet finns innan appen, i kundens mejl, en adress, en mening,
platsbesökets foton. Projektkortet i Bygglet är tunt (kund, adress, namn) för att man skapar skalet på tio
sekunder och fyller på under veckorna; planeringen händer i offerten. Hemägaren: en längtan och ett rum,
foton på rummet, kanske mäklarens planritning, ingen aning om arbetena. Gemensamt: ingen börjar med ett namn
och ingen med svar. Båda börjar med **var**, **vad** på en rad, och **det de redan har**.

**Beslut: ett kort, inte en konversation.** Knappen heter "Nytt projekt". Kortet uppifrån:

1. **Renaidas rad:** "Har du något redan? Släpp det här, så läser jag. Annars berätta nedan."
2. **Släppytan**, störst: foton, ritning, mejlet från kunden, offerter, projektbeskrivning, en mapp.
   "Välj fil eller mapp"; på telefonen kameran (platsbesöket). Mappsläppet, dokumenttaxonomin och
   bildimporten finns redan.
3. **Tre boxar, alla valfria, alla med röst:**
   - **Var**: adressen. Hemägarens är redan känd från Adresser (ett klick); firman väljer kundens.
   - **Vad**: fritext eller punkter, rum och önskemål ("- nytt kakel - flytta toalett - måla").
     Tolkaren (`parseProjectDescription`) tar redan punkter som arbeten.
   - **Vem**: kund, befintlig eller ny. Bara för proffs.
4. **Mer**, hopfällt: budget, när det ska vara klart.
5. **Skapa**: öppnar projektet direkt. Namnet härleds ("Kök, Odengatan 45" eller "Andersson, badrum"),
   aldrig "Renoveringsprojekt", och ändras på projektsidan.

**Regeln som gör kortet till en mekanism, inte två:** det som släpps läser Renaida ut, och det hon förstod
hamnar i boxarna. Boxarna är kvittot på dokumentet: man ser vad hon fattade och rättar i rutan, i stället för
att lita blint eller svara på frågor. Den som inte har något att släppa skriver i samma rutor. Inte "antingen
dokument eller text": både och, i samma rutor.

**Få boxar.** Den gömda formulärdialogen (namn, adress, datum, budget, fil) är det avskräckande exemplet.
Datum, budget, proffsposter, yta, omfattning frågas inte på kortet; de föreslås efteråt ur det som finns.

**Renaida efteråt, som förslag.** När projektet öppnas ligger rum, arbeten och en grov budget ur det som
skrevs och släpptes som "Renaida föreslår" i Översikt, att ta emot eller strunta i (capture→föreslå→bekräfta,
agentstrategin). Firman får "Förbered offerten" som nästa steg när arbetena tagits emot. Chatten försvinner
inte: den som vill prata med Renaida gör det från Vad-fältet; det är bara inte den enda vägen in.

**Ersätter:** både chattens första steg och den gömda `CreateProjectDialog`. En väg in.

**Kvar från första domen:** ingen separat namnruta som ingång; "Öppna projektet" är det som händer vid Skapa
(ingen offertfråga i vägen); den tomma sidan i 4 s är eget kort (`project-open-empty-page-2026-11-01`).

**Öppet tills tre samtal är gjorda (stående regeln: samtal före kod utanför planeraren):**
- Hur stor andel av firmans projekt börjar med ett dokument (mejl, förfrågan, ritning) mot bara en adress?
  Avgör hur stor släppytan ska vara mot boxarna.
- Vill hemägaren se förslagen direkt när projektet öppnas, eller först när hen ber om dem? Avgör om
  "Renaida föreslår" är en bricka som väntar eller en knapp.
Tre samtal räcker: en firmaägare, en PL i ett större bolag, en hemägare som just börjat. Kortet i sig kan
byggas före samtalen (det är dagens inmatningar i en annan form); förslagsbrickan väntar på svaren.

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
