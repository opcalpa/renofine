/**
 * The user's own object as a board: the mount is read from which measure is
 * thin (or chosen), and length × width × thickness map onto the object's
 * width, depth and height accordingly; the cut list writes it as a carpenter.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOARD_THICKNESSES, boardCutLine, boardHolePrims, boardMeasures, boardMountOf, holeCentre, holeOutline, holesInside, sizeForBoard } from '@/components/floormap/objectLibrary/boards';
import { elevationPrims, planPrims } from '@/components/floormap/objectLibrary/grammar/rules';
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

const round: import('@/components/floormap/objectLibrary/boards').BoardHole = { shape: 'circle', xMM: 300, yMM: 100, wMM: 60 };
const slot: import('@/components/floormap/objectLibrary/boards').BoardHole = { shape: 'rect', xMM: 600, yMM: 200, wMM: 200, hMM: 80 };

test('a hole sits on the face it goes through: the plan measures from the front edge, the front from the top', () => {
  const box = { x: 0, y: 0, w: 800, h: 400 };
  assert.deepEqual(holeCentre(round, 'plan', box), { x: 300, y: 300 });
  assert.deepEqual(holeCentre(round, 'front', box), { x: 300, y: 100 });
  // A drawn outline's bounds start where they start.
  assert.deepEqual(holeCentre(round, 'plan', { x: -400, y: -200, w: 800, h: 400 }), { x: -100, y: 100 });
  const ring = holeOutline(round, 'plan', box, 16);
  assert.equal(ring.length, 16);
  for (const p of ring) assert.ok(Math.abs(Math.hypot(p.x - 300, p.y - 300) - 30) < 1e-9);
  assert.deepEqual(holeOutline(slot, 'front', box).map((p) => [p.x, p.y]), [[500, 160], [700, 160], [700, 240], [500, 240]]);
});

test('a hole past the board edge is not cut', () => {
  const box = { x: 0, y: 0, w: 800, h: 400 };
  assert.deepEqual(holesInside([round, { ...round, xMM: 790 }, { ...slot, yMM: 390 }], 'front', box), [round]);
});

test('each view draws the hole through the face it sees, and on the edge where it runs', () => {
  // Lying: the plan sees the hole, the wall view its run on the front edge.
  const plan = boardHolePrims([round], 'lying', 'plan', { w: 800, h: 400 });
  assert.deepEqual(plan[0], { t: 'circle', x: 300, y: 300, r: 30, line: 'hair' });
  assert.equal(plan.filter((p) => p.t === 'poly').length, 2, 'a centre cross');
  assert.ok(plan.some((p) => p.t === 'note' && p.text === 'ø60'));
  const edge = boardHolePrims([round], 'lying', 'elevation', { w: 800, h: 18 });
  assert.deepEqual(edge.filter((p) => p.t === 'poly' && p.line === 'hidden').map((p) => (p.t === 'poly' ? p.pts : null)), [[270, 0, 270, 18], [330, 0, 330, 18]]);
  // Its centre line stands out past the 18 mm edge, so a shelf in the wall view still shows it, with its size.
  assert.ok(edge.some((p) => p.t === 'poly' && p.line === 'hair' && p.pts[1] < 0 && p.pts[3] > 18));
  assert.ok(edge.some((p) => p.t === 'note' && p.text === 'ø60'));
  // On edge: the wall view sees the hole with its size written beside it.
  const front = boardHolePrims([slot], 'edge', 'elevation', { w: 800, h: 720 });
  assert.equal(front[0].t, 'rect');
  assert.ok(front.some((p) => p.t === 'note' && p.x === 700 && p.y === 200 && p.text === '200 × 80'));
  // A shelf above the cut: dashed like the shelf.
  assert.equal(boardHolePrims([round], 'wall', 'plan', { w: 800, h: 400 }, { hidden: true })[0].line, 'hidden');
});

test('the grammar draws the board context: the plan and the wall view of a box carry its holes', () => {
  const ctx = { bottomMM: 0, board: { mount: 'edge' as const, holes: [round] } };
  const elev = elevationPrims({ kind: 'box' }, { w: 800, d: 720 }, ctx);
  assert.ok(elev.some((p) => p.t === 'circle' && p.x === 300 && p.y === 100));
  assert.ok(elev.some((p) => p.t === 'note' && p.text === 'ø60'));
  const plan = planPrims({ kind: 'box' }, { w: 800, d: 18 }, ctx);
  assert.equal(plan.filter((p) => p.t === 'poly' && p.line === 'hidden').length, 2);
  // A shelf on the wall at 1 200: above the cut, the hole is dashed with it.
  const shelf = planPrims({ kind: 'box' }, { w: 800, d: 250 }, { bottomMM: 1200, board: { mount: 'wall', holes: [round] } });
  assert.ok(shelf.some((p) => p.t === 'circle' && p.line === 'hidden'));
});
