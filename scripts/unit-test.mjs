#!/usr/bin/env node
/**
 * Unit tests for the planner's pure cores (wall graph, PDF/raster import,
 * arrange) without a test framework dependency: each tests/unit/*.test.ts is
 * bundled with esbuild (already a Vite dependency; resolves `@/` and
 * extensionless imports like the app does) and run with Node's own test
 * runner. No new packages, so the lockfile Cloudflare builds from is
 * untouched.
 *
 * Usage: node scripts/unit-test.mjs [filter]
 */
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const testDir = path.join(root, 'tests/unit');
// One bundle dir per process: worktrees share node_modules, so parallel runs must not clobber each other.
const outDir = path.join(root, `node_modules/.cache/unit-tests-${process.pid}`);
const filter = process.argv[2];

const entries = fs
  .readdirSync(testDir)
  .filter((f) => f.endsWith('.test.ts') && (!filter || f.includes(filter)))
  .map((f) => path.join(testDir, f));
if (!entries.length) {
  console.error('No unit tests matched.');
  process.exit(1);
}

fs.rmSync(outDir, { recursive: true, force: true });
await build({
  entryPoints: entries,
  bundle: true,
  platform: 'node',
  format: 'esm',
  outdir: outDir,
  outExtension: { '.js': '.mjs' },
  // Objects' catalog sits beside React/Konva components; Konva's Node build wants native canvas.
  alias: { '@': path.join(root, 'src'), canvas: path.join(root, 'scripts/unit-test-stubs/canvas.cjs') },
  external: ['node:*'],
  loader: { '.svg': 'text', '.png': 'empty', '.jpg': 'empty', '.webp': 'empty' },
  define: {
    'import.meta.env': JSON.stringify({ DEV: false, PROD: true, MODE: 'test', VITE_SUPABASE_URL: 'http://localhost', VITE_SUPABASE_PUBLISHABLE_KEY: 'test', VITE_SUPABASE_ANON_KEY: 'test' }),
  },
  // Node's ESM bundle needs `require` for the odd CommonJS dependency.
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  logLevel: 'error',
  plugins: [
    {
      name: 'i18n-stub',
      setup(b) {
        b.onResolve({ filter: /^@\/i18n\/config$/ }, () => ({ path: path.join(root, 'scripts/unit-test-stubs/i18n.mjs') }));
      },
    },
  ],
});

const files = fs.readdirSync(outDir).filter((f) => f.endsWith('.mjs')).map((f) => path.join(outDir, f));
// Cloudflare keeps only the first 1 000 log lines: one line per passing test hid the build's own error (28 okt).
const reporter = process.env.CF_PAGES ? 'dot' : 'spec';
const run = spawnSync(process.execPath, ['--test', `--test-reporter=${reporter}`, ...files], { stdio: 'inherit' });
fs.rmSync(outDir, { recursive: true, force: true });
process.exit(run.status ?? 1);
