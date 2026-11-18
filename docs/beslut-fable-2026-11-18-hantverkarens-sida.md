# Beslut: hantverkarens sida är instruktionen, samtalet är en rad i nederkanten, 2026-11-18

*Omdömesmodellens dom 18 nov på Carls fråga: "är detta ett enkelt och tydligt UI för 55-årige Andrej?" och "ska
funktioner gömmas bakom knappar såsom Rapportera arbete, Läs instruktion?". Underlag: Carls skärmbild av länken
Blindtest A i 360 px (lokalt, efter lappen 5097245e), mätningen samma dag (kortet
`instruktioner-en-lista-tva-linser-2026-11-18`, Läge), Modulreglerna i CLAUDE.md och beslutet 8 nov
(`beslut-fable-2026-11-08-hantverkaren-hor.md`). Carl kan ändra. Allt under "Bygget" är arbetshäst-jobb och ritas
som förslag först.*

## Domen

Nej, sidan är inte enkel nog. Felet är inte delarna utan att tre stunder av hans dag ligger staplade på en lång
sida, i fel ordning för den som just öppnat länken:

| Stund | Vad han vill | Var det ligger i dag |
|---|---|---|
| Kommer till jobbet | Se vad som ska göras och var | Tredje skärmen, under skrivruta och meddelanden |
| Under dagen | Fråga, visa ett foto | Överst, fem knappar och en skrivruta |
| Slutet av dagen | Säga klart, timmar | Samma ruta överst |

Dessutom syns ritningen tre gånger (knappen Öppna ritningen, miniplanen, en grå miniatyr i arbetskortet), och
arbetskortet säger bara "Se instruktionerna på ritningen".

## Besluten

1. **Instruktionen göms aldrig bakom en knapp. Den är sidan.** Första skärmen är: vilket jobb, planen, lappen.
   Ingen menysida med "Läs instruktion" och "Rapportera": den lägger ett tryck och ett val före det han kom för.
2. **Det han säger ligger bakom EN rad som alltid syns, fäst i nederkanten.** Kamera, "Skriv, prata eller fota",
   mikrofon. Ett tryck öppnar ett ark med snabbvalen (Klart, Framsteg, Timmar, Beställ), Skicka, och Meddelanden
   ovanför, som en chatt. Det är 8 nov i skarpare form: han hör fortfarande där han talar, och inmatningen är inte
   bara först utan alltid under tummen. Den trycker heller aldrig ner något (Modulreglerna: inmatning krymper
   till en rad).
3. **Det som väntar på honom står överst och försvinner när det är tomt.** Ett nytt svar från firman: en rad med
   avsändare och början av texten, tryck öppnar arket. Inga nya rader: ingen rad. "2 nya" står också som en prick på
   raden i nederkanten.
4. **"Jag har läst jobbet" flyttar till slutet av instruktionerna.** Man kvitterar efter att ha läst, inte före.
   Den står efter sista lappen och försvinner när den är tryckt.
5. **En ritning, inte tre.** Miniplanen är ritningen: tryck på den öppnar den i helskärm. Knappen "Öppna ritningen"
   och miniatyren i arbetskortet tas bort när de visar samma ritning. Ett arbete utan egen text är inget eget kort
   under lappen: arbetets namn och läge står som rubrik över planen.
6. **Storlek för en 55-åring i ett trapphus.** Instruktionstexten 18 px, vägen ("Vardagsrum › Vägg") 13 px i mörk
   text, inte grå. Allt man trycker på minst 48 px. Förloppsraden "0 %" visas bara när jobbet har en checklista.
7. **Bara hans sida.** Raden "Publik beta, ge feedback" visas inte på hantverkarlänken. Växlaren Rum/Lista visas bara
   när de två vyerna skiljer sig (fler än ett arbete eller rum).
8. **Rummets namn på hans språk.** På hela jobbet tas rumsnamnet ur ritningens form ("Living room") och inte ur
   översättningen. Det är ett fel att rätta i bygget, inget beslut.

## Det här ändrar i 8 nov

§ 1 sa: samtalet står "under sin skrivruta, över instruktionerna". Stället är fortfarande ett och detsamma, men det
flyttar från sidans topp till arket bakom raden i nederkanten. Skälet: 8 nov löste att byggarens rad inte syntes.
Den syns nu som "väntar på dig" överst (beslut 3), vilket är starkare än en lista man scrollar förbi.

## Första skärmen, 360 × 780

Rubrik (jobbets namn, språk) 56 px · väntar-rad när det finns 56 px · plan 200 px · lapp cirka 260 px ·
raden i nederkanten 64 px. Allt det nödvändiga ryms utan att scrolla.

## Bygget (arbetshästen, efter Carls ja på förslaget)

Rita först på förslags-canvasen bredvid 18 nov-förslaget: första skärmen, arket öppet, väntar-raden, slutet med
"Jag har läst jobbet". Sedan: nederkantsraden + ark (WorkerComposer och MyThreadCard i ett Sheet), ordningen i
WorkerView, planen som knapp, kvittensen sist, storlekarna, beta-raden bort, rumsnamnet. Prov: bildremsa 360 px på
ukrainska, och en blind granskning med önskan "du är målare, vad ska du göra i dag och hur säger du att du är klar".
