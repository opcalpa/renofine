/**
 * The shelf lines of a built-in bookcase (Carl 17 dec: "markera flertalet eller enskilda skivor och justera dom mot
 * resten"): a line runs over the whole bookcase; picked lines move together and stop a box from the rest; the lines
 * stay where they were put when the bookcase is laid again.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { lineNear, linesOf, movedLines, shelfTop, withLines } from '@/components/floormap/editor/objects/builtinLines';
import { MIN_BOX_MM } from '@/components/floormap/editor/objects/builtinParts';
import { furnitureSolids, furnitureSpecWith, layoutOf } from '@/components/floormap/objectLibrary/grammar/furnitureRules';
import { getObjectDef, objectGrammarContext } from '@/components/floormap/editor/objects/objectModel';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const bookcase = (metadata: Record<string, unknown> = {}) =>
  ({
    id: 'b',
    type: 'freehand',
    coordinates: { points: [] },
    metadata: { isUnifiedObject: true, unifiedObjectId: 'builtin_bookcase', customWidthMM: 2400, customDepthMM: 350, elevationHeight: 2400, placementX: 0, placementY: 0, rotation: 0, ...metadata },
  }) as unknown as FloorMapShape;

test('a click on a shelf takes its line; between shelves none', () => {
  const b = bookcase();
  const of = linesOf(b)!;
  assert.ok(of.lines.length >= 4, `lines: ${of.lines}`);
  assert.equal(lineNear(b, of.lines[2] + 9), 2);
  assert.equal(lineNear(b, (of.lines[1] + of.lines[2]) / 2), null);
});

test('picked lines move together, a box from the rest; every column follows them', () => {
  const b = bookcase();
  const of = linesOf(b)!;
  const up = movedLines(of, [1, 2], 60);
  assert.equal(up[1], of.lines[1] + 60);
  assert.equal(up[2], of.lines[2] + 60);
  assert.equal(up[0], of.lines[0]);
  const far = movedLines(of, [1], 5000);
  assert.equal(far[1], of.lines[2] - MIN_BOX_MM - 18, 'stops a box under the next');
  const moved = bookcase({ builtin: { lines: up } });
  const layout = layoutOf(objectGrammarContext(moved).builtin!, 2400, 2400);
  assert.deepEqual(layout.lines, up, 'laid with them');
  // Every column's box ends at the line.
  const tops = new Set(layout.cells.map((c) => Math.round(c.z + c.h)));
  for (const l of up) assert.ok(tops.has(Math.round(l)), `a box under the line at ${l}`);
  assert.equal(shelfTop(up[1]), up[1] + 18);
  assert.equal(objectGrammarContext({ ...moved, metadata: withLines(moved, undefined) } as FloorMapShape).builtin?.lines, undefined, 'Alla lika: even again');
});

test('a moved line moves its board in 3D: every compartment stands on a board (Fable review 18 Dec)', () => {
  const b = bookcase();
  const of = linesOf(b)!;
  const moved = bookcase({ builtin: { lines: movedLines(of, [2], 150) } });
  const ctx = objectGrammarContext(moved);
  const layout = layoutOf(ctx.builtin!, 2400, 2400);
  const solids = furnitureSolids(furnitureSpecWith(getObjectDef(moved)!.grammar!, ctx), { w: 2400, d: 350, h: 2400 })!;
  const boards = solids.filter((s) => Math.abs(s.h - 18) < 0.5);
  for (const c of layout.cells) {
    const under = boards.some((s) => Math.abs(s.z + s.h - c.z) < 1 && s.x <= c.x + 1 && s.x + s.w >= c.x + c.w - 1);
    assert.ok(under, `a board under the compartment at x ${Math.round(c.x)}, z ${Math.round(c.z)}`);
  }
});
