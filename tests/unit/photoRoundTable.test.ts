/**
 * Fotona rättar det planen inte kan säga (photos-correct-the-plan, steg 1): the plan draws Gotlandsgatan's dining table
 * square, the photos say "runt matbord". The photos never change the drawing by themselves (Läst en gång, måtten får
 * ändras): they ask, "Göra matbordet runt?", and a yes sets Form Rund on the drawn table.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { proposeRoom } from '../../src/components/floormap/photos/photoProposal';
import type { RoomPhotoAnswer } from '../../supabase/functions/_shared/roomPhotos';

function answer(items: RoomPhotoAnswer['items']): RoomPhotoAnswer {
  return {
    room: { planRoom: 'Vardagsrum', alternatives: [], use: 'vardagsrum', why: '' },
    floor: null,
    walls: null,
    ceiling: null,
    worktop: null,
    cabinetFronts: null,
    items,
    connections: [],
    questions: [],
  } as unknown as RoomPhotoAnswer;
}
const table = (label: string, libraryId = 'furniture_dining_table') => ({ label, libraryId, count: 1, keep: 'twin' }) as RoomPhotoAnswer['items'][number];

test('a table the photos call round is seen round, in the photo it shows in', () => {
  const p = proposeRoom([answer([]), answer([table('runt matbord i trä')])], { furniture_dining_table: 1 }, ['Vardagsrum']);
  assert.deepEqual(p.roundSeen, [{ libraryId: 'furniture_dining_table', photo: 1 }]);
  assert.deepEqual(proposeRoom([answer([table('Ovalt matbord')])], {}, ['Vardagsrum']).roundSeen.map((r) => r.libraryId), ['furniture_dining_table']);
  assert.deepEqual(proposeRoom([answer([table('matbord', 'table_round')])], {}, ['Vardagsrum']).roundSeen.map((r) => r.libraryId), ['furniture_dining_table']);
});

test('a square table, a round mirror and a "rundad" sofa are not round tables', () => {
  assert.deepEqual(proposeRoom([answer([table('matbord i ek')])], {}, ['Vardagsrum']).roundSeen, []);
  assert.deepEqual(proposeRoom([answer([table('rund spegel', 'plumbing_mirror')])], {}, ['Vardagsrum']).roundSeen, []);
  assert.deepEqual(proposeRoom([answer([table('soffa med rundade armstöd', 'furniture_sofa_3')])], {}, ['Vardagsrum']).roundSeen, []);
});
