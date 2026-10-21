/**
 * What the plan can show, as groups with details (BACKLOG
 * `show-menu-groups-and-detail`). One register: the Visning menu draws its
 * rows from it, the sheets (`sheets.ts`) are presets over it, and the import
 * confirmation's groups (`importFindings.ts`, re-exported below) carry the
 * same names, so what you untick there is what you find here.
 *
 * Carl 2026-10-14: "snabbfilter … filtrera bort typ Inredning, och in på
 * detaljnivå, golvmönster osv". A group is one tick that turns all of its
 * details off or on; each detail has its own tick and says what it hides in
 * everyday words, never a category's code name.
 *
 * Storage stays what it was (no migration): a detail is either a set of keys
 * in `projectSettings.hiddenObjectCategories` (object categories, 'surface'
 * for the floor colour, and a few plan marks: zones, heating, legend, chains)
 * or one of the existing boolean switches.
 *
 * Pure: no store, no i18n. Labels are keys with the Swedish default beside.
 */
import type { FloorMapShape } from '../types';
import type { ProjectSettings } from '../store';
import { getShapeObjectCategory, getUnifiedObjectById } from '../objectLibrary';

export { FINDING_GROUPS, importFindings, hasFloorPatterns } from './importFindings';
export type { FindingGroup, ImportFinding, FoundInImport } from './importFindings';

export type PlanLayerGroupId = 'furnishing' | 'floor' | 'electrical' | 'measures' | 'canvas';

export type PlanDetailId =
  | 'fixedFurnishing'
  | 'looseFurniture'
  | 'floorColour'
  | 'floorPatterns'
  | 'floorZones'
  | 'floorHeating'
  | 'floorLegend'
  | 'sockets'
  | 'lighting'
  | 'wallDimensions'
  | 'roomAreas'
  | 'dimensionChains'
  | 'grid';

/** The boolean switches a detail may stand for. */
export type PlanSwitch = 'showSurfacePatterns' | 'showDimensions' | 'showAreaLabels' | 'gridVisible';

/** Hide keys that are plan marks rather than object categories. */
export const HIDE_KEYS = {
  floorColour: 'surface',
  floorZones: 'floorZones',
  floorHeating: 'floorHeating',
  floorLegend: 'floorLegend',
  dimensionChains: 'dimensionChains',
  lighting: 'lighting',
} as const;

export interface PlanDetail {
  id: PlanDetailId;
  labelKey: string;
  label: string;
  /** What the tick hides, in everyday words. */
  hintKey: string;
  hint: string;
  /** Keys in hiddenObjectCategories this detail hides (all of them = off). */
  hides?: string[];
  /** Or: the boolean switch it is. */
  setting?: PlanSwitch;
}

export interface PlanLayerGroup {
  id: PlanLayerGroupId;
  labelKey: string;
  label: string;
  details: PlanDetail[];
  /** False: the sheets leave this group as the user set it (Mått, Rityta). */
  onSheets: boolean;
}

/** Library categories that are built in: they stay when the furniture goes. */
export const FIXED_CATEGORIES = ['kitchen', 'appliances', 'plumbing', 'bathroom', 'structure', 'hvac', 'doors', 'windows', 'custom'];

const d = (id: PlanDetailId, label: string, hint: string, rest: Pick<PlanDetail, 'hides' | 'setting'>): PlanDetail => ({
  id,
  labelKey: `planLayers.${id}`,
  label,
  hintKey: `planLayers.${id}Hint`,
  hint,
  ...rest,
});

export const PLAN_LAYER_GROUPS: PlanLayerGroup[] = [
  {
    id: 'furnishing',
    labelKey: 'planLayers.groupFurnishing',
    label: 'Inredning',
    onSheets: true,
    details: [
      d('fixedFurnishing', 'Fast inredning', 'Kök, badrum, trappor, element och egna objekt', { hides: FIXED_CATEGORIES }),
      d('looseFurniture', 'Lösa möbler', 'Soffor, sängar, bord och stolar', { hides: ['furniture'] }),
    ],
  },
  {
    id: 'floor',
    labelKey: 'planLayers.groupFloor',
    label: 'Golv',
    onSheets: true,
    details: [
      d('floorColour', 'Golvets färg', 'Rummen färgade efter golvet', { hides: [HIDE_KEYS.floorColour] }),
      d('floorPatterns', 'Golvmönster', 'Fiskben, stavar och kakel ritade i skala, också i väggvyn', { setting: 'showSurfacePatterns' }),
      d('floorZones', 'Golvzoner', 'Ytor med ett annat golv än resten av rummet', { hides: [HIDE_KEYS.floorZones] }),
      d('floorHeating', 'Golvvärme', 'Streckad linje där golvet är uppvärmt', { hides: [HIDE_KEYS.floorHeating] }),
      d('floorLegend', 'Teckenförklaring', 'Listan över golven nere till vänster', { hides: [HIDE_KEYS.floorLegend] }),
    ],
  },
  {
    id: 'electrical',
    labelKey: 'planLayers.groupElectrical',
    label: 'El & tak',
    onSheets: true,
    details: [
      d('sockets', 'Uttag och brytare', 'Eluttag, strömbrytare, TV- och datauttag', { hides: ['electrical'] }),
      d('lighting', 'Belysning', 'Taklampor, downlights, spotskenor och vägglampor', { hides: [HIDE_KEYS.lighting] }),
    ],
  },
  {
    id: 'measures',
    labelKey: 'planLayers.groupMeasures',
    label: 'Mått',
    onSheets: false,
    details: [
      d('wallDimensions', 'Väggmått', 'Längden skriven längs varje vägg', { setting: 'showDimensions' }),
      d('roomAreas', 'Rumsareor', 'Kvadratmeter under rummets namn', { setting: 'showAreaLabels' }),
      d('dimensionChains', 'Måttkedja', 'Avstånd till hörn, dörrar och fönster på väggen du klickat på', { hides: [HIDE_KEYS.dimensionChains] }),
    ],
  },
  {
    id: 'canvas',
    labelKey: 'planLayers.groupCanvas',
    label: 'Rityta',
    onSheets: false,
    details: [d('grid', 'Rutnät', 'Rutorna bakom ritningen', { setting: 'gridVisible' })],
  },
];

export type LayerSettings = Pick<ProjectSettings, 'hiddenObjectCategories' | 'showSurfacePatterns' | 'showDimensions' | 'showAreaLabels' | 'gridVisible'>;

const ALL_DETAILS = PLAN_LAYER_GROUPS.flatMap((g) => g.details);

export function planDetail(id: PlanDetailId): PlanDetail {
  const found = ALL_DETAILS.find((x) => x.id === id);
  if (!found) throw new Error(`Unknown plan detail ${id}`);
  return found;
}

export function planGroup(id: PlanLayerGroupId): PlanLayerGroup {
  const found = PLAN_LAYER_GROUPS.find((g) => g.id === id);
  if (!found) throw new Error(`Unknown plan group ${id}`);
  return found;
}

/** Hide keys the sheets never set: the user's own choice survives a sheet change. */
export const OFF_SHEET_KEYS: string[] = PLAN_LAYER_GROUPS.filter((g) => !g.onSheets).flatMap((g) => g.details.flatMap((x) => x.hides ?? []));

/** Is the detail shown? A hide-key detail is shown while none of its keys is hidden. */
export function isDetailOn(settings: LayerSettings, detail: PlanDetail): boolean {
  if (detail.setting) return !!settings[detail.setting];
  return !(detail.hides ?? []).some((k) => settings.hiddenObjectCategories.includes(k));
}

/** The settings that turn these details on or off, as one update. */
export function setDetails(settings: LayerSettings, details: PlanDetail[], on: boolean): Partial<ProjectSettings> {
  const hidden = new Set(settings.hiddenObjectCategories);
  const out: Partial<ProjectSettings> = {};
  for (const detail of details) {
    if (detail.setting) out[detail.setting] = on;
    for (const k of detail.hides ?? []) {
      if (on) hidden.delete(k);
      else hidden.add(k);
    }
  }
  if (details.some((x) => x.hides?.length)) out.hiddenObjectCategories = [...hidden];
  return out;
}

export interface GroupState {
  on: number;
  total: number;
}

export function groupState(settings: LayerSettings, group: PlanLayerGroup): GroupState {
  return { on: group.details.filter((x) => isDetailOn(settings, x)).length, total: group.details.length };
}

/**
 * The group's tick: anything shown → all off; all off → all on. A group partly
 * on goes OFF first: the menu is for taking things away ("filtrera bort
 * Inredning"), and the blind review 22 okt clicked a half box to hide.
 */
export function toggleGroup(settings: LayerSettings, group: PlanLayerGroup): Partial<ProjectSettings> {
  const { on } = groupState(settings, group);
  return setDetails(settings, group.details, on === 0);
}

/** What a preset hides: the keys of these details, and whether the patterns show. */
export function presetOf(hiddenDetails: PlanDetailId[]): { hidden: string[]; patterns: boolean } {
  const ds = hiddenDetails.map(planDetail);
  return {
    hidden: ds.flatMap((x) => x.hides ?? []),
    patterns: !ds.some((x) => x.setting === 'showSurfacePatterns'),
  };
}

const isLightFitting = (shape: FloorMapShape): boolean => {
  const defId = shape.metadata?.unifiedObjectId;
  const def = typeof defId === 'string' ? getUnifiedObjectById(defId) : undefined;
  return def?.grammar?.kind === 'light';
};

/**
 * The category a shape is hidden and grouped by on the plan: the library's,
 * except that lights are 'lighting' so "Belysning" and "Uttag och brytare" go
 * off one at a time.
 */
export function planCategory(shape: FloorMapShape): string | null {
  const cat = getShapeObjectCategory(shape);
  if (cat === 'electrical' || cat === 'lighting') return isLightFitting(shape) ? 'lighting' : 'electrical';
  return cat;
}

export function isHiddenOnPlan(shape: FloorMapShape, hidden: string[]): boolean {
  if (!hidden || hidden.length === 0) return false;
  const cat = planCategory(shape);
  return cat != null && hidden.includes(cat);
}

/** Keys in the hidden list that are plan marks, not object categories. */
export const MARK_KEYS: string[] = Object.values(HIDE_KEYS).filter((k) => k !== 'lighting');
