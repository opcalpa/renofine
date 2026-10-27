import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type TileTone = "neutral" | "warm" | "attention";

interface TileProps {
  kicker: ReactNode;
  icon?: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  hint?: ReactNode;
  tone?: TileTone;
  active?: boolean;
  onClick?: () => void;
  /** Extra content under the value (rows of a summary tile). */
  children?: ReactNode;
  className?: string;
  /** Läget tiles colour the number by how it is going; the kicker stays quiet. */
  valueClassName?: string;
  ariaExpanded?: boolean;
  testId?: string;
}

const TONE = {
  neutral: { kicker: "text-muted-foreground", value: "text-foreground", ring: "ring-primary/30" },
  warm: { kicker: "text-amber-700 dark:text-amber-400", value: "text-amber-700 dark:text-amber-400", ring: "ring-amber-400/40" },
  attention: { kicker: "text-rose-700 dark:text-rose-400", value: "text-rose-700 dark:text-rose-400", ring: "ring-rose-400/40" },
} as const;

/**
 * One indicator tile — the module shape the overview and Files share.
 *
 * A kicker, one number that matters, a line under it and, at the bottom, what
 * a click does. "Väntar" tiles are warm and vanish when empty; "läget" tiles
 * stay neutral (CLAUDE.md, Modulregler). The list behind a tile is never shown
 * until someone asks for it.
 */
export function Tile({
  kicker,
  icon,
  value,
  sub,
  hint,
  tone = "neutral",
  active,
  onClick,
  children,
  className,
  valueClassName,
  ariaExpanded,
  testId,
}: TileProps) {
  const c = TONE[tone];
  const body = (
    <>
      <span className={cn("flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide", c.kicker)}>
        {icon}
        {kicker}
      </span>
      <span className={cn("font-display text-2xl font-normal leading-tight tabular-nums", valueClassName ?? c.value)}>{value}</span>
      {sub && <span className="text-xs text-muted-foreground">{sub}</span>}
      {children}
      {hint && <span className="mt-auto pt-1 text-xs text-primary">{hint}</span>}
    </>
  );
  const shell = cn(
    "flex min-h-[112px] min-w-0 flex-col gap-1 rounded-xl border bg-card p-4 text-left shadow-sm transition-shadow",
    onClick && "cursor-pointer hover:shadow-md",
    active && `ring-2 ${c.ring}`,
    className,
  );
  if (!onClick) return <div className={shell} data-testid={testId}>{body}</div>;
  return (
    <button type="button" className={shell} onClick={onClick} aria-expanded={ariaExpanded} aria-pressed={active} data-testid={testId}>
      {body}
    </button>
  );
}
