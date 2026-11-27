/**
 * Rev B's differences one at a time (import-review-dock-one-diff-at-a-time): a wall that gets longer is
 * said as a length with both numbers, a wall moved as a distance, a new wall drawn dashed where rev B puts
 * it, a door on a flipped wall counted from the other end; the pieces of a wall only cut in two are not
 * differences of their own.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { revisionDiffItems, type DiffInput } from '@/components/floormap/editor/review/revisionDiffs';
import type { RevisionDiff, Seg } from '@/components/floormap/editor/planRevision';

const wpm = 0.1; // 1 world unit = 10 mm
const seg = (x1: number, y1: number, x2: number, y2: number): Seg => ({ x1, y1, x2, y2, thicknessMM: 100 });

const old: Record<string, Seg> = {
  a: seg(0, 0, 350, 0), // 3 500 mm
  b: seg(0, 0, 0, 400),
  c: seg(350, 0, 350, 400),
};
const placed = [seg(0, 0, 380, 0), seg(0, 20, 0, 420), seg(350, 0, 350, 400), seg(100, 0, 100, 400), seg(0, 400, 200, 400), seg(200, 400, 350, 400)];

function input(over: Partial<RevisionDiff> = {}): DiffInput {
  const diff: RevisionDiff = {
    walls: { same: [{ id: 'c', n: 2 }], moved: [{ id: 'a', n: 0 }, { id: 'b', n: 1 }], added: [3, 4, 5], removed: ['d'], kept: [], overruled: [] },
    openings: { same: [], moved: [], added: [0], removed: [], kept: [], overruled: [] },
    placed,
    flipped: new Set([3]),
    hostOf: new Map(),
    split: { old: new Set(), grown: new Set(), pieces: new Set([4, 5]), pieceOf: new Map() },
    ...over,
  };
  return {
    diff,
    fit: { k: 1, dx: 0, dy: 0 },
    roomsAdded: [],
    incoming: { walls: placed, openings: [{ wall: 3, t: 0.25, kind: 'door', widthMM: 900 }], rooms: [] },
    oldWall: (id) => old[id] ?? null,
    oldOpening: () => null,
    wpm,
  };
}

test('a longer wall is a length with both numbers, a wall moved sideways is a distance', () => {
  const items = revisionDiffItems(input());
  const a = items.find((i) => i.oldId === 'a')!;
  assert.equal(a.kind, 'wallLength');
  assert.equal(a.fromMm, 3500);
  assert.equal(a.toMm, 3800);
  const b = items.find((i) => i.oldId === 'b')!;
  assert.equal(b.kind, 'wallMoved');
  assert.equal(b.toMm, 200);
});

test('a new wall is drawn where rev B puts it; the pieces of a wall only cut in two are not differences', () => {
  const items = revisionDiffItems(input());
  const added = items.filter((i) => i.kind === 'wallAdded');
  assert.equal(added.length, 1);
  assert.deepEqual(added[0].ghost[0].points, [{ x: 100, y: 0 }, { x: 100, y: 400 }]);
  assert.equal(items.filter((i) => i.kind === 'wallRemoved').length, 1);
});

test('a door on a wall rev B runs the other way counts from the other end', () => {
  const door = revisionDiffItems(input()).find((i) => i.kind === 'openingAdded')!;
  const ys = door.ghost[0].points.map((p) => p.y);
  // t = 0.25 from the far end of a 400-long wall: centred at y = 300, 90 wide.
  assert.deepEqual(ys, [255, 345]);
  assert.equal(door.openingKind, 'door');
});

test('what you changed yourself and rev B would move is a difference of its own, said as staying', () => {
  const items = revisionDiffItems(input({ walls: { same: [], moved: [], added: [], removed: [], kept: ['a'], overruled: ['a'] } }));
  assert.deepEqual(items.filter((i) => i.kind !== 'openingAdded').map((i) => [i.kind, i.oldId]), [['kept', 'a']]);
});
