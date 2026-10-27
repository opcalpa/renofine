/**
 * A room's wall views as sheet items, one per wall run (`wallPages`, the same
 * pages the planner's Väggvy pages through): the wall as seen from inside the
 * room, floor to ceiling, with its doors and windows, the objects hung on it
 * (their grammar's elevation prims), the worktop over the base units, the
 * lower band (kakel to 2 050) and the lengths that a joiner measures.
 *
 * Model mm, origin at the wall's top-left (ceiling at y = 0, floor at y = H),
 * so the sheet places it like any other view. Pure apart from the catalog.
 */

import type { TFunction } from 'i18next';
import type { FloorMapShape, LineCoordinates, PolygonCoordinates } from '../../types';
import { wallPages, viewAlongMm, sideOfWall, insideNear } from '../../elevation/edgeRuns';
import { openingHeights, openingPlacement } from '../geometry/openingGeometry';
import { getObjectDef, objectGrammarContext, objectTint, worldFromWallRelative } from '../objects/objectModel';
import { elevationPrims } from '../../objectLibrary/grammar';
import { codeKey, CODE_FALLBACK } from '../../objectLibrary/grammar/objectStyle';
import { keepsDoors } from '../objects/cabinetDefaults';
import { hostCutouts } from '../objects/objectHost';
import { worktopOf, worktopRect, worktopRuns, type WallUnit } from '../../elevation/worktops';
import { bandMaterial, sideFinish, wallSideOf } from '../geometry/wallSides';
import { isBoundary } from '../../utils/wallKind';
import { wallFacing, type Compass } from '@/lib/vectorPlan/viewWalls';
import { INK, PEN, compose, hidden, itemsBounds, lineSegs, rectSegs, scaleBy, stroke, svgPathSegs, transformSegs, translate, type Box, type DItem } from './drawing';
import { primItems } from './primItems';
import { dimension } from './dimension';

type Pt = { x: number; y: number };

export const DEFAULT_WALL_HEIGHT_MM = 2400;

export interface WallView {
  /** A, B, C … in the order the room's outline runs. */
  letter: string;
  facing: Compass;
  lengthMM: number;
  heightMM: number;
  items: DItem[];
  bounds: Box;
}

export interface WallViewsInput {
  room: FloorMapShape;
  shapes: FloorMapShape[];
  pxPerMm: number;
  /** Model mm per paper mm. */
  scale: number;
  t: TFunction;
}

/** The objects hung on this page's walls, along the view: what the Väggvy shows on it. */
export function objectsOnPage(
  page: { start: Pt; end: Pt; wallIds: string[] },
  shapes: FloorMapShape[],
  roomPts: Pt[],
  planId: string | null | undefined,
  ppm: number,
): { shape: FloorMapShape; leftMM: number }[] {
  const byId = new Map(shapes.filter((s) => page.wallIds.includes(s.id)).map((w) => [w.id, w]));
  const inside = insideNear(page, roomPts, 100 * ppm);
  const lengthMM = Math.hypot(page.end.x - page.start.x, page.end.y - page.start.y) / ppm;
  return shapes.flatMap((s) => {
    const rel = s.wallRelative;
    if (!rel?.wallId || !byId.has(rel.wallId) || s.hidden) return [];
    if (s.planId && planId && s.planId !== planId) return [];
    const host = byId.get(rel.wallId)!;
    const derived = worldFromWallRelative(rel, host);
    if (!derived) return [];
    const hc = host.coordinates as LineCoordinates;
    const halfThick = ((host.thicknessMM ?? 150) / 2 + 10) * ppm;
    const perp = Math.abs(((derived.center.x - hc.x1) * -(hc.y2 - hc.y1) + (derived.center.y - hc.y1) * (hc.x2 - hc.x1)) / (Math.hypot(hc.x2 - hc.x1, hc.y2 - hc.y1) || 1));
    // On the far side of the wall: the next room's.
    if (!s.metadata?.placedInElevation && perp > halfThick && sideOfWall(hc, derived.center) !== sideOfWall(hc, inside)) return [];
    const along = viewAlongMm(page, derived.center, ppm);
    const half = rel.width / 2;
    if (along + half <= 0 || along - half >= lengthMM) return [];
    return [{ shape: s, leftMM: along - half }];
  });
}

export function buildWallViews({ room, shapes, pxPerMm: ppm, scale, t }: WallViewsInput): WallView[] {
  const roomPtsW = (room.coordinates as PolygonCoordinates).points ?? [];
  if (roomPtsW.length < 3) return [];
  const onPlan = (s: FloorMapShape) => !room.planId || !s.planId || s.planId === room.planId;
  const walls = shapes.filter((s) => s.type === 'wall' && onPlan(s) && !isBoundary(s));
  const wallById = new Map(walls.map((w) => [w.id, w]));
  const lines = walls.map((w) => ({ id: w.id, ...(w.coordinates as LineCoordinates), thicknessMM: w.thicknessMM }));
  const pages = wallPages(roomPtsW, lines, ppm);
  const codeText = (code: keyof typeof CODE_FALLBACK) => t(codeKey(code), CODE_FALLBACK[code]);

  return pages.map((page, idx) => {
    const L = Math.hypot(page.end.x - page.start.x, page.end.y - page.start.y) / ppm;
    const wall = page.wallIds.map((id) => wallById.get(id)).find(Boolean) ?? null;
    const H = wall?.heightMM || DEFAULT_WALL_HEIGHT_MM;
    const items: DItem[] = [];

    // The lower band on the room's face of the wall: kakel to 2 050, painted above.
    const inside = insideNear(page, roomPtsW, 100 * ppm);
    const lower = wall ? sideFinish(wall, wallSideOf(wall, inside), room.id)?.lower : null;
    if (lower && lower.heightMM > 0) {
      const y = H - Math.min(lower.heightMM, H);
      items.push(stroke(lineSegs(0, y, L, y), 'hair'));
      const mat = bandMaterial(lower.material);
      const label = mat ? t(mat.labelKey, mat.fallback).toLocaleLowerCase('sv-SE') : '';
      if (label) items.push(...leader(L, (y + H) / 2, label, scale));
      items.push(...leader(L, y / 2, t('drawingSheet.painted', 'målat'), scale));
    }

    // Doors, windows and niches on this run's walls.
    for (const o of shapes) {
      if (o.type !== 'opening' || !o.parentWallId || !page.wallIds.includes(o.parentWallId) || !onPlan(o)) continue;
      const host = wallById.get(o.parentWallId);
      const pl = host ? openingPlacement(o, host) : null;
      if (!pl) continue;
      const along = viewAlongMm(page, pl.center, ppm);
      const w = pl.widthWorld / ppm;
      if (along + w / 2 <= 0 || along - w / 2 >= L) continue;
      const { heightMM, sillMM } = openingHeights(o);
      const x = along - w / 2, y = H - sillMM - heightMM;
      const kind = o.openingKind ?? 'door';
      items.push({ k: 'path', segs: rectSegs(x, y, w, heightMM), fill: INK.paper, stroke: INK.ink, width: PEN.outline });
      if (kind === 'window' || kind === 'balcony_door') {
        items.push(stroke(rectSegs(x + 50, y + 50, w - 100, heightMM - (kind === 'window' ? 100 : 50)), 'hair'));
        if (kind === 'window') items.push(stroke(lineSegs(x - 30, y + heightMM + 20, x + w + 30, y + heightMM + 20), 'hair'));
      } else if (kind === 'door' || kind === 'sliding') {
        items.push(stroke(rectSegs(x + 45, y + 45, w - 90, heightMM - 45), 'hair'));
      } else if (kind === 'niche') {
        items.push(stroke(rectSegs(x + 20, y + 20, w - 40, heightMM - 40), 'hair'));
      }
    }

    // What hangs on the wall: cabinets, porcelain, mirrors, sockets.
    const units: WallUnit[] = [];
    for (const { shape: s, leftMM } of objectsOnPage(page, shapes, roomPtsW, room.planId, ppm)) {
      const rel = s.wallRelative!;
      const def = getObjectDef(s);
      if (!def) continue;
      const x = leftMM, y = H - rel.elevationBottom - rel.height;
      const at = translate(x, y);
      if (def.grammar) {
        const ctx = { ...objectGrammarContext(s), bottomMM: rel.elevationBottom ?? 0, keepsDoors: keepsDoors(s, shapes), cutouts: hostCutouts(s, shapes) };
        items.push(...primItems(elevationPrims(def.grammar, { w: rel.width, d: rel.height }, ctx), at, { color: objectTint(s), codeText }));
        units.push({ id: s.id, leftMM, widthMM: rel.width, bottomMM: rel.elevationBottom, heightMM: rel.height, depthMM: rel.depth, spec: def.grammar, plinthMM: ctx.plinthMM, worktop: worktopOf(s.metadata) });
      } else {
        const sym = def.elevationSymbol;
        const [, , vbW, vbH] = sym.viewBox.split(' ').map(Number);
        const m = compose(scaleBy(rel.width / (vbW || 1), rel.height / (vbH || 1)), at);
        for (const p of sym.paths) {
          items.push({ k: 'path', segs: transformSegs(svgPathSegs(p.d), m), fill: p.fill && p.fill !== 'none' ? INK.paper : undefined, stroke: p.stroke === 'none' ? undefined : INK.ink, width: PEN.hair });
        }
      }
    }
    for (const run of worktopRuns(units)) {
      const r = worktopRect(run, H);
      items.push({ k: 'path', segs: rectSegs(r.x, r.y, r.w, r.h), fill: INK.tone, stroke: INK.ink, width: PEN.outline });
      const splash = run.spec?.splashbackMM ?? 0;
      if (splash > 0) items.push(stroke(rectSegs(r.x, r.y - splash, r.w, splash), 'hair'));
    }

    // The wall itself over everything: ceiling and ends hairline-thin, the floor line heavy.
    items.push(stroke(rectSegs(0, 0, L, H), 'outline'));
    items.push(stroke(lineSegs(-100, H, L + 100, H), 'heavy'));
    // Lengths: along the floor, and the room's height on the left (Jossi's 2 250).
    items.push(...dimension({ x: 0, y: H }, { x: L, y: H }, -1, 7, scale));
    items.push(...dimension({ x: 0, y: H }, { x: 0, y: 0 }, 1, 6, scale));
    if (lower && lower.heightMM > 0 && lower.heightMM < H) {
      items.push(...dimension({ x: 0, y: H }, { x: 0, y: H - lower.heightMM }, 1, 2.5, scale));
    }
    if (!wall) items.push(hidden(rectSegs(0, 0, L, H)));

    return {
      letter: String.fromCharCode(65 + idx),
      facing: wallFacing(page.start, page.end, roomPtsW),
      lengthMM: L,
      heightMM: H,
      items,
      bounds: itemsBounds(items, scale) ??{ x: 0, y: 0, w: L, h: H },
    };
  });
}

/** A note outside the wall's right edge with a line to what it names (Jossi's "ceramic tile"). */
function leader(L: number, y: number, label: string, scale: number): DItem[] {
  const x0 = L - 150, x1 = L + 4 * scale;
  return [
    stroke(lineSegs(x0, y, x1, y), 'hair'),
    { k: 'text', x: x1 + 1 * scale, y, text: label, size: 1.8, anchor: 'start', color: INK.ink },
  ];
}
