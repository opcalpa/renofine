/**
 * Draws the room's free objects in the wall view (see freeObjects.ts): the
 * kitchen island in front of the wall units, the free-standing bath. Their
 * own drawing when they face the view, a plain box when their side does.
 * Not dragged here — they are not on this wall — but a click selects and a
 * double-click opens Objektdetaljer, as in the plan.
 *
 * A ceiling object (lamp, downlight, spot track) hangs from the ceiling line
 * with its own symbol, a short cover stroke on the ceiling and, for a
 * pendant, the rod down to it.
 */

import { Group, Line, Rect } from 'react-konva';
import { getObjectDef, objectGrammarContext, objectTint } from '../editor/objects/objectModel';
import { objectSize } from '../editor/objects/objectSize';
import { GrammarShape, elevationPrims } from '../objectLibrary/grammar';
import { OBJECT_STYLE } from '../objectLibrary/grammar/objectStyle';
import { trackSpots } from '../editor/objects/trackSpots';
import { puckHeads, spotHeads } from '../objectLibrary/grammar/lightRules';
import type { FreeObjectInView } from './freeObjects';
import { isStairSpec } from '../objectLibrary/grammar/stairRules';
import { aboveCeiling, stairViewPrims } from './stairView';
import type { Prim } from '../objectLibrary/grammar/types';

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
  /** The ceiling over the floor, mm: what of a stair rises past it is drawn dashed. */
  ceilingMM?: number;
}

export function ElevationFreeObjects({ objects, wallX, floorY, scale, zoom, selectedId, onSelect, onOpen, ceilingMM }: Props) {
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
            {o.ceiling && (
              <>
                {/* The cover on the ceiling, and the rod a pendant hangs on. */}
                <Line points={[w / 2 - Math.min(w, 80 * scale) / 2, -o.ceiling.pendantMM * scale, w / 2 + Math.min(w, 80 * scale) / 2, -o.ceiling.pendantMM * scale]} stroke={OBJECT_STYLE.ink} strokeWidth={2 * scale} listening={false} />
                {o.ceiling.pendantMM > 0 && (
                  <Line points={[w / 2, -o.ceiling.pendantMM * scale, w / 2, 0]} stroke={OBJECT_STYLE.ink} strokeWidth={OBJECT_STYLE.linePx.hair / zoom} listening={false} />
                )}
              </>
            )}
            {/* A ceiling light keeps its hairline drawing here; its grammar is the plan's and 3D's. */}
            {o.ceiling && def && (!def.grammar || def.grammar.kind === 'light') ? (
              <CeilingDrawing kind={def.id} w={w} h={h} scale={scale} zoom={zoom} spots={o.shape.metadata?.spots} />
            ) : def?.grammar && isStairSpec(def.grammar) ? (
              <StairInView
                prims={stairViewPrims(def.grammar, { w: o.widthMM, h: o.heightMM }, {
                  faceOn: o.faceOn,
                  climbsRight: o.backRight,
                  axes: o.axes,
                  // The stair's own size, also after it was dragged shorter: the steps follow the run.
                  plan: { w: objectSize(o.shape)?.width ?? def.dimensions.width, d: objectSize(o.shape)?.depth ?? def.dimensions.depth },
                  turn: objectGrammarContext(o.shape).turn,
                })}
                o={o}
                x={def.grammar.form === 'l' || def.grammar.form === 'u' ? o.startMM * scale : 0}
                ceilingMM={ceilingMM}
                scale={scale}
                zoom={zoom}
              />
            ) : def?.grammar && o.faceOn ? (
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

/**
 * A stair in the wall view, cut at the wall's ends (a stair reaching past them, through a wall, is
 * not drawn beside the wall). A storey taller than the room goes on up through the slab: what rises
 * past the ceiling is drawn dashed, as the plan draws the flight above the cut (våg 4: 2 700 under 2 400).
 */
function StairInView({ prims, o, x, ceilingMM, scale, zoom }: { prims: Prim[]; o: FreeObjectInView; x: number; ceilingMM?: number; scale: number; zoom: number }) {
  const w = o.widthMM * scale;
  const h = o.heightMM * scale;
  // The ceiling in the stair's own frame (its top is y = 0, the floor y = h).
  const ceilY = ceilingMM === undefined ? -Infinity : h - (ceilingMM - o.bottomMM) * scale;
  const above = ceilY > 0;
  const shape = (p: Prim[]) => (
    <GrammarShape prims={p} unitsPerMm={scale} screenPxPerMm={scale * zoom} w={o.widthMM} h={o.heightMM} x={x} color={objectTint(o.shape)} seed={o.shape.id} />
  );
  return (
    <Group clipX={0} clipY={-h} clipWidth={w} clipHeight={3 * h}>
      {above ? (
        <>
          <Group name="stair-below-ceiling" clipX={-w} clipY={ceilY} clipWidth={3 * w} clipHeight={2 * h}>{shape(prims)}</Group>
          <Group name="stair-above-ceiling" clipX={-w} clipY={-h} clipWidth={3 * w} clipHeight={ceilY + h}>{shape(aboveCeiling(prims))}</Group>
        </>
      ) : (
        shape(prims)
      )}
    </Group>
  );
}

/**
 * A ceiling object in the wall view, drawn in the plan's own hairlines rather
 * than a stretched icon (a 1 200 × 150 track stretched an 80 × 80 icon into
 * black blocks): the track with a spot every 400 mm, a downlight as a short
 * notch under the ceiling, a lamp as its shade under a cover.
 */
function CeilingDrawing({ kind, w, h, scale, zoom, spots: setSpots }: { kind: string; w: number; h: number; scale: number; zoom: number; spots?: unknown }) {
  const ink = OBJECT_STYLE.ink;
  const hair = OBJECT_STYLE.linePx.hair / zoom;
  const line = OBJECT_STYLE.linePx.outline / zoom;
  const shade = (cx: number, top: number, topW: number, botW: number, height: number, key?: number) => (
    <Line
      key={key}
      points={[cx - topW / 2, top, cx + topW / 2, top, cx + botW / 2, top + height, cx - botW / 2, top + height]}
      closed
      fill={OBJECT_STYLE.paper}
      stroke={ink}
      strokeWidth={line}
      listening={false}
    />
  );
  if (kind === 'spot_track') {
    const rail = Math.min(h, 35 * scale);
    const spots = trackSpots(w / scale, setSpots);
    const step = w / spots;
    return (
      <>
        <Rect width={w} height={rail} fill={OBJECT_STYLE.paper} stroke={ink} strokeWidth={line} listening={false} />
        {Array.from({ length: spots }, (_, i) => {
          const cx = step * (i + 0.5);
          return (
            <Group key={i} listening={false}>
              <Line points={[cx, rail, cx, rail + (h - rail) * 0.3]} stroke={ink} strokeWidth={hair} />
              {shade(cx, rail + (h - rail) * 0.3, 40 * scale, 70 * scale, (h - rail) * 0.7)}
            </Group>
          );
        })}
      </>
    );
  }
  if (kind === 'downlight') {
    // Recessed: only its ring shows under the ceiling.
    return <Rect x={0} y={0} width={w} height={Math.min(h, 15 * scale)} fill={OBJECT_STYLE.paper} stroke={ink} strokeWidth={line} listening={false} />;
  }
  if (kind === 'spotlight' && spotHeads(typeof setSpots === 'number' ? setSpots : undefined) > 1) {
    // A puck from the side: its plate under the ceiling, the heads in a row under it.
    const plate = Math.min(h * 0.25, 30 * scale);
    const { heads, headR } = puckHeads(spotHeads(setSpots as number));
    const xs = [...new Set(heads.map((p) => Math.round(p.x * 1000) / 1000))];
    const r = w / 2;
    return (
      <>
        <Rect width={w} height={plate} fill={OBJECT_STYLE.paper} stroke={ink} strokeWidth={line} listening={false} />
        {xs.map((x) => (
          <Rect key={x} x={r + x * r - r * headR} y={plate} width={2 * r * headR} height={h - plate} fill={OBJECT_STYLE.paper} stroke={ink} strokeWidth={line} listening={false} />
        ))}
      </>
    );
  }
  // A ceiling lamp or a spot: a cover on the ceiling, a short stem, its shade.
  const cover = Math.min(h * 0.15, 20 * scale);
  const stem = h * 0.15;
  return (
    <>
      <Rect x={w * 0.35} width={w * 0.3} height={cover} fill={OBJECT_STYLE.paper} stroke={ink} strokeWidth={line} listening={false} />
      <Line points={[w / 2, cover, w / 2, cover + stem]} stroke={ink} strokeWidth={hair} listening={false} />
      {shade(w / 2, cover + stem, w * 0.45, w, h - cover - stem)}
    </>
  );
}
