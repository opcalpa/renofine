/**
 * Picking a sort or a model by its picture (Carl 16 dec: "mer browser och search friendly", "preview designs ... snyggare
 * och mer proffsigt visuella"). Drawn the architect's way: hairlines on a soft card, a lamp under its ceiling and a chair
 * on its floor, a short hatch on the far side of the line. Models in one row share a scale when their sizes are near, so
 * a bar stool stands taller than the chair beside it; a downlight next to a track keeps its own scale.
 */
import { cn } from '@/lib/utils';
import { GrammarSvg, OBJECT_STYLE, elevationPrims, planPrims, type GrammarContext } from '../objectLibrary/grammar';
import { ObjectPreview } from '../objectLibrary/ObjectLibraryPanel';
import type { UnifiedObjectDefinition } from '../objectLibrary/types';

export interface ObjectTile {
  /** Unique in the row: the definition's id, or a model's when two models share one. */
  id: string;
  def: UnifiedObjectDefinition;
  label: string;
  /** How this tile's thing is drawn when not the card's own (a puck's spots, a round seat). */
  ctx?: Partial<GrammarContext>;
  /** Its plan size when not the card's own, mm. */
  sizeMM?: { width: number; depth: number };
  /** Its height when not the card's own, mm. */
  heightMM?: number;
}

interface Props {
  tiles: ObjectTile[];
  /** The tile shown as chosen: its id. */
  value: string | null;
  onPick: (id: string) => void;
  disabled?: boolean;
  /** Plan for sorts (what it is from above), the front for models (how it hangs or stands). */
  view?: 'floorplan' | 'elevation';
  testPrefix: string;
  label?: string;
}

/** Sizes within this ratio share one scale; further apart each is drawn to fill its card. */
const SHARED_SCALE_RATIO = 4;
const CARD_ASPECT = 4 / 3;
/**
 * The least a card shows, mm high, by what the thing meets: a Ø 80 downlight is a small thing under a wide ceiling, never
 * a bar across the card. Furniture fills its card.
 */
const MIN_FRAME_MM: Record<Ground, number> = { ceiling: 360, floor: 0, none: 0 };

type Ground = 'ceiling' | 'floor' | 'none';

const groundOf = (def: UnifiedObjectDefinition, view: 'floorplan' | 'elevation'): Ground => {
  if (view !== 'elevation') return 'none';
  if (def.wallBehavior.mount === 'ceiling') return 'ceiling';
  return def.wallBehavior.defaultElevationMM === 0 ? 'floor' : 'none';
};

function sizeOf(tile: ObjectTile, view: 'floorplan' | 'elevation') {
  const width = tile.sizeMM?.width ?? tile.def.dimensions.width;
  const depth = tile.sizeMM?.depth ?? tile.def.dimensions.depth;
  return { w: width, h: view === 'elevation' ? tile.heightMM ?? tile.def.dimensions.height : depth };
}

/** The ceiling or floor as a line across the card with a short hatch on the far side, as a section draws it. */
function GroundLine({ x0, width, y, side, step }: { x0: number; width: number; y: number; side: -1 | 1; step: number }) {
  const ticks: string[] = [];
  for (let x = x0 + step / 2; x < x0 + width; x += step) ticks.push(`M${x},${y} l${step * 0.6},${side * step * 0.6}`);
  return (
    <g stroke={OBJECT_STYLE.ink} vectorEffect="non-scaling-stroke">
      <path d={`M${x0},${y} H${x0 + width}`} strokeWidth={1} strokeOpacity={0.55} vectorEffect="non-scaling-stroke" />
      <path d={ticks.join(' ')} strokeWidth={0.75} strokeOpacity={0.25} vectorEffect="non-scaling-stroke" />
    </g>
  );
}

function TileDrawing({ tile, view, frame, on }: { tile: ObjectTile; view: 'floorplan' | 'elevation'; frame: number | null; on: boolean }) {
  const { def } = tile;
  if (!def.grammar) return <ObjectPreview definition={def} viewMode={view} isSelected={on} />;
  const { w, h } = sizeOf(tile, view);
  const ctx: GrammarContext = { bottomMM: def.wallBehavior.defaultElevationMM, ...tile.ctx };
  const prims = view === 'elevation' ? elevationPrims(def.grammar, { w, d: h }, ctx) : planPrims(def.grammar, { w, d: h }, ctx);
  const ground = groundOf(def, view);
  // A card-shaped frame round the thing, with air on the side away from its ceiling or floor.
  const S = Math.max(frame ?? Math.max(w / CARD_ASPECT, h) * (ground === 'none' ? 1.25 : 1.45), MIN_FRAME_MM[ground]);
  const W = S * CARD_ASPECT;
  const x0 = w / 2 - W / 2;
  const y0 = ground === 'ceiling' ? -S * 0.16 : ground === 'floor' ? h + S * 0.16 - S : h / 2 - S / 2;
  const step = S / 9;
  return (
    <GrammarSvg prims={prims} w={w} h={h} viewBox={`${x0} ${y0} ${W} ${S}`} className="h-full w-full">
      {ground === 'ceiling' && <GroundLine x0={x0} width={W} y={0} side={-1} step={step} />}
      {ground === 'floor' && <GroundLine x0={x0} width={W} y={h} side={1} step={step} />}
    </GrammarSvg>
  );
}

export function ObjectTiles({ tiles, value, onPick, disabled, view = 'floorplan', testPrefix, label }: Props) {
  // One scale for the row when the things are near in size (and all meet the same ground).
  const sizes = tiles.map((tile) => sizeOf(tile, view));
  const span = (k: 'w' | 'h') => Math.max(...sizes.map((s) => s[k])) / Math.max(1, Math.min(...sizes.map((s) => s[k])));
  const sameGround = new Set(tiles.map((tile) => groundOf(tile.def, view))).size === 1;
  const shared = view === 'elevation' && sameGround && tiles.length > 1 && span('w') <= SHARED_SCALE_RATIO && span('h') <= SHARED_SCALE_RATIO;
  const frame = shared ? Math.max(...sizes.map((s) => Math.max(s.w / CARD_ASPECT, s.h))) * 1.45 : null;

  return (
    <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label={label}>
      {tiles.map((tile) => {
        const on = value === tile.id;
        return (
          <button
            key={tile.id}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            title={tile.label}
            onClick={() => !on && onPick(tile.id)}
            data-testid={`${testPrefix}-${tile.id}`}
            className={cn(
              'group flex min-w-0 flex-col gap-1 rounded-lg border p-1 text-left transition-colors disabled:opacity-50',
              on ? 'border-primary/60 bg-primary/[0.04]' : 'border-gray-100 hover:border-gray-300',
            )}
          >
            <span className={cn('block aspect-[4/3] w-full overflow-hidden rounded-md', on ? 'bg-white' : 'bg-gray-50 group-hover:bg-white')}>
              <TileDrawing tile={tile} view={view} frame={frame} on={on} />
            </span>
            <span className={cn('w-full px-0.5 text-center text-[11px] leading-tight line-clamp-2 hyphens-auto [overflow-wrap:anywhere]', on ? 'font-medium text-gray-900' : 'text-gray-600')}>
              {tile.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
