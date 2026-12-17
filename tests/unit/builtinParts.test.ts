/**
 * One box of a built-in bookcase gone into (Carl 17 dec: "justera ALLA eller enstaka plan dimensioner, och även
 * marginaler"): its sides and shelves move, the rest share what is left, and it keeps its size round a new opening.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { builtinPartAt, movedEdge, MIN_BOX_MM } from '@/components/floormap/editor/objects/builtinParts';
import { builtinLayout } from '@/components/floormap/objectLibrary/grammar/builtinRules';
import type { BuiltinColumn } from '@/components/floormap/objectLibrary/grammar/types';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const bookcase = (cols?: BuiltinColumn[]) =>
  ({
    id: 'b',
    type: 'freehand',
    coordinates: { points: [] },
    wallRelative: { wallId: 'w', distanceFromWallStart: 0, perpendicularOffset: 60, width: 2400, depth: 350, height: 2400, elevationBottom: 0 },
    metadata: { isUnifiedObject: true, unifiedObjectId: 'builtin_bookcase', customWidthMM: 2400, customDepthMM: 350, elevationHeight: 2400, placementX: 120, placementY: 23, rotation: 0, ...(cols ? { builtin: { cols } } : {}) },
  }) as unknown as FloorMapShape;

test('a side of a box moves: that column gets its width, the others share the rest', () => {
  const b = bookcase();
  const part = builtinPartAt(b, 1000, 1200)!;
  assert.ok(part, 'a box at the point');
  const cols = movedEdge(b, part, 'right', part.column.x + 550)!;
  assert.equal(cols.length, 1);
  const wide = builtinLayout(2400, 2400, undefined, 0, true, [], cols);
  const mine = wide.bands[0].columns.find((c) => c.own)!;
  assert.ok(Math.abs(mine.w - 550) < 1, `its own width ${mine.w}`);
  assert.ok(wide.cells.every((c) => c.w >= MIN_BOX_MM - 0.5));
  // Not past the next board: a box stays a box.
  const far = movedEdge(b, part, 'right', 99999)!;
  const l2 = builtinLayout(2400, 2400, undefined, 0, true, [], far);
  assert.ok(l2.cells.every((c) => c.w >= MIN_BOX_MM - 0.5), `${Math.min(...l2.cells.map((c) => c.w))}`);
});

test('a shelf of one box moves: only its column, the shelves under and over it stay', () => {
  const b = bookcase();
  const part = builtinPartAt(b, 200, 1200)!;
  const top = part.cell.z + part.cell.h;
  const cols = movedEdge(b, part, 'top', top + 100)!;
  const l = builtinLayout(2400, 2400, undefined, 0, true, [], cols);
  const col = l.cells.filter((c) => Math.abs(c.x - part.column.x) < 0.5);
  assert.ok(col.some((c) => Math.abs(c.z + c.h - (top + 100)) < 1), 'the moved shelf');
  const other = l.cells.filter((c) => c.x > part.column.x + part.column.w);
  assert.ok(other.some((c) => Math.abs(c.z + c.h - top) < 1), 'the next column keeps its shelf');
});

test('a column of its own keeps its width when the bookcase opens round a TV beside it', () => {
  const cols: BuiltinColumn[] = [{ x0: 18, x1: 600 }];
  const l = builtinLayout(2400, 2400, undefined, 0, true, [{ kind: 'tv', x0: 1100, x1: 2300, z0: 800, z1: 1600 }], cols);
  const mine = l.bands.flatMap((b) => b.columns).find((c) => c.own)!;
  assert.equal(mine.x, 18);
  assert.equal(mine.w, 582);
});
