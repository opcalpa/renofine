/**
 * "Fråga dina projektdokument": who can read which piece, tested against the TABLE
 * and the search function, never the predicate alone (feedback_rls_test_the_table_not_the_predicate).
 * docs/rag-projektdokument-2026-11.md § 4.
 *
 * Five roles on project "RAG-eval A" (owned by the e2e Pro account):
 *   1. owner                              → reads pieces, search finds the warranty page
 *   2. other account, no share            → 0 pieces, 0 hits
 *   3. other account, shared, files none  → 0 pieces, 0 hits (the gate lets them in, RLS does not)
 *   4. other account, shared, files view  → reads pieces, search finds it
 *   5. anonymous                          → 0 pieces, search refused
 * Plus: no role can write a piece.
 *
 *   node evals/rag-rls-check.mjs      (exit 1 on any failure; leaves no share behind)
 */
import { signIn, ensureProject, anonClient, embedQuery } from './lib/rag-env.mjs';

const QUESTION = 'Hur lång garanti har köksfläkten?';
let failures = 0;
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `  (${detail})` : ''}`);
  if (!ok) failures++;
};

const owner = await signIn('pro');
const other = await signIn('user');
const projectId = await ensureProject(owner.sb, owner.profileId, 'RAG-eval A');
const embedding = await embedQuery(QUESTION);

async function probe(sb) {
  const { count, error: tErr } = await sb.from('document_chunks').select('id', { count: 'exact', head: true }).eq('project_id', projectId);
  const { count: docs } = await sb.from('indexed_documents').select('id', { count: 'exact', head: true }).eq('project_id', projectId);
  const { data, error: sErr } = await sb.rpc('search_document_chunks', { p_project_id: projectId, p_query: QUESTION, p_embedding: embedding, p_limit: 8 });
  return { chunks: tErr ? 0 : count ?? 0, docs: docs ?? 0, hits: data ?? [], searchError: sErr?.message };
}

async function setShare(filesAccess) {
  await owner.sb.from('project_shares').delete().eq('project_id', projectId).eq('shared_with_user_id', other.profileId);
  if (!filesAccess) return;
  const { error } = await owner.sb.from('project_shares').insert({
    project_id: projectId, shared_with_user_id: other.profileId, role: 'viewer', files_access: filesAccess,
  });
  if (error) throw new Error(`share insert failed: ${error.message}`);
}

try {
  const t0 = Date.now();
  const o = await probe(owner.sb);
  const top = o.hits[0];
  check('1 owner reads pieces', o.chunks > 0, `${o.chunks} pieces`);
  check('1 owner: warranty page is the top hit', top?.file_name?.startsWith('Flakt') && top?.page === 4,
    top ? `${top.file_name} s.${top.page} vec#${top.vec_rank} fts#${top.fts_rank}` : 'no hits');
  console.log(`     search round trip ${Date.now() - t0} ms`);

  await setShare(null);
  const n = await probe(other.sb);
  check('2 other account, no share: 0 pieces, 0 docs, 0 hits', n.chunks === 0 && n.docs === 0 && n.hits.length === 0, JSON.stringify({ c: n.chunks, d: n.docs, h: n.hits.length }));

  await setShare('none');
  const s0 = await probe(other.sb);
  check('3 shared, files none: 0 pieces, 0 hits', s0.chunks === 0 && s0.hits.length === 0, JSON.stringify({ c: s0.chunks, h: s0.hits.length }));

  await setShare('view');
  const sv = await probe(other.sb);
  check('4 shared, files view: reads pieces and finds the page', sv.chunks === o.chunks && sv.hits[0]?.page === 4, JSON.stringify({ c: sv.chunks, h: sv.hits.length }));

  const write = await other.sb.from('document_chunks').insert({ document_id: sv.hits[0]?.document_id, project_id: projectId, file_path: 'x', page: 1, chunk_index: 99, content: 'planterad' });
  check('4 shared, files view: cannot write a piece', !!write.error, write.error?.code);
  const ownerWrite = await owner.sb.from('indexed_documents').update({ status: 'failed' }).eq('project_id', projectId).select('id');
  check('1 owner: cannot write the index either', (ownerWrite.data ?? []).length === 0, `${(ownerWrite.data ?? []).length} rows changed`);

  const a = await probe(anonClient());
  check('5 anonymous: 0 pieces and search refused', a.chunks === 0 && a.hits.length === 0 && !!a.searchError, a.searchError);
} finally {
  await setShare(null);
}

console.log(failures ? `\n${failures} failure(s)` : '\nall roles as designed');
process.exit(failures ? 1 : 0);
