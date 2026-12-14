/**
 * Mitered wall rendering for the v2 editor.
 *
 * Each wall renders as its outline quad from the wall graph (clean corner and
 * T-junction joins) with its length on the face it is written beside. Selected walls get a
 * highlight plus endpoint handles (dragged via junction.move upstream).
 */

import { hasShapedTop, heightText, wallTopOf } from '../geometry/wallTop';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Line, Circle, Rect, Text, Group, Shape } from 'react-konva';
import { FloorMapShape, LineCoordinates } from '../../types';
import { getWallGraph } from '../geometry/wallGraph';
import { looseEnds } from '../geometry/roomGaps';
import { useEditorUiStore } from '../state/uiStore';
import { mmToWorld } from '../core/units';
import { roomLabelBox, type LabelBox } from '../geometry/roomLabel';
import type { RoomLabelPlacement } from './roomLabels';
import { GLASS_TINT, isGlassWall } from '../../utils/wallGlass';
import { RAILING_CORNER_RADIUS_MM, RAILING_THICKNESS_MM, isBoundary, isPartition, isRailing } from '../../utils/wallKind';
import { railingLines } from '../geometry/railingLines';
import { dimensionRuns } from '../geometry/wallRun';
import { DIM_FONT_PX, dimensionLabels } from '../geometry/dimensionLabels';
import { runFaces, type DimensionReference } from '../geometry/faceLength';
import { OBJECT_STYLE } from '../../objectLibrary/grammar/objectStyle';
import { PHASE_STYLE, shownPhase } from '../phase';
import { usePlanPhasing } from '../phaseState';
import { openingPlacement } from '../geometry/openingGeometry';
import { CORNER_GRIP_GAP_PX, wallCornerTargets } from '../geometry/wallCornerTargets';
import { gapUnderCeilingMM, planCeilingMM } from '../geometry/wallHeight';
import { getAdminDefaults } from '../../canvas/constants';

interface WallsLayerProps {
  shapes: FloorMapShape[];
  planId: string | null;
  selectedIds: string[];
  zoom: number;
  showDimensions: boolean;
  /** Lengths to the walls' faces (the room's inside, the outside) or to their centre lines. */
  dimensionReference?: DimensionReference;
  /** Per-wall finish labels (material · colour code) on the plan (P2). */
  showFinishLabels?: boolean;
  /** Room names on the plan: a length is never written across one. */
  roomLabels?: Map<string, RoomLabelPlacement>;
  /** The objects drawn on the plan: a length steps aside for them when it can. */
  objectBoxes?: LabelBox[];
  /** The selected wall's dimension chain is drawn: its blue length replaces the plain one. */
  chainShown?: boolean;
}

export const WallsLayer: React.FC<WallsLayerProps> = ({
  shapes,
  planId,
  selectedIds,
  zoom,
  showDimensions,
  dimensionReference = 'inside',
  showFinishLabels,
  roomLabels,
  objectBoxes,
  chainShown = true,
}) => {
  const { t } = useTranslation();
  const hoverWallId = useEditorUiStore((s) => s.hoverWallId);
  const graph = getWallGraph(shapes, planId);
  const selected = new Set(selectedIds);
  const wallById = new Map(
    shapes.filter((s) => s.type === 'wall').map((s) => [s.id, s])
  );
  // The plus to draw on shows for the one selected wall, else for the wall under the pointer.
  const plusWallId =
    selectedIds.length === 1 && wallById.has(selectedIds[0])
      ? selectedIds[0]
      : selectedIds.length === 0 && hoverWallId && wallById.has(hoverWallId)
        ? hoverWallId
        : null;
  const drawn = new Set(graph.outlines.map((o) => o.wallId));
  const drawnWalls = shapes.filter((s) => s.type === 'wall' && drawn.has(s.id));
  const railings = shapes.filter((s) => s.type === 'wall' && drawn.has(s.id) && isRailing(s));
  const railingIds = new Set(railings.map((r) => r.id));
  const boundaries = shapes.filter((s) => s.type === 'wall' && drawn.has(s.id) && isBoundary(s) && !s.hidden);
  // Only drawn by their own line: no body, no edge.
  // Every boundary, a hidden one too: none gets a wall's black edge (27 okt: a boundary hidden in Lager drew one).
  const lineOnly = new Set([...railingIds, ...shapes.filter((s) => s.type === 'wall' && drawn.has(s.id) && isBoundary(s)).map((b) => b.id)]);
  // Fasning: a wall torn out is a dashed outline with no body; a new one is drawn darker.
  const phasing = usePlanPhasing();
  const phaseOfWall = (id: string) => (lineOnly.has(id) ? 'existing' : shownPhase(wallById.get(id)!, phasing));
  // Drawn first, so a wall or glass it meets covers the joint.
  const order = (id: string) => (lineOnly.has(id) ? 2 : isGlassWall(wallById.get(id)) || isPartition(wallById.get(id)) ? 1 : 0);
  // A railing torn out is its own run, drawn dashed.
  const railingDemolished = (r: FloorMapShape) => shownPhase(r, phasing) === 'demolish';
  const railingStrokesOf = (set: FloorMapShape[]) =>
    railingLines(
      set.map((r) => {
        const c = r.coordinates as LineCoordinates;
        return { id: r.id, a: { x: c.x1, y: c.y1 }, b: { x: c.x2, y: c.y2 }, thickness: mmToWorld(r.thicknessMM ?? RAILING_THICKNESS_MM) };
      }),
      (id, end) => graph.junctionByWallEnd.get(`${id}:${end}`),
      mmToWorld(RAILING_CORNER_RADIUS_MM)
    );
  const railingStrokes = [
    ...railingStrokesOf(railings.filter((r) => !railingDemolished(r))).map((line) => ({ ...line, demolish: false })),
    ...railingStrokesOf(railings.filter(railingDemolished)).map((line) => ({ ...line, demolish: true })),
  ];
  // The holes doors and passages make in a torn-out wall (its hatch leaves them open).
  const openingGaps = new Map<string, { x: number; y: number }[][]>();
  if (phasing) {
    for (const o of shapes) {
      const host = o.type === 'opening' && o.parentWallId ? wallById.get(o.parentWallId) : undefined;
      if (!host || phaseOfWall(host.id) !== 'demolish') continue;
      const rect = openingPlacement(o, host)?.rect;
      if (rect) openingGaps.set(host.id, [...(openingGaps.get(host.id) ?? []), rect]);
    }
  }
  // Befintligt is drawn light while fasning is shown, so new (black) and rivs (dashed) read at once.
  const lightExisting = (id: string) => phasing && !lineOnly.has(id) && phaseOfWall(id) === 'existing';

  return (
    <>
      {/* The walls read as ONE body, like an architect's plan: every outline
          is stroked first at double width, then every fill covers the inner
          half. Only the edge of the union survives — no seam where two walls
          join, no line across a T, no wedge where an import's ends overlap. */}
      {graph.outlines.map((outline) =>
        wallById.has(outline.wallId) && !lineOnly.has(outline.wallId) && phaseOfWall(outline.wallId) !== 'demolish' ? (
          <Line
            key={`edge-${outline.wallId}`}
            points={outline.points.flatMap((p) => [p.x, p.y])}
            closed
            stroke={lightExisting(outline.wallId) ? PHASE_STYLE.existingWallEdge : '#1f2937'}
            strokeWidth={2 / zoom}
            listening={false}
            perfectDrawEnabled={false}
          />
        ) : null
      )}
      {/* Glass and partitions first, so a solid wall they meet still covers the joint. A glass
          wall is paper between its two hairlines, with a hairline down the
          middle: the architect's glazed partition. */}
      {[...graph.outlines]
        .sort((a, b) => order(b.wallId) - order(a.wallId))
        .map((outline) => {
          const wall = wallById.get(outline.wallId);
          if (!wall) return null;
          // A room boundary hidden in Lager: still closes the room, neither drawn nor clickable.
          if (wall.hidden && isBoundary(wall)) return null;
          if (lineOnly.has(outline.wallId)) {
            // No fill of its own: only there to be clicked. The lines come below.
            const c = wall.coordinates as LineCoordinates;
            return isBoundary(wall) ? (
              <Line
                key={outline.wallId}
                name={outline.wallId}
                points={[c.x1, c.y1, c.x2, c.y2]}
                stroke="transparent"
                strokeWidth={1 / zoom}
                hitStrokeWidth={10 / zoom}
                perfectDrawEnabled={false}
              />
            ) : (
              <Line
                key={outline.wallId}
                name={outline.wallId}
                points={outline.points.flatMap((p) => [p.x, p.y])}
                closed
                fill="transparent"
                perfectDrawEnabled={false}
              />
            );
          }
          const glass = isGlassWall(wall);
          // A shower wall or half wall: drawn light inside a hairline, as an architect draws what does not reach the ceiling.
          const partition = isPartition(wall);
          const phase = phaseOfWall(outline.wallId);
          if (phase === 'demolish') {
            // No body: only there to be clicked. Its dashed outline comes below.
            return (
              <Line
                key={outline.wallId}
                name={outline.wallId}
                points={outline.points.flatMap((p) => [p.x, p.y])}
                closed
                fill="transparent"
                perfectDrawEnabled={false}
              />
            );
          }
          const light = lightExisting(outline.wallId);
          const body = phase === 'new' ? PHASE_STYLE.newWallFill : light ? PHASE_STYLE.existingWallFill : '#4b5563';
          const partitionFill = phase === 'new' ? PHASE_STYLE.newPartitionFill : light ? '#e5e7eb' : '#d1d5db';
          return (
            <Line
              key={outline.wallId}
              name={outline.wallId}
              points={outline.points.flatMap((p) => [p.x, p.y])}
              closed
              fill={glass ? GLASS_TINT : partition ? partitionFill : body}
              // Seals the anti-aliased hairline where two mitred fills meet.
              stroke={glass ? GLASS_TINT : partition ? partitionFill : body}
              strokeWidth={(partition ? 1 : 0.6) / zoom}
              perfectDrawEnabled={false}
            />
          );
        })}
      {shapes
        .filter((s) => s.type === 'wall' && isGlassWall(s) && wallById.has(s.id) && graph.outlines.some((o) => o.wallId === s.id) && phaseOfWall(s.id) !== 'demolish')
        .map((wall) => {
          const c = wall.coordinates as LineCoordinates;
          return (
            <Line
              key={`glass-${wall.id}`}
              points={[c.x1, c.y1, c.x2, c.y2]}
              stroke={lightExisting(wall.id) ? PHASE_STYLE.existingWallEdge : '#1f2937'}
              strokeWidth={(phaseOfWall(wall.id) === 'new' ? PHASE_STYLE.newHairlinePx : 0.6) / zoom}
              listening={false}
              perfectDrawEnabled={false}
            />
          );
        })}
      {/* Rivs: the wall's outline dashed, nothing inside, as on a rivningsritning. */}
      {phasing &&
        graph.outlines
          .filter((o) => wallById.has(o.wallId) && phaseOfWall(o.wallId) === 'demolish')
          .flatMap((outline) => [
            // A sparse grey hatch inside, so a wall that goes never reads as a doorway.
            <Shape
              key={`demolish-hatch-${outline.wallId}`}
              listening={false}
              perfectDrawEnabled={false}
              sceneFunc={(context) => {
                const c = context._context as CanvasRenderingContext2D;
                const xs = outline.points.map((p) => p.x), ys = outline.points.map((p) => p.y);
                const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
                const step = PHASE_STYLE.demolishHatchPx / zoom;
                c.save();
                c.beginPath();
                outline.points.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
                c.closePath();
                // Not across its doors and passages: the gap stays a gap.
                for (const gap of openingGaps.get(outline.wallId) ?? []) {
                  gap.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
                  c.closePath();
                }
                c.clip('evenodd');
                c.beginPath();
                for (let d = x0 - (y1 - y0); d < x1; d += step) {
                  c.moveTo(d, y1);
                  c.lineTo(d + (y1 - y0), y0);
                }
                c.strokeStyle = OBJECT_STYLE.hiddenInk;
                c.lineWidth = OBJECT_STYLE.linePx.hair / zoom;
                c.stroke();
                c.restore();
              }}
            />,
            <Line
              key={`demolish-${outline.wallId}`}
              name="wall-demolish"
              points={outline.points.flatMap((p) => [p.x, p.y])}
              closed
              stroke={PHASE_STYLE.demolishInk}
              strokeWidth={PHASE_STYLE.demolishLinePx / zoom}
              dash={PHASE_STYLE.demolishDashPx.map((v) => v / zoom)}
              listening={false}
              perfectDrawEnabled={false}
            />,
          ])}
      {/* A room boundary: where two rooms meet with no wall, a fine dashed line. */}
      {boundaries.map((b) => {
        const c = b.coordinates as LineCoordinates;
        return (
          <Line
            key={`boundary-${b.id}`}
            points={[c.x1, c.y1, c.x2, c.y2]}
            stroke={OBJECT_STYLE.hiddenInk}
            strokeWidth={OBJECT_STYLE.linePx.hair / zoom}
            dash={OBJECT_STYLE.hiddenDashPx.map((v) => v / zoom)}
            listening={false}
            perfectDrawEnabled={false}
          />
        );
      })}
      {/* Jossi's railing: two grey hairlines, round at the corners. */}
      {railingStrokes.map((line, i) => (
        <Line
          key={`railing-${i}`}
          name={line.demolish ? 'railing-demolish' : undefined}
          points={line.points.flatMap((p) => [p.x, p.y])}
          closed={line.closed}
          stroke={line.demolish ? PHASE_STYLE.demolishInk : OBJECT_STYLE.hiddenInk}
          strokeWidth={(line.demolish ? PHASE_STYLE.demolishLinePx : OBJECT_STYLE.linePx.hair) / zoom}
          dash={line.demolish ? PHASE_STYLE.demolishDashPx.map((v) => v / zoom) : undefined}
          listening={false}
          perfectDrawEnabled={false}
        />
      ))}
      {graph.outlines
        .filter((outline) => selected.has(outline.wallId))
        .map((outline) => (
          <Line
            key={`sel-${outline.wallId}`}
            points={outline.points.flatMap((p) => [p.x, p.y])}
            closed
            fill="#bfdbfe"
            stroke="#2563eb"
            strokeWidth={1 / zoom}
            listening={false}
            perfectDrawEnabled={false}
          />
        ))}

      {/* End grips, just inside each end of a single selected wall: they move
          this wall's end alone (the corner circle moves every wall there). Drop
          one on another wall and it stands on it as a T. */}
      {selectedIds.length === 1 &&
        (() => {
          const wall = wallById.get(selectedIds[0]);
          if (!wall) return null;
          const c = wall.coordinates as LineCoordinates;
          const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
          if (L * zoom < 60) return null;
          const ux = (c.x2 - c.x1) / L, uy = (c.y2 - c.y1) / L;
          const inset = Math.min(18 / zoom, L / 4);
          const angle = (Math.atan2(uy, ux) * 180) / Math.PI;
          return (['start', 'end'] as const).map((end) => {
            const x = end === 'start' ? c.x1 + ux * inset : c.x2 - ux * inset;
            const y = end === 'start' ? c.y1 + uy * inset : c.y2 - uy * inset;
            return (
              <Rect
                key={`wallend-${end}`}
                name={`wallend:${wall.id}:${end}`}
                x={x}
                y={y}
                width={10 / zoom}
                height={6 / zoom}
                offsetX={5 / zoom}
                offsetY={3 / zoom}
                rotation={angle}
                cornerRadius={2 / zoom}
                fill="#ffffff"
                stroke="#2563eb"
                strokeWidth={1.5 / zoom}
                hitStrokeWidth={8 / zoom}
                perfectDrawEnabled={false}
              />
            );
          });
        })()}

      {/* Rundat hörn: a small grip just inside each corner of a single selected wall, where
          exactly one other wall meets it. Drag it into the bend to round the corner; a click
          opens the radius in Väggdetaljer. */}
      {selectedIds.length === 1 &&
        wallById.has(selectedIds[0]) &&
        wallCornerTargets(shapes, planId, selectedIds[0]).map((c) => {
          const d = c.insideReach + CORNER_GRIP_GAP_PX / zoom;
          return (
            <Rect
              key={`cornergrip-${c.end}`}
              name={`cornerradius:${selectedIds[0]}:${c.end}`}
              x={c.at.x + c.bisector.x * d}
              y={c.at.y + c.bisector.y * d}
              width={8 / zoom}
              height={8 / zoom}
              offsetX={4 / zoom}
              offsetY={4 / zoom}
              rotation={45}
              fill={c.radiusMM > 0 ? '#2563eb' : '#ffffff'}
              stroke="#2563eb"
              strokeWidth={1.5 / zoom}
              hitStrokeWidth={8 / zoom}
              perfectDrawEnabled={false}
              onMouseEnter={(ev) => {
                const container = ev.target.getStage()?.container();
                if (!container) return;
                container.style.cursor = 'move';
                container.title = c.radiusMM > 0
                  ? t('wallCorner.gripHintRound', 'Rundat hörn {{mm}} mm. Dra för att ändra, klicka för att skriva måttet', { mm: c.radiusMM.toLocaleString('sv-SE') })
                  : t('wallCorner.gripHint', 'Dra in i hörnet för att runda det, klicka för att skriva måttet');
              }}
              onMouseLeave={(ev) => {
                const container = ev.target.getStage()?.container();
                if (!container) return;
                container.style.cursor = '';
                container.title = '';
              }}
            />
          );
        })}

      {/* A plus beyond each FREE end of a single selected wall: click to draw on
          from there. Outside the end, so it never sits on the end grip (inside)
          or the corner circle (on the end); a corner has no plus. */}
      {plusWallId &&
        looseEnds(shapes, planId)
          .filter((e) => e.wall.id === plusWallId)
          .map(({ end, at }) => {
            const c = wallById.get(plusWallId)!.coordinates as LineCoordinates;
            const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) || 1;
            const out = end === 'end' ? 1 : -1;
            const gap = 16 / zoom;
            const x = at.x + ((c.x2 - c.x1) / L) * out * gap;
            const y = at.y + ((c.y2 - c.y1) / L) * out * gap;
            const arm = 3.5 / zoom;
            return (
              <Group key={`plus-${end}`} x={x} y={y}>
                <Circle
                  name={`wallplus:${plusWallId}:${end}`}
                  radius={7 / zoom}
                  fill="#ffffff"
                  stroke="#2563eb"
                  strokeWidth={1.5 / zoom}
                  hitStrokeWidth={6 / zoom}
                  perfectDrawEnabled={false}
                  onMouseEnter={(ev) => {
                    const container = ev.target.getStage()?.container();
                    if (!container) return;
                    container.style.cursor = 'crosshair';
                    container.title = t('floormap.wallPlus.hint', 'Rita vidare härifrån');
                  }}
                  onMouseLeave={(ev) => {
                    const container = ev.target.getStage()?.container();
                    if (!container) return;
                    container.style.cursor = '';
                    container.title = '';
                  }}
                />
                <Line points={[-arm, 0, arm, 0]} stroke="#2563eb" strokeWidth={1.5 / zoom} listening={false} perfectDrawEnabled={false} />
                <Line points={[0, -arm, 0, arm]} stroke="#2563eb" strokeWidth={1.5 / zoom} listening={false} perfectDrawEnabled={false} />
              </Group>
            );
          })}

      {/* Junction handles for selected walls. A rounded corner's sits on the bend's
          centre line, not on the sharp corner point that now lies outside the wall. */}
      {graph.junctions
        .filter((j) => j.ends.some((e) => selected.has(e.wallId)))
        .map((j) => {
          const f = graph.fillets.get(j);
          const seam = f ? { x: f.centre.x - f.bisector.x * f.radius, y: f.centre.y - f.bisector.y * f.radius } : j.at;
          return { j, seam, bend: !!f };
        })
        .map(({ j, seam, bend }) => (
          <Circle
            key={j.id}
            name={`junction:${j.at.x.toFixed(2)}:${j.at.y.toFixed(2)}${bend ? ':bend' : ''}`}
            x={seam.x}
            y={seam.y}
            radius={6 / zoom}
            fill="#ffffff"
            stroke="#2563eb"
            strokeWidth={2 / zoom}
            perfectDrawEnabled={false}
          />
        ))}

      {/* Wall lengths: the face on the side the figure stands, inside or outside */}
      {showDimensions &&
        dimensionLabels(
          dimensionRuns(
            graph.outlines.map((o) => wallById.get(o.wallId)).filter((w): w is FloorMapShape => !!w && !isBoundary(w)),
            graph.outlines.map((o) => wallById.get(o.wallId)).filter((w): w is FloorMapShape => !!w),
            mmToWorld(1),
          ),
          zoom,
          [...(roomLabels?.values() ?? [])].map((l) => roomLabelBox(l.anchor, l.label, zoom, l.span)),
          objectBoxes,
          (run) => ({
            ...runFaces(run, drawnWalls, shapes, planId, dimensionReference),
            // Mittlinjen is never silent: the figure says it is not what the tape measure reads (blind review 4 nov).
            suffix: dimensionReference === 'centre' ? t('floormap.wallLength.centre', 'väggmitt') : undefined,
          }),
        )
          .map((d, i) => (
          // Clickable (name="dim:<wallId>:<face>") — the select tool opens an inline
          // length editor for that face; typing a new value moves the wall's freer endpoint.
          // A length over several pieces is read, not typed: no piece is that long.
          // One wall selected: its chain writes the length in blue, so the plain figure is not
          // drawn under it ("6 600 mm" twice, blind review 22 okt); it stays clickable.
          <Text
            // A run's key (wall id and start) can repeat: both faces of one wall, or a wall measured from two
            // rooms. React then reuses the wrong label and an undone length stays on screen (scene, 4 nov).
            key={`dim-${d.key}-${d.face ?? 'run'}-${i}`}
            name={d.wallId ? `dim:${d.wallId}:${d.face}` : undefined}
            x={d.x}
            y={d.y}
            offsetX={d.width / 2}
            offsetY={d.offsetY}
            text={d.text}
            fontSize={DIM_FONT_PX / zoom}
            fill="#374151"
            opacity={chainShown && selectedIds.length === 1 && d.wallId === plusWallId ? 0 : 1}
            rotation={d.angle}
            perfectDrawEnabled={false}
          />
        ))}

      {/* Per-wall finish labels (P2): the surface instruction from the wall
          view — material · colour code — readable on the plan itself. */}
      {showFinishLabels &&
        graph.outlines.map((outline) => {
          const wall = wallById.get(outline.wallId);
          if (!wall) return null;
          const label = [wall.material, wall.treatmentColor].filter(Boolean).join(' · ');
          if (!label) return null;
          const c = wall.coordinates as LineCoordinates;
          const length = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
          if (length * zoom < 50) return null; // too small to label
          const midX = (c.x1 + c.x2) / 2;
          const midY = (c.y1 + c.y2) / 2;
          let angle = (Math.atan2(c.y2 - c.y1, c.x2 - c.x1) * 180) / Math.PI;
          if (angle > 90 || angle < -90) angle += 180;
          return (
            <Text
              key={`finish-${outline.wallId}`}
              x={midX}
              y={midY}
              offsetY={-8 / zoom}
              text={label}
              fontSize={9 / zoom}
              fill="#6b7280"
              rotation={angle}
              align="center"
              offsetX={(label.length * 2.3) / zoom}
              listening={false}
              perfectDrawEnabled={false}
            />
          );
        })}

      {/* Halvväggen: a wall below the ceiling says its height beside it, as the architect writes "h 2 150". */}
      {showDimensions &&
        (() => {
          const fallback = getAdminDefaults().wallHeightMM;
          const ceiling = planCeilingMM(shapes, planId, fallback);
          return drawnWalls.map((wall) => {
            // A shaped top (sloping, rounded) always says its heights: the plan cannot show it otherwise.
            if (isBoundary(wall) || wall.hidden || (gapUnderCeilingMM(wall, ceiling, fallback) === null && !hasShapedTop(wall))) return null;
            const c = wall.coordinates as LineCoordinates;
            if (Math.hypot(c.x2 - c.x1, c.y2 - c.y1) * zoom < 40) return null;
            let angle = (Math.atan2(c.y2 - c.y1, c.x2 - c.x1) * 180) / Math.PI;
            if (angle > 90 || angle < -90) angle += 180;
            const text = heightText(wallTopOf({ ...wall, heightMM: wall.heightMM ?? fallback }));
            const width = text.length * 5.2;
            return (
              <Text
                key={`height-${wall.id}`}
                x={(c.x1 + c.x2) / 2}
                y={(c.y1 + c.y2) / 2}
                offsetX={width / 2 / zoom}
                offsetY={-(mmToWorld((wall.thicknessMM ?? 100) / 2) + 3 / zoom)}
                width={width / zoom}
                align="center"
                text={text}
                fontSize={9 / zoom}
                fontStyle="italic"
                fill="#6b7280"
                rotation={angle}
                listening={false}
                perfectDrawEnabled={false}
                name="wall-height-label"
              />
            );
          });
        })()}
    </>
  );
};
