/**
 * "Styr" on a switch, "Styrs av" on a light: which switch turns on which
 * light, the arc on El & tak. Linking is done on the plan, where the lights
 * are: "Koppla lampor" and then a click per light (again to unlink).
 */

import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { useEditorUiStore } from '../editor/state/uiStore';
import { getObjectDef } from '../editor/objects/objectModel';
import { controlledLights, controllingSwitches, isLight, isSwitch, toggleControl } from '../editor/objects/switchLinks';
import { Row } from './panelParts';

/** "Downlight ×4 · Taklampa": identical lights counted, not listed one by one. */
function useNames() {
  const { t } = useTranslation();
  const nameOf = (s: FloorMapShape) => {
    const def = getObjectDef(s);
    return s.name || (def ? t(def.nameKey, def.name) : '');
  };
  const summary = (shapes: FloorMapShape[]) => {
    const counts = new Map<string, number>();
    for (const s of shapes) counts.set(nameOf(s), (counts.get(nameOf(s)) ?? 0) + 1);
    return [...counts].map(([n, c]) => (c > 1 ? `${n} ×${c}` : n)).join(' · ');
  };
  return { nameOf, summary };
}

export const SwitchLinksRow = ({ shape, disabled, open, onToggle }: { shape: FloorMapShape; disabled: boolean; open: boolean; onToggle: (id: string) => void }) => {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const linking = useEditorUiStore((s) => s.linkingSwitchId === shape.id);
  const choosing = useEditorUiStore((s) => s.linkingLightId === shape.id);
  const { nameOf, summary } = useNames();

  if (isLight(shape)) {
    const switches = controllingSwitches(shape, shapes);
    return (
      <Row
        id="object-switches"
        label={t('switchLinks.controlledBy', 'Styrs av')}
        value={switches.length ? summary(switches) : t('switchLinks.noSwitch', 'ingen brytare')}
        unset={!switches.length}
        open={open}
        onToggle={onToggle}
      >
        {switches.length > 0 && (
          <ul className="mb-2.5 space-y-1" data-testid="switch-links-switches">
            {switches.map((sw) => (
              <li key={sw.id} className="flex items-center justify-between text-xs text-gray-700">
                <span>{nameOf(sw)}</span>
                {!disabled && (
                  <button
                    type="button"
                    onClick={() => execute('shape.update', { id: sw.id, updates: { metadata: toggleControl(sw, shape.id) } })}
                    className="rounded p-0.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                    aria-label={t('switchLinks.unlink', 'Koppla bort')}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {!disabled && (
          <button
            type="button"
            data-testid="switch-links-choose"
            aria-pressed={choosing}
            onClick={() => useEditorUiStore.getState().setLinkingLightId(choosing ? null : shape.id)}
            className={cn(
              'h-8 w-full rounded-md border text-xs font-medium transition-colors',
              choosing ? 'border-primary bg-primary text-primary-foreground' : 'border-gray-200 text-gray-700 hover:border-gray-400 hover:bg-gray-50',
            )}
          >
            {choosing ? t('switchLinks.done', 'Klar') : t('switchLinks.choose', 'Välj brytare')}
          </button>
        )}
        <p className="mt-2 text-[11px] text-gray-500" data-testid="switch-links-light-hint">
          {choosing
            ? t('switchLinks.chooseHint', 'Klicka på brytaren i planen. Klicka igen för att koppla bort.')
            : t('switchLinks.lightHint2', 'Tryck "Välj brytare" och klicka på den brytare som tänder lampan.')}
        </p>
      </Row>
    );
  }
  if (!isSwitch(shape)) return null;

  const lights = controlledLights(shape, shapes);
  const unlink = (lightId: string) =>
    execute('shape.update', { id: shape.id, updates: { metadata: toggleControl(shape, lightId) } });

  return (
    <Row
      id="object-lights"
      label={t('switchLinks.controls', 'Styr')}
      value={lights.length ? summary(lights) : t('switchLinks.noLight', 'ingen lampa')}
      unset={!lights.length}
      open={open || linking}
      onToggle={onToggle}
    >
      {lights.length > 0 && (
        <ul className="mb-2.5 space-y-1" data-testid="switch-links-list">
          {lights.map((l) => (
            <li key={l.id} className="flex items-center justify-between text-xs text-gray-700">
              <span>{nameOf(l)}</span>
              {!disabled && (
                <button
                  type="button"
                  onClick={() => unlink(l.id)}
                  className="rounded p-0.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                  aria-label={t('switchLinks.unlink', 'Koppla bort')}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!disabled && (
        <button
          type="button"
          data-testid="switch-links-toggle"
          aria-pressed={linking}
          onClick={() => useEditorUiStore.getState().setLinkingSwitchId(linking ? null : shape.id)}
          className={cn(
            'h-8 w-full rounded-md border text-xs font-medium transition-colors',
            linking ? 'border-primary bg-primary text-primary-foreground' : 'border-gray-200 text-gray-700 hover:border-gray-400 hover:bg-gray-50',
          )}
        >
          {linking ? t('switchLinks.done', 'Klar') : t('switchLinks.link', 'Koppla lampor')}
        </button>
      )}
      {linking && (
        <p className="mt-2 text-[11px] text-gray-500">
          {t('switchLinks.linkHint', 'Klicka på lamporna i planen. Klicka igen för att koppla bort.')}
        </p>
      )}
    </Row>
  );
};
