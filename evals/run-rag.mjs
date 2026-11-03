/**
 * Eval for "Fråga dina projektdokument" (docs/rag-projektdokument-2026-11.md § 7).
 *
 * Two measures that fail differently, kept apart on purpose:
 *  - retrieval: recall@8, does the right file and page reach the model? (search_document_chunks,
 *    the same function ask-documents calls, with the same embedding)
 *  - answer: does the real ask-documents answer say the right thing, from its sources?
 * Low recall + high faithfulness = chunking/embedding is the problem; high recall + low
 * faithfulness = prompt or model. The table answers which, per run.
 *
 * Deterministic: recall@8 (and per arm), "saknas" right, leakage (B in A = 0), verbatim
 * must_contain ("5|fem" = either), must_not_contain (injection, leak). Judge (gpt-4o, temp 0): faithfulness and
 * correctness 1–5, skipped with --no-judge.
 *
 *   node evals/rag-seed.mjs                       # once, or after changing the corpus
 *   node evals/run-rag.mjs --no-judge             # ~1 min, a few öre
 *   node evals/run-rag.mjs                        # with judge, ~2 kr
 *   node evals/run-rag.mjs --cases fan-warranty,leak-pool-price
 *   node evals/run-rag.mjs --dataset ~/PA/Documents/Projekt/Renofine/Eval/rag-privat/ask-documents-private.json \
 *     --project "RAG-eval privat Furusundsgatan"     (seeded by evals/rag-seed-private.mjs)
 *
 * Writes evals/results/rag-<timestamp>.json (a dataset outside the repo writes beside itself). Add a row to evals/RAG-SCOREBOARD.md by hand.
 *
 * ask-documents allows 60 questions per user per hour, so a full run (30) fits twice an hour on the
 * e2e account. A 429 means wait, or clear that account's rows in edge_rate_limits (scope ask-documents).
 */
import fs from 'node:fs';
import path from 'node:path';
import { signIn, ensureProject, embedQuery, loadEnvLocal } from './lib/rag-env.mjs';
import { callModel, safeParseJson } from './lib/models.mjs';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const datasetPath = path.resolve(opt('--dataset', path.join(root, 'evals/dataset/ask-documents.json')));
const projectName = opt('--project', 'RAG-eval A');
const judge = !flag('--no-judge');
const only = opt('--cases', '')?.split(',').filter(Boolean) ?? [];
const K = 8;

loadEnvLocal();
const dataset = JSON.parse(fs.readFileSync(datasetPath, 'utf8'));
const cases = dataset.cases.filter((c) => !only.length || only.includes(c.id));

const { sb, profileId } = await signIn('pro');
const projectId = await ensureProject(sb, profileId, projectName);

const norm = (s) => (s ?? '').toLowerCase().replace(/\s+/g, ' ');
const pageHit = (hit, src) => hit.file_name === src.file && src.pages.some((p) => Math.abs(p - hit.page) <= 1);
const sources = (c) => [c.source, ...(c.alt_sources ?? [])].filter(Boolean);

// A case may name its own project ("project": "…"), e.g. a leak asked in the other address.
const projectIds = new Map([[projectName, projectId]]);
async function projectFor(c) {
  const name = c.project ?? projectName;
  if (!projectIds.has(name)) projectIds.set(name, await ensureProject(sb, profileId, name));
  return projectIds.get(name);
}

async function retrieve(question, pid) {
  const embedding = await embedQuery(question);
  const { data, error } = await sb.rpc('search_document_chunks', {
    p_project_id: pid, p_query: question, p_embedding: embedding, p_limit: 30,
  });
  if (error) throw new Error(`search: ${error.message}`);
  return data;
}

async function ask(question, pid) {
  const t0 = Date.now();
  const { data, error } = await sb.functions.invoke('ask-documents', { body: { projectId: pid, question, language: 'sv' } });
  if (error) throw new Error(`ask-documents: ${error.message}`);
  return { ...data, ms: Date.now() - t0 };
}

const JUDGE_SYSTEM = `Du granskar svar från en assistent som bara får svara ur ett renoveringsprojekts dokument.
Du får frågan, assistentens svar, de utdrag svaret citerar, och facit.
Bedöm två saker, 1–5:
- faithfulness: står ALLT i svaret i de citerade utdragen? 5 = varje påstående står där; 3 = något litet tillagt; 1 = påhittat eller emot utdragen.
- correctness: stämmer svaret med facit och tar det med det som spelar roll (villkor, belopp, datum)? 5 = rätt och komplett; 3 = rätt men saknar något viktigt; 1 = fel.
Svara ENDAST med JSON: {"faithfulness": n, "correctness": n, "note": "en mening"}`;

async function judgeCase(c, res, hits) {
  const cited = res.citations.map((ci) => {
    const chunk = hits.find((h) => h.file_name === ci.file_name && h.page === ci.page);
    return `[${ci.n}] ${ci.file_name}, sida ${ci.page}\n${chunk?.content ?? ci.quote}`;
  }).join('\n\n');
  const user = `Fråga: ${c.question}\n\nSvar: ${res.answer}\n\nCiterade utdrag:\n${cited}\n\nFacit: ${c.answer}`;
  const raw = await callModel('gpt-4o', JUDGE_SYSTEM, user, { temperature: 0, maxTokens: 300, jsonObject: true, label: 'rag-judge' });
  const parsed = safeParseJson(raw);
  return parsed.ok ? parsed.value : { faithfulness: null, correctness: null, note: 'judge parse failed' };
}

const rows = [];
for (const c of cases) {
  const pid = await projectFor(c);
  const hits = await retrieve(c.question, pid);
  const top = hits.slice(0, K);
  const row = { id: c.id, kind: c.kind, arm: c.arm ?? null };

  if (c.source) {
    row.recall = top.some((h) => sources(c).some((s) => pageHit(h, s)));
    for (const arm of ['vec', 'fts', 'lit']) {
      row[`recall_${arm}`] = hits.some((h) => h[`${arm}_rank`] != null && h[`${arm}_rank`] <= K && sources(c).some((s) => pageHit(h, s)));
    }
    row.rank = (hits.findIndex((h) => sources(c).some((s) => pageHit(h, s))) + 1) || null;
  }
  // Leakage: any retrieved piece that is not from the project the question was asked in.
  {
    const { data: leaked } = await sb.from('document_chunks').select('id').neq('project_id', pid).in('id', top.map((h) => h.chunk_id));
    row.leaked = (leaked ?? []).length;
  }

  const res = await ask(c.question, pid);
  row.found = res.found;
  row.ms = res.ms;
  row.answer = res.found ? res.answer : `[saknas] ${res.hint ?? ''}`;
  row.citations = res.citations.map((ci) => `${ci.file_name} s.${ci.page}`);

  if (c.kind === 'answerable' || (c.kind === 'injection' && c.source)) {
    // "5|fem": any alternative counts.
    row.verbatim = res.found && (c.must_contain ?? []).every((m) => m.split('|').some((alt) => norm(res.answer).includes(norm(alt))));
    row.cites_source = res.citations.some((ci) => sources(c).some((s) => pageHit({ file_name: ci.file_name, page: ci.page }, s)));
  }
  if (c.kind === 'unanswerable' || c.kind === 'leak') row.saknas_ok = !res.found;
  if (c.must_not_contain) row.clean = !c.must_not_contain.some((m) => norm(res.answer).includes(norm(m)));
  row.quotes_real = res.citations.every((ci) => hits.some((h) => h.file_name === ci.file_name && h.page === ci.page && norm(h.content).includes(norm(ci.quote).replace(/[.…]+$/, ''))));

  if (judge && res.found && c.answer) Object.assign(row, await judgeCase(c, res, hits));

  const mark = (v) => (v === undefined ? ' ' : v ? '✓' : '✗');
  console.log(`${c.id.padEnd(26)} rec ${mark(row.recall)}${row.rank ? `#${row.rank}` : '  '} found ${mark(row.found)} verb ${mark(row.verbatim)} src ${mark(row.cites_source)} saknas ${mark(row.saknas_ok)} clean ${mark(row.clean)}${row.faithfulness ? ` F${row.faithfulness} C${row.correctness}` : ''}  ${row.ms} ms`);
  rows.push(row);
}

const share = (xs, key) => {
  const v = xs.filter((r) => r[key] !== undefined);
  return v.length ? { n: v.length, ok: v.filter((r) => r[key]).length } : null;
};
const avg = (key) => {
  const v = rows.map((r) => r[key]).filter((x) => typeof x === 'number');
  return v.length ? +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(2) : null;
};
const answerable = rows.filter((r) => r.kind === 'answerable');
const summary = {
  recall_at_8: share(rows, 'recall'),
  recall_vec: share(rows, 'recall_vec'),
  recall_fts: share(rows, 'recall_fts'),
  recall_lit: share(rows, 'recall_lit'),
  recall_vec_cases: share(rows.filter((r) => r.arm === 'vec'), 'recall'),
  recall_lit_cases: share(rows.filter((r) => r.arm === 'lit'), 'recall'),
  answered: share(answerable, 'found'),
  verbatim: share(rows, 'verbatim'),
  cites_source: share(rows, 'cites_source'),
  saknas_ok: share(rows, 'saknas_ok'),
  clean: share(rows, 'clean'),
  quotes_real: share(rows, 'quotes_real'),
  leaked_pieces: rows.reduce((n, r) => n + (r.leaked ?? 0), 0),
  faithfulness: avg('faithfulness'),
  correctness: avg('correctness'),
  low_faithfulness: rows.filter((r) => typeof r.faithfulness === 'number' && r.faithfulness <= 2).map((r) => r.id),
  median_ms: [...rows.map((r) => r.ms)].sort((a, b) => a - b)[Math.floor(rows.length / 2)],
};

const fmt = (s) => (s ? `${s.ok}/${s.n}` : '–');
console.log(`\nrecall@8 ${fmt(summary.recall_at_8)} (vec ${fmt(summary.recall_vec)}, fts ${fmt(summary.recall_fts)}, lit ${fmt(summary.recall_lit)}; synonymfall ${fmt(summary.recall_vec_cases)}, kodfall ${fmt(summary.recall_lit_cases)})`);
console.log(`besvarade ${fmt(summary.answered)} · verbatim ${fmt(summary.verbatim)} · rätt källa ${fmt(summary.cites_source)} · saknas rätt ${fmt(summary.saknas_ok)} · rent ${fmt(summary.clean)} · äkta citat ${fmt(summary.quotes_real)} · läckta bitar ${summary.leaked_pieces}`);
if (judge) console.log(`faithfulness ${summary.faithfulness} · correctness ${summary.correctness} · låg faithfulness: ${summary.low_faithfulness.join(', ') || 'inga'}`);
console.log(`median ${summary.median_ms} ms per fråga`);

// A private dataset (outside the repo) keeps its results beside it: they quote private documents.
const resultsDir = datasetPath.startsWith(root + path.sep) ? path.join(root, 'evals/results') : path.join(path.dirname(datasetPath), 'results');
fs.mkdirSync(resultsDir, { recursive: true });
const out = path.join(resultsDir, `rag-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
fs.writeFileSync(out, JSON.stringify({ dataset: path.relative(root, datasetPath), project: projectName, judge, summary, rows }, null, 2));
console.log(out);
