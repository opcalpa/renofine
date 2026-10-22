/**
 * Floating mini-toolbar anchored above the current selection (Figma-style):
 * rotate 90°, mirror, duplicate, delete — plus align/distribute when several
 * shapes are selected, flip for a single opening, floor/wall finish for a
 * single room (RoomFinishInput) and size/height/colour for a single library
 * object (ObjectInputs). All actions go through
 * editor commands, so each is one undoable step.
 */

import { OPENING_KINDS, openingMaxWidthMM } from './geometry/openingGeometry';
import { OPENING_SWAP_OBJECTS, swapOpeningForObject } from './objects/swapForObject';
import { getUnifiedObjectById } from '../objectLibrary';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FloorMapShape } from '../types';
import {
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
export const findRoomForWall = (
  wall: FloorMapShape,
  shapes: FloorMapShape[],
  currentPlanId: string | null
): FloorMapShape | null => {
  const c = wall.coordinates as { x1: number; y1: number; x2: number; y2: number };
  if (c?.x1 === undefined) return null;
  const mid = { x: (c.x1 + c.x2) / 2, y: (c.y1 + c.y2) / 2 };
  const len = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) || 1;
  const normal = { x: -(c.y2 - c.y1) / len, y: (c.x2 - c.x1) / len };
  const rooms = shapes.filter(
    (s) =>
      s.type === 'room' &&
      (s.planId === currentPlanId || !s.planId) &&
      s.coordinates &&
      'points' in s.coordinates &&
      Array.isArray((s.coordinates as { points: unknown }).points)
  );
  for (const dist of [12, 30]) {
    for (const side of [1, -1]) {
      const probe = { x: mid.x + normal.x * dist * side, y: mid.y + normal.y * dist * side };
      const hit = rooms.find((r) =>
        pointInPolygon(probe, (r.coordinates as { points: { x: number; y: number }[] }).points)
      );
      if (hit) return hit;
    }
  }
  return null;
};

const BUTTON_CLASS =
  'flex h-8 w-8 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors';


/** What the opening is: an import can only guess (a balcony door is drawn as a window). */
const OpeningKindSelect = ({ opening }: { opening: FloorMapShape }) => {
  const { t } = useTranslation();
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
          {t(o.labelKey, o.fallback)}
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
const OpeningWidthInput = ({ opening }: { opening: FloorMapShape }) => {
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
const GroupNameInput = ({ leader }: { leader: FloorMapShape }) => {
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
const TextStyleInput = ({ shape }: { shape: FloorMapShape }) => {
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
const ShapeStyleInput = ({ shapes }: { shapes: FloorMapShape[] }) => {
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
const ImagePropsInput = ({ shape }: { shape: FloorMapShape }) => {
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
const WallPropsInput = ({ walls }: { walls: FloorMapShape[] }) => {
  const { t } = useTranslation();
  const ids = walls.map((w) => w.id);
  const allPartitions = walls.every((w) => wallKindOf(w) === 'partition');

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
    } else {
      setThickness(commonThickness != null ? String(commonThickness) : '');
    }
  };

  const commitHeight = (raw: string) => {
    const mm = parseInt(raw, 10);
    if (Number.isFinite(mm) && mm >= 500 && mm !== commonHeight) {
      execute('wall.setHeight', { ids, heightMM: mm });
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
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            className={BUTTON_CLASS}
            data-testid="wall-preset"
            title={t('floormap.selection.wallPreset', 'Väggtyp (tjockleks-förinställning)')}
          >
            <Columns3 className="h-4 w-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuLabel>{t('floormap.selection.wallType', 'Väggtyp')}</DropdownMenuLabel>
          {WALL_THICKNESS_PRESETS.map((p) => (
            <DropdownMenuItem
              key={p.mm}
              onClick={() => {
                execute('wall.setThickness', { ids, thicknessMM: p.mm });
                setThickness(String(p.mm));
              }}
            >
              {t(p.labelKey, p.fallback)}
              <span className="ml-auto text-muted-foreground">{p.mm} mm</span>
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          {/* Blind review 20 okt: a shower wall was looked for here, not in Väggdetaljer. */}
          <DropdownMenuItem
            data-testid="wall-type-partition"
            onClick={() =>
              execute('shapes.update', {
                label: t('floormap.selection.partitionStep', 'Skiljevägg'),
                changes: walls.map((w) => ({ id: w.id, updates: wallKindUpdates(w, allPartitions ? 'wall' : 'partition') })),
              })
            }
          >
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
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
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

/** The names of the rooms not selected, on screen: the row keeps off them. */
function otherRoomNames(selectedIds: string[], t: TFunction): ScreenBox[] {
  const { shapes, currentPlanId, viewState, projectSettings } = useFloorMapStore.getState();
  const chosen = new Set(selectedIds);
  const { zoom, panX, panY } = viewState;
  const out: ScreenBox[] = [];
  for (const [id, place] of roomLabelPlacements(shapes, currentPlanId, projectSettings.showAreaLabels ?? true, t)) {
    if (chosen.has(id) || !place.label) continue;
    const b = roomLabelBox(place.anchor, place.label, zoom);
    out.push({ x0: b.x0 * zoom + panX, y0: b.y0 * zoom + panY, x1: b.x1 * zoom + panX, y1: b.y1 * zoom + panY });
  }
  return out;
}

export const FloatingSelectionToolbar = () => {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const selectedShapeIds = useFloorMapStore((s) => s.selectedShapeIds);
  const viewState = useFloorMapStore((s) => s.viewState);
  const activeTool = useFloorMapStore((s) => s.activeTool);
  const marquee = useEditorUiStore((s) => s.marquee);
  // Hidden while something is dragged: the row sits right where the live
  // measurement and the guides above the object appear.
  const gestureActive = useEditorUiStore((s) => s.gestureActive);
  // While linking lights the plan is for clicking lights; the bar would cover them.
  const linking = useEditorUiStore((s) => !!s.linkingSwitchId || !!s.linkingLightId);
  const detailsId = useEditorUiStore((s) => s.objectDetailsId);
  const wallDetailsId = useEditorUiStore((s) => s.wallDetailsId);
  const panelInset = usePanelInset();

  const selected = useMemo(
    // A locked drawing is selectable for its own row (opacity, Rita av, Lås upp), never for moving.
    () => shapes.filter((s) => selectedShapeIds.includes(s.id) && (!s.locked || s.type === 'image')),
    [shapes, selectedShapeIds]
  );
  const transformables = useMemo(
    () => selected.filter((s) => s.type !== 'opening' && s.type !== 'image'),
    [selected]
  );

  const anchor = useMemo(() => {
    const bounds = unionBounds(selected);
    if (!bounds) return null;
    return {
      x: ((bounds.minX + bounds.maxX) / 2) * viewState.zoom + viewState.panX,
      y: bounds.minY * viewState.zoom + viewState.panY,
      bottom: bounds.maxY * viewState.zoom + viewState.panY,
    };
  }, [selected, viewState]);

  // Keep the whole row inside the canvas: centred over an object near the edge
  // (or beside the details panel) it would otherwise be cut off.
  const barRef = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [top, setTop] = useState<number | null>(null);
  // Held where it is while the pointer is on it (blind review 19 okt): Rotera 90° turned the
  // stair, the row jumped with its new bounds and the next click landed in the kitchen. It
  // follows the selection again when the pointer leaves, or when the selection changes.
  const selectionKey = selectedShapeIds.join(',');
  const heldFor = useRef<string | null>(null);
  const [released, setReleased] = useState(0);
  useLayoutEffect(() => {
    const el = barRef.current;
    const parent = el?.offsetParent as HTMLElement | null;
    if (!el || !parent || !anchor) return;
    if (heldFor.current === selectionKey && left !== null) return;
    heldFor.current = null;
    const half = el.offsetWidth / 2;
    // The details panel lies over the canvas's right edge: the row stays in the part beside it.
    const right = parent.clientWidth - panelInset;
    const x = Math.max(railEdge(parent) + half + 8, Math.min(anchor.x, right - half - 8));
    setLeft(x);
    const avoid = [...otherRoomNames(selectedShapeIds, t), ...cornerOverlays(parent)];
    setTop(rowTop(anchor, { height: el.offsetHeight, x0: x - half, x1: x + half }, parent.clientHeight, avoid));
    // The row's width follows the selection; the canvas narrows when the details panel opens.
    // Hidden during a drag it cannot measure, so it measures again when the gesture ends.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `left` is read to know a position exists, not to follow it
  }, [anchor, selected, detailsId, gestureActive, marquee, linking, released, selectionKey, panelInset]);

  if (activeTool !== 'select' || marquee || gestureActive || linking || selected.length === 0 || !anchor) return null;

  const ids = selected.map((s) => s.id);
  const singleOpening = selected.length === 1 && selected[0].type === 'opening';
  const singleWall = selected.length === 1 && selected[0].type === 'wall';
  const wallsOnly = selected.length >= 1 && selected.every((s) => s.type === 'wall');
  const singleImage = selected.length === 1 && selected[0].type === 'image';
  const singleRoom = selected.length === 1 && selected[0].type === 'room';
  // Restyleable free shapes only (never library/custom objects — they have
  // their own inputs above and aren't plain fill/stroke shapes).
  const stylableOnly =
    selected.length >= 1 && selected.every((s) => STYLABLE_TYPES.has(s.type) && !getObjectDef(s));
  const singleText = selected.length === 1 && selected[0].type === 'text';
  const wallRun = singleWall ? straightRun(selected[0], shapes) : [];
  const wallRoom = singleWall
    ? findRoomForWall(selected[0], shapes, useFloorMapStore.getState().currentPlanId)
    : null;
  const singleObject = selected.length === 1 && !!getObjectDef(selected[0]);

  // Group detection: a coherent group is >1 shapes all sharing one groupId.
  const groupIds = new Set(selected.map((s) => s.groupId).filter(Boolean) as string[]);
  const isCoherentGroup =
    selected.length > 1 && groupIds.size === 1 && selected.every((s) => !!s.groupId);
  const groupLeader = isCoherentGroup
    ? selected.find((s) => s.isGroupLeader) ?? selected[0]
    : null;
  const canGroup = !isCoherentGroup && selected.filter(isGroupable).length >= 2;

  const canTransform = transformables.length > 0;
  const canAlign = transformables.length >= 2;
  const canDistribute = transformables.length >= 3;

  const align = (mode: AlignMode) => execute('selection.align', { ids, mode });

  return (
    <div
      className="absolute z-30 flex w-max max-w-[calc(100%-5.5rem-var(--rf-panel-w,0px))] flex-wrap items-center gap-0.5 whitespace-nowrap rounded-lg border bg-white p-1 shadow-lg"
      ref={barRef}
      data-testid="selection-toolbar"
      onPointerEnter={() => {
        heldFor.current = selectionKey;
      }}
      onPointerLeave={() => {
        heldFor.current = null;
        setReleased((n) => n + 1);
      }}
      style={{
        left: left ?? anchor.x,
        top: top ?? Math.max(anchor.y - ABOVE_PX, 8),
        transform: 'translateX(-50%)',
      }}
    >
      {singleRoom && <RoomFinishInput room={selected[0]} />}
      {singleRoom && <RoomGapAction room={selected[0]} />}
      {singleRoom && <RoomTakeoffAction room={selected[0]} />}
      {singleRoom && <RoomSheetAction room={selected[0]} />}
      {selected.length === 2 && <MergeRoomsAction rooms={selected} />}
      {singleWall && <WallLengthButton wall={selected[0]} room={wallRoom} />}
      {wallsOnly && !(singleWall && wallDetailsId === selected[0].id) && <WallPropsInput walls={selected} />}
      {singleImage && <ImagePropsInput shape={selected[0]} />}
      {stylableOnly && <ShapeStyleInput shapes={selected} />}
      {singleText && <TextStyleInput shape={selected[0]} />}
      {singleObject && detailsId !== selected[0].id && <ObjectInputs shape={selected[0]} />}
      {singleObject && detailsId !== selected[0].id && <BuiltInHeightField shape={selected[0]} testId="selection-builtin-height" />}
      <SelectionDetailsButton selected={selected} />
      {groupLeader && <GroupNameInput leader={groupLeader} />}

      {singleOpening ? (
        <>
          <OpeningKindSelect opening={selected[0]} />
          <OpeningWidthInput opening={selected[0]} />
          <button
            className={BUTTON_CLASS}
            title={t('floormap.selection.flipOpening', 'Vänd öppning (F)')}
            onClick={() => execute('opening.flip', { id: selected[0].id })}
          >
            <ArrowLeftRight className="h-4 w-4" />
          </button>
        </>
      ) : (
        canTransform && (
          <>
            <button
              className={BUTTON_CLASS}
              title={t('floormap.selection.rotate90', 'Rotera 90°')}
              onClick={() => execute('selection.rotate', { ids })}
            >
              <RotateCw className="h-4 w-4" />
            </button>
            <button
              className={BUTTON_CLASS}
              title={t('floormap.selection.mirrorH', 'Spegla horisontellt')}
              onClick={() => execute('selection.mirror', { ids, direction: 'horizontal' })}
            >
              <FlipHorizontal2 className="h-4 w-4" />
            </button>
            <button
              className={BUTTON_CLASS}
              title={t('floormap.selection.mirrorV', 'Spegla vertikalt')}
              onClick={() => execute('selection.mirror', { ids, direction: 'vertical' })}
            >
              <FlipVertical2 className="h-4 w-4" />
            </button>
          </>
        )
      )}

      {!singleOpening && (
        <button
          className={BUTTON_CLASS}
          title={t('floormap.selection.duplicate', 'Duplicera (Cmd+D)')}
          onClick={() => execute('selection.duplicate', { ids })}
        >
          <Copy className="h-4 w-4" />
        </button>
      )}

      {canAlign && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              className={BUTTON_CLASS}
              title={t('floormap.selection.alignMenu', 'Justera & fördela')}
            >
              <AlignStartVertical className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="center" className="w-48">
            <DropdownMenuLabel>{t('floormap.selection.align', 'Justera')}</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => align('left')}>
              <AlignStartVertical className="mr-2 h-4 w-4" />
              {t('floormap.selection.alignLeft', 'Vänsterkanter')}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => align('centerX')}>
              <AlignCenterVertical className="mr-2 h-4 w-4" />
              {t('floormap.selection.alignCenterX', 'Centrera horisontellt')}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => align('right')}>
              <AlignEndVertical className="mr-2 h-4 w-4" />
              {t('floormap.selection.alignRight', 'Högerkanter')}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => align('top')}>
              <AlignStartHorizontal className="mr-2 h-4 w-4" />
              {t('floormap.selection.alignTop', 'Överkanter')}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => align('centerY')}>
              <AlignCenterHorizontal className="mr-2 h-4 w-4" />
              {t('floormap.selection.alignCenterY', 'Centrera vertikalt')}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => align('bottom')}>
              <AlignEndHorizontal className="mr-2 h-4 w-4" />
              {t('floormap.selection.alignBottom', 'Underkanter')}
            </DropdownMenuItem>
            {canDistribute && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>
                  {t('floormap.selection.distribute', 'Fördela')}
                </DropdownMenuLabel>
                <DropdownMenuItem
                  onClick={() => execute('selection.distribute', { ids, axis: 'horizontal' })}
                >
                  <AlignHorizontalSpaceBetween className="mr-2 h-4 w-4" />
                  {t('floormap.selection.distributeH', 'Jämnt horisontellt')}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => execute('selection.distribute', { ids, axis: 'vertical' })}
                >
                  <AlignVerticalSpaceBetween className="mr-2 h-4 w-4" />
                  {t('floormap.selection.distributeV', 'Jämnt vertikalt')}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      {wallRun.length > 1 && (
        <button
          className="flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
          data-testid="select-wall-run"
          title={t('floormap.selection.wallRunTitle', 'Väggen är delad där andra väggar möter den. Markera alla {{n}} delar, så kan du ändra tjocklek och höjd på en gång.', { n: wallRun.length })}
          onClick={() => useFloorMapStore.getState().setSelectedShapeIds(wallRun)}
        >
          <MoveHorizontal className="h-4 w-4" />
          {t('floormap.selection.wallRun', 'Hela väggen')}
        </button>
      )}

      {/* Rivs and Nytt where they are looked for: on a wall's bar and an object's (blind review 21 okt). */}
      {(wallsOnly || (selected.length > 0 && selected.every(isPhaseable))) && <PhaseToggles shapes={selected} />}

      {singleWall && wallRoom && (
        <>
          <div className="mx-0.5 h-5 w-px bg-gray-200" />
          <button
            className="flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
            data-testid="show-wall-view"
            title={t('floormap.selection.showWallView', 'Visa väggvy — öppningar, objekt och ytor på denna vägg')}
            onClick={() =>
              useEditorUiStore
                .getState()
                .setElevationRequest({ roomShapeId: wallRoom.id, wallId: selected[0].id })
            }
          >
            <PanelTop className="h-4 w-4" />
            {t('floormap.selection.wallView', 'Väggvy')}
          </button>
        </>
      )}

      {(canGroup || isCoherentGroup) && (
        <>
          <div className="mx-0.5 h-5 w-px bg-gray-200" />
          {canGroup && (
            <button
              className="flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
              data-testid="group-shapes"
              title={t('floormap.selection.groupTitle', 'Gör markeringen till ett eget objekt')}
              onClick={() => execute('selection.group', { ids })}
            >
              <Group className="h-4 w-4" />
              {t('floormap.selection.group', 'Gruppera')}
            </button>
          )}
          {isCoherentGroup && (
            <button
              className={BUTTON_CLASS}
              data-testid="ungroup-shapes"
              title={t('floormap.selection.ungroup', 'Dela upp objektet')}
              onClick={() => execute('selection.ungroup', { ids })}
            >
              <Ungroup className="h-4 w-4" />
            </button>
          )}
        </>
      )}

      <div className="mx-0.5 h-5 w-px bg-gray-200" />
      {selected.some(isHideable) && (
        <button
          className={BUTTON_CLASS}
          title={t('floormap.selection.hide', 'Dölj på planen (⌘⇧H). Räknas fortfarande i mängder och offert.')}
          data-testid="selection-hide"
          onClick={() => hideSelection()}
        >
          <EyeOff className="h-4 w-4" />
        </button>
      )}
      <button
        className={`${BUTTON_CLASS} hover:bg-red-50 hover:text-red-600`}
        title={t('floormap.selection.delete', 'Radera (Delete)')}
        onClick={() => execute('shape.delete', { ids })}
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );
};
