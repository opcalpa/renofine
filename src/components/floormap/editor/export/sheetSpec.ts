/**
 * Which views and legend each sheet carries, and the sheet built from them:
 *
 * - Planritning, Golv, El & tak: the whole plan as that sheet shows it.
 * - Rumsblad: one room, Jossi's Bathroom sheet: every wall view in a row,
 *   the room's plan with its lengths and its ceiling plan under them.
 * - Bänkskivans kaplista: the pieces to order.
 *
 * Pure: shapes in, a page of items out.
 */

import type { TFunction } from 'i18next';
import type { FloorMapShape } from '../../types';
import { getObjectDef } from '../objects/objectModel';
import { floorLegendRows } from '../../utils/floorLegend';
import { zoneAsFloor } from '../../utils/floorZones';
import { traceSymbol } from '../render/ElectricalSymbol';
import { buildPlanView } from './planView';
import { buildWallViews } from './wallView';
import { buildCutListView, planCutLists } from './cutListView';
import { PathRecorder } from './drawing';
import { composeSheet, fittingScale, type LegendRow, type PaperSize, type SheetPage, type TitleBlockFields, type ViewBlock } from './sheetLayout';

export type DrawingSheetKind = 'plan' | 'floor' | 'electrical' | 'room' | 'worktop';

export interface DrawingSheetChoice {
  kind: DrawingSheetKind;
  /** The room sheet's room. */
  roomId?: string;
}

export interface DrawingSheetInput extends DrawingSheetChoice {
  shapes: FloorMapShape[];
  planId: string | null;
  pxPerMm: number;
  paper: PaperSize;
  /** A fixed scale, or null for the most detailed that fits. */
  scale: number | null;
  /** Everything but the sheet's name, which is the sheet's own. */
  title: Omit<TitleBlockFields, 'sheetName'>;
  t: TFunction;
}

const COMPASS: Record<string, [string, string]> = {
  north: ['drawingSheet.compass.north', 'norr'],
  east: ['drawingSheet.compass.east', 'öster'],
  south: ['drawingSheet.compass.south', 'söder'],
  west: ['drawingSheet.compass.west', 'väster'],
};

export const roomsOnPlan = (shapes: FloorMapShape[], planId: string | null) =>
  shapes.filter((s) => s.type === 'room' && !s.metadata?.isUnifiedObject && (!planId || !s.planId || s.planId === planId) && !!s.name);

/** The sheet's name in the title block and the picker. */
export function sheetName(choice: DrawingSheetChoice, shapes: FloorMapShape[], t: TFunction): string {
  switch (choice.kind) {
    case 'plan':
      return t('sheets.plan', 'Planritning');
    case 'floor':
      return t('sheets.floor', 'Golv');
    case 'electrical':
      return t('sheets.electrical', 'El & tak');
    case 'worktop':
      return t('drawingSheet.worktopSheet', 'Bänkskivans kaplista');
    case 'room': {
      const room = shapes.find((s) => s.id === choice.roomId);
      return t('drawingSheet.roomSheetOf', 'Rumsblad {{room}}', { room: room?.name ?? '' }).trim();
    }
  }
}

function views(input: DrawingSheetInput, scale: number): ViewBlock[] {
  const { shapes, planId, pxPerMm, t } = input;
  const base = { shapes, planId, pxPerMm, scale, t };
  switch (input.kind) {
    case 'plan':
    case 'floor':
    case 'electrical': {
      const v = buildPlanView({ ...base, mode: input.kind });
      return [{ title: sheetName(input, shapes, t), ...v }];
    }
    case 'room': {
      const room = shapes.find((s) => s.id === input.roomId);
      if (!room) return [];
      const walls = buildWallViews({ room, shapes, pxPerMm, scale, t });
      const plan = buildPlanView({ ...base, mode: 'all', roomId: room.id, dimensions: true });
      const ceiling = buildPlanView({ ...base, mode: 'electrical', roomId: room.id });
      return [
        ...walls.map((w) => ({
          title: t('drawingSheet.wallViewTitle', 'Vägg {{letter}} · {{facing}}', { letter: w.letter, facing: t(...COMPASS[w.facing]) }),
          items: w.items,
          bounds: w.bounds,
        })),
        { title: t('drawingSheet.planTitle', 'Plan'), ...plan, newRow: true },
        { title: t('drawingSheet.ceilingTitle', 'Takplan, el och belysning'), ...ceiling },
      ];
    }
    case 'worktop': {
      const groups = planCutLists(shapes, planId, pxPerMm);
      if (!groups.length) return [];
      return [{ title: t('drawingSheet.worktopSheet', 'Bänkskivans kaplista'), ...buildCutListView(groups, scale, t) }];
    }
  }
}

function legend(input: DrawingSheetInput): LegendRow[] {
  const { shapes, planId, t } = input;
  const rooms = roomsOnPlan(shapes, planId).filter((r) => input.kind !== 'room' || r.id === input.roomId);
  const out: LegendRow[] = [];
  if (input.kind === 'floor' || input.kind === 'room') {
    const floors = rooms.flatMap((r) => [r, ...(r.floorZones ?? []).map((z) => ({ ...r, ...zoneAsFloor(z), id: z.id }) as FloorMapShape)]);
    for (const row of floorLegendRows(floors)) {
      const material = row.materialLabel ? t(row.materialLabel.key, row.materialLabel.fallback) : row.material;
      const state = row.stateLabel ? t(row.stateLabel.key, row.stateLabel.fallback) : null;
      const label = [material, state?.toLocaleLowerCase('sv-SE')].filter(Boolean).join(', ');
      if (label) out.push({ kind: 'swatch', fill: row.look.fill ?? row.tint ?? '#f3f4f6', label });
    }
    if (floors.some((f) => f.floorHeating)) out.push({ kind: 'dashed', label: t('drawingSheet.legendHeating', 'Golvvärme') });
    if (input.kind === 'floor') out.push({ kind: 'dashed', label: t('drawingSheet.legendUnderFloor', 'Skåp och vitvaror: golvet går under') });
  }
  if (input.kind === 'electrical' || input.kind === 'room') {
    const inRoom = input.kind === 'room' ? new Set(rooms.map((r) => r.id)) : null;
    const counts = new Map<string, { label: string; segs: PathRecorder['segs']; n: number; dashed: boolean }>();
    for (const s of shapes) {
      if (planId && s.planId && s.planId !== planId) continue;
      const def = getObjectDef(s);
      if (!def?.electrical) continue;
      if (inRoom && !objectInRooms(s, rooms)) continue;
      const row = counts.get(def.id);
      if (row) {
        row.n++;
        continue;
      }
      const rec = new PathRecorder();
      const S = 4.2;
      traceSymbol(rec as unknown as CanvasRenderingContext2D, def.electrical, S, def.wallBehavior.attachesToWall ? -S / 2 : 0, 7, 1200);
      counts.set(def.id, { label: t(def.nameKey, def.name), segs: rec.segs, n: 1, dashed: def.electrical.symbol === 'lamp' });
    }
    for (const r of counts.values()) out.push({ kind: 'symbol', segs: r.segs, dashed: r.dashed, label: `${r.n} ${r.label}` });
  }
  return out;
}

function objectInRooms(s: FloorMapShape, rooms: FloorMapShape[]): boolean {
  const x = Number(s.metadata?.placementX), y = Number(s.metadata?.placementY);
  return rooms.some((r) => {
    const pts = (r.coordinates as { points?: { x: number; y: number }[] }).points ?? [];
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c;
    }
    return c;
  });
}

/** The scales a sheet is offered in: a room in 1:20 first, a whole plan in 1:50. */
export const scalesFor = (kind: DrawingSheetKind): number[] => (kind === 'room' || kind === 'worktop' ? [20, 50, 100] : [50, 100, 20]);

export function buildDrawingSheet(input: DrawingSheetInput): SheetPage & { empty: boolean } {
  const { t } = input;
  const name = sheetName(input, input.shapes, t);
  const words = {
    notesTitle: t('drawingSheet.notesTitle', 'Noter'),
    legendTitle: t('drawingSheet.legendTitle', 'Teckenförklaring'),
    project: t('drawingSheet.project', 'Projekt'),
    address: t('drawingSheet.address', 'Adress'),
    drawnBy: t('drawingSheet.drawnBy', 'Ritad av'),
    date: t('drawingSheet.date', 'Datum'),
    rev: t('drawingSheet.rev', 'Rev'),
    scale: t('drawingSheet.scale', 'Skala'),
    sheet: t('drawingSheet.sheet', 'Blad'),
    north: t('drawingSheet.north', 'N'),
    metres: (n: number) => `${n.toLocaleString('sv-SE')} m`,
  };
  const notes = [
    t('drawingSheet.noteMm', 'Alla mått i millimeter.'),
    t('drawingSheet.noteVerify', 'Alla mått kontrolleras på plats.'),
    t('drawingSheet.noteDeviations', 'Avvikelser stäms av med den som ritat.'),
  ];
  const rows = legend(input);
  let empty = false;
  const build = (scale: number) => {
    const v = views(input, scale);
    empty = v.length === 0;
    return composeSheet({ paper: input.paper, scale, views: v, title: { ...input.title, sheetName: name }, notes, legend: rows, words });
  };
  const page = input.scale ? build(input.scale) : fittingScale(build, scalesFor(input.kind));
  return { ...page, empty };
}
