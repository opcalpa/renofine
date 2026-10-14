/**
 * Unit conversion boundary for the v2 editor.
 *
 * Persisted shape coordinates are in "world units" (canvas px at zoom 1),
 * where 1 world unit = 1 / pixelsPerMm millimeters. This matches what the
 * legacy editor writes, so both editors can coexist against the same rows.
 * All editor logic that reasons about real-world sizes goes through these
 * helpers; full mm-canonicalization happens when the legacy editor is
 * deleted (one migration, one flip of these functions).
 */

import { useFloorMapStore } from '../../store';
import { toast } from 'sonner';
import i18n from '@/i18n/config';

export function worldPerMm(): number {
  return useFloorMapStore.getState().scaleSettings.pixelsPerMm || 0.1;
}

export function mmToWorld(mm: number): number {
  return mm * worldPerMm();
}

export function worldToMm(world: number): number {
  return world / worldPerMm();
}

/** Format a world-unit distance as a rounded mm label, e.g. "2 400 mm". */
export function formatWorldAsMm(world: number): string {
  const mm = Math.round(worldToMm(world));
  return `${mm.toLocaleString('sv-SE')} mm`;
}

/** The longest length a home has: nothing in one is 200 m long. */
export const MAX_LENGTH_MM = 200_000;
/** The shortest length anyone builds. */
export const MIN_LENGTH_MM = 10;

/**
 * A typed length is used only when it is one a building can have; otherwise
 * the person hears why and nothing changes (Cowork F212: a stray 24 km cut
 * through a room, was saved, and zoom-to-fit hid everything).
 */
export function checkLengthMm(mm: number): boolean {
  if (Number.isFinite(mm) && mm >= MIN_LENGTH_MM && mm <= MAX_LENGTH_MM) return true;
  toast.error(
    mm > MAX_LENGTH_MM
      ? i18n.t('floormap.lengthTooLong', '{{value}} mm är längre än något i ett hem. Största mått är 200 m.', { value: Math.round(mm).toLocaleString('sv-SE') })
      : i18n.t('floormap.lengthTooShort', 'Mått under 10 mm går inte att bygga.')
  );
  return false;
}
