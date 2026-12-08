/**
 * Removing a wall takes what is in it (a door, an opening) but not what stands against it: the
 * cabinets keep their place on the floor and let go of the wall. UX-rond 2026-12-04: removing the
 * kitchen wall took the whole kitchen row. One Ångra brings the wall back with its links.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import { getShapes, resetHistory, undo } from '@/components/floormap/editor/core/executor';
import type { FloorMapShape } from '@/components/floormap/types';

const wall = { id: 'w', type: 'wall', planId: 'p', coordinates: { x1: 0, y1: 0, x2: 4000, y2: 0 }, thicknessMM: 120 } as unknown as FloorMapShape;
const door = { id: 'd', type: 'opening', planId: 'p', parentWallId: 'w', coordinates: { x1: 500, y1: 0, x2: 1400, y2: 0 } } as unknown as FloorMapShape;
const at = { wallId: 'w', distanceFromWallStart: 2000, perpendicularOffset: 300, elevationBottom: 0, width: 600, height: 850, depth: 600 };
const cabinet = { id: 'c', type: 'object', planId: 'p', wallRelative: at, coordinates: { left: 1700, top: 60, width: 600, height: 600 } } as unknown as FloorMapShape;

test('removing a wall takes its door, the cabinet against it stays where it stands', () => {
  useFloorMapStore.setState({ shapes: [wall, door, cabinet], selectedShapeIds: [] });
  resetHistory();
  execute('shape.delete', { ids: ['w'], confirmed: true });
  const after = getShapes();
  assert.deepEqual(after.map((s) => s.id).sort(), ['c']);
  const kept = after[0];
  assert.equal(kept.wallRelative, undefined);
  assert.deepEqual(kept.coordinates, cabinet.coordinates);
  undo();
  assert.deepEqual(getShapes().map((s) => s.id).sort(), ['c', 'd', 'w']);
  assert.equal(getShapes().find((s) => s.id === 'c')!.wallRelative?.wallId, 'w');
});

test('what is mounted up on the wall goes with it, and what stays keeps its own height (code review 6 Dec)', () => {
  const upper = { id: 'u', type: 'object', planId: 'p', wallRelative: { ...at, elevationBottom: 1400, height: 700 }, coordinates: { left: 1700, top: 60, width: 600, height: 350 } } as unknown as FloorMapShape;
  const tall = { ...cabinet, id: 't', wallRelative: { ...at, height: 920 } } as unknown as FloorMapShape;
  useFloorMapStore.setState({ shapes: [wall, upper, tall], selectedShapeIds: [] });
  resetHistory();
  execute('shape.delete', { ids: ['w'], confirmed: true });
  const after = getShapes();
  assert.deepEqual(after.map((s) => s.id), ['t']);
  assert.equal(after[0].metadata?.elevationHeight, 920);
  assert.equal(after[0].metadata?.elevationBottom, 0);
});

test('a sink and a hob on the cabinets stay with them; an outlet above the counter goes (provlistan 8 dec)', () => {
  const sink = { id: 's', type: 'object', planId: 'p', wallRelative: { ...at, elevationBottom: 880, height: 200, depth: 500 }, coordinates: { left: 1700, top: 60, width: 600, height: 500 } } as unknown as FloorMapShape;
  const hob = { id: 'h', type: 'object', planId: 'p', wallRelative: { ...at, distanceFromWallStart: 3000, elevationBottom: 2000, height: 50 }, metadata: { host: { id: 'c', kind: 'object' } }, coordinates: { left: 2700, top: 60, width: 600, height: 520 } } as unknown as FloorMapShape;
  const outlet = { id: 'o', type: 'object', planId: 'p', wallRelative: { ...at, elevationBottom: 1100, height: 80, depth: 40, perpendicularOffset: 60 }, coordinates: { left: 1900, top: 60, width: 80, height: 40 } } as unknown as FloorMapShape;
  useFloorMapStore.setState({ shapes: [wall, cabinet, sink, hob, outlet], selectedShapeIds: [] });
  resetHistory();
  execute('shape.delete', { ids: ['w'], confirmed: true });
  assert.deepEqual(getShapes().map((s) => s.id).sort(), ['c', 'h', 's']);
  assert.equal(getShapes().find((s) => s.id === 's')!.metadata?.elevationBottom, 880);
  undo();
  assert.deepEqual(getShapes().map((s) => s.id).sort(), ['c', 'h', 'o', 's', 'w']);
});
