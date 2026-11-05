# Genomlysning av backloggen 5 november 2026

Omdömesmodellen läste alla 286 öppna kort. Sex arbetshäst-agenter kontrollerade 235 av dem mot koden
(commit, fil och rad för varje dom); de 51 strategi-, besluts- och indexkorten dömdes för hand.
Domarna per kort: `evals/../scratchpad` under sessionen, sammanfattade i varje korts `### Läge 2026-11-05`.

## Vad vi fann

| Dom | Kort | Vad det betyder |
|---|---|---|
| Byggt | 48 | Stod som todo/doing/partial men finns i koden. Stängs som done, med resten som en rad. |
| Överspelat | 36 | Förutsättningen finns inte längre (landningssidan gjordes om, importen byggdes om, en funktion raderades). Arkiveras med skäl. |
| Delvis byggt | 68 | Kärnan finns, en namngiven rest står kvar. Behålls med resten i Läge. |
| Inte byggt | 123 | Öppet på riktigt. |
| Kunde inte avgöras | 11 | Kräver prod-SELECT, en evalkörning eller Carls öga. |

Tre mönster bakom siffrorna:

1. **Det som byggs stängs inte.** 48 kort byggda utan att någon rörde kortet, bland dem RAG ("Fråga dina
   dokument", live 3 nov), resultattavlan för bildimporten (P0), stabilitetssprinten (6 av 7 pass), "Släpp din
   planritning" (pushat 4 nov). Paxningen (5 nov) är svaret: bye släpper kortet.
2. **52 kort var osynliga för pappen.** Lösa `---` i kortbodies förskjöt parsningen. Lagat 5 nov (a273332a).
   Bland de återfunna: Scrive, "Fakturan drar annat ROT än offerten", klassificeraren som läser foton liggande.
3. **Nattprovet 3 nov rättades inte.** Jobb 2 till 4 gällde andra kort; 17 av 20 nattprov-kort har ingen
   commit. Huvudfyndet står: ingenting firman skickar når kunden på ett sätt kunden kan agera på.

## Rangordningen

Två kriterier, i den här ordningen: (1) vad en ny användare som kommer in i dag märker direkt, (2) stabilitet
eller det Carl kan visa som AI-ingenjör och produktbyggare. En ny användare i dag är antingen någon som landar
på startsidan och släpper en planritning, eller en kund som får en offert från en firma som provar Renofine.
Inget nedan gissar vad användare vill ha; det är fel som redan är sedda, i blinda granskningar eller i koden.

### Nivå 1: det som skadar en ny användare första dagen (bygg nu, i ordning)

1. **Säkerhetssvep 2** (nattsvepets öppna hål, en halvdag). `pinterest-oembed` skriver filer till vilket projekt
   som helst med service-nyckeln efter bara en header-koll; `send-worker-sms` skickar SMS för valfritt tokenId utan
   anropskontroll; `_project_data_masked` saknar REVOKE så anon väljer läge själv; tre gamla foto-prefix tar emot
   uppladdningar från vem som helst inloggad; reaktioner och chatt saknar grind. Ett kort, sex fixar, RLS-test båda
   vägar. Kort: `two-edge-functions-write-anywhere-with-service-key` (bär svepet), `six-edge-functions-deployed-without-callers`,
   `intern-maskningsfunktion-ar-anropbar-av-anon`, `storage-insert-open-for-legacy-photo-prefixes`,
   `comment-reactions-select-is-not-actually-scoped`, `chat-panel-has-no-access-gate`, `timetracking-panel-has-no-access-gate`.
2. **Gästens arbete får inte försvinna.** `guest-migration-skip-dataloss`: "Skip" raderar gästens ritning utan att
   fråga, och dialogen visas vid varje inloggning. Den nya användarens första sparade sak är det vi förlorar. En timme.
3. **Planerarens första fem minuter** (blinda fynd som står kvar): `panels-blind-review-2026-11-05` (0 av 7),
   `blind-review-view-menu-2026-11-04` (2 kvar), `selection-row-blind-review-2026-11-01` (4 småfynd),
   `new-project-card-blind-review-2026-11-01` (fynd 2), `blind-review-twin-partition-2026-10-20` (dragmarkering ger
   inget Slå ihop; "fler planer kräver konto" saknas), `planner-merge-rooms-2026-10-20` (fria rum), `import-first-visit-friction-2026-10-20`,
   `nattprov-decimalkomma-i-rummatt` ("2,2" blir 22 meter för inloggade), `guest-wizard-step5-blocks-without-saying-why`,
   `guest-can-draw` (resten). Varje kort är små rester; tillsammans är de det en designer möter.
4. **Kundens väg** (nattprovets huvudfynd). Roten först: `rot-is-modelled-six-different-ways` gör `src/lib/rot.ts`
   till enda modell, så faller `faktura-rot-avviker-fran-offerten` (P1, kundens pengar), `stored-quote-totals-still-ignore-the-rot-cap`,
   `completed-work-invoices-can-never-be-rot-eligible` och `nattprov-offertrader-utan-rot` på samma dag. Sedan:
   `nattprov-faktura-utan-betalsatt` (ingen faktura har haft ett betalsätt), `nattprov-offertens-bottenrad-genomskinlig`
   (kundens knappar ligger över summorna), `email-delivery-silent-failure` (offertmejl som misslyckas säger "skickat"),
   `nattprov-accept-ra-databasfel` + `nattprov-vantande-inbjudan-visar-fel-behorighet` (väntande inbjudan syns inte,
   listan visar fel behörighet), `klient-accept-behover-serversida` (arbetena skapas i kundens webbläsare),
   `nattprov-firmans-text-till-kunden`, `nattprov-offertchatten-tappar-sammanhang`.
5. **Förtroende vid inloggning**: `legal-pages-fake-last-updated` (villkoren påstår att de uppdaterades i dag),
   `auth-page-shown-to-logged-in-user`, `language-choice-silently-reverts`, `thirtyfour-raw-i18n-keys-render-literally`,
   `worker-languages-shipped-mostly-untranslated` + `de-fr-es-missing-574-keys` (nu 1 901 saknade; **beslut:** ta bort
   flaggorna för språk under 90 % i stället för att översätta dem nu).

### Nivå 2: siffror som ljuger (en ny användare läser siffran och tror på den)

`nattprov-arbeten-klara-raknas-aldrig` (0 % överallt, räknar "done" som inte finns: tre rader),
`nattprov-renaida-rot-50-procent` (en rad), `user-type-hemagare-forbrukat-tvetydigt` (två olika "förbrukat" i samma vy),
`nattprov-forseningen-syns-inte`, `nattprov-renaidas-plan-foljer-inte-med`, `completed-work-invoice-shows-nan-and-button-stays-enabled`,
`two-surfaces-hardcode-their-own-vat-rate`, `sie4-can-produce-an-unbalanced-verification-silently`,
`undo-restores-a-whole-row-snapshot-up-to-48h-later` (Renaidas Ångra skriver över senare ändringar).

### Nivå 3: det Carl kan visa (AI-ingenjör, produktbyggare)

Paraplyet är `ai-konsult-sparet-2026-11-01`. Ordning efter vad som gör flest påståenden sanna per timme:

1. `llm-trace-all-functions-2026-11-04`: varje AI-anrop mäts (3 av 19 i dag). Utan den är varje annan siffra en gissning.
2. `router-tool-calling-strict-schema-2026-11-04` steg 4 (paxat av renofine-3e): extraktionsfunktionerna från json_object till strikt schema.
3. `renaida-svarar-ur-dokumenten-2026-11-03` (RAG steg 2) när veckans logg från 3 nov är läst.
4. `eval-financial-extraction`: golden-set för belopp, moms, OCR och ROT. Pengar är det enda extraktionen inte mäter.
5. `classifier-reads-photos-sideways-and-invents-the-heading`: pröva båda vinklarna med oberoende kontroll (rate-limit-beslut).
6. `floorplan-ai-through-suggestion-path` steg 1 (instrumentera process-floorplan) och `import-corpus-and-evals` (två familjer saknas).
7. `mcp-planeraren-rita-via-claude-code-2026-10-23`: det demobara stycket. Byggs när 1 till 4 är gjorda, inte före.
8. `corrections-as-evals-flywheel`, `confidence-in-confirmdiff`, `checklist-engine-quality` (judge 3,7 av 5), `renaida-project-race-2026-11-04`.

### Nivå 4: stabilitet som inte syns förrän den brister

`e2e-own-database-2026-10-22` (Carls val a/b/c väntar; prod-instansen tål inte en natts tester),
`overviewtab-villkorliga-hooks` (kraschrisk), `overview-chat-renders-duplicate-comments`, `isvisible-timeout-trap` (två kvar),
`photo-filter-spec-is-flaky-under-parallel-workers`, `tysta-skrivfel-samma-fil-gor-bade-ratt-och-fel`, `databasens-prestandaskuld-456-lints`
(fyra mekaniska grupper), `det-finns-ingen-ci` (e2e medvetet utanför CI; kortet pekar nu bara på lint),
död kod: `dead-code-v1-quote-pages`, `three-thousand-lines-of-components-nobody-renders`, `de-patch-json-is-dead-weight`,
`three-screenshots-ship-but-are-never-used`, `drop-total-budget-column`, `invoicelistsection-dod-eller-inkopplad` (Carl: radera?),
V1 `process-document` pensioneras (`unified-document-extraction`, `unified-purchase-budget`), `files-page-part2` (1 686 rader),
`scaffold-project-engine` (CreateProjectDialog går förbi motorn).

### Nivå 5: planeraren vidare (proffsdesignern, Carls tre pelare)

Styrs av `plan-tvillingen-vagor-2026-10-21` (våg 2 till 4) och `produktionskansla-prioritering-2026-10-30` (nivå 2 till 3).
Störst värde per kort: `company-price-list-articles` (Prislista-sidan: firmans egna à-priser är det som gör planerarens
mängder till pengar), `room-type-field-and-rules` fas 2 till 3, `surface-and-object-product-links` (ytskikten),
`projects-table-last-changed`, `library-stairs-and-recurring-objects`, `import-objects-and-surfaces-translated-to-our-library`
(möbler), `import-elevation-pass-2`, `elevation-free-objects-and-section-lines`, `ventilation-sheet-and-objects`,
`object-library-3d-and-el-template`, `elevation-view-header-and-3d-miniplan`, `planner-3d-customer-snapshot`.
Importens rester (`cowork-7-efterarbete`, `home-twin-from-drawings`, `picture-import-hand-sketches`, `drawings-folder-builds-the-twin`,
`blind-review-gate/stages-2026-10-16`, `import-gate-findings`, `picture-import-killinge-entreplan-gaps`, `import-rev-e-facit-and-facade-pocket`,
`import-sale-plans-floor-and-junk`, `import-answers-as-facit`) tas i ett importpass med facit, inte ett kort i taget.
Två kort avgörs genom att köra evalet: `vector-import-walls-behind-fixtures`, `vector-import-misses-white-wardrobes`.
`site-built-shelf-as-one-object` och `sketch-to-site-built-object` väntar uttryckligen på samtalen.

### Parkerat tills det finns en riktig användare av sorten (P4, tagg `parkerad`)

- **Samtalen** (Carls beslut 13 okt: inga samtal förrän planeraren är top notch): `tio-samtal-i-veckan`, `de-elva-som-forsvann`,
  `en-framling-skickar-en-faltrapport`, `hemagare-eller-proffs-stangs-med-data`, `test-lackaget-som-forsta-painkiller`,
  `user-research-planner-pros-five-calls`, `mcp-server-fragas-innan-den-byggs` (arkiveras, ersatt).
- **Bygglet-piloten**: `vinn-bygglet-kunder` (epic, P2), `beslut-prismodell-proffs`, `beslut-pilotens-form`, `scrive-esign-quotes`
  (P1 → P4 tills en firma ber), `fortnox-api`, `ics-calendar-export`, `gast-offert-forhandsvisning-proffs`.
- **Arbetaren** (2 fältrapporter i hela databasen, ingen från en främling): `paminnelse-vid-dagens-slut`, `beslut-nar-fragas-om-notiser`,
  `ratta-garddagens-timmar`, `inkopsbild-onskemal-malaren` S4 till S5, `invite-persona-preview-client-reviewer`, `worker-content-token-fk`,
  `worker-request-product-photo`, `purchase-access-upgrade-suggestion`, `arbetar-lank-utan-utskick`, `worker-post-gar-ej-radera`,
  `worker-comment-general-feed-attribution`, `worker-view-viral-cta` (P1 → P4: en väg in utan trafik är ingen väg),
  `approve-hours-button-offscreen-on-mobile`, `renaida-role-gated-actions`, `approve-not-operate-ux`, `renaida-worker-assistant` (arkiverad).
- **Hemägarens ekonomi utan hemägare**: `user-type-budget-mode-saknas` (produktbeslut), `user-type-mottagen-faktura-hemagare`,
  `homeowner-time-surface-missing` (doing → todo), `late-purchases-visibility`, `user-type-kundvy-persona-kontrakt` (resten: flaggan),
  `role-based-ux-audit` (resten), `rot-rules-popover-pa-levande-ytan`.
- **Epiker utan rörelse**: `renaida-projektfodelse-multimodal` (P1 → P2), `renaida-mobile-first-surface` (doing → P4; mobilen granskar),
  `worker-trust-owner-confidence` (doing → P2), `imperial-units-full-support`, `prod-readiness-hardening`, `agent-cost-guardrails`,
  `klaro-self-serve-releases`, `community-traffic-play`, `product-sheet-to-object`, `renaida-feedback-intake`, `floorplan-correction-learning`,
  `eval-help-bot-rag-grounding`, `ai-verification-pass`, `tax-deduction-multicountry`, `i18n-locale-audit`, `post-project-phase`,
  `start-page-redesign`, `calendar-mobile-horizons`, `files-demo-realism-mobile-ui`, `folder-drop-files-only-everywhere`,
  `rfq-invite-email-enrich`, `global-sok-hittar-filer`, `bilden-som-arkiveras-vrids-och-beskars`, `wizard-rumschips-rageclick-mobil`,
  `import-us-electrical-symbols`, `retire-planning-wizard`, `renaida-birth-capture-direction` (doing → todo), `multilang` m.fl.
- **Småputs utan användare att putsa för** (P3, ej parkerade, tas när någon ändå är i filen): `renaida-panel-has-no-dialog-semantics`,
  `renaida-zzz-leaks-into-accessible-text`, `three-greetings-disagree-about-the-time`, `deeplink-to-hidden-tab-lands-silently-elsewhere`,
  `external-error-pages-disagree`, `findpros-lists-test-accounts-publicly`, `dark-mode-is-built-but-unreachable` (**beslut:** ta bort eller slå på),
  `eleven-keys-fall-back-to-swedish-for-everyone`, `floorplanner-ui-is-hardcoded-swedish` (~100 strängar), `elevation-view-header`.

## Frågor till Carl (kort som bara du kan stänga)

1. `e2e-own-database-2026-10-22`: val a, b eller c (egen Supabase-instans, lokal `supabase start`, eller fortsatt prod med glesare körning).
2. `carl-reimport-rev-e-and-balcony-door`: gjord i tvillingarbetet 19 okt, eller kvar?
3. `carl-review-3d-light-and-fronts`: fem minuter med `jamfor.html`. Känns det som ett rum?
4. `gsc-validate-sitemap`: tre minuter i Search Console, eller stryk.
5. Språken: ta bort flaggorna för de/fr/es/ro/lt/et (11 till 82 % översatta) tills någon ber om dem?
6. `dark-mode-is-built-but-unreachable`: slå på eller ta bort koden?
7. `invoicelistsection-dod-eller-inkopplad`: radera de 172 raderna?
8. `landing-stage-editable-chain`: kronor per m² i kedjeraden, ja eller nej.
9. `offert-med-total-men-utan-rader`: en SELECT mot prod (sex offerter) innan kortet stängs.

## Hur det här hålls

- Paxning (5 nov): den som bygger paxar kortet, bye släpper det med Läge. Det är det som stoppar mönster 1.
- Varje kort som stängs i dag får `### Läge 2026-11-05` med domen och belägget, så ingen behöver lita på det här dokumentet.
- Nästa genomlysning: när nivå 1 är byggd, eller om en månad. Den börjar med `node ~/.claude-shared/paxning.mjs lista`
  och pappens hälsokoll, inte med att läsa alla kort igen.
