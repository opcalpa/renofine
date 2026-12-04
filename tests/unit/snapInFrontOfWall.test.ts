/**
 * A placed object snaps to a wall it stands in front of, never to one whose end it is only near.
 * UX-rond 2026-12-04: the sofa's preview stood in the living room, and the click put it on its end
 * against the kitchen's short wall below, outside the room. The pointer was 650 mm past that wall's
 * end, inside the half sofa width (1 050 mm) the snap allowed. Millimetres.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { trySnapObjectToWall } from '@/components/floormap/editor/objects/objectModel';
import { getUnifiedObjectById } from '@/components/floormap/objectLibrary';
import type { FloorMapShape } from '@/components/floormap/types';

const PX_PER_MM = 0.1;
const st = useFloorMapStore.getState();
useFloorMapStore.setState({ scaleSettings: { ...st.scaleSettings, pixelsPerMm: PX_PER_MM }, viewState: { ...st.viewState, zoom: 1 } });
const w = (mm: number) => mm * PX_PER_MM;
const wall = (id: string, x1: number, y1: number, x2: number, y2: number) =>
  ({ id, type: 'wall', planId: 'p', thicknessMM: 200, coordinates: { x1: w(x1), y1: w(y1), x2: w(x2), y2: w(y2) } }) as unknown as FloorMapShape;

const livingBottom = wall('living', 0, 2300, 2900, 2300);
const kitchenRight = wall('kitchen', 2100, 2300, 2100, 3600);
const sofa = getUnifiedObjectById('furniture_sofa_3')!;

test('a sofa let go in the living room does not stand on end against the kitchen wall below', () => {
  const hit = trySnapObjectToWall(sofa, { x: w(1580), y: w(1650) }, [livingBottom, kitchenRight], 'p', w(200));
  assert.notEqual(hit?.wallRelative.wallId, 'kitchen');
});

test('in front of the kitchen wall it still snaps there', () => {
  const hit = trySnapObjectToWall(sofa, { x: w(1580), y: w(3000) }, [livingBottom, kitchenRight], 'p', w(200));
  assert.equal(hit?.wallRelative.wallId, 'kitchen');
});
