/**
 * The planner's own canvas, read-only, on the worker's link (avskalningen kort 7, granskning.md § 4):
 * the same drawing the phone shows the owner (walls, doors, measures, objects), not a second simplified
 * map. The store is filled from the rows get-worker-data sent, the plan counts as loaded so the canvas
 * never asks the database (the worker has no login), and the view frames the worker's room, selected.
 * Loaded lazily: Konva only comes down when the worker opens the plan.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { EditorCanvas } from '@/components/floormap/editor/EditorCanvas';
import { useFloorMapStore } from '@/components/floormap/store';
import { useEditorUiStore } from '@/components/floormap/editor/state/uiStore';
import { rowToShape, type ShapeRow } from '@/components/floormap/utils/shapeRow';
import { migrateShapes } from '@/components/floormap/editor/migration/migrateShapes';
import { calculateFitToContent } from '@/components/floormap/canvas/utils/fitToContent';
import { PlanNumbersLayer } from './PlanNumbersLayer';

export default function WorkerPlanCanvas({ rows, roomId }: { rows: ShapeRow[]; roomId: string | null }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  // The owner's "Visa som" opens this inside the app, where the same stores hold the owner's own
  // drawing: it is put back once the sheet closes, after the canvas has unmounted.
  useLayoutEffect(() => {
    const floor = useFloorMapStore.getState();
    const ui = useEditorUiStore.getState();
    return () => {
      queueMicrotask(() => {
        useFloorMapStore.setState(floor);
        useEditorUiStore.setState(ui);
      });
    };
  }, []);

  useLayoutEffect(() => {
    const room = roomId ? rows.find((r) => r.shape_type === 'room' && r.room_id === roomId) : undefined;
    const planId = room?.plan_id ?? rows[0]?.plan_id;
    if (!planId) return;
    const shapes = migrateShapes(rows.filter((r) => r.plan_id === planId).map(rowToShape));
    const store = useFloorMapStore.getState();
    store.setCurrentProjectId(null);
    store.setViewMode('floor');
    store.setShapes(shapes);
    store.setCurrentPlanId(planId);
    store.setLoadedPlanId(planId);
    const roomShape = roomId ? shapes.find((s) => s.type === 'room' && s.roomId === roomId) : undefined;
    store.setSelectedShapeIds(roomShape ? [roomShape.id] : []);
    setReady(true);
    return () => {
      store.setSelectedShapeIds([]);
    };
  }, [rows, roomId]);

  // Framed once the canvas is up: mounting it resets the view.
  useEffect(() => {
    if (!ready) return;
    const frame = requestAnimationFrame(() => {
      const el = boxRef.current;
      const { shapes, selectedShapeIds } = useFloorMapStore.getState();
      const target = shapes.filter((s) => selectedShapeIds.includes(s.id));
      if (!el) return;
      // The room fills most of the screen; the rest of the home shows round it.
      const fitted = calculateFitToContent(target.length ? target : shapes, el.clientWidth, el.clientHeight, 0.6);
      if (fitted) useFloorMapStore.getState().setViewState(fitted);
    });
    return () => cancelAnimationFrame(frame);
  }, [ready]);

  return (
    <div ref={boxRef} className="relative h-full w-full" data-testid="worker-plan-canvas">
      {ready && <EditorCanvas isReadOnly isDemo scratch bare />}
      {ready && <PlanNumbersLayer />}
    </div>
  );
}
