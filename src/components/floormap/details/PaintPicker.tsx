/**
 * One colour picker for every surface (Väggdetaljer, Golvdetaljer, Objekt-
 * detaljer, Rumsdetaljer): quick swatches, the colours this project already
 * uses (with their codes), any colour at all ("Egen", full RGB / hex), and the
 * code, make and product a painter buys by. The swatch only draws; the code
 * is the instruction.
 *
 * The hex and the rest are reported separately because they are stored
 * separately: the hex in the field the drawing already reads, the rest as a
 * PaintColour beside it.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronUp, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { cleanPaint, isStandardCode, paintSpecOf, normaliseHex, paintLabel, type PaintColour, type PaintSpec } from '@/lib/paintColour';
import { WALL_PAINT_CHIPS, wallPaintChip } from '../utils/roomFinish';
import { useFloorMapStore } from '../store';
import { projectPaints } from '../utils/projectPaints';
import { TextField } from './panelParts';

const specOf = paintSpecOf;

interface PaintPickerProps {
  hex: string | null | undefined;
  spec: PaintSpec | null | undefined;
  onHex: (hex: string | null) => void;
  onSpec: (spec: PaintSpec | null) => void;
  /** Pick a whole colour (a project colour): hex and spec in one step. */
  onPaint: (hex: string | null, spec: PaintSpec | null) => void;
  disabled?: boolean;
  testPrefix: string;
  /** Shown faded when this surface has no colour of its own (e.g. the room's). */
  inheritedHex?: string | null;
}

export function PaintPicker({ hex, spec, onHex, onSpec, onPaint, disabled, testPrefix, inheritedHex }: PaintPickerProps) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const recent = useMemo(() => projectPaints(shapes), [shapes]);
  const current = normaliseHex(hex);
  const shown = current ?? normaliseHex(inheritedHex);
  const label = paintLabel(spec);
  const [open, setOpen] = useState(!!label);

  // The native picker reports every drag step as 'input'; only its 'change'
  // (picker closed / value settled) becomes one undo step.
  const customRef = useRef<HTMLInputElement>(null);
  const onHexRef = useRef(onHex);
  onHexRef.current = onHex;
  useEffect(() => {
    const el = customRef.current;
    if (!el) return;
    const commit = () => {
      const v = normaliseHex(el.value);
      if (v) onHexRef.current(v);
    };
    el.addEventListener('change', commit);
    return () => el.removeEventListener('change', commit);
  }, []);
  useEffect(() => {
    if (customRef.current) customRef.current.value = current ?? '#ffffff';
  }, [current]);

  const setField = (field: keyof PaintSpec, value: string) => {
    onSpec(specOf(cleanPaint({ ...spec, [field]: value || null })));
  };
  const chipName = (h: string | null) => {
    const chip = wallPaintChip(h);
    return chip ? t(chip.labelKey, chip.fallback) : h;
  };

  return (
    <div data-testid={`${testPrefix}-picker`}>
      <div className="flex flex-wrap items-center gap-1.5">
        {WALL_PAINT_CHIPS.map((c) => {
          const active = current === c.hex;
          return (
            <button
              key={c.hex}
              type="button"
              disabled={disabled}
              // Clicking the active swatch takes the colour off; the code stays.
              onClick={() => onHex(active ? null : c.hex)}
              title={t(c.labelKey, c.fallback)}
              aria-label={t(c.labelKey, c.fallback)}
              aria-pressed={active}
              data-testid={`${testPrefix}-${c.fallback.toLowerCase()}`}
              className={cn(
                'h-6 w-6 rounded-full border border-black/15 transition-transform hover:scale-110',
                active && 'ring-2 ring-primary ring-offset-2',
                !current && inheritedHex && normaliseHex(inheritedHex) === c.hex && 'ring-1 ring-gray-400 ring-offset-1'
              )}
              style={{ backgroundColor: c.hex }}
            />
          );
        })}
        {/* Any colour: the system picker, full RGB. */}
        <label
          title={t('paint.custom', 'Egen kulör')}
          className={cn(
            'relative flex h-6 w-6 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-black/15 transition-transform hover:scale-110',
            current && !WALL_PAINT_CHIPS.some((c) => c.hex === current) && 'ring-2 ring-primary ring-offset-2',
            disabled && 'pointer-events-none opacity-50'
          )}
          style={{
            background:
              current && !WALL_PAINT_CHIPS.some((c) => c.hex === current)
                ? current
                : 'conic-gradient(#e11d48, #f59e0b, #84cc16, #06b6d4, #6366f1, #d946ef, #e11d48)',
          }}
        >
          <input
            type="color"
            className="absolute inset-0 cursor-pointer opacity-0"
            defaultValue={current ?? '#ffffff'}
            disabled={disabled}
            aria-label={t('paint.custom', 'Egen kulör')}
            data-testid={`${testPrefix}-custom`}
            ref={customRef}
          />
        </label>
      </div>

      {recent.length > 0 && (
        <div className="mt-2">
          <p className="mb-1 text-[11px] text-gray-500">{t('paint.inProject', 'Redan i projektet')}</p>
          <div className="flex flex-wrap gap-1.5">
            {recent.map((p) => {
              const l = paintLabel(p)!;
              const active = l === label && (p.hex ?? null) === current;
              return (
                <button
                  key={`${l}|${p.hex}`}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    onPaint(p.hex ?? null, specOf(p));
                    setOpen(true);
                  }}
                  aria-pressed={active}
                  data-testid={`${testPrefix}-recent`}
                  className={cn(
                    'flex h-7 max-w-full items-center gap-1.5 rounded-full border px-2 text-xs text-gray-700 hover:bg-gray-50',
                    active && 'border-primary bg-primary/5 ring-1 ring-primary'
                  )}
                >
                  <span className="h-4 w-4 shrink-0 rounded-full border border-black/15" style={{ backgroundColor: p.hex ?? '#f3f4f6' }} />
                  <span className="truncate">{l}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        data-testid={`${testPrefix}-more`}
        aria-expanded={open}
        className="mt-2 flex w-full items-center gap-2 rounded-md border px-2.5 py-1.5 text-left text-xs hover:bg-gray-50"
      >
        <span className="h-4 w-4 shrink-0 rounded-sm border border-black/15" style={{ backgroundColor: shown ?? '#f3f4f6' }} />
        <span className={cn('min-w-0 flex-1 truncate', label ? 'font-medium text-gray-900' : 'text-gray-500')}>
          {label ?? (current ? chipName(current) : t('paint.addCode', 'Lägg till kulörkod och fabrikat'))}
        </span>
        {open ? <ChevronUp className="h-3.5 w-3.5 text-gray-400" /> : label ? <ChevronDown className="h-3.5 w-3.5 text-gray-400" /> : <Plus className="h-3.5 w-3.5 text-gray-400" />}
      </button>

      {open && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <div className="col-span-2">
            <TextField
              label={t('paint.code', 'Kulörkod')}
              value={spec?.code ?? ''}
              placeholder="NCS S 0502-Y, RAL 9010"
              disabled={disabled}
              onCommit={(v) => setField('code', v)}
            />
            {spec?.code && !isStandardCode(spec.code) && (
              <p className="mt-0.5 text-[11px] text-gray-500">{t('paint.ownCode', 'Sparas som skrivet (inte NCS eller RAL)')}</p>
            )}
          </div>
          <TextField label={t('paint.brand', 'Fabrikat')} value={spec?.brand ?? ''} placeholder="Alcro, Beckers…" disabled={disabled} onCommit={(v) => setField('brand', v)} />
          <TextField label={t('paint.product', 'Produkt')} value={spec?.product ?? ''} placeholder={t('paint.productPlaceholder', 'Bestå matt…')} disabled={disabled} onCommit={(v) => setField('product', v)} />
          <div className="col-span-2">
            <TextField
              label={t('paint.hex', 'Färg på ritningen (hex)')}
              value={current ?? ''}
              placeholder="#e8e4da"
              disabled={disabled}
              onCommit={(v) => {
                const h = normaliseHex(v);
                if (h || !v) onHex(h);
              }}
            />
            {spec?.code?.startsWith('NCS') && (
              <p className="mt-0.5 text-[11px] text-gray-500">{t('paint.ncsHint', 'NCS har ingen öppen färgtabell: välj närmaste ton för ritningen, koden är det som gäller.')}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
