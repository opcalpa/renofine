/**
 * Which switch turns on which light: the arc on the electrician's sheet
 * (SEK handbok 406). A switch keeps the ids of the lights it controls in
 * `metadata.controls`; a light knows its switches only by looking them up,
 * so there is one place to write and nothing to keep in sync. A deleted
 * light simply drops out of every list.
 */

import type { FloorMapShape } from '../../types';
import type { ElectricalSymbolKind } from '../../objectLibrary/types';
import { ELECTRICAL_OBJECTS } from '../../objectLibrary/definitions/electrical';

const LIGHTS: ReadonlySet<ElectricalSymbolKind> = new Set(['lamp', 'wallLamp', 'downlight', 'spot', 'track']);
const SWITCHES: ReadonlySet<ElectricalSymbolKind> = new Set(['switch', 'dimmer']);

const SYMBOLS = new Map(ELECTRICAL_OBJECTS.map((d) => [d.id, d.electrical?.symbol]));
const symbolOf = (shape: FloorMapShape) =>
  shape.metadata?.isUnifiedObject ? SYMBOLS.get(shape.metadata.unifiedObjectId as string) ?? null : null;

export const isLight = (shape: FloorMapShape) => LIGHTS.has(symbolOf(shape) as ElectricalSymbolKind);
export const isSwitch = (shape: FloorMapShape) => SWITCHES.has(symbolOf(shape) as ElectricalSymbolKind);

const storedControls = (shape: FloorMapShape): string[] => {
  const c = shape.metadata?.controls;
  return Array.isArray(c) ? c.filter((x): x is string => typeof x === 'string') : [];
};

/** The lights this switch turns on, in the order they were linked. */
export function controlledLights(sw: FloorMapShape, shapes: FloorMapShape[]): FloorMapShape[] {
  const byId = new Map(shapes.map((s) => [s.id, s]));
  return storedControls(sw)
    .map((id) => byId.get(id))
    .filter((s): s is FloorMapShape => !!s && isLight(s));
}

/** The switches that turn this light on (a hall light can have two). */
export function controllingSwitches(light: FloorMapShape, shapes: FloorMapShape[]): FloorMapShape[] {
  return shapes.filter((s) => isSwitch(s) && storedControls(s).includes(light.id));
}

/** The switch's metadata with the light linked, or unlinked if it already was. */
export function toggleControl(sw: FloorMapShape, lightId: string): FloorMapShape['metadata'] {
  const current = storedControls(sw);
  const controls = current.includes(lightId) ? current.filter((id) => id !== lightId) : [...current, lightId];
  return { ...sw.metadata, controls };
}

export interface SwitchLink {
  switchId: string;
  lightId: string;
}

/** Every switch→light pair on these shapes, plus what is left without a partner. */
export function switchLinks(shapes: FloorMapShape[]): { links: SwitchLink[]; loneLights: string[]; loneSwitches: string[] } {
  const switches = shapes.filter(isSwitch);
  const links = switches.flatMap((sw) => controlledLights(sw, shapes).map((l) => ({ switchId: sw.id, lightId: l.id })));
  const linkedLights = new Set(links.map((l) => l.lightId));
  const linkedSwitches = new Set(links.map((l) => l.switchId));
  return {
    links,
    loneLights: shapes.filter((s) => isLight(s) && !linkedLights.has(s.id)).map((s) => s.id),
    loneSwitches: switches.filter((s) => !linkedSwitches.has(s.id)).map((s) => s.id),
  };
}
