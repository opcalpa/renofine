/**
 * A drawing from a folder import becomes a plan of its own that the planner reads when it is opened
 * (BACKLOG picture-trace-gpt-boxes-killinge-2026-10-19). Nothing is drawn here: the drawing goes
 * through "Ladda upp en ritning" like one picked by hand, so a broker's picture is read by
 * Renofine's own picture reader and a PDF by the line reader, and the person sees what was found
 * before anything lands. The rough AI sketch this replaces drew boxes in the wrong scale (Killinge).
 */
import { createPlanInDB } from '@/components/floormap/utils/plans';
import { isPdf, uploadDerived } from '@/components/floormap/utils/uploadPlanImage';
import type { FloorMapPlan } from '@/components/floormap/types';

/** The drawing is already in the project's files (`path`), or is uploaded from `file`. */
export async function createPlanToRead(
  projectId: string,
  planName: string,
  drawing: { name: string; path?: string; file?: File },
): Promise<FloorMapPlan | null> {
  const path = drawing.path ?? (drawing.file ? await uploadDerived(projectId, drawing.file) : null);
  if (!path) return null;
  return createPlanInDB(projectId, planName, {
    quiet: true,
    viewSettings: {
      cameraX: 0,
      cameraY: 0,
      zoom: 1,
      rotation: 0,
      mode: 'floor',
      pendingDrawing: { path, name: drawing.name, isPdf: isPdf({ name: drawing.name, type: drawing.file?.type }) },
    },
  });
}
