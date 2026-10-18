/**
 * file-size-limits-disagree-with-the-buckets-they-write-to: one source for the
 * buckets' ceilings, so a file is judged against the bucket it will land in.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUCKET_MAX_BYTES, bucketLimitMb, fitsBucket } from '@/lib/bucketLimits';

const MB = 1024 * 1024;

test('the ceilings are the ones prod enforces', () => {
  assert.equal(BUCKET_MAX_BYTES['project-files'], 10 * MB);
  assert.equal(BUCKET_MAX_BYTES['property-documents'], 25 * MB);
  assert.equal(bucketLimitMb('project-files'), 10);
  assert.equal(bucketLimitMb('property-documents'), 25);
});

test('a 15 MB scan does not fit project files, but fits the address papers', () => {
  assert.equal(fitsBucket('project-files', 15 * MB), false);
  assert.equal(fitsBucket('property-documents', 15 * MB), true);
});

test('a 22 MB purchase contract fits the address papers; 26 MB does not', () => {
  assert.equal(fitsBucket('property-documents', 22 * MB), true);
  assert.equal(fitsBucket('property-documents', 26 * MB), false);
});

test('exactly at the ceiling still fits', () => {
  assert.equal(fitsBucket('project-files', 10 * MB), true);
  assert.equal(fitsBucket('project-files', 10 * MB + 1), false);
});
