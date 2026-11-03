/**
 * Seeds the PRIVATE held-out set for "Fråga dina projektdokument": Carl's own documents from
 * ~/PA/Documents/Boende (allowed by Carl 2026-11-03), uploaded to the e2e Pro account's projects
 * "RAG-eval privat Furusundsgatan" and "RAG-eval privat Rindögatan". Never committed: only this
 * script and the facit (questions + expected pages) live in the repo.
 *
 * Left out on purpose: loan documents, the damages case (Rindögatan 15) and the drawings
 * (almost no text layer).
 *
 *   RAG_EVAL_DIR=~/PA/Documents/Boende node evals/rag-seed-private.mjs [--force]
 */
import fs from 'node:fs';
import path from 'node:path';
import { signIn, ensureProject, upload, indexDocument } from './lib/rag-env.mjs';

const base = process.env.RAG_EVAL_DIR;
if (!base) throw new Error('Set RAG_EVAL_DIR to the folder that holds the address folders');
const force = process.argv.includes('--force');

const SETS = {
  'RAG-eval privat Furusundsgatan': ['Furusundsgatan 14/Renovering/Leverantörer', 'Furusundsgatan 14/Överlåtelse', 'Furusundsgatan 14/Värdering'],
  'RAG-eval privat Rindögatan': ['Rindögatan 27/Renovering/Inköp', 'Rindögatan 27/Renovering/Motpart', 'Rindögatan 27/Överlåtelse'],
};

const asciiFolder = (p) => p.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 ._()/-]/g, '').replace(/\s+/g, ' ').trim();

function pdfsUnder(dir) {
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.name.toLowerCase().endsWith('.pdf') && fs.statSync(full).size < 15 * 1024 * 1024) out.push(full);
    }
  };
  walk(dir);
  return out;
}

const { sb, profileId } = await signIn('pro');
for (const [projectName, folders] of Object.entries(SETS)) {
  const projectId = await ensureProject(sb, profileId, projectName);
  console.log(`project ${projectName}: ${projectId}`);
  const files = folders.flatMap((f) => pdfsUnder(path.join(base, f)).map((full) => ({ full, rel: path.relative(path.join(base, f.split('/')[0]), path.dirname(full)) })));
  const queue = [...files];
  const counts = {};
  const worker = async () => {
    for (let f = queue.shift(); f; f = queue.shift()) {
      try {
        const key = await upload(sb, projectId, asciiFolder(f.rel), f.full);
        const r = await indexDocument(sb, projectId, key, force);
        const label = r.status === 'unsupported' ? `unsupported:${r.reason}` : r.status;
        counts[label] = (counts[label] ?? 0) + 1;
        console.log(`  ${label.padEnd(26)} ${String(r.chunks ?? '').padStart(3)}  ${path.basename(f.full)}`);
      } catch (err) {
        counts.error = (counts.error ?? 0) + 1;
        console.log(`  error                      ${path.basename(f.full)}: ${err.message.slice(0, 120)}`);
      }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  console.log(`  → ${JSON.stringify(counts)}`);
}
