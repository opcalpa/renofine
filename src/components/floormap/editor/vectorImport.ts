/**
 * Put a plan read from a vector PDF onto the canvas, as ONE undo step.
 *
 * Rooms and walls go in as a single commit, rooms first in the patch list:
 * the executor's room reconciliation then runs once, on the finished wall
 * graph, and adopts each named room for the closed wall loop around it
 * (polygon and area follow the walls, name stays) instead of inventing a
 * duplicate "Rum N". Where the walls do not close a loop, the room keeps the
 * outline read from the PDF. Openings follow inside the same transaction
 * through the same command the opening tool uses, so they render in plan,
 * elevation and 3D like hand-placed ones.
 *
 * Coordinates: the detector works in page millimetres (origin top-left of the
 * sheet). The plan's bounding-box centre lands on the view centre.
 */

import { v4 as uuidv4 } from 'uuid';
import { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { calculateFitToContent } from '../canvas/utils/fitToContent';
import { commit, transaction } from './core/executor';
import { execute } from './core/commands';
import { mmToWorld } from './core/units';
import type { ScaleCandidate } from '@/lib/vectorPlan/scale';
import type { RoomLabel } from '@/lib/vectorPlan/labels';
import { nameRooms } from '@/lib/vectorPlan/labels';
import { toPlanWalls } from '@/lib/vectorPlan/planWalls';

const WALL_HEIGHT_MM = 2700;

export interface VectorImportCounts {
  rooms: number;
  walls: number;
  doors: number;
  passages: number;
}

export interface VectorImportOptions {
  candidate: ScaleCandidate;
  labels: RoomLabel[];
  /** World point the plan is centred on. */
  viewCenter: { x: number; y: number };
  /** Rasterized page already in storage; becomes a locked layer under the plan. */
  underlay?: { storagePath: string; name: string; pageWidthPt: number; pageHeightPt: number };
  undoLabel: string;
  roomFallbackName: (n: number) => string;
}

export function commitVectorImport(opts: VectorImportOptions): VectorImportCounts {
  const { candidate, labels, viewCenter, underlay } = opts;
  const { result, mmPerUnit } = candidate;
  const store = useFloorMapStore.getState();
  const planId = store.currentPlanId || undefined;
  // Not grouped: a group makes one click select the whole plan, and a user who
  // imported a home wants to grab ONE wall. The import id only tags where the
  // shapes came from; undo is one step because the commit is one.
  const importId = `vector-import-${Date.now()}`;

  const plan = toPlanWalls(result.walls, result.doors, result.passages);
  const names = nameRooms(result.rooms, labels, mmPerUnit, opts.roomFallbackName);

  // Centre the plan (walls + rooms) on the view.
  const xs = [...plan.walls.flatMap((w) => [w.x1, w.x2]), ...result.rooms.flatMap((r) => r.points.map((p) => p.x))];
  const ys = [...plan.walls.flatMap((w) => [w.y1, w.y2]), ...result.rooms.flatMap((r) => r.points.map((p) => p.y))];
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const dx = viewCenter.x - mmToWorld(cx);
  const dy = viewCenter.y - mmToWorld(cy);
  const X = (mm: number) => mmToWorld(mm) + dx;
  const Y = (mm: number) => mmToWorld(mm) + dy;

  const rooms: FloorMapShape[] = result.rooms.map((room, i) => ({
    id: uuidv4(),
    type: 'room',
    planId,
    coordinates: { points: room.points.map((p) => ({ x: X(p.x), y: Y(p.y) })) },
    name: names[i],
    area: parseFloat((room.areaMm2 / 1e6).toFixed(2)),
    zIndex: -10,
    metadata: { source: 'vector-pdf', importId },
  }));

  const walls: FloorMapShape[] = plan.walls.map((w) => ({
    id: uuidv4(),
    type: 'wall',
    planId,
    coordinates: { x1: X(w.x1), y1: Y(w.y1), x2: X(w.x2), y2: Y(w.y2) },
    thicknessMM: w.thicknessMm,
    heightMM: WALL_HEIGHT_MM,
    strokeColor: '#374151',
    metadata: { lengthMM: Math.round(Math.hypot(w.x2 - w.x1, w.y2 - w.y1)), importId },
  }));

  const layer: FloorMapShape[] = underlay
    ? [
        {
          id: uuidv4(),
          type: 'image',
          planId,
          // The page at its true size: 1 pt on paper = mmPerUnit mm in the
          // building, so the layer is calibrated by construction.
          coordinates: {
            x: X(0),
            y: Y(0),
            width: mmToWorld(underlay.pageWidthPt * mmPerUnit),
            height: mmToWorld(underlay.pageHeightPt * mmPerUnit),
          },
          imageUrl: underlay.storagePath,
          imageOpacity: 0.5,
          locked: true,
          zIndex: Math.min(-100, ...store.shapes.map((s) => (s.zIndex ?? 0) - 1)),
          name: underlay.name,
        },
      ]
    : [];

  let doors = 0, passages = 0;
  transaction(opts.undoLabel, () => {
    commit(
      opts.undoLabel,
      [...layer, ...rooms, ...walls].map((shape) => ({ op: 'add' as const, shape })),
    );
    for (const o of plan.openings) {
      const opening = execute('opening.add', {
        wallId: walls[o.wallIndex].id,
        t: o.t,
        kind: o.kind,
        widthMM: o.widthMm,
      });
      if (!opening) continue;
      if (o.kind === 'door') doors++;
      else passages++;
    }
  });

  fitViewTo([...layer, ...rooms, ...walls]);
  return { rooms: rooms.length, walls: walls.length, doors, passages };
}

/** Frame the new plan, the same fit the zoom cluster's "Anpassa till ritningen" uses. */
function fitViewTo(shapes: FloorMapShape[]) {
  const canvas = document.querySelector<HTMLElement>('[data-testid="editor-v2-canvas"]');
  const width = canvas?.clientWidth || window.innerWidth;
  const height = canvas?.clientHeight || window.innerHeight;
  const fitted = calculateFitToContent(shapes, width, height);
  if (fitted) useFloorMapStore.getState().setViewState(fitted);
}
