/**
 * The card's instruction numbers on the worker's full-screen plan (kilen d, 12 nov): the same n as the
 * list under the mini map, on the object it is about, or on its spot along a wall. Screen-space marks
 * over the canvas, so they stay one size at any zoom and never catch a pinch or a drag.
 */
import { useFloorMapStore } from '@/components/floormap/store';
import { shapeBounds, boundsCenter } from '@/components/floormap/editor/geometry/bounds';
import type { LineCoordinates } from '@/components/floormap/types';
import { PinMark } from '@/components/shared/PinnedImage';
import { rowToShape, type ShapeRow } from '@/components/floormap/utils/shapeRow';
import type { FloorMapShape } from '@/components/floormap/types';
import { useWorkerPlan, type PlanNumber } from './workerPlanStore';

/** A wall as it was sent, before the canvas joins walls in line (which gives the joined wall a new id). */
function wallLine(wallId: string, shapes: FloorMapShape[], rows: ShapeRow[] | null): LineCoordinates | null {
  const isLine = (c: unknown): c is LineCoordinates => !!c && typeof c === 'object' && 'x1' in c && 'y2' in c;
  const onCanvas = shapes.find((s) => s.id === wallId)?.coordinates;
  if (isLine(onCanvas)) return onCanvas;
  const row = rows?.find((r) => r.id === wallId);
  const sent = row ? rowToShape(row).coordinates : null;
  return isLine(sent) ? sent : null;
}

function spotOf(num: PlanNumber, shapes: FloorMapShape[], rows: ShapeRow[] | null): { x: number; y: number } | null {
  if (num.wallId) {
    const c = wallLine(num.wallId, shapes, rows);
    if (c) {
      const len = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) || 1;
      const f = Math.min(1, Math.max(0, (num.along ?? len / 2) / len));
      return { x: c.x1 + (c.x2 - c.x1) * f, y: c.y1 + (c.y2 - c.y1) * f };
    }
    return null;
  }
  if (num.x !== undefined && num.y !== undefined) return { x: num.x, y: num.y };
  const shape = shapes.find((s) => s.id === num.id);
  const b = shape ? shapeBounds(shape) : null;
  return b ? boundsCenter(b) : null;
}

export function PlanNumbersLayer() {
  const numbers = useWorkerPlan((s) => s.numbers);
  const rows = useWorkerPlan((s) => s.rows);
  const shapes = useFloorMapStore((s) => s.shapes);
  const view = useFloorMapStore((s) => s.viewState);
  const ppm = useFloorMapStore((s) => s.scaleSettings.pixelsPerMm || 0.1);
  if (numbers.length === 0) return null;
  const spots = numbers.map((num) => ({ num, spot: spotOf(num, shapes, rows) }));
  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      data-testid="worker-plan-numbers"
      data-numbers={numbers.length}
      data-placed={spots.filter((s) => s.spot).length}
    >
      {spots.map(({ num, spot }) => {
        if (!spot) return null;
        return (
          <span
            key={num.id}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: spot.x * ppm * view.zoom + view.panX, top: spot.y * ppm * view.zoom + view.panY }}
          >
            <PinMark n={num.n} />
          </span>
        );
      })}
    </div>
  );
}
