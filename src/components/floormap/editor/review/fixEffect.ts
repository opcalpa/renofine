/**
 * What a Rätta did to the floor, said in its toast (Cowork varv 7, F704): merging two walls on
 * top of each other closed a small room the import had missed, and the floor grew 2,3 m² while the
 * toast only said "Väggarna är en vägg nu". A new room is named with its size, and a floor area
 * that changes more than straightening a wall could is said with before and after.
 *
 * Pure: two snapshots and a translator in, a sentence (or nothing) out.
 */
import type { FloorMapShape } from '../../types';
import { planAreas } from '../../utils/planAreas';

export interface FloorSnapshot {
  rooms: Map<string, { name: string; m2: number }>;
  floorM2: number;
}

/** Below this the floor only moved as much as a straightened wall moves it: nothing to say. */
const FLOOR_SAY_M2 = 0.3;

type Translate = (key: string, fallback: string, vars?: Record<string, unknown>) => string;

export function floorSnapshot(shapes: FloorMapShape[], planId: string | null): FloorSnapshot {
  const onPlan = (s: FloorMapShape) => !planId || !s.planId || s.planId === planId;
  return {
    rooms: new Map(
      shapes
        .filter((s) => s.type === 'room' && onPlan(s) && !s.metadata?.detached)
        .map((s) => [s.id, { name: s.name?.trim() ?? '', m2: s.area ?? 0 }])
    ),
    floorM2: planAreas(shapes, planId).floorM2,
  };
}

export function fixEffect(before: FloorSnapshot, after: FloorSnapshot, t: Translate, locale: string): string {
  const m2 = (v: number) => v.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const parts: string[] = [];
  const added = [...after.rooms].filter(([id, r]) => !before.rooms.has(id) && r.m2 > 0).map(([, r]) => r);
  if (added.length === 1) {
    parts.push(t('planReview.effectNewRoom', 'Väggarna slöt ett nytt rum, {{name}} på {{m2}} m².', { name: added[0].name, m2: m2(added[0].m2) }));
  } else if (added.length > 1) {
    parts.push(t('planReview.effectNewRooms', 'Väggarna slöt {{count}} nya rum.', { count: added.length }));
  }
  if (Math.abs(after.floorM2 - before.floorM2) >= FLOOR_SAY_M2) {
    parts.push(t('planReview.effectFloor', 'Golvytan {{from}} → {{to}} m².', { from: m2(before.floorM2), to: m2(after.floorM2) }));
  }
  return parts.join(' ');
}
