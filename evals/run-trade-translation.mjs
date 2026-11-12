#!/usr/bin/env node
/**
 * Trade words and names in the worker translation (nattprov 3 nov: "halvförband" became "w półzłotym wzorze",
 * "/Marek" became "/Марк"). Calls the deployed translate-comments with a live worker link and checks that each
 * case keeps the trade term from _shared/tradeGlossary.ts and copies the name as written.
 *
 *   EVAL_WORKER_TOKEN=<a live worker link token> node evals/run-trade-translation.mjs
 *
 * The function caches per text and language, so a rerun reads the first answer back: that is what a worker sees.
 */
import { readFileSync } from "node:fs";

// .env.local wins over .env (the keys live there, as for the other evals).
const env = {};
for (const file of ["../.env", "../.env.local"]) {
  try {
    for (const l of readFileSync(new URL(file, import.meta.url), "utf8").split("\n")) {
      const i = l.indexOf("=");
      const v = i > 0 ? l.slice(i + 1).trim().replace(/^"|"$/g, "") : "";
      if (v) env[l.slice(0, i).trim()] = v;
    }
  } catch {
    // A missing file is fine; the other may hold the keys.
  }
}
const URL_BASE = env.VITE_SUPABASE_URL;
const KEY = env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY;
const TOKEN = process.env.EVAL_WORKER_TOKEN;
if (!TOKEN) {
  console.error("EVAL_WORKER_TOKEN saknas: en giltig länk ur worker_access_tokens.");
  process.exit(2);
}

const CASES = [
  { lang: "pl", text: "Kakla väggen i halvförband. /Marek", must: [/mijank/i], keep: ["/Marek"] },
  { lang: "pl", text: "Golvbrunnen flyttas 20 cm och fall mot brunnen ska vara 1:50. /Marek", must: [/odpływ/i, /spad/i], keep: ["/Marek"] },
  { lang: "pl", text: "Tätskikt på alla väggar i duschen innan kaklet sätts.", must: [/hydroizol/i], keep: [] },
  { lang: "uk", text: "Kakla väggen i halvförband. /Marek", must: [/врозбіжку|зміщ/i], keep: ["/Marek"] },
  { lang: "uk", text: "Tätskikt först, sedan klinker med fogbredd 3 mm.", must: [/гідроізол/i, /шв/i], keep: [] },
  // A name on the drawing is a word, not a proper name (kilen 12 nov: "Enkeluttag" came back as is).
  { lang: "pl", text: "Enkeluttag", must: [/gniazd/i], keep: [] },
  { lang: "uk", text: "Underskåp", must: [/шаф|тумб/i], keep: [] },
  { lang: "en", text: "Hej! Rakt förband på klinkern, golvvärme under. Hälsningar Anna på Byggfirman AB", must: [/straight|joint to joint/i, /underfloor heating/i], keep: ["Anna", "Byggfirman AB"] },
];

let failed = 0;
for (const c of CASES) {
  const res = await fetch(`${URL_BASE}/functions/v1/translate-comments`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", Origin: "http://localhost:5002" },
    body: JSON.stringify({ workerToken: TOKEN, targetLanguage: c.lang, comments: [{ id: "x", content: c.text }] }),
  });
  const out = (await res.json()).translations?.[0]?.translatedContent ?? "";
  const misses = [...c.must.filter((r) => !r.test(out)).map(String), ...c.keep.filter((k) => !out.includes(k))];
  if (misses.length) failed++;
  console.log(`${misses.length ? "✗" : "✓"} ${c.lang}  ${out}${misses.length ? `\n    saknar: ${misses.join(", ")}` : ""}`);
}
console.log(`\n${CASES.length - failed}/${CASES.length} gröna`);
process.exit(failed ? 1 : 0);
