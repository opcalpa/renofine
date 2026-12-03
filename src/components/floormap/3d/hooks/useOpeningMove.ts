/**
 * A selected door, window or opening dragged along its wall in 3D, as an object is (Carl 3 dec: hur flyttar jag
 * fönstret). Only what is selected moves; a drag that starts on anything else turns the camera. The side nearest
 * the wall's start lands in steps of 50 mm (Cmd/Ctrl: free) and never passes either end. One drag, one undo step.
 */

import { useCallback } from 'react';
import * as THREE from 'three';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useFloorMapStore } from '../../store';
import { execute } from '../../editor/core/commands';
import { beginGesture, endGesture } from '../../editor/core/executor';
import { openingGaps, slideOpeningTo } from '../../editor/geometry/openingResize';
import { faceSeenBy } from '../utils/openingFace';
import type { ResolvedOpening } from '../utils/sceneModel';
import { CLICK_SLOP_PX, sceneGesture, swallowClick } from '../scene/clickSlop';

export function useOpeningMove(readOnly: boolean) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);

  return useCallback(
    (e: ThreeEvent<PointerEvent>, resolved: ResolvedOpening): void => {
      if (readOnly || sceneGesture.placing || e.button !== 0 || e.shiftKey) return;
      if (!useFloorMapStore.getState().selectedShapeIds.includes(resolved.id)) return;
      const shapes = useFloorMapStore.getState().shapes;
      const opening = shapes.find((s) => s.id === resolved.id);
      const wall = opening?.parentWallId ? shapes.find((s) => s.id === opening.parentWallId) : undefined;
      const face = wall ? faceSeenBy(wall, camera) : undefined;
      const gaps = opening && wall ? openingGaps(opening, wall, face) : null;
      if (!opening || !wall || !gaps) return;
      e.stopPropagation();

      const { start: a, end: b } = resolved;
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const u = { x: (b.x - a.x) / len, z: (b.y - a.y) / len };
      const grab = e.point.clone();
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(-u.z, 0, u.x), grab);
      const raycaster = new THREE.Raycaster();
      const ndc = new THREE.Vector2();
      const hit = new THREE.Vector3();
      const alongAt = (ev: PointerEvent): number | null => {
        const rect = gl.domElement.getBoundingClientRect();
        ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
        raycaster.setFromCamera(ndc, camera);
        const p = raycaster.ray.intersectPlane(plane, hit);
        return p ? (p.x - grab.x) * u.x + (p.z - grab.z) * u.z : null;
      };

      const pointerId = e.pointerId;
      const startX = e.nativeEvent.clientX;
      const startY = e.nativeEvent.clientY;
      let started = false;
      sceneGesture.objectDragging = true;

      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        if (!started) {
          if (Math.hypot(ev.clientX - startX, ev.clientY - startY) <= CLICK_SLOP_PX) return;
          started = true;
          beginGesture('Flytta öppning');
        }
        const delta = alongAt(ev);
        const now = useFloorMapStore.getState().shapes.find((s) => s.id === resolved.id);
        if (delta === null || !now) return;
        const t = slideOpeningTo(now, wall, gaps.startMM + delta, ev.metaKey || ev.ctrlKey, face);
        if (t !== null && Math.abs(t - (now.positionOnWall ?? 0.5)) > 1e-6) {
          execute('shape.update', { id: now.id, updates: { positionOnWall: t } });
        }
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
    },
    [camera, gl, readOnly]
  );
}
