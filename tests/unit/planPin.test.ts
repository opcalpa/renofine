/**
 * A pinned plan stands first in the plan menu and is the one the planner
 * opens; the rest keep the order they were made in (pinnedFirst, plans.ts).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pinnedFirst } from '@/components/floormap/utils/plans';
import type { FloorMapPlan } from '@/components/floormap/types';

const plan = (id: string, isDefault = false) => ({ id, projectId: 'p', name: id, isDefault }) as FloorMapPlan;

test('the pinned plan comes first, the others in the order they were made', () => {
  const out = pinnedFirst([plan('a'), plan('b'), plan('c', true), plan('d')]);
  assert.deepEqual(out.map((p) => p.id), ['c', 'a', 'b', 'd']);
});

test('with nothing pinned the order is untouched', () => {
  assert.deepEqual(pinnedFirst([plan('a'), plan('b'), plan('c')]).map((p) => p.id), ['a', 'b', 'c']);
});

test('the list it is given is not changed', () => {
  const input = [plan('a'), plan('b', true)];
  pinnedFirst(input);
  assert.deepEqual(input.map((p) => p.id), ['a', 'b']);
});
