/**
 * Elcentralens grupper (BACKLOG electrical-panel-circuits-2026-12-07), the two sides of one link, as the switch
 * arcs are (SwitchLinksRow): "Grupper" on the panel, a row per group with its fuse, jordfel and what it feeds, and
 * "Koppla saker" to put things on a group by clicking them on the plan; "Grupp" on a socket, light or appliance,
 * a choice among the plan's groups. Everything is written on the panel (editor/objects/circuits.ts).
 */

import { useTranslation } from 'react-i18next';
import { Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { useEditorUiStore } from '../editor/state/uiStore';
import { showShapes } from '../editor/legendReach';
import { mirrorCircuitsToList } from '../utils/circuitList';
import {
  CIRCUIT_AMPS, addCircuit, allCircuits, assignToCircuit, circuitLine, circuitOf, circuitsOf, fedBy, isPanel, isPowered,
  removeCircuit, unassigned, updateCircuit, type Circuit,
} from '../editor/objects/circuits';
import { Row } from './panelParts';

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `c${Date.now()}${Math.random().toString(36).slice(2, 6)}`);

const light = (ids: string[]) => useEditorUiStore.getState().setLitShapeIds(ids);

const GroupLine = ({ panel, circuit, disabled }: { panel: FloorMapShape; circuit: Circuit; disabled: boolean }) => {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const inHand = useEditorUiStore((s) => s.linkingCircuit?.panelId === panel.id && s.linkingCircuit.circuitId === circuit.id);
  const fed = fedBy(circuit, shapes);
  // A changed or removed group rewrites the line on every thing it fed, in the room's list too (as linking does).
  const set = (patch: Partial<Omit<Circuit, 'id'>>) => {
    execute('shape.update', { id: panel.id, updates: { metadata: updateCircuit(panel, circuit.id, patch) } });
    mirrorCircuitsToList(shapes);
  };
  const remove = () => {
    if (inHand) useEditorUiStore.getState().setLinkingCircuit(null);
    execute('shape.update', { id: panel.id, updates: { metadata: removeCircuit(panel, circuit.id) } });
    mirrorCircuitsToList(shapes);
  };
  const field = 'h-7 rounded border border-gray-200 bg-white px-1.5 text-xs text-gray-900 focus:border-gray-400 focus:outline-none disabled:bg-gray-50';

  return (
    <li
      className={cn('rounded-md border px-2 py-1.5', inHand ? 'border-primary bg-primary/5' : 'border-transparent hover:border-gray-200')}
      data-testid={`circuit-${circuit.nr}`}
      onMouseEnter={() => light(fed.map((s) => s.id))}
      onMouseLeave={() => light([])}
    >
      <div className="flex items-center gap-1.5">
        <input
          key={`nr-${circuit.nr}`}
          aria-label={t('circuits.nr', 'Nr')}
          className={cn(field, 'w-9 text-center font-mono')}
          defaultValue={circuit.nr}
          disabled={disabled}
          onBlur={(e) => e.target.value.trim() !== circuit.nr && set({ nr: e.target.value.trim() })}
        />
        <input
          key={`label-${circuit.label}`}
          aria-label={t('circuits.label', 'Matar')}
          placeholder={t('circuits.labelPlaceholder', 'Kök, uttag')}
          className={cn(field, 'min-w-0 flex-1')}
          defaultValue={circuit.label}
          disabled={disabled}
          data-testid={`circuit-${circuit.nr}-label`}
          onBlur={(e) => e.target.value.trim() !== circuit.label && set({ label: e.target.value.trim() })}
        />
        {!disabled && (
          <button
            type="button"
            onClick={remove}
            className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
            aria-label={t('circuits.remove', 'Ta bort gruppen')}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
        <select
          aria-label={t('circuits.fuse', 'Säkring')}
          className={cn(field, 'w-[68px]')}
          value={circuit.amps}
          disabled={disabled}
          data-testid={`circuit-${circuit.nr}-amps`}
          onChange={(e) => set({ amps: Number(e.target.value) })}
        >
          {CIRCUIT_AMPS.map((a) => (
            <option key={a} value={a}>{a} A</option>
          ))}
        </select>
        <label className="flex items-center gap-1 text-gray-600">
          <input type="checkbox" checked={circuit.rcd} disabled={disabled} onChange={(e) => set({ rcd: e.target.checked })} />
          {t('circuits.rcd', 'Jordfel')}
        </label>
        <label className="flex items-center gap-1 text-gray-600">
          <input type="checkbox" checked={!!circuit.threePhase} disabled={disabled} onChange={(e) => set({ threePhase: e.target.checked })} />
          {t('circuits.threePhase', '3-fas')}
        </label>
        <button
          type="button"
          className="ml-auto text-gray-500 underline-offset-2 hover:text-gray-900 hover:underline disabled:no-underline"
          disabled={!fed.length}
          onClick={() => showShapes(fed.map((s) => s.id))}
          data-testid={`circuit-${circuit.nr}-count`}
        >
          {t('circuits.feedsCount', { count: fed.length, defaultValue: fed.length === 1 ? '1 sak' : '{{count}} saker' })}
        </button>
      </div>
      {!disabled && (
        <button
          type="button"
          aria-pressed={inHand}
          data-testid={`circuit-${circuit.nr}-link`}
          onClick={() => useEditorUiStore.getState().setLinkingCircuit(inHand ? null : { panelId: panel.id, circuitId: circuit.id })}
          className={cn(
            'mt-1.5 h-7 w-full rounded-md border text-xs font-medium transition-colors',
            inHand ? 'border-primary bg-primary text-primary-foreground' : 'border-gray-200 text-gray-700 hover:border-gray-400 hover:bg-gray-50',
          )}
        >
          {inHand ? t('circuits.done', 'Klar') : t('circuits.link', 'Koppla saker')}
        </button>
      )}
    </li>
  );
};

/** "Grupper" on the elcentral. */
export const PanelCircuitsRow = ({ shape, disabled, open, onToggle }: { shape: FloorMapShape; disabled: boolean; open: boolean; onToggle: (id: string) => void }) => {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const linking = useEditorUiStore((s) => s.linkingCircuit?.panelId === shape.id);
  if (!isPanel(shape)) return null;
  const circuits = circuitsOf(shape);
  const loose = unassigned(shapes.filter((s) => !s.planId || s.planId === shape.planId)).length;
  const value = circuits.length
    ? [
        t('circuits.count', { count: circuits.length, defaultValue: circuits.length === 1 ? '1 grupp' : '{{count}} grupper' }),
        loose ? t('circuits.loose', { count: loose, defaultValue: loose === 1 ? '1 sak utan grupp' : '{{count}} saker utan grupp' }) : null,
      ].filter(Boolean).join(' · ')
    : t('circuits.none', 'inga grupper');

  return (
    <Row id="object-circuits" label={t('circuits.title', 'Grupper')} value={value} unset={!circuits.length} open={open || linking} onToggle={onToggle}>
      <ul className="mb-2 space-y-1" data-testid="circuits-list">
        {circuits.map((c) => (
          <GroupLine key={c.id} panel={shape} circuit={c} disabled={disabled} />
        ))}
      </ul>
      {!disabled && (
        <button
          type="button"
          data-testid="circuits-add"
          onClick={() => execute('shape.update', { id: shape.id, updates: { metadata: addCircuit(shape, newId()) } })}
          className="h-8 w-full rounded-md border border-dashed border-gray-300 text-xs text-gray-600 hover:border-gray-400 hover:bg-gray-50"
        >
          {t('circuits.add', '+ Lägg till en grupp')}
        </button>
      )}
      <p className="mt-2 text-[11px] text-gray-500" data-testid="circuits-hint">
        {linking
          ? t('circuits.linkHint', 'Klicka på uttag, lampor och vitvaror i planen. Klicka igen för att ta bort dem från gruppen.')
          : t('circuits.hint', 'Skriv det som står på elcentralens etikett. Musen över en grupp visar vad den matar.')}
      </p>
    </Row>
  );
};

/** "Grupp" on a socket, light or appliance: which group feeds it, picked among the plan's. */
export const ThingCircuitRow = ({ shape, disabled, open, onToggle }: { shape: FloorMapShape; disabled: boolean; open: boolean; onToggle: (id: string) => void }) => {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  if (!isPowered(shape)) return null;
  const refs = allCircuits(shapes.filter((s) => !s.planId || s.planId === shape.planId));
  // No elcentral on the plan yet: nothing to choose, and the row would only be noise.
  if (!shapes.some((s) => isPanel(s) && (!s.planId || s.planId === shape.planId))) return null;
  const current = circuitOf(shape, shapes);
  const multiPanel = new Set(refs.map((r) => r.panel.id)).size > 1;

  const pick = (target: { panelId: string; circuitId: string } | null) => {
    const changes = target
      ? assignToCircuit(shapes, shape.id, target)
      : current
        ? assignToCircuit(shapes, shape.id, { panelId: current.panel.id, circuitId: current.circuit.id })
        : [];
    if (!changes.length) return;
    execute('shapes.update', { label: t('circuits.undo', 'Grupp i elcentralen'), changes: changes.map((c) => ({ id: c.id, updates: { metadata: c.metadata } })) });
    mirrorCircuitsToList(shapes);
  };

  return (
    <Row
      id="object-circuit"
      label={t('circuits.group', 'Grupp')}
      value={current ? circuitLine(current.circuit) : t('circuits.noGroup', 'ingen grupp')}
      unset={!current}
      open={open}
      onToggle={onToggle}
    >
      {refs.length ? (
        <div className="flex flex-col gap-1" data-testid="circuit-choices">
          {refs.map(({ panel, circuit }) => {
            const on = current?.panel.id === panel.id && current.circuit.id === circuit.id;
            return (
              <button
                key={`${panel.id}:${circuit.id}`}
                type="button"
                disabled={disabled}
                aria-pressed={on}
                onClick={() => pick({ panelId: panel.id, circuitId: circuit.id })}
                className={cn(
                  'rounded-md border px-2 py-1 text-left text-xs transition-colors',
                  on ? 'border-primary bg-primary/10 text-primary' : 'border-gray-200 text-gray-700 hover:border-gray-400',
                )}
              >
                {multiPanel && <span className="text-gray-400">{panel.name || t('objects.electrical.panel', 'Elcentral')} · </span>}
                {circuitLine(circuit)}
              </button>
            );
          })}
          {current && !disabled && (
            <button type="button" onClick={() => pick(null)} className="self-start text-[11px] text-gray-500 hover:text-gray-800">
              {t('circuits.takeOff', 'Ta bort från gruppen')}
            </button>
          )}
        </div>
      ) : (
        <p className="text-[11px] text-gray-500">{t('circuits.noneYet', 'Elcentralen har inga grupper än. Lägg till dem i elcentralens Grupper.')}</p>
      )}
    </Row>
  );
};
