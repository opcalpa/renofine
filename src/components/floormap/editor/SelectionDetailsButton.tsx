/**
 * The selection row's details button (F119, user test 14 Oct: Väggdetaljer
 * opened only on a double-click, and nothing said so). One button for every
 * kind of selection, named after the panel it opens, hidden while that panel
 * is already open for it.
 */

import { Maximize2, PanelRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { useEditorUiStore } from './state/uiStore';
import { isSizedObject } from './objects/objectSize';
import { useFloorMapStore } from '../store';
import { useFurnitureFocus } from '../furniture/focusStore';
import { detailsKindOf, editTogether, openDetailsFor } from '../details/openDetails';
import { faceRoomAt } from '../3d/wallFace';

const CLASS =
  'flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900';

/** `iconOnly`: the panel icon alone, its name on hover (a wall's row, Carl 16 dec). */
export function SelectionDetailsButton({ selected, iconOnly = false }: { selected: FloorMapShape[]; iconOnly?: boolean }) {
  const { t } = useTranslation();
  const objectId = useEditorUiStore((s) => s.objectDetailsId);
  const wallId = useEditorUiStore((s) => s.wallDetailsId);
  const roomId = useEditorUiStore((s) => s.roomPanelId);
  const openingId = useEditorUiStore((s) => s.openingDetailsId);
  const multiOpen = useEditorUiStore((s) => s.multiDetailsOpen);
  const ui = useEditorUiStore.getState;

  let target: { label: string; title: string; open: () => void; testId: string } | null = null;
  // Which panel: the one rule every way in shares (details/openDetails.ts). A wall opens on the face last clicked.
  const open = (id: string) => () => {
    const face = ui().wallFace;
    const st = useFloorMapStore.getState();
    const wall = face?.wallId === id ? st.shapes.find((s) => s.id === id) : undefined;
    const at = wall && face ? faceRoomAt(wall, face.side, face.t, st.shapes, st.currentPlanId) : null;
    openDetailsFor(id, face?.wallId === id ? { side: face.side, roomId: at?.roomId ?? at?.room?.id ?? null } : {});
  };
  if (selected.length === 1) {
    const shape = selected[0];
    const kind = detailsKindOf(shape);
    const shown = { object: objectId, wall: wallId, room: roomId, opening: openingId };
    const titles = {
      object: t('objectDetails.open', 'Visa detaljer (dubbelklick)'),
      wall: t('floormap.selection.wallDetailsTitle', 'Tjocklek, sort (t.ex. glasvägg) och ytan på varje sida. Dubbelklick på väggen öppnar samma.'),
      room: t('floormap.selection.roomDetailsTitle', 'Golvet, golvlist och zoner i rummet. Dubbelklick på golvet öppnar samma.'),
      opening: t('floormap.selection.openingDetailsTitle', 'Bredd, höjd, karm och åt vilket håll den öppnar. Dubbelklick öppnar samma.'),
    };
    if (kind && shown[kind] !== shape.id) {
      target = { label: t('objectDetails.openShort', 'Detaljer'), title: titles[kind], open: open(shape.id), testId: `open-${kind}-details` };
    }
  } else if (selected.length > 1 && !multiOpen && editTogether(selected)) {
    target = {
      label: t('floormap.selection.multiDetails', 'Detaljer för alla {{count}}', { count: selected.length }),
      title: t('floormap.selection.multiDetailsTitle', 'Ändra alla på en gång: det du ställer in gäller varenda en.'),
      open: open(selected[0].id),
      testId: 'open-multi-details',
    };
  }
  // A whole group of objects (a nightstand of boards): open it on its own, straight from the row (blind review 26 nov).
  const groupId = selected.length > 1 ? selected[0].groupId : undefined;
  const groupSize = useFloorMapStore((st) => (groupId ? st.shapes.filter((x) => x.groupId === groupId).length : 0));
  const wholeGroup = !!groupId && selected.every((x) => x.groupId === groupId && isSizedObject(x)) && groupSize === selected.length;
  if (!target && !wholeGroup) return null;
  return (
    <>
      {wholeGroup && groupId && (
        <button
          className={CLASS}
          onClick={() => useFurnitureFocus.getState().open(groupId)}
          title={t('furniture.openHelp', 'Framifrån, från sidan och ovanifrån, med mått. Rummet syns grått runt om.')}
          data-testid="selection-open-focus"
        >
          <Maximize2 className="h-4 w-4" />
          {t('furniture.open', 'Rita möbeln för sig')}
        </button>
      )}
      {target && (
        <button
          className={CLASS}
          onClick={target.open}
          title={iconOnly ? `${target.label}: ${target.title}` : target.title}
          aria-label={iconOnly ? target.label : undefined}
          data-testid={target.testId}
        >
          <PanelRight className="h-4 w-4" />
          {!iconOnly && target.label}
        </button>
      )}
    </>
  );
}
