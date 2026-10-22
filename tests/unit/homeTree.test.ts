/**
 * Lager as the home's tree and "Hör till" (layer-hierarchy-and-object-lineage-2026-10-22): a spot
 * in the kitchen sits under Kök › El and hangs in Kök › Taket; a zone is Kök › Golvet; a flush plate
 * hangs on its WC; hiding the floor says it takes the zones along; deleting a wall says what goes.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { ancestorKeys, findNode, homeTree, nodeKeyOf, plainT } from '@/components/floormap/editor/layersTree/homeTree';
import { lineageOf } from '@/components/floormap/editor/layersTree/lineage';
import { deleteClosure, deleteWhat, hideWhat } from '@/components/floormap/editor/layersTree/treeText';

const U = 0.1; // world units per mm (the store's default)

const room = (id: string, name: string, x0: number, y0: number, x1: number, y1: number, extra: Partial<FloorMapShape> = {}): FloorMapShape =>
  ({
    id,
    type: 'room',
    name,
    coordinates: { points: [{ x: x0 * U, y: y0 * U }, { x: x1 * U, y: y0 * U }, { x: x1 * U, y: y1 * U }, { x: x0 * U, y: y1 * U }] },
    ...extra,
  }) as unknown as FloorMapShape;

function obj(id: string, defId: string, xMM: number, yMM: number, extra: Record<string, unknown> = {}, shape: Partial<FloorMapShape> = {}): FloorMapShape {
  const c = { x: xMM * U, y: yMM * U };
  return {
    id,
    type: 'freehand',
    coordinates: { points: [c, { x: c.x + 1, y: c.y + 1 }] },
    rotation: 0,
    metadata: { isUnifiedObject: true, unifiedObjectId: defId, placementX: c.x, placementY: c.y, ...extra },
    ...shape,
  } as unknown as FloorMapShape;
}

const wall = (id: string, x1: number, y1: number, x2: number, y2: number): FloorMapShape =>
  ({ id, type: 'wall', thicknessMM: 100, coordinates: { x1: x1 * U, y1: y1 * U, x2: x2 * U, y2: y2 * U } }) as unknown as FloorMapShape;

const zone = (id: string, label: string, x0: number, y0: number, x1: number, y1: number) => ({
  id,
  label,
  points: [{ x: x0 * U, y: y0 * U }, { x: x1 * U, y: y0 * U }, { x: x1 * U, y: y1 * U }, { x: x0 * U, y: y1 * U }],
});

function home() {
  const kok = room('kok', 'Kök', 0, 0, 4000, 3000, { floorZones: [zone('z1', 'Nytt golv', 0, 0, 2000, 3000), zone('z2', 'Klinker', 2000, 0, 4000, 1000)] } as Partial<FloorMapShape>);
  const wc = room('wc', 'WC', 4100, 0, 6000, 2000);
  const between = wall('w1', 4050, 0, 4050, 2000);
  const door = { id: 'd1', type: 'opening', openingKind: 'door', parentWallId: 'w1', coordinates: {} } as unknown as FloorMapShape;
  const spot = obj('spot', 'spotlight', 1000, 1500);
  const toilet = obj('wc1', 'plumbing_toilet_wall_hung', 5000, 1000);
  const plate = obj('plate', 'plumbing_flush_plate', 5000, 950, { host: { id: 'wc1', alongMM: 0, acrossMM: 0, aboveMM: 900, turn: 0 } });
  const cabinet = obj('cab', 'base_cabinet', 3700, 1000, {}, { wallRelative: { wallId: 'w1', distanceFromWallStart: 1000, perpendicularOffset: 0, elevationBottom: 0, width: 600 } } as Partial<FloorMapShape>);
  const sofa = obj('sofa', 'sofa_3', 1000, 2500);
  return [kok, wc, between, door, spot, toilet, plate, cabinet, sofa];
}

test('a spot in the kitchen sits under Kök › El, and its row opens Kök and El', () => {
  const tree = homeTree(home(), null, plainT);
  const kok = tree.rooms.find((r) => r.label === 'Kök')!;
  const el = kok.children.find((c) => c.kind === 'electrical')!;
  assert.deepEqual(el.children.map((c) => c.label), ['Spot']);
  const key = nodeKeyOf(tree, 'spot')!;
  assert.deepEqual(ancestorKeys(key), ['r:kok', 'r:kok/electrical']);
  // Kök: Golv · Tak · Väggar · Inredning · El, in that order.
  assert.deepEqual(kok.children.map((c) => c.kind), ['floor', 'ceiling', 'walls', 'furnishing', 'electrical']);
});

test('Hör till: the spot hangs in Kök › Taket; a zone is Kök › Golvet; a sofa on a zone names it', () => {
  const shapes = home();
  const spot = lineageOf(shapes.find((s) => s.id === 'spot')!, shapes, null, plainT);
  assert.deepEqual(spot.crumbs.map((c) => c.label), ['Kök', 'Taket']);
  assert.equal(spot.crumbs[1].key, 'r:kok/ceiling');
  const z = lineageOf(shapes.find((s) => s.id === 'kok')!, shapes, null, plainT, { zoneId: 'z1' });
  assert.deepEqual(z.crumbs.map((c) => c.label), ['Kök', 'Golvet']);
  const sofa = lineageOf(shapes.find((s) => s.id === 'sofa')!, shapes, null, plainT);
  assert.deepEqual(sofa.crumbs.map((c) => c.label), ['Kök', 'Golvet', 'zon Nytt golv']);
});

test('the flush plate hangs on its WC: under it in the tree, and named in Hör till', () => {
  const shapes = home();
  const tree = homeTree(shapes, null, plainT);
  const wc = tree.rooms.find((r) => r.label === 'WC')!;
  const furnishing = wc.children.find((c) => c.kind === 'furnishing')!;
  assert.equal(furnishing.children.length, 1);
  assert.equal(furnishing.children[0].shapeId, 'wc1');
  assert.deepEqual(furnishing.children[0].children.map((c) => c.shapeId), ['plate']);
  const plate = lineageOf(shapes.find((s) => s.id === 'plate')!, shapes, null, plainT);
  assert.equal(plate.crumbs[0].label, 'WC');
  assert.equal(plate.crumbs[plate.crumbs.length - 1].label, 'Vägghängd WC');
});

test('hiding the floor says the zones go too, and the wall says what goes with it', () => {
  const shapes = home();
  const tree = homeTree(shapes, null, plainT);
  const kok = tree.rooms.find((r) => r.label === 'Kök')!;
  const floor = kok.children.find((c) => c.kind === 'floor')!;
  assert.equal(hideWhat(floor, shapes, plainT), 'golvet och 2 zoner i Kök');
  const w = findNode(tree.rooms, (n) => n.kind === 'wall' && n.shapeId === 'w1')!;
  assert.equal(w.label, 'Vägg mot WC');
  assert.deepEqual(w.children.map((c) => c.label), ['Dörr']);
  // The delete command takes the door and the cabinet hung on the wall: the sentence says so.
  assert.deepEqual(deleteClosure(['w1'], shapes).map((s) => s.id).sort(), ['cab', 'd1', 'w1']);
  assert.equal(deleteWhat(w, shapes, plainT), 'väggen, 1 dörr och 1 sak på den');
});

test('the tree reads hidden from the shapes: a hidden floor makes its zones hidden too', () => {
  const shapes = home().map((s) => (s.id === 'kok' ? { ...s, metadata: { floorHidden: true } } : s.id === 'spot' ? { ...s, hidden: true } : s));
  const tree = homeTree(shapes, null, plainT);
  const kok = tree.rooms.find((r) => r.label === 'Kök')!;
  assert.equal(kok.children.find((c) => c.kind === 'floor')!.hidden, 'all');
  assert.equal(kok.children.find((c) => c.kind === 'electrical')!.hidden, 'all');
  assert.equal(kok.hidden, 'some');
});

test('an outer wall along two rooms is "Yttervägg" from either, never "Vägg mot" its neighbour on the same side', () => {
  const shapes = [...home(), wall('top', 0, -50, 6000, -50)];
  const tree = homeTree(shapes, null, plainT);
  const inKok = findNode(tree.rooms.filter((r) => r.label === 'Kök'), (n) => n.shapeId === 'top')!;
  const inWc = findNode(tree.rooms.filter((r) => r.label === 'WC'), (n) => n.shapeId === 'top')!;
  assert.equal(inKok.label, 'Yttervägg');
  assert.equal(inWc.label, 'Yttervägg');
  const crumbs = lineageOf(shapes.find((s) => s.id === 'top')!, shapes, null, plainT).crumbs;
  assert.deepEqual(crumbs.map((c) => c.label), ['Kök', 'WC']);
  assert.equal(crumbs[1].and, true);
});
