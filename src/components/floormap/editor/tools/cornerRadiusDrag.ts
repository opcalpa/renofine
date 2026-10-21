/**
 * The corner grip's drag (rounded-corners-on-polygons step 2): the further
 * into the bend, the rounder the corner. 10 mm steps, Cmd/Ctrl for 1 mm. The
 * readout says the radius as Väggdetaljer writes it.
 */

import i18n from '@/i18n/config';
import { useFloorMapStore } from '../../store';
import { execute } from '../core/commands';
import { useEditorUiStore, type Point } from '../state/uiStore';
import { CORNER_GRIP_GAP_PX, cornerRadiusChanges, radiusFromReach, wallCornerTargets } from '../geometry/wallCornerTargets';

export function dragCornerRadius(wallId: string, end: 'start' | 'end', world: Point, fine: boolean): void {
  const store = useFloorMapStore.getState();
  const zoom = store.viewState.zoom || 1;
  const target = wallCornerTargets(store.shapes, store.currentPlanId, wallId).find((c) => c.end === end);
  if (!target) return;
  const reach = (world.x - target.at.x) * target.bisector.x + (world.y - target.at.y) * target.bisector.y - CORNER_GRIP_GAP_PX / zoom;
  const raw = radiusFromReach(target, reach);
  const step = fine ? 1 : 10;
  const mm = Math.round(raw / step) * step;
  if (mm !== target.radiusMM) {
    execute('shapes.update', { label: i18n.t('wallCorner.undo', 'Runda hörn'), changes: cornerRadiusChanges(store.shapes, wallId, target, mm) });
  }
  const shown = wallCornerTargets(useFloorMapStore.getState().shapes, store.currentPlanId, wallId).find((c) => c.end === end)?.radiusMM ?? mm;
  useEditorUiStore
    .getState()
    .setDraft([], world, shown > 0 ? i18n.t('wallCorner.readout', 'Rundat hörn {{mm}} mm', { mm: shown.toLocaleString('sv-SE') }) : i18n.t('wallCorner.readoutSharp', 'Skarpt hörn'));
}
