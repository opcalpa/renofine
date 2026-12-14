/**
 * Nothing stands with its back in a doorway (import-fixture-faces-room, Gotlandsgatan 14 dec: the wc was put against
 * the wall its door is in). The import moves it to the nearest free wall, flush; with none near, "Se över ritningen"
 * asks: Ta bort saken · Ta bort dörren.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hostWall } from '@/lib/vectorPlan/fixtureWall';
import type { PlanOpening, PlanWall } from '@/lib/vectorPlan/planWalls';
import type { Fixture } from '@/lib/vectorPlan/fixtureShapes';
import { useFloorMapStore } from '@/components/floormap/store';
import { planReview } from '@/components/floormap/editor/review/planReview';
import type { FloorMapShape } from '@/components/floormap/types';

// Gotlandsgatan's wc as read: 472 × 370, 47 mm off the door wall below it, 243 mm off the left wall.
const wc = { x: 1000, y: 1000, w: 472, h: 370, rotationDeg: 0, layer: '', room: 0, againstWall: true, inner: false, drains: 0, rounded: false, picture: true } as Fixture;
const doorWall: PlanWall = { x1: 0, y1: 1307, x2: 2000, y2: 1307, thicknessMm: 150 }; // horizontal, below
const leftWall: PlanWall = { x1: 471, y1: 2000, x2: 471, y2: 0, thicknessMm: 100 }; // vertical, 529 to the left
const door: PlanOpening = { wallIndex: 0, t: 0.45, widthMm: 700, kind: 'door' };

test('a wc read against the wall its door is in goes to the free wall beside it, flush and turned to it', () => {
  assert.equal(hostWall(wc, [doorWall, leftWall])?.wallIndex, 0, 'without the door it stands against the nearest wall, as before');
  const h = hostWall(wc, [doorWall, leftWall], [door]);
  assert.equal(h?.wallIndex, 1);
  assert.equal(Math.round(h!.rotationDeg), -90);
  // Its back on the left wall's face: 50 mm from the centre line, on the room's side.
  assert.equal(h!.perpendicularOffset, 50);
  assert.equal(h!.depth, 472);
});

test('a window behind it does not move it, and nothing is moved further than 400 mm', () => {
  assert.equal(hostWall(wc, [doorWall, leftWall], [{ ...door, kind: 'window' }])?.wallIndex, 0);
  const far: PlanWall = { ...leftWall, x1: 200, x2: 200 };
  assert.equal(hostWall(wc, [doorWall, far], [door])?.wallIndex, 0, 'no free wall near: it stays, and the review asks');
});

const K = 0.1;
useFloorMapStore.setState({ currentPlanId: 'p', scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const wall = { id: 'w', type: 'wall', planId: 'p', thicknessMM: 100, heightMM: 2400, coordinates: { x1: 0, y1: 0, x2: 3000 * K, y2: 0 } } as unknown as FloorMapShape;
const opening = (kind: FloorMapShape['openingKind']) =>
  ({ id: 'd', type: 'opening', planId: 'p', openingKind: kind, parentWallId: 'w', positionOnWall: 0.5, coordinates: { points: [] }, metadata: { widthMM: 800 } }) as unknown as FloorMapShape;
const thing = (from: number, extra: Partial<FloorMapShape['wallRelative']> = {}) =>
  ({ id: 't', type: 'freehand', planId: 'p', name: 'Toalett', coordinates: { points: [] }, wallRelative: { wallId: 'w', distanceFromWallStart: from, perpendicularOffset: 50, elevationBottom: 0, width: 370, height: 800, depth: 470, ...extra } }) as unknown as FloorMapShape;
const asked = (shapes: FloorMapShape[]) => planReview(shapes, 'p').filter((f) => f.kind === 'objectInDoorway');

test('a wc in front of a door is asked about: Ta bort toalett · Ta bort dörren', () => {
  const [f] = asked([wall, opening('door'), thing(1300)]);
  assert.ok(f);
  assert.equal(f.text.fallback, '{{thing}} står i dörren');
  assert.deepEqual(f.choices!.map((c) => c.fix.remove), [['t'], ['d']]);
  assert.equal(asked([wall, opening('passage'), thing(1300)])[0].text.fallback, '{{thing}} står i öppningen');
});

test('beside the door, over it, a shallow outlet or in front of a window: nothing is asked', () => {
  assert.equal(asked([wall, opening('door'), thing(200)]).length, 0, 'beside');
  assert.equal(asked([wall, opening('door'), thing(1300, { elevationBottom: 2200 })]).length, 0, 'over');
  assert.equal(asked([wall, opening('door'), thing(1300, { depth: 50 })]).length, 0, 'an outlet');
  assert.equal(asked([wall, opening('window'), thing(1300)]).length, 0, 'a window');
});

// Gotlandsgatan's bathroom as the import drew it: 1 110 × 1 870 mm, the door 753 mm wide at the north wall's east
// end, the wc with its back in the doorway. Beside the door there is 357 mm, the wc is 449: it fits nowhere on that
// wall. The west wall has room just inside the door, past the walk through it.
const B = (x: number) => x * K;
const bathWalls = [
  { id: 'n', c: [0, 0, 1110, 0] }, { id: 'e', c: [1110, 0, 1110, 1870] }, { id: 's', c: [1110, 1870, 0, 1870] }, { id: 'v', c: [0, 1870, 0, 0] },
].map(({ id, c }) => ({ id, type: 'wall', planId: 'p', thicknessMM: 100, heightMM: 2400, coordinates: { x1: B(c[0]), y1: B(c[1]), x2: B(c[2]), y2: B(c[3]) } }) as unknown as FloorMapShape);
const bath = { id: 'r', type: 'room', planId: 'p', name: 'BADRUM', coordinates: { points: [{ x: 0, y: 0 }, { x: B(1110), y: 0 }, { x: B(1110), y: B(1870) }, { x: 0, y: B(1870) }] } } as unknown as FloorMapShape;
const bathDoor = { id: 'd', type: 'opening', planId: 'p', openingKind: 'door', parentWallId: 'n', positionOnWall: (1110 - 753 / 2) / 1110, coordinates: { points: [] }, metadata: { widthMM: 753 } } as unknown as FloorMapShape;
const bathWc = { id: 't', type: 'freehand', planId: 'p', name: 'WC', coordinates: { points: [{ x: B(470), y: B(285) }] }, metadata: { placementX: B(470), placementY: B(285) }, wallRelative: { wallId: 'n', distanceFromWallStart: 245, perpendicularOffset: 50, elevationBottom: 0, width: 449, height: 800, depth: 470 } } as unknown as FloorMapShape;

test('a wc in the doorway is offered the next wall first: inside the room, past the walk through the door', () => {
  const [f] = asked([...bathWalls, bath, bathDoor, bathWc]);
  assert.equal(f.choices!.length, 3);
  assert.equal(f.choices![0].text.fallback, 'Flytta till väggen bredvid');
  const u = f.choices![0].fix.changes[0].updates;
  assert.equal(u.wallRelative?.wallId, 'v');
  // The west wall runs north from (0, 1 870): its left normal points east, into the room, so its face there is +50.
  assert.equal(u.wallRelative?.perpendicularOffset, 50, 'its back on the west wall\'s face, on the room\'s side');
  const at = (u.metadata as { placementX: number; placementY: number });
  assert.ok(at.placementX / K > 0 && at.placementX / K < 600, 'against the west wall');
  assert.ok(at.placementY / K - 449 / 2 >= 400, 'past the 400 mm walk through the door');
  assert.ok(at.placementY / K < 1000, 'the nearest such spot, just inside the door');
});

test('a room with no wall it fits on still asks only Ta bort saken · Ta bort dörren', () => {
  const tiny = { ...bathWc, wallRelative: { ...bathWc.wallRelative!, width: 1500 } } as unknown as FloorMapShape;
  const [f] = asked([...bathWalls, bath, bathDoor, tiny]);
  assert.deepEqual(f.choices!.map((c) => c.fix.remove), [['t'], ['d']]);
});
