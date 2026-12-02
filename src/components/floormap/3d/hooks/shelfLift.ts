/**
 * A shelf in its compartment moves up and down when dragged (Carl 1 dec: "så fort jag försöker flytta på den flippar
 * den iväg ... jag tänker nog att jag kan ändra höjd direkt"). A board lying tight between two gables has nowhere to go
 * sideways, so a drag on it is a lift: it lands on and stops at the other shelves as the lift arrow does. Option/Alt
 * lifts a copy and leaves the original; Cmd at the press moves it freely as any object.
 */
import { sceneShapes } from '../isolate';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { useFloorMapStore } from '../../store';
import type { FloorMapShape } from '../../types';
import { beginGesture, endGesture } from '../../editor/core/executor';
import { execute } from '../../editor/core/commands';
import { objectSize, objectSizeUpdates } from '../../editor/objects/objectSize';
import { clearanceOthers, landBottom, LAND_SNAP_MM, stopVertical } from '../../editor/objects/objectClearance';
import { compartmentOf } from '../../editor/objects/boardSnap';
import { LIFT_STEP_MM, stepMM } from '../utils/objectGrips';
import { CLICK_SLOP_PX, sceneGesture, swallowClick } from '../scene/clickSlop';

/** Starts the lift when `shape` is a shelf in its compartment; false leaves the press to the ordinary drag. */
export function startShelfLift(
  e: ThreeEvent<PointerEvent>,
  shape: FloorMapShape,
  camera: THREE.Camera,
  dom: HTMLElement,
  copy: boolean
): boolean {
  if (e.metaKey || e.ctrlKey || !useFloorMapStore.getState().projectSettings.objectSnapEnabled) return false;
  const all = sceneShapes(useFloorMapStore.getState().shapes);
  const compartment = compartmentOf(shape, all);
  const size = objectSize(shape);
  if (!compartment || !size || size.bottom == null || size.height == null) return false;
  e.stopPropagation();
  const height = size.height;
  const startBottom = size.bottom;

  // Upright through the grab, turned to the camera so the pointer's height reads straight.
  const grab = e.point.clone();
  const toCamera = new THREE.Vector3().subVectors(camera.position, grab).setY(0);
  if (toCamera.lengthSq() < 1) toCamera.set(0, 0, 1);
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(toCamera.normalize(), grab);
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hit = new THREE.Vector3();
  const heightAt = (ev: PointerEvent): number | null => {
    const rect = dom.getBoundingClientRect();
    ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    return raycaster.ray.intersectPlane(plane, hit)?.y ?? null;
  };
  // What it stops at and lands on: the other shelves (the original too, for a copy).
  const landOn = clearanceOthers(shape, all);
  const footprint = compartment.me;
  const lowest = compartment.floor;
  const highest = compartment.ceiling - height;

  const pointerId = e.pointerId;
  const startX = e.nativeEvent.clientX;
  const startY = e.nativeEvent.clientY;
  let started = false;
  let targetId = shape.id;
  sceneGesture.objectDragging = true;

  const onMove = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return;
    if (!started) {
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) <= CLICK_SLOP_PX) return;
      started = true;
      beginGesture(copy ? 'Kopiera' : 'Flytta objekt');
      if (copy) targetId = (execute('selection.duplicate', { ids: [shape.id], offset: { x: 0, y: 0 } }) ?? [])[0] ?? shape.id;
    }
    const y = heightAt(ev);
    const shapes = useFloorMapStore.getState().shapes;
    const current = shapes.find((s) => s.id === targetId);
    if (y === null || !current) return;
    const raw = startBottom + (y - grab.y);
    const landed = landBottom(raw, height, footprint, landOn, LAND_SNAP_MM);
    const want = Math.min(highest, Math.max(lowest, landed !== raw ? Math.round(landed) : stepMM(raw, false, 0, LIFT_STEP_MM)));
    const was = objectSize(current)?.bottom ?? startBottom;
    const bottom = Math.round(stopVertical(was, want, height, footprint, landOn));
    const updates = objectSizeUpdates(current, { bottom }, shapes);
    if (updates) execute('shape.update', { id: targetId, updates });
  };
  const onUp = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    sceneGesture.objectDragging = false;
    if (started) {
      endGesture();
      swallowClick();
    }
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  return true;
}
