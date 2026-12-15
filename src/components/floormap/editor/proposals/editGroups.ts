/**
 * The visitor's edits as the owner approves them: one change at a time, where a change is what cannot stand on its
 * own (beslut-fable-2026-12-15-foresla-andringar § 4, provat i motorn 15 dec). A new wall, the door in it and the room
 * it makes are one change; a neighbour wall that only stretched belongs to the moved wall's change. A room that only
 * followed its walls is in no change: the walls move it when they are approved. Pure.
 */

import type { FloorMapShape, LineCoordinates } from '../../types';
import { partBounds, partKind, planDiff, type PlanChange, type PartKind } from '../versions/planDiff';
import type { ShapeEdit } from './shapeEdits';

export interface EditGroup {
  /** Stable while the same parts are in it: the smallest edit id. */
  key: string;
  /** What the owner is shown: the parts that changed, as the revision cloud says them. Never empty. */
  changes: PlanChange[];
  /** Everything approving it writes, followers included. */
  edits: ShapeEdit[];
}

const PART_ORDER: PartKind[] = ['wall', 'door', 'window', 'opening', 'object', 'room', 'other'];

const shapeOf = (edit: ShapeEdit, mine: Map<string, FloorMapShape>, original: Map<string, FloorMapShape>) =>
  edit.op === 'add' ? edit.shape : edit.op === 'remove' ? edit.before : mine.get(edit.id) ?? original.get(edit.id);

function ends(s: FloorMapShape): [number, number][] {
  const c = s.coordinates as LineCoordinates;
  return [[c.x1, c.y1], [c.x2, c.y2]];
}

const meets = (a: FloorMapShape, b: FloorMapShape) =>
  ends(a).some(([x, y]) => ends(b).some(([u, v]) => Math.hypot(x - u, y - v) < 1));

type Box = { minX: number; minY: number; maxX: number; maxY: number };
const touches = (a: Box, b: Box, slack = 1) =>
  a.minX - slack <= b.maxX && b.minX - slack <= a.maxX && a.minY - slack <= b.maxY && b.minY - slack <= a.maxY;

/** What a part hangs on: an opening's wall, an object's wall. */
function hostOf(s: FloorMapShape): string | undefined {
  const rel = (s as { wallRelative?: { wallId?: string } }).wallRelative;
  return s.parentWallId ?? s.attachedToWall ?? rel?.wallId;
}

export function groupEdits(original: readonly FloorMapShape[], mine: readonly FloorMapShape[], edits: readonly ShapeEdit[]): EditGroup[] {
  if (edits.length === 0) return [];
  const was = new Map(original.map((s) => [s.id, s]));
  const now = new Map(mine.map((s) => [s.id, s]));
  const visible = new Map(planDiff(original, mine).map((c) => [c.id, c]));
  const ids = edits.map((e) => e.id);
  const edited = new Set(ids);

  const parent = new Map(ids.map((id) => [id, id]));
  const find = (id: string): string => {
    let r = id;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(id, r);
    return r;
  };
  const join = (a: string, b: string) => {
    const [x, y] = [find(a), find(b)];
    if (x !== y) parent.set(x < y ? y : x, x < y ? x : y);
  };

  const shapes = new Map(edits.map((e) => [e.id, shapeOf(e, now, was)!]));
  const versions = (id: string) => [was.get(id), now.get(id)].filter((s): s is FloorMapShape => !!s);
  const walls = ids.filter((id) => shapes.get(id)?.type === 'wall');
  // A room whose only change is its outline, beside a wall that changed: the walls move it when they are approved.
  const follows = (e: ShapeEdit) => e.op === 'update' && shapes.get(e.id)?.type === 'room' && !visible.has(e.id);

  for (const edit of edits) {
    const shape = shapes.get(edit.id);
    if (!shape || follows(edit)) continue;
    // A door hangs on its wall, an object on the wall it stands against.
    for (const v of versions(edit.id).concat(shape)) {
      const host = hostOf(v);
      if (host && edited.has(host)) join(edit.id, host);
    }
    // Walls that meet move together: a neighbour that stretched is the moved wall's change.
    if (shape.type === 'wall') {
      for (const other of walls) {
        if (other === edit.id) continue;
        if (versions(edit.id).some((a) => versions(other).some((b) => meets(a, b)))) join(edit.id, other);
      }
    }
    // A room that came, went or only followed its walls belongs to the walls beside it.
    if (shape.type === 'room' && edit.op !== 'update') {
      const roomBoxes = versions(edit.id).map((r) => partBounds(r, r === was.get(edit.id) ? original : mine)).filter((b): b is Box => !!b);
      for (const w of walls) {
        const wallBoxes = versions(w).map((x) => partBounds(x, x === was.get(w) ? original : mine)).filter((b): b is Box => !!b);
        if (roomBoxes.some((rb) => wallBoxes.some((wb) => touches(rb, wb)))) join(edit.id, w);
      }
    }
  }

  const byRoot = new Map<string, ShapeEdit[]>();
  for (const edit of edits) {
    if (follows(edit)) continue;
    const root = find(edit.id);
    byRoot.set(root, [...(byRoot.get(root) ?? []), edit]);
  }

  const groups: EditGroup[] = [];
  for (const members of byRoot.values()) {
    let changes = members.map((e) => visible.get(e.id)).filter((c): c is PlanChange => !!c);
    // Only followers (a room reshaped by nothing visible): still a change, said as its first part.
    if (changes.length === 0) {
      const e = members[0];
      const shape = shapes.get(e.id)!;
      changes = [{
        id: e.id,
        part: partKind(shape),
        change: e.op === 'add' ? 'added' : e.op === 'remove' ? 'removed' : 'changed',
        before: was.get(e.id),
        after: now.get(e.id),
      }];
    }
    changes.sort((a, b) => PART_ORDER.indexOf(a.part) - PART_ORDER.indexOf(b.part));
    groups.push({ key: members.map((e) => e.id).sort()[0], changes, edits: members });
  }
  return groups.sort((a, b) => PART_ORDER.indexOf(a.changes[0].part) - PART_ORDER.indexOf(b.changes[0].part) || (a.key < b.key ? -1 : 1));
}
