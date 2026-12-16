/**
 * Nothing stands with its back in a doorway (import-fixture-faces-room, Carl 14 dec: "varför står toaletten mot
 * toadörren?"). The import moves a fixture to a free wall near it; when none is near, it stays where it was read and
 * "Se över ritningen" asks, one row per thing: Flytta till väggen bredvid (when a wall of the room has room for it,
 * doorwayMove.ts) · Ta bort saken · Ta bort dörren. Either the thing, its wall or the door was read wrong.
 *
 * Only things on the floor hosted by the wall the door is in: a cabinet over a door or an outlet beside it is fine.
 */
import type { FloorMapShape, LineCoordinates } from '../../types';
import { worldToMm } from '../core/units';
import { objectSize } from '../objects/objectSize';
import type { Finding } from './planReview';
import { moveUpdates, spotOutOfDoorway } from './doorwayMove';

const THROUGH_KINDS: ReadonlyArray<NonNullable<FloorMapShape['openingKind']>> = ['door', 'balcony_door', 'sliding', 'passage'];
/** Higher than this off the floor is no longer in the way of someone walking through. */
const ON_FLOOR_MM = 300;
/** Shallower than this is a thing on the wall (an outlet, a switch), not one that blocks. */
const MIN_DEPTH_MM = 200;
/** Less overlap than this is a drawing tolerance, not a thing in the doorway. */
const SLACK_MM = 30;

/** Closer than this two things on a wall stand side by side. */
const BESIDE_MM = 120;

/** Something on the floor stands close on both sides of it, on the same face of the wall. */
function standsInRow(o: FloorMapShape, from: number, to: number, shapes: FloorMapShape[]): boolean {
  const rel = o.wallRelative!;
  const face = (r: NonNullable<FloorMapShape['wallRelative']>) => r.perpendicularOffset + (r.depth ?? 0) / 2 >= 0;
  const spans = shapes.flatMap((s) => {
    const r = s.wallRelative;
    if (!r || s.id === o.id || s.type === 'opening' || r.wallId !== rel.wallId || face(r) !== face(rel)) return [];
    const size = objectSize(s);
    return size && size.bottom <= ON_FLOOR_MM && (size.depth ?? 0) >= MIN_DEPTH_MM ? [[r.distanceFromWallStart, r.distanceFromWallStart + size.width]] : [];
  });
  return spans.some(([, end]) => Math.abs(end - from) <= BESIDE_MM) && spans.some(([start]) => Math.abs(start - to) <= BESIDE_MM);
}

export function objectInDoorwayFindings(shapes: FloorMapShape[], planId: string | null): Finding[] {
  const out: Finding[] = [];
  const doorsBehindRows = new Set<string>();
  const walls = new Map(shapes.filter((s) => s.type === 'wall').map((w) => [w.id, w]));
  for (const o of shapes) {
    const rel = o.wallRelative;
    if (!rel || o.type === 'opening' || o.type === 'wall') continue;
    if (planId && o.planId && o.planId !== planId) continue;
    const size = objectSize(o);
    if (!size || size.bottom > ON_FLOOR_MM || (size.depth ?? 0) < MIN_DEPTH_MM) continue;
    const wall = walls.get(rel.wallId);
    const c = wall?.coordinates as LineCoordinates | undefined;
    if (!wall || !c) continue;
    const lengthMm = worldToMm(Math.hypot(c.x2 - c.x1, c.y2 - c.y1));
    const from = rel.distanceFromWallStart, to = from + size.width;
    const door = shapes.find((d) => {
      if (d.type !== 'opening' || d.parentWallId !== wall.id || !THROUGH_KINDS.includes(d.openingKind ?? 'door')) return false;
      const mid = (d.positionOnWall ?? 0.5) * lengthMm;
      const half = Number(d.metadata?.widthMM ?? 900) / 2;
      return Math.min(to, mid + half) - Math.max(from, mid - half) > SLACK_MM;
    });
    if (!door) continue;
    // In the middle of a row (docs/placeringsregler.md, rule 5) it is the door that was misread: asked once, that answer first.
    const inRow = standsInRow(o, from, to, shapes);
    if (inRow && doorsBehindRows.has(door.id)) continue;
    if (inRow) doorsBehindRows.add(door.id);
    const inOrder = <T>(choices: T[]): T[] => (inRow ? [...choices].reverse() : choices);
    const thing = o.name || 'Saken';
    const passage = door.openingKind === 'passage';
    const vars = { thing, thingLower: thing.charAt(0).toLowerCase() + thing.slice(1) };
    out.push({
      id: `objectInDoorway:${o.id}`,
      kind: 'objectInDoorway',
      shapeIds: [o.id, door.id],
      text: passage
        ? { key: 'planReview.objectInPassage', fallback: '{{thing}} står i öppningen', vars }
        : { key: 'planReview.objectInDoorway', fallback: '{{thing}} står i dörren', vars },
      choices: inOrder([
        // A free spot on a wall of the same room comes first: most often the thing was right and its wall wrong.
        ...(() => {
          const spot = inRow ? null : spotOutOfDoorway(o, shapes);
          return spot
            ? [{
                text: { key: 'planReview.objectInDoorwayMove', fallback: 'Flytta till väggen bredvid' },
                done: { key: 'planReview.objectInDoorwayMoveDone', fallback: '{{thing}} står mot väggen bredvid', vars },
                fix: { label: 'Flytta till väggen bredvid', changes: [{ id: o.id, updates: moveUpdates(o, spot) }] },
              }]
            : [];
        })(),
        {
          text: { key: 'planReview.objectInDoorwayRemoveThing', fallback: 'Ta bort {{thingLower}}', vars },
          done: { key: 'planReview.objectInDoorwayRemoveThingDone', fallback: '{{thing}} är borttagen', vars },
          fix: { label: `Ta bort ${vars.thingLower}`, changes: [], remove: [o.id] },
        },
        {
          text: passage
            ? { key: 'planReview.objectInPassageRemove', fallback: 'Ta bort öppningen' }
            : { key: 'planReview.objectInDoorwayRemoveDoor', fallback: 'Ta bort dörren' },
          done: { key: 'planReview.objectInDoorwayRemoveDoorDone', fallback: 'Borttagen, {{thing}} står kvar', vars },
          fix: { label: passage ? 'Ta bort öppningen' : 'Ta bort dörren', changes: [], remove: [door.id] },
        },
      ]),
    });
  }
  return out;
}
