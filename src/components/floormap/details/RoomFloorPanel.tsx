/**
 * Golvdetaljer: double-click a room and one panel beside the canvas says what
 * happens to its floor — material, how it is laid, whether the existing floor
 * is kept, refinished or replaced, and underfloor heating — plus the room's
 * wall colour and its floor zones (the kitchen end of a living room). A zone
 * opens in the same panel with the same floor sections.
 *
 * Every change is one executor step on the room shape (Cmd+Z reverts it) and,
 * for rooms linked to a rooms row, the room's own floor is mirrored into
 * floor_spec / wall_spec. Zones live on the drawing only.
 */

import { useEffect, useRef, useState } from 'react';
import { BelongsToRow } from './BelongsToRow';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Plus, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import type { Json } from '@/integrations/supabase/types';
import { supabase } from '@/integrations/supabase/client';
import { useSidePanel } from '@/lib/sidePanel';
import { useFloorMapStore } from '../store';
import type { FloorMapShape, FloorState, FloorZone } from '../types';
import { execute } from '../editor/core/commands';
import { useEditorUiStore } from '../editor/state/uiStore';
import { undo } from '../editor/core/executor';
import { RoomPhotosSection } from '../photos/RoomPhotosSection';
import { RoomPhotoStrip } from '../photos/RoomPhotoStrip';
import { floorFinishUpdates, floorMaterialLabel, saveRoomFinishToDb, wallPaintChip } from '../utils/roomFinish';
import { floorStateOption, stateAfterMaterialChange } from '../utils/floorLegend';
import { planRooms, polygonAreaM2, zoneLook, zoneRoomAreas } from '../utils/floorZones';
import type { FloorPatternId } from '../canvas/utils/surfacePatterns';
import { Choice, Row, RowGroup, TextField, useOpenRow, usePanelStandalone, usePanelVisitor } from './panelParts';
import { InstructionRow } from './InstructionRow';
import { ROOM_TYPES, roomTypeAfterRename, roomTypeOf, type RoomType } from '../utils/roomType';
import { roomRules } from '../utils/roomRules';
import { BalconyRailingOffer } from './BalconyRailingOffer';
import { PaintPicker } from './PaintPicker';
import { RoomTakeoffRow } from './RoomTakeoffRow';
import { RoomJobsRow } from './RoomJobsRow';
import { SkirtingRow } from './SkirtingRow';
import { CeilingDetails } from './CeilingDetails';
import { paintLabel, samePaint, type PaintSpec } from '@/lib/paintColour';
import { FloorSpecSections, Swatch, floorSummary, type FloorSpecValue } from './FloorSpecSections';
import type { FloorLayout } from '../canvas/utils/floorPattern';
import { formatSqm } from '@/components/floormap/utils/units';
import { displayRoomName } from '../utils/roomName';
import { writesToProject } from '../editor/sync/projectWrites';
import { PhoneSheetHandle } from './PhoneSheetHandle';

const m2 = (v: number) => `${v.toLocaleString('sv-SE', { maximumFractionDigits: 1 })} m²`;

interface RoomFloorPanelProps {
  isReadOnly?: boolean;
  /** The firm's price list is read per project (Artiklar under Mängder); null in the demo. */
  projectId?: string | null;
  /** Whose jobs Arbeten i rummet lists; the demo has jobs but no price list. Defaults to projectId. */
  jobsProjectId?: string | null;
}

/** The rows under Rummet: asked for from elsewhere, they open the group. */
const ROOM_GROUP_ROWS = ['room-wall-paint', 'object-instruction', 'room-takeoff', 'room-jobs', 'room-type'];

export function RoomFloorPanel({ isReadOnly, projectId = null, jobsProjectId }: RoomFloorPanelProps) {
  const { t } = useTranslation();
  const standalone = usePanelStandalone();
  const visitor = usePanelVisitor();
  const navigate = useNavigate();
  const location = useLocation();
  const id = useEditorUiStore((s) => s.roomPanelId);
  const zoneId = useEditorUiStore((s) => s.roomPanelZoneId);
  const shapes = useFloorMapStore((s) => s.shapes);
  const drawingZone = useFloorMapStore((s) => s.activeTool === 'floor_zone');
  const room = id ? shapes.find((s) => s.id === id && s.type === 'room') ?? null : null;
  const zone = (zoneId && room?.floorZones?.find((z) => z.id === zoneId)) || null;
  const close = () => useEditorUiStore.getState().setRoomPanelId(null);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (id && !room) close();
  }, [id, room]);

  // Follows the selection: another room retargets, anything else closes.
  const selectedIds = useFloorMapStore((s) => s.selectedShapeIds);
  const prevSelection = useRef(selectedIds);
  const openedAt = useEditorUiStore((s) => s.roomPanelRow?.at ?? null);
  const prevOpenedAt = useRef(openedAt);
  useEffect(() => {
    const changed = prevSelection.current !== selectedIds;
    prevSelection.current = selectedIds;
    // Opened in the same moment the selection changed (a click in the wall view clears it, on the
    // same press or the render after): the opening wins.
    const opened = prevOpenedAt.current !== openedAt || (openedAt !== null && Date.now() - openedAt < 500);
    prevOpenedAt.current = openedAt;
    if (!id || !changed || opened || (selectedIds.length === 1 && selectedIds[0] === id)) return;
    const next = selectedIds.length === 1 ? useFloorMapStore.getState().shapes.find((s) => s.id === selectedIds[0]) : null;
    useEditorUiStore.getState().setRoomPanelId(next?.type === 'room' ? next.id : null);
  }, [id, selectedIds, openedAt]);

  useSidePanel(!!room);
  // The title is the name: a click on it renames the room right there.
  const [editingName, setEditingName] = useState(false);
  useEffect(() => setEditingName(false), [id, zoneId]);
  // A zone just drawn has no floor yet: its material is what you came for. Asked from
  // elsewhere (the ceiling in 3D, the floor strip in the wall view), that row opens.
  const rowRequest = useEditorUiStore((s) => s.roomPanelRow);
  const { openId, toggle } = useOpenRow(
    `${id}:${zoneId}:${rowRequest?.at ?? ''}`,
    zone && !zone.material ? 'floor-material' : (rowRequest?.row ?? null)
  );
  useEffect(() => {
    if (!rowRequest?.row) return;
    const frame = requestAnimationFrame(() =>
      panelRef.current?.querySelector(`[data-testid="row-${rowRequest.row}"]`)?.scrollIntoView({ block: 'nearest' })
    );
    return () => cancelAnimationFrame(frame);
  }, [rowRequest]);

  useEffect(() => {
    if (!id) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // While a zone is being drawn, Escape belongs to the drawing tool.
      if (useFloorMapStore.getState().activeTool === 'floor_zone') return;
      const target = e.target as HTMLElement | null;
      if (target && panelRef.current?.contains(target) && ['INPUT', 'SELECT'].includes(target.tagName)) return;
      e.preventDefault();
      // From a zone, Escape steps back to the room; from the room, it closes.
      const ui = useEditorUiStore.getState();
      if (ui.roomPanelZoneId) {
        // Only a step back: the canvas must not also clear the selection.
        e.stopImmediatePropagation();
        ui.setRoomPanelId(id);
      } else close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [id]);

  if (!room) return null;

  const disabled = !!isReadOnly;
  // The demo has photos to look at but no project of the viewer's own to add them to.
  const photosProjectId = useFloorMapStore.getState().currentProjectId ?? jobsProjectId ?? projectId;
  const update = (updates: Partial<FloorMapShape>) => execute('shape.update', { id: room.id, updates });
  const dbErrorMsg = t('floormap.finish.roomSaveError', 'Ytan sparades på ritningen men inte i rummets detaljer');
  const mirror = (finish: Parameters<typeof saveRoomFinishToDb>[1]) => {
    if (!room.roomId) return;
    void saveRoomFinishToDb(room.roomId, finish).then((ok) => {
      if (!ok) toast.error(dbErrorMsg);
    });
  };
  const mirrorFloor = (floor: Record<string, Json | undefined>) => mirror({ floor });

  // A pick must be visible on the plan, so a hidden "Ytor & färg" turns on.
  const revealSurfaces = () => {
    const store = useFloorMapStore.getState();
    if (!store.projectSettings.hiddenObjectCategories.includes('surface')) return;
    store.toggleObjectCategory('surface');
    toast.info(t('floormap.finish.surfacesShown', '"Ytor & färg" är nu påslaget i Visa, så du ser golv och väggfärg på planen'));
  };

  const roomName = room.name?.trim() || null;
  // A room the editor numbered ("Rum 6") reads in the reader's language, as on the plan.
  const shownName = roomName ? displayRoomName(roomName, t) : null;
  const saveName = (typed: string) => {
    setEditingName(false);
    const name = typed.trim();
    if (!name || name === roomName || name === shownName) return;
    // A name that tells a type ("Badrum") decides the type again; one that does not keeps it (as the naming dialog does).
    update({ name, metadata: { ...room.metadata, roomType: roomTypeAfterRename(room, name), outdoor: undefined } });
    if (!room.roomId || !writesToProject()) return;
    void supabase.from('rooms').update({ name }).eq('id', room.roomId).then(({ error }) => {
      if (error) {
        console.error('Renaming the room row failed:', error);
        toast.error(t('floorDetails.renameSaveError', 'Namnet ändrades på ritningen men inte i rumslistan'));
      }
    });
  };
  const wallChipName = (hex: string | null | undefined) => {
    const chip = wallPaintChip(hex ?? null);
    return chip ? t(chip.labelKey, chip.fallback) : hex ?? null;
  };
  const openZone = (zid: string | null) => useEditorUiStore.getState().setRoomPanelId(room.id, zid);
  const startZone = () => {
    useFloorMapStore.getState().setActiveTool('floor_zone');
    useEditorUiStore.getState().setRoomPanelId(room.id);
  };

  // ── The room's own floor ──────────────────────────────────────────────
  const roomValue: FloorSpecValue = {
    material: room.surfaceLabel ?? null,
    tint: room.surfaceTint ?? null,
    pattern: room.surfacePattern ?? null,
    state: room.floorState ?? null,
    heating: !!room.floorHeating,
    layout: room.floorLayout ?? null,
    paint: room.floorPaint ?? null,
  };
  const roomHandlers = {
    onMaterial: (value: string | null) => {
      // A new material starts from its own standard laying and tone; on an existing floor it is a new floor.
      const state = stateAfterMaterialChange(room.surfaceLabel, value, room.floorState);
      update({ ...floorFinishUpdates(value), floorLayout: null, floorPaint: null, ...(state ? { floorState: state } : {}) });
      if (value) revealSurfaces();
      mirrorFloor({ material: value ?? undefined, specification: undefined, layout: undefined, color_hex: undefined, color_paint: undefined, ...(state ? { state } : {}) });
    },
    onLayout: (patch: FloorLayout) => {
      const layout = { ...(room.floorLayout ?? {}), ...patch };
      update({ floorLayout: layout });
      mirrorFloor({ layout: layout as Json });
    },
    onPaint: (hex: string | null, spec: PaintSpec | null) => {
      if ((room.surfaceTint ?? null) === hex && samePaint(room.floorPaint, spec)) return;
      const tint = hex ?? floorFinishUpdates(room.surfaceLabel ?? null).surfaceTint ?? null;
      update({ surfaceTint: tint, floorPaint: spec });
      revealSurfaces();
      mirrorFloor({ color_hex: hex ?? undefined, color_paint: (spec ?? undefined) as Json | undefined });
    },
    onLaying: (l: { pattern: string; spec: string }) => {
      update({ surfacePattern: l.pattern });
      mirrorFloor({ specification: l.spec });
    },
    onState: (state: FloorState | null) => {
      update({ floorState: state });
      if (state) revealSurfaces();
      mirrorFloor({ state: state ?? undefined });
    },
    onHeating: (on: boolean) => {
      update({ floorHeating: on || undefined });
      if (on) revealSurfaces();
      mirrorFloor({ floor_heating: on || undefined });
    },
  };
  // Hex draws the walls; code + make go to the room's instructions with it.
  const setWallPaint = (hex: string | null, spec: PaintSpec | null) => {
    if ((room.wallSurfaceColor ?? null) === hex && samePaint(room.wallPaint, spec)) return;
    update({ wallSurfaceColor: hex, wallPaint: spec });
    if (hex) revealSurfaces();
    mirror({ wallColor: hex, wallPaint: spec });
  };

  // A pick is the user's: it wins over the name and the fixtures from now on.
  const roomType = roomTypeOf(room, shapes);
  const setRoomType = (type: RoomType) => update({ metadata: { ...room.metadata, roomType: type, outdoor: undefined } });
  const roomTypeSource =
    roomType.from === 'name'
      ? t('roomTypes.fromName', 'gissat ur namnet')
      : roomType.from === 'fixtures'
        ? t('roomTypes.fromFixtures', 'gissat ur det som står i rummet')
        : null;

  // ── One zone ──────────────────────────────────────────────────────────
  const updateZone = (patch: Partial<FloorZone>) => {
    if (!zone) return;
    update({ floorZones: (room.floorZones ?? []).map((z) => (z.id === zone.id ? { ...z, ...patch } : z)) });
  };
  const deleteZone = () => {
    if (!zone) return;
    update({ floorZones: (room.floorZones ?? []).filter((z) => z.id !== zone.id) });
    openZone(null);
    toast.success(t('floorDetails.zone.deleted', 'Zonen togs bort'), {
      action: { label: t('common.undo', 'Ångra'), onClick: () => undo() },
    });
  };
  const zoneValue: FloorSpecValue | null = zone
    ? {
        material: zone.material ?? null,
        tint: zone.tint ?? null,
        pattern: zone.pattern ?? null,
        state: zone.state ?? null,
        heating: !!zone.heating,
        layout: zone.layout ?? null,
        paint: zone.paint ?? null,
      }
    : null;
  const zoneHandlers = {
    onMaterial: (value: string | null) => {
      const look = floorFinishUpdates(value);
      const state = stateAfterMaterialChange(zone?.material, value, zone?.state);
      updateZone({ material: value, tint: look.surfaceTint ?? null, pattern: look.surfacePattern ?? null, layout: null, paint: null, ...(state ? { state } : {}) });
      if (value) revealSurfaces();
    },
    onLayout: (patch: FloorLayout) => updateZone({ layout: { ...(zone?.layout ?? {}), ...patch } }),
    onPaint: (hex: string | null, spec: PaintSpec | null) => {
      if (!zone || ((zone.tint ?? null) === hex && samePaint(zone.paint, spec))) return;
      updateZone({ tint: hex ?? floorFinishUpdates(zone.material ?? null).surfaceTint ?? null, paint: spec });
      revealSurfaces();
    },
    onLaying: (l: { pattern: string }) => updateZone({ pattern: l.pattern }),
    onState: (state: FloorState | null) => {
      updateZone({ state });
      if (state) revealSurfaces();
    },
    onHeating: (on: boolean) => {
      updateZone({ heating: on || undefined });
      if (on) revealSurfaces();
    },
  };

  const zoneTitle = (z: FloorZone) => {
    const material = floorMaterialLabel(z.material);
    return z.label?.trim() || (material ? t(material.key, material.fallback) : t('floorDetails.zone.untitled', 'Zon'));
  };
  // m² inside the rooms (a zone drawn past an outer wall counts only what is floor), per room when it runs on.
  const zoneRooms = (z: FloorZone) => zoneRoomAreas(z, planRooms(shapes, useFloorMapStore.getState().currentPlanId));
  const zoneArea = (z: FloorZone) => {
    const parts = zoneRooms(z);
    const total = parts.length ? parts.reduce((n, p) => n + p.m2, 0) : polygonAreaM2(z.points);
    const unnamed = t('floorDetails.unnamed', 'Rum utan namn');
    return parts.length > 1
      ? `${parts.map((p) => `${p.name || unnamed} ${p.m2.toLocaleString('sv-SE', { maximumFractionDigits: 1 })}`).join(' + ')} = ${m2(total)}`
      : m2(total);
  };
  const zoneSubtitle = (z: FloorZone) =>
    [zoneArea(z), z.state ? t(floorStateOption(z.state)!.labelKey, floorStateOption(z.state)!.fallback) : null, z.heating ? t('floorDetails.heating', 'Golvvärme') : null]
      .filter(Boolean)
      .join(' · ');

  const headerSwatch = zone
    ? { tint: zone.tint ?? null, pattern: (zone.pattern as FloorPatternId) ?? null, material: zone.material ?? null, layout: zone.layout }
    : { tint: room.surfaceTint ?? null, pattern: (room.surfacePattern as FloorPatternId) ?? null, material: room.surfaceLabel ?? null, layout: room.floorLayout };
  const title = zone ? zoneTitle(zone) : shownName ?? t('floorDetails.unnamed', 'Rum utan namn');
  const subtitle = zone
    ? zoneRooms(zone).length > 1
      ? zoneArea(zone)
      : t('floorDetails.zone.inRoom', 'Zon i {{room}}', { room: shownName ?? t('floorDetails.unnamed', 'Rum utan namn') }) + ` · ${zoneArea(zone)}`
    : [room.area ? `${room.metadata?.scaleGuessed ? '≈ ' : ''}${formatSqm(room.area)}` : null, room.floorHeating ? t('floorDetails.heating', 'Golvvärme') : null]
        .filter(Boolean)
        .join(' · ');

  return (
    <aside
      ref={panelRef}
      className={cn(
        'relative z-20 flex min-h-0 w-80 shrink-0 flex-col self-stretch border-l bg-white shadow-xl duration-200 animate-in slide-in-from-right-8 fade-in max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:h-[var(--rf-sheet-h,55dvh)] max-md:rounded-t-xl max-md:border-t max-md:z-[210] max-md:w-auto max-md:border-l-0',
        // On a phone the panel covers the plan: step aside while a zone is drawn.
        drawingZone && 'max-md:hidden'
      )}
      data-testid="room-floor-panel"
      aria-label={t('floorDetails.title', 'Golvdetaljer')}
    >
      {zone && (
        <button
          type="button"
          onClick={() => openZone(null)}
          data-testid="room-floor-zone-back"
          className="flex items-center gap-1.5 border-b px-4 py-2 text-left text-xs text-gray-600 hover:bg-gray-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {shownName ?? t('floorDetails.unnamed', 'Rum utan namn')}
        </button>
      )}
      <PhoneSheetHandle />
      <header className="flex items-start gap-3 border-b px-4 py-3.5">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border bg-gray-50">
          <Swatch {...headerSwatch} />
        </div>
        <div className="min-w-0 flex-1">
          {editingName ? (
            <input
              autoFocus
              defaultValue={shownName ?? ''}
              placeholder={t('floorDetails.namePlaceholder', 'Rummets namn')}
              aria-label={t('floorDetails.rename', 'Byt namn')}
              onFocus={(e) => e.currentTarget.select()}
              onBlur={(e) => saveName(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
                if (e.key === 'Escape') {
                  e.currentTarget.value = shownName ?? '';
                  setEditingName(false);
                }
              }}
              className="-mx-1 w-full rounded border px-1 text-base font-semibold text-gray-900 outline-none focus:border-gray-400"
              data-testid="room-floor-title-input"
            />
          ) : (
            <h3 className={cn('truncate text-base font-semibold', zone || roomName ? 'text-gray-900' : 'text-gray-400')} data-testid="room-floor-title">
              {!zone && !disabled ? (
                <button
                  type="button"
                  onClick={() => setEditingName(true)}
                  title={t('floorDetails.renameHint', 'Klicka för att byta namn')}
                  className="max-w-full truncate rounded text-left hover:underline hover:decoration-gray-300 hover:underline-offset-4"
                  data-testid="room-floor-title-edit"
                >
                  {title}
                </button>
              ) : (
                title
              )}
            </h3>
          )}
          {subtitle && <p className="text-xs text-gray-500">{subtitle}</p>}
        </div>
        <button
          type="button"
          onClick={close}
          aria-label={t('common.close', 'Stäng')}
          data-testid="room-floor-close"
          className="-mr-1.5 flex h-8 w-8 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      {!zone && !disabled && <RoomPhotosSection room={room} />}

      {zone && (
        <p className="border-b bg-gray-50 px-4 py-2.5 text-xs text-gray-600" data-testid="room-floor-zone-what">
          {t('floorDetails.zone.what', 'En zon är en del av rummet med ett eget golv, till exempel klinker vid ytterdörren.')}
          {zone.state === 'newMatching' &&
            ` ${t('floorDetails.zone.whatMatching', 'Här läggs nytt golv som ska se ut som resten av rummet, där en vägg tas bort eller en skada lagas.')}`}
        </p>
      )}
      {/* Keyed so a zone (or the way back to the room) opens scrolled to the top. */}
      <div key={zone?.id ?? 'room'} className="min-h-0 flex-1 overflow-y-auto">
        {zone && zoneValue ? (
          <RowGroup title={t('floorDetails.zone.group', 'Zonen')}>
            <Row
              id="zone-name"
              label={t('floorDetails.zone.nameRow', 'Namn')}
              value={zone.label?.trim() || t('floorDetails.notGiven', 'inte angivet')}
              unset={!zone.label?.trim()}
              open={openId === 'zone-name'}
              onToggle={toggle}
            >
              <TextField
                label=""
                value={zone.label ?? ''}
                placeholder={t('floorDetails.zone.namePlaceholder', 't.ex. Köksdel, Hall vid dörren')}
                onCommit={(v) => updateZone({ label: v || null })}
                disabled={disabled}
              />
            </Row>
            <FloorSpecSections
              value={zoneValue}
              disabled={disabled}
              heatingLabel={t('floorDetails.zone.heatingLabel', 'Golvvärme i zonen')}
              openId={openId}
              onToggle={toggle}
              {...zoneHandlers}
            />
          </RowGroup>
        ) : (
          <>
            <RowGroup
              title={t('floorDetails.floorGroup', 'Golvet')}
              fold={{
                key: 'floor',
                ...(() => {
                  const f = floorSummary(roomValue, t);
                  return { swatch: f.swatch, summary: f.text };
                })(),
                reveal: (!!openId && (openId.startsWith('floor-') || openId === 'room-skirting')) || drawingZone,
              }}
            >
              <FloorSpecSections
                value={roomValue}
                disabled={disabled}
                heatingLabel={t('floorDetails.heatingLabel', 'Golvvärme i rummet')}
                openId={openId}
                onToggle={toggle}
                {...roomHandlers}
              />
              <SkirtingRow room={room} shapes={shapes} disabled={disabled} open={openId === 'room-skirting'} onToggle={toggle} />
              <div data-testid="room-floor-zones">
                <Row
                  id="floor-zones"
                  label={t('floorDetails.zone.row', 'Zoner')}
                  value={
                    room.floorZones?.length
                      ? `${room.floorZones.length} · ${room.floorZones.map(zoneTitle).join(', ')}`
                      : t('floorDetails.zone.none', 'inga')
                  }
                  unset={!room.floorZones?.length}
                  open={openId === 'floor-zones' || drawingZone}
                  onToggle={toggle}
                >
                  {(room.floorZones?.length ?? 0) > 0 && (
                    <ul className="mb-2 space-y-1">
                      {room.floorZones!.map((z) => {
                        const look = zoneLook(z);
                        return (
                          <li key={z.id}>
                            <button
                              type="button"
                              onClick={() => openZone(z.id)}
                              data-testid="room-floor-zone-row"
                              className="flex w-full items-center gap-2.5 rounded-md border px-2.5 py-2 text-left hover:bg-gray-50"
                            >
                              <Swatch tint={z.tint ?? null} pattern={look.pattern} material={z.material} fill={look.fill ?? undefined} />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm text-gray-900">{zoneTitle(z)}</span>
                                <span className="block truncate text-[11px] text-gray-500">{zoneSubtitle(z)}</span>
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {!disabled &&
                    (drawingZone ? (
                      <p className="rounded-md border border-dashed border-primary/50 bg-primary/5 px-2.5 py-2 text-xs text-gray-700" data-testid="room-floor-zone-hint">
                        {t('floorDetails.zone.drawHint', 'Dra en rektangel i rummet, eller klicka hörn för hörn och dubbelklicka för att avsluta. Esc avbryter.')}
                      </p>
                    ) : (
                      <button
                        type="button"
                        onClick={startZone}
                        data-testid="room-floor-add-zone"
                        className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-dashed text-sm text-gray-700 hover:bg-gray-50"
                      >
                        <Plus className="h-4 w-4" />
                        {t('floorDetails.zone.add', 'Rita en zon')}
                      </button>
                    ))}
                  {!room.floorZones?.length && !drawingZone && (
                    <p className="mt-1.5 text-[11px] text-gray-500">{t('floorDetails.zone.help', 'En del av golvet som skiljer sig, t.ex. klinker i köksdelen.')}</p>
                  )}
                </Row>
              </div>
            </RowGroup>

            <CeilingDetails room={room} shapes={shapes} disabled={disabled} openId={openId} onToggle={toggle} />

            <RowGroup
              title={t('floorDetails.roomGroup', 'Rummet')}
              fold={{
                key: 'room',
                swatch: room.wallSurfaceColor ?? null,
                // The closed Rummet: its walls' colour; the room's name above already says what room it is.
                summary: paintLabel(room.wallPaint) ?? wallChipName(room.wallSurfaceColor) ?? t('wallDetails.noPaint', 'ingen vald'),
                reveal: ROOM_GROUP_ROWS.includes(openId ?? ''),
              }}
            >
              <Row
                id="room-wall-paint"
                label={t('floorDetails.wallColorRow', 'Väggfärg')}
                value={paintLabel(room.wallPaint) ?? wallChipName(room.wallSurfaceColor) ?? t('wallDetails.noPaint', 'ingen vald')}
                unset={!room.wallSurfaceColor && !room.wallPaint}
                swatch={room.wallSurfaceColor ?? null}
                open={openId === 'room-wall-paint'}
                onToggle={toggle}
              >
                <PaintPicker
                  hex={room.wallSurfaceColor}
                  spec={room.wallPaint}
                  onHex={(hex) => setWallPaint(hex, room.wallPaint ?? null)}
                  onSpec={(spec) => setWallPaint(room.wallSurfaceColor ?? null, spec)}
                  onPaint={setWallPaint}
                  disabled={disabled}
                  testPrefix="room-wall-paint"
                  expanded
                />
              </Row>
              <InstructionRow
                shape={room}
                open={openId === 'object-instruction'}
                onToggle={toggle}
                placeholder={t('objectDetails.instructionPlaceholderRoom', 'Till den som bygger, t.ex. "Skydda parketten under rivningen"')}
              />
              <RoomTakeoffRow room={room} shapes={shapes} projectId={projectId} open={openId === 'room-takeoff'} onToggle={toggle} />
              {!visitor && <RoomJobsRow projectId={jobsProjectId === undefined ? projectId : jobsProjectId} roomId={room.roomId} open={openId === 'room-jobs'} onToggle={toggle} />}
              <div data-testid="room-type-row">
                <Row
                  id="room-type"
                  label={t('roomTypes.row', 'Rumstyp')}
                  value={
                    roomType.from === 'none'
                      ? t('roomTypes.unknown', 'Annat eller okänt')
                      : [`${roomTypeSource ? '✦ ' : ''}${t(`roomTypes.${roomType.type}`)}`, roomTypeSource].filter(Boolean).join(' · ')
                  }
                  unset={roomType.type === 'other'}
                  open={openId === 'room-type'}
                  onToggle={toggle}
                >
                  <p className="text-xs text-gray-700" data-testid="room-type-counts-as">
                    {t(`roomTypes.countsAs.${roomRules(roomType.type).area}`)}
                  </p>
                  <Choice
                    label={t('roomTypes.pick', 'Vad är det för rum?')}
                    options={ROOM_TYPES.map((v) => ({ value: v, label: t(`roomTypes.${v}`) }))}
                    value={roomType.type}
                    onPick={setRoomType}
                    disabled={disabled}
                    testPrefix="room-type"
                    hint={t('roomTypes.pickHint')}
                  />
                  {roomType.from === 'chosen' && room.metadata?.roomType && !disabled && (
                    <button
                      type="button"
                      onClick={() => update({ metadata: { ...room.metadata, roomType: undefined, outdoor: undefined } })}
                      data-testid="room-type-reguess"
                      className="mt-2 text-[11px] text-gray-500 underline-offset-2 hover:text-gray-800 hover:underline"
                    >
                      ↺ {t('roomTypes.reguess', 'Låt appen gissa igen')}
                    </button>
                  )}
                </Row>
              </div>
              {roomType.type === 'balcony' && (
                <BalconyRailingOffer room={room} shapes={shapes} planId={useFloorMapStore.getState().currentPlanId} disabled={disabled} />
              )}
            </RowGroup>
            {room.roomId && photosProjectId && !standalone && (
              <RoomPhotoStrip projectId={photosProjectId} roomId={room.roomId} canAdd={!disabled && !!projectId} />
            )}
          </>
        )}
      </div>

      <BelongsToRow shape={room} zoneId={zone?.id ?? null} />
      <footer className="flex gap-2 border-t px-4 py-3">
        {zone ? (
          !disabled && (
            <button
              type="button"
              data-testid="room-floor-zone-delete"
              onClick={deleteZone}
              className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md border border-red-200 text-sm text-red-600 hover:bg-red-50"
            >
              <Trash2 className="h-4 w-4" />
              {t('floorDetails.zone.delete', 'Ta bort zonen')}
            </button>
          )
        ) : (
          <>
            {room.roomId && !standalone && (
              <button
                type="button"
                data-testid="room-floor-room-page"
                onClick={() => {
                  // One place for the room's details (avskalningen 31 okt): its page in Rumsbeskrivning,
                  // not a dialog in the planner with a ceiling height of its own.
                  useEditorUiStore.getState().setRoomPanelId(null);
                  navigate(`${location.pathname}?tab=spaceplanner&subtab=rooms&room=${room.roomId}`);
                }}
                className="flex h-9 flex-1 items-center justify-center gap-1 rounded-md border text-sm text-gray-700 hover:bg-gray-50"
              >
                {t('floorDetails.roomPage', 'Rummets sida')}
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
          </>
        )}
      </footer>
    </aside>
  );
}
