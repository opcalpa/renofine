/**
 * Shift + drag in 3D draws the box that selects (dom 11 dec). The camera gives up Shift + drag; it still slides with
 * Cmd + drag, the right button and two fingers. A Shift + click (no travel) still adds or takes away one thing, and a
 * press on a grip belongs to the grip (grips are HTML over the canvas, so their press never reaches it). What the box
 * takes is selected while it is drawn, so it shows before the release; Esc puts the selection back.
 */
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import type { FloorMapShape } from '../../types';
import { useFloorMapStore } from '../../store';
import { useEditorUiStore } from '../../editor/state/uiStore';
import type { SceneObject } from '../utils/sceneObjects';
import { boxPicks, isCrossing, withWholeFurniture, type P3 } from '../utils/boxSelect';
import { CLICK_SLOP_PX, swallowClick } from '../scene/clickSlop';

const INK = '#2563eb';

export function useBoxSelect3D(on: boolean, objects: SceneObject[], walls: FloorMapShape[]) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null;
  // The latest things and walls, read by the listeners without re-binding them on every render.
  const latest = useRef({ objects, walls });
  latest.current = { objects, walls };

  useEffect(() => {
    if (!on) return;
    const el = gl.domElement;
    let press: { id: number; x: number; y: number; base: string[] } | null = null;
    let box: HTMLDivElement | null = null;

    const project = (p: P3) => {
      const r = el.getBoundingClientRect();
      const v = new THREE.Vector3(p.x, p.y, p.z);
      const behind = v.clone().applyMatrix4(camera.matrixWorldInverse).z >= 0;
      v.project(camera);
      return { x: ((v.x + 1) / 2) * r.width, y: ((1 - v.y) / 2) * r.height, behind };
    };
    const end = () => {
      box?.remove();
      box = null;
      press = null;
      if (controls) controls.enabled = true;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('keydown', onKey, true);
    };
    const onMove = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.id) return;
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const sx = press.x - r.left, sy = press.y - r.top;
      if (!box) {
        if (Math.hypot(x - sx, y - sy) <= CLICK_SLOP_PX) return;
        box = document.createElement('div');
        box.dataset.testid = '3d-select-box';
        Object.assign(box.style, { position: 'absolute', pointerEvents: 'none', zIndex: '20', border: `1px solid ${INK}`, background: 'rgba(37,99,235,0.06)' });
        el.parentElement?.appendChild(box);
      }
      const crossing = isCrossing(sx, x);
      Object.assign(box.style, {
        left: `${el.offsetLeft + Math.min(sx, x)}px`,
        top: `${el.offsetTop + Math.min(sy, y)}px`,
        width: `${Math.abs(x - sx)}px`,
        height: `${Math.abs(y - sy)}px`,
        borderStyle: crossing ? 'dashed' : 'solid',
      });
      const { objects: objs, walls: ws } = latest.current;
      const eye = camera.position;
      const hits = boxPicks(objs, { x1: sx, y1: sy, x2: x, y2: y }, crossing, project, { x: eye.x, y: eye.y, z: eye.z }, ws);
      const store = useFloorMapStore.getState();
      const whole = withWholeFurniture(hits, store.shapes, !!useEditorUiStore.getState().isolatedGroupId);
      store.setSelectedShapeIds([...new Set([...press.base, ...whole])]);
    };
    const onUp = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.id) return;
      // The release ends the box: the click that follows selects nothing else.
      if (box) swallowClick();
      end();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !press) return;
      e.stopPropagation();
      useFloorMapStore.getState().setSelectedShapeIds(press.base);
      if (box) swallowClick();
      end();
    };
    // Capture: before OrbitControls, which slides the camera on Shift + drag.
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || !e.shiftKey || e.metaKey || e.ctrlKey || e.altKey || e.target !== el) return;
      if (controls) controls.enabled = false;
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, base: useFloorMapStore.getState().selectedShapeIds };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('keydown', onKey, true);
    };
    el.addEventListener('pointerdown', onDown, { capture: true });
    return () => {
      el.removeEventListener('pointerdown', onDown, { capture: true });
      end();
    };
  }, [on, camera, gl.domElement, controls]);
}
