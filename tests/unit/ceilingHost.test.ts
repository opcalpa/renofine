/**
 * The ceiling as a host (object-host-ceiling-and-bath step 1): a downlight hangs
 * in its room's ceiling at the room's height, from a lowered ceiling's underside
 * when it is in one (and follows it), and comes along when the room is moved whole.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { applyPatches, makeUpdatePatch } from '@/components/floormap/editor/core/patches';
import { buildHostSyncPatches, objectHostOf } from '@/components/floormap/editor/objects/objectHost';
import { buildCeilingFollowPatches, ceilingHostOf, ceilingLineMM } from '@/components/floormap/editor/objects/ceilingHost';

const U = 0.1; // world units per mm

const room = (id: string, x: number, y: number, w: number, d: number): FloorMapShape =>
  ({
    id,
    type: 'room',
    name: 'Badrum',
    coordinates: { points: [{ x, y }, { x: x + w * U, y }, { x: x + w * U, y: y + d * U }, { x, y: y + d * U }] },
  }) as unknown as FloorMapShape;

/** A free object (no wall) with its centre at (x, y) mm. */
function free(id: string, defId: string, xMM: number, yMM: number, extra: Record<string, unknown> = {}): FloorMapShape {
  const c = { x: xMM * U, y: yMM * U };
  return {
    id,
    type: 'freehand',
    coordinates: { points: [c, { x: c.x + 1, y: c.y + 1 }] },
    rotation: 0,
    metadata: { isUnifiedObject: true, unifiedObjectId: defId, placementX: c.x, placementY: c.y, ...extra },
  } as unknown as FloorMapShape;
}

const heightOf = () => 2700;
const get = (shapes: FloorMapShape[], id: string) => shapes.find((s) => s.id === id)!;

test('a downlight hangs in the ceiling of the room it is in, at that room’s height', () => {
  const bath = room('bath', 0, 0, 3000, 2400);
  const light = free('dl', 'downlight', 1500, 1200);
  const at = ceilingHostOf(light, [bath, light]);
  assert.equal(at?.kind, 'ceiling');
  assert.equal(at?.kind === 'ceiling' && at.room.id, 'bath');
  assert.equal(ceilingLineMM(light, [bath, light], heightOf, 2400), 2700);
  // Outside every room: the fallback, and no host.
  const out = free('out', 'downlight', 9000, 9000);
  assert.equal(ceilingHostOf(out, [bath, out]), null);
  assert.equal(ceilingLineMM(out, [bath, out], heightOf, 2400), 2400);
});

test('a downlight in a lowered ceiling is hosted by it, hangs from its underside and follows it', () => {
  const bath = room('bath', 0, 0, 3000, 2400);
  const lowered = free('low', 'structure_lowered_ceiling', 1000, 600); // 1 200 × 800, 200 deep
  const inside = free('dl', 'downlight', 1200, 700);
  const beside = free('dl2', 'downlight', 2600, 2000);
  let shapes = applyPatches([bath, lowered, inside, beside], buildHostSyncPatches([bath, lowered, inside, beside], new Set(['dl', 'dl2'])));
  assert.equal(objectHostOf(get(shapes, 'dl'))?.id, 'low');
  assert.equal(objectHostOf(get(shapes, 'dl2')), null);
  assert.equal(ceilingLineMM(get(shapes, 'dl'), shapes, heightOf, 2400), 2500);
  assert.equal(ceilingLineMM(get(shapes, 'dl2'), shapes, heightOf, 2400), 2700);

  // The lowered ceiling moves 500 mm: the downlight in it comes along.
  const moved = { ...get(shapes, 'low'), metadata: { ...get(shapes, 'low').metadata, placementX: 1500 * U } } as FloorMapShape;
  shapes = shapes.map((s) => (s.id === 'low' ? moved : s));
  shapes = applyPatches(shapes, buildHostSyncPatches(shapes, new Set(['low'])));
  assert.equal(Math.round((get(shapes, 'dl').metadata!.placementX as number) / U), 1700);

  // Moved out of it, it lets go and hangs in the room's ceiling again.
  const out = { ...get(shapes, 'dl'), metadata: { ...get(shapes, 'dl').metadata, placementX: 2800 * U, placementY: 2200 * U } } as FloorMapShape;
  shapes = shapes.map((s) => (s.id === 'dl' ? out : s));
  shapes = applyPatches(shapes, buildHostSyncPatches(shapes, new Set(['dl'])));
  assert.equal(objectHostOf(get(shapes, 'dl')), null);
  assert.equal(ceilingLineMM(get(shapes, 'dl'), shapes, heightOf, 2400), 2700);
});

test('the room moved whole takes its ceiling fittings along; a reshaped room does not move them', () => {
  const bath = room('bath', 0, 0, 3000, 2400);
  const light = free('dl', 'downlight', 1500, 1200);
  const lamp = free('lamp', 'ceiling_lamp', 500, 500);
  const shapes = [bath, light, lamp];
  // Dragged by its name 1 000 mm to the right: every corner shifted the same.
  const pts = (bath.coordinates as { points: { x: number; y: number }[] }).points;
  const shifted = makeUpdatePatch(bath, { coordinates: { points: pts.map((p) => ({ x: p.x + 1000 * U, y: p.y })) } as FloorMapShape['coordinates'] });
  const after = applyPatches(shapes, [shifted]);
  const follow = buildCeilingFollowPatches([shifted], after);
  assert.equal(follow.length, 2);
  const moved = applyPatches(after, follow);
  assert.equal(Math.round((get(moved, 'dl').metadata!.placementX as number) / U), 2500);
  assert.equal(Math.round((get(moved, 'lamp').metadata!.placementX as number) / U), 1500);

  // A lamp moved in the same step (the marquee took it) is not moved twice.
  assert.equal(buildCeilingFollowPatches([shifted, makeUpdatePatch(light, { rotation: 0 })], after).length, 1);

  // One corner dragged: the room changed shape, nothing hanging in it moves.
  const reshaped = makeUpdatePatch(bath, { coordinates: { points: pts.map((p, i) => (i === 1 ? { x: p.x + 500 * U, y: p.y } : p)) } as FloorMapShape['coordinates'] });
  assert.equal(buildCeilingFollowPatches([reshaped], applyPatches(shapes, [reshaped])).length, 0);
});
