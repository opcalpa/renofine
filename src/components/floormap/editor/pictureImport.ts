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
import type { RoomLabel } from '@/lib/vectorPlan/labels';
import type { ScaleCandidate } from '@/lib/vectorPlan/scale';
import { scalesFromText } from '@/lib/vectorPlan/scaleText';
import { readPicturePlan, seedsFromTexts, totalM2FromTexts, type ScaleSource } from '@/lib/rasterPlan/picturePlan';
import { roomTypeFromName } from '../utils/roomType';
import { drawnAt } from '@/lib/rasterPlan/drawn';
import { roomAreaMisses } from '@/lib/vectorPlan/importConfidence';
import { fixturesInRooms } from '@/lib/vectorPlan/rooms';
import { classifyFixtures } from '@/lib/vectorPlan/fixtures';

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

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

export interface PictureCandidate {
  candidate: ScaleCandidate;
  /** The room names as labels, in the candidate's (pixel) units. */
  labels: RoomLabel[];
  /** Pixels per PDF point: the underlay's size in the candidate's units. */
  pxPerPt: number;
  scaleSource: ScaleSource;
  names: string[];
  totalM2: number;
  /** Indoor rooms, and how many of them grew from a name on the sheet: the import's confidence. */
  indoorRooms: number;
  namedIndoor: number;
  /** Named rooms far from the area written in them on the sheet. */
  roomMisses: number;
}

async function decode(file: File): Promise<{ width: number; height: number; data: Uint8ClampedArray } | null> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(bitmap, 0, 0);
  const { data } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
  return { width: bitmap.width, height: bitmap.height, data };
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
  if (!picture.rooms.length) return null;
  const k = picture.scale.mmPerPx;
  const line = (l: { x1: number; y1: number; x2: number; y2: number }) => ({ x1: l.x1 * k, y1: l.y1 * k, x2: l.x2 * k, y2: l.y2 * k });
  const rooms = picture.rooms.map((r) => ({
    points: r.points,
    areaMm2: r.m2 * 1e6,
    ...(r.unnamed ? {} : { name: r.name }),
    ...(roomTypeFromName(r.name) === 'balcony' ? { kind: 'balcony' as const } : {}),
  }));
  // The furnishings are still lines in the PDF (the rooms just did not close in them). In the picture's
  // mm: a point is pxPerPt pixels, a pixel k mm. Only what is recognised comes in; an unknown box on a
  // reading this unsure is a sofa or a table as often as anything to build.
  const doorsMm = picture.plan.doors.map(line);
  const found = fixturesInRooms(page.lines.segments, page.lines.arcs, k * pxPerPt, page.lines, rooms, doorsMm);
  const roomNames = picture.rooms.map((r) => (r.unnamed ? undefined : r.name));
  const seedTexts = seeds.map((s) => ({ text: s.name, x: s.x * k, y: s.y * k }));
  const kinds = classifyFixtures(found, roomNames, seedTexts);
  const fixtures = found.filter((_, i) => kinds[i].kind !== 'object');
  const indoor = picture.rooms.filter((r) => roomTypeFromName(r.name) !== 'balcony');
  if (!indoor.length || median(indoor.map((r) => r.m2)) < MIN_MEDIAN_ROOM_M2) return null;
  const totalM2 = indoor.reduce((s, r) => s + r.m2, 0);
  return {
    candidate: {
      scale: 0,
      mmPerUnit: k,
      result: {
        walls: [],
        doors: picture.plan.doors.map(line),
        passages: picture.plan.passages.map(line),
        rooms,
        fixtures,
        bodies: [],
        drawn: drawnAt(img, k),
      },
      plausibleRooms: rooms.length,
      plausibleDoors: picture.plan.doors.length,
      totalM2,
      plausibleTotal: true,
      moduleHits: 0,
      moduleSides: 0,
    },
    labels: seeds.map((s) => ({ text: s.name, x: s.x, y: s.y })),
    pxPerPt,
    scaleSource: picture.scale.source,
    names: picture.rooms.filter((r) => !r.unnamed).map((r) => r.name),
    totalM2,
    indoorRooms: indoor.length,
    namedIndoor: indoor.filter((r) => !r.unnamed).length,
    roomMisses: roomAreaMisses(
      indoor.filter((r) => !r.unnamed).map((r) => ({ foundM2: r.m2, writtenM2: picture.seeds.find((s) => s.name === r.name)?.writtenM2 })),
    ),
  };
}
