/**
 * What Dölj and Ta bort do, said before they do it (beslut 3): "golvet och 2 zoner i Kök",
 * "väggen, 1 dörr och 3 saker på den". The delete side reads the same closure the delete command
 * takes (own walls of a room, what hangs on a removed wall, what is hosted in a removed object), so
 * the sentence never promises less than what goes.
 *
 * Pure: shapes in, words out.
 */

import type { FloorMapShape } from '../../types';
import { isUnifiedObjectShape } from '../objects/objectModel';
import { withHostedDescendants } from '../objects/objectHost';
import { wallsOnlyBounding } from '../geometry/roomWalls';
import { objectLabel, openingLabel, type HomeNode, type T } from './homeTree';

const OPENING_DEFINITE: Record<string, [string, string]> = {
  door: ['floormap.tree.theDoor', 'dörren'],
  window: ['floormap.tree.theWindow', 'fönstret'],
  balcony_door: ['floormap.tree.theBalconyDoor', 'balkongdörren'],
  sliding: ['floormap.tree.theSlidingDoor', 'skjutdörren'],
  passage: ['floormap.tree.thePassage', 'öppningen'],
  niche: ['floormap.tree.theNiche', 'nischen'],
};

const openingDefinite = (s: FloorMapShape, t: T) => {
  const [key, fallback] = OPENING_DEFINITE[s.openingKind ?? 'passage'] ?? OPENING_DEFINITE.passage;
  return t(key, fallback);
};

/** A list in Swedish: "a", "a och b", "a, b och c". */
export function listSv(parts: string[], t: T): string {
  const p = parts.filter(Boolean);
  if (p.length <= 1) return p[0] ?? '';
  return `${p.slice(0, -1).join(', ')} ${t('floormap.tree.and', 'och')} ${p[p.length - 1]}`;
}

const things = (n: number, t: T) => (n === 1 ? t('floormap.tree.oneThing', '1 sak') : t('floormap.tree.things', '{{count}} saker', { count: n }));
const zonesWord = (n: number, t: T) => (n === 1 ? t('floormap.tree.oneZone', '1 zon') : t('floormap.tree.zones', '{{count}} zoner', { count: n }));
const inRoom = (node: HomeNode, t: T) => (node.roomName ? ` ${t('floormap.tree.inRoom', 'i {{room}}', { room: node.roomName })}` : '');

/** What the eye (or "Dölj …") hides: "golvet och 2 zoner i Kök". */
export function hideWhat(node: HomeNode, shapes: FloorMapShape[], t: T): string {
  const objects = node.hideIds.length;
  const zones = node.zoneRefs.length;
  switch (node.kind) {
    case 'object': {
      const s = shapes.find((x) => x.id === node.shapeId);
      const name = s ? objectLabel(s, t) : node.label;
      return objects > 1 ? `${name} ${t('floormap.tree.andWhatIsOnIt', 'och {{what}} på den', { what: things(objects - 1, t) })}` : name;
    }
    case 'floor':
      return `${listSv([t('floormap.tree.theFloorLower', 'golvet'), zones ? zonesWord(zones, t) : ''], t)}${inRoom(node, t)}`;
    case 'zone':
      return `${t('floormap.tree.theZone', 'zonen {{name}}', { name: node.label })}${inRoom(node, t)}`;
    case 'ceiling':
      return `${things(objects, t)} ${t('floormap.tree.inTheCeiling', 'i taket')}${inRoom(node, t)}`;
    case 'furnishing':
      return `${t('floormap.tree.theFurnishing', 'inredningen')}${inRoom(node, t)} (${things(objects, t)})`;
    case 'electrical':
      return `${t('floormap.tree.theElectrical', 'el och belysning')}${inRoom(node, t)} (${things(objects, t)})`;
    case 'room':
    case 'outside':
      return `${listSv(
        [node.floorRoomIds.length ? t('floormap.tree.theFloorLower', 'golvet') : '', zones ? zonesWord(zones, t) : '', objects ? things(objects, t) : ''],
        t,
      )}${inRoom(node, t)}`;
    default:
      return things(objects, t);
  }
}

/** Can the row's eye do anything at all? Walls and openings are the plan and always show. */
export const canHide = (node: HomeNode) => node.hideIds.length > 0 || node.floorRoomIds.length > 0 || node.zoneRefs.length > 0;

const isHungOn = (s: FloorMapShape, wallIds: Set<string>) =>
  (!!s.parentWallId && wallIds.has(s.parentWallId)) ||
  (!!s.attachedToWall && wallIds.has(s.attachedToWall)) ||
  (!!s.wallRelative?.wallId && wallIds.has(s.wallRelative.wallId));

/** Everything a delete of `ids` takes, as the delete command reckons it. */
export function deleteClosure(ids: string[], shapes: FloorMapShape[]): FloorMapShape[] {
  const want = new Set(ids);
  const targeted = shapes.filter((s) => want.has(s.id) && !s.locked);
  const own = wallsOnlyBounding(targeted.filter((s) => s.type === 'room'), shapes, want).filter((w) => !want.has(w.id) && !w.locked);
  const all = [...targeted, ...own];
  const wallIds = new Set(all.filter((s) => s.type === 'wall').map((s) => s.id));
  const hung = wallIds.size ? shapes.filter((s) => !want.has(s.id) && isHungOn(s, wallIds)) : [];
  const going = withHostedDescendants([...all, ...hung].map((s) => s.id), shapes);
  return shapes.filter((s) => going.has(s.id));
}

/** The ids a row's "Ta bort" removes (zones go by `zoneRefs`), or null when it has none. */
export function deleteTargets(node: HomeNode): string[] | null {
  switch (node.kind) {
    case 'object':
    case 'wall':
    case 'opening':
    case 'room':
      return node.shapeId ? [node.shapeId] : null;
    case 'ceiling':
    case 'furnishing':
    case 'electrical':
      return node.hideIds.length ? node.hideIds : null;
    case 'walls':
      return node.children.map((c) => c.shapeId!).filter(Boolean);
    default:
      return null;
  }
}

/** "väggen, 1 dörr och 3 saker på den": what "Ta bort" takes, before it does. */
export function deleteWhat(node: HomeNode, shapes: FloorMapShape[], t: T): string {
  if (node.kind === 'zone') return t('floormap.tree.theZone', 'zonen {{name}}', { name: node.label });
  const ids = deleteTargets(node) ?? [];
  const going = deleteClosure(ids, shapes);
  const head = shapes.find((s) => s.id === node.shapeId);
  const rest = going.filter((s) => !(node.kind === 'room' || node.kind === 'wall' || node.kind === 'object' || node.kind === 'opening') || s.id !== node.shapeId);
  const walls = rest.filter((s) => s.type === 'wall').length;
  const openingsByKind = new Map<string, number>();
  for (const o of rest.filter((s) => s.type === 'opening')) {
    const label = openingLabel(o, t, shapes).toLowerCase();
    openingsByKind.set(label, (openingsByKind.get(label) ?? 0) + 1);
  }
  const objs = rest.filter((s) => isUnifiedObjectShape(s)).length;
  const openingParts = [...openingsByKind.entries()].map(([label, n]) => `${n} ${label}`);
  switch (node.kind) {
    case 'room':
      return listSv(
        [
          node.label,
          walls ? (walls === 1 ? t('floormap.tree.oneOwnWall', 'sin egen vägg') : t('floormap.tree.ownWalls', 'sina {{count}} egna väggar', { count: walls })) : '',
          ...openingParts,
          objs ? `${things(objs, t)} ${t('floormap.tree.onThoseWalls', 'på dem')}` : '',
        ],
        t,
      );
    case 'wall':
      return listSv([t('floormap.tree.theWall', 'väggen'), ...openingParts, objs ? `${things(objs, t)} ${t('floormap.tree.onIt', 'på den')}` : ''], t);
    case 'opening':
      return head ? openingDefinite(head, t) : node.label;
    case 'object':
      return objs ? `${head ? objectLabel(head, t) : node.label} ${t('floormap.tree.andWhatIsOnIt', 'och {{what}} på den', { what: things(objs, t) })}` : head ? objectLabel(head, t) : node.label;
    case 'walls':
      return `${listSv([walls ? t('floormap.tree.wallsCount', '{{count}} väggar', { count: walls }) : '', ...openingParts, objs ? things(objs, t) : ''], t)}${inRoom(node, t)}`;
    default:
      return `${things(going.length, t)}${inRoom(node, t)}`;
  }
}

