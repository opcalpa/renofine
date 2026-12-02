/**
 * "Rätta till" in the row for several selected and in the 3D menu (domen 1 dec): carries out tidyPlan one thing at a
 * time, so each sees where the one before it landed; one undo step; a toast says what it did and what it left.
 */
import { sceneShapes } from '../../3d/isolate';
import { useTranslation } from 'react-i18next';
import { Magnet } from 'lucide-react';
import { toast } from 'sonner';
import type { FloorMapShape } from '../../types';
import { useFloorMapStore } from '../../store';
import { execute } from '../core/commands';
import { beginGesture, endGesture, undo } from '../core/executor';
import { isUnifiedObjectShape, objectPlacement } from './objectModel';
import { objectSize, objectSizeUpdates } from './objectSize';
import { tidyPlan, TOL_MM } from './tidyUp';

interface Props {
  selected: FloorMapShape[];
  className: string;
  onDone?: () => void;
}

export function TidyUpButton({ selected, className, onDone }: Props) {
  const { t } = useTranslation();
  // The low, thin things first (a shelf), the frame last (the gables): the shelf is cut to the gables, never the other way.
  const ids = selected
    .filter((s) => isUnifiedObjectShape(s) && !s.locked)
    .sort((a, b) => (objectSize(a)?.height ?? 0) - (objectSize(b)?.height ?? 0))
    .map((s) => s.id);
  if (!ids.length) return null;
  const run = () => {
    const total = { closed: 0, turned: 0, cut: 0, rounded: 0, leftGaps: 0, changed: 0 };
    beginGesture('Rätta till');
    for (const id of ids) {
      const shapes = sceneShapes(useFloorMapStore.getState().shapes);
      const plan = tidyPlan([id], shapes);
      total.closed += plan.closed;
      total.turned += plan.turned;
      total.cut += plan.cut;
      total.rounded += plan.rounded;
      total.leftGaps += plan.leftGaps;
      for (const step of plan.steps) {
        const shape = shapes.find((s) => s.id === step.id);
        if (!shape) continue;
        total.changed++;
        const at = objectPlacement(shape);
        if (step.center || step.rotation !== undefined) {
          execute('object.moveTo', { id: step.id, center: step.center ?? at.center, rotation: step.rotation ?? at.rotation, wallRelative: shape.wallRelative ?? null });
        }
        if (step.size) {
          const now = useFloorMapStore.getState().shapes;
          const current = now.find((s) => s.id === step.id);
          const updates = current ? objectSizeUpdates(current, step.size, now, step.center ? { center: step.center } : {}) : null;
          if (updates) execute('shape.update', { id: step.id, updates });
        }
      }
    }
    endGesture();
    onDone?.();
    const parts = [
      total.closed && t('tidy.closed', '{{count}} glapp stängda', { count: total.closed }),
      total.cut && t('tidy.cut', '{{count}} skivor kapade', { count: total.cut }),
      total.turned && t('tidy.turned', '{{count}} vinklar rätade', { count: total.turned }),
      total.rounded && t('tidy.rounded', '{{count}} mått avrundade', { count: total.rounded }),
    ].filter(Boolean);
    const left = total.leftGaps ? t('tidy.left', '{{count}} glapp större än {{mm}} mm lämnade, de ser avsiktliga ut', { count: total.leftGaps, mm: TOL_MM }) : '';
    if (!total.changed) {
      toast(left || t('tidy.nothing', 'Allt låg redan rätt.'));
      return;
    }
    toast.success([parts.join(' · '), left].filter(Boolean).join('. '), { action: { label: t('common.undo', 'Ångra'), onClick: () => undo() } });
  };
  return (
    <button
      className={className}
      data-testid="tidy-up"
      title={t('tidy.title', 'Stänger glapp och överlapp under {{mm}} mm, rätar sneda vinklar och avrundar måtten. Ett Ångra tar tillbaka allt.', { mm: TOL_MM })}
      onClick={run}
    >
      <Magnet className="h-4 w-4" />
      {t('tidy.button', 'Rätta till')}
    </button>
  );
}
