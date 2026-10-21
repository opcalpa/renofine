/**
 * Placing an object from the library in 3D: the object's outline follows the
 * pointer over the floor, a click sets it down there. Same pipeline as the
 * plan (its snap steps, then placeObjectWithLinkage): the wall snap that turns
 * a cabinet's back to the wall, the room link, one undo step.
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
import { snapAlongWall } from '../../editor/objects/objectSnap';
import { CLICK_SLOP_PX, sceneGesture, swallowClick } from './clickSlop';

const GHOST_INK = '#2563eb';

/** Where on the floor (y = 0) a screen point lies, in plan world units. */
export type FloorPick = (clientX: number, clientY: number) => { x: number; y: number } | null;

/** A cabinet's back this close to a wall face goes onto the wall; further out it stands where clicked. */
const CAPTURE_MM = 150;
/** Out in the room it still turns square to the nearest wall within this reach. */
const PARALLEL_REACH_MM = 6000;
const EDGE_SNAP_MM = 60;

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
    const start = snapAlongWall('', snapped.wallRelative, shapes, EDGE_SNAP_MM);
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

interface PlaceObject3DProps {
  /** The library object being placed; null = not placing. */
  definitionId: string | null;
  onPlaced: (shapeId: string | null) => void;
  pickRef: { current: FloorPick | null };
}

export function PlaceObject3D({ definitionId, onPlaced, pickRef }: PlaceObject3DProps) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const ghostRef = useRef<THREE.Group>(null);
  const def = useMemo(() => (definitionId ? getUnifiedObjectById(definitionId) : null), [definitionId]);

  const pick = useCallback<FloorPick>((clientX, clientY) => {
    const rect = gl.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, camera);
    const hit = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit)) return null;
    const ppm = worldPerMm();
    return { x: hit.x * ppm, y: hit.z * ppm };
  }, [camera, gl]);

  useEffect(() => {
    pickRef.current = pick;
    return () => { pickRef.current = null; };
  }, [pick, pickRef]);

  useEffect(() => {
    sceneGesture.placing = !!def;
    if (!def) return;
    const el = gl.domElement;
    let press: { x: number; y: number; id: number } | null = null;

    const showGhost = (clientX: number, clientY: number) => {
      const ghost = ghostRef.current;
      if (!ghost) return;
      const world = pick(clientX, clientY);
      const placement = world ? placementIn3D(def.id, world) : null;
      ghost.visible = !!placement;
      if (!placement) return;
      const ppm = worldPerMm();
      ghost.position.set(placement.center.x / ppm, 0, placement.center.y / ppm);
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
      const world = pick(e.clientX, e.clientY);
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
  }, [def, gl, pick, onPlaced]);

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
