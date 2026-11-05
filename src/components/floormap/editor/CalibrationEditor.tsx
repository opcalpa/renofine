/**
 * Inline scale-calibration prompt — opens once the calibrate tool has its two
 * points, and asks the one question that turns a background image into a
 * drawing you can build on: how long is that in reality?
 *
 * Everything is scaled about the first clicked point, so what the person just
 * pointed at stays put and the plan grows or shrinks around it.
 *
 * When something is already drawn (kalibrera-om-hela-planen) the prompt asks
 * which to scale: the picture alone (the drawing stays and stops lining up
 * with it), or everything drawn so the measure is right, the picture left as
 * it is. With no picture at all, only the second exists. Either way it is one
 * Ångra, and a span between two room corners lands on the typed millimetre.
 */

import { markMeasuresGuessed } from './measuresGuessed';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import useImage from 'use-image';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { useFloorMapStore } from '../store';
import { useEditorUiStore, type Calibration } from './state/uiStore';
import { execute, CALIBRATE_MIN_MM, CALIBRATE_MAX_MM } from './core/commands';
import { getShapes, undo } from './core/executor';
import { mmToWorld, worldToMm } from './core/units';
import { exactFactor, nearestRoomCorner } from './core/planRescale';
import { effectiveImageSize } from './render/imageSize';
import { useFileUrl } from '@/lib/fileUrl';
import type { ImageCoordinates } from '../types';

type Mode = 'picture' | 'drawing';
type Pt = { x: number; y: number };

const fmtMm = (mm: number) => Math.round(mm).toLocaleString('sv-SE');

/**
 * Run a rescale so the span from → to measures `typedMm`. Between two room
 * corners the span is the rooms' inside, which grows slower than the plan (the
 * walls keep their thickness): one trial tells by how much, and the second
 * run, after an undo of the first, lands on the millimetre. Returns the span
 * as it is now, or null when nothing was scaled.
 */
function rescaleTo(c: Calibration, typedMm: number, run: (factor: number) => number | null): number | null {
  const measuredMm = worldToMm(Math.hypot(c.to.x - c.from.x, c.to.y - c.from.y));
  const trial = typedMm / measuredMm;
  if (run(trial) === null) return null;
  if (!c.corners) return typedMm;
  const planId = useFloorMapStore.getState().currentPlanId;
  const span = (f: number) => {
    const at = (p: Pt) => ({ x: c.from.x + (p.x - c.from.x) * f, y: c.from.y + (p.y - c.from.y) * f });
    const reach = mmToWorld(400);
    const a = nearestRoomCorner(getShapes(), planId, at(c.from), reach);
    const b = nearestRoomCorner(getShapes(), planId, at(c.to), reach);
    return a && b ? worldToMm(Math.hypot(b.x - a.x, b.y - a.y)) : null;
  };
  const after = span(trial);
  if (after === null || Math.abs(after - typedMm) < 0.5) return after ?? typedMm;
  const exact = exactFactor(measuredMm, typedMm, trial, after);
  undo();
  if (run(exact) === null) {
    run(trial);
    return after;
  }
  return span(exact) ?? typedMm;
}

export const CalibrationEditor = () => {
  const { t } = useTranslation();
  const calibration = useEditorUiStore((s) => s.calibration);
  const shapes = useFloorMapStore((s) => s.shapes);
  const viewState = useFloorMapStore((s) => s.viewState);
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState('');
  const [mode, setMode] = useState<Mode>('picture');

  const shape = useMemo(
    () => shapes.find((s) => s.id === calibration?.shapeId) ?? null,
    [shapes, calibration?.shapeId],
  );

  // The layer may still be sized 0/0 from an old upload, in which case the
  // renderer substitutes the natural size. Load the same bitmap so we scale
  // what is actually on screen rather than a stored zero.
  const signedUrl = useFileUrl(shape?.type === 'image' ? shape.imageUrl : undefined);
  const [image] = useImage(signedUrl ?? '', 'anonymous');

  const isGroup = Boolean(calibration?.groupIds?.length);
  const hasPicture = !isGroup && shape?.type === 'image';
  const hasDrawing = !isGroup && Boolean(calibration?.drawnIds?.length);

  const mid = useMemo(() => {
    if (!calibration) return null;
    return {
      x: ((calibration.from.x + calibration.to.x) / 2) * viewState.zoom + viewState.panX,
      y: ((calibration.from.y + calibration.to.y) / 2) * viewState.zoom + viewState.panY,
    };
  }, [calibration, viewState]);

  useEffect(() => {
    if (calibration) {
      setValue('');
      // Measured on the drawing, or nothing but the drawing: scale the drawing.
      setMode(calibration.measuredOnDrawing ? 'drawing' : 'picture');
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [calibration]);

  if (!calibration || !shape || !mid) return null;

  // The dashed measure goes with the prompt: left on the plan after Esc it looked like a line drawn (blind review 22 okt).
  const close = () => {
    const ui = useEditorUiStore.getState();
    ui.setCalibration(null);
    ui.setDraft([], null, null);
  };
  const done = () => {
    // A measure the person gave: the plan's sizes are no longer guessed.
    markMeasuresGuessed(false);
    // Done: the next click should select, not start another measurement (Cowork F105).
    useFloorMapStore.getState().setActiveTool('select');
    close();
  };
  const failed = () =>
    toast.error(t('floormap.calibrate.failed', 'Kunde inte kalibrera — dra en längre sträcka och försök igen'));
  const undoAction = { label: t('common.undo', 'Ångra'), onClick: () => undo() };
  const chosen: Mode = hasPicture && hasDrawing ? mode : hasDrawing ? 'drawing' : 'picture';

  const commitScale = () => {
    const realMM = parseInt(value, 10);
    if (!Number.isFinite(realMM) || realMM < CALIBRATE_MIN_MM || realMM > CALIBRATE_MAX_MM) {
      close();
      return;
    }

    if (calibration.groupIds?.length) {
      const measuredMm = worldToMm(Math.hypot(calibration.to.x - calibration.from.x, calibration.to.y - calibration.from.y));
      const now = rescaleTo(calibration, realMM, (factor) =>
        execute('plan.scaleGroup', { ids: calibration.groupIds!, from: calibration.from, to: calibration.to, realMM: factor * measuredMm }),
      );
      if (now === null) failed();
      else toast.success(t('floormap.calibrate.groupDone', 'Ritningen är omskalad — måtten följer nu det du angav'), { action: undoAction });
      if (now !== null) done();
      else close();
      return;
    }

    if (chosen === 'drawing' && calibration.drawnIds?.length) {
      const ids = calibration.drawnIds;
      const now = rescaleTo(calibration, realMM, (factor) => execute('plan.rescale', { ids, about: calibration.from, factor }));
      if (now === null) {
        failed();
        close();
        return;
      }
      toast.success(
        t('calibrateDrawn.done', 'Allt du ritat är omskalat och rummens ytor räknade om. Sträckan du mätte är nu {{mm}} mm.', { mm: fmtMm(now) }),
        { action: undoAction },
      );
      done();
      return;
    }

    const effective = effectiveImageSize(
      shape.coordinates as ImageCoordinates,
      image ? { width: image.width, height: image.height } : null,
    );

    const factor = execute('image.calibrate', {
      id: shape.id,
      from: calibration.from,
      to: calibration.to,
      realMM,
      effective,
    });

    if (factor === null) {
      failed();
      close();
      return;
    }
    // Say what changed in the units the person thinks in, not as a factor.
    const spanMM = Math.round(worldToMm(effective.width * factor));
    toast.success(
      t('floormap.calibrate.done', 'Skalan är satt — ritningen är nu {{span}} m bred', {
        span: (spanMM / 1000).toLocaleString('sv-SE', { maximumFractionDigits: 2 }),
      }),
    );
    done();
  };

  const prompt = isGroup
    ? t('floormap.calibrate.groupPrompt', 'Skala om ritningen efter det här måttet')
    : t('floormap.calibrate.prompt', 'Hur lång är sträckan i verkligheten?');

  const choice = (m: Mode, label: string, hint: string) => (
    <button
      type="button"
      data-testid={`calibration-choice-${m}`}
      aria-pressed={chosen === m}
      // The input keeps focus, so Enter still applies the choice.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => setMode(m)}
      className={cn(
        'flex w-full items-start gap-1.5 rounded px-1.5 py-1 text-left transition-colors',
        chosen === m ? 'bg-primary/10 text-foreground' : 'text-muted-foreground hover:bg-muted/60',
      )}
    >
      <span
        className={cn(
          'mt-[3px] h-2.5 w-2.5 shrink-0 rounded-full border',
          chosen === m ? 'border-primary bg-primary' : 'border-gray-400',
        )}
      />
      <span className="flex min-w-0 flex-col whitespace-normal">
        <span className="text-[11px] leading-tight">{label}</span>
        <span className="text-[10px] leading-tight text-muted-foreground">{hint}</span>
      </span>
    </button>
  );

  return (
    <div
      className="absolute z-30"
      // Above the measure, unless that runs it under the top bar: then below it.
      style={{
        left: mid.x,
        top: mid.y > (hasPicture && hasDrawing ? 200 : 110) ? mid.y - 14 : mid.y + 18,
        transform: mid.y > (hasPicture && hasDrawing ? 200 : 110) ? 'translate(-50%, -100%)' : 'translate(-50%, 0)',
      }}
      data-testid="calibration-editor"
      data-mode={isGroup ? 'group' : chosen === 'drawing' ? 'drawing' : 'layer'}
    >
      <div className="flex w-[16rem] flex-col gap-1 rounded-md border bg-white px-2 py-1.5 shadow-lg">
        <span className="text-[11px] leading-tight text-muted-foreground">{prompt}</span>
        {chosen === 'drawing' && !isGroup && (
          <span className="text-[11px] leading-tight text-gray-700" data-testid="calibration-now">
            {t('calibrateDrawn.now', 'På ritningen nu: {{mm}} mm', {
              mm: fmtMm(worldToMm(Math.hypot(calibration.to.x - calibration.from.x, calibration.to.y - calibration.from.y))),
            })}
          </span>
        )}
        {hasPicture && hasDrawing && (
          <div className="flex flex-col gap-0.5" role="radiogroup" aria-label={t('calibrateDrawn.what', 'Vad ska skalas om?')}>
            {choice(
              'drawing',
              t('calibrateDrawn.drawing', 'Skala om allt jag ritat så måttet stämmer'),
              t('calibrateDrawn.drawingHint', 'Väggar, rum, dörrar och skåp. Bilden ligger kvar som den är.'),
            )}
            {choice(
              'picture',
              t('calibrateDrawn.picture', 'Bara bilden skalas om'),
              t('calibrateDrawn.pictureHint', 'Det du ritat följer inte med och hamnar ur linje med bilden.'),
            )}
          </div>
        )}
        {!hasPicture && hasDrawing && (
          <span className="text-[11px] leading-tight text-gray-600" data-testid="calibration-drawn-only">
            {t('calibrateDrawn.only', 'Allt du ritat skalas om så sträckan blir det du skriver. Rummens ytor räknas om.')}
          </span>
        )}
        <div className="flex items-center gap-1">
          <input
            ref={inputRef}
            type="number"
            autoFocus
            className="h-7 w-24 rounded border px-1.5 text-right text-xs focus:outline-none focus:ring-1 focus:ring-primary"
            value={value}
            min={CALIBRATE_MIN_MM}
            step={10}
            // An example in the box read as the measured length (blind review 22 okt): an empty box asks.
            data-testid="calibration-input"
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitScale();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                close();
              }
              e.stopPropagation();
            }}
          />
          <span className="text-xs text-muted-foreground">mm</span>
          <span className="ml-auto text-[10px] text-muted-foreground">{t('calibrateDrawn.enter', 'Enter = gör det')}</span>
        </div>
      </div>
    </div>
  );
};
