/**
 * Krockfrågan för väggens längd: the choice made for the person follows the
 * witnesses' rank, a common factor is a scale error (no local question), and
 * choosing a length is typing it on the wall, which says what it changed.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { commit, resetHistory } from '@/components/floormap/editor/core/executor';
import { answeredLength, chooseWallLength, commonFactor, lengthChosenLine, lengthQuestion } from '@/components/floormap/editor/lengthConflict';
import type { FloorMapShape, LineCoordinates } from '@/components/floormap/types';

const memory = new Map<string, string>();
(globalThis as { localStorage?: Storage }).localStorage ??= {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, String(v)),
  removeItem: (k: string) => void memory.delete(k),
  clear: () => memory.clear(),
  key: (i: number) => [...memory.keys()][i] ?? null,
  get length() {
    return memory.size;
  },
} as Storage;

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K }, currentPlanId: 'plan', shapes: [] });

const view = { mm: 3200, written: false, scale: 50, at: 2 };
const plan = { mm: 2800, written: false, scale: 100, at: 1 };

test('the same length within 5 mm is no question', () => {
  assert.equal(lengthQuestion({ ...view, mm: 2803 }, plan, false), null);
});

test('the choice made: hand edit, then written, then more detailed, then later', () => {
  assert.deepEqual(lengthQuestion(view, plan, true), { view: 3200, plan: 2800, preferred: 'plan', why: 'hand' });
  assert.equal(lengthQuestion(view, { ...plan, written: true }, false)?.preferred, 'plan');
  assert.equal(lengthQuestion(view, { ...plan, written: true }, false)?.why, 'written');
  assert.deepEqual(lengthQuestion(view, plan, false), { view: 3200, plan: 2800, preferred: 'view', why: 'detail' });
  assert.deepEqual(lengthQuestion({ ...view, scale: 100, at: 0 }, plan, false), { view: 3200, plan: 2800, preferred: 'plan', why: 'later' });
});

test('every measure off by 12 % is a scale error; one off is not', () => {
  const k = commonFactor([[3360, 3000], [2688, 2400], [1344, 1200], [4480, 4000]]);
  assert.ok(k && Math.abs(k - 1.12) < 0.001);
  assert.equal(commonFactor([[3200, 2800], [2400, 2400], [1200, 1200]]), null);
  assert.equal(commonFactor([[3000, 3000], [2400, 2400], [1200, 1200]]), null, 'no factor');
  assert.equal(commonFactor([[3360, 3000], [2688, 2400]]), null, 'two measures are too few');
});

test('choosing the view\'s length types it on the wall: the room grows and the line says so', () => {
  resetHistory();
  const w = (id: string, x1: number, y1: number, x2: number, y2: number): FloorMapShape =>
    ({ id, type: 'wall', planId: 'plan', thicknessMM: 100, heightMM: 2700, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K }, metadata: {} }) as unknown as FloorMapShape;
  const room = { id: 'kok', type: 'room', planId: 'plan', name: 'Kök', area: 11.2, zIndex: -10, coordinates: { points: [{ x: 0, y: 0 }, { x: 280, y: 0 }, { x: 280, y: 400 }, { x: 0, y: 400 }] }, metadata: {} } as unknown as FloorMapShape;
  commit('test', [room, w('n', 0, 0, 2800, 0), w('e', 2800, 0, 2800, 4000), w('s', 2800, 4000, 0, 4000), w('wst', 0, 4000, 0, 0)].map((shape) => ({ op: 'add' as const, shape })));
  const before = useFloorMapStore.getState().shapes.find((s) => s.id === 'kok')!.area!;
  const chosen = chooseWallLength('n', 3200, 'Väggens längd ur väggvyn');
  const north = useFloorMapStore.getState().shapes.find((s) => s.id === 'n')!.coordinates as LineCoordinates;
  assert.equal(Math.round(Math.hypot(north.x2 - north.x1, north.y2 - north.y1) / K), 3200);
  assert.equal(chosen.rooms.length, 1);
  assert.ok(chosen.rooms[0].after > before);
  assert.match(lengthChosenLine(chosen), /^Väggen blev 3\s200\. Kök \d+,\d → \d+,\d m²\.$/);
});

test('the answer gives the wall a length only when it changes it: the view, or a typed figure other than the plan', () => {
  const q = lengthQuestion(view, plan, false)!;
  assert.equal(answeredLength(q, 'view', ''), 3200);
  assert.equal(answeredLength(q, 'plan', '3200'), null);
  assert.equal(answeredLength(q, 'skip', '3200'), null);
  assert.equal(answeredLength(q, 'type', '3 050'), 3050);
  assert.equal(answeredLength(q, 'type', '2 802'), null, 'the plan again, within 5 mm');
  assert.equal(answeredLength(q, 'type', 'tre meter'), null);
  assert.equal(answeredLength(q, 'type', '40'), null, 'no wall is 4 cm');
});
