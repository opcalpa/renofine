/**
 * En sanning per sak, steg 2: one rule for which Detaljer a thing opens, whatever way in (row, menu, double-click in
 * any view, Sök). The cases that disagreed before: several walls (the menu opened nothing), a wall's face and room.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { useEditorUiStore } from '@/components/floormap/editor/state/uiStore';
import { openDetailsFor } from '@/components/floormap/details/openDetails';
import type { FloorMapShape } from '@/components/floormap/types';

const wall = (id: string) => ({ id, type: 'wall', planId: 'p', coordinates: { x1: 0, y1: 0, x2: 100, y2: 0 } }) as unknown as FloorMapShape;
const room = (id: string) => ({ id, type: 'room', planId: 'p', coordinates: { points: [] } }) as unknown as FloorMapShape;
const text = (id: string) => ({ id, type: 'text', planId: 'p', coordinates: { x: 0, y: 0 } }) as unknown as FloorMapShape;

function with_(shapes: FloorMapShape[], selected: string[]) {
  useFloorMapStore.setState({ shapes, selectedShapeIds: selected, currentPlanId: 'p' });
  useEditorUiStore.setState({ wallDetailsId: null, wallDetailsSide: null, wallDetailsRoomId: null, multiDetailsOpen: false, roomPanelId: null, objectDetailsId: null, openingDetailsId: null });
}

test('one of several walls selected: the panel for all of them, from every way in', () => {
  with_([wall('a'), wall('b')], ['a', 'b']);
  assert.equal(openDetailsFor('a'), 'multi');
  assert.equal(useEditorUiStore.getState().multiDetailsOpen, true);
});

test('a wall opens Väggdetaljer on the face and room it was opened from', () => {
  with_([wall('a'), room('r')], ['a']);
  assert.equal(openDetailsFor('a', { side: 'back', roomId: 'r' }), 'wall');
  const ui = useEditorUiStore.getState();
  assert.deepEqual([ui.wallDetailsId, ui.wallDetailsSide, ui.wallDetailsRoomId], ['a', 'back', 'r']);
});

test('a room opens Golvdetaljer on its zone; a text has no panel', () => {
  with_([room('r'), text('t')], ['r']);
  assert.equal(openDetailsFor('r', { zoneId: 'z' }), 'room');
  assert.equal(useEditorUiStore.getState().roomPanelId, 'r');
  assert.equal(openDetailsFor('t'), null);
});

test('a wall and a text selected together cannot be edited together: the clicked one opens alone', () => {
  with_([wall('a'), text('t')], ['a', 't']);
  assert.equal(openDetailsFor('a'), 'wall');
});
