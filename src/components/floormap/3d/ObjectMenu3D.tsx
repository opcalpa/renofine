/**
 * Right-click on an object or an opening in 3D and in the wall view: the same rows as the plan's menu, from one list
 * (editor/menu/menuSpec), with the rows a view leaves out said there and why.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useFloorMapStore } from '../store';
import { getObjectDef } from '../editor/objects/objectModel';
import { MenuRows } from '../editor/menu/MenuRows';
import type { MenuView } from '../editor/menu/menuSpec';
import type { FloorMapShape } from '../types';

const WIDTH = 300;

interface Props {
  x: number;
  y: number;
  onClose: () => void;
  view?: Exclude<MenuView, 'plan'>;
}

export function ObjectMenu3D({ x, y, onClose, view = '3d' }: Props) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const shapes = useFloorMapStore((s) => s.shapes);
  const ids = useFloorMapStore((s) => s.selectedShapeIds);
  const selected = useMemo(() => shapes.filter((s) => ids.includes(s.id) && !s.locked), [shapes, ids]);
  const single = selected.length === 1 ? selected[0] : null;

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Esc closes the menu and nothing else: the scene's Esc would let go of the selection or the möbelvy too.
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [onClose]);

  if (!selected.length) return null;
  const def = single ? getObjectDef(single) : undefined;
  const title = single
    ? single.name?.trim() ||
      (def
        ? t(def.nameKey, def.name)
        : single.type === 'opening'
          ? single.openingKind === 'window'
            ? t('floormap.instructions.window', 'Fönster')
            : t('floormap.instructions.door', 'Dörr')
          : t('contextMenu.selection', 'Markering'))
    : wholeGroupName(selected) ?? t('contextMenu.selectionCount', '{{count}} markerade', { count: selected.length });
  const top = Math.max(8, Math.min(y, window.innerHeight - 360));

  return (
    <div
      ref={ref}
      data-testid="3d-object-menu"
      className="fixed z-[120] overflow-y-auto rounded-lg border bg-white p-1 shadow-xl [&_button]:whitespace-nowrap"
      style={{ left: Math.min(x, window.innerWidth - WIDTH - 8), top, width: WIDTH, maxHeight: window.innerHeight - top - 8 }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <p className="truncate px-2 pb-0.5 pt-1 text-[10px] font-medium uppercase tracking-wide text-gray-400">{title}</p>
      <MenuRows view={view} selected={selected} onClose={onClose} />
    </div>
  );
}

/** A whole möbel selected (every part of one group): its name, as the plan calls it (b-72: "8 markerade" in 3D). */
export function wholeGroupName(selected: FloorMapShape[]): string | null {
  const groupId = selected[0]?.groupId;
  if (!groupId || !selected.every((s) => s.groupId === groupId)) return null;
  return selected.find((s) => s.isGroupLeader)?.name?.trim() || null;
}
