/**
 * Artiklar (takeoff-from-the-drawing steg 3): what a room's drawing asks a firm to price, one line
 * per thing it sells. Work by the unit it is priced in (floor, tiles and paint per m², skirting,
 * plinth and worktop per m), then every object sort by the piece. The firm's own price per line
 * comes from its price list (`lib/priceListCore`); this file only says what and how much.
 *
 * Tiles and paint split each wall face at the height of its lower band ("Kakel 2 050 mm" in
 * Väggdetaljer): the band's share of the face's net area is the band's material, the rest is
 * paint. Openings and what stands against the wall are taken off in the same share, an estimate
 * a builder reads the same way.
 *
 * Pure: shapes and the counter's results in, lines out.
 */

import type { FloorMapShape, WallSideFinish } from '../../types';
import type { PriceKind, PriceUnit } from '@/lib/priceListCore';
import type { RoomTakeoff } from './roomTakeoff';
import type { WorktopTakeoff } from './worktopTakeoff';
import { sideFinish } from '../geometry/wallSides';

export interface ArticleWant {
  kind: PriceKind;
  key: string;
  /** i18n key and Swedish fallback for the line's name. */
  nameKey: string;
  name: string;
  quantity: number;
  unit: PriceUnit;
  /** What the quantity covers, said after the name ("till 2 050 mm", "väggen ovanför kaklet"); never in the price list's title. */
  detail?: { key: string; fallback: string; vars?: Record<string, string | number>; band?: { key: string; fallback: string } };
}

type BandMaterial = NonNullable<WallSideFinish['lower']>['material'];

/** The lower band's material → the work it is priced as. Concrete is left as it is: no line. */
const BAND_WORK: Partial<Record<BandMaterial, { key: string; nameKey: string; name: string }>> = {
  tile: { key: 'tile_sqm', nameKey: 'articles.tile', name: 'Kakel' },
  mosaic: { key: 'tile_sqm', nameKey: 'articles.tile', name: 'Kakel' },
  stone: { key: 'stone_sqm', nameKey: 'articles.stone', name: 'Natursten' },
  panel: { key: 'panel_sqm', nameKey: 'articles.panel', name: 'Panel' },
};

const round2 = (v: number) => Math.round(v * 100) / 100;

const mm = (v: number) => Math.round(v).toLocaleString('sv-SE');

/** "till 2 050 mm", or "till 1 200–2 050 mm" when the room's bands stop at different heights. */
function bandHeight(lowMm: number, highMm: number): ArticleWant['detail'] {
  return Math.round(lowMm) === Math.round(highMm)
    ? { key: 'articles.bandTo', fallback: 'till {{h}} mm', vars: { h: mm(highMm) } }
    : { key: 'articles.bandToRange', fallback: 'till {{low}}–{{high}} mm', vars: { low: mm(lowMm), high: mm(highMm) } };
}

export function roomArticleWants(takeoff: RoomTakeoff, shapes: FloorMapShape[], kitchen: WorktopTakeoff | null): ArticleWant[] {
  const walls = new Map(shapes.filter((s) => s.type === 'wall').map((w) => [w.id, w]));
  let paint = 0;
  const bands = new Map<string, { nameKey: string; name: string; sqm: number; lowMm: number; highMm: number }>();
  for (const face of takeoff.faces) {
    const wall = walls.get(face.wallId);
    const lower = wall ? sideFinish(wall, face.side, takeoff.roomId)?.lower : undefined;
    const share = lower && face.heightMm > 0 ? Math.min(1, Math.max(0, lower.heightMM / face.heightMm)) : 0;
    const bandSqm = face.netSqm * share;
    paint += face.netSqm - bandSqm;
    const work = lower ? BAND_WORK[lower.material] : undefined;
    if (!work || bandSqm <= 0) continue;
    const row = bands.get(work.key) ?? { nameKey: work.nameKey, name: work.name, sqm: 0, lowMm: Infinity, highMm: 0 };
    row.sqm += bandSqm;
    row.lowMm = Math.min(row.lowMm, lower!.heightMM);
    row.highMm = Math.max(row.highMm, lower!.heightMM);
    bands.set(work.key, row);
  }

  const lines: ArticleWant[] = [
    { kind: 'work', key: 'floor_sqm', nameKey: 'articles.floor', name: 'Golv', quantity: takeoff.floorSqm, unit: 'm2' },
    ...[...bands].map(([key, b]) => ({ kind: 'work' as const, key, nameKey: b.nameKey, name: b.name, quantity: round2(b.sqm), unit: 'm2' as const, detail: bandHeight(b.lowMm, b.highMm) })),
    {
      kind: 'work',
      key: 'paint_sqm',
      nameKey: 'articles.paint',
      name: 'Målning',
      quantity: round2(paint),
      unit: 'm2',
      // Only the walls: the ceiling is never in this line, and above a band it is what the band leaves (F804).
      detail: bands.size
        ? { key: 'articles.paintAboveBand', fallback: 'på väggen ovanför {{band}}', band: { key: [...bands.values()][0].nameKey, fallback: [...bands.values()][0].name } }
        : { key: 'articles.paintWalls', fallback: 'på väggarna, inte taket' },
    },
    {
      kind: 'work',
      key: 'skirting_m',
      nameKey: 'articles.skirting',
      name: 'Golvlist',
      quantity: takeoff.skirtingOff ? 0 : round2(takeoff.skirtingMm / 1000),
      unit: 'm',
    },
    { kind: 'work', key: 'cornice_m', nameKey: 'articles.cornice', name: 'Taklist', quantity: round2(takeoff.corniceMm / 1000), unit: 'm' },
    { kind: 'work', key: 'plinth_m', nameKey: 'articles.plinth', name: 'Sockel under skåpen', quantity: round2((kitchen?.plinthMm ?? 0) / 1000), unit: 'm' },
    { kind: 'work', key: 'worktop_m', nameKey: 'articles.worktop', name: 'Bänkskiva', quantity: round2((kitchen?.worktopMm ?? 0) / 1000), unit: 'm' },
    ...takeoff.objects.map((o) => ({ kind: 'object' as const, key: o.defId, nameKey: o.nameKey, name: o.name, quantity: o.count, unit: 'st' as const })),
  ];
  return lines.filter((l) => l.quantity > 0);
}

/** El and VVS work for the points the room has, at the firm's hours per point and hourly rate. */
export interface PointWork {
  trade: 'electrical' | 'plumbing';
  points: number;
  hoursPerPoint: number;
  hours: number;
  hourlyRate: number;
  /** hours × rate, whole kronor, ex moms. */
  totalExVat: number;
}

export function pointWork(
  trade: PointWork['trade'],
  points: number,
  hoursPerPoint: number,
  hourlyRate: number | null,
): PointWork | null {
  if (!(points > 0) || !(hoursPerPoint > 0) || !hourlyRate || !(hourlyRate > 0)) return null;
  const hours = Math.round(points * hoursPerPoint * 100) / 100;
  return { trade, points, hoursPerPoint, hours, hourlyRate, totalExVat: Math.round(hours * hourlyRate) };
}
