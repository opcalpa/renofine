#!/usr/bin/env node
// `npm run deploy:fn -- <name>`: the eval gate first, then `supabase functions deploy <name>`.
// The text suites gate every function; a function with its own suite adds it.
import { spawnSync } from "node:child_process";

const OWN_SUITE = { "read-room-photos": "photos" };

const name = process.argv[2];
if (!name) {
  console.error("usage: npm run deploy:fn -- <function-name>");
  process.exit(1);
}
const suites = ["router", "extraction", "checklist", OWN_SUITE[name]].filter(Boolean).join(",");
const run = (cmd, args) => spawnSync(cmd, args, { stdio: "inherit" }).status ?? 1;

if (run(process.execPath, ["evals/gate.mjs", suites]) !== 0) process.exit(1);
process.exit(run("supabase", ["functions", "deploy", ...process.argv.slice(2)]));
