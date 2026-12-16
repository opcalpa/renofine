/** The wall view follows to the same room when the drawing is switched under it (Carl 16 dec). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sameRoomOnPlan } from '../../src/components/floormap/elevation/sameRoom';
import type { FloorMapShape } from '../../src/components/floormap/types';

const room = (id: string, planId: string, name: string, copiedFrom?: string) =>
  ({ id, planId, name, type: 'room', coordinates: { points: [] }, metadata: copiedFrom ? { copiedFrom } : {} }) as unknown as FloorMapShape;

const original = room('k', 'A', 'Kök');

test('finds the copy of the room, renamed or not, and the way back', () => {
  const copyB = room('kb', 'B', 'Nytt kök', 'k');
  const all = [original, copyB, room('kc', 'C', 'Kök', 'k')];
  assert.equal(sameRoomOnPlan(original, all, 'B')?.id, 'kb');
  assert.equal(sameRoomOnPlan(copyB, all, 'A')?.id, 'k');
  assert.equal(sameRoomOnPlan(copyB, all, 'C')?.id, 'kc');
});

test('falls back to the name, but never guesses between two', () => {
  assert.equal(sameRoomOnPlan(original, [room('x', 'D', 'Kök')], 'D')?.id, 'x');
  assert.equal(sameRoomOnPlan(original, [room('x', 'D', 'Kök'), room('y', 'D', 'Kök')], 'D'), null);
  assert.equal(sameRoomOnPlan(original, [room('x', 'D', 'Bad')], 'D'), null);
});
