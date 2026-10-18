/**
 * What an import found, as the rows the confirmation lists before anything is
 * placed (BACKLOG `import-confirmation-checklist`).
 *
 * One register for every detector: each row says which group it belongs to
 * (the groups follow the planner's sheets, so what you untick here is what the
 * Visa menu hides later), how many were found, what happens when it goes in,
 * and whether it may be left out. The dialog renders the rows; it holds no
 * per-kind logic. Carl 2026-10-14: the frame of the home (rooms, walls,
 * openings) always goes in, everything else is ticked by default, and a group
 * with nothing found is not shown at all.
 *
 * Pure: no i18n here. `labelKey`/`outcomeKey` are translation keys with the
 * Swedish default beside them.
 */
import type { FixtureKind } from '@/lib/vectorPlan/fixtures';
import type { HatchRegion } from '@/lib/vectorPlan/hatch';
import type { ElKind } from '@/lib/vectorPlan/symbols';

export type FindingGroup = 'frame' | 'furnishing' | 'floor' | 'electrical';

export interface ImportFinding {
  /** Stable id: what the dialog's ticks are keyed by. */
  id: string;
  group: FindingGroup;
  count: number;
  labelKey: string;
  label: string;
  /** What putting it in means, in the user's words. */
  outcomeKey: string;
  outcome: string;
  /** False = always goes in, shown without a tick. */
  optional: boolean;
  /** The row says that something is there, not how many. */
  presence?: boolean;
  /** Set on furnishing rows: the kind the tick leaves out. */
  fixtureKind?: FixtureKind;
  /** Set on electrical rows: the kind the tick leaves out. */
  elKind?: ElKind;
  /** Numbers the label and outcome texts interpolate. */
  params?: Record<string, number>;
}

export interface FoundInImport {
  rooms: number;
  walls: number;
  doors: number;
  passages: number;
  windows: number;
  /** Balconies the drawing shows no door to (glass is never guessed to be one). */
  balconiesWithoutDoor?: number;
  /** One entry per fixture found, in the order the importer places them. */
  fixtures: FixtureKind[];
  /** Floor hatching was taken out before the walls were read. */
  floorPatterns: boolean;
  /** Rooms whose own floor the hatch gives, and floor zones inside rooms. */
  floorRooms?: number;
  floorZones?: number;
  /** Electrical symbols by kind, and lamps reached by a switch's line. */
  electrical?: Partial<Record<ElKind, number>>;
  switchLinks?: number;
}

export const FINDING_GROUPS: { id: FindingGroup; labelKey: string; label: string }[] = [
  { id: 'frame', labelKey: 'floormap.vectorImport.findings.groupFrame', label: 'Stommen' },
  { id: 'furnishing', labelKey: 'floormap.vectorImport.findings.groupFurnishing', label: 'Inredning' },
  { id: 'floor', labelKey: 'floormap.vectorImport.findings.groupFloor', label: 'Golv' },
  { id: 'electrical', labelKey: 'floormap.vectorImport.findings.groupElectrical', label: 'El & belysning' },
];

/** Electrical rows in the order an electrician reads a sheet: light, then what switches it, then power. */
const EL_ROWS: { kind: ElKind; key: string; label: string; outcome: string }[] = [
  { kind: 'ceiling_lamp', key: 'elCeilingLamp', label: 'Taklampor', outcome: 'i taket, där de är ritade' },
  { kind: 'downlight', key: 'elDownlight', label: 'Downlights', outcome: 'i taket, där de är ritade' },
  { kind: 'spot_track', key: 'elSpotTrack', label: 'Spotskenor', outcome: 'i ritad längd' },
  { kind: 'light_switch', key: 'elSwitch', label: 'Strömbrytare', outcome: 'på väggen, och vilka lampor varje brytare tänder' },
  { kind: 'tv_outlet', key: 'elTvOutlet', label: 'TV-uttag', outcome: 'på väggen, syns i väggvyn' },
  { kind: 'double_outlet', key: 'elDoubleOutlet', label: 'Dubbeluttag', outcome: 'på väggen, syns i väggvyn' },
  { kind: 'single_outlet', key: 'elSingleOutlet', label: 'Enkeluttag', outcome: 'på väggen, syns i väggvyn' },
];

/** Fixed order of furnishing kinds: the ones the drawing named first, the unnamed last. */
const FURNISHING_ORDER: FixtureKind[] = ['wardrobe', 'kitchen_unit', 'kitchen_sink', 'appliance', 'bathtub', 'toilet', 'basin', 'object'];

const FIXTURE_KEY: Record<FixtureKind, string> = {
  wardrobe: 'wardrobe',
  bathtub: 'bathtub',
  basin: 'basin',
  toilet: 'toilet',
  appliance: 'appliance',
  kitchen_unit: 'kitchenUnit',
  kitchen_sink: 'kitchenSink',
  object: 'object',
};

const FIXTURE_LABEL: Record<FixtureKind, string> = {
  wardrobe: 'Garderober',
  bathtub: 'Badkar',
  basin: 'Tvättställ',
  toilet: 'WC-stolar',
  appliance: 'Vitvaror',
  kitchen_unit: 'Köksinredning',
  kitchen_sink: 'Diskhoar',
  object: 'Objekt utan namn',
};

const row = (
  id: string,
  group: FindingGroup,
  count: number,
  key: string,
  label: string,
  outcome: string,
  optional: boolean,
): ImportFinding => ({
  id,
  group,
  count,
  labelKey: `floormap.vectorImport.findings.${key}`,
  label,
  outcomeKey: `floormap.vectorImport.findings.${key}Outcome`,
  outcome,
  optional,
});

export function importFindings(found: FoundInImport): ImportFinding[] {
  const rows: ImportFinding[] = [
    row('rooms', 'frame', found.rooms, 'rooms', 'Rum', 'med yta i m²', false),
    row('walls', 'frame', found.walls, 'walls', 'Väggar', 'med tjocklek, går att flytta', false),
    row('doors', 'frame', found.doors, 'doors', 'Dörrar', 'i väggarna, med slagriktning', false),
    row('passages', 'frame', found.passages, 'passages', 'Öppningar utan dörr', 'i väggarna', false),
    row('windows', 'frame', found.windows, 'windows', 'Fönster', 'i väggarna', false),
    // Said, not ticked: the drawing does not show which glass is the door, so the person adds it.
    { ...row('balconyNoDoor', 'frame', found.balconiesWithoutDoor ?? 0, 'balconyNoDoor', 'Ingen balkongdörr på ritningen', 'lägg till den där den sitter: Dörr i verktygen, eller byt ett fönster till balkongdörr', false), presence: true },
  ];
  const perKind = new Map<FixtureKind, number>();
  for (const k of found.fixtures) perKind.set(k, (perKind.get(k) ?? 0) + 1);
  for (const kind of FURNISHING_ORDER) {
    const count = perKind.get(kind) ?? 0;
    const outcome = kind === 'object' ? 'som lådor i uppmätt storlek, döp om dem efteråt' : 'som objekt du kan flytta, i uppmätt storlek';
    rows.push({
      ...row(`fixture:${kind}`, 'furnishing', count, `fixture_${FIXTURE_KEY[kind]}`, FIXTURE_LABEL[kind], outcome, true),
      fixtureKind: kind,
    });
  }
  for (const r of EL_ROWS) {
    rows.push({ ...row(`el:${r.kind}`, 'electrical', found.electrical?.[r.kind] ?? 0, r.key, r.label, r.outcome, true), elKind: r.kind });
  }
  const landed = (found.floorRooms ?? 0) + (found.floorZones ?? 0);
  if (landed) {
    rows.push({
      ...row('floors', 'floor', landed, 'floors', 'Golvet ur ritningen', '{{rooms}} rum och {{zones}} golvzoner får material, mönster och om golvet behålls eller läggs nytt', true),
      presence: true,
      params: { rooms: found.floorRooms ?? 0, zones: found.floorZones ?? 0 },
    });
  } else {
    rows.push({
      ...row('floorPatterns', 'floor', found.floorPatterns ? 1 : 0, 'floorPatterns', 'Golvmönster', 'hålls utanför väggarna och rummen', false),
      presence: true,
    });
  }
  return rows.filter((r) => r.count > 0);
}

/** The electrical kinds left out by the ticks. */
export function skippedElKinds(findings: ImportFinding[], unticked: ReadonlySet<string>): ElKind[] {
  return findings.filter((f) => f.elKind && unticked.has(f.id)).map((f) => f.elKind!);
}

/** Did the person leave the floor out? */
export const floorsSkipped = (unticked: ReadonlySet<string>) => unticked.has('floors');

/** The furnishing kinds left out by the ticks. */
export function skippedKinds(findings: ImportFinding[], unticked: ReadonlySet<string>): FixtureKind[] {
  return findings.filter((f) => f.optional && f.fixtureKind && unticked.has(f.id)).map((f) => f.fixtureKind!);
}

/**
 * Is there floor hatching on the plan? An area overlapping a room counts; the
 * title block's vectorized lettering is just as dense but lies off the plan.
 * A yes/no on purpose: one hatched area often spans several rooms, so a count
 * would mislead until the pattern lands per room.
 */
export function hasFloorPatterns(
  regions: HatchRegion[],
  rooms: { points: { x: number; y: number }[] }[],
  mmPerUnit: number,
): boolean {
  return regions.some((r) => {
    const x1 = r.x * mmPerUnit, y1 = r.y * mmPerUnit, x2 = (r.x + r.w) * mmPerUnit, y2 = (r.y + r.h) * mmPerUnit;
    return rooms.some((room) => {
      const xs = room.points.map((p) => p.x), ys = room.points.map((p) => p.y);
      return x1 < Math.max(...xs) && x2 > Math.min(...xs) && y1 < Math.max(...ys) && y2 > Math.min(...ys);
    });
  });
}
