/**
 * Seeds the "Fråga dina projektdokument" eval project: generates the fixture corpus,
 * uploads it to the e2e Pro account's projects "RAG-eval A" (the corpus) and "RAG-eval B"
 * (only things project A must never find) and indexes every file
 * through the real index-document function. Prints status per file.
 *
 *   node evals/rag-seed.mjs            # index new or changed files only
 *   node evals/rag-seed.mjs --force    # re-read every file
 */
import path from 'node:path';
import { makeCorpus, makeCorpusB } from './fixtures/make-rag-corpus.mjs';
import { signIn, ensureProject, upload, indexDocument, CORPUS_DIR } from './lib/rag-env.mjs';

const FOLDERS = {
  'Fläkt bruksanvisning.pdf': 'Kok',
  'Offert badrum Kakel & Klinker AB.pdf': 'Offerter',
  'Faktura 4711 Kakel & Klinker.pdf': 'Fakturor',
  'Entreprenadavtal badrum.pdf': 'Kontrakt',
  'Besiktningsprotokoll slutbesiktning.pdf': 'Besiktning',
  'Vatrumsintyg GVK.pdf': 'Intyg',
  'BRF godkannande badrum.pdf': 'Tillstand',
  'Foljesedel Beijer.pdf': 'Leveranser',
  'ATA 1 flytt av golvbrunn.pdf': 'ATA',
  'Byggmote 3 anteckningar.pdf': 'Moten',
};

const force = process.argv.includes('--force');
const { sb, profileId } = await signIn();

for (const [projectName, files] of [['RAG-eval A', makeCorpus()], ['RAG-eval B', makeCorpusB()]]) {
  const projectId = await ensureProject(sb, profileId, projectName);
  console.log(`project ${projectName}: ${projectId}`);
  for (const name of files) {
    const key = await upload(sb, projectId, FOLDERS[name] ?? '', path.join(CORPUS_DIR, name));
    const t0 = Date.now();
    const result = await indexDocument(sb, projectId, key, force);
    console.log(`  ${name.padEnd(42)} ${JSON.stringify(result)}  ${Date.now() - t0} ms`);
  }
}
