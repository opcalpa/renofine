/**
 * Someone with the drawing's link changes it; the owner approves one change at a time
 * (beslut-fable-2026-12-15-foresla-andringar § 4). The table there is these tests: a change approved alone leaves the
 * others waiting, what belongs together is approved together, the owner's own edit meanwhile survives, Ångra takes an
 * approval back, and approving everything gives exactly the visitor's drawing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execute } from '@/components/floormap/editor/core/commands';
import { commit, getShapes, resetHistory, undo } from '@/components/floormap/editor/core/executor';
import { useFloorMapStore } from '@/components/floormap/store';
import type { FloorMapShape } from '@/components/floormap/types';
import { applyEdits, carriedEdit, diffShapes, editPatches, fingerprint, isSettled, stable } from '@/components/floormap/editor/proposals/shapeEdits';
import { groupEdits, type EditGroup } from '@/components/floormap/editor/proposals/editGroups';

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

const U = 0.1;
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
function load(shapes: FloorMapShape[]) {
  const s = useFloorMapStore.getState();
  useFloorMapStore.setState({ scaleSettings: { ...s.scaleSettings, pixelsPerMm: U }, currentPlanId: 'p', shapes: clone(shapes) });
  resetHistory();
}
const wall = (x1: number, y1: number, x2: number, y2: number) =>
  execute('wall.draw', { points: [{ x: x1 * U, y: y1 * U }, { x: x2 * U, y: y2 * U }], thicknessMM: 100, heightMM: 2500 })[0];
/** The parts of a drawing as a comparable text, order and float noise aside. */
const drawing = (shapes: readonly FloorMapShape[]) => stable([...shapes].sort((a, b) => (a.id < b.id ? -1 : 1)));

interface Flat {
  base: FloorMapShape[];
  mine: FloorMapShape[];
  middleWall: string;
  door: string;
  sofa: string;
  newWall: string;
  newDoor: string;
}

/** Two rooms with a door between and a sofa; the visitor moves the middle wall and the sofa and draws a wall with a door. */
function flat(newWallFrom: [number, number] = [0, 2000], newWallTo: [number, number] = [3400, 2000]): Flat {
  load([]);
  wall(0, 0, 6000, 0);
  wall(6000, 0, 6000, 4000);
  wall(6000, 4000, 0, 4000);
  wall(0, 4000, 0, 0);
  const middle = wall(3000, 0, 3000, 4000);
  const door = execute('opening.add', { wallId: middle.id, t: 0.5, kind: 'door', widthMM: 800 })!;
  const sofa = execute('object.place', { definitionId: 'furniture_sofa_3', center: { x: 4500 * U, y: 2000 * U } })!;
  const base = clone(getShapes());
  load(base);
  execute('shape.move', { ids: [middle.id], dx: 400 * U, dy: 0 });
  execute('shape.move', { ids: [sofa.id], dx: 300 * U, dy: 0 });
  const newWall = wall(...newWallFrom, ...newWallTo);
  const newDoor = execute('opening.add', { wallId: newWall.id, t: 0.5, kind: 'door', widthMM: 800 })!;
  return { base, mine: clone(getShapes()), middleWall: middle.id, door: door.id, sofa: sofa.id, newWall: newWall.id, newDoor: newDoor.id };
}

const groupOf = (groups: EditGroup[], id: string) => groups.find((g) => g.edits.some((e) => e.id === id))!;
function approve(groups: EditGroup[]) {
  commit('Godkänn', editPatches(getShapes(), groups.flatMap((g) => g.edits)));
}
/** What still waits: the visitor's edits not yet in the owner's drawing. */
const waiting = (f: Flat) => diffShapes(f.base, f.mine).filter((e) => !isSettled(getShapes(), e)).map((e) => e.id);

test('the visitor sees the owner drawing with her edits on top: laid on the original they give exactly her drawing', () => {
  const f = flat();
  const edits = diffShapes(f.base, f.mine);
  assert.equal(drawing(applyEdits(f.base, edits).shapes), drawing(f.mine));
  // Nothing differs, nothing to propose.
  assert.deepEqual(diffShapes(f.base, f.base), []);
});

test('a new wall that ends against the moved wall goes with it: approving one without the other would leave it in the air', () => {
  const f = flat();
  const groups = groupEdits(f.base, f.mine, diffShapes(f.base, f.mine));
  assert.equal(groups.length, 2);
  assert.equal(groupOf(groups, f.middleWall), groupOf(groups, f.newWall));
  assert.deepEqual(groupOf(groups, f.sofa).changes.map((c) => `${c.part} ${c.change}`), ['object moved']);
});

test('a moved wall, a moved sofa and a free new wall with its door and room are three changes', () => {
  const f = flat([1500, 0], [1500, 4000]);
  const edits = diffShapes(f.base, f.mine);
  const groups = groupEdits(f.base, f.mine, edits);
  assert.equal(groupOf(groups, f.newWall), groupOf(groups, f.newDoor), 'the new door goes with its wall');
  assert.notEqual(groupOf(groups, f.sofa), groupOf(groups, f.newWall));
  assert.notEqual(groupOf(groups, f.middleWall), groupOf(groups, f.newWall));
  assert.equal(groups.length, 3);
  const newRooms = f.mine.filter((s) => s.type === 'room' && !f.base.some((b) => b.id === s.id));
  assert.ok(newRooms.length >= 1, 'the new wall makes a room');
  for (const r of newRooms) assert.equal(groupOf(groups, r.id), groupOf(groups, f.newWall), 'the room the new wall makes goes with it');
  // Every edit is in one change at most; the rest are rooms that follow their walls.
  const grouped = groups.flatMap((g) => g.edits.map((e) => e.id));
  assert.equal(new Set(grouped).size, grouped.length);
  for (const e of edits) if (!grouped.includes(e.id)) assert.equal(f.mine.find((s) => s.id === e.id)?.type, 'room');
});

test('approving one change leaves the others waiting; approving all of them gives exactly her drawing', () => {
  const f = flat([1500, 0], [1500, 4000]);
  const edits = diffShapes(f.base, f.mine);
  const groups = groupEdits(f.base, f.mine, edits);

  load(f.base);
  approve([groupOf(groups, f.sofa)]);
  assert.deepEqual(waiting(f).includes(f.sofa), false);
  assert.ok(waiting(f).includes(f.newWall) && waiting(f).includes(f.middleWall));

  load(f.base);
  approve([groupOf(groups, f.newWall)]);
  assert.ok(getShapes().some((s) => s.id === f.newDoor), 'the new door stands in the new wall');
  assert.ok(waiting(f).includes(f.sofa));

  load(f.base);
  approve(groups);
  assert.deepEqual(waiting(f), []);
  assert.equal(drawing(getShapes()), drawing(f.mine));
});

test('the owner widened a door meanwhile: approving the moved wall keeps the owner door, and Ångra undoes the approval', () => {
  const f = flat();
  const edits = diffShapes(f.base, f.mine);
  const groups = groupEdits(f.base, f.mine, edits);
  load(f.base);
  execute('opening.setWidth', { id: f.door, widthMM: 900 });
  const owners = clone(getShapes());
  const width = (shapes: readonly FloorMapShape[]) => {
    const d = shapes.find((s) => s.id === f.door) as FloorMapShape & { metadata?: { widthMM?: number } };
    return d?.metadata?.widthMM ?? (d as { widthMM?: number }).widthMM;
  };
  approve([groupOf(groups, f.middleWall)]);
  assert.equal(width(getShapes()), width(owners));
  assert.equal(width(getShapes()), 900);
  undo();
  assert.equal(drawing(getShapes()), drawing(owners));
});

test('a field both changed is a conflict: the visitor wins in her view, the owner until the owner takes hers', () => {
  const f = flat();
  const edits = diffShapes(f.base, f.mine);
  const ownerMoved = f.base.map((s) => (s.id === f.sofa ? { ...s, rotation: 90 } : s));
  const sofaEdit = diffShapes(f.base, f.mine.map((s) => (s.id === f.sofa ? { ...s, rotation: 45 } : s))).find((e) => e.id === f.sofa)!;
  const mine = applyEdits(ownerMoved, [sofaEdit], 'mine');
  assert.equal(mine.shapes.find((s) => s.id === f.sofa)!.rotation, 45);
  assert.ok(mine.conflicts.some((c) => c.id === f.sofa && c.field === 'rotation'));
  const theirs = applyEdits(ownerMoved, [sofaEdit], 'theirs');
  assert.equal(theirs.shapes.find((s) => s.id === f.sofa)!.rotation, 90);
  // Approving keeps the owner value for the conflicting field, unless the owner takes hers.
  const kept = editPatches(ownerMoved, [sofaEdit]);
  load(ownerMoved);
  commit('Godkänn', kept);
  assert.equal(getShapes().find((s) => s.id === f.sofa)!.rotation, 90);
  load(ownerMoved);
  commit('Godkänn', editPatches(ownerMoved, [sofaEdit], new Set([`${f.sofa}:rotation`])));
  assert.equal(getShapes().find((s) => s.id === f.sofa)!.rotation, 45);
  assert.ok(edits.length > 0);
});

test('a part the owner removed meanwhile: the edit about it is gone, nothing else moves', () => {
  const f = flat();
  const edits = diffShapes(f.base, f.mine);
  const withoutSofa = f.base.filter((s) => s.id !== f.sofa);
  const applied = applyEdits(withoutSofa, edits);
  assert.deepEqual(applied.gone, [f.sofa]);
  assert.ok(!applied.shapes.some((s) => s.id === f.sofa));
});

test('a proposal never carries links into the owner drawing, and a rejected edit is known again by its fingerprint', () => {
  const shape = { id: 'x', type: 'freehand', coordinates: { points: [] }, roomId: 'r', productLink: 'https://evil.example', metadata: { url: 'https://evil.example', depth: 300 } } as unknown as FloorMapShape;
  const added = carriedEdit({ id: 'x', op: 'add', shape });
  assert.ok(added && added.op === 'add');
  const carried = (added as { shape: FloorMapShape }).shape as unknown as Record<string, unknown>;
  assert.equal(carried.roomId, undefined);
  assert.equal(carried.productLink, undefined);
  assert.deepEqual(carried.metadata, { depth: 300 });
  assert.equal(carriedEdit({ id: 'i', op: 'add', shape: { ...shape, type: 'image' } }), null);
  const a = diffShapes([{ ...shape, rotation: 0 }], [{ ...shape, rotation: 30 }])[0];
  const b = diffShapes([{ ...shape, rotation: 0 }], [{ ...shape, rotation: 30.0000001 }])[0];
  const c = diffShapes([{ ...shape, rotation: 0 }], [{ ...shape, rotation: 60 }])[0];
  assert.equal(fingerprint(a), fingerprint(b));
  assert.notEqual(fingerprint(a), fingerprint(c));
});

test('one field inside metadata changes alone: a new colour never overwrites a new height', () => {
  const s = { id: 'o', type: 'freehand', coordinates: { points: [] }, metadata: { color: 'white', elevationHeight: 900 } } as unknown as FloorMapShape;
  const edit = diffShapes([s], [{ ...s, metadata: { color: 'oak', elevationHeight: 900 } }]);
  const ownerTaller = { ...s, metadata: { color: 'white', elevationHeight: 2100 } } as FloorMapShape;
  const out = applyEdits([ownerTaller], edit, 'theirs').shapes[0].metadata as Record<string, unknown>;
  assert.deepEqual(out, { color: 'oak', elevationHeight: 2100 });
});
