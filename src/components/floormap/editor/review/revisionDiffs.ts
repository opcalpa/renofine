/**
 * A new version of the plan (rev B), its differences one at a time (import-review-dock-one-diff-at-a-time):
 * each wall that moves or gets a new length, each new or missing wall, door or window, each new room, and
 * each thing you changed yourself that stays. Per difference: the thing on the plan to light up (`oldId`)
 * and where rev B puts it, drawn dashed over the plan (`ghost`, world units). Pure.
 */

import { placePoint, placeSeg, type Fit, type RevisionDiff, type Seg } from '../planRevision';

interface Pt {
  x: number;
  y: number;
}

export interface Ghost {
  points: Pt[];
  closed?: boolean;
  /** A proposal's part: as it is (dashed, grey) or as the visitor made it (solid, blue). Without: a version's difference. */
  tone?: 'before' | 'after';
}

export type DiffKind = 'wallLength' | 'wallMoved' | 'wallAdded' | 'wallRemoved' | 'openingMoved' | 'openingAdded' | 'openingRemoved' | 'roomAdded' | 'kept';

export interface DiffItem {
  kind: DiffKind;
  /** The part on the plan it is about. */
  oldId?: string;
  ghost: Ghost[];
  /** wallLength: the wall's length now and in rev B, mm. wallMoved: how far, mm. */
  fromMm?: number;
  toMm?: number;
  /** door or window, for an opening. */
  openingKind?: string;
}

export interface DiffInput {
  diff: RevisionDiff;
  fit: Pick<Fit, 'k' | 'dx' | 'dy'>;
  roomsAdded: number[];
  incoming: { walls: Seg[]; openings: { wall: number; t: number; kind: string; widthMM: number }[]; rooms: { points: Pt[] }[] };
  /** The plan's walls and openings by id: a wall's line, an opening's middle and kind. */
  oldWall: (id: string) => Seg | null;
  oldOpening: (id: string) => { at: Pt; kind: string } | null;
  /** World units per mm. */
  wpm: number;
}

const lineOf = (s: Seg): Ghost => ({ points: [{ x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 }] });
const len = (s: Seg) => Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
const mid = (s: Seg): Pt => ({ x: (s.x1 + s.x2) / 2, y: (s.y1 + s.y2) / 2 });
/** A length change smaller than this is said as a move. */
const LENGTH_MM = 20;

/** The opening's piece of its wall, as rev B places it. */
function openingGhost(wall: Seg, t: number, widthMM: number, flipped: boolean, wpm: number): Ghost {
  const at = flipped ? 1 - t : t;
  const L = len(wall) || 1;
  const ux = (wall.x2 - wall.x1) / L;
  const uy = (wall.y2 - wall.y1) / L;
  const cx = wall.x1 + (wall.x2 - wall.x1) * at;
  const cy = wall.y1 + (wall.y2 - wall.y1) * at;
  const h = (widthMM * wpm) / 2;
  return { points: [{ x: cx - ux * h, y: cy - uy * h }, { x: cx + ux * h, y: cy + uy * h }] };
}

export function revisionDiffItems(input: DiffInput): DiffItem[] {
  const { diff, fit, incoming, oldWall, oldOpening, wpm } = input;
  const placed = diff.placed.length ? diff.placed : incoming.walls.map((s) => placeSeg(s, fit));
  const items: DiffItem[] = [];
  const mm = (world: number) => Math.round(world / wpm);

  for (const m of diff.walls.moved) {
    if (diff.split.old.has(m.id)) continue;
    const was = oldWall(m.id);
    const now = placed[m.n];
    if (!now) continue;
    const ghost = [lineOf(now)];
    if (was && Math.abs(len(now) - len(was)) / wpm >= LENGTH_MM) {
      items.push({ kind: 'wallLength', oldId: m.id, ghost, fromMm: mm(len(was)), toMm: mm(len(now)) });
    } else {
      const d = was ? Math.hypot(mid(now).x - mid(was).x, mid(now).y - mid(was).y) : 0;
      items.push({ kind: 'wallMoved', oldId: m.id, ghost, toMm: mm(d) });
    }
  }
  for (const n of diff.walls.added) {
    if (diff.split.pieces.has(n) || !placed[n]) continue;
    items.push({ kind: 'wallAdded', ghost: [lineOf(placed[n])], toMm: mm(len(placed[n])) });
  }
  for (const id of diff.walls.removed) items.push({ kind: 'wallRemoved', oldId: id, ghost: [] });

  for (const m of diff.openings.moved) {
    const o = incoming.openings[m.n];
    const wall = o && placed[o.wall];
    items.push({ kind: 'openingMoved', oldId: m.id, openingKind: o?.kind ?? oldOpening(m.id)?.kind, ghost: wall ? [openingGhost(wall, o.t, o.widthMM, diff.flipped.has(o.wall), wpm)] : [] });
  }
  for (const n of diff.openings.added) {
    const o = incoming.openings[n];
    const wall = o && placed[o.wall];
    if (!wall) continue;
    items.push({ kind: 'openingAdded', openingKind: o.kind, ghost: [openingGhost(wall, o.t, o.widthMM, diff.flipped.has(o.wall), wpm)] });
  }
  for (const id of diff.openings.removed) items.push({ kind: 'openingRemoved', oldId: id, openingKind: oldOpening(id)?.kind, ghost: [] });

  for (const i of input.roomsAdded) {
    const room = incoming.rooms[i];
    if (room) items.push({ kind: 'roomAdded', ghost: [{ points: room.points.map((p) => placePoint(p, fit)), closed: true }] });
  }
  for (const id of [...diff.walls.overruled, ...diff.openings.overruled]) items.push({ kind: 'kept', oldId: id, ghost: [] });
  return items;
}
