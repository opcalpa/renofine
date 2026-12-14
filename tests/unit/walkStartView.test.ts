/**
 * "Gå runt" faces the room (kort walk-starts-facing-the-room-2026-12-14): it opened on the nearest wall, the bedroom's
 * wardrobe. It stands at one end of the room's longest sight, looking down it, towards the end with a window.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { walkStartView } from '@/components/floormap/3d/utils/sceneModel';
import type { FloorMapShape } from '@/components/floormap/types';

const room = (w: number, h: number) => ({ id: 'r', type: 'room', coordinates: { points: [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }] } }) as unknown as FloorMapShape;

test('a long room is walked from one end, looking down its length', () => {
  const v = walkStartView({ x: 2500, y: 1500 }, [room(5000, 3000)])!;
  assert.ok(Math.abs(v.facing.y) < 0.01, `faces along the length, ${JSON.stringify(v.facing)}`);
  assert.ok(Math.abs(v.at.x - 2500) > 1500, `stands at an end, x ${Math.round(v.at.x)}`);
  assert.ok(v.at.x > 0 && v.at.x < 5000);
});

test('of the two ends, it faces the one with a window', () => {
  const left = walkStartView({ x: 2500, y: 1500 }, [room(5000, 3000)], [{ x: 0, y: 1500 }])!;
  assert.ok(left.facing.x < -0.99, 'faces the window at x 0');
  assert.ok(left.at.x > 4000, 'from the far end');
  const right = walkStartView({ x: 2500, y: 1500 }, [room(5000, 3000)], [{ x: 5000, y: 1500 }])!;
  assert.ok(right.facing.x > 0.99);
});
