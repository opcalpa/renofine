import { test } from 'node:test';
import assert from 'node:assert/strict';
import { titleBesideRoom } from '@/lib/titleBesideRoom';

test('a trailing room is split off, in the forms the app writes it', () => {
  assert.deepEqual(titleBesideRoom('Ny dusch, Badrum', ['Badrum']), { core: 'Ny dusch', suffix: ', Badrum' });
  assert.deepEqual(titleBesideRoom('Snickeri – Kök', ['Kök']), { core: 'Snickeri', suffix: ' – Kök' });
  assert.deepEqual(titleBesideRoom('Målning - vardagsrum', ['Vardagsrum']), { core: 'Målning', suffix: ' - vardagsrum' });
});

test('a title that only mentions the room, or another room, stays whole', () => {
  assert.deepEqual(titleBesideRoom('Badrum', ['Badrum']), { core: 'Badrum', suffix: '' });
  assert.deepEqual(titleBesideRoom('Kakelsättning badrum', ['Badrum']), { core: 'Kakelsättning badrum', suffix: '' });
  assert.deepEqual(titleBesideRoom('Ny dusch, Badrum', ['Kök']), { core: 'Ny dusch, Badrum', suffix: '' });
  assert.deepEqual(titleBesideRoom('Ny dusch, Badrum', []), { core: 'Ny dusch, Badrum', suffix: '' });
});
