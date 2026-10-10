/**
 * Library-object rendering for the v2 editor: proper SVG symbols (from the
 * unified catalog) at true real-world scale, selection box, a rotation grip
 * for single selection (industry convention: visible curved-arrow handle
 * outside the bounding box), and the placement ghost while the object tool
 * aims. Category visibility follows projectSettings.hiddenObjectCategories.
 */

import React from 'react';
import { Group, Path, Rect, Circle, Text, Line } from 'react-konva';
import { FloorMapShape } from '../../types';
import {
  getUnifiedObjectById,
  isObjectCategoryHidden,
  SVGSymbol,
} from '../../objectLibrary';
import {
  getObjectDef,
  objectColor,
  objectDimensionsMM,
  objectFootprintMM,
  objectFootprintWorld,
  objectHeightMM,
  objectPlacement,
} from '../objects/objectModel';
import { mmToWorld } from '../core/units';
import { useFloorMapStore } from '../../store';
import { useEditorUiStore } from '../state/uiStore';
import { normalizeWorkCategory, workCategoryColor } from '@/lib/workCategories';

const SELECT_COLOR = '#2563eb';

/**
 * Trade accent colour for an object's footprint pad, or null for layout-only
 * objects (furniture/doors/custom). Mirrors the worker view's category colours
 * so the person drawing and the worker read the same colour language.
 */
const tradeAccent = (category: string): string | null =>
  normalizeWorkCategory(category) ? workCategoryColor(category) : null;

/** Dark fills get a light label so the name stays readable on "Svart". */
const isDark = (hex: string): boolean => {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b < 128;
};

const SymbolPaths: React.FC<{ symbol: SVGSymbol; w: number; d: number; fill?: string | null }> = ({
  symbol,
  w,
  d,
  fill,
}) => {
  const [, , vbWidth, vbHeight] = symbol.viewBox.split(' ').map(Number);
  const scaleX = w / vbWidth;
  const scaleY = d / vbHeight;
  return (
    <>
      {symbol.paths.map((path, i) => (
        <Path
          key={i}
          data={path.d}
          fill={path.fill && path.fill !== 'none' ? fill || path.fill : undefined}
          stroke={path.stroke === 'none' ? undefined : path.stroke || symbol.defaultStroke || '#374151'}
          strokeWidth={(path.strokeWidth ?? 2) * Math.min(scaleX, scaleY)}
          scaleX={scaleX}
          scaleY={scaleY}
          listening={false}
          perfectDrawEnabled={false}
        />
      ))}
    </>
  );
};

const ObjectShape: React.FC<{
  shape: FloorMapShape;
  isSelected: boolean;
  showRotateHandle: boolean;
  zoom: number;
}> = ({ shape, isSelected, showRotateHandle, zoom }) => {
  const def = getObjectDef(shape);
  const footprint = objectFootprintWorld(shape);
  if (!def || !footprint) return null;
  const { center, rotation } = objectPlacement(shape);
  const { w, d } = footprint;
  const pad = 3 / zoom;
  const gripOffset = 26 / zoom;
  // Trade colour-coding: a faint tinted pad + thin border behind work-item
  // objects (electrical/plumbing/kitchen/vent/appliance) so trades read at a
  // glance. Layout objects (furniture/custom) stay neutral.
  const accent = tradeAccent(def.category);
  const color = objectColor(shape);
  const scale = (shape.metadata?.scale as number) || 1;
  // Drawn custom objects (L-shaped sofa, corner desk) carry their own outline.
  const outline = objectFootprintMM(shape)?.flatMap((p) => [
    mmToWorld(p.x) * scale,
    mmToWorld(p.y) * scale,
  ]);

  return (
    <Group x={center.x} y={center.y} rotation={rotation} name={shape.id}>
      {outline ? (
        /* The outline itself is the hit area, so the empty corner of an L
           selects whatever is underneath it. */
        <Line
          name={shape.id}
          points={outline}
          closed
          fill={color ?? '#fefce8'}
          stroke={isSelected ? SELECT_COLOR : '#a16207'}
          strokeWidth={(isSelected ? 2 : 1.5) / zoom}
          perfectDrawEnabled={false}
        />
      ) : (
        <>
          {/* Hit area covering the footprint — doubles as the trade-colour pad. */}
          <Rect
            name={shape.id}
            x={-w / 2 - pad}
            y={-d / 2 - pad}
            width={w + pad * 2}
            height={d + pad * 2}
            fill={accent ? `${accent}1f` : 'rgba(0,0,0,0.001)'}
            stroke={accent && !isSelected ? accent : undefined}
            strokeWidth={accent && !isSelected ? 1 / zoom : undefined}
            cornerRadius={2 / zoom}
            perfectDrawEnabled={false}
          />
          <Group x={-w / 2} y={-d / 2} listening={false}>
            <SymbolPaths symbol={def.floorPlanSymbol} w={w} d={d} fill={color} />
          </Group>
        </>
      )}
      {/* Custom/DIY objects carry their own name + real dimensions — the whole
          point is seeing how YOUR measurements fit the room. A fixture read
          from a drawing is not the user's idea and stays unlabelled. */}
      {def.category === 'custom' && def.id !== 'imported_fixture' && (() => {
        const dims = objectDimensionsMM(shape);
        const height = objectHeightMM(shape);
        const size = dims
          ? `${Math.round(dims.width)}×${Math.round(dims.depth)}${height ? `×${Math.round(height)}` : ''} mm`
          : '';
        return (
          <Text
            x={-w / 2}
            y={-11 / zoom}
            width={w}
            align="center"
            text={`${shape.name || def.name}\n${size}`}
            fontSize={Math.min(11 / zoom, w / 6)}
            lineHeight={1.2}
            fill={color && isDark(color) ? '#ffffff' : '#854d0e'}
            listening={false}
            perfectDrawEnabled={false}
          />
        );
      })()}
      {/* Per-object finish (P2): the colour/material instruction reads right
          on the drawing — "vit", "NCS S 3005-G80Y", "ek". */}
      {typeof shape.metadata?.finishColor === 'string' && shape.metadata.finishColor && (
        <Text
          x={-w / 2 - 60 / zoom}
          y={d / 2 + 4 / zoom}
          width={w + 120 / zoom}
          align="center"
          text={shape.metadata.finishColor}
          fontSize={9 / zoom}
          fill="#6b7280"
          listening={false}
          perfectDrawEnabled={false}
        />
      )}
      {isSelected && (
        <>
          <Rect
            x={-w / 2 - pad}
            y={-d / 2 - pad}
            width={w + pad * 2}
            height={d + pad * 2}
            stroke={SELECT_COLOR}
            strokeWidth={1.5 / zoom}
            dash={outline ? [4 / zoom, 3 / zoom] : undefined}
            listening={false}
            perfectDrawEnabled={false}
          />
          {/* A wall-hosted object turns with its wall; its grip would sit behind the wall. */}
          {showRotateHandle && def.wallBehavior.canRotate && !shape.wallRelative?.wallId && (
            <>
              <Circle
                name={`objrotate:${shape.id}`}
                x={0}
                y={-d / 2 - pad - gripOffset}
                radius={7 / zoom}
                fill="#ffffff"
                stroke={SELECT_COLOR}
                strokeWidth={1.5 / zoom}
                perfectDrawEnabled={false}
              />
              <Path
                x={-4.5 / zoom}
                y={-d / 2 - pad - gripOffset - 4.5 / zoom}
                data="M2,5 a3.5,3.5 0 1 1 1,2.5 M2.6,9 l0.4,-1.5 1.5,0.4"
                stroke={SELECT_COLOR}
                strokeWidth={1.2 / zoom}
                scaleX={1 / zoom}
                scaleY={1 / zoom}
                listening={false}
                perfectDrawEnabled={false}
              />
              <Rect
                x={-0.5 / zoom}
                y={-d / 2 - pad - gripOffset + 7 / zoom}
                width={1 / zoom}
                height={gripOffset - 7 / zoom}
                fill={SELECT_COLOR}
                listening={false}
                perfectDrawEnabled={false}
              />
            </>
          )}
          {showRotateHandle && (
            <ResizeHandles
              id={shape.id}
              w={w}
              d={d}
              pad={pad}
              zoom={zoom}
              rotation={rotation}
              onWall={!!shape.wallRelative?.wallId}
              hideBack={def.wallBehavior.canRotate && !shape.wallRelative?.wallId}
            />
          )}
        </>
      )}
    </Group>
  );
};

/** Cursor for dragging along an axis at `deg` on screen. */
function axisCursor(deg: number): string {
  const a = ((deg % 180) + 180) % 180;
  if (a < 22.5 || a >= 157.5) return 'ew-resize';
  if (a < 67.5) return 'nwse-resize';
  if (a < 112.5) return 'ns-resize';
  return 'nesw-resize';
}

/**
 * Grips on the selected object's edges: sides change the width, the front
 * the depth. A wall-hosted object has no back grip (its back is the wall),
 * and a free one keeps that edge for the rotate grip.
 * Grips hide when the object is too small on screen to grab them apart.
 */
const ResizeHandles: React.FC<{
  id: string;
  w: number;
  d: number;
  pad: number;
  zoom: number;
  rotation: number;
  onWall: boolean;
  /** The rotate grip stands on the back edge; the two would overlap. */
  hideBack: boolean;
}> = ({ id, w, d, pad, zoom, rotation, onWall, hideBack }) => {
  const long = 14 / zoom;
  const short = 6 / zoom;
  const grips: { edge: string; x: number; y: number; vertical: boolean; show: boolean }[] = [
    { edge: 'left', x: -w / 2 - pad, y: 0, vertical: true, show: d * zoom >= 18 },
    { edge: 'right', x: w / 2 + pad, y: 0, vertical: true, show: d * zoom >= 18 },
    { edge: 'front', x: 0, y: d / 2 + pad, vertical: false, show: w * zoom >= 18 },
    { edge: 'back', x: 0, y: -d / 2 - pad, vertical: false, show: w * zoom >= 18 && !onWall && !hideBack },
  ];
  const setCursor = (e: { target: { getStage: () => { container: () => HTMLElement } | null } }, cursor: string) => {
    const stage = e.target.getStage();
    if (stage) stage.container().style.cursor = cursor;
  };
  return (
    <>
      {grips
        .filter((g) => g.show)
        .map((g) => (
          <Rect
            key={g.edge}
            name={`objresize:${id}:${g.edge}`}
            x={g.x - (g.vertical ? short : long) / 2}
            y={g.y - (g.vertical ? long : short) / 2}
            width={g.vertical ? short : long}
            height={g.vertical ? long : short}
            cornerRadius={short / 2}
            fill="#ffffff"
            stroke={SELECT_COLOR}
            strokeWidth={1.5 / zoom}
            hitStrokeWidth={8 / zoom}
            onMouseEnter={(e) => setCursor(e, axisCursor(g.vertical ? rotation : rotation + 90))}
            onMouseLeave={(e) => setCursor(e, '')}
            perfectDrawEnabled={false}
          />
        ))}
    </>
  );
};

interface ObjectsLayerProps {
  shapes: FloorMapShape[];
  planId: string | null;
  selectedIds: string[];
  zoom: number;
}

export const ObjectsLayer: React.FC<ObjectsLayerProps> = ({
  shapes,
  planId,
  selectedIds,
  zoom,
}) => {
  const hiddenCategories = useFloorMapStore((s) => s.projectSettings.hiddenObjectCategories);
  const ghost = useEditorUiStore((s) => s.objectGhost);
  const selected = new Set(selectedIds);

  const objects = shapes
    .filter((s) => s.metadata?.isUnifiedObject && typeof s.metadata?.unifiedObjectId === 'string')
    .filter((s) => !planId || s.planId === planId || !s.planId)
    .filter((s) => !isObjectCategoryHidden(s, hiddenCategories ?? []))
    .sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));

  const ghostDef = ghost ? getUnifiedObjectById(ghost.definitionId) : null;

  return (
    <>
      {objects.map((shape) => (
        <ObjectShape
          key={shape.id}
          shape={shape}
          isSelected={selected.has(shape.id)}
          showRotateHandle={selectedIds.length === 1}
          zoom={zoom}
        />
      ))}

      {/* Placement ghost: the real symbol at true scale, translucent */}
      {ghost && ghostDef && (
        <Group
          x={ghost.center.x}
          y={ghost.center.y}
          rotation={ghost.rotation}
          opacity={0.7}
          listening={false}
        >
          <Group
            x={-ghost.widthWorld / 2}
            y={-ghost.depthWorld / 2}
          >
            <SymbolPaths symbol={ghostDef.floorPlanSymbol} w={ghost.widthWorld} d={ghost.depthWorld} />
          </Group>
          <Rect
            x={-ghost.widthWorld / 2}
            y={-ghost.depthWorld / 2}
            width={ghost.widthWorld}
            height={ghost.depthWorld}
            stroke={ghost.snapped ? '#16a34a' : SELECT_COLOR}
            strokeWidth={1.5 / zoom}
            dash={[5 / zoom, 3 / zoom]}
            perfectDrawEnabled={false}
          />
        </Group>
      )}
    </>
  );
};
