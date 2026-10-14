/**
 * The library's contact sheet: every object drawn in plan and wall view by
 * the same grammar the planner uses, one card each, so a new object is looked
 * at before it is committed ("gör inget fult"). Built into HTML here; the
 * runner (`object-sheet.mjs`) turns it into a PNG.
 */
import { ELECTRICAL_OBJECTS } from '@/components/floormap/objectLibrary/definitions/electrical';
import { KITCHEN_OBJECTS } from '@/components/floormap/objectLibrary/definitions/kitchen';
import { PLUMBING_OBJECTS } from '@/components/floormap/objectLibrary/definitions/plumbing';
import { FURNITURE_OBJECTS } from '@/components/floormap/objectLibrary/definitions/furniture';
import { HEATING_OBJECTS } from '@/components/floormap/objectLibrary/definitions/heating';
import { BUILDING_OBJECTS } from '@/components/floormap/objectLibrary/definitions/building';
import { CUSTOM_OBJECTS } from '@/components/floormap/objectLibrary/definitions/custom';
import { elevationPrims, planPrims } from '@/components/floormap/objectLibrary/grammar/rules';
import { fillColor, primPath } from '@/components/floormap/objectLibrary/grammar/toSymbol';
import { CODE_FALLBACK, OBJECT_STYLE } from '@/components/floormap/objectLibrary/grammar/objectStyle';
import type { Prim } from '@/components/floormap/objectLibrary/grammar/types';
import type { SVGSymbol, UnifiedObjectDefinition } from '@/components/floormap/objectLibrary/types';

const ALL = [...ELECTRICAL_OBJECTS, ...KITCHEN_OBJECTS, ...PLUMBING_OBJECTS, ...FURNITURE_OBJECTS, ...HEATING_OBJECTS, ...BUILDING_OBJECTS, ...CUSTOM_OBJECTS];
const BOX_PX = 150;
/** Screen-like weights at the sheet's 2× pixel ratio. */
const PX = { outline: 1.4, hair: 0.75, hidden: 0.9 } as const;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function primsSvg(prims: Prim[], w: number, h: number): string {
  const body = prims
    .map((p) => {
      if (p.t === 'code') {
        const size = Math.min(w, h) * 0.12;
        return `<text x="${p.x}" y="${p.y}" font-size="${size}" text-anchor="middle" dominant-baseline="middle" fill="${OBJECT_STYLE.ink}" font-family="system-ui" font-weight="300">${CODE_FALLBACK[p.code]}</text>`;
      }
      const d = primPath(p);
      if (!d) return '';
      const stroke = p.line === 'hidden' ? OBJECT_STYLE.hiddenInk : OBJECT_STYLE.ink;
      const dash = p.line === 'hidden' ? ` stroke-dasharray="${OBJECT_STYLE.hiddenDashPx.join(' ')}"` : '';
      return `<path d="${d}" fill="${fillColor(p.fill) ?? 'none'}" stroke="${stroke}" stroke-width="${PX[p.line]}" vector-effect="non-scaling-stroke"${dash}/>`;
    })
    .join('');
  return frame(body, w, h);
}

function symbolSvg(symbol: SVGSymbol): string {
  const [, , w, h] = symbol.viewBox.split(/\s+/).map(Number);
  const body = symbol.paths
    .map((p) => `<path d="${p.d}" fill="${p.fill ?? 'none'}" stroke="${p.stroke ?? OBJECT_STYLE.ink}" stroke-width="${PX.outline}" vector-effect="non-scaling-stroke"/>`)
    .join('');
  return frame(body, w, h);
}

/** Fitted into the card's box with a margin; overflow stays visible so a prim outside the box shows. */
function frame(body: string, w: number, h: number): string {
  const k = BOX_PX / Math.max(w, h, 1);
  const m = Math.max(w, h) * 0.08;
  return `<svg width="${(w + 2 * m) * k}" height="${(h + 2 * m) * k}" viewBox="${-m} ${-m} ${w + 2 * m} ${h + 2 * m}" overflow="visible">${body}</svg>`;
}

function card(def: UnifiedObjectDefinition): string {
  const { width: w, depth: d, height: h } = def.dimensions;
  const bottom = def.wallBehavior.defaultElevationMM;
  const ctx = { bottomMM: bottom };
  const plan = def.grammar ? primsSvg(planPrims(def.grammar, { w, d }, ctx), w, d) : symbolSvg(def.floorPlanSymbol);
  const wall = def.grammar ? primsSvg(elevationPrims(def.grammar, { w, d: h }, ctx), w, h) : symbolSvg(def.elevationSymbol);
  const where = def.wallBehavior.attachesToWall ? (bottom ? `vägg, ${bottom} över golv` : 'golv, mot vägg') : 'fritt';
  return `<figure>
    <div class="views"><div><span>Plan</span>${plan}</div><div><span>Väggvy</span>${wall}</div></div>
    <figcaption><b>${esc(def.name)}</b><i>${esc(def.id)}</i><small>${w} × ${d} × ${h} mm · ${where}${def.grammar ? '' : ' · statisk symbol'}</small></figcaption>
  </figure>`;
}

export function contactSheet(filter?: string): { html: string; count: number } {
  const defs = ALL.filter((def) => !filter || def.id.includes(filter) || def.category === filter);
  const html = `<!doctype html><meta charset="utf-8"><style>
    body { margin: 0; padding: 24px; background: #fff; font-family: system-ui, sans-serif; color: ${OBJECT_STYLE.ink}; }
    h1 { font-weight: 400; font-size: 18px; margin: 0 0 16px; }
    main { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; }
    figure { margin: 0; border: 1px solid #e5e5e0; padding: 12px; }
    .views { display: flex; gap: 12px; align-items: flex-end; min-height: 190px; justify-content: space-around; }
    .views > div { display: flex; flex-direction: column; align-items: center; gap: 4px; }
    .views span { font-size: 10px; color: ${OBJECT_STYLE.hiddenInk}; text-transform: uppercase; letter-spacing: .06em; order: 2; }
    figcaption { display: flex; flex-direction: column; gap: 2px; margin-top: 8px; font-size: 12px; }
    figcaption i { color: ${OBJECT_STYLE.hiddenInk}; font-style: normal; font-size: 10px; }
    figcaption small { color: #555; font-size: 11px; }
  </style><h1>Objektbiblioteket · ${defs.length} objekt${filter ? ` · ${esc(filter)}` : ''}</h1><main>${defs.map(card).join('')}</main>`;
  return { html, count: defs.length };
}
