/**
 * The row of colours in the menu at the click, for an object and for a wall's face alike (En meny, tre vyer):
 * the colours already in the project first (so the same white is picked in every room), then the common ones.
 */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useFloorMapStore } from '../../store';
import { projectPaints } from '../../utils/projectPaints';
import { PAINT_PALETTES } from '../../utils/paintPalettes';
import { paintLabel, paintSpecOf, type PaintSpec } from '@/lib/paintColour';
import { cn } from '@/lib/utils';

const CHIPS = 8;

interface Props {
  /** The colour it has now (lowercase hex), ringed. */
  current: string | null;
  onPick: (hex: string | null, spec: PaintSpec | null) => void;
  testId?: string;
}

export function PaintSwatches({ current, onPick, testId = 'appearance-swatch' }: Props) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const swatches = useMemo(() => {
    const own = projectPaints(shapes, 4).map((p) => ({ hex: p.hex ?? null, spec: paintSpecOf(p), name: paintLabel(p) ?? '', own: true }));
    const common = PAINT_PALETTES[0].chips
      .filter((c) => !own.some((o) => o.hex?.toLowerCase() === c.hex.toLowerCase()))
      .map((c) => ({ hex: c.hex, spec: null, name: t(c.labelKey, c.fallback), own: false }));
    return [...own, ...common].slice(0, CHIPS);
  }, [shapes, t]);

  return (
    <div className="flex flex-wrap gap-1.5 px-1">
      {swatches.map((c) => {
        const on = !!c.hex && current === c.hex.toLowerCase();
        return (
          <button
            key={`${c.hex}|${c.name}`}
            type="button"
            title={c.name}
            aria-label={c.name}
            aria-pressed={on}
            data-testid={testId}
            // The project's own colours are named by the user, in their language.
            data-user-named={c.own ? 'true' : undefined}
            onClick={() => onPick(c.hex, c.spec)}
            className={cn('h-6 w-6 rounded-full border border-black/15 transition-transform hover:scale-110', on && 'ring-2 ring-primary ring-offset-1')}
            style={{ backgroundColor: c.hex ?? '#f3f4f6' }}
          />
        );
      })}
    </div>
  );
}
