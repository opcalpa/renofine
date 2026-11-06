/**
 * "Redan i projektet" offers each colour once: a code met half-written beside the same code with its make is one
 * colour, the fuller one (blind review 5 nov, panels, fynd 5).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectPaints } from '@/components/floormap/utils/projectPaints';
import { paintLabel } from '@/lib/paintColour';
import type { FloorMapShape } from '@/components/floormap/types';

const cabinet = (id: string, paint: Record<string, string>) =>
  ({ id, type: 'freehand', color: '#f2f1ec', metadata: { paint } }) as unknown as FloorMapShape;

test('a code and the same code with its make are one colour, the fuller one', () => {
  const found = projectPaints([
    cabinet('a', { code: 'NCS S 0502-Y' }),
    cabinet('b', { code: 'NCS S 0502-Y', brand: 'Alcro' }),
  ]);
  assert.deepEqual(found.map(paintLabel), ['NCS S 0502-Y · Alcro']);
});

test('two different codes stay two', () => {
  const found = projectPaints([
    cabinet('a', { code: 'NCS S 0502-Y' }),
    cabinet('b', { code: 'NCS S 1002-Y', brand: 'Alcro' }),
  ]);
  assert.equal(found.length, 2);
});
