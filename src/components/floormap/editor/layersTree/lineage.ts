/**
 * "Hör till": where a thing sits in the home, as the crumbs at the foot of its details panel
 * (BACKLOG layer-hierarchy-and-object-lineage-2026-10-22, beslut 2). A spotlight is "Kök › Taket",
 * a zone "Kök/vardagsrum › Golvet", a lamp on a mirror "Badrum › Vägg mot Hall › Spegel", and what
 * a drawing laid in says "Ur Flooring" under it. Each crumb names the tree row it stands for, so a
 * click selects that thing and opens its branch.
 *
 * Read off the same derivations as the tree (`homeTree.ts`): the room is where the thing stands.
 */

import type { FloorMapShape } from '../../types';
import { isUnifiedObjectShape, objectPlacement } from '../objects/objectModel';
import { objectHostOf } from '../objects/objectHost';
import { isCeilingMounted, isLoweredCeiling } from '../objects/ceilingHost';
import { pointInPolygon } from '../geometry/pointInPolygon';
import { roomsBesideOpening } from '../geometry/wallSides';
import { importsOnPlan } from '../importMerge';
import { bareName, isRealWall, wallTouches, objectLabel, objectRoom, onPlan, roomLabel, wallLabel, zoneLabel, type T } from './homeTree';

export interface Crumb {
  label: string;
  /** The tree row it stands for (opened and marked on a click). */
  key: string;
  /** What a click selects on the plan. */
  shapeId?: string;
  zoneId?: string;
  /** The row of Golvdetaljer to open (Taket's paint), when the crumb is a part of a room. */
  row?: string;
  /** Joined to the crumb before with "och" instead of "›" (a wall between two rooms). */
  and?: boolean;
}

export interface Lineage {
  crumbs: Crumb[];
  /** The drawing it came from: "Ur Flooring". */
  from?: { label: string; key: string; importId: string };
}

type Point = { x: number; y: number };

const roomsOf = (shapes: FloorMapShape[], planId: string | null) => shapes.filter((s) => s.type === 'room' && onPlan(s, planId));

const roomCrumb = (room: FloorMapShape, t: T): Crumb => ({ label: roomLabel(room, t), key: `r:${room.id}`, shapeId: room.id });

function objectCrumbs(shape: FloorMapShape, shapes: FloorMapShape[], planId: string | null, t: T): Crumb[] {
  const rooms = roomsOf(shapes, planId);
  const room = objectRoom(shape, rooms);
  const base = room ? `r:${room.id}` : 'out';
  const crumbs: Crumb[] = [room ? roomCrumb(room, t) : { label: t('floormap.tree.outside', 'Utanför rum'), key: 'out' }];
  const host = (() => {
    const id = objectHostOf(shape)?.id;
    return id ? shapes.find((s) => s.id === id && s.id !== shape.id) ?? null : null;
  })();
  if (isCeilingMounted(shape)) {
    crumbs.push({ label: t('floormap.tree.theCeiling', 'Taket'), key: `${base}/ceiling`, shapeId: room?.id, row: room ? 'ceiling-paint' : undefined });
    if (host && isLoweredCeiling(host)) crumbs.push({ label: objectLabel(host, t), key: `${base}/ceiling/s:${host.id}`, shapeId: host.id });
    return crumbs;
  }
  const wallId = shape.wallRelative?.wallId;
  const wall = wallId ? shapes.find((s) => s.id === wallId) : undefined;
  if (wall) {
    crumbs.push({ label: wallLabel(wall, room, shapes, planId, t), key: `${base}/walls/w:${wall.id}`, shapeId: wall.id });
  } else {
    crumbs.push({ label: t('floormap.tree.theFloor', 'Golvet'), key: `${base}/floor`, shapeId: room?.id });
    const at = objectPlacement(shape).center;
    const zone = room ? [...(room.floorZones ?? [])].reverse().find((z) => z.points.length >= 3 && pointInPolygon(at, z.points as Point[])) : undefined;
    if (room && zone) crumbs.push({ label: t('floormap.tree.zoneNamed', 'zon {{name}}', { name: zoneLabel(zone, t) }), key: `${base}/floor/z:${zone.id}`, shapeId: room.id, zoneId: zone.id });
  }
  if (host) crumbs.push({ label: objectLabel(host, t), key: '', shapeId: host.id });
  return crumbs;
}

function wallCrumbs(wall: FloorMapShape, shapes: FloorMapShape[], planId: string | null, t: T): Crumb[] {
  const touching = roomsOf(shapes, planId).filter((r) => wallTouches(wall, r)).slice(0, 3);
  if (!touching.length) return [{ label: t('floormap.tree.outside', 'Utanför rum'), key: 'out' }];
  return touching.map((r, i) => ({ ...roomCrumb(r, t), and: i > 0 }));
}

/** The crumbs for `shape` (and, in Golvdetaljer, the zone open in it). */
export function lineageOf(shape: FloorMapShape, shapes: FloorMapShape[], planId: string | null, t: T, opts: { zoneId?: string | null; planName?: string } = {}): Lineage {
  let crumbs: Crumb[];
  if (shape.type === 'room') {
    crumbs = opts.zoneId
      ? [roomCrumb(shape, t), { label: t('floormap.tree.theFloor', 'Golvet'), key: `r:${shape.id}/floor`, shapeId: shape.id }]
      // A room sits on its plan; that is only news when the home has several (blind review 3 nov:
      // "Hör till: Planritning" on the only plan read as noise).
      : opts.planName ? [{ label: opts.planName, key: '' }] : [];
  } else if (isUnifiedObjectShape(shape)) {
    crumbs = objectCrumbs(shape, shapes, planId, t);
  } else if (isRealWall(shape)) {
    crumbs = wallCrumbs(shape, shapes, planId, t);
  } else if (shape.type === 'opening' && shape.parentWallId) {
    const wall = shapes.find((s) => s.id === shape.parentWallId);
    // The room the opening opens into, where it sits on the wall: a long wall touches several rooms (provlistan 8 dec:
    // the kitchen door said "Hör till Sovrum").
    const beside = roomsBesideOpening(shape, shapes);
    const room = wall ? beside.front ?? beside.back ?? roomsOf(shapes, planId).find((r) => wallTouches(wall, r)) ?? null : null;
    crumbs = wall
      ? [...(room ? [roomCrumb(room, t)] : []), { label: wallLabel(wall, room, shapes, planId, t), key: room ? `r:${room.id}/walls/w:${wall.id}` : `out/walls/w:${wall.id}`, shapeId: wall.id }]
      : [];
  } else {
    crumbs = [];
  }

  const zone = opts.zoneId ? shape.floorZones?.find((z) => z.id === opts.zoneId) : undefined;
  const importId = (zone?.importId ?? (typeof shape.metadata?.importId === 'string' ? shape.metadata.importId : undefined)) as string | undefined;
  let from: Lineage['from'];
  if (importId) {
    const imp = importsOnPlan(shapes, planId).find((i) => i.importId === importId);
    const name = imp?.name ?? (typeof shape.metadata?.importName === 'string' ? shape.metadata.importName : null);
    from = { label: t('floormap.tree.from', 'Ur {{name}}', { name: bareName(name, t) }), key: `p/import:${importId}`, importId };
  }
  return { crumbs, from };
}
