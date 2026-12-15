/**
 * A folder down to the photos worth reading: the choice, the same view twice, and the answers kept in order.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { choosePhotos, lookDistance, type PickCandidate } from '../../src/components/floormap/photos/pick/choosePhotos';
import { fingerprint, sharpnessOf } from '../../src/components/floormap/photos/pick/photoLook';
import { picksInOrder } from '../../supabase/functions/_shared/photoPick';
import { settle } from '../../src/components/floormap/import/sortAdded';

const photo = (room: string | null, shows: PickCandidate['shows'], over: Partial<PickCandidate> = {}): PickCandidate => ({ room, shows, sharp: 1, look: null, ...over });

test('a room gets its overviews first, at most three, and the rooms come in the plan order', () => {
  const photos = [photo('Kök', 'part'), photo('Hall', 'room'), photo('Kök', 'room'), photo('Kök', 'part'), photo('Kök', 'room'), photo('Kök', 'detail')];
  const { chosen, rest } = choosePhotos(photos, ['Kök', 'Hall']);
  assert.deepEqual(chosen.slice(0, 2).sort(), [2, 4]);
  assert.equal(chosen.length, 4);
  assert.equal(chosen[3], 1);
  assert.ok(rest.includes(5));
});

test('a close-up is read only when the room has nothing better', () => {
  assert.deepEqual(choosePhotos([photo('Hall', 'detail')], ['Hall']).chosen, [0]);
  assert.deepEqual(choosePhotos([photo('Hall', 'room'), photo('Hall', 'detail')], ['Hall']).chosen, [0]);
});

test('the facade and the unknown are never chosen, and nothing is lost: the rest says what was left', () => {
  const { chosen, rest } = choosePhotos([photo(null, 'none'), photo(null, 'part'), photo('Kök', 'none')], ['Kök']);
  assert.deepEqual(chosen, []);
  assert.deepEqual(rest, [0, 1, 2]);
});

test('of equal photos, the one from another corner is taken before one beside it', () => {
  const a = 0n, beside = 0b11n, corner = (1n << 40n) - 1n;
  const { chosen } = choosePhotos([photo('Kök', 'room', { look: a }), photo('Kök', 'room', { look: beside }), photo('Kök', 'room', { look: corner })], ['Kök'], 2);
  assert.deepEqual(chosen, [0, 2]);
});

test('the fingerprint is the same for a brighter copy and far off for a mirrored one', () => {
  const grid = Array.from({ length: 72 }, (_, i) => (i % 9) * 10 + ((i * 7) % 5) * 9);
  assert.equal(lookDistance(fingerprint(grid), fingerprint(grid.map((v) => v + 20))), 0);
  const mirrored = grid.map((_, i) => grid[Math.floor(i / 9) * 9 + (8 - (i % 9))]);
  assert.ok(lookDistance(fingerprint(grid), fingerprint(mirrored)) > 20);
});

test('an edge is sharp, the same edge smeared out is not', () => {
  const w = 20, h = 20;
  const edge = Array.from({ length: w * h }, (_, i) => (i % w < 10 ? 0 : 255));
  const smear = Array.from({ length: w * h }, (_, i) => ((i % w) / (w - 1)) * 255);
  assert.ok(sharpnessOf(edge, w, h) > 50 * sharpnessOf(smear, w, h) + 1);
});

test('answers come back by number; one that is missing or names no room on the plan is unknown', () => {
  const picks = picksInOrder({ photos: [{ n: 3, room: 'Kök', shows: 'room' }, { n: 1, room: 'Vinkällare', shows: 'part' }, { n: 4, room: 'Kök', shows: 'none' }] }, 4, ['Kök']);
  assert.deepEqual(picks.map((p) => p.room), ['okänt', 'okänt', 'Kök', 'okänt']);
  assert.deepEqual(picks.map((p) => p.n), [1, 2, 3, 4]);
  assert.equal(picksInOrder(null, 2, ['Kök']).length, 2);
});

test('three photos beside a drawing are the home\'s; one or two are still asked about', () => {
  assert.deepEqual(settle(['drawing', 'unsure', 'unsure', 'unsure']), ['drawing', 'photos', 'photos', 'photos']);
  assert.deepEqual(settle(['drawing', 'unsure']), ['drawing', 'unsure']);
  assert.deepEqual(settle(['unsure', 'unsure', 'unsure', 'unsure']), ['unsure', 'unsure', 'unsure', 'unsure']);
  assert.deepEqual(settle(['unsure', null], true), ['photos', null]);
});
