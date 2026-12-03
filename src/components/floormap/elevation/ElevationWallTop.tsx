/**
 * The wall view draws a wall's top as it is (beslut 3 dec): a sloping or rounded top cuts the face, and the part
 * above its line is the view's background. The room's side is drawn along its edge, so each wall's top is read
 * where the edge runs along it.
 */

import { Line } from 'react-konva';
import type { FloorMapShape, LineCoordinates } from '../types';
import { OBJECT_STYLE } from '../objectLibrary/grammar/objectStyle';
import { hasShapedTop, heightAlong, topEdge, wallTopOf } from '../editor/geometry/wallTop';

type Pt = { x: number; y: number };
const SAMPLES = 64;

interface Props {
  edge: { start: Pt; end: Pt };
  walls: FloorMapShape[];
  frame: { wallX: number; wallY: number; wallWidth: number; wallHeight: number; effectiveScale: number };
  pixelsPerMm: number;
  background: string;
  zoom: number;
}

export function ElevationWallTop({ edge, walls, frame, pixelsPerMm, background, zoom }: Props) {
  const ex = edge.end.x - edge.start.x;
  const ey = edge.end.y - edge.start.y;
  const el2 = ex * ex + ey * ey;
  if (!el2 || !pixelsPerMm) return null;
  const floorY = frame.wallY + frame.wallHeight;
  return (
    <>
      {walls.filter(hasShapedTop).map((wall) => {
        const c = wall.coordinates as LineCoordinates;
        const lw = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
        if (!lw) return null;
        const u = { x: (c.x2 - c.x1) / lw, y: (c.y2 - c.y1) / lw };
        const tOf = (p: Pt) => ((p.x - edge.start.x) * ex + (p.y - edge.start.y) * ey) / el2;
        const t0 = Math.max(0, Math.min(tOf({ x: c.x1, y: c.y1 }), tOf({ x: c.x2, y: c.y2 })));
        const t1 = Math.min(1, Math.max(tOf({ x: c.x1, y: c.y1 }), tOf({ x: c.x2, y: c.y2 })));
        if (t1 - t0 < 1e-4) return null;
        const line = topEdge(wallTopOf(wall), lw / pixelsPerMm);
        const pts: number[] = [];
        for (let i = 0; i <= SAMPLES; i++) {
          const t = t0 + ((t1 - t0) * i) / SAMPLES;
          const p = { x: edge.start.x + ex * t, y: edge.start.y + ey * t };
          const along = ((p.x - c.x1) * u.x + (p.y - c.y1) * u.y) / pixelsPerMm;
          pts.push(frame.wallX + t * frame.wallWidth, floorY - heightAlong(line, along) * frame.effectiveScale);
        }
        const x0 = frame.wallX + t0 * frame.wallWidth;
        const x1 = frame.wallX + t1 * frame.wallWidth;
        const top = frame.wallY - 2 / zoom;
        const mask: number[] = [x0, top, x1, top];
        for (let i = pts.length - 2; i >= 0; i -= 2) mask.push(pts[i], pts[i + 1]);
        return [
          <Line key={`${wall.id}-mask`} points={mask} closed fill={background} listening={false} perfectDrawEnabled={false} />,
          <Line key={`${wall.id}-top`} name="elevation-wall-top" points={pts} stroke={OBJECT_STYLE.ink} strokeWidth={1.5 / zoom} listening={false} perfectDrawEnabled={false} />,
        ];
      })}
    </>
  );
}
