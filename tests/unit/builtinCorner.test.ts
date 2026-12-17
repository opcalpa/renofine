/**
 * A built-in bookcase round a corner (Carl 17 dec: "så man kan dra vidare det runt hörnet"): the end pulled into the
 * corner takes it to the corner face, pulled on along the next wall a second piece stands there from its front; let
 * go, the two are one thing; one Ångra takes the whole drag back.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { beginGesture, endGesture, getShapes, resetHistory, undo } from '@/components/floormap/editor/core/executor';
import { execute } from '@/components/floormap/editor/core/commands';
import { aroundCorner, applyAroundCorner, joinAroundCorner } from '@/components/floormap/editor/objects/builtinCorner';
import { objectPlacement } from '@/components/floormap/editor/objects/objectModel';
import { objectSize } from '@/components/floormap/editor/objects/objectSize';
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

const K = 0.1;
const wall = (id: string, x1: number, y1: number, x2: number, y2: number) =>
  ({ id, type: 'wall', planId: 'plan', thicknessMM: 120, heightMM: 2500, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K } }) as unknown as FloorMapShape;
const walls = [wall('w', 0, 0, 4000, 0), wall('w2', 4000, 0, 4000, 3000)];
const at = (x: number, y: number) => ({ x: x * K, y: y * K });

function setUp(): string {
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K }, currentPlanId: 'plan', shapes: [...walls] });
  resetHistory();
  const rel = { wallId: 'w', distanceFromWallStart: 1000, perpendicularOffset: 60, width: 2000, depth: 350, height: 2380, elevationBottom: 0 };
  return execute('object.place', { definitionId: 'builtin_bookcase', center: at(2000, 235), rotation: 0, wallRelative: rel, metadata: { books: true } })!.id as string;
}

test('into the corner it goes to the corner face; along the next wall a piece stands there from its front', () => {
  const id = setUp();
  const shape = () => getShapes().find((s) => s.id === id)!;
  assert.equal(aroundCorner(shape(), 'end', at(3500, 300), getShapes()), null, 'short of the corner: the grip as before');
  const into = aroundCorner(shape(), 'end', at(4100, 200), getShapes());
  assert.ok(into, 'pulled into the corner');
  assert.equal(into!.width, 2940, 'to the corner face');
  assert.equal(into!.piece, null);
  const along = aroundCorner(shape(), 'end', at(3800, 1500), getShapes(), { held: true });
  assert.ok(along?.piece, 'along the next wall');
  assert.equal(along!.piece!.wallRelative.wallId, 'w2');
  assert.equal(along!.piece!.width, 1090);
  assert.ok(Math.abs(along!.piece!.center.x / K - (4000 - 60 - 175)) < 2, `against the next wall: ${along!.piece!.center.x / K}`);
  assert.ok(Math.abs(along!.piece!.center.y / K - (60 + 350 + 545)) < 2, `from the first one's front: ${along!.piece!.center.y / K}`);
  assert.equal(aroundCorner(shape(), 'end', at(3800, 1500), getShapes()), null, 'not held: the hand never went into the corner');
});

test('carried out: one thing with the same depth, height and books; one Ångra takes the drag back', () => {
  const id = setUp();
  beginGesture('Ändra storlek');
  let piece: string | null = null;
  for (const [hand, held] of [[at(4100, 200), false], [at(3800, 1000), true], [at(3800, 1500), true]] as const) {
    const r = aroundCorner(getShapes().find((s) => s.id === id)!, 'end', hand, getShapes(), { held })!;
    piece = applyAroundCorner(id, 'end', r, piece);
  }
  joinAroundCorner(id, piece);
  endGesture();
  const a = getShapes().find((s) => s.id === id)!;
  const b = getShapes().find((s) => s.id === piece)!;
  assert.ok(b, 'the second piece');
  assert.equal(getShapes().filter((s) => s.metadata?.unifiedObjectId === 'builtin_bookcase').length, 2, 'one piece, not one per step');
  assert.equal(objectSize(a)!.width, 2940);
  assert.equal(objectSize(b)!.width, 1090);
  assert.equal(objectSize(b)!.depth, objectSize(a)!.depth);
  assert.equal(objectSize(b)!.height, objectSize(a)!.height);
  assert.equal(b.metadata?.books, true);
  assert.ok(a.groupId && a.groupId === b.groupId, 'one thing');
  assert.equal(Math.round(objectPlacement(b).rotation % 180), 90);
  undo();
  assert.ok(!getShapes().some((s) => s.id === piece), 'one Ångra takes the piece');
  assert.equal(objectSize(getShapes().find((s) => s.id === id)!)!.width, 2000);
});
