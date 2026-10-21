/**
 * Inline wall-length editor — opens when a wall's dimension label is clicked.
 *
 * It shows and changes the length the label wrote: the face on the label's side
 * (the room's inside, or the outside), unless the plan reads centre lines. Typing
 * a new mm value moves the wall's freer end and pushes the walls meeting it there
 * (wall.typeLength), so a rectangle stays a rectangle and rooms reconcile — click
 * a measurement, type the real one, the plan adapts.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LineCoordinates } from '../types';
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from './state/uiStore';
import { execute } from './core/commands';
import { worldToMm } from './core/units';
import { wallFaceLengthMm } from './geometry/faceLength';
import { roomsBesideWall } from './geometry/wallSides';

export const WallLengthEditor = () => {
  const { t } = useTranslation();
  const wallLengthEditId = useEditorUiStore((s) => s.wallLengthEditId);
  const clickedFace = useEditorUiStore((s) => s.wallLengthEditFace);
  const dimensionReference = useFloorMapStore((s) => s.projectSettings.dimensionReference);
  const face = dimensionReference === 'inside' ? clickedFace : null;
  const shapes = useFloorMapStore((s) => s.shapes);
  const viewState = useFloorMapStore((s) => s.viewState);
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState('');

  const wall = useMemo(
    () => shapes.find((s) => s.id === wallLengthEditId && s.type === 'wall') ?? null,
    [shapes, wallLengthEditId]
  );

  const current = useMemo(() => {
    if (!wall) return null;
    const c = wall.coordinates as LineCoordinates;
    const length = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
    return {
      c,
      lengthMM: (face && wallFaceLengthMm(shapes, wall.id, face)) || Math.round(worldToMm(length)),
      mid: {
        x: ((c.x1 + c.x2) / 2) * viewState.zoom + viewState.panX,
        y: ((c.y1 + c.y2) / 2) * viewState.zoom + viewState.panY,
      },
    };
  }, [wall, viewState, face, shapes]);

  useEffect(() => {
    if (current) {
      setValue(String(current.lengthMM));
      requestAnimationFrame(() => inputRef.current?.select());
    }
  }, [wallLengthEditId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Say which measure the box holds when a room tells inside from outside.
  const where = useMemo(() => {
    if (!wall || !face) return null;
    const beside = roomsBesideWall(wall, shapes, wall.planId ?? null);
    const other = face === 'front' ? 'back' : 'front';
    if (beside[face]) return t('floormap.wallLength.inside', 'invändigt');
    if (beside[other]) return t('floormap.wallLength.outside', 'utvändigt');
    return null;
  }, [wall, face, shapes, t]);

  if (!wall || !current) return null;

  const close = () => useEditorUiStore.getState().setWallLengthEditId(null);

  const commitLength = () => {
    const lengthMM = parseInt(value, 10);
    if (!Number.isFinite(lengthMM) || lengthMM < 10 || lengthMM === current.lengthMM) {
      close();
      return;
    }
    execute('wall.typeLength', { id: wall.id, lengthMM, ...(face ? { face } : {}) });
    close();
  };

  return (
    <div
      className="absolute z-30"
      style={{ left: current.mid.x, top: current.mid.y, transform: 'translate(-50%, -130%)' }}
    >
      <div className="flex items-center gap-1 rounded-md border bg-white px-1.5 py-1 shadow-lg">
        <input
          ref={inputRef}
          type="number"
          autoFocus
          className="h-7 w-20 rounded border px-1.5 text-right text-xs focus:outline-none focus:ring-1 focus:ring-primary"
          value={value}
          min={10}
          step={10}
          data-testid="wall-length-input"
          onChange={(e) => setValue(e.target.value)}
          onBlur={commitLength}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') commitLength();
            if (e.key === 'Escape') close();
          }}
        />
        <span className="text-xs text-gray-500" data-testid="wall-length-where">
          {where ? `mm ${where}` : 'mm'}
        </span>
      </div>
    </div>
  );
};
