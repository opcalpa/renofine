# Beslut 11 dec: länken till annonsen, och tre tankar om hur importen blir rätt och förblir rätt

Omdömesmodellen, på Carls frågor 11 dec. Förslag: Carl säger ja, ändrar eller nej per paragraf. Kort: BACKLOG `listing-link-to-plan-2026-12-11`.

**Action:** importen läser en gång och låser det den läst; annonsens text blir antaganden man bekräftar i slutet; fotona får rätta vad en sak är, och slutet av importen är en 3D-vy som känns som bostaden.
**Goal:** den som klistrar in en länk får en ritning där det som var rätt förblir rätt när något annat rättas, ser vilka antaganden som gjorts och säger ja till dem, och kan titta i 3D direkt.
**Evidence:** sedd 11 dec på Gotlandsgatan 71 (Traditions annons): samma bild gav 3 eller 1 garderober och fönster eller dörr i köket bara av att skalan ändrades 2 % (`evals/run-picture-import.mjs`, 9,1 mot 9,3 mm/px). Resten min bedömning.
**Measure:** Gotlandsgatan via länken, med inspelade AI-svar så att två körningar går att jämföra: samma antal per sort före och efter att ytan ges; golv 62 m² ± 3; raden "Takhöjd 2,7 m ur annonsen" i slutet.
**Plan B:** blir antagandelistan längre än fem rader på en vanlig annons: bara mått och rumsantal tas med, materialen ur texten stryks och fotona får ge dem.

## § 1 Lås det som är rätt, bit för bit (Carl: "så att korrekta saker inte förstörs när annat rättas")
Två ställen, samma tanke.

**I programmet: läst en gång.** Bilden tolkas en gång. Det som ges efteråt (boarean, en skala, ett foto) ändrar måtten
eller ställer en fråga, det tolkar aldrig om det som redan lästs. Byggt 11 dec för sakerna: en garderob förblir en
garderob när ytan ändras (`atArea` i `pictureImport.ts`, `readAs` på saken, lag i `tests/unit/fixtureReadAs.test.ts`).
Det användaren själv bekräftat eller ändrat skrivs aldrig över av en senare läsning: en ny version av planen behåller
redan flyttade väggar (finns, `planner-plan-revision`), och samma ska gälla fotona och en länk som klistras in igen.

**I bygget: facit som bara får bli bättre.** Varje annons vi bemästrat sparas som en mapp (sidan, bilderna, AI-svaren
inspelade) utanför repot, och ett test räknar antal per sort mot facit: taket sänks aldrig, som ordlistans test.
Verktyget finns sedan 11 dec: `RF_LISTING_DIR=<mapp> npx playwright test e2e/planner-listing-link.spec.ts`.
Kvar: mappen `~/PA/Documents/Projekt/Renofine/Eval/Annonser/` med Gotlandsgatan som första, och facit i en fil.
Bilderna är mäklarens och ligger därför inte i repot.

Känt och olöst (kort `picture-window-niche-becomes-entrance-2026-12-11`): köksfönstrets nisch blir en ytterdörr.
Det är inte omläsningen: det händer vid varje skala.

## § 2 Annonsens text är antaganden man bekräftar (Carl: "sådana antaganden kan listas vid slutförd import")
Annonsen säger mer än bilden: boarea, antal rum, takhöjd, och i löptexten golv, tak och snickerier ("trätiljor",
"kälat tak", "spegeldörrar"). Det är samma sorts källa som fotona: den säger vad, aldrig var.
- **En lista sist i importen, "Ur annonsen":** en rad per antagande med var det står. Det säkra i klump med ett tryck
  (förvalt Ta med), det osäkra en fråga i taget, som resten av importen.
- **Steg a, utan AI:** takhöjden sätts på rummen ("Takhöjd 2,7 m ur annonsen"); boarean visas som det måtten följer;
  antal rum är en kontroll ur en annan källa: "Annonsen säger 2 rum, jag hittade sovrum och vardagsrum" eller en fråga
  när det inte stämmer.
- **Steg b, med AI och eval först:** materialen ur löptexten blir förslag per rumstyp ("Trägolv i sovrum och
  vardagsrum? Annonsen skriver trätiljor"). Bara som förslag: texten säger sällan vilket rum.
- Inget av detta ritar något på en gissad plats, och inget sätts utan att stå i listan.

## § 3 Fotona rättar vad en sak är, och ger känslan (Carl: "korrigera saker som tolkats av planritningen")
Regeln "fotona säger vad, ritningen säger var" står kvar, och det här ryms i den:
- **Ett foto får ifrågasätta sorten på något som redan finns på planen,** aldrig flytta det eller lägga dit något nytt:
  "Fotot från köket visar ett fönster i ytterväggen, planen har en dörr där. Byt till fönster?" Det är precis
  den kontroll ur en annan källa som regeln efterfrågar. Kräver att fotoläsningen säger vilka öppningar den ser per rum
  (den läser redan förbindelser mellan rum; fönster i yttervägg saknas). Promptändring, alltså eval-grinden först.
- **Känslan:** när golv, väggfärg och kök är ifyllda är importens sista gröna knapp "Titta i 3D" (beslut 27 nov § 6).
  Det är där arbetet syns, och det som gör att man vill fortsätta.
- **Sålla före läsningen:** en annons har fasad, gård och närbilder. Hur många av 34 som ger något är inte mätt än;
  först en körning, sedan avgörs om något ska sållas bort innan AI:n får bilden.

## § 4 Skalan bestäms före läsningen, och det som vacklar blir en fråga (Carl 11 dec kväll: "skaljustering innan tolkning på varje bild?")
Läget i dag: bilden läses vid en gissad skala, och när ytan ges skalas det lästa om (§ 1). Det låser det som lästs,
men den första läsningen är själv känslig: städskåpet finns vid 9,1 mm/px och saknas vid 9,3. Carls tanke är rätt
håll, och den blir tre delar. Allt här är min bedömning tills det mätts på facit-annonserna.
- **Ett ankare per bild, bestämt innan något sorteras.** Skalan tas i fast ordning: skrivna mått på bilden, rummens
  skrivna ytor, annonsens boarea, och sist det bilden själv visar oavsett skala (dörrbladens bredd är 7 till 9 dm,
  en spis och ett K/F är 60 cm). Ordningen finns redan som `scaleSource`; det nya är att konturen mäts FÖRST (den
  behöver ingen sortering), skalan sätts ur den och ytan, och sakerna sorteras EN gång vid den skalan. I dag sorteras
  de vid gissningen och skalas sedan om.
- **Vackelprovet.** Läs sorteringen vid skalan och vid 3 % över och under (ren räkning, ingen AI, ingen kostnad).
  Det som blir samma sak alla tre gånger är säkert. Det som byter sort eller försvinner läggs in som det lästes vid
  ankaret och får en rad i "Se över ritningen": "Skåp eller städskåp vid kylen?". Då blir en regel på gränsen en fråga
  i stället för ett tyst fel, och det gäller alla bilder, inte bara den vi lagat.
- **Facit håller det på plats** (§ 1): varje annons i `Eval/Annonser/` räknas per sort, och antalet vackelfrågor per
  annons är mätaren. Går det över tre på en vanlig mäklarplan är reglerna för smala och ska breddas, inte frågorna döljas.
Det som inte löses av detta: fel som inte beror på skalan (fönsternischen, AI:n som kallar ytterdörren fönster).
Bygget är omdömesmodell-jobb för ordningen och provet, arbetshäst för raden i "Se över ritningen".

## § 5 Länken går hela vägen (Carl 11 dec 21.21: "varför ska en ny användare först få valet om att sätta skala? hur kan det bli ett mer autonomt flöde?")
Förslag, väntar på Carls ja. Canvas: artboard `LankHelaVagen` (I dag: 5 tryck · Förslaget: 2 tryck).
Sett 11 dec: länkvägen är Hämta, Lägg in 35, Hämta rummen ur bilden, Lägg in 6 rum som förslag, Fyll rummen. De tre
i mitten är byggda för någon som släpper en okänd bild; den som klistrar in en annons har redan sagt vad hen vill.
- **Regeln:** ett steg går av sig självt när avsikten redan är sagd, det kostar ören och går att ångra. Ett steg
  frågar när det kostar kronor, inte går att ångra, eller vi inte vet. Samtycket till AI-läsningen (≈ 3 öre) står
  under länkfältet, så Hämta bär det.
- **Bladet "Lägg in 35" visas bara när sorteringen är osäker** (ingen eller flera planritningar, kvitton, osäkra bilder).
- **Valet Hämta rummen / Sätt skalan visas bara när vi inte vet vad bilden är.** En bild som pixlarna säger är en
  planritning (18 av 18) läses direkt, också när den släpps som fil. Skalan räknas ur boarean; saknas den tas den ur
  § 4:s ankare och står som ett antagande i "Se över ritningen", aldrig som en grind före.
- **Ett kort i slutet i stället för ja i varje steg:** "Gotlandsgatan 71 är inne. 6 rum, 62,2 m² golv. Måtten följer
  boarean 64 m², takhöjden är 2,7 m." Ser rätt ut · Ångra allt (ett steg) · Visa vad som gjordes (varje rad med sin
  väg in: Sätt skalan själv, Ändra takhöjd). "Ur annonsen" (§ 2 steg a) blir rader här, inte en egen panel; bara ett
  rumsantal som inte stämmer är en egen fråga. °-regeln "Annonsen säger vad, du säger ja" ändras då till: ett ja för
  klumpen, och Ångra allt tar tillbaka den.
- **Fotona frågar fortfarande** (≈ 9 kr, två minuter). Inte nu sparar länken på projektet, inte bilderna, så de går
  att hämta igen med ett tryck. Rubriken visar adressen, inte filnamnet med ytan.
- **Vad det kostar:** fel landar på planen utan att användaren sett ordet "förslag" i tre steg. Det bärs av kortets
  rad om ungefärliga väggar, av "Se över ritningen" och av § 4 (vackelprovet gör gränsfallen till frågor). § 4 bör
  därför byggas före eller samtidigt, inte efter.
- Plan B: märks fel sämre än i dag i blind granskning, öppnar kortet "Se över ritningen" av sig självt.

## Ordning
1. Arbetshästen: fotoläsningen på Gotlandsgatans 34 bilder en gång (siffror), takhöjden och "Ur annonsen" steg a
   (canvas först: det är en ny rad i importens slut), texterna genom copywriter, blind granskning.
2. Omdömesmodellen: § 4 (ankare före sortering, vackelprovet), fönsternischen (kortet ovan), och § 3:s sortfråga
   när fotosiffrorna finns.
