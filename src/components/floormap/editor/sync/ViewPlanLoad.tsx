/**
 * The plan's load, for the views that are not the plan (the wall view and 3D), as `ViewAutosave` is its autosave.
 * The invisible surface is the view's size: the plan is fitted to it, so going back to Ritning shows the new drawing.
 */

import { useRef, type MutableRefObject } from 'react';
import { usePlanLoad } from './usePlanLoad';

interface ViewPlanLoadProps {
  isReadOnly: boolean;
  isDemo?: boolean;
  proposes?: boolean;
  loadDirtyRef: MutableRefObject<number>;
}

export function ViewPlanLoad({ isReadOnly, isDemo, proposes, loadDirtyRef }: ViewPlanLoadProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  usePlanLoad({ containerRef, loadDirtyRef, isReadOnly, isDemo, keepsDraft: isDemo, proposes });
  return <div ref={containerRef} aria-hidden className="pointer-events-none invisible absolute inset-0" />;
}
