/**
 * A copy draws, it never touches the project (Carl 16 dec, Gotlandsgatan): Option-drag of the whole home took the
 * original's walls along, a copy dragged across the original cut its rooms into "Rum 1" to "Rum 21" and asked
 * again and again whether to delete a room, and a copied room got a row in the project's rooms.
 *
 *   C1 Option-drag of a whole home: every original wall and room stays exactly where it was
 *   C2 A copy dragged across the original: no room is split or merged on the way, one Ångra takes it back
 *   C3 Let go on top of other rooms: it goes on until its rooms lie clear
 *   C4 A copied room is a sketch: no project room, no row, until "Gör till eget rum"
 *   C5 A drag still takes along the walls that were joined when it began
 *   C7 A copy of a wall alone is a drawn wall: let go across a room, it splits it (code review 17 dec)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import { beginGesture, endGesture, getShapes, resetHistory, undo } from '@/components/floormap/editor/core/executor';
import { copySelection, pasteClipboard } from '@/components/floormap/editor/core/clipboard';
import { joinedWalls, wallsDragged } from '@/components/floormap/editor/geometry/wallStretch';
import { clearOfOtherRooms } from '@/components/floormap/editor/geometry/dropClear';
import { isSketchCopy, ownRoomUpdates } from '@/components/floormap/editor/core/sketchCopy';
import { roomsWithoutRow } from '@/components/floormap/editor/sync/importedRoomRows';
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

/** Two rooms side by side (world units, 0.1 px/mm), named and linked to the project like a drawn home. */
function home() {
  useFloorMapStore.setState({
    scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 },
    currentPlanId: 'plan',
    shapes: [],
  });
  resetHistory();
  execute('wall.draw', { points: [{ x: 0, y: 0 }, { x: 600, y: 0 }, { x: 600, y: 400 }, { x: 0, y: 400 }, { x: 0, y: 0 }] });
  execute('wall.draw', { points: [{ x: 300, y: 0 }, { x: 300, y: 400 }] });
  const rooms = getShapes().filter((s) => s.type === 'room');
  assert.equal(rooms.length, 2, 'the home has two rooms');
  useFloorMapStore.setState({
    shapes: getShapes().map((s, i) =>
      s.type === 'room' ? { ...s, name: `Rum ${s.id.slice(0, 4)}`, roomId: `row-${i}`, metadata: { ...s.metadata, needsNaming: false } } : s
    ),
  });
  resetHistory();
}

const snapshot = () =>
  JSON.stringify(
    getShapes()
      .map((s) => ({ id: s.id, c: s.coordinates, roomId: s.roomId }))
      .sort((a, b) => a.id.localeCompare(b.id))
  );
const originals = () => new Set(getShapes().map((s) => s.id));

/** The select tool's drag, step by step: Option-drag copies in place and drags the copies. */
function optionDrag(steps: { dx: number; dy: number }[]) {
  const ids = getShapes().map((s) => s.id);
  beginGesture('Kopiera', { settleRooms: true });
  const copies = execute('selection.duplicate', { ids, offset: { x: 0, y: 0 } }) as string[];
  for (const s of steps) execute('shape.move', { ids: copies, dx: s.dx, dy: s.dy, joined: [] });
  endGesture();
  return copies;
}

test('C1 Option-drag of a whole home leaves every original wall and room where it was', () => {
  home();
  const before = snapshot();
  const own = originals();
  const copies = optionDrag(Array.from({ length: 12 }, () => ({ dx: 70, dy: 0 })));
  const after = JSON.stringify(
    getShapes()
      .filter((s) => own.has(s.id))
      .map((s) => ({ id: s.id, c: s.coordinates, roomId: s.roomId }))
      .sort((a, b) => a.id.localeCompare(b.id))
  );
  assert.equal(after, before, 'the original is untouched');
  assert.equal(getShapes().filter((s) => s.type === 'room').length, 4, 'two rooms more, the copy\'s');
  assert.ok(copies.length >= 7);
});

test('C2 a copy dragged across the original splits and merges nothing on the way, one Ångra takes it back', () => {
  home();
  const before = snapshot();
  // Across the middle of the original, and out on the other side.
  optionDrag([...Array.from({ length: 6 }, () => ({ dx: 50, dy: 30 })), ...Array.from({ length: 10 }, () => ({ dx: 50, dy: 30 }))]);
  assert.equal(getShapes().filter((s) => s.type === 'room').length, 4, 'no "Rum 1" to "Rum 21"');
  assert.equal(useFloorMapStore.getState().pendingRoomShapeDeletion, null, 'nobody is asked to delete a room');
  undo();
  assert.equal(snapshot(), before, 'one Ångra gives the original back');
});

test('C3 let go on top of the original, the copy goes on until its rooms lie clear', () => {
  home();
  const copies = (() => {
    const ids = getShapes().map((s) => s.id);
    beginGesture('Kopiera', { settleRooms: true });
    const c = execute('selection.duplicate', { ids, offset: { x: 0, y: 0 } }) as string[];
    execute('shape.move', { ids: c, dx: 200, dy: 0, joined: [] });
    const shift = clearOfOtherRooms(getShapes(), c, 'plan', { x: 1, y: 0 });
    assert.ok(shift && shift.x > 0 && shift.y === 0, 'it goes on in the direction it was dragged');
    execute('shape.move', { ids: c, dx: shift!.x, dy: shift!.y, joined: [] });
    endGesture();
    return c;
  })();
  assert.equal(clearOfOtherRooms(getShapes(), copies, 'plan', { x: 1, y: 0 }), null, 'clear now');
  assert.equal(getShapes().filter((s) => s.type === 'room').length, 4);
});

test('C4 a copied room is a sketch: no project room and no row until it is made its own', () => {
  home();
  const ids = getShapes().map((s) => s.id);
  const copies = execute('selection.duplicate', { ids }) as string[];
  const copiedRooms = getShapes().filter((s) => copies.includes(s.id) && s.type === 'room');
  assert.equal(copiedRooms.length, 2);
  for (const r of copiedRooms) {
    assert.equal(r.roomId, undefined, 'no link to the original\'s project room');
    assert.ok(isSketchCopy(r), 'remembers it is a copy');
  }
  assert.equal(roomsWithoutRow(getShapes(), 'plan').length, 0, 'the project gets no new room');
  // Cmd+C, Cmd+V on another plan: the same.
  useFloorMapStore.getState().setSelectedShapeIds(ids);
  copySelection();
  useFloorMapStore.setState({ currentPlanId: 'plan-2' });
  pasteClipboard();
  assert.equal(roomsWithoutRow(getShapes(), 'plan-2').length, 0, 'nor on another plan');
  useFloorMapStore.setState({ currentPlanId: 'plan' });
  const one = copiedRooms[0];
  execute('shape.update', { id: one.id, updates: ownRoomUpdates(getShapes().find((s) => s.id === one.id)!) });
  assert.deepEqual(roomsWithoutRow(getShapes(), 'plan').map((s) => s.id), [one.id], '"Gör till eget rum" gives it its row');
});

test('C5 a drag takes along the walls joined when it began, and none it passes', () => {
  home();
  const shapes = getShapes();
  const line = (s: FloorMapShape) => s.coordinates as { x1: number; y1: number; x2: number; y2: number };
  const right = shapes.find((s) => s.type === 'wall' && line(s).x1 === 600 && line(s).x2 === 600)!;
  const joined = joinedWalls(shapes, wallsDragged(shapes, [right.id]));
  assert.equal(joined.size, 2, 'the right wall meets the top and the bottom wall at its corners');
  const rest = (now: FloorMapShape[]) =>
    now.filter((x) => x.type === 'wall' && !joined.has(x.id) && x.id !== right.id).map((x) => JSON.stringify(x.coordinates));
  const before = rest(shapes);
  execute('shape.move', { ids: [right.id], dx: 50, dy: 0, joined: [...joined] });
  for (const id of joined) {
    const c = line(getShapes().find((s) => s.id === id)!);
    assert.ok(c.x1 === 650 || c.x2 === 650, 'the corner walls stretch along');
  }
  assert.deepEqual(rest(getShapes()), before, 'the walls not joined stay put');
});

test('C6 "Skapa en kopia" of a plan: fresh ids, every link kept, rooms as sketches, no shape shared', async () => {
  const { copyPlanShapes } = await import('@/components/floormap/editor/core/planCopy');
  home();
  const shapes = getShapes().map((s) => ({ ...s, planId: 'plan' }));
  const wall = shapes.find((s) => s.type === 'wall')!;
  const door = { id: 'door-1', type: 'opening', parentWallId: wall.id, positionOnWall: 0.5, planId: 'plan', coordinates: {} } as unknown as FloorMapShape;
  const copies = copyPlanShapes([...shapes, door], 'plan-2');
  assert.equal(copies.length, shapes.length + 1);
  const ids = new Set(copies.map((c) => c.id));
  assert.ok(copies.every((c) => c.planId === 'plan-2' && !shapes.some((s) => s.id === c.id)), 'all new, all on the new plan');
  const doorCopy = copies.find((c) => c.type === 'opening')!;
  assert.ok(ids.has(doorCopy.parentWallId!), 'the door sits in the copied wall');
  const rooms = copies.filter((c) => c.type === 'room');
  assert.ok(rooms.every((r) => !r.roomId && isSketchCopy(r)), 'rooms are sketches');
  assert.equal(roomsWithoutRow(copies, 'plan-2').length, 0, 'the project gets no room');
});

test('C7 a copy of a wall alone splits the room it is let go across, in the same step', () => {
  home();
  const line = (s: FloorMapShape) => s.coordinates as { x1: number; y1: number; x2: number; y2: number };
  const middle = getShapes().find((s) => s.type === 'wall' && line(s).x1 === 300 && line(s).x2 === 300)!;
  beginGesture('Kopiera', { settleRooms: 'all' });
  const copies = execute('selection.duplicate', { ids: [middle.id], offset: { x: 0, y: 0 } }) as string[];
  for (let i = 0; i < 5; i++) execute('shape.move', { ids: copies, dx: -30, dy: 0, joined: [] });
  assert.equal(getShapes().filter((s) => s.type === 'room').length, 2, 'nothing is split on the way');
  endGesture();
  assert.equal(getShapes().filter((s) => s.type === 'room').length, 3, 'let go at x 150 it splits the left room');
  undo();
  assert.equal(getShapes().filter((s) => s.type === 'room').length, 2, 'one Ångra takes the copy and the split back');
});
