/**
 * Placing an object from the library in 3D: the object's outline follows the
 * pointer over the floor, a click sets it down there. Same pipeline as the
 * plan (its snap steps, then placeObjectWithLinkage): the wall snap that turns
 * a cabinet's back to the wall, the room link, one undo step.
 *
 * A click on a wall puts the object on the face the click hit, inside the
 * room (wallPick.ts) — not where the ray would meet the floor behind it.
 *
 * The camera still turns while placing (a press that moves is a look around,
 * not a placement). A drop from the library dragged onto the view uses the
 * same pick, through `pickRef`.
 */

import { useCallback, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { Edges } from '@react-three/drei';
import { useFloorMapStore } from '../../store';
import { getUnifiedObjectById } from '../../objectLibrary';
import { mmToWorld, worldPerMm } from '../../editor/core/units';
import { placeObjectWithLinkage, type ObjectPlacement } from '../../editor/objects/placeObject';
import { trySnapObjectToWall, worldFromWallRelative } from '../../editor/objects/objectModel';
import { placingShape, snapAlongWall, EDGE_SNAP_MM } from '../../editor/objects/objectSnap';
import { CLICK_SLOP_PX, sceneGesture, swallowClick } from './clickSlop';
import { wallCrossedTo, wallSidePoint } from '../utils/wallPick';
import { GRID_NAME } from '../controls/CameraControls';
import type { FloorMapShape } from '../../types';
import { SETS_DOWN_BELOW_MM, surfaceUnderRay } from '../../editor/objects/surfaceUnder';
import { applySettled, settleMove } from '../../editor/objects/settleMove';
import { beginGesture, endGesture } from '../../editor/core/executor';

const GHOST_INK = '#2563eb';

/**
 * Where a screen point puts an object, in plan world units: on the floor
 * (y = 0) under it, or — when the point is on a wall — just inside the room
 * on the face the click hit (wallPick.ts), never behind the wall.
 */
export type FloorPick = (clientX: number, clientY: number, definitionId?: string) => { x: number; y: number } | null;

/** The wall a scene hit belongs to (WallMesh tags its group), if any. */
function wallIdOf(object: THREE.Object3D | null): string | null {
  for (let o = object; o; o = o.parent) {
    const id = o.userData?.wallId;
    if (typeof id === 'string') return id;
  }
  return null;
}

/** A cabinet's back this close to a wall face goes onto the wall; further out it stands where clicked. */
const CAPTURE_MM = 150;
/** Out in the room it still turns square to the nearest wall within this reach. */
const PARALLEL_REACH_MM = 6000;

/**
 * The plan's placement steps (wall snap, flush to the next unit, square to the
 * room) with the capture in millimetres: the plan's own margin is in screen
 * pixels at the plan's zoom, which says nothing about a click in 3D and pulled
 * a sofa clicked mid-floor onto a wall metres away.
 */
export function placementIn3D(definitionId: string, world: { x: number; y: number }): ObjectPlacement | null {
  const def = getUnifiedObjectById(definitionId);
  if (!def) return null;
  const { shapes, currentPlanId } = useFloorMapStore.getState();
  const snapped = trySnapObjectToWall(def, world, shapes, currentPlanId, mmToWorld(CAPTURE_MM));
  if (snapped) {
    const start = snapAlongWall('', snapped.wallRelative, shapes, EDGE_SNAP_MM, placingShape(definitionId, snapped.wallRelative));
    const wall = shapes.find((s) => s.id === snapped.wallRelative.wallId);
    const rel = { ...snapped.wallRelative, distanceFromWallStart: start };
    const at = wall && start !== snapped.wallRelative.distanceFromWallStart ? worldFromWallRelative(rel, wall) : null;
    return at ? { center: at.center, rotation: at.rotation, wallRelative: rel } : snapped;
  }
  const square = trySnapObjectToWall(def, world, shapes, currentPlanId, mmToWorld(PARALLEL_REACH_MM));
  return { center: world, rotation: square?.rotation ?? 0, wallRelative: null };
}

/** Place `definitionId` at a plan world point; returns the new shape's id. */
export function placeAt(definitionId: string, world: { x: number; y: number }): string | null {
  const placement = placementIn3D(definitionId, world);
  const shape = placement ? placeObjectWithLinkage(definitionId, placement) : null;
  if (shape) useFloorMapStore.getState().setSelectedShapeId(shape.id);
  return shape?.id ?? null;
}

type Surface = { at: { x: number; y: number }; top: number };

/** A small loose thing from the library goes where the pointer points: onto a shelf, a wall shelf, a table (Carl 17 dec). */
function setsDownFromLibrary(definitionId: string): boolean {
  const def = getUnifiedObjectById(definitionId);
  return !!def && !def.wallBehavior.attachesToWall && !(def.wallBehavior.defaultElevationMM > 0) && def.dimensions.height < SETS_DOWN_BELOW_MM;
}

/** The surface the ray points a new `definitionId` onto, read as the thing would stand there. */
function surfaceForNew(definitionId: string, ray: THREE.Ray): Surface | null {
  const { shapes, currentPlanId } = useFloorMapStore.getState();
  const probe = { id: '__placing', type: 'freehand', planId: currentPlanId ?? undefined, coordinates: { points: [] }, metadata: { isUnifiedObject: true, unifiedObjectId: definitionId } } as unknown as FloorMapShape;
  return surfaceUnderRay([ray.origin.x, ray.origin.y, ray.origin.z], [ray.direction.x, ray.direction.y, ray.direction.z], probe, shapes);
}

/** Place on that surface through the placement rule (never into anything), one undo step. */
function placeOnSurface(definitionId: string, surface: Surface): string | null {
  beginGesture('Lägg in');
  const id = placeAt(definitionId, surface.at);
  const { shapes, currentPlanId } = useFloorMapStore.getState();
  const shape = id ? shapes.find((s) => s.id === id) : undefined;
  if (shape && surface.top > 0) {
    const reach = { capture: mmToWorld(CAPTURE_MM), release: mmToWorld(CAPTURE_MM), edge: mmToWorld(EDGE_SNAP_MM), alongMm: EDGE_SNAP_MM };
    applySettled(shape.id, settleMove({ shape, target: surface.at, shapes, planId: currentPlanId, attached: false, free: false, reach, standOn: surface.top }));
  }
  endGesture();
  return id;
}

interface PlaceObject3DProps {
  /** The library object being placed; null = not placing. */
  definitionId: string | null;
  onPlaced: (shapeId: string | null) => void;
  pickRef: { current: FloorPick | null };
  /** The room the view is framed on: a click on its wall puts the object on its side. */
  focusRoomId?: string | null;
}

export function PlaceObject3D({ definitionId, onPlaced, pickRef, focusRoomId = null }: PlaceObject3DProps) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const ghostRef = useRef<THREE.Group>(null);
  const def = useMemo(() => (definitionId ? getUnifiedObjectById(definitionId) : null), [definitionId]);

  const pick = useCallback<FloorPick>((clientX, clientY, pickedId) => {
    const rect = gl.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, camera);
    const ppm = worldPerMm();
    const floor = new THREE.Vector3();
    const onFloor = raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), floor);
    // The first solid thing under the pointer: a wall in front of the floor point takes the click.
    // The grid under the floors is drawn by a shader on a huge sheet; its raycast says nothing.
    const first = raycaster
      .intersectObjects(scene.children, true)
      .find((h) => (h.object as THREE.Mesh).isMesh && h.object.visible && h.object.name !== GRID_NAME && h.object.parent?.name !== GRID_NAME);
    const wallId = first ? wallIdOf(first.object) : null;
    const { shapes, currentPlanId } = useFloorMapStore.getState();
    const onPlan = (s: FloorMapShape) => !currentPlanId || !s.planId || s.planId === currentPlanId;
    const rooms = shapes.filter((s) => s.type === 'room' && onPlan(s));
    const eye = { x: camera.position.x * ppm, y: camera.position.z * ppm };
    const depth = getUnifiedObjectById(pickedId ?? definitionId ?? '')?.dimensions.depth ?? 0;
    if (first && wallId && (!onFloor || first.distance < raycaster.ray.origin.distanceTo(floor))) {
      const wall = shapes.find((s) => s.id === wallId);
      const at = wall ? wallSidePoint(wall, { x: first.point.x * ppm, y: first.point.z * ppm }, eye, rooms, focusRoomId, depth, ppm) : null;
      if (at) return at;
    }
    if (!onFloor) return null;
    const point = { x: floor.x * ppm, y: floor.z * ppm };
    // Over a wall cut down to a stub, out of the house: the click is on that wall.
    const crossed = rooms.length ? wallCrossedTo(eye, point, shapes.filter((s) => s.type === 'wall' && onPlan(s)), rooms) : null;
    return (crossed && wallSidePoint(crossed.wall, crossed.at, eye, rooms, focusRoomId, depth, ppm)) || point;
  }, [camera, gl, scene, definitionId, focusRoomId]);

  useEffect(() => {
    pickRef.current = pick;
    return () => { pickRef.current = null; };
  }, [pick, pickRef]);

  useEffect(() => {
    sceneGesture.placing = !!def;
    if (!def) return;
    const el = gl.domElement;
    let press: { x: number; y: number; id: number } | null = null;
    const small = setsDownFromLibrary(def.id);
    const surfaceAt = (clientX: number, clientY: number): Surface | null => {
      const rect = el.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1), camera);
      return surfaceForNew(def.id, ray.ray);
    };

    const showGhost = (clientX: number, clientY: number) => {
      const ghost = ghostRef.current;
      if (!ghost) return;
      const surface = small ? surfaceAt(clientX, clientY) : null;
      const world = surface?.at ?? pick(clientX, clientY, def.id);
      const placement = world ? placementIn3D(def.id, world) : null;
      ghost.visible = !!placement;
      if (!placement) return;
      const ppm = worldPerMm();
      ghost.position.set(placement.center.x / ppm, surface?.top ?? 0, placement.center.y / ppm);
      ghost.rotation.set(0, (-placement.rotation * Math.PI) / 180, 0);
    };
    const onMove = (e: PointerEvent) => showGhost(e.clientX, e.clientY);
    const onLeave = () => { if (ghostRef.current) ghostRef.current.visible = false; };
    const onDown = (e: PointerEvent) => {
      if (e.button === 0) press = { x: e.clientX, y: e.clientY, id: e.pointerId };
    };
    const onUp = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.id) return;
      const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y);
      press = null;
      if (moved > CLICK_SLOP_PX) return; // a look around, not a placement
      const surface = small ? surfaceAt(e.clientX, e.clientY) : null;
      if (surface) {
        swallowClick();
        onPlaced(placeOnSurface(def.id, surface));
        return;
      }
      const world = pick(e.clientX, e.clientY, def.id);
      if (!world) return;
      swallowClick();
      onPlaced(placeAt(def.id, world));
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    return () => {
      sceneGesture.placing = false;
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', onUp);
    };
  }, [def, gl, pick, onPlaced, camera]);

  if (!def) return null;
  const { width, depth, height } = def.dimensions;
  const bottom = def.wallBehavior.defaultElevationMM || 0;
  return (
    <group ref={ghostRef} visible={false}>
      <mesh position={[0, bottom + height / 2, 0]} raycast={() => null}>
        <boxGeometry args={[width, height, depth]} />
        <meshBasicMaterial color={GHOST_INK} transparent opacity={0.08} depthWrite={false} />
        <Edges color={GHOST_INK} />
      </mesh>
    </group>
  );
}
