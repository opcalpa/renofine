/**
 * The building blocks the details panels share (Väggdetaljer, Golvdetaljer),
 * so a section, a paint chip row and a text field look and behave the same
 * wherever they appear.
 */

import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { WALL_PAINT_CHIPS } from '../utils/roomFinish';

export const Section = ({ title, children, testId }: { title: React.ReactNode; children: React.ReactNode; testId?: string }) => (
  <section className="border-b px-4 py-3.5" data-testid={testId}>
    <h4 className="mb-2.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500">{title}</h4>
    {children}
  </section>
);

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
  return (
    <div className="flex flex-wrap gap-1.5">
      {WALL_PAINT_CHIPS.map((c) => {
        const active = value?.toLowerCase() === c.hex;
        return (
          <button
            key={c.hex}
            type="button"
            disabled={disabled}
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
}) => (
  <label className="block text-[11px] font-medium text-gray-500">
    {label}
    <input
      type="text"
      key={value}
      defaultValue={value}
      placeholder={placeholder}
      disabled={disabled}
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
