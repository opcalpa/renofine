#!/usr/bin/env node
/**
 * The picture rung of the import ladder over a corpus (BACKLOG
 * import-doorless-thin-wall-plans): every sheet read as a PICTURE, the way the
 * app reads it when the line reader finds no rooms.
 *
 * PDF: the page is rendered (pdftoppm), the room names come from its text
 * layer (no model), the scale from "1:100" on the page, else the m² written
 * per room, else the flat's total. PNG/JPG: the names come from the vision
 * model (--ask, ~2 öre per picture), the scale from the m² it reads.
 *
 *   node evals/run-picture-import.mjs <pdf|png …> [--dpi 100] [--out dir]
 *   node --env-file=.env.local evals/run-picture-import.mjs shot.png --ask
 *
 * SHOW_OPENINGS=1 prints each opening, the geometry's doorways and the doors chosen (where a door came from).
 *
 * Facit (optional): evals/corpus/picture-facit.json, keyed by file name:
 *   { "rooms": ["Kök", …], "totalM2": 89 }  → names found, junk rooms, total ±25 %.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { decode, encode } from 'fast-png';
import { thingCrop } from '../src/lib/rasterPlan/thingCrops.ts';
import { parseThings, thingsRequest, MAX_THINGS } from '../supabase/functions/_shared/planThings.ts';
import { joinRuns } from '../src/lib/vectorPlan/labels.ts';
import { scalesFromText } from '../src/lib/vectorPlan/scaleText.ts';
import { toPlanWalls } from '../src/lib/vectorPlan/planWalls.ts';
import { readPicturePlan, seedsFromTexts, splitLabel, totalM2FromTexts } from '../src/lib/rasterPlan/picturePlan.ts';
import { drawnAt, drawnOrGlass } from '../src/lib/rasterPlan/drawn.ts';
import { otsu, toGray } from '../src/lib/rasterPlan/lines.ts';
import { extractPageLines } from '../src/lib/vectorPlan/segments.ts';
import { removeHatching } from '../src/lib/vectorPlan/hatch.ts';
import { fixturesInRooms } from '../src/lib/vectorPlan/rooms.ts';
import { hostWall } from '../src/lib/vectorPlan/fixtureWall.ts';
import { hostFixtures } from '../src/lib/vectorPlan/fixtureRules.ts';
import { classifyFixtures, isFixtureCode, looseCodeFixtures, readTwice } from '../src/lib/vectorPlan/fixtures.ts';
import { sinksInCounters } from '../src/lib/vectorPlan/sinkInCounter.ts';
import { solidFixtures } from '../src/lib/vectorPlan/fixtureShapes.ts';
import { HOB_BLACK, solidBlocks } from '../src/lib/rasterPlan/solidBlocks.ts';
import { chooseDoors, reachedRooms, snapOpenings, splitDoorways } from '../src/lib/rasterPlan/snapOpenings.ts';
import { drawnLines, pictureFixtures, roomSizes } from '../src/lib/rasterPlan/pictureFixtures.ts';
import { entranceAmongWindows } from '../src/lib/rasterPlan/entrance.ts';
import { inkBand, inkBandProbe, inkOffset } from '../src/lib/rasterPlan/snapToInk.ts';

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const files = args.filter((a, i) => !a.startsWith('--') && !['--dpi', '--out', '--model', '--rules', '--seeds', '--union', '--area-factor', '--band-png'].includes(args[i - 1]));
// --no-windows: leave window gaps open (windowGaps.ts is on by default).
// --seeds file.json: { "<file name>": [["Kök", x, y], …] } in pixels, the free stand-in for --ask.
// With --ask, the model's answers are written back into the same file (so a picture is paid for once).
const seedsPath = flag('--seeds', null);
const seedBook = seedsPath && fs.existsSync(seedsPath) ? JSON.parse(fs.readFileSync(seedsPath, 'utf8')) : {};
const DPI = Number(flag('--dpi', '100'));
const outDir = flag('--out', fs.mkdtempSync(path.join(os.tmpdir(), 'picture-')));
const facitPath = new URL('./corpus/picture-facit.json', import.meta.url);
const facit = fs.existsSync(facitPath) ? JSON.parse(fs.readFileSync(facitPath, 'utf8')) : {};

/** A box the model is asked about: drawn in the thin pen, not a building part or a black hob block. */
const askable = (f) => f.picture && !f.part && !f.solid;
const backs = JSON.parse(fs.readFileSync(new URL('./corpus/backs-facit.json', import.meta.url), 'utf8'));
const thingsPath = new URL('./corpus/things-asked.json', import.meta.url);
const thingsBook = fs.existsSync(thingsPath) ? JSON.parse(fs.readFileSync(thingsPath, 'utf8')) : {};
/** The model's word per box (null where not asked), from the book, asking for the boxes it lacks. */
async function thingWords(base, img, boxes) {
  const book = (thingsBook[base] ??= {});
  const keyOf = (b) => Object.keys(book).find((key) => { const [x, y] = key.split(',').map(Number); return Math.hypot(x - b.x, y - b.y) <= 3; });
  const missing = boxes.map((b, i) => (b && !keyOf(b) ? i : -1)).filter((i) => i >= 0);
  for (let at = 0; at < missing.length; at += MAX_THINGS) {
    const part = missing.slice(at, at + MAX_THINGS);
    const crops = part.map((i) => { const c = thingCrop(img, boxes[i]); return Buffer.from(encode({ width: c.width, height: c.height, data: c.data, channels: 3 })).toString('base64'); });
    const key = process.env.ANTHROPIC_API_KEY;
    if (!key) throw new Error('ANTHROPIC_API_KEY saknas (kör med --env-file=.env.local), --things behöver fråga om nya rutor');
    const res = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify(thingsRequest(flag('--model', 'claude-sonnet-5-5'), crops)) });
    if (!res.ok) throw new Error(`Anthropic ${res.status}: ${await res.text()}`);
    const data = await res.json();
    const answers = parseThings(data.content.map((c) => c.text || '').join(''), crops.length);
    console.log(`  urklipp: ${crops.length} rutor frågade, ${data.usage.input_tokens} in / ${data.usage.output_tokens} ut`);
    part.forEach((i, n) => { book[`${Math.round(boxes[i].x)},${Math.round(boxes[i].y)}`] = answers[n] ?? 'other'; });
    fs.writeFileSync(thingsPath, JSON.stringify(thingsBook, null, 1));
  }
  return boxes.map((b) => (b ? book[keyOf(b)] ?? null : null));
}

function readPng(file) {
  const png = decode(fs.readFileSync(file));
  const W = png.width, H = png.height, c = png.channels;
  if (c === 4) return { width: W, height: H, data: png.data };
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    rgba[i * 4] = png.data[i * c];
    rgba[i * 4 + 1] = png.data[i * c + (c >= 3 ? 1 : 0)];
    rgba[i * 4 + 2] = png.data[i * c + (c >= 3 ? 2 : 0)];
    rgba[i * 4 + 3] = 255;
  }
  return { width: W, height: H, data: rgba };
}

async function askModel(file, W, H) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error('ANTHROPIC_API_KEY saknas (kör med --env-file=.env.local)');
  // --pixels: the image's size is stated and the answer is in pixels, and each label's box is asked
  // for, not only its centre. Percent answers put s4's labels at 70 % of their height (19 Oct).
  if (args.includes('--pixels')) {
    const prompt = `This is a floor plan, ${W} × ${H} pixels: a sale plan, an architect's drawing, a screenshot or a photo of a hand sketch. List every ROOM or outdoor area that has a written label (bedroom, kitchen, bath, WC, hall, balcony, storage …). Skip furniture, appliance and legend labels, wardrobe and appliance codes (G, L, S, K/F, TM/TT, VVB, shelves), the title block and the company name. Keep a size written with the room ("Sovrum 1 ca 11 m²", "Bed room 10'x12'") in the label. For each, give the label text and the pixel box around the written words: left, top, right, bottom, with (0,0) the top-left corner and (${W},${H}) the bottom-right. Answer with JSON only, nothing else: {"rooms":[{"name":"…","box":[120,340,260,380]}]}`;
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: flag('--model', 'claude-sonnet-5-5'),
        max_tokens: 2000,
        messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: fs.readFileSync(file).toString('base64') } }, { type: 'text', text: prompt }] }],
      }),
    });
    if (!res.ok) throw new Error(`Anthropic ${res.status}: ${await res.text()}`);
    const data = await res.json();
    const text = data.content.map((c) => c.text || '').join('');
    const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
    return JSON.parse(json).rooms.map((r) => ({ text: r.name, x: (r.box[0] + r.box[2]) / 2, y: (r.box[1] + r.box[3]) / 2 }));
  }
  const prompt = `This is a floor plan: a sale plan, an architect's drawing, a screenshot or a photo of a hand sketch. List every ROOM or outdoor area that has a written label (bedroom, kitchen, bath, WC, hall, balcony, storage …). Skip furniture, appliance and legend labels, the title block and the company name. If an area is written with the room ("Sovrum 1 ca 11 m²"), keep it in the label. For each, give the label text and where the CENTRE of that written label sits, as percent of the image width (x) and height (y), 0–100. Answer with JSON only, nothing else: {"rooms":[{"name":"…","x":12.5,"y":40.0}]}`;
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: flag('--model', 'claude-sonnet-5-5'),
      max_tokens: 1500,
      messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: fs.readFileSync(file).toString('base64') } }, { type: 'text', text: prompt }] }],
    }),
  });
  if (!res.ok) throw new Error(`Anthropic ${res.status}: ${await res.text()}`);
  const data = await res.json();
  const text = data.content.map((c) => c.text || '').join('');
  const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
  return JSON.parse(json).rooms.map((r) => ({ text: r.name, x: (r.x / 100) * W, y: (r.y / 100) * H }));
}

/**
 * --openings: the vision model's doors and windows as pixel boxes (experiment on the held-out card,
 * 19 Oct): the model takes the drawing style, our walls take the precision. Asked once per picture,
 * the answer kept in evals/corpus/openings-asked.json.
 */
const openingsPath = new URL('./corpus/openings-asked.json', import.meta.url);
const openingsBook = fs.existsSync(openingsPath) ? JSON.parse(fs.readFileSync(openingsPath, 'utf8')) : {};
async function askOpenings(file, base, W, H) {
  if (openingsBook[base]) return openingsBook[base];
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error('ANTHROPIC_API_KEY saknas (kör med --env-file=.env.local)');
  const prompt = `This is a floor plan, ${W} × ${H} pixels. List every DOOR and every WINDOW drawn on it. A door is a door leaf (usually drawn with its swing arc) or a sliding or folding door; on a plan that draws no door leaves at all, every doorway in a wall between two rooms or to the outside is a door. A window is glazing drawn in a wall (thin parallel lines or a lighter break in a thick wall). Skip furniture, wardrobes, stairs and the outline of balconies and terraces. For each, give the pixel box around it: left, top, right, bottom, with (0,0) the top-left corner and (${W},${H}) the bottom-right. Answer with JSON only, nothing else: {"doors":[[120,340,160,380]],"windows":[[400,10,460,22]]}`;
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: flag('--model', 'claude-sonnet-5-5'),
      max_tokens: 3000,
      messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: fs.readFileSync(file).toString('base64') } }, { type: 'text', text: prompt }] }],
    }),
  });
  if (!res.ok) throw new Error(`Anthropic ${res.status}: ${await res.text()}`);
  const data = await res.json();
  const text = data.content.map((c) => c.text || '').join('');
  const json = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  const answer = { doors: json.doors ?? [], windows: json.windows ?? [] };
  openingsBook[base] = answer;
  fs.writeFileSync(openingsPath, JSON.stringify(openingsBook, null, 1));
  return answer;
}

/** The sheet's furnishings out of its line work, in the picture's rooms (--fixtures). */
async function pdfFixtures(file, picture, k, texts) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(file)), verbosity: 0 }).promise;
  const page = await doc.getPage(1);
  const vp = page.getViewport({ scale: 1 });
  const lines = removeHatching(extractPageLines(pdfjs.OPS, await page.getOperatorList(), vp, {})).lines;
  const mmPerPt = k * (DPI / 72);
  const rooms = picture.rooms.map((r) => ({ points: r.points, areaMm2: r.m2 * 1e6 }));
  const doors = picture.plan.doors.map((l) => ({ x1: l.x1 * k, y1: l.y1 * k, x2: l.x2 * k, y2: l.y2 * k }));
  const fixtures = fixturesInRooms(lines.segments, lines.arcs, mmPerPt, lines, rooms, doors);
  const names = picture.rooms.map((r) => (r.unnamed ? undefined : r.name));
  return { fixtures, classes: classifyFixtures(fixtures, names, texts.map((t) => ({ text: t.text, x: t.x * k, y: t.y * k }))) };
}

async function pdfTexts(file) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(file)), verbosity: 0 }).promise;
  const page = await doc.getPage(1);
  const vp = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const runs = content.items.filter((i) => 'str' in i).map((item) => {
    const m = pdfjs.Util.transform(vp.transform, item.transform);
    return { str: item.str, x: m[4], y: m[5], width: item.width, height: item.height };
  });
  const k = DPI / 72;
  return joinRuns(runs).map((l) => ({ text: l.text, x: l.x * k, y: l.y * k }));
}

/** Share of a wall's length with ink on the picture across it: a wall the drawing never draws scores low. */
function inkShare(img, w, k, holes = [], level = 128) {
  const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1, ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L;
  const half = (w.thicknessMm / 2 + 60) / k;
  let hit = 0, n = 0;
  for (let t = 25; t < L; t += 50) {
    // A door or a passage in the wall is a gap in the drawing by design.
    if (holes.some((o) => Math.abs(t - o.t * L) <= o.widthMm / 2 + 50)) continue;
    n++;
    const cx = (w.x1 + ux * t) / k, cy = (w.y1 + uy * t) / k;
    for (let s = -half; s <= half; s += 0.5) {
      const x = Math.round(cx - uy * s), y = Math.round(cy + ux * s);
      if (x < 0 || y < 0 || x >= img.width || y >= img.height) continue;
      const i = (y * img.width + x) * 4;
      if (0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2] < level) { hit++; break; }
    }
  }
  return n ? hit / n : 1;
}

let scoreNames = 0, scoreNamesOf = 0, scoreJunk = 0, scoreTotal = 0, scoreTotalOf = 0;
// Openings and chimneys against a thin facit (counts, not places: the overlay shows where).
const openingScore = { rooms: [0, 0], doors: [0, 0], windows: [0, 0], chimney: [0, 0] };
const got = (have, want) => Math.min(have, want);
// Pictures whose count lands near the facit: doors within ±1, windows within ±2 (the card's threshold).
const perPicture = { doors: [0, 0], windows: [0, 0] };
for (const file of files) {
  const base = path.basename(file);
  const isPdf = /\.pdf$/i.test(file);
  let png = file;
  if (isPdf) {
    const stem = path.join(outDir, base.replace(/\.pdf$/i, ''));
    execFileSync('pdftoppm', ['-r', String(DPI), '-png', '-singlefile', '-f', '1', '-l', '1', file, stem], { stdio: 'ignore' });
    png = `${stem}.png`;
  }
  const img = readPng(png);
  const t0 = performance.now();
  let texts = [];
  if (isPdf) texts = await pdfTexts(file);
  else if (args.includes('--ask')) {
    texts = await askModel(png, img.width, img.height);
    if (seedsPath) {
      seedBook[base] = texts.map((t) => [t.text, Math.round(t.x), Math.round(t.y)]);
      fs.writeFileSync(seedsPath, JSON.stringify(seedBook, null, 1));
    }
  } else if (seedBook[base]) texts = seedBook[base].map(([text, x, y]) => ({ text, x, y }));
  const seeds = seedsFromTexts(texts, img.width, img.height, { listed: !isPdf });
  const written = isPdf ? scalesFromText(texts.map((t) => t.text))[0] : null;
  // --area-factor f: the written total times f, so the same picture is sorted at another scale (the wobble test,
  // beslut 11 dec § 4: ±3 % in length is 0.94 and 1.06 in area).
  let totalM2 = ((v) => (v ? v * Number(flag('--area-factor', '1')) : v))(totalM2FromTexts([...texts.map((t) => t.text), base]));
  const rulesFlag = flag('--rules', 'confine');
  const sheetRules = { confine: ['both', 'confine'].includes(rulesFlag), escape: ['both', 'escape'].includes(rulesFlag) };
  // --union k: every island two seeds reach and at least k × the voted island's size joins the plan's frame (default 0.2, 0 = off).
  if (flag('--union', null)) sheetRules.union = Number(flag('--union', null));
  // --noscale: read the sheet as a screenshot would be (no 1:100, no total), to test the guess against the truth.
  const trueMmPerPx = written ? (25.4 * written) / DPI : null;
  const blind = args.includes('--noscale');
  // A picture (PNG) is read walls first as the app reads a broker's picture; a PDF page as drawn.
  // A picture that states no area: the factor is taken on the area the guessed scale gives, so every picture can be wobbled.
  if (!totalM2 && !isPdf && flag('--area-factor', null)) {
    const guessed = readPicturePlan(img, seeds, { sheetRules, windows: !args.includes('--no-windows'), thinPen: true });
    const indoor = guessed.rooms.filter((r) => !/balkong|altan|terrass|uteplats|balcony/iu.test(r.name)).reduce((s, r) => s + r.m2, 0);
    if (indoor > 0) totalM2 = indoor * Number(flag('--area-factor', '1'));
  }
  const picture = readPicturePlan(img, seeds, { writtenMmPerPx: blind ? null : trueMmPerPx, totalM2: blind ? null : totalM2, sheetRules, windows: !args.includes('--no-windows'), thinPen: !isPdf });
  if (blind && trueMmPerPx) {
    const shutPx = (picture.plan.shut ?? []).filter((g) => Math.hypot(g.x2 - g.x1, g.y2 - g.y1) >= 2.5 * g.thickness).map((g) => Math.hypot(g.x2 - g.x1, g.y2 - g.y1)).sort((a, b) => a - b);
    const med = shutPx.length ? shutPx[shutPx.length >> 1] : null;
    const byDoors = med ? 925 / med : null;
    console.log(`SCALEGUESS|${base}|sann ${trueMmPerPx.toFixed(2)}|gissad ${picture.scale.mmPerPx.toFixed(2)} (${(100 * (picture.scale.mmPerPx / trueMmPerPx - 1)).toFixed(0)} %)|dörrar ${byDoors ? byDoors.toFixed(2) + ' (' + (100 * (byDoors / trueMmPerPx - 1)).toFixed(0) + ' %, ' + shutPx.length + ' st)' : '–'}`);
  }
  const k = picture.scale.mmPerPx;
  const line = (l) => ({ x1: l.x1 * k, y1: l.y1 * k, x2: l.x2 * k, y2: l.y2 * k });
  let glass = picture.plan.windows.map((w) => ({ x1: w.x1 * k, y1: w.y1 * k, x2: w.x2 * k, y2: w.y2 * k, thicknessMm: w.thickness * k }));
  // The geometry's doors and openings: a doorway into a room that closes is its door, else an opening (as the app).
  const split = splitDoorways(picture.plan.doors, picture.plan.rooms, line, k);
  const geometryPassages = picture.plan.passages.map(line);
  let { doors: doorLines, passages: passageLines } = chooseDoors(0, [], split.doors, geometryPassages, split.doorways);
  if (process.env.SHOW_OPENINGS) for (const l of picture.plan.doors.filter((d) => d.doorway)) console.log(`    öppning i väggen ${Math.round((l.x1 + l.x2) / 2)},${Math.round((l.y1 + l.y2) / 2)} mellan ${picture.plan.rooms[l.a]?.name ?? l.a} och ${picture.plan.rooms[l.b]?.name ?? l.b}`);
  // Every way in the geometry saw, but the necks rooms were cut at (as the app, pictureImport.ts).
  const geometryWays = [...picture.plan.doors, ...picture.plan.passages].filter((l) => !l.neck).map(line);
  const shutGlass = (picture.plan.shut ?? []).map((w) => ({ x1: w.x1 * k, y1: w.y1 * k, x2: w.x2 * k, y2: w.y2 * k, thicknessMm: w.thickness * k }));
  // The balconies as the app passes them (pictureImport.ts): glass toward one looks out, its door is marked.
  const isBalcony = (r) => /balkong|altan|terrass|uteplats|balcony/iu.test(r.name);
  const planOf = () => toPlanWalls([], doorLines, passageLines, picture.rooms.map((r) => r.points), [], [], 300, picture.rooms.filter(isBalcony).map((r) => r.points), drawnOrGlass(drawnAt(img, picture.scale.mmPerPx), [...glass, ...shutGlass]), glass, args.includes('--no-fit-ink') ? undefined : inkBandProbe(img, picture.scale.mmPerPx));
  let { walls, openings } = planOf();
  // --openings: the app's hybrid (pictureImport.ts): the model's windows snapped to these walls with the app's
  // own snapOpenings, then the walls read again with them.
  let asked = null;
  if (args.includes('--openings') && !isPdf) {
    const a = await askOpenings(png, base, img.width, img.height);
    const snapped = { doors: snapOpenings(a.doors, walls, k, 'door'), windows: snapOpenings(a.windows, walls, k, 'window') };
    asked = { ...snapped, raw: a };
    if (snapped.windows.length) glass = snapped.windows;
    // The app's door rule (beslut A 20 okt): the model's doors when it sees at least three, else the geometry's.
    ({ doors: doorLines, passages: passageLines } = chooseDoors(a.doors.length, snapped.doors, split.doors, geometryPassages, split.doorways));
    if (process.env.SHOW_OPENINGS) console.log('    valda dörrar', doorLines.map((l) => `${Math.round((l.x1 + l.x2) / 2 / k)},${Math.round((l.y1 + l.y2) / 2 / k)}`).join(' '), '· öppningar', passageLines.map((l) => `${Math.round((l.x1 + l.x2) / 2 / k)},${Math.round((l.y1 + l.y2) / 2 / k)}`).join(' '));
    ({ walls, openings } = planOf());
    console.log(`  modellens öppningar: ${a.doors.length} dörrar → ${snapped.doors.length} på vägg, ${a.windows.length} fönster → ${snapped.windows.length} på vägg`);
  }
  // The app's rule (beslut C 20 okt): a nameless area no door, passage or window leads into is no room.
  const kept = reachedRooms(picture.rooms, [...doorLines, ...passageLines, ...geometryWays], glass);
  if (kept.some((x) => !x)) {
    console.log(`  utan dörr in, borttagna: ${picture.rooms.filter((_, i) => !kept[i]).map((r) => r.m2.toFixed(1) + ' m²').join(', ')}`);
    picture.rooms = picture.rooms.filter((_, i) => kept[i]);
    ({ walls, openings } = planOf());
  }
  // Every home has a way in (entrance.ts, as the app): with none found, the hall's door-wide window is the front door.
  {
    const e = entranceAmongWindows(glass, [...doorLines, ...passageLines], picture.rooms.map((r) => ({ name: r.unnamed ? undefined : r.name, points: r.points, ...(isBalcony(r) ? { kind: 'balcony' } : {}) })));
    const out = [...doorLines, ...passageLines].length;
    console.log(`ENTRANCE|${base}|${e >= 0 ? `fönster → dörr vid ${Math.round((glass[e].x1 + glass[e].x2) / 2 / k)},${Math.round((glass[e].y1 + glass[e].y2) / 2 / k)}` : 'orörd'}|${out}`);
    if (e >= 0) {
      const door = glass[e];
      glass = glass.filter((_, i) => i !== e);
      shutGlass.push(door);
      doorLines = [...doorLines, door];
      ({ walls, openings } = planOf());
    }
  }
  const ms = Math.round(performance.now() - t0);
  const total = picture.rooms.filter((r) => !/balkong|altan|terrass|uteplats|balcony/iu.test(r.name)).reduce((s, r) => s + r.m2, 0);

  const level = Math.max(128, otsu(toGray(img)));
  const inkless = walls.filter((w, i) => inkShare(img, w, k, openings.filter((o) => o.wallIndex === i), level) < 0.6);
  // --snap-test (beslut 12 dec § 2, C): each wall moved 30–80 mm across itself; does the ink put it back within 10 mm,
  // and is any wall moved wrong (put somewhere else than where it was read)? The read place is first checked against
  // the ink itself (offset 0 ± 10 mm), so a wall the reader put beside its ink is not counted as the snap's fault.
  // --band-test (beslut 13 dec): the read wall against its ink band: thickness, and how far each face is from the ink's.
  // "in" is the face toward the room the wall was made for (outlineWalls puts the wall just outside the floor).
  if (args.includes('--band-test')) {
    const inside = (p, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c; } return c; };
    const roomAt = (p) => picture.rooms.findIndex((r) => inside(p, r.points));
    const bandDir = flag('--band-png', null);
    const bandPng = bandDir ? Uint8Array.from(img.data) : null;
    if (bandPng) for (const r of picture.rooms) for (let i = 0; i < r.points.length; i++) {
      const a = r.points[i], c = r.points[(i + 1) % r.points.length], n = Math.ceil(Math.hypot(c.x - a.x, c.y - a.y) / k * 2);
      for (let q = 0; q <= n; q++) { const xi = Math.round((a.x + (c.x - a.x) * q / n) / k), yi = Math.round((a.y + (c.y - a.y) * q / n) / k); if (xi >= 0 && yi >= 0 && xi < img.width && yi < img.height) { const j = (yi * img.width + xi) * 4; bandPng[j] = 255; bandPng[j + 1] = 160; bandPng[j + 2] = 0; } }
    }
    walls.forEach((w, i) => {
      const holes = openings.filter((o) => o.wallIndex === i).map((o) => ({ t: o.t, widthMm: o.widthMm }));
      const b = inkBand(img, w, { mmPerPx: k, level, holes });
      if (!b) { console.log(`BAND|${base}|unsure|${Math.round(w.thicknessMm)}`); return; }
      const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1), nx = -(w.y2 - w.y1) / L, ny = (w.x2 - w.x1) / L;
      const mx = (w.x1 + w.x2) / 2, my = (w.y1 + w.y2) / 2;
      // Which sides have floor just past the INK's face (60 mm in)?
      const side = (sgn) => roomAt({ x: mx + nx * (b.centre + sgn * (b.width / 2 + 60)), y: my + ny * (b.centre + sgn * (b.width / 2 + 60)) }) >= 0;
      const plus = side(1), minus = side(-1);
      // Face error: the wall's face minus the ink's face, positive = the wall's face lies out in the room.
      const ePlus = w.thicknessMm / 2 - (b.centre + b.width / 2), eMinus = -(b.centre - b.width / 2) - w.thicknessMm / 2;
      if (bandPng) {
        const near = [plus ? ePlus : null, minus ? -eMinus : null].filter((x) => x !== null).sort((a, b2) => Math.abs(a) - Math.abs(b2))[0];
        const col = near === undefined ? [150, 150, 150] : Math.abs(near) <= 20 ? [0, 170, 0] : near > 0 ? [230, 0, 0] : [0, 80, 255];
        // The wall's two faces as the import has them.
        for (const sgn of [1, -1]) for (let t = 0; t <= L; t += k / 2) {
          const x = (w.x1 + ((w.x2 - w.x1) * t) / L + nx * sgn * w.thicknessMm / 2) / k, y = (w.y1 + ((w.y2 - w.y1) * t) / L + ny * sgn * w.thicknessMm / 2) / k;
          const xi = Math.round(x), yi = Math.round(y);
          if (xi < 0 || yi < 0 || xi >= img.width || yi >= img.height) continue;
          const j = (yi * img.width + xi) * 4; bandPng[j] = col[0]; bandPng[j + 1] = col[1]; bandPng[j + 2] = col[2];
        }
      }
      console.log(`BAND|${base}|${Math.round(w.thicknessMm)}|${Math.round(b.width)}|${Math.round(b.centre)}|${plus ? Math.round(ePlus) : ''}|${minus ? Math.round(eMinus) : ''}|${Math.round(L)}|${Math.round(mx / k)},${Math.round(my / k)}|${Math.round(w.x1 / k)},${Math.round(w.y1 / k)},${Math.round(w.x2 / k)},${Math.round(w.y2 / k)}|${k.toFixed(2)}`);
    });
    if (bandPng) fs.writeFileSync(path.join(bandDir, base.replace(/\W+/g, '-') + '.band.png'), encode({ width: img.width, height: img.height, data: bandPng, channels: 4 }));
  }
  if (args.includes('--snap-test')) {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const tally = { walls: walls.length, onInk: 0, unsure: 0, back: 0, backPx: 0, stayed: 0, wrong: 0, readOff: 0 };
    const wrongs = [];
    walls.forEach((w, i) => {
      const holes = openings.filter((o) => o.wallIndex === i).map((o) => ({ t: o.t, widthMm: o.widthMm }));
      const at0 = inkOffset(img, w, { mmPerPx: k, level, holes });
      if (at0 === null) { tally.unsure++; return; }
      if (process.env.SNAP_DEBUG) console.log(`  snäpp0 ${Math.round((w.x1 + w.x2) / 2 / k)},${Math.round((w.y1 + w.y2) / 2 / k)}px t ${Math.round(w.thicknessMm)} → ${Math.round(at0)} mm`);
      if (Math.abs(at0) > 10) tally.readOff++;
      tally.onInk++;
      const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1), nx = -(w.y2 - w.y1) / L, ny = (w.x2 - w.x1) / L;
      for (const sign of [1, -1]) {
        const d = sign * (30 + 50 * rnd());
        const moved = { ...w, x1: w.x1 + nx * d, y1: w.y1 + ny * d, x2: w.x2 + nx * d, y2: w.y2 + ny * d };
        const off = inkOffset(img, moved, { mmPerPx: k, level, holes });
        if (off === null) tally.stayed++;
        else if (Math.abs(d + off - at0) <= 10) tally.back++;
        else if (Math.abs(d + off - at0) <= Math.max(10, k)) tally.backPx++;
        else { tally.wrong++; wrongs.push(`${Math.round((w.x1 + w.x2) / 2 / k)},${Math.round((w.y1 + w.y2) / 2 / k)}px bläck ${Math.round(at0)}, flyttad ${Math.round(d)} → ${Math.round(d + off)} mm`); }
      }
    });
    console.log(`SNAP|${base}|${JSON.stringify(tally)}|${wrongs.slice(0, 4).join('; ')}`);
  }
  if (process.env.SHOW_PLAN_OPENINGS) for (const o of openings) { const w = walls[o.wallIndex]; console.log(`OPEN|${o.kind}|${Math.round((w.x1 + (w.x2 - w.x1) * o.t) / k)},${Math.round((w.y1 + (w.y2 - w.y1) * o.t) / k)}|${Math.round(o.widthMm)}`); }
  console.log(`SUMMARY|${base}|${picture.rooms.length}|${picture.rooms.filter((r) => !r.unnamed).length}|${Math.round(total)}|${walls.length}|${inkless.length}|${openings.length}|${picture.scale.source}`);
  console.log(`\n${base} ${img.width}×${img.height} · ${texts.length} texter → ${seeds.length} frön · skala ${picture.scale.source} (${k.toFixed(1)} mm/px${written ? `, 1:${written}` : ''}${totalM2 ? `, ${totalM2} m² skrivet` : ''}) · ${picture.rooms.length} rum, ${walls.length} väggar, ${openings.length} öppningar (${picture.plan.doors.length} dörrlinjer, ${picture.plan.passages.length} passager) · ${Math.round(total)} m² inne (${ms} ms)`);
  if (args.includes('--dump')) {
    // --dump: the door lines the rooms met on and the openings they became, in the picture's px.
    const px = (v) => Math.round(v / k);
    for (const d of picture.plan.doors) console.log(`  dörrlinje ${Math.round(d.x1)},${Math.round(d.y1)} → ${Math.round(d.x2)},${Math.round(d.y2)} (${d.a}|${d.b})`);
    for (const o of openings) {
      const w = walls[o.wallIndex];
      console.log(`  ${o.kind.padEnd(8)} vid ${px(w.x1 + (w.x2 - w.x1) * o.t)},${px(w.y1 + (w.y2 - w.y1) * o.t)} bredd ${Math.round(o.widthMm)} mm`);
    }
  }
  if (args.includes('--thin')) {
    for (const w of walls) console.log(`  vägg ${Math.round(w.x1 / k)},${Math.round(w.y1 / k)} → ${Math.round(w.x2 / k)},${Math.round(w.y2 / k)} px tjocklek ${Math.round(w.thicknessMm)}`);
    for (const w of walls.filter((w) => w.thicknessMm <= 5)) console.log(`  tunn vägg ${Math.round(w.x1 / k)},${Math.round(w.y1 / k)} → ${Math.round(w.x2 / k)},${Math.round(w.y2 / k)} px (${Math.round(Math.hypot(w.x2 - w.x1, w.y2 - w.y1))} mm)`);
  }
  if (args.includes('--doorwidths')) {
    // The doorways the reader shut, in mm at the sheet's scale: what a door's gap measures on this style.
    const widths = (picture.plan.shut ?? []).map((g) => Math.hypot(g.x2 - g.x1, g.y2 - g.y1) * k).filter((w) => w > 400).sort((a, b) => a - b);
    const thick = (picture.plan.shut ?? []).map((g) => g.thickness * k).sort((a, b) => a - b);
    console.log(`DOORW|${base}|${picture.scale.source}|${k.toFixed(2)}|${widths.map(Math.round).join(',')}|tjocklek ${thick.map(Math.round).join(',')}`);
  }
  // WALLIN: solid wall (ink at least 5 px thick, so no line, letter or door leaf) lying inside a room's outline, as a
  // share of all the rooms' floor. A room goes to its walls' inner faces: this is 0 on a plan read right (12 dec).
  {
    const gray = toGray(img), thr = otsu(gray), W = img.width, H = img.height;
    const solid = new Uint8Array(W * H);
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      let all = 1;
      for (let dy = -2; dy <= 2 && all; dy++) for (let dx = -2; dx <= 2; dx++) if (gray[(y + dy) * W + x + dx] >= thr) { all = 0; break; }
      solid[y * W + x] = all;
    }
    const inPoly = (x, y, pts) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c; } return c; };
    let wallIn = 0, floorPx = 0;
    const worst = [];
    for (const r of picture.plan.rooms) {
      const xs = r.points.map((p) => p.x), ys = r.points.map((p) => p.y);
      let mine = 0;
      for (let y = Math.max(2, Math.floor(Math.min(...ys))); y < Math.min(H - 2, Math.max(...ys)); y++) for (let x = Math.max(2, Math.floor(Math.min(...xs))); x < Math.min(W - 2, Math.max(...xs)); x++) {
        if (solid[y * W + x] && inPoly(x + 0.5, y + 0.5, r.points)) mine++;
      }
      wallIn += mine; floorPx += r.areaPx;
      if (mine * k * k / 1e6 >= 0.1) worst.push(`${r.unnamed ? '?' : r.name} ${(mine * k * k / 1e6).toFixed(2)}`);
    }
    console.log(`WALLIN|${base}|${(wallIn * k * k / 1e6).toFixed(2)}|${floorPx ? ((100 * wallIn) / floorPx).toFixed(1) : 0}|${worst.join(', ')}`);
    const limit = facit[base]?.maxWallInM2;
    if (limit !== undefined) console.log(`  vägg i rummen: ${(wallIn * k * k / 1e6).toFixed(2)} m² ${wallIn * k * k / 1e6 <= limit ? '✅' : '❌'} (högst ${limit})`);
    if (facit[base]?.entrance) console.log(`  entré: ${openings.some((o) => o.kind === 'door') ? '✅' : '❌'} en dörr finns`);
    console.log(`ROOMS|${base}|${picture.rooms.map((r) => `${r.unnamed ? '?' : r.name}=${r.m2.toFixed(1)}`).join(';')}`);
  }
  const kinds = {};
  for (const o of openings) kinds[o.kind] = (kinds[o.kind] ?? 0) + 1;
  console.log(`  öppningar per slag: ${Object.entries(kinds).map(([kind, n]) => `${kind} ${n}`).join(', ')}`);
  if (process.env.SHOW_OPENINGS) for (const o of openings) { const w = walls[o.wallIndex]; console.log(`    ${o.kind} ${Math.round(o.widthMm)} mm @ ${Math.round((w.x1 + (w.x2 - w.x1) * o.t) / k)},${Math.round((w.y1 + (w.y2 - w.y1) * o.t) / k)}`); }
  if (process.env.SHOW_OPENINGS) for (const r of picture.plan.rooms) console.log(`    ${r.name}: ${r.points.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(' ')}`);
  for (const r of picture.rooms) {
    const want = r.writtenM2 ? ` (skrivet ${r.writtenM2})` : '';
    const also = r.alsoNamed?.length ? ` (+ ${r.alsoNamed.map((a) => a.name).join(', ')})` : '';
    console.log(`  ${(r.unnamed ? '? namnlöst' : r.name).padEnd(24)} ${r.m2.toFixed(1).padStart(5)} m²${want}${also}`);
  }

  if (!isPdf) {
    // The thin pen's furnishings, as the app reads them (pictureImport.ts), against the facit's counts.
    const gray = toGray(img);
    const planNames = picture.plan.rooms.map((r) => (r.unnamed ? undefined : r.name));
    // As the app: only outlines that say what they are (pictureImport.ts drops the nameless boxes).
    // The black blocks too: a hob in a kitchen (as the app; a chimney is counted apart below).
    const level = otsu(gray);
    const ink = gray.map((g) => (g < level ? 1 : 0));
    const planRoomsMm = picture.plan.rooms.map((r) => ({ ...r, points: r.points.map((p) => ({ x: p.x * k, y: p.y * k })) }));
    const blocksMm = solidBlocks(ink, gray, img.width, img.height, HOB_BLACK).map((b) => ({ x0: b.x0 * k, y0: b.y0 * k, x1: (b.x1 + 1) * k, y1: (b.y1 + 1) * k, tone: b.tone }));
    const stoves = solidFixtures(blocksMm, planRoomsMm, (room) => /kök|kitchen/iu.test(picture.plan.rooms[room]?.name ?? '')).filter((f) => f.solid);
    // The written codes (G, TM, K/F) as the app reads them (pictureImport.ts): a code with no box gets a standard one,
    // and every box is sorted with the codes it stands under (beslut 12 dec importens steg § 1).
    const codesMm = texts.filter((t) => isFixtureCode(t.text)).map((t) => ({ text: t.text, x: t.x * k, y: t.y * k }));
    const found = [...pictureFixtures(drawnLines(gray, otsu(gray)), picture.plan.labels, img.width, img.height, k, roomSizes(picture.plan.labels, picture.plan.rooms.length)), ...stoves];
    const boxes = [...found, ...looseCodeFixtures(codesMm, found, planRoomsMm)];
    // --things: what each box IS from a cut-out (beslut 12 dec importens steg (A)), the app's prompt. The answers are
    // kept in evals/corpus/things-asked.json by the box's centre in px, so the same box answers the same at every
    // scale and a picture is paid for once (needs --env-file=.env.local the first time).
    const words = args.includes('--things') ? await thingWords(base, img, boxes.map((f, i) => (askable(f) ? { x: f.x / k, y: f.y / k, w: f.w / k, h: f.h / k } : null))) : [];
    const { fixtures: all, kinds: allClasses } = sinksInCounters(boxes, classifyFixtures(boxes, planNames, codesMm, words));
    // Every box the geometry found in a furnished room, whatever the rules made of it: the candidates a reading of
    // what it IS would get (beslut 12 dec § 2 (A)).
    console.log(`CANDIDATES|${base}|${all.map((f, i) => `${allClasses[i].kind}@${Math.round(f.x / k)},${Math.round(f.y / k)}`).join(';')}`);
    const furnished = (f) => !!planNames[f.room] && !/balkong|altan|terrass|uteplats|balcony/iu.test(planNames[f.room]);
    const twice = readTwice(all, allClasses);
    const fx = all.filter((f, i) => allClasses[i].kind !== 'object' && furnished(f) && !twice.has(i));
    const classes = allClasses.filter((c, i) => c.kind !== 'object' && furnished(all[i]) && !twice.has(i));
    const byKind = {};
    for (const c of classes) byKind[c.kind] = (byKind[c.kind] ?? 0) + 1;
    const want = facit[base]?.fixtures;
    const hit = want ? Object.entries(want).reduce((n, [kind, count]) => n + Math.min(count, byKind[kind] ?? 0), 0) : 0;
    const of = want ? Object.values(want).reduce((a, b) => a + b, 0) : 0;
    console.log(`  inredning: ${fx.length} (${Object.entries(byKind).map(([kind, n]) => `${kind} ${n}`).join(', ')})${want ? ` · mot facit ${hit}/${of}` : ''}`);
    if (want) console.log(`FIXTURES|${base}|${hit}|${of}|${fx.length}`);
    console.log(`FXLIST|${base}|${fx.map((f, i) => `${classes[i].kind}@${Math.round(f.x / k)},${Math.round(f.y / k)}`).join(';')}`);
    // --hosts: which wall each furnishing stands against, and whether a door or passage opens there (import-fixture-faces-room).
    if (args.includes('--hosts')) fx.forEach((f, i) => {
      const h = hostWall(f, walls, openings);
      const w = h ? walls[h.wallIndex] : null;
      const L = w ? Math.hypot(w.x2 - w.x1, w.y2 - w.y1) : 0;
      const blocked = h && openings.some((o) => o.wallIndex === h.wallIndex && o.kind !== 'window' && Math.abs(o.t * L - (h.distanceFromWallStart + h.width / 2)) < (o.widthMm + h.width) / 2);
      if (process.env.HOST_DEBUG && classes[i].kind === (process.env.HOST_DEBUG_KIND || 'toilet')) {
        console.log(`  sak ${Math.round(f.w)}×${Math.round(f.h)} mm rot ${f.rotationDeg} rundad ${f.rounded} mitt ${Math.round(f.x)},${Math.round(f.y)} mm`);
        walls.forEach((w, wi) => {
          const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1); const ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L;
          const along = (f.x - w.x1) * ux + (f.y - w.y1) * uy; const perp = (f.x - w.x1) * -uy + (f.y - w.y1) * ux;
          if (Math.abs(perp) < 1500 && along > -500 && along < L + 500) console.log(`    vägg ${wi} riktning ${Math.round(Math.atan2(uy, ux) * 180 / Math.PI)}° längs ${Math.round(along)}/${Math.round(L)} vinkelrätt ${Math.round(perp)} tjocklek ${Math.round(w.thicknessMm)} öppningar ${openings.filter((o) => o.wallIndex === wi).map((o) => o.kind + '@' + Math.round(o.t * L) + '±' + Math.round(o.widthMm / 2)).join(' ')}`);
        });
      }
      const before = hostWall(f, walls);
      const changed = (before?.wallIndex ?? -1) !== (h?.wallIndex ?? -1);
      console.log(`HOST|${base}|${classes[i].kind}@${Math.round(f.x / k)},${Math.round(f.y / k)}|${h ? `vägg ${h.wallIndex} ${Math.round(h.rotationDeg)}°` : 'fri'}${blocked ? '|I EN DÖRR' : ''}${changed ? `|FLYTTAD från vägg ${before?.wallIndex ?? 'fri'}` : ''}`);
    });
    // --backs: which side each thing has its back to, against the eye (corpus/backs-facit.json): right, free, wrong.
    if (args.includes('--backs')) {
      const want = backs[base] ?? {};
      const side = (f, h) => {
        if (!h) return '-';
        const w = walls[h.wallIndex], L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
        const s = Math.sign(h.perpendicularOffset + h.depth / 2), nx = (-(w.y2 - w.y1) / L) * s, ny = ((w.x2 - w.x1) / L) * s;
        return Math.abs(nx) > Math.abs(ny) ? (nx > 0 ? 'W' : 'E') : ny > 0 ? 'N' : 'S';
      };
      const now = hostFixtures(fx, classes.map((c) => c.kind), walls, openings);
      fx.forEach((f, i) => {
        const key = Object.keys(want).find((p) => { const [x, y] = p.split(',').map(Number); return Math.hypot(x - f.x / k, y - f.y / k) <= 4; });
        if (!key) return;
        const judge = (h) => { const s = side(f, h); return s === '-' ? 'fri' : want[key].includes(s) ? 'rätt' : `FEL ${s}`; };
        console.log(`BACK|${base}|${classes[i].kind}@${key}|${want[key]}|${judge(hostWall(f, walls, openings))}|${judge(now[i])}`);
      });
    }
    // Every box, the dropped ones too (marked ✗): what the reader saw and why it left it out.
    if (args.includes('--dump')) all.forEach((f, i) => console.log(`  ${fx.includes(f) ? ' ' : '✗'} ${allClasses[i].kind.padEnd(13)} ${planNames[f.room] ?? '?'} vid ${Math.round(f.x / k)},${Math.round(f.y / k)} px, ${Math.round(f.w)}×${Math.round(f.h)} mm${f.againstWall ? ' mot vägg' : ''}${f.inner ? ' inre' : ''}${f.drains ? ` brunn ${f.drains}` : ''}${f.rounded ? ' rundad' : ''}`));
  }
  if (isPdf && args.includes('--fixtures')) {
    const { fixtures, classes } = await pdfFixtures(file, picture, k, texts);
    const byRoom = new Map();
    fixtures.forEach((fx, i) => {
      const room = picture.rooms[fx.room];
      const key = room ? (room.unnamed ? '? namnlöst' : room.name) : '?';
      byRoom.set(key, [...(byRoom.get(key) ?? []), `${classes[i].label} ${Math.round(Math.max(fx.w, fx.h))}×${Math.round(Math.min(fx.w, fx.h))}`]);
    });
    console.log(`  inredning: ${fixtures.length}`);
    for (const [room, list] of byRoom) console.log(`    ${room.padEnd(22)} ${list.join(', ')}`);
  }

  const f = facit[base];
  if (f) {
    // A name merged into an open floor is read too: it stands in its room (Matplats in Vardagsrum).
    const names = picture.rooms.filter((r) => !r.unnamed).flatMap((r) => [r.name, ...(r.alsoNamed ?? []).map((a) => a.name)]).map((n) => splitLabel(n).name.toLowerCase());
    const hit = f.rooms.filter((n) => names.some((x) => x.includes(n.toLowerCase())));
    const junk = picture.rooms.filter((r) => !r.unnamed && !f.rooms.some((n) => r.name.toLowerCase().includes(n.toLowerCase()))).length;
    scoreNames += hit.length; scoreNamesOf += f.rooms.length; scoreJunk += junk;
    let totalOk = '';
    if (f.totalM2) {
      scoreTotalOf++;
      const ok = Math.abs(total - f.totalM2) / f.totalM2 <= 0.25;
      if (ok) scoreTotal++;
      totalOk = ` · total ${Math.round(total)} mot ${f.totalM2} ${ok ? '✅' : '❌'}`;
    }
    console.log(`  facit: ${hit.length} av ${f.rooms.length} namn, ${junk} skräprum${totalOk}`);
    if (f.doors !== undefined) {
      // Per room, not per name: three Sovrum on the facit want three Sovrum read.
      const left = [...names];
      const each = f.rooms.filter((n) => { const i = left.findIndex((x) => x.includes(n.toLowerCase())); if (i < 0) return false; left.splice(i, 1); return true; }).length;
      const wantRooms = f.roomCount ?? f.rooms.length;
      const haveRooms = f.rooms.length ? each : Math.min(picture.rooms.length, wantRooms);
      // A plan that draws no door leaves wants its doorways as openings of either kind.
      const wantDoors = f.doors || f.doorways || 0;
      // What lands, by kind: a door is a door or a sliding door; on a plan without leaves a passage too.
      const haveDoors = (kinds.door ?? 0) + (kinds.sliding ?? 0) + (f.doors ? 0 : kinds.passage ?? 0);
      const haveWindows = kinds.window ?? 0;
      const near = (have, want, tol) => Math.abs(have - want) <= tol;
      perPicture.doors[1]++; perPicture.windows[1]++;
      if (near(haveDoors, wantDoors, 1)) perPicture.doors[0]++;
      if (near(haveWindows, f.windows, 2)) perPicture.windows[0]++;
      const gray = toGray(img), thr = otsu(gray), ink = new Uint8Array(gray.length);
      for (let i = 0; i < gray.length; i++) ink[i] = gray[i] < thr ? 1 : 0;
      const blocks = solidBlocks(ink, gray, img.width, img.height).length;
      const add = (key, have, want) => { openingScore[key][0] += got(have, want); openingScore[key][1] += want; };
      add('rooms', haveRooms, wantRooms); add('doors', haveDoors, wantDoors); add('windows', haveWindows, f.windows);
      if (f.chimney) add('chimney', Math.min(blocks, 1), 1);
      console.log(`  tunt facit: rum ${haveRooms}/${wantRooms} · dörrar ${haveDoors}/${wantDoors}${f.doors ? '' : ' (öppningar)'} · fönster ${haveWindows}/${f.windows} · murstock ${blocks}${f.chimney ? '/1' : ' (ingen i facit)'} · trappa ${f.stairs ? 'finns, läses ej i bildvägen' : 'nej'}`);
      console.log(`HELDOUT|${base}|${haveRooms}|${wantRooms}|${haveDoors}|${wantDoors}|${haveWindows}|${f.windows}|${blocks}|${f.chimney ? 1 : 0}|${picture.scale.source}`);
    }
  }

  // Shape against a measured facit (BACKLOG picture-import-broker-plan-corridor-kitchen-2026-10-25): sizes as
  // ratios between rooms (free of the scale), the unnamed hall, an open plan read as one room, thin
  // boundaries no ink draws, rooms under 1 m², and the scale against the one measured on the picture.
  if (f && (f.ratios || f.hall !== undefined || f.openPlan || f.mmPerPx)) {
    const m2Of = (n) => picture.rooms.find((r) => !r.unnamed && splitLabel(r.name).name.toLowerCase().includes(n.toLowerCase()))?.m2;
    const ratios = (f.ratios ?? []).map(([a, b, lo, hi]) => {
      const ra = m2Of(a), rb = m2Of(b);
      const v = ra && rb ? ra / rb : null;
      return { ok: v !== null && v >= lo && v <= hi, text: `${a}/${b} ${v === null ? '–' : v.toFixed(2)} (${lo}–${hi})` };
    });
    const hall = f.hall === undefined ? null : picture.rooms.some((r) => r.unnamed && r.m2 >= 1.5) === f.hall;
    const open = (f.openPlan ?? []).map((names) => picture.rooms.filter((r) => !r.unnamed && names.some((n) => r.name.toLowerCase().includes(n.toLowerCase()))).length === 1);
    const tiny = picture.rooms.filter((r) => r.m2 < 1).length;
    const scaleOk = f.mmPerPx ? k >= f.mmPerPx[0] && k <= f.mmPerPx[1] : null;
    const okCount = ratios.filter((r) => r.ok).length + (hall ? 1 : 0) + open.filter(Boolean).length + (tiny === 0 ? 1 : 0) + (inkless.length === 0 ? 1 : 0) + (scaleOk ? 1 : 0);
    const ofCount = ratios.length + (hall === null ? 0 : 1) + open.length + 2 + (scaleOk === null ? 0 : 1);
    console.log(`  form: ${ratios.map((r) => `${r.ok ? '✅' : '❌'} ${r.text}`).join(' · ')}${hall === null ? '' : ` · hall ${hall ? '✅' : '❌'}`}${open.length ? ` · öppen yta ett rum ${open.every(Boolean) ? '✅' : '❌'}` : ''} · rum under 1 m² ${tiny} · tunna gränser ${inkless.length} · skala ${k.toFixed(1)}${f.mmPerPx ? ` (${f.mmPerPx.join('–')}) ${scaleOk ? '✅' : '❌'}` : ''}`);
    console.log(`SHAPE|${base}|${okCount}|${ofCount}|${tiny}|${inkless.length}`);
  }

  // --labels: the grown floor per room as a picture (which pixel went to which room, before the squaring).
  if (args.includes('--labels')) {
    const { encode } = await import('fast-png');
    const L = picture.plan.labels, n = img.width * img.height, rgb = new Uint8Array(n * 3);
    for (let i = 0; i < n; i++) {
      const l = L[i], h = (l * 137.5) % 360;
      const c = l > 0 ? [128 + 127 * Math.cos((h * Math.PI) / 180), 128 + 127 * Math.cos(((h - 120) * Math.PI) / 180), 128 + 127 * Math.cos(((h - 240) * Math.PI) / 180)] : l < 0 ? [235, 235, 235] : [0, 0, 0];
      rgb.set(c, i * 3);
    }
    fs.writeFileSync(path.join(outDir, base.replace(/\.(pdf|png|jpe?g)$/i, '') + '.labels.png'), encode({ width: img.width, height: img.height, data: rgb, channels: 3 }));
  }
  // Overlay for the eye.
  const hue = (i) => `hsl(${(i * 137.5) % 360} 65% 55%)`;
  const W = img.width, H = img.height;
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="100%" height="100%" fill="white"/>`;
  svg += `<image href="data:image/png;base64,${fs.readFileSync(png).toString('base64')}" width="${W}" height="${H}" opacity="0.35"/>`;
  picture.plan.rooms.forEach((r, i) => {
    if (!picture.rooms.some((x) => x.name === r.name && x.unnamed === r.unnamed)) return;
    svg += `<polygon points="${r.points.map((p) => `${p.x},${p.y}`).join(' ')}" fill="${hue(i)}" fill-opacity="0.3" stroke="${hue(i)}" stroke-width="${W / 700}"/>`;
    const c = r.points.reduce((a, p) => ({ x: a.x + p.x / r.points.length, y: a.y + p.y / r.points.length }), { x: 0, y: 0 });
    svg += `<text x="${c.x}" y="${c.y}" font-size="${W / 70}" font-family="sans-serif" text-anchor="middle">${r.unnamed ? '?' : r.name} ${((r.areaPx * k * k) / 1e6).toFixed(1)}</text>`;
  });
  for (const w of walls) svg += `<line x1="${w.x1 / k}" y1="${w.y1 / k}" x2="${w.x2 / k}" y2="${w.y2 / k}" stroke="${inkless.includes(w) ? '#dc2626' : '#111'}" stroke-opacity="0.7" stroke-width="${Math.max(2, w.thicknessMm / k)}"/>`;
  for (const d of picture.plan.doors) svg += `<line x1="${d.x1}" y1="${d.y1}" x2="${d.x2}" y2="${d.y2}" stroke="#2563eb" stroke-width="${W / 400}" stroke-dasharray="${W / 200}"/>`;
  for (const o of openings) {
    const w = walls[o.wallIndex];
    if (!w) continue;
    const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1, ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L;
    const cx = w.x1 + (w.x2 - w.x1) * o.t, cy = w.y1 + (w.y2 - w.y1) * o.t, h = o.widthMm / 2;
    const col = o.kind === 'window' ? '#0891b2' : o.kind === 'passage' ? '#f59e0b' : o.kind === 'balcony_door' ? '#db2777' : '#16a34a';
    svg += `<line x1="${(cx - ux * h) / k}" y1="${(cy - uy * h) / k}" x2="${(cx + ux * h) / k}" y2="${(cy + uy * h) / k}" stroke="${col}" stroke-width="${W / 180}"/>`;
  }
  if (asked) {
    for (const [l, t, r, b] of asked.raw.doors) svg += `<rect x="${l}" y="${t}" width="${r - l}" height="${b - t}" fill="none" stroke="#9333ea" stroke-width="${W / 400}"/>`;
    for (const [l, t, r, b] of asked.raw.windows) svg += `<rect x="${l}" y="${t}" width="${r - l}" height="${b - t}" fill="none" stroke="#ea580c" stroke-width="${W / 400}"/>`;
    for (const o of [...asked.doors, ...asked.windows]) svg += `<circle cx="${(o.x1 + o.x2) / 2 / k}" cy="${(o.y1 + o.y2) / 2 / k}" r="${W / 200}" fill="${asked.doors.includes(o) ? '#9333ea' : '#ea580c'}"/>`;
  }
  for (const s of seeds) svg += `<circle cx="${s.x}" cy="${s.y}" r="${W / 300}" fill="#dc2626"/>`;
  const out = path.join(outDir, base.replace(/\.(pdf|png|jpe?g)$/i, '') + '.picture.svg');
  fs.writeFileSync(out, svg + '</svg>');
  console.log(`  överlägg: ${out}`);
}
if (scoreNamesOf) {
  console.log(`\nPoäng: ${scoreNames} av ${scoreNamesOf} rumsnamn · ${scoreJunk} skräprum · total ±25 % ${scoreTotal} av ${scoreTotalOf}`);
}
if (openingScore.rooms[1]) {
  const pct = ([a, b]) => `${a}/${b} (${b ? Math.round((100 * a) / b) : 0} %)`;
  console.log(`Bilder nära facit: dörrar ±1 ${perPicture.doors[0]} av ${perPicture.doors[1]} · fönster ±2 ${perPicture.windows[0]} av ${perPicture.windows[1]}`);
  console.log(`Mot tunt facit: rum ${pct(openingScore.rooms)} · dörrar ${pct(openingScore.doors)} · fönster ${pct(openingScore.windows)} · murstock ${pct(openingScore.chimney)}`);
}
