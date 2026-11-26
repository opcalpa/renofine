# Renaida syns där hon arbetar, och vägen in för bilder (omdömesmodellen 2026-11-26)

Carls frågor 26 nov, kort `renaida-presence-and-ways-in-2026-11-26`. Förslag, inte beslut: Carl säger ja, ändrar eller nej.
Underlag: koden (se kortets nuläge), `project_agentic_strategy` (en motpart: en ingång, en svarsform, en röst), Modulreglerna.
Evidence för alltihop: min bedömning. Ingen användardata finns (en aktiv användare).

## § 1 En bild har en väg in: släpp den, appen säger vad den tror, du kan byta
I dag blir ett rumsfoto som släpps på ritytan ett underlag under planen. Det är ett fel, inte en smaksak.
- **Det säkra frågas inte:** PDF, skärmbild och bild utan kamerauppgifter är en ritning, som i dag.
- **Det osäkra frågas en gång, med bilden:** ett kamerafoto (EXIF har kameramärke) kan vara ett rum eller en fotad skiss.
  En fråga för hela släppet: "Vad är det här?" → "Foton av ett rum" (förval när flera släpps) · "En ritning eller skiss".
  Ingen modell gissar: kamerauppgiften är deterministisk, och frågan kostar ett tryck.
- **Platsen är svaret på "vilket rum":** foton som släpps PÅ ett rum hör till det rummet, och rumsfrågan uteblir.
  Släpps de utanför rummen gissar fotona som i dag.
- Samma regel i Renaida-chatten (hon frågar redan "vad är det här?" för dokument): rumsfoto är ett fjärde svar.

## § 2 Knappen säger vad som händer
"Ladda upp en ritning" i verktygsraden blir **"Lägg in"** med två rader som säger utfallet:
"En ritning (PDF, bild, skiss): blir väggar och rum" · "Foton av ett rum: blir golv, färg och möbler".
En mekanism per betydelse: telefonens knapp och rumspanelens rad öppnar samma flöde, ingen ny yta.

## § 3 Påminnelsen bor i listan som redan finns, inte i en ny ping
Carls fråga om en villkorad notis: ja, men som en rad i **"Se över ritningen"**, inte som siffra på Renaida.
"8 rum saknar golv och färg. Fota dem så fylls de i." med knappen **Fota** (telefon) / **Lägg in foton** (dator).
Raden finns bara när ritningen har namngivna rum utan ytor, och försvinner när saken är gjord (Modulreglerna: väntar
på dig försvinner när tomt). En siffra på Renaidas knapp vore samma sak sagd två gånger, och en ping som tänds varje
gång man går in i verktyget lär folk att inte titta.

## § 4 Renaida är signaturen på allt appen tolkar eller föreslår, inte en egen plats
Listan stannar i hörnet, där arbetet är. Men de tre ytor där appen föreslår och du bestämmer ("Se över ritningen",
importens frågor, fotonas rader) får samma lilla märke: hennes avatar i 16 px och en rad i hennes röst
("Jag såg 7 saker", "Det här såg jag i fotona"). Regeln för märket: bara där det finns ett val (Rätta / Låt vara,
Ta med / Hoppa över). Aldrig på mått, summor eller annat appen räknar: det är fakta, inte förslag.
När hon öppnas i ritverktyget börjar hon med verktygets läge (finns: förslag en gång per öppning, Fas 3b):
"7 saker att se över på ritningen. Släpp foton av ett rum så fyller jag i det."
**Ärligt om märket:** "Se över ritningen" är regler, ingen modell. Märket betyder "appens förslag, du bestämmer", inte
"en AI har gissat". Där en modell läst något (fotona, bildimporten) säger raden det som i dag.

## Ordning och minsta steg
1. § 1 (felet) + § 2. 2. § 3. 3. § 4. Varje steg ritas på förslags-canvasen före kod (arbetshästen).

**Action:** en väg in för bilder, en rad som säger att foton går att lägga in, Renaidas märke på förslagen.
**Goal:** Carl hittar fotovägen utan att jag berättar var den är, och ett släppt rumsfoto blir aldrig ett underlag.
**Evidence:** sedd: släppet går till ritningsimporten (EditorCanvas dropFiles). Resten min bedömning.
**Measure:** blind granskning: "du har foton av ditt sovrum, få in dem i ritningen" hittar vägen på första försöket.
**Plan B:** hittar granskaren den inte: en tom-vy-rad på själva ritytan i stället för i listan; märket (§ 4) stryks om det inte märks.

## § 5 Carls ja med villkor, 26 nov
Ja till riktningen, så länge ytan blir konsoliderad och snygg enligt UI-reglerna (ui-proffs, copywriter), "som om Apple
byggt den", och logisk för en ny användare. Han gillar EN samlad hantering för att lägga in filer.
Det skärper § 1–2 så här:
- **En yta, "Lägg in", överallt:** samma ark från verktygsraden, från ett släpp på ritytan, från Renaida och från telefonen.
  Inte en knapp per sorts fil. Det som i dag är tre vägar (Ladda upp en ritning, mappsläppet, fotoknappen) öppnar samma ark.
- **Arket sorterar själv och visar vad det fick:** "3 ritningar · 9 foton av rum · 1 kvitto", en rad per hög med vad som
  händer med den. Det säkra i klump, det osäkra som en fråga med bilden (iPhone-installationen, 26 nov).
- **Ny användare:** tomt ark visar de två utfallen som exempel med bild (ritning → väggar och rum; foton → golv, färg,
  möbler), inte en förklarande text. En primär knapp.
- Ritas på förslags-canvasen (dator + telefon 390 px) genom ui-proffs och copywriter innan kod. Bygget börjar på Carls ja till ritningen.
