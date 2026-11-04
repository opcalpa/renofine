#!/usr/bin/env node
// Judge calibration: does the LLM judge agree with a human?
//
// Step 1 (export): picks cases from a router run that has judge scores, writes a
// grading sheet WITHOUT the judge's scores (blind), and a key file next to it.
// Step 2 (compare): reads the human grades from the sheet and reports agreement.
//
//   node evals/calibrate-judge.mjs export [evals/results/router-….json] [--n 15]
//   node evals/calibrate-judge.mjs compare <sheet.md>
//
// The sheet lives outside the repo (~/PA/Documents/Projekt/Renofine/Eval/), as
// the private RAG facit does: the grades are Carl's judgement, not code.

import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync, realpathSync } from "node:fs";
import { dirname, join, basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { homedir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(homedir(), "PA/Documents/Projekt/Renofine/Eval/domarkalibrering");

// Deterministic shuffle so a re-export gives the same sheet.
function seeded(seed) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

function latestRouterRunWithJudge() {
  const files = readdirSync(join(HERE, "results")).filter((f) => f.startsWith("router-")).sort().reverse();
  for (const f of files) {
    const r = JSON.parse(readFileSync(join(HERE, "results", f), "utf8"));
    if (r.rows?.some((x) => x.judge)) return join(HERE, "results", f);
  }
  throw new Error("no router run with judge scores; run node evals/run-router.mjs first");
}

function describe(action, ctx) {
  const task = (id) => ctx.tasks.find((t) => t.id === id)?.title ?? id;
  const room = (id) => ctx.rooms.find((r) => r.id === id)?.name ?? id;
  const member = (id) => ctx.members?.find((m) => m.id === id)?.name ?? id;
  switch (action.type) {
    case "update_task": return `Ändra arbetet "${task(action.taskId)}": ${Object.entries(action.changes || {}).map(([k, v]) => `${k} = ${v === null ? "(rensas)" : v}`).join(", ")}`;
    case "set_progress": return `Sätt "${task(action.taskId)}" till ${action.progress} %${action.status ? `, status ${action.status}` : ""}`;
    case "create_room": return `Skapa rummet "${action.name}"`;
    case "create_task": return `Skapa arbetet "${action.title}"${action.roomId ? ` i ${room(action.roomId)}` : action.roomName ? ` i nya rummet ${action.roomName}` : ""}`;
    case "create_purchase": return `Inköp: "${action.item}"${action.quantity != null ? `, ${action.quantity} ${action.unit ?? ""}`.trimEnd() : ", inget antal"}${action.roomId ? ` (${room(action.roomId)})` : ""}`;
    case "log_time": return `Logga ${action.hours} h${action.taskId ? ` på "${task(action.taskId)}"` : " på projektet"}${action.date ? ` den ${action.date}` : ""}`;
    case "assign_task": return `Tilldela "${task(action.taskId)}" till ${member(action.assigneeProfileId)}`;
    case "add_note": return `Anteckning på ${action.target === "task" ? `arbetet "${task(action.targetId)}"` : action.target === "room" ? `rummet ${room(action.targetId)}` : "projektet"}: "${action.text}"`;
    case "create_checklist": return `Checklista på "${task(action.taskId)}": ${(action.items || []).join(", ")}`;
    case "toggle_checklist": return `Bocka ${action.completed === false ? "av" : "i"} "${action.itemText}" på "${task(action.taskId)}"`;
    case "remove_checklist_item": return `Ta bort punkten "${action.itemText}" från "${task(action.taskId)}"`;
    case "open_feature": return `Öppna ${action.label || action.feature}`;
    case "set_default_rate": return `Sätt standard ${action.field} = ${action.value}`;
    case "unknown": return `Förstår inte: ${action.reason}`;
    default: return JSON.stringify(action);
  }
}

function exportSheet(runPath, n) {
  const run = JSON.parse(readFileSync(runPath, "utf8"));
  const dataset = JSON.parse(readFileSync(join(HERE, "dataset", "agent-route.json"), "utf8"));
  const ctx = dataset.context;
  const byId = new Map(dataset.cases.map((c) => [c.id, c]));
  const rows = run.rows.filter((x) => x.judge && !x.error);

  // Every case the judge doubted, then a seeded sample of the ones it gave 5.
  const doubted = rows.filter((x) => x.judge.score < 5);
  const rand = seeded(20261104);
  const fives = rows.filter((x) => x.judge.score === 5).sort(() => rand() - 0.5);
  const picked = [...doubted, ...fives].slice(0, Math.max(n, doubted.length)).sort(() => rand() - 0.5);

  const day = new Date().toISOString().slice(0, 10);
  mkdirSync(OUT_DIR, { recursive: true });
  const sheet = join(OUT_DIR, `router-betyg-${day}.md`);
  const key = join(OUT_DIR, `router-betyg-${day}.domaren.json`);
  if (existsSync(sheet)) throw new Error(`${sheet} exists; grade it or delete it first`);

  const lines = [
    `# Domarkalibrering: Renaidas router, ${day}`,
    "",
    "Sätt ett betyg 1 till 5 på varje fall: hur väl fångar förslagen det personen menade, i det här projektet?",
    "Skriv siffran efter \"Ditt betyg:\" och spara. Domarens betyg är dolt tills du är klar.",
    "",
    "- 5 = precis det jag menade",
    "- 4 = rätt, men en detalj jag hade gjort annorlunda",
    "- 3 = rätt sak, men något litet fel (en siffra, en sammanfattning)",
    "- 2 = delvis fel",
    "- 1 = hittar på något, ändrar fel sak eller missar en tydlig instruktion",
    "",
    "Tänk på hur appen fungerar: \"Förstår inte\" är rätt när något inte finns i projektet, inga förslag är rätt vid småprat,",
    "och personen bekräftar varje förslag innan något händer.",
    "",
    `Projektet: rum ${ctx.rooms.map((r) => r.name).join(", ")}. Arbeten: ${ctx.tasks.map((t) => t.title).join(", ")}.`,
    `Personer: ${(ctx.members || []).map((m) => m.name).join(", ")}. Dagens datum i körningen: ${run.rows[0]?.judgeDate ?? basename(runPath).slice(7, 17)}.`,
    "",
  ];
  picked.forEach((row, i) => {
    const c = byId.get(row.caseId);
    lines.push(`## Fall ${i + 1} (${row.caseId})`, "", `Anteckning: "${c.input}"`, "");
    if (!row.proposals?.length) lines.push("Förslag: inga");
    else for (const p of row.proposals) {
      lines.push(`- ${describe(p.action, ctx)}`);
      // A low match confidence with several candidates is the app asking the user to pick.
      const cands = (p.candidateTaskIds || []).map((id) => ctx.tasks.find((t) => t.id === id)?.title ?? id);
      if (cands.length >= 2 && (p.matchConfidence ?? 1) < 0.7) lines.push(`  (Renaida är osäker och låter dig välja: ${cands.join(" eller ")})`);
    }
    lines.push("", "Ditt betyg: ", "");
  });
  writeFileSync(sheet, lines.join("\n"));
  writeFileSync(key, JSON.stringify({ run: basename(runPath), scores: Object.fromEntries(picked.map((r) => [r.caseId, r.judge.score])) }, null, 2));
  console.log(`sheet: ${sheet}\nkey:   ${key}\ncases: ${picked.length} (${doubted.length} the judge doubted)`);
}

function compare(givenPath) {
  // Follow a short link (~/PA/l/…) so the key file is found next to the real sheet.
  const sheetPath = realpathSync(givenPath);
  const key = JSON.parse(readFileSync(sheetPath.replace(/\.md$/, ".domaren.json"), "utf8"));
  const text = readFileSync(sheetPath, "utf8");
  const human = {};
  for (const m of text.matchAll(/## Fall \d+ \(([^)]+)\)[\s\S]*?Ditt betyg:[ \t]*([1-5])?/g)) {
    if (m[2]) human[m[1]] = Number(m[2]);
  }
  const ids = Object.keys(key.scores).filter((id) => human[id] != null);
  if (!ids.length) throw new Error("no grades found; write a digit after \"Ditt betyg:\"");

  const pairs = ids.map((id) => ({ id, judge: key.scores[id], human: human[id] }));
  const exact = pairs.filter((p) => p.judge === p.human).length;
  const within1 = pairs.filter((p) => Math.abs(p.judge - p.human) <= 1).length;
  // The decision that matters: would each of you call it acceptable (4 or 5)?
  const ok = (s) => s >= 4;
  const same = pairs.filter((p) => ok(p.judge) === ok(p.human)).length;
  const pj = pairs.filter((p) => ok(p.judge)).length / pairs.length;
  const ph = pairs.filter((p) => ok(p.human)).length / pairs.length;
  const pe = pj * ph + (1 - pj) * (1 - ph);
  const kappa = pe === 1 ? 1 : (same / pairs.length - pe) / (1 - pe);

  console.log(`\nDomarkalibrering · ${basename(sheetPath)} · ${pairs.length} av ${Object.keys(key.scores).length} betygsatta\n`);
  console.log("fall".padEnd(36) + "domaren  du");
  for (const p of pairs) console.log(`${p.id.padEnd(36)}${String(p.judge).padStart(7)}  ${p.human}${p.judge === p.human ? "" : Math.abs(p.judge - p.human) > 1 ? "   ✗" : "   ~"}`);
  console.log(`\nexakt lika        ${exact}/${pairs.length}`);
  console.log(`högst 1 ifrån     ${within1}/${pairs.length}`);
  console.log(`samma godkänt/ej  ${same}/${pairs.length}  (godkänt = 4 eller 5)`);
  console.log(`Cohens kappa      ${kappa.toFixed(2)}  (på godkänt/ej; över 0,6 = god överensstämmelse)`);
  console.log(`snitt             domaren ${(pairs.reduce((s, p) => s + p.judge, 0) / pairs.length).toFixed(2)}, du ${(pairs.reduce((s, p) => s + p.human, 0) / pairs.length).toFixed(2)}`);

  const out = join(HERE, "results", `judge-calibration-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  writeFileSync(out, JSON.stringify({ sheet: basename(sheetPath), run: key.run, pairs, exact, within1, same, kappa }, null, 2));
  console.log(`\nsaved ${out}`);
}

const [mode, arg, ...rest] = process.argv.slice(2);
if (mode === "export") {
  const nIdx = rest.indexOf("--n");
  const n = nIdx >= 0 ? Number(rest[nIdx + 1]) : 15;
  const path = arg && !arg.startsWith("--") ? resolve(arg) : latestRouterRunWithJudge();
  exportSheet(path, n);
} else if (mode === "compare" && arg) {
  compare(arg);
} else {
  console.log("usage: node evals/calibrate-judge.mjs export [evals/results/router-….json] [--n 15]\n       node evals/calibrate-judge.mjs compare <sheet.md>");
  process.exit(1);
}
