/**
 * A wall that ends on another wall's side is a T (Carl 16 Oct): its end is
 * stored on the host's centre line, and it goes along when the host moves
 * across itself, but stays put when the host slides along its own line.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { seatOnWallLine, stretchMove, teeStemsOn } from '@/components/floormap/editor/geometry/wallStretch';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });

const wall = (id: string, x1: number, y1: number, x2: number, y2: number) =>
  ({ id, type: 'wall', planId: 'p', thicknessMM: 100, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K } }) as unknown as FloorMapShape;

const host = wall('host', 0, 0, 4000, 0);
const stem = wall('stem', 2000, 0, 2000, 3000);

test('an end at the face of a wall is seated on its centre line', () => {
  const p = seatOnWallLine({ x: 2000 * K, y: 50 * K }, [host]);
  assert.equal(Math.round(p.y / K), 0);
  assert.equal(Math.round(p.x / K), 2000);
});

test('an end near the wall end is left for the weld', () => {
  const p = seatOnWallLine({ x: 10 * K, y: 40 * K }, [host]);
  assert.equal(Math.round(p.y / K), 40);
});

test('an end far from any wall stays where it is', () => {
  const p = seatOnWallLine({ x: 2000 * K, y: 400 * K }, [host]);
  assert.equal(Math.round(p.y / K), 400);
});

test('the stem standing on the host is found', () => {
  const stems = teeStemsOn([host, stem], { x: 0, y: 0 }, { x: 4000 * K, y: 0 }, new Set(['host']));
  assert.deepEqual(stems.map((s) => [s.id, s.end]), [['stem', 'start']]);
});

test('moving the host across itself takes the stem along', () => {
  const out = stretchMove([host, stem], new Set(['host']), 0, -200 * K);
  const c = out.get('stem')!;
  assert.equal(Math.round(c.y1 / K), -200);
  assert.equal(Math.round(c.x1 / K), 2000);
  assert.equal(Math.round(c.y2 / K), 3000);
});

test('sliding the host along its own line leaves the stem', () => {
  const out = stretchMove([host, stem], new Set(['host']), 300 * K, 0);
  assert.equal(out.get('stem'), undefined);
});
