/**
 * Objektdetaljer: one panel for an object, whichever view it was opened from
 * (double-click in the plan, the wall view or 3D). Name, the four
 * measurements, colour and finish, install status for electrical fixtures,
 * and the object's comment thread with photos.
 *
 * Every field commits on blur/Enter as ONE shape.update, so each change is a
 * single undo step and reaches the plan, the wall view and 3D at once. The
 * panel sits beside the canvas (not over it), so the object stays visible
 * while it changes.
 */

import { CornerRadiiRow } from './CornerRadiiRow';
import { StairRow } from './StairRow';
import { isStairSpec } from '../objectLibrary/grammar/stairRules';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Circle, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { usePlanFieldInbox } from './planFieldInbox';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { toast } from 'sonner';
import { execute } from '../editor/core/commands';
import { useEditorUiStore } from '../editor/state/uiStore';
import { useSidePanel } from '@/lib/sidePanel';
import { getObjectDef, objectColor, objectGrammarContext, objectTint } from '../editor/objects/objectModel';
import { shownObjectName } from '../editor/objects/objectName';
import { isStraightFireplace } from '../editor/objects/hearth';
import { topCabinetOf, wardrobeBodyMM } from '../editor/objects/topCabinet';
import { wallOverlaps } from '../editor/objects/objectSnap';
import { hasDoors, plinthIsChoice } from '../objectLibrary/grammar/rules';
import { ObjectFrontRow } from './ObjectFrontRow';
import { BOX_MATERIALS, HANDLE_STYLES } from '../objectLibrary/grammar/types';
import { MIN_TYPED_MM, isSizedObject, objectSize, objectSizeUpdates, type ObjectSize } from '../editor/objects/objectSize';
import { ObjectPreview } from '../objectLibrary/ObjectLibraryPanel';
import { isElectricalShape } from '../objectLibrary';
import { PaintPicker } from './PaintPicker';
import { Choice, Row, useOpenRow, usePanelVisitor } from './panelParts';
import { ObjectTypeRow } from './ObjectTypeRow';
import { ObjectFormRow, ObjectLampShadeRow, ObjectMotifRow, SofaEndsRow, TableBaseRow } from './ObjectFormRow';
import { ChairBackRow, ObjectModelRow, ObjectUnderRow } from './ObjectModelRow';
import { BuiltinShelfRow } from './BuiltinShelfRow';
import { CornerRow } from './CornerRow';
import { FixingRow } from './FixingRow';
import { ShelfBooksRow } from './ShelfBooksRow';
import { ROD_MATERIALS } from '../editor/objects/rodForm';
import { PhaseRow } from './PhaseRow';
import { ColdMakeRow, HingeRow, HoodMountRow } from './ApplianceRows';
import { UnderLightRow } from './UnderLightRow';
import { TopCabinetRow } from './TopCabinetRow';
import { FireplaceRows } from './FireplaceRows';
import { EndPanelRow } from './EndPanelRow';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ROOM_ITEMS_BY_SHAPE_KEY } from '../hooks/useRoomItemsByShape';
import { isShapeInstalled } from '../utils/installStatus';
import { supabase } from '@/integrations/supabase/client';
import { SiblingOfferBar } from './SiblingOfferBar';
import { objectHandleOffer, objectMeasureOffer, objectPaintOffer, objectPlinthOffer, type SiblingOffer } from '../utils/siblings';
import { applyObjectMaterial, applyObjectPaint, objectPaint } from '../utils/objectLook';
import { paletteChip } from '../utils/paintPalettes';
import { paintLabel, type PaintSpec } from '@/lib/paintColour';
import { slabLookOf, slabSwatchUrl } from '../canvas/utils/slabPattern';
import { keepsDoors } from '../editor/objects/cabinetDefaults';
import { bottomForGap, moveForGap, objectGaps, type GapSide, objectGapTargets, verticalGaps } from '../editor/objects/objectGaps';
import { SwitchLinksRow } from './SwitchLinksRow';
import { PanelCircuitsRow, ThingCircuitRow } from './CircuitsRow';
import { HostRow, hostLabel } from './HostRow';
import { hostGaps, moveInHost, type HostGapSide } from '../editor/objects/objectHost';
import { WorktopRow } from './WorktopRow';
import { PlinthRow } from './PlinthRow';
import { BoardRows } from './BoardRows';
import { isBoardId } from '../objectLibrary/boards';
import { PuckSpotsRow, SpotsRow } from './SpotsRow';
import { BelongsToRow } from './BelongsToRow';
import { EarlierButton } from './EarlierButton';
import { InstructionRow } from './InstructionRow';
import { ProductLinkRow, PurchaseRow, type LinkedRoomItem } from './PurchaseRows';
import { PhoneSheetHandle } from './PhoneSheetHandle';

/** Standard module widths for kitchen and wardrobe units (mm). */
const MODULE_WIDTHS = [300, 400, 500, 600, 700, 800, 900];

interface ObjectDetailsPanelProps {
  projectId: string;
  /** Guests on the demo cannot save comments or photos. */
  isDemo?: boolean;
  isReadOnly?: boolean;
}

/**
 * Keys inside a panel field: Enter saves, Escape throws the typing away (the
 * field goes back to the stored value), and nothing reaches the canvas —
 * Backspace in a field must never delete the object.
 */
const fieldKeys = (e: React.KeyboardEvent<HTMLInputElement>, cancel: () => void) => {
  e.stopPropagation();
  if (e.key === 'Escape') cancel();
  if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
};

export const MmField = ({
  label,
  value,
  min,
  onCommit,
  disabled,
  testId,
  autoFocus,
  mixed,
}: {
  label: string;
  value: number | null;
  min: number;
  onCommit: (mm: number) => void;
  disabled?: boolean;
  testId: string;
  autoFocus?: boolean;
  /** Several objects with different values: empty, "blandat", and what you type goes to all. */
  mixed?: boolean;
}) => {
  const { t } = useTranslation();
  const stored = value != null ? String(Math.round(value)) : '';
  const [text, setText] = useState(stored);
  const cancelled = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => setText(stored), [stored]);
  // Opened with a mouse: the width is ready to type over (dblclick → 800 → Enter).
  // Not on touch, where focus would throw up the keyboard over the panel.
  useEffect(() => {
    if (autoFocus && window.matchMedia('(pointer: fine)').matches) inputRef.current?.select();
  }, [autoFocus]);
  const commit = () => {
    if (cancelled.current) {
      cancelled.current = false;
      setText(stored);
      return;
    }
    const mm = parseInt(text, 10);
    if (!Number.isFinite(mm) || mm < min) {
      if (text.trim() !== '' && Number.isFinite(mm)) {
        toast.info(t('objectDetails.minimum', 'Minst {{mm}} mm', { mm: min }));
      }
      setText(stored);
      return;
    }
    if (mm !== Math.round(value ?? -1)) onCommit(mm);
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Arrows step and save at once, so the object moves with each press.
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && value != null) {
      e.preventDefault();
      e.stopPropagation();
      const step = (e.shiftKey ? 100 : 10) * (e.key === 'ArrowUp' ? 1 : -1);
      const typed = parseInt(text, 10);
      const next = Math.max(min, (Number.isFinite(typed) ? typed : Math.round(value)) + step);
      setText(String(next));
      if (next !== Math.round(value)) onCommit(next);
      return;
    }
    fieldKeys(e, () => {
      cancelled.current = true;
    });
  };
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] font-medium text-gray-500">{label}</span>
      <span className="relative">
        <input
          type="number"
          inputMode="numeric"
          value={text}
          min={min}
          step={10}
          disabled={disabled || (value == null && !mixed)}
          placeholder={mixed ? t('multiDetails.mixed', 'blandat') : undefined}
          ref={inputRef}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={commit}
          onFocus={(e) => e.currentTarget.select()}
          data-testid={testId}
          // No spin buttons (the arrow keys step): in a field three to a row they hid the last digit,
          // 800 read "80" (våg 4, the shelf).
          className="h-9 w-full rounded-md border bg-white pl-2 pr-7 text-sm tabular-nums text-gray-900 transition-shadow [appearance:textfield] focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:bg-gray-50 disabled:text-gray-400 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-gray-400">mm</span>
      </span>
    </label>
  );
};


const mmText = (mm: number) => Math.round(mm).toLocaleString('sv-SE');

/**
 * Where the object stands, as three numbers seen from its front: to the wall
 * (or whatever is) behind it, and to its neighbours left and right. Typing one
 * moves the object so that gap is exact; the snap only gets it close.
 */
const ObjectGapsRow = ({ shape, disabled, open, onToggle }: { shape: FloorMapShape; disabled: boolean; open: boolean; onToggle: (id: string) => void }) => {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const gaps = useMemo(() => objectGaps(shape, shapes, planId), [shape, shapes, planId]);
  const targets = useMemo(() => objectGapTargets(shape, shapes, planId), [shape, shapes, planId]);
  const vertical = useMemo(() => verticalGaps(shape, shapes), [shape, shapes]);
  const hosted = useMemo(() => hostGaps(shape, shapes), [shape, shapes]);
  if (hosted) return <HostGapsRow shape={shape} hosted={hosted} disabled={disabled} open={open} onToggle={onToggle} />;
  if (!gaps) return null;
  const label = (side: GapSide) => t(`objectDetails.gaps.${side}`, side);
  // Left and right first, as you face it; flush against the wall behind (0) is the usual case and goes unsaid.
  const order: GapSide[] = ['left', 'right', 'back'];
  const said = order.filter((side) => gaps[side] != null && !(side === 'back' && Math.round(gaps.back!) === 0));
  // Each gap says what it is measured to (beslut 27 okt: "höger 0" did not say from what).
  const targetName = (side: GapSide): string => {
    const target = targets?.[side];
    if (!target || target.kind === 'corner') return t('objectDetails.gapTo.wall', 'väggen');
    if (target.kind === 'opening') return t('objectDetails.gapTo.opening', 'öppningen');
    return shownObjectName(target.shape.name, getObjectDef(target.shape), t, target.shape);
  };
  const summary = said.length
    ? said
        .map((side) =>
          targets?.[side] || side === 'back'
            ? t('objectDetails.gapToLine', '{{side}} {{mm}} mm till {{target}}', { side: label(side).toLowerCase(), mm: mmText(gaps[side]!), target: targetName(side) })
            : `${label(side).toLowerCase()} ${mmText(gaps[side]!)} mm`
        )
        .join(' · ')
    : t('objectDetails.gapsNone', 'inget intill');
  // Over and under, face to face: from the top up, from the underside down (Carl 1 dec).
  const upDown = [
    vertical && vertical.below > 0.5 ? t('objectDetails.gapBelowLine', 'under {{mm}} mm', { mm: mmText(vertical.below) }) : null,
    vertical?.above != null ? t('objectDetails.gapAboveLine', 'över {{mm}} mm', { mm: mmText(vertical.above) }) : null,
  ].filter(Boolean);
  const shownSummary = said.length || !upDown.length ? [summary, ...upDown].join(' · ') : upDown.join(' · ');
  const setVertical = (side: 'above' | 'below', mm: number) => {
    const all = useFloorMapStore.getState().shapes;
    const current = all.find((x) => x.id === shape.id);
    const bottom = current ? bottomForGap(current, side, mm, all) : null;
    const updates = current && bottom !== null ? objectSizeUpdates(current, { bottom }, all) : null;
    if (updates) execute('shape.update', { id: shape.id, updates });
  };
  const setGap = (side: GapSide, mm: number) => {
    const s = useFloorMapStore.getState();
    const move = moveForGap(shape, side, mm, s.shapes, s.currentPlanId);
    if (move) execute('object.moveTo', { id: shape.id, ...move });
  };
  return (
    <Row
      id="object-gaps"
      label={t('objectDetails.gapsTitle', 'Avstånd')}
      value={shownSummary}
      open={open}
      onToggle={onToggle}
    >
      <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
        {order.map((side) => (
          <MmField
            key={side}
            label={gaps[side] != null && (targets?.[side] || side === 'back') ? t('objectDetails.gapField', '{{side}} till {{target}}', { side: label(side), target: targetName(side) }) : label(side)}
            value={gaps[side]}
            min={0}
            disabled={disabled}
            testId={`object-gap-${side}`}
            onCommit={(mm) => setGap(side, mm)}
          />
        ))}
        {vertical?.above != null && (
          <MmField label={t('objectDetails.gaps.above', 'Över')} value={vertical.above} min={0} disabled={disabled} testId="object-gap-above" onCommit={(mm) => setVertical('above', mm)} />
        )}
        {vertical && (
          <MmField label={t('objectDetails.gaps.below', 'Under')} value={vertical.below} min={0} disabled={disabled} testId="object-gap-below" onCommit={(mm) => setVertical('below', mm)} />
        )}
      </div>
      <p className="mt-2 text-[11px] text-gray-400">
        {vertical
          ? t('objectDetails.gapsHintVertical', 'Sett framifrån, från yta till yta: Över från överkanten till det ovanför, Under från underkanten till det under eller golvet. Skriv ett mått så flyttas objektet dit.')
          : t('objectDetails.gapsHint', 'Sett framifrån. Skriv ett mått så flyttas objektet dit.')}
      </p>
    </Row>
  );
};

/**
 * Avstånd for an object in or on another: measured in the host (the oven to
 * the housing's sides and underside), since that is what the joiner sets.
 */
const HostGapsRow = ({
  shape,
  hosted,
  disabled,
  open,
  onToggle,
}: {
  shape: FloorMapShape;
  hosted: NonNullable<ReturnType<typeof hostGaps>>;
  disabled: boolean;
  open: boolean;
  onToggle: (id: string) => void;
}) => {
  const { t } = useTranslation();
  const order: HostGapSide[] = ['left', 'right', 'below'];
  const label = (side: HostGapSide) => t(`objectDetails.gaps.${side}`, side);
  const { gaps } = hosted;
  // F112 "ugnen 450 från golvet": the height above the floor is said and typed here too, not only under Mått.
  const fromFloor = objectSize(shape)?.bottom ?? null;
  const summary = [
    `${order.map((side) => `${label(side).toLowerCase()} ${mmText(gaps[side])}`).join(' · ')} mm`,
    fromFloor != null ? t('objectDetails.fromFloorShort', '{{mm}} från golv', { mm: mmText(fromFloor) }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const setGap = (side: HostGapSide, mm: number) => {
    const updates = moveInHost(shape, side, mm, useFloorMapStore.getState().shapes);
    if (updates) execute('shape.update', { id: shape.id, updates });
  };
  const setFromFloor = (mm: number) => {
    const updates = objectSizeUpdates(shape, { bottom: mm }, useFloorMapStore.getState().shapes);
    if (updates) execute('shape.update', { id: shape.id, updates });
  };
  return (
    <Row id="object-gaps" label={t('objectDetails.gapsTitle', 'Avstånd')} value={summary} open={open} onToggle={onToggle}>
      <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
        {order.map((side) => (
          <MmField key={side} label={label(side)} value={gaps[side]} min={0} disabled={disabled} testId={`object-gap-${side}`} onCommit={(mm) => setGap(side, mm)} />
        ))}
        <MmField label={t('objectDetails.fromFloorUnderside', 'Underkant från golv')} value={fromFloor} min={0} disabled={disabled} testId="object-gap-floor" onCommit={setFromFloor} />
      </div>
      <p className="mt-2 text-[11px] text-gray-400">
        {t('objectDetails.gapsInHostHint', 'Mätt mot {{host}}, sett framifrån. Skriv ett mått så flyttas objektet dit.', { host: hostLabel(hosted.host, t) })}
      </p>
    </Row>
  );
};

/** `shown` is the name as the reader sees it (objectName.ts); only a different one is written. */
const NameInput = ({ shape, shown, fallback, disabled }: { shape: FloorMapShape; shown: string; fallback: string; disabled?: boolean }) => {
  const { t } = useTranslation();
  const [name, setName] = useState(shown);
  const cancelled = useRef(false);
  useEffect(() => setName(shown), [shape.id, shown]);
  const commit = () => {
    if (cancelled.current) {
      cancelled.current = false;
      setName(shown);
      return;
    }
    const trimmed = name.trim();
    if (trimmed && trimmed !== shown) execute('shape.update', { id: shape.id, updates: { name: trimmed } });
    else setName(shown);
  };
  return (
    <input
      value={name}
      placeholder={fallback}
      disabled={disabled}
      onChange={(e) => setName(e.target.value)}
      onKeyDown={(e) =>
        fieldKeys(e, () => {
          cancelled.current = true;
        })
      }
      onBlur={commit}
      aria-label={t('objectDetails.name', 'Namn')}
      data-testid="object-details-name"
      className="-ml-1 w-full truncate rounded px-1 text-base font-semibold text-gray-900 hover:bg-gray-100 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/40"
    />
  );
};

export function ObjectDetailsPanel({ projectId, isDemo, isReadOnly }: ObjectDetailsPanelProps) {
  const { t } = useTranslation();
  // Outside a project (a link visitor): no purchases to show or link.
  const visitor = usePanelVisitor();
  const id = useEditorUiStore((s) => s.objectDetailsId);
  const field = usePlanFieldInbox();
  const shape = useFloorMapStore((s) => (id ? s.shapes.find((x) => x.id === id) ?? null : null));
  const allShapes = useFloorMapStore((s) => s.shapes);
  const size = shape ? objectSize(shape) : null;
  const close = () => useEditorUiStore.getState().setObjectDetailsId(null);
  const panelRef = useRef<HTMLElement>(null);
  // "Anpassa raderna" opened for this object: the row list shows before the first change.
  // "Samma kulör på de andra …?" after a colour change; another object drops it.
  const [offer, setOffer] = useState<SiblingOffer | null>(null);
  useEffect(() => setOffer(null), [id]);

  // The width is ready to type only when the panel OPENS. Following the
  // selection to the next object must leave the keys with the canvas (Delete,
  // arrows), or the next keypress edits a field instead of the object.
  const [focusWidthFor, setFocusWidthFor] = useState<string | null>(null);
  const prevId = useRef<string | null>(null);
  useEffect(() => {
    setFocusWidthFor(id && !prevId.current ? id : null);
    prevId.current = id;
  }, [id]);

  // The panel opens with every row closed: each row already says its value ("600 × 600 × 870 mm"),
  // so the closed panel is a list read in five seconds (avskalningen 31 okt, kort 3). Opening Mått
  // still puts the width ready to type.
  // Read only (a phone, a shared view), what someone came to read is the instruction: it stands first and open
  // (blind review 1 nov: the carpenter swiped past six rows to find it).
  const readsInstruction = !!isReadOnly && !!shape?.notes?.trim();
  const { openId, toggle, setOpenId } = useOpenRow(id, readsInstruction ? 'object-instruction' : null);
  // A corner grip's click asks for Rundade hörn open (hörnets grepp, dom 8 dec § 5).
  const rowAsk = useEditorUiStore((s) => s.objectDetailsRow);
  useEffect(() => {
    if (rowAsk && rowAsk.id === id) setOpenId(rowAsk.row);
  }, [rowAsk, id, setOpenId]);

  const queryClient = useQueryClient();
  const linkedItem = useQuery({
    queryKey: ['linked-room-item', id],
    enabled: !!id && !isDemo,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('room_items')
        .select('id, title, install_status, detail, room_id, task_id, purchase_order_item_id')
        .eq('floor_map_shape_id', id!)
        .maybeSingle();
      if (error) throw error;
      return data as (LinkedRoomItem & { install_status: string }) | null;
    },
  });

  // The object went away (deleted, undone, plan switched): close.
  useEffect(() => {
    if (id && !shape) close();
  }, [id, shape]);

  // While open, the panel follows the selection like an inspector: click the
  // cabinet beside it and its details are already there; click empty floor or
  // a wall and it closes, so it never shows an object that isn't selected.
  // It reacts to a CHANGE of selection only — the wall view opens it with the
  // wall still selected in the plan, and that must not close it.
  const selectedIds = useFloorMapStore((s) => s.selectedShapeIds);
  const prevSelection = useRef(selectedIds);
  useEffect(() => {
    const changed = prevSelection.current !== selectedIds;
    prevSelection.current = selectedIds;
    if (!id || !changed || (selectedIds.length === 1 && selectedIds[0] === id)) return;
    const next =
      selectedIds.length === 1 ? useFloorMapStore.getState().shapes.find((s) => s.id === selectedIds[0]) : null;
    useEditorUiStore.getState().setObjectDetailsId(next && isSizedObject(next) ? next.id : null);
  }, [id, selectedIds]);

  // Capture phase, so the panel closes before the wall view's own Escape
  // (which would close the whole wall view) sees the key.
  useSidePanel(!!shape && !!size);

  useEffect(() => {
    if (!id) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const target = e.target as HTMLElement | null;
      if (target && panelRef.current?.contains(target) && target.tagName === 'INPUT') return;
      e.preventDefault();
      // The first Escape ends "Koppla lampor"; the next closes the panel.
      const ui = useEditorUiStore.getState();
      if (ui.linkingSwitchId || ui.linkingLightId || ui.linkingCircuit) {
        // ...and keeps the switch (or light, or panel) selected: the canvas must not see this Escape.
        e.stopImmediatePropagation();
        ui.setLinkingSwitchId(null);
      } else close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [id]);

  if (!shape || !size) return null;

  const def = getObjectDef(shape);
  const isStair = !!def?.grammar && isStairSpec(def.grammar);
  const categoryLabel = def ? t(`objectLibrary.categories.${def.category}`, def.category) : t('objectDetails.object', 'Objekt');
  const fallbackName = def ? t(def.nameKey, def.name) : t('objectDetails.object', 'Objekt');
  const shownName = shownObjectName(shape.name, def, t, shape);
  const onWall = !!shape.wallRelative?.wallId;
  const isModule = def?.category === 'kitchen' || /garderob|skåp|wardrobe|cabinet/i.test(`${shape.name} ${def?.name}`);
  const disabled = !!isReadOnly;

  const isBoard = isBoardId(def?.id);
  // A board's material comes with its usual thickness (edited after, if need be).
  const setBoardMaterial = (m: string) => applyObjectMaterial(shape, m);
  const onCeiling = def?.wallBehavior.mount === 'ceiling';
  // A wardrobe with an överskåp to the ceiling: Höjd is the wardrobe's own, the överskåp is its own row.
  const ownHeight = topCabinetOf(shape) === 'ceiling' ? wardrobeBodyMM(shape) : size.height;
  const pendantMM = typeof shape.metadata?.pendantMM === 'number' ? (shape.metadata.pendantMM as number) : 0;
  const overlaps = shape.wallRelative ? wallOverlaps(shape.id, shape.wallRelative, allShapes) : [];
  const commitSize = (next: Partial<ObjectSize>) => {
    const updates = objectSizeUpdates(shape, next, useFloorMapStore.getState().shapes);
    if (!updates) return;
    execute('shape.update', { id: shape.id, updates });
    // A height, depth or height above the floor: the room's others of the same sort are offered it (dom 15 dec § 1.2).
    const measure = next.height != null ? 'height' : next.depth != null ? 'depth' : next.bottom != null ? 'bottom' : null;
    const shapesNow = useFloorMapStore.getState().shapes;
    const fresh = shapesNow.find((x) => x.id === shape.id);
    if (!measure || !fresh) return;
    setOffer(
      objectMeasureOffer({
        shape: fresh,
        shapes: shapesNow,
        measure,
        hungBefore: (size.bottom ?? 0) > 0,
        kindName: def ? t(def.nameKey, def.name) : t('siblings.cabinets', 'skåp'),
        t: (key, fallback) => t(key, fallback),
      })
    );
  };

  const color = objectColor(shape);
  const paint = objectPaint(shape);
  const setPaint = (hex: string | null, spec: PaintSpec | null) => {
    if (!applyObjectPaint(shape, hex, spec, t)) return;
    const shapesNow = useFloorMapStore.getState().shapes;
    const fresh = shapesNow.find((x) => x.id === shape.id);
    setOffer(
      fresh
        ? objectPaintOffer({
            shape: fresh,
            shapes: shapesNow,
            kindName: def ? t(def.nameKey, def.name) : t('objectDetails.object', 'objekt'),
            frontsName: t('siblings.kitchenFronts', 'köksfronter'),
            t: (key, fallback) => t(key, fallback),
            colourName: (hex, p) => {
              const chip = paletteChip(hex);
              return paintLabel(p) ?? (chip ? t(chip.labelKey, chip.fallback) : hex ?? t('siblings.noColour', 'ingen färg'));
            },
          })
        : null
    );
  };

  // Handtag and sockel on every front (dom 3 dec § 4.2): after a pick, the room's others are offered, as the colour is.
  const offerLook = (what: 'handle' | 'plinth') => {
    const shapesNow = useFloorMapStore.getState().shapes;
    const fresh = shapesNow.find((x) => x.id === shape.id);
    if (!fresh) return;
    const input = { shape: fresh, shapes: shapesNow, t: (key: string, fallback: string) => t(key, fallback) };
    setOffer(
      what === 'handle'
        ? objectHandleOffer({
            ...input,
            kindName: t('siblings.kitchenFronts', 'köksfronter'),
            valueName: (h) => t(`objectDetails.handles.${h}`, h),
          })
        : objectPlinthOffer({
            ...input,
            kindName: t('siblings.cabinets', 'skåp'),
            valueName: (mm) => (mm === '0' ? t('objectDetails.plinthLegs', 'Ben') : `${Number(mm) / 10} cm`),
          })
    );
  };

  const look = { ...objectGrammarContext(shape), keepsDoors: keepsDoors(shape, allShapes) };
  const setMeta = (key: 'handle' | 'material', value: string | number) =>
    execute('shape.update', { id: shape.id, updates: { metadata: { ...shape.metadata, [key]: value } } });
  const plinthChoice = plinthIsChoice(def?.grammar, size.height ?? 0, size.bottom ?? 0);

  // A box in a patterned material shows its look in the row's swatch, like the worktop.
  const tint = objectTint(shape);
  const lookSwatch =
    def?.grammar?.kind === 'box' && tint && slabLookOf(look.material) !== 'plain'
      ? `url("${slabSwatchUrl(look.material, tint, 36)}") center / cover, ${tint}`
      : tint;
  const lookChip = paletteChip(color);
  const lookValue =
    [
      paintLabel(paint) ?? (lookChip ? t(lookChip.labelKey, lookChip.fallback) : color),
      def?.grammar?.kind === 'box' ? t(`objectDetails.materials.${look.material ?? 'board'}`, look.material ?? 'board').toLowerCase() : null,
      def?.grammar?.kind === 'rod' ? t(`objectDetails.materials.${look.material ?? 'wood'}`, look.material ?? 'wood').toLowerCase() : null,
      hasDoors(def?.grammar)
        ? (look.handle ?? 'bar') === 'none'
          ? t('objectDetails.handles.none', 'Greppfritt').toLowerCase()
          : t('objectDetails.handleValue', 'handtag {{style}}', { style: t(`objectDetails.handles.${look.handle ?? 'bar'}`, look.handle ?? 'bar').toLowerCase() })
        : null,
    ]
      .filter(Boolean)
      .join(' · ') || t('wallDetails.noPaint', 'ingen vald');

  const isElectrical = isElectricalShape(shape);
  const item = linkedItem.data;
  const waitingOnTask = item?.task_id && field ? field.inbox.cards.filter((c) => c.taskId === item.task_id).length : 0;
  const installed = isShapeInstalled(shape, item);
  const toggleInstalled = async () => {
    if (!item) {
      execute('shape.update', {
        id: shape.id,
        updates: { metadata: { ...shape.metadata, installStatus: installed ? 'planned' : 'installed' } },
      });
      return;
    }
    const next = installed ? 'planned' : 'installed';
    const { error } = await supabase.from('room_items').update({ install_status: next }).eq('id', item.id);
    if (error) {
      console.error('Failed to update install status:', error);
      toast.error(t('roomItems.saveError', 'Kunde inte spara objektet'));
    }
    linkedItem.refetch();
    queryClient.invalidateQueries({ queryKey: [ROOM_ITEMS_BY_SHAPE_KEY] });
  };

  return (
    <aside
      ref={panelRef}
      // A phone has no room beside the canvas: the panel takes the screen
      // (above the wall view's overlay and the tool palette) and the cross
      // brings the drawing back.
      className="relative z-20 flex min-h-0 w-80 shrink-0 flex-col self-stretch border-l bg-white shadow-xl duration-200 animate-in slide-in-from-right-8 fade-in max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:h-[var(--rf-sheet-h,55dvh)] max-md:rounded-t-xl max-md:border-t max-md:z-[210] max-md:w-auto max-md:border-l-0"
      data-testid="object-details-panel"
      aria-label={t('objectDetails.title', 'Objektdetaljer')}
    >
      <PhoneSheetHandle />
      <header className="flex items-start gap-3 border-b px-4 py-3.5">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border bg-gray-50 p-1.5" style={color ? { backgroundColor: `${color}33` } : undefined}>
          {def ? (
            <ObjectPreview definition={def} viewMode={def.grammar?.kind === 'rug' ? 'floorplan' : 'elevation'} isSelected={false} />
          ) : (
            <span className="text-lg">📦</span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <NameInput shape={shape} shown={shownName} fallback={fallbackName} disabled={disabled} />
          <p className="truncate text-xs text-gray-500">
            {shownName && shownName !== fallbackName && `${fallbackName} · `}
            {categoryLabel}
            {onWall && ` · ${t('objectDetails.onWall', 'mot vägg')}`}
          </p>
        </div>
        {!disabled && <EarlierButton shape={shape} />}
        <button
          type="button"
          onClick={close}
          aria-label={t('common.close', 'Stäng')}
          data-testid="object-details-close"
          className="-mr-1.5 flex h-8 w-8 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="divide-y divide-gray-100 border-b">
        {readsInstruction && <InstructionRow shape={shape} open={openId === 'object-instruction'} onToggle={toggle} />}
        {isBoard ? (
          <BoardRows shape={shape} size={size} disabled={disabled} openId={openId} toggle={toggle} autoFocus={!disabled && focusWidthFor === shape.id} />
        ) : (
        <Row
          id="object-size"
          label={t('objectDetails.size', 'Mått')}
          value={`${mmText(size.width)} × ${mmText(size.depth)} × ${mmText(ownHeight)} mm${
            onCeiling
              ? ` · ${pendantMM ? t('objectDetails.pendantShort', 'hänger {{mm}} från taket', { mm: mmText(pendantMM) }) : t('objectDetails.onCeiling', 'i taket')}`
              : size.bottom
                ? ` · ${t('objectDetails.fromFloorShort', '{{mm}} från golv', { mm: mmText(size.bottom) })}`
                : ''
          }`}
          open={openId === 'object-size'}
          onToggle={toggle}
          hint={onCeiling ? t('objectDetails.ceilingHint', 'Sitter i taket och hänger från taklinjen i väggvyn, hur högt taket än är.') : undefined}
        >
          <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
            {/* A stair is measured along its flight, not along the object's axes (våg 4: "Djup" widened a turned stair). */}
            <MmField label={isStair ? t('objectDetails.stairWidth', 'Bredd') : t('objectDetails.width', 'Bredd')} value={size.width} min={MIN_TYPED_MM} disabled={disabled} testId="object-details-width" autoFocus={!disabled && focusWidthFor === shape.id} onCommit={(width) => commitSize({ width })} />
            <MmField label={isStair ? t('objectDetails.stairLength', 'Längd') : isStraightFireplace(shape) ? t('fireplace.out', 'Går ut i rummet') : t('objectDetails.depth', 'Djup')} value={size.depth} min={MIN_TYPED_MM} disabled={disabled} testId="object-details-depth" onCommit={(depth) => commitSize({ depth })} />
            <MmField label={isStair ? t('objectDetails.stairStorey', 'Golv till golv') : t('objectDetails.height', 'Höjd')} value={ownHeight} min={MIN_TYPED_MM} disabled={disabled} testId="object-details-height" onCommit={(height) => commitSize({ height })} />
            {/* A ceiling object hangs from the ceiling: no height above the floor of its own, a pendant its rod. */}
            {!onCeiling ? (
              <MmField label={t('objectDetails.fromFloorUnderside', 'Underkant från golv')} value={size.bottom} min={0} disabled={disabled} testId="object-details-bottom" onCommit={(bottom) => commitSize({ bottom })} />
            ) : def?.id === 'ceiling_lamp' || def?.id === 'pendant_lamp' ? (
              <MmField
                label={t('objectDetails.pendant', 'Pendellängd')}
                value={pendantMM}
                min={0}
                disabled={disabled}
                testId="object-details-pendant"
                onCommit={(mm) => execute('shape.update', { id: shape.id, updates: { metadata: { ...shape.metadata, pendantMM: mm || undefined } } })}
              />
            ) : null}
          </div>
          {overlaps.length > 0 && (
            <p className="mt-2 text-[11px] text-amber-700" data-testid="object-details-overlap">
              {overlaps
                .map((o) =>
                  t('objectDetails.runsInto', 'Går in i {{name}} {{mm}} mm', {
                    name: shownObjectName(o.shape.name, getObjectDef(o.shape), t, o.shape),
                    mm: mmText(o.mm),
                  }),
                )
                .join(' · ')}
            </p>
          )}
          {offer?.anchor === 'size' && <SiblingOfferBar key={offer.questionKey + offer.targets.length} offer={offer} onDone={() => setOffer(null)} />}
          {isModule && !disabled && (
            <div className="mt-3">
              <p className="mb-1.5 text-[11px] text-gray-500">{t('objectDetails.moduleWidths', 'Standardbredder')}</p>
              <div className="flex flex-wrap gap-1.5">
                {MODULE_WIDTHS.map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => commitSize({ width: w })}
                    data-testid={`object-details-module-${w}`}
                    aria-pressed={Math.round(size.width) === w}
                    className={cn(
                      'h-7 rounded-full border px-2.5 text-xs tabular-nums transition-colors',
                      Math.round(size.width) === w
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-gray-200 text-gray-700 hover:border-gray-400 hover:bg-gray-50',
                    )}
                  >
                    {w}
                  </button>
                ))}
                <span className="self-center text-[11px] text-gray-400">mm</span>
              </div>
            </div>
          )}
        </Row>
        )}
        <ObjectFrontRow shape={shape} disabled={disabled} open={openId === 'object-front'} onToggle={toggle} />
        <TopCabinetRow shape={shape} disabled={disabled} open={openId === 'object-top-cabinet'} onToggle={toggle} />
        {def?.grammar && isStairSpec(def.grammar) && size && (
          <StairRow shape={shape} spec={def.grammar} size={size} disabled={disabled} open={openId === 'object-stair'} onToggle={toggle} />
        )}
        <ObjectGapsRow shape={shape} disabled={disabled} open={openId === 'object-gaps'} onToggle={toggle} />
        {def?.category === 'custom' && def.grammar?.kind !== 'rod' && <CornerRadiiRow key={shape.id} shape={shape} disabled={disabled} open={openId === 'object-corners'} onToggle={toggle} />}
        <SwitchLinksRow shape={shape} disabled={disabled} open={openId === 'object-lights' || openId === 'object-switches'} onToggle={toggle} />
        <PanelCircuitsRow shape={shape} disabled={disabled} open={openId === 'object-circuits'} onToggle={toggle} />
        <ThingCircuitRow shape={shape} disabled={disabled} open={openId === 'object-circuit'} onToggle={toggle} />
        <ColdMakeRow shape={shape} disabled={disabled} open={openId === 'object-cold'} onToggle={toggle} />
        <HoodMountRow shape={shape} disabled={disabled} open={openId === 'object-hood-mount'} onToggle={toggle} />
        <HingeRow shape={shape} disabled={disabled} open={openId === 'object-hinge'} onToggle={toggle} />
        <HostRow shape={shape} open={openId === 'object-host'} onToggle={toggle} />
        <WorktopRow shape={shape} disabled={disabled} open={openId === 'object-worktop'} onToggle={toggle} />
        <EndPanelRow shape={shape} disabled={disabled} open={openId === 'object-end-panels'} onToggle={toggle} />
        {def?.id === 'spot_track' && <SpotsRow shape={shape} lengthMM={size.width} disabled={disabled} open={openId === 'object-spots'} onToggle={toggle} />}
        {def?.id === 'spotlight' && <PuckSpotsRow shape={shape} disabled={disabled} open={openId === 'object-spots'} onToggle={toggle} />}
        <UnderLightRow shape={shape} disabled={disabled} open={openId === 'object-under-light'} onToggle={toggle} />
        <FireplaceRows shape={shape} disabled={disabled} openId={openId} onToggle={toggle} />

        <Row
          id="object-look"
          label={t('objectDetails.look', 'Färg och utseende')}
          value={lookValue}
          unset={!color && !paint && !look.material}
          swatch={lookSwatch}
          open={openId === 'object-look'}
          onToggle={toggle}
        >
          {(def?.grammar?.kind === 'box' || def?.grammar?.kind === 'rod') && (
            <div className="mb-3">
              <Choice
                label={t('objectDetails.material', 'Material')}
                options={(def.grammar.kind === 'rod' ? ROD_MATERIALS : BOX_MATERIALS).map((m) => ({ value: m, label: t(`objectDetails.materials.${m}`, m) }))}
                value={look.material ?? (def.grammar.kind === 'rod' ? 'wood' : 'board')}
                onPick={(m) => (isBoard ? setBoardMaterial(m) : setMeta('material', m))}
                disabled={disabled}
                testPrefix="object-material"
              />
            </div>
          )}
          <PaintPicker
            hex={color}
            spec={paint}
            onHex={(hex) => setPaint(hex, paint)}
            onSpec={(spec) => setPaint(color, spec)}
            onPaint={setPaint}
            disabled={disabled}
            testPrefix="object-paint"
            expanded
            withLink={false}
          />
          {offer?.anchor === 'paint' && <SiblingOfferBar key={offer.targets.length} offer={offer} onDone={() => setOffer(null)} />}
          {plinthChoice && <PlinthRow ids={[shape.id]} disabled={disabled} testPrefix="object-plinth" onPicked={() => offerLook('plinth')} />}
          {offer?.anchor === 'plinth' && <SiblingOfferBar key={`plinth-${offer.targets.length}`} offer={offer} onDone={() => setOffer(null)} />}
          {hasDoors(def?.grammar) && (
            <Choice
              label={t('objectDetails.handle', 'Handtag')}
              options={HANDLE_STYLES.map((h) => ({ value: h, label: t(`objectDetails.handles.${h}`, h) }))}
              value={look.handle ?? 'bar'}
              onPick={(h) => {
                setMeta('handle', h);
                offerLook('handle');
              }}
              disabled={disabled}
              testPrefix="object-handle"
            />
          )}
          {offer?.anchor === 'handle' && <SiblingOfferBar key={`handle-${offer.targets.length}`} offer={offer} onDone={() => setOffer(null)} />}
        </Row>


        {!readsInstruction && <InstructionRow shape={shape} open={openId === 'object-instruction'} onToggle={toggle} />}
        <ProductLinkRow shape={shape} item={item} fallback={paint?.url} open={openId === 'object-product-link'} onToggle={toggle} disabled={disabled} />
        {item && !isDemo && !visitor && (
          <PurchaseRow
            projectId={projectId}
            item={item}
            name={shownObjectName(shape.name, def, t, shape)}
            productLink={shape.productLink ?? item.detail?.product_link ?? null}
            open={openId === 'object-purchase'}
            onToggle={toggle}
            disabled={disabled}
          />
        )}
        {(isElectrical || item) && (
          <Row
            id="object-status"
            label={t('objectDetails.status', 'Status')}
            value={installed ? t('elevation.installed', 'Installerad') : t('objectDetails.planned', 'planerad')}
            unset={!installed}
            open={openId === 'object-status'}
            onToggle={toggle}
          >
            <button
              type="button"
              disabled={disabled}
              onClick={toggleInstalled}
              data-testid="object-status-toggle"
              className={cn(
                'flex w-full items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium transition-colors',
                installed ? 'border-green-200 bg-green-50 text-green-700' : 'text-gray-600 hover:bg-gray-50',
              )}
            >
              {installed ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
              {installed ? t('elevation.installed', 'Installerad') : t('elevation.markInstalled', 'Markera som installerad')}
            </button>
            {item && (
              <div className="mt-2 space-y-1 text-xs text-gray-500" data-testid="object-linked-item">
                <p>
                  {t('objectDetails.linkedItemHint', 'Samma post som i rummets lista och hos hantverkaren: {{title}}', { title: item.title })}
                  {item.detail?.quantity != null ? ` · ×${item.detail.quantity}` : ''}
                </p>
              </div>
            )}
          </Row>
        )}

        <PhaseRow shapes={[shape]} disabled={disabled} open={openId === 'phase'} onToggle={toggle} />
        <ObjectTypeRow shapes={[shape]} disabled={disabled} open={openId === 'object-type'} onToggle={toggle} />
        <ObjectModelRow shape={shape} disabled={disabled} open={openId === 'object-model'} onToggle={toggle} />
        <ChairBackRow shape={shape} disabled={disabled} open={openId === 'chair-back'} onToggle={toggle} />
        <ObjectUnderRow shape={shape} disabled={disabled} open={openId === 'object-under'} onToggle={toggle} />
        <ObjectFormRow shape={shape} disabled={disabled} open={openId === 'object-form'} onToggle={toggle} />
        <TableBaseRow shape={shape} disabled={disabled} open={openId === 'table-base'} onToggle={toggle} />
        <FixingRow shape={shape} disabled={disabled} open={openId === 'shelf-fixing'} onToggle={toggle} />
        <SofaEndsRow shape={shape} disabled={disabled} open={openId === 'sofa-ends'} onToggle={toggle} />
        <ObjectMotifRow shape={shape} disabled={disabled} open={openId === 'object-motif'} onToggle={toggle} />
        <BuiltinShelfRow shape={shape} disabled={disabled} open={openId === 'builtin-shelf'} onToggle={toggle} />
        <CornerRow shape={shape} disabled={disabled} open={openId === 'corner-look'} onToggle={toggle} />
        <ShelfBooksRow shape={shape} disabled={disabled} open={openId === 'object-books'} onToggle={toggle} />
        <ObjectLampShadeRow shape={shape} disabled={disabled} open={openId === 'object-lamp-shade'} onToggle={toggle} />

        {/* The conversation is the task's, not the object's (beslut-fable-2026-11-06): an object with a task opens its thread. */}
        {item?.task_id && field && (
          <button
            type="button"
            className="flex w-full items-center justify-between border-t px-4 py-3 text-left text-sm text-gray-800 hover:bg-gray-50"
            onClick={() => useEditorUiStore.getState().setTaskPanelId(item.task_id!)}
            data-testid="object-write-to-task"
          >
            <span>
              {t('objectDetails.writeToTask', 'Skriv till arbetet')}
              {waitingOnTask > 0 && (
                <span className="block text-[11px] text-[var(--rf-warn,#b45309)]">
                  ● {t('roomJobs.waiting', { count: waitingOnTask, defaultValue: waitingOnTask === 1 ? '1 sak väntar på dig' : '{{count}} saker väntar på dig' })}
                </span>
              )}
            </span>
            <span className="text-gray-400">›</span>
          </button>
        )}
        </div>
      </div>

      <BelongsToRow shape={shape} />
    </aside>
  );
}
