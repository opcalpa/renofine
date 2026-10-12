/**
 * Camera controls for 3D view
 *
 * Orbit controls built for a laptop trackpad as much as a mouse: drag rotates,
 * shift/ctrl-drag or a two-finger swipe moves, pinch or wheel zooms to the cursor,
 * double-click centres on that spot of the floor.
 */

import { useRef, useEffect, useCallback } from 'react';
import { useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsType } from 'three-stdlib';
import type { SceneBounds } from '../utils/sceneModel';

// 3/4 view: 42° from vertical, seen from the plan's bottom edge and a
// little from the left, so the plan keeps its 2D orientation (x right).
const FIT_POLAR = (42 * Math.PI) / 180;
const FIT_AZIMUTH = (-25 * Math.PI) / 180;
const FIT_MARGIN = 1.08;

interface CameraControlsProps {
  /** Plan bounding box (mm) to frame. */
  bounds: SceneBounds | null;
  /** Framing happens once per key: change it (plan switch, reset) to re-fit. */
  fitKey: string;
  minDistance?: number;
  maxDistance?: number;
  minPolarAngle?: number;
  maxPolarAngle?: number;
  enableDamping?: boolean;
  /** Kept at the orbit target, so walk mode can start where you were looking. */
  targetRef?: { current: THREE.Vector3 };
}

export function CameraControls({
  bounds,
  fitKey,
  minDistance = 1000,
  maxDistance = 50000,
  minPolarAngle = 0.1,
  maxPolarAngle = Math.PI / 2.1, // Limit to prevent going below floor
  enableDamping = true,
  targetRef,
}: CameraControlsProps) {
  const controlsRef = useRef<OrbitControlsType>(null);
  const { camera, gl, raycaster, pointer } = useThree();
  const maxDistanceRef = useRef(maxDistance);
  const fittedKeyRef = useRef<string | null>(null);

  // Floor plane for raycasting (Y = 0)
  const floorPlane = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));

  // Frame the whole plan once per fitKey (and camera); later shape edits keep
  // the user's camera where they left it.
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls || !(camera instanceof THREE.PerspectiveCamera)) return;
    const key = `${fitKey}|${camera.uuid}`;
    if (fittedKeyRef.current === key) return;
    if (!bounds) {
      // Plan still loading (or empty): fit as soon as it has geometry.
      fittedKeyRef.current = null;
      return;
    }
    fittedKeyRef.current = key;

    const center = new THREE.Vector3(
      (bounds.minX + bounds.maxX) / 2,
      bounds.maxY / 2,
      (bounds.minZ + bounds.maxZ) / 2
    );
    const radius = 0.5 * Math.hypot(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ, bounds.maxY);
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
    const distance = Math.max(minDistance, (radius / Math.sin(Math.min(vFov, hFov) / 2)) * FIT_MARGIN);

    maxDistanceRef.current = Math.max(maxDistance, distance * 2);
    camera.far = Math.max(100000, distance * 6);
    camera.updateProjectionMatrix();
    camera.position.set(
      center.x + distance * Math.sin(FIT_POLAR) * Math.sin(FIT_AZIMUTH),
      center.y + distance * Math.cos(FIT_POLAR),
      center.z + distance * Math.sin(FIT_POLAR) * Math.cos(FIT_AZIMUTH)
    );
    controls.target.copy(center);
    controls.update();
    targetRef?.current.copy(center);
  }, [bounds, fitKey, camera, minDistance, maxDistance, targetRef]);

  // Zoom by a factor toward the floor point under the cursor.
  const zoomAt = useCallback((factor: number) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const currentDistance = camera.position.distanceTo(controls.target);
    const newDistance = THREE.MathUtils.clamp(currentDistance * factor, minDistance, maxDistanceRef.current);
    if (Math.abs(newDistance - currentDistance) < 1) return;

    raycaster.setFromCamera(pointer, camera);
    const hit = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(floorPlane.current, hit)) {
      // Pull the target toward the point under the cursor as we close in.
      const zoomAmount = 1 - newDistance / currentDistance;
      controls.target.add(new THREE.Vector3().subVectors(hit, controls.target).multiplyScalar(zoomAmount * 0.5));
    }
    const direction = new THREE.Vector3().subVectors(camera.position, controls.target).normalize();
    camera.position.copy(controls.target).add(direction.multiplyScalar(newDistance));
    controls.update();
  }, [camera, pointer, raycaster, minDistance]);

  // Slide camera and target together over the floor, by screen pixels.
  const panBy = useCallback((dxPx: number, dyPx: number) => {
    const controls = controlsRef.current;
    if (!controls || !(camera instanceof THREE.PerspectiveCamera)) return;
    const distance = camera.position.distanceTo(controls.target);
    // World units per screen pixel at the target's depth.
    const perPx = (2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / gl.domElement.clientHeight;
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0).setY(0).normalize();
    const forward = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), right).normalize();
    const move = right.multiplyScalar(dxPx * perPx).add(forward.multiplyScalar(-dyPx * perPx));
    camera.position.add(move);
    controls.target.add(move);
    controls.update();
  }, [camera, gl.domElement]);

  // Trackpad first, mouse unchanged:
  //   pinch (ctrl+wheel on a Mac)  → zoom to cursor, proportional to the pinch
  //   two-finger swipe             → move over the plan, like a map
  //   mouse wheel (notched)        → zoom to cursor
  // A trackpad sends dozens of small events per swipe; a fixed step per event
  // made the old zoom race (Carl 2026-10-09: "svårt att förflytta sig").
  const lastTrackpadRef = useRef(0);
  const handleWheel = useCallback((event: WheelEvent) => {
    event.preventDefault();
    if (event.ctrlKey) {
      zoomAt(Math.exp(event.deltaY * 0.01));
      return;
    }
    const legacy = (event as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY ?? 0;
    const notched =
      event.deltaMode !== 0 ||
      (event.deltaX === 0 && legacy !== 0 && Math.abs(legacy) % 120 === 0);
    // Inside a swipe, a stray round number is still the trackpad.
    const inSwipe = event.timeStamp - lastTrackpadRef.current < 250;
    if (notched && !inSwipe) {
      zoomAt(Math.exp(THREE.MathUtils.clamp(event.deltaY, -200, 200) * 0.0015));
      return;
    }
    lastTrackpadRef.current = event.timeStamp;
    panBy(event.deltaX, event.deltaY);
  }, [zoomAt, panBy]);

  // Double-click on the floor: centre the view there.
  const centreOn = useCallback(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    raycaster.setFromCamera(pointer, camera);
    const hit = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(floorPlane.current, hit)) return;
    const move = hit.sub(controls.target).setY(0);
    camera.position.add(move);
    controls.target.add(move);
    controls.update();
  }, [camera, pointer, raycaster]);

  const handleDoubleClick = useCallback((e: MouseEvent) => {
    // The scene's own handlers sit on the canvas's parent and run after this
    // one: wait for the event to finish bubbling, then leave it alone if an
    // object took it (it opened its details).
    setTimeout(() => {
      if (!e.defaultPrevented) centreOn();
    });
  }, [centreOn]);

  useEffect(() => {
    const domElement = gl.domElement;
    domElement.addEventListener('wheel', handleWheel, { passive: false });
    domElement.addEventListener('dblclick', handleDoubleClick);
    return () => {
      domElement.removeEventListener('wheel', handleWheel);
      domElement.removeEventListener('dblclick', handleDoubleClick);
    };
  }, [gl.domElement, handleWheel, handleDoubleClick]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      minDistance={minDistance}
      // Distance is clamped by the wheel handler (maxDistanceRef grows with the plan)
      maxDistance={Infinity}
      minPolarAngle={minPolarAngle}
      maxPolarAngle={maxPolarAngle}
      enableDamping={enableDamping}
      dampingFactor={0.05}
      rotateSpeed={0.5}
      panSpeed={0.8}
      // Disable built-in zoom since we handle it ourselves
      enableZoom={false}
      // Enable touch gestures for rotate and pan
      onChange={() => {
        if (targetRef && controlsRef.current) targetRef.current.copy(controlsRef.current.target);
      }}
      touches={{
        ONE: 1, // ROTATE
        TWO: 2, // DOLLY_PAN (we'll handle dolly separately)
      }}
    />
  );
}
