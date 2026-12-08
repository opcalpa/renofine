/**
 * The selection row's details button (F119, user test 14 Oct: Väggdetaljer
 * opened only on a double-click, and nothing said so). One button for every
 * kind of selection, named after the panel it opens, hidden while that panel
 * is already open for it.
 */

import { Maximize2, PanelRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { isPhaseable } from './phase';
import { useEditorUiStore } from './state/uiStore';
import { getObjectDef } from './objects/objectModel';
import { isSizedObject } from './objects/objectSize';
import { useFloorMapStore } from '../store';
import { useFurnitureFocus } from '../furniture/focusStore';

const CLASS =
  'flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900';

export function SelectionDetailsButton({ selected }: { selected: FloorMapShape[] }) {
  const { t } = useTranslation();
  const objectId = useEditorUiStore((s) => s.objectDetailsId);
  const wallId = useEditorUiStore((s) => s.wallDetailsId);
  const roomId = useEditorUiStore((s) => s.roomPanelId);
  const openingId = useEditorUiStore((s) => s.openingDetailsId);
  const multiOpen = useEditorUiStore((s) => s.multiDetailsOpen);
  const ui = useEditorUiStore.getState;

  let target: { label: string; title: string; open: () => void; testId: string } | null = null;
  if (selected.length === 1) {
    const shape = selected[0];
    if (getObjectDef(shape) && objectId !== shape.id) {
      target = {
        label: t('objectDetails.openShort', 'Detaljer'),
        title: t('objectDetails.open', 'Visa detaljer (dubbelklick)'),
        open: () => ui().setObjectDetailsId(shape.id),
        testId: 'open-object-details',
      };
    } else if (shape.type === 'wall' && wallId !== shape.id) {
      target = {
        label: t('objectDetails.openShort', 'Detaljer'),
        title: t('floormap.selection.wallDetailsTitle', 'Tjocklek, sort (t.ex. glasvägg) och ytan på varje sida. Dubbelklick på väggen öppnar samma.'),
        open: () => ui().setWallDetailsId(shape.id),
        testId: 'open-wall-details',
      };
    } else if (shape.type === 'room' && roomId !== shape.id) {
      target = {
        label: t('objectDetails.openShort', 'Detaljer'),
        title: t('floormap.selection.roomDetailsTitle', 'Golvet, golvlist och zoner i rummet. Dubbelklick på golvet öppnar samma.'),
        open: () => ui().setRoomPanelId(shape.id),
        testId: 'open-room-details',
      };
    } else if (shape.type === 'opening' && openingId !== shape.id) {
      target = {
        label: t('objectDetails.openShort', 'Detaljer'),
        title: t('floormap.selection.openingDetailsTitle', 'Bredd, höjd, karm och åt vilket håll den öppnar. Dubbelklick öppnar samma.'),
        open: () => ui().setOpeningDetailsId(shape.id),
        testId: 'open-opening-details',
      };
    }
  } else if (selected.length > 1 && !multiOpen) {
    const allWalls = selected.every((s) => s.type === 'wall');
    const allObjects = selected.every((s) => isSizedObject(s));
    const allRooms = selected.every((s) => s.type === 'room');
    // A wall with its door, a cabinet with its wall: they share their phase (Fas). Rooms share their skirting.
    if (allWalls || allObjects || allRooms || selected.every(isPhaseable)) {
      target = {
        label: t('floormap.selection.multiDetails', 'Detaljer för alla {{count}}', { count: selected.length }),
        title: t('floormap.selection.multiDetailsTitle', 'Ändra alla på en gång: det du ställer in gäller varenda en.'),
        open: () => ui().setMultiDetailsOpen(true),
        testId: 'open-multi-details',
      };
    }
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
        <button className={CLASS} onClick={target.open} title={target.title} data-testid={target.testId}>
          <PanelRight className="h-4 w-4" />
          {target.label}
        </button>
      )}
    </>
  );
}
