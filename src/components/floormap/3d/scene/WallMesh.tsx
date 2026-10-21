/**
 * WallMesh - Renders a wall as 3D geometry
 *
 * The wall is drawn as solid pieces around its openings (doors full height,
 * windows above the sill), with each long face in the wall colour of the room
 * on that side.
 */

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { FloorMapShape } from '../../types';
import { getWallGeometry } from '../utils/geometryBuilder';
import type { WallRenderData } from '../utils/sceneModel';
import { wasDrag } from './clickSlop';
import { CUT_HEIGHT_MM } from '../utils/cutaway';
import { isGlassWall } from '../../utils/wallGlass';

interface WallMeshProps {
  wall: FloorMapShape;
  renderData?: WallRenderData;
  isSelected?: boolean;
  /** Drawn as a low stub: it stands between the camera and what it looks at. */
  cut?: boolean;
  onClick?: () => void;
  onDoubleClick?: () => void;
}

const EDGE_COLOR = '#d9d5cf';
const SELECTED_COLOR = '#64B5F6';
const NICHE_SHADE = '#cfcac2';

export function WallMesh({ wall, renderData, isSelected, cut, onClick, onDoubleClick }: WallMeshProps) {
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
  // Four material sets: each face either in its band colour (below the band
  // top) or its paint colour. A piece that straddles a band top is split.
  const materials = useMemo(() => {
    const make = (color: string) =>
      new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0 });
    if (isSelected) {
      // Welded walls overlap at corners: one wall's end face lies in the other's
      // long face, and coplanar faces flicker as the camera moves. Pulled toward
      // the camera, the selected wall wins every tie.
      const selected = new THREE.MeshStandardMaterial({
        color: SELECTED_COLOR,
        roughness: 0.85,
        metalness: 0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -4,
      });
      const all = [selected, selected, selected, selected, selected, selected];
      return { upper: all, frontLow: all, backLow: all, bothLow: all, nicheFront: all, nicheBack: all };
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
      return { upper: all, frontLow: all, backLow: all, bothLow: all, nicheFront: all, nicheBack: all };
    }
    const edge = make(EDGE_COLOR);
    // Box face +x is the wall's end, −x its start.
    const end = endCap ? make(endCap) : edge;
    const start = startCap ? make(startCap) : edge;
    const front = make(frontColor ?? '#f3f1ed');
    const back = make(backColor ?? '#f3f1ed');
    const frontLow = frontBand ? make(frontBand.color) : front;
    const backLow = backBand ? make(backBand.color) : back;
    // A niche's back face sits in its own shadow: a shade under the edge tone.
    const recess = make(NICHE_SHADE);
    return {
      upper: [end, start, edge, edge, front, back],
      frontLow: [end, start, edge, edge, frontLow, back],
      backLow: [end, start, edge, edge, front, backLow],
      bothLow: [end, start, edge, edge, frontLow, backLow],
      nicheFront: [recess, recess, recess, recess, recess, back],
      nicheBack: [recess, recess, recess, recess, front, recess],
    };
  }, [frontColor, backColor, frontBand, backBand, startCap, endCap, isSelected, glass]);

  useEffect(
    () => () => new Set(Object.values(materials).flat()).forEach((m) => m.dispose()),
    [materials]
  );

  if (!geometry) return null;
  const { length, height, thickness, centerX, centerZ, angle } = geometry;
  const solid = renderData?.pieces ?? [{ start: 0, end: length, bottom: 0, top: height }];
  const basePieces = cut
    ? solid.filter((p) => p.bottom < CUT_HEIGHT_MM).map((p) => ({ ...p, top: Math.min(p.top, CUT_HEIGHT_MM) }))
    : solid;
  const splits = [frontBand?.top, backBand?.top].filter((v): v is number => typeof v === 'number');
  const pieces = basePieces.flatMap((piece) => {
    const cuts = [...new Set(splits.filter((v) => v > piece.bottom && v < piece.top))].sort((a, b) => a - b);
    const edges = [piece.bottom, ...cuts, piece.top];
    return edges.slice(0, -1).map((bottom, i) => ({ ...piece, bottom, top: edges[i + 1] }));
  });
  const materialFor = (piece: { bottom: number; top: number; offset?: number }) => {
    // The piece behind a niche: pushed back from the face the niche opens on.
    if (piece.offset) return piece.offset < 0 ? materials.nicheFront : materials.nicheBack;
    const mid = (piece.bottom + piece.top) / 2;
    const f = !!frontBand && mid < frontBand.top;
    const b = !!backBand && mid < backBand.top;
    return f && b ? materials.bothLow : f ? materials.frontLow : b ? materials.backLow : materials.upper;
  };

  return (
    <group
      position={[centerX, 0, centerZ]}
      rotation={[0, -angle, 0]}
      userData={{ wallId: wall.id }}
      onClick={(e) => {
        e.stopPropagation();
        if (!wasDrag(e)) onClick?.();
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        e.nativeEvent.preventDefault();
        onDoubleClick?.();
      }}
    >
      {pieces.map((piece) => (
        <mesh
          key={`${piece.start}-${piece.bottom}`}
          position={[(piece.start + piece.end) / 2 - length / 2, (piece.bottom + piece.top) / 2, piece.offset ?? 0]}
          material={materialFor(piece)}
          castShadow={!glass}
          receiveShadow={!glass}
        >
          <boxGeometry args={[piece.end - piece.start, piece.top - piece.bottom, piece.thickness ?? thickness]} />
          {glass && !isSelected && <GlassEdges width={piece.end - piece.start} height={piece.top - piece.bottom} depth={piece.thickness ?? thickness} />}
        </mesh>
      ))}
    </group>
  );
}

/** The pane's frame as hairlines, so the glass reads as a pane and not as a missing wall. */
function GlassEdges({ width, height, depth }: { width: number; height: number; depth: number }) {
  const geometry = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(width, height, depth)), [width, height, depth]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <lineSegments geometry={geometry} raycast={() => null}>
      <lineBasicMaterial color="#7f9396" />
    </lineSegments>
  );
}
