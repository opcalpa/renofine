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
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppWindow, ChevronRight, ClipboardPaste, DoorOpen, Minus, MousePointer2, Pencil, Ruler, Square, Type } from 'lucide-react';
import { useFloorMapStore } from '../store';
import { Tool } from '../types';
import { execute } from './core/commands';
import { clipboardSize, pasteClipboard } from './core/clipboard';
import { getRecentObjectIds } from './state/recentObjects';
import { getUnifiedObjectById } from '../objectLibrary';
import { getObjectDef } from './objects/objectModel';
import { shownObjectName } from './objects/objectName';
import { listNames, wallRoomNames } from './geometry/wallSplit';
import { MenuRows, MENU_ITEM_CLASS as ITEM_CLASS } from './menu/MenuRows';

interface EditorContextMenuProps {
  x: number;
  y: number;
  /** The wall right under the right-click, and where on it (0–1). */
  wallAt?: { wallId: string; t: number } | null;
  /** Where the right-click was (world), for the room's corner nearest it. */
  worldAt?: { x: number; y: number } | null;
  onClose: () => void;
}

const Shortcut = ({ children }: { children: React.ReactNode }) => (
  <span className="ml-auto text-[10px] uppercase text-gray-400">{children}</span>
);

/**
 * A group in the right-click menu (avskalningen 31 okt): its rows fold out under it, so the menu
 * starts short. Open by default when it is the only thing the menu offers.
 */
function Sub({
  icon: Icon,
  label,
  testId,
  defaultOpen = false,
  children,
}: {
  icon: React.FC<{ className?: string }>;
  label: string;
  testId: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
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

  const selected = useMemo(() => shapes.filter((s) => selectedShapeIds.includes(s.id) && !s.locked), [shapes, selectedShapeIds]);
  const singleWall = selected.length === 1 && selected[0].type === 'wall';
  const wallRooms = useMemo(
    () => (singleWall ? wallRoomNames(selected[0], shapes, useFloorMapStore.getState().currentPlanId) : []),
    [singleWall, selected, shapes],
  );
  const singleObject = selected.length === 1 && !!getObjectDef(selected[0]);
  const singleOpening = selected.length === 1 && selected[0].type === 'opening' && !!selected[0].parentWallId ? selected[0] : null;
  const singleRoom = selected.length === 1 && selected[0].type === 'room' ? selected[0] : null;
  // The wall under the click is the selection: its "Sätt in" rows are in its own menu, not twice.
  const wallAtIsSelected = !!wallAt && singleWall && selected[0].id === wallAt.wallId;

  const insertAt = (kind: 'door' | 'window') => {
    if (!wallAt) return;
    const placed = execute('opening.add', {
      wallId: wallAt.wallId,
      t: wallAt.t,
      kind,
    });
    if (placed) useFloorMapStore.getState().setSelectedShapeIds([placed.id]);
  };

  const recentDefs = useMemo(
    () =>
      getRecentObjectIds()
        .map((id) => getUnifiedObjectById(id))
        .filter((def): def is NonNullable<typeof def> => !!def),
    [],
  );

  // Close on outside pointerdown + Escape
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Esc closes the menu and nothing else, as in 3D: what is selected stays selected.
      e.stopPropagation();
      onClose();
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

  const store = useFloorMapStore.getState;

  const tools: Array<{
    tool: Tool;
    label: string;
    shortcut: string;
    Icon: React.FC<{ className?: string }>;
  }> = [
    {
      tool: 'select',
      label: t('floormap.tools.select', 'Välj'),
      shortcut: 'V',
      Icon: MousePointer2,
    },
    {
      tool: 'wall',
      label: t('floormap.tools.wall', 'Vägg'),
      shortcut: 'W',
      Icon: Minus,
    },
    {
      tool: 'room',
      label: t('floormap.tools.room', 'Rum'),
      shortcut: 'R',
      Icon: Square,
    },
    {
      tool: 'measure',
      label: t('floormap.tools.measure', 'Mät'),
      shortcut: 'T',
      Icon: Ruler,
    },
    {
      tool: 'text',
      label: t('floormap.tools.text', 'Text'),
      shortcut: '',
      Icon: Type,
    },
  ];

  return (
    <div
      ref={menuRef}
      data-testid="editor-context-menu"
      className="fixed z-[120] w-64 overflow-y-auto rounded-lg border bg-white p-1 shadow-xl"
      style={style}
      onContextMenu={(e) => e.preventDefault()}
    >
      {selected.length > 0 && (
        <>
          <p className="truncate px-2 pb-0.5 pt-1 text-[11px] font-medium text-gray-500" data-testid="context-heading">
            {selected.length === 1
              ? singleObject
                ? shownObjectName(selected[0].name, getObjectDef(selected[0]), t, selected[0])
                : singleRoom
                  ? singleRoom.name || t('floorDetails.unnamed', 'Rum utan namn')
                  : singleWall
                    ? wallRooms.length
                      ? t('contextMenu.wallToward', 'Vägg mot {{rooms}}', {
                          rooms: listNames(wallRooms, t('common.and', 'och')),
                        })
                      : t('floormap.instructions.wall', 'Vägg')
                    : singleOpening
                      ? singleOpening.openingKind === 'window'
                        ? t('floormap.instructions.window', 'Fönster')
                        : t('floormap.instructions.door', 'Dörr')
                      : t('contextMenu.selection', 'Markering')
              : t('contextMenu.selectionCount', '{{count}} markerade', {
                  count: selected.length,
                })}
          </p>
          {/* One list for the plan, the wall view and 3D (menu/menuSpec), Utseende first. */}
          <MenuRows view="plan" selected={selected} wallAt={wallAt} worldAt={worldAt} onClose={onClose} />
          <div className="my-1 h-px bg-gray-100" />
        </>
      )}

      {wallAt && !wallAtIsSelected && (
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
          <button className={ITEM_CLASS} onClick={run(() => pasteClipboard(worldAt))}>
            <ClipboardPaste className="h-4 w-4" />
            {t('contextMenu.paste', 'Klistra in')}
            <Shortcut>⌘V</Shortcut>
          </button>
        </>
      )}
    </div>
  );
};
