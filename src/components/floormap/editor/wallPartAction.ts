/**
 * A change on one stretch of a long wall (the kitchen's piece, not the bathroom's): the wall is cut at
 * the stretch's ends and only that piece gets the change, one undo step for the cut and the change.
 * Rivs/Nytt did this first; thickness, height and type do the same (beslut 1 nov § 2), and the piece
 * stays its own wall because walls that differ are never joined again.
 */
import { v4 as uuidv4 } from 'uuid';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { transaction } from './core/commands';
import { commit } from './core/executor';
import { splitWallPatches, type WallSpan } from './geometry/wallSplit';

export function onWallPart(wallId: string, part: Pick<WallSpan, 'cut0' | 'cut1'>, label: string, change: (piece: FloorMapShape) => void): void {
  const shapes = useFloorMapStore.getState().shapes;
  const wall = shapes.find((s) => s.id === wallId);
  if (!wall) return;
  const pieceId = transaction(label, () => {
    const { patches, pieces } = splitWallPatches(wall, [part.cut0, part.cut1], shapes, uuidv4);
    if (patches.length) commit(label, patches);
    const piece = pieces.find((p) => Math.abs(p.t0 - Math.max(0, part.cut0)) < 1e-6) ?? pieces[0];
    const fresh = useFloorMapStore.getState().shapes.find((s) => s.id === piece.id);
    if (fresh) change(fresh);
    return piece.id;
  });
  useFloorMapStore.getState().setSelectedShapeIds([pieceId]);
}
