/**
 * The electrical symbols read off a sheet (`lib/vectorPlan/symbols.ts`) as the
 * objects the El & tak sheet already draws: outlets and switches hosted by the
 * wall they sit on (so they show in the wall view and move with the wall),
 * lamps and downlights free in the ceiling, a spot track at its drawn length,
 * and each switch carrying the lamps its dashed line reaches
 * (`metadata.controls`, editor/objects/switchLinks.ts).
 */
import type { FloorMapShape } from '../types';
import { getUnifiedObjectById } from '../objectLibrary';
import { buildObjectShape } from './objects/objectModel';
import { onWall } from './importOnWall';
import { elHost } from '@/lib/vectorPlan/fixtureWall';
import type { PlanWall } from '@/lib/vectorPlan/planWalls';
import { readElectrical, type ElKind, type ElReading } from '@/lib/vectorPlan/symbols';
import type { PageLines } from '@/lib/vectorPlan/segments';
import i18n from '@/i18n/config';

type Pt = { x: number; y: number };

export interface ElectricalCounts {
  kinds: Partial<Record<ElKind, number>>;
  links: number;
}

/**
 * The symbols inside the plan read at this scale: the walls give the plan's
 * extent, so the title block's lettering and the legend stay out.
 */
export function readSheetElectrical(lines: PageLines, walls: PlanWall[], mmPerPt: number): ElReading {
  if (!walls.length) return { symbols: [], links: [] };
  const xs = walls.flatMap((w) => [w.x1, w.x2]).map((v) => v / mmPerPt);
  const ys = walls.flatMap((w) => [w.y1, w.y2]).map((v) => v / mmPerPt);
  const margin = 30;
  return readElectrical(lines, {
    x0: Math.min(...xs) - margin,
    y0: Math.min(...ys) - margin,
    x1: Math.max(...xs) + margin,
    y1: Math.max(...ys) + margin,
  });
}

export function countElectrical(reading: ElReading): ElectricalCounts {
  const kinds: Partial<Record<ElKind, number>> = {};
  for (const s of reading.symbols) kinds[s.kind] = (kinds[s.kind] ?? 0) + 1;
  return { kinds, links: reading.links.reduce((n, l) => n + l.lamps.length, 0) };
}

/**
 * Shapes for the symbols. `toPlan` maps page points to plan mm (the sheet's
 * frame plus any shift onto an existing plan); `planWalls` are the walls in
 * plan mm, index for index with `wallShapes`.
 */
export function electricalShapes(
  reading: ElReading,
  at: {
    toPlan: (p: Pt) => Pt;
    mmPerPt: number;
    X: (mm: number) => number;
    Y: (mm: number) => number;
    planId: string | undefined;
    importId: string;
    zIndex: number;
    planWalls: PlanWall[];
    wallShapes: FloorMapShape[];
    skip?: ReadonlySet<ElKind>;
  },
): FloorMapShape[] {
  let z = at.zIndex;
  const made: (FloorMapShape | null)[] = reading.symbols.map((sym) => {
    if (at.skip?.has(sym.kind)) return null;
    const def = getUnifiedObjectById(sym.kind);
    if (!def) return null;
    const p = at.toPlan(sym);
    const track = sym.kind === 'spot_track' && sym.length ? Math.round(sym.length * at.mmPerPt + 300) : null;
    const built = buildObjectShape(def, { x: at.X(p.x), y: at.Y(p.y) }, sym.angleDeg ?? 0, at.planId, null, ++z);
    const shape: FloorMapShape = {
      ...built,
      name: def.nameKey ? i18n.t(def.nameKey, def.name) : def.name,
      metadata: {
        ...built.metadata,
        source: 'vector-pdf',
        importId: at.importId,
        ...(track ? { customWidthMM: track } : {}),
      },
    };
    if (!def.wallBehavior.attachesToWall) return shape;
    return onWall(shape, elHost(p, sym.facing, def.dimensions.width, def.dimensions.depth, at.planWalls), at.wallShapes);
  });
  // Each switch carries the lamps its line reaches.
  for (const link of reading.links) {
    const sw = made[link.switchAt];
    if (!sw) continue;
    const lamps = link.lamps.map((i) => made[i]?.id).filter((id): id is string => !!id);
    if (lamps.length) sw.metadata = { ...sw.metadata, controls: lamps };
  }
  return made.filter((s): s is FloorMapShape => !!s);
}
