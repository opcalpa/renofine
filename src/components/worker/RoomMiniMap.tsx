/**
 * RoomMiniMap — renders a simplified floor plan SVG with one room highlighted.
 * Uses raw polygon points from floor_map_shapes (no Konva dependency).
 * Lightweight for mobile worker view.
 *
 * Three rendering modes (automatic):
 * 1. Background image + room polygons → image with colored room overlays
 * 2. Room polygons only → SVG minimap with highlighted room
 * 3. No data → renders nothing
 *
 * W1 (room-item instruction view): placed objects in the highlighted room are
 * drawn as tappable markers. Tapping one shows its logged info (title, install
 * status, qty, product link) and a per-category filter lets the worker focus on
 * one trade at a time — turning the drawing into an instruction.
 */
import { useMemo, useState } from "react";
import {
  CATEGORY_COLORS,
  CategoryFilterChips,
  ObjectInfoCard,
  type FloorPlanObject,
} from "./roomObjectShared";
import { ZoomPanSvg } from "./ZoomPanSvg";

export type { FloorPlanObject };

interface FloorPlanShape {
  id: string;
  roomId: string | null;
  points: Array<{ x: number; y: number }>;
  color: string;
  strokeColor: string;
  name: string | null;
}

interface FloorPlanImage {
  url: string;
  x: number;
  y: number;
}

interface RoomMiniMapProps {
  shapes: FloorPlanShape[];
  highlightRoomId: string | null;
  /** Background image from canvas (uploaded floor plan / architect drawing) */
  backgroundImage?: FloorPlanImage | null;
  /** Placed room-items (objects) across assigned rooms; filtered to the highlighted room. */
  objects?: FloorPlanObject[];
  /** Worker token — when set, the info card lets the worker ask a question (W3). */
  token?: string;
  /** An object's instruction number, matching the list under the drawing. */
  numbers?: Map<string, number>;
  /** The object the open instruction is about: ringed in the selection blue. */
  focusId?: string | null;
  /** The wall the open instruction is about: drawn thick in the selection blue (beslut 19 nov). */
  focusWall?: { x1: number; y1: number; x2: number; y2: number };
  /** A tap on a marker with an instruction moves the instruction to it. */
  onPick?: (id: string) => void;
  /** Zoom buttons on the mini map; off when "Öppna ritningen" opens the full plan. */
  zoomControls?: boolean;
  /** Frame the highlighted room, not the whole home: an instruction's picture (beslut 18 nov § 26). */
  fitRoom?: boolean;
  /** The trade filter chips over the map; off inside an instruction's picture. */
  showFilters?: boolean;
  /** Inside an instruction's picture: only numbered markers react, a tap opens that instruction, never a card. */
  pickOnly?: boolean;
  /** Height of the picture in px. */
  maxHeight?: number;
  className?: string;
}

function pointsToSvgPath(points: Array<{ x: number; y: number }>): string {
  if (points.length < 2) return "";
  return points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ") + " Z";
}

function findCenter(points: Array<{ x: number; y: number }>): { x: number; y: number } {
  const x = points.reduce((sum, p) => sum + p.x, 0) / points.length;
  const y = points.reduce((sum, p) => sum + p.y, 0) / points.length;
  return { x, y };
}

export function RoomMiniMap({
  shapes,
  highlightRoomId,
  backgroundImage,
  objects,
  token,
  numbers,
  focusId,
  focusWall,
  onPick,
  zoomControls = true,
  fitRoom = false,
  showFilters = true,
  pickOnly = false,
  maxHeight = 168,
  className,
}: RoomMiniMapProps) {
  const validShapes = (shapes || []).filter(
    (s) => Array.isArray(s.points) && s.points.length >= 3
  );

  // Objects belonging to the room this card is about.
  const roomObjects = useMemo(
    () => (objects || []).filter((o) => o.roomId === highlightRoomId),
    [objects, highlightRoomId]
  );

  const presentCategories = useMemo(() => {
    const seen: string[] = [];
    for (const o of roomObjects) if (!seen.includes(o.category)) seen.push(o.category);
    return seen;
  }, [roomObjects]);

  const [hiddenCategories, setHiddenCategories] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const visibleObjects = useMemo(
    () => roomObjects.filter((o) => !hiddenCategories.has(o.category)),
    [roomObjects, hiddenCategories]
  );

  const selected = useMemo(
    () => roomObjects.find((o) => o.id === selectedId) || null,
    [roomObjects, selectedId]
  );

  // Nothing to render
  if (validShapes.length === 0 && !backgroundImage?.url && roomObjects.length === 0) {
    return null;
  }

  // Bounding box of shapes + object markers (so markers never clip).
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const framed = fitRoom && validShapes.some((sh) => sh.roomId === highlightRoomId)
    ? validShapes.filter((sh) => sh.roomId === highlightRoomId)
    : validShapes;
  for (const shape of framed) {
    for (const p of shape.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
  }
  for (const o of roomObjects) {
    if (o.x < minX) minX = o.x;
    if (o.y < minY) minY = o.y;
    if (o.x > maxX) maxX = o.x;
    if (o.y > maxY) maxY = o.y;
  }

  if (validShapes.length === 0 && roomObjects.length === 0 && backgroundImage) {
    minX = backgroundImage.x;
    minY = backgroundImage.y;
    maxX = backgroundImage.x + 10000;
    maxY = backgroundImage.y + 7000;
  }

  if (!Number.isFinite(minX)) return null;

  const width = maxX - minX || 1;
  const height = maxY - minY || 1;
  const padding = Math.max(width, height) * 0.1;
  const vbX = minX - padding;
  const vbY = minY - padding;
  const vbW = width + padding * 2;
  const vbH = height + padding * 2;

  const strokeScale = Math.max(vbW, vbH);
  const markerR = strokeScale * 0.035;

  return (
    <div className="space-y-2">
      {showFilters && presentCategories.length > 1 && (
        <CategoryFilterChips
          categories={presentCategories}
          hidden={hiddenCategories}
          onToggle={(cat) =>
            setHiddenCategories((prev) => {
              const next = new Set(prev);
              if (next.has(cat)) next.delete(cat);
              else next.add(cat);
              return next;
            })
          }
        />
      )}

      <ZoomPanSvg viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`} className={className} maxHeight={maxHeight} controls={zoomControls}>
        {backgroundImage?.url && (
          <image
            href={backgroundImage.url}
            x={backgroundImage.x}
            y={backgroundImage.y}
            width={width}
            height={height}
            preserveAspectRatio="xMidYMid meet"
            opacity={0.4}
          />
        )}

        {validShapes.map((shape) => {
          const isHighlighted = shape.roomId === highlightRoomId;
          return (
            <g key={shape.id}>
              <path
                d={pointsToSvgPath(shape.points)}
                fill={
                  isHighlighted
                    ? "rgba(34, 197, 94, 0.3)"
                    : backgroundImage?.url
                      ? "rgba(229, 231, 235, 0.15)"
                      : "rgba(229, 231, 235, 0.4)"
                }
                stroke={isHighlighted ? "#16a34a" : "#d1d5db"}
                strokeWidth={isHighlighted ? strokeScale * 0.005 : strokeScale * 0.003}
              />
              {shape.name && (
                <text
                  x={findCenter(shape.points).x}
                  y={findCenter(shape.points).y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={strokeScale * 0.035}
                  fontWeight={isHighlighted ? 600 : 400}
                  fill={isHighlighted ? "#15803d" : "#9ca3af"}
                  paintOrder="stroke"
                  stroke={backgroundImage?.url ? "rgba(255,255,255,0.8)" : "none"}
                  strokeWidth={backgroundImage?.url ? strokeScale * 0.008 : 0}
                >
                  {shape.name}
                </text>
              )}
            </g>
          );
        })}

        {focusWall && (
          <line
            x1={focusWall.x1}
            y1={focusWall.y1}
            x2={focusWall.x2}
            y2={focusWall.y2}
            stroke="#2563eb"
            strokeWidth={strokeScale * 0.022}
            strokeLinecap="round"
            data-testid="worker-lap-focus-wall"
          />
        )}

        {visibleObjects.map((o) => {
          const color = CATEGORY_COLORS[o.category] || "#6b7280";
          const installed = o.installStatus === "installed";
          const isSelected = o.id === selectedId;
          const tappable = !pickOnly || numbers?.has(o.id);
          return (
            <g
              key={o.id}
              style={{ cursor: tappable ? "pointer" : "default", pointerEvents: tappable ? undefined : "none" }}
              onClick={() => {
                if (onPick && numbers?.has(o.id)) onPick(o.id);
                else if (!pickOnly) setSelectedId(isSelected ? null : o.id);
              }}
            >
              <circle cx={o.x} cy={o.y} r={markerR * 1.9} fill="transparent" />
              <circle
                cx={o.x}
                cy={o.y}
                r={markerR}
                fill={installed ? color : "#ffffff"}
                stroke={color}
                strokeWidth={markerR * (isSelected ? 0.5 : 0.32)}
                opacity={0.95}
              />
              {numbers?.has(o.id) && (
                <text x={o.x + markerR * 1.3} y={o.y - markerR * 1.1} fontSize={markerR * 1.6} fontWeight={600} fill="#1A140A" paintOrder="stroke" stroke="#fff" strokeWidth={markerR * 0.4}>
                  {numbers.get(o.id)}
                </text>
              )}
              {o.id === focusId && (
                <circle cx={o.x} cy={o.y} r={markerR * 2.2} fill="none" stroke="#2563eb" strokeWidth={markerR * 0.4} data-testid="worker-lap-focus" />
              )}
              {isSelected && (
                <circle
                  cx={o.x}
                  cy={o.y}
                  r={markerR * 1.5}
                  fill="none"
                  stroke={color}
                  strokeWidth={markerR * 0.22}
                  opacity={0.6}
                />
              )}
            </g>
          );
        })}
      </ZoomPanSvg>

      {selected && !pickOnly && <ObjectInfoCard object={selected} token={token} />}
    </div>
  );
}
