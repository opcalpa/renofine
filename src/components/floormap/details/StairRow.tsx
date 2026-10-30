/**
 * Trappa (stairRules.ts): what the stair is like to walk, in words — the steps
 * and their rise from the storey, the going from the run — which way it turns,
 * and its kind, changed in place (blind review 19 okt: the L did not fit, there
 * was no way to make it a U). Says so when the stair runs through a wall.
 * The height in Mått is the storey, floor to floor.
 */

import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { transaction } from '../editor/core/executor';
import { mmToWorld } from '../editor/core/units';
import { getObjectDef, objectGrammarContext, objectPlacement } from '../editor/objects/objectModel';
import { stairPlacementAt } from '../editor/objects/placeObject';
import { crossesAWall, footprintCorners } from '../editor/objects/stairPlacement';
import { BUILDING_OBJECTS } from '../objectLibrary/definitions/building';
import { stairMeasures, straightRunFor, type StairSpec } from '../objectLibrary/grammar/stairRules';
import { objectSizeUpdates, type ObjectSize } from '../editor/objects/objectSize';
import { Choice, Row } from './panelParts';

const TURNS = ['left', 'right'] as const;

/** The kinds a stair can be, in the library's order, with the word the row shows. */
const KINDS: { id: string; key: string }[] = [
  { id: 'structure_stair_straight', key: 'straight' },
  { id: 'structure_stair_l_landing', key: 'lLanding' },
  { id: 'structure_stair_l_winders', key: 'lWinders' },
  { id: 'structure_stair_u', key: 'u' },
  { id: 'structure_stair_spiral', key: 'spiral' },
];
const KIND_FALLBACK: Record<string, string> = { straight: 'Rak', lLanding: 'L, vilplan', lWinders: 'L, svängd', u: 'U', spiral: 'Spiral' };

type WallLine = { x1: number; y1: number; x2: number; y2: number };

export function StairRow({ shape, spec, size, disabled, open, onToggle }: { shape: FloorMapShape; spec: StairSpec; size: ObjectSize; disabled: boolean; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  const walls = useFloorMapStore((s) => s.shapes).filter((s) => s.type === 'wall' && (!shape.planId || !s.planId || s.planId === shape.planId));
  const m = stairMeasures(spec, { w: size.width, d: size.depth }, size.height);
  const turn = objectGrammarContext(shape).turn ?? spec.turn ?? 'right';
  const value = t('stair.value', '{{risers}} steg à {{rise}} mm', { risers: m.risers, rise: Math.round(m.riseMM) });
  const going = t('stair.going', 'Stegdjup {{going}} mm.', { going: Math.round(m.goingMM) });
  const { center, rotation } = objectPlacement(shape);
  const corners = footprintCorners(center, rotation, { w: mmToWorld(size.width), d: mmToWorld(size.depth ?? 0) });
  const throughWall = crossesAWall(corners, walls.map((w) => w.coordinates as WallLine).filter((c) => typeof c?.x1 === 'number'));
  const current = KINDS.find((k) => k.id === getObjectDef(shape)?.id)?.id ?? null;
  // A straight stair's steps come from its run: the run that gives this storey comfortable steps.
  const fitRun = spec.form === 'straight' ? straightRunFor(size.height) : null;
  const offerFit = fitRun !== null && !m.comfortable && Math.abs(fitRun - (size.depth ?? 0)) >= 10;
  const fitToStorey = () => {
    const fresh = useFloorMapStore.getState().shapes.find((s) => s.id === shape.id);
    if (!fresh || fitRun === null) return;
    const updates = objectSizeUpdates(fresh, { depth: fitRun }, useFloorMapStore.getState().shapes);
    if (updates) execute('shape.update', { id: shape.id, updates });
  };

  const pickKind = (id: string) => {
    const next = BUILDING_OBJECTS.find((d) => d.id === id);
    const fresh = useFloorMapStore.getState().shapes.find((s) => s.id === shape.id);
    if (!next || !fresh || id === current) return;
    const metadata: Record<string, unknown> = { ...fresh.metadata, unifiedObjectId: next.id };
    // The new kind's own footprint; the storey (the height) stays the user's.
    delete metadata.customWidthMM;
    delete metadata.customDepthMM;
    const old = getObjectDef(fresh);
    const defaultName = !fresh.name?.trim() || fresh.name === old?.name || (old && fresh.name === t(old.nameKey, old.name));
    transaction(t('stair.kind', 'Sort'), () => {
      execute('shape.update', { id: shape.id, updates: { metadata, ...(defaultName ? { name: t(next.nameKey, next.name) } : {}) } });
      // Moved in off the walls when it can stay turned as it is.
      const at = objectPlacement(fresh);
      const fit = stairPlacementAt(next, at.center, at.rotation);
      if (fit && Math.abs(((fit.rotation - at.rotation + 540) % 360) - 180) < 1) {
        execute('object.moveTo', { id: shape.id, center: fit.center, rotation: at.rotation, wallRelative: null });
      }
    });
  };

  return (
    <Row
      id="object-stair"
      label={t('stair.title', 'Trappa')}
      value={throughWall ? `${value} · ${t('stair.throughWallShort', 'går genom en vägg')}` : value}
      open={open}
      onToggle={onToggle}
    >
      {throughWall && (
        <p className="mb-2 text-[11px] text-amber-800" data-testid="object-stair-through-wall">
          {t('stair.throughWall', 'Trappan går genom en vägg. Flytta den, vrid den eller välj en sort som får plats.')}
        </p>
      )}
      <p className="text-[11px] text-gray-500" data-testid="object-stair-hint">
        {going}{' '}
        {m.comfortable
          ? t('stair.comfortable', 'Bekväm att gå i. Höjden under Mått är våningshöjden, från golv till golv.')
          : spec.form === 'spiral'
            ? t('stair.steepSpiral', 'En spiraltrappa är trängre än en rak av naturen: stegen är djupast vid ytterkanten. En större diameter under Mått ger djupare steg.')
            : t('stair.steep', 'Brant eller trång: ett bekvämt steg är 150–200 mm högt och minst 250 mm djupt. Gör trappan längre eller ändra våningshöjden under Mått.')}
      </p>
      {offerFit && (
        <button
          type="button"
          disabled={disabled}
          onClick={fitToStorey}
          className="mt-1.5 text-left text-xs font-medium text-gray-700 underline decoration-gray-300 underline-offset-4 hover:text-gray-900 disabled:opacity-40"
          data-testid="object-stair-fit"
        >
          {t('stair.fitRun', 'Gör trappan {{run}} mm lång: bekväma steg för våningshöjden', { run: fitRun!.toLocaleString('sv-SE') })}
        </button>
      )}
      {spec.form !== 'spiral' && (
        <p className="mt-1.5 text-[11px] text-gray-500" data-testid="object-stair-cut-hint">
          {t('stair.cutHint', 'Det brutna strecket är snittet: planen skär trappan 1,1 m över golvet, och delen ovanför ritas streckad, som på en arkitektritning.')}
        </p>
      )}
      <div className="mt-2.5">
        <Choice
          label={t('stair.kind', 'Sort')}
          options={KINDS.map((k) => ({ value: k.id, label: t(`stair.kinds.${k.key}`, KIND_FALLBACK[k.key]) }))}
          value={current}
          onPick={pickKind}
          disabled={disabled}
          testPrefix="object-stair-kind"
        />
        <p className="mt-1 text-[11px] text-gray-500">{t('stair.kindHint', 'Blir den andra sorten på samma ställe, i den sortens vanliga mått.')}</p>
      </div>
      {/* Up and down are the same stair turned round (blind review: "spegla" did nothing on a straight stair). */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => execute('object.rotate', { id: shape.id, degrees: 180 })}
        className="mt-2 text-xs font-medium text-gray-700 underline decoration-gray-300 underline-offset-4 hover:text-gray-900 disabled:opacity-40"
        data-testid="object-stair-reverse"
      >
        {t('stair.reverse', 'Vänd trappan: uppåt åt andra hållet')}
      </button>
      {spec.form !== 'straight' && (
        <div className="mt-2.5">
          <Choice
            label={t('stair.turn', 'Svänger åt')}
            options={TURNS.map((v) => ({ value: v, label: t(`stair.turns.${v}`, v === 'left' ? 'Vänster' : 'Höger') }))}
            value={turn}
            onPick={(v) => execute('shape.update', { id: shape.id, updates: { metadata: { ...shape.metadata, stairTurn: v } } })}
            disabled={disabled}
            testPrefix="object-stair-turn"
          />
        </div>
      )}
    </Row>
  );
}
