/**
 * Move an object in 3D by dragging it, as in the plan: the same snap (wall
 * capture with hysteresis, the next unit and the corner face, free edges
 * against other objects), the same `object.moveTo` command inside one gesture,
 * so the move is ONE undo step in the history the plan and the wall view share.
 *
 * - A standing object follows the pointer over a level plane through the point
 *   where it was grabbed, so the spot under the pointer stays under it.
 * - An object hung on a wall above the floor (wall cabinet, socket) slides
 *   along its wall only, on the wall's own vertical plane.
 * - Cmd/Ctrl while dragging: no snapping, as in the plan.
 * - One of several selected: the others follow by the same distance (a row of
 *   wall cabinets slides along its wall as a row), in the same undo step.
 *
 * - Only what is selected moves: a drag that starts on anything else turns the camera (Carl 26 nov).
 * - A standing object never ends inside another: it slides out edge to edge (objectClearance).
 *
 * The camera's drag-to-turn reads `sceneGesture.objectDragging` and stands still.
 */

import { sceneShapes } from '../isolate';
import { useCallback } from 'react';
import * as THREE from 'three';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useFloorMapStore } from '../../store';
import type { FloorMapShape, LineCoordinates } from '../../types';
import { beginGesture, endGesture } from '../../editor/core/executor';
import { objectHostOf } from '../../editor/objects/objectHost';
import { execute } from '../../editor/core/commands';
import { mmToWorld, worldPerMm } from '../../editor/core/units';
import {
  getObjectDef,
  isUnifiedObjectShape,
  objectPlacement,
  trySnapObjectToWall,
  wallEndInsetsMM,
  worldFromWallRelative,
} from '../../editor/objects/objectModel';
import { snapAlongWall, snapFreeObject } from '../../editor/objects/objectSnap';
import { boardFitUpdates } from '../../editor/objects/boardSnap';
import { startShelfLift } from './shelfLift';
import { objectSize, objectSizeUpdates } from '../../editor/objects/objectSize';
import { CLICK_SLOP_PX, sceneGesture, swallowClick } from '../scene/clickSlop';
import { groupMoveTargets, type MoveStart } from '../utils/groupMove';
import { clearBoxOf, clearanceOthers, keepClear, restOnTop } from '../../editor/objects/objectClearance';
import { useSnapFaces3D } from '../scene/SnapFaces3D';

/** Wall capture as the plan at its usual zoom: 150 mm, released 100 mm further out. */
const CAPTURE_MM = 150;
const RELEASE_MM = 250;
/** Edges this close to another unit, a wall face or a corner go flush. */
const EDGE_SNAP_MM = 60;

type WallRel = NonNullable<FloorMapShape['wallRelative']>;

function wallFrame(wall: FloorMapShape) {
  const c = wall.coordinates as LineCoordinates | undefined;
  if (typeof c?.x1 !== 'number') return null;
  const length = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  if (length === 0) return null;
  return { x1: c.x1, y1: c.y1, ux: (c.x2 - c.x1) / length, uy: (c.y2 - c.y1) / length, length };
}

/** Hung on a wall above the floor: it moves along that wall, never out into the room. */
function hungOn(shape: FloorMapShape, shapes: FloorMapShape[]): { rel: WallRel; wall: FloorMapShape } | null {
  const rel = shape.wallRelative;
  if (!rel?.wallId || !(rel.elevationBottom > 0)) return null;
  const wall = shapes.find((s) => s.id === rel.wallId);
  return wall && wallFrame(wall) ? { rel, wall } : null;
}

/** Along the wall over the base units it lands on them, never inside (board-snapped-to-wall-lands-in-cabinets 6 dec). */
function restOnWhatIsUnder(id: string, skip: ReadonlySet<string>): void {
  const shapes = useFloorMapStore.getState().shapes;
  const moved = shapes.find((s) => s.id === id);
  const box = moved ? clearBoxOf(moved) : null;
  if (!moved || !box) return;
  const bottom = Math.round(restOnTop(box, clearanceOthers(moved, sceneShapes(shapes), skip)));
  if (bottom === Math.round(box.bottom)) return;
  const updates = objectSizeUpdates(moved, { bottom }, shapes);
  if (updates) execute('shape.update', { id, updates });
}

/** One step of a standing object's drag: the plan's wall magnet and edge snap. */
function moveStanding(shape: FloorMapShape, target: { x: number; y: number }, attached: boolean, free: boolean, skip: ReadonlySet<string>, hand?: { x: number; y: number }): boolean {
  const store = useFloorMapStore.getState();
  const seen = sceneShapes(store.shapes);
  const def = getObjectDef(shape);
  if (!def) return attached;
  const size = objectSize(shape);
  const snapped = def.wallBehavior.attachesToWall
    ? trySnapObjectToWall(
        def,
        target,
        seen,
        store.currentPlanId,
        mmToWorld(attached ? RELEASE_MM : CAPTURE_MM),
        shape.wallRelative,
        size ? { width: size.width, depth: size.depth ?? def.dimensions.depth, height: size.height, bottom: size.bottom } : undefined
      )
    : null;
  if (snapped) {
    let { wallRelative, center, rotation } = snapped;
    const start = free ? wallRelative.distanceFromWallStart : snapAlongWall(shape.id, wallRelative, seen, EDGE_SNAP_MM);
    const wall = seen.find((s) => s.id === wallRelative.wallId);
    if (start !== wallRelative.distanceFromWallStart && wall) {
      wallRelative = { ...wallRelative, distanceFromWallStart: start };
      const placed = worldFromWallRelative(wallRelative, wall);
      if (placed) ({ center, rotation } = placed);
    }
    useSnapFaces3D.getState().set([]);
    execute('object.moveTo', { id: shape.id, center, rotation, wallRelative });
    if (!free) restOnWhatIsUnder(shape.id, skip);
    return true;
  }
  const snap = free ? null : snapFreeObject(shape, target, seen, store.currentPlanId, mmToWorld(EDGE_SNAP_MM), hand);
  // The face it will lie against lights up while the hand is down (domen 1 dec).
  useSnapFaces3D.getState().set(snap?.faces ?? []);
  const at = snap ? snap.center : target;
  execute('object.moveTo', { id: shape.id, center: free ? at : keepClear(shape, at, seen, skip), rotation: shape.rotation ?? 0, wallRelative: null });
  return false;
}

/** One step of a hung object's drag: along its wall, between the corner faces. */
function moveAlongWall(shape: FloorMapShape, rel: WallRel, wall: FloorMapShape, start: number, free: boolean): void {
  const store = useFloorMapStore.getState();
  const seen = sceneShapes(store.shapes);
  const f = wallFrame(wall)!;
  const walls = seen.filter((s) => s.type === 'wall' && (!store.currentPlanId || s.planId === store.currentPlanId));
  const insets = wallEndInsetsMM(wall, walls);
  const hi = Math.max(insets.start, f.length / worldPerMm() - insets.end - rel.width);
  const clamped = { ...rel, distanceFromWallStart: Math.max(insets.start, Math.min(hi, start)) };
  const next = free ? clamped : { ...clamped, distanceFromWallStart: snapAlongWall(shape.id, clamped, seen, EDGE_SNAP_MM) };
  const placed = worldFromWallRelative(next, wall);
  if (placed) execute('object.moveTo', { id: shape.id, center: placed.center, rotation: placed.rotation, wallRelative: next });
}

/**
 * `onPointerDown` for an object mesh. A press that is not an object move
 * (another button, Shift = pan, read-only, placing) is left to the camera. Alt drags a copy.
 */
export function useObjectDrag(readOnly: boolean) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);

  return useCallback(
    (e: ThreeEvent<PointerEvent>, id: string): void => {
      if (readOnly || sceneGesture.placing || e.button !== 0 || e.shiftKey) return;
      // Option/Alt-drag copies, as on the plan (Carl 30 nov); the camera never used Alt.
      const copy = e.altKey;
      const shapes = useFloorMapStore.getState().shapes;
      const shape = shapes.find((s) => s.id === id);
      if (!shape || !isUnifiedObjectShape(shape)) return;
      // Only what is selected moves (Carl 26 nov: turning the camera moved things): the first click selects,
      // a drag that starts on anything else turns the camera.
      if (!useFloorMapStore.getState().selectedShapeIds.includes(id)) return;
      e.stopPropagation();
      // A shelf tight between its gables goes up and down instead (Carl 1 dec: it flipped away when dragged).
      if (useFloorMapStore.getState().selectedShapeIds.length === 1 && startShelfLift(e, shape, camera, gl.domElement, copy)) return;

      const ppm = worldPerMm();
      const hung = hungOn(shape, shapes);
      // The plane the pointer moves over: the wall's face plane for a hung object, else level through the grab.
      const plane = new THREE.Plane();
      const grab = e.point.clone();
      let alongOffset = 0;
      let wallF: ReturnType<typeof wallFrame> = null;
      if (hung) {
        wallF = wallFrame(hung.wall)!;
        plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(-wallF.uy, 0, wallF.ux), grab);
        const alongMm = ((grab.x * ppm - wallF.x1) * wallF.ux + (grab.z * ppm - wallF.y1) * wallF.uy) / ppm;
        alongOffset = hung.rel.distanceFromWallStart - alongMm;
      } else {
        plane.set(new THREE.Vector3(0, 1, 0), -grab.y);
      }
      const { center } = objectPlacement(shape);
      // The rest of a selection this object belongs to, where each stood at the press.
      const selection = useFloorMapStore.getState().selectedShapeIds;
      let group: MoveStart[] = selection.includes(id) && selection.length > 1
        ? shapes
            .filter((s) => s.id !== id && selection.includes(s.id) && isUnifiedObjectShape(s) && !s.locked)
            .map((s) => {
              const p = objectPlacement(s);
              return { id: s.id, center: p.center, rotation: p.rotation, wallRelative: s.wallRelative?.wallId ? { ...s.wallRelative } : null };
            })
        : [];
      const offset = { x: center.x - grab.x * ppm, y: center.y - grab.z * ppm };

      const raycaster = new THREE.Raycaster();
      const ndc = new THREE.Vector2();
      const hit = new THREE.Vector3();
      const pointerAt = (ev: PointerEvent): THREE.Vector3 | null => {
        const rect = gl.domElement.getBoundingClientRect();
        ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
        raycaster.setFromCamera(ndc, camera);
        return raycaster.ray.intersectPlane(plane, hit);
      };

      const pointerId = e.pointerId;
      const startX = e.nativeEvent.clientX;
      const startY = e.nativeEvent.clientY;
      let started = false;
      let dragId = id;
      let attached = !!shape.wallRelative?.wallId;
      let lastTarget: { x: number; y: number } | null = null;
      let hand: { x: number; y: number } | undefined;
      sceneGesture.objectDragging = true;

      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        if (!started) {
          if (Math.hypot(ev.clientX - startX, ev.clientY - startY) <= CLICK_SLOP_PX) return;
          started = true;
          beginGesture(copy ? 'Kopiera' : 'Flytta objekt');
          if (copy) {
            // Made on the first move, not at the press: an Alt-click leaves nothing on top of the original.
            const copies = execute('selection.duplicate', { ids: [id], offset: { x: 0, y: 0 } }) ?? [];
            const now = useFloorMapStore.getState().shapes;
            const own = copies.find((c) => {
              const shape = now.find((s) => s.id === c);
              return shape && !copies.includes(objectHostOf(shape)?.id ?? '');
            }) ?? copies[0];
            if (own) dragId = own;
            group = [];
          }
          if (!group.length) useFloorMapStore.getState().setSelectedShapeId(dragId);
        }
        const p = pointerAt(ev);
        const current = useFloorMapStore.getState().shapes.find((s) => s.id === dragId);
        if (!p || !current) return;
        const free = ev.metaKey || ev.ctrlKey || !useFloorMapStore.getState().projectSettings.objectSnapEnabled;
        if (hung && wallF) {
          const alongMm = ((p.x * ppm - wallF.x1) * wallF.ux + (p.z * ppm - wallF.y1) * wallF.uy) / ppm;
          moveAlongWall(current, current.wallRelative ?? hung.rel, hung.wall, alongMm + alongOffset, free);
        } else {
          const target = { x: p.x * ppm + offset.x, y: p.z * ppm + offset.y };
          // The way the hand went since the last step: the snap pulls toward that, never back.
          const moved = lastTarget ? { x: target.x - lastTarget.x, y: target.y - lastTarget.y } : undefined;
          if (moved && Math.hypot(moved.x, moved.y) > 0.01) hand = moved;
          lastTarget = target;
          attached = moveStanding(current, target, attached, free, new Set(group.map((g) => g.id)), hand);
        }
        if (group.length) {
          const state = useFloorMapStore.getState();
          const moved = state.shapes.find((s) => s.id === dragId);
          if (!moved) return;
          const now = objectPlacement(moved).center;
          for (const target of groupMoveTargets(group, { x: now.x - center.x, y: now.y - center.y }, state.shapes)) {
            execute('object.moveTo', target);
          }
        }
      };
      const onUp = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        sceneGesture.objectDragging = false;
        useSnapFaces3D.getState().set([]);
        if (started) {
          // A board let go between two boards fills the gap (a shelf between its gables).
          const free = ev.metaKey || ev.ctrlKey || !useFloorMapStore.getState().projectSettings.objectSnapEnabled;
          const { shapes } = useFloorMapStore.getState();
          const dropped = !free && !group.length ? shapes.find((s) => s.id === dragId) : undefined;
          const fit = dropped ? boardFitUpdates(dropped, shapes, mmToWorld(EDGE_SNAP_MM)) : null;
          if (fit) execute('shape.update', { id: dragId, updates: fit });
          endGesture();
          swallowClick();
        }
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [camera, gl, readOnly]
  );
}
