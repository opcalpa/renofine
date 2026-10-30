/**
 * Instruktioner in 3D: the same margin notes as the plan, their lines following the objects as the
 * camera moves. Inside the Canvas a projector puts each object's middle on the screen every frame and
 * lays the notes out (layoutCallouts); outside it the overlay draws them (CalloutSheet). The layout is
 * handed over only when it moved a pixel, so the overlay re-renders with the camera, not every frame.
 */
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { create } from 'zustand';
import { useFloorMapStore } from '../../store';
import { useEditorUiStore } from '../state/uiStore';
import { layoutCallouts, SIZES, type CalloutLayout, type Instruction } from './callouts';
import { CalloutSheet } from './InstructionCallouts';

/** A note and where its object's middle is in the scene (mm, y up). */
export interface Anchor3d {
  shapeId: string;
  text: string;
  label?: string;
  at: [number, number, number];
}

const EDGE_PX = 16;
/** Clear of the planner's tool rail on the left and the 3D controls along the bottom. */
const RAIL_PX = 84;
const BOTTOM_PX = 110;
/** Below the 3D toolbar card along the top. */
const TOP_PX = 190;

const useLayout3d = create<{ layout: CalloutLayout | null; size: { width: number; height: number }; set: (l: CalloutLayout | null, s: { width: number; height: number }) => void }>((set) => ({
  layout: null,
  size: { width: 0, height: 0 },
  set: (layout, size) => set({ layout, size }),
}));

const key = (l: CalloutLayout) => l.placed.map((p) => `${p.shapeId}:${Math.round(p.dot.x)},${Math.round(p.dot.y)},${Math.round(p.y)}`).join('|');

export function InstructionProjector({ anchors }: { anchors: Anchor3d[] }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const last = useRef('');
  const v = useRef(new THREE.Vector3());
  // A layout left from the last visit to 3D must not show before this one has projected its own.
  useEffect(() => () => useLayout3d.getState().set(null, { width: 0, height: 0 }), []);
  useFrame(() => {
    if (anchors.length === 0) {
      if (last.current) { last.current = ''; useLayout3d.getState().set(null, size); }
      return;
    }
    const items: Instruction[] = [];
    for (const a of anchors) {
      v.current.set(a.at[0], a.at[1], a.at[2]).project(camera);
      // Behind the camera or outside the view: the note waits until its object is in sight.
      if (v.current.z > 1 || Math.abs(v.current.x) > 1 || Math.abs(v.current.y) > 1) continue;
      items.push({ shapeId: a.shapeId, text: a.text, label: a.label, anchor: { x: (v.current.x + 1) / 2 * size.width, y: (1 - v.current.y) / 2 * size.height } });
    }
    const layout = layoutCallouts(items, (p) => p, { x0: RAIL_PX, y0: TOP_PX, x1: size.width - EDGE_PX, y1: size.height - BOTTOM_PX });
    const k = `${size.width}x${size.height}/${key(layout)}`;
    if (k === last.current) return;
    last.current = k;
    useLayout3d.getState().set(layout, size);
  });
  return null;
}

export function Instructions3DOverlay() {
  const layout = useLayout3d((s) => s.layout);
  const size = useLayout3d((s) => s.size);
  const selected = useFloorMapStore((s) => s.selectedShapeIds);
  if (!layout) return null;
  return (
    <CalloutSheet
      layout={layout}
      size={size}
      listX={size.width - EDGE_PX - SIZES.boxW}
      selected={selected}
      onSelect={(id) => useFloorMapStore.getState().setSelectedShapeIds([id])}
      onOpen={(id) => { useFloorMapStore.getState().setSelectedShapeIds([id]); useEditorUiStore.getState().setObjectDetailsId(id); }}
    />
  );
}
