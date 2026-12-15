/**
 * Gå: a tap or a click on the floor walks you there (dom 15 dec § 2.1). The floor asks, WalkControls glides; the
 * hint line goes after the first step and stays gone (§ 2.2).
 */

import { create } from 'zustand';

const WALKED_KEY = 'rf-walk-walked';

let glideTo: ((x: number, z: number) => void) | null = null;
let ringAt: ((p: { x: number; z: number } | null) => void) | null = null;

export function registerWalkTo(fn: typeof glideTo): void {
  glideTo = fn;
}

export function registerWalkRing(fn: typeof ringAt): void {
  ringAt = fn;
}

/** Walk to a point on the floor, scene mm. */
export function walkTo(x: number, z: number): void {
  glideTo?.(x, z);
}

/** Where the pointer would walk you, or null when it is not over floor you see. */
export function showWalkRing(p: { x: number; z: number } | null): void {
  ringAt?.(p);
}

const readWalked = () => {
  try {
    return localStorage.getItem(WALKED_KEY) === '1';
  } catch {
    return false;
  }
};

export const useWalkHint = create<{ walked: boolean }>(() => ({ walked: readWalked() }));

/** The first step was taken: the hint line is not shown again, in this browser. */
export function markWalked(): void {
  if (useWalkHint.getState().walked) return;
  useWalkHint.setState({ walked: true });
  try {
    localStorage.setItem(WALKED_KEY, '1');
  } catch {
    /* private mode: the line goes for this visit */
  }
}
