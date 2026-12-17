/**
 * Shelves on rails share them (Carl 17 dec, Fäste › Skena): shelves on the same wall, on the same side, at the same
 * place along it (their ends within a hand) hang on the same rails. The lowest draws the rails, from a little under it
 * to a little over the highest; the others draw only their brackets. Read from the plan every time it changes, as a
 * built-in bookcase's openings are (builtinAround.ts), so every view draws the same rails. Pure.
 */
import type { FloorMapShape } from '../../types';
import { RAIL_PAST_MM, type RailSpan } from '../../objectLibrary/grammar/fixingRules';
import { objectSize } from './objectSize';
import { addShapesPass } from '../../store';

/** How near two shelves' ends must be to share rails, mm. */
const SAME_PLACE_MM = 60;

const onRails = (s: FloorMapShape) => s.metadata?.fixing === 'rail' && !!s.wallRelative?.wallId;

/** The rails' reach for each shelf on them, by id. */
export function railSpans(shapes: FloorMapShape[]): Map<string, RailSpan> {
  const shelves = shapes.filter(onRails).flatMap((s) => {
    const size = objectSize(s);
    const r = s.wallRelative!;
    return size ? [{ s, wall: r.wallId, side: r.perpendicularOffset >= 0, from: r.distanceFromWallStart, to: r.distanceFromWallStart + size.width, bottom: size.bottom ?? 0, top: (size.bottom ?? 0) + (size.height ?? 0) }] : [];
  });
  const out = new Map<string, RailSpan>();
  const seen = new Set<string>();
  for (const a of shelves) {
    if (seen.has(a.s.id)) continue;
    const group = shelves.filter((b) => b.wall === a.wall && b.side === a.side && Math.abs(b.from - a.from) <= SAME_PLACE_MM && Math.abs(b.to - a.to) <= SAME_PLACE_MM);
    group.forEach((g) => seen.add(g.s.id));
    group.sort((p, q) => p.bottom - q.bottom);
    const lowest = group[0];
    const highest = Math.max(...group.map((g) => g.top));
    for (const g of group) out.set(g.s.id, g === lowest ? { up: highest - g.top + RAIL_PAST_MM, down: RAIL_PAST_MM } : { up: 0, down: 0 });
  }
  return out;
}

const same = (a: unknown, b: RailSpan | undefined) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** The plan with every rail shelf's reach read again; the same list when nothing changed. */
export function withRailsAround(next: FloorMapShape[]): FloorMapShape[] {
  if (!next.some((s) => s.metadata?.fixing === 'rail' || s.metadata?.rail)) return next;
  const spans = railSpans(next);
  let out: FloorMapShape[] | null = null;
  next.forEach((s, i) => {
    const span = spans.get(s.id);
    if (same(s.metadata?.rail, span)) return;
    const metadata = { ...(s.metadata ?? {}) } as Record<string, unknown>;
    if (span) metadata.rail = span;
    else delete metadata.rail;
    out ??= next.slice();
    out[i] = { ...s, metadata: metadata as FloorMapShape['metadata'] };
  });
  return out ?? next;
}

addShapesPass(withRailsAround);
