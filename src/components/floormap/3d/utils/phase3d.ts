/**
 * Fasning in 3D (phasing-existing-demolish-new, the 3D pass), the plan's
 * drawing language in the model: what stays is grey, what is torn out is a
 * ghost (see-through with its edges inked), what is built new is as always.
 * Only while the plan has fasning switched on; off, everything is as before.
 */

import * as THREE from 'three';
import type { FloorMapShape } from '../../types';
import { PHASE_STYLE, type Phase } from '../../editor/phase';
import { floorColor } from './sceneModel';

export type Look3d = 'plain' | 'muted' | 'demolish';

/** What stays, in 3D: one grey, so the new reads in its own colours at once. */
export const EXISTING_TONE_3D = '#c5c9cf';
/** How much of a torn-out thing is still seen. */
export const DEMOLISH_OPACITY_3D = 0.3;
/** Its edges, so the ghost keeps its shape. */
export const DEMOLISH_INK_3D = '#4b5563';

export function look3d(phasing: boolean, phase: Phase): Look3d {
  if (!phasing) return 'plain';
  return phase === 'demolish' ? 'demolish' : phase === 'existing' ? 'muted' : 'plain';
}

/** Material props for a torn-out thing: see-through, never hiding what is behind it. */
export const ghostMaterial = (ghost: boolean) =>
  ghost ? { transparent: true, opacity: DEMOLISH_OPACITY_3D, depthWrite: false } : {};

const faded = new Map<FloorMapShape, FloorMapShape>();

/**
 * A room's floor at the plan's fasning strength (PHASE_STYLE.roomFillStrength):
 * its colour mixed toward white, so the floors do not drown what is torn out.
 * The same object back for the same room, so its mesh is not rebuilt per frame.
 */
export function fadedFloor(room: FloorMapShape): FloorMapShape {
  const hit = faded.get(room);
  if (hit) return hit;
  const tint = `#${new THREE.Color('#ffffff').lerp(new THREE.Color(floorColor(room)), PHASE_STYLE.roomFillStrength).getHexString()}`;
  const out = { ...room, surfaceTint: tint };
  if (faded.size > 500) faded.clear();
  faded.set(room, out);
  return out;
}
