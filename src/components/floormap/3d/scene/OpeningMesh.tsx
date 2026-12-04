/**
 * OpeningMesh - Renders doors, windows and passages inside the wall cut
 *
 * The wall itself is cut by WallMesh; this draws the casing (doors, sliding
 * doors) or casing + glass (windows, balcony doors) so the hole reads as what it is.
 * Passages are a bare hole and draw nothing.
 */

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import type { ResolvedOpening } from '../utils/sceneModel';
import { wasDrag } from './clickSlop';
import { ghostMaterial } from '../utils/phase3d';

interface OpeningMeshProps {
  opening: ResolvedOpening;
  isSelected?: boolean;
  /** A press on the selected opening slides it along its wall (useOpeningMove). */
  onPointerDown?: (e: ThreeEvent<PointerEvent>) => void;
  /** A click; true when Shift was held (adds to the selection). */
  onClick?: (adding: boolean) => void;
  /** Öppningsdetaljer, as a double-click opens Detaljer in every view. */
  onDoubleClick?: () => void;
  /** Right-click: the opening's menu, the same rows as the plan's. */
  onContextMenu?: (clientX: number, clientY: number) => void;
  /** Fasning shown and the opening is torn out. */
  demolish?: boolean;
}

const FRAME = 50;
/** How far in from its edges a bare hole takes a click, mm. */
const PASSAGE_BAND = 150;
/** Wired glass (armerat): the steel mesh in the glass, drawn at 25 mm so it reads from across the room. */
const WIRE_MM = 25;

/** One square of the wire mesh, repeated over the pane. */
function wireTexture(width: number, height: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = 'rgba(200, 222, 230, 0.5)';
  g.fillRect(0, 0, 32, 32);
  g.strokeStyle = 'rgba(55, 62, 68, 1)';
  g.lineWidth = 3;
  g.strokeRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(Math.max(1, width / WIRE_MM), Math.max(1, height / WIRE_MM));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** The pane: clear, wired (the hall's inner window, Carl 30 nov) or frosted. */
function Pane({ width, height, glass }: { width: number; height: number; glass: ResolvedOpening['glass'] }) {
  const wired = glass === 'wired';
  const map = useMemo(() => (wired ? wireTexture(width, height) : null), [wired, width, height]);
  useEffect(() => () => map?.dispose(), [map]);
  return (
    <mesh>
      <boxGeometry args={[width, height, 10]} />
      {wired && map ? (
        <meshStandardMaterial map={map} transparent roughness={0.2} metalness={0} side={THREE.DoubleSide} />
      ) : (
        <meshPhysicalMaterial
          color={glass === 'frosted' ? '#f4f6f6' : '#bfe3f5'}
          transparent
          opacity={glass === 'frosted' ? 0.8 : 0.35}
          roughness={glass === 'frosted' ? 1 : 0}
          metalness={0}
          side={THREE.DoubleSide}
        />
      )}
    </mesh>
  );
}

export function OpeningMesh({ opening, isSelected, onClick, onDoubleClick, onPointerDown, onContextMenu, demolish = false }: OpeningMeshProps) {
  const contextMenu = (e: ThreeEvent<MouseEvent>) => {
    if (!onContextMenu) return;
    e.stopPropagation();
    e.nativeEvent.preventDefault();
    onContextMenu(e.nativeEvent.clientX, e.nativeEvent.clientY);
  };
  // A niche is the wall's own recess (WallMesh).
  if (opening.kind === 'niche') return null;

  const { start, end, bottom, top, thickness, kind } = opening;
  const width = Math.hypot(end.x - start.x, end.y - start.y);
  const height = top - bottom;
  if (width <= 0 || height <= 0) return null;

  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  const position: [number, number, number] = [
    (start.x + end.x) / 2,
    bottom + height / 2,
    (start.y + end.y) / 2,
  ];
  // A passage is a bare hole: it draws nothing, but a click in it takes the opening (Carl 3 dec: the click went
  // through to the wall, so the hole could not be made wider or taller).
  if (kind === 'passage') {
    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    return (
      <group
        position={[(start.x + end.x) / 2, bottom + height / 2, (start.y + end.y) / 2]}
        rotation={[0, -angle, 0]}
        onPointerDown={onPointerDown}
        onClick={(e) => {
          e.stopPropagation();
          if (!wasDrag(e)) onClick?.(e.nativeEvent.shiftKey);
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (!onDoubleClick) return;
          e.nativeEvent.preventDefault();
          onDoubleClick();
        }}
        onContextMenu={contextMenu}
      >
        {/* An unseen band along the sides and the head, like a door's frame: a click through the middle still
            reaches what stands beyond the hole. Selected, the hole is tinted. */}
        {(
          [
            [-width / 2 + PASSAGE_BAND / 2, 0, PASSAGE_BAND, height],
            [width / 2 - PASSAGE_BAND / 2, 0, PASSAGE_BAND, height],
            [0, height / 2 - PASSAGE_BAND / 2, width, PASSAGE_BAND],
          ] as const
        ).map(([x, y, w, h], i) => (
          <mesh key={i} position={[x, y, 0]}>
            <boxGeometry args={[w, h, thickness + 10]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        ))}
        {isSelected && (
          <mesh raycast={() => null}>
            <planeGeometry args={[width, height]} />
            <meshBasicMaterial transparent opacity={0.12} color="#64B5F6" depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        )}
      </group>
    );
  }
  // A balcony door is a door-high window: glass in the frame, no sill.
  const isWindow = kind === 'window' || kind === 'balcony_door';
  const frameColor = isSelected ? '#64B5F6' : isWindow ? '#f7f6f3' : '#e9e4dc';
  const depth = thickness + 10;
  // Torn out with its wall (or on its own): a ghost like the wall.
  const ghost = ghostMaterial(demolish);

  return (
    <group
      position={position}
      rotation={[0, -angle, 0]}
      onPointerDown={onPointerDown}
      onClick={(e) => {
        e.stopPropagation();
        if (!wasDrag(e)) onClick?.(e.nativeEvent.shiftKey);
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        if (!onDoubleClick) return;
        e.nativeEvent.preventDefault();
        onDoubleClick();
      }}
      onContextMenu={contextMenu}
    >
      <mesh position={[0, height / 2 - FRAME / 2, 0]}>
        <boxGeometry args={[width, FRAME, depth]} />
        <meshStandardMaterial color={frameColor} roughness={0.6} {...ghost} />
      </mesh>
      <mesh position={[-width / 2 + FRAME / 2, 0, 0]}>
        <boxGeometry args={[FRAME, height, depth]} />
        <meshStandardMaterial color={frameColor} roughness={0.6} {...ghost} />
      </mesh>
      <mesh position={[width / 2 - FRAME / 2, 0, 0]}>
        <boxGeometry args={[FRAME, height, depth]} />
        <meshStandardMaterial color={frameColor} roughness={0.6} {...ghost} />
      </mesh>

      {isWindow && (
        <>
          <mesh position={[0, -height / 2 + FRAME / 2, 0]}>
            <boxGeometry args={[width, FRAME, depth]} />
            <meshStandardMaterial color={frameColor} roughness={0.6} {...ghost} />
          </mesh>
          <Pane width={width - FRAME * 2} height={height - FRAME * 2} glass={opening.glass} />
        </>
      )}
    </group>
  );
}
