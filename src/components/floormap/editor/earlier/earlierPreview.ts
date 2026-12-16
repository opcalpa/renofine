/**
 * The earlier state a pointer rests on in "Tidigare": drawn as a ghost in the plan and in 3D, the way the original is
 * (originals/). Resting shows, a click goes back; leaving the row takes the ghost away.
 */
import { create } from 'zustand';
import type { FloorMapShape } from '../../types';
import { openingHeights, openingWidthMM } from '../geometry/openingGeometry';
import { partOutline } from '../versions/revisionClouds';
import { worldToMm } from '../core/units';
import type { OriginalGhost } from '../originals/originalParts';

export const useEarlierPreview = create<{ ghosts: OriginalGhost[]; show: (g: OriginalGhost[]) => void; clear: () => void }>((set) => ({
  ghosts: [],
  show: (ghosts) => set({ ghosts }),
  clear: () => set({ ghosts: [] }),
}));

/** The ghosts of the selected parts as they were (`before`), each against the wall it stood on then. */
export function earlierGhosts(before: Map<string, FloorMapShape>, shapes: FloorMapShape[], label: string): OriginalGhost[] {
  const pool = [...shapes.filter((s) => !before.has(s.id)), ...before.values()];
  return [...before.values()].flatMap((was): OriginalGhost[] => {
    const outline = partOutline(was, pool);
    if (!outline || outline.length < 3) return [];
    const kind = was.type === 'wall' ? 'wall' : was.type === 'opening' ? 'opening' : 'object';
    const h = was.type === 'opening' ? openingHeights(was) : null;
    const length = was.type === 'wall' && outline.length === 4 ? worldToMm(Math.hypot(outline[1].x - outline[0].x, outline[1].y - outline[0].y)) : 0;
    return [{
      id: was.id,
      kind,
      label,
      outline,
      openings: [],
      original: {
        widthMM: was.type === 'opening' ? openingWidthMM(was) : length,
        heightMM: h?.heightMM ?? was.heightMM ?? 0,
        sillMM: h?.sillMM,
      },
      changes: [],
      updates: {},
    }];
  });
}
