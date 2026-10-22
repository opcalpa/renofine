/**
 * Read a folder of drawings far enough to say what each sheet is and what it
 * adds (BACKLOG drawings-folder-builds-the-twin), before anything is laid in.
 * The sorting is `lib/vectorPlan/sheetRole.ts`; this is the browser's reading
 * for it, with the import's own readers:
 *
 * - every PDF's first page, its wall views at the elevation scale;
 * - a sheet with fewer than two views is read as a plan: at every scale for
 *   the first plan of the set, then at that scale only (the sheets of one set
 *   share their scale), back to every scale when that gives no rooms;
 * - the base is picked, and each sheet compared with it (or with the plan you
 *   have): how well its walls land there, which rooms get its floor, how many
 *   lamps, sockets and switches it carries.
 *
 * Each sheet then goes in through "Ladda upp en ritning" as today, one at a
 * time, in the order the sort gives.
 */
import { readVectorPage, type VectorPage } from '@/lib/vectorPlan/readPdfPage';
import { evaluateScales } from '@/lib/vectorPlan/evaluateScales';
import { scalesFromText } from '@/lib/vectorPlan/scaleText';
import { scalesToTry, suggestScale, type ScaleCandidate } from '@/lib/vectorPlan/scale';
import { mainPlanOnly } from '@/lib/vectorPlan/mainPlan';
import { registerSheet, type Line } from '@/lib/vectorPlan/register';
import { landFloorLayer } from '@/lib/vectorPlan/floorLayer';
import { AGREE_FIT, agreement, MIN_LINES, pickBase, sortSheets, titleBlockMarks, type SheetAdds, type SheetReading, type SortedSheet } from '@/lib/vectorPlan/sheetRole';
import type { FloorMapShape } from '../types';
import { sheetViews } from '../elevation/elevationImport';
import { readSheetElectrical } from './electricalImport';
import { worldToMm } from './core/units';

/** One file of the folder, as handed in. */
export interface FolderFile {
  name: string;
  isPdf: boolean;
  /** When the file was last changed (ms), when the browser knows. */
  modified?: number;
  bytes: () => Promise<Uint8Array>;
}

export interface FolderReading {
  sheets: SortedSheet[];
  /** The base's room count, for "golv i 9 av 9 rum". */
  baseRooms: number;
  /** The plan already held walls: the folder was judged against it, and has no base of its own. */
  ontoPlan: boolean;
}

interface Read {
  page: VectorPage | null;
  candidate: ScaleCandidate | null;
  reading: SheetReading;
}

const planWallsMm = (shapes: FloorMapShape[]): Line[] =>
  shapes
    .filter((s) => s.type === 'wall')
    .map((s) => {
      const c = s.coordinates as { x1: number; y1: number; x2: number; y2: number };
      return { x1: worldToMm(c.x1), y1: worldToMm(c.y1), x2: worldToMm(c.x2), y2: worldToMm(c.y2) };
    });

const planRoomsMm = (shapes: FloorMapShape[]) =>
  shapes
    .filter((s) => s.type === 'room' && (s.coordinates as { points?: unknown[] }).points?.length)
    .map((s) => ({ points: (s.coordinates as { points: { x: number; y: number }[] }).points.map((p) => ({ x: worldToMm(p.x), y: worldToMm(p.y) })) }));

/** Read and sort the folder. `planShapes`: what the current plan holds; `onProgress` says which file is being read. */
export async function readFolder(
  files: FolderFile[],
  planShapes: FloorMapShape[],
  onProgress: (done: number, total: number, name: string) => void,
  cancelled: () => boolean,
): Promise<FolderReading | null> {
  const reads: Read[] = [];
  let setScale: number | null = null;
  for (const [i, file] of files.entries()) {
    if (cancelled()) return null;
    onProgress(i, files.length, file.name);
    const empty: SheetReading = { name: file.name, modified: file.modified, picture: !file.isPdf, lines: 0, words: 0, views: 0, rooms: 0, walls: [], floorAreas: 0, elSymbols: 0 };
    if (!file.isPdf) {
      reads.push({ page: null, candidate: null, reading: empty });
      continue;
    }
    const page = await readVectorPage(await file.bytes(), 1).catch(() => null);
    if (!page) {
      reads.push({ page: null, candidate: null, reading: empty });
      continue;
    }
    const lines = page.lines.segments.length;
    const views = lines >= MIN_LINES ? (sheetViews(page.lines, page.floor)?.views.length ?? 0) : 0;
    let candidate: ScaleCandidate | null = null;
    if (lines >= MIN_LINES && views < 2) {
      const written = scalesFromText(page.labels.map((l) => l.text));
      const at = async (scales: number[]) => {
        const found = await evaluateScales(page.lines, scales, () => {}).promise.catch(() => [] as ScaleCandidate[]);
        return suggestScale(found, written);
      };
      candidate = setScale ? await at([setScale]) : null;
      if (!candidate || candidate.plausibleRooms < 3) candidate = await at(scalesToTry(written));
      if (candidate && candidate.plausibleRooms >= 3) setScale ??= candidate.scale;
    }
    const result = candidate ? mainPlanOnly(candidate.result) : null;
    reads.push({
      page,
      candidate: candidate && result ? { ...candidate, result } : null,
      reading: {
        ...empty,
        lines,
        words: page.labels.length,
        views,
        rooms: candidate?.plausibleRooms ?? 0,
        walls: result?.walls ?? [],
        floorAreas: page.floor.areas.length,
        titleMarks: titleBlockMarks(page.lines),
        elSymbols: result ? readSheetElectrical(page.lines, result.walls, candidate!.mmPerUnit).symbols.length : 0,
      },
    });
  }
  onProgress(files.length, files.length, '');
  const readings = reads.map((r) => r.reading);
  // Onto the plan you have only when a sheet is that home: the demo's flat, or another home drawn here,
  // makes the folder a home of its own, with its own base (laid beside, as one drawing would be).
  const drawnWalls = planWallsMm(planShapes);
  const ontoPlan = drawnWalls.length > 0 && readings.some((r) => r.walls.length > 0 && r.views < 2 && agreement(r.walls, drawnWalls) >= AGREE_FIT);
  const base = ontoPlan ? null : pickBase(readings);
  const against = ontoPlan ? drawnWalls : base !== null ? readings[base].walls : [];
  const rooms = ontoPlan ? planRoomsMm(planShapes) : base !== null ? (reads[base].candidate?.result.rooms ?? []) : [];
  const fits = reads.map((r, i) => (i === base || !r.reading.walls.length || !against.length ? null : agreement(r.reading.walls, against)));
  const adds = reads.map((r, i): SheetAdds | null => {
    if (i === base || !r.candidate || !r.page || !against.length) return null;
    const reg = registerSheet(r.reading.walls, against);
    const inSheet = reg ? rooms.map((room) => ({ points: room.points.map((p) => ({ x: p.x - reg.dx, y: p.y - reg.dy })) })) : [];
    const floors = reg && r.page.floor.areas.length ? landFloorLayer(r.page.floor.areas, r.page.floor.grid, inSheet, r.candidate.mmPerUnit, r.page.labels) : [];
    return { floorRooms: floors.filter((f) => f.floor).length, elSymbols: r.reading.elSymbols };
  });
  return {
    // Wall views hang on the walls of the plan you have, also when no sheet of the folder is that plan
    // (blind review 22 okt: the kitchen's and bathroom's views dropped onto a plan were "ingen plan").
    sheets: sortSheets(readings, base, fits, adds, ontoPlan || base !== null || drawnWalls.length > 0),
    baseRooms: rooms.length,
    ontoPlan,
  };
}
