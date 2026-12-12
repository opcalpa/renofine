/**
 * Placed objects for the 3D view: one resolver for every way an object is
 * stored — v2/v1 unified library objects (incl. custom_box), v1 legacy library
 * objects and symbols carrying dimensions3D. Reads the raw (world-unit) shape
 * and returns a box in mm: footprint centre, size, elevation and rotation —
 * plus the user's colour and, for drawn custom objects, the outline to extrude.
 */

import type { ElectricalSpec } from '../../objectLibrary/types';
import type { FloorMapShape, SymbolCoordinates } from '../../types';
import {
  getObjectDef,
  objectTint,
  objectDimensionsMM,
  objectElevationMM,
  objectOutlineMM,
  objectGrammarContext,
  objectHeightMM,
  objectPlacement,
} from '../../editor/objects/objectModel';
import { getObjectDefinition } from '../../objectLibraryDefinitions';
import { surfaceOf } from '../../objectLibrary/grammar/objectStyle';
import { buildingOutline, withPillarForm } from '../../objectLibrary/grammar/buildingRules';
import { rodFormOf, rodSection, type RodSection } from '../../editor/objects/rodForm';
import { keepsDoors } from '../../editor/objects/cabinetDefaults';
import { fireplaceRecess, type FireplaceRecess } from '../../editor/objects/fireplaceRecess';
import { basinsInTop, builtInto, hostCutouts, setIntoTop } from '../../editor/objects/objectHost';
import { bowlOf } from './wetRoomForms';
import { ceilingHostOf, ceilingLineMM, hangsBelowMM, isCeilingMounted, isLoweredCeiling } from '../../editor/objects/ceilingHost';
import { ceilingColor } from '../../editor/geometry/roomSurfaces';
import { roomDrawnMetrics } from '../../editor/sync/roomDrawnMetrics';
import { getAdminDefaults } from '../../canvas/constants';
import { pointInPolygon } from '../../utils/roomItemLink';
import type { Fill, GrammarSpec } from '../../objectLibrary/grammar/types';
import { legsUnderMM, plinthUnderMM, type GrammarContext } from '../../objectLibrary/grammar/rules';
import { worktopOf, type WorktopSpec } from '../../elevation/worktops';

export interface SceneObject {
  id: string;
  centerX: number;
  centerY: number;
  width: number;
  depth: number;
  height: number;
  bottom: number;
  /** Plan rotation in degrees (canvas convention, clockwise with y down). */
  rotationDeg: number;
  category?: string;
  /** User-picked colour (hex); null = the surface tone. */
  color: string | null;
  /** Same rule as the plan: built-in in tone, loose furniture on paper. */
  surface: Fill;
  /** Object-local outline in mm (centred, scale applied); null = a box. */
  footprint: { x: number; y: number }[] | null;
  /** A stav's cross-section (across, up; centred, mm), drawn along its width instead of extruded upwards. */
  section?: RodSection;
  /** The drawing grammar's spec and context, for the front the wall view draws. */
  spec?: GrammarSpec;
  /** An outlet or a switch: drawn as its plate and cup or button, not a box. */
  electrical?: ElectricalSpec;
  grammarCtx?: GrammarContext;
  /** The wall it stands against, so a kitchen run is read per wall. */
  wallId?: string;
  /** An open fireplace's firebox going on into the wall behind it: the hole the wall gets (fireplaceRecess). */
  recess?: FireplaceRecess;
  /** Bänkskivedetaljer, stored on the base units of a run. */
  worktop?: WorktopSpec;
  /** The plinth the body stands on, mm (0 = none): drawn set back under the front, darker. */
  plinthMM?: number;
  /** Legs under a floor unit ("Ben"), mm: the body stands on them, no plinth. */
  legsMM?: number;
  /**
   * The ceiling line a ceiling fitting hangs from, mm: its room's ceiling, or
   * the underside of the lowered ceiling it sits in (ceilingHost.ts). Unset
   * when it is in no room: the scene's top is used.
   */
  ceilingMM?: number;
  /** A stair's room ceiling, mm: what of a taller storey rises past it is not drawn (stairClip.ts). */
  roomCeilingMM?: number;
  /** Inset basins set into this unit's top (a vanity): each bowl's hole in its own frame, and how deep the top is cut, mm. */
  basinsInTop?: { holes: { x: number; z: number; rx: number; rz: number }[]; cutMM: number };
  /** An inset basin set into the top under it: its bowl goes this deep into the unit, mm. */
  insetBowlMM?: number;
}

/** How deep a bowl goes into a vanity of this height, mm: a basin's depth, never through the unit. */
const bowlDepthIn = (unitHeightMM: number) => Math.max(60, Math.min(150, unitHeightMM - 60));

/** The holes a unit's top has for the inset basins in it, in the unit's frame. */
function topHoles(shape: FloorMapShape, shapes: FloorMapShape[], heightMM: number): SceneObject['basinsInTop'] {
  const basins = basinsInTop(shape, shapes);
  if (!basins.length) return undefined;
  const holes = basins.flatMap(({ child, at }) => {
    const dims = objectDimensionsMM(child);
    if (!dims) return [];
    const bowl = bowlOf(dims.width, dims.depth);
    return [{ x: at.alongMM + bowl.x, z: at.acrossMM + bowl.z, rx: bowl.rx, rz: bowl.rz }];
  });
  return holes.length ? { holes, cutMM: bowlDepthIn(heightMM) } : undefined;
}

/** An inset basin's bowl depth in the unit it is set into, or undefined. */
function insetBowlOf(shape: FloorMapShape, shapes: FloorMapShape[]): number | undefined {
  const set = setIntoTop(shape, shapes);
  const h = set ? objectHeightMM(set.host) : null;
  return h ? bowlDepthIn(h) : undefined;
}

/** The ceiling a ceiling fitting hangs from in the plan `shapes`, mm; undefined when it is in no room. */
function ceilingOf(shape: FloorMapShape, shapes: FloorMapShape[]): number | undefined {
  if (!isCeilingMounted(shape) || !ceilingHostOf(shape, shapes)) return undefined;
  const fallback = getAdminDefaults().wallHeightMM;
  return ceilingLineMM(shape, shapes, (room) => roomDrawnMetrics(room, shapes, fallback).ceilingHeightMm || fallback, fallback);
}

/** The ceiling of the room a point (world units) stands in, mm; undefined outside every room. */
function roomCeilingAt(at: { x: number; y: number }, shape: FloorMapShape, shapes: FloorMapShape[]): number | undefined {
  const room = shapes.find((s) => {
    const pts = (s.coordinates as { points?: { x: number; y: number }[] } | undefined)?.points;
    return s.type === 'room' && (!shape.planId || !s.planId || s.planId === shape.planId) && !!pts && pts.length >= 3 && pointInPolygon(at, pts);
  });
  if (!room) return undefined;
  const fallback = getAdminDefaults().wallHeightMM;
  return roomDrawnMetrics(room, shapes, fallback).ceilingHeightMm || fallback;
}

export function isSceneObject(shape: FloorMapShape): boolean {
  const meta = shape.metadata;
  return (
    !!meta?.isUnifiedObject ||
    !!meta?.isObjectLibrary ||
    (shape.type === 'symbol' && !!shape.dimensions3D)
  );
}

/** A lowered ceiling is the ceiling brought down: in the room's ceiling colour unless it has its own. */
function loweredCeilingColor(shape: FloorMapShape, shapes: FloorMapShape[]): string | null {
  if (!isLoweredCeiling(shape)) return null;
  const at = ceilingHostOf(shape, shapes);
  return at?.kind === 'ceiling' ? ceilingColor(at.room) : null;
}

/** `shapes` (the plan) lets a base unit read its neighbours: one under the sink keeps doors. */
export function resolveSceneObject(shape: FloorMapShape, pixelsPerMm: number, shapes: FloorMapShape[] = []): SceneObject | null {
  const meta = shape.metadata ?? {};
  const ppm = pixelsPerMm > 0 ? pixelsPerMm : 0.1;
  const scale = (meta.scale as number) || 1;
  const rel = shape.wallRelative;
  const rotationDeg = shape.rotation ?? (meta.rotation as number) ?? 0;

  let width = 0, depth = 0, height = 0, bottom = 0;
  let category: string | undefined = shape.objectCategory;
  let footprint: SceneObject['footprint'] = null;

  const unified = getObjectDef(shape);
  const legacy = !unified && meta.isObjectLibrary ? getObjectDefinition(meta.objectId as string) : undefined;
  if (unified) {
    const dims = objectDimensionsMM(shape) ?? unified.dimensions;
    width = dims.width * scale;
    depth = dims.depth * scale;
    height = objectHeightMM(shape) ?? unified.dimensions.height;
    bottom = objectElevationMM(shape) ?? 0;
    category = unified.category;
    footprint = objectOutlineMM(shape)?.map((p) => ({ x: p.x * scale, y: p.y * scale })) ?? null;
    // A column or a corner fireplace has its shape built in: round, not a box.
    const own = !footprint && unified.grammar ? buildingOutline(withPillarForm(unified.grammar, objectGrammarContext(shape).pillarForm), { w: dims.width, d: dims.depth }) : null;
    if (own) footprint = own.map((p) => ({ x: (p.x - dims.width / 2) * scale, y: (p.y - dims.depth / 2) * scale }));
  } else if (legacy) {
    width = legacy.defaultWidth * scale;
    depth = legacy.defaultHeight * scale;
    height = rel?.height || (meta.elevationHeight as number) || legacy.height3D || legacy.elevationHeight || legacy.defaultHeight;
    bottom = rel?.elevationBottom ?? (meta.elevationBottom as number) ?? legacy.elevationBottom ?? 0;
    category = legacy.category;
  }

  // A library object's size is its own (oneSize.ts drops the import's dimensions3D); older symbols carry theirs there.
  const d3 = unified ? undefined : shape.dimensions3D;
  if (d3) {
    width = d3.width || width;
    depth = d3.depth || depth;
    height = d3.height || height;
  }
  if (!width || !depth || !height) return null;

  // A ceiling fitting hangs in its room's ceiling; a lowered ceiling hangs its height down from it.
  const ceilingMM = unified ? ceilingOf(shape, shapes) : undefined;
  if (ceilingMM !== undefined && unified?.grammar?.kind !== 'light') bottom = ceilingMM - hangsBelowMM(shape);

  let centerX: number, centerY: number;
  if (typeof meta.placementX === 'number' && typeof meta.placementY === 'number') {
    centerX = meta.placementX / ppm;
    centerY = meta.placementY / ppm;
  } else {
    const c = shape.coordinates as SymbolCoordinates | undefined;
    if (typeof c?.x !== 'number') return null;
    centerX = (c.x + (c.width || 0) / 2) / ppm;
    centerY = (c.y + (c.height || 0) / 2) / ppm;
  }

  // Built into a housing (the oven in its tall unit): the face sits flush
  // with the host's front, a hair proud of it, where the host's front leaves
  // its slot open. Inside the host's box it would not be seen at all.
  const inside = footprint ? null : builtInto(shape, shapes);
  const hostDepth = inside ? objectDimensionsMM(inside.host)?.depth : undefined;
  if (inside && hostDepth) {
    const rad = (objectPlacement(inside.host).rotation * Math.PI) / 180;
    if (unified?.grammar?.kind === 'light') {
      // A lamp on the mirror's glass stands on it, not inside it: out by the mirror's depth.
      centerX += hostDepth * -Math.sin(rad);
      centerY += hostDepth * Math.cos(rad);
    } else {
      centerX -= inside.at.acrossMM * -Math.sin(rad);
      centerY -= inside.at.acrossMM * Math.cos(rad);
      depth = hostDepth + 2;
    }
  }

  const recess = unified?.grammar?.kind === 'fireplace' ? fireplaceRecess(shape, shapes, ppm) ?? undefined : undefined;
  const grammarCtx: GrammarContext = {
    ...objectGrammarContext(shape),
    bottomMM: bottom || 0,
    keepsDoors: keepsDoors(shape, shapes),
    cutouts: hostCutouts(shape, shapes),
    ...(recess ? { wallBehindMM: recess.wallBehindMM } : {}),
  };
  return {
    id: shape.id,
    centerX,
    centerY,
    width,
    depth,
    height,
    bottom: bottom || 0,
    rotationDeg,
    category,
    color: objectTint(shape) ?? loweredCeilingColor(shape, shapes),
    surface: surfaceOf(unified?.grammar),
    footprint,
    ...(unified?.grammar?.kind === 'rod' ? { section: rodSection(rodFormOf(meta), depth, height) } : {}),
    spec: unified?.grammar,
    ...(unified?.electrical ? { electrical: unified.electrical } : {}),
    grammarCtx,
    wallId: rel?.wallId,
    ...(recess ? { recess } : {}),
    worktop: worktopOf(meta),
    plinthMM: footprint ? 0 : plinthUnderMM(unified?.grammar, height, grammarCtx),
    legsMM: footprint ? 0 : legsUnderMM(unified?.grammar, height, grammarCtx),
    ceilingMM,
    roomCeilingMM: unified?.grammar?.kind === 'stair' ? roomCeilingAt({ x: centerX * ppm, y: centerY * ppm }, shape, shapes) : undefined,
    basinsInTop: footprint ? undefined : topHoles(shape, shapes, height),
    insetBowlMM: insetBowlOf(shape, shapes),
  };
}
