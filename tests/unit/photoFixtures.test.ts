/**
 * Fotonas fasta saker till datorn (kort photos-fixtures-to-desktop-2026-12-14): what the phone said is drawn on the
 * desktop is kept on the room and offered until the room has it, counted by family (the plan's toilet is the photo's wc).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { applyPhotoRows, fixturesToDraw, photoFixtures, strikePhotoFixture } from '@/components/floormap/photos/applyPhotoProposal';
import type { FloorMapShape } from '@/components/floormap/types';

const room = { id: 'r', type: 'room', planId: 'p', name: 'Badrum', coordinates: { points: [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 200 }, { x: 0, y: 200 }] }, metadata: {} } as unknown as FloorMapShape;
const toilet = { id: 't', type: 'rectangle', planId: 'p', coordinates: {}, metadata: { unifiedObjectId: 'plumbing_toilet', placementX: 50, placementY: 50 } } as unknown as FloorMapShape;

const fresh = () => useFloorMapStore.getState().shapes.find((s) => s.id === 'r')!;

test('the fixtures a room\'s photos saw are kept on it; the one the plan has under a near name is not offered', () => {
  useFloorMapStore.setState({ currentPlanId: 'p', shapes: [room, toilet] });
  applyPhotoRows(room, [], [], { fixtures: [{ libraryId: 'plumbing_toilet_wall_hung', count: 1 }, { libraryId: 'plumbing_rain_shower', count: 1 }] });
  assert.deepEqual(photoFixtures(fresh()).map((t) => t.libraryId), ['plumbing_toilet_wall_hung', 'plumbing_rain_shower']);
  assert.deepEqual(fixturesToDraw(fresh()), [{ libraryId: 'plumbing_rain_shower', count: 1 }]);
  strikePhotoFixture(fresh(), 'plumbing_rain_shower');
  assert.deepEqual(fixturesToDraw(fresh()), []);
});

test('a preview keeps nothing on the room', () => {
  useFloorMapStore.setState({ currentPlanId: 'p', shapes: [room] });
  applyPhotoRows(room, [], [], { preview: true, fixtures: [{ libraryId: 'hvac_radiator', count: 1 }] });
  assert.deepEqual(photoFixtures(fresh()), []);
});
