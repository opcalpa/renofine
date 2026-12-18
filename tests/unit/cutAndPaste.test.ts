/**
 * Klipp ut + Klistra in is a move, and a paste never lands unseen on an earlier one (Fable review 18 Dec).
 *
 *   X1 A room cut out leaves the neighbour its walls: only the walls that are the room's own go
 *   X2 Pasted back, it is the same room: same id, same room in the project, no "copied from"
 *   X3 After Klipp ut and Ångra, a paste is a copy like any other
 *   X4 A second paste on another plan goes beside the first, never exactly on top of it
 *   X5 Books pasted with their shelf are the copy's books
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import { getShapes, resetHistory, undo } from '@/components/floormap/editor/core/executor';
import { copySelection, cutSelection, pasteClipboard } from '@/components/floormap/editor/core/clipboard';
import { isSketchCopy } from '@/components/floormap/editor/core/sketchCopy';
import { shapeBounds } from '@/components/floormap/editor/geometry/bounds';
import type { FloorMapShape } from '@/components/floormap/types';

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

/** Two rooms side by side sharing the wall between them, linked to the project like a drawn home. */
function home() {
  useFloorMapStore.setState({
    scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 },
    currentPlanId: 'plan',
    shapes: [],
    selectedShapeIds: [],
  });
  resetHistory();
  execute('wall.draw', { points: [{ x: 0, y: 0 }, { x: 600, y: 0 }, { x: 600, y: 400 }, { x: 0, y: 400 }, { x: 0, y: 0 }] });
  execute('wall.draw', { points: [{ x: 300, y: 0 }, { x: 300, y: 400 }] });
  useFloorMapStore.setState({
    shapes: getShapes().map((s, i) =>
      s.type === 'room' ? { ...s, planId: 'plan', name: `Rum ${i}`, roomId: `row-${i}`, metadata: { ...s.metadata, needsNaming: false } } : { ...s, planId: 'plan' }
    ),
  });
  resetHistory();
  const rooms = getShapes().filter((s) => s.type === 'room');
  assert.equal(rooms.length, 2, 'the home has two rooms');
  return rooms;
}
const select = (ids: string[]) => useFloorMapStore.setState({ selectedShapeIds: ids });
const walls = () => getShapes().filter((s) => s.type === 'wall');
const spot = (s: FloorMapShape) => JSON.stringify(shapeBounds(s));

test('X1 a room cut out leaves the neighbour its walls', () => {
  const [room, neighbour] = home();
  const before = walls().length;
  select([room.id]);
  assert.ok(cutSelection() > 1, 'the room and its walls are on the clipboard');
  assert.ok(!getShapes().some((s) => s.id === room.id), 'the room is gone');
  assert.ok(getShapes().some((s) => s.id === neighbour.id), 'the neighbour stays');
  const left = walls().length;
  assert.ok(left > 1 && left < before, `the neighbour keeps every wall it lies against (${left} of ${before} left)`);
  // The neighbour is still closed: walls on all four sides of it.
  const b = shapeBounds(neighbour)!;
  const sides = { left: false, right: false, top: false, bottom: false };
  for (const w of walls()) {
    const c = w.coordinates as { x1: number; y1: number; x2: number; y2: number };
    const vertical = Math.abs(c.x1 - c.x2) < 1;
    if (vertical && Math.abs(c.x1 - b.minX) < 20) sides.left = true;
    if (vertical && Math.abs(c.x1 - b.maxX) < 20) sides.right = true;
    if (!vertical && Math.abs(c.y1 - b.minY) < 20) sides.top = true;
    if (!vertical && Math.abs(c.y1 - b.maxY) < 20) sides.bottom = true;
  }
  assert.deepEqual(sides, { left: true, right: true, top: true, bottom: true });
});

test('X2 pasted back it is the same room: its id, its room in the project, no original to go back to', () => {
  const [room] = home();
  select([room.id]);
  cutSelection();
  pasteClipboard();
  const back = getShapes().find((s) => s.id === room.id);
  assert.ok(back, 'the room is back under its own id');
  assert.equal(back.roomId, room.roomId, 'still the same room in the project');
  assert.equal(back.metadata?.copiedFrom, undefined);
  assert.ok(!isSketchCopy(back));
  assert.ok(!getShapes().some((s) => s.metadata?.copiedFrom), 'nothing in a move is a copy of something');
  // Another paste is a copy of it, and a sketch.
  pasteClipboard();
  const rooms = getShapes().filter((s) => s.type === 'room');
  assert.equal(rooms.filter((r) => r.roomId === room.roomId).length, 1, 'the project room is drawn once');
  assert.ok(rooms.some((r) => isSketchCopy(r)), 'the second paste is a sketch copy');
});

test('X3 after Klipp ut and Ångra a paste is a copy', () => {
  const [room] = home();
  select([room.id]);
  cutSelection();
  undo();
  const ids = pasteClipboard();
  assert.ok(ids.length > 0 && !ids.includes(room.id), 'the paste has ids of its own');
  assert.equal(getShapes().filter((s) => s.roomId === room.roomId).length, 1);
});

test('X4 a second paste on another plan goes beside the first', () => {
  home();
  select(getShapes().map((s) => s.id));
  copySelection();
  useFloorMapStore.setState({ currentPlanId: 'other', selectedShapeIds: [] });
  pasteClipboard();
  pasteClipboard();
  const there = getShapes().filter((s) => s.planId === 'other' && s.type === 'wall');
  const spots = new Set(there.map(spot));
  assert.equal(spots.size, there.length, 'no two pasted walls lie on the same spot');
});

test('X5 books pasted with their shelf are the copy\'s books', () => {
  useFloorMapStore.setState({
    scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 },
    currentPlanId: 'plan',
    selectedShapeIds: ['shelf', 'books'],
    shapes: [
      { id: 'shelf', type: 'rectangle', planId: 'plan', coordinates: { left: 0, top: 0, width: 80, height: 30 } },
      { id: 'books', type: 'rectangle', planId: 'plan', coordinates: { left: 0, top: 0, width: 80, height: 20 }, metadata: { onShelf: 'shelf' } },
    ] as unknown as FloorMapShape[],
  });
  resetHistory();
  copySelection();
  const ids = pasteClipboard();
  const pasted = getShapes().filter((s) => ids.includes(s.id));
  const books = pasted.find((s) => s.metadata?.onShelf);
  assert.ok(books, 'the pasted books still stand on a shelf');
  assert.notEqual(books.metadata?.onShelf, 'shelf');
  assert.ok(ids.includes(books.metadata?.onShelf as string), 'and that shelf is the pasted one');
  // Alone, they are books of their own.
  useFloorMapStore.setState({ selectedShapeIds: ['books'] });
  copySelection();
  const [alone] = pasteClipboard();
  assert.equal(getShapes().find((s) => s.id === alone)?.metadata?.onShelf, undefined);
});
