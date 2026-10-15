/**
 * The user's own object as a board: the mount is read from which measure is
 * thin (or chosen), and length × width × thickness map onto the object's
 * width, depth and height accordingly; the cut list writes it as a carpenter.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOARD_THICKNESSES, boardCutLine, boardMeasures, boardMountOf, sizeForBoard } from '@/components/floormap/objectLibrary/boards';
import type { FloorMapShape } from '@/components/floormap/types';

const shape = (metadata: Record<string, unknown> = {}, wall = false) => ({ id: 'b', type: 'freehand', metadata, ...(wall ? { wallRelative: { wallId: 'w' } } : {}) }) as unknown as FloorMapShape;

test('the mount is told by the thin measure, unless chosen', () => {
  assert.equal(boardMountOf(shape(), { width: 800, depth: 250, height: 18, bottom: 0 }), 'lying');
  assert.equal(boardMountOf(shape({}, true), { width: 800, depth: 250, height: 18, bottom: 1200 }), 'wall');
  assert.equal(boardMountOf(shape(), { width: 600, depth: 19, height: 720, bottom: 0 }), 'edge');
  assert.equal(boardMountOf(shape({ boardMount: 'edge' }), { width: 800, depth: 250, height: 18, bottom: 0 }), 'edge');
});

test('length × width × thickness follow the mount, and back again', () => {
  assert.deepEqual(boardMeasures('lying', { width: 800, depth: 250, height: 18 }), { lengthMM: 800, widthMM: 250, thicknessMM: 18 });
  assert.deepEqual(boardMeasures('edge', { width: 600, depth: 19, height: 720 }), { lengthMM: 600, widthMM: 720, thicknessMM: 19 });
  assert.deepEqual(sizeForBoard('edge', { thicknessMM: 7 }), { width: undefined, height: undefined, depth: 7 });
  assert.deepEqual(sizeForBoard('wall', { thicknessMM: 7 }), { width: undefined, depth: undefined, height: 7 });
});

test('each material starts from the thickness it is usually sold in', () => {
  assert.equal(BOARD_THICKNESSES.plywood[0], 18);
  assert.equal(BOARD_THICKNESSES.steel[0], 2);
  assert.ok(BOARD_THICKNESSES.plywood.includes(6));
});

test('the cut line: count × length × width × thickness, material, holes', () => {
  const line = boardCutLine({ lengthMM: 800, widthMM: 250, thicknessMM: 7 }, 'plywood', [{ shape: 'circle', xMM: 100, yMM: 50, wMM: 60 }], {
    material: (m) => m,
    hole: (h) => `hål ø${h.wMM}`,
  });
  assert.equal(line.replace(/\s/g, ' '), '1 × 800 × 250 × 7 mm plywood · hål ø60');
});
