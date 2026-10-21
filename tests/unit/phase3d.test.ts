/**
 * Fasning on objects, worktops and in 3D (phasing-existing-demolish-new, the
 * 3D pass): a worktop takes its phase from the units under it, the plan draws
 * a torn-out worktop dashed and a kept one grey, 3D a torn-out thing as a
 * ghost and a kept one grey; with fasning off, nothing changes.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { worktopPhase } from '@/components/floormap/elevation/worktops';
import { worktopLookOf } from '@/components/floormap/editor/render/WorktopsPlan';
import { DEMOLISH_OPACITY_3D, ghostMaterial, look3d } from '@/components/floormap/3d/utils/phase3d';
import { PHASE_STYLE } from '@/components/floormap/editor/phase';

test('a worktop is torn out when every unit under it is, new when every one is new', () => {
  assert.equal(worktopPhase(['demolish', 'demolish']), 'demolish');
  assert.equal(worktopPhase(['new', 'new']), 'new');
  assert.equal(worktopPhase(['demolish', 'existing']), 'existing');
  assert.equal(worktopPhase(['new', 'existing']), 'existing');
  assert.equal(worktopPhase([]), 'existing');
});

test('the plan: torn out dashed, kept grey, new as always; off = as always', () => {
  assert.equal(worktopLookOf(true, 'demolish'), 'demolish');
  assert.equal(worktopLookOf(true, 'existing'), 'muted');
  assert.equal(worktopLookOf(true, 'new'), 'plain');
  assert.equal(worktopLookOf(false, 'demolish'), 'plain');
});

test('3D: torn out is a see-through ghost, kept is grey; off = as always', () => {
  assert.equal(look3d(true, 'demolish'), 'demolish');
  assert.equal(look3d(true, 'existing'), 'muted');
  assert.equal(look3d(true, 'new'), 'plain');
  assert.equal(look3d(false, 'existing'), 'plain');
  assert.deepEqual(ghostMaterial(false), {});
  const ghost = ghostMaterial(true) as { transparent: boolean; opacity: number; depthWrite: boolean };
  assert.equal(ghost.transparent, true);
  assert.equal(ghost.opacity, DEMOLISH_OPACITY_3D);
  assert.equal(ghost.depthWrite, false, 'a ghost never hides what stands behind it');
});

test('the rooms fade to about a third while fasning is shown', () => {
  assert.ok(PHASE_STYLE.roomFillStrength > 0.2 && PHASE_STYLE.roomFillStrength < 0.4);
});
