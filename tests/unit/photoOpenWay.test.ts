/**
 * Fotots kopplingar frågar om dörrens sort (dom 14 dec § 10.3 C): a door the photos show as an open way is asked
 * about, never changed by itself. The texts are the photo reading's own words from Gotlandsgatan (14 dec), where
 * the kind field said "door" five times of eleven beside a text that said there was no door leaf.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { useFloorMapStore } from '@/components/floormap/store';
import { inPlanNames, proposeRoom, wayIsOpen } from '@/components/floormap/photos/photoProposal';
import { doorsSeenOpen } from '@/components/floormap/photos/applyPhotoProposal';
import type { RoomPhotoAnswer } from '../../supabase/functions/_shared/roomPhotos';

test('the text decides when it is clear, the kind field when it is not', () => {
  assert.equal(wayIsOpen({ kind: 'door', where: 'Dörröppning med träkarm i mitten av bilden, utan dörrblad. Bakom den syns hallen' }), true);
  // A door standing wide open looks the same: "öppen dörröppning" and "ingen dörrblad syns" are not said to be open
  // (Gotlandsgatan 12, 18 and 26: the bedroom's door, which is a door).
  assert.equal(wayIsOpen({ kind: 'door', where: 'Öppen dörröppning med överljus mitt i bild, i kortväggen rakt fram' }), null);
  assert.equal(wayIsOpen({ kind: 'door', where: 'Öppen dörröppning rakt fram, med dörrfoder och tröskel, ingen dörrblad syns' }), null);
  assert.equal(wayIsOpen({ kind: 'door', where: 'öppning utan dörr med träkarm i mitten av bilden' }), true);
  assert.equal(wayIsOpen({ kind: 'door', where: 'Vit panelad dörr på högra väggen, bakom soffan' }), false);
  assert.equal(wayIsOpen({ kind: 'door', where: 'Vänster, dörröppning med träkarm och vit fyllningsdörr' }), false);
  assert.equal(wayIsOpen({ kind: 'door', where: 'Dörröppning med träkarm till höger' }), null);
  assert.equal(wayIsOpen({ kind: 'passage', where: 'Rakt fram' }), true);
  assert.equal(wayIsOpen({ kind: 'glass_partition', where: 'utan dörr' }), null);
});

function answer(connections: RoomPhotoAnswer['connections']): RoomPhotoAnswer {
  return { room: { planRoom: 'Vardagsrum', alternatives: [], use: '', why: '' }, floor: null, walls: null, ceiling: null, worktop: null, cabinetFronts: null, items: [], connections, questions: [] } as unknown as RoomPhotoAnswer;
}
const ROOMS = ['Vardagsrum', 'Hall', 'Kök'];

test('asked when at least as many photos show the way open as with a door leaf, from the first open one', () => {
  const open = { toRoom: 'Hall', kind: 'door' as const, where: 'dörröppning utan dörrblad' };
  const leaf = { toRoom: 'Hall', kind: 'door' as const, where: 'vit panelad dörr' };
  assert.deepEqual(proposeRoom([answer([leaf]), answer([open]), answer([open])], {}, ROOMS).openSeen, [{ toRoom: 'Hall', where: 'dörröppning utan dörrblad', photo: 1 }]);
  // A tie asks: a photo's door is as often one into a third room (Gotlandsgatan 09, the closet door behind the sofa).
  assert.deepEqual(proposeRoom([answer([open]), answer([leaf])], {}, ROOMS).openSeen.map((o) => o.toRoom), ['Hall']);
  assert.deepEqual(proposeRoom([answer([open]), answer([leaf]), answer([leaf])], {}, ROOMS).openSeen, []);
  assert.deepEqual(proposeRoom([answer([{ ...open, toRoom: 'okänt' }])], {}, ROOMS).openSeen, []);
});

const U = 0.1;
const wall = (id: string, x1: number, y1: number, x2: number, y2: number) => ({ id, type: 'wall', coordinates: { x1: x1 * U, y1: y1 * U, x2: x2 * U, y2: y2 * U }, thicknessMM: 100 }) as unknown as FloorMapShape;
const room = (id: string, name: string, x1: number, x2: number) => ({ id, type: 'room', name, coordinates: { points: [{ x: x1 * U, y: 0 }, { x: x2 * U, y: 0 }, { x: x2 * U, y: 3000 * U }, { x: x1 * U, y: 3000 * U }] } }) as unknown as FloorMapShape;
const opening = (id: string, wallId: string, openingKind: string, t = 0.5) => ({ id, type: 'opening', parentWallId: wallId, openingKind, positionOnWall: t, metadata: { widthMM: 900 } }) as unknown as FloorMapShape;
const walls = [wall('l-n', 0, 0, 4000, 0), wall('l-w', 0, 0, 0, 3000), wall('l-s', 0, 3000, 4000, 3000), wall('shared', 4000, 0, 4000, 3000), wall('h-n', 4000, 0, 7000, 0), wall('h-e', 7000, 0, 7000, 3000), wall('h-s', 4000, 3000, 7000, 3000)];
const living = room('living', 'Vardagsrum', 0, 4000);
const hall = room('hall', 'Hall', 4000, 7000);
const seen = [{ toRoom: 'Hall', where: 'utan dörrblad', photo: 0 }];

test('the one door between the two rooms is asked about; a passage, two doors or a window are not', () => {
  useFloorMapStore.setState({ shapes: [...walls, living, hall, opening('d', 'shared', 'door')] });
  assert.deepEqual(doorsSeenOpen(living, seen).map((q) => [q.shape.id, q.toRoom]), [['d', 'Hall']]);
  useFloorMapStore.setState({ shapes: [...walls, living, hall, opening('p', 'shared', 'passage')] });
  assert.deepEqual(doorsSeenOpen(living, seen), []);
  useFloorMapStore.setState({ shapes: [...walls, living, hall, opening('d1', 'shared', 'door', 0.3), opening('d2', 'shared', 'door', 0.7)] });
  assert.deepEqual(doorsSeenOpen(living, seen), []);
  useFloorMapStore.setState({ shapes: [...walls, living, hall, opening('w', 'shared', 'window'), opening('d', 'shared', 'door')] });
  assert.deepEqual(doorsSeenOpen(living, seen).map((q) => q.shape.id), ['d']);
  useFloorMapStore.setState({ shapes: [...walls, living, hall, opening('x', 'l-w', 'door')] });
  assert.deepEqual(doorsSeenOpen(living, seen), []);
});

test('the photo\'s room names follow the plan\'s spelling, everywhere in the answer', () => {
  const a = { ...answer([{ toRoom: 'Hall', kind: 'door', where: '' }]), room: { planRoom: 'Kök', alternatives: ['vardagsrum'], use: '', why: '' }, items: [{ label: 'säng', libraryId: 'furniture_bed_double', count: 1, keep: 'twin', standsIn: 'Sovrum' }] } as unknown as RoomPhotoAnswer;
  const b = inPlanNames(a, ['KÖK', 'HALL', 'VARDAGSRUM', 'SOVRUM']);
  assert.equal(b.room.planRoom, 'KÖK');
  assert.deepEqual(b.room.alternatives, ['VARDAGSRUM']);
  assert.equal(b.connections[0].toRoom, 'HALL');
  assert.equal(b.items[0].standsIn, 'SOVRUM');
  assert.equal(inPlanNames({ ...a, room: { ...a.room, planRoom: 'okänt' } }, ['KÖK']).room.planRoom, 'okänt');
});
