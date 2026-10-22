/**
 * Rooms on top of each other (utils/roomOverlaps.ts): the pair is found, the floor
 * area counts the shared floor once, and Se över ritningen offers the room shaped by
 * hand back to its walls (BACKLOG import-overlapping-rooms-and-area-2026-10-22).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { overlapExcessM2, roomOverlaps } from '@/components/floormap/utils/roomOverlaps';
import { planAreas } from '@/components/floormap/utils/planAreas';
import { planReview } from '@/components/floormap/editor/review/planReview';
import { planTakeoff } from '@/components/floormap/editor/takeoff/planTakeoff';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1; // world units per mm
useFloorMapStore.setState({ currentPlanId: 'p', scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });

/** An axis-aligned room, corners in mm; area in m² as the planner stores it. */
const room = (id: string, name: string, x1: number, y1: number, x2: number, y2: number, metadata: Record<string, unknown> = {}): FloorMapShape =>
  ({
    id,
    type: 'room',
    name,
    planId: 'p',
    area: ((x2 - x1) * (y2 - y1)) / 1e6,
    metadata,
    coordinates: {
      points: [
        { x: x1 * K, y: y1 * K },
        { x: x2 * K, y: y1 * K },
        { x: x2 * K, y: y2 * K },
        { x: x1 * K, y: y2 * K },
      ],
    },
  }) as unknown as FloorMapShape;

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.01, `${a} ≈ ${b}`);

test('rooms side by side do not overlap; a shared edge is no overlap', () => {
  const rooms = [room('a', 'Kök', 0, 0, 4000, 3000), room('b', 'Hall', 4000, 0, 6000, 3000)];
  assert.equal(roomOverlaps(rooms).length, 0);
  assert.equal(overlapExcessM2(rooms), 0);
});

test('a sliver under the tolerance is a drawing slip, not an overlap', () => {
  const rooms = [room('a', 'Kök', 0, 0, 4000, 3000), room('b', 'Hall', 3950, 0, 6000, 3000)]; // 0,15 m²
  assert.equal(roomOverlaps(rooms).length, 0);
});

test('a room leaking over its neighbour is one pair, and the floor area counts the shared floor once', () => {
  const kitchen = room('a', 'Kök', 0, 0, 4000, 3000); // 12 m²
  const hall = room('b', 'HALL 2', 2000, 0, 6000, 3000, { manualShape: true }); // 12 m², 6 over the kitchen
  const [pair, ...rest] = roomOverlaps([kitchen, hall]);
  assert.equal(rest.length, 0);
  near(pair.m2, 6);
  const areas = planAreas([kitchen, hall], 'p');
  near(areas.overlapM2, 6);
  near(areas.floorM2, 18);
});

test('three rooms on the same spot: the floor they share is still counted once', () => {
  const rooms = [room('a', 'A', 0, 0, 2000, 2000), room('b', 'B', 0, 0, 2000, 2000), room('c', 'C', 0, 0, 2000, 2000)];
  assert.equal(roomOverlaps(rooms).length, 3);
  near(overlapExcessM2(rooms), 8);
  near(planAreas(rooms, 'p').floorM2, 4);
});

test('Mängder for the whole plan takes the overlap off the floor too', () => {
  const kitchen = room('a', 'Kök', 0, 0, 4000, 3000);
  const hall = room('b', 'HALL 2', 2000, 0, 6000, 3000, { manualShape: true });
  const t = planTakeoff([kitchen, hall], 'p', 2500);
  near(t.overlapSqm, 6);
  assert.ok(t.floorSqm < 24 - 5.9, `floor ${t.floorSqm} counts the overlap once`);
});

test('a room shaped by hand with no walls round it: Rätta cuts the shared part off it, never a new room on top', () => {
  const kitchen = room('a', 'Kök', 0, 0, 4000, 3000);
  const hall = room('b', 'HALL 2', 2000, 0, 6000, 3000, { manualShape: true });
  const [f] = planReview([kitchen, hall], 'p').filter((x) => x.kind === 'overlap');
  assert.ok(f?.fix);
  assert.equal(f.text.key, 'planReview.overlapCut');
  assert.equal(f.roomId, 'b');
  assert.equal(f.fix.changes.length, 1);
  const after = [kitchen, { ...hall, ...f.fix.changes[0].updates } as FloorMapShape];
  near(after[1].area ?? 0, 6);
  assert.equal(roomOverlaps(after).length, 0);
  near(planAreas(after, 'p').floorM2, 18);
  assert.equal(planReview(after, 'p').filter((x) => x.kind === 'overlap').length, 0);
});

test('a room shaped by hand inside a closed wall loop: Rätta lets it follow its walls', () => {
  const wall = (id: string, x1: number, y1: number, x2: number, y2: number) =>
    ({ id, type: 'wall', planId: 'p', thicknessMM: 100, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K } }) as unknown as FloorMapShape;
  const walls = [wall('w1', 2000, 0, 6000, 0), wall('w2', 6000, 0, 6000, 3000), wall('w3', 6000, 3000, 2000, 3000), wall('w4', 2000, 3000, 2000, 0)];
  const kitchen = room('a', 'Kök', 0, 0, 3000, 3000);
  const hall = room('b', 'HALL 2', 1500, 0, 6000, 3000, { manualShape: true });
  const [f] = planReview([...walls, kitchen, hall], 'p').filter((x) => x.kind === 'overlap');
  assert.equal(f.text.key, 'planReview.overlapManual');
  const md = f.fix?.changes[0].updates.metadata as Record<string, unknown>;
  assert.equal(md.manualShape, undefined);
  assert.equal(md.boundToWalls, true);
});

test('two rooms that both follow walls are only shown, never righted', () => {
  const [f] = planReview([room('a', 'Kök', 0, 0, 4000, 3000), room('b', 'Hall', 2000, 0, 6000, 3000)], 'p').filter((x) => x.kind === 'overlap');
  assert.equal(f.text.key, 'planReview.overlap');
  assert.equal(f.fix, undefined);
});

test('a dismissed overlap stays away, and rooms on another plan are not compared', () => {
  const kitchen = room('a', 'Kök', 0, 0, 4000, 3000);
  const hall = room('b', 'Hall', 2000, 0, 6000, 3000);
  const [f] = planReview([kitchen, hall], 'p').filter((x) => x.kind === 'overlap');
  assert.equal(planReview([kitchen, hall], 'p', [f.id]).filter((x) => x.kind === 'overlap').length, 0);
  const other = { ...hall, planId: 'q' } as FloorMapShape;
  assert.equal(planReview([kitchen, other], 'p').filter((x) => x.kind === 'overlap').length, 0);
});

test('the import asks about a room it laid over another, never about the room that was already there', async () => {
  const { leakedRooms } = await import('@/components/floormap/editor/importSelfCheck');
  const kitchen = room('a', 'Kök', 0, 0, 4000, 3000);
  const bath = room('c', 'Badrum', 4000, 0, 6000, 2000);
  const hall = { ...room('b', 'HALL 2', 2000, 0, 7000, 3000), metadata: { importId: 'imp' } } as FloorMapShape;
  const shapes = [kitchen, bath, hall];
  const [row, ...rest] = leakedRooms([hall], shapes, 'p');
  assert.equal(rest.length, 0);
  assert.equal(row.room.id, 'b');
  assert.deepEqual(row.over.map((r) => r.id).sort(), ['a', 'c']);
  near(row.m2, 6 + 4);
  // Settled: not asked again.
  const settled = { ...hall, metadata: { importId: 'imp', checked: true } } as FloorMapShape;
  assert.equal(leakedRooms([settled], [kitchen, bath, settled], 'p').length, 0);
  // Of two imported rooms, the larger is the one that ran over.
  const k2 = { ...kitchen, metadata: { importId: 'imp' } } as FloorMapShape;
  const [both] = leakedRooms([k2, hall], [k2, hall], 'p');
  assert.equal(both.room.id, 'b');
});
