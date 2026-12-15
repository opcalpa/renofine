/**
 * Överljus over a door (Carl 15 dec: "en ovanpåliggande mindre glasfönsterruta i stället för vägg ovanför
 * dörrkarmen"): a choice saved on the opening; the glass reaches the wall's top as a relation, the door keeps its size.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import { getShapes, resetHistory } from '@/components/floormap/editor/core/executor';
import { aboveDoorOf, hasAboveDoorChoice, openingCeilingMM, openingHeights, transomOf } from '@/components/floormap/editor/geometry/openingGeometry';
import { buildWallRenderData, resolveOpenings } from '@/components/floormap/3d/utils/sceneModel';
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
const wall = (heightMM = 2600): FloorMapShape =>
  ({ id: 'w', type: 'wall', planId: 'plan', thicknessMM: 100, heightMM, coordinates: { x1: 0, y1: 0, x2: 4000 * K, y2: 0 } }) as unknown as FloorMapShape;

function fresh(shapes: FloorMapShape[]) {
  useFloorMapStore.setState({
    scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K },
    currentPlanId: 'plan',
    shapes,
  });
  resetHistory();
}
const door = () => getShapes().find((s) => s.type === 'opening')!;
const theWall = () => getShapes().find((s) => s.type === 'wall')!;
const glass = () => execute('shape.update', { id: door().id, updates: { metadata: { ...door().metadata, aboveDoor: 'glass' } } });

/** The same wall and door in 3D's millimetres. */
const inMm = (s: FloorMapShape): FloorMapShape => {
  const c = s.coordinates as { x1: number; y1: number; x2: number; y2: number } | undefined;
  return c && typeof c.x1 === 'number' ? ({ ...s, coordinates: { x1: c.x1 / K, y1: c.y1 / K, x2: c.x2 / K, y2: c.y2 / K } } as FloorMapShape) : s;
};

test('a door and a sliding door are asked what is over them; a window, a passage and a door to the ceiling are not', () => {
  assert.equal(hasAboveDoorChoice({ openingKind: 'door', metadata: {} }), true);
  assert.equal(hasAboveDoorChoice({ openingKind: 'sliding', metadata: {} }), true);
  assert.equal(hasAboveDoorChoice({ openingKind: 'window', metadata: {} }), false);
  assert.equal(hasAboveDoorChoice({ openingKind: 'passage', metadata: {} }), false);
  assert.equal(hasAboveDoorChoice({ openingKind: 'door', metadata: { toCeiling: true } }), false);
});

test('Glas is saved on the door; the glass runs from the door’s top to the wall’s top, the door keeps its size', () => {
  fresh([wall()]);
  execute('opening.add', { wallId: 'w', t: 0.5, kind: 'door' });
  const before = openingHeights(door());
  assert.equal(aboveDoorOf(door()), 'wall');
  assert.equal(transomOf(door(), openingCeilingMM(door(), theWall())), null);
  glass();
  assert.equal(door().metadata?.aboveDoor, 'glass');
  assert.equal(aboveDoorOf(door()), 'glass');
  assert.deepEqual(openingHeights(door()), before, 'the door itself is untouched');
  assert.deepEqual(transomOf(door(), openingCeilingMM(door(), theWall())), { bottom: before.heightMM, top: 2600 });
});

test('the glass follows the ceiling: it is a relation, no number is stored', () => {
  fresh([wall()]);
  execute('opening.add', { wallId: 'w', t: 0.5, kind: 'door' });
  glass();
  execute('wall.setHeight', { ids: ['w'], heightMM: 2900 });
  const t = transomOf(door(), openingCeilingMM(door(), theWall()))!;
  assert.equal(t.top, 2900);
  assert.equal(Object.keys(door().metadata ?? {}).some((k) => /transom/i.test(k)), false);
});

test('in 3D the wall over the door is cut up to the ceiling, and the door keeps its own top', () => {
  fresh([wall()]);
  execute('opening.add', { wallId: 'w', t: 0.5, kind: 'door' });
  const { heightMM } = openingHeights(door());
  const walls = [inMm(theWall())];
  const plainWallPieces = buildWallRenderData(walls, [], resolveOpenings([inMm(door())], walls)).get('w')!.pieces;
  assert.ok(plainWallPieces.some((p) => p.bottom === heightMM && p.top === 2600), 'a lintel over a plain door');
  glass();
  const [o] = resolveOpenings([inMm(door())], walls);
  assert.equal(o.top, heightMM);
  assert.deepEqual(o.transom, { top: 2600 });
  const pieces = buildWallRenderData(walls, [], [o]).get('w')!.pieces;
  assert.equal(pieces.some((p) => p.bottom === heightMM), false, 'no wall over the door: the glass reaches the ceiling');
});

test('a ceiling right over the door leaves no room for glass', () => {
  fresh([wall(2150)]);
  execute('opening.add', { wallId: 'w', t: 0.5, kind: 'door' });
  glass();
  assert.equal(transomOf(door(), openingCeilingMM(door(), theWall())), null);
});
