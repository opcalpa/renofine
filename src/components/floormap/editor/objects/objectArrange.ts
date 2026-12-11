/**
 * Arrange several selected objects at once: line up an edge, spread them
 * evenly, push them edge to edge, give them the same height above the floor,
 * or make them like the first one. One undo step per action.
 *
 * Objects on the same wall are arranged along that wall, in the order you
 * see them standing in the room facing it (so "left" is left in the wall
 * view too). Free-standing objects are arranged in the plan's axes. A mix
 * (objects on different walls, or some on a wall and some free) can only be
 * matched or set to one height — moving them along a row would tear them off
 * their walls.
 */

import { toast } from 'sonner';
import i18n from '@/i18n/config';
import { commonStackGap, stackAtGap, stackSpacing } from './stackSpacing';
import { FloorMapShape } from '../../types';
import { execute } from '../core/commands';
import { transaction } from '../core/executor';
import { isUnifiedObjectShape, objectBounds, worldFromWallRelative } from './objectModel';
import { isSizedObject, objectSize, objectSizeUpdates } from './objectSize';
import { fillAboveSlots, fillRowAbove } from './fillRowAbove';
import { useFloorMapStore } from '../../store';
import { worldPerMm } from '../core/units';

export type ArrangeAction =
  | 'align-left'
  | 'align-right'
  | 'align-bottom'
  | 'align-top'
  | 'distribute'
  | 'flush'
  | 'match'
  | 'fill-above';

type WallRel = NonNullable<FloorMapShape['wallRelative']>;

export type ArrangeMode = 'wall' | 'free' | 'mixed';

export function arrangeMode(objects: FloorMapShape[]): ArrangeMode {
  const walls = new Set(objects.map((o) => o.wallRelative?.wallId ?? null));
  if (walls.size === 1 && !walls.has(null)) return 'wall';
  if (walls.size === 1 && walls.has(null)) return 'free';
  return 'mixed';
}

/** Which actions make sense for this selection. */
export function availableArrange(objects: FloorMapShape[], shapes: FloorMapShape[] = objects): Set<ArrangeAction> {
  const sized = objects.filter(isSizedObject);
  if (sized.length < 2 || sized.length !== objects.length) return new Set();
  const out = new Set<ArrangeAction>(['align-bottom', 'align-top', 'match']);
  if (fillAboveSlots(sized, shapes).length > 0) out.add('fill-above');
  // Shelves over each other spread in height (Carl 1 dec).
  if (stackSpacing(sized, shapes)) out.add('distribute');
  if (arrangeMode(sized) !== 'mixed') {
    out.add('align-left');
    out.add('align-right');
    out.add('flush');
    if (sized.length > 2) out.add('distribute');
  }
  return out;
}

/** Facing the wall from the room, does the wall run left→right? */
const facingForward = (rel: WallRel) => rel.perpendicularOffset + rel.depth / 2 >= 0;

/** An object's span along a row, in mm along the wall or world units in the plan. */
interface Span {
  shape: FloorMapShape;
  lo: number;
  hi: number;
}

function wallSpans(objects: FloorMapShape[]): { spans: Span[]; flip: boolean } {
  const flip = !facingForward(objects[0].wallRelative!);
  const spans = objects.map((shape) => {
    const r = shape.wallRelative!;
    const start = r.distanceFromWallStart;
    const end = start + r.width;
    // Left-to-right as seen from the room: negate when the wall runs the other way.
    return flip ? { shape, lo: -end, hi: -start } : { shape, lo: start, hi: end };
  });
  return { spans, flip };
}

function freeSpans(objects: FloorMapShape[], axis: 'x' | 'y'): Span[] {
  return objects.map((shape) => {
    const b = objectBounds(shape)!;
    return axis === 'x' ? { shape, lo: b.minX, hi: b.maxX } : { shape, lo: b.minY, hi: b.maxY };
  });
}

/** The axis a free row runs along: the one it spreads furthest in. */
function freeAxis(objects: FloorMapShape[]): 'x' | 'y' {
  const bs = objects.map((o) => objectBounds(o)!);
  const spreadX = Math.max(...bs.map((b) => b.maxX)) - Math.min(...bs.map((b) => b.minX));
  const spreadY = Math.max(...bs.map((b) => b.maxY)) - Math.min(...bs.map((b) => b.minY));
  return spreadX >= spreadY ? 'x' : 'y';
}

/** A typed gap for "Fördela jämnt": the anchor stays, the rest line up from it with this much free between each. */
export interface FixedGap {
  gapMM: number;
  anchorId: string;
}

/** New left edge for each span (row coordinates) for a row action. */
function rowTargets(action: ArrangeAction, spans: Span[], fixed?: FixedGap, unitsPerMm = 1): Map<string, number> {
  const out = new Map<string, number>();
  const sorted = [...spans].sort((a, b) => a.lo - b.lo);
  if (action === 'align-left') {
    const lo = Math.min(...spans.map((s) => s.lo));
    spans.forEach((s) => out.set(s.shape.id, lo));
  } else if (action === 'align-right') {
    const hi = Math.max(...spans.map((s) => s.hi));
    spans.forEach((s) => out.set(s.shape.id, hi - (s.hi - s.lo)));
  } else if (action === 'flush') {
    let at = sorted[0].lo;
    for (const s of sorted) {
      out.set(s.shape.id, at);
      at += s.hi - s.lo;
    }
  } else if (action === 'distribute' && fixed) {
    const gap = fixed.gapMM * unitsPerMm;
    const k = Math.max(0, sorted.findIndex((s) => s.shape.id === fixed.anchorId));
    const at = new Array<number>(sorted.length);
    at[k] = sorted[k].lo;
    for (let i = k + 1; i < sorted.length; i++) at[i] = at[i - 1] + (sorted[i - 1].hi - sorted[i - 1].lo) + gap;
    for (let i = k - 1; i >= 0; i--) at[i] = at[i + 1] - gap - (sorted[i].hi - sorted[i].lo);
    sorted.forEach((s, i) => out.set(s.shape.id, at[i]));
  } else if (action === 'distribute') {
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const total = sorted.reduce((sum, s) => sum + (s.hi - s.lo), 0);
    const gap = (last.hi - first.lo - total) / (sorted.length - 1);
    let at = first.lo;
    for (const s of sorted) {
      out.set(s.shape.id, at);
      at += s.hi - s.lo + gap;
    }
  }
  return out;
}

/** Shape updates that put a wall-hosted object at a new wall-relative row, plan position kept in step. */
function wallRelUpdates(shape: FloorMapShape, rel: WallRel, shapes: FloorMapShape[]): Partial<FloorMapShape> {
  if (!isUnifiedObjectShape(shape)) return { wallRelative: rel };
  const wall = shapes.find((s) => s.id === rel.wallId && s.type === 'wall');
  const placed = wall ? worldFromWallRelative(rel, wall) : null;
  if (!placed) return { wallRelative: rel };
  const { x, y } = placed.center;
  return {
    wallRelative: rel,
    coordinates: { points: [{ x, y }, { x: x + 1, y: y + 1 }] },
    metadata: { ...shape.metadata, placementX: x, placementY: y },
  };
}

const LOOK_KEYS = ['paint', 'finishColor', 'material', 'handle'] as const;

/** Run one arrange action on the given objects (first = the one others match). */
export function arrange(action: ArrangeAction, ids: string[], shapes: FloorMapShape[], label: string, gapMM?: number): void {
  const objects = ids
    .map((id) => shapes.find((s) => s.id === id))
    .filter((s): s is FloorMapShape => !!s && isSizedObject(s));
  if (!availableArrange(objects, shapes).has(action)) return;

  if (action === 'fill-above') {
    const added = transaction(label, () => fillRowAbove(objects, shapes));
    // The new upper row is what the user adjusts next (height, all at once).
    if (added.length) useFloorMapStore.getState().setSelectedShapeIds(added);
    return;
  }

  const fixed = action === 'distribute' && gapMM !== undefined ? { gapMM, anchorId: ids[0] } : undefined;
  if (fixed && stackSpacing(objects, shapes)) {
    const bottoms = stackAtGap(objects, fixed.gapMM, fixed.anchorId);
    if (!bottoms) {
      toast.message(i18n.t('arrange.gapNoRoom', 'Får inte plats: den nedersta skulle hamna under golvet'));
      return;
    }
    transaction(label, () => {
      bottoms.forEach((bottom, id) => {
        const o = objects.find((x) => x.id === id)!;
        const updates = objectSizeUpdates(o, { bottom }, shapes);
        if (updates) execute('shape.update', { id, updates });
      });
    });
    toast(i18n.t('arrange.gapSet', '{{count}} mellanrum på {{mm}} mm', { count: objects.length - 1, mm: fixed.gapMM }));
    return;
  }

  transaction(label, () => {
    if (action === 'align-bottom' || action === 'align-top') {
      const sizes = objects.map((o) => objectSize(o)!);
      const bottom = Math.min(...sizes.map((z) => z.bottom ?? 0));
      const top = Math.max(...sizes.map((z) => (z.bottom ?? 0) + (z.height ?? 0)));
      objects.forEach((o, i) => {
        const next = action === 'align-bottom' ? bottom : top - (sizes[i].height ?? 0);
        const updates = objectSizeUpdates(o, { bottom: Math.max(0, next) }, shapes);
        if (updates) execute('shape.update', { id: o.id, updates });
      });
      return;
    }

    if (action === 'match') {
      const [first, ...rest] = objects;
      const size = objectSize(first)!;
      for (const o of rest) {
        const sized = objectSizeUpdates(o, { width: size.width, depth: size.depth, height: size.height }, shapes) ?? {};
        const metadata = { ...o.metadata, ...sized.metadata };
        for (const key of LOOK_KEYS) {
          if (first.metadata?.[key] === undefined) delete metadata[key];
          else metadata[key] = first.metadata[key];
        }
        execute('shape.update', { id: o.id, updates: { ...sized, color: first.color, metadata } });
      }
      return;
    }

    const stack = action === 'distribute' ? stackSpacing(objects, shapes) : null;
    if (stack) {
      stack.bottoms.forEach((bottom, id) => {
        const o = objects.find((x) => x.id === id)!;
        const updates = objectSizeUpdates(o, { bottom }, shapes);
        if (updates) execute('shape.update', { id, updates });
      });
      toast(i18n.t('arrange.stackSpaced', '{{count}} fack, {{mm}} mm fritt i varje', { count: stack.openings, mm: stack.gapMM }));
      return;
    }

    if (arrangeMode(objects) === 'wall') {
      const { spans, flip } = wallSpans(objects);
      rowTargets(action, spans, fixed).forEach((lo, id) => {
        const o = objects.find((x) => x.id === id)!;
        const rel = o.wallRelative!;
        const start = flip ? -(lo + rel.width) : lo;
        if (Math.abs(start - rel.distanceFromWallStart) < 0.5) return;
        execute('shape.update', { id, updates: wallRelUpdates(o, { ...rel, distanceFromWallStart: start }, shapes) });
      });
      return;
    }

    const axis = action === 'align-left' || action === 'align-right' ? 'x' : freeAxis(objects);
    rowTargets(action, freeSpans(objects, axis), fixed, worldPerMm()).forEach((lo, id) => {
      const b = objectBounds(objects.find((x) => x.id === id)!)!;
      const d = lo - (axis === 'x' ? b.minX : b.minY);
      if (Math.abs(d) < 1e-6) return;
      execute('shape.move', { ids: [id], dx: axis === 'x' ? d : 0, dy: axis === 'y' ? d : 0 });
    });
  });
  if (fixed) toast(i18n.t('arrange.gapSet', '{{count}} mellanrum på {{mm}} mm', { count: objects.length - 1, mm: fixed.gapMM }));
}

/** The free space between neighbours when "Fördela jämnt" applies and it is the same everywhere, mm; else null. */
export function currentGap(ids: string[], shapes: FloorMapShape[]): number | null {
  const objects = ids.map((id) => shapes.find((s) => s.id === id)).filter((s): s is FloorMapShape => !!s && isSizedObject(s));
  if (!availableArrange(objects, shapes).has('distribute')) return null;
  if (stackSpacing(objects, shapes)) return commonStackGap(objects);
  const mode = arrangeMode(objects);
  const spans = mode === 'wall' ? wallSpans(objects).spans : freeSpans(objects, freeAxis(objects));
  const perMm = mode === 'wall' ? 1 : worldPerMm();
  const sorted = [...spans].sort((a, b) => a.lo - b.lo);
  const gaps = sorted.slice(1).map((s, i) => (s.lo - sorted[i].hi) / perMm);
  return gaps.every((g) => Math.abs(g - gaps[0]) <= 1) ? Math.round(gaps[0]) : null;
}
