/**
 * Camera controls for 3D view
 *
 * Provides orbit controls with zoom-to-cursor functionality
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
}

export function CameraControls({
  bounds,
  fitKey,
  minDistance = 1000,
  maxDistance = 50000,
  minPolarAngle = 0.1,
  maxPolarAngle = Math.PI / 2.1, // Limit to prevent going below floor
  enableDamping = true,
}: CameraControlsProps) {
  const controlsRef = useRef<OrbitControlsType>(null);
  const { camera, gl, raycaster, pointer } = useThree();
  const maxDistanceRef = useRef(maxDistance);
  const fittedKeyRef = useRef<string | null>(null);

  // Floor plane for raycasting (Y = 0)
  const floorPlane = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));
  const zoomSpeed = 0.15;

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
  }, [bounds, fitKey, camera, minDistance, maxDistance]);

  // Custom zoom handler for zoom-to-cursor
  const handleWheel = useCallback((event: WheelEvent) => {
    event.preventDefault();

    if (!controlsRef.current) return;

    const controls = controlsRef.current;
    const delta = event.deltaY > 0 ? 1 : -1;

    // Calculate zoom factor
    const zoomFactor = 1 + delta * zoomSpeed;

    // Get current distance from target
    const currentDistance = camera.position.distanceTo(controls.target);
    const newDistance = THREE.MathUtils.clamp(
      currentDistance * zoomFactor,
      minDistance,
      maxDistanceRef.current
    );

    // If we're not actually changing distance, skip
    if (Math.abs(newDistance - currentDistance) < 1) return;

    // Cast ray from mouse position to floor plane
    raycaster.setFromCamera(pointer, camera);
    const intersectPoint = new THREE.Vector3();

    if (raycaster.ray.intersectPlane(floorPlane.current, intersectPoint)) {
      // Calculate how much we're zooming (0 = no zoom, 1 = full zoom to point)
      const zoomAmount = 1 - (newDistance / currentDistance);

      // Move target towards the intersection point
      const targetDelta = new THREE.Vector3()
        .subVectors(intersectPoint, controls.target)
        .multiplyScalar(zoomAmount * 0.5); // 0.5 factor for smoother feel

      controls.target.add(targetDelta);

      // Move camera towards the point as well, maintaining the new distance
      const direction = new THREE.Vector3()
        .subVectors(camera.position, controls.target)
        .normalize();

      camera.position.copy(controls.target).add(direction.multiplyScalar(newDistance));
    } else {
      // Fallback: simple zoom without moving target
      const direction = new THREE.Vector3()
        .subVectors(camera.position, controls.target)
        .normalize();

      camera.position.copy(controls.target).add(direction.multiplyScalar(newDistance));
    }

    controls.update();
  }, [camera, pointer, raycaster, minDistance, zoomSpeed]);

  // Attach wheel listener
  useEffect(() => {
    const domElement = gl.domElement;
    domElement.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      domElement.removeEventListener('wheel', handleWheel);
    };
  }, [gl.domElement, handleWheel]);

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
      touches={{
        ONE: 1, // ROTATE
        TWO: 2, // DOLLY_PAN (we'll handle dolly separately)
      }}
    />
  );
}
