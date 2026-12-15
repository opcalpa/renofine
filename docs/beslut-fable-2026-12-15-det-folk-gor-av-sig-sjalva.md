# Det folk gör av sig själva: många skåp, och Gå för den som inte spelar (omdömesmodellen 2026-12-15)

Två frågor från Carl 15 dec, och hans princip som avgör båda: *"tror användare i första försöker aktivt manuellt
markera alla skåp istället för att leta efter magisk 'markera alla skåp' knapp. bra om vi gör antaganden efter folks
naturliga beteenden."*

Gemensamt fel i dag: den första, självklara handlingen ger ingenting, och det som fungerar ligger på ett ställe man måste
känna till.

## 1. Alla väggskåp till taket

- **Action:** höjdgreppet finns kvar när flera skåp är markerade, och drar alla.
- **Goal:** man markerar köksskåpen för hand, drar i ett, och alla går till taket. Ett drag i stället för ett per skåp.
- **Evidence:** *sett i koden:* markerar man två skåp försvinner höjdgreppet. I 3D finns bara lyftpilen
  (`ObjectSelection3D`), i väggvyn inget grepp (`RoomElevationView`, greppen kräver `selectedObjectId`). Vägen som
  fungerar är Detaljer › Mått › Höjd, och dit hittade inte Carl. *Antagande:* att de flesta markerar för hand först (Carls och min bedömning).
- **Measure:** Carl får Gotlandsgatans väggskåp till taket utan att fråga hur. Sedan samma uppgift till en blind provare.
- **Plan B:** markerar provaren ett skåp i taget och drar, är det § 1.2 som bär. Bygg då inte vidare på flermarkeringen.

### 1.1 Markera flera och dra (byggs först)
1. Höjdgreppet sitter på det skåp man klickade sist, i väggvyn och i 3D. Ett grepp, inte ett per skåp.
2. Alla ändras lika mycket, och vart och ett stannar vid taket. Raka rader förblir raka, medvetna steg finns kvar, och drar
   man hela vägen upp står alla i taket.
3. Nära taket fäster draget och raden säger "Till taket". Det sparas som en relation, så skåpen följer med om taket ändras.
4. Bara höjden delas. Bredd på flera skulle knuffa in dem i varandra; djup skrivs i Detaljer.
5. Sådant som inte har en egen höjd att ändra, eller är låst, står kvar, och raden säger det: "5 av 6 ändrade".
6. Cmd-klick markerar fler, precis som Shift-klick. I dag gör bara Shift det.
7. Ett drag är ett Ångra.

### 1.2 Ändra ett, få frågan om resten
Det Carl mindes finns ("Samma kulör på 3 till?") men gäller bara kulör, handtag och sockel, och syns bara i Detaljer.
- Höjd, djup och höjd över golvet får samma fråga: "Samma höjd på 4 till? Ja, alla · Välj…".
- Den visas i skåpets rad på ritytan också, där draget slutade.
- Gäller samma sorts skåp i rummet: väggskåp frågar om väggskåp, aldrig om bänkskåp. Det är svaret på "kompatibelt objekt".

### 1.3 Penseln byggs inte
Den kräver att man känner ikonen, förstår att den bär något och vet vad den passar på. Allt den ger får man redan med § 1.1 och
§ 1.2, och "Markera alla likadana på planen" finns i menyn för det som står i olika rum. Omprövas om en provare letar
efter "kopiera utseende".

### 1.4 Vad "till taket" betyder (ändrar en punkt Carl sagt ja till)
Kortets punkt 1 säger att skåpet behåller sin höjd och att ett extra skåp eller en passbit fyller resten. Det stämmer inte med
draget: handen gör skåpet högre, och då ska det inte delas i två när det når taket. Därför: **drar man till taket blir luckan
hel**. Raden "Överskåp" får valet "Skåp ovanpå", som ger modulhöjd plus ett eget skåp, som på garderoben. Båda följer taket.

## 2. Gå för den som aldrig spelat

- **Action:** ett tryck på golvet går dit. Första gången säger en rad det.
- **Goal:** Carls syster öppnar länken på telefonen och tar sig från hallen till köket utan hjälp.
- **Evidence:** *provat 15 dec, delad länk till en testritning, simulerad telefon 390 px och dator:*
  | Försök | Vad som hände |
  |---|---|
  | Öppna på telefon | ingen text om hur man går |
  | Ett tryck på golvet | går ingenstans |
  | Två snabba tryck på golvet | går ingenstans, webbläsaren skickade inget dubbelklick |
  | Två fingrar uppåt | blicken vrids, man står kvar. Hjälptexten lovar att man går |
  | Ett klick på golvet, dator | rummets rad (Golv, Väggar, Tak) öppnas |
  | Första bilden | vänstra halvan är en vägg på nära håll |

  Hittade alltså inget sätt att gå på telefonen. *Inte provat:* en riktig iPhone.
- **Measure:** systern är i köket inom en halv minut. I PostHog: andelen som går minst ett steg av dem som öppnar Gå.
- **Plan B:** står folk kvar ändå: rumsnamn att trycka på längst ner ("Kök · Sovrum"), som flyttar en dit.

### 2.1 Tryck på golvet
1. Ett tryck eller klick på golv man ser går dit, på alla enheter. Dra tittar, som i dag.
2. Bara golv man ser. I dag räknas golvet bakom en vägg också, så ett klick på väggen kan gå rakt igenom den.
3. Musen visar en tunn ring på golvet där man hamnar.
4. Klick på möbler och väggar markerar som förut. Golvets val nås med högerklick och i 3D. Det är ett undantag från "klick
   väljer", och bara i Gå: där är golvet något man går på.

### 2.2 En rad, en gång
- Telefon: "Tryck på golvet för att gå dit. Dra för att se dig omkring."
- Dator: "Klicka på golvet för att gå dit. Dra för att se dig omkring."
- Raden försvinner efter första steget och kommer inte tillbaka. Tangenter, "Titta med musen" och resten bor kvar bakom ⓘ.
- Ingen genomgång, inget "Förstår"-tryck.

### 2.3 Tangenterna
Vänster och höger pil **vrider**, upp och ner går. Den som inte spelar väntar sig att vänsterpil tittar åt vänster; i dag går man
i sidled. A och D går i sidled som i spel, så båda får det de väntar sig. *(Min bedömning, inte provat.)*

### 2.4 Första bilden
Starten räknar bara väggar, inte garderober och skåp. Nytt krav: minst tre meter fri sikt med möblerna inräknade, och minst
en halv meter till närmaste sak. Klarar hallen inte det startar man i det största rummet. Ett rum i länken går alltid före.

### 2.5 Nypa
Två fingrar isär går framåt, ihop går bakåt, för att det är vad folk provar på en bild. Två fingrar får aldrig rycka i blicken.

## 3. Ordning
1. **Gå: § 2.1, 2.2, 2.4.** Först, för att länken ska till någon annan än Carl och telefonen i dag inte går att gå med.
2. **Skåpen: § 1.1 och 1.4.**
3. **Frågan om resten: § 1.2.**
4. **§ 2.3 och 2.5.**

Inget av detta är en ny uppbyggnad av en vy, så det ritas inte på canvasen först. Det byggs och provas på localhost:5002.

## 4. Byggs inte
Pensel · styrspak på skärmen · genomgång i flera steg · egen knapp "Alla skåp till taket".

## 5. Bevis som krävs
- e2e: två väggskåp markerade, dra → båda i taket, ett Ångra, i väggvyn och i 3D. Höj taket → skåpen följer.
- e2e i telefonstorlek med riktiga tryck: ett tryck på golvet flyttar kameran, ett tryck på en vägg gör det inte.
- Blind granskning av båda med Carls ord som uppgift.
- En riktig iPhone innan Gå kallas klart.
