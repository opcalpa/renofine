/**
 * The camera keeps its place between views (Carl 2 dec: "kameravy perspektivet håller i sig"). 3D is built anew each
 * time it opens, so where it stood is kept here. Opening 3D again with nothing new picked in the plan and the plan
 * where it was stands you where you left; otherwise 3D opens at what the plan showed: the picked room (or the room
 * of the picked things), else the part of the plan on screen. The möbelvy is a filter, so it never moves the camera.
 */
import type { ViewState } from '../../types';
import type { CameraView } from '../utils/wallView';

interface Kept {
  planId: string;
  view: CameraView;
  selection: string;
  plan: ViewState;
}

let kept: Kept | null = null;

const selectionKey = (ids: string[]) => [...ids].sort().join(',');
const samePlanView = (a: ViewState, b: ViewState) =>
  Math.abs(a.zoom - b.zoom) < 1e-6 && Math.abs(a.panX - b.panX) < 0.5 && Math.abs(a.panY - b.panY) < 0.5;

export function keepCamera(planId: string, view: CameraView, selectedIds: string[], plan: ViewState) {
  kept = { planId, view, selection: selectionKey(selectedIds), plan: { ...plan } };
}

/** Where 3D stood last, if nothing since then says to look elsewhere. */
export function keptCamera(planId: string | null, selectedIds: string[], plan: ViewState): CameraView | null {
  if (!kept || !planId || kept.planId !== planId) return null;
  if (kept.selection !== selectionKey(selectedIds) || !samePlanView(kept.plan, plan)) return null;
  return kept.view;
}

export const forgetCamera = () => {
  kept = null;
};

/**
 * The part of the plan on screen, in mm (3D's x and z). The plan's stage is the window's size:
 * screen = planPx * zoom + pan, planPx = mm * pixelsPerMm.
 */
export function planOnScreenMM(plan: ViewState, pixelsPerMm: number, width = window.innerWidth, height = window.innerHeight) {
  const toMM = (screen: number, pan: number) => (screen - pan) / plan.zoom / pixelsPerMm;
  return { minX: toMM(0, plan.panX), maxX: toMM(width, plan.panX), minZ: toMM(0, plan.panY), maxZ: toMM(height, plan.panY) };
}

type Box = { minX: number; maxX: number; minZ: number; maxZ: number };

/**
 * Another drawing opened under the camera: it stays where it stands when what it looks at is part of that drawing too,
 * so two versions of a kitchen are compared from the same spot (Carl 16 dec). Otherwise the new drawing is framed.
 */
export const looksAt = (at: { x: number; z: number }, box: Box): boolean =>
  at.x >= box.minX && at.x <= box.maxX && at.z >= box.minZ && at.z <= box.maxZ;

/** The plan's box cut to what was on screen; null when the screen showed it all (or none of it). */
export function onScreenPart(bounds: Box, screen: Box): Box | null {
  const box = {
    minX: Math.max(bounds.minX, screen.minX),
    maxX: Math.min(bounds.maxX, screen.maxX),
    minZ: Math.max(bounds.minZ, screen.minZ),
    maxZ: Math.min(bounds.maxZ, screen.maxZ),
  };
  if (box.maxX <= box.minX || box.maxZ <= box.minZ) return null;
  const share = ((box.maxX - box.minX) * (box.maxZ - box.minZ)) / ((bounds.maxX - bounds.minX) * (bounds.maxZ - bounds.minZ));
  return share > 0.8 ? null : box;
}
