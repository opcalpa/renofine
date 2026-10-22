/**
 * floorplanner-ui-is-hardcoded-swedish: a placed object stores the catalogue's Swedish
 * name; the reader sees it in their language unless the owner typed their own.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shownObjectName } from '@/components/floormap/editor/objects/objectName';

const def = { name: 'Underskåp', nameKey: 'objects.kitchen.baseCabinet' };
const en = (key: string, fallback: string) => (key === def.nameKey ? 'Base Cabinet' : fallback);

test('the catalogue name shows in the reader’s language', () => {
  assert.equal(shownObjectName('Underskåp', def, en), 'Base Cabinet');
  assert.equal(shownObjectName('  ', def, en), 'Base Cabinet');
  assert.equal(shownObjectName(undefined, def, en), 'Base Cabinet');
});

test('a name the owner typed is theirs', () => {
  assert.equal(shownObjectName('Skafferi', def, en), 'Skafferi');
  assert.equal(shownObjectName(' Pantry ', def, en), 'Pantry');
});

test('without a catalogue entry the stored name stands', () => {
  assert.equal(shownObjectName('Gammal hylla', null, en), 'Gammal hylla');
  assert.equal(shownObjectName(undefined, null, en), '');
});
