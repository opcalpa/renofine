/**
 * A built-in bookcase opens round what it meets (Carl 17 dec: "en platsbyggd hylla är flexibel i sig själv, så att den
 * gör en öppning automatiskt ifall man vill placera in ett skrivbord, en tv, eller drar den vertikalt förbi en
 * dörrpost"): the doors in its wall and the things standing against the same wall in its span. Read from the plan
 * every time the plan changes (the store's withBuiltinsAround), never chosen, so every view, the placement rule and
 * Ångra see the same openings. A desk in it loses its legs: it is the bookcase's board ("skrivbordet blir ett större
 * friare hyllplan").
 */
import type { FloorMapShape } from '../../types';
import type { BuiltinHole, HoleKind } from '../../objectLibrary/grammar/types';
import { getObjectDef, objectPlacement } from './objectModel';
import { objectSize } from './objectSize';
import { wallRowObstacles } from './fillToWall';
import { adapts, opensFor } from './objectSnap';
import { deskReachAlong } from './deskReach';
import { addShapesPass } from '../../store';
import './railSpan';

export { adapts, opensFor };

/** Air round a thing in it, and round a door (its frame), mm, unless the bookcase says otherwise. */
export const HOLE_MARGIN_MM = 40;
export const DOOR_MARGIN_MM = 70;
/** Over a desk's top, the open place reaches this far: room to sit and look up. */
export const DESK_CLEAR_MM = 700;
/** An opening this near the floor goes to the floor. */
const TO_FLOOR_MM = 150;

const kindOf = (shape: FloorMapShape): HoleKind => {
  const g = getObjectDef(shape)?.grammar?.kind;
  return g === 'table' ? 'desk' : g === 'tv' ? 'tv' : 'thing';
};

/** The openings the bookcase makes, from its own left end and floor, and the things it opens round. */
export function builtinHoles(b: FloorMapShape, shapes: FloorMapShape[]): { holes: BuiltinHole[]; around: string[] } {
  const rel = b.wallRelative;
  const size = objectSize(b);
  const wall = rel ? shapes.find((s) => s.id === rel.wallId) : undefined;
  const c = wall?.coordinates as { x1?: number; y1?: number; x2?: number; y2?: number } | undefined;
  if (!rel || !size?.height || !wall || typeof c?.x1 !== 'number' || typeof c.x2 !== 'number' || typeof c.y1 !== 'number' || typeof c.y2 !== 'number') return { holes: [], around: [] };
  const raw = (b.metadata?.builtin ?? {}) as { marginMM?: unknown; doorMarginMM?: unknown };
  const margin = typeof raw.marginMM === 'number' ? raw.marginMM : HOLE_MARGIN_MM;
  const frame = typeof raw.doorMarginMM === 'number' ? raw.doorMarginMM : DOOR_MARGIN_MM;
  const start = rel.distanceFromWallStart;
  const width = size.width;
  const bottom = size.bottom ?? 0;
  const top = bottom + size.height;
  const r = (objectPlacement(b).rotation * Math.PI) / 180;
  const same = Math.cos(r) * (c.x2 - c.x1) + Math.sin(r) * (c.y2 - c.y1) >= 0;
  const local = (along: number) => (same ? along - start : start + width - along);
  const span = (a0: number, a1: number, z0: number, z1: number, kind: HoleKind): BuiltinHole => {
    const [x0, x1] = [local(a0), local(a1)].sort((p, q) => p - q);
    return { kind, x0: Math.round(x0), x1: Math.round(x1), z0: Math.round(Math.max(0, z0)), z1: Math.round(z1) };
  };
  const holes: BuiltinHole[] = [];
  const around: string[] = [];
  for (const d of wallRowObstacles(b, shapes)?.walkThrough ?? []) {
    if (Math.min(d.to, start + width) - Math.max(d.from, start) <= 1 || d.top <= bottom) continue;
    holes.push(span(d.from - frame, d.to + frame, 0, d.top + frame - bottom, 'pass'));
  }
  const side = (rel.perpendicularOffset ?? 0) >= 0;
  for (const s of shapes) {
    if (s.id === b.id || !s.wallRelative?.wallId || !opensFor(s)) continue;
    // On its wall on its side, or a corner desk on the next wall whose return reaches along this one.
    const onIt = s.wallRelative.wallId === rel.wallId && ((s.wallRelative.perpendicularOffset ?? 0) >= 0) === side;
    const reach = onIt ? null : deskReachAlong(s, rel.wallId, side, shapes);
    if (!onIt && !reach) continue;
    const ss = objectSize(s);
    if (!ss?.height) continue;
    const a0 = reach ? reach.from : s.wallRelative.distanceFromWallStart;
    const a1 = reach ? reach.to : a0 + ss.width;
    const sb = ss.bottom ?? 0;
    const st = sb + ss.height;
    if (Math.min(a1, start + width) - Math.max(a0, start) <= 1 || Math.min(st, top) - Math.max(sb, bottom) <= 1) continue;
    const kind = kindOf(s);
    const z0 = kind === 'desk' || sb - margin - bottom < TO_FLOOR_MM ? 0 : sb - margin - bottom;
    const z1 = kind === 'desk' ? st + DESK_CLEAR_MM - bottom : st + margin - bottom;
    holes.push(span(a0 - margin, a1 + margin, z0, z1, kind));
    around.push(s.id);
  }
  return { holes: holes.sort((p, q) => p.x0 - q.x0), around };
}

const sameHoles = (a: unknown, b: BuiltinHole[]) => JSON.stringify(Array.isArray(a) ? a : []) === JSON.stringify(b);

/**
 * The plan with every built-in bookcase's openings read again, and every desk in one without its legs. The same list
 * when nothing changed. Pure: run by the store on every new shapes list.
 */
export function withBuiltinsAround(next: FloorMapShape[]): FloorMapShape[] {
  const builtins = next.filter(adapts);
  if (!builtins.length && !next.some((s) => s.metadata?.inBuiltin)) return next;
  let out: FloorMapShape[] | null = null;
  const put = (i: number, s: FloorMapShape) => {
    out ??= next.slice();
    out[i] = s;
  };
  const inside = new Set<string>();
  for (const b of builtins) {
    const { holes, around } = builtinHoles(b, next);
    for (const id of around) inside.add(id);
    const own = (b.metadata?.builtin ?? {}) as Record<string, unknown>;
    if (sameHoles(own.holes, holes)) continue;
    const builtin = { ...own, holes };
    if (!holes.length) delete (builtin as { holes?: unknown }).holes;
    put(next.indexOf(b), { ...b, metadata: { ...b.metadata, builtin } as FloorMapShape['metadata'] });
  }
  next.forEach((s, i) => {
    const desk = inside.has(s.id) && kindOf(s) === 'desk';
    if (!!s.metadata?.inBuiltin === desk) return;
    const metadata = { ...s.metadata } as Record<string, unknown>;
    if (desk) metadata.inBuiltin = true;
    else delete metadata.inBuiltin;
    put(i, { ...(out?.[i] ?? s), metadata: metadata as FloorMapShape['metadata'] });
  });
  return out ?? next;
}

addShapesPass(withBuiltinsAround);
