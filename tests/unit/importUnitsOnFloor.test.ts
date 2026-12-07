/**
 * import-units-on-legs-carry-worktop (Carl's kitchen 7 dec): a wall-view import drew Jossi's base units from
 * 80 mm, the plinth's gap empty, so they stood in the air, carried no worktop and the sink got no cut-out. The
 * import now stands them on the floor, the gap their plinth; plans imported before get a Rätta in the review.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { cabinetShapes, onFloor, type HostAt } from '@/components/floormap/elevation/elevationImport';
import { planReview } from '@/components/floormap/editor/review/planReview';
import { getObjectDef, objectGrammarContext, worldFromWallRelative } from '@/components/floormap/editor/objects/objectModel';
import { worktopRuns } from '@/components/floormap/elevation/worktops';
import type { FloorMapShape } from '@/components/floormap/types';
import type { ElevationBox, ElevationView } from '@/lib/vectorPlan/elevations';

const U = 0.1;
useFloorMapStore.setState({ currentPlanId: 'p', scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: U } });
const wall = { id: 'w', type: 'wall', planId: 'p', coordinates: { x1: 0, y1: 0, x2: 5000 * U, y2: 0 }, thicknessMM: 100 } as FloorMapShape;

const box = (kind: ElevationBox['kind'], leftMm: number, rightMm: number, bottomMm: number, topMm: number): ElevationBox =>
  ({ kind, leftMm, rightMm, bottomMm, topMm, fronts: 1 });
const view = (boxes: ElevationBox[], wet = false): ElevationView =>
  ({ x0: 0, x1: 1, floorY: 0, topY: 1, widthMm: 5000, heightMm: 2700, tileTopMm: wet ? 2100 : null, tileShare: wet ? 1 : 0, boxes, doors: [] });
const hostAt: HostAt = (left, _w, depth) => ({ wall, distanceFromWallStart: left, perpendicularOffset: 50 + depth / 2 });
const place = (v: ElevationView) => cabinetShapes(v, new Set(['base', 'wall', 'tall']), { hostAt, planId: 'p', zIndex: 0 });

test('the gap drawn under a floor unit is its plinth, up to 120 mm', () => {
  assert.deepEqual(onFloor(80, 800), { heightMM: 880, plinthMM: 80 });
  assert.equal(onFloor(0, 800), null, 'already on the floor');
  assert.equal(onFloor(400, 500), null, 'hung on purpose');
});

test("Jossi's row: base and tall units stand on the floor on an 80 plinth, the wall cabinets hang where drawn", () => {
  const [base, tall, upper] = place(view([box('base', 0, 800, 80, 880), box('tall', 800, 1400, 80, 2687), box('wall', 0, 400, 1487, 2687)]));
  for (const [s, h] of [[base, 880], [tall, 2687]] as const) {
    assert.equal(s.wallRelative?.elevationBottom, 0);
    assert.equal(s.wallRelative?.height, h);
    assert.equal(s.metadata?.elevationBottom, 0);
    assert.equal(s.metadata?.plinthMM, 80);
  }
  assert.equal(upper.wallRelative?.elevationBottom, 1487);
  assert.equal(upper.metadata?.plinthMM, undefined);
});

test('a vanity on a tiled wall stays hung', () => {
  const [vanity] = place(view([box('base', 0, 800, 80, 600)], true));
  assert.equal(vanity.wallRelative?.elevationBottom, 80);
});

test('the row placed now carries a worktop whose top is where the drawing has it', () => {
  const shapes = place(view([box('base', 0, 800, 80, 880), box('base', 800, 1400, 80, 880)]));
  const units = shapes.map((s) => ({
    id: s.id,
    leftMM: s.wallRelative!.distanceFromWallStart,
    widthMM: s.wallRelative!.width!,
    bottomMM: s.wallRelative!.elevationBottom!,
    heightMM: s.wallRelative!.height!,
    spec: getObjectDef(s)?.grammar,
    plinthMM: objectGrammarContext(s).plinthMM,
  }));
  const [top, ...rest] = worktopRuns(units);
  assert.equal(rest.length, 0);
  assert.equal(top.widthMM, 1400);
  assert.equal(top.bottomMM, 880);
});

function imported(id: string, defId: string, from: number, height: number, bottom: number, meta: Record<string, unknown> = {}): FloorMapShape {
  const wallRelative = { wallId: 'w', distanceFromWallStart: from, perpendicularOffset: 350, width: 600, depth: 600, height, elevationBottom: bottom };
  const { center, rotation } = worldFromWallRelative(wallRelative, wall)!;
  return {
    id, type: 'freehand', planId: 'p', rotation, wallRelative,
    coordinates: { points: [center, { x: center.x + 1, y: center.y + 1 }] },
    metadata: { isUnifiedObject: true, unifiedObjectId: defId, placementX: center.x, placementY: center.y, elevationHeight: height, elevationBottom: bottom, source: 'vector-pdf-elevation', ...meta },
  } as unknown as FloorMapShape;
}
const lifted = (shapes: FloorMapShape[]) => planReview(shapes, 'p').filter((f) => f.kind === 'lifted');

test('a plan imported before: one row per wall, Rätta stands the units on the floor and keeps the top', () => {
  const shapes = [wall, imported('a', 'base_cabinet', 0, 800, 80, { plinthMM: 150 }), imported('b', 'base_cabinet', 600, 800, 80), imported('t', 'tall_cabinet', 1200, 2607, 80)];
  const [f, ...rest] = lifted(shapes);
  assert.equal(rest.length, 0);
  assert.deepEqual(f.shapeIds, ['a', 'b', 't']);
  assert.equal(f.text.vars?.mm, 80);
  const a = f.fix!.changes.find((c) => c.id === 'a')!.updates;
  assert.equal(a.wallRelative?.elevationBottom, 0);
  assert.equal(a.wallRelative?.height, 880);
  assert.equal(a.metadata?.plinthMM, 80);
  assert.equal(a.metadata?.elevationHeight, 880);
});

test('not listed: a unit lifted by hand, a wall cabinet, one on the floor, one hung high', () => {
  const shapes = [
    wall,
    imported('h', 'base_cabinet', 0, 800, 80, { source: undefined }),
    imported('u', 'wall_cabinet', 0, 700, 1400),
    imported('f', 'base_cabinet', 600, 880, 0),
    imported('v', 'base_cabinet', 1200, 500, 400),
  ];
  assert.equal(lifted(shapes).length, 0);
});
