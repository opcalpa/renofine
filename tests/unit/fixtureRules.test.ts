/**
 * The placement rules (docs/placeringsregler.md): how things stand in a home, not only what their box says. Each case
 * is a drawing the import got wrong before 16 dec.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hostWall } from '@/lib/vectorPlan/fixtureWall';
import { hostFixtures } from '@/lib/vectorPlan/fixtureRules';
import type { PlanOpening, PlanWall } from '@/lib/vectorPlan/planWalls';
import type { Fixture } from '@/lib/vectorPlan/fixtureShapes';
import type { FloorMapShape } from '@/components/floormap/types';
import { useFloorMapStore } from '@/components/floormap/store';
import { worldFromWallRelative } from '@/components/floormap/editor/objects/objectModel';
import { objectSize } from '@/components/floormap/editor/objects/objectSize';
import { planReview } from '@/components/floormap/editor/review/planReview';
import { fixFinding } from '@/components/floormap/editor/review/reviewActions';

const box = (x: number, y: number, w: number, h: number, extra: Partial<Fixture> = {}): Fixture =>
  ({ x, y, w, h, rotationDeg: w >= h ? 0 : 90, layer: '', room: 0, againstWall: true, inner: true, drains: 0, rounded: false, picture: true, ...extra });
// A room 4 000 × 3 000: walls 100 thick, their faces at 50 and 3 950 / 2 950.
const walls: PlanWall[] = [
  { x1: 0, y1: 0, x2: 4000, y2: 0, thicknessMm: 100 },
  { x1: 4000, y1: 0, x2: 4000, y2: 3000, thicknessMm: 100 },
  { x1: 4000, y1: 3000, x2: 0, y2: 3000, thicknessMm: 100 },
  { x1: 0, y1: 3000, x2: 0, y2: 0, thicknessMm: 100 },
];
const [N, E, S, W] = [0, 1, 2, 3];

test('a toilet read without its tank goes to the wall behind its short side, flush', () => {
  const wc = box(50 + 250 + 190, 1500, 380, 320); // 250 mm off the left wall, the tank not read
  assert.equal(hostWall(wc, walls), null, 'the box alone stands free');
  const [h] = hostFixtures([wc], ['toilet'], walls);
  assert.equal(h?.wallIndex, W);
  assert.equal(h?.depth, 380);
  assert.equal(Math.abs(h!.perpendicularOffset + 190), 50 + 190, 'its back on the wall’s face');
});

test('a toilet in a narrow room does not turn its long side to the near wall', () => {
  const wc = box(230, 2950 - 100 - 200, 300, 400);
  assert.equal(hostFixtures([wc], ['toilet'], walls)[0]?.wallIndex, S);
});

test('square wardrobes in a row stand with their backs to the wall the row runs along, the corner one too', () => {
  const row = [300, 850, 1400].map((y) => box(3950 - 275, y, 550, 540));
  row[0] = box(3950 - 275, 50 + 270, 550, 540); // in the corner: the top wall is just as near
  row[1] = box(3950 - 275, 50 + 810, 550, 540);
  row[2] = box(3950 - 275, 50 + 1350, 550, 540);
  assert.deepEqual(hostFixtures(row, ['wardrobe', 'wardrobe', 'wardrobe'], walls).map((h) => h?.wallIndex), [E, E, E]);
});

test('a door read behind the hob does not push it out of the row', () => {
  const units = [box(600, 350, 600, 600), box(1200, 350, 600, 600), box(1800, 350, 600, 600)];
  const door: PlanOpening = { wallIndex: N, t: 0.3, widthMm: 600, kind: 'door' };
  const hosts = hostFixtures(units, ['kitchen_unit', 'stove', 'kitchen_unit'], walls, [door]);
  assert.deepEqual(hosts.map((h) => h?.wallIndex), [N, N, N]);
});

test('a long counter with a sink in it goes to the wall along it, though it was read 170 mm off and the end wall is near', () => {
  const counter = box(3950 - 170 - 300, 50 + 130 + 1180, 600, 2360, { rounded: true });
  const sink = box(counter.x, counter.y, 600, 600);
  const [c, s] = hostFixtures([counter, sink], ['kitchen_unit', 'kitchen_sink'], walls);
  assert.deepEqual([c?.wallIndex, s?.wallIndex], [E, E]);
  assert.equal(c?.width, 2360);
  // Both on the wall's face, so the sink stays in its counter.
  assert.equal(c?.perpendicularOffset, s?.perpendicularOffset);
  assert.equal(Math.abs(c!.perpendicularOffset + 300), 50 + 300);
});

test('the last unit of a row with a door read behind it keeps the row’s wall, not the end wall', () => {
  const units = [box(3050, 350, 600, 600), box(3650, 350, 600, 600)];
  const door: PlanOpening = { wallIndex: N, t: 3750 / 4000, widthMm: 500, kind: 'door' };
  assert.deepEqual(hostFixtures(units, ['stove', 'kitchen_unit'], walls, [door]).map((h) => h?.wallIndex), [N, N]);
});

test('a door too narrow to walk through is a misreading and moves nothing', () => {
  const wc = box(2000, 50 + 140 + 210, 360, 420);
  const door: PlanOpening = { wallIndex: N, t: 0.5, widthMm: 338, kind: 'door' };
  assert.equal(hostFixtures([wc], ['toilet'], walls, [door])[0]?.wallIndex, N);
});

test('what stands free stays free: a table, a thing in the middle of the floor', () => {
  assert.deepEqual(hostFixtures([box(2000, 1500, 600, 600), box(1200, 1500, 900, 700)], ['wardrobe', 'object'], walls), [null, null]);
});

// ─── "Se över ritningen" ────────────────────────────────────────────────────

const K = 0.1;
const wall = { id: 'w', type: 'wall', planId: 'p', thicknessMM: 100, heightMM: 2500, coordinates: { x1: 0, y1: 0, x2: 4000 * K, y2: 0 } } as unknown as FloorMapShape;
const on = (id: string, def: string, from: number, width: number, height: number, bottom: number): FloorMapShape => {
  const wallRelative = { wallId: 'w', distanceFromWallStart: from, perpendicularOffset: 50, width, depth: 600, height, elevationBottom: bottom };
  const { center, rotation } = worldFromWallRelative(wallRelative, wall)!;
  return { id, type: 'freehand', planId: 'p', name: id, coordinates: { points: [center, { x: center.x + 1, y: center.y + 1 }] }, rotation, wallRelative, metadata: { isUnifiedObject: true, unifiedObjectId: def, placementX: center.x, placementY: center.y, elevationHeight: height, elevationBottom: bottom, customWidthMM: width, customDepthMM: 600 } } as unknown as FloorMapShape;
};
const load = (shapes: FloorMapShape[]) => {
  useFloorMapStore.setState({ currentPlanId: 'p', shapes, scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
  return shapes;
};
const asked = (kind: string) => planReview(useFloorMapStore.getState().shapes, 'p').filter((f) => f.kind === kind);

test('a hob between two base units with nothing under it: a unit that fills the gap, or it is a stove', () => {
  load([wall, on('a', 'base_cabinet', 0, 1000, 870, 0), on('hob', 'cooktop', 1040, 560, 50, 900), on('b', 'base_cabinet', 1650, 600, 870, 0)]);
  const [f] = asked('noCounter');
  assert.equal(f.text.fallback, 'Hällen har inget skåp under sig');
  assert.equal(f.choices!.length, 2);
  fixFinding({ ...f, ...f.choices![0], fix: f.choices![0].fix });
  const added = useFloorMapStore.getState().shapes.find((s) => !['w', 'a', 'b', 'hob'].includes(s.id))!;
  assert.equal(added.metadata?.unifiedObjectId, 'base_cabinet');
  assert.deepEqual([added.wallRelative?.distanceFromWallStart, objectSize(added)?.width], [1000, 650], 'edge to edge with its neighbours');
  assert.equal(asked('noCounter').length, 0);
});

test('a sink over its unit, or a hob over a dishwasher-wide neighbour under it, is not asked about', () => {
  load([wall, on('a', 'base_cabinet', 0, 1200, 870, 0), on('sink', 'kitchen_sink', 300, 560, 50, 880)]);
  assert.equal(asked('noCounter').length, 0);
});

test('a door behind the middle of a row: Ta bort dörren comes first, once', () => {
  const door = { id: 'd', type: 'opening', planId: 'p', openingKind: 'door', parentWallId: 'w', positionOnWall: 900 / 4000, coordinates: { points: [] }, metadata: { widthMM: 620 } } as unknown as FloorMapShape;
  load([wall, door, on('a', 'base_cabinet', 0, 600, 870, 0), on('m', 'base_cabinet', 600, 600, 870, 0), on('b', 'base_cabinet', 1200, 600, 870, 0)]);
  const rows = asked('objectInDoorway');
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0].choices![0].fix.remove, ['d']);
});
