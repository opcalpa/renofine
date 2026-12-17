/**
 * Draws the rows `menuSpec` lists for the thing clicked, in the view it was clicked in (dom 3 dec § 1.3). The plan's
 * right-click menu, the wall view's and 3D's all come here, so a row added once is in every view that may have it.
 * Each row draws nothing when it does not apply to this selection (a swap with nothing to swap to, a corner that
 * cannot be round).
 */
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type * as THREE from 'three';
import {
  AppWindow,
  ArrowLeftRight,
  Bookmark,
  BringToFront,
  Box,
  Calculator,
  ChevronRight,
  Hammer,
  MoreHorizontal,
  Combine,
  Copy,
  CopyPlus,
  Plus,
  CornerUpRight,
  DoorOpen,
  Eye,
  FileText,
  FlipHorizontal2,
  Focus,
  Footprints,
  Layers,
  ListChecks,
  PanelTop,
  RotateCw,
  Ruler,
  Scissors,
  SendToBack,
  SlidersHorizontal,
  Spline,
  Trash2,
  Baseline,
  EyeOff,
  FlipVertical2,
  MoveHorizontal,
} from 'lucide-react';
import { useSkirtingWords } from '../../details/SkirtingRow';
import type { RoomSkirting } from '../geometry/roomSurfaces';
import type { FloorMapShape } from '../../types';
import { useFloorMapStore } from '../../store';
import { useEditorUiStore } from '../state/uiStore';
import { execute } from '../core/commands';
import { isSketchCopy, ownRoomUpdates } from '../core/sketchCopy';
import { toast } from 'sonner';
import { transaction } from '../core/executor';
import { copySelection } from '../core/clipboard';
import { deleteWithUndo } from '../core/deleteWithUndo';
import { similarShapeIds } from '../core/selectSimilar';
import { getUnifiedObjectById } from '../../objectLibrary';
import { getObjectDef } from '../objects/objectModel';
import { isSizedObject } from '../objects/objectSize';
import { retypeChoices, retypeUpdates } from '../objects/objectRetype';
import { OPENING_SWAP_OBJECTS, swapOpeningForObject } from '../objects/swapForObject';
import { AppearanceMenu } from '../objects/AppearanceMenu';
import { BoardStandButton } from '../objects/BoardStandButton';
import { ShelfBetweenButton } from '../objects/ShelfBetweenButton';
import { TidyUpButton } from '../objects/TidyUpButton';
import { ShuffleBooksButton } from '../objects/ShuffleBooksButton';
import { FillToWallButton } from '../objects/FillToWallButton';
import { SplitObjectRow } from '../objects/SplitObjectRow';
import { GroupButton } from '../objects/GroupButton';
import { ArrangeMenuItems } from '../ArrangeMenu';
import { PhaseMenuItems } from '../PhaseQuickActions';
import { isPhaseable } from '../phase';
import { mergeLabel, mergeRooms } from '../MergeRoomsAction';
import { choiceLabel, mergeSelectedWalls, wallMergeChoices } from '../MergeWallsAction';
import { ChainMissing, chainLabel, chainOf, selectChain } from '../SelectChainAction';
import { mergeableRooms } from '../geometry/mergeRooms';
import { OPENING_KINDS } from '../geometry/openingGeometry';
import { nearestRoomCorner, wallCornerTargets } from '../geometry/wallCornerTargets';
import { handCutAt, wallPartAt } from '../geometry/wallSplit';
import { sideSeenFrom } from '../geometry/openingResize';
import type { WallSideKey } from '../geometry/wallSides';
import { splitWallByHand } from '../wallHandCut';
import { findRoomForWall } from '../FloatingSelectionToolbar';
import { isolateOffer, showOnly, showOnlyLabel } from '../../3d/isolate';
import { showOnlyRoom, showWholeHome } from '../roomFocus';
import { openingGhost } from '../../3d/utils/openingGhost';
import { planWalls } from '../../3d/utils/openingFace';
import { useLookCloser } from '../../3d/controls/lookCloser';
import { hideSelection, isHideable } from '../layers';
import { straightRun } from '../geometry/wallRun';
import { EarlierMenuRow } from '../earlier/EarlierMenuRow';
import { foldOf, menuKindOf, menuOf, type MenuFold, type MenuGroup, type MenuRowId, type MenuView } from './menuSpec';
import { editTogether, openDetailsFor } from '../../details/openDetails';

export const MENU_ITEM_CLASS =
  'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-gray-700 hover:bg-gray-100 disabled:opacity-40';

export interface MenuContext {
  view: MenuView;
  selected: FloorMapShape[];
  /** The spot on a wall the click was, 0–1 from its start, and the side it was seen from when the view knows it. */
  wallAt?: { wallId: string; t: number; side?: WallSideKey } | null;
  /** Where the click was on the plan (world units). */
  worldAt?: { x: number; y: number } | null;
  /** The room the clicked face of a wall looks into (3D), for Väggdetaljer and Väggvy. */
  faceRoom?: { room: FloorMapShape | null; roomId: string | null } | null;
  /** The spot in the scene, for "Titta närmare" (3D). */
  lookAt?: THREE.Vector3 | null;
  /** Drawn in place of the object's Utseende: the clicked face's colour (3D wall). */
  appearance?: React.ReactNode;
  onClose: () => void;
}

const Shortcut = ({ children }: { children: React.ReactNode }) => (
  <span className="ml-auto text-[10px] uppercase text-gray-400">{children}</span>
);

/** A group whose rows fold out under it, so the menu starts short (avskalningen 31 okt). */
function Sub({
  icon: Icon,
  label,
  testId,
  children,
}: {
  icon: React.FC<{ className?: string }>;
  label: string;
  testId: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={MENU_ITEM_CLASS} data-testid={testId} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon className="h-4 w-4" />
        {label}
        <ChevronRight className={`ml-auto h-3.5 w-3.5 text-gray-400 transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
      {open && <div className="mb-1 ml-6 border-l pl-1">{children}</div>}
    </>
  );
}

/**
 * A fold of rows (dom 6 dec): its rows are drawn even while it is shut, so a fold whose rows all turn out not to apply
 * hides itself instead of opening onto nothing.
 */
function Fold({ icon: Icon, label, testId, children }: { icon: React.FC<{ className?: string }>; label: string; testId: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="[&:not(:has(.fold-body>*))]:hidden" data-testid={`${testId}-fold`}>
      <button className={MENU_ITEM_CLASS} data-testid={testId} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon className="h-4 w-4" />
        {label}
        <ChevronRight className={`ml-auto h-3.5 w-3.5 text-gray-400 transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
      <div className={`fold-body mb-1 ml-6 border-l pl-1 ${open ? '' : 'hidden'}`}>{children}</div>
    </div>
  );
}

/** The plan's test ids say `context-`, the other views' `3d-`; some rows were named differently there before. */
const tid = (view: MenuView, suffix: string, other = suffix) => (view === 'plan' ? `context-${suffix}` : `3d-${other}`);

type Row = () => React.ReactNode;

export function MenuRows(ctx: MenuContext) {
  const { t } = useTranslation();
  const { view, selected, onClose } = ctx;
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const isolated = useEditorUiStore((s) => s.isolatedGroupId);
  const roomFocus = useEditorUiStore((s) => s.roomFocus);
  const recent = useEditorUiStore((s) => s.recentMenuRows);
  const rememberMenuRow = useEditorUiStore((s) => s.rememberMenuRow);
  const [swapOpen, setSwapOpen] = useState(false);
  const [swapQuery, setSwapQuery] = useState('');

  const kind = menuKindOf(selected, (s) => !!getObjectDef(s as FloorMapShape));
  const single = selected.length === 1 ? selected[0] : null;
  const singleWall = single?.type === 'wall' ? single : null;
  const singleRoom = single?.type === 'room' ? single : null;
  const singleOpening = single?.type === 'opening' && single.parentWallId ? single : null;
  const singleObject = single && getObjectDef(single) ? single : null;
  const ids = selected.map((s) => s.id);

  // Where on the wall the click was, on the plan: the click itself, or the clicked face's point (3D).
  const wallPoint = useMemo(() => {
    if (!singleWall) return null;
    if (ctx.worldAt) return ctx.worldAt;
    const at = ctx.wallAt?.wallId === singleWall.id ? ctx.wallAt : null;
    if (!at) return null;
    const c = singleWall.coordinates as {
      x1: number;
      y1: number;
      x2: number;
      y2: number;
    };
    return { x: c.x1 + (c.x2 - c.x1) * at.t, y: c.y1 + (c.y2 - c.y1) * at.t };
  }, [singleWall, ctx.worldAt, ctx.wallAt]);
  const clickT = useMemo(() => {
    if (!singleWall || !wallPoint) return 0;
    const c = singleWall.coordinates as {
      x1: number;
      y1: number;
      x2: number;
      y2: number;
    };
    const dx = c.x2 - c.x1,
      dy = c.y2 - c.y1;
    return ((wallPoint.x - c.x1) * dx + (wallPoint.y - c.y1) * dy) / (dx * dx + dy * dy || 1);
  }, [singleWall, wallPoint]);
  const wallPart = useMemo(
    () => (singleWall && wallPoint ? wallPartAt(singleWall, shapes, planId, wallPoint) : null),
    [singleWall, shapes, planId, wallPoint],
  );
  const handCut = useMemo(
    () => (singleWall && wallPoint ? handCutAt(singleWall, shapes, planId, wallPoint) : null),
    [singleWall, shapes, planId, wallPoint],
  );
  const wallRoom = useMemo(
    () => (singleWall ? (ctx.faceRoom?.room ?? findRoomForWall(singleWall, shapes, planId)) : null),
    [singleWall, ctx.faceRoom, shapes, planId],
  );
  const merge = useMemo(
    () => (selected.length === 2 && selected.every((s) => s.type === 'room') ? mergeableRooms(selected, shapes) : null),
    [selected, shapes],
  );
  const wallChoices = useMemo(() => wallMergeChoices(selected), [selected]);
  const chain = useMemo(() => chainOf(selected, shapes, planId), [selected, shapes, planId]);
  const wallRun = useMemo(() => (singleWall ? straightRun(singleWall, shapes) : []), [singleWall, shapes]);
  const similar = useMemo(() => {
    if (!single || single.type === 'room') return null;
    const inPlan = similarShapeIds(single, shapes, planId, 'plan');
    if (inPlan.length < 2) return null;
    return { inRoom: similarShapeIds(single, shapes, planId, 'room'), inPlan };
  }, [single, shapes, planId]);
  const offer = useMemo(() => isolateOffer(selected, shapes), [selected, shapes]);
  // A wall, or a room, with a corner that can be round: the corner nearest the click (Väggdetaljer → Rundat hörn).
  const roundCorner = useMemo(() => {
    if (singleRoom) {
      const corner = ctx.worldAt ? nearestRoomCorner(shapes, planId, singleRoom, ctx.worldAt) : null;
      return corner ? { wallId: corner.wallId, end: corner.end, radiusMM: corner.radiusMM } : null;
    }
    if (!singleWall) return null;
    const targets = wallCornerTargets(shapes, planId, singleWall.id);
    if (!targets.length) return null;
    const near = ctx.wallAt && ctx.wallAt.wallId === singleWall.id ? (ctx.wallAt.t < 0.5 ? 'start' : 'end') : null;
    const target = targets.find((c) => c.end === near) ?? targets[0];
    return {
      wallId: singleWall.id,
      end: target.end,
      radiusMM: target.radiusMM,
    };
  }, [singleWall, singleRoom, shapes, planId, ctx.wallAt, ctx.worldAt]);

  /** What the single selection may become, each with what picking it does. */
  const swapChoices = useMemo(() => {
    if (singleOpening) {
      const current = singleOpening.openingKind ?? 'door';
      const q = swapQuery.trim().toLowerCase();
      const all = [
        ...OPENING_KINDS.filter((k) => k.kind !== current).map((k) => ({
          id: k.kind,
          label: t(k.labelKey, k.fallback),
          pick: () => execute('opening.setKind', { id: singleOpening.id, kind: k.kind }),
        })),
        ...OPENING_SWAP_OBJECTS.map((id) => getUnifiedObjectById(id))
          .filter((def): def is NonNullable<typeof def> => !!def)
          .map((def) => ({
            id: def.id,
            label: t(def.nameKey, def.name),
            pick: () => swapOpeningForObject(singleOpening.id, def.id),
          })),
      ];
      return q ? all.filter((c) => c.label.toLowerCase().includes(q)) : all;
    }
    if (!singleObject) return [];
    const current = getObjectDef(singleObject);
    const groups = retypeChoices(singleObject);
    const group = groups.find((g) => g.defs.some((d) => d.id === current?.id)) ?? groups[0];
    if (!group) return [];
    // A name nobody chose follows the new type; one the user wrote stays.
    const name = singleObject.name;
    const named = !!name?.trim() && name !== current?.name && name !== (current ? t(current.nameKey, current.name) : '');
    // Typed letters search every type the thing can become, not only its own family (Carl 10 dec).
    const q = swapQuery.trim().toLowerCase();
    const defs = q
      ? [...new Map(groups.flatMap((g) => g.defs).map((d) => [d.id, d])).values()].filter((d) =>
          `${t(d.nameKey, d.name)} ${d.name}`.toLowerCase().includes(q)
        )
      : group.defs;
    return defs
      .filter((d) => d.id !== current?.id)
      .map((def) => ({
        id: def.id,
        label: t(def.nameKey, def.name),
        pick: () =>
          transaction(t('objectDetails.undoType', 'Byt typ'), () => {
            const updates = retypeUpdates(singleObject, def, named ? undefined : t(def.nameKey, def.name));
            if (updates) execute('shape.update', { id: singleObject.id, updates });
          }),
      }));
  }, [singleOpening, singleObject, swapQuery, t]);

  const skirtingWords = useSkirtingWords();

  if (!kind) return null;
  const skirtingValue = (room: FloorMapShape) => {
    const s = room.metadata?.skirting as RoomSkirting | undefined;
    return !s ? t('skirtingDetails.notChosen', 'inte vald') : s.on ? skirtingWords(s) : t('skirtingDetails.none', 'ingen');
  };
  const run = (fn: () => void) => () => {
    fn();
    onClose();
  };
  const store = useFloorMapStore.getState;
  const ui = useEditorUiStore.getState;
  // Which panel: the one rule every way in shares (details/openDetails.ts).
  const openDetails = () => {
    const id = singleWall?.id ?? singleOpening?.id ?? single?.id ?? store().selectedShapeIds[0];
    if (id) openDetailsFor(id, { side: ctx.wallAt?.side ?? null, roomId: ctx.faceRoom?.roomId ?? null });
  };
  // On the spot clicked, in steps of 50 from the wall's start and seen from the clicked side, as the tool sets it.
  const insertAt = (opening: 'door' | 'window') => {
    const at = ctx.wallAt;
    const wall = at && shapes.find((s) => s.id === at.wallId);
    if (!at || !wall) return;
    const side = at.side ?? (ctx.worldAt ? sideSeenFrom(wall, ctx.worldAt) : undefined);
    const ghost = openingGhost(wall, opening, at.t, false, side ? { side, walls: planWalls(wall) } : undefined);
    const placed = execute('opening.add', {
      wallId: wall.id,
      t: ghost?.t ?? at.t,
      kind: opening,
    });
    if (placed) store().setSelectedShapeIds([placed.id]);
  };
  const onClickedWall = !!singleWall && ctx.wallAt?.wallId === singleWall.id && !singleWall.locked;

  const rows: Record<MenuRowId, Row> = {
    appearance: () => ctx.appearance ?? <AppearanceMenu selected={selected} onMore={run(openDetails)} />,
    insertDoor: () =>
      onClickedWall && (
        <button
          className={MENU_ITEM_CLASS}
          data-testid={tid(view, 'insert-door', 'wall-insert-door')}
          onClick={run(() => insertAt('door'))}
        >
          <DoorOpen className="h-4 w-4" />
          {t('contextMenu.insertDoor', 'Sätt in en dörr här')}
        </button>
      ),
    insertWindow: () =>
      onClickedWall && (
        <button
          className={MENU_ITEM_CLASS}
          data-testid={tid(view, 'insert-window', 'wall-insert-window')}
          onClick={run(() => insertAt('window'))}
        >
          <AppWindow className="h-4 w-4" />
          {t('contextMenu.insertWindow', 'Sätt in ett fönster här')}
        </button>
      ),
    mergeRooms: () =>
      merge &&
      (merge.onlyBoundaries ? (
        <button className={MENU_ITEM_CLASS} data-testid="context-merge-rooms" onClick={run(() => mergeRooms(selected, merge, t))}>
          <Combine className="h-4 w-4" />
          {mergeLabel(merge, t)}
        </button>
      ) : (
        // A real wall between them: keep it as a partition (built, like a shower wall) or take it away.
        <>
          <button
            className={MENU_ITEM_CLASS}
            data-testid="context-merge-rooms-keep"
            onClick={run(() => mergeRooms(selected, merge, t, true))}
          >
            <Combine className="h-4 w-4" />
            {t('floormap.mergeRooms.contextKeep', 'Slå ihop rummen, behåll väggen')}
          </button>
          <button className={MENU_ITEM_CLASS} data-testid="context-merge-rooms" onClick={run(() => mergeRooms(selected, merge, t))}>
            <Combine className="h-4 w-4" />
            {mergeLabel(merge, t)}
          </button>
        </>
      )),
    mergeWalls: () =>
      wallChoices?.map((c) => (
        <button
          key={c.from}
          className={MENU_ITEM_CLASS}
          data-testid={`${tid(view, 'merge-walls')}-${c.from}`}
          onClick={run(() => mergeSelectedWalls(selected, c, t))}
        >
          <Combine className="h-4 w-4" />
          {wallChoices.length === 1 ? t('floormap.mergeWalls.button', 'Slå ihop väggarna') : choiceLabel(c, t)}
        </button>
      )),
    roomSkirting: () =>
      singleWall &&
      wallRoom?.type === 'room' && (
        <button
          className={MENU_ITEM_CLASS}
          data-testid={tid(view, 'wall-room-skirting')}
          onClick={run(() => ui().setRoomPanelId(wallRoom.id, null, 'room-skirting'))}
        >
          <Baseline className="h-4 w-4" />
          {t('floormap.wallMenu.roomSkirting', 'Golvlist i {{room}}: {{value}}', {
            room: wallRoom.name?.trim() || t('floormap.wallMenu.theRoom', 'rummet'),
            value: skirtingValue(wallRoom),
          })}
        </button>
      ),
    details: () => {
      if (kind === 'object' && !selected.every(isSizedObject)) return null;
      // Several: shown when they can be edited together, the same rule the row's button and a double-click use.
      if (!single && !editTogether(selected)) return null;
      const label = singleWall
        ? t('floormap.wallMenu.details', 'Väggdetaljer')
        : singleOpening
          ? t('floormap.menu.openingDetails', 'Öppningsdetaljer: mått, karm och typ')
          : single
            ? t('floormap.3dMenu.details', 'Ändra mått, färg och typ')
            : t('floormap.3dMenu.detailsAll', 'Ändra alla {{count}} på en gång', { count: selected.length });
      return (
        <button
          className={MENU_ITEM_CLASS}
          data-testid={tid(view, singleWall ? 'wall-details' : 'menu-details')}
          onClick={run(openDetails)}
        >
          <SlidersHorizontal className="h-4 w-4" />
          {label}
          <Shortcut>{t('floormap.3dMenu.doubleClick', 'dubbelklick')}</Shortcut>
        </button>
      );
    },
    rotate: () =>
      selected.some((s) => s.type !== 'opening' && s.type !== 'image') && (
        <button
          className={MENU_ITEM_CLASS}
          data-testid={tid(view, 'menu-rotate')}
          onClick={run(() => execute('selection.rotate', { ids }))}
        >
          <RotateCw className="h-4 w-4" />
          {t('contextMenu.rotate90', 'Rotera 90°')}
          <Shortcut>R</Shortcut>
        </button>
      ),
    flip: () =>
      singleOpening && (
        <button
          className={MENU_ITEM_CLASS}
          data-testid={tid(view, 'opening-flip')}
          onClick={run(() => execute('opening.flip', { id: singleOpening.id }))}
        >
          <FlipHorizontal2 className="h-4 w-4" />
          {t('floormap.selection.flipOpening', 'Vänd öppning (F)')}
        </button>
      ),
    swap: () =>
      (swapChoices.length > 0 || swapQuery) && (
        <>
          <button
            className={MENU_ITEM_CLASS}
            data-testid={tid(view, 'swap')}
            aria-expanded={swapOpen}
            onClick={() => {
              setSwapOpen((o) => !o);
              setSwapQuery('');
            }}
          >
            <ArrowLeftRight className="h-4 w-4" />
            {t('contextMenu.swapWith', 'Byt mot…')}
            <ChevronRight className={`ml-auto h-3.5 w-3.5 text-gray-400 transition-transform ${swapOpen ? 'rotate-90' : ''}`} />
          </button>
          {swapOpen && (
            <div className="mb-1 ml-6 max-h-48 overflow-y-auto border-l pl-1" data-testid={tid(view, 'swap-list')}>
              {/* Letters filter the list where it stands; no field until the list is open (Carl 10 dec). */}
              <input
                autoFocus
                value={swapQuery}
                onChange={(e) => setSwapQuery(e.target.value)}
                onKeyDown={(e) => {
                  // Letters are the search, not the planner's shortcuts; Esc still closes the menu.
                  if (e.key !== 'Escape') e.stopPropagation();
                  if (e.key === 'Enter' && swapChoices[0]) run(swapChoices[0].pick)();
                }}
                placeholder={t('contextMenu.swapSearch', 'Skriv för att söka…')}
                data-testid={tid(view, 'swap-search')}
                className="mb-0.5 h-7 w-full rounded border-0 bg-transparent px-2 text-xs text-gray-700 placeholder:text-gray-400 focus:bg-gray-50 focus:outline-none"
              />
              {swapQuery && swapChoices.length === 0 && (
                <p className="px-2 py-1 text-xs text-gray-400">{t('contextMenu.swapNone', 'Inget som heter så')}</p>
              )}
              {swapChoices.map((c, i) => (
                <button
                  key={c.id}
                  className={`${MENU_ITEM_CLASS} ${swapQuery && i === 0 ? 'bg-gray-100' : ''}`}
                  data-testid={`${tid(view, 'swap')}-${c.id}`}
                  onClick={run(c.pick)}
                >
                  {c.label}
                  {swapQuery && i === 0 && <span className="ml-auto text-[11px] text-gray-400">↵</span>}
                </button>
              ))}
            </div>
          )}
        </>
      ),
    boardStand: () => <BoardStandButton selected={selected} className={MENU_ITEM_CLASS} onDone={onClose} />,
    shelfBetween: () => <ShelfBetweenButton selected={selected} className={MENU_ITEM_CLASS} onDone={onClose} />,
    tidyUp: () => <TidyUpButton selected={selected} className={MENU_ITEM_CLASS} onDone={onClose} />,
    shuffleBooks: () => <ShuffleBooksButton selected={selected} className={MENU_ITEM_CLASS} onDone={onClose} />,
    fillToWall: () => <FillToWallButton selected={selected} className={MENU_ITEM_CLASS} onDone={onClose} />,
    earlier: () => <EarlierMenuRow selected={selected} className={MENU_ITEM_CLASS} onDone={onClose} />,
    splitObject: () => <SplitObjectRow selected={selected} at={ctx.worldAt ?? null} className={MENU_ITEM_CLASS} onDone={onClose} />,
    showOnly: () =>
      offer &&
      !isolated && (
        <button
          className={MENU_ITEM_CLASS}
          data-testid="show-only"
          onClick={run(() => showOnly(ids, t('floormap.selection.furnitureName', 'Egen möbel')))}
        >
          <Focus className="h-4 w-4" />
          {showOnlyLabel(offer, t)}
        </button>
      ),
    group: () => <GroupButton selected={selected} className={MENU_ITEM_CLASS} onDone={onClose} />,
    arrange: () => selected.length > 1 && <ArrangeMenuItems itemClass={MENU_ITEM_CLASS} onDone={onClose} />,
    splitWall: () => {
      if (!singleWall || singleWall.locked || !handCut) return null;
      if ('t' in handCut) {
        const at = handCut.t;
        return (
          <button
            className={MENU_ITEM_CLASS}
            data-testid={tid(view, 'split-wall')}
            onClick={run(() => splitWallByHand(singleWall.id, at, clickT))}
          >
            <Scissors className="h-4 w-4" />
            {handCut.tee
              ? t('contextMenu.splitWallAtTee', 'Dela väggen här, vid tvärväggen')
              : t('contextMenu.splitWall', 'Dela väggen här')}
          </button>
        );
      }
      return (
        handCut.blocked === 'opening' && (
          <div
            className={`${MENU_ITEM_CLASS} cursor-default text-gray-400 hover:bg-transparent`}
            data-testid={tid(view, 'split-wall-blocked')}
          >
            <Scissors className="h-4 w-4" />
            {t('contextMenu.splitWallOpening', 'Dela väggen: inte genom en dörr eller ett fönster. Klicka bredvid.')}
          </div>
        )
      );
    },
    roundCorner: () =>
      roundCorner && (
        <button
          className={MENU_ITEM_CLASS}
          data-testid="context-round-corner"
          onClick={run(() => {
            // From a room: the wall carries the bend, so it is the wall that gets selected and its grip shown.
            if (singleRoom) store().setSelectedShapeIds([roundCorner.wallId]);
            ui().openWallCorner(roundCorner.wallId, roundCorner.end);
          })}
        >
          <CornerUpRight className="h-4 w-4" />
          {roundCorner.radiusMM > 0
            ? t('contextMenu.roundCornerChange', 'Ändra det rundade hörnet ({{mm}} mm)', {
                mm: roundCorner.radiusMM.toLocaleString('sv-SE'),
              })
            : t('contextMenu.roundCorner', 'Runda hörnet: en böj i stället för ett skarpt hörn')}
        </button>
      ),
    select: () => {
      const inRoom = similar && similar.inRoom.length > 1;
      const inPlan = similar && similar.inPlan.length > similar.inRoom.length;
      if (!singleWall && !chain && !inRoom && !inPlan) return null;
      return (
        <Sub icon={ListChecks} label={t('contextMenu.selectMenu', 'Markera')} testId={tid(view, 'sub-select')}>
          {singleWall && !chain && <ChainMissing />}
          {wallRun.length > 1 && (
            <button className={MENU_ITEM_CLASS} data-testid={view === 'plan' ? 'select-wall-run' : '3d-select-wall-run'} onClick={run(() => store().setSelectedShapeIds(wallRun))}>
              <MoveHorizontal className="h-4 w-4" />
              {t('floormap.selection.wallRunMore', 'Markera hela väggen ({{n}} delar)', { n: wallRun.length })}
            </button>
          )}
          {chain && (
            <button className={MENU_ITEM_CLASS} data-testid={view === 'plan' ? 'select-wall-chain' : '3d-select-wall-chain'} onClick={run(() => selectChain(chain))}>
              <Spline className="h-4 w-4" />
              {chainLabel(chain, t)}
            </button>
          )}
          {similar && inRoom && (
            <button
              className={MENU_ITEM_CLASS}
              data-testid={tid(view, 'select-similar-room')}
              onClick={run(() => store().setSelectedShapeIds(similar.inRoom))}
            >
              <ListChecks className="h-4 w-4" />
              {t('contextMenu.selectSimilarRoom', 'Markera alla likadana i rummet ({{count}})', { count: similar.inRoom.length })}
            </button>
          )}
          {similar && inPlan && (
            <button
              className={MENU_ITEM_CLASS}
              data-testid={tid(view, 'select-similar-plan')}
              onClick={run(() => store().setSelectedShapeIds(similar.inPlan))}
            >
              <ListChecks className="h-4 w-4" />
              {t('contextMenu.selectSimilarPlan', 'Markera alla likadana på planen ({{count}})', { count: similar.inPlan.length })}
            </button>
          )}
        </Sub>
      );
    },
    wallView: () =>
      singleWall &&
      wallRoom && (
        <button
          className={MENU_ITEM_CLASS}
          data-testid={tid(view, 'wall-view')}
          onClick={run(() =>
            ui().setElevationRequest({
              roomShapeId: wallRoom.id,
              wallId: singleWall.id,
            }),
          )}
        >
          <PanelTop className="h-4 w-4" />
          {t('floormap.selection.wallView', 'Väggvy')}
        </button>
      ),
    lookCloser: () =>
      ctx.lookAt && (
        <button
          className={MENU_ITEM_CLASS}
          data-testid="3d-wall-look-closer"
          onClick={run(() => useLookCloser.getState().lookAt(ctx.lookAt!))}
        >
          <Eye className="h-4 w-4" />
          {t('floormap.wallMenu.lookCloser', 'Titta närmare (flytta vyn hit)')}
        </button>
      ),
    roomOwn: () =>
      singleRoom && isSketchCopy(singleRoom) && (
        <button
          className={MENU_ITEM_CLASS}
          data-testid="context-room-own"
          title={t('floormap.sketchCopy.hint', 'Kopian räknas inte i projektet: inga arbeten, inköp eller mängder hämtas härifrån.')}
          onClick={run(() => {
            execute('shape.update', { id: singleRoom.id, updates: ownRoomUpdates(singleRoom) });
            toast.success(t('floormap.sketchCopy.made', '{{name}} är nu ett eget rum i projektet', { name: singleRoom.name || t('floormap.sketchCopy.theRoom', 'Rummet') }));
          })}
        >
          <Plus className="h-4 w-4" />
          {t('floormap.sketchCopy.make', 'Gör kopian till ett eget rum i projektet')}
        </button>
      ),
    roomViews: () =>
      singleRoom && (
        <>
          <button
            className={MENU_ITEM_CLASS}
            data-testid="context-room-wall-view"
            onClick={run(() => ui().setElevationRequest({ roomShapeId: singleRoom.id }))}
          >
            <PanelTop className="h-4 w-4" />
            {t('contextMenu.roomWallView', 'Väggvy: rummets väggar rakt framifrån')}
          </button>
          <button
            className={MENU_ITEM_CLASS}
            data-testid="context-room-3d"
            onClick={run(() => {
              ui().setWalkRoomId(null);
              ui().setFocusRoomId(singleRoom.id);
              store().setViewMode('3d');
            })}
          >
            <Box className="h-4 w-4" />
            {t('contextMenu.room3d', '3D: se rummet i 3D')}
          </button>
          <button
            className={MENU_ITEM_CLASS}
            data-testid="context-room-walk"
            onClick={run(() => {
              ui().setFocusRoomId(singleRoom.id);
              ui().setWalkRoomId(singleRoom.id);
              store().setViewMode('3d');
            })}
          >
            <Footprints className="h-4 w-4" />
            {t('contextMenu.roomWalk', 'Gå: stå i rummet och titta dig omkring')}
          </button>
        </>
      ),
    roomFocus: () =>
      singleRoom && (
        <button
          className={MENU_ITEM_CLASS}
          data-testid="context-room-focus"
          onClick={run(() => (roomFocus?.roomId === singleRoom.id ? showWholeHome() : showOnlyRoom(singleRoom.id)))}
        >
          <Focus className="h-4 w-4" />
          {roomFocus?.roomId === singleRoom.id
            ? t('floormap.roomFocus.exit', 'Visa hela bostaden')
            : t('floormap.roomFocus.menu', 'Bara rummet: dölj resten av bostaden')}
        </button>
      ),
    roomPapers: () =>
      singleRoom && (
        <>
          <button
            className={MENU_ITEM_CLASS}
            data-testid="context-room-takeoff"
            onClick={run(() => ui().setRoomPanelId(singleRoom.id, null, 'room-takeoff'))}
          >
            <Calculator className="h-4 w-4" />
            {t('roomTakeoffOpen.menu', 'Mängder: golv, vägg, list, bänkskiva att köpa')}
          </button>
          <button
            className={MENU_ITEM_CLASS}
            data-testid="context-room-sheet"
            onClick={run(() => ui().setDrawingSheet({ kind: 'room', roomId: singleRoom.id }))}
          >
            <FileText className="h-4 w-4" />
            {t('drawingSheet.roomSheetMenu', 'Rumsblad: väggarna, planen och taket på ett blad, som PDF')}
          </button>
        </>
      ),
    phase: () =>
      selected.some(isPhaseable) && (
        <Sub icon={Layers} label={t('contextMenu.phaseMenu', 'Befintligt, rivs eller nytt')} testId={tid(view, 'sub-phase')}>
          <PhaseMenuItems shapes={selected} part={wallPart} itemClass={MENU_ITEM_CLASS} onDone={onClose} />
        </Sub>
      ),
    mirror: () =>
      selected.some((s) => s.type !== 'opening' && s.type !== 'wall' && s.type !== 'room' && !s.locked) && (
        <>
          <button
            className={MENU_ITEM_CLASS}
            data-testid={tid(view, 'menu-mirror')}
            onClick={run(() => execute('selection.mirror', { ids, direction: 'horizontal' }))}
          >
            <FlipHorizontal2 className="h-4 w-4" />
            {t('floormap.selection.mirrorH', 'Spegla horisontellt')}
          </button>
          <button
            className={MENU_ITEM_CLASS}
            data-testid={tid(view, 'menu-mirror-v')}
            onClick={run(() => execute('selection.mirror', { ids, direction: 'vertical' }))}
          >
            <FlipVertical2 className="h-4 w-4" />
            {t('floormap.selection.mirrorV', 'Spegla vertikalt')}
          </button>
        </>
      ),
    hide: () =>
      selected.some(isHideable) && (
        <button
          className={MENU_ITEM_CLASS}
          data-testid={view === 'plan' ? 'selection-hide' : '3d-menu-hide'}
          onClick={run(() => {
            if (ids.some((id) => !store().selectedShapeIds.includes(id))) store().setSelectedShapeIds(ids);
            hideSelection();
          })}
        >
          <EyeOff className="h-4 w-4" />
          {t('floormap.selection.hideShort', 'Dölj på planen (räknas ändå i mängder)')}
          <Shortcut>⌘⇧H</Shortcut>
        </button>
      ),
    duplicate: () => (
      <button className={MENU_ITEM_CLASS} data-testid={tid(view, 'duplicate')} onClick={run(() => execute('selection.duplicate', { ids }))}>
        <CopyPlus className="h-4 w-4" />
        {t('contextMenu.duplicate', 'Duplicera')}
        <Shortcut>⌘D</Shortcut>
      </button>
    ),
    copy: () => (
      <button
        className={MENU_ITEM_CLASS}
        data-testid={tid(view, 'copy')}
        onClick={run(() => {
          // The menu may be about a thing that is not the selection (a wall's face in 3D): copy what the menu is about.
          if (ids.some((id) => !store().selectedShapeIds.includes(id))) store().setSelectedShapeIds(ids);
          copySelection();
        })}
      >
        <Copy className="h-4 w-4" />
        {t('contextMenu.copy', 'Kopiera')}
        <Shortcut>⌘C</Shortcut>
      </button>
    ),
    saveTemplate: () => (
      <button className={MENU_ITEM_CLASS} data-testid={tid(view, 'save-template')} onClick={run(() => ui().setSaveTemplateIds(ids))}>
        <Bookmark className="h-4 w-4" />
        {t('contextMenu.saveTemplate', 'Spara som mall (hamnar sist i Objekt)')}
      </button>
    ),
    rescale: () =>
      (singleWall || singleRoom) && (
        <button className={MENU_ITEM_CLASS} data-testid="context-rescale-plan" onClick={run(() => store().setActiveTool('calibrate'))}>
          <Ruler className="h-4 w-4" />
          {t('wallRescale.menu', 'Hela planen i fel skala? Skala om allt efter ett mått')}
        </button>
      ),
    order: () =>
      selected.some((s) => s.type !== 'room') && (
        <Sub icon={BringToFront} label={t('contextMenu.orderMenu', 'Ordning: främst eller bakerst')} testId="context-sub-order">
          <button
            className={MENU_ITEM_CLASS}
            data-testid="context-bring-front"
            onClick={run(() => execute('selection.reorder', { ids, mode: 'front' }))}
          >
            <BringToFront className="h-4 w-4" />
            {t('contextMenu.bringToFront', 'Flytta främst')}
          </button>
          <button
            className={MENU_ITEM_CLASS}
            data-testid="context-send-back"
            onClick={run(() => execute('selection.reorder', { ids, mode: 'back' }))}
          >
            <SendToBack className="h-4 w-4" />
            {t('contextMenu.sendToBack', 'Flytta bakerst')}
          </button>
        </Sub>
      ),
    delete: () =>
      selected.every((s) => !s.locked) && (
        <button
          className={`${MENU_ITEM_CLASS} text-red-600 hover:bg-red-50`}
          data-testid={tid(view, 'delete', singleWall ? 'wall-delete' : 'menu-delete')}
          onClick={run(() => {
            deleteWithUndo(ids);
            store().clearSelection();
          })}
        >
          <Trash2 className="h-4 w-4" />
          {t('contextMenu.delete', 'Ta bort')}
          <Shortcut>⌫</Shortcut>
        </button>
      ),
  };

  // A thin line between groups. A row can still draw nothing (a button that does not apply), so lines that end up
  // side by side or at an end are hidden by the wrapper.
  // Fakta i raden, verb i menyn (dom 10 dec): the seldom rows lie in a fold (Sätt in where its rows would stand,
  // Bygg och ordna and Mer after the open rows); Senast lifts the two last used out of their folds to the top; Ta bort
  // is last and stays in sight when the menu scrolls on a low screen.
  const recentIds = (recent[kind] ?? []).filter((id): id is MenuRowId => menuOf(kind, view).some((r) => r.id === id) && !!foldOf(kind, id as MenuRowId));
  // A click on a row in a fold (not on one that only opens a list under it) makes it the newest in Senast.
  const remember = (id: MenuRowId) => (e: React.MouseEvent) => {
    const button = (e.target as Element).closest('button');
    // After the click has done its work: remembering moves the row to Senast, which would remount it mid-click.
    if (button && !button.hasAttribute('aria-expanded')) window.setTimeout(() => rememberMenuRow(kind, id), 0);
  };
  const out: React.ReactNode[] = [];
  const lifted: React.ReactNode[] = [];
  const folded: Record<MenuFold, React.ReactNode[]> = { insert: [], build: [], more: [] };
  let insertSlot = -1;
  let removeRow: React.ReactNode = null;
  let lastGroup: MenuGroup | null = null;
  for (const spec of menuOf(kind, view)) {
    const node = rows[spec.id]();
    if (node === null || node === false || node === undefined || (Array.isArray(node) && !node.length)) continue;
    const fold = foldOf(kind, spec.id);
    if (fold) {
      const kept = (
        <div key={spec.id} className="contents" onClickCapture={remember(spec.id)}>
          {node}
        </div>
      );
      if (recentIds.includes(spec.id)) lifted[recentIds.indexOf(spec.id)] = kept;
      else folded[fold].push(kept);
      if (fold === 'insert' && insertSlot < 0) {
        if (lastGroup && lastGroup !== spec.group) out.push(<div key={`line-${spec.id}`} className="menu-line my-1 h-px bg-gray-100" />);
        insertSlot = out.length;
        lastGroup = spec.group;
      }
      continue;
    }
    if (spec.group === 'remove') {
      removeRow = node;
      continue;
    }
    if (lastGroup && lastGroup !== spec.group) out.push(<div key={`line-${spec.id}`} className="menu-line my-1 h-px bg-gray-100" />);
    out.push(<React.Fragment key={spec.id}>{node}</React.Fragment>);
    lastGroup = spec.group;
  }
  if (insertSlot >= 0 && folded.insert.length)
    out.splice(
      insertSlot,
      0,
      <Fold key="fold-insert" icon={DoorOpen} label={t('contextMenu.foldInsert', 'Sätt in')} testId={tid(view, 'fold-insert')}>
        {folded.insert}
      </Fold>,
    );
  const shownLifted = lifted.filter(Boolean);
  if (shownLifted.length)
    out.unshift(
      <p key="recent-label" className="px-2 pb-0.5 pt-1 text-[11px] text-gray-500" data-testid={tid(view, 'menu-recent')}>
        {t('contextMenu.recent', 'Senast')}
      </p>,
      ...shownLifted,
      <div key="line-recent" className="menu-line my-1 h-px bg-gray-100" />,
    );
  if (folded.build.length || folded.more.length) out.push(<div key="line-folds" className="menu-line line-folds my-1 h-px bg-gray-100" />);
  if (folded.build.length)
    out.push(
      <Fold key="fold-build" icon={Hammer} label={t('contextMenu.foldBuild', 'Bygg och ordna')} testId={tid(view, 'fold-build')}>
        {folded.build}
      </Fold>,
    );
  if (folded.more.length)
    out.push(
      <Fold key="fold-more" icon={MoreHorizontal} label={t('contextMenu.foldMore', 'Mer')} testId={tid(view, 'fold-more')}>
        {folded.more}
      </Fold>,
    );
  if (removeRow)
    out.push(
      // The plan's menu goes on after these rows (På väggen här), so Ta bort is pinned only where it ends the menu.
      <div
        key="remove"
        className={view === 'plan' ? 'border-t border-gray-100 pt-1' : 'sticky -bottom-1 -mx-1 -mb-1 border-t border-gray-100 bg-white px-1 pb-1 pt-1'}
        data-testid="menu-remove"
      >
        {removeRow}
      </div>,
    );
  return (
    <div
      className="contents [&:not(:has(.fold-body>*))>.line-folds]:hidden [&>.menu-line+.menu-line]:hidden [&>.menu-line:first-child]:hidden [&>.menu-line:last-child]:hidden"
      data-testid="menu-rows"
    >
      {out}
    </div>
  );
}
