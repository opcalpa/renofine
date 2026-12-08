/**
 * One details panel for a selection of several things of one kind — eight
 * base cabinets, three walls. The same rows as the single panels; a value
 * that differs reads as a range ("600–900 mm") or "blandat", and whatever is
 * set is written to all of them in ONE undo step.
 *
 * Opened by a double-click on one of the selected shapes. Mixed kinds (a wall
 * and a cabinet) get no panel: they share nothing worth editing together.
 */

import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { transaction } from '../editor/core/executor';
import { useEditorUiStore } from '../editor/state/uiStore';
import { useSidePanel } from '@/lib/sidePanel';
import { getObjectDef, objectColor, objectGrammarContext } from '../editor/objects/objectModel';
import { keepsDoors } from '../editor/objects/cabinetDefaults';
import { hasDoors, plinthIsChoice } from '../objectLibrary/grammar/rules';
import { FrontPictures } from './ObjectFrontRow';
import { frontOf, pickFront } from './frontOf';
import { PlinthRow } from './PlinthRow';
import { BOX_MATERIALS, HANDLE_STYLES } from '../objectLibrary/grammar/types';
import { MIN_TYPED_MM, isSizedObject, objectSize, objectSizeUpdates, type ObjectSize } from '../editor/objects/objectSize';
import { paletteChip } from '../utils/paintPalettes';
import { paintLabel, type PaintSpec } from '@/lib/paintColour';
import { MmField } from './ObjectDetailsPanel';
import { PaintPicker } from './PaintPicker';
import { Choice, Row, TextField, useOpenRow } from './panelParts';
import { ObjectTypeRow } from './ObjectTypeRow';
import { GroupCutListRows } from './GroupCutListRow';
import { PhaseRow } from './PhaseRow';
import { MultiSkirtingRow } from './MultiSkirtingRow';
import { isPhaseable } from '../editor/phase';
import { PhoneSheetHandle } from './PhoneSheetHandle';

/** 'phase': a mix (a wall and its door, a cabinet and the wall it hangs on) that shares only its phase. */
type Kind = 'object' | 'wall' | 'room' | 'phase';
const kindOf = (s: FloorMapShape): Kind | null => (s.type === 'wall' ? 'wall' : s.type === 'room' ? 'room' : isSizedObject(s) ? 'object' : null);

/** One value if all agree, else null. */
function common<T>(values: T[]): T | null {
  return values.every((v) => v === values[0]) ? values[0] : null;
}

const mmText = (mm: number) => Math.round(mm).toLocaleString('sv-SE');
/** "600 mm" when all agree, "600–900 mm" when they don't. */
const span = (values: number[]) => {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  return Math.round(lo) === Math.round(hi) ? mmText(lo) : `${mmText(lo)}–${mmText(hi)}`;
};

export function MultiDetailsPanel({ isReadOnly }: { isReadOnly?: boolean }) {
  const { t } = useTranslation();
  const open = useEditorUiStore((s) => s.multiDetailsOpen);
  const otherOpen = useEditorUiStore((s) => !!(s.objectDetailsId || s.wallDetailsId || s.roomPanelId || s.openingDetailsId));
  const selectedIds = useFloorMapStore((s) => s.selectedShapeIds);
  const shapes = useFloorMapStore((s) => s.shapes);
  const panelRef = useRef<HTMLElement>(null);
  const close = () => useEditorUiStore.getState().setMultiDetailsOpen(false);

  const selected = shapes.filter((s) => selectedIds.includes(s.id));
  const kind =
    selected.length > 1 ? common(selected.map(kindOf)) ?? (selected.every(isPhaseable) ? 'phase' : null) : null;
  const shown = open && !otherOpen && !!kind;

  // Fewer than two, or a mix: the panel has nothing to say.
  useEffect(() => {
    if (open && (selected.length < 2 || !kind)) close();
  }, [open, selected.length, kind]);

  useSidePanel(shown);
  const { openId, toggle } = useOpenRow(selectedIds.join(','));

  useEffect(() => {
    if (!shown) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const target = e.target as HTMLElement | null;
      if (target && panelRef.current?.contains(target) && ['INPUT', 'SELECT'].includes(target.tagName)) return;
      e.preventDefault();
      close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [shown]);

  if (!shown || !kind) return null;
  const disabled = !!isReadOnly;
  const ids = selected.map((s) => s.id);
  const all = (label: string, fn: () => void) => transaction(label, fn);

  const defs = selected.map(getObjectDef);
  const sameDef = kind === 'object' ? common(defs.map((d) => d?.id ?? null)) : null;
  // A whole group selected (a site-built shelf): its name, measure and cut list.
  const groupId = kind === 'object' ? common(selected.map((s) => s.groupId ?? null)) : null;
  const group = groupId && shapes.filter((s) => s.groupId === groupId).length === selected.length ? selected : null;
  const groupName = group ? (group.find((s) => s.isGroupLeader)?.name?.trim() || t('groupCutList.untitled', 'Eget objekt')) : null;
  const title =
    groupName ??
    (kind === 'phase'
      ? t('multiDetails.parts', '{{count}} delar', { count: selected.length })
      : kind === 'wall'
      ? t('multiDetails.walls', '{{count}} väggar', { count: selected.length })
      : kind === 'room'
      ? t('multiDetails.rooms', '{{count}} rum', { count: selected.length })
      : sameDef && defs[0]
        ? `${selected.length} × ${t(defs[0].nameKey, defs[0].name)}`
        : t('multiDetails.objects', '{{count}} objekt', { count: selected.length }));

  return (
    <aside
      ref={panelRef}
      className="relative z-20 flex min-h-0 w-80 shrink-0 flex-col self-stretch border-l bg-white shadow-xl duration-200 animate-in slide-in-from-right-8 fade-in max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:h-[var(--rf-sheet-h,55dvh)] max-md:rounded-t-xl max-md:border-t max-md:z-[210] max-md:w-auto max-md:border-l-0"
      data-testid="multi-details-panel"
      aria-label={t('multiDetails.title', 'Flera markerade')}
    >
      <PhoneSheetHandle />
      <header className="flex items-start gap-3 border-b px-4 py-3.5">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-semibold text-gray-900" data-testid="multi-details-title">{title}</h3>
          <p className="truncate text-xs text-gray-500">{t('multiDetails.hint', 'Det du ändrar gäller alla')}</p>
        </div>
        <button
          type="button"
          onClick={close}
          aria-label={t('common.close', 'Stäng')}
          data-testid="multi-details-close"
          className="-mr-1.5 flex h-8 w-8 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100"
        >
          <X className="h-4 w-4" />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="divide-y divide-gray-100 border-b">
          {group && groupName && <GroupCutListRows members={group} name={groupName} openId={openId} toggle={toggle} focusable />}
          {/* Loose boards are as good as a möbel (beslut 2 dec): several selected get their cut list too. */}
          {!group && kind === 'object' && selected.length > 1 && selected.every((s) => isSizedObject(s) && !s.groupId) && (
            <GroupCutListRows members={selected} name={t('groupCutList.loose', 'Markerade skivor')} openId={openId} toggle={toggle} />
          )}
          {kind === 'phase' ? (
            <PhaseRow shapes={selected} disabled={disabled} open={openId === 'phase'} onToggle={toggle} />
          ) : kind === 'room' ? (
            <MultiSkirtingRow rooms={selected} disabled={disabled} open={openId === 'multi-skirting'} onToggle={toggle} />
          ) : kind === 'object' ? (
            <ObjectRows shapes={selected} ids={ids} disabled={disabled} openId={openId} toggle={toggle} all={all} />
          ) : (
            <WallRows walls={selected} ids={ids} disabled={disabled} openId={openId} toggle={toggle} all={all} />
          )}
        </div>
      </div>
    </aside>
  );
}

interface RowsProps {
  ids: string[];
  disabled: boolean;
  openId: string | null;
  toggle: (id: string) => void;
  all: (label: string, fn: () => void) => void;
}

function ObjectRows({ shapes, ids, disabled, openId, toggle, all }: RowsProps & { shapes: FloorMapShape[] }) {
  const { t } = useTranslation();
  const sizes = shapes.map((s) => objectSize(s)).filter((x): x is ObjectSize => !!x);
  const field = (key: keyof ObjectSize) => sizes.map((z) => z[key]);
  const one = (key: keyof ObjectSize) => common(field(key).map(Math.round));
  const setSize = (next: Partial<ObjectSize>) =>
    all(t('multiDetails.undoSize', 'Ändra mått'), () => {
      for (const id of ids) {
        const store = useFloorMapStore.getState();
        const shape = store.shapes.find((s) => s.id === id);
        const updates = shape ? objectSizeUpdates(shape, next, store.shapes) : null;
        if (updates) execute('shape.update', { id, updates });
      }
    });

  const colors = shapes.map(objectColor);
  const paints = shapes.map((s) => (s.metadata?.paint as PaintSpec | undefined) ?? null);
  const color = common(colors);
  const paint = common(paints.map((p) => paintLabel(p))) !== null ? paints[0] : null;
  const setPaint = (hex: string | null, spec: PaintSpec | null) =>
    all(t('multiDetails.undoPaint', 'Ändra kulör'), () => {
      for (const id of ids) {
        const shape = useFloorMapStore.getState().shapes.find((s) => s.id === id);
        if (!shape) continue;
        execute('shape.update', {
          id,
          updates: { color: hex ?? 'transparent', metadata: { ...shape.metadata, paint: spec ?? undefined, finishColor: paintLabel(spec) ?? undefined } },
        });
      }
    });
  const plan = useFloorMapStore((s) => s.shapes);
  const looks = shapes.map((s) => ({ ...objectGrammarContext(s), keepsDoors: keepsDoors(s, plan) }));
  const defs = shapes.map(getObjectDef);
  const allBoxes = defs.every((d) => d?.grammar?.kind === 'box');
  const allDoors = defs.every((d) => hasDoors(d?.grammar));
  const material = common(looks.map((l) => l.material ?? 'board'));
  const handle = common(looks.map((l) => l.handle ?? 'bar'));
  // Front for all of them at once when they are the same sort (dom 7 dec): five wall units, one picture.
  const fronts = shapes.map((s) => frontOf(s, plan));
  const frontSort = common(fronts.map((f) => f?.sort ?? null));
  const front = frontSort ? common(fronts.map((f) => f?.preset ?? null)) : null;
  const plinthChoice = shapes.every((s, i) => {
    const z = objectSize(s);
    return plinthIsChoice(defs[i]?.grammar, z?.height ?? 0, z?.bottom ?? 0);
  });
  const setMeta = (key: 'handle' | 'material', value: string | number) =>
    all(t('multiDetails.undoLook', 'Ändra utseende'), () => {
      for (const id of ids) {
        const shape = useFloorMapStore.getState().shapes.find((s) => s.id === id);
        if (shape) execute('shape.update', { id, updates: { metadata: { ...shape.metadata, [key]: value } } });
      }
    });

  const mixedWord = t('multiDetails.mixed', 'blandat');
  const colourValue = color === null ? mixedWord : paintLabel(paint) ?? (paletteChip(color) ? t(paletteChip(color)!.labelKey, paletteChip(color)!.fallback) : color ?? t('wallDetails.noPaint', 'ingen vald'));
  const lookValue = [
    colourValue,
    allBoxes ? (material ? t(`objectDetails.materials.${material}`, material).toLowerCase() : mixedWord) : null,
    allDoors ? (handle ? t(`objectDetails.handles.${handle}`, handle).toLowerCase() : mixedWord) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      <ObjectTypeRow shapes={shapes} disabled={disabled} open={openId === 'object-type'} onToggle={toggle} />
      <PhaseRow shapes={shapes} disabled={disabled} open={openId === 'phase'} onToggle={toggle} />
      <Row
        id="multi-size"
        label={t('objectDetails.size', 'Mått')}
        value={`${span(field('width'))} × ${span(field('depth'))} × ${span(field('height'))} mm`}
        unset={(['width', 'depth', 'height', 'bottom'] as const).some((k) => one(k) === null)}
        open={openId === 'multi-size'}
        onToggle={toggle}
      >
        <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
          {(
            [
              ['width', t('objectDetails.width', 'Bredd'), MIN_TYPED_MM],
              ['depth', t('objectDetails.depth', 'Djup'), MIN_TYPED_MM],
              ['height', t('objectDetails.height', 'Höjd'), 10],
              ['bottom', t('objectDetails.fromFloor', 'Från golv'), 0],
            ] as const
          ).map(([key, label, min]) => (
            <MmField
              key={key}
              label={label}
              value={one(key)}
              mixed={one(key) === null}
              min={min}
              disabled={disabled}
              testId={`multi-${key}`}
              onCommit={(mm) => setSize({ [key]: mm })}
            />
          ))}
        </div>
      </Row>
      <Row
        id="multi-look"
        label={t('objectDetails.look', 'Färg och utseende')}
        value={lookValue}
        unset={color === null}
        swatch={color ?? null}
        open={openId === 'multi-look'}
        onToggle={toggle}
      >
        <PaintPicker hex={color} spec={paint} onHex={(hex) => setPaint(hex, paint)} onSpec={(spec) => setPaint(color, spec)} onPaint={setPaint} disabled={disabled} testPrefix="multi-paint" expanded />
        {allBoxes && (
          <Choice
            label={t('objectDetails.material', 'Material')}
            options={BOX_MATERIALS.map((m) => ({ value: m, label: t(`objectDetails.materials.${m}`, m) }))}
            value={material}
            onPick={(m) => setMeta('material', m)}
            disabled={disabled}
            testPrefix="multi-material"
          />
        )}
        {frontSort && fronts[0] && (
          <div>
            <p className="mb-1.5 text-xs text-gray-600">{t('objectDetails.frontForAll', 'Front, för alla {{n}}', { n: ids.length })}</p>
            <FrontPictures f={fronts[0]} current={front} onPick={(p) => pickFront(ids, p, t('objectDetails.front', 'Front'))} disabled={disabled} testPrefix="multi-front" />
          </div>
        )}
        {plinthChoice && <PlinthRow ids={ids} disabled={disabled} testPrefix="multi-plinth" />}
        {allDoors && (
          <Choice
            label={t('objectDetails.handle', 'Handtag')}
            options={HANDLE_STYLES.map((h) => ({ value: h, label: t(`objectDetails.handles.${h}`, h) }))}
            value={handle}
            onPick={(h) => setMeta('handle', h)}
            disabled={disabled}
            testPrefix="multi-handle"
          />
        )}
      </Row>
    </>
  );
}

function WallRows({ walls, ids, disabled, openId, toggle, all }: RowsProps & { walls: FloorMapShape[] }) {
  const { t } = useTranslation();
  const thick = walls.map((w) => w.thicknessMM ?? 150);
  const high = walls.map((w) => w.heightMM ?? 2400);
  const material = common(walls.map((w) => w.material ?? ''));
  const treatment = common(walls.map((w) => w.treatment ?? ''));
  const mixedWord = t('multiDetails.mixed', 'blandat');
  const setText = (key: 'material' | 'treatment', v: string) =>
    all(t('multiDetails.undoWall', 'Ändra väggar'), () => {
      for (const id of ids) execute('shape.update', { id, updates: { [key]: v || undefined } });
    });
  const construction =
    material === null || treatment === null
      ? mixedWord
      : [material, treatment].filter(Boolean).join(' · ') || t('wallDetails.notGiven', 'inte angivet');
  return (
    <>
      <Row
        id="multi-wall-size"
        label={t('objectDetails.size', 'Mått')}
        value={`${span(thick)} × ${span(high)} mm`}
        unset={common(thick) === null || common(high) === null}
        open={openId === 'multi-wall-size'}
        onToggle={toggle}
      >
        <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
          <MmField
            label={t('wallDetails.thickness', 'Tjocklek')}
            value={common(thick)}
            mixed={common(thick) === null}
            min={30}
            disabled={disabled}
            testId="multi-wall-thickness"
            onCommit={(mm) => execute('wall.setThickness', { ids, thicknessMM: mm })}
          />
          <MmField
            label={t('objectDetails.height', 'Höjd')}
            value={common(high)}
            mixed={common(high) === null}
            min={300}
            disabled={disabled}
            testId="multi-wall-height"
            onCommit={(mm) => execute('wall.setHeight', { ids, heightMM: mm })}
          />
          </div>
      </Row>
      <PhaseRow shapes={walls} disabled={disabled} open={openId === 'phase'} onToggle={toggle} />
      <Row
        id="multi-wall-construction"
        label={t('wallDetails.constructionRow', 'Konstruktion')}
        value={construction}
        unset={construction === mixedWord || (!material && !treatment)}
        open={openId === 'multi-wall-construction'}
        onToggle={toggle}
      >
        <div className="space-y-2">
          <TextField label={t('elevation.wallMaterial', 'Material')} value={material ?? ''} placeholder={material === null ? mixedWord : t('elevation.wallMaterialPlaceholder', 'Gips, betong…')} disabled={disabled} onCommit={(v) => setText('material', v)} />
          <TextField label={t('elevation.wallTreatment', 'Behandling')} value={treatment ?? ''} placeholder={treatment === null ? mixedWord : t('elevation.wallTreatmentPlaceholder', 'Målad, tapetserad…')} disabled={disabled} onCommit={(v) => setText('treatment', v)} />
        </div>
      </Row>
    </>
  );
}
