# AI-dataflöde: vad som lämnar Supabase, till vem, och vad som stannar

Skriven 2026-11-03 på omdömesmodellen (RAG dag 5). Allt nedan är läst ur koden samma dag, med
sökväg. Det här är dokumentet man öppnar när en kund frågar "vart tar våra dokument vägen?".
Det ska gå att svara ur det på en minut, och varje rad ska gå att visa i koden på trettio
sekunder. Ändras en funktion, ändras raden här i samma commit.

Omfattning: i detalj för "Fråga dina projektdokument" (indexet, sökningen, svaret, loggen,
evalen). Övriga AI-funktioner finns som inventering i § 7; deras exakta nyttolaster är inte
dokumenterade än, det står som öppen punkt.

## 1. Kartan i en mening per steg

| Steg | Var det körs | Vad som lämnar Supabase | Till vem | Vad som stannar |
|---|---|---|---|---|
| Filen laddas upp | Supabase Storage, bucket `project-files` | Ingenting | | Filen (PDF eller bild), region Stockholm |
| Svepet i Filer upptäcker ny eller bytt fil | Webbläsaren jämför sökväg + etag med indexet | Ingenting | | |
| `index-document` läser PDF:ens textlager | Edge function (Deno), laddar ner filen inom Supabase | **Bitarnas text** med filnamn, mappnamn, sidnummer och beskrivningsraden, för embedding. **De första ~3 000 tecknen** för beskrivningsraden. | OpenAI, `text-embedding-3-small` och `gpt-4o-mini` | PDF-bytes, alla bitar, embeddings, bokföringen |
| `index-document` läser en bild | Samma | **Hela bilden** (base64) för avskrift | OpenAI, `gpt-4o-mini` vision | Bilden, avskriften som bitar |
| Användaren frågar | `ask-documents`, söker som användaren (RLS) | **Frågan** (för embedding). Sedan **frågan + de upp till 8 hämtade utdragen** med filnamn, sida och beskrivningsrad (för svaret) | OpenAI, `text-embedding-3-small` och `gpt-4o` | Sökningen, träfflistan, loggen |
| Svaret visas | Webbläsaren | Ingenting | | |
| Loggen | `document_questions` | Ingenting till leverantör. **Räkneverk** (modell, hittat ja/nej, antal bitar, latens, tokens) till aidev-admin | Carls egen mätstation (aidev-admin), bara siffror, aldrig text | Frågan med personnummer maskade, vilka bitar som hämtades och citerades, 90 dagar |
| Evalen (`evals/run-rag.mjs`) | Carls dator mot prod-projektet "RAG-eval A" | Frågor, utdrag, svar och facit till domaren | OpenAI, `gpt-4o` (domare) | Resultat i `evals/RAG-SCOREBOARD.md`; privata resultat utanför repot |

Källor: `supabase/functions/index-document/index.ts`, `supabase/functions/ask-documents/index.ts`,
`supabase/functions/_shared/chunkPages.ts`, `supabase/functions/_shared/askDocuments.ts`,
`supabase/migrations/20261103180000_project_document_index.sql`,
`supabase/migrations/20261103220000_document_questions_log.sql`, `evals/run-rag.mjs`.

## 2. Leverantören: OpenAI via api.openai.com

Verifierat 2026-11-03 mot OpenAI:s sida "How we use your data"
(https://developers.openai.com/api/docs/guides/your-data). Läs om sidan innan du citerar den i
ett kundmöte; villkor ändras.

- **Träning:** API-data används inte för att träna modeller om man inte själv väljer det. Vi har
  inte valt det.
- **Lagring hos OpenAI:** upp till 30 dagar för missbruksövervakning, sedan raderat (längre bara
  om lag kräver). Zero Data Retention finns för just våra endpoints (`/v1/embeddings`,
  `/v1/chat/completions`) men kräver OpenAI:s godkännande. **Vi har inte ZDR.** Alltså: en bit
  av kundens offert kan ligga hos OpenAI i upp till 30 dagar.
- **Region:** vi anropar `api.openai.com`, utan regionsprefix. Då finns ingen garanti om var
  bearbetningen sker (i praktiken USA). OpenAI erbjuder `eu.api.openai.com` (bearbetning och
  lagring inom EU/EES och Schweiz) för både embeddings och chat completions, men det är en
  inställning per OpenAI-projekt som aktiveras av deras säljare, kräver ZDR eller motsvarande
  avtalstillägg, och kostar 10 % mer för nyare modeller. **Inte aktiverat.**
- **Personuppgiftsbiträdesavtal (DPA):** inte verifierat om Renofines OpenAI-organisation har
  signerat OpenAI:s DPA. Öppen punkt för Carl (§ 8).
- **Vad som inte skickas:** aldrig användarens namn, e-post eller konto-id, aldrig
  Supabase-nycklar, aldrig andra projekts bitar (RLS före anropet). Men: dokumenten själva kan
  innehålla personuppgifter (namn, adress, personnummer i avtal), och de skickas som text när de
  indexeras och när ett utdrag hämtas. Beskrivningsraden instrueras att utelämna personnummer,
  kontonummer och telefonnummer, men bitarnas text filtreras inte.

Så här sägs det i kundmöte, ärligt: "Dokumenttexten går till OpenAI i USA, sparas där högst
30 dagar och används inte för träning. Vill ni ha EU-bearbetning byter vi endpoint till OpenAI:s
EU-region eller till Azure OpenAI i Sweden Central; kolumnen `embedding_model` gör bytet till en
omindexering, inte en ombyggnad."

## 3. Supabase: Stockholm för data, "närmast användaren" för funktioner

- **Databas och Storage:** projektet `pfyxywuchbakuphxhgec` ligger i **AWS eu-north-1
  (Stockholm)** (`supabase/.temp/pooler-url`). Arkitekturdokumentet
  (`docs/rag-projektdokument-2026-11.md` § 10) skrev Frankfurt; det var fel, rättat här.
- **Edge functions:** Supabase kör en funktion i den region som ligger närmast den som anropar,
  inte i databasens region, om anropet inte pekar ut en region (`x-region`-header eller
  `FunctionRegion` i klienten). Vi pekar inte ut någon. För en användare i Sverige blir det
  Frankfurt eller Stockholm i praktiken, men det är inte garanterat och gäller alla
  funktioner (39 mappar i `supabase/functions/`). Det betyder att PDF-bytes och bitarnas text under några sekunder finns i minnet i
  en funktion som kan köra utanför Sverige. Öppen punkt (§ 8).
- **Vad som aldrig lämnar Supabase:** själva filen (PDF-bytes, bilden) lämnar Storage bara till
  funktionen; till OpenAI går text, utom för bilder där hela bilden går. Embeddings skapas av
  OpenAI men lagras bara hos oss. Bokföringen (`indexed_documents`), bitarna (`document_chunks`),
  frågeloggen (`document_questions`) och sökningen (`search_document_chunks`) finns bara i
  databasen.

## 4. Rättigheter: vem ser vad, avgjort i databasen

- **Indexering startas** av den som får ladda upp i projektet (ägare, eller delad med
  `files_access` upload/edit), aldrig i demot (`ProjectFilesTab.tsx` rad 157). Funktionen
  kontrollerar själv att anroparen är inloggad (inte anonym) och har tillgång till projektet,
  och att sökvägen ligger inom projektet. Rate limit 600 anrop per timme per användare (en första
  svepning skickar ett anrop per fil).
- **Skrivning till indexet** sker bara med service role inne i `index-document`. Användare har
  ingen INSERT/UPDATE/DELETE-policy på `indexed_documents` eller `document_chunks`: ingen kan
  plantera en bit i ett projekt.
- **Läsning av en bit** följer samma predikat som filen i Storage,
  `user_can_view_project_files(file_path)`. En bit syns exakt när filen syns. En delad kund utan
  filrätt får 0 bitar fast grinden `my_project_ids()` släpper in henne i projektet. Bevisat
  2026-11-03 för fem roller (`evals/rag-rls-check.mjs`: ägare, annat konto, delad utan filrätt,
  delad med filrätt, anonym).
- **Sökningen körs som användaren:** `ask-documents` skapar en Supabase-klient med användarens
  egen token och anropar `search_document_chunks`. Service role används bara för att skriva
  loggraden. Rate limit 60 frågor per timme per användare.
- **Modellen får inte bestämma rättigheter.** Den ser bara de upp till 8 bitar RLS redan släppt
  igenom.

## 5. Vad som loggas, hur länge, vem som läser

`document_questions` (migration 20261103220000):

| Fält | Innehåll | Kommentar |
|---|---|---|
| `question` | frågetexten | personnummer maskade till `ÅÅÅÅMMDD-XXXX` före lagring (`maskPersonalNumbers`, mönstret 6 eller 8 siffror + 4). Namn, adresser och kontonummer maskas INTE. |
| `asked_by` | användarens id | |
| `found` | hittades svaret | |
| `chunk_ids`, `cited_chunk_ids` | vilka bitar som hämtades och citerades | bara id:n; texten finns i indexet och raderas med dokumentet |
| `model`, `latency_ms`, `tokens_in`, `tokens_out` | mätvärden | |

- **Inte loggat:** svaret, utdragens text, användarens språk.
- **Läses av:** projektets ägare (`user_owns_project`), ingen annan. Den delade kundens frågor är
  alltså synliga för ägaren. Det står inte i UI:t i dag (§ 8).
- **Raderas:** pg_cron `purge-document-questions` kör 04:17 varje natt och tar bort rader äldre
  än 90 dagar. Raderas projektet försvinner loggen med det (ON DELETE CASCADE).
- **Syfte:** fem fall ur verkliga frågor per månad in i facit, och att se när svaret var
  "saknas" fast dokumentet fanns.
- **aidev-admin** (`trace()` i `ask-documents`): modell, hittat ja/nej, antal hämtade och
  citerade bitar, latens, tokens. Ingen text. Skickas bara om `AIDEV_ENDPOINT` och
  `AIDEV_INGEST_KEY` är satta.
- **Supabase-loggar:** `console.error` vid fel innehåller felmeddelandet från OpenAI eller
  databasen, inte dokumenttext.

## 6. Vad användaren får veta

Raden under frågefältet i Filer (`files.ask.footnote`, alla fem språk): "Svaret bygger bara på
filerna här och tar några sekunder. Frågan och de utdrag som behövs skickas till vår
AI-leverantör (OpenAI)." Det som saknas: att indexeringen (texten ur varje fil) också går till
OpenAI, att ägaren kan läsa frågorna, och var det står i villkoren. § 8.

## 7. Övriga AI-funktioner: inventering, inte dokumentation

Sjutton edge functions anropar `api.openai.com` (grep 2026-11-03): `agent-route`,
`ask-documents`, `classify-document`, `extract-document-text`, `extract-property-document`,
`generate-work-checklist`, `help-bot`, `index-document`, `parse-renovation-description`,
`process-document`, `process-floorplan`, `renaida-critic`, `renaida-suggest`, `transcribe-audio`,
`translate-comments`, `translate-task-content`, `worker-send-report`. Ingen funktion anropar
Anthropic, Google eller någon annan modelleverantör i drift (evals kör även Anthropic lokalt).

Det som gäller för alla: samma leverantör, samma 30 dagar, samma USA-fråga. Vad varje funktion
skickar (hela bilden? hela dokumentet? användarens fria text?) är inte nedskrivet. Det är nästa
rad i det här dokumentet när någon kund frågar, eller när kortet `ci-eval-gate` tas.

## 8. Öppna punkter, i den ordning de spelar roll för en kund

1. **DPA med OpenAI**: kontrollera i OpenAI:s organisationsinställningar om avtalet är signerat.
   Utan det kan vi inte säga "personuppgiftsbiträdesavtal finns". Carl.
2. **EU-bearbetning**: antingen `eu.api.openai.com` (kräver ZDR-godkännande och sälj) eller Azure
   OpenAI i Sweden Central (kortet `ai-konsult-sparet` steg 3 bygger just det som sandlåda). Tills
   dess är svaret "USA, 30 dagar".
3. **Pinna funktionsregionen** för de funktioner som hanterar dokument (`x-region` eller
   `FunctionRegion` i klienten): då kan vi säga var filen är i minnet. Pris: ingen automatisk
   failover om regionen går ner.
4. **Maskningen täcker bara personnummer.** Namn, kontonummer och telefonnummer i frågan lagras
   som de är i 90 dagar. Antingen bredare maskning eller kortare lagring.
5. **Berätta i UI:t** att ägaren kan läsa frågorna, och att indexeringen skickar texten till
   OpenAI (inte bara frågan).
6. **Mappnamn följer med i embeddingen** (`contextPrefix`: fil, mapp, sida). Heter mappen
   "Furusundsgatan 14" går adressen till OpenAI med varje bit. Avsiktligt för träffsäkerheten;
   bör stå i § 6-texten.
7. **Bilder skickas hela.** Ett foto av ett kvitto eller en ritning går som bild till gpt-4o-mini.
   Gäller redan `extract-document-text` och `process-floorplan`, inget nytt, men det ska sägas.
8. **De 8 skannade avtalen** går inte att fråga (ingen OCR i v1). När OCR kommer går hela sidorna
   som bild, samma fråga som punkt 7, fast för de känsligaste dokumenten.
