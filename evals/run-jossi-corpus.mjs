#!/usr/bin/env node
/**
 * Jossis ritningsset som en korpus: kör varje blad genom appens egen kod och
 * skriver en poängtavla. Det är träningsloopen för importen — ändra en regel,
 * kör om, se vad som blev bättre och vad som gick sönder på ett annat blad.
 *
 *   node evals/run-jossi-corpus.mjs            (alla blad)
 *   JOSSI_DIR=/annan/mapp node evals/run-jossi-corpus.mjs
 *
 * Bladen ligger i Carls mapp, inte i repot (arkitektens ritningar). Facit i
 * evals/corpus/ är handavläst ur bladen; en regel får aldrig skriva facit.
 * Exit 0 = alla grindar gröna.
 */
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';

const DIR = process.env.JOSSI_DIR ?? path.join(os.homedir(), 'PA/Documents/Boende/Furusundsgatan 14/Renovering/Ritningar');
const sheet = (name) => path.join(DIR, `Furusundsgatan 14-${name}.pdf`);
const FALL_A = path.join(os.homedir(), 'PA/Documents/Projekt/Renofine/Floorplan-vektor-2026-10-08');

const RUNS = [
  { name: 'Layout rev A — rummens nivå 1-grind', cmd: ['evals/run-floorplan-vector.mjs', path.join(FALL_A, 'testfall/A-layout-revA.pdf')], section: ['Nivå 1', 'GRIND'] },
  { name: 'Layout rev A — inredning', cmd: ['evals/run-floorplan-vector.mjs', path.join(FALL_A, 'testfall/A-layout-revA.pdf')], score: /(\d+) av (\d+) träffar/ },
  // Rev E is a later design than rev A: rev A's facit is a yardstick here, not the truth (balcony, bathroom, WC moved).
  { name: 'Layout rev E — rum ±10 % mot rev A', cmd: ['evals/run-floorplan-vector.mjs', sheet('Layout')], score: /varje rum ±10 %\s+(\d+) av (\d+)/ },
  { name: 'Golv — golvfakta per rum/zon', cmd: ['evals/run-floor-layer.mjs', sheet('Flooring'), '--facit', 'evals/corpus/jossi-flooring.floor.json'], score: /(\d+) av (\d+)$/m },
  { name: 'El — antal per sort', cmd: ['evals/run-electrical.mjs', sheet('Ceiling'), '--facit', 'evals/corpus/jossi-ceiling.el.json'], count: /✅ (?!koppling)/g, total: /[✅❌] (?!koppling)/g },
  { name: 'El — kopplingar brytare→lampa', cmd: ['evals/run-electrical.mjs', sheet('Ceiling'), '--facit', 'evals/corpus/jossi-ceiling.el.json'], score: /kopplingar (\d+) av (\d+)/ },
  { name: 'Väggvy kök — vyer, skåp', cmd: ['evals/run-elevations.mjs', sheet('Kitchen'), '--facit', 'evals/corpus/jossi-kitchen.elev.json'], score: /(\d+) av (\d+) vyer/ },
  { name: 'Väggvy badrum — vyer, kakelhöjd', cmd: ['evals/run-elevations.mjs', sheet('Bathroom'), '--facit', 'evals/corpus/jossi-bathroom.elev.json'], score: /(\d+) av (\d+) vyer/ },
  { name: 'Väggvy WC — vyer, kakelhöjd', cmd: ['evals/run-elevations.mjs', sheet('WC'), '--facit', 'evals/corpus/jossi-wc.elev.json'], score: /(\d+) av (\d+) vyer/ },
  {
    name: 'Lager — bladen passar på Layout',
    cmd: ['evals/run-sheet-register.mjs', sheet('Layout (2)'), `${sheet('Flooring')}=ja`, `${sheet('Ceiling')}=ja`, `${sheet('Kitchen')}=nej`, `${sheet('Bathroom')}=nej`],
    score: /(\d+) av (\d+) lager/,
  },
  // The twin: the sheets laid on the layout's OWN rooms and walls, the way the app lays them.
  { name: 'Tvilling — bladen på planens rum', cmd: ['evals/run-twin.mjs'], score: /totalt\s+(\d+) av (\d+)/ },
];

let allGreen = true;
const rows = [];
for (const r of RUNS) {
  const t0 = Date.now();
  const out = spawnSync('node', r.cmd, { encoding: 'utf8' });
  const text = (out.stdout ?? '') + (out.stderr ?? '');
  let got = '?', of = '?';
  if (r.section) {
    const part = text.slice(text.indexOf(r.section[0]), text.indexOf(r.section[1]));
    got = String((part.match(/^ {2}✅/gm) ?? []).length);
    of = String((part.match(/^ {2}[✅❌]/gm) ?? []).length);
  } else if (r.score) {
    const m = text.match(r.score);
    if (m) [got, of] = [m[1], m[2]];
  } else {
    got = String((text.match(r.count) ?? []).length);
    of = String((text.match(r.total) ?? []).length);
  }
  const green = got !== '?' && got === of;
  allGreen &&= green;
  rows.push({ name: r.name, got, of, ms: Date.now() - t0, green, text });
}
console.log('\nJossi-korpusen');
for (const r of rows) console.log(`  ${r.green ? '✅' : '❌'} ${r.name.padEnd(38)} ${String(r.got).padStart(3)} av ${String(r.of).padEnd(3)} (${(r.ms / 1000).toFixed(1)} s)`);
if (process.argv.includes('--verbose')) for (const r of rows) console.log(`\n── ${r.name}\n${r.text.split('\n').filter((l) => !/warn/i.test(l)).join('\n')}`);
process.exit(allGreen ? 0 : 1);
