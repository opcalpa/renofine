/**
 * Seeds the "Fråga dina projektdokument" eval project: generates the fixture corpus,
 * uploads it to the e2e Pro account's project "RAG-eval A" and indexes every file
 * through the real index-document function. Prints status per file.
 *
 *   node evals/rag-seed.mjs            # index new or changed files only
 *   node evals/rag-seed.mjs --force    # re-read every file
 */
import path from 'node:path';
import { makeCorpus } from './fixtures/make-rag-corpus.mjs';
import { signIn, ensureProject, upload, indexDocument, CORPUS_DIR } from './lib/rag-env.mjs';

const FOLDERS = {
  'Fläkt bruksanvisning.pdf': 'Kok',
  'Offert badrum Kakel & Klinker AB.pdf': 'Offerter',
};

const force = process.argv.includes('--force');
const files = makeCorpus();
const { sb, profileId } = await signIn();
const projectId = await ensureProject(sb, profileId, 'RAG-eval A');
console.log(`project RAG-eval A: ${projectId}`);

for (const name of files) {
  const key = await upload(sb, projectId, FOLDERS[name] ?? '', path.join(CORPUS_DIR, name));
  const t0 = Date.now();
  const result = await indexDocument(sb, projectId, key, force);
  console.log(`${name.padEnd(42)} ${JSON.stringify(result)}  ${Date.now() - t0} ms`);
}
