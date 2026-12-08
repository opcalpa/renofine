/**
 * Turning an object in 3D by its turn grip (Carl 30 nov: "vrida och vända på det själv även i 3d läge"): the angle
 * follows the pointer round the object's centre on the floor, by the plan's rule (turnedRotation), one undo step.
 */
import { useCallback } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { useFloorMapStore } from '../../store';
import { beginGesture, endGesture } from '../../editor/core/executor';
import { execute } from '../../editor/core/commands';
import { objectPlacement } from '../../editor/objects/objectModel';
import type { SceneObject } from '../utils/sceneObjects';
import { turnedRotation } from '../utils/objectGrips';
import { settleTurn } from '../../editor/objects/settleMove';
import { sceneGesture, swallowClick } from '../scene/clickSlop';

export function useObjectTurn() {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  return useCallback(
    (e: PointerEvent, box: SceneObject, readout: (deg: number | null) => void): void => {
      const stored = useFloorMapStore.getState().shapes.find((s) => s.id === box.id);
      if (!stored || stored.locked) return;
      e.preventDefault();
      e.stopPropagation();
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const raycaster = new THREE.Raycaster();
      const ndc = new THREE.Vector2();
      const hit = new THREE.Vector3();
      const angleAt = (ev: PointerEvent): number | null => {
        const rect = gl.domElement.getBoundingClientRect();
        ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
        raycaster.setFromCamera(ndc, camera);
        const p = raycaster.ray.intersectPlane(plane, hit);
        return p ? (Math.atan2(p.z - box.centerY, p.x - box.centerX) * 180) / Math.PI : null;
      };
      const start = angleAt(e);
      if (start === null) return;
      const { center, rotation: startRotation } = objectPlacement(stored);
      const pointerId = e.pointerId;
      let started = false;
      sceneGesture.objectDragging = true;
      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        const a = angleAt(ev);
        if (a === null) return;
        if (!started) {
          started = true;
          beginGesture('Vrid');
        }
        // 15° steps, Cmd free; never into anything (the placement rule turns it, 3D-ronden 8 dec).
        const rotation = turnedRotation(startRotation, start, a, ev.metaKey || ev.ctrlKey);
        const free = ev.metaKey || ev.ctrlKey;
        const at = free ? center : settleTurn({ ...stored, metadata: { ...stored.metadata, placementX: center.x, placementY: center.y } }, rotation, useFloorMapStore.getState().shapes);
        execute('object.moveTo', { id: box.id, center: at, rotation, wallRelative: null });
        readout(rotation);
      };
      const onUp = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        sceneGesture.objectDragging = false;
        readout(null);
        if (started) {
          endGesture();
          swallowClick();
        }
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [camera, gl]
  );
}
