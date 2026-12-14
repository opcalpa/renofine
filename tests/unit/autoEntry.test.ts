/**
 * Auto-entry: a sign-in that goes on to Start continues into the last project, as a fresh load on Start does
 * (code review 14 dec: main.tsx loads autoEntry at boot on /auth, so the path read then was never Start).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { armAutoEntry, consumeAutoEntry } from '../../src/lib/autoEntry';

test('a load not on Start does not auto-enter; a sign-in to Start does, once', () => {
  assert.equal(consumeAutoEntry(), false, 'loaded elsewhere (no window here)');
  armAutoEntry();
  assert.equal(consumeAutoEntry(), true, 'signed in, on to Start');
  assert.equal(consumeAutoEntry(), false, 'only once');
});
