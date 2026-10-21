/**
 * Fridge, freezer and full-height doors in Objektdetaljer
 * (kitchen-integrated-appliances-facit, Carl's principles b and c):
 *
 * - "Utförande": the standard makes as chips, never a typed height: half 850
 *   under the worktop, full 1 850 with a top cabinet over it, full 2 000;
 *   integrated 600 deep behind the kitchen's fronts or free-standing 650 deep.
 * - "Gångjärn": which side the door hangs on, seen from the front. Dashed in
 *   the plan, the handle on the other side in the wall view, and written to
 *   the room's list so it is not mounted the wrong way round.
 */

import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { getObjectDef, objectGrammarContext } from '../editor/objects/objectModel';
import { objectSize, objectSizeUpdates } from '../editor/objects/objectSize';
import {
  COLD_DEPTH,
  COLD_HEIGHTS,
  DEFAULT_HINGE,
  coldHeightOf,
  hingeIsChoice,
  isColdSpec,
  type ColdHeight,
} from '../objectLibrary/grammar/applianceRules';
import { HINGES, type Hinge } from '../objectLibrary/grammar/types';
import { updateRoomItemDetailForShape } from '../utils/roomItemLink';
import { Choice, Row } from './panelParts';

interface RowProps {
  shape: FloorMapShape;
  disabled: boolean;
  open: boolean;
  onToggle: (id: string) => void;
}

const mm = (v: number) => v.toLocaleString('sv-SE');

export function ColdMakeRow({ shape, disabled, open, onToggle }: RowProps) {
  const { t } = useTranslation();
  const def = getObjectDef(shape);
  const size = objectSize(shape);
  if (!isColdSpec(def?.grammar) || !size) return null;
  const height = coldHeightOf(size.height ?? def!.dimensions.height);
  const integrated = objectGrammarContext(shape).integrated ?? false;
  const mount = integrated ? 'integrated' : 'freestanding';

  const apply = (next: { height?: ColdHeight; integrated?: boolean }) => {
    const fresh = useFloorMapStore.getState().shapes.find((s) => s.id === shape.id);
    if (!fresh) return;
    const isIntegrated = next.integrated ?? integrated;
    const sized = objectSizeUpdates(
      fresh,
      {
        height: COLD_HEIGHTS[next.height ?? height],
        depth: isIntegrated ? COLD_DEPTH.integrated : COLD_DEPTH.freestanding,
      },
      useFloorMapStore.getState().shapes,
    ) ?? {};
    execute('shape.update', {
      id: shape.id,
      updates: { ...sized, metadata: { ...fresh.metadata, ...sized.metadata, integrated: isIntegrated } },
    });
  };

  const heightLabel = (k: ColdHeight) => t(`appliance.heights.${k}`, { half: 'Halv 850, under bänk', full: 'Hel 1 850, toppskåp över', tall: 'Hel 2 000' }[k]);
  const mountLabel = (k: 'integrated' | 'freestanding') =>
    t(`appliance.mounts.${k}`, { integrated: 'Integrerad, 600 djup', freestanding: 'Fristående, 650 djup' }[k]);

  return (
    <Row
      id="object-cold"
      label={t('appliance.make', 'Utförande')}
      value={`${heightLabel(height)} · ${mountLabel(mount).toLowerCase()}`}
      open={open}
      onToggle={onToggle}
    >
      <p className="text-[11px] text-gray-500">
        {t('appliance.makeHint', 'Standardmåtten. Egna mått skriver du under Mått.')}
      </p>
      <Choice
        label={t('appliance.height', 'Höjd')}
        options={(['half', 'full', 'tall'] as ColdHeight[]).map((k) => ({ value: k, label: heightLabel(k) }))}
        value={height}
        onPick={(k) => apply({ height: k })}
        disabled={disabled}
        testPrefix="appliance-height"
      />
      <Choice
        label={t('appliance.mount', 'Inbyggnad')}
        options={(['integrated', 'freestanding'] as const).map((k) => ({ value: k, label: mountLabel(k) }))}
        value={mount}
        onPick={(k) => apply({ integrated: k === 'integrated' })}
        disabled={disabled}
        testPrefix="appliance-mount"
      />
      <p className="mt-2 text-[11px] text-gray-500">
        {integrated
          ? t('appliance.integratedHint', 'Bakom köksluckor, i liv med skåpen.')
          : t('appliance.freestandingHint', 'Egen vit låda som sticker ut {{mm}} mm förbi skåpraden.', { mm: mm(COLD_DEPTH.freestanding - COLD_DEPTH.integrated) })}
      </p>
    </Row>
  );
}

export function HingeRow({ shape, disabled, open, onToggle }: RowProps) {
  const { t } = useTranslation();
  const def = getObjectDef(shape);
  const size = objectSize(shape);
  if (!size || !hingeIsChoice(def?.grammar, size.width, size.height ?? 0, size.bottom ?? 0)) return null;
  const set = objectGrammarContext(shape).hinge;
  const label = (h: Hinge) => t(`appliance.hinges.${h}`, h === 'left' ? 'Vänster' : 'Höger');

  const pick = (hinge: Hinge) => {
    execute('shape.update', { id: shape.id, updates: { metadata: { ...shape.metadata, hinge } } });
    void updateRoomItemDetailForShape(shape.id, 'hinge', hinge).catch((err: unknown) => {
      console.error('Failed to write the hinge to the room item:', err);
      toast.error(t('roomItems.saveError', 'Kunde inte spara objektet'));
    });
  };

  return (
    <Row
      id="object-hinge"
      label={t('appliance.hinge', 'Gångjärn')}
      value={set ? label(set) : t('appliance.hingeUnset', 'inte valt ({{side}} ritas)', { side: label(DEFAULT_HINGE).toLowerCase() })}
      unset={!set}
      open={open}
      onToggle={onToggle}
    >
      <p className="text-[11px] text-gray-500">
        {t('appliance.hingeHint', 'Sidan dörren hänger på, sett framifrån. Svängen ritas streckad i planen och sidan står i rummets lista, så dörren monteras rätt.')}
      </p>
      <Choice
        label={t('appliance.hingeSide', 'Dörren hänger på')}
        options={HINGES.map((h) => ({ value: h, label: label(h) }))}
        value={set ?? null}
        onPick={pick}
        disabled={disabled}
        testPrefix="appliance-hinge"
      />
    </Row>
  );
}
