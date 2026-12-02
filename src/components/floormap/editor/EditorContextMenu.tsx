/**
 * EditorContextMenu — right-click menu for the v2 canvas (Carls återkomst-
 * önskan, omtänkt för v2). Context-aware:
 *
 * - With a selection: the actions you actually reach for (duplicate, copy,
 *   delete, rotate, wall view for a wall) — no digging in the toolbar.
 * - Always: the last 3 placed library objects as one-click "place another"
 *   (the real repeat-workflow win), quick tool switching with shortcuts,
 *   and paste when the clipboard has content.
 *
 * Plain positioned div (no Radix) so it opens exactly at the pointer and
 * closes on outside click/Escape without stealing canvas focus.
 */
import { AppearanceMenu } from './objects/AppearanceMenu';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { mergeLabel, mergeRooms } from './MergeRoomsAction';
import { choiceLabel, mergeSelectedWalls, wallMergeChoices } from './MergeWallsAction';
import { ChainMissing, chainLabel, chainOf, selectChain } from './SelectChainAction';
import { mergeableRooms } from './geometry/mergeRooms';
import {
  Layers,
  Scissors,
  ChevronRight,
  Bookmark,
  AppWindow,
  ArrowLeftRight,
  BringToFront,
  ChevronDown,
  DoorOpen,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Minus,
  MousePointer2,
  PanelTop,
  Pencil,
  RotateCw,
  Ruler,
  SendToBack,
  Square,
  Trash2,
  Type,
  Combine,
  Box,
  Footprints,
  ListChecks,
  CornerUpRight,
  Calculator,
  FileText,
  Spline,
} from 'lucide-react';
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from './state/uiStore';
import { Tool } from '../types';
import { execute } from './core/commands';
import { copySelection, clipboardSize, pasteClipboard } from './core/clipboard';
import { getRecentObjectIds } from './state/recentObjects';
import { getUnifiedObjectById } from '../objectLibrary';
import { getObjectDef } from './objects/objectModel';
import { shownObjectName } from './objects/objectName';
import { findRoomForWall } from './FloatingSelectionToolbar';
import { deleteWithUndo } from './core/deleteWithUndo';
import { ArrangeMenuItems } from './ArrangeMenu';
import { transaction } from './core/executor';
import { OPENING_KINDS } from './geometry/openingGeometry';
import { retypeChoices, retypeUpdates } from './objects/objectRetype';
import { OPENING_SWAP_OBJECTS, swapOpeningForObject } from './objects/swapForObject';
import { similarShapeIds } from './core/selectSimilar';
import { nearestRoomCorner, wallCornerTargets } from './geometry/wallCornerTargets';
import { PhaseMenuItems } from './PhaseQuickActions';
import { isPhaseable } from './phase';
import { handCutAt, listNames, wallPartAt, wallRoomNames } from './geometry/wallSplit';
import { splitWallByHand } from './wallHandCut';

interface EditorContextMenuProps {
  x: number;
  y: number;
  /** The wall right under the right-click, and where on it (0–1). */
  wallAt?: { wallId: string; t: number } | null;
  /** Where the right-click was (world), for the room's corner nearest it. */
  worldAt?: { x: number; y: number } | null;
  onClose: () => void;
}

const ITEM_CLASS =
  'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-gray-700 hover:bg-gray-100 disabled:opacity-40';

const Shortcut = ({ children }: { children: React.ReactNode }) => (
  <span className="ml-auto text-[10px] uppercase text-gray-400">{children}</span>
);

/**
 * A group in the right-click menu (avskalningen 31 okt): its rows fold out under it, so the menu
 * starts short. Open by default when it is the only thing the menu offers.
 */
function Sub({ icon: Icon, label, testId, defaultOpen = false, children }: { icon: React.FC<{ className?: string }>; label: string; testId: string; defaultOpen?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <>
      <button className={ITEM_CLASS} data-testid={testId} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon className="h-4 w-4" />
        {label}
        <ChevronRight className={`ml-auto h-3.5 w-3.5 text-gray-400 transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
      {open && <div className="mb-1 ml-6 border-l pl-1">{children}</div>}
    </>
  );
}

export const EditorContextMenu: React.FC<EditorContextMenuProps> = ({ x, y, wallAt, worldAt, onClose }) => {
  const { t } = useTranslation();
  const menuRef = useRef<HTMLDivElement>(null);
  const shapes = useFloorMapStore((s) => s.shapes);
  const selectedShapeIds = useFloorMapStore((s) => s.selectedShapeIds);

  const selected = useMemo(
    () => shapes.filter((s) => selectedShapeIds.includes(s.id) && !s.locked),
    [shapes, selectedShapeIds]
  );
  const singleWall = selected.length === 1 && selected[0].type === 'wall';
  // Two rooms side by side: the same merge as the bar's button.
  const merge = useMemo(() => (selected.length === 2 && selected.every((s) => s.type === 'room') ? mergeableRooms(selected, shapes) : null), [selected, shapes]);
  const wallChoices = useMemo(() => wallMergeChoices(selected), [selected]);
  const chain = useMemo(() => chainOf(selected, shapes, useFloorMapStore.getState().currentPlanId), [selected, shapes]);
  const wallRooms = useMemo(
    () => (singleWall ? wallRoomNames(selected[0], shapes, useFloorMapStore.getState().currentPlanId) : []),
    [singleWall, selected, shapes]
  );
  const wallRoom = singleWall
    ? findRoomForWall(selected[0], shapes, useFloorMapStore.getState().currentPlanId)
    : null;
  // A long wall past two rooms: the piece under the pointer can be torn out on its own.
  const wallPart = useMemo(
    () => (singleWall && worldAt ? wallPartAt(selected[0], shapes, useFloorMapStore.getState().currentPlanId, worldAt) : null),
    [singleWall, selected, shapes, worldAt]
  );
  // Dela väggen här: the click is the place (beslut verktyg-och-objektmeny § 2).
  const handCut = useMemo(
    () => (singleWall && worldAt ? handCutAt(selected[0], shapes, useFloorMapStore.getState().currentPlanId, worldAt) : null),
    [singleWall, selected, shapes, worldAt]
  );
  const clickT = useMemo(() => {
    const c = singleWall ? (selected[0].coordinates as { x1: number; y1: number; x2: number; y2: number }) : null;
    if (!c || !worldAt) return 0;
    const dx = c.x2 - c.x1, dy = c.y2 - c.y1;
    return ((worldAt.x - c.x1) * dx + (worldAt.y - c.y1) * dy) / (dx * dx + dy * dy || 1);
  }, [singleWall, selected, worldAt]);
  const canTransform = selected.some((s) => s.type !== 'opening' && s.type !== 'image');
  const canReorder = selected.some((s) => s.type !== 'room');
  const singleObject = selected.length === 1 && !!getObjectDef(selected[0]);
  const singleOpening = selected.length === 1 && selected[0].type === 'opening' && !!selected[0].parentWallId ? selected[0] : null;
  const [swapOpen, setSwapOpen] = useState(false);
  const singleRoom = selected.length === 1 && selected[0].type === 'room' ? selected[0] : null;
  // A wall, or a room, with a corner that can be round: the corner nearest the click (Väggdetaljer → Rundat hörn).
  // On a room the bend is still set on its walls, with the same grip: the room follows its walls.
  const roundCorner = useMemo(() => {
    const planId = useFloorMapStore.getState().currentPlanId;
    if (singleRoom) {
      const corner = worldAt ? nearestRoomCorner(shapes, planId, singleRoom, worldAt) : null;
      return corner ? { wallId: corner.wallId, end: corner.end, radiusMM: corner.radiusMM } : null;
    }
    if (!singleWall) return null;
    const targets = wallCornerTargets(shapes, planId, selected[0].id);
    if (!targets.length) return null;
    const near = wallAt && wallAt.wallId === selected[0].id ? (wallAt.t < 0.5 ? 'start' : 'end') : null;
    const target = targets.find((c) => c.end === near) ?? targets[0];
    return { wallId: selected[0].id, end: target.end, radiusMM: target.radiusMM };
  }, [singleWall, singleRoom, shapes, selected, wallAt, worldAt]);

  /** "Markera likadana": the same kind in this room, and on the whole plan (only offered when there is more than one). */
  const similar = useMemo(() => {
    if (selected.length !== 1 || selected[0].type === 'room') return null;
    const planId = useFloorMapStore.getState().currentPlanId;
    const inPlan = similarShapeIds(selected[0], shapes, planId, 'plan');
    if (inPlan.length < 2) return null;
    return { inRoom: similarShapeIds(selected[0], shapes, planId, 'room'), inPlan };
  }, [selected, shapes]);

  /** What the single selection may become, each with what picking it does. */
  const swapChoices = useMemo(() => {
    if (singleOpening) {
      const kind = singleOpening.openingKind ?? 'door';
      return [
        ...OPENING_KINDS.filter((k) => k.kind !== kind).map((k) => ({
          id: k.kind,
          label: t(k.labelKey, k.fallback),
          pick: () => execute('opening.setKind', { id: singleOpening.id, kind: k.kind }),
        })),
        ...OPENING_SWAP_OBJECTS.map((id) => getUnifiedObjectById(id))
          .filter((def): def is NonNullable<typeof def> => !!def)
          .map((def) => ({ id: def.id, label: t(def.nameKey, def.name), pick: () => swapOpeningForObject(singleOpening.id, def.id) })),
      ];
    }
    if (!singleObject) return [];
    const shape = selected[0];
    const current = getObjectDef(shape);
    const groups = retypeChoices(shape);
    const group = groups.find((g) => g.defs.some((d) => d.id === current?.id)) ?? groups[0];
    if (!group) return [];
    // A name nobody chose follows the new type; one the user wrote stays.
    const named = !!shape.name?.trim() && shape.name !== current?.name && shape.name !== (current ? t(current.nameKey, current.name) : '');
    return group.defs
      .filter((d) => d.id !== current?.id)
      .map((def) => ({
        id: def.id,
        label: t(def.nameKey, def.name),
        pick: () =>
          transaction(t('objectDetails.undoType', 'Byt typ'), () => {
            const updates = retypeUpdates(shape, def, named ? undefined : t(def.nameKey, def.name));
            if (updates) execute('shape.update', { id: shape.id, updates });
          }),
      }));
  }, [singleOpening, singleObject, selected, t]);

  const insertAt = (kind: 'door' | 'window') => {
    if (!wallAt) return;
    const placed = execute('opening.add', { wallId: wallAt.wallId, t: wallAt.t, kind });
    if (placed) useFloorMapStore.getState().setSelectedShapeIds([placed.id]);
  };

  const recentDefs = useMemo(
    () =>
      getRecentObjectIds()
        .map((id) => getUnifiedObjectById(id))
        .filter((def): def is NonNullable<typeof def> => !!def),
    []
  );

  // Close on outside pointerdown + Escape
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [onClose]);

  // Clamp to the viewport
  const style = useMemo(() => {
    const width = 240;
    const maxH = 420;
    const top = Math.max(8, Math.min(y, window.innerHeight - maxH - 8));
    return {
      left: Math.min(x, window.innerWidth - width - 8),
      top,
      maxHeight: window.innerHeight - top - 8,
    };
  }, [x, y]);

  const run = (fn: () => void) => () => {
    fn();
    onClose();
  };

  const setTool = (tool: Tool) => run(() => useFloorMapStore.getState().setActiveTool(tool));

  const ids = selected.map((s) => s.id);
  const store = useFloorMapStore.getState;

  const tools: Array<{ tool: Tool; label: string; shortcut: string; Icon: React.FC<{ className?: string }> }> = [
    { tool: 'select', label: t('floormap.tools.select', 'Välj'), shortcut: 'V', Icon: MousePointer2 },
    { tool: 'wall', label: t('floormap.tools.wall', 'Vägg'), shortcut: 'W', Icon: Minus },
    { tool: 'room', label: t('floormap.tools.room', 'Rum'), shortcut: 'R', Icon: Square },
    { tool: 'measure', label: t('floormap.tools.measure', 'Mät'), shortcut: 'T', Icon: Ruler },
    { tool: 'text', label: t('floormap.tools.text', 'Text'), shortcut: '', Icon: Type },
  ];

  return (
    <div
      ref={menuRef}
      data-testid="editor-context-menu"
      className="fixed z-[120] w-60 overflow-y-auto rounded-lg border bg-white p-1 shadow-xl"
      style={style}
      onContextMenu={(e) => e.preventDefault()}
    >
      {selected.length > 0 && (
        <>
          <p className="truncate px-2 pb-0.5 pt-1 text-[11px] font-medium text-gray-500" data-testid="context-heading">
            {selected.length === 1
              ? singleObject
                ? shownObjectName(selected[0].name, getObjectDef(selected[0]), t)
                : singleRoom
                  ? singleRoom.name || t('floorDetails.unnamed', 'Rum utan namn')
                  : singleWall
                    ? wallRooms.length
                      ? t('contextMenu.wallToward', 'Vägg mot {{rooms}}', { rooms: listNames(wallRooms, t('common.and', 'och')) })
                      : t('floormap.instructions.wall', 'Vägg')
                    : singleOpening
                      ? singleOpening.openingKind === 'window'
                        ? t('floormap.instructions.window', 'Fönster')
                        : t('floormap.instructions.door', 'Dörr')
                      : t('contextMenu.selection', 'Markering')
              : t('contextMenu.selectionCount', '{{count}} markerade', { count: selected.length })}
          </p>
          {/* Utseende first, the same rows as in 3D (En meny, tre vyer, 2 dec). */}
          <AppearanceMenu
            selected={selected}
            onMore={run(() => {
              const ui = useEditorUiStore.getState();
              if (selected.length === 1) ui.setObjectDetailsId(selected[0].id);
              else ui.setMultiDetailsOpen(true);
            })}
          />
          {merge && merge.onlyBoundaries && (
            <button className={ITEM_CLASS} data-testid="context-merge-rooms" onClick={run(() => mergeRooms(selected, merge, t))}>
              <Combine className="h-4 w-4" />
              {mergeLabel(merge, t)}
            </button>
          )}
          {/* A real wall between them: keep it as a partition (built, like a shower wall) or take it away. */}
          {merge && !merge.onlyBoundaries && (
            <>
              <button className={ITEM_CLASS} data-testid="context-merge-rooms-keep" onClick={run(() => mergeRooms(selected, merge, t, true))}>
                <Combine className="h-4 w-4" />
                {t('floormap.mergeRooms.contextKeep', 'Slå ihop rummen, behåll väggen')}
              </button>
              <button className={ITEM_CLASS} data-testid="context-merge-rooms" onClick={run(() => mergeRooms(selected, merge, t))}>
                <Combine className="h-4 w-4" />
                {mergeLabel(merge, t)}
              </button>
            </>
          )}
          {wallChoices?.map((c) => (
            <button key={c.from} className={ITEM_CLASS} data-testid={`context-merge-walls-${c.from}`} onClick={run(() => mergeSelectedWalls(selected, c, t))}>
              <Combine className="h-4 w-4" />
              {wallChoices.length === 1 ? t('floormap.mergeWalls.button', 'Slå ihop väggarna') : choiceLabel(c, t)}
            </button>
          ))}
          {selected.length > 1 && <ArrangeMenuItems itemClass={ITEM_CLASS} onDone={onClose} />}
          <button className={ITEM_CLASS} onClick={run(() => execute('selection.duplicate', { ids }))}>
            <CopyPlus className="h-4 w-4" />
            {t('contextMenu.duplicate', 'Duplicera')}
            <Shortcut>⌘D</Shortcut>
          </button>
          <button className={ITEM_CLASS} onClick={run(() => copySelection())}>
            <Copy className="h-4 w-4" />
            {t('contextMenu.copy', 'Kopiera')}
            <Shortcut>⌘C</Shortcut>
          </button>
          <button className={ITEM_CLASS} data-testid="context-save-template" onClick={run(() => useEditorUiStore.getState().setSaveTemplateIds(ids))}>
            <Bookmark className="h-4 w-4" />
            {t('contextMenu.saveTemplate', 'Spara som mall (hamnar sist i Objekt)')}
          </button>
          {roundCorner && (
            <button
              className={ITEM_CLASS}
              data-testid="context-round-corner"
              onClick={run(() => {
                // From a room: the wall carries the bend, so it is the wall that gets selected and its grip shown.
                if (singleRoom) store().setSelectedShapeIds([roundCorner.wallId]);
                useEditorUiStore.getState().openWallCorner(roundCorner.wallId, roundCorner.end);
              })}
            >
              <CornerUpRight className="h-4 w-4" />
              {roundCorner.radiusMM > 0
                ? t('contextMenu.roundCornerChange', 'Ändra det rundade hörnet ({{mm}} mm)', { mm: roundCorner.radiusMM.toLocaleString('sv-SE') })
                : t('contextMenu.roundCorner', 'Runda hörnet: en böj i stället för ett skarpt hörn')}
            </button>
          )}
          {(singleWall || chain || (similar && similar.inRoom.length > 1) || (similar && similar.inPlan.length > similar.inRoom.length)) && (
            <Sub icon={ListChecks} label={t('contextMenu.selectMenu', 'Markera')} testId="context-sub-select">
              {singleWall && !chain && <ChainMissing />}
              {chain && (
                <button className={ITEM_CLASS} data-testid="context-select-wall-chain" onClick={run(() => selectChain(chain))}>
                  <Spline className="h-4 w-4" />
                  {chainLabel(chain, t)}
                </button>
              )}
              {similar && similar.inRoom.length > 1 && (
                <button className={ITEM_CLASS} data-testid="context-select-similar-room" onClick={run(() => store().setSelectedShapeIds(similar.inRoom))}>
                  <ListChecks className="h-4 w-4" />
                  {t('contextMenu.selectSimilarRoom', 'Markera alla likadana i rummet ({{count}})', { count: similar.inRoom.length })}
                </button>
              )}
              {similar && similar.inPlan.length > similar.inRoom.length && (
                <button className={ITEM_CLASS} data-testid="context-select-similar-plan" onClick={run(() => store().setSelectedShapeIds(similar.inPlan))}>
                  <ListChecks className="h-4 w-4" />
                  {t('contextMenu.selectSimilarPlan', 'Markera alla likadana på planen ({{count}})', { count: similar.inPlan.length })}
                </button>
              )}
            </Sub>
          )}
          {singleRoom && (
            <>
              <button
                className={ITEM_CLASS}
                data-testid="context-room-wall-view"
                onClick={run(() => useEditorUiStore.getState().setElevationRequest({ roomShapeId: singleRoom.id }))}
              >
                <PanelTop className="h-4 w-4" />
                {t('contextMenu.roomWallView', 'Väggvy: rummets väggar rakt framifrån')}
              </button>
              <button
                className={ITEM_CLASS}
                data-testid="context-room-3d"
                onClick={run(() => {
                  useEditorUiStore.getState().setWalkRoomId(null);
                  useEditorUiStore.getState().setFocusRoomId(singleRoom.id);
                  store().setViewMode('3d');
                })}
              >
                <Box className="h-4 w-4" />
                {t('contextMenu.room3d', '3D: se rummet i 3D')}
              </button>
              <button
                className={ITEM_CLASS}
                data-testid="context-room-walk"
                onClick={run(() => {
                  useEditorUiStore.getState().setFocusRoomId(singleRoom.id);
                  useEditorUiStore.getState().setWalkRoomId(singleRoom.id);
                  store().setViewMode('3d');
                })}
              >
                <Footprints className="h-4 w-4" />
                {t('contextMenu.roomWalk', 'Gå runt: stå i rummet och titta dig omkring')}
              </button>
              <button
                className={ITEM_CLASS}
                data-testid="context-room-takeoff"
                onClick={run(() => useEditorUiStore.getState().setRoomPanelId(singleRoom.id, null, 'room-takeoff'))}
              >
                <Calculator className="h-4 w-4" />
                {t('roomTakeoffOpen.menu', 'Mängder: golv, vägg, list, bänkskiva att köpa')}
              </button>
              <button
                className={ITEM_CLASS}
                data-testid="context-room-sheet"
                onClick={run(() => useEditorUiStore.getState().setDrawingSheet({ kind: 'room', roomId: singleRoom.id }))}
              >
                <FileText className="h-4 w-4" />
                {t('drawingSheet.roomSheetMenu', 'Rumsblad: väggarna, planen och taket på ett blad, som PDF')}
              </button>
            </>
          )}
          {canTransform && (
            <button className={ITEM_CLASS} onClick={run(() => execute('selection.rotate', { ids }))}>
              <RotateCw className="h-4 w-4" />
              {t('contextMenu.rotate90', 'Rotera 90°')}
              <Shortcut>R</Shortcut>
            </button>
          )}
          {swapChoices.length > 0 && (
            <>
              <button className={ITEM_CLASS} data-testid="context-swap" onClick={() => setSwapOpen((o) => !o)}>
                <ArrowLeftRight className="h-4 w-4" />
                {t('contextMenu.swapWith', 'Byt mot…')}
                <ChevronDown className={`ml-auto h-3.5 w-3.5 text-gray-400 transition-transform ${swapOpen ? 'rotate-180' : ''}`} />
              </button>
              {swapOpen && (
                <div className="mb-1 ml-6 max-h-48 overflow-y-auto border-l pl-1" data-testid="context-swap-list">
                  {swapChoices.map((c) => (
                    <button key={c.id} className={ITEM_CLASS} data-testid={`context-swap-${c.id}`} onClick={run(c.pick)}>
                      {c.label}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          {selected.some(isPhaseable) && (
            <Sub icon={Layers} label={t('contextMenu.phaseMenu', 'Befintligt, rivs eller nytt')} testId="context-sub-phase">
              <PhaseMenuItems shapes={selected} part={wallPart} itemClass={ITEM_CLASS} onDone={onClose} />
            </Sub>
          )}
          {singleWall && wallRoom && (
            <button
              className={ITEM_CLASS}
              data-testid="context-wall-view"
              onClick={run(() =>
                useEditorUiStore
                  .getState()
                  .setElevationRequest({ roomShapeId: wallRoom.id, wallId: selected[0].id })
              )}
            >
              <PanelTop className="h-4 w-4" />
              {t('floormap.selection.wallView', 'Väggvy')}
            </button>
          )}
          {handCut && 't' in handCut && (
            <button className={ITEM_CLASS} data-testid="context-split-wall" onClick={run(() => splitWallByHand(selected[0].id, handCut.t, clickT))}>
              <Scissors className="h-4 w-4" />
              {handCut.tee ? t('contextMenu.splitWallAtTee', 'Dela väggen här, vid tvärväggen') : t('contextMenu.splitWall', 'Dela väggen här')}
            </button>
          )}
          {handCut && 'blocked' in handCut && handCut.blocked === 'opening' && (
            <div className={`${ITEM_CLASS} cursor-default text-gray-400 hover:bg-transparent`} data-testid="context-split-wall-blocked">
              <Scissors className="h-4 w-4" />
              {t('contextMenu.splitWallOpening', 'Dela väggen: inte genom en dörr eller ett fönster. Klicka bredvid.')}
            </div>
          )}
          {(singleWall || singleRoom) && (
            <button className={ITEM_CLASS} data-testid="context-rescale-plan" onClick={setTool('calibrate')}>
              <Ruler className="h-4 w-4" />
              {t('wallRescale.menu', 'Hela planen i fel skala? Skala om allt efter ett mått')}
            </button>
          )}
          {canReorder && (
            <Sub icon={BringToFront} label={t('contextMenu.orderMenu', 'Ordning: främst eller bakerst')} testId="context-sub-order">
              <button
                className={ITEM_CLASS}
                data-testid="context-bring-front"
                onClick={run(() => execute('selection.reorder', { ids, mode: 'front' }))}
              >
                <BringToFront className="h-4 w-4" />
                {t('contextMenu.bringToFront', 'Flytta främst')}
              </button>
              <button
                className={ITEM_CLASS}
                data-testid="context-send-back"
                onClick={run(() => execute('selection.reorder', { ids, mode: 'back' }))}
              >
                <SendToBack className="h-4 w-4" />
                {t('contextMenu.sendToBack', 'Flytta bakerst')}
              </button>
            </Sub>
          )}
          <button
            className={`${ITEM_CLASS} text-red-600 hover:bg-red-50`}
            onClick={run(() => {
              deleteWithUndo(ids);
              store().clearSelection();
            })}
          >
            <Trash2 className="h-4 w-4" />
            {t('contextMenu.delete', 'Radera')}
            <Shortcut>⌫</Shortcut>
          </button>
          <div className="my-1 h-px bg-gray-100" />
        </>
      )}

      {wallAt && (
        <>
          <p className="px-2 pb-0.5 pt-1 text-[10px] font-medium uppercase tracking-wide text-gray-400">
            {t('contextMenu.onWall', 'På väggen här')}
          </p>
          <button className={ITEM_CLASS} data-testid="context-insert-door" onClick={run(() => insertAt('door'))}>
            <DoorOpen className="h-4 w-4" />
            {t('contextMenu.insertDoor', 'Sätt in en dörr här')}
          </button>
          <button className={ITEM_CLASS} data-testid="context-insert-window" onClick={run(() => insertAt('window'))}>
            <AppWindow className="h-4 w-4" />
            {t('contextMenu.insertWindow', 'Sätt in ett fönster här')}
          </button>
          <div className="my-1 h-px bg-gray-100" />
        </>
      )}

      {recentDefs.length > 0 && (
        <>
          <p className="px-2 pb-0.5 pt-1 text-[10px] font-medium uppercase tracking-wide text-gray-400">
            {t('contextMenu.recentObjects', 'Senaste objekt')}
          </p>
          {recentDefs.map((def) => (
            <button
              key={def.id}
              className={ITEM_CLASS}
              data-testid={`context-recent-${def.id}`}
              onClick={run(() => {
                store().setActiveTool('object');
                store().setPendingObjectId(def.id);
              })}
            >
              <Pencil className="h-4 w-4 opacity-60" />
              {t(def.nameKey, def.name)}
            </button>
          ))}
          <div className="my-1 h-px bg-gray-100" />
        </>
      )}

      <Sub icon={MousePointer2} label={t('contextMenu.tools', 'Verktyg')} testId="context-sub-tools" defaultOpen={selected.length === 0}>
        {tools.map(({ tool, label, shortcut, Icon }) => (
          <button key={tool} className={ITEM_CLASS} onClick={setTool(tool)}>
            <Icon className="h-4 w-4" />
            {label}
            <Shortcut>{shortcut}</Shortcut>
          </button>
        ))}
      </Sub>

      {clipboardSize() > 0 && (
        <>
          <div className="my-1 h-px bg-gray-100" />
          <button className={ITEM_CLASS} onClick={run(() => pasteClipboard())}>
            <ClipboardPaste className="h-4 w-4" />
            {t('contextMenu.paste', 'Klistra in')}
            <Shortcut>⌘V</Shortcut>
          </button>
        </>
      )}
    </div>
  );
};
