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
import { aroundCorner, applyAroundCorner, joinAroundCorner, leaveCorner, startCorner, type CornerDrag } from '@/components/floormap/editor/objects/builtinCorner';
import { getObjectDef, objectPlacement } from '@/components/floormap/editor/objects/objectModel';
import { shownObjectName } from '@/components/floormap/editor/objects/objectName';
import { objectSize, objectSizeUpdates } from '@/components/floormap/editor/objects/objectSize';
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

function setUp(definitionId = 'builtin_bookcase', depth = 350, height = 2380, bottom = 0): string {
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K }, currentPlanId: 'plan', shapes: [...walls] });
  resetHistory();
  const rel = { wallId: 'w', distanceFromWallStart: 1000, perpendicularOffset: 60, width: 2000, depth, height, elevationBottom: bottom };
  const id = execute('object.place', { definitionId, center: at(2000, 60 + depth / 2), rotation: 0, wallRelative: rel, metadata: { books: true } })!.id as string;
  const placed = getShapes().find((s) => s.id === id)!;
  const sized = objectSizeUpdates(placed, { width: 2000, depth, height, bottom }, getShapes(), { along: 'start' });
  if (sized) execute('shape.update', { id, updates: sized });
  return id;
}

/** The hand into the corner, then along the next wall to 1 500 out; let go. */
function pull(id: string, to = at(3800, 1500)): CornerDrag {
  let drag: CornerDrag | undefined;
  for (const [hand, held] of [[at(4100, 200), false], [at(3800, 1000), true], [to, true]] as const) {
    const r = aroundCorner(drag?.start ?? getShapes().find((s) => s.id === id)!, 'end', hand, getShapes(), { held })!;
    drag = applyAroundCorner(id, 'end', r, drag ?? startCorner(getShapes().find((s) => s.id === id)!));
  }
  joinAroundCorner(id, drag!);
  return drag!;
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
  const drag = pull(id);
  const piece = drag.pieceId;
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

test('a wall shelf and a bench go round the corner as two pieces, at their own height', () => {
  for (const [def, depth, height, bottom] of [['board_shelf', 250, 18, 1200], ['furniture_bench', 380, 450, 0]] as const) {
    const id = setUp(def, depth, height, bottom);
    beginGesture('Ändra storlek');
    const drag = pull(id);
    endGesture();
    const b = getShapes().find((s) => s.id === drag.pieceId);
    assert.ok(b, `${def}: a second piece`);
    assert.equal(b!.wallRelative?.wallId, 'w2');
    assert.equal(objectSize(b!)!.bottom, bottom, `${def}: at its height`);
    assert.equal(objectSize(b!)!.depth, depth);
  }
});

test('a sofa round the corner becomes a corner sofa: one sofa, its corner end along the next wall', () => {
  const id = setUp('furniture_sofa_3', 900, 850);
  beginGesture('Ändra storlek');
  const drag = pull(id);
  endGesture();
  assert.equal(drag.pieceId, null, 'no second sofa');
  assert.equal(getShapes().filter((s) => s.metadata?.unifiedObjectId === 'furniture_sofa_3').length, 1);
  const sofa = getShapes().find((s) => s.id === id)!;
  assert.equal((sofa.metadata?.sofa as { right?: string })?.right, 'corner');
  assert.equal(objectSize(sofa)!.width, 2940, 'to the corner face');
  assert.equal(objectSize(sofa)!.depth, 900 + 1500 - 60 - 900, 'its corner end out to the hand');
  assert.equal(sofa.wallRelative?.perpendicularOffset, 60, 'its back stays on the wall');
});

test('the hand back out of the corner: the piece goes, a sofa is straight again', () => {
  const id = setUp('furniture_sofa_3', 900, 850);
  beginGesture('Ändra storlek');
  let drag = startCorner(getShapes().find((s) => s.id === id)!);
  for (const hand of [at(4100, 200), at(3800, 1500)]) drag = applyAroundCorner(id, 'end', aroundCorner(drag.start, 'end', hand, getShapes(), { held: true })!, drag);
  leaveCorner(id, drag);
  endGesture();
  const sofa = getShapes().find((s) => s.id === id)!;
  assert.equal((sofa.metadata?.sofa as { right?: string } | undefined)?.right, undefined);
  assert.equal(objectSize(sofa)!.depth, 900);
});

test('a sofa is named by its form: drawn out to three seats a 3-sits soffa, round the corner a Hörnsoffa', () => {
  const id = setUp('furniture_sofa_2', 900, 850);
  const t = (_k: string, f: string) => f;
  const name = () => {
    const s = getShapes().find((x) => x.id === id)!;
    return shownObjectName(s.name, getObjectDef(s), t, s);
  };
  const resize = (width: number) => {
    const s = getShapes().find((x) => x.id === id)!;
    execute('shape.update', { id, updates: objectSizeUpdates(s, { width }, getShapes(), { along: 'start' })! });
  };
  resize(1500);
  assert.equal(name(), '2-sits soffa');
  resize(2200);
  assert.equal(name(), '3-sits soffa');
  beginGesture('Ändra storlek');
  pull(id);
  endGesture();
  assert.equal(name(), 'Hörnsoffa');
});

test('round the corner the two pieces meet open: one box in the corner, no side between (Carl 17 dec)', async () => {
  const { layoutOf } = await import('@/components/floormap/objectLibrary/grammar/furnitureRules');
  const { builtinSolids } = await import('@/components/floormap/objectLibrary/grammar/builtinRules');
  const { objectGrammarContext } = await import('@/components/floormap/editor/objects/objectModel');
  const id = setUp();
  beginGesture('Ändra storlek');
  const drag = pull(id);
  endGesture();
  const a = getShapes().find((s) => s.id === id)!;
  const b = getShapes().find((s) => s.id === drag.pieceId)!;
  const { builtinChoiceOf } = await import('@/components/floormap/editor/objects/builtinParts');
  const ca = builtinChoiceOf(a);
  const cb = builtinChoiceOf(b);
  assert.equal(objectGrammarContext(a).builtin?.corner, undefined, 'the corner is its own, not the boxes\'');
  assert.deepEqual(ca.corner, { side: 'right', role: 'into', mm: 350, wallEnd: 'end' });
  assert.equal(cb.corner?.role, 'onto');
  assert.equal(cb.corner?.mm, 350);
  // The first piece: a box at the corner end, its divider's front in line with the second piece's front.
  const la = layoutOf(ca, 2940, 2380);
  const last = la.bands.at(-1)!.columns.at(-1)!;
  assert.equal(Math.round(last.x + last.w), 2940 - 18);
  assert.equal(Math.round(last.x), 2940 - 350 + 18);
  // The second piece: no side at the corner end, its top runs on to it.
  const sb = builtinSolids(1090, 350, 2380, layoutOf(cb, 1090, 2380));
  const sideAt = (x: number) => sb.some((s) => Math.abs(s.x - x) < 0.5 && Math.abs(s.w - 18) < 0.5 && s.h >= 2379);
  const open = cb.corner!.side === 'left' ? 0 : 1090 - 18;
  assert.ok(!sideAt(open), 'no side at the corner');
  assert.ok(sideAt(cb.corner!.side === 'left' ? 1090 - 18 : 0), 'its far side stands');
  // Dolt: each whole.
  const blind = builtinSolids(1090, 350, 2380, layoutOf({ ...cb, corner: { ...cb.corner!, look: 'blind' } }, 1090, 2380));
  assert.ok(blind.some((s) => Math.abs(s.x - open) < 0.5 && Math.abs(s.w - 18) < 0.5 && s.h >= 2379));
});

test('a desk round the corner becomes one corner desk, an L; a bookcase round the corner opens round its return (Carl 17 dec)', async () => {
  const { layoutOf, furnitureSolids, furnitureSpecWith, furniturePlan } = await import('@/components/floormap/objectLibrary/grammar/furnitureRules');
  const { objectGrammarContext } = await import('@/components/floormap/editor/objects/objectModel');
  const id = setUp('furniture_desk', 600, 740);
  beginGesture('Ändra storlek');
  const drag = pull(id);
  endGesture();
  assert.equal(drag.pieceId, null, 'no second desk');
  const a = getShapes().find((s) => s.id === id)!;
  assert.equal(getShapes().filter((s) => getObjectDef(s)?.id === 'furniture_desk').length, 1, 'one desk');
  assert.equal(objectSize(a)!.width, 2940, 'to the corner face');
  assert.deepEqual(a.metadata?.deskCorner, { side: 'right', bodyMM: 600 });
  assert.ok(objectSize(a)!.depth! > 1200, `its return along the next wall: ${objectSize(a)!.depth}`);
  const sz = objectSize(a)!;
  const solids = furnitureSolids(furnitureSpecWith(getObjectDef(a)!.grammar!, objectGrammarContext(a)), { w: sz.width, d: sz.depth!, h: sz.height! })!;
  const top = solids.find((p) => p.poly)!;
  assert.deepEqual(top.poly, [[0, 0], [2940, 0], [2940, sz.depth!], [2340, sz.depth!], [2340, 600], [0, 600]], 'an L');
  assert.equal(solids.length, 6, 'the top and five legs');
  assert.equal(furniturePlan(furnitureSpecWith(getObjectDef(a)!.grammar!, objectGrammarContext(a)), { w: sz.width, d: sz.depth! })[0].t, 'poly');
  // The bookcase piece standing at the corner: a desk opening starting in its corner reach goes to its open end.
  const onto = { corner: { side: 'left' as const, role: 'onto' as const, mm: 350, wallEnd: 'start' as const }, holes: [{ kind: 'desk' as const, x0: 210, x1: 1430, z0: 0, z1: 1440 }] };
  const laid = layoutOf(onto, 1790, 2380);
  assert.ok(laid.holes[0].x <= 18, `no sliver of boxes in the corner: ${laid.holes[0].x}`);
  // In a bookcase round the corner: both pieces open round the one desk.
  const bc = setUp();
  beginGesture('x');
  const round = pull(bc, at(3800, 2600));
  endGesture();
  const rel = { wallId: 'w', distanceFromWallStart: 1500, perpendicularOffset: 60, width: 1200, depth: 600, height: 740, elevationBottom: 0 };
  const d = execute('object.place', { definitionId: 'furniture_desk', center: at(2100, 360), rotation: 0, wallRelative: rel })!.id as string;
  beginGesture('y');
  pull(d);
  endGesture();
  const holesOf = (bid: string) => ((getShapes().find((s) => s.id === bid)!.metadata?.builtin as { holes?: { kind: string }[] })?.holes ?? []).filter((h) => h.kind === 'desk');
  assert.equal(holesOf(bc).length, 1, 'the first piece opens round its body');
  assert.equal(holesOf(round.pieceId!).length, 1, 'the second piece opens round its return');
  assert.equal(getShapes().find((s) => s.id === d)!.metadata?.inBuiltin, true, 'no legs');
});

test('Form on a desk: Hörn and Snett hörn from a straight desk, Kantig back to its body (Carl 17 dec)', async () => {
  const { deskFormUpdates, deskFormOf, nextDeskForm, DESK_RETURN_MM } = await import('@/components/floormap/editor/objects/deskForm');
  const { deskOutline } = await import('@/components/floormap/objectLibrary/grammar/deskRules');
  const { CORNER_CUT_MM } = await import('@/components/floormap/objectLibrary/grammar/builtinRules');
  const id = setUp('furniture_desk', 600, 740);
  const desk = () => getShapes().find((s) => s.id === id)!;
  const pick = (f: 'square' | 'round' | 'corner' | 'diag' | 'across') => execute('shape.update', { id, updates: deskFormUpdates(desk(), f, getShapes())! });
  pick('corner');
  assert.equal(deskFormOf(desk()), 'corner');
  assert.equal(objectSize(desk())!.depth, 600 + DESK_RETURN_MM);
  assert.equal(desk().wallRelative?.wallId, 'w', 'still on its wall');
  pick('diag');
  assert.equal(objectSize(desk())!.depth, 600 + DESK_RETURN_MM, 'the size stays');
  const l = desk().metadata!.deskCorner as { side: 'left' | 'right'; bodyMM: number; look?: 'diag' };
  assert.equal(deskOutline(l, 2000, 1400).length, 7, 'the inside corner cut');
  assert.ok(deskOutline(l, 2000, 1400).some(([x, y]) => y === 600 + CORNER_CUT_MM || x === (l.side === 'right' ? 1400 - CORNER_CUT_MM : 600 + CORNER_CUT_MM)));
  pick('across');
  const across = desk().metadata!.deskCorner as { side: 'left' | 'right'; bodyMM: number; look?: 'across' };
  assert.equal(across.look, 'across');
  assert.equal(desk().metadata?.tableBase, 'bracketsTwo', 'on its wall: on both walls, a leg at each end of the front');
  const outline = deskOutline(across, 2000, 1400);
  assert.equal(outline.length, 5, 'Tvärs över hörnet: one straight front across the corner');
  assert.ok(outline.some(([x, y]) => (x === 0 || x === 2000) && y === 600) && outline.some(([x, y]) => y === 1400 && x !== 0 && x !== 2000), 'from the body front to the return front');
  assert.deepEqual(['diag', 'across'].map((f) => nextDeskForm(f as 'diag')), ['across', 'square']);
  pick('square');
  assert.equal(deskFormOf(desk()), 'square');
  assert.equal(objectSize(desk())!.depth, 600, 'its body again');
  execute('shape.update', { id, updates: { metadata: { ...desk().metadata, tableBase: 'pedestal' } } });
  pick('across');
  assert.equal(desk().metadata?.tableBase, 'pedestal', 'a Ben someone chose stays');
});

test('Snett: the bookcase gets a corner part with a 45° front, the second piece gives it room; the desk its top filled across the corner (Carl 17 dec)', async () => {
  const { furnitureSolids, furnitureSpecWith } = await import('@/components/floormap/objectLibrary/grammar/furnitureRules');
  const { objectGrammarContext } = await import('@/components/floormap/editor/objects/objectModel');
  const { setCornerLook } = await import('@/components/floormap/details/CornerRow');
  const { CORNER_CUT_MM } = await import('@/components/floormap/objectLibrary/grammar/builtinRules');
  const id = setUp();
  beginGesture('Ändra storlek');
  const drag = pull(id);
  endGesture();
  const before = objectSize(getShapes().find((s) => s.id === drag.pieceId)!)!.width;
  const farEnd = (s: FloorMapShape) => s.wallRelative!.distanceFromWallStart + objectSize(s)!.width;
  const far = farEnd(getShapes().find((s) => s.id === drag.pieceId)!);
  beginGesture('Hörnet');
  setCornerLook(getShapes().find((s) => s.id === id)!, 'diag');
  endGesture();
  const a = getShapes().find((s) => s.id === id)!;
  const b = getShapes().find((s) => s.id === drag.pieceId)!;
  assert.equal(objectSize(b)!.width, before - CORNER_CUT_MM, 'the second piece gives the corner part room');
  assert.ok(Math.abs(farEnd(b) - far) < 1, 'its far end stays');
  const solidsOf = (s: FloorMapShape) => {
    const sz = objectSize(s)!;
    return furnitureSolids(furnitureSpecWith(getObjectDef(s)!.grammar!, objectGrammarContext(s)), { w: sz.width, d: sz.depth!, h: sz.height! })!;
  };
  const polys = solidsOf(a).filter((p) => p.poly);
  assert.ok(polys.length >= 5, `the corner part's boards reach the 45° front: ${polys.length}`);
  assert.ok(polys.every((p) => p.poly!.some(([x, y]) => Math.abs(x - (2940 - 350)) < 1 && Math.abs(y - (350 + CORNER_CUT_MM)) < 1)), 'to the second piece');
  assert.ok(!solidsOf(b).some((p) => p.poly), 'the second piece is whole');
  undo();
  assert.equal(objectSize(getShapes().find((s) => s.id === drag.pieceId)!)!.width, before, 'one Ångra');
});

test('the row at the click offers Hörnskrivbord only for a desk with an end in a corner (Carl 17 dec)', async () => {
  const { deskAtCorner, nextDeskForm } = await import('@/components/floormap/editor/objects/deskForm');
  const id = setUp('furniture_desk', 600, 740);
  const desk = () => getShapes().find((s) => s.id === id)!;
  assert.equal(deskAtCorner(desk(), getShapes(), true), false, 'mid wall: nothing');
  const sized = objectSizeUpdates(desk(), { width: 2940 }, getShapes(), { along: 'start' })!;
  execute('shape.update', { id, updates: sized });
  assert.equal(deskAtCorner(desk(), getShapes(), true), true, 'its end in the corner');
  assert.equal(deskAtCorner(desk(), getShapes(), false), false, 'only a desk');
  assert.deepEqual(['square', 'corner', 'diag', 'across'].map((f) => nextDeskForm(f as 'square')), ['corner', 'diag', 'across', 'square']);
});
