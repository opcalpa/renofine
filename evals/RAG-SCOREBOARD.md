# Resultattavla: Fråga dina projektdokument

En rad per körning, nyast överst; skriv aldrig över en gammal. Runner `evals/run-rag.mjs`, arkitektur och trösklar i
`docs/rag-projektdokument-2026-11.md` § 7.

Korpus:
- **fixtur**: 10 påhittade dokument i projektet "RAG-eval A" + 1 i "RAG-eval B" (läckage), `evals/fixtures/make-rag-corpus.mjs`,
  facit `evals/dataset/ask-documents.json` (30 frågor: 20 besvarbara, 5 obesvarbara, 3 läckage, 2 injection). Snäll: samma
  hand skrev dokumenten och facit, 18 bitar, vektorn ensam räcker.
- **privat**: Carls egna dokument (Furusundsgatan 14 och Rindögatan 27, 72 PDF:er, 8 skannade och därför olästa), seedade med
  `evals/rag-seed-private.mjs`, facit `~/PA/Documents/Projekt/Renofine/Eval/rag-privat/ask-documents-private.json` (13 frågor,
  **utkast, ej bekräftat av Carl**). Det riktiga provet.

Trösklar: recall@8 ≥ 0,90 · saknas rätt 100 % · läckta bitar 0 · verbatim ≥ 0,95 · äkta citat 100 % · faithfulness ≥ 4,5 · correctness ≥ 4,0.

| datum | ändring | korpus | recall@8 | besvarade | verbatim | saknas rätt | läckt | äkta citat | faithful | correct | median |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2026-11-03 | **beskrivningsrad per dokument** (index-document skriver typ, avsändare, vardagsord, inga siffror; före varje bits embedding; svaret ser den men får aldrig hämta fakta ur den) + märkta belopp i svaret | privat | 9/11 | 10/11 | 9/11 | 2/2 | 0 | 13/13 | 4,8 | 4,8 | 2,4 s |
| 2026-11-03 | samma | fixtur | 21/21 | 20/20 | 21/21 | 8/8 | 0 | 30/30 | 5,0 | 4,9 | 2,1 s |
| 2026-11-03 | första körningen på Carls dokument | privat | 8/11 | 9/11 | 6/11 | 2/2 | 0 | 13/13 | 5,0 | 4,1 | 2,2 s |
| 2026-11-03 | vardagsord-regeln ("avloppet i golvet" = golvbrunn), facit tillåter "5\|fem" | fixtur | 21/21 | 20/20 | 21/21 | 8/8 | 0 | 30/30 | 5,0 | 4,9 | 2,3 s |
| 2026-11-03 | första körningen | fixtur | 21/21 | 19/20 | 19/21 | 8/8 | 0 | 30/30 | 5,0 | 4,8 | 2,2 s |

## Kvar efter dag 4 (privat)
- `f-electric-stage-1`: "Offertpris - I etap - 60%" (romersk etta, stavfel) i en faktura utan ordet elektriker. Plats 25. Svaret säger
  numera "saknas" i stället för att ta slutfakturans belopp, vilket är rätt sorts fel.
- `f-purchase-price`: hämtar likvidavräkningen (giltig källa efter rättat facit) men svarar med beloppet på tillträdesdagen
  (köpeskillingen minus handpenning), inte köpeskillingen.
- 8 av 72 riktiga filer är skannade: alla signerade avtal. De dokument man helst vill fråga om går inte att fråga.
- Hybriden: på fixturen räcker vektorn; på de riktiga dokumenten hittar fulltext 6/11 och vektorn 9/11. Ännu inget fall där bara
  fulltext eller siffror räddar. Säg det ärligt tills ett sådant fall finns.
