/**
 * After a hand-drawn wall chain: each doorway-wide gap at its free ends becomes a room boundary when that parts
 * a room in two (geometry/doorwayGaps.ts). A boundary that closes no new room is taken back at once. One Ångra step,
 * and a line that says what happened, with a button that makes it one room again.
 */
import { toast } from 'sonner';
import i18n from '@/i18n/config';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { execute } from './core/commands';
import { transaction } from './core/executor';
import { doorwayGaps } from './geometry/doorwayGaps';

const t = (key: string, fallback: string, opts?: Record<string, unknown>) => i18n.t(key, fallback, opts) as string;

const roomCount = () => {
  const { shapes, currentPlanId } = useFloorMapStore.getState();
  return shapes.filter((s) => s.type === 'room' && !s.metadata?.detached && (!currentPlanId || !s.planId || s.planId === currentPlanId)).length;
};

export function closeDoorways(drawn: FloorMapShape[]): void {
  if (!drawn.length) return;
  const { shapes, currentPlanId } = useFloorMapStore.getState();
  const walls = shapes.filter((s) => s.type === 'wall' && (!currentPlanId || !s.planId || s.planId === currentPlanId));
  const gaps = doorwayGaps(drawn, walls);
  if (!gaps.length) return;
  const kept: number[] = [];
  const keptIds: string[] = [];
  transaction(t('floormap.doorway.step', 'Öppning delar rummet'), () => {
    for (const g of gaps) {
      const before = roomCount();
      const made = execute('wall.draw', { points: [g.from, g.to], wallKind: 'boundary' }) as FloorMapShape[];
      if (roomCount() > before) {
        kept.push(g.widthMm);
        keptIds.push(...made.map((w) => w.id));
      }
      else if (made.length) execute('shape.delete', { ids: made.map((w) => w.id), confirmed: true });
    }
  });
  if (!kept.length) return;
  // The button takes exactly these boundaries away, whatever was done after (naming the new room is a step too).
  const oneRoom = () => {
    const left = useFloorMapStore.getState().shapes.filter((s) => keptIds.includes(s.id)).map((s) => s.id);
    if (left.length) execute('shape.delete', { ids: left, confirmed: true });
  };
  toast.success(
    t('floormap.doorway.done', 'Väggen lämnar en öppning på {{width}} mm, så rummet delas i två där.', { width: kept[0].toLocaleString('sv-SE') }),
    {
      description: t('floormap.doorway.doneHint', 'En duschvägg eller halvvägg ska inte dela rummet: gör det till ett rum.'),
      action: { label: t('floormap.doorway.oneRoom', 'Gör det till ett rum'), onClick: oneRoom },
      // Blind review 20 okt: missed three times at 8 s.
      duration: 20000,
    }
  );
}
