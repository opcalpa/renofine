/**
 * The dashed arc from a switch to each light it turns on, as the electrician's
 * sheet draws it: a gentle curve between the two symbols, so two arcs from one
 * switch never lie on top of each other or along a wall.
 */

import React from 'react';
import { Shape } from 'react-konva';
import type { FloorMapShape } from '../../types';
import { OBJECT_STYLE } from '../../objectLibrary/grammar/objectStyle';
import { getObjectDef, objectFootprintWorld, objectPlacement } from '../objects/objectModel';
import type { SwitchLink } from '../objects/switchLinks';
import { electricalBox } from './ElectricalSymbol';

/** The middle of an electrical object's symbol, in world coordinates. */
export function symbolCenter(shape: FloorMapShape, zoom?: number): { x: number; y: number } | null {
  const def = getObjectDef(shape);
  const fp = objectFootprintWorld(shape);
  if (!def?.electrical || !fp) return null;
  const { center, rotation } = objectPlacement(shape);
  const b = electricalBox(def.electrical, fp.w, fp.d, !!shape.wallRelative?.wallId, zoom);
  const lx = b.x + b.w / 2;
  const ly = b.y + b.h / 2;
  const a = (rotation * Math.PI) / 180;
  return { x: center.x + lx * Math.cos(a) - ly * Math.sin(a), y: center.y + lx * Math.sin(a) + ly * Math.cos(a) };
}

export const SwitchLinksLayer: React.FC<{ links: SwitchLink[]; shapes: FloorMapShape[]; zoom: number }> = ({ links, shapes, zoom }) => {
  if (links.length === 0) return null;
  const byId = new Map(shapes.map((s) => [s.id, s]));
  const arcs = links.flatMap((l) => {
    const sw = byId.get(l.switchId);
    const light = byId.get(l.lightId);
    const a = sw && symbolCenter(sw, zoom);
    const b = light && symbolCenter(light, zoom);
    return a && b ? [{ a, b, key: `${l.switchId}:${l.lightId}` }] : [];
  });
  return (
    <Shape
      listening={false}
      perfectDrawEnabled={false}
      sceneFunc={(context) => {
        const c = context._context as CanvasRenderingContext2D;
        c.save();
        c.strokeStyle = OBJECT_STYLE.hiddenInk;
        c.lineWidth = OBJECT_STYLE.linePx.hair / zoom;
        c.setLineDash([5 / zoom, 3 / zoom]);
        c.beginPath();
        for (const { a, b } of arcs) {
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2;
          // Bow to the left of the switch→light direction by a fifth of the span.
          const k = 0.2;
          c.moveTo(a.x, a.y);
          c.quadraticCurveTo(mx - (b.y - a.y) * k, my + (b.x - a.x) * k, b.x, b.y);
        }
        c.stroke();
        c.restore();
      }}
    />
  );
};
