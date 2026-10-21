/**
 * The bathroom's objects in objects (object-host-ceiling-and-bath steps 2–4):
 * the vanity comes with its basin set into the top (two in the double), the
 * wall-hung WC with its flush plate on the wall over it, the lamps over the
 * mirror are the mirror's; and the wet room's forms for 3D.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { applyPatches, type Patch } from '@/components/floormap/editor/core/patches';
import { worldFromWallRelative } from '@/components/floormap/editor/objects/objectModel';
import { buildBuiltInPatches } from '@/components/floormap/editor/objects/housing';
import { basinsInTop, buildHostSyncPatches, objectHostOf, setIntoTop } from '@/components/floormap/editor/objects/objectHost';
import { topWithBasins, wetRoomParts } from '@/components/floormap/3d/utils/wetRoomForms';
import { rungsFor } from '@/components/floormap/objectLibrary/grammar/bathRules';

const U = 0.1;
const wall = { id: 'w', type: 'wall', coordinates: { x1: 0, y1: 0, x2: 4000 * U, y2: 0 }, thicknessMM: 100 } as FloorMapShape;

function onWall(id: string, defId: string, from: number, width: number, height: number, bottom: number, depth: number): FloorMapShape {
  const wallRelative = { wallId: 'w', distanceFromWallStart: from, perpendicularOffset: 50, width, depth, height, elevationBottom: bottom };
  const { center, rotation } = worldFromWallRelative(wallRelative, wall)!;
  return {
    id,
    type: 'freehand',
    coordinates: { points: [center, { x: center.x + 1, y: center.y + 1 }] },
    rotation,
    wallRelative,
    metadata: { isUnifiedObject: true, unifiedObjectId: defId, placementX: center.x, placementY: center.y, elevationHeight: height, elevationBottom: bottom },
  } as unknown as FloorMapShape;
}

const added = (patches: Patch[]) => patches.flatMap((p) => (p.op === 'add' ? [p.shape] : []));
/** Place `unit`, let it bring what it comes with, then run the host pass over the new ones. */
function placeWithBuiltIns(unit: FloorMapShape, others: FloorMapShape[] = []): FloorMapShape[] {
  const kids = added(buildBuiltInPatches([{ op: 'add', shape: unit }], [wall, ...others, unit]));
  const shapes = [wall, ...others, unit, ...kids];
  return applyPatches(shapes, buildHostSyncPatches(shapes, new Set(kids.map((k) => k.id))));
}

test('Kommod med tvättställ: the basin comes set into the top, 40 back from the front, and is the vanity’s', () => {
  const vanity = onWall('v', 'plumbing_vanity', 300, 600, 450, 400, 460);
  const shapes = placeWithBuiltIns(vanity);
  const basin = shapes.find((s) => s.metadata?.unifiedObjectId === 'plumbing_basin_inset')!;
  assert.ok(basin, 'the basin came with it');
  assert.equal(basin.wallRelative!.elevationBottom, 850, 'on the top');
  assert.equal(basin.wallRelative!.distanceFromWallStart, 300 + (600 - 480) / 2);
  assert.equal(basin.wallRelative!.perpendicularOffset, 50 + 460 - 380 - 40);
  assert.equal(objectHostOf(basin)?.id, 'v');
  assert.equal(setIntoTop(basin, shapes)?.host.id, 'v');
  assert.equal(basinsInTop(shapes.find((s) => s.id === 'v')!, shapes).length, 1);
});

test('the double vanity gets two basins, one over the middle of each half', () => {
  const double = onWall('d', 'plumbing_vanity_double', 1000, 1200, 450, 400, 460);
  const shapes = placeWithBuiltIns(double);
  const basins = shapes.filter((s) => s.metadata?.unifiedObjectId === 'plumbing_basin_inset');
  assert.deepEqual(
    basins.map((b) => b.wallRelative!.distanceFromWallStart + 240).sort((a, b) => a - b),
    [1300, 1900],
  );
  assert.ok(basins.every((b) => objectHostOf(b)?.id === 'd'));
  assert.equal(basinsInTop(shapes.find((s) => s.id === 'd')!, shapes).length, 2);
});

test('the wall-hung WC comes with its flush plate at the wall, 1 000 up, and the plate follows the WC', () => {
  const wc = onWall('wc', 'plumbing_toilet_wall_hung', 1500, 360, 320, 100, 540);
  let shapes = placeWithBuiltIns(wc);
  const plate = shapes.find((s) => s.metadata?.unifiedObjectId === 'plumbing_flush_plate')!;
  assert.equal(plate.wallRelative!.elevationBottom, 1000);
  assert.equal(plate.wallRelative!.perpendicularOffset, 50, 'at the wall, not out at the bowl’s front');
  assert.equal(objectHostOf(plate)?.id, 'wc');
  // The WC moves 400 along the wall: the plate goes with it.
  const moved = onWall('wc', 'plumbing_toilet_wall_hung', 1900, 360, 320, 100, 540);
  shapes = shapes.map((s) => (s.id === 'wc' ? moved : s));
  shapes = applyPatches(shapes, buildHostSyncPatches(shapes, new Set(['wc'])));
  const after = shapes.find((s) => s.id === plate.id)!;
  assert.equal(Math.round(after.wallRelative!.distanceFromWallStart), 1900 + (360 - 250) / 2);
  assert.equal(Math.round(after.wallRelative!.elevationBottom), 1000);
});

test('a flush plate high over a cabinet is not the cabinet’s: the long reach is only over a WC', () => {
  const base = onWall('b', 'base_cabinet', 0, 600, 870, 0, 600);
  const plate = onWall('p', 'plumbing_flush_plate', 100, 250, 165, 1400, 15);
  const shapes = applyPatches([wall, base, plate], buildHostSyncPatches([wall, base, plate], new Set(['p'])));
  assert.equal(objectHostOf(shapes.find((s) => s.id === 'p')!), null);
});

test('the lamps over a mirror, and on it, are the mirror’s; one far above it is not', () => {
  const mirror = onWall('m', 'plumbing_mirror', 1000, 600, 800, 1100, 30);
  const over = onWall('l1', 'wall_lamp', 1050, 150, 200, 2050, 120); // 150 over its top edge
  const on = onWall('l2', 'wall_lamp', 1400, 150, 200, 1500, 120); // on the glass
  const high = onWall('l3', 'wall_lamp', 1200, 150, 200, 2300, 120); // 400 over it
  const bar = onWall('l4', 'mirror_light', 1000, 600, 50, 1950, 80); // the light bar along its top
  const all = [wall, mirror, over, on, high, bar];
  const shapes = applyPatches(all, buildHostSyncPatches(all, new Set(['l1', 'l2', 'l3', 'l4'])));
  const hostOf = (id: string) => objectHostOf(shapes.find((s) => s.id === id)!)?.id ?? null;
  assert.equal(hostOf('l1'), 'm');
  assert.equal(hostOf('l2'), 'm');
  assert.equal(hostOf('l3'), null);
  assert.equal(hostOf('l4'), 'm');
});

const finite = (v: unknown): boolean =>
  typeof v === 'number' ? Number.isFinite(v) : Array.isArray(v) ? v.every(finite) : v && typeof v === 'object' ? Object.values(v).every(finite) : true;

test('the wet room’s 3D forms: an inset bowl goes down into the vanity, a built-in tub carries its tiled front, a towel rail its rungs', () => {
  const inset = wetRoomParts({ kind: 'basin', inset: true }, 480, 380, 200, { insetBowlMM: 150 })!;
  const bowl = inset.find((p) => p.t === 'bowl');
  assert.ok(bowl && bowl.t === 'bowl' && bowl.y - bowl.depth < 0, 'the bowl reaches below the top');
  const hung = wetRoomParts({ kind: 'basin' }, 600, 450, 200)!;
  const belly = hung.find((p) => p.t === 'bowl');
  assert.ok(belly && belly.t === 'bowl' && belly.y - belly.depth >= 0, 'a hung basin’s bowl stays within its own height');

  assert.ok(wetRoomParts({ kind: 'bathtub', builtIn: true }, 1700, 750, 580)!.some((p) => p.t === 'front'));
  assert.ok(!wetRoomParts({ kind: 'bathtub' }, 1700, 700, 600)!.some((p) => p.t === 'front'));

  const rail = wetRoomParts({ kind: 'towelRail' }, 500, 100, 800)!;
  const rungs = rail.filter((p) => p.t === 'tube' && p.from[1] === p.to[1] && p.from[0] !== p.to[0]);
  assert.equal(rungs.length, rungsFor(800));

  assert.equal(wetRoomParts({ kind: 'mirror' }, 600, 30, 800)!.filter((p) => p.t === 'block' && p.surface === 'mirror').length, 1, 'a mirror has its glass');
  assert.ok(wetRoomParts({ kind: 'mirror', lit: true }, 800, 40, 700)!.some((p) => p.t === 'block' && p.surface === 'glow'), 'a lit mirror its light strip');
  assert.equal(wetRoomParts({ kind: 'flushPlate' }, 250, 15, 165), null, 'a flush plate keeps its box and front');
  const top = topWithBasins(1200, 460, 450, [{ x: -300, z: 0, rx: 170, rz: 120 }, { x: 300, z: 0, rx: 170, rz: 120 }], 150);
  const slab = top.find((p) => p.t === 'slab');
  assert.equal(slab && slab.t === 'slab' ? slab.holes.length : 0, 2);

  for (const spec of [{ kind: 'toilet' }, { kind: 'toilet', wallHung: true }, { kind: 'shower' }, { kind: 'showerSet' }, { kind: 'rainShower' }] as const) {
    const parts = wetRoomParts(spec, 600, 600, 1000);
    assert.ok(parts && parts.length > 0 && finite(parts), `${spec.kind}: parts with finite numbers`);
  }
});
