/**
 * "Tidigare" on what is selected (Carl 16 dec: "ska jag kunna backa version av just det objektet ... eller de markerade
 * tillsammans enbart?"): the steps Ångra holds, read for the selected parts alone.
 *
 *   E1 A door widened twice among other changes lists its earlier widths, latest first, and goes back alone
 *   E2 Two selected parts go back together; what else changed in between stays
 *   E3 A wall goes back with the walls that moved with it, so its corners hold
 *   E4 A part drawn in the history has no state before it; a state it came back to is listed once
 *   E5 A state kept on the sheet stays through other steps, and goes when something else is selected or its step is undone
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import { commit, getShapes, historyEntries, resetHistory, undo } from '@/components/floormap/editor/core/executor';
import { earlierPatches, earlierSteps } from '@/components/floormap/editor/earlier/earlier';
import { stillKept } from '@/components/floormap/editor/earlier/earlierPreview';
import { openingWidthMM } from '@/components/floormap/editor/geometry/openingGeometry';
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

const byId = (id: string) => getShapes().find((s) => s.id === id)!;
const line = (s: FloorMapShape) => s.coordinates as LineCoordinates;
const wallAt = (test: (c: LineCoordinates) => boolean) => getShapes().find((s) => s.type === 'wall' && test(line(s)))!;

/** Two rooms (0.1 px/mm: 6 000 × 4 000 mm), a 900 door in the wall between them; the history starts after. */
function home() {
  useFloorMapStore.setState({
    scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 },
    currentPlanId: 'plan',
    shapes: [],
  });
  resetHistory();
  execute('wall.draw', { points: [{ x: 0, y: 0 }, { x: 600, y: 0 }, { x: 600, y: 400 }, { x: 0, y: 400 }, { x: 0, y: 0 }] });
  execute('wall.draw', { points: [{ x: 300, y: 0 }, { x: 300, y: 400 }] });
  const middle = wallAt((c) => c.x1 === 300 && c.x2 === 300);
  const door = execute('opening.add', { wallId: middle.id, kind: 'door', t: 0.5, widthMM: 900 }) as FloorMapShape;
  resetHistory();
  return { middle, door };
}

const back = (step: Parameters<typeof earlierPatches>[0], selected: FloorMapShape[]) => {
  const { patches, alongIds } = earlierPatches(step, selected, getShapes(), historyEntries());
  commit('Tidigare', patches);
  return alongIds;
};

test('E1 a door widened twice among other changes lists its earlier widths and goes back alone', () => {
  const { door, middle } = home();
  execute('opening.setWidth', { id: door.id, widthMM: 1200 });
  execute('shape.update', { id: middle.id, updates: { thicknessMM: 150 } });
  execute('opening.setWidth', { id: door.id, widthMM: 2400 });
  const right = wallAt((c) => c.x1 === 600 && c.x2 === 600);
  execute('shape.update', { id: right.id, updates: { heightMM: 2700 } });

  const steps = earlierSteps([byId(door.id)], historyEntries());
  assert.deepEqual(steps.map((s) => openingWidthMM(s.before.get(door.id)!)), [1200, 900], 'its own earlier widths, latest first');

  back(steps[1], [byId(door.id)]);
  assert.equal(openingWidthMM(byId(door.id)), 900, 'back to 900');
  assert.equal(byId(middle.id).thicknessMM, 150, 'the wall changed in between stays');
  assert.equal(byId(right.id).heightMM, 2700, 'and so does the other wall');
  undo();
  assert.equal(openingWidthMM(byId(door.id)), 2400, 'one Ångra');
});

test('E2 two selected parts go back together; what else changed stays', () => {
  const { door, middle } = home();
  const right = wallAt((c) => c.x1 === 600 && c.x2 === 600);
  execute('opening.setWidth', { id: door.id, widthMM: 1800 });
  execute('shape.update', { id: middle.id, updates: { heightMM: 2100 } });
  execute('shape.update', { id: right.id, updates: { thicknessMM: 200 } });
  const selected = [byId(door.id), byId(middle.id)];
  const steps = earlierSteps(selected, historyEntries());
  assert.equal(steps.length, 2, 'the two steps that changed one of them, not the third');
  back(steps[steps.length - 1], selected);
  assert.equal(openingWidthMM(byId(door.id)), 900);
  assert.notEqual(byId(middle.id).heightMM, 2100);
  assert.equal(byId(right.id).thicknessMM, 200, 'the part not selected stays');
});

test('E3 a wall goes back with the walls that moved with it', () => {
  home();
  const right = wallAt((c) => c.x1 === 600 && c.x2 === 600);
  const top = wallAt((c) => c.y1 === 0 && c.y2 === 0 && Math.max(c.x1, c.x2) === 600);
  const was = { right: { ...line(right) }, top: { ...line(top) } };
  execute('shape.move', { ids: [right.id], dx: 50, dy: 0 });
  assert.notDeepEqual(line(byId(top.id)), was.top, 'the top wall stretched with it');
  const [step] = earlierSteps([byId(right.id)], historyEntries());
  const along = back(step, [byId(right.id)]);
  assert.deepEqual(line(byId(right.id)), was.right);
  assert.deepEqual(line(byId(top.id)), was.top, 'the corner holds');
  assert.ok(along.includes(top.id));
});

test('E4 a part drawn in the history has no state before it; a state it came back to is listed once', () => {
  home();
  const middle = wallAt((c) => c.x1 === 300 && c.x2 === 300);
  const window = execute('opening.add', { wallId: middle.id, kind: 'window', t: 0.2, widthMM: 600 }) as FloorMapShape;
  assert.equal(earlierSteps([byId(window.id)], historyEntries()).length, 0, 'drawn in this history: nothing before');
  execute('opening.setWidth', { id: window.id, widthMM: 800 });
  execute('opening.setWidth', { id: window.id, widthMM: 600 });
  execute('opening.setWidth', { id: window.id, widthMM: 800 });
  const widths = earlierSteps([byId(window.id)], historyEntries()).map((s) => openingWidthMM(s.before.get(window.id)!));
  assert.deepEqual(widths, [600], '600 once; 800 is what it is now');
});

test('E5 a kept state stays through other steps, and goes with the selection or with its step', () => {
  const { door, middle } = home();
  execute('opening.setWidth', { id: door.id, widthMM: 1800 });
  const [step] = earlierSteps([byId(door.id)], historyEntries());
  const kept = { entry: historyEntries()[step.index], selectedIds: [door.id], ghosts: [] };
  const holds = (ids: string[]) => stillKept(kept, ids, historyEntries());
  assert.ok(holds([door.id]));
  execute('shape.update', { id: middle.id, updates: { heightMM: 2100 } });
  assert.ok(holds([door.id]), 'another step does not take it away');
  assert.ok(!holds([middle.id]) && !holds([door.id, middle.id]) && !holds([]), 'another selection does');
  undo();
  undo();
  assert.ok(!holds([door.id]), 'its own step undone: there is nothing to compare with');
});
