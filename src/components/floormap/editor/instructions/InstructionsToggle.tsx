import { StickyNote } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { useFloorMapStore } from '../../store';
import { setPlanInstructions } from '../phaseState';
import { useInstructionsShown } from './InstructionCallouts';

/**
 * The notes on and off with one icon beside the views (Carl 16 nov: "en enkel tydlig ikon som kan slå av och på
 * instruktioner"). Only there when the plan has a written instruction: with none, it would switch nothing. The same
 * setting as Visa → "Instruktioner i marginalen", so the plan, the wall view and 3D follow it.
 */
export function InstructionsToggle({ className }: { className?: string }) {
  const { t } = useTranslation();
  const shown = useInstructionsShown();
  const any = useFloorMapStore((s) => s.shapes.some((x) => !!x.notes?.trim() && (!s.currentPlanId || !x.planId || x.planId === s.currentPlanId)));
  if (!any) return null;
  const label = shown ? t('floormap.instructions.hide', 'Dölj instruktionerna') : t('floormap.instructions.show', 'Visa instruktionerna');
  return (
    <button
      type="button"
      onClick={() => setPlanInstructions(!shown)}
      aria-pressed={shown}
      aria-label={label}
      title={label}
      data-testid="instructions-toggle"
      className={cn(
        'inline-flex h-8 w-8 items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-1 focus-visible:ring-foreground/40',
        shown ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
        className,
      )}
    >
      <StickyNote className="h-4 w-4" strokeWidth={1.75} />
    </button>
  );
}
