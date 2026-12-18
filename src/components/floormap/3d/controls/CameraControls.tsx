/**
 * Camera controls for 3D view
 *
 * Orbit controls built for a laptop trackpad as much as a mouse: drag rotates
 * around the point you pressed on, shift/ctrl-drag or a two-finger swipe moves,
 * pinch or wheel zooms to the cursor, double-click centres on the wall, floor or object under it (never the empty grid).
 */

import { useRef, useEffect, useCallback } from 'react';
import { useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsType } from 'three-stdlib';
import type { SceneBounds } from '../utils/sceneModel';
import type { CameraView } from '../utils/wallView';
import { dragSign } from '../hooks/useInvertDrag';
import { sceneGesture } from '../scene/clickSlop';
import { orbitPivot } from '../utils/orbitPivot';
import { useLookCloser } from './lookCloser';
import { looksAt } from './cameraMemory';

// 3/4 view: 42° from vertical, seen from the plan's bottom edge and a
// little from the left, so the plan keeps its 2D orientation (x right).
const FIT_POLAR = (42 * Math.PI) / 180;
const FIT_AZIMUTH = (-25 * Math.PI) / 180;
const FIT_MARGIN = 1.08;

/** The ground grid's name: pressing on it is pressing on the floor, not on a thing. */
export const GRID_NAME = 'rf-grid';
/** Radians per dragged pixel. */
const ROTATE_PER_PX = 0.005;
/** The camera never dips below this height (mm). */
const MIN_CAMERA_Y = 100;

/** The nearest thing of the model under the ray: a wall, a floor, an object; never the ground grid. */
export function modelHit(raycaster: THREE.Raycaster, scene: THREE.Scene): THREE.Intersection | undefined {
  return raycaster
    .intersectObjects(scene.children, true)
    .find((h) => (h.object as THREE.Mesh).isMesh && h.object.name !== GRID_NAME && h.object.parent?.name !== GRID_NAME);
}

interface CameraControlsProps {
  /** Plan bounding box (mm) to frame. */
  bounds: SceneBounds | null;
  /** Framing happens once per key: change it (plan switch, reset) to re-fit. */
  fitKey: string;
  /** The drawing shown: switching it keeps the camera where it stands (`looksAt`). */
  planId: string | null;
  minDistance?: number;
  maxDistance?: number;
  minPolarAngle?: number;
  maxPolarAngle?: number;
  enableDamping?: boolean;
  /** Kept at the orbit target, so walk mode can start where you were looking. */
  targetRef?: { current: THREE.Vector3 };
  /** Stand here instead of framing the bounds (Vägg → 3D: in front of the wall you were looking at). */
  view?: CameraView | null;
  /** In a frame (the landing page's scene): the plain wheel scrolls the page; pinch and ctrl/cmd + wheel zoom. */
  wheelScrollsPage?: boolean;
}

export function CameraControls({
  bounds,
  fitKey,
  planId,
  minDistance = 1000,
  maxDistance = 50000,
  minPolarAngle = 0.1,
  maxPolarAngle = Math.PI / 2.1, // Limit to prevent going below floor
  enableDamping = true,
  targetRef,
  view,
  wheelScrollsPage = false,
}: CameraControlsProps) {
  const controlsRef = useRef<OrbitControlsType>(null);
  const { camera, gl, raycaster, pointer, scene } = useThree();
  const boundsRef = useRef(bounds);
  boundsRef.current = bounds;
  const maxDistanceRef = useRef(maxDistance);
  const fittedKeyRef = useRef<string | null>(null);
  /** The drawing and camera last framed. */
  const framedRef = useRef<{ planId: string | null; camera: string } | null>(null);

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
    const before = framedRef.current;
    framedRef.current = { planId, camera: camera.uuid };
    if (before && before.camera === camera.uuid && before.planId !== planId && looksAt(controls.target, bounds)) return;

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
    if (view) {
      camera.position.set(...view.from);
      controls.target.set(...view.at);
      controls.update();
      targetRef?.current.set(...view.at);
      return;
    }
    camera.position.set(
      center.x + distance * Math.sin(FIT_POLAR) * Math.sin(FIT_AZIMUTH),
      center.y + distance * Math.cos(FIT_POLAR),
      center.z + distance * Math.sin(FIT_POLAR) * Math.cos(FIT_AZIMUTH)
    );
    controls.target.copy(center);
    controls.update();
    targetRef?.current.copy(center);
  }, [bounds, fitKey, planId, camera, minDistance, maxDistance, targetRef, view]);

  // Zoom by a factor toward the floor point under the cursor.
  const zoomAt = useCallback((factor: number, at: THREE.Vector2 = pointer) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const currentDistance = camera.position.distanceTo(controls.target);
    const newDistance = THREE.MathUtils.clamp(currentDistance * factor, minDistance, maxDistanceRef.current);
    if (Math.abs(newDistance - currentDistance) < 1) return;

    raycaster.setFromCamera(at, camera);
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
    if (wheelScrollsPage && !event.ctrlKey && !event.metaKey) return;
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
  }, [zoomAt, panBy, wheelScrollsPage]);

  // Dev-only handle for e2e/screenshots: put the camera exactly somewhere.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __rf3d?: unknown };
    w.__rf3d = {
      look: (from: [number, number, number], at: [number, number, number]) => {
        const controls = controlsRef.current;
        if (!controls) return;
        camera.position.set(...from);
        controls.target.set(...at);
        controls.update();
      },
      camera: () => {
        const at = controlsRef.current?.target;
        return { from: camera.position.toArray(), at: at ? at.toArray() : null };
      },
    };
    return () => { delete w.__rf3d; };
  }, [camera]);

  // Drag rotates around the point under the cursor at press (SketchUp, Fusion,
  // Google Earth): press on a corner, drag, and you swing around that corner.
  // The camera, its view and the orbit target turn together about the pivot as
  // one rigid motion, so nothing jumps and the camera still looks at its target.
  const pivotAt = useCallback((clientX: number, clientY: number): THREE.Vector3 | null => {
    const rect = gl.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = modelHit(raycaster, scene);
    const floor = new THREE.Vector3();
    const onFloor = !!raycaster.ray.intersectPlane(floorPlane.current, floor);
    const p = orbitPivot(camera.position, hit?.point ?? null, onFloor ? floor : null, boundsRef.current);
    return p ? new THREE.Vector3(p.x, p.y, p.z) : null;
  }, [camera, gl.domElement, raycaster, scene]);

  useEffect(() => {
    const el = gl.domElement;
    const pointers = new Map<number, { x: number; y: number }>();
    // Two fingers on a phone: the pinch zooms toward the point between them (Carl 18 dec: "kunde inte pinch zooma").
    // OrbitControls keeps the two-finger pan; its own dolly is off because the wheel zoom is ours.
    let pinchGap = 0;
    const gap = () => {
      const [a, b] = [...pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    let drag: { id: number; x: number; y: number; pivot: THREE.Vector3 } | null = null;

    const turn = (rotation: THREE.Quaternion, pivot: THREE.Vector3) => {
      const controls = controlsRef.current;
      if (!controls) return;
      camera.position.sub(pivot).applyQuaternion(rotation).add(pivot);
      camera.quaternion.premultiply(rotation);
      controls.target.sub(pivot).applyQuaternion(rotation).add(pivot);
    };

    const onDown = (e: PointerEvent) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      // A second finger is a pinch or a swipe: the pinch is ours, the swipe OrbitControls'.
      if (pointers.size > 1) { drag = null; pinchGap = pointers.size === 2 ? gap() : 0; return; }
      if (e.button !== 0 || e.shiftKey || e.ctrlKey || e.metaKey) return;
      const controls = controlsRef.current;
      const pivot = pivotAt(e.clientX, e.clientY) ?? controls?.target.clone() ?? null;
      if (pivot) drag = { id: e.pointerId, x: e.clientX, y: e.clientY, pivot };
    };
    const onMove = (e: PointerEvent) => {
      const controls = controlsRef.current;
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2 && pinchGap > 0 && e.pointerType === 'touch') {
        const now = gap();
        if (now > 0) {
          const [a, b] = [...pointers.values()];
          const rect = el.getBoundingClientRect();
          const mid = new THREE.Vector2(
            (((a.x + b.x) / 2 - rect.left) / rect.width) * 2 - 1,
            -(((a.y + b.y) / 2 - rect.top) / rect.height) * 2 + 1,
          );
          zoomAt(pinchGap / now, mid);
          pinchGap = now;
        }
        return;
      }
      if (!drag || e.pointerId !== drag.id || !controls) return;
      // The press landed on an object: it moves, the camera stands still.
      if (sceneGesture.objectDragging) { drag = null; return; }
      const sign = dragSign();
      const dx = (e.clientX - drag.x) * sign, dy = (e.clientY - drag.y) * sign;
      drag.x = e.clientX;
      drag.y = e.clientY;
      const up = new THREE.Vector3(0, 1, 0);
      turn(new THREE.Quaternion().setFromAxisAngle(up, -dx * ROTATE_PER_PX), drag.pivot);
      camera.updateMatrixWorld();
      // Tilt about the camera's own horizontal axis, inside the polar limits.
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize();
      const tilt = new THREE.Quaternion().setFromAxisAngle(right, -dy * ROTATE_PER_PX);
      const offset = camera.position.clone().sub(controls.target).applyQuaternion(tilt);
      const polar = offset.angleTo(up);
      const nextY = camera.position.clone().sub(drag.pivot).applyQuaternion(tilt).add(drag.pivot).y;
      if (polar >= minPolarAngle && polar <= maxPolarAngle && nextY >= MIN_CAMERA_Y) turn(tilt, drag.pivot);
      camera.updateMatrixWorld();
      controls.update();
    };
    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      pinchGap = pointers.size === 2 ? gap() : 0;
      if (drag && e.pointerId === drag.id) drag = null;
    };

    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [camera, gl.domElement, pivotAt, zoomAt, minPolarAngle, maxPolarAngle]);

  // Centre the view on a spot: a double-click on a wall or the floor (as SketchUp and Floorplanner), or "Titta närmare" in a menu.
  const centreAt = useCallback((at: THREE.Vector3) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const move = at.clone().sub(controls.target).setY(0);
    camera.position.add(move);
    controls.target.add(move);
    controls.update();
  }, [camera]);

  // Only on what is there: a double-click on the empty grid outside the house threw the house off the screen
  // (3D-ronden 8 dec, D5, c-26, c-52).
  const centreOn = useCallback(() => {
    raycaster.setFromCamera(pointer, camera);
    const model = modelHit(raycaster, scene);
    if (model) centreAt(model.point.clone());
  }, [camera, pointer, raycaster, scene, centreAt]);

  const lookCloser = useLookCloser((s) => s.at);
  useEffect(() => {
    if (!lookCloser) return;
    centreAt(lookCloser);
    useLookCloser.getState().lookAt(null);
  }, [lookCloser, centreAt]);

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
      // Rotation is ours (around the pressed point, above); OrbitControls keeps
      // shift/ctrl-drag panning and two-finger gestures.
      enableRotate={false}
      panSpeed={0.8}
      // Disable built-in zoom since we handle it ourselves
      enableZoom={false}
      // Enable touch gestures for rotate and pan
      onChange={() => {
        if (targetRef && controlsRef.current) targetRef.current.copy(controlsRef.current.target);
      }}
      touches={{
        ONE: 1, // ROTATE — taken by our pivot rotation (one pointer)
        TWO: 2, // DOLLY_PAN (we'll handle dolly separately)
      }}
    />
  );
}
