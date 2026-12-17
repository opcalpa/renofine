/**
 * Where the pointer is on the floor in 3D (dom 11 dec): Klistra in puts what was cut out there. Pointing at a wall is
 * pointing at the wall, not at the floor behind it (floorUnderHand); off the canvas there is no spot.
 */
import { useEffect } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { useFloorMapStore } from '../../store';
import { worldPerMm } from '../../editor/core/units';
import { floorUnderHand, wallUnderHand } from '../utils/handOnFloor';

type Point = { x: number; y: number };

let last: Point | null = null;
let lastWall: ReturnType<typeof wallUnderHand> = null;

/** The wall under the pointer in 3D, where along it and on which side (Klistra in mot en vägg, Carl 17 dec). */
export const pointerWall = () => lastWall;

/** The floor point (world units) under the pointer, or null when it is off the canvas or on a wall. */
export const pointerFloor = (): Point | null => last;

export function usePointerFloor(): void {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);

  useEffect(() => {
    const el = gl.domElement;
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    const onMove = (ev: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const at = ray.ray.intersectPlane(ground, hit);
      const { shapes, currentPlanId } = useFloorMapStore.getState();
      const walls = shapes.filter((s) => (s.type === 'wall' || s.type === 'opening') && (!currentPlanId || s.planId === currentPlanId));
      // Looking above the horizon there is no floor; the wall in front is still there, at a point far along the ray.
      const far = at ?? ray.ray.at(100000, new THREE.Vector3());
      lastWall = wallUnderHand(ray.ray.origin, far, walls, worldPerMm());
      if (!at) {
        last = null;
        return;
      }
      last = floorUnderHand(ray.ray.origin, at, walls, worldPerMm());
    };
    const onLeave = () => {
      last = null;
      lastWall = null;
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      last = null;
      lastWall = null;
    };
  }, [camera, gl]);
}
