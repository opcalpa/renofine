/**
 * The original behind a copy (Carl 16 dec: "kan jag återse vad originalmåtten var på en väggöppning ... utan att köra
 * Ångra i massa steg"): a copied drawing's walls and openings remember their originals, show what differs, and go
 * back to the original's measures alone, as one undo step.
 *
 *   O1 Every copied wall and opening remembers its original; a lone door copied beside itself is a new door
 *   O2 A widened opening in the copy shows the original's width and goes back alone; the rest of the copy stays
 *   O3 A wall in the copy knows its openings: a lost door comes back, a new window goes, one Ångra takes it back
 *   O4 A copy on another plan finds its originals there, standing on the same spot
 *   O5 A copy of a copy points to the first original
 *   O6 A moved wall in the copy shows where it stood and goes back there
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import { commit, getShapes, resetHistory, undo } from '@/components/floormap/editor/core/executor';
import { copyPlanShapes } from '@/components/floormap/editor/core/planCopy';
import { originalGhost, originalIdOf, originalPatches } from '@/components/floormap/editor/originals/originalParts';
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

const NONE = new Map<string, FloorMapShape>();
const byId = (id: string) => getShapes().find((s) => s.id === id)!;
const line = (s: FloorMapShape) => s.coordinates as LineCoordinates;

/** Two rooms (world units, 0.1 px/mm: 6 000 × 4 000 mm) with a 900 door in the wall between them. */
function home() {
  useFloorMapStore.setState({
    scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 },
    currentPlanId: 'plan',
    shapes: [],
  });
  resetHistory();
  execute('wall.draw', { points: [{ x: 0, y: 0 }, { x: 600, y: 0 }, { x: 600, y: 400 }, { x: 0, y: 400 }, { x: 0, y: 0 }] });
  execute('wall.draw', { points: [{ x: 300, y: 0 }, { x: 300, y: 400 }] });
  const middle = getShapes().find((s) => s.type === 'wall' && line(s).x1 === 300 && line(s).x2 === 300)!;
  const door = execute('opening.add', { wallId: middle.id, kind: 'door', t: 0.5, widthMM: 900 }) as FloorMapShape;
  resetHistory();
  return { middle, door };
}

/** The whole home duplicated beside itself, as Option-drag or Cmd+D does it. */
function copyHome() {
  const ids = getShapes().map((s) => s.id);
  const copies = execute('selection.duplicate', { ids }) as string[];
  const copyOf = (id: string) => getShapes().find((s) => copies.includes(s.id) && originalIdOf(s) === id)!;
  return { copies, copyOf };
}

test('O1 every copied wall and opening remembers its original; a lone door beside itself is a new door', () => {
  const { door } = home();
  const own = getShapes();
  const { copies } = copyHome();
  for (const id of copies) {
    const copy = byId(id);
    if (copy.type !== 'wall' && copy.type !== 'opening') continue;
    const from = own.find((s) => s.id === originalIdOf(copy));
    assert.ok(from, `${copy.type} ${id} remembers its original`);
    assert.equal(from!.type, copy.type);
  }
  const lone = execute('selection.duplicate', { ids: [door.id] }) as string[];
  assert.equal(lone.length, 1);
  assert.equal(originalIdOf(byId(lone[0])), null, 'a second door on the same wall is a door of its own');
});

test('O2 a widened opening shows the original width and goes back alone, the rest of the copy stays', () => {
  const { door, middle } = home();
  const { copyOf } = copyHome();
  const copyDoor = copyOf(door.id);
  const copyWall = copyOf(middle.id);
  execute('opening.setWidth', { id: copyDoor.id, widthMM: 2400 });
  execute('shape.update', { id: copyWall.id, updates: { thicknessMM: 150 } });
  assert.equal(openingWidthMM(byId(door.id)), 900, 'the original is untouched');

  const ghost = originalGhost(byId(copyDoor.id), getShapes(), NONE)!;
  assert.ok(ghost, 'the copy door has a ghost');
  assert.equal(ghost.original.widthMM, 900);
  assert.ok(ghost.changes.includes('width'));
  assert.equal(ghost.outline.length, 4);

  commit('Som i originalet', originalPatches([ghost], getShapes()));
  assert.equal(openingWidthMM(byId(copyDoor.id)), 900, 'back to 900');
  assert.equal(Math.round((byId(copyDoor.id).positionOnWall ?? 0) * 100), 50, 'in the same place as the original');
  assert.equal(byId(copyWall.id).thicknessMM, 150, 'the wall changed in the copy stays as drawn');
  assert.equal(originalGhost(byId(copyDoor.id), getShapes(), NONE)!.changes.length, 0, 'nothing differs now');
  undo();
  assert.equal(openingWidthMM(byId(copyDoor.id)), 2400, 'one Ångra gives the wide opening back');
});

test('O3 a wall in the copy knows its openings: a lost door comes back, a new window goes, one Ångra takes it back', () => {
  const { door, middle } = home();
  const { copyOf } = copyHome();
  const copyWall = copyOf(middle.id);
  execute('shape.delete', { ids: [copyOf(door.id).id] });
  const window = execute('opening.add', { wallId: copyWall.id, kind: 'window', t: 0.2, widthMM: 600 }) as FloorMapShape;
  const ghost = originalGhost(byId(copyWall.id), getShapes(), NONE)!;
  assert.deepEqual(ghost.changes, ['openings']);
  assert.equal(ghost.openings.length, 1, 'the original door is drawn in the ghost');

  const before = getShapes().length;
  commit('Som i originalet', originalPatches([ghost], getShapes()));
  const onWall = getShapes().filter((s) => s.type === 'opening' && s.parentWallId === copyWall.id);
  assert.equal(onWall.length, 1, 'one opening on the wall, as in the original');
  assert.equal(onWall[0].openingKind, 'door');
  assert.equal(openingWidthMM(onWall[0]), 900);
  assert.equal(originalIdOf(onWall[0]), door.id, 'the door that came back remembers its original');
  assert.ok(!getShapes().some((s) => s.id === window.id), 'the new window is gone');
  undo();
  assert.equal(getShapes().length, before, 'one Ångra');
  assert.ok(getShapes().some((s) => s.id === window.id));
});

test('O4 a copy on another plan finds its originals there, on the same spot', () => {
  const { door } = home();
  const original = getShapes();
  const copies = copyPlanShapes(original, 'plan-2');
  useFloorMapStore.setState({ currentPlanId: 'plan-2', shapes: copies });
  resetHistory();
  const copyDoor = copies.find((s) => originalIdOf(s) === door.id)!;
  execute('opening.setWidth', { id: copyDoor.id, widthMM: 1800 });
  const others = new Map(original.map((s) => [s.id, s]));
  assert.equal(originalGhost(byId(copyDoor.id), getShapes(), NONE), null, 'without the other plan there is nothing to show');
  const ghost = originalGhost(byId(copyDoor.id), getShapes(), others)!;
  assert.equal(ghost.original.widthMM, 900);
  assert.deepEqual(ghost.changes, ['width'], 'it stands where the original stands: only the width differs');
});

test('O5 a copy of a copy points to the first original', () => {
  const { door } = home();
  const { copyOf } = copyHome();
  const first = copyOf(door.id);
  const wall = byId(first.parentWallId!);
  const again = execute('selection.duplicate', { ids: [wall.id, first.id] }) as string[];
  const second = again.map(byId).find((s) => s.type === 'opening')!;
  assert.equal(originalIdOf(second), door.id);
});

test('O6 a moved wall in the copy shows where it stood and goes back there', () => {
  const { middle } = home();
  const { copyOf } = copyHome();
  const copyWall = copyOf(middle.id);
  const was = { ...line(copyWall) };
  execute('shape.update', { id: copyWall.id, updates: { coordinates: { ...was, x1: was.x1 + 50, x2: was.x2 + 50 } } });
  const ghost = originalGhost(byId(copyWall.id), getShapes(), NONE)!;
  assert.ok(ghost.changes.includes('place'));
  commit('Som i originalet', originalPatches([ghost], getShapes()));
  assert.deepEqual(line(byId(copyWall.id)), was, 'back where the copy had it, beside the original');
});
