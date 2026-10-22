/**
 * One row of Lager's tree: name, a small number, an eye and ⋯ (Visa på planen · Detaljer · Dölj ·
 * Flytta till rum · Ta bort). The eye and ⋯ show on hover and on the marked row, so a long tree reads
 * as names; a hidden thing keeps its crossed eye so it is found again. Every menu line says what it
 * does to what ("Dölj golvet och 2 zoner i Kök"), and Ta bort is last and red.
 */

import { memo, type DragEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight, Eye, EyeOff, GripVertical, MoreHorizontal } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import type { HomeNode } from './homeTree';

export interface RowMenu {
  hide?: { label: string; title: string };
  details?: boolean;
  /** Rooms it may be moved to (a free-standing object). */
  rooms?: { id: string; label: string }[];
  remove?: string;
  extra?: { label: string; onSelect: () => void; testId: string }[];
}

interface TreeRowProps {
  node: HomeNode;
  depth: number;
  expanded: boolean;
  selected: boolean;
  menu: RowMenu;
  onClick: (node: HomeNode, add: boolean) => void;
  onToggle: (key: string) => void;
  onEye: (node: HomeNode) => void;
  onShow: (node: HomeNode) => void;
  onDetails: (node: HomeNode) => void;
  onMove: (node: HomeNode, roomShapeId: string) => void;
  onRemove: (node: HomeNode) => void;
  onDragStart?: (node: HomeNode, e: DragEvent) => void;
  onDrop?: (node: HomeNode, e: DragEvent) => void;
  dropTarget?: boolean;
  /** Asked for by "Hör till": outlined for a moment so the eye finds it. */
  flash?: boolean;
  onHint?: (hint: string | null) => void;
  children?: ReactNode;
}

/** Rows that only fold out: a click on their name opens them, it selects nothing. */
const FOLDERS = new Set(['walls', 'furnishing', 'electrical', 'drawings', 'outside']);

export const TreeRow = memo(function TreeRow({
  node,
  depth,
  expanded,
  selected,
  menu,
  onClick,
  onToggle,
  onEye,
  onShow,
  onDetails,
  onMove,
  onRemove,
  onDragStart,
  onDrop,
  dropTarget,
  flash,
  onHint,
}: TreeRowProps) {
  const { t } = useTranslation();
  const hasKids = node.children.length > 0;
  const off = node.hidden === 'all';
  const draggable = !!onDragStart && (node.reorder || node.movable);
  return (
    <div
      role="treeitem"
      aria-expanded={hasKids ? expanded : undefined}
      aria-selected={selected}
      data-key={node.key}
      data-testid={`tree-row-${node.kind}`}
      data-shape-id={node.shapeId}
      draggable={draggable}
      onDragStart={draggable ? (e) => onDragStart!(node, e) : undefined}
      onDragOver={onDrop ? (e) => e.preventDefault() : undefined}
      onDrop={onDrop ? (e) => onDrop(node, e) : undefined}
      className={cn(
        'group/row relative flex h-7 items-center gap-1 pr-1.5 text-xs',
        selected ? 'bg-primary/10' : 'hover:bg-gray-50',
        (dropTarget || flash) && 'outline outline-1 -outline-offset-1 outline-primary/60',
      )}
      style={{ paddingLeft: 6 + depth * 14 }}
    >
      {selected && <span aria-hidden className="absolute inset-y-0 left-0 w-0.5 bg-primary" />}
      <button
        type="button"
        tabIndex={-1}
        onClick={() => hasKids && onToggle(node.key)}
        className={cn('flex h-5 w-4 shrink-0 items-center justify-center text-gray-400', hasKids ? 'hover:text-gray-700' : 'cursor-default')}
        aria-label={hasKids ? (expanded ? t('legendDock.hide', 'Fäll ihop') : t('floormap.tree.expand', 'Fäll ut')) : undefined}
        data-testid="tree-row-chevron"
      >
        {hasKids ? expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" /> : null}
      </button>
      <button
        type="button"
        onClick={(e) => (FOLDERS.has(node.kind) ? onToggle(node.key) : onClick(node, e.shiftKey))}
        onDoubleClick={() => hasKids && !FOLDERS.has(node.kind) && onToggle(node.key)}
        className={cn(
          'flex min-w-0 flex-1 items-baseline gap-1.5 text-left',
          node.kind === 'room' ? 'font-medium text-gray-900' : 'text-gray-700',
          off && 'text-gray-400',
        )}
        title={FOLDERS.has(node.kind) ? undefined : t('floormap.tree.rowHint', 'Klicka = markera på planen och visa detaljerna')}
        data-testid="tree-row-label"
      >
        <span className="truncate">{node.label}</span>
        {node.note && <span className="shrink-0 truncate text-[11px] text-gray-400">{node.note}</span>}
        {node.hidden !== 'no' && (
          <span className="shrink-0 text-[11px] italic text-gray-400" data-testid={node.shapeId && node.kind === 'object' ? `layer-item-hidden-${node.shapeId}` : 'tree-row-hidden-note'}>
            {node.hidden === 'all' ? t('floormap.layers.itemHidden', 'dold') : t('floormap.layers.someHidden', '{{count}} dolda', { count: node.hiddenN ?? 0 })}
          </span>
        )}
      </button>
      {draggable && <GripVertical aria-hidden className="h-3 w-3 shrink-0 cursor-grab text-gray-300 opacity-0 group-hover/row:opacity-100" />}
      {node.count > 0 && <span className="shrink-0 tabular-nums text-[11px] text-gray-400">{node.count}</span>}
      {menu.hide && (
        <button
          type="button"
          onClick={() => onEye(node)}
          onMouseEnter={() => onHint?.(menu.hide!.title)}
          onMouseLeave={() => onHint?.(null)}
          onFocus={() => onHint?.(menu.hide!.title)}
          onBlur={() => onHint?.(null)}
          className={cn(
            'flex h-6 w-6 shrink-0 items-center justify-center rounded text-gray-500 hover:bg-gray-100 hover:text-gray-900 focus:opacity-100',
            node.hidden === 'no' && !selected && 'opacity-0 group-hover/row:opacity-100',
          )}
          title={menu.hide.title}
          aria-label={menu.hide.label}
          aria-pressed={node.hidden !== 'all'}
          data-testid="tree-row-eye"
        >
          {off ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className={cn('h-3.5 w-3.5', node.hidden === 'some' && 'opacity-40')} />}
        </button>
      )}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={cn(
              'flex h-6 w-6 shrink-0 items-center justify-center rounded text-gray-500 hover:bg-gray-100 hover:text-gray-900 focus:opacity-100 data-[state=open]:opacity-100',
              !selected && 'opacity-0 group-hover/row:opacity-100',
            )}
            aria-label={t('floormap.tree.more', 'Mer för {{name}}', { name: node.label })}
            data-testid="tree-row-more"
          >
            <MoreHorizontal className="h-3.5 w-3.5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" side="right" className="z-[80] w-64 text-xs" data-testid="tree-row-menu">
          <DropdownMenuItem onSelect={() => onShow(node)} data-testid="tree-menu-show">
            {t('floormap.tree.showOnPlan', 'Visa på planen')}
          </DropdownMenuItem>
          {menu.details && (
            <DropdownMenuItem onSelect={() => onDetails(node)} data-testid="tree-menu-details">
              {t('floormap.tree.details', 'Detaljer')}
            </DropdownMenuItem>
          )}
          {menu.hide && (
            <DropdownMenuItem onSelect={() => onEye(node)} data-testid="tree-menu-hide">
              <span className="whitespace-normal">{menu.hide.label}</span>
            </DropdownMenuItem>
          )}
          {menu.rooms && menu.rooms.length > 0 && (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger data-testid="tree-menu-move">{t('floormap.tree.moveToRoom', 'Flytta till rum')}</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="z-[81] max-h-72 overflow-y-auto text-xs">
                {menu.rooms.map((r) => (
                  <DropdownMenuItem key={r.id} onSelect={() => onMove(node, r.id)}>
                    {r.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          )}
          {menu.extra?.map((x) => (
            <DropdownMenuItem key={x.testId} onSelect={x.onSelect} data-testid={x.testId}>
              <span className="whitespace-normal">{x.label}</span>
            </DropdownMenuItem>
          ))}
          {menu.remove && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => onRemove(node)} className="text-red-700 focus:text-red-700" data-testid="tree-menu-remove">
                <span className="whitespace-normal">{menu.remove}</span>
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
});
