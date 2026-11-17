// Builds the atlas page from a run folder's atlas.json: one strip of screenshots per journey.
// Usage: node scripts/atlas/build.mjs <run-folder>   → <run-folder>/web/index.html
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
const a = JSON.parse(fs.readFileSync(path.join(dir, 'atlas.json'), 'utf8'));
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const FLAG = { fel: 'Fel', skav: 'Skaver', beslut: 'Beslut', bra: 'Bra' };
const chip = (f) => (f ? `<span class="chip chip-${f}">${FLAG[f]}</span>` : '');

const rows = a.journeys.map((j) => `
  <tr>
    <th scope="row"><a href="#${j.id}">${esc(j.title)}</a><span class="sub">${esc(j.device)}</span></th>
    <td>${esc(j.start)}</td>
    <td>${esc(j.role)}</td>
    <td class="num">${j.counts.actions}</td>
    <td class="num">${j.counts.questions} · ${j.counts.fields}</td>
    <td class="num">${j.counts.toAccount ?? '–'}</td>
    <td>${esc(j.counts.result)}</td>
  </tr>`).join('');

const findings = a.findings.map((f) => `<li>${chip(f.flag)}<span>${esc(f.text)}</span><span class="where">${esc(f.where)}</span></li>`).join('');

const strips = a.journeys.map((j) => `
  <section class="journey" id="${j.id}">
    <header class="jhead">
      <h2>${esc(j.title)}</h2>
      <p>${esc(j.device)} · ${esc(j.start)} · ${j.counts.actions} handlingar · ${esc(j.counts.result)}</p>
    </header>
    <ol class="strip ${j.device === 'Telefon' ? 'phone' : ''}">
      ${j.frames.map((f, i) => `
      <li class="frame">
        <button class="shot" type="button" data-full="img/${j.id}-${f.img}.jpg" aria-label="Visa bild ${i + 1} större">
          <img src="img/${j.id}-${f.img}.jpg" alt="${esc(j.title)}, ${esc(f.step)}" loading="lazy">
        </button>
        <div class="cap">
          <div class="capline"><span class="n">${i + 1}</span><strong>${esc(f.step)}</strong>${chip(f.flag)}</div>
          <p>${esc(f.text)}</p>
        </div>
      </li>`).join('')}
    </ol>
  </section>`).join('');

const html = `<title>Renofine Bildatlas</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400&display=swap">
<style>
/* Layout: summary table, findings, then one horizontal strip of screenshots per journey */
:root {
  --bg: #f5f3ee; --paper: #fbfaf7; --fg: #1d211f; --muted: #5d6460; --line: #dcd8cf;
  --accent: #2f6a52;
  --fel: #b3402e; --fel-bg: #f6e3df; --skav: #8a6414; --skav-bg: #f4ead3;
  --beslut: #2d5d8a; --beslut-bg: #e0eaf3; --bra: #2f6a52; --bra-bg: #e1eee7;
  --display: "Fraunces", Georgia, serif; --body: "Inter", system-ui, sans-serif; --mono: "JetBrains Mono", ui-monospace, monospace;
}
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) {
  --bg: #151816; --paper: #1c201e; --fg: #e8e6e0; --muted: #a0a7a2; --line: #333a36; --accent: #7cc0a0;
  --fel: #f0a090; --fel-bg: #3a2420; --skav: #e3c27a; --skav-bg: #352d1a; --beslut: #9cc2e8; --beslut-bg: #1e2c3a; --bra: #8fd0b0; --bra-bg: #1d3329; color-scheme: dark } }
:root[data-theme="dark"] {
  --bg: #151816; --paper: #1c201e; --fg: #e8e6e0; --muted: #a0a7a2; --line: #333a36; --accent: #7cc0a0;
  --fel: #f0a090; --fel-bg: #3a2420; --skav: #e3c27a; --skav-bg: #352d1a; --beslut: #9cc2e8; --beslut-bg: #1e2c3a; --bra: #8fd0b0; --bra-bg: #1d3329; color-scheme: dark }
body { background: var(--bg); color: var(--fg); font: 15px/1.5 var(--body); }
.wrap { max-width: 1240px; margin: 0 auto; padding-block: 40px 80px; padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); display: grid; gap: 48px; }
h1, h2 { font-family: var(--display); font-weight: 500; text-wrap: balance; margin: 0; }
h1 { font-size: clamp(32px, 5vw, 48px); line-height: 1.05; }
h2 { font-size: 24px; }
.eyebrow { font: 12px var(--mono); letter-spacing: .06em; text-transform: uppercase; color: var(--muted); }
.intro { display: grid; gap: 12px; max-width: 68ch; }
.intro p { margin: 0; color: var(--muted); }
.tablewrap { overflow-x: auto; border-top: 1px solid var(--fg); }
table { border-collapse: collapse; width: 100%; min-width: 860px; font-size: 14px; }
th, td { text-align: left; vertical-align: top; padding: 10px 12px 10px 0; border-bottom: 1px solid var(--line); }
thead th { font: 11px var(--mono); letter-spacing: .05em; text-transform: uppercase; color: var(--muted); font-weight: 400; }
tbody th a { color: var(--fg); font-weight: 600; text-decoration: none; }
tbody th a:hover, tbody th a:focus-visible { text-decoration: underline; }
.sub { display: block; font-weight: 400; color: var(--muted); font-size: 13px; }
.num { font-variant-numeric: tabular-nums; font-family: var(--mono); font-size: 13px; white-space: nowrap; }
.findings h2, .legend { margin-bottom: 12px; }
.findings ul { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--fg); }
.findings li { display: grid; grid-template-columns: 76px minmax(0, 1fr) auto; gap: 12px; align-items: baseline; padding: 10px 0; border-bottom: 1px solid var(--line); }
.where { color: var(--muted); font-size: 13px; text-align: right; }
@media (max-width: 640px) { .findings li { grid-template-columns: 76px minmax(0,1fr); } .where { grid-column: 2; text-align: left; } }
.chip { display: inline-block; font: 11px var(--mono); letter-spacing: .04em; padding: 2px 7px; border-radius: 3px; white-space: nowrap; }
.chip-fel { color: var(--fel); background: var(--fel-bg); }
.chip-skav { color: var(--skav); background: var(--skav-bg); }
.chip-beslut { color: var(--beslut); background: var(--beslut-bg); }
.chip-bra { color: var(--bra); background: var(--bra-bg); }
.journey { display: grid; gap: 14px; }
.jhead { border-top: 1px solid var(--fg); padding-top: 12px; display: grid; gap: 4px; }
.jhead p { margin: 0; color: var(--muted); font-size: 14px; }
.strip { list-style: none; margin: 0; padding: 0 0 12px; display: grid; grid-auto-flow: column; grid-auto-columns: min(420px, 82vw); gap: 16px; overflow-x: auto; scroll-snap-type: x proximity; }
.strip.phone { grid-auto-columns: min(220px, 60vw); }
.frame { scroll-snap-align: start; display: grid; grid-template-rows: auto 1fr; gap: 8px; min-width: 0; }
.shot { padding: 0; border: 1px solid var(--line); background: var(--paper); cursor: zoom-in; display: block; width: 100%; }
.shot:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.shot img { display: block; width: 100%; height: auto; }
.cap { display: grid; gap: 4px; font-size: 13.5px; }
.capline { display: flex; gap: 8px; align-items: baseline; flex-wrap: wrap; }
.n { font: 12px var(--mono); color: var(--muted); }
.cap p { margin: 0; color: var(--muted); }
dialog { border: 0; padding: 0; max-width: min(1400px, 96vw); max-height: 94vh; background: var(--paper); }
dialog::backdrop { background: rgb(0 0 0 / .7); }
dialog img { display: block; max-width: 100%; max-height: 94vh; width: auto; }
footer { color: var(--muted); font-size: 13px; border-top: 1px solid var(--line); padding-top: 12px; }
@media (prefers-reduced-motion: no-preference) { .strip { scroll-behavior: smooth; } }
</style>
<div class="wrap">
  <header class="intro">
    <span class="eyebrow">Körning ${esc(a.date)} · ${esc(a.site)} · version ${esc(a.commit)}</span>
    <h1>Vägarna in i Renofine</h1>
    <p>Varje rad är en ny användare som börjar på startsidan och tar den knapp som syns mest. Bilderna är tagna i en riktig webbläsare. Skriptet ritar om sidan vid nästa körning; fynd blir kort i backloggen, inte anteckningar här.</p>
  </header>
  <section>
    <h2 class="legend">Hur långt det är</h2>
    <div class="tablewrap"><table>
      <thead><tr><th>Väg</th><th>Börjar med</th><th>Rollfråga</th><th>Handlingar</th><th>Frågor · fält</th><th>Till konto</th><th>Det man har efteråt</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
  </section>
  <section class="findings">
    <h2>Fynd</h2>
    <ul>${findings}</ul>
  </section>
  ${strips}
  <footer>Handlingar = klick, dragningar och inskrivningar från startsidan till resultatet. Frågor = val eller fritext som appen ber om; fält = inmatningar man faktiskt fyllde. Klicka på en bild för att se den större.</footer>
</div>
<dialog id="big"><img alt=""></dialog>
<script>
const dlg = document.getElementById('big');
const big = dlg.querySelector('img');
document.querySelectorAll('.shot').forEach((b) => b.addEventListener('click', () => {
  big.src = b.dataset.full; big.alt = b.querySelector('img').alt; dlg.showModal();
}));
dlg.addEventListener('click', () => dlg.close());
</script>
`;
fs.writeFileSync(path.join(dir, 'web', 'index.html'), html);
console.log('wrote', path.join(dir, 'web', 'index.html'));
