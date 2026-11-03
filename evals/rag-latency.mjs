/**
 * Search latency for "Fråga dina projektdokument" (§ 4): runs search_document_chunks
 * as the owner against project "RAG-eval latens" (5 000 synthetic pieces, seeded with
 * evals/rag-latency-seed.sql and deleted afterwards)
 * and against "RAG-eval A" (6 pieces) for comparison. Round trip from here, RLS included.
 * Threshold (doc § 4): 300 ms on the server. Measured 2026-11-03: 1 139 ms with the per-row
 * file predicate, 220 ms after the set-once policy and the lean search (server time, EXPLAIN
 * ANALYZE as the owner; the round trip from here adds 100–250 ms of network).
 *
 *   node evals/rag-latency.mjs [runs=15]
 */
import { signIn, ensureProject, embedQuery } from './lib/rag-env.mjs';

const runs = Number(process.argv[2] ?? 15);
const { sb, profileId } = await signIn('pro');
const embedding = await embedQuery('Hur lång garanti gäller på kaklet och fogen?');
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

for (const name of ['RAG-eval A', 'RAG-eval latens']) {
  const projectId = await ensureProject(sb, profileId, name);
  const { count } = await sb.from('document_chunks').select('id', { count: 'exact', head: true }).eq('project_id', projectId);
  const times = [];
  for (let i = 0; i < runs; i++) {
    const t0 = performance.now();
    const { data, error } = await sb.rpc('search_document_chunks', {
      p_project_id: projectId, p_query: 'garanti kakel faktura 4012', p_embedding: embedding, p_limit: 8,
    });
    if (error) throw new Error(error.message);
    times.push(performance.now() - t0);
    if (i === 0 && !data.length) console.log(`  ${name}: no hits`);
  }
  console.log(`${name.padEnd(16)} ${String(count).padStart(5)} pieces  median ${median(times).toFixed(0)} ms  min ${Math.min(...times).toFixed(0)} ms  max ${Math.max(...times).toFixed(0)} ms`);
}
