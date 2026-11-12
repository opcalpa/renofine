import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keepSignatures } from '../../supabase/functions/_shared/tradeGlossary';

test('a signature the translation dropped is put back at the end', () => {
  assert.equal(keepSignatures('Sätt klinker i rakt förband. /Marek', 'Połóż płytki w układzie prostym.'), 'Połóż płytki w układzie prostym. /Marek');
});

test('a signature that is kept is not doubled', () => {
  assert.equal(keepSignatures('Kakla. /Marek', 'Kafelkować. /Marek'), 'Kafelkować. /Marek');
});

test('paths, fractions and units are not signatures', () => {
  assert.equal(keepSignatures('Fall 1:50, 1/2 förband, 20 kr/m och https://x.se/Bild', 'Spadek 1:50'), 'Spadek 1:50');
});

test('a name with å, ä or ö is kept', () => {
  assert.equal(keepSignatures('Klart. /Åsa', 'Gotowe.'), 'Gotowe. /Åsa');
});
