/**
 * Loads the versions of the plan on screen. A viewer (Kundvy, Arbetarvy: the plan is read-only
 * for her) opens on "Ändrat sedan du senast såg ritningen": the clouds show what changed since
 * the version she saw last time, or since the latest version the first time she comes.
 */

import { useEffect } from 'react';
import { useFloorMapStore } from '../../store';
import { planDiff } from './planDiff';
import { useVersionsStore } from './versionsStore';

const seenKey = (planId: string) => `rf:plan-version-seen:${planId}`;

const readSeen = (planId: string): string | null => {
  try {
    return localStorage.getItem(seenKey(planId));
  } catch {
    return null;
  }
};

const writeSeen = (planId: string, versionId: string) => {
  try {
    localStorage.setItem(seenKey(planId), versionId);
  } catch {
    // Blocked storage: next time starts from the latest version again.
  }
};

export function useVersionsLoader({ isDemo, isReadOnly }: { isDemo?: boolean; isReadOnly?: boolean }) {
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const projectId = useFloorMapStore((s) => s.currentProjectId);
  const loaded = useFloorMapStore((s) => !!s.currentPlanId && s.loadedPlanId === s.currentPlanId);

  useEffect(() => {
    if (!planId || !loaded) return;
    let cancelled = false;
    void useVersionsStore
      .getState()
      .load({ planId, projectId, inBrowser: !!isDemo })
      .then((versions) => {
        if (cancelled || !isReadOnly || versions.length === 0) return;
        const latest = versions[versions.length - 1];
        const from = versions.find((v) => v.id === readSeen(planId)) ?? latest;
        writeSeen(planId, latest.id);
        const now = useFloorMapStore.getState().shapes.filter((s) => !s.planId || s.planId === planId);
        if (planDiff(from.shapes, now).length === 0) return;
        useVersionsStore.getState().showChanges({ fromId: from.id, toId: null, sinceLastSeen: true });
      });
    return () => {
      cancelled = true;
    };
  }, [planId, projectId, loaded, isDemo, isReadOnly]);
}
