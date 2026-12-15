/**
 * Overlay rendering — pure function of the editor ui store.
 *
 * Draft wall polyline with live mm label (and typed dimension input), snap
 * glyphs, alignment guides with distance badges, and the marquee box.
 * Everything here is non-interactive (listening=false on the parent layer).
 */

import React, { useMemo } from 'react';
import type { FloorMapShape } from '../../types';
import { Line, Circle, Rect, Text, Group, Shape } from 'react-konva';
import { useEditorUiStore, Measurement, SnapGlyph, SnapGuideLine } from '../state/uiStore';
import { formatWorldAsMm } from '../core/units';
import i18n from '@/i18n/config';
import { useFloorMapStore } from '../../store';
import { shapeOutline } from '../geometry/outline';
import { hoverOutline } from '../tools/hoverTarget';
import { useImportDock } from '../review/dockState';
import { pairGap } from '../objects/pairGap';
import { worldPerMm } from '../core/units';

/** A finished measure-tool distance: line, end ticks, centered mm badge. */
const MeasurementMark: React.FC<{ m: Measurement; px: (n: number) => number; color?: string }> = ({ m, px, color = '#dc2626' }) => {
  const dx = m.to.x - m.from.x;
  const dy = m.to.y - m.from.y;
  const length = Math.hypot(dx, dy) || 1;
  const tick = px(6);
  const nx = (-dy / length) * tick;
  const ny = (dx / length) * tick;
  const midX = (m.from.x + m.to.x) / 2;
  const midY = (m.from.y + m.to.y) / 2;
  const label = formatWorldAsMm(length);
  const labelWidth = px(label.length * 6.5 + 12);
  return (
    <Group listening={false}>
      <Line
        points={[m.from.x, m.from.y, m.to.x, m.to.y]}
        stroke={color}
        strokeWidth={px(1.5)}
        perfectDrawEnabled={false}
      />
      {[m.from, m.to].map((p, i) => (
        <Line
          key={i}
          points={[p.x - nx, p.y - ny, p.x + nx, p.y + ny]}
          stroke={color}
          strokeWidth={px(1.5)}
          perfectDrawEnabled={false}
        />
      ))}
      <Rect
        x={midX - labelWidth / 2}
        y={midY - px(22)}
        width={labelWidth}
        height={px(16)}
        fill={color}
        cornerRadius={px(3)}
        perfectDrawEnabled={false}
      />
      <Text
        x={midX - labelWidth / 2}
        y={midY - px(18.5)}
        width={labelWidth}
        align="center"
        text={label}
        fontSize={px(10)}
        fill="#ffffff"
        perfectDrawEnabled={false}
      />
    </Group>
  );
};

/**
 * A wall held straight while dragged (Shift, or a drag near square): a dashed line from the fixed point on
 * past what is dragged, and "rak" / "45°" beside the fixed point, so it reads which wall is straightened.
 */
const LockGuide: React.FC<{ guide: SnapGuideLine; px: (n: number) => number }> = ({ guide, px }) => {
  const dx = guide.to.x - guide.from.x;
  const dy = guide.to.y - guide.from.y;
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length, uy = dy / length;
  const past = px(40);
  return (
    <Group listening={false} name="snap-lock-guide">
      <Line
        points={[guide.from.x - ux * past, guide.from.y - uy * past, guide.to.x + ux * past, guide.to.y + uy * past]}
        stroke="#db2777"
        strokeWidth={px(1)}
        dash={[px(6), px(4)]}
        perfectDrawEnabled={false}
      />
      {guide.distanceLabel && (
        <Group x={guide.from.x + ux * px(22) - uy * px(14)} y={guide.from.y + uy * px(22) + ux * px(14)}>
          <Rect
            x={-px(guide.distanceLabel.length * 3 + 4)}
            y={-px(7)}
            width={px(guide.distanceLabel.length * 6 + 8)}
            height={px(14)}
            fill="#ffffff"
            stroke="#db2777"
            strokeWidth={px(0.5)}
            cornerRadius={px(7)}
            perfectDrawEnabled={false}
          />
          <Text
            name="snap-lock-label"
            x={-px(guide.distanceLabel.length * 3)}
            y={-px(5)}
            text={guide.distanceLabel}
            fontSize={px(10)}
            fill="#db2777"
            perfectDrawEnabled={false}
          />
        </Group>
      )}
    </Group>
  );
};

/** A live gap while dragging or resizing an object: blue line, end ticks, badge on the line. */
const DistanceGuide: React.FC<{ guide: SnapGuideLine; px: (n: number) => number }> = ({ guide, px }) => {
  const dx = guide.to.x - guide.from.x;
  const dy = guide.to.y - guide.from.y;
  const length = Math.hypot(dx, dy) || 1;
  const tick = px(4);
  const nx = (-dy / length) * tick;
  const ny = (dx / length) * tick;
  const midX = (guide.from.x + guide.to.x) / 2;
  const midY = (guide.from.y + guide.to.y) / 2;
  const label = guide.distanceLabel ?? '';
  const labelWidth = px(label.length * 6 + 10);
  return (
    <Group listening={false}>
      <Line
        points={[guide.from.x, guide.from.y, guide.to.x, guide.to.y]}
        stroke={DISTANCE_COLOR}
        strokeWidth={px(1)}
        perfectDrawEnabled={false}
      />
      {[guide.from, guide.to].map((p, i) => (
        <Line
          key={i}
          points={[p.x - nx, p.y - ny, p.x + nx, p.y + ny]}
          stroke={DISTANCE_COLOR}
          strokeWidth={px(1)}
          perfectDrawEnabled={false}
        />
      ))}
      {label && (
        <>
          <Rect
            x={midX - labelWidth / 2}
            y={midY - px(8)}
            width={labelWidth}
            height={px(16)}
            fill={DISTANCE_COLOR}
            cornerRadius={px(8)}
            perfectDrawEnabled={false}
          />
          <Text
            x={midX - labelWidth / 2}
            y={midY - px(4.5)}
            width={labelWidth}
            align="center"
            text={label}
            fontSize={px(10)}
            fill="#ffffff"
            perfectDrawEnabled={false}
          />
        </>
      )}
    </Group>
  );
};

const DISTANCE_COLOR = '#2563eb';
/** Every snap marker, one colour: the shape tells which snap it is. */
const SNAP_COLOR = '#dc2626';
/** The selection's blue: hover promises what a click will select. */
const HOVER_COLOR = '#2563eb';

interface OverlayLayerProps {
  zoom: number;
}

/** ⊥ on the wall a new wall will meet as a T: the bar along the wall, the stem across it. */
const TeeGlyph: React.FC<{ at: { x: number; y: number }; angle: number; px: (n: number) => number }> = ({ at, angle, px }) => (
  <Group x={at.x} y={at.y} rotation={(angle * 180) / Math.PI} listening={false}>
    <Line points={[-px(7), 0, px(7), 0]} stroke={GLYPH_COLORS.tee} strokeWidth={px(2)} perfectDrawEnabled={false} />
    <Line points={[0, 0, 0, -px(9)]} stroke={GLYPH_COLORS.tee} strokeWidth={px(2)} perfectDrawEnabled={false} />
  </Group>
);

const GLYPH_COLORS: Record<string, string> = {
  tee: SNAP_COLOR,
  endpoint: SNAP_COLOR,
  midpoint: SNAP_COLOR,
  perpendicular: SNAP_COLOR,
  extension: SNAP_COLOR,
  alignment: '#db2777',
  grid: '#9ca3af',
  ortho: '#2563eb',
};

/**
 * The CAD snap markers: the shape says what snapped, one colour for all of
 * them (AutoCAD's convention). Square = end point, triangle = middle,
 * right-angle mark = square to the wall, small cross = along a wall's own line.
 */
const SnapMarker: React.FC<{ glyph: SnapGlyph; px: (n: number) => number }> = ({ glyph, px }) => {
  const { at, kind } = glyph;
  const color = GLYPH_COLORS[kind] ?? '#6b7280';
  const stroke = px(1.5);
  const r = px(6);
  if (kind === 'endpoint') {
    return <Rect x={at.x - r} y={at.y - r} width={r * 2} height={r * 2} stroke={color} strokeWidth={stroke} listening={false} perfectDrawEnabled={false} name="snap-endpoint" />;
  }
  if (kind === 'midpoint') {
    const h = r * 1.15;
    return <Line points={[at.x, at.y - h, at.x + h, at.y + h * 0.75, at.x - h, at.y + h * 0.75]} closed stroke={color} strokeWidth={stroke} listening={false} perfectDrawEnabled={false} name="snap-midpoint" />;
  }
  if (kind === 'perpendicular') {
    // ⊾: a short piece of the wall and the square corner standing on it.
    return (
      <Group x={at.x} y={at.y} rotation={((glyph.angle ?? 0) * 180) / Math.PI} listening={false} name="snap-perpendicular">
        <Line points={[-r * 1.3, 0, r * 1.3, 0]} stroke={color} strokeWidth={stroke} perfectDrawEnabled={false} />
        <Line points={[0, -r * 1.3, 0, 0]} stroke={color} strokeWidth={stroke} perfectDrawEnabled={false} />
        <Line points={[0, -r * 0.6, r * 0.6, -r * 0.6, r * 0.6, 0]} stroke={color} strokeWidth={stroke} perfectDrawEnabled={false} />
      </Group>
    );
  }
  if (kind === 'extension') {
    const k = r * 0.7;
    return (
      <Group x={at.x} y={at.y} listening={false} name="snap-extension">
        <Line points={[-k, -k, k, k]} stroke={color} strokeWidth={stroke} perfectDrawEnabled={false} />
        <Line points={[-k, k, k, -k]} stroke={color} strokeWidth={stroke} perfectDrawEnabled={false} />
      </Group>
    );
  }
  return <Circle x={at.x} y={at.y} radius={px(5)} stroke={color} strokeWidth={px(2)} perfectDrawEnabled={false} />;
};

/** The plan around what the import asks about: muted, still readable. */
const ASKED_VEIL = 'rgba(75, 85, 99, 0.28)';

const NO_SHAPES: FloorMapShape[] = [];

export const OverlayLayer: React.FC<OverlayLayerProps> = ({ zoom }) => {
  const draftPoints = useEditorUiStore((s) => s.draftPoints);
  const draftCursor = useEditorUiStore((s) => s.draftCursor);
  const draftLabel = useEditorUiStore((s) => s.draftLabel);
  const activeTool = useFloorMapStore((s) => s.activeTool);
  const dimensionInput = useEditorUiStore((s) => s.dimensionInput);
  const snapGlyphs = useEditorUiStore((s) => s.snapGlyphs);
  const snapGuides = useEditorUiStore((s) => s.snapGuides);
  const draftFace = useEditorUiStore((s) => s.draftFace);
  const marquee = useEditorUiStore((s) => s.marquee);
  const openingGhost = useEditorUiStore((s) => s.openingGhost);
  const measurements = useEditorUiStore((s) => s.measurements);
  const questionTarget = useEditorUiStore((s) => s.questionTarget);
  const questionAlso = useEditorUiStore((s) => s.questionAlso);
  // Only while a question is open: the overlay must not redraw on every edit otherwise.
  const shapes = useFloorMapStore((s) => (questionTarget ? s.shapes : NO_SHAPES));
  const askedOutlines = useMemo(() => {
    const ids = questionTarget ? [questionTarget, ...questionAlso] : [];
    return ids.map((id) => shapes.find((sh) => sh.id === id)).filter(Boolean).map((sh) => shapeOutline(sh!)).filter((o) => o && o.length >= 2) as { x: number; y: number }[][];
  }, [questionTarget, questionAlso, shapes]);

  // A new version's difference in hand: where rev B puts it, dashed over the plan (import-review-dock).
  const diffGhost = useImportDock((s) => s.ghost);

  // Hover: the hovered wall/object, unless it is already selected (its own outline shows then).
  const hoverId = useEditorUiStore((s) => s.hoverShapeId);
  const hoverPool = useFloorMapStore((s) => (hoverId ? s.shapes : NO_SHAPES));
  const hoverSelected = useFloorMapStore((s) => !!hoverId && s.selectedShapeIds.includes(hoverId));
  const hoverPoints = useMemo(() => {
    const shape = hoverId && !hoverSelected ? hoverPool.find((s) => s.id === hoverId) : null;
    return shape ? hoverOutline(shape, hoverPool) : null;
  }, [hoverId, hoverSelected, hoverPool]);

  // A legend row under the pointer: what it is about, lit (Teckenförklaringen § 6.3).
  const litIds = useEditorUiStore((s) => s.litShapeIds);
  const litPool = useFloorMapStore((s) => (litIds.length ? s.shapes : NO_SHAPES));
  const litOutlines = useMemo(
    () => litIds.map((id) => litPool.find((sh) => sh.id === id)).filter(Boolean).map((sh) => shapeOutline(sh!)).filter((o) => o && o.length >= 2) as { x: number; y: number }[][],
    [litIds, litPool]
  );

  // Two things selected: the free gap between them on the plan (a gap in height is in the row only).
  const pairIds = useFloorMapStore((s) => (s.selectedShapeIds.length === 2 ? s.selectedShapeIds.join('|') : ''));
  const pairPool = useFloorMapStore((s) => (pairIds ? s.shapes : NO_SHAPES));
  const pairLine = useMemo((): Measurement | null => {
    if (!pairIds) return null;
    const [a, b] = pairIds.split('|').map((id) => pairPool.find((s) => s.id === id));
    const objectish = (s: FloorMapShape | undefined) => s && s.type !== 'wall' && s.type !== 'opening' && s.type !== 'room';
    const g = objectish(a) && objectish(b) ? pairGap(a!, b!) : null;
    if (!g || g.axis === 'z') return null;
    const k = worldPerMm();
    return { from: { x: g.from.x * k, y: g.from.y * k }, to: { x: g.to.x * k, y: g.to.y * k } };
  }, [pairIds, pairPool]);

  const px = (n: number) => n / zoom;

  const committedFlat = draftPoints.flatMap((p) => [p.x, p.y]);
  const anchor = draftPoints[draftPoints.length - 1];
  // A typed figure gets its unit; a tool that wrote its own unit (the room tool's "mm invändigt") keeps it.
  // The wall tool types a centre-line length, and says so (F406).
  const typedUnit = activeTool === 'wall' ? `mm ${i18n.t('floormap.wallLength.centre', 'väggmitt')}` : 'mm';
  const label = dimensionInput ? (/mm/.test(dimensionInput) ? `${dimensionInput} ⏎` : `${dimensionInput} ${typedUnit} ⏎`) : draftLabel;

  return (
    <>
      {diffGhost?.map((g, i) => (
        <Line
          key={`diff-ghost-${i}`}
          points={g.points.flatMap((p) => [p.x, p.y])}
          closed={g.closed}
          stroke={g.tone === 'after' ? '#2563eb' : g.tone === 'before' ? '#6b7280' : '#dc2626'}
          strokeWidth={px(g.tone === 'after' ? 2.5 : 2)}
          dash={g.tone === 'after' ? undefined : [px(7), px(4)]}
          listening={false}
          perfectDrawEnabled={false}
          name="import-diff-ghost"
        />
      ))}
      {/* Hover: one hairline in the selection's blue, nothing filled. */}
      {hoverPoints && !marquee && (
        <Line
          points={hoverPoints.flatMap((p) => [p.x, p.y])}
          closed
          stroke={HOVER_COLOR}
          strokeWidth={px(1)}
          listening={false}
          perfectDrawEnabled={false}
          name="hover-outline"
        />
      )}

      {litOutlines.map((o, i) => (
        <Line
          key={`legend-lit-${i}`}
          points={o.flatMap((p) => [p.x, p.y])}
          closed
          stroke={HOVER_COLOR}
          strokeWidth={px(1.5)}
          listening={false}
          perfectDrawEnabled={false}
          name="legend-lit"
        />
      ))}

      {/* Two things selected: the free gap between them, face to face (Carl 10 dec). Blue like the drag guides. */}
      {pairLine && <MeasurementMark m={pairLine} px={px} color="#2563eb" />}

      {/* Laid-down measurements */}
      {measurements.map((m, i) => (
        <MeasurementMark key={i} m={m} px={px} />
      ))}

      {/* Committed draft polyline */}
      {draftPoints.length >= 2 && (
        <Line
          points={committedFlat}
          stroke="#2563eb"
          strokeWidth={px(2)}
          dash={[px(6), px(4)]}
          perfectDrawEnabled={false}
        />
      )}

      {/* Rubber-band segment */}
      {anchor && draftCursor && (
        <Line
          points={[anchor.x, anchor.y, draftCursor.x, draftCursor.y]}
          stroke="#2563eb"
          strokeWidth={px(2)}
          dash={[px(6), px(4)]}
          perfectDrawEnabled={false}
        />
      )}

      {/* The room tool's inside face: a hairline, solid, inside the dashed centre lines. */}
      {draftFace && (
        <Line
          points={draftFace.flatMap((p) => [p.x, p.y])}
          closed
          stroke="#2563eb"
          strokeWidth={px(1)}
          listening={false}
          perfectDrawEnabled={false}
          name="draft-inside-face"
        />
      )}

      {/* Draft vertices */}
      {draftPoints.map((p, i) => (
        <Circle
          key={i}
          x={p.x}
          y={p.y}
          radius={px(4)}
          fill="#ffffff"
          stroke="#2563eb"
          strokeWidth={px(1.5)}
          perfectDrawEnabled={false}
        />
      ))}

      {/* Live length / typed dimension label at the cursor. A readout with no
          draft (resize, rotate) is a blue pill like the distance guides. */}
      {draftCursor && label && (
        <Group x={draftCursor.x} y={draftCursor.y} listening={false}>
          <Rect
            x={px(12)}
            y={px(-28)}
            width={px(label.length * 7.5 + 16)}
            height={px(20)}
            fill={dimensionInput ? '#1d4ed8' : draftPoints.length === 0 ? DISTANCE_COLOR : '#111827'}
            cornerRadius={draftPoints.length === 0 ? px(10) : px(4)}
            opacity={0.9}
            perfectDrawEnabled={false}
          />
          <Text
            x={px(20)}
            y={px(-23)}
            text={label}
            fontSize={px(11)}
            fill="#ffffff"
            perfectDrawEnabled={false}
          />
        </Group>
      )}

      {/* Alignment guides (pink, dashed) and measured gaps (blue, ticked) */}
      {snapGuides.map((g, i) =>
        g.kind === 'distance' ? (
          <DistanceGuide key={i} guide={g} px={px} />
        ) : g.kind === 'lock' ? (
          <LockGuide key={i} guide={g} px={px} />
        ) : (
          <React.Fragment key={i}>
            <Line
              points={[g.from.x, g.from.y, g.to.x, g.to.y]}
              stroke="#db2777"
              strokeWidth={px(1)}
              dash={[px(4), px(3)]}
              perfectDrawEnabled={false}
            />
            {g.distanceLabel && (
              <Text
                x={(g.from.x + g.to.x) / 2}
                y={(g.from.y + g.to.y) / 2 - px(14)}
                text={g.distanceLabel}
                fontSize={px(10)}
                fill="#db2777"
                perfectDrawEnabled={false}
              />
            )}
          </React.Fragment>
        )
      )}

      {/* Snap glyphs */}
      {snapGlyphs.map((glyph, i) =>
        glyph.kind === 'tee' ? (
          <TeeGlyph key={i} at={glyph.at} angle={glyph.angle ?? 0} px={px} />
        ) : (
          <SnapMarker key={i} glyph={glyph} px={px} />
        )
      )}

      {/* What the import is asking about: the rest of the plan greyed, the thing itself outlined. */}
      {askedOutlines.length > 0 && (
        <>
          <Shape
            sceneFunc={(ctx) => {
              const far = px(1e5);
              const [first] = askedOutlines[0];
              ctx.beginPath();
              ctx.rect(first.x - far, first.y - far, far * 2, far * 2);
              for (const outline of askedOutlines) {
                ctx.moveTo(outline[0].x, outline[0].y);
                for (const p of outline.slice(1)) ctx.lineTo(p.x, p.y);
                ctx.closePath();
              }
              ctx._context.fillStyle = ASKED_VEIL;
              ctx._context.fill('evenodd');
            }}
            listening={false}
            perfectDrawEnabled={false}
            name="import-question-veil"
          />
          {askedOutlines.map((outline, i) => (
            <Line
              key={i}
              points={outline.flatMap((p) => [p.x, p.y])}
              closed
              stroke="#dc2626"
              strokeWidth={px(2.5)}
              listening={false}
              perfectDrawEnabled={false}
            />
          ))}
        </>
      )}

      {/* Opening placement ghost */}
      {openingGhost && (
        <Line
          points={openingGhost.rect.flatMap((p) => [p.x, p.y])}
          closed
          fill="rgba(37, 99, 235, 0.25)"
          stroke="#2563eb"
          strokeWidth={px(1.5)}
          dash={[px(5), px(3)]}
          perfectDrawEnabled={false}
        />
      )}

      {/* Marquee */}
      {marquee && (
        <Rect
          x={Math.min(marquee.start.x, marquee.end.x)}
          y={Math.min(marquee.start.y, marquee.end.y)}
          width={Math.abs(marquee.end.x - marquee.start.x)}
          height={Math.abs(marquee.end.y - marquee.start.y)}
          fill="rgba(37, 99, 235, 0.08)"
          stroke="#2563eb"
          strokeWidth={px(1)}
          // Right to left selects what the box touches (crossing): dashed, as in every CAD program.
          dash={marquee.end.x < marquee.start.x ? [px(5), px(3)] : undefined}
          perfectDrawEnabled={false}
        />
      )}
    </>
  );
};
