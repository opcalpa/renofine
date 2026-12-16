/**
 * Väggdetaljer: double-click a wall (plan, wall view or 3D) and one panel
 * shows its size and, for EACH face, the paint colour and an optional lower
 * band — tiles to 2 050 mm in the kitchen, panel to 1 200 in the hall. The
 * face is named after the room it faces, read from the plan.
 *
 * Every change is one executor step on the wall shape; the wall view and 3D
 * repaint from the same fields.
 */

import { hasShapedTop, heightText, wallTopOf } from '../editor/geometry/wallTop';
import { useEffect, useRef, useState } from 'react';
import { BelongsToRow } from './BelongsToRow';
import { EarlierRow } from './EarlierRow';
import { useTranslation } from 'react-i18next';
import { Eye, X } from 'lucide-react';
import { useFloorMapStore } from '../store';
import type { FloorMapShape, WallSideFinish } from '../types';
import { execute } from '../editor/core/commands';
import { useEditorUiStore } from '../editor/state/uiStore';
import { useSidePanel } from '@/lib/sidePanel';
import { WALL_BAND_MATERIALS, WALL_SIDE_KEYS, type WallSideKey, bandMaterial, faceLengthInRoomMm, faceRooms, roomsBesideWall, sideFinish, sidesPaintLine } from '../editor/geometry/wallSides';
import { wallSideUpdates } from '../utils/wallLook';
import { wallPaintChip } from '../utils/roomFinish';
import { worldToMm } from '../editor/core/units';
import { wallLengthReadout, wallLengthText } from '../editor/geometry/wallLengthReadout';
import { MmField } from './ObjectDetailsPanel';
import { Chips, Choice, Hint, Row, RowGroup, TextField, useOpenRow } from './panelParts';
import { InstructionRow } from './InstructionRow';
import { wallKindOf, wallKindUpdates } from '../utils/wallKind';
import { PaintPicker } from './PaintPicker';
import { paintLabel, type PaintSpec } from '@/lib/paintColour';
import { SiblingOfferBar } from './SiblingOfferBar';
import { PhaseRow } from './PhaseRow';
import { WallCornerRow } from './WallCornerRow';
import { WallSkirtingRow } from './WallSkirtingRow';
import { wallBandOffer, wallHeightOffer, wallPaintOffer, type Compass, type SiblingOffer } from '../utils/siblings';
import { PhoneSheetHandle } from './PhoneSheetHandle';


interface WallDetailsPanelProps {
  isReadOnly?: boolean;
  /** Inside the wall view already: no "Visa väggvy" button. */
  inElevation?: boolean;
}

export function WallDetailsPanel({ isReadOnly, inElevation }: WallDetailsPanelProps) {
  const { t } = useTranslation();
  const id = useEditorUiStore((s) => s.wallDetailsId);
  const viewedSide = useEditorUiStore((s) => s.wallDetailsSide);
  const viewedRoomId = useEditorUiStore((s) => s.wallDetailsRoomId);
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const dimensionReference = useFloorMapStore((s) => s.projectSettings.dimensionReference);
  const wall = id ? shapes.find((s) => s.id === id && s.type === 'wall') ?? null : null;
  const close = () => useEditorUiStore.getState().setWallDetailsId(null);
  const panelRef = useRef<HTMLElement>(null);
  // "Samma i resten av rummet?" after a paint or band change; another wall drops it.
  const [offer, setOffer] = useState<SiblingOffer | null>(null);
  const [paintOutside, setPaintOutside] = useState<ReadonlySet<WallSideKey>>(new Set());
  // The room whose part of a shared face was just changed: Visa väggvy opens towards it (blind review 27 okt).
  const [lastRoomId, setLastRoomId] = useState<string | null>(null);
  useEffect(() => {
    setOffer(null);
    setPaintOutside(new Set());
    setLastRoomId(null);
  }, [id]);

  useEffect(() => {
    if (id && !wall) close();
  }, [id, wall]);

  // Follows the selection: another wall retargets, anything else closes —
  // on a change of selection only, never on the state it opened in.
  const selectedIds = useFloorMapStore((s) => s.selectedShapeIds);
  const prevSelection = useRef(selectedIds);
  useEffect(() => {
    const changed = prevSelection.current !== selectedIds;
    prevSelection.current = selectedIds;
    if (!id || !changed || (selectedIds.length === 1 && selectedIds[0] === id)) return;
    const next = selectedIds.length === 1 ? useFloorMapStore.getState().shapes.find((s) => s.id === selectedIds[0]) : null;
    useEditorUiStore.getState().setWallDetailsId(next?.type === 'wall' ? next.id : null);
  }, [id, selectedIds]);

  useSidePanel(!!wall);
  // From the wall view ("Ange ytskikt"), the paint of the face you look at opens at once.
  const { openId, toggle, setOpenId } = useOpenRow(id, viewedSide ? `wall-${viewedSide}-paint` : null);
  // A click on a corner's grip on the plan opens "Rundat hörn" with that corner picked.
  const cornerRequest = useEditorUiStore((s) => s.wallDetailsCorner);
  useEffect(() => {
    if (cornerRequest) setOpenId('wall-corner');
  }, [cornerRequest, id]);

  useEffect(() => {
    if (!id) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const target = e.target as HTMLElement | null;
      if (target && panelRef.current?.contains(target) && ['INPUT', 'SELECT'].includes(target.tagName)) return;
      e.preventDefault();
      close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [id]);

  if (!wall) return null;

  // From the wall view, the face you were looking at comes first.
  const sideOrder = viewedSide ? [viewedSide, ...WALL_SIDE_KEYS.filter((k) => k !== viewedSide)] : WALL_SIDE_KEYS;

  const disabled = !!isReadOnly;
  // F406: the inside on the side you see it from, and every other figure says what it is.
  const readout = wallLengthReadout(shapes, wall, dimensionReference, viewedRoomId);
  // A length that already names its room needs no "Mot Rum 1" after it.
  const readoutNamesRooms = readout?.kind === 'twoRooms' || readout?.kind === 'part' || (readout?.kind === 'inside' && !!readout.room);
  const lengthText = readout ? wallLengthText(readout, t) : '';
  const rooms = roomsBesideWall(wall, shapes, planId);
  const roomName = (side: WallSideKey) => rooms[side]?.name?.trim() || null;
  const sideTitle = (side: WallSideKey) => {
    const name = roomName(side);
    if (name) return t('wallDetails.towards', 'Mot {{room}}', { room: name });
    if (rooms[side]) return t('wallDetails.towardsUnnamed', 'Mot rum utan namn');
    // A free-standing wall has no room on either side: two "Utsida" read as one heading twice (Cowork varv 5, F512).
    if (!rooms.front && !rooms.back) return side === 'front' ? t('wallDetails.sideOne', 'Ena sidan') : t('wallDetails.sideTwo', 'Andra sidan');
    return t('wallDetails.outside', 'Utsida');
  };
  const update = (updates: Partial<FloorMapShape>) => execute('shape.update', { id: wall.id, updates });
  const colourName = (hex: string | null | undefined, paint: PaintSpec | null | undefined) => {
    const chip = hex ? wallPaintChip(hex) : null;
    return paintLabel(paint) ?? (chip ? t(chip.labelKey, chip.fallback) : hex ?? t('siblings.roomColour', 'rummets färg'));
  };
  const bandName = (l: WallSideFinish['lower']) => {
    const m = l ? bandMaterial(l.material) : null;
    return m && l ? `${t(m.labelKey, m.fallback)} ${l.heightMM.toLocaleString('sv-SE')}` : t('siblings.noBand', 'målat hela vägen');
  };
  /** A face's finish changed; on a face two rooms share, `roomId` is the room whose part it is. */
  const setSide = (side: WallSideKey, patch: Partial<WallSideFinish>, offerKind?: 'paint' | 'band', roomId: string | null = null, key: string = side) => {
    if (roomId) setLastRoomId(roomId);
    update(wallSideUpdates(wall, side, patch, roomId));
    if (!offerKind) return;
    const store = useFloorMapStore.getState();
    const fresh = store.shapes.find((x) => x.id === wall.id);
    if (!fresh) return;
    const input = {
      wall: fresh,
      side,
      roomId,
      anchorKey: key,
      shapes: store.shapes,
      planId: store.currentPlanId,
      worldToMm,
      faceName,
      colourName,
      bandName,
    };
    setOffer(offerKind === 'paint' ? wallPaintOffer(input) : wallBandOffer(input));
  };

  const faceName = (compass: Compass, mm: number) =>
    `${t(`siblings.face.${compass}`, { north: 'Norra väggen', south: 'Södra väggen', east: 'Östra väggen', west: 'Västra väggen' }[compass])} · ${mm.toLocaleString('sv-SE')} mm`;
  // Height is the wall's, not a face's: ask about the room you look from, else the one with a name.
  const offerHeight = () => {
    const store = useFloorMapStore.getState();
    const fresh = store.shapes.find((x) => x.id === wall.id);
    if (!fresh) return;
    const side: WallSideKey = viewedSide ?? (rooms.front ? 'front' : 'back');
    setOffer(wallHeightOffer({ wall: fresh, side, shapes: store.shapes, planId: store.currentPlanId, worldToMm, faceName }));
  };

  // A face two rooms share (the bar of a T) is a group per room, the one you look from first.
  const faces = sideOrder.flatMap((side) => {
    const parts = faceRooms(wall, side, shapes, planId);
    if (parts.length < 2) return [{ side, key: side as string, room: rooms[side], roomId: null as string | null, first: true }];
    const mine = viewedSide === side && viewedRoomId ? parts.filter((p) => p.room.id === viewedRoomId) : [];
    return [...mine, ...parts.filter((p) => !mine.includes(p))].map((p, i) => ({ side, key: `${side}-${parts.indexOf(p) + 1}`, room: p.room as FloorMapShape | null, roomId: p.room.id as string | null, first: i === 0 }));
  });
  // Every room the wall faces, the parts of a shared face too ("mellan Badrum och WC").
  const between = [...new Set(faces.map((f) => f.room?.name?.trim()).filter(Boolean))] as string[];
  const subtitle =
    between.length >= 2
      ? t('wallDetails.between', 'mellan {{a}} och {{b}}', { a: between.slice(0, -1).join(', '), b: between[between.length - 1] })
      : between.length === 1
        ? t('wallDetails.towards', 'Mot {{room}}', { room: between[0] })
        : '';

  return (
    <aside
      ref={panelRef}
      className="relative z-20 flex min-h-0 w-80 shrink-0 flex-col self-stretch border-l bg-white shadow-xl duration-200 animate-in slide-in-from-right-8 fade-in max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:h-[var(--rf-sheet-h,55dvh)] max-md:rounded-t-xl max-md:border-t max-md:z-[210] max-md:w-auto max-md:border-l-0"
      data-testid="wall-details-panel"
      aria-label={t('wallDetails.title', 'Väggdetaljer')}
    >
      <PhoneSheetHandle />
      <header className="flex items-start gap-3 border-b px-4 py-3.5">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border bg-gray-50">
          <span className="block h-7 w-2 rounded-sm bg-gray-700" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-semibold text-gray-900">{t('wallDetails.wall', 'Vägg')}</h3>
          <p className="truncate text-xs text-gray-500">
            <span data-testid="wall-details-length">{lengthText}</span>
            {subtitle && !readoutNamesRooms && ` · ${subtitle}`}
          </p>
        </div>
        <button
          type="button"
          onClick={close}
          aria-label={t('common.close', 'Stäng')}
          data-testid="wall-details-close"
          className="-mr-1.5 flex h-8 w-8 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="border-b">
          <Row
            id="wall-size"
            label={t('objectDetails.size', 'Mått')}
            value={
              hasShapedTop(wall)
                ? `${(wall.thicknessMM ?? 150).toLocaleString('sv-SE')} mm · ${heightText(wallTopOf(wall))}`
                : `${(wall.thicknessMM ?? 150).toLocaleString('sv-SE')} × ${(wall.heightMM ?? 2400).toLocaleString('sv-SE')} mm`
            }
            open={openId === 'wall-size'}
            onToggle={toggle}
          >
            <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
              <MmField
                label={t('wallDetails.thickness', 'Tjocklek')}
                value={wall.thicknessMM ?? 150}
                min={30}
                disabled={disabled}
                testId="wall-details-thickness"
                onCommit={(mm) => execute('wall.setThickness', { ids: [wall.id], thicknessMM: mm })}
              />
              <MmField
                label={t('objectDetails.height', 'Höjd')}
                value={wall.heightMM ?? 2400}
                min={300}
                disabled={disabled}
                testId="wall-details-height"
                onCommit={(mm) => {
                  execute('wall.setHeight', { ids: [wall.id], heightMM: mm });
                  offerHeight();
                }}
              />
            </div>
            {/* The top: a height at each end (sloping) and a radius in each top corner, also dragged in 3D (beslut 3 dec). */}
            <p className="mb-1.5 mt-3 text-[11px] font-medium uppercase tracking-wide text-gray-400">{t('floormap.wallTop.top', 'Överkant')}</p>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
              {(
                [
                  ['start', 'floormap.wallTop.startHeight', 'Höjd vid början', 100],
                  ['end', 'floormap.wallTop.endHeight', 'Höjd vid slutet', 100],
                  ['startRadius', 'floormap.wallTop.startRadius', 'Rundat hörn vid början', 0],
                  ['endRadius', 'floormap.wallTop.endRadius', 'Rundat hörn vid slutet', 0],
                ] as const
              ).map(([key, labelKey, fallback, min]) => (
                <MmField
                  key={key}
                  label={t(labelKey, fallback)}
                  value={Math.round(wallTopOf(wall)[key])}
                  min={min}
                  disabled={disabled}
                  testId={`wall-details-top-${key}`}
                  onCommit={(mm) => execute('wall.setTop', { id: wall.id, top: { [key]: mm } })}
                />
              ))}
            </div>
            {offer?.anchor === 'height' && <SiblingOfferBar key={offer.questionKey + offer.targets.length} offer={offer} onDone={() => setOffer(null)} />}
          </Row>
          <WallCornerRow wall={wall} disabled={disabled} open={openId === 'wall-corner'} onToggle={toggle} />
        </div>

        {/* A railing has no surfaces to paint or tile. */}
        {wallKindOf(wall) !== 'railing' && wallKindOf(wall) !== 'boundary' && faces.map(({ side, key, room, roomId, first }) => {
          const finish = sideFinish(wall, side, roomId);
          const inherited = !finish?.color ? room?.wallSurfaceColor ?? null : null;
          const inheritedChip = wallPaintChip(inherited);
          const inheritedName = inherited
            ? paintLabel(room?.wallPaint) ?? (inheritedChip ? t(inheritedChip.labelKey, inheritedChip.fallback) : inherited)
            : null;
          const lower = finish?.lower ?? null;
          const preset = lower ? bandMaterial(lower.material) : null;
          const bandHex = lower ? lower.color ?? preset?.color ?? null : null;
          const bandChip = wallPaintChip(bandHex);
          const ownPaint = finish?.color || finish?.paint;
          // A side no room lies beside says so, and offers paint only when asked (Carl 11 okt: "vad är utsida?").
          const outsideClosed = !room && !ownPaint && !lower && !paintOutside.has(side);
          const viewed = viewedSide === side && (!roomId || !viewedRoomId || roomId === viewedRoomId);
          const title = roomId ? (room?.name?.trim() ? t('wallDetails.towards', 'Mot {{room}}', { room: room.name.trim() }) : t('wallDetails.towardsUnnamed', 'Mot rum utan namn')) : sideTitle(side);
          // One of several rooms along the face: its part, what the tape gives in that room (beslut 4 nov § 3).
          const partMm = roomId && room ? faceLengthInRoomMm(wall, side, room) : null;
          const paintValue = ownPaint
            ? colourName(finish?.color, finish?.paint)
            : inheritedName
              ? t('wallDetails.inherited', 'rummets: {{color}}', { color: inheritedName })
              : t('wallDetails.noPaint', 'ingen vald');
          const bandValue =
            lower && preset
              ? [
                  t('wallDetails.bandValue', '{{material}} till {{height}}', {
                    material: t(preset.labelKey, preset.fallback),
                    height: lower.heightMM.toLocaleString('sv-SE'),
                  }),
                  bandChip ? t(bandChip.labelKey, bandChip.fallback).toLowerCase() : null,
                ]
                  .filter(Boolean)
                  .join(' · ')
              : t('siblings.noBand', 'målat hela vägen');
          return (
            <RowGroup
              key={key}
              testId={`wall-side-${key}`}
              title={
                <>
                  {title}
                  {partMm !== null && (
                    <span className="ml-1.5 normal-case tracking-normal text-gray-500" data-testid={`wall-side-part-${key}`}>
                      {t('wallDetails.partInRoom', '{{mm}} mm i det här rummet', { mm: partMm.toLocaleString('sv-SE') })}
                    </span>
                  )}
                  {viewed && (
                    <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-px text-[10px] font-medium normal-case tracking-normal text-amber-800" data-testid="wall-side-viewed">
                      {t('wallDetails.viewedSide', 'den du ser')}
                    </span>
                  )}
                </>
              }
            >
              {outsideClosed ? (
                <div className="px-4 py-2.5" data-testid={`wall-side-${key}-outside`}>
                  <p className="flex items-center gap-1 text-xs text-gray-400">
                    {t('wallDetails.outsideShort', 'Hör inte till något rum')}
                    <Hint
                      text={t('wallDetails.outsideHint', 'Hör inte till något rum: en yttervägg, ett trapphus eller grannen. Sidan får ingen färg av något rum.')}
                      testId={`wall-side-${key}-outside-hint`}
                    />
                  </p>
                  {!disabled && (
                    <button
                      type="button"
                      className="mt-1.5 text-xs text-gray-600 underline hover:text-gray-900"
                      onClick={() => setPaintOutside((prev) => new Set(prev).add(side))}
                      data-testid={`wall-side-${key}-paint-anyway`}
                    >
                      {t('wallDetails.paintAnyway', 'Måla den ändå (balkong, förråd)')}
                    </button>
                  )}
                </div>
              ) : (
                <>
              <Row
                id={`wall-${key}-paint`}
                label={lower ? t('wallDetails.paintAbove', 'Färg ovanför') : t('wallDetails.paint', 'Färg')}
                value={paintValue}
                unset={!ownPaint}
                swatch={finish?.color ?? inherited ?? null}
                open={openId === `wall-${key}-paint`}
                onToggle={toggle}
              >
                <PaintPicker
                  hex={finish?.color}
                  spec={finish?.paint}
                  inheritedHex={inherited}
                  onHex={(hex) => setSide(side, { color: hex }, 'paint', roomId, key)}
                  onSpec={(paint) => setSide(side, { paint }, 'paint', roomId, key)}
                  onPaint={(hex, paint) => setSide(side, { color: hex, paint }, 'paint', roomId, key)}
                  disabled={disabled}
                  testPrefix={`wall-${key}-paint`}
                  expanded
                />
                {offer?.anchor === `paint:${key}` && <SiblingOfferBar key={offer.questionKey + offer.targets.length} offer={offer} onDone={() => setOffer(null)} />}
              </Row>
              <Row
                id={`wall-${key}-band`}
                label={t('wallDetails.lowerBand', 'Nedre del')}
                value={bandValue}
                unset={!lower}
                swatch={bandHex}
                open={openId === `wall-${key}-band`}
                onToggle={toggle}
              >
                <div className="flex gap-2">
                  <select
                    value={lower?.material ?? ''}
                    disabled={disabled}
                    data-testid={`wall-${key}-band`}
                    onKeyDown={(e) => e.stopPropagation()}
                    onChange={(e) => {
                      const m = bandMaterial(e.target.value);
                      setSide(side, { lower: m ? { material: m.value, heightMM: lower?.heightMM ?? m.heightMM, color: lower?.color ?? null } : null }, 'band', roomId, key);
                    }}
                    className="h-9 min-w-0 flex-1 rounded-md border bg-white px-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:bg-gray-50"
                  >
                    <option value="">{t('wallDetails.band.none', 'Ingen · målat hela vägen')}</option>
                    {WALL_BAND_MATERIALS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {t(m.labelKey, m.fallback)}
                      </option>
                    ))}
                  </select>
                  {lower && (
                    <div className="w-24 shrink-0">
                      <MmField
                        label=""
                        value={lower.heightMM}
                        min={100}
                        disabled={disabled}
                        testId={`wall-${key}-band-height`}
                        onCommit={(mm) => setSide(side, { lower: { ...lower, heightMM: mm } }, 'band', roomId, key)}
                      />
                    </div>
                  )}
                </div>
                {lower && preset && (
                  <div className="mt-3">
                    <p className="mb-1.5 text-[11px] text-gray-500">
                      {t('wallDetails.bandColor', '{{material}}, kulör', { material: t(preset.labelKey, preset.fallback) })}
                    </p>
                    <Chips value={lower.color ?? preset.color} onPick={(hex) => setSide(side, { lower: { ...lower, color: hex } }, 'band', roomId, key)} disabled={disabled} testPrefix={`wall-${key}-band-color`} />
                  </div>
                )}
                {offer?.anchor === `band:${key}` && <SiblingOfferBar key={offer.questionKey + offer.targets.length} offer={offer} onDone={() => setOffer(null)} />}
              </Row>
                </>
              )}
              {/* Also on a face the plan reads as another room's: the skirting is found by the room's own outline. Once per face. */}
              {first && <WallSkirtingRow
                wall={wall}
                side={side}
                room={room}
                shapes={shapes}
                disabled={disabled}
                open={openId === `wall-${key}-skirting`}
                onToggle={toggle}
                onNoSkirting={(none) => setSide(side, { noSkirting: none || undefined })}
              />}
            </RowGroup>
          );
        })}

        <RowGroup title={t('wallDetails.theWall', 'Väggen')}>
          <Row
            id="wall-construction"
            label={t('wallDetails.constructionRow', 'Konstruktion')}
            value={[wall.material, wall.treatment].filter(Boolean).join(' · ') || t('wallDetails.notGiven', 'inte angivet')}
            unset={!wall.material && !wall.treatment}
            open={openId === 'wall-construction'}
            onToggle={toggle}
          >
            <Choice
              label={t('wallDetails.kind', 'Sort')}
              options={[
                { value: 'wall', label: t('wallDetails.kindSolid', 'Vägg') },
                { value: 'glass', label: t('wallDetails.kindGlass', 'Glasvägg') },
                { value: 'railing', label: t('wallDetails.kindRailing', 'Räcke') },
                { value: 'boundary', label: t('wallDetails.kindBoundary', 'Rumsgräns') },
                { value: 'partition', label: t('wallDetails.kindPartition', 'Skiljevägg') },
              ]}
              value={wallKindOf(wall)}
              onPick={(v) => update(wallKindUpdates(wall, v))}
              disabled={disabled}
              testPrefix="wall-kind"
              hint={
                wallKindOf(wall) === 'boundary'
                  ? t('wallDetails.boundaryHint', 'Ingen vägg, bara var två rum möts: den skiljer ytorna åt men har ingen tjocklek, höjd eller yta.')
                  : wallKindOf(wall) === 'partition'
                    ? t('wallDetails.partitionHint', 'En duschvägg eller halvvägg: den står i rummet men delar det inte, så rummet förblir ett.')
                    : wallKindOf(wall) === 'railing'
                      ? t('wallDetails.railingHint', 'Ett räcke på 1,1 m. Räknas i meter, inte som väggyta, och får inga fönster eller dörrar.')
                      : undefined
              }
            />
            <div className="mt-3 space-y-2">
              <TextField label={t('elevation.wallMaterial', 'Material')} value={wall.material ?? ''} placeholder={t('elevation.wallMaterialPlaceholder', 'Gips, betong…')} disabled={disabled} onCommit={(v) => update({ material: v || undefined })} />
              <TextField label={t('elevation.wallTreatment', 'Behandling')} value={wall.treatment ?? ''} placeholder={t('elevation.wallTreatmentPlaceholder', 'Målad, tapetserad…')} disabled={disabled} onCommit={(v) => update({ treatment: v || undefined })} />
              {wall.treatmentColor && wall.treatmentColor !== sidesPaintLine(wall.sides) && (
                <p className="text-[11px] text-gray-500" data-testid="wall-legacy-colour-code">
                  {t('wallDetails.legacyCode', 'Färgkod sedan tidigare: {{code}}. Lägg den på väggsidan ovan.', { code: wall.treatmentColor })}
                </p>
              )}
            </div>
          </Row>
          <InstructionRow
            shape={wall}
            open={openId === 'object-instruction'}
            onToggle={toggle}
            placeholder={t('objectDetails.instructionPlaceholderWall', 'Till den som bygger, t.ex. "Rivs först när elen är flyttad"')}
          />
          <PhaseRow shapes={[wall]} disabled={disabled} open={openId === 'phase'} onToggle={toggle} />
          <EarlierRow shape={wall} open={openId === 'earlier'} onToggle={toggle} />
        </RowGroup>
      </div>

      <BelongsToRow shape={wall} />
      {!inElevation && (rooms.front || rooms.back) && (
        <footer className="border-t px-4 py-3">
          <button
            type="button"
            data-testid="wall-details-show-elevation"
            onClick={() => {
              const along = faces.map((f) => f.room?.id).filter(Boolean) as string[];
              const roomId = (lastRoomId && along.includes(lastRoomId) ? lastRoomId : null) ?? rooms.front?.id ?? rooms.back!.id;
              useEditorUiStore.getState().setElevationRequest({ roomShapeId: roomId, wallId: wall.id });
            }}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md border text-sm text-gray-700 hover:bg-gray-50"
          >
            <Eye className="h-4 w-4" />
            {t('floormap.showWallView', 'Visa väggvy')}
          </button>
        </footer>
      )}
    </aside>
  );
}

