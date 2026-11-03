/**
 * The building blocks the details panels share (Väggdetaljer, Golvdetaljer),
 * so a section, a paint chip row and a text field look and behave the same
 * wherever they appear.
 */

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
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

export const Section = ({ title, children, testId }: { title: React.ReactNode; children: React.ReactNode; testId?: string }) => (
  <section className="border-b px-4 py-3.5" data-testid={testId}>
    <h4 className="mb-2.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500">{title}</h4>
    {children}
  </section>
);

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

/** A heading over a few rows ("Mot Kök", "Golvet"); no frame of its own. */
export const RowGroup = ({ title, children, testId }: { title: React.ReactNode; children: React.ReactNode; testId?: string }) => (
  <section data-testid={testId}>
    <h4 className="px-4 pb-1 pt-3.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500">{title}</h4>
    <div className="divide-y divide-gray-100">{children}</div>
  </section>
);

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
  return (
  <div data-testid={`row-${id}`} data-open={(open && (!fixed || reads)) || undefined}>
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
      <span className={cn('shrink-0 text-[13px]', open ? 'font-medium text-gray-900' : 'text-gray-500')}>{label}</span>
      <span
        ref={valueRef}
        className={cn('ml-auto min-w-0 truncate text-right text-[13px]', unset ? 'text-gray-400' : 'text-gray-900')}
        data-testid={`row-${id}-value`}
      >
        {value}
      </span>
      {(!fixed || reads) && <ChevronRight className={cn('h-3.5 w-3.5 shrink-0 text-gray-400 transition-transform', open && 'rotate-90')} />}
    </button>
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
}: {
  label: string;
  options: { value: T; label: string }[];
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
    <p className="mb-1.5 text-[11px] text-gray-500">{label}</p>
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
      {options.map((o) => (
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
      ))}
    </div>
  </div>
  );
};
