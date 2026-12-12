/**
 * A thing seen through a door belongs to the room it stands in, not to the room the photo is taken in (beslut 12 dec
 * importens steg (B): Gotlandsgatan's hall got the bedroom's bed, an armchair and the living room's sofa).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { itemsSeenIn, proposeRoom, standsHere } from '../../src/components/floormap/photos/photoProposal';
import type { RoomPhotoAnswer } from '../../supabase/functions/_shared/roomPhotos';

const item = (libraryId: string, standsIn?: string) => ({ label: libraryId, libraryId, count: 1, keep: 'twin', ...(standsIn ? { standsIn } : {}) }) as RoomPhotoAnswer['items'][number];
const photo = (planRoom: string, items: RoomPhotoAnswer['items']) => ({ room: { planRoom, alternatives: [], use: '', why: '' }, items }) as unknown as RoomPhotoAnswer;
const ROOMS = ['Hall', 'Sovrum', 'Vardagsrum'];
const things = (answers: RoomPhotoAnswer[], seen: RoomPhotoAnswer['items'] = []) =>
  proposeRoom(answers, {}, ROOMS, seen).rows.filter((r) => r.kind === 'item').map((r) => r.libraryId);

test('here, här, the photo\'s own room and an answer without the field all stand here', () => {
  assert.equal(standsHere(item('furniture_desk', 'here'), 'Hall'), true);
  assert.equal(standsHere(item('furniture_desk', 'här'), 'Hall'), true);
  assert.equal(standsHere(item('furniture_desk', 'Hall'), 'Hall'), true);
  assert.equal(standsHere(item('furniture_desk'), 'Hall'), true);
  assert.equal(standsHere(item('furniture_bed_double', 'Sovrum'), 'Hall'), false);
  assert.equal(standsHere(item('furniture_bed_double', 'okänt'), 'Hall'), false);
});

test('the hall keeps its own desk, not the bed seen through the bedroom door', () => {
  const hall = photo('Hall', [item('furniture_desk', 'here'), item('furniture_bed_double', 'Sovrum'), item('furniture_sofa_3', 'Vardagsrum')]);
  assert.deepEqual(things([hall]), ['furniture_desk']);
});

test('the bedroom gets the bed the hall photo sees, counted once with its own photos', () => {
  const hall = photo('Hall', [item('furniture_bed_double', 'Sovrum'), item('furniture_armchair', 'Sovrum')]);
  const bed = photo('Sovrum', [item('furniture_bed_double', 'here')]);
  const seen = itemsSeenIn([hall, bed], 'Sovrum');
  assert.deepEqual(seen.map((i) => i.libraryId), ['furniture_bed_double', 'furniture_armchair']);
  const p = proposeRoom([bed], {}, ROOMS, seen).rows.filter((r) => r.kind === 'item');
  assert.deepEqual(p.map((r) => `${r.libraryId}×${r.count}`), ['furniture_bed_double×1', 'furniture_armchair×1']);
});

test('answers read before the field change nothing', () => {
  const hall = photo('Hall', [item('furniture_desk'), item('furniture_bed_double')]);
  assert.deepEqual(things([hall]), ['furniture_desk', 'furniture_bed_double']);
  assert.deepEqual(itemsSeenIn([hall], 'Sovrum'), []);
});
