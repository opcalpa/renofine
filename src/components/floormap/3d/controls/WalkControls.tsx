/**
 * Walk mode: stand in the home at eye height and look around.
 *
 * Drag looks (yaw/pitch), arrow keys or WASD walk (Shift walks faster), a
 * two-finger swipe walks forward/back and sideways, a pinch steps forward or
 * back, and a double-click on the floor walks you there. No collisions in v1:
 * walls you walk into you walk through.
 *
 * Units are mm, like the rest of the scene. Entering starts at `start` facing
 * the way the orbit camera was facing, so the switch does not spin you round.
 */

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { dragSign } from '../hooks/useInvertDrag';

const EYE_MM = 1600;
const WALK_MM_PER_S = 1400;
const RUN_FACTOR = 2.5;
const LOOK_RAD_PER_PX = 0.004;
const MAX_PITCH = (80 * Math.PI) / 180;
const WALK_FOV = 70;
const TELEPORT_S = 0.6;

const KEYS: Record<string, [number, number]> = {
  KeyW: [1, 0], ArrowUp: [1, 0],
  KeyS: [-1, 0], ArrowDown: [-1, 0],
  KeyA: [0, -1], ArrowLeft: [0, -1],
  KeyD: [0, 1], ArrowRight: [0, 1],
};

interface WalkControlsProps {
  /** Floor point (mm) to stand on when walk mode opens. */
  /** Where to stand, and the way to face (along the room's longest sight); without it, the way the orbit camera looked. */
  start: { x: number; z: number; facing?: { x: number; z: number } };
}

export function WalkControls({ start }: WalkControlsProps) {
  const { camera, gl, raycaster, pointer } = useThree();
  const yaw = useRef(0);
  const pitch = useRef(0);
  const held = useRef(new Set<string>());
  const run = useRef(false);
  const glide = useRef<{ from: THREE.Vector3; to: THREE.Vector3; t: number } | null>(null);

  // Stand up at the start point, facing down the room (or where the orbit camera looked).
  useEffect(() => {
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    if (start.facing) dir.set(start.facing.x, 0, start.facing.z);
    yaw.current = Math.atan2(-dir.x, -dir.z);
    pitch.current = 0;
    camera.position.set(start.x, EYE_MM, start.z);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(0, yaw.current, 0);
    if (camera instanceof THREE.PerspectiveCamera) {
      const fov = camera.fov;
      camera.fov = WALK_FOV;
      camera.updateProjectionMatrix();
      return () => {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      };
    }
    // start is read once, on entering
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera]);

  useEffect(() => {
    const el = gl.domElement;
    let dragging: { x: number; y: number } | null = null;

    const step = (forward: number, right: number) => {
      const f = new THREE.Vector3(-Math.sin(yaw.current), 0, -Math.cos(yaw.current));
      const r = new THREE.Vector3(Math.cos(yaw.current), 0, -Math.sin(yaw.current));
      camera.position.addScaledVector(f, forward).addScaledVector(r, right);
      glide.current = null;
    };

    const onDown = (e: PointerEvent) => {
      dragging = { x: e.clientX, y: e.clientY };
      el.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      // Drag the scene: dragging right turns you left, like grabbing the view.
      const sign = dragSign();
      yaw.current += (e.clientX - dragging.x) * LOOK_RAD_PER_PX * sign;
      pitch.current = THREE.MathUtils.clamp(pitch.current + (e.clientY - dragging.y) * LOOK_RAD_PER_PX * sign, -MAX_PITCH, MAX_PITCH);
      dragging = { x: e.clientX, y: e.clientY };
    };
    const onUp = (e: PointerEvent) => {
      dragging = null;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      // Pinch steps forward/back; a swipe walks (up = forward) and sidesteps.
      if (e.ctrlKey) step(-e.deltaY * 20, 0);
      else step(-e.deltaY * 4, e.deltaX * 4);
    };
    const onDoubleClick = (e: MouseEvent) => {
      raycaster.setFromCamera(pointer, camera);
      const hit = new THREE.Vector3();
      if (!raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit)) return;
      // Objects handle the double-click after this listener (it opens their
      // details): walk there only if none did.
      setTimeout(() => {
        if (e.defaultPrevented) return;
        glide.current = { from: camera.position.clone(), to: new THREE.Vector3(hit.x, EYE_MM, hit.z), t: 0 };
      });
    };
    const typing = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (typing(e)) return;
      run.current = e.shiftKey;
      if (!KEYS[e.code]) return;
      e.preventDefault();
      held.current.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      run.current = e.shiftKey;
      held.current.delete(e.code);
    };
    const onBlur = () => held.current.clear();

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('dblclick', onDoubleClick);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('dblclick', onDoubleClick);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [camera, gl.domElement, raycaster, pointer]);

  useFrame((_, dt) => {
    let forward = 0, right = 0;
    for (const code of held.current) {
      forward += KEYS[code][0];
      right += KEYS[code][1];
    }
    if (forward || right) {
      const d = WALK_MM_PER_S * (run.current ? RUN_FACTOR : 1) * dt;
      const f = new THREE.Vector3(-Math.sin(yaw.current), 0, -Math.cos(yaw.current));
      const r = new THREE.Vector3(Math.cos(yaw.current), 0, -Math.sin(yaw.current));
      camera.position.addScaledVector(f, forward * d).addScaledVector(r, right * d);
      glide.current = null;
    }
    const g = glide.current;
    if (g) {
      g.t = Math.min(1, g.t + dt / TELEPORT_S);
      const k = g.t * g.t * (3 - 2 * g.t);
      camera.position.lerpVectors(g.from, g.to, k);
      if (g.t >= 1) glide.current = null;
    }
    camera.position.y = EYE_MM;
    camera.rotation.set(pitch.current, yaw.current, 0, 'YXZ');
  });

  return null;
}
