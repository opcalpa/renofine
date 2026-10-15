/** Storage keys must be plain ASCII: a Swedish file name used to fail the plan-layer upload. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { storageSafeName } from '@/lib/storageName';

test('Swedish letters keep their base, spaces and brackets become underscores, the extension stays', () => {
  assert.equal(storageSafeName('05 Lägenhet 3 rok arkitektritning (Simon Crest).png'), '05_Lagenhet_3_rok_arkitektritning_Simon_Crest_.png');
  assert.equal(storageSafeName('Åre köksö.pdf'), 'Are_kokso.pdf');
  assert.equal(storageSafeName('plan-A_1.pdf'), 'plan-A_1.pdf');
  assert.equal(storageSafeName('ÄÄÄ'), 'AAA');
  assert.equal(storageSafeName('???'), 'fil');
});
