/**
 * The building blocks the details panels share (Väggdetaljer, Golvdetaljer),
 * so a section, a paint chip row and a text field look and behave the same
 * wherever they appear.
 */

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Info } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { WALL_PAINT_CHIPS } from '../utils/roomFinish';

/**
 * A panel opened to look, not to change (a phone, a read-only share): rows show
 * their value and open nothing, controls are greyed. Rows that only state facts
 * (`info`: quantities, a cut list) still open.
 */
const PanelReadOnly = createContext(false);
export const PanelReadOnlyProvider = PanelReadOnly.Provider;
export const usePanelReadOnly = () => useContext(PanelReadOnly);
/** The panels stand alone, with no app around them (the landing page's scene): links to other pages are hidden. */
const PanelStandalone = createContext(false);
export const PanelStandaloneProvider = PanelStandalone.Provider;
export const usePanelStandalone = () => useContext(PanelStandalone);
/**
 * A link visitor (/r/:kod) stands outside the project: no jobs and no purchases. Not the same as standalone: the
 * landing page's scene shows the demo's jobs in the room (blind review 3 nov), the share link hid them there too.
 */
const PanelVisitor = createContext(false);
export const PanelVisitorProvider = PanelVisitor.Provider;
export const usePanelVisitor = () => useContext(PanelVisitor);

export const Section = ({ title, children, testId }: { title: React.ReactNode; children: React.ReactNode; testId?: string }) => (
  <section className="border-b px-4 py-3.5" data-testid={testId}>
    <h4 className="mb-2.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500">{title}</h4>
    {children}
  </section>
);

/**
 * How something works, behind an ⓘ beside its label: read once, not furniture under every open row
 * (avskalningen 31 okt, kort 3). A line that says a consequence ("Hantverkaren ser den") stays as text.
 */
export const Hint = ({ text, testId, className, style }: { text: React.ReactNode; testId?: string; className?: string; style?: React.CSSProperties }) => {
  const { t } = useTranslation();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t('panelHint.how', 'Hur det fungerar')}
          data-testid={testId ?? 'panel-hint'}
          onClick={(e) => e.stopPropagation()}
          style={style}
          className={cn('inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700', className)}
        >
          <Info className="h-3.5 w-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="z-[300] w-64 p-3 text-xs leading-relaxed text-gray-700" data-testid={`${testId ?? 'panel-hint'}-text`}>
        {text}
      </PopoverContent>
    </Popover>
  );
};

/**
 * A panel reads as a list of rows: each shows its state in one line and opens
 * its controls on a click. One row open at a time per panel.
 */
export function useOpenRow(resetKey: unknown, initial: string | null = null) {
  const [openId, setOpenId] = useState<string | null>(initial);
  // Only another wall/room/zone starts over; an edit that changes `initial` does not.
  const initialRef = useRef(initial);
  initialRef.current = initial;
  useEffect(() => setOpenId(initialRef.current), [resetKey]);
  const toggle = (id: string) => setOpenId((cur) => (cur === id ? null : id));
  return { openId, toggle, setOpenId };
}

/** Which folding groups are open, by key, the same in every room (Carl 17 dec). Closed until opened. */
const GROUPS_OPEN_KEY = 'rf-room-groups';
const readOpenGroups = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(GROUPS_OPEN_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};
function useGroupOpen(key: string | undefined, reveal: boolean) {
  const [open, setOpen] = useState(() => !key || readOpenGroups().includes(key));
  const set = (next: boolean) => {
    setOpen(next);
    if (!key) return;
    const rest = readOpenGroups().filter((k) => k !== key);
    try {
      localStorage.setItem(GROUPS_OPEN_KEY, JSON.stringify(next ? [...rest, key] : rest));
    } catch {
      // Private mode: it just is not remembered.
    }
  };
  // A row asked for from elsewhere (the ceiling in 3D, the floor strip in the wall view) opens its group.
  useEffect(() => {
    if (reveal && key) setOpen(true);
  }, [reveal, key]);
  return [open, set] as const;
}

/**
 * A folding group's head when closed: what is in it, in a few words and a swatch (Golvet ▦ Ek · Rak stav · Nytt
 * golv), or a count of what waits on you (Från fotona 4). A count of facts would nag, so facts never get one.
 */
export interface GroupFold {
  /** Remembers it open or closed, the same in every room. */
  key: string;
  summary?: React.ReactNode;
  swatch?: string | null;
  /** What waits on you in it: things to set out or draw. */
  count?: number;
  /** A row in it is asked for (or open): the group opens. */
  reveal?: boolean;
}

/** A heading over a few rows ("Mot Kök", "Golvet"); no frame of its own. With `fold`, it folds to one line. */
export const RowGroup = ({ title, children, testId, fold }: { title: React.ReactNode; children: React.ReactNode; testId?: string; fold?: GroupFold }) => {
  const [open, setOpen] = useGroupOpen(fold?.key, !!fold?.reveal);
  if (!fold)
    return (
      <section data-testid={testId}>
        {/* Thin: the rows carry the panel, the heading only groups them (avskalningen 31 okt, kort 3). */}
        <h4 className="px-4 pb-1 pt-3.5 text-[11px] text-gray-400">{title}</h4>
        <div className="divide-y divide-gray-100">{children}</div>
      </section>
    );
  return (
    <section data-testid={testId} data-open={open || undefined} className="border-b border-gray-100">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        data-testid={`group-${fold.key}-toggle`}
        className="flex h-[42px] w-full items-center gap-3 px-4 text-left hover:bg-gray-50"
      >
        <span className={cn('shrink-0 text-[13px] font-medium text-gray-900', fold.summary && !fold.count && 'w-[60px]')}>{title}</span>
        {!!fold.count && (
          <span className="flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-primary/10 px-1.5 text-[11px] font-medium text-primary" data-testid={`group-${fold.key}-count`}>
            {fold.count}
          </span>
        )}
        {!open && fold.summary && (
          <span className="flex min-w-0 flex-1 items-center gap-2 text-[13px] text-gray-600" data-testid={`group-${fold.key}-summary`}>
            {fold.swatch !== undefined && (
              <span
                className={cn('h-[14px] w-[14px] shrink-0 rounded-sm', fold.swatch === null ? 'border border-dashed border-black/25' : 'border border-black/10')}
                style={fold.swatch ? { background: fold.swatch } : undefined}
              />
            )}
            <span className="min-w-0 truncate">{fold.summary}</span>
          </span>
        )}
        <ChevronRight className={cn('h-3.5 w-3.5 shrink-0 text-gray-400 transition-transform', (open || !fold.summary) && 'ml-auto', open && 'rotate-90')} />
      </button>
      {open && <div className="divide-y divide-gray-100 border-t border-gray-100">{children}</div>}
    </section>
  );
};

/**
 * `swatch`: a CSS background for the colour or material it shows, `null` for
 * a dashed box (nothing chosen), omitted for rows that have nothing to show.
 * `unset` greys the value: the row is still there, it just says so.
 */
export const Row = ({
  id,
  label,
  value,
  swatch,
  unset,
  open,
  onToggle,
  info,
  hint,
  children,
}: {
  id: string;
  label: React.ReactNode;
  value: React.ReactNode;
  swatch?: string | null;
  unset?: boolean;
  open: boolean;
  onToggle: (id: string) => void;
  /** Only states facts, so it opens in read mode too. */
  info?: boolean;
  /** How the row works: an ⓘ beside the label while the row is open. */
  hint?: React.ReactNode;
  children: React.ReactNode;
}) => {
  const fixed = usePanelReadOnly() && !info;
  // A row opened by a click below the panel's fold scrolls into view: its controls were out of sight (blind review 27 okt).
  const clicked = useRef(false);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || !clicked.current) return;
    clicked.current = false;
    body.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [open]);
  // Read only, a value cut off with "…" opens to the whole text instead of the controls: on a phone
  // an instruction nobody could read to the end was no instruction (avskalningen 31 okt).
  const valueRef = useRef<HTMLSpanElement>(null);
  const [cut, setCut] = useState(false);
  useEffect(() => {
    if (!fixed) return;
    const el = valueRef.current;
    setCut(!!el && el.scrollWidth > el.clientWidth + 1);
  });
  const reads = fixed && (cut || open);
  // The ⓘ sits right after the label, outside the row's button (no button in a button).
  const labelRef = useRef<HTMLSpanElement>(null);
  const [hintLeft, setHintLeft] = useState<number | null>(null);
  const showHint = !!hint && open && !fixed;
  useLayoutEffect(() => {
    const el = labelRef.current;
    setHintLeft(showHint && el ? el.offsetLeft + el.offsetWidth + 4 : null);
  }, [showHint, label]);
  return (
  <div data-testid={`row-${id}`} data-open={(open && (!fixed || reads)) || undefined} className={showHint ? 'relative' : undefined}>
    <button
      type="button"
      aria-expanded={fixed && !reads ? undefined : open}
      disabled={fixed && !reads}
      onClick={() => {
        clicked.current = !open;
        onToggle(id);
      }}
      data-testid={`row-${id}-toggle`}
      className="flex h-[42px] w-full items-center gap-3 px-4 text-left hover:bg-gray-50 disabled:hover:bg-transparent"
    >
      <span
        className={cn(
          'h-[18px] w-[18px] shrink-0 rounded',
          swatch === null && 'border border-dashed border-black/25',
          swatch && 'border border-black/10'
        )}
        style={swatch ? { background: swatch } : undefined}
      />
      <span ref={labelRef} className={cn('shrink-0 text-[13px]', open ? 'font-medium text-gray-900' : 'text-gray-500', showHint && 'mr-6')}>{label}</span>
      <span
        ref={valueRef}
        className={cn('ml-auto min-w-0 truncate text-right text-[13px]', unset ? 'text-gray-400' : 'text-gray-900')}
        data-testid={`row-${id}-value`}
      >
        {value}
      </span>
      {(!fixed || reads) && <ChevronRight className={cn('h-3.5 w-3.5 shrink-0 text-gray-400 transition-transform', open && 'rotate-90')} />}
    </button>
    {showHint && hintLeft !== null && (
      <Hint text={hint} testId={`row-${id}-hint`} className="absolute top-[11px]" style={{ left: hintLeft }} />
    )}
    {open && !fixed && <div ref={body} className="pb-4 pl-[46px] pr-4">{children}</div>}
    {open && reads && (
      <div ref={body} className="whitespace-pre-wrap pb-3 pl-[46px] pr-4 text-[13px] text-gray-900" data-testid={`row-${id}-full`}>
        {value}
      </div>
    )}
  </div>
  );
};

export const Chips = ({
  value,
  onPick,
  disabled,
  testPrefix,
}: {
  value: string | null | undefined;
  onPick: (hex: string | null) => void;
  disabled?: boolean;
  testPrefix: string;
}) => {
  const { t } = useTranslation();
  const readOnly = usePanelReadOnly();
  const off = disabled || readOnly;
  return (
    <div className="flex flex-wrap gap-1.5">
      {WALL_PAINT_CHIPS.map((c) => {
        const active = value?.toLowerCase() === c.hex;
        return (
          <button
            key={c.hex}
            type="button"
            disabled={off}
            onClick={() => onPick(active ? null : c.hex)}
            title={t(c.labelKey, c.fallback)}
            aria-label={t(c.labelKey, c.fallback)}
            aria-pressed={active}
            data-testid={`${testPrefix}-${c.fallback.toLowerCase()}`}
            className={cn(
              'h-6 w-6 rounded-full border border-black/15 transition-transform hover:scale-110',
              active && 'ring-2 ring-primary ring-offset-2'
            )}
            style={{ backgroundColor: c.hex }}
          />
        );
      })}
    </div>
  );
};

export const TextField = ({
  label,
  value,
  placeholder,
  onCommit,
  disabled,
}: {
  label: string;
  value: string;
  placeholder: string;
  onCommit: (v: string) => void;
  disabled?: boolean;
}) => {
  const readOnly = usePanelReadOnly();
  const off = disabled || readOnly;
  return (
  <label className="block text-[11px] font-medium text-gray-500">
    {label}
    <input
      type="text"
      key={value}
      defaultValue={value}
      placeholder={placeholder}
      disabled={off}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') {
          e.currentTarget.value = value;
          e.currentTarget.blur();
        }
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
      onBlur={(e) => {
        const v = e.target.value.trim();
        if (v !== value) onCommit(v);
      }}
      className="mt-0.5 h-9 w-full rounded-md border bg-white px-2.5 text-sm font-normal text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:bg-gray-50"
    />
  </label>
  );
};

/** A row of mutually exclusive chips — handle style, material. */
export const Choice = <T extends string>({
  label,
  options,
  value,
  onPick,
  disabled,
  testPrefix,
  hint,
  notes,
}: {
  label: string;
  options: { value: T; label: string }[];
  /** How the choice works, behind an ⓘ beside the label. */
  hint?: React.ReactNode;
  /** A few words under each chip: what picking it does. */
  notes?: Partial<Record<T, string>>;
  /** null = several objects that differ: no chip lit. */
  value: T | null;
  onPick: (v: T) => void;
  disabled?: boolean;
  testPrefix: string;
}) => {
  const readOnly = usePanelReadOnly();
  const off = disabled || readOnly;
  return (
  <div className="mt-3">
    <p className="mb-1.5 flex items-center gap-1 text-[11px] text-gray-500">
      {label}
      {hint && <Hint text={hint} testId={`${testPrefix}-hint`} className="-my-1" />}
    </p>
    <div className={cn(notes ? 'grid grid-cols-3 gap-1.5' : 'flex flex-wrap gap-1.5')} role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const chip = (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          disabled={off}
          onClick={() => value !== o.value && onPick(o.value)}
          data-testid={`${testPrefix}-${o.value}`}
          className={cn(
            'h-7 rounded-full border px-2.5 text-xs transition-colors',
            value === o.value
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-gray-200 text-gray-700 hover:border-gray-400 hover:bg-gray-50',
          )}
        >
          {o.label}
        </button>
        );
        if (!notes) return chip;
        return (
          <span key={o.value} className="flex min-w-0 flex-col items-start gap-1">
            {chip}
            <span className={cn('px-1 text-[11px] leading-tight', value === o.value ? 'text-gray-800' : 'text-gray-500')} data-testid={`${testPrefix}-${o.value}-note`}>
              {notes[o.value]}
            </span>
          </span>
        );
      })}
    </div>
  </div>
  );
};
