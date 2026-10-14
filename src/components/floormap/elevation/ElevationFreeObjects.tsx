/**
 * Draws the room's free objects in the wall view (see freeObjects.ts): the
 * kitchen island in front of the wall units, the free-standing bath. Their
 * own drawing when they face the view, a plain box when their side does.
 * Not dragged here — they are not on this wall — but a click selects and a
 * double-click opens Objektdetaljer, as in the plan.
 */

import { Group, Rect } from 'react-konva';
import { getObjectDef, objectGrammarContext, objectTint } from '../editor/objects/objectModel';
import { GrammarShape, elevationPrims } from '../objectLibrary/grammar';
import { OBJECT_STYLE } from '../objectLibrary/grammar/objectStyle';
import type { FreeObjectInView } from './freeObjects';

interface Props {
  objects: FreeObjectInView[];
  /** Left edge of the wall face (px) and the floor line (px). */
  wallX: number;
  floorY: number;
  /** px per mm on the stage, before zoom. */
  scale: number;
  zoom: number;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onOpen: (id: string) => void;
}

export function ElevationFreeObjects({ objects, wallX, floorY, scale, zoom, selectedId, onSelect, onOpen }: Props) {
  return (
    <Group name="elevation-free-objects">
      {objects.map((o) => {
        const def = getObjectDef(o.shape);
        const x = wallX + o.leftMM * scale;
        const y = floorY - (o.bottomMM + o.heightMM) * scale;
        const w = o.widthMM * scale;
        const h = o.heightMM * scale;
        const selected = selectedId === o.shape.id;
        return (
          <Group
            key={o.shape.id}
            name={`elev-free-${o.shape.id}`}
            x={x}
            y={y}
            onClick={(e) => {
              e.cancelBubble = true;
              onSelect(o.shape.id);
            }}
            onDblClick={(e) => {
              e.cancelBubble = true;
              onOpen(o.shape.id);
            }}
          >
            {/* Hit area only: the drawing's own fills hide what it should (a cabinet), a table stays open underneath. */}
            <Rect width={w} height={h} fill="rgba(0,0,0,0.001)" stroke={selected ? '#2563eb' : undefined} strokeWidth={1.5 / zoom} />
            {def?.grammar && o.faceOn ? (
              <GrammarShape
                prims={elevationPrims(def.grammar, { w: o.widthMM, d: o.heightMM }, { ...objectGrammarContext(o.shape), bottomMM: o.bottomMM })}
                unitsPerMm={scale}
                screenPxPerMm={scale * zoom}
                w={o.widthMM}
                h={o.heightMM}
                color={objectTint(o.shape)}
                seed={o.shape.id}
              />
            ) : (
              <Rect
                width={w}
                height={h}
                fill={OBJECT_STYLE.tone}
                stroke={OBJECT_STYLE.ink}
                strokeWidth={OBJECT_STYLE.linePx.outline / zoom}
                listening={false}
              />
            )}
          </Group>
        );
      })}
    </Group>
  );
}
