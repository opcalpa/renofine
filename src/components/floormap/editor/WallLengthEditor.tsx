/**
 * Inline wall-length editor — opens when a wall's dimension label is clicked.
 *
 * It shows and changes the length the label wrote: the face on the label's side
 * (the room's inside, or the outside), unless the plan reads centre lines. Typing
 * a new mm value moves the wall's freer end and pushes the walls meeting it there
 * (wall.typeLength), so a rectangle stays a rectangle and rooms reconcile — click
 * a measurement, type the real one, the plan adapts.
 */

import { markMeasuresGuessed } from './measuresGuessed';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LineCoordinates } from '../types';
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from './state/uiStore';
import { execute } from './core/commands';
import { worldToMm } from './core/units';
import { wallFaceLengthMm } from './geometry/faceLength';
import { roomsBesideWall } from './geometry/wallSides';
import { drawnIds, factorForWallLength } from './core/planRescale';
import { undo } from './core/executor';
import { toast } from 'sonner';

export const WallLengthEditor = () => {
  const { t } = useTranslation();
  const wallLengthEditId = useEditorUiStore((s) => s.wallLengthEditId);
  const clickedFace = useEditorUiStore((s) => s.wallLengthEditFace);
  const dimensionReference = useFloorMapStore((s) => s.projectSettings.dimensionReference);
  const face = dimensionReference === 'inside' ? clickedFace : null;
  const shapes = useFloorMapStore((s) => s.shapes);
  const viewState = useFloorMapStore((s) => s.viewState);
  const inputRef = useRef<HTMLInputElement>(null);
  // One answer per opening: the blur that follows a click must not apply a second.
  const handled = useRef(false);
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
    handled.current = false;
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
  const typed = parseInt(value, 10);
  // 0 or −5 reaches the command, which says why it is refused (F414); before, the field just closed.
  const changed = Number.isFinite(typed) && typed !== current.lengthMM;

  const commitLength = () => {
    if (handled.current) return;
    handled.current = true;
    if (!changed) {
      close();
      return;
    }
    execute('wall.typeLength', { id: wall.id, lengthMM: typed, ...(face ? { face } : {}) });
    close();
  };

  // "Hela planen är ritad i fel skala" (kalibrera-om-hela-planen): the typed length is
  // right and everything else is off by as much. One factor, this wall lands on the number.
  const rescalePlan = () => {
    if (handled.current) return;
    handled.current = true;
    const factor = changed ? factorForWallLength(shapes, wall.id, typed, face) : null;
    const planId = useFloorMapStore.getState().currentPlanId;
    const walls = shapes.filter((s) => s.type === 'wall' && (!planId || !s.planId || s.planId === planId));
    const about = walls.reduce(
      (m, w) => {
        const c = w.coordinates as LineCoordinates;
        return { x: Math.min(m.x, c.x1, c.x2), y: Math.min(m.y, c.y1, c.y2) };
      },
      { x: Infinity, y: Infinity }
    );
    const applied = factor && Number.isFinite(about.x) ? execute('plan.rescale', { ids: drawnIds(shapes, planId), about, factor }) : null;
    close();
    if (applied === null) {
      toast.error(t('wallRescale.failed', 'Kunde inte skala om planen med det måttet.'));
      return;
    }
    markMeasuresGuessed(false);
    toast.success(
      t('wallRescale.done', 'Hela planen är omskalad: väggen är {{mm}} mm och rummens ytor räknade om.', { mm: typed.toLocaleString('sv-SE') }),
      { action: { label: t('common.undo', 'Ångra'), onClick: () => undo() } }
    );
  };
  const canRescalePlan = changed && typed >= 10 && shapes.filter((s) => s.type === 'wall').length > 1;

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
            if (e.key === 'Escape') {
              handled.current = true;
              close();
            }
          }}
        />
        <span className="text-xs text-gray-500" data-testid="wall-length-where">
          {where ? `mm ${where}` : 'mm'}
        </span>
      </div>
      {canRescalePlan && (
        <button
          type="button"
          data-testid="wall-length-rescale-plan"
          // Keeps the input focused, so its blur does not set the one wall first.
          onMouseDown={(e) => e.preventDefault()}
          onClick={rescalePlan}
          title={t('wallRescale.title', 'För när hela planen blev ritad i fel skala: allt du ritat växer eller krymper lika mycket, väggarna lika tjocka. Ett Ångra tar tillbaka det.')}
          className="mt-1 flex w-max max-w-[15rem] items-start rounded-md border bg-white px-2 py-1 text-left text-[11px] leading-tight text-gray-700 shadow-sm hover:bg-gray-50"
        >
          <span className="whitespace-normal">
            {t('wallRescale.button', 'Hela planen i fel skala? Skala om allt så väggen blir {{mm}}', { mm: typed.toLocaleString('sv-SE') })}
          </span>
        </button>
      )}
    </div>
  );
};
