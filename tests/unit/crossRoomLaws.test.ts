/**
 * Rule 6 of the placement rule (dom 11 dec, BACKLOG move-thing-to-another-room-2026-12-11): every standing sort, in
 * four turns, alone and as a piece of furniture. The hand on the floor of the next room takes it there, clear of the
 * wall; the hand on or in the wall leaves it this side; the hand outside the home leaves it in its room.
 *
 *   R1 Dit       hand on the next room's floor → it stands in that room, out of the wall
 *   R2 Väggen    hand in the wall → it stays in its room, out of the wall
 *   R3 Ute       hand outside every room → it stays in its room
 *   R4 Ögat      in 3D, a hand on the wall's face is on the wall, not on the floor behind it
 *   R5 Klistra   Klipp ut + Klistra in goes where the pointer is; a copy only when that is another room
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { ALL_OBJECTS } from '@/components/floormap/objectLibrary';
import { clearBoxOf } from '@/components/floormap/editor/objects/objectClearance';
import { objectPlacement } from '@/components/floormap/editor/objects/objectModel';
import { movedShape, settleUnit } from '@/components/floormap/editor/objects/settleUnit';
import type { MoveReach } from '@/components/floormap/editor/objects/settleMove';
import { floorUnderHand } from '@/components/floormap/3d/utils/handOnFloor';
import { pasteSpot } from '@/components/floormap/editor/objects/pasteSpot';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const reach: MoveReach = { capture: 150 * K, release: 250 * K, edge: 60 * K, alongMm: 60 };

// Two rooms either side of a wall at x = 3 000 (120 thick): A to its face at 2 940, B from 3 060 to 7 000.
const FACE = 2940;
const FAR = 3060;
const wall = { id: 'w', type: 'wall', thicknessMM: 120, heightMM: 2400, coordinates: { x1: 3000 * K, y1: 0, x2: 3000 * K, y2: 8000 * K } } as unknown as FloorMapShape;
const room = (id: string, x0: number, x1: number) =>
  ({ id, type: 'room', name: id, coordinates: { points: [{ x: x0 * K, y: 0 }, { x: x1 * K, y: 0 }, { x: x1 * K, y: 8000 * K }, { x: x0 * K, y: 8000 * K }] } }) as unknown as FloorMapShape;
const A = room('A', 0, FACE);
const B = room('B', FAR, 7000);
const WORLD = [wall, A, B];

const object = (id: string, def: string, xMM: number, yMM: number, rotation = 0, extra: Partial<FloorMapShape> = {}) =>
  ({
    id,
    type: 'freehand',
    coordinates: { points: [] },
    rotation,
    ...extra,
    metadata: { isUnifiedObject: true, unifiedObjectId: def, placementX: xMM * K, placementY: yMM * K, rotation },
  }) as unknown as FloorMapShape;

const STANDING = ALL_OBJECTS.filter(
  (d) => !d.wallBehavior.penetratesWall && d.wallBehavior.mount !== 'ceiling' && !(d.wallBehavior.defaultElevationMM > 0) && d.grammar?.kind !== 'rug'
);
const TURNS = [0, 90, 180, 270];

const xOf = (s: FloorMapShape) => objectPlacement(s).center.x / K;
const inWall = (s: FloorMapShape) => {
  const b = clearBoxOf(s);
  return !!b && b.maxX / K > FACE + 0.5 && b.minX / K < FAR - 0.5 && b.bottom < 2400;
};

/** One step of the hand: the lead's centre to `toX` (mm), the hand's floor point at `handX`. */
function step(parts: FloorMapShape[], toX: number, handX: number | null): FloorMapShape[] {
  const [lead, ...members] = parts;
  const all = [...parts, ...WORLD];
  const from = objectPlacement(lead).center;
  const s = settleUnit({
    lead,
    members,
    target: { x: toX * K, y: from.y },
    shapes: all,
    planId: null,
    attached: !!lead.wallRelative?.wallId,
    free: false,
    reach,
    hand: { x: (toX * K - from.x) || 1, y: 0 },
    into: handX === null ? undefined : { x: handX * K, y: from.y },
  });
  return parts.map((p) => {
    const part = s.parts.find((m) => m.id === p.id);
    return part ? movedShape(p, part, all) : p;
  });
}

test('R1–R3: every sort alone, the hand on the next room, in the wall, outside', () => {
  const broken: string[] = [];
  for (const def of STANDING) {
    for (const rot of TURNS) {
      const name = `${def.id}@${rot}`;
      const half = Math.max(def.dimensions.width, def.dimensions.depth) / 2;
      if (half * 2 > 3000) continue; // does not fit in room B's width either way
      const start = object('o', def.id, FACE - half - 400, 3000, rot);
      const there = step([start], 5000, 5000)[0];
      if (xOf(there) < FAR || inWall(there)) broke(broken, `R1 ${name} x ${Math.round(xOf(there))}`);
      const wallHand = step([start], 3000, 3000)[0];
      if (xOf(wallHand) > FACE || inWall(wallHand)) broke(broken, `R2 ${name} x ${Math.round(xOf(wallHand))}`);
      const out = step([start], 9000, 9000)[0];
      if (xOf(out) > FACE || inWall(out)) broke(broken, `R3 ${name} x ${Math.round(xOf(out))}`);
    }
  }
  assert.equal(broken.length, 0, `${broken.length} brott, t.ex. ${broken.slice(0, 8).join(' · ')}`);
});

function broke(list: string[], what: string) {
  list.push(what);
}

/** A bedside cabinet of four custom boards (as in placementLaws), turned `rot`, centred at cx, cy (mm). */
function furniture(cx: number, cy: number, rot: number): FloorMapShape[] {
  const local = [
    { id: 'left', x: -390.5, w: 19, h: 800, b: 0 },
    { id: 'right', x: 390.5, w: 19, h: 800, b: 0 },
    { id: 'shelf', x: 0, w: 762, h: 19, b: 300 },
    { id: 'lid', x: 0, w: 800, h: 19, b: 800 },
  ];
  const r = (rot * Math.PI) / 180;
  return local.map((q, i) =>
    ({
      ...object(q.id, 'custom_box', cx + q.x * Math.cos(r), cy + q.x * Math.sin(r), rot, { groupId: 'g', isGroupLeader: i === 3 } as Partial<FloorMapShape>),
      metadata: { isUnifiedObject: true, unifiedObjectId: 'custom_box', placementX: (cx + q.x * Math.cos(r)) * K, placementY: (cy + q.x * Math.sin(r)) * K, rotation: rot, customWidthMM: q.w, customDepthMM: 600, elevationHeight: q.h, elevationBottom: q.b },
    }) as unknown as FloorMapShape
  );
}

test('R1–R2: a piece of furniture goes into the next room whole, held by any part, in every turn', () => {
  const broken: string[] = [];
  const layout = (ps: FloorMapShape[]) => ps.map((p) => ({ x: xOf(p) - xOf(ps[0]), y: (objectPlacement(p).center.y - objectPlacement(ps[0]).center.y) / K }));
  const rigid = (a: FloorMapShape[], b: FloorMapShape[]) => layout(a).every((q, i) => Math.hypot(q.x - layout(b)[i].x, q.y - layout(b)[i].y) < 1);
  for (const rot of TURNS) {
    const base = furniture(2000, 3000, rot);
    for (const lead of base) {
      const parts = [lead, ...base.filter((p) => p !== lead)];
      const d = 5000 - xOf(lead);
      const there = step(parts, xOf(lead) + d, 5000);
      if (!there.every((p) => xOf(p) > FAR && !inWall(p))) broken.push(`R1 ${lead.id}@${rot} x ${there.map((p) => Math.round(xOf(p))).join(',')}`);
      if (!rigid(there, parts)) broken.push(`R1 stel ${lead.id}@${rot}`);
      const stays = step(parts, xOf(lead) + (3000 - xOf(lead)), 3000);
      if (!stays.every((p) => xOf(p) < FACE && !inWall(p))) broken.push(`R2 ${lead.id}@${rot} x ${stays.map((p) => Math.round(xOf(p))).join(',')}`);
    }
  }
  assert.equal(broken.length, 0, broken.slice(0, 8).join(' · '));
});

test('R4: in 3D the hand on the wall face is not on the floor behind it; looking down over it, the floor counts', () => {
  // The eye in room A at 1 600 mm, 1 500 mm from the wall. Three.js space in mm: x, y up, z = plan y.
  const eye = { x: 1440, y: 1600, z: 3000 };
  // Aimed at the wall's face at 1 000 mm: the ray goes on down to the floor behind the wall in room B.
  const behind = { x: 1440 + (1500 / 600) * 1600, y: 0, z: 3000 };
  assert.equal(floorUnderHand(eye, behind, [wall], K), null);
  // Seen from far above (an overview), the ray passes over the wall to room B's floor.
  const above = { x: 1440, y: 9000, z: 3000 };
  const hit = floorUnderHand(above, { x: 5000, y: 0, z: 3000 }, [wall], K);
  assert.ok(hit && hit.x / K > FAR, 'ovanifrån räknas golvet i nästa rum');
});

test('Klistra in: what was cut goes where the pointer is; a copy goes beside unless the pointer is in another room', () => {
  const cabinet = object('o', STANDING.find((d) => d.wallBehavior.attachesToWall)!.id, 1500, 3000);
  const shapes = [...WORLD];
  // Cut, pointer in room B: there, out of the wall.
  const toB = pasteSpot([cabinet], { x: 5000 * K, y: 2000 * K }, true, shapes, null);
  assert.ok(toB && Math.abs(xOf(cabinet) + toB.x / K - 5000) < 200 && Math.abs(toB.y / K + 1000) < 200, `klippt till B: ${JSON.stringify(toB)}`);
  // Cut, pointer in the wall: it lands next to the wall, not in it.
  const inWallSpot = pasteSpot([cabinet], { x: 3000 * K, y: 3000 * K }, true, shapes, null)!;
  const landed = object('o', cabinet.metadata!.unifiedObjectId as string, xOf(cabinet) + inWallSpot.x / K, 3000);
  assert.ok(!inWall(landed), `klippt i väggen landar x ${Math.round(xOf(landed))}`);
  // Copy, pointer in the same room: as before (beside the original).
  assert.equal(pasteSpot([cabinet], { x: 1000 * K, y: 3000 * K }, false, shapes, null), null);
  // Copy, pointer in room B: there.
  const copyB = pasteSpot([cabinet], { x: 5000 * K, y: 3000 * K }, false, shapes, null);
  assert.ok(copyB && xOf(cabinet) + copyB.x / K > FAR, `kopia till B: ${JSON.stringify(copyB)}`);
  // A wall on the clipboard: as before.
  assert.equal(pasteSpot([wall], { x: 5000 * K, y: 3000 * K }, true, shapes, null), null);
});

test('R6 Inte ovanpå: carried into a room where armchairs stand at the hand, a sofa stands beside them, never on them (F-57)', () => {
  const chairs = [object('c1', 'furniture_armchair', 4200, 4000), object('c2', 'furniture_armchair', 5100, 4000)];
  const sofa = object('s', 'furniture_sofa_3', 1500, 4000);
  const all = [sofa, ...chairs, ...WORLD];
  const s = settleUnit({ lead: sofa, members: [], target: { x: 4650 * K, y: 4000 * K }, shapes: all, planId: null, attached: false, free: false, reach, hand: { x: 4650 * K, y: 4000 * K }, into: { x: 4650 * K, y: 4000 * K } });
  const moved = movedShape(sofa, s.parts.find((p) => p.id === 's')!, all);
  const box = clearBoxOf(moved)!;
  const over = chairs.filter((c) => {
    const b = clearBoxOf(c)!;
    return Math.min(box.maxX, b.maxX) - Math.max(box.minX, b.minX) > 1 * K && Math.min(box.maxY, b.maxY) - Math.max(box.minY, b.minY) > 1 * K;
  });
  assert.deepEqual(over.map((c) => c.id), [], `sofa at ${Math.round(xOf(moved))}`);
});
