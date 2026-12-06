/**
 * The row of colours in the menu at the click, for an object and for a wall's face alike (En meny, tre vyer):
 * the colours already in the project first (so the same white is picked in every room), then the common ones, and last
 * "⋯", which opens Detaljer with every colour and code (dom 6 dec: the colour is one row, never a block or a fold).
 * A wall is offered the light ones only: the drawing colours (terracotta, blue) have no source to stand on.
 */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useFloorMapStore } from '../../store';
import { projectPaints } from '../../utils/projectPaints';
import { PAINT_PALETTES } from '../../utils/paintPalettes';
import { paintLabel, paintSpecOf, type PaintSpec } from '@/lib/paintColour';
import { cn } from '@/lib/utils';

const CHIPS = 6;
/** The light common colours a wall is offered, until the white list with sources (kulörlistan) is chosen. */
const WALL_CHIPS = 4;

interface Props {
  /** The colour it has now (lowercase hex), ringed. */
  current: string | null;
  onPick: (hex: string | null, spec: PaintSpec | null) => void;
  testId?: string;
  /** A wall's face: only the light common colours. */
  wall?: boolean;
  /** Opens Detaljer, where every colour and code is: drawn as a last "⋯" chip. */
  onMore?: () => void;
}

export function PaintSwatches({ current, onPick, testId = 'appearance-swatch', wall = false, onMore }: Props) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const swatches = useMemo(() => {
    const own = projectPaints(shapes, 4).map((p) => ({ hex: p.hex ?? null, spec: paintSpecOf(p), name: paintLabel(p) ?? '', own: true }));
    const common = (wall ? PAINT_PALETTES[0].chips.slice(0, WALL_CHIPS) : PAINT_PALETTES[0].chips)
      .filter((c) => !own.some((o) => o.hex?.toLowerCase() === c.hex.toLowerCase()))
      .map((c) => ({ hex: c.hex, spec: null, name: t(c.labelKey, c.fallback), own: false }));
    return [...own, ...common].slice(0, CHIPS);
  }, [shapes, t, wall]);

  return (
    <div className="flex flex-wrap items-center gap-1.5 px-1">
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
      {onMore && (
        <button
          type="button"
          title={t('floormap.appearance.more', 'Fler kulörer, koder och val (Detaljer)')}
          aria-label={t('floormap.appearance.more', 'Fler kulörer, koder och val (Detaljer)')}
          data-testid={`${testId}-more`}
          onClick={onMore}
          className="flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-gray-300 text-xs leading-none text-gray-500 hover:bg-gray-50"
        >
          ⋯
        </button>
      )}
    </div>
  );
}
