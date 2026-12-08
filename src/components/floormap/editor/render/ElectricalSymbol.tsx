/**
 * The electrician's symbols (SS-EN 60617, as SEK handbok 406 draws them):
 * a socket is a dome on the wall face with one stroke per socket, a switch
 * a small ring with a slanted arm, a light a circle with a cross reaching past
 * it, TV and data a T with its tag (as Jossi's RCP/electrical sheet draws them). They are drawn at a fixed DRAWING size (like a 1:50 sheet), not the
 * product's 80 mm face plate, which shrank to two dots. Lights also show
 * their real size, dashed overhead, except on El & tak where only the symbol
 * counts (Carl 2026-10-13: the plan shows both the lamp and the instruction).
 */

import React from 'react';
import { Shape } from 'react-konva';
import type { Context } from 'konva/lib/Context';
import type { ElectricalSpec } from '../../objectLibrary/types';
import { OBJECT_STYLE } from '../../objectLibrary/grammar/objectStyle';
import { mmToWorld } from '../core/units';
import { trackSpots } from '../objects/trackSpots';
import { PHASE_STYLE, type Phase } from '../phase';

/** The symbol's size on the drawing, in mm: 3.6 mm on a 1:50 sheet. */
export const SYMBOL_MM = 180;
/**
 * Never smaller than this on screen (F109: ~5 px at 61 %, nobody could read
 * them). An architect's symbol is a sheet size, not a product size: zoomed
 * out it keeps a readable size the way a printed symbol does.
 */
export const SYMBOL_MIN_PX = 22;

/** The symbol's size in world units at this zoom: the sheet size, or the screen floor. */
export function symbolSize(zoom?: number): number {
  const sheet = mmToWorld(SYMBOL_MM);
  return zoom && zoom > 0 ? Math.max(sheet, SYMBOL_MIN_PX / zoom) : sheet;
}
/** A light with no switch, or a switch with no light (El & tak). */
export const LONE_COLOR = '#d97706';
/** The group in hand while things are put on it: the app's primary green. */
export const CIRCUIT_STRONG = '#2F5D4E';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const OVERHEAD_LIGHTS = new Set(['lamp', 'downlight', 'spot', 'track']);

export { trackSpots };

/**
 * The area the symbol covers, in the object's own frame (world units, back
 * edge of a wall-hosted object at -d/2). Doubles as the click area, so a
 * socket is grabbed by its symbol, not by its 45 mm plate.
 */
export function electricalBox(spec: ElectricalSpec, w: number, d: number, onWall: boolean, zoom?: number): Box {
  const S = symbolSize(zoom);
  if (spec.symbol === 'track') {
    const h = Math.max(d, S * 0.5);
    return { x: -w / 2, y: -h / 2, w, h };
  }
  const side = Math.max(w, S);
  if (onWall) return { x: -side / 2, y: -d / 2, w: side, h: Math.max(d, S) };
  return { x: -side / 2, y: -side / 2, w: side, h: side };
}

type Draw = (c: CanvasRenderingContext2D, S: number, y0: number) => void;

/** A light point: circle with a cross reaching past it (Jossi's RCP sheet). */
const lightPoint = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  c.moveTo(x + r, y);
  c.arc(x, y, r, 0, Math.PI * 2);
  const k = r * 1.35;
  c.moveTo(x - k, y);
  c.lineTo(x + k, y);
  c.moveTo(x, y - k);
  c.lineTo(x, y + k);
};

/** Dome with its flat side on the wall face, one stroke per socket out into the room. */
const outlet = (n: number): Draw => (c, S, y0) => {
  const r = S * 0.28;
  c.moveTo(-r, y0);
  c.arc(0, y0, r, Math.PI, 0, true);
  c.lineTo(-r, y0);
  const xs = n === 1 ? [0] : Array.from({ length: n }, (_, i) => -r * 0.4 + (r * 0.8 * i) / (n - 1));
  for (const x of xs) {
    const top = y0 + Math.sqrt(Math.max(r * r - x * x, 0));
    c.moveTo(x, top);
    c.lineTo(x, top + S * 0.2);
  }
};

/** Small ring in front of the wall, the arm from its middle out at an angle; a dimmer adds an arrow over the arm. */
const switchSymbol = (dimmer: boolean): Draw => (c, S, y0) => {
  const r = S * 0.13;
  const cy = y0 + r * 1.2;
  c.moveTo(r, cy);
  c.arc(0, cy, r, 0, Math.PI * 2);
  const ex = S * 0.22;
  const ey = cy + S * 0.36;
  c.moveTo(0, cy);
  c.lineTo(ex, ey);
  if (dimmer) {
    // An arrow across the arm: the light is variable.
    const mx = ex * 0.6;
    const my = cy + (ey - cy) * 0.6;
    const L = S * 0.14;
    const tx = mx + L;
    const ty = my - L * 0.35;
    c.moveTo(mx - L, my + L * 0.35);
    c.lineTo(tx, ty);
    c.moveTo(tx - S * 0.07, ty - S * 0.03);
    c.lineTo(tx, ty);
    c.lineTo(tx - S * 0.05, ty + S * 0.05);
  }
};

/** Antenna or data outlet: a T against the wall, its tag beside it. */
const tee: Draw = (c, S, y0) => {
  c.moveTo(-S * 0.2, y0 + S * 0.08);
  c.lineTo(S * 0.2, y0 + S * 0.08);
  c.moveTo(0, y0 + S * 0.08);
  c.lineTo(0, y0 + S * 0.4);
};

const DRAW: Record<Exclude<ElectricalSpec['symbol'], 'track'>, (spec: ElectricalSpec) => Draw> = {
  outlet: (spec) => (spec.label === 'TV' || spec.label === 'Data' ? tee : outlet(spec.outlets ?? 1)),
  switch: () => switchSymbol(false),
  dimmer: () => switchSymbol(true),
  lamp: () => (c, S) => lightPoint(c, 0, 0, S * 0.3),
  wallLamp: () => (c, S, y0) => {
    c.moveTo(0, y0);
    c.lineTo(0, y0 + S * 0.08);
    lightPoint(c, 0, y0 + S * 0.08 + S * 0.2, S * 0.2);
  },
  downlight: () => (c, S) => lightPoint(c, 0, 0, S * 0.13),
  // Distribution board: a rectangle against the wall, split by its diagonal, the far half hatched.
  panel: () => (c, S, y0) => {
    const w = S * 0.62;
    const h = S * 0.3;
    c.rect(-w / 2, y0, w, h);
    c.moveTo(-w / 2, y0 + h);
    c.lineTo(w / 2, y0);
    for (let i = 1; i < 4; i++) {
      const f = i / 4;
      c.moveTo(-w / 2 + w * f, y0 + h);
      c.lineTo(w / 2, y0 + h * f);
    }
  },
  spot: () => (c, S) => {
    lightPoint(c, 0, 0, S * 0.13);
    c.moveTo(0, S * 0.18);
    c.lineTo(0, S * 0.42);
    c.moveTo(-S * 0.07, S * 0.33);
    c.lineTo(0, S * 0.42);
    c.lineTo(S * 0.07, S * 0.33);
  },
};

/**
 * The symbol's path, wall face at `y0` (0 for a ceiling point), `S` the symbol
 * size and `w` a track's length, in the caller's units. Shared by the plan and
 * the legend, so the legend shows exactly what the sheet draws.
 */
export function traceSymbol(c: CanvasRenderingContext2D, spec: ElectricalSpec, S: number, y0: number, w: number, widthMM: number, spots?: number) {
  if (spec.symbol === 'track') {
    c.moveTo(-w / 2, 0);
    c.lineTo(w / 2, 0);
    const n = trackSpots(widthMM, spots);
    for (let i = 0; i < n; i++) lightPoint(c, -w / 2 + (w * (i + 0.5)) / n, 0, S * 0.1);
    return;
  }
  DRAW[spec.symbol](spec)(c, S, y0);
}

export const ElectricalSymbol: React.FC<{
  spec: ElectricalSpec;
  w: number;
  d: number;
  widthMM: number;
  onWall: boolean;
  zoom: number;
  rotation: number;
  /** El & tak: the instruction only, without the lamp's real size. */
  symbolOnly: boolean;
  lone: boolean;
  ink?: string;
  /** A track's spots as set; missing = one per 400 mm. */
  spots?: number;
  /** Fasning: a point torn out is drawn dashed, a new one heavier. */
  phase?: Phase;
  /** The elcentral's group that feeds it ("3"), as the electrician writes it beside the point. */
  circuitTag?: string;
  /** The group in hand ("Koppla saker"): its points' numbers stand out. */
  circuitStrong?: boolean;
}> = ({ spec, w, d, widthMM, onWall, zoom, rotation, symbolOnly, lone, ink = OBJECT_STYLE.ink, spots, phase = 'existing', circuitTag, circuitStrong }) => {
  const S = symbolSize(zoom);
  const y0 = onWall ? -d / 2 : 0;
  const line = (OBJECT_STYLE.linePx.outline * (phase === 'new' ? PHASE_STYLE.newLineScale : 1)) / zoom;
  // Shorter than a wall's dashes: the symbol is only a few millimetres on the sheet.
  const demolishDash = phase === 'demolish' ? [3 / zoom, 2 / zoom] : null;
  const turn = ((rotation % 360) + 360) % 360;
  const box = electricalBox(spec, w, d, onWall, zoom);

  const sceneFunc = (context: Context) => {
    const c = context._context as CanvasRenderingContext2D;
    c.save();
    c.strokeStyle = ink;
    c.lineCap = 'round';

    // The fitting itself, real size and dashed: it hangs above the cut plane.
    if (!symbolOnly && OVERHEAD_LIGHTS.has(spec.symbol)) {
      c.beginPath();
      c.lineWidth = OBJECT_STYLE.linePx.hair / zoom;
      c.setLineDash(OBJECT_STYLE.hiddenDashPx.map((v) => v / zoom));
      if (spec.symbol === 'track') c.rect(-w / 2, -d / 2, w, d);
      else c.arc(0, 0, Math.max(w, d) / 2, 0, Math.PI * 2);
      c.stroke();
      c.setLineDash([]);
    }

    c.beginPath();
    c.lineWidth = line;
    // A ceiling point hangs above the cut plane: dashed, as on Jossi's sheet.
    if (demolishDash) c.setLineDash(demolishDash);
    else if (spec.symbol === 'lamp') c.setLineDash([3 / zoom, 2 / zoom]);
    traceSymbol(c, spec, S, y0, w, widthMM, spots);
    c.stroke();
    c.setLineDash([]);

    if (spec.label) {
      // Beside the cup, upright whichever wall it is on.
      c.fillStyle = ink;
      c.font = `${S * 0.24}px Inter, system-ui, sans-serif`;
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      c.save();
      c.translate(S * 0.3, y0 + S * 0.3);
      if (turn > 90 && turn <= 270) {
        c.rotate(Math.PI);
        c.textAlign = 'right';
      }
      c.fillText(spec.label, 0, 0);
      c.restore();
    }

    if (circuitTag) {
      // Upper left of the symbol, upright whichever wall it is on; the lone dot keeps the upper right.
      c.save();
      c.translate(box.x + S * 0.08, box.y + S * 0.2);
      c.rotate((-turn * Math.PI) / 180);
      c.fillStyle = circuitStrong ? CIRCUIT_STRONG : ink;
      // Never under 10 px on screen: at 64 % the plan-scale number read as part of the symbol (blind review 8 dec).
      c.font = `${circuitStrong ? 600 : 500} ${Math.max(S * 0.42, 10 / zoom)}px Inter, system-ui, sans-serif`;
      c.textAlign = 'right';
      c.textBaseline = 'middle';
      c.fillText(circuitTag, 0, 0);
      c.restore();
    }

    if (lone) {
      c.beginPath();
      c.fillStyle = LONE_COLOR;
      c.arc(box.x + box.w - 3 / zoom, box.y + 3 / zoom, 2.5 / zoom, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  };

  return <Shape sceneFunc={sceneFunc} listening={false} perfectDrawEnabled={false} />;
};
