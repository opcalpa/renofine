/**
 * Where the pointer is on the floor in 3D (dom 11 dec): Klistra in puts what was cut out there. Pointing at a wall is
 * pointing at the wall, not at the floor behind it (floorUnderHand); off the canvas there is no spot.
 */
import { useEffect } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { useFloorMapStore } from '../../store';
import { worldPerMm } from '../../editor/core/units';
import { floorUnderHand } from '../utils/handOnFloor';

type Point = { x: number; y: number };

let last: Point | null = null;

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
      if (!at) {
        last = null;
        return;
      }
      const { shapes, currentPlanId } = useFloorMapStore.getState();
      const walls = shapes.filter((s) => (s.type === 'wall' || s.type === 'opening') && (!currentPlanId || s.planId === currentPlanId));
      last = floorUnderHand(ray.ray.origin, at, walls, worldPerMm());
    };
    const onLeave = () => {
      last = null;
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      last = null;
    };
  }, [camera, gl]);
}
