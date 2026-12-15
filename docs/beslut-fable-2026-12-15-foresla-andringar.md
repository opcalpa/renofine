# Dela ritningen som ett dokument: ändra, föreslå, godkänn (omdömesmodellen 2026-12-15)

- **Action:** den som fått länken ritar som vanligt på datorn. Ändringarna sparas som förslag i ägarens ritning, och
  ägaren godkänner eller avvisar dem en i taget.
- **Goal:** ett fel i ritningen rättas av den som ser det, i stället för att beskrivas i ett sms. För Renofine:
  mottagaren har gjort något eget innan vi ber om en adress, och det är då man vill spara.
- **Evidence:** *uppmätt:* motorn klarar att godkänna en ändring utan de andra (§ 4). *Antagande:* att mottagare vill
  ändra. Stöd: gästtratten 813 → 36 → 0 konton, att börja från tomt papper är för långt.
- **Measure:** systern ändrar minst en sak och sparar, inom en vecka efter push. Sedan i PostHog: öppnade → ändrade →
  sparade.
- **Plan B:** öppnar folk länken men ändrar inget: sluta bygga på godkännandet, behåll Spara egen kopia.

Carls ord 15 dec: "lika simpelt som om jag skapar och delar ett google doc". Förslaget är ritat på canvasen
"Renofine – förslag", raden 15 dec (tre klickbara blad på Gotlandsgatans riktiga ritning).

## 1. Två roller, inga fler

**Ägaren** har ritningen. **Mottagaren** har länken. Yrke styr ingenting: projektledare, bostadsägare och arkitekt
gör samma sak på samma sätt. Den som är inbjuden i projektet med rätt att ändra ritar direkt, som i dag.

| | Ägaren | Mottagaren |
|---|---|---|
| Ser | sin ritning, och vad andra föreslår | ägarens ritning med sina egna ändringar ovanpå |
| Ändrar | direkt | direkt i sin vy, som förslag i ägarens |
| Bestämmer | godkänn, avvisa | spara egen kopia och göra vad som helst |

Mottagare ser inte varandras förslag.

## 2. Mottagaren

1. Öppnar länken och ritar med de vanliga verktygen. Inget särskilt läge.
2. En rad mitt nere har tre lägen på samma plats:
   - inget ändrat: "Prova fritt. Calles ritning ändras inte."
   - ändrat: "2 ändringar · finns bara i den här webbläsaren" + **Spara ändringar**
   - sparat: "✓ Sparat. Calle ser 2 ändringar"
3. Spara ändringar frågar namn och e-post, inget lösenord (samma väg som "Spara min ritning"), och ger två val:
   **Föreslå i Calles ritning** eller **Spara egen kopia**. Den som redan är inloggad slipper fälten.
4. Efter det sparas nya ändringar av sig själva. Ångrar man något försvinner det ur förslaget.

**Inget Skicka-steg.** Ägaren ser läget som det är nu, som i Google Docs. Den som vill prova ifred sparar en egen kopia.

**Telefonen visar bara.** Ingen rad över ritningen, bara orden "Ändra på datorn" uppe till höger. Ett tryck ger
"Skicka länken till mig". Dagens rad "Titta runt … Rita din egen bostad" tas bort på telefonen.

## 3. Ägaren

1. Uppe till höger: "Anna har ändrat 4 saker". Den försvinner när allt är avgjort (Modulreglerna: väntar på dig).
2. Ett klick öppnar dockan vid vänsterkanten, samma som importens frågor: en ändring i taget, ‹ 1 av 4 ›. Planen visar
   det nya i blått och det gamla streckat. **Före · Efter** gäller alla vyer, också 3D.
3. **Godkänn** ändrar ritningen. **Avvisa** lämnar den. Båda går att ångra. "Godkänn alla 4" sist.
4. Fungerar på telefonen också: att godkänna är att granska.

## 4. De tre svåra frågorna

**Ägaren ändrar under tiden.** Mottagaren har ingen fryst kopia. Vi sparar *ändringarna*, och hens vy är alltid ägarens
ritning som den är nu med ändringarna ovanpå. Har båda ändrat samma mått säger kortet det: "Anna: 1 400 mm. Du har också
ändrat det, till 1 000 mm." med **Ta Annas** och **Behåll mitt**. Har ägaren tagit bort saken faller förslaget.

**En ändring bygger på en annan.** En ändring är det som inte kan stå för sig självt. En ny vägg, dörren i den och
rummet den skapar är en ändring. Grannväggar och rum som bara följer med är ingen egen ändring.

*Provat i motorn 15 dec* (testplan med fem väggar, dörr och garderob; mottagaren flyttade en vägg och garderoben och
ritade en ny vägg med dörr):

| Prov | Utfall |
|---|---|
| Bara väggen godkänd | resten ligger kvar som förslag |
| Bara garderoben godkänd | resten ligger kvar |
| Ny vägg + dörr + rum ihop | ritningen hel, resten kvar |
| Ny vägg + dörr utan rummet | fel: ägaren får ett eget rum, mottagarens blir ett extra |
| Nya dörren utan sin vägg | fel: en dörr på ingenting |
| Ägaren breddade dörren, godkände sedan väggen | ägarens dörr orörd |
| Ångra efter godkänn | ritningen som före |
| Allt godkänt | exakt mottagarens ritning |

**Samtalet.** Regeln säger inga trådar på objekt eller rum (0 av 161 kommentarer sitter på ett objekt). Den står kvar.
En ändring är ett ärende med ett slut, så tråden hör till *ändringen* och stängs när den avgörs. Godkänn och Avvisa är
Resolved; ingen egen knapp för det. Ny regelrad, väntar på Carls ja: "Ett förslag har en tråd, och den dör med beslutet.°"

## 5. Bygget, i tre steg

**S1. Mottagaren ändrar och sparar egen kopia.** Ingen ny tabell.
- `SharedPlan` öppnar skrivbart på datorn. `isReadOnly` delas i två: får röra ritningen, får skriva till projektet.
  `writesToProject()` ska svara nej för länken, som för demot: inga rum, inköp, jobb eller filer skrivs.
- Ändringarna i webbläsaren med egen nyckel per ritning (demots nyckel är EN och får inte delas).
- `saveDemoDrawing` + `copyShapesForNewPlan` gör kopian. Hela ritningen följer med, inte bara det ändrade. Underlagsbilden
  gör det inte, den är ägarens fil.
- Dela-dialogens text ändras: den lovar i dag "De kan inte ändra något".

**S2. Föreslå och godkänn.**
- Tabell `plan_changes`: plan, författare, sak, sort (ny, ändrad, borttagen), fält före och efter, grupp, status, när.
  En öppen rad per sak och författare.
- Skillnaden räknas av `planDiff` (editor/versions), som redan skiljer flyttad från ändrad och känner igen följdändringar.
  Grupperingen är ny, ren funktion med lagar i enhetstest: tabellen i § 4 blir testerna.
- Godkänn går genom `commit`, så Ångra och autosparandet fungerar som för allt annat. Bara fält mottagaren ändrat skrivs,
  och `metadata` jämförs fält för fält, annars skriver en ny kulör över en ny höjd.
- Ändrades förslaget medan ägaren tittade: visa om, godkänn inte det ägaren inte sett.
- **Säkerhet:** bara konton med adress får spara förslag. Bara ägaren sätter godkänd. Fälten som får följa med är en
  vitlista: ett förslag kommer från en främling och ska inte kunna bära länkar, filer eller kopplingar till rum och inköp.
- **Rättas i samma migration:** en länkgäst får i dag skriva kommentarer i projektet via API:t (predikatet prövat 15 dec,
  läsa dem kan hen inte).

**S3. Tråden och mejlet.** `comments` får en adress till ändringen, läsbar för ägaren och författaren. Ett mejl till
ägaren, högst ett om dagen, och ett till mottagaren när allt är avgjort.

S1 går att släppa för sig. Carl vill ha mottagarens ändringar före push: S1 och S2 byggs före push, S3 efter.

## 6. Inte nu

Roller efter yrke, flera som ritar samtidigt med pekare, förslag från telefonen, mottagare som ser varandra.

## 7. Det Carl ska veta

- Den som har länken kan spara en egen kopia av hela ritningen. Stänger du länken finns kopian kvar hos hen.
- Mottagaren ser ditt förnamn ("Calles ritning"). I dag ser hen bara bostadens namn.
