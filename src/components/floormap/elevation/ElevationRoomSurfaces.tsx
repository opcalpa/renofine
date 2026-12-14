/**
 * The room's floor, skirting and ceiling in the wall view, as surfaces you
 * can open: the skirting is drawn as a strip at the floor (stopping at doors,
 * at units with their own plinth and on a face set to "no skirting here"), a
 * click on the floor strip opens Golvdetaljer, a click on the ceiling edge
 * ("Tak 2 400") opens the ceiling rows of the same panel.
 */

import { useMemo } from 'react';
import { Group, Line, Rect, Text as KonvaText } from 'react-konva';
import type Konva from 'konva';
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { roomTakeoff } from '../editor/takeoff/roomTakeoff';
import { getAdminDefaults } from '../canvas/constants';
import { ceilingColor, ceilingLineMM, skirtingColor, skirtingOf } from '../editor/geometry/roomSurfaces';
import { useEditorUiStore } from '../editor/state/uiStore';
import { OBJECT_STYLE } from '../objectLibrary/grammar/objectStyle';
import { floorColor } from '../3d/utils/sceneModel';
import { skirtingInView } from './skirting';

type Pt = { x: number; y: number };

interface Frame {
  wallX: number;
  wallY: number;
  wallWidth: number;
  wallHeight: number;
  wallHeightMM: number;
  effectiveScale: number;
}

const pointer = (e: Konva.KonvaEventObject<MouseEvent>, cursor: string) => {
  const stage = e.target.getStage();
  if (stage) stage.container().style.cursor = cursor;
};

/**
 * Opens the room panel on a row. After the click has run its course: the wall
 * view clears its selection on the same press, and the panel closes on a
 * change of selection.
 */
const openRoomRow = (roomId: string, row: string | null) =>
  window.setTimeout(() => useEditorUiStore.getState().setRoomPanelId(roomId, null, row), 0);

/** The skirting strip along the floor: one model with the takeoff and 3D. */
export function ElevationSkirting({
  room,
  shapes,
  wallIds,
  edge,
  pixelsPerMm,
  frame,
  zoom,
  interactive,
}: {
  room: FloorMapShape;
  shapes: FloorMapShape[];
  wallIds: string[];
  edge: { start: Pt; end: Pt };
  pixelsPerMm: number;
  frame: Frame;
  zoom: number;
  interactive: boolean;
}) {
  const { t } = useTranslation();
  const skirting = skirtingOf(room);
  const runs = useMemo(() => {
    if (!skirting) return [];
    const faces = roomTakeoff(room, shapes, getAdminDefaults().wallHeightMM).faces;
    return skirtingInView(faces, shapes.filter((s) => s.type === 'wall'), wallIds, edge, pixelsPerMm);
  }, [room, shapes, wallIds, edge, pixelsPerMm, skirting]);
  if (!skirting || !runs.length) return null;
  const h = Math.min(skirting.heightMM, frame.wallHeightMM) * frame.effectiveScale;
  const floorY = frame.wallY + frame.wallHeight;
  const open = () => interactive && openRoomRow(room.id, 'room-skirting');
  return (
    <Group name="elevation-skirting">
      {runs.map(([a, b]) => (
        <Rect
          key={`${a}-${b}`}
          name="elevation-skirting-run"
          x={frame.wallX + a * frame.effectiveScale}
          y={floorY - h}
          width={(b - a) * frame.effectiveScale}
          height={h}
          fill={skirtingColor(skirting)}
          stroke={OBJECT_STYLE.ink}
          strokeWidth={OBJECT_STYLE.linePx.hair / zoom}
          perfectDrawEnabled={false}
          onClick={open}
          onTap={open}
          onMouseEnter={(e) => interactive && pointer(e, 'pointer')}
          onMouseLeave={(e) => pointer(e, 'default')}
        />
      ))}
      {/* Named once, over the longest run: what it is and how high (as "Tak 2 400" at the top). */}
      {(() => {
        const [a, b] = runs.reduce((best, r) => (r[1] - r[0] > best[1] - best[0] ? r : best));
        return (
          <KonvaText
            x={frame.wallX + a * frame.effectiveScale}
            y={floorY - h - 13 / zoom}
            width={(b - a) * frame.effectiveScale - 6 / zoom}
            align="right"
            text={t('roomElevation.skirtingAt', 'Golvlist {{mm}}', { mm: skirting.heightMM.toLocaleString('sv-SE') })}
            fontSize={10 / zoom}
            fill={OBJECT_STYLE.hiddenInk}
            listening={false}
            name="elevation-skirting-label"
          />
        );
      })()}
    </Group>
  );
}

/**
 * The floor under the floor line and the ceiling over the wall, each a strip in the colour the plan and 3D give it
 * (rule "Vyerna visar samma bostad", dom 14 dec § 4a), and each opening its rows of the room panel.
 */
export function ElevationFloorAndCeiling({
  room,
  frame,
  zoom,
  hasWall,
  interactive,
  ceilingMM,
}: {
  room: FloorMapShape;
  frame: Frame;
  zoom: number;
  hasWall: boolean;
  interactive: boolean;
  /** The room's ceiling when the wall stops short of it (a half wall): drawn over the gap. */
  ceilingMM?: number | null;
}) {
  const { t } = useTranslation();
  const floorY = frame.wallY + frame.wallHeight;
  const gapMM = ceilingMM && ceilingMM > frame.wallHeightMM ? ceilingMM - frame.wallHeightMM : 0;
  const ceilingY = frame.wallY - gapMM * frame.effectiveScale;
  const mm = (n: number) => Math.round(n).toLocaleString('sv-SE');
  const band = 14 / zoom;
  const strip = 7 / zoom;
  const lineMM = ceilingLineMM(room);
  const openFloor = () => interactive && openRoomRow(room.id, null);
  const openCeiling = () => interactive && openRoomRow(room.id, 'ceiling-paint');
  const hover = (e: Konva.KonvaEventObject<MouseEvent>) => interactive && pointer(e, 'pointer');
  const leave = (e: Konva.KonvaEventObject<MouseEvent>) => pointer(e, 'default');
  return (
    <>
      {/* The floor in its colour, a thin strip under the floor line (thin: the opening's measures run under it). */}
      <Rect
        name="elevation-floor-colour"
        x={frame.wallX - 50}
        y={floorY}
        width={frame.wallWidth + 100}
        height={strip}
        fill={floorColor(room)}
        stroke={OBJECT_STYLE.ink}
        strokeWidth={OBJECT_STYLE.linePx.hair / zoom}
        listening={false}
      />
      {/* The floor's hit strip, wider than the colour. */}
      <Rect
        name="elevation-floor-strip"
        x={frame.wallX - 50}
        y={floorY}
        width={frame.wallWidth + 100}
        height={band}
        // Invisible but hit: a "transparent" fill is left out of Konva's hit canvas.
        fill="rgba(0,0,0,0.001)"
        onClick={openFloor}
        onTap={openFloor}
        onDblClick={openFloor}
        onMouseEnter={hover}
        onMouseLeave={leave}
      />
      {hasWall && (
        <>
          {gapMM > 0 && (
            <>
              <Line
                points={[frame.wallX, ceilingY, frame.wallX + frame.wallWidth, ceilingY]}
                stroke={OBJECT_STYLE.hiddenInk}
                strokeWidth={1 / zoom}
                dash={[6 / zoom, 4 / zoom]}
                listening={false}
                name="elevation-ceiling-line"
              />
              <KonvaText
                x={frame.wallX + frame.wallWidth + 6 / zoom}
                y={(ceilingY + frame.wallY) / 2 - 5 / zoom}
                text={t('roomElevation.gapToCeiling', 'Glapp {{mm}} mm', { mm: mm(gapMM) })}
                fontSize={10 / zoom}
                fill={OBJECT_STYLE.hiddenInk}
                listening={false}
                name="elevation-ceiling-gap"
              />
            </>
          )}
          {lineMM > 0 && gapMM === 0 && (
            // Taklinjen (dom 8 dec § 4): the ceiling's colour down the wall, a hairline under it, and the painter's words.
            <>
              <Rect
                name="elevation-ceiling-line-band"
                x={frame.wallX}
                y={ceilingY}
                width={frame.wallWidth}
                height={lineMM * frame.effectiveScale}
                fill={ceilingColor(room)}
                listening={false}
              />
              <Line
                points={[frame.wallX, ceilingY + lineMM * frame.effectiveScale, frame.wallX + frame.wallWidth, ceilingY + lineMM * frame.effectiveScale]}
                stroke={OBJECT_STYLE.ink}
                strokeWidth={OBJECT_STYLE.linePx.hair / zoom}
                listening={false}
              />
              <KonvaText
                x={frame.wallX}
                y={ceilingY + lineMM * frame.effectiveScale + 4 / zoom}
                width={frame.wallWidth - 6 / zoom}
                align="right"
                text={t('ceilingLine.onWall', 'Takfärg ned {{mm}} mm', { mm: lineMM })}
                fontSize={10 / zoom}
                fill={OBJECT_STYLE.hiddenInk}
                listening={false}
                name="elevation-ceiling-line-label"
              />
            </>
          )}
          {/* The ceiling: a strip over the wall in the ceiling's colour, as the floor under it. */}
          <Rect
            name="elevation-ceiling-strip"
            x={frame.wallX}
            y={ceilingY - strip}
            width={frame.wallWidth}
            height={strip}
            fill={ceilingColor(room)}
            stroke={OBJECT_STYLE.ink}
            strokeWidth={OBJECT_STYLE.linePx.hair / zoom}
            listening={false}
          />
          <Line
            points={[frame.wallX, ceilingY, frame.wallX + frame.wallWidth, ceilingY]}
            stroke="transparent"
            strokeWidth={band}
            hitStrokeWidth={band}
            name="elevation-ceiling-edge"
            onClick={openCeiling}
            onTap={openCeiling}
            onMouseEnter={hover}
            onMouseLeave={leave}
          />
          <KonvaText
            x={frame.wallX + 6 / zoom}
            y={ceilingY + 4 / zoom}
            text={t('roomElevation.ceilingAt', 'Tak {{mm}}', { mm: mm(frame.wallHeightMM + gapMM) })}
            fontSize={10 / zoom}
            fill={OBJECT_STYLE.hiddenInk}
            name="elevation-ceiling-label"
            onClick={openCeiling}
            onTap={openCeiling}
            onMouseEnter={hover}
            onMouseLeave={leave}
          />
        </>
      )}
    </>
  );
}
