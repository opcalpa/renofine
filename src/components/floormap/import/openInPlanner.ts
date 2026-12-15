/** A folder let go on another page of the project, opened in the planner: sorted as if it had been dropped on the plan. */
import type { DroppedFile } from '@/lib/dropTree';
import { isDrawingFile, useDrawingHandoff } from '../editor/state/drawingHandoff';
import { openAdded } from './addedFiles';
import { useAddStore } from './addStore';
import { sayingSoWhenMany } from './sayingSoWhenMany';
import { onlyDrawings, sortAdded } from './sortAdded';

export async function openInPlanner(dropped: DroppedFile[]): Promise<void> {
  const files = (await openAdded(dropped)).files.filter(isDrawingFile);
  const { sorted } = await sayingSoWhenMany(files.length, () => sortAdded(files));
  if (onlyDrawings(sorted)) useDrawingHandoff.getState().hand(files.map((file) => ({ kind: 'file' as const, file, via: 'folder_drop' as const })));
  else if (sorted.length) useAddStore.getState().open(sorted);
}
