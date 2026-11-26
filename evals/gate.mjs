#!/usr/bin/env node
// Eval gate: runs the deterministic suites (no LLM judge) and fails when a
// threshold is missed. Used by `npm run eval:gate`, by `npm run deploy:fn`
// before an edge function deploy, and by .github/workflows/eval-gate.yml.
//
// Only deterministic scorers gate: the judge costs more, varies more and was
// miscalibrated until 2026-11-04. It runs by hand (`node evals/run-router.mjs`).
//
// Thresholds were set from runs on 2026-11-04. Hard ones (critical, invented,
// structure) never bend. Soft ones sit under the lowest measured value with a
// margin, so a red gate means the model got worse, not that it had a bad day.
//
// A suite red only on soft thresholds is run up to twice more; it is red when
// two of three runs are (see judged()). Hard ones are red on the first run.
//
// Usage: node evals/gate.mjs [router,extraction,checklist,photos]
// With no argument the three text suites run (CI, every deploy). "photos" runs only when named:
// its photos are private (PHOTO_EVAL_DIR), and a run costs ≈ 0,8 $. evals/deploy-fn.mjs names it
// for read-room-photos.

import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

// Locally the key lives in .env.local; in CI it comes from a repo secret.
// .env.local wins over .env, as in Vite; an empty value counts as unset.
for (const file of [".env.local", ".env"]) {
  const path = join(HERE, "..", file);
  if (!existsSync(path)) continue;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const m = line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    const value = m ? m[2].replace(/^["']|["']$/g, "") : "";
    if (m && value && !process.env[m[1]]) process.env[m[1]] = value;
  }
}

const SUITES = {
  // Renaida's router: a wrong proposal mutates someone's project.
  // Measured: 39/39, 38/38, 39/39, 39/39. One case failed 1 run in 4 before a fix.
  router: {
    script: "run-router.mjs",
    checks: (s) => [
      ["invented ids", s.invented, { max: 0 }],
      ["critical", s.critical, { max: 0 }],
      ["pass rate", s.passed / s.n, { min: 0.95 }],
      ["recall", s.recall, { min: 0.95 }],
      ["false positives", s.fp, { max: 1 }],
    ],
  },
  // Free text → rooms and work types for a new project. Measured: 100 % on all.
  extraction: {
    script: "run-extraction.mjs",
    checks: (s) => [
      ["critical", s.critical, { max: 0 }],
      ["structure", s.structPass / s.n, { min: 1 }],
      ["room recall", s.roomRecall, { min: 0.9 }],
      ["work type recall", s.wtRecall, { min: 0.9 }],
      ["object fields", s.objAcc, { min: 0.9 }],
      ["global vs per room", s.globAcc, { min: 0.9 }],
    ],
  },
  // Work checklists in sv, en, pl. Verbatim (codes, brands, measures kept as
  // written) measured 0.89, 0.78, 0.78, so its floor is 0.70.
  checklist: {
    script: "run-checklist.mjs",
    checks: (s) => [
      ["critical", s.critical, { max: 0 }],
      ["structure", s.structPass / s.n, { min: 1 }],
      ["step count", s.countPass / s.n, { min: 0.9 }],
      ["verbatim", s.vbRatio, { min: 0.7 }],
    ],
  },
  // Foton fyller rummet: 28 phone photos of home A against its plan (run-room-photos.mjs).
  // Measured 26 nov on claude-sonnet-5-5, three runs: room 26/28 every time, the right room
  // among the alternatives 28/28, things in the library 39/39, floor material 7/8, wall colour 8/8.
  photos: {
    script: "run-room-photos.mjs",
    checks: (s) => [
      ["structure", s.n >= 28 ? 1 : 0, { min: 1 }],
      ["room or asked", s.roomOrAsked, { min: 0.95 }],
      ["room per photo", s.roomPerPhoto, { min: 0.85 }],
      ["floor material", s.floorMaterial, { min: 0.75 }],
      ["wall colour", s.wallColor, { min: 0.85 }],
      ["things found", s.itemsFound, { min: 0.9 }],
      ["clutter kept out", s.clutterKeptOut, { min: 0.75 }],
    ],
  },
};

const DEFAULT_SUITES = ["router", "extraction", "checklist"];

function runSuite(name) {
  const { script } = SUITES[name];
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [join(HERE, script), "--no-judge"], { env: process.env });
    let out = "";
    child.stdout.on("data", (d) => { out += d; });
    child.stderr.on("data", (d) => { out += d; });
    child.on("close", (code) => resolve({ name, code, out }));
  });
}

function evaluate({ name, code, out }) {
  const saved = out.match(/saved (\S+\.json)/);
  if (code !== 0 || !saved) {
    return { name, ok: false, rows: [], note: `the runner did not finish (exit ${code})`, out };
  }
  const summary = JSON.parse(readFileSync(saved[1], "utf8")).summary[0];
  const rows = [["errors", summary.errors, { max: 0 }], ...SUITES[name].checks(summary)].map(([label, value, limit]) => {
    const ok = limit.max != null ? value <= limit.max : value >= limit.min;
    return { label, value, limit, ok };
  });
  return { name, ok: rows.every((r) => r.ok), rows, file: saved[1], out };
}

// A hard check (errors, invented ids, critical, structure) never bends: red once is red.
const HARD = new Set(["errors", "invented ids", "critical", "structure"]);

// The model answers a case differently from run to run: on 5 nov the same code was red at 12.29
// (unknown-garage, taulant-north-star) and green at 12.32. So a suite red only on soft checks is run
// twice more, and the gate says red when two of the three runs are red. Costs money only when red.
async function judged(name) {
  const first = evaluate(await runSuite(name));
  if (first.ok || first.rows.some((r) => !r.ok && HARD.has(r.label)) || !first.rows.length) return first;
  const runs = [first];
  for (let i = 0; i < 2 && runs.filter((r) => !r.ok).length < 2 && runs.filter((r) => r.ok).length < 2; i++) {
    console.log(`   ${name}: red on a soft check, running again (${i + 2}/3)`);
    runs.push(evaluate(await runSuite(name)));
  }
  const red = runs.filter((r) => !r.ok).length;
  const shown = red >= 2 ? runs.find((r) => !r.ok) : runs.find((r) => r.ok);
  return { ...shown, ok: red < 2, note: `${runs.length - red} of ${runs.length} runs green` };
}

function fmt(v) {
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
}

async function main() {
  const wanted = process.argv[2] ? process.argv[2].split(",") : DEFAULT_SUITES;
  const unknown = wanted.filter((n) => !SUITES[n]);
  if (unknown.length) throw new Error(`unknown suite: ${unknown.join(", ")}`);
  if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is not set");

  console.log(`Eval gate: ${wanted.join(", ")} (deterministic, no judge)\n`);
  const results = await Promise.all(wanted.map(judged));

  for (const r of results) {
    console.log(`${r.ok ? "✅" : "❌"} ${r.name}${r.note ? `: ${r.note}` : ""}`);
    for (const row of r.rows) {
      const limit = row.limit.max != null ? `≤ ${row.limit.max}` : `≥ ${row.limit.min}`;
      console.log(`   ${row.ok ? " " : "✗"} ${row.label.padEnd(20)} ${fmt(row.value).padStart(6)}   ${limit}`);
    }
    if (!r.ok) {
      const failing = r.out.split("\n").filter((l) => /FAIL|ERROR|⚠|critical issues|FATAL/.test(l));
      if (failing.length) console.log(failing.map((l) => `     ${l.trim()}`).join("\n"));
    }
    console.log("");
  }

  const failed = results.filter((r) => !r.ok).map((r) => r.name);
  if (failed.length) {
    console.log(`Eval gate RED: ${failed.join(", ")}.`);
    process.exit(1);
  }
  console.log("Eval gate green.");
}

main().catch((e) => {
  console.error("FATAL:", e.message || e);
  process.exit(1);
});
