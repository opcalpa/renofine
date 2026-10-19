/**
 * import-questions-v2 punkt 4: a room corner dragged by hand snaps to the
 * walls' inside, and into the room's corner where two faces meet.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { snapToWallFace } from '@/components/floormap/editor/geometry/wallFaceSnap';
import { mmToWorld } from '@/components/floormap/editor/core/units';
import type { FloorMapShape } from '@/components/floormap/types';

const W = (mm: number) => mmToWorld(mm);
const wall = (id: string, x1: number, y1: number, x2: number, y2: number): FloorMapShape =>
  ({ id, type: 'wall', thicknessMM: 200, coordinates: { x1: W(x1), y1: W(y1), x2: W(x2), y2: W(y2) } }) as FloorMapShape;
// The top wall of a room whose inside is below y = 0 (face at y = 100 mm).
const top = wall('top', 0, 0, 4000, 0);

test('a corner near the wall lands on its inside face, not its centre line', () => {
  const s = snapToWallFace({ x: W(2000), y: W(180) }, [top], null, W(200));
  assert.ok(s);
  assert.equal(s!.wallId, 'top');
  assert.ok(Math.abs(s!.point.y - W(100)) < 1e-6, 'on the face at 100 mm, not the centre at 0');
  assert.ok(Math.abs(s!.point.x - W(2000)) < 1e-6);
  assert.equal(s!.corner, false);
});

test('from the other side it lands on the other face', () => {
  const s = snapToWallFace({ x: W(2000), y: W(-150) }, [top], null, W(200));
  assert.ok(Math.abs(s!.point.y - W(-100)) < 1e-6);
});

test('where two walls meet, the corner lands in the room’s inner corner', () => {
  const side = wall('side', 4000, 0, 4000, 3000);
  const s = snapToWallFace({ x: W(3850), y: W(160) }, [top, side], null, W(200));
  assert.equal(s!.corner, true);
  assert.ok(Math.abs(s!.point.x - W(3900)) < 1e-6 && Math.abs(s!.point.y - W(100)) < 1e-6, 'the inner corner (3900, 100)');
});

test('too far from any wall: nothing', () => {
  assert.equal(snapToWallFace({ x: W(2000), y: W(900) }, [top], null, W(200)), null);
});
