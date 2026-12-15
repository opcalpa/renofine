/**
 * Överskåp on a wardrobe (Carl 15 dec: three identical wardrobes with överskåp to the ceiling): a choice saved on the
 * wardrobe, drawn as a row of small doors over the wardrobe's, the whole height following the ceiling.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import { getShapes, resetHistory, undo } from '@/components/floormap/editor/core/executor';
import { elevationPrims } from '@/components/floormap/objectLibrary/grammar/rules';
import { objectGrammarContext, objectHeightMM, topCabinetMM, worldFromWallRelative } from '@/components/floormap/editor/objects/objectModel';
import { objectSize, objectSizeUpdates } from '@/components/floormap/editor/objects/objectSize';
import { topCabinetOf, topCabinetUpdates, hasTopCabinetChoice } from '@/components/floormap/editor/objects/topCabinet';
import type { FloorMapShape } from '@/components/floormap/types';
import type { Prim } from '@/components/floormap/objectLibrary/grammar/types';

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
const wall = { id: 'w', type: 'wall', planId: 'p', heightMM: 2500, thicknessMM: 100, coordinates: { x1: 0, y1: 0, x2: 4000 * U, y2: 0 } } as unknown as FloorMapShape;

function wardrobe(id: string, from: number, meta: Record<string, unknown> = {}, defId = 'furniture_wardrobe'): FloorMapShape {
  const wallRelative = { wallId: 'w', distanceFromWallStart: from, perpendicularOffset: 50, width: 1000, depth: 600, height: 2100, elevationBottom: 0 };
  const { center, rotation } = worldFromWallRelative(wallRelative, wall)!;
  return {
    id, type: 'freehand', planId: 'p', rotation, wallRelative,
    coordinates: { points: [center, { x: center.x + 1, y: center.y + 1 }] },
    metadata: { isUnifiedObject: true, unifiedObjectId: defId, placementX: center.x, placementY: center.y, elevationHeight: 2100, elevationBottom: 0, ...meta },
  } as unknown as FloorMapShape;
}

function fresh(shapes: FloorMapShape[]) {
  useFloorMapStore.setState({
    scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: U },
    currentPlanId: 'p',
    shapes,
  });
  resetHistory();
}
const byId = (id: string) => getShapes().find((s) => s.id === id)!;
const pick = (id: string, next: 'none' | 'ceiling') => {
  const updates = topCabinetUpdates(byId(id), next, getShapes());
  if (updates) execute('shape.update', { id, updates });
};
const rects = (prims: Prim[]) => prims.filter((p): p is Extract<Prim, { t: 'rect' }> => p.t === 'rect' && p.line === 'outline' && p.fill === 'tone');

test('only a wardrobe is asked about an överskåp', () => {
  assert.equal(hasTopCabinetChoice(wardrobe('a', 0)), true);
  assert.equal(hasTopCabinetChoice(wardrobe('b', 0, {}, 'base_cabinet')), false);
});

test('Upp till taket is saved on the wardrobe: the whole reaches the ceiling, the wardrobe keeps its own height', () => {
  fresh([wall, wardrobe('a', 0)]);
  pick('a', 'ceiling');
  const a = byId('a');
  assert.equal(topCabinetOf(a), 'ceiling');
  assert.equal(a.metadata?.topCabinet, 'ceiling');
  assert.equal(a.metadata?.bodyMM, 2100);
  assert.equal(objectHeightMM(a), 2500, 'the whole is as high as the wall');
  assert.equal(topCabinetMM(a), 400);
  // Collisions and the measures read the whole.
  assert.equal(objectSize(a)?.height, 2500);
  assert.equal(objectGrammarContext(a).topCabinetMM, 400);
  undo();
  assert.equal(topCabinetOf(byId('a')), 'none');
  assert.equal(objectHeightMM(byId('a')), 2100);
});

test('the överskåp follows the ceiling: a higher or lower wall takes the top along', () => {
  fresh([wall, wardrobe('a', 0)]);
  pick('a', 'ceiling');
  execute('wall.setHeight', { ids: ['w'], heightMM: 2700 });
  assert.equal(objectHeightMM(byId('a')), 2700);
  assert.equal(topCabinetMM(byId('a')), 600);
  execute('wall.setHeight', { ids: ['w'], heightMM: 2400 });
  assert.equal(objectHeightMM(byId('a')), 2400);
  assert.equal(byId('a').metadata?.bodyMM, 2100, 'the wardrobe itself never moves');
});

test('Inget takes the överskåp away: back to the wardrobe’s own height', () => {
  fresh([wall, wardrobe('a', 0)]);
  pick('a', 'ceiling');
  pick('a', 'none');
  const a = byId('a');
  assert.equal(topCabinetOf(a), 'none');
  assert.equal(a.metadata?.bodyMM, undefined);
  assert.equal(objectHeightMM(a), 2100);
});

test('a height written or dragged is the wardrobe’s own: the överskåp stays and fills up to the ceiling', () => {
  fresh([wall, wardrobe('a', 0)]);
  pick('a', 'ceiling');
  execute('shape.update', { id: 'a', updates: objectSizeUpdates(byId('a'), { height: 2010 }, getShapes())! });
  const a = byId('a');
  assert.equal(topCabinetOf(a), 'ceiling');
  assert.equal(a.metadata?.bodyMM, 2010);
  assert.equal(objectHeightMM(a), 2500, 'the whole still reaches the ceiling');
  assert.equal(topCabinetMM(a), 490);
  // The ceiling moves only the top of the överskåp.
  execute('wall.setHeight', { ids: ['w'], heightMM: 2700 });
  assert.equal(byId('a').metadata?.bodyMM, 2010);
  assert.equal(topCabinetMM(byId('a')), 690);
  // A wardrobe taller than the room leaves no överskåp, and keeps the relation for a higher ceiling.
  execute('shape.update', { id: 'a', updates: objectSizeUpdates(byId('a'), { height: 2800 }, getShapes())! });
  assert.equal(topCabinetOf(byId('a')), 'ceiling');
  assert.equal(objectHeightMM(byId('a')), 2800);
  assert.equal(topCabinetMM(byId('a')), 0);
  // A width change keeps the relation and the wardrobe's height.
  execute('shape.update', { id: 'a', updates: objectSizeUpdates(byId('a'), { width: 800, height: 2100 }, getShapes())! });
  assert.equal(topCabinetOf(byId('a')), 'ceiling');
  assert.equal(objectHeightMM(byId('a')), 2700);
  assert.equal(topCabinetMM(byId('a')), 600);
});

test('the wall view draws as many överskåp doors as wardrobe doors, a thin line between, handles at their bottom', () => {
  const plain = elevationPrims({ kind: 'wardrobe' }, { w: 1000, d: 2100 }, { bottomMM: 0 });
  const top = elevationPrims({ kind: 'wardrobe' }, { w: 1000, d: 2500 }, { bottomMM: 0, topCabinetMM: 400 });
  const doorsPlain = rects(plain);
  const doors = rects(top);
  assert.equal(doorsPlain.length, 2);
  assert.equal(doors.length, 4, 'two upper doors over two lower');
  const upper = doors.filter((d) => d.y < 400);
  const lower = doors.filter((d) => d.y >= 400);
  assert.equal(upper.length, 2);
  assert.equal(lower.length, 2);
  for (const d of upper) assert.ok(d.y + d.h <= 400, 'the upper doors end at the split');
  // The split: one hairline across the whole width.
  const split = top.filter((p) => p.t === 'poly' && p.pts.length === 4 && p.pts[1] === p.pts[3] && p.pts[1] < 400 && p.pts[2] - p.pts[0] === 1000);
  assert.equal(split.length, 1);
  assert.equal(split[0].line, 'hair');
  // Lower doors are the wardrobe as before: same height as without the överskåp.
  assert.equal(Math.round(lower[0].h), Math.round(doorsPlain[0].h));
  // Bar handles on the upper doors sit in their lower half.
  const bars = top.filter((p): p is Extract<Prim, { t: 'rect' }> => p.t === 'rect' && p.fill === 'paper' && p.y + p.h < 400);
  assert.equal(bars.length, 2);
  for (const b of bars) assert.ok(b.y > 200, 'a cupboard reached from below is opened at its bottom edge');
});

test('a ceiling too low for a cupboard draws the wardrobe alone', () => {
  const low = elevationPrims({ kind: 'wardrobe' }, { w: 1000, d: 2200 }, { bottomMM: 0, topCabinetMM: 100 });
  assert.equal(rects(low).length, 2);
});
