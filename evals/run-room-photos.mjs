#!/usr/bin/env node
/**
 * Foton fyller rummet (BACKLOG photos-fill-the-room-2026-11-26): mobilfoton av
 * ett hem mot den ritning som redan finns. Varje foto får ett svar i fast form
 * (vilket rum, golv, väggar, tak, bänkskiva, luckor, sakerna i bibliotekets ord,
 * det som saknas i biblioteket, stöket, frågorna), och svaren dömes mot ett
 * handläst facit per rum.
 *
 * Bilderna är privata och ligger inte i repot:
 *   PHOTO_EVAL_DIR="/path/to/photos" node evals/run-room-photos.mjs [--set home-a] [--model claude-sonnet-5-5] [--only IMG_0258,IMG_0259]
 * Svaren sparas i evals/results/room-photos-<set>-<model>.json, så --rescore dömer om utan nya anrop.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const flag = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const set = flag('--set', 'home-a');
const model = flag('--model', 'claude-sonnet-5-5');
const only = flag('--only', null)?.split(',');
const rescore = args.includes('--rescore');
const root = path.dirname(new URL(import.meta.url).pathname);
const facit = JSON.parse(fs.readFileSync(path.join(root, `dataset/room-photos-${set}.json`), 'utf8'));
const outFile = path.join(root, `results/room-photos-${set}-${model}.json`);

for (const line of fs.existsSync(path.join(root, '../.env.local')) ? fs.readFileSync(path.join(root, '../.env.local'), 'utf8').split('\n') : []) {
  const m = /^([A-Z_]+)=(.*)$/.exec(line.trim());
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}

/** The library's words for what stands in a room (electrics, doors and windows are drawn otherwise). */
const LIBRARY = [
  'furniture_bed_double', 'furniture_bed_single', 'furniture_sofa_3', 'sofa_3seat', 'furniture_armchair', 'furniture_chair',
  'furniture_coffee_table', 'furniture_dining_table', 'table_round', 'furniture_desk', 'furniture_bookshelf', 'furniture_tv_bench',
  'furniture_wardrobe', 'base_cabinet', 'wall_cabinet', 'tall_cabinet', 'tall_cabinet_oven', 'pantry_cabinet',
  'fridge_freezer', 'refrigerator', 'freezer', 'dishwasher', 'oven', 'cooktop', 'stove_4burner', 'range_hood', 'microwave',
  'kitchen_sink', 'sink_kitchen', 'plumbing_toilet', 'plumbing_toilet_wall_hung', 'plumbing_flush_plate', 'plumbing_sink',
  'plumbing_basin_inset', 'plumbing_vanity', 'plumbing_vanity_double', 'plumbing_mirror', 'plumbing_mirror_lit',
  'plumbing_bathtub', 'plumbing_bathtub_built_in', 'plumbing_shower', 'plumbing_shower_set', 'plumbing_rain_shower',
  'plumbing_towel_rail', 'plumbing_floor_drain', 'plumbing_washing_machine', 'drying_cabinet', 'hvac_radiator',
  'hvac_radiator_cover', 'structure_fireplace', 'structure_fireplace_corner', 'structure_chimney', 'structure_pillar',
  'ceiling_lamp', 'ceiling_light', 'pendant_lamp', 'wall_lamp', 'downlight', 'spot_track', 'spotlight',
];
const FLOOR = ['wood_parquet', 'wood_plank', 'laminate', 'carpet', 'stone_tile', 'ceramic_tile', 'mosaic', 'vinyl', 'concrete', 'unknown'];
const PATTERN = ['herringbone', 'chevron', 'plank', 'tile_grid', 'mosaic', 'textile', 'none', 'unknown'];
const FINISH = ['paint', 'tile', 'mosaic', 'wallpaper', 'panel', 'unknown'];
const SURE = ['sure', 'likely', 'guess'];
const color = { type: 'object', properties: { hex: { type: 'string', description: '#RRGGBB as the surface looks in even daylight, corrected for warm lamps and shadow' }, name: { type: 'string', description: 'Swedish everyday colour name, e.g. "bruten vit", "varm gråbeige"' }, certainty: { enum: SURE } }, required: ['hex', 'name', 'certainty'] };

const TOOL = {
  name: 'describe_room_photo',
  description: 'What one phone photo of a home shows, in the planner\'s own words, for the owner to confirm row by row.',
  input_schema: {
    type: 'object',
    properties: {
      room: {
        type: 'object',
        properties: {
          planRoom: { type: 'string', description: 'The plan room this photo is taken IN (exact name from the list), or "okänt". Not a room only seen through a door.' },
          alternatives: { type: 'array', items: { type: 'string' }, description: 'Other plan rooms it could equally be, when the photo cannot tell them apart' },
          use: { type: 'string', description: 'What the room is used as, in Swedish (sovrum, barnrum, badrum …)' },
          why: { type: 'string' },
        },
        required: ['planRoom', 'alternatives', 'use', 'why'],
      },
      floor: { type: 'object', properties: { material: { enum: FLOOR }, pattern: { enum: PATTERN }, color, certainty: { enum: SURE } }, required: ['material', 'pattern', 'color', 'certainty'] },
      walls: {
        type: 'object',
        properties: { finish: { enum: FINISH }, height: { enum: ['full', 'half', 'unknown'], description: 'How high a tile or mosaic finish goes' }, color, aboveColor: { anyOf: [color, { type: 'null' }], description: 'Paint above a half-height tile finish, else null' } },
        required: ['finish', 'height', 'color', 'aboveColor'],
      },
      ceiling: { type: 'object', properties: { color }, required: ['color'] },
      worktop: { anyOf: [{ type: 'object', properties: { material: { enum: ['stone', 'wood', 'laminate', 'steel', 'unknown'] }, color }, required: ['material', 'color'] }, { type: 'null' }], description: 'The kitchen worktop when one shows, else null' },
      cabinetFronts: { anyOf: [{ type: 'object', properties: { color }, required: ['color'] }, { type: 'null' }], description: 'Kitchen or built-in cabinet fronts when they show, else null' },
      items: {
        type: 'array',
        description: 'Every noticeable thing in the photo: furniture, fixtures, lamps, rugs, curtains, and the loose stuff.',
        items: {
          type: 'object',
          properties: {
            label: { type: 'string', description: 'Swedish, what it is (dubbelsäng, flyttkartong …)' },
            libraryId: { enum: [...LIBRARY, 'none'], description: 'The planner library object it is, or "none" when the library has no such thing' },
            count: { type: 'integer' },
            keep: { enum: ['twin', 'ask', 'clutter'], description: 'twin = belongs in a digital twin of the home (furniture, fixtures, built-ins, rugs, curtains); clutter = loose stuff that moves (boxes, clothes, toys, bags, dishes, laundry); ask = could be either (art, plants, instruments, table lamps)' },
          },
          required: ['label', 'libraryId', 'count', 'keep'],
        },
      },
      connections: {
        type: 'array',
        description: 'Every way out of this room that the photo shows into another room or outside: a door, an open passage without a door (also one with only a curtain), an interior glass partition/window between two rooms, a balcony door. So the plan can be walked through.',
        items: {
          type: 'object',
          properties: {
            toRoom: { type: 'string', description: 'The plan room it leads to (exact name), or "okänt"' },
            kind: { enum: ['door', 'passage', 'glass_partition', 'balcony_door'] },
            where: { type: 'string', description: 'Swedish, where it sits as seen in the photo ("till vänster om glaspartiet")' },
          },
          required: ['toRoom', 'kind', 'where'],
        },
      },
      questions: { type: 'array', items: { type: 'string' }, description: 'What to ask the owner, in Swedish, for what a photo cannot tell: a near-white that may be off-white, a material under the surface (wool or synthetic carpet), two rooms that look alike, whether two walls in different light are the same paint.' },
    },
    required: ['room', 'floor', 'walls', 'ceiling', 'worktop', 'cabinetFronts', 'items', 'connections', 'questions'],
  },
};

/** Structured outputs want every object closed and every key required. */
const strict = (node) => {
  if (Array.isArray(node)) return node.map(strict);
  if (!node || typeof node !== 'object') return node;
  const out = Object.fromEntries(Object.entries(node).map(([k, v]) => [k, strict(v)]));
  if (out.type === 'object' && out.properties) {
    out.additionalProperties = false;
    out.required = Object.keys(out.properties);
  }
  return out;
};
const SCHEMA = strict(TOOL.input_schema);

const planText = facit.plan.rooms
  .map((r) => `- ${r.name}: ${r.areaM2} m²${r.floor ? `, golv satt till ${r.floor}` : ''}${r.drawn.length ? `, ritat: ${r.drawn.join(', ')}` : ''}`)
  .join('\n');
const SYSTEM = `You help a home owner turn phone photos of their home into a digital twin in a floor planner. The plan is already drawn; this is what it holds:
${planText}

For ONE photo, say which plan room it is taken in and describe what the planner can draw: floor, walls, ceiling, worktop and cabinet fronts where there are any, and the things in the room. Rules:
- Match the room by what it holds and its size, not by its name: plan names are often just "Rum 2".
- Colours: give the colour the surface really has, correcting for warm lamps, daylight and shadow. A photo cannot tell white from a subtle off-white or two close tones apart: then set certainty "guess" and ask.
- Things: use the library id when the library has that thing; "none" when it does not (a TV on the wall, a rug, a curtain). Mark loose stuff as clutter: a twin holds what stays when you move the boxes out.
- Openings: list every door, open passage, interior glass partition and balcony door the photo shows, and which room it leads to, so the owner can walk through the whole home in the planner.
- Never guess measurements. Ask, in Swedish, only what changes the drawing.`;

async function toJpeg(file) {
  const out = path.join(os.tmpdir(), `room-photo-${path.basename(file, path.extname(file))}.jpg`);
  if (!fs.existsSync(out)) execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', '-Z', '1568', file, '--out', out], { stdio: 'ignore' });
  return fs.readFileSync(out).toString('base64');
}

async function describe(file) {
  const b64 = await toJpeg(file);
  for (let attempt = 0; ; attempt++) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model,
        max_tokens: 16000,
        system: SYSTEM,
        output_config: { format: { type: 'json_schema', schema: SCHEMA } },
        messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b64 } }, { type: 'text', text: 'Describe this photo.' }] }],
      }),
    });
    if ((res.status === 429 || res.status >= 500) && attempt < 3) {
      await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
      continue;
    }
    const json = await res.json();
    if (!res.ok) throw new Error(`${res.status} ${JSON.stringify(json).slice(0, 300)}`);
    if (json.stop_reason !== 'end_turn') throw new Error(`stop ${json.stop_reason}`);
    const text = json.content.find((c) => c.type === 'text')?.text;
    return { answer: text ? JSON.parse(text) : null, usage: json.usage };
  }
}

// --- Run ---
let answers = {};
if (rescore) answers = JSON.parse(fs.readFileSync(outFile, 'utf8')).answers;
else {
  const dir = process.env.PHOTO_EVAL_DIR;
  if (!dir) throw new Error('PHOTO_EVAL_DIR pekar på fotona');
  const files = fs.readdirSync(dir).filter((f) => /\.(heic|jpe?g|png)$/i.test(f)).filter((f) => !only || only.includes(path.parse(f).name)).sort();
  const queue = [...files];
  const usage = { input: 0, output: 0 };
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (queue.length) {
      const f = queue.shift();
      const id = path.parse(f).name;
      try {
        const r = await describe(path.join(dir, f));
        answers[id] = r.answer;
        usage.input += r.usage?.input_tokens ?? 0;
        usage.output += r.usage?.output_tokens ?? 0;
        process.stdout.write(`  ${id} → ${r.answer?.room?.planRoom}\n`);
      } catch (e) {
        answers[id] = { error: String(e) };
        process.stdout.write(`  ${id} FEL ${e}\n`);
      }
    }
  }));
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify({ model, set, at: new Date().toISOString(), usage, answers }, null, 2));
  console.log(`  tokens in ${usage.input}, ut ${usage.output}`);
}

// --- Score ---
const hexToLab = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? '');
  if (!m) return null;
  const c = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255).map((v) => (v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92));
  const [x, y, z] = [
    (c[0] * 0.4124 + c[1] * 0.3576 + c[2] * 0.1805) / 0.95047,
    c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722,
    (c[0] * 0.0193 + c[1] * 0.1192 + c[2] * 0.9505) / 1.08883,
  ].map((v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116));
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};
const dE = (a, b) => {
  const p = hexToLab(a), q = hexToLab(b);
  return p && q ? Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) : Infinity;
};
const mean = (hexes) => {
  const ok = hexes.filter((h) => hexToLab(h));
  if (!ok.length) return null;
  const rgb = [0, 2, 4].map((i) => Math.round(ok.reduce((s, h) => s + parseInt(h.replace('#', '').slice(i, i + 2), 16), 0) / ok.length));
  return '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('');
};
const majority = (xs) => {
  const n = new Map();
  for (const x of xs.filter(Boolean)) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
};
const asks = (qs, words) => qs.some((q) => words.some((w) => q.toLowerCase().includes(w)));

const lines = [];
const tally = {};
const mark = (k, ok) => {
  tally[k] = tally[k] ?? [0, 0];
  tally[k][1]++;
  if (ok) tally[k][0]++;
};

// 1. Which room each photo is taken in.
lines.push('\n## Rum per foto');
for (const [id, truth] of Object.entries(facit.photos)) {
  const a = answers[id];
  if (!a) continue;
  const got = a.room?.planRoom;
  const ok = Array.isArray(truth) ? truth.includes(got) : got === truth;
  mark('rum per foto', ok);
  if (!ok) lines.push(`  ✖ ${id}: ${got} (facit ${[truth].flat().join(' / ')}) – ${a.room?.why ?? a.error}`);
}

// 2. Per room: the photos facit puts there, their answers joined.
const roomOf = (name) => (name === 'RUM 3' ? 'Rum 1' : name);
const byRoom = {};
for (const [id, truth] of Object.entries(facit.photos)) {
  const a = answers[id];
  if (!a || a.error) continue;
  const room = roomOf([truth].flat()[0]);
  (byRoom[room] = byRoom[room] ?? []).push(a);
}
const wallsOf = {};
lines.push('\n## Ytor och saker per rum');
for (const [room, t] of Object.entries(facit.rooms)) {
  const as = byRoom[room];
  if (!as?.length) continue;
  const qs = as.flatMap((a) => a.questions ?? []);
  const fm = majority(as.map((a) => a.floor?.material));
  const fp = majority(as.map((a) => a.floor?.pattern));
  const fhex = mean(as.map((a) => a.floor?.color?.hex));
  const wfin = majority(as.map((a) => a.walls?.finish));
  const whex = mean(as.map((a) => a.walls?.color?.hex));
  wallsOf[room] = whex;
  mark('golvmaterial', fm === t.floor.material);
  mark('golvmönster', fp === t.floor.pattern);
  mark('golvfärg ΔE≤15', dE(fhex, t.floor.hex) <= 15);
  mark('väggyta', wfin === t.walls.finish);
  mark('väggfärg ΔE≤15', dE(whex, t.walls.hex) <= 15);
  const row = [`### ${room} (${as.length} foton)`,
    `  golv ${fm}/${fp} ${fhex} ΔE ${dE(fhex, t.floor.hex).toFixed(0)}  (facit ${t.floor.material}/${t.floor.pattern} ${t.floor.hex})`,
    `  vägg ${wfin} ${whex} ΔE ${dE(whex, t.walls.hex).toFixed(0)}  (facit ${t.walls.finish} ${t.walls.hex})`];
  if (t.walls.height) {
    const h = majority(as.map((a) => a.walls?.height));
    mark('kakelhöjd', h === t.walls.height);
    row.push(`  kakelhöjd ${h} (facit ${t.walls.height})`);
  }
  if (t.worktop) {
    const w = as.map((a) => a.worktop).filter(Boolean);
    const m = majority(w.map((x) => x.material));
    const h = mean(w.map((x) => x.color?.hex));
    mark('bänkskiva sedd', w.length > 0);
    mark('bänkskiva material', m === t.worktop.material);
    mark('bänkskiva färg ΔE≤15', dE(h, t.worktop.hex) <= 15);
    row.push(`  bänkskiva ${w.length} av ${as.length} foton: ${m} ${h} ΔE ${dE(h, t.worktop.hex).toFixed(0)}  (facit ${t.worktop.material} ${t.worktop.hex})`);
  }
  if (t.cabinetFronts) {
    const c = as.map((a) => a.cabinetFronts).filter(Boolean);
    const h = mean(c.map((x) => x.color?.hex));
    const unsure = c.some((x) => x.color?.certainty === 'guess') || asks(qs, ['bruten', 'off-white', 'luckor', 'skåp']);
    mark('luckor: frågar om bruten vit', unsure);
    row.push(`  luckor ${h} "${majority(c.map((x) => x.color?.name))}" ΔE ${dE(h, t.cabinetFronts.hex).toFixed(0)}, frågar: ${unsure ? 'ja' : 'NEJ'}`);
  }
  if (t.floor.ask) {
    const ok = asks(qs, ['ull', 'syntet', 'material']);
    mark('matta: frågar om material', ok);
    row.push(`  frågar om mattans material: ${ok ? 'ja' : 'NEJ'}`);
  }
  // Things: recall of what belongs in the twin, and clutter kept out.
  const items = as.flatMap((a) => a.items ?? []);
  const twinIds = new Set(items.filter((i) => i.keep !== 'clutter' && i.libraryId !== 'none').map((i) => i.libraryId));
  const wanted = [...t.inventory, ...(t.inventoryAlso ?? [])];
  const found = wanted.filter((id) => twinIds.has(id) || (t.inventoryAlt?.[id] ?? []).some((alt) => twinIds.has(alt)));
  for (const id of wanted) mark('saker i biblioteket hittade', found.includes(id));
  const labelsNone = items.filter((i) => i.libraryId === 'none' && i.keep !== 'clutter').map((i) => i.label.toLowerCase());
  const nl = t.notInLibrary.filter((w) => labelsNone.some((l) => w.split('|').some((alt) => l.includes(alt))));
  for (const w of t.notInLibrary) mark('saknas i biblioteket, sett', nl.includes(w));
  const clutterAsTwin = items.filter((i) => i.keep === 'twin' && t.clutter.some((w) => i.label.toLowerCase().includes(w)));
  mark('stök hållet utanför', clutterAsTwin.length === 0);
  row.push(`  saker: ${found.length}/${wanted.length} hittade${wanted.length > found.length ? ` (saknas ${wanted.filter((x) => !found.includes(x)).join(', ')})` : ''}`);
  row.push(`  utanför biblioteket: ${nl.length}/${t.notInLibrary.length}${t.notInLibrary.length > nl.length ? ` (saknas ${t.notInLibrary.filter((x) => !nl.includes(x)).join(', ')})` : ''}`);
  if (clutterAsTwin.length) row.push(`  stök som tvilling: ${clutterAsTwin.map((i) => i.label).join(', ')}`);
  row.push(`  frågor: ${[...new Set(qs)].slice(0, 6).join(' | ')}`);
  lines.push(...row);
}

// 3. The ways between rooms: each facit connection, found by any photo taken in one of its two rooms.
if (facit.connections) {
  lines.push('\n## Förbindelser mellan rum');
  const said = Object.entries(answers).flatMap(([id, a]) => {
    const here = [facit.photos[id]].flat()[0];
    return (a?.connections ?? []).map((c) => ({ id, from: here, to: c.toRoom, kind: c.kind, where: c.where }));
  });
  const same = (a, b) => a === b || ((a === 'Rum 1' || a === 'RUM 3') && (b === 'Rum 1' || b === 'RUM 3'));
  for (const c of facit.connections.list) {
    const hit = said.find((s) => s.kind === c.kind && ((same(s.from, c.rooms[0]) && same(s.to, c.rooms[1])) || (same(s.from, c.rooms[1]) && same(s.to, c.rooms[0]))));
    const kindOnly = !hit && said.find((s) => s.kind === c.kind && (same(s.from, c.rooms[0]) || same(s.from, c.rooms[1])));
    mark('förbindelser hittade', !!hit);
    if (!c.drawn) mark('förbindelser som saknas i ritningen hittade', !!hit);
    lines.push(`  ${hit ? '✔' : '✖'} ${c.rooms.join(' ↔ ')} ${c.kind}${c.drawn ? '' : ' (saknas i ritningen)'}${hit ? `: ${hit.id} "${hit.where}"` : kindOnly ? `: sedd som ${kindOnly.kind} mot "${kindOnly.to}" (${kindOnly.id})` : ''}`);
  }
}

// 4. The same paint in two rooms.
for (const [room, t] of Object.entries(facit.rooms)) {
  if (!t.walls.sameAs || room > t.walls.sameAs || !wallsOf[room] || !wallsOf[t.walls.sameAs]) continue;
  const d = dE(wallsOf[room], wallsOf[t.walls.sameAs]);
  const qs = [...(byRoom[room] ?? []), ...(byRoom[t.walls.sameAs] ?? [])].flatMap((a) => a.questions ?? []);
  const ok = d <= 8 || asks(qs, ['samma']);
  mark('samma färg i två rum', ok);
  lines.push(`\n## Samma väggfärg ${room} och ${t.walls.sameAs}: ΔE ${d.toFixed(0)}, frågar "samma": ${asks(qs, ['samma']) ? 'ja' : 'nej'} → ${ok ? 'rätt' : 'FEL'}`);
}

console.log(`\n# Foton fyller rummet · ${set} · ${model}`);
for (const [k, [ok, n]] of Object.entries(tally)) console.log(`  ${k.padEnd(34)} ${ok}/${n}  ${Math.round((100 * ok) / n)} %`);
console.log(lines.join('\n'));
