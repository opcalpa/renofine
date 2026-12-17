/**
 * WallMesh - Renders a wall as 3D geometry
 *
 * The wall is drawn as solid pieces around its openings (doors full height,
 * windows above the sill), with each long face in the wall colour of the room
 * on that side.
 */

import { useEffect, useMemo, useRef } from 'react';
import { Line } from '@react-three/drei';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import type { FloorMapShape } from '../../types';
import { getWallGeometry } from '../utils/geometryBuilder';
import type { WallRenderData, WallRun } from '../utils/sceneModel';
import { wasDrag } from './clickSlop';
import { CUT_HEIGHT_MM } from '../utils/cutaway';
import { isGlassWall } from '../../utils/wallGlass';
import { bendSurfaces, toLocal, type WallBend } from '../utils/wallBends';
import { DEMOLISH_INK_3D, ghostMaterial } from '../utils/phase3d';
import { hasShapedTop, heightAlong, topEdge, wallTopOf } from '../../editor/geometry/wallTop';

interface WallMeshProps {
  wall: FloorMapShape;
  renderData?: WallRenderData;
  isSelected?: boolean;
  /** Drawn as a low stub: it stands between the camera and what it looks at. */
  cut?: boolean;
  /** Fasning shown and the wall is torn out: a see-through ghost with its edges inked. */
  demolish?: boolean;
  /** Visa bara rummet: the stretch drawn, as parts of the length; the rest is the room's neighbours'. */
  span?: { from: number; to: number };
  /** The face the click landed on (front is the wall's local +z, the plan's normal side) and where along it, 0–1. */
  onClick?: (side: 'front' | 'back', t: number, adding: boolean) => void;
  /** A double-click, on which face and where along it: Väggdetaljer opens there (dom 9 dec D8). */
  onDoubleClick?: (side: 'front' | 'back', t: number) => void;
  /**
   * The part of a face the click picked (dom 9 dec D2): only that part is toned, and the whole wall gets a hairline
   * outline. Without it a selected wall is toned all over, as before.
   */
  face?: { side: 'front' | 'back'; from: number; to: number } | null;
  /** A right-click: the face, where along it, the spot in the scene and on the screen. */
  onContextMenu?: (side: 'front' | 'back', t: number, at: THREE.Vector3, clientX: number, clientY: number) => void;
  /** The pointer came over the wall's top, or left it (hover shows the top with its height). */
  onTopHover?: (over: boolean) => void;
  /** The pointer over a face, where along it, and whether Cmd/Ctrl is held: a door or window about to be set in. */
  onFaceMove?: (side: 'front' | 'back', t: number, free: boolean) => void;
  onFaceOut?: () => void;
}

/** The pointer this close under the top is on the top, mm. */
const TOP_HOVER_MM = 200;

/** The face and the place along the wall (0 at its start) under a pointer event. */
function faceAt(e: ThreeEvent<MouseEvent>, length: number): { side: 'front' | 'back'; t: number } {
  const local = e.eventObject.worldToLocal(e.point.clone());
  return { side: local.z >= 0 ? 'front' : 'back', t: length ? Math.max(0, Math.min(1, local.x / length + 0.5)) : 0.5 };
}

const EDGE_COLOR = '#d9d5cf';
/** Below the wall's top by at least this, a band has a top edge to draw (mm). */
const BAND_EDGE_MM = 8;
/** A band colour a shade darker, for its edge. */
const shade = (hex: string) => {
  const c = new THREE.Color(hex);
  c.multiplyScalar(0.72);
  return `#${c.getHexString()}`;
};

type Look = Pick<WallRun, 'frontBand' | 'backBand'> & { frontColor?: string; backColor?: string };
const SELECTED_COLOR = '#64B5F6';
const tone = (color: string) => `#${new THREE.Color(color).lerp(new THREE.Color(SELECTED_COLOR), 0.35).getHexString()}`;
const NICHE_SHADE = '#cfcac2';

export function WallMesh({ wall, renderData, isSelected, face = null, cut, demolish = false, span, onClick, onDoubleClick, onContextMenu, onTopHover, onFaceMove, onFaceOut }: WallMeshProps) {
  const overTop = useRef(false);
  const geometry = useMemo(() => getWallGeometry(wall), [wall]);
  const frontColor = renderData?.frontColor;
  const backColor = renderData?.backColor;
  const startCap = renderData?.startCap;
  const endCap = renderData?.endCap;

  // BoxGeometry face order: +x, -x, +y, -y, +z, -z. Local +z is the wall's
  // normal side (rotation [0, -angle, 0] maps it to plan (-uy, ux)).
  const glass = isGlassWall(wall);
  // Glass carries no paint or tile band: the pane is the same on both sides.
  const frontBand = glass ? undefined : renderData?.frontBand;
  const backBand = glass ? undefined : renderData?.backBand;
  // A face two rooms share: the wall in stretches, each in its rooms' finish.
  const runs = glass ? undefined : renderData?.runs;
  // Four material sets: each face either in its band colour (below the band
  // top) or its paint colour. A piece that straddles a band top is split.
  const materials = useMemo(() => {
    // A selected wall keeps its paint, tinted toward the selection blue: picking a colour for it in 3D
    // shows the colour at once (Carl 30 nov). Welded walls overlap at corners and coplanar faces flicker
    // as the camera moves; pulled toward the camera, the selected wall wins every tie.
    // With a face picked, only that part is toned (dom 9 dec D2): the rest keeps its own colour.
    const toneAll = isSelected && !face;
    const make = (color: string) =>
      new THREE.MeshStandardMaterial({
        color: toneAll ? tone(color) : color,
        roughness: 0.85,
        metalness: 0,
        ...(isSelected ? { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 } : {}),
        ...ghostMaterial(demolish),
      });
    if (isSelected && glass) {
      const selected = make(SELECTED_COLOR);
      const all = [selected, selected, selected, selected, selected, selected];
      return { upper: all, frontLow: all, backLow: all, bothLow: all, nicheFront: all, nicheBack: all, runs: undefined };
    }
    if (glass) {
      const pane = new THREE.MeshPhysicalMaterial({
        color: '#dfeef0',
        roughness: 0.05,
        metalness: 0,
        transmission: 0,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const all = [pane, pane, pane, pane, pane, pane];
      return { upper: all, frontLow: all, backLow: all, bothLow: all, nicheFront: all, nicheBack: all, runs: undefined };
    }
    const edge = make(EDGE_COLOR);
    // Box face +x is the wall's end, −x its start.
    const end = endCap ? make(endCap) : edge;
    const start = startCap ? make(startCap) : edge;
    // A niche's back face sits in its own shadow: a shade under the edge tone.
    const recess = make(NICHE_SHADE);
    const setOf = (look: Look) => {
      const front = make(look.frontColor ?? '#f3f1ed');
      const back = make(look.backColor ?? '#f3f1ed');
      const frontLow = look.frontBand ? make(look.frontBand.color) : front;
      const backLow = look.backBand ? make(look.backBand.color) : back;
      return {
        upper: [end, start, edge, edge, front, back],
        frontLow: [end, start, edge, edge, frontLow, back],
        backLow: [end, start, edge, edge, front, backLow],
        bothLow: [end, start, edge, edge, frontLow, backLow],
        nicheFront: [recess, recess, recess, recess, recess, back],
        nicheBack: [recess, recess, recess, recess, front, recess],
      };
    };
    return { ...setOf({ frontColor, backColor, frontBand, backBand }), runs: runs?.map(setOf) };
  }, [frontColor, backColor, frontBand, backBand, runs, startCap, endCap, isSelected, !!face, glass, demolish]); // eslint-disable-line react-hooks/exhaustive-deps

  // The picked face's part in the selection's tone: one toned copy per material, made when first asked for.
  const toned = useMemo(() => new Map<THREE.Material, THREE.Material>(), [materials]); // eslint-disable-line react-hooks/exhaustive-deps -- a fresh map for each set of materials
  useEffect(() => () => toned.forEach((m) => m.dispose()), [toned]);
  const tonedOf = (m: THREE.Material): THREE.Material => {
    let c = toned.get(m);
    if (!c) {
      c = m.clone();
      if (c instanceof THREE.MeshStandardMaterial) c.color = new THREE.Color(tone(`#${c.color.getHexString()}`));
      toned.set(m, c);
    }
    return c;
  };

  useEffect(
    () => () =>
      new Set([materials, ...(materials.runs ?? [])].flatMap((set) => [set.upper, set.frontLow, set.backLow, set.bothLow, set.nicheFront, set.nicheBack].flat())).forEach((m) => m.dispose()),
    [materials]
  );

  if (!geometry) return null;
  const { length, height, thickness, centerX, centerZ, angle } = geometry;
  // A sloping or rounded top (beslut 3 dec): each piece is cut to the top's line.
  const edge = !glass && hasShapedTop(wall) ? topEdge(wallTopOf(wall), length) : null;
  const solid = renderData?.pieces ?? [{ start: 0, end: length, bottom: 0, top: height }];
  const basePieces = cut
    ? solid.filter((p) => p.bottom < CUT_HEIGHT_MM).map((p) => ({ ...p, top: Math.min(p.top, CUT_HEIGHT_MM) }))
    : solid;
  const splits = [frontBand?.top, backBand?.top, ...(runs ?? []).flatMap((r) => [r.frontBand?.top, r.backBand?.top])].filter((v): v is number => typeof v === 'number');
  // Where a face's room changes, the pieces are cut along the wall too (in the box's frame: 0 at the wall's start).
  const faceSpan = isSelected && face && !glass ? { start: face.from * length, end: face.to * length } : null;
  const runCuts = [...(runs ?? []).slice(1).map((r) => r.start), ...(faceSpan ? [faceSpan.start, faceSpan.end] : [])];
  // A rounded corner's bend stands full height (cut down like the rest), split at the band tops as the pieces are.
  const bendTop = cut ? Math.min(height, CUT_HEIGHT_MM) : height;
  const bendEdges = [0, ...[...new Set(splits.filter((v) => v > 0 && v < bendTop))].sort((a, b) => a - b), bendTop];
  const bendSpans = bendEdges.slice(0, -1).map((bottom, i) => ({ bottom, top: bendEdges[i + 1] }));
  const frame = { centre: { x: centerX, y: centerZ }, u: { x: Math.cos(angle), y: Math.sin(angle) } };
  // Visa bara rummet: only the stretch along the room is built, so the rest neither shows nor catches a click.
  const lo = (span?.from ?? 0) * length;
  const hi = (span?.to ?? 1) * length;
  const inSpan = <P extends { start: number; end: number }>(list: P[]) =>
    span ? list.map((p) => ({ ...p, start: Math.max(p.start, lo), end: Math.min(p.end, hi) })).filter((p) => p.end - p.start > 1) : list;
  const pieces = inSpan(basePieces)
    .flatMap((piece) => {
      const along = runCuts.filter((v) => v > piece.start && v < piece.end);
      const xs = [piece.start, ...along, piece.end];
      return xs.slice(0, -1).map((start, i) => ({ ...piece, start, end: xs[i + 1] }));
    })
    .flatMap((piece) => {
      const cuts = [...new Set(splits.filter((v) => v > piece.bottom && v < piece.top))].sort((a, b) => a - b);
      const edges = [piece.bottom, ...cuts, piece.top];
      return edges.slice(0, -1).map((bottom, i) => ({ ...piece, bottom, top: edges[i + 1] }));
    });
  const materialFor = (piece: { start?: number; end?: number; bottom: number; top: number; offset?: number }) => {
    const i = runs && piece.start !== undefined && piece.end !== undefined ? runs.findIndex((r) => (piece.start! + piece.end!) / 2 < r.end) : -1;
    const set = i >= 0 && materials.runs ? materials.runs[i] : materials;
    const look = i >= 0 && runs ? runs[i] : { frontBand, backBand };
    // The piece behind a niche: pushed back from the face the niche opens on.
    if (piece.offset) return piece.offset < 0 ? set.nicheFront : set.nicheBack;
    const mid = (piece.bottom + piece.top) / 2;
    const f = !!look.frontBand && mid < look.frontBand.top;
    const b = !!look.backBand && mid < look.backBand.top;
    const m = f && b ? set.bothLow : f ? set.frontLow : b ? set.backLow : set.upper;
    if (!faceSpan || !face || piece.start === undefined || piece.end === undefined) return m;
    const centre = (piece.start + piece.end) / 2;
    if (centre < faceSpan.start || centre > faceSpan.end) return m;
    const faceIndex = face.side === 'front' ? 4 : 5;
    return m.map((x, k) => (k === faceIndex ? tonedOf(x) : x));
  };

  const visibleTop = cut ? Math.min(height, CUT_HEIGHT_MM) : height;
  const bandEdges = (runs ?? [{ start: 0, end: length, frontBand, backBand }]).flatMap((r) =>
    (['front', 'back'] as const).flatMap((side) => {
      const band = side === 'front' ? r.frontBand : r.backBand;
      if (!band || band.top >= visibleTop - BAND_EDGE_MM) return [];
      // Only where the wall stands at that height: not across a door or a window.
      return inSpan(basePieces)
        .filter((p) => !p.offset && p.bottom <= band.top && p.top >= band.top + BAND_EDGE_MM)
        .map((p) => ({ start: Math.max(p.start, r.start), end: Math.min(p.end, r.end) }))
        .filter((x) => x.end - x.start > 1)
        .map((x) => ({ side, ...x, top: band.top, joint: band.joint, color: shade(band.color) }));
    })
  );
  return (
    <group
      position={[centerX, 0, centerZ]}
      rotation={[0, -angle, 0]}
      userData={{ wallId: wall.id }}
      // A wall in front catches the press as it catches the click: a cabinet behind it is not grabbed
      // and dragged (våg 4). The camera's own drag listens on the canvas and still turns.
      onPointerDown={(e) => e.stopPropagation()}
      onPointerMove={onTopHover || onFaceMove ? (e) => {
        if (onFaceMove) {
          const f = faceAt(e, length);
          onFaceMove(f.side, f.t, e.nativeEvent.metaKey || e.nativeEvent.ctrlKey);
        }
        if (!onTopHover) return;
        const local = e.eventObject.worldToLocal(e.point.clone());
        const topY = edge ? heightAlong(edge, local.x + length / 2) : height;
        const over = !cut && local.y > topY - TOP_HOVER_MM;
        if (over !== overTop.current) {
          overTop.current = over;
          onTopHover(over);
        }
      } : undefined}
      onPointerOut={onTopHover || onFaceOut ? () => {
        onFaceOut?.();
        if (!onTopHover) return;
        if (overTop.current) onTopHover(false);
        overTop.current = false;
      } : undefined}
      onClick={(e) => {
        e.stopPropagation();
        if (wasDrag(e)) return;
        const f = faceAt(e, length);
        onClick?.(f.side, f.t, e.nativeEvent.shiftKey);
      }}
      // Väggdetaljer, on the face double-clicked (dom 9 dec D8): prevented, so the camera does not also centre.
      onDoubleClick={(e) => {
        e.stopPropagation();
        if (!onDoubleClick || wasDrag(e)) return;
        e.nativeEvent.preventDefault();
        const f = faceAt(e, length);
        onDoubleClick(f.side, f.t);
      }}
      onContextMenu={(e) => {
        if (!onContextMenu) return;
        e.stopPropagation();
        e.nativeEvent.preventDefault();
        const f = faceAt(e, length);
        onContextMenu(f.side, f.t, e.point.clone(), e.nativeEvent.clientX, e.nativeEvent.clientY);
      }}
    >
      {pieces.map((piece) => edge && piece.top > Math.min(...edge.map((p) => p[1])) ? (
        <ProfiledPiece
          key={`${piece.start}-${piece.end}-${piece.bottom}`}
          piece={piece}
          edge={edge}
          length={length}
          depth={piece.thickness ?? thickness}
          materials={materialFor(piece)}
          shadows={!demolish}
        />
      ) : (
        <mesh
          key={`${piece.start}-${piece.end}-${piece.bottom}`}
          position={[(piece.start + piece.end) / 2 - length / 2, (piece.bottom + piece.top) / 2, piece.offset ?? 0]}
          material={materialFor(piece)}
          castShadow={!glass && !demolish}
          receiveShadow={!glass}
        >
          <boxGeometry args={[piece.end - piece.start, piece.top - piece.bottom, piece.thickness ?? thickness]} />
          {glass && !isSelected && <GlassEdges width={piece.end - piece.start} height={piece.top - piece.bottom} depth={piece.thickness ?? thickness} />}
          {demolish && !glass && <GlassEdges width={piece.end - piece.start} height={piece.top - piece.bottom} depth={piece.thickness ?? thickness} color={DEMOLISH_INK_3D} dashed />}
        </mesh>
      ))}
      {/* The band's joints and top edge as hairlines, as the wall view draws them: a near-white glaze still reads in 3D (blind review 27 okt). */}
      {(!isSelected || !!faceSpan) && bandEdges.map((e) => <BandJoints key={`band-${e.side}-${e.start}`} {...e} x0={-length / 2} z={e.side === 'front' ? thickness / 2 + 1 : -thickness / 2 - 1} />)}
      {faceSpan && <WallOutline length={length} thickness={thickness} top={visibleTop} edge={cut ? null : edge} lo={lo} hi={hi} />}
      {renderData?.bends?.filter((bend) => (bend.end === 'start' ? lo <= 1 : hi >= length - 1)).map((bend) =>
        bendSpans.map((span) => {
          const m = materialFor(span);
          return (
            <BendMesh
              key={`bend-${bend.end}-${span.bottom}`}
              bend={bend}
              frame={frame}
              bottom={span.bottom}
              top={span.top}
              materials={[m[4], m[5], m[2]]}
              shadows={!glass && !demolish}
            />
          );
        })
      )}
    </group>
  );
}

/**
 * A piece of a wall whose top slopes or rounds: the piece's rectangle cut by the top's line, stood up through the
 * wall. Faces as the box's: the front (+z) and back (−z) in their colours, the cut edges in the edge tone.
 */
function ProfiledPiece({
  piece,
  edge,
  length,
  depth,
  materials,
  shadows,
}: {
  piece: { start: number; end: number; bottom: number; top: number; offset?: number };
  edge: [number, number][];
  length: number;
  depth: number;
  materials: THREE.Material[];
  shadows: boolean;
}) {
  const geometry = useMemo(() => {
    const xs = [piece.start, ...edge.map((p) => p[0]).filter((x) => x > piece.start && x < piece.end), piece.end];
    const shape = new THREE.Shape();
    shape.moveTo(piece.start - length / 2, piece.bottom);
    shape.lineTo(piece.end - length / 2, piece.bottom);
    for (let i = xs.length - 1; i >= 0; i--) {
      const y = Math.max(piece.bottom, Math.min(piece.top, heightAlong(edge, xs[i])));
      shape.lineTo(xs[i] - length / 2, y);
    }
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 });
    g.translate(0, 0, -depth / 2 + (piece.offset ?? 0));
    // The lid group holds the back cap (z = 0) then the front cap (z = depth), in equal halves.
    const [lids, sides] = g.groups;
    const half = lids.count / 2;
    g.clearGroups();
    g.addGroup(lids.start, half, 0);
    g.addGroup(lids.start + half, half, 1);
    if (sides) g.addGroup(sides.start, sides.count, 2);
    return g;
  }, [piece.start, piece.end, piece.bottom, piece.top, piece.offset, edge, length, depth]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={[materials[5], materials[4], materials[2]]} castShadow={shadows} receiveShadow />;
}

/** One wall's half of a rounded corner, between two heights: its two face arcs stood up, with caps. */
function BendMesh({
  bend,
  frame,
  bottom,
  top,
  materials,
  shadows,
}: {
  bend: WallBend;
  frame: { centre: { x: number; y: number }; u: { x: number; y: number } };
  bottom: number;
  top: number;
  materials: THREE.Material[];
  shadows: boolean;
}) {
  const geometry = useMemo(() => {
    const s = bendSurfaces(bend.front.map((p) => toLocal(p, frame)), bend.back.map((p) => toLocal(p, frame)), bottom, top);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(s.positions, 3));
    g.setIndex(s.indices);
    s.groups.forEach((gr) => g.addGroup(gr.start, gr.count, gr.materialIndex));
    g.computeVertexNormals();
    return g;
  }, [bend, frame.centre.x, frame.centre.y, frame.u.x, frame.u.y, bottom, top]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={materials} castShadow={shadows} receiveShadow={shadows} />;
}

/** A selected wall's outline as a hairline on both faces: the wall is what moves, the toned part is what is painted. */
function WallOutline({ length, thickness, top, edge, lo, hi }: { length: number; thickness: number; top: number; edge: [number, number][] | null; lo: number; hi: number }) {
  const loops = useMemo(() => {
    const topAt = (x: number) => (edge ? heightAlong(edge, x) : top);
    const inner: [number, number][] = edge ? [...edge].reverse().filter(([x]) => x > lo && x < hi) : [];
    const topLine: [number, number][] = [[hi, topAt(hi)], ...inner, [lo, topAt(lo)]];
    return [thickness / 2 + 2, -thickness / 2 - 2].map((z) =>
      [[lo, 0] as [number, number], [hi, 0] as [number, number], ...topLine, [lo, 0] as [number, number]].map(([x, y]) => [x - length / 2, Math.max(1, y), z] as [number, number, number])
    );
  }, [length, thickness, top, edge, lo, hi]);
  return (
    <>
      {loops.map((pts, i) => (
        <Line key={i} points={pts} color={SELECTED_COLOR} lineWidth={1.5} raycast={() => null} />
      ))}
    </>
  );
}

/** The pane's frame as hairlines, so the glass reads as a pane and not as a missing wall. */
function GlassEdges({ width, height, depth, color = '#7f9396', dashed = false }: { width: number; height: number; depth: number; color?: string; dashed?: boolean }) {
  const geometry = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(width, height, depth)), [width, height, depth]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <lineSegments
      geometry={geometry}
      raycast={() => null}
      // Torn out: dashed, as the plan draws what goes (long dash, short gap).
      onUpdate={(l: THREE.LineSegments) => dashed && l.computeLineDistances()}
    >
      {dashed ? <lineDashedMaterial color={color} dashSize={120} gapSize={60} /> : <lineBasicMaterial color={color} />}
    </lineSegments>
  );
}

/**
 * A band's joints on one face: the top edge, and for tiles a grid from the floor, in hairlines just off the face.
 * Joints run from the wall's start, so tiles line up across a split face.
 */
function BandJoints({ start, end, top, joint, color, x0, z }: { start: number; end: number; top: number; joint?: number; color: string; x0: number; z: number }) {
  const geometry = useMemo(() => {
    const pts: number[] = [];
    const seg = (ax: number, ay: number, bx: number, by: number) => pts.push(x0 + ax, ay, z, x0 + bx, by, z);
    seg(start, top, end, top);
    if (joint) {
      for (let y = joint; y < top - 1; y += joint) seg(start, y, end, y);
      for (let x = Math.ceil(start / joint) * joint; x < end - 1; x += joint) if (x > start + 1) seg(x, 0, x, top);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, [start, end, top, joint, x0, z]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <lineSegments geometry={geometry}>
      <lineBasicMaterial color={color} transparent opacity={0.55} />
    </lineSegments>
  );
}
