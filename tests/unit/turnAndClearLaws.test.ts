/**
 * Nattvandraren 18 dec, placement-leaves-the-room and slanted-walls-no-obstacle: a thing turned in a corner, a sofa
 * turned by the wall, a bed dragged against a slanted wall. The rule slides it the shortest way out of what it would
 * go into, never across a wall: it stays in its room. For every sort that stands free, not an `if` for one.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { ALL_OBJECTS } from '@/components/floormap/objectLibrary';
import { clearBoxOf, keepClear } from '@/components/floormap/editor/objects/objectClearance';
import { settleTurn } from '@/components/floormap/editor/objects/settleMove';
import { objectPlacement } from '@/components/floormap/editor/objects/objectModel';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });

const wall = (id: string, x1: number, y1: number, x2: number, y2: number) =>
  ({ id, type: 'wall', thicknessMM: 100, heightMM: 2400, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K } }) as unknown as FloorMapShape;
// A room 4 000 × 3 000 mm, walls on the centre lines x = 0, x = 4 000, y = 0, y = 3 000: inside faces at 50 and 3 950 / 2 950.
const room = [wall('n', 0, 0, 4000, 0), wall('e', 4000, 0, 4000, 3000), wall('s', 4000, 3000, 0, 3000), wall('w', 0, 3000, 0, 0)];

const object = (def: string, xMM: number, yMM: number, rotation = 0) =>
  ({ id: 'o', type: 'freehand', coordinates: { points: [] }, rotation, metadata: { isUnifiedObject: true, unifiedObjectId: def, placementX: xMM * K, placementY: yMM * K, rotation } }) as unknown as FloorMapShape;
const centerMM = (p: { x: number; y: number }) => ({ x: p.x / K, y: p.y / K });
const inside = (c: { x: number; y: number }) => c.x > 50 && c.x < 3950 && c.y > 50 && c.y < 2950;

/** Free-standing sorts that fit the room with room to turn: on the floor, neither flat on a wall nor a rug. */
const sorts = ALL_OBJECTS.filter((d) => {
  const { width, depth = 0 } = d.dimensions;
  return !d.wallBehavior?.attachesToWall && width > 200 && depth > 200 && Math.hypot(width, depth) < 2600;
});

test('turned in a corner, every free sort stays in the room (G-17: a desk landed outside)', () => {
  assert.ok(sorts.length > 10, `${sorts.length} sorts`);
  const broken: string[] = [];
  for (const d of sorts) {
    const { width, depth = 0 } = d.dimensions;
    // Edge to edge in the north-west corner.
    const s = object(d.id, 50 + width / 2, 50 + depth / 2);
    for (const deg of [30, 45, 90, 135]) {
      const c = centerMM(settleTurn(s, deg, [s, ...room]));
      if (!inside(c)) broken.push(`${d.id} ${deg}° → ${Math.round(c.x)},${Math.round(c.y)}`);
    }
  }
  assert.deepEqual(broken, []);
});

test('a long sofa against the wall turned a quarter stays in the room (F-54)', () => {
  for (const def of ['furniture_sofa_3', 'furniture_sofa_2']) {
    const s = object(def, 2000, 2950 - 450);
    for (const deg of [90, 180, 270]) {
      const c = centerMM(settleTurn(s, deg, [s, ...room]));
      assert.ok(inside(c), `${def} ${deg}° → ${Math.round(c.x)},${Math.round(c.y)}`);
    }
  }
});

const slanted = (deg: number) => {
  // A wall through (2 000, 1 500) at `deg` from x, as long as the room is wide.
  const r = (deg * Math.PI) / 180;
  const dx = Math.cos(r) * 2500;
  const dy = Math.sin(r) * 2500;
  return wall('slant', 2000 - dx, 1500 - dy, 2000 + dx, 1500 + dy);
};

test('a slanted wall stops a bed dragged against it, at 3°, 20° and 45° (J-44)', () => {
  for (const deg of [3, 20, 45]) {
    const w = slanted(deg);
    const s = object('furniture_bed_double', 2000, 300);
    // The hand lets go with the bed half into the slanted wall.
    const at = keepClear(s, { x: 2000 * K, y: 1300 * K }, [s, w]);
    const moved = { ...s, metadata: { ...s.metadata, placementX: at.x, placementY: at.y } } as FloorMapShape;
    const box = clearBoxOf(moved)!;
    // Every corner of the bed stays on the near side of the wall's face (the wall is 100 thick: its face 50 from the line).
    const r = (deg * Math.PI) / 180;
    const across = (x: number, y: number) => (x / K - 2000) * -Math.sin(r) + (y / K - 1500) * Math.cos(r);
    const deepest = Math.max(...[[box.minX, box.minY], [box.maxX, box.minY], [box.minX, box.maxY], [box.maxX, box.maxY]].map(([x, y]) => across(x, y)));
    assert.ok(deepest <= -50 + 1, `${deg}°: the bed reaches ${Math.round(deepest)} mm from the wall's line (face at -50)`);
    // And it stops near the face, not far back: within 120 mm of it.
    assert.ok(deepest > -50 - 120, `${deg}°: stopped ${Math.round(-50 - deepest)} mm short of the face`);
  }
});
