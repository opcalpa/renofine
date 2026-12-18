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
  isUnifiedObjectShape,
  objectPlacement,
  wallEndInsetsMM,
  worldFromWallRelative,
} from '../../editor/objects/objectModel';
import { boardFitUpdates } from '../../editor/objects/boardSnap';
import { startShelfLift } from './shelfLift';
import { CLICK_SLOP_PX, sceneGesture, swallowClick } from '../scene/clickSlop';
import { groupMoveTargets, type MoveStart } from '../utils/groupMove';
import { clearBoxOf } from '../../editor/objects/objectClearance';
import { moveRowLabel, slideAlongWall } from '../../editor/objects/settleMove';
import { EDGE_SNAP_MM } from '../../editor/objects/objectSnap';
import { floorUnderHand } from '../utils/handOnFloor';
import { roomOfThing } from '../../editor/objects/crossRoom';
import { applySettledUnit, inPlaceCopy, isStandingUnit, settleUnit } from '../../editor/objects/settleUnit';
import { followLead, isWallUnit } from '../../editor/objects/followLead';
import { useSnapFaces3D } from '../scene/SnapFaces3D';
import { setsDown, surfaceUnderRay } from '../../editor/objects/surfaceUnder';

/** Wall capture as the plan at its usual zoom: 150 mm, released 100 mm further out. */
const CAPTURE_MM = 150;
const RELEASE_MM = 250;
/** Edges this close to another unit, a wall face or a corner go flush. */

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

/**
 * One step of a standing object's drag: the placement rule every view uses (dom 7 dec), for the whole unit it belongs to
 * (dom 8 dec): the furniture or the selection moves as one, held by the part the hand is on.
 */
function moveStanding(shape: FloorMapShape, target: { x: number; y: number }, attached: boolean, free: boolean, noWall: boolean, unitIds: readonly string[], hand?: { x: number; y: number }, onWallOnly = false, into?: { x: number; y: number }, startRoom?: string | null, standOn?: number, backToWall = false): boolean {
  const store = useFloorMapStore.getState();
  const seen = sceneShapes(store.shapes);
  const members = seen.filter((s) => unitIds.includes(s.id) && s.id !== shape.id);
  const settled = settleUnit({
    lead: shape,
    members,
    target,
    shapes: seen,
    planId: store.currentPlanId,
    attached,
    backToWall,
    free,
    noWall,
    hand,
    into,
    standOn,
    reach: { capture: mmToWorld(CAPTURE_MM), release: mmToWorld(RELEASE_MM), edge: mmToWorld(EDGE_SNAP_MM), alongMm: EDGE_SNAP_MM },
  });
  // A thing hung above the floor never comes off its walls into the air: a step that would is not taken.
  if (onWallOnly && !settled.attached) return attached;
  // The face it will lie against lights up while the hand is down (domen 1 dec).
  useSnapFaces3D.getState().set(settled.faces);
  applySettledUnit(settled);
  const faces = useSnapFaces3D.getState();
  const ppm = worldPerMm();
  const placed = useFloorMapStore.getState().shapes.find((s) => s.id === shape.id);
  const box = placed ? clearBoxOf(placed) : null;
  const nowIn = placed && startRoom !== undefined ? roomOfThing(placed, seen, store.currentPlanId)?.id : undefined;
  const text = moveRowLabel(settled, seen, nowIn && nowIn !== startRoom ? nowIn : null);
  faces.setStop(box && text ? { text, at: [(box.minX + box.maxX) / 2 / ppm, box.top, (box.minY + box.maxY) / 2 / ppm] } : null);
  return settled.attached;
}

/** One step of a hung object's drag: along its wall, between the corner faces. */
function moveAlongWall(shape: FloorMapShape, rel: WallRel, wall: FloorMapShape, start: number, free: boolean, moving: ReadonlySet<string> = new Set<string>()): void {
  const store = useFloorMapStore.getState();
  const seen = sceneShapes(store.shapes);
  const f = wallFrame(wall)!;
  const walls = seen.filter((s) => s.type === 'wall' && (!store.currentPlanId || s.planId === store.currentPlanId));
  const insets = wallEndInsetsMM(wall, walls);
  const hi = Math.max(insets.start, f.length / worldPerMm() - insets.end - rel.width);
  const clamped = { ...rel, distanceFromWallStart: Math.max(insets.start, Math.min(hi, start)) };
  const next = { ...clamped, distanceFromWallStart: slideAlongWall(shape, clamped, seen, free, moving).start };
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
      const { center, rotation: startRotation } = objectPlacement(shape);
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
      // The unit a standing lead carries: the rest of the selection (a furniture is selected whole).
      // Only a standing unit moves as one box; a hung member (a wall cabinet over the base unit) keeps to its wall.
      const standing = !hung && isStandingUnit([shape, ...shapes.filter((s) => group.some((g) => g.id === s.id))]);
      let unitIds: string[] = standing ? group.map((g) => g.id) : [];
      const onOneWall = isWallUnit([shape, ...shapes.filter((s) => group.some((g) => g.id === s.id))]);
      // A small thing standing on something follows what the hand points at: a shelf, a table, the floor (Carl 17 dec).
      const followsSurfaces = !hung && !group.length && !unitIds.length && setsDown(shape, sceneShapes(shapes));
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
      // A hung thing goes through the same placement rule as everything else (Carl 10 dec: a switch dragged toward the
      // meeting wall went on along its own wall into the next room). The hand is read on a level plane at the grab's
      // height, so pointing at the meeting wall means the meeting wall; looked at nearly level, the wall's own plane.
      const level = new THREE.Plane(new THREE.Vector3(0, 1, 0), -grab.y);
      const levelHit = new THREE.Vector3();
      const handOnLevel = (): THREE.Vector3 | null => {
        if (Math.abs(raycaster.ray.direction.y) < 0.12) return null;
        const at = raycaster.ray.intersectPlane(level, levelHit);
        return at && at.distanceTo(grab) * ppm < mmToWorld(6000) ? at : null;
      };

      // Where the hand is on the floor, unless a wall is in front of it: another room's floor takes the thing there.
      const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const groundHit = new THREE.Vector3();
      const handOnFloor = (): { x: number; y: number } | undefined => {
        const at = raycaster.ray.intersectPlane(ground, groundHit);
        if (!at) return undefined;
        const { shapes: all, currentPlanId } = useFloorMapStore.getState();
        const walls = sceneShapes(all).filter((s) => (s.type === 'wall' || s.type === 'opening') && (!currentPlanId || s.planId === currentPlanId));
        return floorUnderHand(raycaster.ray.origin, at, walls, ppm) ?? undefined;
      };

      const startRoom = roomOfThing(shape, shapes, useFloorMapStore.getState().currentPlanId)?.id ?? null;
      const pointerId = e.pointerId;
      const startX = e.nativeEvent.clientX;
      const startY = e.nativeEvent.clientY;
      let started = false;
      let dragId = id;
      let attached = !!shape.wallRelative?.wallId;
      // Back to a wall when the drag began: the next wall it is brought to turns it (settleMove's backToWall).
      const backToWall = attached;
      let lastTarget: { x: number; y: number } | null = null;
      let hand: { x: number; y: number } | undefined;
      sceneGesture.objectDragging = true;

      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        if (!started) {
          if (Math.hypot(ev.clientX - startX, ev.clientY - startY) <= CLICK_SLOP_PX) return;
          started = true;
          beginGesture(copy ? 'Kopiera' : 'Flytta objekt');
          gl.domElement.style.cursor = 'grabbing';
          if (copy) {
            // Made on the first move, not at the press: an Alt-click leaves nothing on top of the original. The whole
            // unit is copied (dom 8 dec): Alt on a furniture's lid copies the furniture.
            const copies = execute('selection.duplicate', { ids: [id, ...unitIds], offset: { x: 0, y: 0 } }) ?? [];
            const now = useFloorMapStore.getState().shapes;
            const lead = now.find((s) => s.id === id);
            const own =
              (lead ? inPlaceCopy(lead, copies, now) : undefined) ??
              copies.find((c) => {
                const shape = now.find((s) => s.id === c);
                return shape && !copies.includes(objectHostOf(shape)?.id ?? '');
              }) ??
              copies[0];
            if (own) dragId = own;
            unitIds = copies.filter((c) => c !== own);
            group = [];
            useFloorMapStore.getState().setSelectedShapeIds(copies);
          }
          if (!group.length && !unitIds.length) useFloorMapStore.getState().setSelectedShapeId(dragId);
        }
        const p = pointerAt(ev);
        const current = useFloorMapStore.getState().shapes.find((s) => s.id === dragId);
        if (!p || !current) return;
        const free = ev.metaKey || ev.ctrlKey || !useFloorMapStore.getState().projectSettings.objectSnapEnabled;
        const flat = hung && wallF && !free ? handOnLevel() : null;
        if (hung && wallF && flat) {
          const target = { x: flat.x * ppm + offset.x, y: flat.z * ppm + offset.y };
          const moved = lastTarget ? { x: target.x - lastTarget.x, y: target.y - lastTarget.y } : undefined;
          if (moved && Math.hypot(moved.x, moved.y) > 0.01) hand = moved;
          lastTarget = target;
          attached = moveStanding(current, target, true, free, false, [], hand, true);
        } else if (hung && wallF) {
          const alongMm = ((p.x * ppm - wallF.x1) * wallF.ux + (p.z * ppm - wallF.y1) * wallF.uy) / ppm;
          moveAlongWall(current, current.wallRelative ?? hung.rel, hung.wall, alongMm + alongOffset, free, new Set([...group.map((g) => g.id), ...unitIds]));
        } else {
          const target = { x: p.x * ppm + offset.x, y: p.z * ppm + offset.y };
          // The way the hand went since the last step: the snap pulls toward that, never back.
          const moved = lastTarget ? { x: target.x - lastTarget.x, y: target.y - lastTarget.y } : undefined;
          if (moved && Math.hypot(moved.x, moved.y) > 0.01) hand = moved;
          lastTarget = target;
          const r = raycaster.ray;
          const hit = followsSurfaces && !free ? surfaceUnderRay([r.origin.x, r.origin.y, r.origin.z], [r.direction.x, r.direction.y, r.direction.z], current, sceneShapes(useFloorMapStore.getState().shapes)) : null;
          // Up on something (a shelf, a table): set down there, held where it was grabbed. On the floor the plain move,
          // so another room's floor still takes it there (code review 17 dec).
          const surface = hit && hit.top > 0 ? hit : null;
          attached = surface
            ? moveStanding(current, { x: surface.at.x + offset.x, y: surface.at.y + offset.y }, attached, free, false, unitIds, hand, false, undefined, startRoom, surface.top, backToWall)
            : moveStanding(current, target, attached, free, ev.metaKey || ev.ctrlKey, unitIds, hand, false, handOnFloor(), startRoom, undefined, backToWall);
        }
        // A hung lead (a row of wall cabinets), or a selection with hung members: the rest moves along with the
        // lead, each hung one along its own wall.
        if (group.length && !unitIds.length) {
          const state = useFloorMapStore.getState();
          const moved = state.shapes.find((s) => s.id === dragId);
          if (!moved) return;
          const now = objectPlacement(moved).center;
          // On one wall (shelves with their books): the rest follow the lead, onto another wall too (Carl 17 dec). Decided
          // at the press: read from the store, the followers already on the new wall would break the unit every other step.
          const targets = onOneWall
            ? group.map((g) => followLead(g, { center, rotation: startRotation, wallRelative: shape.wallRelative ?? null }, { center: now, rotation: objectPlacement(moved).rotation, wallRelative: moved.wallRelative ?? null }, state.shapes))
            : groupMoveTargets(group, { x: now.x - center.x, y: now.y - center.y }, state.shapes);
          for (const target of targets) execute('object.moveTo', target);
        }
      };
      const onUp = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        // The pointer may have left the thing during the drag: back to the plain pointer, the next hover brings the hand.
        if (gl.domElement.style.cursor === 'grabbing') gl.domElement.style.cursor = '';
        sceneGesture.objectDragging = false;
        useSnapFaces3D.getState().set([]);
        useSnapFaces3D.getState().setStop(null);
        if (started) {
          // A board let go between two boards fills the gap (a shelf between its gables).
          const free = ev.metaKey || ev.ctrlKey || !useFloorMapStore.getState().projectSettings.objectSnapEnabled;
          const { shapes } = useFloorMapStore.getState();
          const dropped = !free && !group.length && !unitIds.length ? shapes.find((s) => s.id === dragId) : undefined;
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
