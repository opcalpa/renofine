/**
 * The selection row's ⋯ (avskalningen 31 okt, granskning.md § 2): what is used now and then sits
 * one click away, so the row shows about five things. Every item keeps its keyboard shortcut and
 * its place in the right-click menu; nothing is removed, only moved.
 */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { MoreHorizontal } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { BUTTON_CLASS } from './FloatingSelectionInputs';

export function SelectionMore({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button className={BUTTON_CLASS} title={t('floormap.selection.more', 'Mer för det markerade')} data-testid="selection-more">
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        side="bottom"
        // Always down from the row: flipped up it ran under the planner's top bar, which the popover cannot see.
        avoidCollisions={false}
        collisionPadding={12}
        onOpenAutoFocus={(e) => e.preventDefault()}
        // Never past the window's bottom: a long ⋯ (Väggtyp folded out) scrolls instead.
        className="flex max-h-[var(--radix-popover-content-available-height)] w-auto min-w-[14rem] max-w-[22rem] flex-col items-stretch gap-0.5 overflow-y-auto p-1.5"
        data-testid="selection-more-menu"
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

/** One row in ⋯: an icon, what it does, and its shortcut when it has one. */
export function MoreItem({ icon: Icon, label, shortcut, onClick, testId }: { icon: LucideIcon; label: string; shortcut?: string; onClick: () => void; testId?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      className="flex h-8 items-center gap-2 rounded-md px-2 text-left text-xs font-medium text-gray-700 transition-colors hover:bg-gray-100"
    >
      <Icon className="h-4 w-4 shrink-0 text-gray-500" />
      <span className="flex-1">{label}</span>
      {shortcut && <span className="text-[11px] text-gray-400">{shortcut}</span>}
    </button>
  );
}

/** A row of inputs inside ⋯ (height, colour, the floor), wrapping instead of running off. */
export const MoreRow = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-center gap-0.5">{children}</div>;
