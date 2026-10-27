/**
 * Editor HUD — small DOM overlays on top of the canvas: a chip while any image
 * on the plan is locked (a trace-over underlay), with one click to unlock.
 */

import { useMemo } from 'react';
import { LockOpen } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useFloorMapStore } from '../store';
import { execute } from './core/commands';

export const EditorHud = ({ isReadOnly }: { isReadOnly?: boolean }) => {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const currentPlanId = useFloorMapStore((s) => s.currentPlanId);

  const planImages = useMemo(
    () =>
      shapes.filter(
        (s) => s.type === 'image' && (s.planId === currentPlanId || !s.planId)
      ),
    [shapes, currentPlanId]
  );

  // A hidden picture is not in the way: nothing to unlock on screen (blind review 27 okt).
  const lockedImages = useMemo(() => planImages.filter((s) => s.locked && !s.hidden), [planImages]);

  const unlockImages = () => {
    for (const image of lockedImages) {
      execute('shape.update', { id: image.id, updates: { locked: false } });
    }
    toast.success(t('floormap.imageUnlocked', 'Bilden är upplåst och kan flyttas igen.'));
  };

  return (
    <>
      {/* Unlock chip while any image on the plan is locked: above the zoom cluster, left of the Renaida
          bubble in the corner (blind review 19 okt: the bubble covered "bild") */}
      {!isReadOnly && lockedImages.length > 0 && (
        <div className="absolute bottom-16 right-[calc(var(--rf-panel-w,0px)+6rem)] z-20">
          <Button variant="secondary" size="sm" className="shadow-md" onClick={unlockImages}>
            <LockOpen className="h-4 w-4 mr-1.5" />
            {t('floormap.unlockImage', 'Lås upp bild')}
            {lockedImages.length > 1 ? ` (${lockedImages.length})` : ''}
          </Button>
        </div>
      )}
    </>
  );
};
