/**
 * Karm och foder (domen 8 dec § 3): doors and windows have foder by default, a passage and an inner window none; both
 * sides of a door between two rooms are counted, a side set apart counts apart; Mängder sums per sort.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { useFloorMapStore } from '@/components/floormap/store';
import { trimOf, trimSideLengthMM, trimSides } from '@/components/floormap/editor/geometry/openingTrim';
import { planTakeoff } from '@/components/floormap/editor/takeoff/planTakeoff';

useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 } } as never);
const U = 0.1;
const rect = (x1: number, y1: number, x2: number, y2: number) =>
  [{ x: x1, y: y1 }, { x: x2, y: y1 }, { x: x2, y: y2 }, { x: x1, y: y2 }].map((p) => ({ x: p.x * U, y: p.y * U }));
const room = (id: string, x1: number, x2: number) => ({ id, type: 'room', name: id, coordinates: { points: rect(x1, 0, x2, 3000) } }) as unknown as FloorMapShape;
const wall = (id: string, x: number) => ({ id, type: 'wall', coordinates: { x1: x * U, y1: 0, x2: x * U, y2: 3000 * U }, thicknessMM: 100, heightMM: 2500 }) as unknown as FloorMapShape;
const opening = (id: string, wallId: string, kind: string, trim?: unknown) =>
  ({ id, type: 'opening', parentWallId: wallId, openingKind: kind, positionOnWall: 0.5, metadata: { widthMM: 825, heightMM: kind === 'window' ? 1200 : 2040, ...(trim ? { trim } : {}) } }) as unknown as FloorMapShape;

// Two rooms side by side, a wall between them at x 4000, an outer wall at x 0.
const shapes = (...extra: FloorMapShape[]) => [room('Hall', 0, 4000), room('Sovrum', 4000, 8000), wall('mid', 4000), wall('outer', 0), ...extra];

test('a door: 56 mm slät by default, two uprights and a head per side', () => {
  assert.equal(trimSideLengthMM(opening('d', 'mid', 'door'), 56), 2 * (2040 + 56) + (825 + 2 * 56));
  const d = opening('d', 'mid', 'door');
  assert.deepEqual(trimOf(d, shapes(d)), { trim: { widthMM: 56, kind: 'smooth', color: null, paint: null }, chosen: false });
  assert.equal(trimSides(d, shapes(d)).length, 2);
});

test('a window in an outer wall counts its room side only, four pieces; an inner window and a passage have none', () => {
  const w = opening('w', 'outer', 'window');
  const sides = trimSides(w, shapes(w));
  assert.equal(sides.length, 1);
  assert.equal(sides[0].lengthMM, 2 * (1200 + 112) + 2 * (825 + 112));
  assert.equal(trimSides(opening('i', 'mid', 'window'), shapes(opening('i', 'mid', 'window'))).length, 0);
  assert.equal(trimSides(opening('p', 'mid', 'passage'), shapes(opening('p', 'mid', 'passage'))).length, 0);
});

test('the other side set apart: no foder there, or another width counted as its own sort', () => {
  const none = opening('d1', 'mid', 'door', { widthMM: 56, kind: 'smooth', back: { widthMM: 0, kind: 'smooth' } });
  assert.equal(trimSides(none, shapes(none)).length, 1);
  const wide = opening('d2', 'mid', 'door', { widthMM: 56, kind: 'smooth', back: { widthMM: 69, kind: 'profiled' } });
  const all = shapes(opening('d0', 'mid', 'door'), wide);
  const trims = planTakeoff(all, null, 2400).trims;
  assert.deepEqual(
    trims.map((g) => [g.sort.widthMM, g.sort.kind, g.openingIds.length]),
    [[56, 'smooth', 2], [69, 'profiled', 1]],
  );
});
