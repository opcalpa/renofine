/**
 * Which sheet lies on the board (D1, våg 7).
 *
 * An empty plan shows a blank sheet in the middle of the view, the invitation
 * on it. It follows the view while nothing is drawn, and the moment something
 * is, it stays where it was and grows to hold what is drawn (plus a margin).
 * A plan opened with content shows the content's sheet.
 *
 * When a plan with content becomes empty, the switches that hid whole groups
 * (Visning, Lager's group eyes) turn back on: they hid nothing any more, and
 * left on they would silently hide the same kind of thing on the next drawing
 * (blind review 22 okt: "Visa: Eget urval" on an empty board).
 */

import { useEffect, useMemo, useRef } from 'react';
import type { FloorMapShape } from '../../types';
import { useFloorMapStore } from '../../store';
import { MARK_KEYS } from '../planLayers';
import type { Bounds } from '../geometry/bounds';
import { blankSheet, planIsEmpty, sheetBounds, unionOf } from './boardGeometry';

interface Args {
  shapes: FloorMapShape[];
  planId: string | null;
  view: { zoom: number; panX: number; panY: number };
  size: { width: number; height: number };
  worldPerMm: number;
  isReadOnly?: boolean;
}

export function useBoardSheet({ shapes, planId, view, size, worldPerMm, isReadOnly }: Args): Bounds | null {
  const empty = useMemo(() => planIsEmpty(shapes, planId), [shapes, planId]);
  const content = useMemo(() => sheetBounds(shapes, planId, worldPerMm), [shapes, planId, worldPerMm]);
  const loaded = useFloorMapStore((s) => !s.currentPlanId || s.loadedPlanId === s.currentPlanId);
  // The blank sheet last shown on this plan: where the first room lands.
  const blank = useRef<{ planId: string | null; rect: Bounds } | null>(null);
  if (blank.current && blank.current.planId !== planId) blank.current = null;

  let sheet: Bounds | null;
  if (empty) {
    const rect = blankSheet(view, size, worldPerMm);
    blank.current = { planId, rect };
    sheet = loaded ? rect : null;
  } else {
    sheet = unionOf(blank.current?.rect ?? null, content);
  }

  const wasEmpty = useRef<{ planId: string | null; empty: boolean } | null>(null);
  useEffect(() => {
    const prev = wasEmpty.current;
    wasEmpty.current = loaded ? { planId, empty } : null;
    if (isReadOnly || !loaded || !empty || !prev || prev.planId !== planId || prev.empty) return;
    const store = useFloorMapStore.getState();
    for (const cat of store.projectSettings.hiddenObjectCategories) {
      if (cat !== 'surface' && !MARK_KEYS.includes(cat)) store.toggleObjectCategory(cat);
    }
  }, [empty, planId, loaded, isReadOnly]);

  return sheet;
}
