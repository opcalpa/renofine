// Typecheck ratchet (granskning 2026-10-20, beslut 5): the count of type errors
// per directory may never grow. `--update` writes lower counts into the
// baseline; it refuses to raise one. Directories in ZERO must stay at 0.
//
//   node scripts/typecheck-ratchet.mjs < tsc-output.txt
//   node scripts/typecheck-ratchet.mjs --update < tsc-output.txt
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const BASELINE = 'scripts/typecheck-baseline.json';
const ZERO = ['components/floormap/editor', 'lib/vectorPlan', 'lib/rasterPlan'];

const bucket = (file) => {
  const dir = dirname(file.replace(/^src\//, ''));
  return dir.split('/').slice(0, 3).join('/');
};

const counts = {};
for (const line of readFileSync(0, 'utf8').split('\n')) {
  const m = line.match(/^(src\/[^(]+)\(\d+,\d+\): error TS\d+/);
  if (m) counts[bucket(m[1])] = (counts[bucket(m[1])] ?? 0) + 1;
}

const baseline = JSON.parse(readFileSync(BASELINE, 'utf8'));
const grew = [];
for (const [dir, n] of Object.entries(counts)) {
  const allowed = ZERO.some((z) => dir === z || dir.startsWith(`${z}/`)) ? 0 : baseline[dir] ?? 0;
  if (n > allowed) grew.push(`${dir}: ${n} (allowed ${allowed})`);
}

if (process.argv.includes('--update')) {
  // An empty baseline is the first write; after that it only goes down.
  if (grew.length && Object.keys(baseline).length > 0) {
    console.error('Refusing to raise the baseline:\n  ' + grew.join('\n  '));
    process.exit(1);
  }
  const next = Object.fromEntries(Object.keys(counts).sort().map((d) => [d, counts[d]]));
  writeFileSync(BASELINE, JSON.stringify(next, null, 2) + '\n');
  console.log(`Baseline written: ${Object.values(next).reduce((a, b) => a + b, 0)} errors in ${Object.keys(next).length} directories.`);
  process.exit(0);
}

if (grew.length) {
  console.error('\n❌ Type errors grew past the baseline — build blocked.');
  console.error('   Fix the new errors (run: npx tsc --noEmit -p tsconfig.app.json).');
  console.error('  ' + grew.join('\n  '));
  process.exit(1);
}
const total = Object.values(counts).reduce((a, b) => a + b, 0);
const was = Object.values(baseline).reduce((a, b) => a + b, 0);
console.log(`✅ Type errors ${total} (baseline ${was}); ${ZERO.join(', ')} at zero.${total < was ? ' Lower it: npm run typecheck:baseline' : ''}`);
