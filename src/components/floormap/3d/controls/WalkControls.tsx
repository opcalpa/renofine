/**
 * Walk mode: stand in the home at eye height and look around.
 *
 * Drag looks (yaw/pitch), a tap or a click on the floor walks you there (the
 * floor asks, through walkTo), up/down and W/S walk, left/right turn and A/D
 * step sideways (Shift walks faster; dom 15 dec § 2.3: someone who never
 * played expects the left arrow to look left), a two-finger swipe walks
 * forward/back and sideways, a pinch steps forward or back. "Titta med musen"
 * locks the pointer so the head follows the mouse without a press, as in a
 * game; Esc lets go. A drag that starts on a selected object moves the object
 * and the head stands still. No collisions in v1: walls you walk into you walk through.
 *
 * Units are mm, like the rest of the scene. Entering starts at `start` facing
 * the way the orbit camera was facing, so the switch does not spin you round.
 */

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { dragSign } from '../hooks/useInvertDrag';
import { sceneGesture } from '../scene/clickSlop';
import { useEditorUiStore } from '../../editor/state/uiStore';
import { markWalked, registerWalkTo } from './walkTo';

const EYE_MM = 1600;
const WALK_MM_PER_S = 1400;
const RUN_FACTOR = 2.5;
const LOOK_RAD_PER_PX = 0.004;
const MOUSE_LOOK_RAD_PER_PX = 0.0025;
const MAX_PITCH = (80 * Math.PI) / 180;
const WALK_FOV = 70;
const TELEPORT_S = 0.6;
const TURN_RAD_PER_S = 1.6;

const KEYS: Record<string, [number, number]> = {
  KeyW: [1, 0], ArrowUp: [1, 0],
  KeyS: [-1, 0], ArrowDown: [-1, 0],
  KeyA: [0, -1],
  KeyD: [0, 1],
};
/** Left and right turn you, as a person expects; A and D step sideways, as a player expects. */
const TURN: Record<string, number> = { ArrowLeft: 1, ArrowRight: -1 };

interface WalkControlsProps {
  /** Floor point (mm) to stand on when walk mode opens. */
  /** Where to stand, and the way to face (along the room's longest sight); without it, the way the orbit camera looked. */
  start: { x: number; z: number; facing?: { x: number; z: number } };
}

export function WalkControls({ start }: WalkControlsProps) {
  const { camera, gl, scene } = useThree();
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
      markWalked();
    };

    const onDown = (e: PointerEvent) => {
      dragging = { x: e.clientX, y: e.clientY };
      el.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      // The press landed on a selected object: it moves, the head stands still (as in 3D from outside).
      if (sceneGesture.objectDragging) {
        dragging = null;
        return;
      }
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
    const typing = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (typing(e)) return;
      run.current = e.shiftKey;
      if (!KEYS[e.code] && !TURN[e.code]) return;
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
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [camera, gl.domElement]);

  // The floor walks you: a tap or a click glides you there.
  const walkedAt = useRef(0);
  useEffect(() => {
    registerWalkTo((x, z) => {
      glide.current = { from: camera.position.clone(), to: new THREE.Vector3(x, EYE_MM, z), t: 0 };
      walkedAt.current = performance.now();
      markWalked();
    });
    return () => registerWalkTo(null);
  }, [camera]);

  // Where no room is drawn (walls only, an open import) a click on the ground still walks: nothing in the scene under
  // the pointer, the ground plane is where you go (review 15 dec; before, a double-click did this).
  useEffect(() => {
    const el = gl.domElement;
    let down: { x: number; y: number } | null = null;
    const ray = new THREE.Raycaster();
    const onDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY };
    };
    const onClick = (e: MouseEvent) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6 || e.shiftKey) return;
      const clickedAt = performance.now();
      setTimeout(() => {
        if (walkedAt.current >= clickedAt) return;
        const rect = el.getBoundingClientRect();
        ray.setFromCamera(new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1), camera);
        const something = ray.intersectObjects(scene.children, true).some((h) => (h.object as THREE.Mesh).isMesh && h.object.visible);
        if (something) return;
        const hit = new THREE.Vector3();
        if (ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit)) {
          glide.current = { from: camera.position.clone(), to: new THREE.Vector3(hit.x, EYE_MM, hit.z), t: 0 };
          markWalked();
        }
      });
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('click', onClick);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('click', onClick);
    };
  }, [camera, gl.domElement, scene]);

  // Titta med musen: the pointer is locked to the scene and every move turns the head. The browser lets go on Esc.
  useEffect(() => {
    const el = gl.domElement;
    const ui = useEditorUiStore.getState;
    const locked = () => document.pointerLockElement === el;
    const lock = (on: boolean) => {
      if (on && !locked()) {
        const asked = el.requestPointerLock() as Promise<void> | undefined;
        asked?.catch?.(() => ui().setWalkMouseLook(false));
      } else if (!on && locked()) document.exitPointerLock();
    };
    const onLockChange = () => {
      if (!locked() && ui().walkMouseLook) ui().setWalkMouseLook(false);
    };
    const onLockError = () => ui().setWalkMouseLook(false);
    const onMouseMove = (e: MouseEvent) => {
      if (!locked()) return;
      yaw.current -= e.movementX * MOUSE_LOOK_RAD_PER_PX;
      pitch.current = THREE.MathUtils.clamp(pitch.current - e.movementY * MOUSE_LOOK_RAD_PER_PX, -MAX_PITCH, MAX_PITCH);
    };
    // The cursor is hidden while the mouse looks: a press selects or drags nothing it cannot see.
    const swallow = (e: Event) => {
      if (!locked()) return;
      e.stopPropagation();
      e.preventDefault();
    };
    lock(ui().walkMouseLook);
    const unsubscribe = useEditorUiStore.subscribe((state, prev) => {
      if (state.walkMouseLook !== prev.walkMouseLook) lock(state.walkMouseLook);
    });
    document.addEventListener('pointerlockchange', onLockChange);
    document.addEventListener('pointerlockerror', onLockError);
    el.addEventListener('mousemove', onMouseMove);
    for (const type of ['pointerdown', 'pointerup', 'click', 'dblclick', 'contextmenu']) window.addEventListener(type, swallow, true);
    return () => {
      unsubscribe();
      document.removeEventListener('pointerlockchange', onLockChange);
      document.removeEventListener('pointerlockerror', onLockError);
      el.removeEventListener('mousemove', onMouseMove);
      for (const type of ['pointerdown', 'pointerup', 'click', 'dblclick', 'contextmenu']) window.removeEventListener(type, swallow, true);
      if (locked()) document.exitPointerLock();
      if (ui().walkMouseLook) ui().setWalkMouseLook(false);
    };
  }, [gl.domElement]);

  useFrame((_, dt) => {
    let forward = 0, right = 0, turn = 0;
    for (const code of held.current) {
      if (TURN[code]) turn += TURN[code];
      else {
        forward += KEYS[code][0];
        right += KEYS[code][1];
      }
    }
    if (turn) yaw.current += turn * TURN_RAD_PER_S * dt;
    if (forward || right) {
      const d = WALK_MM_PER_S * (run.current ? RUN_FACTOR : 1) * dt;
      const f = new THREE.Vector3(-Math.sin(yaw.current), 0, -Math.cos(yaw.current));
      const r = new THREE.Vector3(Math.cos(yaw.current), 0, -Math.sin(yaw.current));
      camera.position.addScaledVector(f, forward * d).addScaledVector(r, right * d);
      glide.current = null;
      markWalked();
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
