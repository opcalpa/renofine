/**
 * The grip under a pendant's shade in 3D (Carl 16 dec): drag it down and the lamp hangs lower, as a size grip changes a
 * measure. One drag is one undo step; the readout says how far it hangs from the ceiling and how high over the floor.
 */
import { useCallback, useState } from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useTranslation } from 'react-i18next';
import type { SceneObject } from '../utils/sceneObjects';
import { dropAt, shadeBottom } from '../utils/pendantDrop';
import { useFloorMapStore } from '../../store';
import { beginGesture, endGesture } from '../../editor/core/executor';
import { execute } from '../../editor/core/commands';
import { sceneGesture, swallowClick } from './clickSlop';

const Z_RANGE = [15, 5];
const mmText = (mm: number) => Math.round(mm).toLocaleString('sv-SE');

export function PendantGrip3D({ object, ceilingMM, portal }: { object: SceneObject; ceilingMM: number; portal: React.MutableRefObject<HTMLElement> }) {
  const { t } = useTranslation();
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const [active, setActive] = useState<number | null>(null);
  const drop = object.grammarCtx?.pendantMM ?? 0;
  const ceiling = object.ceilingMM ?? ceilingMM;
  const at: [number, number, number] = [object.centerX, shadeBottom(ceiling, drop, object.height), object.centerY];

  const start = useCallback(
    (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const grip = new THREE.Vector3(object.centerX, shadeBottom(ceiling, drop, object.height), object.centerY);
      // Upright through the grip, turned to the camera, as the height grip.
      const toCamera = new THREE.Vector3().subVectors(camera.position, grip).setY(0);
      if (toCamera.lengthSq() < 1) toCamera.set(0, 0, 1);
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(toCamera.normalize(), grip);
      const raycaster = new THREE.Raycaster();
      const ndc = new THREE.Vector2();
      const hit = new THREE.Vector3();
      const pointerY = (ev: PointerEvent) => {
        const rect = gl.domElement.getBoundingClientRect();
        ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
        raycaster.setFromCamera(ndc, camera);
        return raycaster.ray.intersectPlane(plane, hit)?.y ?? null;
      };
      const first = pointerY(e);
      if (first === null) return;
      const offset = grip.y - first;
      const pointerId = e.pointerId;
      let started = false;
      sceneGesture.objectDragging = true;
      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        const y = pointerY(ev);
        if (y === null) return;
        const free = ev.metaKey || ev.ctrlKey;
        const mm = dropAt(y + offset, ceiling, object.height, free);
        const shape = useFloorMapStore.getState().shapes.find((s) => s.id === object.id);
        if (!shape) return;
        if (!started) {
          started = true;
          beginGesture(t('floormap.3dGrip.pendantGesture', 'Pendellängd'));
        }
        if (mm !== ((shape.metadata?.pendantMM as number | undefined) ?? 0)) {
          execute('shape.update', { id: object.id, updates: { metadata: { ...shape.metadata, pendantMM: mm || undefined } } });
        }
        setActive(mm);
      };
      const onUp = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        sceneGesture.objectDragging = false;
        setActive(null);
        if (started) {
          endGesture();
          swallowClick();
        }
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    // The grip's place is read at the press; a drag in progress keeps its own plane.
    [camera, gl, ceiling, object.id, object.centerX, object.centerY, object.height, drop, t],
  );

  return (
    <Html position={at} portal={portal} zIndexRange={Z_RANGE}>
      <div
        data-testid="3d-grip-pendant"
        title={t('floormap.3dGrip.pendant', 'Dra upp eller ner: hur långt lampan hänger från taket. Cmd + dra = utan steg.')}
        className="pointer-events-auto flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center"
        style={{ cursor: 'ns-resize' }}
        onPointerDown={(e) => start(e.nativeEvent)}
      >
        <span className="block h-2 w-2 border border-gray-900 bg-white" />
      </div>
      {active !== null && (
        <div data-testid="3d-grip-readout" className="pointer-events-none absolute left-2.5 top-[-22px] whitespace-nowrap bg-white/85 px-1 text-[11px] leading-4 tabular-nums text-gray-900">
          {t('floormap.3dGrip.pendantReadout', '{{drop}} mm från taket · {{floor}} över golvet', { drop: mmText(active), floor: mmText(shadeBottom(ceiling, active, object.height)) })}
        </div>
      )}
    </Html>
  );
}
