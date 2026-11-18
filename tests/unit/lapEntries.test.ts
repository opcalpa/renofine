import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firstPicture, instructionLaps, lapSorts } from '../../src/components/worker/lapEntries';
import type { FloorPlanObject } from '../../src/components/worker/roomObjectShared';

const obj = (id: string, category: string): FloorPlanObject => ({
  id, roomId: 'k', category, subtype: null, title: id, installStatus: 'planned', productLink: null, quantity: null, notes: 'x', x: 0, y: 0,
});

test('the room note comes first, then walls, then objects in the drawing order', () => {
  const laps = instructionLaps(
    [{ kind: 'wall', text: 'Måla' }, { kind: 'room', text: 'Skydda golvet', translatedText: 'Захистіть підлогу' }],
    [{ id: 'fridge', n: 1, title: 'Kylskåp', text: 'Uttag 300 mm' }, { id: 'dw', n: 2, title: 'Diskmaskin', text: 'Vatten till vänster' }],
    [obj('fridge', 'electrical'), obj('dw', 'plumbing')]
  );
  assert.deepEqual(laps.map((l) => l.sort), ['room', 'wall', 'electrical', 'plumbing']);
  assert.equal(laps[0].text, 'Захистіть підлогу');
  assert.equal(laps[0].original, 'Skydda golvet');
  assert.equal(laps[2].objectId, 'fridge');
});

test('the sort is derived from the object, never filled in; unknown is other', () => {
  const laps = instructionLaps([], [{ id: 'a', n: 1, title: 'A', text: 't' }, { id: 'b', n: 2, title: 'B', text: 't' }], [obj('a', 'electrical'), obj('b', 'nonsense')]);
  assert.deepEqual(lapSorts(laps), [{ sort: 'electrical', count: 1 }, { sort: 'other', count: 1 }]);
});

test('each instruction carries its pictures: photo first, close-up, last where in the home', () => {
  const wallObj = { ...obj('socket', 'electrical'), wallId: 'w1', distanceFromWallStart: 0, elevationBottom: 300, width: 80, height: 80, imageUrl: 'p.jpg' };
  const rooms = [{ id: 'k', name: 'Kök' }, { id: 'b', name: 'Bad' }];
  const laps = instructionLaps(
    [{ kind: 'wall', text: 'Måla', roomId: 'k', wallId: 'w9' }],
    [{ id: 'socket', n: 1, title: 'Uttag', text: '300 mm' }],
    [],
    [wallObj as never],
    rooms,
    [{ id: 'ph', url: 'job.jpg', description: 'Här', pins: [{ x: 1, y: 2 }] }],
    'k'
  );
  assert.deepEqual(laps[0].pictures.map((p) => p.kind), ['wall', 'room', 'home']);
  assert.deepEqual(laps[1].pictures.map((p) => p.kind), ['photo', 'wallObject', 'room', 'home']);
  assert.equal(laps[2].sort, 'photos');
  assert.deepEqual(laps[2].pictures, [{ kind: 'photo', url: 'job.jpg', pins: [{ x: 1, y: 2 }] }]);
});

test('one room on the plan: no "where in the home" picture', () => {
  const laps = instructionLaps([{ kind: 'room', text: 'Skydda golvet', roomId: 'k' }], [], [], [], [{ id: 'k', name: 'Kök' }], [], 'k');
  assert.deepEqual(laps[0].pictures.map((p) => p.kind), ['room']);
});

test("the firm's own photos lead, and its 'visa först' moves one picture to the front", () => {
  const laps = instructionLaps(
    [{ kind: 'wall', text: 'Måla', roomId: 'k', wallId: 'w9', instructionPhotos: [{ url: 'a.jpg' }, { url: 'b.jpg' }], instructionFirst: 'close' }],
    [], [], [], [{ id: 'k', name: 'Kök' }, { id: 'b', name: 'Bad' }], [], 'k'
  );
  assert.deepEqual(laps[0].pictures.map((p) => p.kind), ['wall', 'photo', 'photo', 'room', 'home']);
  assert.deepEqual(firstPicture(laps[0].pictures, 'photo:1').map((p) => (p.kind === 'photo' ? p.url : p.kind)), ['b.jpg', 'wall', 'a.jpg', 'room', 'home']);
});

test('a note written in the wall view is a lap, pictured first by that wall', () => {
  const laps = instructionLaps([], [], [], [], [{ id: 'k', name: 'Kök' }], [], 'k', false, [
    { id: 'n1', wallId: 'w1', roomId: 'k', text: 'Uttag här', distanceFromWallStart: 0, elevationBottom: 0, width: 1, height: 1 },
    { id: 'n2', wallId: 'w2', roomId: 'other', text: 'Inte här', distanceFromWallStart: 0, elevationBottom: 0, width: 1, height: 1 },
  ]);
  assert.equal(laps.length, 1);
  assert.equal(laps[0].sort, 'wall');
  assert.deepEqual(laps[0].pictures.map((p) => p.kind), ['wallObject', 'wall', 'room']);
});
