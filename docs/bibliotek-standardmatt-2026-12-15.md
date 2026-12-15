# Bibliotekets standardmått för fast inredning (15 dec 2026)

**Action:** samla de modulmått som svensk fast inredning faktiskt byggs i (kök, garderob, bad, tvätt, hall) och jämföra dem med vårt objektbibliotek.
**Goal:** en importerad eller fotograferad skåprad landar i verkliga modulbredder (600, inte 588), så att mängder, väggvy och 3D stämmer och Carl kan bestämma vilka biblioteksändringar som byggs först.
**Evidence:** Furusundsgatans köksritning är byggd i 800/600-moduler med 13 mm springor (observerat), medan importen i dag sparar det uppmätta måttet rakt av (`vectorImport.ts`, `customWidthMM: Math.round(width)`).
**Measure:** vid en ny import av Furusundsgatan landar alla sju köksmoduler på 600/800 och garderoberna på en gemensam bredd, utan att Carl rättar för hand.
**Plan B:** om snäppningen ger fel mått oftare än rätt, slutar vi snäppa och visar bara "Standardbredder" som förslag i raden.

Märkning av varje siffra: **[K]** källa (länk i avsnitt 11), **[O]** observerat i ritning eller kod, **[A]** antagande eller egen räkning, **[?]** osäker, kontrollera.

Märken nedan är **källor**, aldrig namn i appen (CLAUDE.md: "Saker beskrivs med mått, sort och material, aldrig märke"). I biblioteket blir de raster: "70-raster", "80-raster", inte fabrikat.

---

## 1. Kök: tre raster som dominerar i Sverige

Svenska kök byggs i ett av tre höjdraster. Bredd och djup är nästan lika överallt, höjden skiljer.

| | 70-raster (svensk tradition) | 80-raster (det största möbelvaruhuset) | 77-raster (en svensk tillverkare sedan ca 2023) |
|---|---|---|---|
| Bänkskåpets stomme, höjd | 700 [K SS 914221], 720 [K tysk tillverkare; ? svenska] | 800 [K] | 768 [K] |
| Sockel / ben | 150 vanligast [A], 145 [K], ben max 152 [K]; tysk: 70/100/150/200 [K] | ben 80 (75 till 95) [K]; sockel 80 [K]; äldre ben 110 [K] | 102, 120 eller 150 [K] |
| Till stommens ovankant | 870 [A: 720 + 150] | 880 [A: 800 + 80] | 870 med 102-sockel [O i monteringsritning, ?] |
| Bänkskiva | 30 laminat/trä, 20 sten [A, se vår kod] | 12 till 38 beroende på material [?] | 12, 20, 30, 40 i katalogens exempel [K] |
| Bänkhöjd | 900 [K tumregel] | ca 900 till 920 [A: 880 + skiva] | 900 [A]; minst 870 under skivan för diskmaskin [K] |
| Bänkskåp, djup | 600 [K] | 600 (stomme), skiva 635 [K stomme; ? skiva] | 600 [A] |
| Bänkskåp, bredder | 300, 400, 500, 600, 800, 900 hörn [K delvis: 30 i produktnamn] | 200, 300, 400, 600, 800 [K] | ej kontrollerat [?] |
| Väggskåp, höjd | 700 och 920 [K produktnamn], 850 [K SS-förutsättning] | 400, 600, 800, 1000 [K] | 512 / 640 / 768 ser ut att vara rastret (128 mm-steg) [?] |
| Väggskåp, djup | 300 till 350 [K: "35 och 60 cm"; SS: 3M] | 370 [K] (366 utan upphängningsskena) | ej kontrollerat [?] |
| Högskåp, höjd | 2100 stomme, 2250 med sockel [K SS] | 1400, 2000, 2200, 2400 + ben [K delvis; 1400 och 2400 bara som färdiga skåp] | 1982 till 2406 i ritningen, flera höjder [O, ?] |
| Högskåp, djup | 600 [K SS] | 600 [K] | 600 [A] |

Det billigare sortimentet hos samma varuhus avviker: ett system med bänkskåp **600 x 620 x 750** plus ben [K], och ett annat med bänkenheter **40/120 x 610 x 910** (skiva inräknad), väggskåp **120 x 310 x 750** och högskåp **600 x 310 x 1530 / 2280** [K]. De finns i hyreslägenheter och små kök och är värda att känna igen, inte att bygga raster av.

**Slutsats [A]:** bredderna 300/400/600/800 och djupen 600/370 är gemensamma för alla. Höjden är det som skiljer, och den följer av en sak användaren redan vet eller importen kan mäta: bänkhöjden (900) och sockelns höjd. 70-rastret och 80-rastret ger samma bänkhöjd med olika sockel (150 mot 80).

### Planeringsråd ur leverantörens svenska planeringsguide [K]
- Passbit 50 mm mellan bänk/väggskåp och vägg, så lådor och luckor går att öppna helt.
- Minst 400 mm arbetsyta mellan häll och diskho; minst 200 mm mellan häll och vägg; minst 100 mm mellan diskho och bänkskivans kant.
- 1200 mm mellan två skåprader mittemot varandra (måttet står i figuren) [K figur, ?].
- Grunda bänkskåp 370 mm när 600 inte ryms.
- Bänkskivans överhäng över 250 mm behöver extra stöd.
- Ett mått 560 mm i figuren "placera väggskåpen tillräckligt högt" [?, troligen bänkskiva till väggskåp].
- Fläkten monteras på den höjd fläktens monteringsanvisning anger.

### Fläkt över häll (rekommendation, inte krav)
- Tillverkarens monteringsanvisning gäller alltid [K].
- Exempel: 500 mm över elhäll och 650 mm över gas (en vitvarutillverkare) [K]; 550 till 650 mm (en annan) [K]; 650 till 700 mm över gas (möbelvaruhuset) [K].
- Vår `RANGE_HOOD` sitter på 1500, alltså 600 över en 900-bänk: inom spannet för el [O].

---

## 2. Svensk standard och Boverket

**SS 91 42 21:2019** "Byggnadsutformning, Bostäder, Invändiga mått" (utgåva 6, ersätter 2006) [K]. Frivillig standard, alltså **rekommendation**; den blir krav först om en myndighet eller ett avtal hänvisar till den. Måtten i M, 1M = 100 mm.

- **Förvaringsmängderna förutsätter** skåpdjup 6M (väggskåp 3M), högskåpsstomme 21M (totalt 22½M med sockel), bänkskåp 7M och väggskåp 8½M [K, tabell 8]. Omräknat: högskåp 600 x 600 x 2100 + 150 sockel, bänkskåp 700 stomme, väggskåp 850 hög och 300 djup. Det är 70-rastret, och väggskåpet går då 1400 till 2250, i linje med högskåpets ovankant [A].
- **Klädförvaring 6M per person** vid varje sovplats (sovrum för två: 12M) [K]. Alltså en 600 bred garderob per person.
- **Förvaring per bostad** (tabell 8 forts.) [K]: kapphylla 4M (student) till 12M (6 personer), garderob 6M per person, övrigt inkl. linneskåp 6M, städskåp 4M till 6M. Två högskåp (12M) eller motsvarande ska finnas i klädkammare, skjutdörrsgarderob eller som högskåp.
- **Kök** [K]: arbetsyta mellan spis och ho 800 till 1200 mm vid bostadsanpassning; högskåp för inbyggnadsugn ska ha 200 mm passbit vid hörn; ugnens invändiga botten högst 900 över golv; mikrovågsugn med sidhängd lucka 700 till 1200 över golv och **bör inte sitta i överskåp**; hörnskåp 900 x 900 nämns. Inredningslängd per bostadsstorlek står i tabell 7.
- **Tvätt** [K]: tvättmaskin, torktumlare, torkskåp, kombimaskin och tvättpelare (TM med TT ovanpå) har egna figurer; 1100 mm fritt framför maskinerna, 1300 om tvätten är ett eget rum. Maskinernas djup "varierar beroende på fabrikat".
- **Boverket BBR 3:22** räknar upp bostadens funktioner (sömn, samvaro, matlagning, måltider, hygien, förvaring) och säger att köksinredningen dimensioneras efter antalet personer [K]. Vilken utgåva av SS 91 42 21 dagens BBR hänvisar till hittade jag inte [?].
- **SS-EN 1116:2018** (samordningsmått för köksmöbler och vitvaror) ersatte de svenska köksstandarderna SS 834010/834101 [K]. Själva måtten är bakom betalvägg [?].

Tumregler från en svensk husbyggarsajt, inte standard [K]: bänkhöjd 900, bänkdjup minst 600, 500 mellan bänk och överskåp, överskåp 400 djupa, sockel 100, 1100 fritt framför bänkskåpen.

---

## 3. Garderob och hall

| Sort | Mått | Märkning |
|---|---|---|
| Garderob, 80-rastrets stomme | bredd 500 / 750 / 1000, djup 350 / 580, höjd 2010 / 2360 (2364 totalt) | [K] |
| Tillbyggnad på sidan (hörn, gavel, mitt) | 2360 hög, 350 djup | [K] |
| Överskåp ovanpå garderoben | inget eget sortiment hittat hos varuhuset; byggs på plats eller med väggskåp | [K negativt, ?] |
| Garderob enligt SS (70-raster) | 600 bred per person, 600 djup, 2100 + 150 sockel = 2250 | [K] |
| Skjutdörrsgarderob och inredningssystem | fria bredder, 600 djup vanligt | [A; ej undersökt i detalj] |
| Hallens kapphylla | 4M till 12M bred per bostad | [K SS] |

Takhöjd: varuhusets 2360-stomme kräver minst ca 2370 under tak för att resas [A]; i ett rum med 2700 till tak blir det 340 kvar för överskåp, vilket är precis Furusundsgatans fall [O].

---

## 4. Bad

| Sort | Mått (b x d x h, mm) | Märkning |
|---|---|---|
| Kommod med två lådor | 600 x 470 x 580 | [K] |
| Kommod, en låda | 600 x 480 x 330; 800 x 470 x 290 | [K] |
| Kommod + tvättställ, komplett | 820 x 490 x 690; 1020 x 490 x 710; 1200 x 480 x 690 | [K] |
| Kommod, smal/budget | 400 x 400 x 600; 600 x 400 x 600; 600 x 320 x 600 | [K] |
| Spegelskåp, 80-rastret | 600 / 800 / 1000 x 140 x 960 | [K] |
| Spegelskåp, annan serie | 800 x 150 x 950; 400 x 150 x 950 | [K] |
| Spegelskåp, svensk badrumstillverkare | 550 / 600 x 130 x 700; 450 till 800 x 120 (150 med dörr) x 720; 600 x 125 x 520 | [K återförsäljare] |
| Spegelskåp, annat svenskt | 800 x 145 x 600 | [K] |
| Bänkskåpsstomme för bad, svensk | "72 x 50" (tolkning oklar) | [?] |

Vanliga kommodbredder: 400, 600, 800, 1000, 1200 [A, 60/80/100/120 sedda i listningar]. Djup 450 till 490, smala 320 till 400 [K]. Tvättställets ovankant ca 850 [A]. Spegelskåpet hängs normalt med underkant ca 1100 till 1250 [A], så att ovankanten hamnar runt 1900 till 2100.

---

## 5. Tvätt

| Sort | Mått | Märkning |
|---|---|---|
| Tvättmaskin, torktumlare, kombimaskin | 600 x 600 x 850 | [A, branschnorm] |
| Tvättpelare (TT ovanpå TM) | 600 x 600 x ca 1700 till 1800 | [A] |
| Torkskåp | 600 x 600 x 1750 till 1850 | [A] |
| Fritt framför | 1100, 1300 i eget tvättrum | [K SS] |

---

## 6. Furusundsgatan 14 (Carls hem): rum och fast inredning

Källor: `boende-profil.md`, ritningarna `Kitchen`, `Layout (2)` och `Bathroom` (1:20, 2025) [O].

| Rum | Fast inredning | Mått vi kan läsa |
|---|---|---|
| Kök (L-format, längs sydöstra väggen) | Bänkrad: 800 · ugn 600 · 600 · diskmaskin 600 · diskho 800 · kyl 600 · frys 600; 13 mm springor mellan modulerna, passbit 75 till 100 vid kylen; överskåp i hela radens längd upp till taket med fläkten inbyggd i ett skåp; platsbyggd sockel målad som skåpen; platsbyggd ekhylla vid glasväggen; kökssoffa (platsbyggd bänk) | Bänkskiva sten 20 mm, stänkskydd 150, **sockel 71 mm** [O]. 900 − 20 − 71 = 809, alltså en 800-stomme: köket är byggt i 80-rastret [A] |
| Korridor | Garderobsrad: 3 + 2 + 1 moduler mot bad/WC-sidan, 4 moduler längs köksväggen; tvättmaskinsnisch i västra änden (kombimaskin) | Modulerna ser ut att vara ca 500 breda i ritningen [O, mätt i bild, ?]. Carl 15 dec: tre platsbyggda garderober med överskåp till taket (commit e4c1761e) |
| Hall 1 (huvudentré) | Förvaringsenhet i två delar vid ytterdörren | ej måttsatt [O] |
| Hall 2 (studio) | 2 garderobsmoduler; elskåp i nisch | ej måttsatt [O] |
| Badrum | Vägghängd dubbelkommod med två tvättställ, stor spegel över kommoden, kaklad hylla 150 djup, inbyggt badkar ca 1650 x 700, nischer i duschen, handdukstork, vägghängd WC | Zonen för kommod och hylla 1150 [O] |
| WC | Vägghängd WC, liten kommod med tvättställ, spegel, handdukstork | ritning `Kommod WC.png` [O] |
| Rum 1 till 3 | Ingen fast inredning i ritningen | [O] |
| Vardagsrum | Öppen spis | [O] |

**Lärdom [A]:** ett vanligt nyrenoverat stockholmshem blandar tre sorters fast inredning: modulskåp i ett raster (köket, garderoberna), platsbyggt runt dem (överskåp till taket, ekhylla, kökssoffa, sockel) och vitvaror i 600. Biblioteket behöver klara alla tre.

### De vanligaste rummen i en svensk lägenhet och deras fasta inredning [A, med stöd i SS tabell 8]
| Rum | Fast inredning som nästan alltid finns |
|---|---|
| Hall | Kapphylla eller hallgarderob (ofta 350 till 600 djup), ibland skohylla |
| Kök | Bänkskåp, överskåp, högskåp/skafferi, kyl/frys, diskmaskin, ugn/spis, fläkt, städskåp |
| Sovrum | Garderob 600 per person, ofta i rad |
| Badrum | Kommod med tvättställ, spegel eller spegelskåp, ofta tvättmaskin (och torktumlare) |
| WC | Litet tvättställ, spegel |
| Vardagsrum | Sällan fast inredning; ibland platsbyggd bokhylla |
| Klädkammare / förråd | Hyllor och klädstång |

---

## 7. Vårt bibliotek i dag

Ur `src/components/floormap/objectLibrary/definitions/` (b x h x d i mm, höjd över golv) [O].

| Sort | Id | Standardmått | Montering | Varianter som finns |
|---|---|---|---|---|
| Underskåp | `base_cabinet` | 600 x 870 x 600 | golv, sockel 150 (`PLINTH_MM`) | sockel 0/100/150/200 (`PLINTH_CHOICES`), ben; front (luckor/lådor) |
| Överskåp | `wall_cabinet` | 600 x 700 x 370 | 1400 | ingen höjdvariant |
| Överskåp för mikro | `wall_cabinet_microwave` | 600 x 700 x 370 | 1400 | mikro inbyggd i underkant |
| Högskåp | `tall_cabinet` | 600 x 2200 x 600 | golv | |
| Högskåp för ugn | `tall_cabinet_oven` | 600 x 2200 x 600 | golv | ugn på 800 |
| Skafferi | `pantry_cabinet` | 600 x 2200 x 600 | golv | |
| Kyl, frys, kyl/frys | | 600 x 1850 / 850 / 1850 x 650 | golv | |
| Diskmaskin | `dishwasher` | 600 x 820 x 600 | golv | |
| Spis, ugn, häll, mikro, fläkt, diskho | | 600-bredd; diskho 800 | | |
| Bänkskiva | (räknas fram) | 30; sten 20 (`WORKTOP_MATERIAL_THICKNESS`) | på skåpen | material |
| Garderob | `furniture_wardrobe` | 1000 x 2100 x 600 | golv | Överskåp: Inget · Upp till taket (15 dec) |
| Skåp, linneskåp, städskåp | `cupboard_tall` m.fl. | 600 x 2100 x 600 | golv | |
| Torkskåp | `drying_cabinet` | 600 x 1850 x 600 | golv | |
| Bokhylla, TV-bänk | | 800 x 2000 x 300; 1600 x 500 x 400 | | |
| Kommod med tvättställ | `plumbing_vanity` | 600 x 450 x 460 | 400 (ovankant 850) | dubbel 1200 |
| Tvättställ, handfat | | 480 x 200 x 380; 600 x 200 x 450 | 850 | |
| Spegel, spegel med belysning | | 600 x 800 x 30; 800 x 700 x 40 | 1100; 1150 | |
| Tvättmaskin | `plumbing_washing_machine` | 600 x 850 x 600 | golv | |
| Skiva, hylla, stav, egen möbel | `custom_*`, `board_shelf` | fria mått | | platsbyggt |
| Inläst inredning | `imported_fixture` | ritningens mått | | inte i biblioteket |

Bredder att välja i raden: **två olika listor**: Detaljer visar 300 till 900 i 100-steg (`ObjectDetailsPanel.tsx` rad 75), väggvyns rad 400/600/800 (`ElevationObjectRow.tsx` rad 21) [O]. Importen (`vectorImport.ts`) sparar ritningens mått avrundat till hel mm, utan snäpp [O].

Kommentaren överst i `kitchen.ts` säger "870 (+ 20 mm legs = 890)" och "Standard Swedish/IKEA"; koden räknar 870 **inklusive** 150 sockel, alltså 720 + 150 [O]. Taggen `ikea` finns i sökorden på tre köksskåp [O]; den syns inte i appen, men är ett märke i biblioteket (Carls beslut).

---

## 8. Glapp

| Sort | Vanliga standardmått (källa) | Vårt bibliotek i dag | Glapp | Förslag |
|---|---|---|---|---|
| Underskåp, höjd | 720 + 150 (70-raster), 800 + 80 (80-raster), 768 + 102 [K] | 870 inkl. 150 sockel; sockel 0/100/150/200 | 80-rastret går inte att uttrycka: sockel 80 saknas, stommen kan inte vara 800 med bänk kvar på ca 900 | Raden "Raster: 70 · 80" eller sockel 80 i listan; bänkhöjden är det fasta, sockel och stomme följer |
| Underskåp, bredd | 200, 300, 400, 500, 600, 800 (+ 900 hörn, 1000, 1200 i vissa) [K delvis] | 600; listor 300 till 900 och 400/600/800 | Två listor som säger olika; 200 och 1000 saknas | En lista per sort, samma i Detaljer och väggvyn |
| Underskåp, djup | 600; grunt 370 [K] | 600 | Grunt skåp går bara via fritt mått | Djup 370 som förval i raden |
| Hörnskåp | 900 x 900 [K SS], hörnlösningar i alla system | ingen egen enhet [O, ? grammatiken känner "corner"] | Importen kan inte säga "hörnskåp" | Utreds: form på underskåpet, inte eget kort |
| Överskåp, höjd | 400/600/800/1000 (80); 700/920 (70); 850 [K] | 700 på 1400 | Ingen höjdvariant, ingen "till taket" | Höjdval + "Upp till taket" som på garderoben |
| Överskåp, djup | 370 (80); 300 till 350 (70) [K] | 370 | ok | ingen ändring |
| Högskåp, höjd | 2000/2200/2400 + ben (80); 2100 + 150 = 2250 (70) [K] | 2200 | 2250 och 2400 och "till taket" saknas | Höjdval + "Upp till taket" |
| Halvhögt skåp | 1400 (80) [K]; 1200 i bad [K] | saknas | | Höjdval på högskåpet, inte eget kort |
| Bänkskiva, tjocklek | 12 till 40 [K] | 30, sten 20 | 12 saknas (tunna kompaktskivor, sten) | 12 i listan |
| Garderob, mått | 500/750/1000 x 580/350 x 2010/2360 (80); 600 x 600 x 2250 (70) [K] | 1000 x 2100 x 600 | 2100 finns i inget raster; grunt 350 saknas; bredderna 500/750 inte i någon lista | Förval 1000 x 2360 x 580, höjdval 2010/2250/2360, djup 350/580/600, bredd 500/600/750/1000 |
| Överskåp på garderob | platsbyggt till taket; varuhuset har inget [K] | "Upp till taket" (15 dec) | ok | ingen ändring |
| Hallgarderob, kapphylla | 350 djup, 4M till 12M [K] | Garderob 600 djup | Grund hallförvaring saknas som förval | Djup 350 på garderoben räcker; inget eget kort |
| Kommod | 400 till 1200 bred, 320 till 490 djup, 290 till 600 hög [K] | 600/1200 x 450 x 460 | Bredderna 400/800/1000 bara via fritt mått; låg kommod (1 låda) saknas | Bredd- och höjdval på kommoden |
| Spegelskåp | 550 till 1000 x 120 till 150 x 520 till 960 [K] | **saknas** | Ett foto eller en ritning med spegelskåp har ingen sort att landa i | Nytt kort "Spegelskåp" (en sort som ändrar greppen: luckor) |
| Torktumlare, tvättpelare | 600 x 600 x 850; pelare ca 1700 [A] | bara tvättmaskin och torkskåp | Pelaren blir två lösa maskiner | "Torktumlare" som kort; pelaren = TT ovanpå TM med lyft |
| Mikro i överskåp | SS: bör inte sitta i överskåp [K] | eget kort | Inget glapp (befintliga kök har det) | **Carl 15 dec: ingen rekommendation.** Vi är neutrala och användaren avgör; appen avråder bara när något är lag eller solklart. |
| Import, bredd | moduler i 100-steg, passbitar 13 till 100 [O Furusundsgatan] | ritningens mått avrundat till mm | 588 blir 588 | Snäpp, se avsnitt 10 |

---

## 9. Förslag i ordning

1. **Snäpp importerade skåp till närmaste modulbredd inom en tolerans, för att det leder till att en importerad skåprad blir 600 + 800 + 600 i stället för 588 + 812 + 597, och mängder och kaplista stämmer.** Evidence: Furusundsgatans kök (7 moduler i 600/800, springor 13) [O]; importen snäpper inte i dag [O].
2. **Låt bänkhöjden styra rastret: raden "Raster: 70 · 80" på underskåp (sockel 150 + stomme 720, eller sockel 80 + stomme 800), för att det leder till att 80-rasterkök, det vanligaste i nyrenoverade hem, får rätt sockel och rätt luckindelning utan att bänken flyttas.** Evidence: 80 + 800 [K]; Furusundsgatan sockel 71 + skiva 20 [O]; vår sockel kan inte vara 80 [O].
3. **En modullista per sort, samma i Detaljer och väggvyn, för att det leder till att samma skåp får samma val oavsett var Carl klickar.** Kök 200/300/400/500/600/800/1000, garderob 500/600/750/1000, kommod 400/600/800/1000/1200, spegelskåp 400/600/800/1000. Evidence: två listor som säger olika i koden [O].
4. **Garderobens förval till 2360 hög och 580 djup, med höjdval 2010/2250/2360 och djup 350/580/600, för att det leder till att en garderob ur ritningen eller fotot får en höjd som finns i verkligheten och överskåpet till taket blir rätt (2700 − 2360 = 340).** Evidence: [K] stommens mått; SS 2250 [K]; 2100 finns inte i något raster [A].
5. **Nytt kort Spegelskåp (600 x 700 x 140 som förval, underkant ca 1200), för att det leder till att fotona i badrummet har en sort att landa i i stället för "Spegel" utan förvaring.** Evidence: spegelskåp i alla tre sortimenten [K]; underkanten är ett antagande [A].
6. **"Upp till taket" och höjdval på överskåp och högskåp, samma relation som garderoben fick 15 dec, för att det leder till att Furusundsgatans överskåp i hela radens längd går att rita utan att räkna.** Evidence: köksritningen [O]; relationen finns redan i `topCabinet.ts` [O].
7. **Bredd- och höjdval på kommoden (400 till 1200; låg 300 eller hög 580), för att det leder till att både den låga kommoden med en låda och den höga med två går att välja ur raden.** Evidence: [K].
8. **Kort Torktumlare (600 x 850 x 600), för att det leder till att en tvättpelare blir två riktiga maskiner ovanpå varandra med lyft, som SS ritar dem.** Evidence: SS tabell 10 [K]; mått [A].

Småsak utan kort: rätta kommentaren i `kitchen.ts` (870 inkluderar sockeln; "IKEA" ur kommentaren). Taggen `ikea` i sökorden: Carls beslut.

---

## 10. Hur importen kan snäppa ett mätt skåp

**Regel [A]:**
1. **Sorten avgör listan** (förslag 3). Ett mått snäpper bara till sortens egen lista.
2. **Tolerans:** snäpp när avvikelsen är högst **max(25 mm, 4 %)** av närmaste modul. 588 → 600 (12 mm), 750 → 750 (garderob), 680 → inget snäpp i kök (80 från 600, 120 från 800): det blir "eget mått".
3. **Raden före skåpet:** en hel skåprad mot en vägg delas i moduler så att summan + springor + passbitar = radens längd. Passbit 0 till 100 mm vid vägg, hörn och högskåp; springor upp till 15 mm räknas som skarv, inte som eget skåp. Går ingen uppdelning ihop inom toleransen: behåll ritningens mått.
4. **Höjd:** snäpp till rastrets höjder (870/880 till stommens ovankant, 2250/2360 för hög) bara när ritningen har en sektion eller fotot syns från sidan; annars förval.
5. **Säg det:** raden visar "Rättad till 600 (ritningen 588)" med Ångra, som "Rätta till" i CLAUDE.md. Ett mått användaren skrivit eller bekräftat skrivs aldrig över ("Läst en gång, måtten får ändras").

**Det som ska förbli fritt:**
- Platsbyggt: överskåp till taket, sockel, ekhylla, kökssoffa, kaklad hylla, nischer. Det är skivor och stavar (`custom_*`) eller relationen "till taket", aldrig ett modulmått.
- Passbitar och täcksidor: räknas fram, snäpps aldrig.
- Radens totala längd: den är ritningens, modulerna fördelas i den.
- Allt utanför toleransen och allt som inte är sorten skåp, garderob, kommod eller spegelskåp (badkar, dusch, kyl: vitvaror är 600 men djupet varierar enligt SS).

**Mätbart [A]:** Furusundsgatans kök ger 800 · 600 · 600 · 600 · 800 · 600 · 600 = 4600 plus springor och en passbit på 75 till 100 vid kylen. Gör en ny import samma sak har regel 3 fungerat.

---

## 11. Osäkra siffror (kontrollera före bygge)
- 70-rastrets stomhöjd: SS säger 700, en tysk tillverkare 720, en svensk forumtråd säger att en svensk tillverkare gick från 720 till 768. Ingen svensk tillverkares egen måttabell hittad [?].
- 77-rastrets väggskåpshöjder (512/640) och 870 till stommens ovankant: tolkade ur en monteringsritning utan förklaring [?].
- 80-rastrets bänkskiva och färdiga bänkhöjd: ingen källa ger summan; 900 till 920 är egen räkning [A].
- Bredderna 1000 och 1200 i kök, och 80-rastrets bredd 200 i väggskåp: bara delvis sedda [?].
- Garderobsmodulerna på Furusundsgatan (ca 500): mätt i en bild av ritningen [?].
- Spegelskåpets underkant och tvättmaskinernas mått: branschvana, inte källa [A].
- Vilken utgåva av SS 91 42 21 BBR hänvisar till i dag [?].

---

## Källor
- 80-rastret, bänkskåp 80 hög, 60 djup: https://www.ikea.com/se/sv/p/metod-baenkskapsstomme-vit-50205626/ och https://www.ikea.com/es/en/p/metod-base-cabinet-frame-white-50205626
- Ben 8 cm (7,5 till 9,5): https://www.ikea.com/se/en/p/metod-leg-70556067
- Sockel 8 och 11 cm: https://www.ikea.com/se/sv/cat/stommar-skenor-ben-socklar-23615/
- Väggskåp 37 djupt, höjder 40 till 100: https://www.ikea.com/se/en/p/metod-wall-cabinet-frame-white-30205533 och https://www.ikea.com/au/en/p/metod-wall-cabinet-frame-white-90275938
- Högskåp 200/220: https://www.ikea.com/no/en/p/metod-high-cabinet-white-90212564/
- Svensk planeringsguide (passbit 50, 400 mellan häll och ho, 1200 mellan rader): https://www.ikea.com/se/sv/files/pdf/f8/ac/f8acdb5b/ikea-sweden-swedish-ikea-koek-planeringsguide.pdf
- Budgetsystem 60x62x75: https://www.ikea.com/th/en/p/enhet-base-cabinet-for-hob-w-door-white-s99411489
- Budgetsystem 91/75/153/228: https://www.ikea.com/jo/en/p/knoxhult-base-cabinet-with-drawers-wood-effect-grey-40326799 och https://www.ikea.com/se/en/p/knoxhult-high-cabinet-with-door-white-40604079
- Garderobsstommens mått: https://www.ikea.com/no/en/customer-service/knowledge/articles/f714fbeb-1207-4331-81d0-c2fb47gd6536.html och https://www.ikea.com/se/sv/p/pax-garderobsstomme-vit-50214560/
- Tillbyggnad 236 hög: https://www.ikea.com/cz/en/p/pax-add-on-mid-unit-white-10603825
- Kommod 60x47x58: https://ikea.com.tr/en/p40281102 ; en låda 60x48x33 och kompletta 82/102/120: https://www.ikea.gr/en/products/angsjon-wash-stand-with-drawer-60x48x33-cm/00535097 och https://www.ikea.gr/en/products/angsjon-backsjon-wash-stand-with-drawers-wash-basin-taps-120x48x69-cm/19514009 ; smal 40x40x60: https://www.ikea.com/gb/en/p/-00440508
- Spegelskåp 60/80/100 x 14 x 96: https://www.ikea.cn/cn/en/p/godmorgon-mirror-cabinet-with-2-doors-40304354/ ; 80x15x95: https://www.ikea.com/se/sv/p/lettan-spegelskap-med-doerrar-spegeleffekt-spegelglas-80534923
- Spegelskåp, svensk tillverkare: https://www.bauhaus.se/spegelskap-svedbergs-dalby-1-dorr-vit-60cm och https://www.bauhaus.se/spegelskap-svedbergs-stilla-led-mork-ek ; 80x60x14,5: https://www.bauhaus.se/spegelskap-scanbad-style-80x60cm
- 70-raster, bänkskåp 70 och väggskåp 70/92: https://www.elgiganten.se/product/epoq-kok-tvattstuga/produkter-till-kok-och-tvattstuga/skap-inredning/koksskap/epoq-bankskap-30x70-graphite/E25003007005 och https://www.elgiganten.se/product/epoq-kok-tvattstuga/produkter-till-kok-och-tvattstuga/skap-inredning/koksskap/epoq-click-white-vaggskap-30x92/E55403009202
- 77-rastret, monteringsanvisning 2023 (102-sockel, 870 för diskmaskin, 512/640): https://www.ballingslov.se/storage/955318CFD6CD76798CC4BCE73209406F24445AF66A1B84E63EDF8D84A9D78AF3/d5f4b1ae40764477850c9459171e3f8e/pdf/media/ea8aec2d7fb94b60b953bc83e70faf73/Montering-kok-768-MAV20186-2023-1.pdf
- 77-rastret, katalog 2024 (sockel 102/120/150, skivor): https://www.Ballingslov.Se/storage/1549D1C185F2FC7A28CD05DD37DF743B5CDDABC1E18FDE4E7056522B6D84E6B4/964221cea9cc4902aa5044433d2af3b0/pdf/media/7ee5ddefd9104b8188d829c47606a4b4/katalog-kok-bad-forvaring-2024.pdf
- Forumtråd om 720 till 768: https://www.byggahus.se/forum/threads/nya-matt-ballingslovs-koksstommar.498018/
- Sockel 145, stödben max 152: https://vedum.se/globalassets/dokument/kok/montering/detaljer/monteringsanvisning-socklar.pdf
- Tysk tillverkare, stomme 720, sockel 70 till 200: https://www.nobilia.de/fileadmin/assets/downloads/nobilia_typenuebersicht_kurztypenliste_DE.pdf
- Tumregler (bänk 90, 50 till överskåp, 110 fritt): https://byggahus.se/matten-i-koket
- Fläkt över häll: https://www.ikea.com/se/en/customer-service/knowledge/articles/5744620c-gg09-4872-8bd2-62f8295g9gb9.html , https://www.beko.com/se-sv/support/hjälpcenter/köksfläkt--installation , https://www.siemens-home.bsh-group.com/se/bli-inspirerad/design/koksplaneraren/koksflakt
- SS 91 42 21:2019 (förhandsvisning med tabell 6 till 10): https://tilrf.se/wp-content/uploads/2024/04/ftSS-914221_2019.pdf ; SIS-sidan: https://www.sis.se/en/produkter/construction-materials-and-building/buildings/residential-buildings/ss-914221-d44b2736/
- SS-EN 1116:2018: https://www.sis.se/en/produkter/building-design-stage/building-design/ss-en-11162018
- Boverket, bostadsutformning BBR 3:22: https://www.boverket.se/sv/PBL-kunskapsbanken/regler-om-byggande/boverkets-byggregler/bostadsutformning/ och https://www.boverket.se/sv/PBL-kunskapsbanken/regler-om-byggande/bostaders-lamplighet/inredning/
