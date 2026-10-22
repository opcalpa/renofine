/**
 * The planner's versions: the list for the plan on screen, whether the Versioner panel is open,
 * and which comparison the clouds show (a version against now, or against a later version).
 */

import { useMemo } from 'react';
import { create } from 'zustand';
import { useFloorMapStore } from '../../store';
import type { FloorMapShape } from '../../types';
import { planDiff, type PlanChange } from './planDiff';
import { nextRev, type PlanVersion } from './planVersions';
import { loadVersions, type Where } from './versionsRepo';

export interface Comparison {
  fromId: string;
  /** null: the plan as it is now. */
  toId: string | null;
  /** Opened for a viewer, from what she saw last time ("Ändrat sedan du senast såg ritningen"). */
  sinceLastSeen?: boolean;
}

interface VersionsState {
  open: boolean;
  planId: string | null;
  versions: PlanVersion[];
  loading: boolean;
  failed: boolean;
  compare: Comparison | null;
  setOpen: (open: boolean) => void;
  load: (where: Where) => Promise<PlanVersion[]>;
  added: (version: PlanVersion) => void;
  showChanges: (compare: Comparison) => void;
  hideChanges: () => void;
}

export const useVersionsStore = create<VersionsState>((set, get) => ({
  open: false,
  planId: null,
  versions: [],
  loading: false,
  failed: false,
  compare: null,
  setOpen: (open) => set({ open }),
  load: async (where) => {
    if (get().planId !== where.planId) set({ planId: where.planId, versions: [], compare: null });
    set({ loading: true, failed: false });
    try {
      const versions = await loadVersions(where);
      if (get().planId === where.planId) set({ versions, loading: false });
      return versions;
    } catch {
      if (get().planId === where.planId) set({ loading: false, failed: true });
      return [];
    }
  },
  added: (version) => set((s) => ({ versions: [...s.versions, version] })),
  showChanges: (compare) => set({ compare }),
  hideChanges: () => set({ compare: null }),
}));

export interface ShownChanges {
  from: PlanVersion;
  /** null: now. */
  to: PlanVersion | null;
  /** The letter in the clouds' triangles: the later version's, or the one "now" becomes when saved. */
  rev: string;
  before: FloorMapShape[];
  after: FloorMapShape[];
  changes: PlanChange[];
  sinceLastSeen: boolean;
}

/** The comparison the clouds show right now, or null. Recomputed as the plan changes. */
export function useShownChanges(): ShownChanges | null {
  const compare = useVersionsStore((s) => s.compare);
  const versions = useVersionsStore((s) => s.versions);
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  return useMemo(() => {
    if (!compare) return null;
    const from = versions.find((v) => v.id === compare.fromId);
    if (!from || from.planId !== planId) return null;
    const to = compare.toId ? versions.find((v) => v.id === compare.toId) ?? null : null;
    const before = from.shapes;
    const after = to ? to.shapes : shapes.filter((s) => !s.planId || s.planId === planId);
    return {
      from,
      to,
      rev: to ? to.rev : nextRev(versions),
      before,
      after,
      changes: planDiff(before, after),
      sinceLastSeen: !!compare.sinceLastSeen,
    };
  }, [compare, versions, shapes, planId]);
}
