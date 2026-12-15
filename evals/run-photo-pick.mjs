#!/usr/bin/env node
/**
 * Sållningen av en mapp med foton (BACKLOG folder-picks-the-best-photos-2026-12-16): Gotlandsgatans 34 foton mot
 * svaren när varje foto lästes för sig (photo-answers-…-standsin.json). Två frågor:
 *   1. Hamnar fotot i samma rum som när det lästes ordentligt? (fotona där den läsningen själv tvekade räknas för sig)
 *   2. Vad går förlorat: hur många av rummens saker syns på de valda fotona, av dem som syns på alla?
 *
 *   PICK_EVAL_DIR="<mapp med img/ och photo-answers-…json>" node evals/run-photo-pick.mjs [--model …] [--rescore]
 * Hem A (28 mobilfoton, handläst facit, bara fråga 1): lägg till --home-a och låt PICK_EVAL_DIR peka på fotona.
 * Fotona är privata och ligger inte i repot. Svaret sparas i evals/results/.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ANTHROPIC_VERSION } from '../supabase/functions/_shared/roomPhotos.ts';
import { PHOTO_PICK_MODEL, PICK_BATCH, PICK_SIDE, photoPickRequest, picksInOrder } from '../supabase/functions/_shared/photoPick.ts';
import { choosePhotos } from '../src/components/floormap/photos/pick/choosePhotos.ts';

const args = process.argv.slice(2);
const flag = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const model = flag('--model', PHOTO_PICK_MODEL);
const root = path.dirname(new URL(import.meta.url).pathname);
const dir = process.env.PICK_EVAL_DIR;
if (!dir) throw new Error('PICK_EVAL_DIR pekar på annonsmappen');
const key = /^ANTHROPIC_API_KEY=["']?([^"'\n]+)/m.exec(fs.readFileSync(path.join(root, '../.env.local'), 'utf8'))?.[1];
const homeA = args.includes('--home-a');
const out = path.join(root, `results/photo-pick-${homeA ? 'home-a-' : ''}${model}.json`);
const truth = JSON.parse(fs.readFileSync(homeA ? path.join(root, 'dataset/room-photos-home-a.json') : path.join(dir, 'photo-answers-2026-12-12-standsin.json'), 'utf8'));
const answers = homeA
  ? Object.fromEntries(Object.entries(truth.photos).map(([id, r]) => [id, { room: { planRoom: [r].flat()[0], alternatives: [r].flat().slice(1) }, items: [] }]))
  : truth.answers;
const rooms = homeA ? truth.plan.rooms : truth.rooms;
const inDir = homeA ? fs.readdirSync(dir) : [];
const fileOf = (id) => (homeA ? path.join(dir, inDir.find((f) => path.parse(f).name === id) ?? `${id} saknas`) : path.join(dir, 'img', id));
const files = Object.keys(answers).sort();

let picks;
if (args.includes('--rescore')) picks = JSON.parse(fs.readFileSync(out, 'utf8')).picks;
else {
  const photos = files.map((f) => {
    const small = path.join(os.tmpdir(), `pick-${path.parse(f).name}.jpg`);
    execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '70', '-Z', String(PICK_SIDE), fileOf(f), '--out', small], { stdio: 'ignore' });
    return { image: fs.readFileSync(small).toString('base64') };
  });
  picks = [];
  const usage = { input: 0, output: 0 };
  const t0 = Date.now();
  for (let i = 0; i < photos.length; i += PICK_BATCH) {
    const batch = photos.slice(i, i + PICK_BATCH);
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': ANTHROPIC_VERSION, 'content-type': 'application/json' },
      body: JSON.stringify(photoPickRequest(model, rooms, batch)),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(`${res.status} ${JSON.stringify(json).slice(0, 300)}`);
    usage.input += json.usage.input_tokens;
    usage.output += json.usage.output_tokens;
    picks.push(...picksInOrder(JSON.parse(json.content.find((c) => c.type === 'text').text), batch.length, rooms.map((r) => r.name)));
  }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ model, usage, seconds: Math.round((Date.now() - t0) / 1000), picks }, null, 1));
  console.log(`${model}: ${usage.input} in + ${usage.output} ut, ${Math.round((Date.now() - t0) / 1000)} s`);
}

let sure = 0, sureRight = 0, unsure = 0, unsureRight = 0;
files.forEach((f, i) => {
  const r = answers[f].room;
  const clear = r.alternatives.length === 0;
  const ok = picks[i].room === r.planRoom || (!clear && r.alternatives.includes(picks[i].room));
  if (clear) (sure++, (sureRight += ok ? 1 : 0));
  else (unsure++, (unsureRight += ok ? 1 : 0));
  if (!ok) console.log(`  ${f}: sållningen ${picks[i].room} (${picks[i].shows}), läsningen ${r.planRoom}`);
});
console.log(`rätt rum: ${sureRight}/${sure} säkra, ${unsureRight}/${unsure} där läsningen tvekade`);

const { chosen } = choosePhotos(picks.map((p) => ({ room: p.room === 'okänt' ? null : p.room, shows: p.shows, sharp: 1, look: null })), rooms.map((r) => r.name));
console.log(`valda: ${chosen.length} av ${files.length}: ${chosen.map((i) => `${path.parse(files[i]).name.replace('IMG_', '')} ${picks[i].room}/${picks[i].shows}`).join(', ')}`);
if (homeA) process.exit(0);
// The library things that belong in the twin, per room as each photo was read in full.
const seen = (idx) => {
  const s = new Set();
  for (const i of idx) for (const it of answers[files[i]].items)
    if (it.keep === 'twin' && it.libraryId !== 'none' && (it.standsIn ?? 'here') === 'here' && answers[files[i]].room.planRoom !== 'okänt') s.add(`${answers[files[i]].room.planRoom}: ${it.libraryId}`);
  return s;
};
const all = seen(files.map((_, i) => i));
const got = seen(chosen);
console.log(`saker kvar: ${got.size}/${all.size}. Förlorade: ${[...all].filter((x) => !got.has(x)).join(', ') || 'inga'}`);
