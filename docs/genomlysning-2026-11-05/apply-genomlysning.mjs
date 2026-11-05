// Applicerar genomlysningens beslut på BACKLOG.md. Körs i Renofine-roten.
// Rör bara frontmatter-raderna status/priority/tags och lägger ett ### Läge 2026-11-05 sist i bodyn.
// DRY=1 skriver inget, visar bara sammanfattning.
import fs from "node:fs";
const S = process.env.S || "docs/genomlysning-2026-11-05";
const DRY = !!process.env.DRY;
const DATE = "2026-11-05";
const merged = JSON.parse(fs.readFileSync(S + "/merged.json"));
const tiers = JSON.parse(fs.readFileSync(S + "/tiers.json"));
const tierOf = {};
for (const k of ["P1", "P2", "P3", "PARKERAD"]) for (const id of tiers[k]) tierOf[id] = k;
const isPlan = new Set(tiers.PLAN);
const owned = new Set(["router-tool-calling-strict-schema-2026-11-04"]); // paxat av levande session: rör inte status

const L = fs.readFileSync("BACKLOG.md", "utf8").split("\n");
const isHr = (l) => /^---\s*$/.test(l);
function cards() {
  const out = []; let i = 0;
  while (i < L.length) {
    if (!isHr(L[i])) { i++; continue; }
    let j = i + 1; while (j < L.length && !isHr(L[j])) j++;
    const block = L.slice(i + 1, j); const first = block.find((l) => l.trim()) || "";
    if (!(j < L.length && /^[a-zA-Z_][\w-]*\s*:/.test(first) && block.some((l) => /^id:\s*\S/.test(l)))) { i++; continue; }
    const fm = {};
    for (let k = i + 1; k < j; k++) { const m = L[k].match(/^([a-zA-Z_][\w-]*)\s*:\s*(.*)$/); if (m && !fm[m[1]]) fm[m[1]] = { value: m[2].trim(), line: k }; }
    let end = j + 1; while (end < L.length && !(isHr(L[end]) && /^id:\s*\S/.test((L.slice(end + 1).find((l) => l.trim()) || "")))) end++;
    out.push({ fmStart: i, fmEnd: j, bodyEnd: end, fm });
    i = j + 1;
  }
  return out;
}
const all = cards();
const byId = new Map(all.map((c) => [c.fm.id.value, c]));
const stats = {};
const edits = []; // {line, text} och {insertAt, lines}
const bump = (k) => (stats[k] = (stats[k] || 0) + 1);

for (const r of merged) {
  const c = byId.get(r.id); if (!c) { console.error("saknas i filen:", r.id); continue; }
  const v = tiers.ARKIVERA.includes(r.id) ? "SUPERSEDED" : r.verdict; const tier = tierOf[r.id];
  if (v !== r.verdict) r.evidence = "AI-spårningen är bara reserv för bilder utan rumsnamn sedan 92194ade; " + r.evidence;
  let status = c.fm.status?.value, prio = c.fm.priority?.value, tags = (c.fm.tags?.value || "").replace(/^\[|\]$/g, "").split(",").map((s) => s.trim()).filter(Boolean);
  let lage = "";
  if (owned.has(r.id)) { lage = `Genomlysningen: ${v}. ${r.evidence}${r.remaining ? " Kvar: " + r.remaining : ""} Kortet är paxat av en levande session, status orörd.`; bump("paxat-orört"); }
  else if (v === "BUILT") { status = "done"; lage = `Verifierat byggt (genomlysningen). ${r.evidence}${r.remaining ? ". Kvar (litet): " + r.remaining : ""}${r.note ? ". " + r.note : ""}`; bump("done"); }
  else if (v === "SUPERSEDED") { status = "archived"; lage = `Överspelat (genomlysningen). ${r.evidence}${r.note ? ". " + r.note : ""}`; bump("archived"); }
  else {
    if (status === "doing" || status === "in-progress" || status === "parked" || status === "idea") status = "todo";
    if (status === "partial") status = "todo";
    if (tier === "PARKERAD") { prio = "P4"; if (!tags.includes("parkerad")) tags.push("parkerad"); bump("parkerad"); }
    else if (tier) { prio = tier; bump("prio-" + tier); }
    else bump("prio-oförändrad");
    if (isPlan.has(r.id) && !tags.includes("plan")) tags.push("plan");
    const dom = v === "PARTLY" ? "Delvis byggt" : v === "NOT_BUILT" ? "Inte byggt" : "Kunde inte avgöras ur koden";
    lage = `${dom} (genomlysningen). ${r.evidence}${r.remaining ? ". Kvar: " + r.remaining : ""}${r.note ? ". " + r.note : ""}${tier === "PARKERAD" ? ". Parkerat: ingen användare av den sorten ännu, se docs/genomlysning-backlog-2026-11-05.md." : ""}`;
  }
  if (c.fm.status && status !== c.fm.status.value) edits.push({ line: c.fm.status.line, text: `status: ${status}` });
  if (c.fm.priority && prio !== c.fm.priority.value) edits.push({ line: c.fm.priority.line, text: `priority: ${prio}` });
  if (c.fm.tags && `[${tags.join(", ")}]` !== c.fm.tags.value) edits.push({ line: c.fm.tags.line, text: `tags: [${tags.join(", ")}]` });
  if (!c.fm.updated) edits.push({ insertAt: c.fmEnd, lines: [`updated: ${DATE}`] }); else edits.push({ line: c.fm.updated.line, text: `updated: ${DATE}` });
  const at = c.bodyEnd > 0 && L[c.bodyEnd - 1] === "" ? c.bodyEnd - 1 : c.bodyEnd;
  edits.push({ insertAt: at, lines: ["", `### Läge ${DATE}`, lage.replace(/\s+/g, " ").trim(), ""] });
}
// Radbyten först, sedan inskjutningar bakifrån så index håller.
for (const e of edits.filter((e) => e.line !== undefined)) L[e.line] = e.text;
for (const e of edits.filter((e) => e.insertAt !== undefined).sort((a, b) => b.insertAt - a.insertAt)) L.splice(e.insertAt, 0, ...e.lines);
console.log(JSON.stringify(stats));
if (!DRY) { fs.writeFileSync("BACKLOG.md", L.join("\n")); console.log("SKRIVET"); } else console.log("DRY: inget skrivet");
