/**
 * Floating mini-toolbar anchored above the current selection (Figma-style):
 * rotate 90°, mirror, duplicate, delete — plus align/distribute when several
 * shapes are selected, flip for a single opening, floor/wall finish for a
 * single room (RoomFinishInput) and size/height/colour for a single library
 * object (ObjectInputs). All actions go through
 * editor commands, so each is one undoable step.
 */

import { OPENING_KINDS, openingMaxWidthMM } from './geometry/openingGeometry';
import { OPENING_SWAP_OBJECTS, swapOpeningForObject } from './objects/swapForObject';
import { getUnifiedObjectById } from '../objectLibrary';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { FloorMapShape } from '../types';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceBetween,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceBetween,
  ArrowLeftRight,
  Bold,
  Columns3,
  Copy,
  Eye,
  FlipHorizontal2,
  FlipVertical2,
  Group,
  Italic,
  Lock,
  LockOpen,
  MoveHorizontal,
  PaintBucket,
  PanelTop,
  PenLine,
  Ruler,
  RotateCw,
  Square,
  Trash2,
  Type,
  Ungroup,
  EyeOff,
  Focus,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from './state/uiStore';
import { faceRoomAt } from '../3d/wallFace';
import { execute } from './core/commands';
import { deleteWithUndo } from './core/deleteWithUndo';
import { beginGesture, endGesture } from './core/executor';
import { worldToMm } from './core/units';
import { unionBounds } from './geometry/bounds';
import { roomLabelBox } from './geometry/roomLabel';
import { roomLabelPlacements } from './render/roomLabels';
import { ABOVE_PX, cornerOverlays, railEdge, rowTop, type ScreenBox } from './toolbarPlacement';
import { usePanelInset } from '@/lib/sidePanel';
import { straightRun } from './geometry/wallRun';
import { hideSelection, isHideable } from './layers';
import type { AlignMode } from './core/selectionOps';
import { isGroupable, STYLABLE_TYPES } from './core/selectionOps';
import { groupLabel as groupLabelOf, groupOrUngroup } from './objects/GroupButton';
import { isolateOffer, showOnly, showOnlyLabel } from '../3d/isolate';
import { pointInPolygon } from '../utils/roomItemLink';
import { getObjectDef } from './objects/objectModel';
import { ObjectInputs } from './objects/ObjectInputs';
import { BoardStandButton } from './objects/BoardStandButton';
import { ShelfBetweenButton } from './objects/ShelfBetweenButton';
import { TidyUpButton } from './objects/TidyUpButton';
import { isUnifiedObjectShape } from './objects/objectModel';
import { RoomFinishInput } from './RoomFinishInput';
import { RoomGapAction } from './RoomGapAction';
import { RoomTakeoffAction } from './RoomTakeoffAction';
import { RoomSheetAction } from './RoomSheetAction';
import { WallLengthButton } from './WallLengthButton';
import { BuiltInHeightField } from '../elevation/BuiltInHeightField';
import { MergeRoomsAction } from './MergeRoomsAction';
import { MergeWallsAction } from './MergeWallsAction';
import { SelectChainAction } from './SelectChainAction';
import { SelectionDetailsButton } from './SelectionDetailsButton';
import { PhaseToggles } from './PhaseQuickActions';
import { isPhaseable } from './phase';
import { wallKindOf, wallKindUpdates } from '../utils/wallKind';

/**
 * The room a wall belongs to: probe just inside the wall on both sides of
 * its midpoint (walls sit ON room boundaries, so the midpoint itself is
 * ambiguous). World units are px-at-zoom-1 (150 mm wall ≈ 15 units).
 */
import { BUTTON_CLASS, OpeningKindSelect, OpeningWidthInput, GroupNameInput, TextStyleInput, ShapeStyleInput, ImagePropsInput, WallPropsInput, WallTypeSelect } from './FloatingSelectionInputs';
import { MoreItem, MoreRow, SelectionMore } from './SelectionMore';

export const findRoomForWall = (
  wall: FloorMapShape,
  shapes: FloorMapShape[],
  currentPlanId: string | null
): FloorMapShape | null => {
  const c = wall.coordinates as { x1: number; y1: number; x2: number; y2: number };
  if (c?.x1 === undefined) return null;
  const mid = { x: (c.x1 + c.x2) / 2, y: (c.y1 + c.y2) / 2 };
  const len = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) || 1;
  const normal = { x: -(c.y2 - c.y1) / len, y: (c.x2 - c.x1) / len };
  const rooms = shapes.filter(
    (s) =>
      s.type === 'room' &&
      (s.planId === currentPlanId || !s.planId) &&
      s.coordinates &&
      'points' in s.coordinates &&
      Array.isArray((s.coordinates as { points: unknown }).points)
  );
  for (const dist of [12, 30]) {
    for (const side of [1, -1]) {
      const probe = { x: mid.x + normal.x * dist * side, y: mid.y + normal.y * dist * side };
      const hit = rooms.find((r) =>
        pointInPolygon(probe, (r.coordinates as { points: { x: number; y: number }[] }).points)
      );
      if (hit) return hit;
    }
  }
  return null;
};

function otherRoomNames(selectedIds: string[], t: TFunction): ScreenBox[] {
  const { shapes, currentPlanId, viewState, projectSettings } = useFloorMapStore.getState();
  const chosen = new Set(selectedIds);
  const { zoom, panX, panY } = viewState;
  const out: ScreenBox[] = [];
  for (const [id, place] of roomLabelPlacements(shapes, currentPlanId, projectSettings.showAreaLabels ?? true, t)) {
    if (chosen.has(id) || !place.label) continue;
    const b = roomLabelBox(place.anchor, place.label, zoom);
    out.push({ x0: b.x0 * zoom + panX, y0: b.y0 * zoom + panY, x1: b.x1 * zoom + panX, y1: b.y1 * zoom + panY });
  }
  return out;
}

export const FloatingSelectionToolbar = () => {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const selectedShapeIds = useFloorMapStore((s) => s.selectedShapeIds);
  const viewState = useFloorMapStore((s) => s.viewState);
  const activeTool = useFloorMapStore((s) => s.activeTool);
  const marquee = useEditorUiStore((s) => s.marquee);
  // Hidden while something is dragged: the row sits right where the live
  // measurement and the guides above the object appear.
  const gestureActive = useEditorUiStore((s) => s.gestureActive);
  // While linking lights the plan is for clicking lights; the bar would cover them.
  const linking = useEditorUiStore((s) => !!s.linkingSwitchId || !!s.linkingLightId || !!s.linkingCircuit);
  const detailsId = useEditorUiStore((s) => s.objectDetailsId);
  const wallDetailsId = useEditorUiStore((s) => s.wallDetailsId);
  const panelInset = usePanelInset();

  const selected = useMemo(
    // A locked drawing is selectable for its own row (opacity, Rita av, Lås upp), never for moving.
    () => shapes.filter((s) => selectedShapeIds.includes(s.id) && (!s.locked || s.type === 'image')),
    [shapes, selectedShapeIds]
  );
  const transformables = useMemo(
    () => selected.filter((s) => s.type !== 'opening' && s.type !== 'image'),
    [selected]
  );

  const anchor = useMemo(() => {
    const bounds = unionBounds(selected);
    if (!bounds) return null;
    return {
      x: ((bounds.minX + bounds.maxX) / 2) * viewState.zoom + viewState.panX,
      y: bounds.minY * viewState.zoom + viewState.panY,
      bottom: bounds.maxY * viewState.zoom + viewState.panY,
    };
  }, [selected, viewState]);

  // Keep the whole row inside the canvas: centred over an object near the edge
  // (or beside the details panel) it would otherwise be cut off.
  const barRef = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [top, setTop] = useState<number | null>(null);
  // Held where it is while the pointer is on it (blind review 19 okt): Rotera 90° turned the
  // stair, the row jumped with its new bounds and the next click landed in the kitchen. It
  // follows the selection again when the pointer leaves, or when the selection changes.
  const selectionKey = selectedShapeIds.join(',');
  const heldFor = useRef<string | null>(null);
  const [released, setReleased] = useState(0);
  useLayoutEffect(() => {
    const el = barRef.current;
    const parent = el?.offsetParent as HTMLElement | null;
    if (!el || !parent || !anchor) return;
    if (heldFor.current === selectionKey && left !== null) return;
    heldFor.current = null;
    const half = el.offsetWidth / 2;
    // The details panel lies over the canvas's right edge: the row stays in the part beside it.
    const right = parent.clientWidth - panelInset;
    const x = Math.max(railEdge(parent) + half + 8, Math.min(anchor.x, right - half - 8));
    setLeft(x);
    const avoid = [...otherRoomNames(selectedShapeIds, t), ...cornerOverlays(parent)];
    setTop(rowTop(anchor, { height: el.offsetHeight, x0: x - half, x1: x + half }, parent.clientHeight, avoid));
    // The row's width follows the selection; the canvas narrows when the details panel opens.
    // Hidden during a drag it cannot measure, so it measures again when the gesture ends.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `left` is read to know a position exists, not to follow it
  }, [anchor, selected, detailsId, gestureActive, marquee, linking, released, selectionKey, panelInset]);

  const wallFace = useEditorUiStore((st) => st.wallFace);
  if (activeTool !== 'select' || marquee || gestureActive || linking || selected.length === 0 || !anchor) return null;

  const ids = selected.map((s) => s.id);
  const singleOpening = selected.length === 1 && selected[0].type === 'opening';
  const singleWall = selected.length === 1 && selected[0].type === 'wall';
  const wallsOnly = selected.length >= 1 && selected.every((s) => s.type === 'wall');
  const singleImage = selected.length === 1 && selected[0].type === 'image';
  const singleRoom = selected.length === 1 && selected[0].type === 'room';
  // Restyleable free shapes only (never library/custom objects — they have
  // their own inputs above and aren't plain fill/stroke shapes).
  const stylableOnly =
    selected.length >= 1 && selected.every((s) => STYLABLE_TYPES.has(s.type) && !getObjectDef(s));
  const singleText = selected.length === 1 && selected[0].type === 'text';
  const wallRun = singleWall ? straightRun(selected[0], shapes) : [];
  // The room on the part of the wall that was clicked; a wall selected without a click falls back to its midpoint.
  const wallRoom = singleWall
    ? (wallFace?.wallId === selected[0].id
        ? faceRoomAt(selected[0], wallFace.side, wallFace.t, shapes, useFloorMapStore.getState().currentPlanId).room
        : null) ?? findRoomForWall(selected[0], shapes, useFloorMapStore.getState().currentPlanId)
    : null;
  const singleObject = selected.length === 1 && !!getObjectDef(selected[0]);

  // Group detection: a coherent group is >1 shapes all sharing one groupId.
  const groupIds = new Set(selected.map((s) => s.groupId).filter(Boolean) as string[]);
  const isCoherentGroup =
    selected.length > 1 && groupIds.size === 1 && selected.every((s) => !!s.groupId);
  const groupLeader = isCoherentGroup
    ? selected.find((s) => s.isGroupLeader) ?? selected[0]
    : null;
  const canGroup = !isCoherentGroup && selected.filter(isGroupable).length >= 2;

  const groupLabel = groupLabelOf(selected, t);
  const canTransform = transformables.length > 0;
  const canAlign = transformables.length >= 2;
  const canDistribute = transformables.length >= 3;

  const align = (mode: AlignMode) => execute('selection.align', { ids, mode });

  // Which row (avskalningen 31 okt, granskning.md § 2): about five things in sight, the rest behind ⋯.
  const kind: 'wall' | 'room' | 'object' | 'opening' | 'many' | 'other' = wallsOnly
    ? 'wall'
    : singleRoom
      ? 'room'
      : singleObject
        ? 'object'
        : singleOpening
          ? 'opening'
          : selected.length > 1 && !stylableOnly
            ? 'many'
            : 'other';
  const phased = selected.length > 0 && (wallsOnly || selected.every(isPhaseable));
  const divider = <div className="mx-0.5 h-5 w-px bg-gray-200" />;

  const rotateBtn = (
    <button className={BUTTON_CLASS} title={t('floormap.selection.rotate90', 'Rotera 90°')} onClick={() => execute('selection.rotate', { ids })}>
      <RotateCw className="h-4 w-4" />
    </button>
  );
  const duplicateBtn = (
    <button className={BUTTON_CLASS} title={t('floormap.selection.duplicate', 'Duplicera (Cmd+D)')} onClick={() => execute('selection.duplicate', { ids })}>
      <Copy className="h-4 w-4" />
    </button>
  );
  const deleteBtn = (
    <button className={`${BUTTON_CLASS} hover:bg-red-50 hover:text-red-600`} title={kind === 'wall' ? t('floormap.selection.deleteWall', 'Ta bort från ritningen (Delete). Ska väggen rivas: ⋯ → Rivs') : t('floormap.selection.delete', 'Ta bort (Delete)')} data-testid="selection-delete" onClick={() => deleteWithUndo(ids)}>
      <Trash2 className="h-4 w-4" />
    </button>
  );
  const wallViewBtn = singleWall && wallRoom && (
    <button
      className="flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
      data-testid="show-wall-view"
      title={t('floormap.selection.showWallView', 'Visa väggvy — öppningar, objekt och ytor på denna vägg')}
      onClick={() => useEditorUiStore.getState().setElevationRequest({ roomShapeId: wallRoom.id, wallId: selected[0].id })}
    >
      <PanelTop className="h-4 w-4" />
      {t('floormap.selection.wallView', 'Väggvy')}
    </button>
  );
  const alignMenu = canAlign && (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className={BUTTON_CLASS} title={t('floormap.selection.alignMenu', 'Justera & fördela')}>
          <AlignStartVertical className="h-4 w-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" className="w-48">
        <DropdownMenuLabel>{t('floormap.selection.align', 'Justera')}</DropdownMenuLabel>
        <DropdownMenuItem onClick={() => align('left')}>
          <AlignStartVertical className="mr-2 h-4 w-4" />
          {t('floormap.selection.alignLeft', 'Vänsterkanter')}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => align('centerX')}>
          <AlignCenterVertical className="mr-2 h-4 w-4" />
          {t('floormap.selection.alignCenterX', 'Centrera horisontellt')}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => align('right')}>
          <AlignEndVertical className="mr-2 h-4 w-4" />
          {t('floormap.selection.alignRight', 'Högerkanter')}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => align('top')}>
          <AlignStartHorizontal className="mr-2 h-4 w-4" />
          {t('floormap.selection.alignTop', 'Överkanter')}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => align('centerY')}>
          <AlignCenterHorizontal className="mr-2 h-4 w-4" />
          {t('floormap.selection.alignCenterY', 'Centrera vertikalt')}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => align('bottom')}>
          <AlignEndHorizontal className="mr-2 h-4 w-4" />
          {t('floormap.selection.alignBottom', 'Underkanter')}
        </DropdownMenuItem>
        {canDistribute && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>{t('floormap.selection.distribute', 'Fördela')}</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => execute('selection.distribute', { ids, axis: 'horizontal' })}>
              <AlignHorizontalSpaceBetween className="mr-2 h-4 w-4" />
              {t('floormap.selection.distributeH', 'Jämnt horisontellt')}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => execute('selection.distribute', { ids, axis: 'vertical' })}>
              <AlignVerticalSpaceBetween className="mr-2 h-4 w-4" />
              {t('floormap.selection.distributeV', 'Jämnt vertikalt')}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  // ⋯: the same actions with their names spelled out, and the inputs that are set now and then.
  const moreRotate = canTransform && kind !== 'object' && (
    <MoreItem icon={RotateCw} label={t('floormap.selection.rotate90', 'Rotera 90°')} shortcut="R" onClick={() => execute('selection.rotate', { ids })} />
  );
  // A straight wall mirrored is the same wall (blind review 1 nov): not offered for walls; turning it is.
  const moreMirror = canTransform && kind !== 'wall' && (
    <>
      <MoreItem icon={FlipHorizontal2} label={t('floormap.selection.mirrorH', 'Spegla horisontellt')} onClick={() => execute('selection.mirror', { ids, direction: 'horizontal' })} />
      <MoreItem icon={FlipVertical2} label={t('floormap.selection.mirrorV', 'Spegla vertikalt')} onClick={() => execute('selection.mirror', { ids, direction: 'vertical' })} />
    </>
  );
  const moreDuplicate = kind !== 'object' && (
    <MoreItem icon={Copy} label={t('contextMenu.duplicate', 'Duplicera')} shortcut="⌘D" onClick={() => execute('selection.duplicate', { ids })} />
  );
  const moreHide = selected.some(isHideable) && (
    <MoreItem icon={EyeOff} testId="selection-hide" label={t('floormap.selection.hideShort', 'Dölj på planen (räknas ändå i mängder)')} shortcut="⌘⇧H" onClick={() => hideSelection()} />
  );
  const isolate = isolateOffer(selected, shapes);
  const moreIsolate = isolate && (
    <MoreItem
      icon={Focus}
      testId="show-only"
      label={showOnlyLabel(isolate, t)}
      onClick={() => showOnly(ids, t('floormap.selection.furnitureName', 'Egen möbel'))}
    />
  );
  const moreGroup = (canGroup || isCoherentGroup) && (
    <MoreItem
      icon={isCoherentGroup ? Ungroup : Group}
      testId={isCoherentGroup ? 'ungroup-shapes' : 'group-shapes'}
      label={isCoherentGroup ? groupLabel.ungroup : groupLabel.title}
      onClick={() => groupOrUngroup(ids, isCoherentGroup, groupLabel, t)}
    />
  );

  // A plain function, not a component: an inner component would remount the row (and its inputs) on every render.
  const bar = (children: ReactNode) => {
    return (
      <div
        className="absolute z-30 flex w-max max-w-[calc(100%-5.5rem-var(--rf-panel-w,0px))] flex-wrap items-center gap-0.5 whitespace-nowrap rounded-lg border bg-white p-1 shadow-lg"
        ref={barRef}
        data-testid="selection-toolbar"
        onPointerEnter={() => {
          heldFor.current = selectionKey;
        }}
        onPointerLeave={() => {
          heldFor.current = null;
          setReleased((n) => n + 1);
        }}
        style={{
          left: left ?? anchor!.x,
          top: top ?? Math.max(anchor!.y - ABOVE_PX, 8),
          transform: 'translateX(-50%)',
        }}
      >
        {children}
      </div>
    );
  };

  if (kind === 'other') {
    // Pictures, text and free shapes keep their own rows: few enough already.
    return bar(
      <>
        {singleImage && <ImagePropsInput shape={selected[0]} />}
        {stylableOnly && <ShapeStyleInput shapes={selected} />}
        {singleText && <TextStyleInput shape={selected[0]} />}
        <SelectionDetailsButton selected={selected} />
        {groupLeader && <GroupNameInput leader={groupLeader} />}
        {canTransform && rotateBtn}
        {duplicateBtn}
        {alignMenu}
        {canGroup && (
          <button
            className="flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
            data-testid="group-shapes"
            title={t('floormap.selection.groupTitle', 'Gör markeringen till ett eget objekt')}
            onClick={() => execute('selection.group', { ids })}
          >
            <Group className="h-4 w-4" />
            {t('floormap.selection.group', 'Gruppera')}
          </button>
        )}
        {isCoherentGroup && (
          <button className={BUTTON_CLASS} data-testid="ungroup-shapes" title={t('floormap.selection.ungroup', 'Dela upp objektet')} onClick={() => execute('selection.ungroup', { ids })}>
            <Ungroup className="h-4 w-4" />
          </button>
        )}
        {divider}
        {selected.some(isHideable) && (
          <button className={BUTTON_CLASS} title={t('floormap.selection.hide', 'Dölj på planen (⌘⇧H). Räknas fortfarande i mängder och offert.')} data-testid="selection-hide" onClick={() => hideSelection()}>
            <EyeOff className="h-4 w-4" />
          </button>
        )}
        {deleteBtn}
      </>
    );
  }

  return bar(
    <>
      {kind === 'wall' && (
        <>
          {singleWall && <WallLengthButton wall={selected[0]} room={wallRoom} />}
          {!(singleWall && wallDetailsId === selected[0].id) && <WallPropsInput walls={selected} />}
          {selected.length === 2 && <MergeWallsAction walls={selected} />}
          <SelectionDetailsButton selected={selected} />
          {wallViewBtn}
        </>
      )}
      {kind === 'room' && (
        <>
          <SelectionDetailsButton selected={selected} />
          <RoomGapAction room={selected[0]} part="bar" />
          <RoomTakeoffAction room={selected[0]} />
        </>
      )}
      {kind === 'object' && (
        <>
          {detailsId !== selected[0].id && <ObjectInputs shape={selected[0]} part="bar" />}
          <BoardStandButton selected={selected} className="flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900" />
          <SelectionDetailsButton selected={selected} />
          {canTransform && rotateBtn}
          {duplicateBtn}
        </>
      )}
      {kind === 'opening' && (
        <>
          <OpeningKindSelect opening={selected[0]} />
          <OpeningWidthInput opening={selected[0]} />
          <button className={BUTTON_CLASS} title={t('floormap.selection.flipOpening', 'Vänd öppning (F)')} onClick={() => execute('opening.flip', { id: selected[0].id })}>
            <ArrowLeftRight className="h-4 w-4" />
          </button>
          <SelectionDetailsButton selected={selected} />
        </>
      )}
      {kind === 'many' && (
        <>
          {groupLeader && <GroupNameInput leader={groupLeader} />}
          <SelectionDetailsButton selected={selected} />
          {selected.length === 2 && <MergeRoomsAction rooms={selected} />}
          <ShelfBetweenButton selected={selected} className="flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900" />
          {selected.every(isUnifiedObjectShape) && <TidyUpButton selected={selected} className="flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900" />}
          {alignMenu}
        </>
      )}
      {divider}
      {deleteBtn}
      <SelectionMore>
        {/* Rivs/Nytt first: also the panel's row and the right-click; here because the bar is where it was looked for
            (blind review 21 okt), and first because "väggen ska bort" otherwise took the bin beside ⋯ (5 nov, fynd 1). */}
        {phased && (
          <MoreRow>
            <PhaseToggles shapes={selected} />
          </MoreRow>
        )}
        {kind === 'wall' && (
          <>
            {singleWall && <SelectChainAction wall={selected[0]} />}
            {wallRun.length > 1 && (
              <MoreItem
                icon={MoveHorizontal}
                testId="select-wall-run"
                label={t('floormap.selection.wallRunMore', 'Markera hela väggen ({{n}} delar)', { n: wallRun.length })}
                onClick={() => useFloorMapStore.getState().setSelectedShapeIds(wallRun)}
              />
            )}
            <MoreRow>
              <WallTypeSelect walls={selected} />
            </MoreRow>
          </>
        )}
        {kind === 'room' && (
          <>
            <MoreRow>
              <RoomFinishInput room={selected[0]} />
            </MoreRow>
            <MoreRow>
              <RoomSheetAction room={selected[0]} />
              <RoomGapAction room={selected[0]} part="more" />
            </MoreRow>
          </>
        )}
        {kind === 'object' && detailsId !== selected[0].id && (
          <MoreRow>
            <ObjectInputs shape={selected[0]} part="more" />
            <BuiltInHeightField shape={selected[0]} testId="selection-builtin-height" />
          </MoreRow>
        )}
        {moreRotate}
        {moreMirror}
        {moreDuplicate}
        {moreIsolate}
        {moreGroup}
        {moreHide}
      </SelectionMore>
    </>
  );

};
