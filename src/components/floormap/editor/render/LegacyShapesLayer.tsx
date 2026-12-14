/**
 * Read-mostly rendering of non-wall shapes in the v2 editor (phase 1).
 *
 * Rooms, basic shapes, lines, text, images and library objects render as
 * clean simplified marks so an existing plan is fully visible while the new
 * tool system matures. Interactive editing of these types migrates in later
 * phases; selection and rigid move already work via the shape `name` id.
 */

import React from 'react';
import { Line, Rect, Circle, Text, Image as KonvaImage, Group } from 'react-konva';
import { usePlanPhasing } from '../phaseState';
import { PHASE_STYLE } from '../phase';
import useImage from 'use-image';
import { useTranslation } from 'react-i18next';
import { floorLook, HEATING_STROKE } from '../../utils/floorLegend';
import { zoneLabelPoint, zoneLook } from '../../utils/floorZones';
import { floorMaterialLabel } from '../../utils/roomFinish';
import { roomTypeOf } from '../../utils/roomType';
import { roomRules } from '../../utils/roomRules';
import { OBJECT_STYLE } from '../../objectLibrary/grammar/objectStyle';
import { roomGap, type RoomGap } from '../geometry/roomGaps';
import { useEditorUiStore } from '../state/uiStore';
import { insetPolygon } from '../geometry/insetPolygon';
import { mmToWorld } from '../core/units';
import { floorPieces } from '../../canvas/utils/floorPattern';
import { FloorPatternShape } from './FloorPatternShape';
import {
  FloorMapShape,
  FloorZone,
  LineCoordinates,
  RectangleCoordinates,
  CircleCoordinates,
  PolygonCoordinates,
  SymbolCoordinates,
  TextCoordinates,
} from '../../types';
import { useFileUrl } from '@/lib/fileUrl';
import { effectiveImageSize } from './imageSize';
import { formatSqm } from '@/components/floormap/utils/units';
import { roomLabelText, type RoomLabelPlacement } from './roomLabels';
import { ROOM_LABEL_FONT_PX, roomLabelFit, roomLabelLinePx } from '../geometry/roomLabel';
import { surfaceTokens } from './surfaceTokens';
import { washRoomColor } from './roomTone';

interface LegacyShapesLayerProps {
  shapes: FloorMapShape[];
  /** Read-only (the worker's link, the landing stage): a gap in the walls is the drawer's to fix, not the reader's. */
  isReadOnly?: boolean;
  planId: string | null;
  selectedIds: string[];
  zoom: number;
  /** Whether room labels include the computed area (view setting). */
  showAreaLabels?: boolean;
  /** Whether floor-finish tints render on rooms ("Golvets färg"). */
  showSurfaces?: boolean;
  /** Whether floor-finish patterns (herringbone etc.) render on rooms, with or without the tint. */
  showPatterns?: boolean;
  /** Floor zones ("Golvzoner") and the heated-floor marks ("Golvvärme"). */
  showZones?: boolean;
  showHeating?: boolean;
  /** Each room's name and where it sits, shared with the wall layer's dimensions. */
  roomLabels?: Map<string, RoomLabelPlacement>;
}

/**
 * A room in plan, in two parts: its floor (tint + scale-true pattern) and its
 * marks (heating, name). Every room's floor is drawn first, then the floor
 * zones over all of them, then the marks — so a zone runs on from one room
 * into the next without covering either room's name.
 */
const RoomMark: React.FC<{
  part: 'floor' | 'marks';
  shape: FloorMapShape;
  isSelected: boolean;
  zoom: number;
  showAreaLabels: boolean;
  showSurfaces: boolean;
  showPatterns: boolean;
  showHeating: boolean;
  /** The gap that keeps this room from following its walls. */
  gap: RoomGap | null;
  placement?: RoomLabelPlacement;
}> = ({ part, shape, isSelected, zoom, showAreaLabels, showSurfaces, showPatterns, showHeating, gap, placement }) => {
  const { t } = useTranslation();
  const c = shape.coordinates as PolygonCoordinates;
  const look = floorLook(shape);
  const pattern = showPatterns ? floorPieces(look.pattern, shape.surfaceLabel, shape.floorLayout) : null;
  if (!c?.points?.length) return null;
  const flat = c.points.flatMap((p) => [p.x, p.y]);
  const cx = placement?.anchor.x ?? c.points.reduce((sum, p) => sum + p.x, 0) / c.points.length;
  const cy = placement?.anchor.y ?? c.points.reduce((sum, p) => sum + p.y, 0) / c.points.length;
  const strokeWidth = Math.max(0.75, (shape.strokeWidth ?? 1.5) / zoom);
  // A balcony is no living space and must not look like one: no floor colour
  // unless one is chosen, a grey dashed hairline, a grey label on one line.
  const outdoor = roomRules(roomTypeOf(shape).type).area === 'outdoor';
  const chosenFloor = showSurfaces ? look.fill ?? washRoomColor(shape.surfaceTint) : null;
  // A guessed scale gives a guessed area: say so with "≈".
  const area = shape.area && showAreaLabels ? `${shape.metadata?.scaleGuessed ? '≈ ' : ''}${formatSqm(shape.area)}` : null;
  const label = placement?.label ?? roomLabelText(shape, showAreaLabels, t);
  // The name is centred on its spot, both ways; the lines under it hang from its top.
  const top = cy - (label ? label.split('\n').length * ROOM_LABEL_FONT_PX : 0) / 2 / zoom;
  // A narrow room letters its name smaller, or along its length (roomLabelFit).
  const fit = roomLabelFit(label, zoom, placement?.span);
  const labelPx = ROOM_LABEL_FONT_PX * fit.scale;
  if (part === 'floor') {
    return (
      <Group>
        <Line
          name={shape.id}
          points={flat}
          closed
          // Hidden in Lager: no floor at all, not the room's own colour either (blind review 22 okt).
          fill={outdoor || shape.metadata?.floorHidden ? chosenFloor || 'transparent' : chosenFloor || washRoomColor(shape.color) || 'rgba(96, 165, 250, 0.10)'}
          stroke={isSelected ? SELECT_COLOR : outdoor ? OBJECT_STYLE.hiddenInk : shape.strokeColor || '#93c5fd'}
          strokeWidth={outdoor && !isSelected ? OBJECT_STYLE.linePx.hair / zoom : strokeWidth}
          // The walls are drawn over the room, so the dash only shows where an
          // edge has no wall: an open side, not a wall that went missing.
          dash={isSelected ? undefined : [6 / zoom, 4 / zoom]}
          perfectDrawEnabled={false}
        />
        {pattern && <FloorPatternShape points={c.points} pattern={pattern} zoom={zoom} opacity={look.patternOpacity} />}
      </Group>
    );
  }
  return (
    <Group>
      {/* A zone over the room would hide its selected edge: draw it again on top. */}
      {isSelected && <Line points={flat} closed stroke={SELECT_COLOR} strokeWidth={strokeWidth} listening={false} perfectDrawEnabled={false} />}
      {showHeating && shape.floorHeating && (
        <>
          <Line
            // Inside the room, clear of the walls drawn over its edge.
            points={insetPolygon(c.points, mmToWorld(HEATING_INSET_MM)).flatMap((p) => [p.x, p.y])}
            closed
            stroke={HEATING_STROKE}
            strokeWidth={2 / zoom}
            dash={[8 / zoom, 5 / zoom]}
            listening={false}
            perfectDrawEnabled={false}
          />
          <Text
            x={cx}
            y={top + (shape.name ? (shape.area && showAreaLabels ? 34 : 19) : 0) / zoom}
            width={160 / zoom}
            offsetX={80 / zoom}
            text={t('floorDetails.heating', 'Golvvärme').toUpperCase()}
            fontSize={10 / zoom}
            fontStyle="bold"
            fill={HEATING_STROKE}
            align="center"
            listening={false}
            perfectDrawEnabled={false}
          />
        </>
      )}
      {shape.name && (
        <Text
          x={cx}
          y={cy}
          text={label}
          fontSize={labelPx / zoom}
          fill={shape.metadata?.scaleGuessed || outdoor ? '#6b7280' : '#1f2937'}
          align="center"
          offsetX={(Math.max(...label.split('\n').map((l) => roomLabelLinePx(l, labelPx)))) / 2 / zoom}
          offsetY={(label.split('\n').length * labelPx) / 2 / zoom}
          rotation={fit.vertical ? -90 : 0}
          // The name is the room's grip: a drag on the floor draws a marquee.
          name={`roomlabel:${shape.id}`}
          onMouseEnter={(e) => {
            const container = e.target.getStage()?.container();
            if (!container) return;
            container.style.cursor = 'move';
            container.title = t('floormap.dragNameToMove', 'Dra i namnet för att flytta rummet');
          }}
          onMouseLeave={(e) => {
            const container = e.target.getStage()?.container();
            if (!container) return;
            container.style.cursor = '';
            container.title = '';
          }}
          perfectDrawEnabled={false}
        />
      )}
      {/* Says why the room stands still while walls move, and, selected, where the gap is. */}
      {((gap && shape.name && shape.roomId) || shape.metadata?.manualShape) && (
        <Text
          x={cx}
          y={top + ((area && !outdoor ? 34 : 19) / zoom)}
          width={200 / zoom}
          offsetX={100 / zoom}
          text={shape.metadata?.manualShape
            ? t('floormap.roomGap.manualLabel', 'egen form, följer inte väggarna')
            : gap?.bridged
              ? t('floormap.roomGap.bridgedLabel', 'glapp i väggarna')
              : t('floormap.roomGap.label', 'följer inte väggarna')}
          fontSize={10 / zoom}
          fill={shape.metadata?.manualShape ? '#6b7280' : '#b91c1c'}
          align="center"
          listening={false}
          perfectDrawEnabled={false}
        />
      )}
      {gap && isSelected && (
        <>
          {gap.ends.length === 2 && (
            <Line
              name={`roomgap:${shape.id}`}
              points={[gap.ends[0].x, gap.ends[0].y, gap.ends[1].x, gap.ends[1].y]}
              stroke="#dc2626"
              strokeWidth={1.5 / zoom}
              dash={[4 / zoom, 3 / zoom]}
              hitStrokeWidth={12 / zoom}
              onMouseEnter={(e) => {
                const container = e.target.getStage()?.container();
                if (!container) return;
                container.style.cursor = 'pointer';
                container.title = gap.close
                  ? t('floormap.roomGap.closeHint', 'Väggänden vid den röda punkten flyttas till nästa vägg, så sluter väggarna rummet.')
                  : t('floormap.roomGap.boundaryHint', 'En rumsgräns, ingen vägg, läggs över glappet så att rummet sluts och följer väggarna.');
              }}
              onMouseLeave={(e) => {
                const container = e.target.getStage()?.container();
                if (!container) return;
                container.style.cursor = '';
                container.title = '';
              }}
              perfectDrawEnabled={false}
            />
          )}
          {gap.ends.map((p, i) => (
            <Circle key={i} name="room-gap-end" x={p.x} y={p.y} radius={5 / zoom} fill="#dc2626" stroke="#ffffff" strokeWidth={1.5 / zoom} listening={false} perfectDrawEnabled={false} />
          ))}
        </>
      )}
    </Group>
  );
};

/**
 * Every floor zone on the plan, clipped to the rooms together rather than to
 * the room that holds it: a zone runs on into the next room, and where the
 * same floor continues no line is drawn.
 */
const PlanZones: React.FC<{ rooms: FloorMapShape[]; zoom: number; showSurfaces: boolean; showPatterns: boolean; showHeating: boolean }> = ({
  rooms,
  zoom,
  showSurfaces,
  showPatterns,
  showHeating,
}) => {
  // Two primitives, not one object: a fresh object per read makes React re-render forever while Golvdetaljer is open.
  const activeRoomId = useEditorUiStore((s) => s.roomPanelId);
  const activeZoneId = useEditorUiStore((s) => s.roomPanelZoneId);
  if (!rooms.some((r) => r.floorZones?.length)) return null;
  return (
    <Group
      listening={false}
      clipFunc={(ctx) => {
        ctx.beginPath();
        for (const room of rooms) {
          const pts = (room.coordinates as PolygonCoordinates)?.points ?? [];
          pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
          ctx.closePath();
        }
      }}
    >
      {rooms.flatMap((room) =>
        // Hidden in Lager: the room's whole floor, or one zone (layer-hierarchy-and-object-lineage).
        (room.metadata?.floorHidden ? [] : (room.floorZones ?? []).filter((z) => !z.hidden)).map((zone) => (
          <ZoneMark
            key={zone.id}
            zone={zone}
            labelAt={zoneLabelPoint(zone, rooms)}
            zoom={zoom}
            active={activeRoomId === room.id && activeZoneId === zone.id}
            showSurfaces={showSurfaces}
            showPatterns={showPatterns}
            showHeating={showHeating}
          />
        ))
      )}
    </Group>
  );
};

/** A floor zone: its own floor look, a dashed edge, heating and a small label. */
const ZoneMark: React.FC<{
  zone: FloorZone;
  labelAt: { x: number; y: number };
  zoom: number;
  active: boolean;
  showSurfaces: boolean;
  showPatterns: boolean;
  showHeating: boolean;
}> = ({ zone, labelAt, zoom, active, showSurfaces, showPatterns, showHeating }) => {
  const { t } = useTranslation();
  const look = zoneLook(zone);
  const pattern = showPatterns ? floorPieces(look.pattern, zone.material, zone.layout) : null;
  if (zone.points.length < 3) return null;
  const flat = zone.points.flatMap((p) => [p.x, p.y]);
  const center = labelAt;
  const material = floorMaterialLabel(zone.material);
  const label = zone.label?.trim() || (material ? t(material.key, material.fallback) : null);
  const fill = showSurfaces ? look.fill ?? washRoomColor(zone.tint) ?? null : null;
  // The name only where it fits: a 300 mm patch strip with a sentence across
  // it reads as clutter; the legend and the panel carry the name anyway.
  // Mean width (2 × area / edge length), so a thin frame round a corridor counts as thin.
  const xs = zone.points.map((p) => p.x);
  const boxW = (Math.max(...xs) - Math.min(...xs)) * zoom;
  const textW = Math.min(160, boxW - 12);
  const showLabel = !!label && textW >= 80 && meanWidth(zone.points) * zoom >= 34;
  return (
    <>
      {/* An opaque base so the room's own floor does not show through. */}
      <Line points={flat} closed fill={fill ?? '#ffffff'} opacity={fill ? 1 : 0.55} listening={false} perfectDrawEnabled={false} />
      {pattern && <FloorPatternShape points={zone.points} pattern={pattern} zoom={zoom} opacity={look.patternOpacity} />}
      {showHeating && zone.heating && (
        <Line
          points={insetPolygon(zone.points, mmToWorld(ZONE_HEATING_INSET_MM)).flatMap((p) => [p.x, p.y])}
          closed
          stroke={HEATING_STROKE}
          strokeWidth={2 / zoom}
          dash={[8 / zoom, 5 / zoom]}
          listening={false} perfectDrawEnabled={false}
        />
      )}
      <Line
        points={flat}
        closed
        stroke={active ? SELECT_COLOR : ZONE_STROKE}
        strokeWidth={(active ? 2.5 : 1.25) / zoom}
        dash={[6 / zoom, 4 / zoom]}
        listening={false} perfectDrawEnabled={false}
      />
      {showLabel && (
        <Text
          x={center.x}
          y={center.y}
          width={textW / zoom}
          height={28 / zoom}
          ellipsis
          offsetX={textW / 2 / zoom}
          offsetY={6 / zoom}
          text={label}
          fontSize={11 / zoom}
          fontStyle="italic"
          fill="#334155"
          align="center"
          listening={false} perfectDrawEnabled={false}
        />
      )}
    </>
  );
};

function meanWidth(points: { x: number; y: number }[]): number {
  let area = 0, edge = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    area += p.x * q.y - q.x * p.y;
    edge += Math.hypot(q.x - p.x, q.y - p.y);
  });
  return edge ? Math.abs(area) / edge : 0;
}

const ZONE_STROKE = '#475569';
const ZONE_HEATING_INSET_MM = 80;
const SELECT_COLOR = '#2563eb';
/** Half a typical wall plus a margin: the heating zone's dashed edge sits inside the room. */
const HEATING_INSET_MM = 160;

const BackgroundImage: React.FC<{ shape: FloorMapShape; isSelected: boolean; zoom: number }> = ({
  shape,
  isSelected,
  zoom,
}) => {
  const signedUrl = useFileUrl(shape.imageUrl);
  const [image] = useImage(signedUrl ?? '', 'anonymous');
  const c = shape.coordinates as SymbolCoordinates;
  if (!image) return null;
  // Uploads created the shape with width/height 0 and let the renderer fall
  // back to the natural size. That fallback now lives in effectiveImageSize so
  // scale calibration sees the same number the eye does.
  const { width, height } = effectiveImageSize(c, image);
  return (
    <Group name={shape.id} x={c.x} y={c.y} listening={!shape.locked && !shape.imageOnTop}>
      <KonvaImage
        name={shape.id}
        image={image}
        width={width}
        height={height}
        opacity={shape.imageOpacity ?? 0.5}
        perfectDrawEnabled={false}
      />
      {(isSelected || shape.locked) && (
        <Rect
          width={width}
          height={height}
          // A locked drawing lies on the sheet: its edge is the sheet's own hairline, not a dashed box (D1).
          stroke={isSelected ? SELECT_COLOR : surfaceTokens().sheetEdge}
          strokeWidth={(isSelected ? 1.5 : 1) / zoom}
          listening={false}
          perfectDrawEnabled={false}
        />
      )}
    </Group>
  );
};

function renderShape(
  shape: FloorMapShape,
  isSelected: boolean,
  zoom: number,
  showAreaLabels: boolean
): React.ReactNode {
  const stroke = isSelected ? SELECT_COLOR : shape.strokeColor || '#374151';
  const strokeWidth = Math.max(0.75, (shape.strokeWidth ?? 1.5) / zoom);

  switch (shape.type) {
    case 'line':
    case 'measurement':
    case 'window_line':
    case 'door_line':
    case 'sliding_door_line': {
      const c = shape.coordinates as LineCoordinates;
      if (c?.x1 === undefined) return null;
      return (
        <Line
          key={shape.id}
          name={shape.id}
          points={[c.x1, c.y1, c.x2, c.y2]}
          stroke={shape.type === 'window_line' ? '#0ea5e9' : stroke}
          strokeWidth={shape.type === 'line' ? strokeWidth : strokeWidth * 2}
          hitStrokeWidth={12 / zoom}
          opacity={shape.opacity ?? 1}
          perfectDrawEnabled={false}
        />
      );
    }
    case 'rectangle':
    case 'triangle': {
      const c = shape.coordinates as RectangleCoordinates;
      if (c?.left === undefined) return null;
      return (
        <Rect
          key={shape.id}
          name={shape.id}
          x={c.left}
          y={c.top}
          width={c.width}
          height={c.height}
          rotation={shape.rotation ?? 0}
          fill={shape.color || 'transparent'}
          stroke={stroke}
          strokeWidth={strokeWidth}
          opacity={shape.opacity ?? 1}
          perfectDrawEnabled={false}
        />
      );
    }
    case 'circle': {
      const c = shape.coordinates as CircleCoordinates;
      if (c?.cx === undefined) return null;
      return (
        <Circle
          key={shape.id}
          name={shape.id}
          x={c.cx}
          y={c.cy}
          radius={c.radius}
          fill={shape.color || 'transparent'}
          stroke={stroke}
          strokeWidth={strokeWidth}
          opacity={shape.opacity ?? 1}
          perfectDrawEnabled={false}
        />
      );
    }
    case 'freehand':
    case 'polygon': {
      const c = shape.coordinates as PolygonCoordinates;
      if (!c?.points?.length) return null;
      return (
        <Line
          key={shape.id}
          name={shape.id}
          points={c.points.flatMap((p) => [p.x, p.y])}
          closed={shape.type === 'polygon'}
          stroke={stroke}
          strokeWidth={strokeWidth}
          hitStrokeWidth={12 / zoom}
          fill={shape.type === 'polygon' ? shape.color || 'transparent' : undefined}
          opacity={shape.opacity ?? 1}
          perfectDrawEnabled={false}
        />
      );
    }
    case 'text':
    case 'sticky_note': {
      const c = shape.coordinates as TextCoordinates;
      if (c?.x === undefined) return null;
      return (
        <Group key={shape.id} name={shape.id} x={c.x} y={c.y} opacity={shape.opacity ?? 1}>
          {shape.type === 'sticky_note' && (
            <Rect
              width={c.width ?? 160}
              height={c.height ?? 100}
              fill={shape.color || '#fef08a'}
              cornerRadius={4 / zoom}
              shadowBlur={4 / zoom}
              shadowOpacity={0.2}
              perfectDrawEnabled={false}
            />
          )}
          <Text
            x={shape.type === 'sticky_note' ? 8 : 0}
            y={shape.type === 'sticky_note' ? 8 : 0}
            width={c.width ? c.width - (shape.type === 'sticky_note' ? 16 : 0) : undefined}
            text={shape.text ?? ''}
            fontSize={shape.fontSize ?? 16}
            fontStyle={
              [shape.textStyle?.isBold ? 'bold' : '', shape.textStyle?.isItalic ? 'italic' : '']
                .filter(Boolean)
                .join(' ') || 'normal'
            }
            fill={shape.type === 'sticky_note' ? '#422006' : shape.color || '#111827'}
            rotation={shape.textRotation ?? 0}
            perfectDrawEnabled={false}
          />
          {isSelected && (
            <Rect
              width={c.width ?? 160}
              height={c.height ?? (shape.type === 'sticky_note' ? 100 : 24)}
              stroke={SELECT_COLOR}
              strokeWidth={1.5 / zoom}
              perfectDrawEnabled={false}
            />
          )}
        </Group>
      );
    }
    case 'symbol':
    case 'door':
    case 'opening': {
      const c = shape.coordinates as SymbolCoordinates;
      if (c?.x === undefined) return null;
      return (
        <Group key={shape.id} name={shape.id} x={c.x} y={c.y} rotation={shape.rotation ?? 0}>
          <Rect
            width={c.width}
            height={c.height}
            fill="rgba(255,255,255,0.7)"
            stroke={isSelected ? SELECT_COLOR : '#6b7280'}
            strokeWidth={1.25 / zoom}
            cornerRadius={2 / zoom}
            perfectDrawEnabled={false}
          />
          <Text
            x={2 / zoom}
            y={2 / zoom}
            width={c.width - 4 / zoom}
            text={String(shape.symbolType ?? shape.metadata?.unifiedObjectId ?? '')}
            fontSize={9 / zoom}
            fill="#4b5563"
            listening={false}
            perfectDrawEnabled={false}
          />
        </Group>
      );
    }
    default:
      return null;
  }
}

export const LegacyShapesLayer: React.FC<LegacyShapesLayerProps> = ({
  shapes,
  planId,
  selectedIds,
  zoom,
  showAreaLabels = true,
  showSurfaces = true,
  showPatterns = true,
  showZones = true,
  showHeating = true,
  roomLabels,
  isReadOnly = false,
}) => {
  const selected = new Set(selectedIds);
  // Fasning shown: the floors at a third of their strength, so the walls' and objects' lines carry the drawing.
  const phasing = usePlanPhasing();
  const visible = shapes
    .filter((s) => s.type !== 'wall')
    // Library objects render properly in ObjectsLayer
    .filter((s) => !s.metadata?.isUnifiedObject)
    .filter((s) => !s.hidden)
    .filter((s) => !planId || s.planId === planId || !s.planId)
    .filter((s) => s.shapeViewMode !== 'elevation')
    .sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));

  const rooms = visible.filter((s) => s.type === 'room');
  const gaps = new Map(rooms.map((r) => [r.id, isReadOnly ? null : roomGap(r, shapes, planId)]));
  const roomMark = (shape: FloorMapShape, part: 'floor' | 'marks') => (
    <RoomMark
      key={`${part}:${shape.id}`}
      part={part}
      shape={shape}
      isSelected={selected.has(shape.id)}
      zoom={zoom}
      showAreaLabels={showAreaLabels}
      showSurfaces={showSurfaces && !shape.metadata?.floorHidden}
      showPatterns={showPatterns && !shape.metadata?.floorHidden}
      showHeating={showHeating && !shape.metadata?.floorHidden}
      gap={gaps.get(shape.id) ?? null}
      placement={roomLabels?.get(shape.id)}
    />
  );

  // Background images, then every room's floor, the floor zones over all of
  // them, the rooms' marks, and the rest of the drawing on top.
  return (
    <>
      {visible
        .filter((s) => s.type === 'image' && !s.imageOnTop)
        .map((shape) => <BackgroundImage key={shape.id} shape={shape} isSelected={selected.has(shape.id)} zoom={zoom} />)}
      {/* ...on white paper, so the grid does not show through the faded floors. */}
      {phasing &&
        rooms
          .filter((r) => roomRules(roomTypeOf(r).type).area !== 'outdoor')
          .map((r) => (
            <Line
              key={`paper:${r.id}`}
              points={((r.coordinates as PolygonCoordinates).points ?? []).flatMap((p) => [p.x, p.y])}
              closed
              fill="#ffffff"
              listening={false}
              perfectDrawEnabled={false}
            />
          ))}
      <Group name="plan-floors" opacity={phasing ? PHASE_STYLE.roomFillStrength : 1}>
        {rooms.map((shape) => roomMark(shape, 'floor'))}
        {showZones && <PlanZones rooms={rooms} zoom={zoom} showSurfaces={showSurfaces} showPatterns={showPatterns} showHeating={showHeating} />}
      </Group>
      {rooms.map((shape) => roomMark(shape, 'marks'))}
      {visible
        .filter((s) => s.type !== 'image' && s.type !== 'room')
        .map((shape) => renderShape(shape, selected.has(shape.id), zoom, showAreaLabels))}
    </>
  );
};

/**
 * A drawing laid over the plan (imageOnTop, Carl 12 dec: "lägga bilden överst och göra den lite semi transparent"):
 * drawn after walls, openings and objects so the drawing can be checked against it, and never catching a click, so
 * the walls under it are still the ones that are edited. It is chosen again in Ritningar och underlag.
 */
export const ImagesOnTop: React.FC<{ shapes: FloorMapShape[]; planId: string | null; selectedIds: string[]; zoom: number }> = ({ shapes, planId, selectedIds, zoom }) => (
  <>
    {shapes
      .filter((s) => s.type === 'image' && s.imageOnTop && !s.hidden && (!planId || s.planId === planId || !s.planId) && s.shapeViewMode !== 'elevation')
      .map((shape) => (
        <BackgroundImage key={shape.id} shape={shape} isSelected={selectedIds.includes(shape.id)} zoom={zoom} />
      ))}
  </>
);
