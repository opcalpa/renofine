/**
 * A pendant's length dragged in 3D (Carl 16 dec: "dra ned längden ... direkt i 3d"; over a dining table it often hangs
 * 1–2 m from the ceiling). The grip is the underside of the shade; where the hand puts it is how far the lamp hangs.
 * Pure: scene millimetres in, the cord's length (`metadata.pendantMM`) out.
 */
import type { SceneObject } from './sceneObjects';
import { stepMM } from './objectGrips';

/** The shade never comes nearer the floor than this, mm: under it is a table or a head. */
export const PENDANT_FLOOR_MM = 300;
/** Lengths step by this much while dragging (Cmd/Ctrl: free), as the other grips. */
export const PENDANT_STEP_MM = 50;

/** A lamp on a cord: a pendant, or a ceiling lamp that is not flat under the ceiling. */
export function hangsOnCord(o: SceneObject): boolean {
  if (o.spec?.kind !== 'light') return false;
  if (o.spec.form === 'pendant') return true;
  return o.spec.form === 'ceiling' && o.grammarCtx?.lampShade !== 'plafond';
}

/** Where the shade's underside is, mm above the floor, for a lamp hanging `dropMM` from `ceilingMM`. */
export const shadeBottom = (ceilingMM: number, dropMM: number, heightMM: number) => ceilingMM - dropMM - heightMM;

/** The cord's length when the hand puts the shade's underside at `y` (mm above the floor). */
export function dropAt(y: number, ceilingMM: number, heightMM: number, free: boolean): number {
  const most = Math.max(0, ceilingMM - heightMM - PENDANT_FLOOR_MM);
  return Math.min(most, stepMM(ceilingMM - heightMM - y, free, 0, PENDANT_STEP_MM));
}
