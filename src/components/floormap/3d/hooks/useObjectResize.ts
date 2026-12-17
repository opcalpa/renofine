/**
 * Resize an object in 3D by one of its grips, as the wall view's grips do:
 * the side opposite the grip stands still, sizes step by 50 mm (Cmd/Ctrl:
 * free), a side on a wall snaps to the next unit's edge or the corner face
 * and stops at its neighbour, and one drag is ONE undo step through
 * `objectSizeUpdates` — the same command the plan, the wall view and the
 * details panel use.
 *
 * - Side and front grips follow the pointer over a level plane at the grip.
 * - The top grip (height) and the underside grip (how high a wall cabinet
 *   hangs) follow it up and down a standing plane through the grip that faces
 *   the camera.
 * - Standing free, a side or the front stops at the neighbour it grows into,
 *   flush when it comes close, as a unit on a wall stops at the next one.
 * - The underside grip of one of several selected lifts them all by as much,
 *   each from where it hung, in the same undo step.
 */

import { heightsNote, heightsTogether } from '../../editor/objects/heightsTogether';
import { sceneShapes } from '../isolate';
import { useCallback } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { useFloorMapStore } from '../../store';
import type { FloorMapShape, LineCoordinates } from '../../types';
import { beginGesture, endGesture } from '../../editor/core/executor';
import { execute } from '../../editor/core/commands';
import { worldPerMm } from '../../editor/core/units';
import { gripLimits, objectSize, objectSizeUpdates, type SizeAnchor } from '../../editor/objects/objectSize';
import { snapWallEdge, wallGapAround, EDGE_SNAP_MM } from '../../editor/objects/objectSnap';
import { isSceneObject, resolveSceneObject, type SceneObject } from '../utils/sceneObjects';
import {
  centreForSpan,
  gripMovesWallEnd,
  gripPoints,
  reachOf,
  spanFromReach,
  neighbourStop,
  stepMM,
  LIFT_STEP_MM,
  type GripBox,
  type GripEdge,
} from '../utils/objectGrips';
import { sceneGesture, swallowClick } from '../scene/clickSlop';
import { clearanceOthers, clearBoxOf, landBottom, LAND_SNAP_MM, stopVertical } from '../../editor/objects/objectClearance';
import { stoppedAgainstLabel } from '../../editor/objects/settleMove';
import { onWallWhereItStands, wallGripBoxes } from '../../editor/objects/gripWalls';
import { aroundCorner, aroundCornerNote, applyAroundCorner, joinAroundCorner, leaveCorner, startCorner, type CornerDrag } from '../../editor/objects/builtinCorner';
import i18n from '@/i18n/config';
import { liesOnFloor } from '../../editor/objects/objectModel';
import { alignedBottom, boardsBeside } from '../../editor/objects/boardSnap';

/** A side this close to the next unit's edge or a corner face goes flush. */
/** A board this close beside another lines its height up with it when lifted. */
const BESIDE_MM = 150;

/** What the grip reads while it is dragged: the measure it changes, mm. */
export type ResizeReadout = (edge: GripEdge | null, mm: number, stop?: string) => void;

function wallDir(rel: NonNullable<FloorMapShape['wallRelative']>, shapes: FloorMapShape[]): { x: number; y: number } | null {
  const wall = shapes.find((s) => s.id === rel.wallId && s.type === 'wall');
  const c = wall?.coordinates as LineCoordinates | undefined;
  if (typeof c?.x1 !== 'number') return null;
  const length = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  return length ? { x: (c.x2 - c.x1) / length, y: (c.y2 - c.y1) / length } : null;
}

/** The size updates for a side grip at `reach` mm out from the press-time centre. */
function sideUpdates(
  shape: FloorMapShape,
  box: SceneObject,
  edge: GripEdge,
  reach: number,
  free: boolean,
  shapes: FloorMapShape[],
  others: GripBox[]
): { updates: Partial<FloorMapShape> | null; mm: number; stoppedBy?: string } {
  const raw = spanFromReach(box, edge, reach);
  const { min, step } = gripLimits(shape);
  const stepped = stepMM(raw, free, min, step);
  const rel = shape.wallRelative?.wallId ? shape.wallRelative : null;
  const dir = rel ? wallDir(rel, shapes) : null;
  if (edge === 'left' || edge === 'right') {
    if (rel && dir) {
      // Along the wall: the wall view's rule, the unit's edge snaps to its neighbour's and stops there.
      const movesEnd = gripMovesWallEnd(box.rotationDeg, edge, dir);
      const fixed = movesEnd ? rel.distanceFromWallStart : rel.distanceFromWallStart + rel.width;
      const rawEdge = movesEnd ? fixed + raw : fixed - raw;
      const snapped = free ? { edge: rawEdge, snapped: false } : snapWallEdge(shape.id, rel, shapes, rawEdge, EDGE_SNAP_MM);
      const range = wallGapAround(shape.id, rel, shapes);
      const room = range ? (movesEnd ? range.hi - fixed : fixed - range.lo) : Infinity;
      const width = Math.min(
        room,
        snapped.snapped ? Math.max(min, Math.round(Math.abs(snapped.edge - fixed))) : stepped
      );
      return { updates: objectSizeUpdates(shape, { width }, shapes, { along: movesEnd ? 'start' : 'end' }), mm: width };
    }
    const stop = neighbourStop(box, edge, others);
    const width = stopAtNeighbour(raw, stepped, stop.room, free, min);
    return { updates: objectSizeUpdates(shape, { width }, shapes, freeAnchor(box, edge, width)), mm: width, stoppedBy: stoppedAt(raw, width, stop) };
  }
  // Depth: against a wall the back stays on it (objectSizeUpdates keeps it), free the opposite face stays.
  const stop = rel ? { room: Infinity } : neighbourStop(box, edge, others);
  const depth = stopAtNeighbour(raw, stepped, stop.room, free, min);
  return { updates: objectSizeUpdates(shape, { depth }, shapes, rel ? {} : freeAnchor(box, edge, depth)), mm: depth, stoppedBy: stoppedAt(raw, depth, stop) };
}

/** The neighbour named when the hand reached past it and the side stays at it (dom 7 dec rule 5). */
function stoppedAt(raw: number, span: number, stop: { room: number; id?: string }): string | undefined {
  return stop.id && Number.isFinite(stop.room) && span >= Math.round(stop.room) && raw > stop.room ? stop.id : undefined;
}

/** Free in the room: the side goes flush to the neighbour when it comes this close, and never past it. */
function stopAtNeighbour(raw: number, stepped: number, room: number, free: boolean, min: number): number {
  if (!Number.isFinite(room)) return stepped;
  if (!free && raw >= room - EDGE_SNAP_MM) return Math.max(min, Math.round(room));
  return Math.max(min, Math.min(Math.round(room), stepped));
}

/** The other objects of the plan as boxes in scene mm, for the stop at the neighbour. */
function neighbourBoxes(id: string, shapes: FloorMapShape[]): GripBox[] {
  const planId = useFloorMapStore.getState().currentPlanId;
  const ppm = worldPerMm();
  const out: GripBox[] = [];
  for (const s of shapes) {
    if (s.id === id || (planId && s.planId && s.planId !== planId) || !isSceneObject(s)) continue;
    const o = resolveSceneObject(s, ppm, shapes);
    if (o && !o.footprint) out.push(o);
  }
  // The walls stop a side as a neighbour does: never into a wall (Carl 17 dec).
  return [...out, ...wallGripBoxes(shapes, planId)];
}

function freeAnchor(box: SceneObject, edge: GripEdge, span: number): SizeAnchor {
  const c = centreForSpan(box, edge, span);
  const ppm = worldPerMm();
  return { center: { x: c.x * ppm, y: c.y * ppm } };
}

/**
 * `startResize(edge, event, object, ceilingMM, readout)` for a grip's
 * pointerdown. The grips live in DOM over the canvas, so the camera never
 * sees the press.
 */
export function useObjectResize() {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);

  return useCallback(
    (edge: GripEdge, e: PointerEvent, box: SceneObject, ceilingMM: number, readout: ResizeReadout): void => {
      let stored = useFloorMapStore.getState().shapes.find((s) => s.id === box.id);
      const size = stored ? objectSize(stored) : null;
      if (!stored || !size) return;
      e.preventDefault();
      e.stopPropagation();

      const grip = gripPoints(box, !!stored.wallRelative?.wallId).find((g) => g.edge === edge);
      if (!grip) return;
      const at = new THREE.Vector3(...grip.at);
      const vertical = edge === 'top' || edge === 'bottom';
      const plane = new THREE.Plane();
      if (vertical) {
        // Upright through the grip, turned to the camera so the pointer's height reads straight.
        const toCamera = new THREE.Vector3().subVectors(camera.position, at).setY(0);
        if (toCamera.lengthSq() < 1) toCamera.set(0, 0, 1);
        plane.setFromNormalAndCoplanarPoint(toCamera.normalize(), at);
      } else {
        plane.set(new THREE.Vector3(0, 1, 0), -at.y);
      }
      const raycaster = new THREE.Raycaster();
      const ndc = new THREE.Vector2();
      const hit = new THREE.Vector3();
      const pointerAt = (ev: PointerEvent): THREE.Vector3 | null => {
        const rect = gl.domElement.getBoundingClientRect();
        ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
        raycaster.setFromCamera(ndc, camera);
        return raycaster.ray.intersectPlane(plane, hit);
      };
      // Where the press landed against the grip, so the object does not jump to the pointer.
      const first = pointerAt(e);
      if (!first) return;
      const startReach = vertical ? 0 : reachOf(box, edge, { x: first.x, z: first.z });
      const gripReach = vertical ? 0 : (edge === 'left' || edge === 'right' ? box.width : box.depth) / 2;
      // The lift arrow stands over the top but moves the underside.
      const grabOffset = vertical ? (edge === 'bottom' ? box.bottom : at.y) - first.y : gripReach - startReach;

      // Several selected: the others raised above the floor lift with this one.
      const { selectedShapeIds, shapes: all } = useFloorMapStore.getState();
      // The height grip of one of several drags them all (dom 15 dec § 1.1): the heights at the press.
      const together = edge === 'top' && selectedShapeIds.length > 1 && selectedShapeIds.includes(box.id) ? [...selectedShapeIds] : [box.id];
      const startHeights = new Map(together.flatMap((id) => {
        const h = all.find((s) => s.id === id);
        const z = h ? objectSize(h) : null;
        return z?.height != null ? [[id, z.height] as [string, number]] : [];
      }));
      const lifted = edge === 'bottom' && selectedShapeIds.length > 1 && selectedShapeIds.includes(box.id)
        ? all
            .filter((s) => s.id !== box.id && selectedShapeIds.includes(s.id) && !s.locked)
            .map((s) => ({ id: s.id, size: objectSize(s) }))
            .filter((x): x is { id: string; size: NonNullable<ReturnType<typeof objectSize>> } => !!x.size && !liesOnFloor(all.find((s) => s.id === x.id)!))
        : [];
      // What it can land on: whatever is over or under it, the rest of the lifted selection aside.
      const landOn = edge === 'bottom' ? clearanceOthers(stored, all, new Set(lifted.map((l) => l.id))) : [];
      const footprint = edge === 'bottom' ? clearBoxOf(stored) : null;
      const beside = edge === 'bottom' && !lifted.length ? boardsBeside(stored, all) : [];

      // Free in the room, a side stops at the neighbour it grows into (read once, at the press).
      const others = stored.wallRelative?.wallId && (edge === 'left' || edge === 'right') ? [] : neighbourBoxes(box.id, all);

      const pointerId = e.pointerId;
      let started = false;
      // Option/Alt on the lift arrow lifts a copy and leaves the original (a shelf more in the same compartment, Carl 1 dec).
      const copy = edge === 'bottom' && e.altKey && !lifted.length;
      let targetId = box.id;
      // Round the corner (builtinCorner.ts): undefined while the hand is not round it.
      let corner: CornerDrag | undefined;
      sceneGesture.objectDragging = true;

      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        const p = pointerAt(ev);
        const shapes = sceneShapes(useFloorMapStore.getState().shapes);
        if (!started) {
          started = true;
          beginGesture(copy ? 'Kopiera' : 'Ändra storlek');
          // Standing with its back against a wall, it is on that wall: the wall's stops and corner apply (Carl 17 dec).
          if (!copy && stored && (edge === 'left' || edge === 'right')) stored = onWallWhereItStands(stored, useFloorMapStore.getState().shapes, useFloorMapStore.getState().currentPlanId);
          if (copy) targetId = (execute('selection.duplicate', { ids: [box.id], offset: { x: 0, y: 0 } }) ?? [])[0] ?? box.id;
        }
        const current = useFloorMapStore.getState().shapes.find((s) => s.id === targetId);
        if (!p || !current) return;
        const free = ev.metaKey || ev.ctrlKey || !useFloorMapStore.getState().projectSettings.objectSnapEnabled;
        let result: { updates: Partial<FloorMapShape> | null; mm: number; stoppedBy?: string };
        if (edge === 'top') {
          const top = p.y + grabOffset;
          const lim = gripLimits(current);
          const height = stepMM(top - box.bottom, free, lim.min, lim.step);
          const r = heightsTogether(useFloorMapStore.getState().shapes, together, box.id, startHeights, height, free);
          for (const u of r.updates) execute('shape.update', u);
          readout(edge, r.heightMM, heightsNote(r));
          return;
        } else if (edge === 'bottom') {
          const raw = p.y + grabOffset;
          const stepped = Math.max(0, Math.min(Math.max(0, ceilingMM - box.height), stepMM(raw, free, 0, LIFT_STEP_MM)));
          // Near a top or an underside it lands there; otherwise it steps as the other grips do.
          let landed = !free && footprint ? landBottom(raw, box.height, footprint, landOn, LAND_SNAP_MM) : raw;
          // Beside other boards: the underside or the top lines up with theirs.
          if (!free && footprint && landed === raw) landed = alignedBottom(raw, box.height, footprint, beside, BESIDE_MM * worldPerMm(), LAND_SNAP_MM);
          const want = landed !== raw ? Math.max(0, Math.min(Math.max(0, ceilingMM - box.height), Math.round(landed))) : stepped;
          // Never through what is over or under it: it stops at the underside above, or on the top below.
          const was = objectSize(current)?.bottom ?? box.bottom;
          const bottom = !free && footprint ? Math.round(stopVertical(was, want, box.height, footprint, landOn)) : want;
          result = { updates: objectSizeUpdates(current, { bottom }, shapes), mm: bottom };
          for (const other of lifted) {
            const was = other.size.bottom ?? 0;
            const room = Math.max(0, ceilingMM - (other.size.height ?? 0));
            const next = Math.max(0, Math.min(room, was + bottom - box.bottom));
            const row = shapes.find((s) => s.id === other.id);
            const updates = row ? objectSizeUpdates(row, { bottom: next }, shapes) : null;
            if (updates) execute('shape.update', { id: other.id, updates });
          }
        } else {
          // A built-in bookcase's, shelf's, bench's or sofa's end pulled into the corner and on along the next wall (Carl 17 dec).
          const rel = stored.wallRelative?.wallId ? stored.wallRelative : null;
          const dir = rel && (edge === 'left' || edge === 'right') ? wallDir(rel, shapes) : null;
          const end = dir && (edge === 'left' || edge === 'right') ? (gripMovesWallEnd(box.rotationDeg, edge, dir) ? 'end' : 'start') : null;
          const ppm = worldPerMm();
          const round = end ? aroundCorner(corner?.start ?? current, end, { x: p.x * ppm, y: p.z * ppm }, shapes, { held: corner !== undefined, free }) : null;
          if (round && end) {
            corner = applyAroundCorner(targetId, end, round, corner ?? startCorner(current));
            readout(edge, round.width, aroundCornerNote(round, (k, f, o) => i18n.t(k, f, o) as string));
            return;
          }
          if (corner) leaveCorner(targetId, corner);
          corner = undefined;
          const reach = reachOf(box, edge, { x: p.x, z: p.z }) + grabOffset;
          // The size is measured from the press-time box, the stored row is the current one.
          result = sideUpdates({ ...current, wallRelative: stored.wallRelative }, box, edge, reach, free, shapes, others);
        }
        if (result.updates) execute('shape.update', { id: targetId, updates: result.updates });
        readout(edge, result.mm, result.stoppedBy ? stoppedAgainstLabel(result.stoppedBy, shapes) : undefined);
      };
      const onUp = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        sceneGesture.objectDragging = false;
        readout(null, 0);
        if (started) {
          if (corner) joinAroundCorner(targetId, corner);
          endGesture();
          swallowClick();
        }
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [camera, gl]
  );
}
