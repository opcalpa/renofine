/**
 * Wall-hosted opening rendering: a filled quad "cuts" the wall graphic, then
 * the classic architectural symbol is drawn on top — door leaf + quarter-arc
 * swing, window double line, balcony door (glass lines + leaf), sliding door
 * offset leaves, passage dashes. A niche cuts only one face, drawn as the
 * architect draws it (F120): the wall's fill taken out as deep as the recess,
 * the two jambs in the symbol line and the back as a thin line. Above the
 * plan's cut height the lines are dashed, still in ink — grey and dashed it
 * could hardly be seen.
 * All geometry derives from the host wall, so openings follow wall edits.
 */

import React from 'react';
import { Line, Arc, Group, Rect } from 'react-konva';
import { FloorMapShape } from '../../types';
import { doorLeaf, nicheOf, openingHeights, openingPlacement } from '../geometry/openingGeometry';
import { mmToWorld, worldToMm } from '../core/units';
import { OBJECT_STYLE } from '../../objectLibrary/grammar/objectStyle';
import { PHASE_STYLE, shownPhase } from '../phase';
import { usePlanPhasing } from '../phaseState';

interface OpeningsLayerProps {
  shapes: FloorMapShape[];
  planId: string | null;
  selectedIds: string[];
  zoom: number;
}

const SELECT_COLOR = '#2563eb';
const SYMBOL_COLOR = '#374151';
/** Line weights in screen px: the leaf reads first, glass next, the swing last. */
const SYMBOL_PX = 1.25;
/** Half the wall's edge line (WallsLayer strokes it 2 px across the outline), plus a hair for anti-aliasing. */
const WALL_EDGE_PX = 1.2;

/**
 * A way through the wall breaks the wall's edge lines too (Cowork F609: a passage kept both
 * faces as hairlines across the gap, and read as a wall or a window when the whole flat was in
 * view). The cut reaches past both faces by the edge line; a window keeps its faces, as drawn.
 */
function beyondFaces(rect: { x: number; y: number }[], n: { x: number; y: number }, by: number): { x: number; y: number }[] {
  const mid = rect.reduce((s, p) => ({ x: s.x + p.x / rect.length, y: s.y + p.y / rect.length }), { x: 0, y: 0 });
  return rect.map((p) => {
    const side = Math.sign((p.x - mid.x) * n.x + (p.y - mid.y) * n.y);
    return { x: p.x + n.x * by * side, y: p.y + n.y * by * side };
  });
}
const LEAF_PX = 2;
const SWING_PX = 1;

export const OpeningsLayer: React.FC<OpeningsLayerProps> = ({
  shapes,
  planId,
  selectedIds,
  zoom,
}) => {
  const selected = new Set(selectedIds);
  const phasing = usePlanPhasing();
  const wallsById = new Map(shapes.filter((s) => s.type === 'wall').map((s) => [s.id, s]));
  const openings = shapes.filter(
    (s) =>
      s.type === 'opening' &&
      s.parentWallId &&
      (s.planId === planId || !s.planId) &&
      wallsById.has(s.parentWallId)
  );

  return (
    <>
      {openings.map((opening) => {
        const wall = wallsById.get(opening.parentWallId!)!;
        const placement = openingPlacement(opening, wall);
        if (!placement) return null;
        const { rect, edgeStart, edgeEnd, widthWorld, frame } = placement;
        const isSelected = selected.has(opening.id);
        const phase = shownPhase(opening, phasing, wall);
        // Befintligt is drawn grey while fasning is shown, as the walls are.
        const symbol = phasing && phase === 'existing' ? PHASE_STYLE.existingInk : SYMBOL_COLOR;
        const stroke = isSelected ? SELECT_COLOR : symbol;
        // Screen pixels, not world units: a floor wall in world units vanishes
        // to a fraction of a pixel when the whole home is in view.
        // Fasning: a door torn out is drawn dashed, one made new with a heavier line.
        const weight = phase === 'new' ? PHASE_STYLE.newLineScale : 1;
        const phaseDash = phase === 'demolish' ? PHASE_STYLE.demolishDashPx.map((v) => v / zoom) : undefined;
        const strokeWidth = (SYMBOL_PX * weight) / zoom;
        const kind = opening.openingKind ?? 'door';

        const { hinge, leafEnd, arcRotationDeg: hingeAngleDeg } = doorLeaf(
          { edgeStart, edgeEnd, widthWorld, frame },
          opening.openingDirection,
          opening.metadata?.swingSide as 'left' | 'right' | undefined,
        );

        const niche = nicheOf(opening, worldToMm(frame.halfThickness * 2));
        if (niche) {
          const face = frame.halfThickness * niche.side;
          const back = (frame.halfThickness - mmToWorld(niche.depthMM)) * niche.side;
          const off = (p: { x: number; y: number }, d: number) => [p.x + frame.n.x * d, p.y + frame.n.y * d];
          const overhead = openingHeights(opening).sillMM >= OBJECT_STYLE.overheadFromMM;
          const dash = overhead ? OBJECT_STYLE.hiddenDashPx.map((d) => d / zoom) : phaseDash;
          const ink = isSelected ? SELECT_COLOR : symbol;
          const a = off(edgeStart, face), b = off(edgeStart, back), c = off(edgeEnd, back), d = off(edgeEnd, face);
          return (
            <Group key={opening.id}>
              {/* The recess: the wall's fill taken out, the click area of the niche. */}
              <Line name={opening.id} points={[...a, ...b, ...c, ...d]} closed fill={OBJECT_STYLE.paper} hitStrokeWidth={10 / zoom} perfectDrawEnabled={false} />
              {/* Jambs, then the back of the niche as a thin line. */}
              <Line points={[...a, ...b]} stroke={ink} strokeWidth={strokeWidth} dash={dash} listening={false} perfectDrawEnabled={false} />
              <Line points={[...d, ...c]} stroke={ink} strokeWidth={strokeWidth} dash={dash} listening={false} perfectDrawEnabled={false} />
              <Line points={[...b, ...c]} stroke={ink} strokeWidth={OBJECT_STYLE.linePx.outline / zoom} dash={dash} listening={false} perfectDrawEnabled={false} name="niche-back" />
            </Group>
          );
        }

        return (
          <Group key={opening.id}>
            {/* Graphic cut through the wall */}
            <Line
              name={opening.id}
              points={(kind === 'window' ? rect : beyondFaces(rect, frame.n, WALL_EDGE_PX / zoom)).flatMap((p) => [p.x, p.y])}
              closed
              // A wall torn out has no body to cut: paper here would hide the room under it.
              fill={shownPhase(wall, phasing) === 'demolish' ? 'transparent' : '#ffffff'}
              perfectDrawEnabled={false}
            />
            {/* Jamb lines at both edges */}
            {[placement.edgeStart, placement.edgeEnd].map((edge, i) => (
              <Line
                key={i}
                points={[
                  edge.x + frame.n.x * frame.halfThickness,
                  edge.y + frame.n.y * frame.halfThickness,
                  edge.x - frame.n.x * frame.halfThickness,
                  edge.y - frame.n.y * frame.halfThickness,
                ]}
                stroke={stroke}
                strokeWidth={strokeWidth}
                dash={phaseDash}
                listening={false}
                perfectDrawEnabled={false}
              />
            ))}

            {(kind === 'door' || kind === 'balcony_door') && (
              <>
                <Line
                  name={opening.id}
                  points={[hinge.x, hinge.y, leafEnd.x, leafEnd.y]}
                  stroke={stroke}
                  strokeWidth={(LEAF_PX * weight) / zoom}
                  dash={phaseDash}
                  hitStrokeWidth={10 / zoom}
                  perfectDrawEnabled={false}
                />
                <Arc
                  x={hinge.x}
                  y={hinge.y}
                  innerRadius={widthWorld}
                  outerRadius={widthWorld}
                  angle={90}
                  rotation={hingeAngleDeg}
                  stroke={stroke}
                  strokeWidth={(SWING_PX * weight) / zoom}
                  dash={phaseDash}
                  listening={false}
                  perfectDrawEnabled={false}
                />
              </>
            )}

            {(kind === 'window' || kind === 'balcony_door') && (
              <>
                {[-0.5, 0, 0.5].map((offset) => (
                  <Line
                    key={offset}
                    name={opening.id}
                    points={[
                      edgeStart.x + frame.n.x * frame.halfThickness * offset,
                      edgeStart.y + frame.n.y * frame.halfThickness * offset,
                      edgeEnd.x + frame.n.x * frame.halfThickness * offset,
                      edgeEnd.y + frame.n.y * frame.halfThickness * offset,
                    ]}
                    stroke={offset === 0 ? stroke : symbol}
                    strokeWidth={offset === 0 ? strokeWidth : strokeWidth * 0.75}
                    dash={phaseDash}
                    hitStrokeWidth={10 / zoom}
                    perfectDrawEnabled={false}
                  />
                ))}
              </>
            )}

            {kind === 'sliding' && (
              <>
                {/* Two offset leaves overlapping at the middle */}
                <Line
                  name={opening.id}
                  points={[
                    edgeStart.x + frame.n.x * frame.halfThickness * 0.5,
                    edgeStart.y + frame.n.y * frame.halfThickness * 0.5,
                    placement.center.x + frame.u.x * widthWorld * 0.1 + frame.n.x * frame.halfThickness * 0.5,
                    placement.center.y + frame.u.y * widthWorld * 0.1 + frame.n.y * frame.halfThickness * 0.5,
                  ]}
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                  dash={phaseDash}
                  hitStrokeWidth={10 / zoom}
                  perfectDrawEnabled={false}
                />
                <Line
                  name={opening.id}
                  points={[
                    placement.center.x - frame.u.x * widthWorld * 0.1 - frame.n.x * frame.halfThickness * 0.5,
                    placement.center.y - frame.u.y * widthWorld * 0.1 - frame.n.y * frame.halfThickness * 0.5,
                    edgeEnd.x - frame.n.x * frame.halfThickness * 0.5,
                    edgeEnd.y - frame.n.y * frame.halfThickness * 0.5,
                  ]}
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                  dash={phaseDash}
                  hitStrokeWidth={10 / zoom}
                  perfectDrawEnabled={false}
                />
              </>
            )}

            {kind === 'passage' && (
              <Line
                name={opening.id}
                points={[edgeStart.x, edgeStart.y, edgeEnd.x, edgeEnd.y]}
                stroke={stroke}
                // A threshold line is dashed, except while fasning is shown: there dashed means torn out.
                strokeWidth={phasing && phase !== 'demolish' ? OBJECT_STYLE.linePx.hair / zoom : strokeWidth * 0.75}
                dash={phasing ? phaseDash : [6 / zoom, 5 / zoom]}
                hitStrokeWidth={10 / zoom}
                perfectDrawEnabled={false}
              />
            )}
          </Group>
        );
      })}
      {/* End grips on a single selected opening: drag one for the width, the other end stays
          (Shift: the middle stays). On the centre line, across the wall like its jambs. */}
      {selectedIds.length === 1 &&
        (() => {
          const opening = openings.find((o) => o.id === selectedIds[0]);
          const wall = opening && wallsById.get(opening.parentWallId!);
          const placement = opening && wall ? openingPlacement(opening, wall) : null;
          if (!opening || !placement || placement.widthWorld * zoom < 24) return null;
          const angle = (Math.atan2(placement.frame.u.y, placement.frame.u.x) * 180) / Math.PI;
          return (['start', 'end'] as const).map((end) => {
            const at = end === 'start' ? placement.edgeStart : placement.edgeEnd;
            return (
              <Rect
                key={`openingend-${end}`}
                name={`openingend:${opening.id}:${end}`}
                x={at.x}
                y={at.y}
                width={6 / zoom}
                height={10 / zoom}
                offsetX={3 / zoom}
                offsetY={5 / zoom}
                rotation={angle}
                cornerRadius={2 / zoom}
                fill="#ffffff"
                stroke={SELECT_COLOR}
                strokeWidth={1.5 / zoom}
                hitStrokeWidth={8 / zoom}
                perfectDrawEnabled={false}
              />
            );
          });
        })()}
    </>
  );
};
