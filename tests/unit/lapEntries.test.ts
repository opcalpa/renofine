import { test } from 'node:test';
import assert from 'node:assert/strict';
import { instructionLaps, lapSorts } from '../../src/components/worker/lapEntries';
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
