/**
 * The picture rung in the app (BACKLOG import-doorless-thin-wall-plans): a
 * PDF page the line reader found no rooms in, read as a picture. The page's
 * own text gives the room names (no model, no cost); the rooms grow out of the
 * rendered page (`readPicturePlan`). The result is shaped as a ScaleCandidate
 * in PIXEL units, so it lands through `commitVectorImport` like any import:
 * one undo step, listed under Visning, "Ta bort allt" works.
 */
import { rasterizePdfPage } from '@/lib/pdfRaster';
import type { VectorPage } from '@/lib/vectorPlan/readPdfPage';
import { nameRooms, type RoomLabel } from '@/lib/vectorPlan/labels';
import type { ScaleCandidate } from '@/lib/vectorPlan/scale';
import { scalesFromText } from '@/lib/vectorPlan/scaleText';
import { readPicturePlan, seedsFromTexts, totalM2FromTexts, type PicturePlan, type PictureSeed, type ScaleSource } from '@/lib/rasterPlan/picturePlan';
import { readNamesOnPicture, readOpeningsOnPicture, readThingsOnPicture } from '@/lib/vectorPlan/readNamesWithAI';
import { thingCrop } from '@/lib/rasterPlan/thingCrops';
import type { Fixture } from '@/lib/vectorPlan/fixtureShapes';
import { seedsWithoutNames } from '@/lib/rasterPlan/namelessSeeds';
import { toPlanWalls } from '@/lib/vectorPlan/planWalls';
import { entranceAmongWindows } from '@/lib/rasterPlan/entrance';
import { chooseDoors, reachedRooms, snapOpenings, splitDoorways, type OpeningBox } from '@/lib/rasterPlan/snapOpenings';
import { roomTypeFromName } from '../utils/roomType';
import { drawnAt, drawnOrGlass } from '@/lib/rasterPlan/drawn';
import { roomAreaMisses } from '@/lib/vectorPlan/importConfidence';
import { fixturesInRooms, type InkBandProbe } from '@/lib/vectorPlan/rooms';
import { classifyFixtures, isFixtureCode, looseCodeFixtures, readTwice } from '@/lib/vectorPlan/fixtures';
import { sinksInCounters } from '@/lib/vectorPlan/sinkInCounter';
import { solidFixtures } from '@/lib/vectorPlan/fixtureShapes';
import { HOB_BLACK, solidBlocks } from '@/lib/rasterPlan/solidBlocks';
import { otsu, toGray } from '@/lib/rasterPlan/lines';
import { inkBandProbe } from '@/lib/rasterPlan/snapToInk';
import { drawnLines, pictureFixtures, roomSizes } from '@/lib/rasterPlan/pictureFixtures';

/** Render resolution: enough for a 1:100 sale plan's walls, light enough to grow rooms on in the tab. */
const PICTURE_DPI = 100;

/**
 * A home's middle room is a bedroom or a hall, never a cupboard. Read as a
 * picture, a sheet whose median indoor room is under this grew its rooms out
 * of the wrong texts (a key plan, a legend): Riksbyggen 73 m² gave 18 rooms
 * with a 2.5 m² median, the weakest real reading (Riksbyggen 89 m²) 3.7 m².
 * Measured 16 Oct 2026 on the ten sale plans and Lazuli's plan.
 */
const MIN_MEDIAN_ROOM_M2 = 3;

/** A band read at the size the picture was read in, given at the new size. */
const scaleBand = (b: ReturnType<InkBandProbe>, f: number) => (b ? { centre: b.centre * f, width: b.width * f } : null);

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

export interface PictureCandidate {
  candidate: ScaleCandidate;
  /** The room names as labels, in the candidate's (pixel) units. */
  labels: RoomLabel[];
  /** Pixels per PDF point (1 for a picture). */
  pxPerPt: number;
  /** The read picture's size in the candidate's units: the underlay's size. */
  sheet: { width: number; height: number };
  scaleSource: ScaleSource;
  names: string[];
  totalM2: number;
  /** Indoor rooms, and how many of them grew from a name on the sheet: the import's confidence. */
  indoorRooms: number;
  namedIndoor: number;
  /** Named rooms far from the area written in them on the sheet. */
  roomMisses: number;
  /**
   * The same picture read again with the home's area the person gives (a broker's picture states
   * none, so its scale is guessed). Same names, no new model call; null when no home is read then.
   */
  withTotalM2?: (m2: number) => PictureCandidate | null;
  /** The picture names no room: the rooms were found by their walls and are called Rum 1, Rum 2 … */
  nameless?: boolean;
  /**
   * The home's area as written on the picture or in its name ("Gotlandsgatan 71 64 m²", a listing link): the
   * boarea, so the rooms are laid in at the size whose boarea lands on it, as for an area typed by hand.
   */
  writtenTotalM2?: number;
  /** Every box before sorting, so what each IS can be asked from cut-outs afterwards (`withThings`). Pictures only. */
  sorting?: Sorting;
}

/** The boxes a picture found and what decides their kind, kept so the sort can run again with the model's words. */
interface Sorting {
  all: Fixture[];
  names: (string | undefined)[];
  codesMm: { text: string; x: number; y: number }[];
  furnished: boolean[];
}

/**
 * The boxes the import lays in: what is not recognised, a box read twice and the thin pen's boxes in a nameless area
 * or on a balcony stay out. `words`, where asked, say what a box is and stay with it (`readAs`) at any later size.
 */
function sortThings({ all, names, codesMm, furnished }: Sorting, words: (string | null)[] = []): Fixture[] {
  const { fixtures, kinds, from } = sinksInCounters(all, classifyFixtures(all, names, codesMm, words));
  const twice = readTwice(fixtures, kinds);
  return fixtures
    .map((f, i) => (words[from[i]] ? { ...f, readAs: kinds[i] } : f))
    .filter((f, i) => kinds[i].kind !== 'object' && furnished[from[i]] && !twice.has(i));
}

interface Decoded {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  canvas: HTMLCanvasElement;
}

/** The picture's pixels, shrunk to `maxSide` when it is bigger (a phone photo), on white. */
async function decode(file: Blob, maxSide = Infinity): Promise<Decoded | null> {
  const bitmap = await createImageBitmap(file);
  const s = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * s));
  const height = Math.max(1, Math.round(bitmap.height * s));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();
  const { data } = ctx.getImageData(0, 0, width, height);
  return { width, height, data, canvas };
}

/** Null when the page has fewer than two room names to grow from, or the rooms grown are no home's. */
export async function readPageAsPicture(
  bytes: Uint8Array,
  pageNumber: number,
  page: VectorPage,
  fileName: string,
): Promise<PictureCandidate | null> {
  const widthPx = Math.round((page.lines.width * PICTURE_DPI) / 72);
  const raster = await rasterizePdfPage(new File([bytes.slice()], fileName, { type: 'application/pdf' }), pageNumber, widthPx);
  if (!raster) return null;
  const img = await decode(raster.file);
  if (!img) return null;
  const pxPerPt = img.width / page.lines.width;
  const texts = page.labels.map((l) => ({ text: l.text, x: l.x * pxPerPt, y: l.y * pxPerPt }));
  const seeds = seedsFromTexts(texts, img.width, img.height);
  if (seeds.length < 2) return null;
  const written = scalesFromText(page.labels.map((l) => l.text))[0];
  const picture = readPicturePlan(img, seeds, {
    writtenMmPerPx: written ? ((25.4 / 72) * written) / pxPerPt : null,
    totalM2: totalM2FromTexts([...page.labels.map((l) => l.text), fileName]),
  });
  // The furnishings are still lines in the PDF (the rooms just did not close in them). In the picture's
  // mm: a point is pxPerPt pixels, a pixel k mm. Only what is recognised comes in; an unknown box on a
  // reading this unsure is a sofa or a table as often as anything to build.
  return candidateOf(img, picture, seeds, pxPerPt, (rooms, doorsMm, k) => {
    const found = fixturesInRooms(page.lines.segments, page.lines.arcs, k * pxPerPt, page.lines, rooms, doorsMm);
    const roomNames = picture.rooms.map((r) => (r.unnamed ? undefined : r.name));
    const seedTexts = seeds.map((s) => ({ text: s.name, x: s.x * k, y: s.y * k }));
    const kinds = classifyFixtures(found, roomNames, seedTexts);
    return found.filter((_, i) => kinds[i].kind !== 'object');
  });
}

/** Longest side a picture is read at: a broker's plan reads at ~1 000 px, a phone photo is shrunk to this. */
const PICTURE_MAX_SIDE = 1400;

/**
 * A picture (a broker's plan, a screenshot, a photo of a sketch) read the same way as a PDF page
 * read as a picture: the vision model gives the room names and where they sit, the rooms grow out
 * of the picture here. In the picture's pixels (`sheet`), so the picture itself is the underlay.
 * Null when it names fewer than two rooms or the rooms grown are no home's.
 */
export async function readImageAsPicture(file: Blob, fileName: string, roomName: (n: number) => string): Promise<PictureCandidate | null> {
  const img = await decode(file, PICTURE_MAX_SIDE);
  if (!img) return null;
  // Names and openings asked side by side, so the wait is one reading, not two.
  const [named, asked] = await Promise.all([namesOf(img), openingsOf(img)]);
  if (!named) return null;
  let labels = named;
  let seeds = seedsFromTexts(labels, img.width, img.height, { listed: true });
  // No names on the picture: the rooms its walls close (blind nybörjare 31 okt), named Rum 1, Rum 2 …
  const nameless = seeds.length < 2;
  if (nameless) {
    seeds = seedsWithoutNames(img, roomName);
    labels = [...labels, ...seeds.map((s) => ({ text: s.name, x: s.x, y: s.y }))];
  }
  if (seeds.length < 2) return null;
  // A broker's picture draws its chimney as a black block in the walls: the library's chimney there.
  const gray = toGray(img);
  const thr = otsu(gray);
  const ink = new Uint8Array(gray.length);
  for (let i = 0; i < gray.length; i++) ink[i] = gray[i] < thr ? 1 : 0;
  // Grey enough for a hob; solidFixtures keeps only the black ones outside a kitchen as chimneys.
  const blocks = solidBlocks(ink, gray, img.width, img.height, HOB_BLACK);
  const read = (totalM2: number | null): PictureCandidate | null => {
    // A broker's picture: walls first, the thin pen's furniture on the floor (hollowWalls.ts).
    const picture = readPicturePlan(img, seeds, { totalM2, thinPen: true });
    const found = candidateOf(img, picture, seeds, 1, (rooms, _doors, k) =>
      // A black block in a kitchen is the hob, not a chimney (Treor's stove).
      solidFixtures(blocks.map((b) => ({ x0: b.x0 * k, y0: b.y0 * k, x1: (b.x1 + 1) * k, y1: (b.y1 + 1) * k, tone: b.tone })), rooms, (room) => roomTypeFromName(rooms[room]?.name) === 'kitchen'),
    asked, true, labels.filter((l) => isFixtureCode(l.text)));
    return found && { ...found, ...(nameless ? { nameless } : {}) };
  };
  const written = totalM2FromTexts([...labels.map((l) => l.text), fileName]);
  const read0 = read(written);
  if (!read0) return null;
  // What each drawn thing IS, from a cut-out around it; the drawing says where and how big (beslut 12 dec importens
  // steg (A)). The rules' guess from the size stands when the reading fails.
  const found = await withThings(img, read0);
  // Read ONCE. An area given afterwards changes the measures, never what was read: the same rooms, doors,
  // windows and things, larger or smaller (Gotlandsgatan 11 dec: read again 7 % smaller, the kitchen window
  // became a door, one ST two and the basin was gone, because every rule in mm moved with the scale).
  return { ...found, withTotalM2: (m2: number) => atArea(found, m2, roomName), ...(written ? { writtenTotalM2: written } : {}) };
}

/**
 * The same reading at another size: the home's rooms add up to `m2`. Everything measured is scaled; what each
 * opening and thing is stays as it was read.
 */
export function atArea(found: PictureCandidate, m2: number, roomName: (n: number) => string): PictureCandidate | null {
  if (!(found.totalM2 > 0) || !(m2 > 0)) return null;
  const f = Math.sqrt(m2 / found.totalM2);
  const r = found.candidate.result;
  const pt = <P extends { x: number; y: number }>(p: P): P => ({ ...p, x: p.x * f, y: p.y * f });
  const line = <L extends { x1: number; y1: number; x2: number; y2: number }>(l: L): L => ({ ...l, x1: l.x1 * f, y1: l.y1 * f, x2: l.x2 * f, y2: l.y2 * f });
  // What each thing is, as the import names it at the size it was read in (vectorImport.ts asks the same way).
  const k = found.candidate.mmPerUnit;
  const names = nameRooms(r.rooms, found.labels, k, roomName).map((n, i) => (r.rooms[i].kind !== 'balcony' && n === roomName(i + 1) ? undefined : n));
  const kinds = classifyFixtures(r.fixtures, names, found.labels.map((l) => ({ text: l.text, x: l.x * k, y: l.y * k })));
  const drawn = r.drawn;
  const inkBand = r.inkBand;
  return {
    ...found,
    candidate: {
      ...found.candidate,
      mmPerUnit: k * f,
      totalM2: found.candidate.totalM2 * f * f,
      result: {
        ...r,
        doors: r.doors.map((d) => ({ ...line(d), ...(d.swing ? { swing: { hinge: pt(d.swing.hinge), leaf: pt(d.swing.leaf) } } : {}) })),
        passages: r.passages.map(line),
        rooms: r.rooms.map((room) => ({ ...room, points: room.points.map(pt), areaMm2: room.areaMm2 * f * f })),
        fixtures: r.fixtures.map((fx, i) => ({
          ...pt(fx),
          ...(fx.bowl ? { bowl: pt(fx.bowl) } : {}),
          w: fx.w * f,
          h: fx.h * f,
          ...(fx.part ? { part: { ...fx.part, across: fx.part.across * f, along: fx.part.along * f } } : {}),
          readAs: fx.readAs ?? kinds[i],
        })),
        windows: r.windows?.map((w) => ({ ...line(w), ...('thicknessMm' in w ? { thicknessMm: (w as { thicknessMm: number }).thicknessMm * f } : {}) })),
        // The picture is asked where it was read: a point at the new size is the same place on the sheet.
        ...(drawn ? { drawn: (p: { x: number; y: number }, along?: { x: number; y: number }) => drawn({ x: p.x / f, y: p.y / f }, along) } : {}),
        ...(inkBand ? { inkBand: (w: Parameters<InkBandProbe>[0], holes?: Parameters<InkBandProbe>[1]) => scaleBand(inkBand({ x1: w.x1 / f, y1: w.y1 / f, x2: w.x2 / f, y2: w.y2 / f, thicknessMm: w.thicknessMm / f }, holes?.map((h) => ({ t: h.t, widthMm: h.widthMm / f }))), f) } : {}),
      },
    },
    scaleSource: 'totalArea',
    totalM2: m2,
    withTotalM2: (next: number) => atArea(found, next, roomName),
  };
}

/** read-plan-names' MAX_THINGS (supabase/functions/_shared/planThings.ts): cut-outs per call. */
const THINGS_PER_CALL = 40;

/** A box the model is asked about: drawn in the thin pen, not a building part or a black hob block. */
const askable = (f: Fixture) => !!f.picture && !f.part && !f.solid;

/** The picture's boxes sorted again with what the vision model calls each, from a cut-out around it. */
async function withThings(img: Decoded, found: PictureCandidate): Promise<PictureCandidate> {
  const sorting = found.sorting;
  const k = found.candidate.mmPerUnit;
  if (!sorting) return found;
  const asked = sorting.all.map((f, i) => (askable(f) && sorting.furnished[i] ? i : -1)).filter((i) => i >= 0);
  if (!asked.length) return found;
  const crops = await Promise.all(asked.map((i) => {
    const f = sorting.all[i];
    return cropPng(img, { x: f.x / k, y: f.y / k, w: f.w / k, h: f.h / k });
  }));
  if (crops.some((c) => !c)) return found;
  // read-plan-names takes at most THINGS_PER_CALL cut-outs: a furnished plan is asked in batches, and a batch that
  // fails leaves its boxes to the size guess instead of the whole plan.
  const batches: string[][] = [];
  for (let n = 0; n < crops.length; n += THINGS_PER_CALL) batches.push(crops.slice(n, n + THINGS_PER_CALL) as string[]);
  const read = await Promise.all(batches.map((b) => readThingsOnPicture(b)));
  if (read.every((r) => !r)) return found;
  const answers = read.flatMap((r, b) => r ?? batches[b].map(() => null));
  const words: (string | null)[] = sorting.all.map(() => null);
  asked.forEach((i, n) => { words[i] = answers[n] ?? null; });
  return { ...found, candidate: { ...found.candidate, result: { ...found.candidate.result, fixtures: sortThings(sorting, words) } } };
}

/** One cut-out as a base64 PNG. */
async function cropPng(img: Decoded, box: { x: number; y: number; w: number; h: number }): Promise<string | null> {
  const c = thingCrop(img, box);
  const canvas = document.createElement('canvas');
  canvas.width = c.width;
  canvas.height = c.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const rgba = new ImageData(c.width, c.height);
  for (let i = 0, j = 0; i < c.data.length; i += 3, j += 4) {
    rgba.data[j] = c.data[i];
    rgba.data[j + 1] = c.data[i + 1];
    rgba.data[j + 2] = c.data[i + 2];
    rgba.data[j + 3] = 255;
  }
  ctx.putImageData(rgba, 0, 0);
  const url = canvas.toDataURL('image/png');
  return url.slice(url.indexOf(',') + 1);
}

/** The doors and windows the vision model sees on the picture, in its pixels; null when not read. */
async function openingsOf(img: Decoded): Promise<AskedOpenings | null> {
  const png = await new Promise<Blob | null>((resolve) => img.canvas.toBlob(resolve, 'image/png'));
  return png ? readOpeningsOnPicture(png, { width: img.width, height: img.height }) : null;
}

/** The room names the vision model reads on the picture, where they sit in the decoded picture's pixels. */
async function namesOf(img: Decoded): Promise<RoomLabel[] | null> {
  const png = await new Promise<Blob | null>((resolve) => img.canvas.toBlob(resolve, 'image/png'));
  if (!png) return null;
  return readNamesOnPicture(png, { width: img.width, height: img.height });
}

/**
 * Only the names on a picture, for a folder import that files the plan now and reads its rooms when the
 * planner opens it. Throws when the reading fails (offline, too many reads this hour).
 */
export async function readNamesOfPicture(file: Blob): Promise<string[]> {
  const img = await decode(file, PICTURE_MAX_SIDE);
  const labels = img ? await namesOf(img) : null;
  return seedsFromTexts(labels ?? [], img?.width ?? 0, img?.height ?? 0, { listed: true }).map((s) => s.name);
}

/**
 * The reader's rooms (`plan.rooms`, in the labels' numbering) to the picture's rooms, which leave out
 * nameless areas outside the plan: matched by outline, -1 when the room was left out.
 */
function planRoomToRoom(picture: PicturePlan, planRoom: number): number {
  const r = picture.plan.rooms[planRoom];
  if (!r) return -1;
  const k = picture.scale.mmPerPx;
  return picture.rooms.findIndex((q) => q.name === r.name && q.unnamed === r.unnamed && Math.abs(q.points[0].x - r.points[0].x * k) < 1 && Math.abs(q.points[0].y - r.points[0].y * k) < 1);
}

type Furnish = (rooms: { points: { x: number; y: number }[]; areaMm2: number; name?: string }[], doorsMm: { x1: number; y1: number; x2: number; y2: number }[], k: number) => ScaleCandidate['result']['fixtures'];

/** The vision model's doors and windows on a picture, as pixel boxes. */
type AskedOpenings = { doors: OpeningBox[]; windows: OpeningBox[] };

/**
 * A picture's reading as an import candidate in its pixel units; null when it is no home's. `codes`: what the
 * picture writes in its furnishings (G, K/F), in its pixels; each names the box it stands in.
 */
function candidateOf(img: Decoded, picture: PicturePlan, seeds: PictureSeed[], pxPerPt: number, furnish: Furnish, asked: AskedOpenings | null = null, thinPen = false, codes: RoomLabel[] = []): PictureCandidate | null {
  if (!picture.rooms.length) return null;
  const k = picture.scale.mmPerPx;
  const line = (l: { x1: number; y1: number; x2: number; y2: number }) => ({ x1: l.x1 * k, y1: l.y1 * k, x2: l.x2 * k, y2: l.y2 * k });
  let rooms = picture.rooms.map((r) => ({
    points: r.points,
    areaMm2: r.m2 * 1e6,
    ...(r.unnamed ? {} : { name: r.name }),
    ...(roomTypeFromName(r.name) === 'balcony' ? { kind: 'balcony' as const } : {}),
  }));
  // The furnishings drawn in the thin pen (pictureFixtures.ts), and what the caller adds (a chimney).
  const gray = thinPen ? toGray(img) : null;
  const drawnPx = gray ? drawnLines(gray, otsu(gray)) : null;
  // Only on a broker's picture, where the rooms grew under them; a PDF page brings its own from its line work.
  const furnishings = !drawnPx ? [] : pictureFixtures(drawnPx, picture.plan.labels, img.width, img.height, k, roomSizes(picture.plan.labels, picture.plan.rooms.length))
    .map((f) => ({ ...f, room: planRoomToRoom(picture, f.room) }))
    .filter((f) => f.room >= 0);
  let fixtures = [...furnish(rooms, picture.plan.doors.map(line), k), ...furnishings];
  let windows = picture.plan.windows.map((w) => ({ ...line(w), thicknessMm: w.thickness * k }));
  // The geometry's doors and openings: a doorway into a room that closes is its door, else an opening in the wall.
  const split = splitDoorways(picture.plan.doors, picture.plan.rooms, line, k);
  const geometryPassages = picture.plan.passages.map(line);
  let { doors, passages } = chooseDoors(0, [], split.doors, geometryPassages, split.doorways);
  // Every way in the geometry saw, but the necks rooms were cut at (a leak's cut is no door into the piece).
  const geometryWays = [...picture.plan.doors, ...picture.plan.passages].filter((l) => !l.neck).map(line);
  // A door the reader closed (its swing drawn) stands in wall the picture may leave white too.
  const shut = picture.plan.shut.map((w) => ({ ...line(w), thicknessMm: w.thickness * k }));
  if (asked) {
    // The model's windows snapped to the walls these rooms give (held-out 19 okt: near the facit on 10 of 12
    // pictures against 3, Killinge unchanged).
    const outlines = rooms.map((r) => r.points);
    const { walls } = toPlanWalls([], doors, passages, outlines, fixtures, [], 300, outlines.filter((_, i) => rooms[i].kind === 'balcony'), drawnOrGlass(drawnAt(img, k), [...windows, ...shut]), windows, inkBandProbe(img, k));
    const glass = snapOpenings(asked.windows, walls, k, 'window');
    if (glass.length) windows = glass;
    // Its doors when it sees at least three (held-out 20 okt: ±1 on 7 of 12 against 2; Killinge, where it sees 1/2/0, keeps the geometry's).
    ({ doors, passages } = chooseDoors(asked.doors.length, snapOpenings(asked.doors, walls, k, 'door'), split.doors, geometryPassages, split.doorways));
  }
  // Every home has a way in (entrance.ts): with none found, the hall's one door-wide window is the front door. The
  // wall still runs on across it (`shut`), and the door is set in it.
  const entrance = entranceAmongWindows(windows, [...doors, ...passages], rooms);
  if (entrance >= 0) {
    const door = windows[entrance];
    windows = windows.filter((_, i) => i !== entrance);
    shut.push(door);
    doors = [...doors, door];
  }
  // A nameless area no door, passage or window of its own leads into is no room (beslut C 20 okt: ho04's yard
  // inside the sheet's frame; ho12's stair well has only its windows).
  const kept = reachedRooms(picture.rooms, [...doors, ...passages, ...geometryWays], windows);
  rooms = rooms.filter((_, i) => kept[i]);
  // A fixture names its room by index: renumbered with the rooms kept, gone with a room dropped.
  const renumber = kept.reduce<number[]>((acc, keep, i) => (acc.push(keep ? acc.filter((v) => v >= 0).length : -1), acc), []);
  fixtures = fixtures.map((f) => ({ ...f, room: renumber[f.room] ?? -1 })).filter((f) => f.room >= 0);
  // Only what the outline says it is: a picture draws beds, sofas and tables too, and a dozen
  // nameless boxes on the plan are noise, not a start (Treor's counter, sink, K/F and wardrobe stay).
  const codesMm = codes.map((c) => ({ text: c.text, x: c.x * k, y: c.y * k }));
  fixtures = [...fixtures, ...looseCodeFixtures(codesMm, fixtures, rooms)];
  // A nameless area (a stair hall: its treads are boxes too) and a balcony get none of the thin pen's.
  const furnishedRoom = (f: { room: number; picture?: boolean }) => !f.picture || (!!rooms[f.room]?.name && rooms[f.room]?.kind !== 'balcony');
  const sorting: Sorting = { all: fixtures, names: rooms.map((r) => r.name), codesMm, furnished: fixtures.map(furnishedRoom) };
  fixtures = sortThings(sorting);
  const indoor = picture.rooms.filter((r, i) => kept[i] && roomTypeFromName(r.name) !== 'balcony');
  if (!indoor.length || median(indoor.map((r) => r.m2)) < MIN_MEDIAN_ROOM_M2) return null;
  const totalM2 = indoor.reduce((s, r) => s + r.m2, 0);
  return {
    candidate: {
      scale: 0,
      mmPerUnit: k,
      result: {
        walls: [],
        doors,
        passages,
        rooms,
        fixtures,
        bodies: [],
        // The windows the reader closed are wall the picture draws in white: the wall runs on straight
        // across them and the window is set in it, never read as an undrawn gap (an entrance).
        drawn: drawnOrGlass(drawnAt(img, k), [...windows, ...shut]),
        // Each wall as thick as its drawn band, and on it (beslut 13 dec § 7).
        inkBand: inkBandProbe(img, k),
        windows,
        // A picture's doors are where two grown rooms met, a hand's width off the wall (as the eval reads them).
        doorReachMm: 300,
      },
      plausibleRooms: rooms.length,
      plausibleDoors: doors.length,
      totalM2,
      plausibleTotal: true,
      moduleHits: 0,
      moduleSides: 0,
    },
    ...(thinPen ? { sorting } : {}),
    labels: [...seeds.map((s) => ({ text: s.name, x: s.x, y: s.y })), ...codes],
    pxPerPt,
    sheet: { width: img.width, height: img.height },
    scaleSource: picture.scale.source,
    names: picture.rooms.filter((r) => !r.unnamed).map((r) => r.name),
    totalM2,
    indoorRooms: indoor.length,
    namedIndoor: indoor.filter((r) => !r.unnamed).length,
    roomMisses: roomAreaMisses(
      // Each room's own written area: three "Sovrum" with three sizes are three rooms, not one name.
      indoor.filter((r) => !r.unnamed).map((r) => ({ foundM2: r.m2, writtenM2: r.writtenM2 })),
    ),
  };
}
