/**
 * Artiklar (takeoff-from-the-drawing steg 3): the lines a room's drawing asks a firm to price, and
 * what they cost at the firm's prices. Quantity × price in whole kronor, an empty price is "saknar
 * pris" (never 0 kr), tiles up to the band and paint above it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pointWork, roomArticleWants } from '@/components/floormap/editor/takeoff/roomArticles';
import type { FaceTakeoff, RoomTakeoff } from '@/components/floormap/editor/takeoff/roomTakeoff';
import type { WorktopTakeoff } from '@/components/floormap/editor/takeoff/worktopTakeoff';
import type { FloorMapShape } from '@/components/floormap/types';
import { articleLine, articleSum, indexPrices } from '@/lib/priceListCore';

const face = (wallId: string, netSqm: number, side: FaceTakeoff['side'] = 'front'): FaceTakeoff => ({
  wallId,
  lengthMm: 1000,
  heightMm: 2500,
  grossSqm: netSqm,
  openingsSqm: 0,
  behindObjectsSqm: 0,
  netSqm,
  side,
  skirtingRuns: [],
});

const takeoff = (faces: FaceTakeoff[], extra: Partial<RoomTakeoff> = {}): RoomTakeoff => ({
  floorSqm: 4.32,
  zones: [],
  floorOwnSqm: 4.32,
  faces,
  wallGrossSqm: 0,
  wallOpeningsSqm: 0,
  wallBehindObjectsSqm: 0,
  wallNetSqm: faces.reduce((s, f) => s + f.netSqm, 0),
  skirtingMm: 7800,
  skirtingBehindObjectsMm: 0,
  skirtingExceptMm: 0,
  skirtingOff: false,
  corniceMm: 8400,
  railingMm: 0,
  openings: {},
  openingIds: [],
  demolishedOpeningIds: [],
  objects: [{ defId: 'electrical_outlet_double', nameKey: 'objects.outletDouble', name: 'Dubbeluttag', category: 'electrical', count: 3 }],
  drawers: 0,
  spots: 0,
  hearthSqm: 0,
  demolition: { wallSqm: 0, openings: 0, objects: 0 },
  ...extra,
});

const wall = (id: string, sides?: FloorMapShape['sides']): FloorMapShape => ({ id, type: 'wall', coordinates: { x1: 0, y1: 0, x2: 100, y2: 0 }, sides });

test('a tiled band to 2 050 of a 2 500 wall: 82 % tiles, the rest paint', () => {
  const shapes = [wall('w1', { front: { lower: { material: 'tile', heightMM: 2050 } } }), wall('w2')];
  const lines = roomArticleWants(takeoff([face('w1', 10), face('w2', 5)]), shapes, null);
  const by = Object.fromEntries(lines.map((l) => [l.key, l]));
  assert.equal(by.tile_sqm.quantity, 8.2);
  assert.equal(by.paint_sqm.quantity, 6.8);
  assert.equal(by.floor_sqm.quantity, 4.32);
  assert.equal(by.skirting_m.quantity, 7.8);
  assert.equal(by.electrical_outlet_double.quantity, 3);
  assert.equal(by.electrical_outlet_double.unit, 'st');
  // A band on the other face of the wall is the next room's.
  const other = roomArticleWants(takeoff([face('w1', 10, 'back')]), shapes, null);
  assert.equal(other.find((l) => l.key === 'tile_sqm'), undefined);
});

test('a kitchen adds worktop and plinth in metres; nothing drawn gives no line', () => {
  const kitchen: WorktopTakeoff = { worktopMm: 2400, pieces: 3, splashbackMm: 0, splashbackHeightMm: 0, plinthMm: 2350 } as WorktopTakeoff;
  const lines = roomArticleWants(takeoff([], { objects: [], skirtingOff: true }), [], kitchen);
  assert.deepEqual(lines.map((l) => [l.key, l.quantity, l.unit]), [
    ['floor_sqm', 4.32, 'm2'],
    ['cornice_m', 8.4, 'm'],
    ['plinth_m', 2.35, 'm'],
    ['worktop_m', 2.4, 'm'],
  ]);
});

test('quantity × the firm\'s price; an empty price is a row without price, not 0 kr', () => {
  const index = indexPrices([{ id: 'p', kind: 'work', key: 'tile_sqm', title: 'Kakel', unit: 'm2', unitPriceExVat: 450, hoursPerUnit: null }]);
  const tile = articleLine(index, 'work', 'tile_sqm', 8.2, 'm2');
  const paint = articleLine(index, 'work', 'paint_sqm', 6.8, 'm2');
  assert.equal(tile.totalExVat, 3690);
  assert.equal(paint.unitPriceExVat, null);
  assert.equal(paint.totalExVat, null);
  assert.deepEqual(articleSum([tile, paint]), { totalExVat: 3690, unpriced: 1 });
});

test('el and VVS per point need an hourly rate; then points × hours × rate', () => {
  assert.equal(pointWork('electrical', 12, 1, null), null);
  assert.equal(pointWork('electrical', 0, 1, 650), null);
  assert.deepEqual(pointWork('electrical', 12, 1, 650), { trade: 'electrical', points: 12, hoursPerPoint: 1, hours: 12, hourlyRate: 650, totalExVat: 7800 });
  assert.equal(pointWork('plumbing', 3, 3, 700)?.totalExVat, 6300);
});

test('F804: the tile line says how high it goes, and paint says it is the wall above, never the ceiling', () => {
  const shapes = [wall('w1', { front: { lower: { material: 'tile', heightMM: 2050 } } }), wall('w2', { front: { lower: { material: 'tile', heightMM: 1200 } } })];
  const by = Object.fromEntries(roomArticleWants(takeoff([face('w1', 10), face('w2', 5)]), shapes, null).map((l) => [l.key, l]));
  assert.equal(by.tile_sqm.detail?.key, 'articles.bandToRange');
  // Grouped the Swedish way, with a no-break space.
  assert.deepEqual(by.tile_sqm.detail?.vars, { low: '1\u00a0200', high: '2\u00a0050' });
  assert.equal(by.paint_sqm.detail?.key, 'articles.paintAboveBand');
  assert.equal(by.paint_sqm.detail?.band?.key, 'articles.tile');
  const plain = Object.fromEntries(roomArticleWants(takeoff([face('w2', 5)]), [wall('w2')], null).map((l) => [l.key, l]));
  assert.equal(plain.paint_sqm.detail?.key, 'articles.paintWalls');
});
