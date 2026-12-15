/**
 * The link visitor's side (beslut-fable-2026-12-15-foresla-andringar § 2): she draws as if the drawing were hers; what
 * she changes is kept as edits against the owner's drawing, first in this browser, and once she has an account in the
 * owner's drawing as a proposal. Her view is always the owner's drawing as it is now with her edits on top.
 */

import { create } from 'zustand';
import type { FloorMapShape } from '../../types';
import { applyEdits, diffShapes, fingerprint, type ShapeEdit } from './shapeEdits';
import { groupEdits } from './editGroups';

export type GuestSaved = 'local' | 'proposed';

interface GuestProposalState {
  /** The planner on screen is a link visitor's, on a computer. */
  active: boolean;
  ownerName: string | null;
  planId: string | null;
  /** The owner's drawing as it was loaded, settled: what her edits are against. */
  baseline: FloorMapShape[];
  /** Her changes, as the owner will see them (a new wall with its door is one). */
  count: number;
  saved: GuestSaved;
  /** The name she gave, said to the owner. */
  author: string;
  /** Edits the owner rejected that left her view when the drawing opened. */
  rejectedOnOpen: number;
  start: (ownerName: string | null) => void;
  stop: () => void;
  set: (s: Partial<GuestProposalState>) => void;
}

export const useGuestProposal = create<GuestProposalState>((set) => ({
  active: false,
  ownerName: null,
  planId: null,
  baseline: [],
  count: 0,
  saved: 'local',
  author: '',
  rejectedOnOpen: 0,
  start: (ownerName) => set({ active: true, ownerName, planId: null, baseline: [], count: 0, saved: 'local', author: '', rejectedOnOpen: 0 }),
  stop: () => set({ active: false, planId: null, baseline: [], count: 0 }),
  set: (s) => set(s),
}));

export const isGuestPlanner = (): boolean => useGuestProposal.getState().active;

/** Who is drawing in this browser now: edits another account proposed are never picked up as hers. */
let editsOf = '';
export function setGuestEditsUser(userId: string): void {
  editsOf = userId;
}

const key = (planId: string) => `rf:link-edits:v1:${planId}`;

interface StoredEdits {
  edits: ShapeEdit[];
  savedAt: string;
  /** She chose "Föreslå" under this name: later edits go to the owner by themselves. */
  proposedAs?: string;
  /** The account that proposed them. Edits not yet proposed follow whoever signs in (the return link). */
  userId?: string;
}

export function readGuestEdits(planId: string): StoredEdits | null {
  try {
    const raw = localStorage.getItem(key(planId));
    const parsed = raw ? (JSON.parse(raw) as StoredEdits) : null;
    if (!parsed || !Array.isArray(parsed.edits)) return null;
    return parsed.userId && editsOf && parsed.userId !== editsOf ? null : parsed;
  } catch {
    return null;
  }
}

export function writeGuestEdits(planId: string, edits: ShapeEdit[], proposedAs?: string): void {
  try {
    if (edits.length === 0 && !proposedAs) {
      localStorage.removeItem(key(planId));
      return;
    }
    const stored: StoredEdits = { edits, savedAt: new Date().toISOString(), ...(proposedAs ? { proposedAs, userId: editsOf } : {}) };
    localStorage.setItem(key(planId), JSON.stringify(stored));
  } catch {
    // Full or blocked storage: the edits live as long as the tab.
  }
}

export function clearGuestEdits(planId: string): void {
  try {
    localStorage.removeItem(key(planId));
  } catch {
    // Nothing to clear.
  }
}

/** Her edits without those the owner rejected (the same edit, by its fingerprint). */
export function withoutRejected(edits: readonly ShapeEdit[], rejected: Record<string, string>): { kept: ShapeEdit[]; dropped: number } {
  const kept = edits.filter((e) => rejected[e.id] !== fingerprint(e));
  return { kept, dropped: edits.length - kept.length };
}

/** What her view shows when it opens: the owner's drawing now, her edits on top. */
export function guestView(baseline: readonly FloorMapShape[], edits: readonly ShapeEdit[]): FloorMapShape[] {
  return applyEdits(baseline, edits, 'mine').shapes;
}

/** Her edits now, and how many changes they are to the owner. */
export function guestEditsNow(baseline: readonly FloorMapShape[], mine: readonly FloorMapShape[]): { edits: ShapeEdit[]; count: number } {
  const edits = diffShapes(baseline, mine);
  return { edits, count: groupEdits(baseline, mine, edits).length };
}
