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
import useImage from 'use-image';
import { useTranslation } from 'react-i18next';
import { floorLook, HEATING_STROKE } from '../../utils/floorLegend';
import { polygonCentroid, zoneLook } from '../../utils/floorZones';
import { floorMaterialLabel } from '../../utils/roomFinish';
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

interface LegacyShapesLayerProps {
  shapes: FloorMapShape[];
  planId: string | null;
  selectedIds: string[];
  zoom: number;
  /** Whether room labels include the computed area (view setting). */
  showAreaLabels?: boolean;
  /** Whether floor-finish tints render on rooms ("Ytor & färg"). */
  showSurfaces?: boolean;
  /** Whether floor-finish patterns (herringbone etc.) render on rooms. */
  showPatterns?: boolean;
}

/** Room polygon with finish tint + optional scale-true floor pattern. */
const RoomMark: React.FC<{
  shape: FloorMapShape;
  isSelected: boolean;
  zoom: number;
  showAreaLabels: boolean;
  showSurfaces: boolean;
  showPatterns: boolean;
}> = ({ shape, isSelected, zoom, showAreaLabels, showSurfaces, showPatterns }) => {
  const { t } = useTranslation();
  const activeZoneId = useEditorUiStore((s) => (s.roomPanelId === shape.id ? s.roomPanelZoneId : null));
  const c = shape.coordinates as PolygonCoordinates;
  const look = floorLook(shape);
  const pattern = showSurfaces && showPatterns ? floorPieces(look.pattern, shape.surfaceLabel, shape.floorLayout) : null;
  if (!c?.points?.length) return null;
  const flat = c.points.flatMap((p) => [p.x, p.y]);
  const cx = c.points.reduce((sum, p) => sum + p.x, 0) / c.points.length;
  const cy = c.points.reduce((sum, p) => sum + p.y, 0) / c.points.length;
  const strokeWidth = Math.max(0.75, (shape.strokeWidth ?? 1.5) / zoom);
  return (
    <Group>
      <Line
        name={shape.id}
        points={flat}
        closed
        fill={(showSurfaces ? look.fill ?? shape.surfaceTint : null) || shape.color || 'rgba(96, 165, 250, 0.10)'}
        stroke={isSelected ? SELECT_COLOR : shape.strokeColor || '#93c5fd'}
        strokeWidth={strokeWidth}
        // The walls are drawn over the room, so the dash only shows where an
        // edge has no wall: an open side, not a wall that went missing.
        dash={isSelected ? undefined : [6 / zoom, 4 / zoom]}
        perfectDrawEnabled={false}
      />
      {pattern && <FloorPatternShape points={c.points} pattern={pattern} zoom={zoom} opacity={look.patternOpacity} />}
      {shape.floorZones?.length ? (
        <Group
          listening={false}
          // Zones never spill past the room's outline.
          clipFunc={(ctx) => {
            ctx.beginPath();
            c.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
            ctx.closePath();
          }}
        >
          {shape.floorZones.map((zone) => (
            <ZoneMark
              key={zone.id}
              zone={zone}
              zoom={zoom}
              active={zone.id === activeZoneId}
              showSurfaces={showSurfaces}
              showPatterns={showPatterns}
            />
          ))}
        </Group>
      ) : null}
      {showSurfaces && shape.floorHeating && (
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
            y={cy + (shape.name ? (shape.area && showAreaLabels ? 34 : 19) : 0) / zoom}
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
          text={
            shape.area && showAreaLabels
              ? // A guessed scale gives a guessed area: say so with "≈".
                `${shape.name}\n${shape.metadata?.scaleGuessed ? '≈ ' : ''}${shape.area.toFixed(1)} m²`
              : shape.name
          }
          fontSize={13 / zoom}
          fill={shape.metadata?.scaleGuessed ? '#6b7280' : '#1f2937'}
          align="center"
          offsetX={(shape.name.length * 3.5) / zoom}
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
    </Group>
  );
};

/** A floor zone: its own floor look, a dashed edge, heating and a small label. */
const ZoneMark: React.FC<{
  zone: FloorZone;
  zoom: number;
  active: boolean;
  showSurfaces: boolean;
  showPatterns: boolean;
}> = ({ zone, zoom, active, showSurfaces, showPatterns }) => {
  const { t } = useTranslation();
  const look = zoneLook(zone);
  const pattern = showSurfaces && showPatterns ? floorPieces(look.pattern, zone.material, zone.layout) : null;
  if (zone.points.length < 3) return null;
  const flat = zone.points.flatMap((p) => [p.x, p.y]);
  const center = polygonCentroid(zone.points);
  const material = floorMaterialLabel(zone.material);
  const label = zone.label?.trim() || (material ? t(material.key, material.fallback) : null);
  const fill = showSurfaces ? look.fill ?? zone.tint ?? null : null;
  return (
    <>
      {/* An opaque base so the room's own floor does not show through. */}
      <Line points={flat} closed fill={fill ?? '#ffffff'} opacity={fill ? 1 : 0.55} listening={false} perfectDrawEnabled={false} />
      {pattern && <FloorPatternShape points={zone.points} pattern={pattern} zoom={zoom} opacity={look.patternOpacity} />}
      {showSurfaces && zone.heating && (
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
      {label && (
        <Text
          x={center.x}
          y={center.y}
          width={160 / zoom}
          offsetX={80 / zoom}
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
    <Group name={shape.id} x={c.x} y={c.y} listening={!shape.locked}>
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
          stroke={shape.locked ? '#9ca3af' : '#2563eb'}
          strokeWidth={1.5 / zoom}
          dash={shape.locked ? [6 / zoom, 4 / zoom] : undefined}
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
}) => {
  const selected = new Set(selectedIds);
  const visible = shapes
    .filter((s) => s.type !== 'wall')
    // Library objects render properly in ObjectsLayer
    .filter((s) => !s.metadata?.isUnifiedObject)
    .filter((s) => !planId || s.planId === planId || !s.planId)
    .filter((s) => s.shapeViewMode !== 'elevation')
    .sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));

  return (
    <>
      {visible.map((shape) =>
        shape.type === 'image' ? (
          <BackgroundImage
            key={shape.id}
            shape={shape}
            isSelected={selected.has(shape.id)}
            zoom={zoom}
          />
        ) : shape.type === 'room' ? (
          <RoomMark
            key={shape.id}
            shape={shape}
            isSelected={selected.has(shape.id)}
            zoom={zoom}
            showAreaLabels={showAreaLabels}
            showSurfaces={showSurfaces}
            showPatterns={showPatterns}
          />
        ) : (
          renderShape(shape, selected.has(shape.id), zoom, showAreaLabels)
        )
      )}
    </>
  );
};
