/**
 * Picking a sort or a model by its picture (Carl 16 dec: "mer browser och search friendly"): the library's own card, a
 * drawing above a name, three to a row. A picture tells two spotlights apart where two words do not.
 */
import { cn } from '@/lib/utils';
import { ObjectPreview } from '../objectLibrary/ObjectLibraryPanel';
import type { UnifiedObjectDefinition } from '../objectLibrary/types';

export interface ObjectTile {
  def: UnifiedObjectDefinition;
  label: string;
}

interface Props {
  tiles: ObjectTile[];
  /** The tile shown as chosen: a definition id. */
  value: string | null;
  onPick: (defId: string) => void;
  disabled?: boolean;
  /** Plan for sorts (what it is from above), the front for models (how it hangs or stands). */
  view?: 'floorplan' | 'elevation';
  testPrefix: string;
  label?: string;
}

export function ObjectTiles({ tiles, value, onPick, disabled, view = 'floorplan', testPrefix, label }: Props) {
  return (
    <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label={label}>
      {tiles.map(({ def, label: name }) => {
        const on = value === def.id;
        return (
          <button
            key={def.id}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            title={name}
            onClick={() => !on && onPick(def.id)}
            data-testid={`${testPrefix}-${def.id}`}
            className={cn(
              'flex min-w-0 flex-col items-center gap-1 rounded-lg border px-0.5 pb-1.5 pt-2 transition-colors disabled:opacity-50',
              on ? 'border-primary bg-primary/5' : 'border-transparent hover:border-gray-200 hover:bg-gray-50',
            )}
          >
            <span className="h-9 w-9">
              <ObjectPreview definition={def} viewMode={view} isSelected={on} />
            </span>
            <span className={cn('w-full text-center text-[11px] leading-tight line-clamp-2 hyphens-auto [overflow-wrap:anywhere]', on ? 'text-gray-900' : 'text-gray-600')}>
              {name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
