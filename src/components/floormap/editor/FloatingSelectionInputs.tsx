/**
 * Floating mini-toolbar anchored above the current selection (Figma-style):
 * rotate 90°, mirror, duplicate, delete — plus align/distribute when several
 * shapes are selected, flip for a single opening, floor/wall finish for a
 * single room (RoomFinishInput) and size/height/colour for a single library
 * object (ObjectInputs). All actions go through
 * editor commands, so each is one undoable step.
 */

import { OPENING_KINDS, openingMaxWidthMM } from './geometry/openingGeometry';
import { innerWindowLabel, isInnerWindow } from './geometry/openingName';
import { OPENING_SWAP_OBJECTS, swapOpeningForObject } from './objects/swapForObject';
import { getUnifiedObjectById } from '../objectLibrary';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FloorMapShape } from '../types';
import {
  Check,
  ChevronDown,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceBetween,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceBetween,
  ArrowLeftRight,
  Bold,
  Columns3,
  Copy,
  Eye,
  FlipHorizontal2,
  FlipVertical2,
  Group,
  Italic,
  Layers,
  Lock,
  LockOpen,
  MoveHorizontal,
  PaintBucket,
  PanelTop,
  PenLine,
  Ruler,
  RotateCw,
  Square,
  Trash2,
  Type,
  Ungroup,
  EyeOff,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { TFunction } from 'i18next';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from './state/uiStore';
import { execute } from './core/commands';
import { PartChoices, offerNarrow, partsOf } from './wallPartOffer';
import { onWallPart } from './wallPartAction';
import { beginGesture, endGesture } from './core/executor';
import { worldToMm } from './core/units';
import { unionBounds } from './geometry/bounds';
import { roomLabelBox } from './geometry/roomLabel';
import { roomLabelPlacements } from './render/roomLabels';
import { ABOVE_PX, cornerOverlays, railEdge, rowTop, type ScreenBox } from './toolbarPlacement';
import { usePanelInset } from '@/lib/sidePanel';
import { straightRun } from './geometry/wallRun';
import { hideSelection, isHideable } from './layers';
import type { AlignMode } from './core/selectionOps';
import { isGroupable, STYLABLE_TYPES } from './core/selectionOps';
import { pointInPolygon } from '../utils/roomItemLink';
import { getObjectDef } from './objects/objectModel';
import { ObjectInputs } from './objects/ObjectInputs';
import { RoomFinishInput } from './RoomFinishInput';
import { RoomGapAction } from './RoomGapAction';
import { RoomTakeoffAction } from './RoomTakeoffAction';
import { RoomSheetAction } from './RoomSheetAction';
import { WallLengthButton } from './WallLengthButton';
import { BuiltInHeightField } from '../elevation/BuiltInHeightField';
import { MergeRoomsAction } from './MergeRoomsAction';
import { SelectionDetailsButton } from './SelectionDetailsButton';
import { PhaseToggles } from './PhaseQuickActions';
import { isPhaseable } from './phase';
import { wallKindOf, wallKindUpdates } from '../utils/wallKind';

/**
 * The room a wall belongs to: probe just inside the wall on both sides of
 * its midpoint (walls sit ON room boundaries, so the midpoint itself is
 * ambiguous). World units are px-at-zoom-1 (150 mm wall ≈ 15 units).
 */
// The toolbar's input rows (opening, group, text, style, image, wall), split out of
// FloatingSelectionToolbar.tsx when it passed 1 000 lines (22 okt 2026).

export const BUTTON_CLASS =
  'flex h-8 w-8 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors';


/** What the opening is: an import can only guess (a balcony door is drawn as a window). */
export const OpeningKindSelect = ({ opening }: { opening: FloorMapShape }) => {
  const { t } = useTranslation();
  const inner = useFloorMapStore((s) => isInnerWindow(opening, s.shapes));
  return (
    <select
      className="h-7 rounded-md border bg-white px-1.5 text-xs text-gray-900 focus:outline-none focus:ring-1 focus:ring-primary"
      value={opening.openingKind ?? 'door'}
      title={t('floormap.selection.openingKind', 'Typ av öppning')}
      data-testid="opening-kind"
      onChange={(e) => {
        // A mirror is no opening: the opening gives way to the library's mirror in its place.
        if (OPENING_SWAP_OBJECTS.includes(e.target.value)) {
          swapOpeningForObject(opening.id, e.target.value);
          return;
        }
        execute('opening.setKind', {
          id: opening.id,
          kind: e.target.value as NonNullable<FloorMapShape['openingKind']>,
        });
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {OPENING_KINDS.map((o) => (
        <option key={o.kind} value={o.kind}>
          {o.kind === 'window' && inner ? innerWindowLabel(t) : t(o.labelKey, o.fallback)}
        </option>
      ))}
      {OPENING_SWAP_OBJECTS.map((id) => getUnifiedObjectById(id))
        .filter((def): def is NonNullable<typeof def> => !!def)
        .map((def) => (
          <option key={def.id} value={def.id}>
            {t(def.nameKey, def.name)}
          </option>
        ))}
    </select>
  );
};

/** Width (mm) editor for a single selected opening; commits on Enter/blur. */
export const OpeningWidthInput = ({ opening }: { opening: FloorMapShape }) => {
  const { t } = useTranslation();
  const currentWidth = (opening.metadata?.widthMM as number) ?? 900;
  const [value, setValue] = useState(String(currentWidth));
  // A width wider than its wall is cut to the wall: the row says so (våg 4: 1 000 became 900 unexplained).
  const [capped, setCapped] = useState<number | null>(null);

  useEffect(() => {
    setValue(String(currentWidth));
  }, [opening.id, currentWidth]);
  useEffect(() => setCapped(null), [opening.id]);

  const commitWidth = () => {
    const widthMM = parseInt(value, 10);
    if (Number.isFinite(widthMM) && widthMM > 0 && widthMM !== currentWidth) {
      const max = openingMaxWidthMM(opening, useFloorMapStore.getState().shapes);
      setCapped(max !== null && widthMM > max ? max : null);
      execute('opening.setWidth', { id: opening.id, widthMM });
    } else {
      setValue(String(currentWidth));
    }
  };

  return (
    <label
      className="flex items-center gap-1 pl-1.5 pr-2 text-xs text-gray-500"
      title={t('floormap.selection.openingWidth', 'Öppningens bredd (mm)')}
    >
      <span className="text-gray-500">{t('floormap.selection.widthShort', 'Bredd')}</span>
      <input
        type="number"
        className="h-7 w-16 rounded-md border px-1.5 text-right text-xs text-gray-900 focus:outline-none focus:ring-1 focus:ring-primary"
        value={value}
        min={300}
        step={10}
        onChange={(e) => {
          setCapped(null);
          setValue(e.target.value);
        }}
        onBlur={commitWidth}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'Escape') {
            setValue(String(currentWidth));
            (e.target as HTMLInputElement).blur();
          }
        }}
      />
      mm
      {capped !== null && (
        <span className="text-amber-700" data-testid="opening-width-capped">
          {t('floormap.selection.widthCapped', 'högst {{mm}} här, väggen är inte längre', { mm: capped.toLocaleString('sv-SE') })}
        </span>
      )}
    </label>
  );
};

/** Name editor for the leader of a selected group ("eget objekt"). */
export const GroupNameInput = ({ leader }: { leader: FloorMapShape }) => {
  const { t } = useTranslation();
  const current = leader.name || '';
  const [value, setValue] = useState(current);

  useEffect(() => {
    setValue(leader.name || '');
  }, [leader.id, leader.name]);

  const commit = () => {
    const trimmed = value.trim();
    if (!trimmed || trimmed === current) {
      setValue(current);
      return;
    }
    execute('shape.update', {
      id: leader.id,
      updates: {
        name: trimmed,
        templateInfo: leader.templateInfo
          ? { ...leader.templateInfo, templateName: trimmed }
          : undefined,
      },
    });
  };

  return (
    <input
      type="text"
      className="h-7 w-32 rounded-md border px-1.5 text-xs text-gray-900 focus:outline-none focus:ring-1 focus:ring-primary"
      value={value}
      placeholder={t('floormap.selection.groupName', 'Namnge objektet')}
      title={t('floormap.selection.groupNameTitle', 'Namn på det egna objektet')}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur();
      }}
      onBlur={commit}
    />
  );
};

/** Font size + bold/italic editor for a single selected text shape. */
export const TextStyleInput = ({ shape }: { shape: FloorMapShape }) => {
  const { t } = useTranslation();
  const isBold = !!shape.textStyle?.isBold;
  const isItalic = !!shape.textStyle?.isItalic;
  const [size, setSize] = useState(String(shape.fontSize ?? 16));

  useEffect(() => {
    setSize(String(shape.fontSize ?? 16));
  }, [shape.id, shape.fontSize]);

  const commitSize = () => {
    const n = parseInt(size, 10);
    if (Number.isFinite(n) && n >= 8) execute('text.setStyle', { id: shape.id, fontSize: n });
    else setSize(String(shape.fontSize ?? 16));
  };

  const toggleBtn = (active: boolean) =>
    `flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
      active ? 'bg-primary/10 text-primary' : 'text-gray-600 hover:bg-gray-100'
    }`;

  return (
    <div className="flex items-center gap-1 pl-1.5 pr-1 text-xs text-gray-500">
      <Type className="h-3.5 w-3.5 text-gray-400" />
      <input
        type="number"
        className="h-7 w-12 rounded-md border px-1.5 text-right text-xs text-gray-900 focus:outline-none focus:ring-1 focus:ring-primary"
        value={size}
        min={8}
        step={1}
        data-testid="text-size"
        title={t('floormap.selection.fontSize', 'Textstorlek')}
        onChange={(e) => setSize(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'Escape') {
            setSize(String(shape.fontSize ?? 16));
            (e.target as HTMLInputElement).blur();
          }
        }}
        onBlur={commitSize}
      />
      <button
        className={toggleBtn(isBold)}
        data-testid="text-bold"
        title={t('floormap.selection.bold', 'Fet')}
        onClick={() => execute('text.setStyle', { id: shape.id, isBold: !isBold })}
      >
        <Bold className="h-4 w-4" />
      </button>
      <button
        className={toggleBtn(isItalic)}
        data-testid="text-italic"
        title={t('floormap.selection.italic', 'Kursiv')}
        onClick={() => execute('text.setStyle', { id: shape.id, isItalic: !isItalic })}
      >
        <Italic className="h-4 w-4" />
      </button>
    </div>
  );
};

/** A hex like #rrggbb the native colour input accepts, or a fallback. */
const hexOr = (c: string | undefined, fallback: string) =>
  /^#[0-9a-fA-F]{6}$/.test(c ?? '') ? (c as string) : fallback;

/** Free shapes without a fill face — stroke/opacity only, no fill swatch. */
const STROKE_ONLY = new Set<FloorMapShape['type']>(['line', 'freehand', 'connector']);

/**
 * Fill/stroke colour + opacity editor for the selected free shape(s)
 * (rectangles, circles, lines, text, freehand). Colours commit once (native
 * picker); opacity drags live-preview as one undo step.
 */
export const ShapeStyleInput = ({ shapes }: { shapes: FloorMapShape[] }) => {
  const { t } = useTranslation();
  const ids = shapes.map((s) => s.id);
  const first = shapes[0];
  const hasFill = shapes.some((s) => !STROKE_ONLY.has(s.type));
  const opacityPct = Math.round((first.opacity ?? 1) * 100);

  return (
    <div className="flex items-center gap-1.5 pl-1.5 pr-1 text-xs text-gray-500">
      {hasFill && (
        <label className="flex items-center gap-1" title={t('floormap.selection.fillColor', 'Fyllnadsfärg')}>
          <PaintBucket className="h-3.5 w-3.5 text-gray-400" />
          <input
            type="color"
            className="h-6 w-6 cursor-pointer rounded border p-0"
            value={hexOr(first.color, '#3b82f6')}
            data-testid="shape-fill"
            onChange={(e) => execute('selection.setStyle', { ids, color: e.target.value })}
          />
        </label>
      )}
      <label className="flex items-center gap-1" title={t('floormap.selection.strokeColor', 'Konturfärg')}>
        <Square className="h-3.5 w-3.5 text-gray-400" />
        <input
          type="color"
          className="h-6 w-6 cursor-pointer rounded border p-0"
          value={hexOr(first.strokeColor, '#374151')}
          data-testid="shape-stroke"
          onChange={(e) => execute('selection.setStyle', { ids, strokeColor: e.target.value })}
        />
      </label>
      <label className="flex items-center gap-1" title={t('floormap.selection.opacity', 'Genomskinlighet')}>
        <Eye className="h-3.5 w-3.5 text-gray-400" />
        <input
          type="range"
          min={10}
          max={100}
          step={5}
          value={opacityPct}
          data-testid="shape-opacity"
          className="w-16 accent-primary"
          onPointerDown={() => beginGesture('Ändra genomskinlighet', { hideOverlays: false })}
          onChange={(e) => execute('selection.setStyle', { ids, opacity: parseInt(e.target.value, 10) / 100 })}
          onPointerUp={() => endGesture()}
          onPointerCancel={() => endGesture()}
        />
      </label>
    </div>
  );
};

/**
 * Opacity + real-width (scale) editor for a selected trace/background image.
 * Opacity drags live-preview but land as one undo step (gesture). Width scales
 * the image proportionally so it matches a real measure — the calibrate step
 * of tracing. Width is hidden for legacy images without a materialized size.
 */
export const ImagePropsInput = ({ shape }: { shape: FloorMapShape }) => {
  const { t } = useTranslation();
  const c = shape.coordinates as { width: number };
  const materialized = !!c.width && c.width >= 1;
  const opacityPct = Math.round((shape.imageOpacity ?? 0.5) * 100);
  const [widthMM, setWidthMM] = useState(materialized ? String(Math.round(worldToMm(c.width))) : '');

  useEffect(() => {
    setWidthMM(materialized ? String(Math.round(worldToMm(c.width))) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape.id, c.width, materialized]);

  const commitWidth = () => {
    const mm = parseInt(widthMM, 10);
    if (Number.isFinite(mm) && mm >= 100) {
      execute('image.setWidth', { id: shape.id, widthMM: mm });
    } else {
      setWidthMM(materialized ? String(Math.round(worldToMm(c.width))) : '');
    }
  };

  return (
    <div className="flex items-center gap-2 pl-1.5 pr-1 text-xs text-gray-500">
      {materialized && !shape.locked && (
        <label
          className="flex items-center gap-1"
          title={t('floormap.selection.imageWidth', 'Bildens verkliga bredd (mm) — skalar bilden till rätt mått')}
        >
          <Ruler className="h-3.5 w-3.5 text-gray-400" />
          <input
            type="number"
            className="h-7 w-20 rounded-md border px-1.5 text-right text-xs text-gray-900 focus:outline-none focus:ring-1 focus:ring-primary"
            value={widthMM}
            min={100}
            step={10}
            data-testid="image-width"
            onChange={(e) => setWidthMM(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
              if (e.key === 'Escape') {
                setWidthMM(materialized ? String(Math.round(worldToMm(c.width))) : '');
                (e.target as HTMLInputElement).blur();
              }
            }}
            onBlur={commitWidth}
          />
          mm
        </label>
      )}
      <label
        className="flex items-center gap-1"
        title={t('floormap.selection.imageOpacity', 'Genomskinlighet — så du ser din ritning ovanpå')}
      >
        <Eye className="h-3.5 w-3.5 text-gray-400" />
        <input
          type="range"
          min={5}
          max={100}
          step={5}
          value={opacityPct}
          data-testid="image-opacity"
          className="w-20 accent-primary"
          onPointerDown={() => beginGesture('Ändra bildopacitet', { hideOverlays: false })}
          onChange={(e) => execute('image.setOpacity', { id: shape.id, opacity: parseInt(e.target.value, 10) / 100 })}
          onPointerUp={() => endGesture()}
          onPointerCancel={() => endGesture()}
        />
      </label>
      {/* What a picture under the plan is for: draw on it at the right scale. */}
      <button
        type="button"
        className="flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
        onClick={() => useEditorUiStore.getState().setTraceLayerId(shape.id)}
        title={t('floormap.drawingImport.traceHint', 'Jag föreslår väggar och rum ur bilden, du godkänner dem ett i taget.')}
        data-testid="image-trace"
      >
        <PenLine className="h-3.5 w-3.5" />
        {t('floormap.selection.imageTrace', 'Rita av')}
      </button>
      <button
        type="button"
        className="flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
        onClick={() => useFloorMapStore.getState().setActiveTool('calibrate')}
        title={t('floormap.drawingImport.calibrateHint', 'Klicka på något vars längd du vet, så mäter allt du ritar rätt.')}
        data-testid="image-calibrate"
      >
        <Ruler className="h-3.5 w-3.5" />
        {t('floormap.drawingImport.calibrate', 'Sätt skalan')}
      </button>
      {/* Locked: drawn on top of, never dragged by accident. Unlocked: it moves and resizes. */}
      <button
        type="button"
        className="flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
        onClick={() => execute('shape.update', { id: shape.id, updates: { locked: !shape.locked } })}
        title={
          shape.locked
            ? t('floormap.selection.imageUnlockHint', 'Lås upp så kan du flytta bilden och ändra storleken')
            : t('floormap.selection.imageLockHint', 'Lås fast bilden så du kan rita ovanpå utan att flytta den')
        }
        data-testid="image-lock-toggle"
      >
        {shape.locked ? <LockOpen className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
        {shape.locked ? t('floormap.selection.imageUnlock', 'Lås upp') : t('floormap.selection.imageLock', 'Lås fast')}
      </button>
      {/* Over the plan: the drawing is checked against the picture; it no longer catches clicks (ImagesOnTop). */}
      <button
        type="button"
        className={cn('flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors hover:bg-gray-100 hover:text-gray-900', shape.imageOnTop ? 'text-primary' : 'text-gray-600')}
        onClick={() => {
          const onTop = !shape.imageOnTop;
          execute('shape.update', { id: shape.id, updates: { imageOnTop: onTop, ...(onTop && (shape.imageOpacity ?? 0.5) > 0.6 ? { imageOpacity: 0.4 } : {}) } });
        }}
        title={shape.imageOnTop ? t('floormap.selection.imageUnderHint', 'Lägg bilden under planen igen') : t('floormap.selection.imageOnTopHint', 'Lägg bilden ovanpå väggar och rum, halvgenomskinlig, så du ser om din ritning stämmer. Du rättar väggarna genom den.')}
        aria-pressed={!!shape.imageOnTop}
        data-testid="image-on-top-toggle"
      >
        <Layers className="h-3.5 w-3.5" />
        {shape.imageOnTop ? t('floormap.selection.imageUnder', 'Lägg under planen') : t('floormap.selection.imageOnTop', 'Visa ovanpå planen')}
      </button>
    </div>
  );
};

/** Thickness (mm) presets for a wall — exterior/interior/light-partition. */
const WALL_THICKNESS_PRESETS = [
  { labelKey: 'floormap.selection.wallExterior', fallback: 'Yttervägg', mm: 300 },
  { labelKey: 'floormap.selection.wallInterior', fallback: 'Innervägg', mm: 120 },
  { labelKey: 'floormap.selection.wallLight', fallback: 'Lättvägg', mm: 70 },
] as const;

/**
 * Thickness + height (mm) editor for the selected wall(s). Applies to every
 * selected wall as one undo step, so you can e.g. select all exterior walls
 * and set them to 300 mm at once. Shows blank when the walls disagree.
 */
export const WallPropsInput = ({ walls, typeMenu }: { walls: FloorMapShape[]; typeMenu?: React.ReactNode }) => {
  const { t } = useTranslation();
  const ids = walls.map((w) => w.id);

  const commonThickness = walls.every((w) => (w.thicknessMM ?? 150) === (walls[0].thicknessMM ?? 150))
    ? (walls[0].thicknessMM ?? 150)
    : null;
  const commonHeight = walls.every((w) => (w.heightMM ?? 2400) === (walls[0].heightMM ?? 2400))
    ? (walls[0].heightMM ?? 2400)
    : null;

  const [thickness, setThickness] = useState(commonThickness != null ? String(commonThickness) : '');
  const [height, setHeight] = useState(commonHeight != null ? String(commonHeight) : '');

  useEffect(() => {
    setThickness(commonThickness != null ? String(commonThickness) : '');
    setHeight(commonHeight != null ? String(commonHeight) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids.join(','), commonThickness, commonHeight]);

  const commitThickness = (raw: string) => {
    const mm = parseInt(raw, 10);
    if (Number.isFinite(mm) && mm >= 20 && mm !== commonThickness) {
      execute('wall.setThickness', { ids, thicknessMM: mm });
      if (walls.length === 1)
        offerNarrow(walls[0], `${mm.toLocaleString('sv-SE')} mm`, t('floormap.wallPart.undoThickness', 'Tjocklek på en bit av väggen'), (piece) =>
          execute('wall.setThickness', { ids: [piece.id], thicknessMM: mm })
        );
    } else {
      setThickness(commonThickness != null ? String(commonThickness) : '');
    }
  };

  const commitHeight = (raw: string) => {
    const mm = parseInt(raw, 10);
    if (Number.isFinite(mm) && mm >= 500 && mm !== commonHeight) {
      execute('wall.setHeight', { ids, heightMM: mm });
      if (walls.length === 1)
        offerNarrow(walls[0], t('floormap.wallPart.highWhat', '{{mm}} mm hög', { mm: mm.toLocaleString('sv-SE') }), t('floormap.wallPart.undoHeight', 'Höjd på en bit av väggen'), (piece) =>
          execute('wall.setHeight', { ids: [piece.id], heightMM: mm })
        );
    } else {
      setHeight(commonHeight != null ? String(commonHeight) : '');
    }
  };

  const keys = (commit: (v: string) => void) => ({
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => {
      e.stopPropagation();
      if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
      if (e.key === 'Escape') {
        setThickness(commonThickness != null ? String(commonThickness) : '');
        setHeight(commonHeight != null ? String(commonHeight) : '');
        (e.target as HTMLInputElement).blur();
      }
    },
    onBlur: (e: React.FocusEvent<HTMLInputElement>) => commit(e.target.value),
  });

  return (
    <div className="flex items-center gap-1 pl-1.5 pr-1 text-xs text-gray-500">
      <label
        className="flex items-center gap-1"
        title={t('floormap.selection.wallThickness', 'Väggtjocklek (mm)')}
      >
        <span className="text-gray-500">{t('floormap.selection.thicknessShort', 'Tjocklek')}</span>
        <input
          type="number"
          className="h-7 w-14 rounded-md border px-1.5 text-right text-xs text-gray-900 focus:outline-none focus:ring-1 focus:ring-primary"
          value={thickness}
          min={20}
          step={10}
          placeholder="—"
          data-testid="wall-thickness"
          onChange={(e) => setThickness(e.target.value)}
          {...keys(commitThickness)}
        />
        <span className="text-gray-400">mm</span>
      </label>
      {typeMenu}
      <span className="text-gray-300">·</span>
      <label
        className="flex items-center gap-1"
        title={t('floormap.selection.wallHeight', 'Vägghöjd (mm)')}
      >
        <span className="text-gray-500">{t('floormap.selection.heightShort', 'Höjd')}</span>
        <input
          type="number"
          className="h-7 w-16 rounded-md border px-1.5 text-right text-xs text-gray-900 focus:outline-none focus:ring-1 focus:ring-primary"
          value={height}
          min={500}
          step={50}
          placeholder="—"
          data-testid="wall-height"
          onChange={(e) => setHeight(e.target.value)}
          {...keys(commitHeight)}
        />
        <span className="text-gray-400">mm</span>
      </label>
    </div>
  );
};

/**
 * Väggtyp behind the selection row's ⋯ (avskalningen 31 okt): the thickness presets and Skiljevägg
 * fold out as rows in the ⋯ list, not as a second menu over it.
 */
/**
 * `inRow`: a value in the selection row ("Innervägg ▾") that opens the list below it (fakta i raden, verb i menyn, 10 dec).
 * `chevron`: only ▾, right after the thickness field, since a wall type is a thickness (Carl 16 dec: "170 mm ▾" and
 * "Tjocklek 170" set the same thing twice). The type's name is the button's title; Skiljevägg still shows, it is no thickness.
 */
export const WallTypeSelect = ({ walls, inRow = false, chevron = false }: { walls: FloorMapShape[]; inRow?: boolean; chevron?: boolean }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // A wall along several rooms asks first which stretch (beslut 1 nov § 2), as Rivs and Nytt do.
  const [asking, setAsking] = useState<number | 'partition' | null>(null);
  const parts = partsOf(walls);
  const ids = walls.map((w) => w.id);
  const allPartitions = walls.every((w) => wallKindOf(w) === 'partition');
  const setPartition = (targets: FloorMapShape[]) =>
    execute('shapes.update', {
      label: t('floormap.selection.partitionStep', 'Skiljevägg'),
      changes: targets.map((w) => ({ id: w.id, updates: wallKindUpdates(w, allPartitions ? 'wall' : 'partition') })),
    });
  const choose = (choice: number | 'partition', whole: () => void) => {
    if (!parts.length) return whole();
    setAsking((a) => (a === choice ? null : choice));
  };
  // The row that holds now is ticked, so a choice is seen to have taken (blind review 1 nov: Lättvägg never showed).
  const thickness = walls.every((w) => (w.thicknessMM ?? 150) === (walls[0].thicknessMM ?? 150)) ? (walls[0].thicknessMM ?? 150) : null;
  const current = WALL_THICKNESS_PRESETS.find((p) => p.mm === thickness);
  const tick = (on: boolean) => <Check className={`h-3.5 w-3.5 shrink-0 text-gray-700 ${on ? '' : 'invisible'}`} />;
  const row = 'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-gray-700 hover:bg-gray-100';
  const list = (
        <div className={inRow ? '' : 'ml-6 border-l pl-1'} role="menu">
          {WALL_THICKNESS_PRESETS.map((p) => (
            <div key={p.mm}>
              <button role="menuitem" aria-checked={thickness === p.mm} className={row} onClick={() => choose(p.mm, () => execute('wall.setThickness', { ids, thicknessMM: p.mm }))}>
                {tick(thickness === p.mm)}
                <span className="flex-1">{t(p.labelKey, p.fallback)}</span>
                <span className="text-muted-foreground">{p.mm} mm</span>
              </button>
              {asking === p.mm && (
                <PartChoices
                  parts={parts}
                  rowClass={row}
                  onWhole={() => (setAsking(null), execute('wall.setThickness', { ids, thicknessMM: p.mm }))}
                  onPart={(part) => (setAsking(null), onWallPart(walls[0].id, part, t('floormap.wallPart.undoType', 'Väggtyp på en bit av väggen'), (piece) => execute('wall.setThickness', { ids: [piece.id], thicknessMM: p.mm })))}
                />
              )}
            </div>
          ))}
          {/* Blind review 20 okt: a shower wall was looked for here, not in Väggdetaljer. */}
          <button
            role="menuitem"
            className={row}
            data-testid="wall-type-partition"
            onClick={() => choose('partition', () => setPartition(walls))}
          >
            {tick(allPartitions)}
            <span className="flex min-w-0 flex-col whitespace-normal">
              <span>
                {allPartitions
                  ? t('floormap.selection.wallNotPartition', 'Vanlig vägg')
                  : t('floormap.selection.wallPartition', 'Skiljevägg, t.ex. duschvägg')}
              </span>
              <span className="text-[11px] text-muted-foreground">
                {allPartitions
                  ? t('floormap.selection.wallNotPartitionHint', 'Delar rummet i två där den går från vägg till vägg')
                  : t('floormap.selection.wallPartitionHint', 'Står i rummet men delar det inte')}
              </span>
            </span>
          </button>
          {asking === 'partition' && (
            <PartChoices
              parts={parts}
              rowClass={row}
              onWhole={() => (setAsking(null), setPartition(walls))}
              onPart={(part) => (setAsking(null), onWallPart(walls[0].id, part, t('floormap.wallPart.undoType', 'Väggtyp på en bit av väggen'), (piece) => setPartition([piece])))}
            />
          )}
        </div>
  );
  const currentLabel = allPartitions ? t('floormap.selection.partitionShort', 'Skiljevägg') : current ? t(current.labelKey, current.fallback) : null;
  const typeTitle = currentLabel
    ? t('floormap.selection.wallTypeIs', 'Väggtyp: {{type}}. Välj en annan', { type: currentLabel })
    : t('floormap.selection.wallTypeChoose', 'Välj väggtyp (Yttervägg, Innervägg, Lättvägg, Skiljevägg)');
  if (inRow) {
    return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          {chevron ? (
            <button
              className="-ml-0.5 flex h-7 items-center gap-1 rounded-md px-1 text-xs text-gray-700 transition-colors hover:bg-gray-100"
              data-testid="wall-preset"
              aria-expanded={open}
              aria-label={typeTitle}
              title={typeTitle}
            >
              {allPartitions && <span data-testid="wall-type-current">{currentLabel}</span>}
              <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
            </button>
          ) : (
            <button
              className="flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-100"
              data-testid="wall-preset"
              aria-expanded={open}
              title={t('floormap.selection.wallType', 'Väggtyp')}
            >
              <span data-testid="wall-type-current">{currentLabel ?? (thickness !== null ? `${thickness} mm` : t('floormap.selection.wallType', 'Väggtyp'))}</span>
              <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
            </button>
          )}
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 p-1" onOpenAutoFocus={(e) => e.preventDefault()}>
          {list}
        </PopoverContent>
      </Popover>
    );
  }
  return (
    <div className="w-full">
      <button
        className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-100"
        data-testid="wall-preset"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <Columns3 className="h-4 w-4 text-gray-500" />
        <span className="flex-1 text-left">{t('floormap.selection.wallType', 'Väggtyp')}</span>
        {!open && (current || allPartitions) && (
          <span className="text-gray-500" data-testid="wall-type-current">
            {allPartitions ? t('floormap.selection.partitionShort', 'Skiljevägg') : t(current!.labelKey, current!.fallback)}
          </span>
        )}
        <ChevronDown className={`h-3.5 w-3.5 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && list}
    </div>
  );
};

/** The names of the rooms not selected, on screen: the row keeps off them. */
