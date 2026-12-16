/**
 * The originals of a copy that lies on its own plan ("Skapa en kopia" in the plan list): only the open plan is in the
 * store, so the parts the copy points to are fetched from the project's other plans once per opened plan. A copy beside
 * its original on the same plan needs nothing fetched.
 */
import { useEffect, useMemo, useState } from 'react';
import { useFloorMapStore } from '../../store';
import type { FloorMapShape } from '../../types';
import { loadShapesForPlan } from '../../utils/plans';
import { missingOriginals, originalGhost, type OriginalGhost } from './originalParts';

const EMPTY = new Map<string, FloorMapShape>();

export function useOriginals(): Map<string, FloorMapShape> {
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const plans = useFloorMapStore((s) => s.plans);
  const [fetched, setFetched] = useState<{ planId: string | null; parts: Map<string, FloorMapShape> }>({ planId: null, parts: EMPTY });
  const needs = useMemo(() => missingOriginals(shapes.filter((s) => !s.planId || s.planId === planId)).length > 0, [shapes, planId]);

  useEffect(() => {
    if (!needs || !planId || fetched.planId === planId) return;
    let cancelled = false;
    const others = plans.filter((p) => p.id !== planId);
    Promise.all(others.map((p) => loadShapesForPlan(p.id).catch((error: unknown) => {
      console.error('Kunde inte hämta originalets plan', error);
      return [] as FloorMapShape[];
    }))).then((lists) => {
      if (cancelled) return;
      setFetched({ planId, parts: new Map(lists.flat().map((s) => [s.id, s])) });
    });
    return () => {
      cancelled = true;
    };
  }, [needs, planId, plans, fetched.planId]);

  return fetched.planId === planId ? fetched.parts : EMPTY;
}

/** The ghosts of the selected walls and openings that are copies and differ from their originals. */
export function useOriginalGhosts(): OriginalGhost[] {
  const shapes = useFloorMapStore((s) => s.shapes);
  const selected = useFloorMapStore((s) => s.selectedShapeIds);
  const originals = useOriginals();
  return useMemo(() => {
    if (!selected.length) return [];
    const ids = new Set(selected);
    return shapes.flatMap((s) => {
      if (!ids.has(s.id)) return [];
      const ghost = originalGhost(s, shapes, originals);
      return ghost && ghost.changes.length ? [ghost] : [];
    });
  }, [shapes, selected, originals]);
}
