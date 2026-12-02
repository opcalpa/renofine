/**
 * Changing an object's look, the same from Detaljer and from the menu at the click in 3D (vyn är en vinkel, 30 nov;
 * Utseende först, 2 dec). One place, so the kitchen fronts that follow a colour and a board's usual thickness
 * for its material behave alike wherever the change is made.
 */
import type { TFunction } from 'i18next';
import { toast } from 'sonner';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { transaction } from '../editor/core/executor';
import { objectColor } from '../editor/objects/objectModel';
import { objectSize, objectSizeUpdates } from '../editor/objects/objectSize';
import { BOARD_THICKNESSES, boardMountOf, isBoardId, sizeForBoard } from '../objectLibrary/boards';
import { isSlabMaterial } from '../canvas/utils/slabMaterials';
import { updateRoomItemFinishForShape } from './roomItemLink';
import { paintFollowers } from './siblings';
import { paintFromLegacy, paintLabel, paintSpecOf, samePaint, type PaintSpec } from '@/lib/paintColour';

/** The paint record an object carries; older objects carry only the free-text "Kulör/finish", read as the code. */
export function objectPaint(shape: FloorMapShape): PaintSpec | null {
  return (
    paintSpecOf(paintFromLegacy(null, shape.metadata?.paint as PaintSpec | undefined)) ??
    (typeof shape.metadata?.finishColor === 'string' ? paintSpecOf(paintFromLegacy(shape.metadata.finishColor)) : null)
  );
}

/**
 * Paint one object (and what shares its paint code) as one undo step. finishColor stays the one-line instruction
 * the wall view, labels and room_items read. Returns false when nothing changed.
 */
export function applyObjectPaint(shape: FloorMapShape, hex: string | null, spec: PaintSpec | null, t: TFunction): boolean {
  const color = objectColor(shape);
  const paint = objectPaint(shape);
  if (color === hex && samePaint(paint, spec)) return false;
  const finishColor = paintLabel(spec) ?? undefined;
  const followers = paintFollowers(shape, useFloorMapStore.getState().shapes, { hex: color, paint }, spec);
  transaction(t('siblings.paintLabel', 'Kulör'), () => {
    for (const s of [shape, ...followers]) {
      execute('shape.update', {
        id: s.id,
        updates: { color: hex ?? 'transparent', metadata: { ...s.metadata, paint: spec ?? undefined, finishColor } },
      });
      if ((s.metadata?.finishColor ?? undefined) !== finishColor) {
        void updateRoomItemFinishForShape(s.id, finishColor ?? '').catch(() => undefined);
      }
    }
  });
  if (followers.length > 0) {
    toast.success(t('siblings.paintFollowed', 'Samma kulör på {{count}} till i rummet', { count: followers.length }));
  }
  return true;
}

/** A box's material; a board's comes with its usual thickness for that material (edited after, if need be). */
export function applyObjectMaterial(shape: FloorMapShape, material: string): void {
  if (!isBoardId(shape.metadata?.unifiedObjectId as string | undefined)) {
    execute('shape.update', { id: shape.id, updates: { metadata: { ...shape.metadata, material } } });
    return;
  }
  const size = objectSize(shape);
  if (!size) return;
  const dims = { width: size.width, depth: size.depth ?? 0, height: size.height ?? 0, bottom: size.bottom ?? 0 };
  const mount = boardMountOf(shape, dims);
  const thick = isSlabMaterial(material) ? BOARD_THICKNESSES[material][0] : null;
  const updates = thick ? objectSizeUpdates(shape, sizeForBoard(mount, { thicknessMM: thick }), useFloorMapStore.getState().shapes) ?? {} : {};
  execute('shape.update', { id: shape.id, updates: { ...updates, metadata: { ...shape.metadata, ...updates.metadata, material } } });
}
