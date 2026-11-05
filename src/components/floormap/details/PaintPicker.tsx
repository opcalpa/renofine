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
import { ChevronDown, ChevronUp, ExternalLink, Palette, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { cleanPaint, isStandardCode, paintSpecOf, normaliseHex, paintLabel, type PaintSpec } from '@/lib/paintColour';
import { PAINT_PALETTES, paletteChip } from '../utils/paintPalettes';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useFloorMapStore } from '../store';
import { projectPaints } from '../utils/projectPaints';
import { Hint, TextField } from './panelParts';

/** "Fabrikat, produkt, länk" open or folded: remembered across panels and visits (avskalningen 31 okt, kort 3). */
const MORE_KEY = 'rf.paint.moreOpen';
const readMore = () => {
  try {
    return localStorage.getItem(MORE_KEY) === '1';
  } catch {
    return false;
  }
};
const writeMore = (open: boolean) => {
  try {
    localStorage.setItem(MORE_KEY, open ? '1' : '0');
  } catch {
    /* private window: the fold just isn't remembered */
  }
};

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
  /** Inside an open panel row: code, make and product shown, no fold of its own. */
  expanded?: boolean;
  /** False where the detail has a Produktlänk row of its own (an object): one link field, not two. */
  withLink?: boolean;
}

export function PaintPicker({ hex, spec, onHex, onSpec, onPaint, disabled, testPrefix, inheritedHex, expanded, withLink = true }: PaintPickerProps) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const recent = useMemo(() => projectPaints(shapes), [shapes]);
  const current = normaliseHex(hex);
  const shown = current ?? normaliseHex(inheritedHex);
  const label = paintLabel(spec);
  const [folded, setOpen] = useState(!!label);
  const open = expanded || folded;
  const [presetsOpen, setPresetsOpen] = useState(false);
  // Two levels: a colour and its code for everyone; make, product and link one click further for the pro.
  const [moreOpen, setMoreOpen] = useState(readMore);
  const hasMore = !!(spec?.brand || spec?.product || (withLink && spec?.url));
  const showMore = !expanded || moreOpen || hasMore;
  // Bumped when a hex typed in the code field became the colour: the field shows the code again.
  const [codeFieldKey, setCodeFieldKey] = useState(0);
  const [paletteId, setPaletteId] = useState(PAINT_PALETTES[0].id);
  const palette = PAINT_PALETTES.find((p) => p.id === paletteId) ?? PAINT_PALETTES[0];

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
    const chip = paletteChip(h);
    return chip ? t(chip.labelKey, chip.fallback) : h;
  };

  return (
    <div data-testid={`${testPrefix}-picker`}>
      <div className="flex items-center gap-2">
        {/* The colour itself: a click opens the system picker (full RGB, and its own hex field). */}
        <label
          title={t('paint.custom', 'Egen kulör')}
          className={cn(
            'relative flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-md border border-black/15 transition-transform hover:scale-105',
            !current && shown && 'border-dashed border-gray-400',
            disabled && 'pointer-events-none opacity-50'
          )}
          style={{ background: shown ?? 'conic-gradient(#e11d48, #f59e0b, #84cc16, #06b6d4, #6366f1, #d946ef, #e11d48)' }}
          data-testid={`${testPrefix}-swatch`}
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
        <Popover open={presetsOpen} onOpenChange={setPresetsOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              disabled={disabled}
              data-testid={`${testPrefix}-presets`}
              className="flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              <Palette className="h-3.5 w-3.5" />
              {t('paint.presets', 'Förval')}
              <ChevronDown className="h-3 w-3 opacity-60" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="z-[300] w-60 p-3">
            {PAINT_PALETTES.length > 1 && (
              <div className="mb-2 flex flex-wrap gap-1">
                {PAINT_PALETTES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPaletteId(p.id)}
                    className={cn('h-6 rounded-full border px-2 text-[11px]', palette.id === p.id && 'border-primary bg-primary/5 text-primary')}
                  >
                    {t(p.labelKey, p.fallback)}
                  </button>
                ))}
              </div>
            )}
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500">{t(palette.labelKey, palette.fallback)}</p>
            <div className="grid grid-cols-6 gap-1.5">
              {palette.chips.map((c) => {
                const active = current === c.hex;
                return (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => {
                      onHex(c.hex);
                      setPresetsOpen(false);
                    }}
                    title={t(c.labelKey, c.fallback)}
                    aria-label={t(c.labelKey, c.fallback)}
                    aria-pressed={active}
                    data-testid={`${testPrefix}-${c.fallback.toLowerCase()}`}
                    className={cn(
                      'h-7 w-7 rounded-full border border-black/15 transition-transform hover:scale-110',
                      active && 'ring-2 ring-primary ring-offset-2'
                    )}
                    style={{ backgroundColor: c.hex }}
                  />
                );
              })}
            </div>
            {current && (
              <button
                type="button"
                onClick={() => {
                  onHex(null);
                  setPresetsOpen(false);
                }}
                data-testid={`${testPrefix}-clear`}
                className="mt-2.5 text-[11px] text-gray-500 underline-offset-2 hover:underline"
              >
                {inheritedHex ? t('paint.inherit', 'Ingen egen färg (ärv rummets)') : t('paint.none', 'Ingen färg')}
              </button>
            )}
          </PopoverContent>
        </Popover>
        <span className="min-w-0 flex-1 truncate text-xs text-gray-600" data-testid={`${testPrefix}-name`}>
          {current ? chipName(current) : shown ? t('paint.inherited', 'Ärver {{name}}', { name: chipName(shown) }) : label ?? t('paint.noColour', 'Ingen färg vald')}
        </span>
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

      {!expanded && (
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
      )}

      {open && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <div className="relative col-span-2">
            {spec?.code?.startsWith('NCS') && (
              <Hint
                text={t('paint.ncsHint', 'NCS har ingen öppen färgtabell: välj närmaste ton för ritningen, koden är det som gäller.')}
                testId={`${testPrefix}-ncs-hint`}
                className="absolute -top-0.5 left-14"
              />
            )}
            <TextField
              key={codeFieldKey}
              label={t('paint.code', 'Kulörkod')}
              value={spec?.code ?? ''}
              placeholder="NCS S 0502-Y, RAL 9010, #e8e4da"
              disabled={disabled}
              // A hex typed here is the drawing's colour, not a code.
              onCommit={(v) => {
                if (normaliseHex(v) && v.trim().startsWith('#')) {
                  onHex(normaliseHex(v));
                  setCodeFieldKey((k) => k + 1);
                } else setField('code', v);
              }}
            />
            {spec?.code && !isStandardCode(spec.code) && (
              <p className="mt-0.5 text-[11px] text-gray-500">{t('paint.ownCode', 'Sparas som skrivet (inte NCS eller RAL)')}</p>
            )}
          </div>
          {expanded && !hasMore && (
            <button
              type="button"
              onClick={() => {
                setMoreOpen(!moreOpen);
                writeMore(!moreOpen);
              }}
              aria-expanded={moreOpen}
              data-testid={`${testPrefix}-make`}
              className="col-span-2 flex items-center gap-1 text-left text-[11px] text-gray-500 hover:text-gray-800"
            >
              {withLink ? t('paint.makeProductLink', 'Fabrikat, produkt, länk') : t('paint.makeProduct', 'Fabrikat, produkt')}
              {moreOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
          )}
          {showMore && (
            <>
          <TextField label={t('paint.brand', 'Fabrikat')} value={spec?.brand ?? ''} placeholder="Alcro, Beckers…" disabled={disabled} onCommit={(v) => setField('brand', v)} />
          <TextField label={t('paint.product', 'Produkt')} value={spec?.product ?? ''} placeholder={t('paint.productPlaceholder', 'Bestå matt…')} disabled={disabled} onCommit={(v) => setField('product', v)} />
          {withLink && <div className="col-span-2 flex items-end gap-1.5">
            <div className="min-w-0 flex-1">
              <TextField label={t('paint.url', 'Länk till produkten')} value={spec?.url ?? ''} placeholder="https://…" disabled={disabled} onCommit={(v) => setField('url', v)} />
            </div>
            {spec?.url && (
              <a
                href={spec.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t('paint.openUrl', 'Öppna länken')}
                data-testid={`${testPrefix}-open-url`}
                className="mb-px flex h-9 w-9 shrink-0 items-center justify-center rounded-md border text-gray-600 hover:bg-gray-50"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            )}
          </div>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
