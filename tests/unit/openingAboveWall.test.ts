/**
 * A door taller than its wall is a question in "Se över ritningen" with three answers (blind-3d-hall-findings F7,
 * dom 6 dec): Gör till öppning · Ta bort dörren · Höj väggen. Each answer leaves nothing to ask.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { planReview, type Finding } from '@/components/floormap/editor/review/planReview';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ currentPlanId: 'p', scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });

const wall = (heightMM: number, extra: Partial<FloorMapShape> = {}) =>
  ({ id: 'w', type: 'wall', planId: 'p', thicknessMM: 100, heightMM, coordinates: { x1: 0, y1: 0, x2: 3000 * K, y2: 0 }, ...extra }) as unknown as FloorMapShape;
const door = (kind: FloorMapShape['openingKind'] = 'door', meta: Record<string, unknown> = {}) =>
  ({ id: 'd', type: 'opening', planId: 'p', openingKind: kind, parentWallId: 'w', positionOnWall: 0.5, width: 900, coordinates: { points: [] }, metadata: { heightMM: 2100, ...meta } }) as unknown as FloorMapShape;

const asked = (shapes: FloorMapShape[]) => planReview(shapes, 'p').filter((f) => f.kind === 'openingAboveWall');
const answer = (shapes: FloorMapShape[], f: Finding, i: number): FloorMapShape[] => {
  const fix = f.choices![i].fix;
  return shapes
    .filter((s) => !fix.remove?.includes(s.id))
    .map((s) => {
      const c = fix.changes.find((ch) => ch.id === s.id);
      return c ? ({ ...s, ...c.updates } as FloorMapShape) : s;
    });
};

test('a 2 100 door in a wall lowered to 1 100 is asked about, with both heights said', () => {
  const [f] = asked([wall(1100), door()]);
  assert.ok(f, 'one question');
  assert.match(String(f.text.vars?.door), /^2\s100 mm$/);
  assert.match(String(f.text.vars?.wall), /^1\s100 mm$/);
  assert.deepEqual(f.choices!.map((c) => c.text.fallback), ['Gör till öppning', 'Ta bort dörren', 'Höj väggen till {{door}}']);
  assert.equal(f.fix, undefined, 'no single Rätta: the answer is a choice');
});

test('a door under its wall, a passage, a window and a door set to the ceiling are not asked about', () => {
  assert.equal(asked([wall(2400), door()]).length, 0);
  assert.equal(asked([wall(1100), door('passage')]).length, 0);
  assert.equal(asked([wall(1100), door('window', { heightMM: 1200 })]).length, 0);
  assert.equal(asked([wall(1100), door('door', { toCeiling: true })]).length, 0);
});

test('every answer leaves nothing to ask', () => {
  const shapes = [wall(1100), door()];
  const [f] = asked(shapes);
  for (let i = 0; i < f.choices!.length; i++) assert.equal(asked(answer(shapes, f, i)).length, 0, f.choices![i].text.fallback);
  assert.equal(answer(shapes, f, 2).find((s) => s.id === 'w')!.heightMM, 2100, 'Höj väggen raises it to the door');
});

test('a wall with a shaped top is not offered one flat height', () => {
  const [f] = asked([wall(1100, { wallTop: { startMM: 1100, endMM: 1300 } } as Partial<FloorMapShape>), door()]);
  assert.deepEqual(f.choices!.map((c) => c.text.fallback), ['Gör till öppning', 'Ta bort dörren']);
});

test('Gör till öppning makes a passage to the ceiling as a relation: it follows the wall when the wall is raised (code review 14 dec)', () => {
  const shapes = [wall(1100), door()];
  const [f] = asked(shapes);
  const passage = answer(shapes, f, 0).find((s) => s.id === 'd')!;
  assert.equal(passage.openingKind, 'passage');
  assert.equal(passage.metadata?.toCeiling, true);
  assert.equal(passage.metadata?.heightMM, 1100);
});
