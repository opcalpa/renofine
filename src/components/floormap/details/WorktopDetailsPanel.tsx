/**
 * Bänkskivedetaljer: a click on the worktop in the wall view. The worktop is
 * still counted from the base units under it — its length, depth and the sink
 * and hob set into it are read from them — but what it IS (material, colour,
 * thickness, overhang) is chosen here, and written to every unit of the run as
 * one undo step.
 */

import { useEffect, useRef } from 'react';
import { BelongsToRow } from './BelongsToRow';
import { useTranslation } from 'react-i18next';
import { Combine, Copy, Scissors, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { transaction, undo } from '../editor/core/executor';
import { useEditorUiStore } from '../editor/state/uiStore';
import { useSidePanel } from '@/lib/sidePanel';
import { paintLabel, type PaintSpec } from '@/lib/paintColour';
import { paletteChip } from '../utils/paintPalettes';
import { useAllWorktops, useWorktopGroup } from '../editor/render/WorktopsPlan';
import { cutWorktop, joinPieces, piecesAtJoints } from './worktopJoints';
import { worktopCutList } from '../3d/utils/sceneWorktops';
import {
  OVERHANG_WARN_MM,
  SPLASHBACK_CHOICES,
  WORKTOP_MATERIALS,
  WORKTOP_OVERHANG_FRONT_MM,
  worktopColor,
  worktopThickness,
  type WorktopSpec,
} from '../elevation/worktops';
import { MmField } from './ObjectDetailsPanel';
import { Choice, Row, useOpenRow } from './panelParts';
import { PaintPicker } from './PaintPicker';
import { slabSwatchUrl } from '../canvas/utils/slabPattern';
import { PhoneSheetHandle } from './PhoneSheetHandle';

const mm = (v: number) => Math.round(v).toLocaleString('sv-SE');

export function WorktopDetailsPanel({ isReadOnly }: { isReadOnly?: boolean }) {
  const { t } = useTranslation();
  const ids = useEditorUiStore((s) => s.worktopDetailsIds);
  const shapes = useFloorMapStore((s) => s.shapes);
  const close = () => useEditorUiStore.getState().setWorktopDetailsIds(null);
  const panelRef = useRef<HTMLElement>(null);

  // The worktop as it is drawn now, all its pieces: a unit added to or dragged
  // out of a row changes what the panel edits.
  const pieces = useWorktopGroup(ids);
  const all = useAllWorktops();
  const found = pieces.length ? pieces : null;
  const firstCabinet = ids ? shapes.find((s) => s.id === ids[0]) ?? null : null;

  useEffect(() => {
    if (ids && !found) close();
  }, [ids, found]);

  useSidePanel(!!found);
  const { openId, toggle } = useOpenRow(ids?.[0] ?? null);

  useEffect(() => {
    if (!ids) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const target = e.target as HTMLElement | null;
      if (target && panelRef.current?.contains(target) && ['INPUT', 'SELECT'].includes(target.tagName)) return;
      e.preventDefault();
      close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [ids]);

  if (!found) return null;
  const first = found[0];
  const groupIds = first.groupIds;
  const cutouts = found.flatMap((p) => p.cutouts);
  const spec = first.spec ?? {};
  const disabled = !!isReadOnly;

  const set = (patch: Partial<WorktopSpec>) =>
    execute('worktop.setSpec', { ids: groupIds, spec: { ...spec, ...patch }, label: t('worktopDetails.undo', 'Ändra bänkskiva') });

  const materialName = (m: string) => t(`worktopDetails.materials.${m}`, m);
  const hex = worktopColor(spec);
  const chip = spec.color ? paletteChip(spec.color) : null;
  const colourName = paintLabel(spec.paint) ?? (chip ? t(chip.labelKey, chip.fallback) : spec.color ?? null);
  const lookValue =
    [spec.material ? materialName(spec.material) : null, colourName?.toLowerCase()].filter(Boolean).join(' · ') ||
    t('worktopDetails.notChosen', 'inte vald');
  const left = spec.overhangLeftMM ?? 0;
  const right = spec.overhangRightMM ?? 0;
  const front = spec.overhangFrontMM ?? WORKTOP_OVERHANG_FRONT_MM;
  const splash = spec.splashbackMM ?? 0;
  const list = worktopCutList(found);
  const cutText = [
    [t('worktopDetails.worktop', 'Bänkskiva'), spec.material ? materialName(spec.material) : null, `${mm(list.thicknessMM)} mm`, colourName].filter(Boolean).join(' · '),
    ...list.pieces.map((p, i) =>
      [
        t('worktopDetails.cut.piece', 'Bit {{n}}: {{l}} × {{d}} mm', { n: i + 1, l: mm(p.lengthMM), d: mm(p.depthMM) }),
        ...p.cutouts.map((c) => t('worktopDetails.cut.cutoutAt', 'urtag {{kind}} {{w}} c/c {{at}} från vänster', { kind: t(`worktopDetails.cutouts.${c.kind}`, c.kind).toLowerCase(), w: mm(c.widthMM), at: mm(c.fromLeftMM) })),
      ].join(' · ')
    ),
    ...list.splashbacks.map((b) => t('worktopDetails.cut.splash', 'Stänkskiva: {{l}} × {{h}} mm', { l: mm(b.lengthMM), h: mm(b.heightMM) })),
    t('worktopDetails.cut.total', 'Totalt {{m}} löpmeter', { m: (list.totalLengthMM / 1000).toLocaleString('sv-SE', { maximumFractionDigits: 2 }) }),
    spec.paint?.url ?? null,
  ].filter(Boolean) as string[];
  const copyCutList = async () => {
    try {
      await navigator.clipboard.writeText(cutText.join('\n'));
      toast.success(t('worktopDetails.cut.copied', 'Kaplistan är kopierad'));
    } catch {
      toast.error(t('worktopDetails.cut.copyFailed', 'Kunde inte kopiera'));
    }
  };
  // "Ingen bänkskiva här": each cabinet under this worktop carries none; the cabinets stay.
  const removeHere = () => {
    transaction(t('worktopDetails.removeUndo', 'Ta bort bänkskivan'), () => {
      for (const id of groupIds) {
        const shape = useFloorMapStore.getState().shapes.find((s) => s.id === id);
        if (shape) execute('shape.update', { id, updates: { metadata: { ...shape.metadata, worktop: { none: true } } } });
      }
    });
    close();
    toast.success(t('worktopDetails.removed', 'Ingen bänkskiva på de här skåpen längre'), {
      action: { label: t('common.undo', 'Ångra'), onClick: () => undo() },
    });
  };
  const runMM = found.reduce((n, p) => n + p.length, 0) - left - right;
  const cutoutsValue = cutouts.length
    ? cutouts.map((c) => `${t(`worktopDetails.cutouts.${c.kind}`, c.kind)} ${mm(c.widthMM)}`).join(' · ')
    : t('worktopDetails.noCutouts', 'inga');

  return (
    <aside
      ref={panelRef}
      className="relative z-20 flex min-h-0 w-80 shrink-0 flex-col self-stretch border-l bg-white shadow-xl duration-200 animate-in slide-in-from-right-8 fade-in max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:h-[var(--rf-sheet-h,55dvh)] max-md:rounded-t-xl max-md:border-t max-md:z-[210] max-md:w-auto max-md:border-l-0"
      data-testid="worktop-details-panel"
      aria-label={t('worktopDetails.title', 'Bänkskivedetaljer')}
    >
      <PhoneSheetHandle />
      <header className="flex items-start gap-3 border-b px-4 py-3.5">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border bg-gray-50">
          <span className="block h-1.5 w-8 border border-gray-700" style={{ background: hex ?? '#f1f0eb' }} />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-semibold text-gray-900">{t('worktopDetails.worktop', 'Bänkskiva')}</h3>
          <p className="truncate text-xs text-gray-500" data-testid="worktop-details-size">
            {found.map((p) => mm(p.length)).join(' + ')} × {mm(first.depth)} × {mm(worktopThickness(spec))} mm
          </p>
          <p className="truncate text-xs text-gray-500">
            {found.length > 1 && `${t('worktopDetails.pieces', '{{count}} bitar', { count: found.length })} · `}
            {t('worktopDetails.overUnits', 'över {{count}} skåp', { count: groupIds.length })}
          </p>
        </div>
        <button
          type="button"
          onClick={close}
          aria-label={t('common.close', 'Stäng')}
          data-testid="worktop-details-close"
          className="-mr-1.5 flex h-8 w-8 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      {/* Why it does not move when dragged: it is not a thing of its own. */}
      <p className="border-b bg-gray-50 px-4 py-2.5 text-xs text-gray-600" data-testid="worktop-follows">
        {t('worktopDetails.follows', 'Följer skåpen under den: flytta skåpen så följer skivan.')}
      </p>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="divide-y divide-gray-100 border-b">
          <Row
            id="worktop-look"
            label={t('worktopDetails.material', 'Material')}
            value={lookValue}
            unset={!spec.material && !spec.color}
            swatch={hex ? `url("${slabSwatchUrl(spec.material, hex, 36)}") center / cover, ${hex}` : null}
            open={openId === 'worktop-look'}
            onToggle={toggle}
          >
            <Choice
              label={t('worktopDetails.material', 'Material')}
              options={WORKTOP_MATERIALS.map((m) => ({ value: m, label: materialName(m) }))}
              value={spec.material ?? null}
              onPick={(material) => set({ material })}
              disabled={disabled}
              testPrefix="worktop-material"
            />
            <div className="mt-3">
              <PaintPicker
                hex={spec.color}
                spec={spec.paint}
                onHex={(color) => set({ color: color ?? undefined })}
                onSpec={(paint: PaintSpec | null) => set({ paint: paint ?? undefined })}
                onPaint={(color, paint) => set({ color: color ?? undefined, paint: paint ?? undefined })}
                disabled={disabled}
                testPrefix="worktop-paint"
                expanded
              />
            </div>
          </Row>

          <Row
            id="worktop-size"
            label={t('objectDetails.size', 'Mått')}
            value={[
              t('worktopDetails.thicknessValue', '{{mm}} tjock', { mm: mm(worktopThickness(spec)) }),
              front !== WORKTOP_OVERHANG_FRONT_MM ? t('worktopDetails.frontValue', 'fram {{mm}}', { mm: mm(front) }) : null,
              left || right ? t('worktopDetails.outValue', 'sticker ut {{left}}/{{right}}', { left: mm(left), right: mm(right) }) : null,
              spec.overhangBackMM ? t('worktopDetails.barValue', 'barhäng {{mm}}', { mm: mm(spec.overhangBackMM) }) : null,
              splash ? t('worktopDetails.splashValue', 'stänkskiva {{mm}}', { mm: mm(splash) }) : null,
            ]
              .filter(Boolean)
              .join(' · ')}
            open={openId === 'worktop-size'}
            onToggle={toggle}
          >
            <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
              <MmField label={t('worktopDetails.thickness', 'Tjocklek')} value={worktopThickness(spec)} min={6} disabled={disabled} testId="worktop-thickness" onCommit={(v) => set({ thicknessMM: v })} />
              <MmField label={t('worktopDetails.overhangFront', 'Överhäng fram')} value={front} min={0} disabled={disabled} testId="worktop-overhang-front" onCommit={(v) => set({ overhangFrontMM: v })} />
              <MmField label={t('worktopDetails.outLeft', 'Sticker ut åt vänster')} value={left} min={0} disabled={disabled} testId="worktop-overhang-left" onCommit={(v) => set({ overhangLeftMM: v })} />
              <MmField label={t('worktopDetails.outRight', 'Sticker ut åt höger')} value={right} min={0} disabled={disabled} testId="worktop-overhang-right" onCommit={(v) => set({ overhangRightMM: v })} />
              {/* What the two numbers mean, as a sum: they are outside the cabinet row, not positions. */}
              <p className="col-span-2 -mt-1 text-[11px] text-gray-500" data-testid="worktop-length-sum">
                {(left || right) && found.length === 1
                  ? t('worktopDetails.lengthSum', 'Längd {{total}} = skåpraden {{run}} + utstick {{left}} + {{right}}', { total: mm(runMM + left + right), run: mm(runMM), left: mm(left), right: mm(right) })
                  : t('worktopDetails.outHint', 'Utstick räknas utanför skåpraden, i varje ände.')}
              </p>
              {(left > OVERHANG_WARN_MM || right > OVERHANG_WARN_MM) && (
                <p className="col-span-2 -mt-1 rounded-md bg-amber-50 px-2 py-1.5 text-[11px] text-amber-900" data-testid="worktop-overhang-warning">
                  {t('worktopDetails.overhangWarn', 'Mer än {{mm}} mm utstick behöver ett ben eller en konsol under skivan.', { mm: mm(OVERHANG_WARN_MM) })}
                </p>
              )}
              {found.some((p) => p.againstWall) && (
                <div className="col-span-2">
                  <Choice
                    label={t('worktopDetails.splashback', 'Stänkskiva')}
                    options={SPLASHBACK_CHOICES.map((v) => ({ value: String(v), label: v ? `${v / 10} cm` : t('worktopDetails.splashNone', 'Ingen') }))}
                    value={(SPLASHBACK_CHOICES as readonly number[]).includes(splash) ? String(splash) : null}
                    onPick={(v) => set({ splashbackMM: Number(v) || undefined })}
                    disabled={disabled}
                    testPrefix="worktop-splash"
                  />
                  {splash > 0 && (
                    <div className="mt-2 w-1/2 pr-1.5">
                      <MmField label={t('worktopDetails.splashHeight', 'Stänkskivans höjd')} value={splash} min={20} disabled={disabled} testId="worktop-splash-height" onCommit={(v) => set({ splashbackMM: v })} />
                    </div>
                  )}
                </div>
              )}
              {first.canBar && (
                <MmField label={t('worktopDetails.overhangBack', 'Barhäng bak')} value={spec.overhangBackMM ?? 0} min={0} disabled={disabled} testId="worktop-overhang-back" onCommit={(v) => set({ overhangBackMM: v })} />
              )}
            </div>
          </Row>

          <Row
            id="worktop-cutouts"
            label={t('worktopDetails.cutoutsRow', 'Urtag')}
            value={cutoutsValue}
            unset={!cutouts.length}
            open={openId === 'worktop-cutouts'}
            onToggle={toggle}
          >
            <p className="text-xs text-gray-500">
              {t('worktopDetails.cutoutsHint', 'Diskho och häll som står på raden blir urtag i skivan. Flytta eller byt dem i ritningen.')}
            </p>
          </Row>

          {!disabled && (() => {
            // "Dela" and "Slå ihop" (Carl 11 dec): the cabinet ends under each piece, and the joints at its ends.
            const cuts = found.flatMap((p, i) => p.joints.map((j) => ({ p, i, j })));
            const joins = found.flatMap((p) =>
              piecesAtJoints(all, p).map((o) => ({ key: [p.ids[0], o.ids[0]].sort().join('|'), left: p, right: o }))
            );
            if (!cuts.length && !joins.length) return null;
            const joinsValue = joins.length ? t('worktopDetails.joints.count', '{{count}} skarv', { count: joins.length }) : t('worktopDetails.joints.none', 'ingen skarv');
            return (
              <Row id="worktop-joints" label={t('worktopDetails.joints.row', 'Dela eller slå ihop')} value={joinsValue} open={openId === 'worktop-joints'} onToggle={toggle}>
                {cuts.length > 0 && (
                  <>
                    <p className="text-xs text-gray-500">{t('worktopDetails.joints.cutHint', 'Dela skivan vid en skåpkant, mätt från vänstra änden:')}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {cuts.map(({ p, i, j }) => (
                        <button
                          key={`${i}-${j.fromLeftMM}`}
                          type="button"
                          data-testid={`worktop-cut-${j.fromLeftMM}`}
                          onClick={() => cutWorktop(p, j.fromLeftMM)}
                          className="flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs text-gray-700 hover:bg-gray-50"
                        >
                          <Scissors className="h-3.5 w-3.5" />
                          {found.length > 1
                            ? t('worktopDetails.joints.cutAtPiece', 'Bit {{n}}: dela vid {{mm}}', { n: i + 1, mm: mm(j.fromLeftMM) })
                            : t('worktopDetails.joints.cutAt', 'Dela vid {{mm}}', { mm: mm(j.fromLeftMM) })}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {joins.length > 0 && (
                  <div className={`flex flex-wrap gap-1.5 ${cuts.length ? 'mt-3' : ''}`}>
                    {[...new Map(joins.map((x) => [x.key, x])).values()].map(({ key, left: l, right: r }) => (
                      <button
                        key={key}
                        type="button"
                        data-testid="worktop-join"
                        onClick={() => joinPieces(l, r)}
                        className="flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs text-gray-700 hover:bg-gray-50"
                      >
                        <Combine className="h-3.5 w-3.5" />
                        {t('worktopDetails.joints.join', 'Slå ihop {{a}} + {{b}}', { a: mm(l.length), b: mm(r.length) })}
                      </button>
                    ))}
                  </div>
                )}
              </Row>
            );
          })()}

          <Row
            id="worktop-cutlist"
            label={t('worktopDetails.cut.row', 'Kaplista')}
            value={t('worktopDetails.cut.value', '{{count}} bitar · {{m}} lpm', {
              count: list.pieces.length + list.splashbacks.length,
              m: (list.totalLengthMM / 1000).toLocaleString('sv-SE', { maximumFractionDigits: 2 }),
            })}
            open={openId === 'worktop-cutlist'}
            onToggle={toggle}
          >
            <ul className="space-y-1 text-xs text-gray-700" data-testid="worktop-cutlist">
              {cutText.map((line) => (
                <li key={line} className="break-words">
                  {line}
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={copyCutList}
              data-testid="worktop-cutlist-copy"
              className="mt-3 flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs text-gray-700 hover:bg-gray-50"
            >
              <Copy className="h-3.5 w-3.5" />
              {t('worktopDetails.cut.copy', 'Kopiera kaplistan')}
            </button>
          </Row>
        </div>
      </div>
      {firstCabinet && <BelongsToRow shape={firstCabinet} />}
      {!disabled && (
        <footer className="border-t px-4 py-3">
          <button
            type="button"
            onClick={removeHere}
            data-testid="worktop-remove-here"
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-red-200 text-sm text-red-600 hover:bg-red-50"
          >
            <Trash2 className="h-4 w-4" />
            {t('worktopDetails.removeHere', 'Ta bort bänkskivan här')}
          </button>
        </footer>
      )}
    </aside>
  );
}
