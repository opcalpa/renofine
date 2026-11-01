/**
 * Room sizes typed in the new-project card (blind review 1 nov: "2,4 gånger 1,8" gave no size).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roomSizesFromText } from '@/lib/roomSizesFromText';

test('two sides the Swedish way give the floor area of the room named before them', () => {
  assert.deepEqual(roomSizesFromText('Badrummet är 2,4 gånger 1,8, ny dusch och kakel.', ['Badrum']), { Badrum: 4.3 });
  assert.deepEqual(roomSizesFromText('badrum 240 x 180 cm', ['Badrum']), { Badrum: 4.3 });
  assert.deepEqual(roomSizesFromText('Badrum 2400×1800', ['Badrum']), { Badrum: 4.3 });
});

test('an area in kvm or m² is taken as it is', () => {
  assert.deepEqual(roomSizesFromText('Renovera badrummet, ca 6 m²', ['Badrum']), { Badrum: 6 });
  assert.deepEqual(roomSizesFromText('kök 12 kvm och badrum 5,5 kvm', ['Kök', 'Badrum']), { Kök: 12, Badrum: 5.5 });
});

test('each size goes to the room named closest before it', () => {
  assert.deepEqual(
    roomSizesFromText('Köket är 3 x 4 meter. Sovrum 2 är 3,2 gånger 3,5.', ['Kök', 'Sovrum 2']),
    { Kök: 12, 'Sovrum 2': 11.2 },
  );
});

test('nothing that is not a room size', () => {
  assert.deepEqual(roomSizesFromText('Budget 250 000 kr, klart om 3 veckor', ['Kök']), {});
  assert.deepEqual(roomSizesFromText('måla 2 rum', ['Kök', 'Hall']), {});
  assert.deepEqual(roomSizesFromText('6 kvm', ['Kök', 'Hall']), {});
});
