/**
 * Planversioner (BACKLOG plan-versions-and-revision-clouds): what changed between two versions of
 * a plan, the clouds around it, and the revision row the title block prints.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countChanges, planDiff } from '@/components/floormap/editor/versions/planDiff';
import { cloudScallops, goneOutlines, revisionClouds } from '@/components/floormap/editor/versions/revisionClouds';
import {
  describeChanges,
  fromStoredShapes,
  nextRev,
  revLetterOf,
  revNumber,
  revisionRow,
  revisionRows,
  toStoredShapes,
  type PlanVersion,
} from '@/components/floormap/editor/versions/planVersions';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1; // world units per mm (the store's default scale)
const wall = (id: string, x1: number, y1: number, x2: number, y2: number, extra: Partial<FloorMapShape> = {}) =>
  ({ id, type: 'wall', planId: 'p', thicknessMM: 100, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K }, ...extra }) as FloorMapShape;
const door = (id: string, wallId: string, t = 0.5) =>
  ({ id, type: 'opening', openingKind: 'door', planId: 'p', parentWallId: wallId, positionOnWall: t, coordinates: { x1: 0, y1: 0, x2: 0, y2: 0 }, metadata: { widthMM: 900 } }) as FloorMapShape;
const cabinet = (id: string, xMm: number) =>
  ({
    id,
    type: 'symbol',
    planId: 'p',
    coordinates: { x: xMm * K, y: 0, width: 60, height: 60 },
    metadata: { isUnifiedObject: true, unifiedObjectId: 'base_cabinet_60' },
  }) as unknown as FloorMapShape;
const room = (id: string, pts: [number, number][], name = 'Hall') =>
  ({ id, type: 'room', planId: 'p', name, coordinates: { points: pts.map(([x, y]) => ({ x: x * K, y: y * K })) } }) as FloorMapShape;

const flat = (): FloorMapShape[] => [
  wall('n', 0, 0, 4000, 0),
  wall('e', 4000, 0, 4000, 3000),
  wall('s', 4000, 3000, 0, 3000),
  wall('w', 0, 3000, 0, 0),
  room('r', [[50, 50], [3950, 50], [3950, 2950], [50, 2950]]),
  cabinet('c1', 600),
  cabinet('c2', 1200),
];

const words = (key: string, o: { count: number }) => `${o.count} ${key.split('.').slice(2).join(' ')}`;

test('an unchanged plan gives no change and no cloud', () => {
  assert.deepEqual(planDiff(flat(), flat()), []);
  assert.deepEqual(revisionClouds([], flat(), flat(), 10), []);
});

test('selecting, hiding or locking a part is not a change', () => {
  const now = flat().map((s) => (s.id === 'n' ? { ...s, selected: true, hidden: true, locked: true, zIndex: 4 } : s));
  assert.deepEqual(planDiff(flat(), now), []);
});

test('a moved wall is moved, and the room that follows it gets no cloud of its own', () => {
  const now = flat().map((s) => {
    if (s.id === 'e') return wall('e', 4500, 0, 4500, 3000);
    if (s.id === 'r') return room('r', [[50, 50], [4450, 50], [4450, 2950], [50, 2950]]);
    return s;
  });
  const d = planDiff(flat(), now);
  assert.deepEqual(d.map((c) => [c.id, c.part, c.change]), [['e', 'wall', 'moved']]);
});

test('what follows from a place is not a change of its own: an opening’s copied coordinates, a room’s area, an object’s spot', () => {
  const withDoor = [...flat(), door('d', 's', 0.3)];
  const cached = withDoor.map((s) => (s.id === 'd' ? { ...s, coordinates: { x1: 120, y1: 300, x2: 210, y2: 300 } } : s));
  assert.deepEqual(planDiff(withDoor, cached), [], 'the door’s coordinates are drawn from its wall');

  const moved = flat().map((s) => {
    if (s.id === 'e') return wall('e', 4500, 0, 4500, 3000);
    if (s.id === 'r') return { ...room('r', [[50, 50], [4450, 50], [4450, 2950], [50, 2950]]), area: 12.8, metadata: { areaMM: 12.8e6 } };
    return s;
  });
  assert.deepEqual(planDiff(flat(), moved).map((c) => c.id), ['e'], 'the room’s new area follows the wall');

  const slid = flat().map((s) => (s.id === 'c1' ? { ...s, metadata: { ...s.metadata, placementX: 99 } } : s));
  assert.deepEqual(planDiff(flat(), slid).map((c) => [c.id, c.change]), [['c1', 'moved']]);
});

test('dragging one wall: the walls that stretch with it and a door that keeps its spot are not changes (blind review 22 okt)', () => {
  const was = [
    wall('n1', 0, 0, 2000, 0),
    wall('n2', 2000, 0, 4000, 0),
    wall('s1', 0, 3000, 2000, 3000),
    wall('s2', 2000, 3000, 4000, 3000),
    wall('m', 2000, 0, 2000, 3000),
    door('d', 'n2', 0.5),
  ];
  const now = [
    wall('n1', 0, 0, 2500, 0),
    wall('n2', 2500, 0, 4000, 0),
    wall('s1', 0, 3000, 2500, 3000),
    wall('s2', 2500, 3000, 4000, 3000),
    wall('m', 2500, 0, 2500, 3000),
    door('d', 'n2', 1 / 3),
  ];
  assert.deepEqual(planDiff(was, now).map((c) => [c.id, c.change]), [['m', 'moved']]);
  // A wall made longer on its own, with nothing moved beside it, is a changed wall.
  const longer = was.map((s) => (s.id === 'n1' ? wall('n1', -500, 0, 2000, 0) : s));
  assert.deepEqual(planDiff(was, longer).map((c) => [c.id, c.change]), [['n1', 'changed']]);
});

test('a room renamed is changed even when its walls stand still', () => {
  const now = flat().map((s) => (s.id === 'r' ? { ...s, name: 'Hall 2' } : s));
  assert.deepEqual(planDiff(flat(), now).map((c) => [c.id, c.change]), [['r', 'changed']]);
});

test('a new door is added; a door turned the other way is changed, not moved', () => {
  const withDoor = [...flat(), door('d', 's', 0.3)];
  assert.deepEqual(planDiff(flat(), withDoor).map((c) => [c.id, c.part, c.change]), [['d', 'door', 'added']]);
  const swung = withDoor.map((s) => (s.id === 'd' ? { ...s, openingDirection: 'right' as const } : s));
  assert.deepEqual(planDiff(withDoor, swung).map((c) => [c.id, c.change]), [['d', 'changed']]);
  const slid = withDoor.map((s) => (s.id === 'd' ? { ...s, positionOnWall: 0.6 } : s));
  assert.deepEqual(planDiff(withDoor, slid).map((c) => [c.id, c.change]), [['d', 'moved']]);
});

test('a revised number of cabinets: one more and one fewer', () => {
  const now = [...flat().filter((s) => s.id !== 'c2'), cabinet('c3', 2400), cabinet('c4', 3000)];
  const d = planDiff(flat(), now);
  assert.deepEqual(countChanges(d), [
    { part: 'object', change: 'added', count: 2 },
    { part: 'object', change: 'removed', count: 1 },
  ]);
});

test('clouds: a moved wall and a door far from it are two clouds; changes side by side share one', () => {
  const now = [
    ...flat().map((s) => {
      if (s.id === 'e') return wall('e', 4500, 0, 4500, 3000);
      if (s.id === 'r') return room('r', [[50, 50], [4450, 50], [4450, 2950], [50, 2950]]);
      return s;
    }),
    door('d', 'w', 0.5),
  ];
  const d = planDiff(flat(), now);
  const clouds = revisionClouds(d, flat(), now, 300 * K);
  assert.equal(clouds.length, 2);
  // The moved wall's cloud holds where it was and where it is.
  const wallCloud = clouds.find((c) => c.ids.includes('e'))!;
  assert.ok(wallCloud.bounds.minX <= 3950 * K && wallCloud.bounds.maxX >= 4550 * K);
  // Two cabinets 600 mm apart, both removed: one cloud.
  const gone = flat().filter((s) => s.id !== 'c1' && s.id !== 'c2');
  assert.equal(revisionClouds(planDiff(flat(), gone), flat(), gone, 300 * K).length, 1);
});

test('what is gone keeps a dashed outline where it stood', () => {
  const now = flat().filter((s) => s.id !== 'c1');
  const outlines = goneOutlines(planDiff(flat(), now), flat());
  assert.equal(outlines.length, 1);
  assert.ok(outlines[0].length >= 4);
});

test('scallops run all the way round and bulge outward', () => {
  const b = { minX: 0, minY: 0, maxX: 100, maxY: 50 };
  const s = cloudScallops(b, 10);
  assert.equal(s.length, 10 + 5 + 10 + 5);
  const top = s[0];
  assert.ok(top[1].y < 0, 'the top edge bulges up');
  assert.deepEqual(s[s.length - 1][2], { x: 0, y: 0 }, 'closed');
});

test('revision letters: A, B … Z, AA, and the next one after the highest', () => {
  assert.equal(revLetterOf(1), 'A');
  assert.equal(revLetterOf(26), 'Z');
  assert.equal(revLetterOf(27), 'AA');
  assert.equal(revNumber('AA'), 27);
  assert.equal(nextRev([]), 'A');
  assert.equal(nextRev([{ rev: 'A' }, { rev: 'C' }]), 'D');
});

test('a version stored as rows comes back the same: no change against itself', () => {
  const shapes = [...flat(), door('d', 's', 0.25)];
  const back = fromStoredShapes(toStoredShapes(shapes, 'p'), 'p');
  assert.deepEqual(planDiff(shapes, back), []);
});

test('the revision row: letter, date, and what changed in words, walls first', () => {
  const now = [
    ...flat().map((s) => (s.id === 'e' ? wall('e', 4500, 0, 4500, 3000) : s.id === 'n' ? wall('n', 0, -200, 4000, -200) : s)),
    door('d', 'w', 0.5),
  ];
  const d = planDiff(flat(), now);
  assert.equal(describeChanges(d, words), '1 door added, 2 wall moved');
  const row = revisionRow({ rev: 'B', createdAt: '2026-10-22T08:00:00.000Z', name: 'Till snickaren' }, d, words);
  assert.deepEqual(row, { rev: 'B', date: '2026-10-22', text: '1 door added, 2 wall moved', name: 'Till snickaren' });

  const v = (rev: string, shapes: FloorMapShape[]): PlanVersion => ({ id: rev, planId: 'p', rev, name: '', createdAt: '2026-10-2' + rev.length, shapes });
  const rows = revisionRows([v('B', now), v('A', flat())], words);
  assert.deepEqual(rows.map((r) => [r.rev, r.text]), [['B', '1 door added, 2 wall moved'], ['A', '']]);
});
