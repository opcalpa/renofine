/**
 * An opening without a door is open (Carl 16 dec: "dra ett matbord och placera det mellan denna öppning"): what fits
 * through it moves through it and may stand in it; its sides and the wall over it still stop things, and a door does.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { ALL_OBJECTS } from '@/components/floormap/objectLibrary';
import { clearBoxOf, wallClearBoxes } from '@/components/floormap/editor/objects/objectClearance';
import { objectPlacement } from '@/components/floormap/editor/objects/objectModel';
import { movedShape, settleUnit } from '@/components/floormap/editor/objects/settleUnit';
import { floorUnderHand } from '@/components/floormap/3d/utils/handOnFloor';
import { openingFloors } from '@/components/floormap/3d/utils/openingFloors';
import { resolveOpenings } from '@/components/floormap/3d/utils/sceneModel';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const reach = { capture: 150 * K, release: 250 * K, edge: 60 * K, alongMm: 60 };

// Kitchen to x = 2 940, living room from 3 060; the wall between them, 8 000 long, with one opening at its middle.
const room = (id: string, x0: number, x1: number) =>
  ({ id, type: 'room', name: id, coordinates: { points: [{ x: x0 * K, y: 0 }, { x: x1 * K, y: 0 }, { x: x1 * K, y: 8000 * K }, { x: x0 * K, y: 8000 * K }] } }) as unknown as FloorMapShape;
const world = (kind: string, widthMM: number, heightMM = 2100) =>
  [
    { id: 'w', type: 'wall', thicknessMM: 120, heightMM: 2400, coordinates: { x1: 3000 * K, y1: 0, x2: 3000 * K, y2: 8000 * K } },
    { id: 'o', type: 'opening', openingKind: kind, parentWallId: 'w', positionOnWall: 0.5, metadata: { widthMM, heightMM }, coordinates: { x1: 0, y1: 0, x2: 0, y2: 0 } },
    room('kitchen', 0, 2940),
    room('living', 3060, 7000),
  ] as unknown as FloorMapShape[];

const thing = (def: string, xMM: number, yMM: number, rotation = 0) =>
  ({
    id: 't',
    type: 'freehand',
    coordinates: { points: [] },
    rotation,
    metadata: { isUnifiedObject: true, unifiedObjectId: def, placementX: xMM * K, placementY: yMM * K, rotation },
  }) as unknown as FloorMapShape;

/** Dragged in steps from where it stands to `toX`, the hand on the thing's own middle. */
function drag(start: FloorMapShape, toX: number, shapes: FloorMapShape[], members: FloorMapShape[] = []): FloorMapShape[] {
  let parts = [start, ...members];
  const from = objectPlacement(start).center;
  for (let k = 1; k <= 12; k++) {
    const x = from.x + ((toX * K - from.x) * k) / 12;
    const all = [...shapes, ...parts];
    const s = settleUnit({ lead: parts[0], members: parts.slice(1), target: { x, y: from.y }, shapes: all, planId: null, attached: false, free: false, reach, hand: { x: toX * K - from.x, y: 0 }, into: { x, y: from.y } });
    parts = parts.map((p) => movedShape(p, s.parts.find((m) => m.id === p.id)!, all));
  }
  return parts;
}
const xOf = (s: FloorMapShape) => objectPlacement(s).center.x / K;
const inWall = (s: FloorMapShape, shapes: FloorMapShape[]) => {
  const b = clearBoxOf(s)!;
  return wallClearBoxes(shapes, null).some(
    (w) => Math.min(b.maxX, w.maxX) - Math.max(b.minX, w.minX) > 0.02 && Math.min(b.maxY, w.maxY) - Math.max(b.minY, w.minY) > 0.02 && Math.min(b.top, w.top) - Math.max(b.bottom, w.bottom) > 1
  );
};

const STANDING = ALL_OBJECTS.filter(
  (d) => !d.wallBehavior.penetratesWall && d.wallBehavior.mount !== 'ceiling' && !(d.wallBehavior.defaultElevationMM > 0) && d.grammar?.kind !== 'rug'
);

const TABLE = STANDING.find((d) => /matbord/i.test(d.name) && d.dimensions.width > 800)!.id;

test('every standing sort that fits the opening stops where the hand puts it, also in the middle of the wall, and goes through', () => {
  const shapes = world('passage', 3000);
  const broken: string[] = [];
  let tried = 0;
  for (const def of STANDING) {
    for (const rot of [0, 90, 180, 270]) {
      const start = thing(def.id, 1400, 4000, rot);
      const box = clearBoxOf(start)!;
      if (box.maxX / K > 2900 || (box.maxY - box.minY) / K > 2900 || box.top > 2100) continue;
      tried++;
      for (const to of [3000, 2700, 3300, 5000]) {
        const [end] = drag(start, to, shapes);
        if (Math.abs(xOf(end) - to) > 65 || inWall(end, shapes)) broken.push(`${def.id}@${rot} till ${to}: ${Math.round(xOf(end))}`);
      }
    }
  }
  assert.ok(tried > 10, `bara ${tried} prövade`);
  assert.equal(broken.length, 0, `${broken.length} brott: ${broken.slice(0, 8).join(' · ')}`);
});

test('a door, a window, the side of the opening and a lower opening stop the table as a wall does', () => {
  const id = TABLE;
  const stands = (shapes: FloorMapShape[], y = 4000) => {
    const [end] = drag(thing(id, 1400, y), 3000, shapes);
    assert.ok(xOf(end) < 2940 && !inWall(end, shapes), `x ${xOf(end)}`);
  };
  stands(world('door', 3000));
  stands(world('sliding', 3000));
  stands(world('window', 3000));
  stands(world('passage', 3000), 2600); // half in front of the opening's side
  stands(world('passage', 800)); // wider than the opening
  stands(world('passage', 3000, 600)); // a hatch lower than the table
});

test('a table with its chair goes into the opening as one', () => {
  const shapes = world('passage', 3000);
  const table = thing(TABLE, 1400, 4000);
  const chair = { ...thing(TABLE, 1400, 4000), id: 'c' } as FloorMapShape;
  const parts = drag(table, 3000, shapes, [chair]);
  assert.ok(parts.every((p) => Math.abs(xOf(p) - 3000) < 65), parts.map(xOf).join(','));
});

test('in 3D the floor seen through the opening counts, the floor behind the wall beside it does not', () => {
  const shapes = world('passage', 1200);
  const eye = { x: 1000, y: 1600, z: 4000 };
  assert.ok(floorUnderHand(eye, { x: 4500, y: 0, z: 4000 }, shapes, K));
  assert.equal(floorUnderHand({ ...eye, z: 2000 }, { x: 4500, y: 0, z: 2000 }, shapes, K), null);
  assert.equal(floorUnderHand(eye, { x: 4500, y: 0, z: 4000 }, world('door', 1200), K), null);
});

test('3D: the floor goes on through the opening, each room to the middle of the wall; a window has none', () => {
  // Scene coordinates are mm.
  const mm = (kind: string, rooms: string[]) => {
    const shapes = world(kind, 1200).map((s) => JSON.parse(JSON.stringify(s)) as FloorMapShape);
    const w = shapes.find((s) => s.type === 'wall')!;
    w.coordinates = { x1: 3000, y1: 0, x2: 3000, y2: 8000 } as FloorMapShape['coordinates'];
    for (const r of shapes.filter((s) => s.type === 'room')) {
      r.coordinates = { points: (r.coordinates as { points: { x: number; y: number }[] }).points.map((p) => ({ x: p.x / K, y: p.y / K })) };
    }
    const floors = openingFloors(resolveOpenings(shapes.filter((s) => s.type === 'opening'), [w], shapes), shapes.filter((s) => rooms.includes(s.id)));
    return floors.map((f) => {
      const xs = (f.room.coordinates as { points: { x: number }[] }).points.map((p) => Math.round(p.x));
      return `${f.roomId} ${Math.min(...xs)}-${Math.max(...xs)}`;
    }).sort();
  };
  assert.deepEqual(mm('passage', ['kitchen', 'living']), ['kitchen 2940-3000', 'living 3000-3060']);
  assert.deepEqual(mm('passage', ['kitchen']), ['kitchen 2940-3060']);
  assert.deepEqual(mm('window', ['kitchen', 'living']), []);
});
