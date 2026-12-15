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
/** A door leaf's thickness, and its handle's height from the floor, mm. */
const LEAF = 40;
const HANDLE_FROM_FLOOR = 1000;

/**
 * The closed leaf in the frame, with a handle on the side away from the hinge, and when selected the swing on the
 * floor (dom 6 dec): a door is seen as a door, and which way it opens is shown when one asks by clicking it.
 * A sliding door's leaf hangs in front of the wall on the side it slides on and has no swing.
 */
function DoorLeaf({ opening, width, height, isSelected, ghost }: { opening: ResolvedOpening; width: number; height: number; isSelected: boolean; ghost: ReturnType<typeof ghostMaterial> }) {
  const leaf = opening.leaf;
  const arc = useMemo(() => {
    if (!leaf || opening.kind === 'sliding') return null;
    // In the group's frame x runs along the wall and z along its normal; a flat ring's angle θ lies at (cos θ, −sin θ).
    const closed = leaf.hingeAtStart ? 0 : Math.PI;
    const open = leaf.side > 0 ? -Math.PI / 2 : Math.PI / 2;
    const turn = (((open - closed) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const start = Math.abs(turn - Math.PI / 2) < 1e-6 ? closed : open;
    const r = width - FRAME * 2;
    return new THREE.RingGeometry(r - 10, r, 32, 1, start, Math.PI / 2);
  }, [leaf, opening.kind, width]);
  useEffect(() => () => arc?.dispose(), [arc]);
  if (!leaf) return null;
  // The frame says it is selected; the leaf keeps its look (a solid blue door hid the door being worked on).
  const leafColor = isSelected ? '#dfe9f1' : '#efebe4';
  const inner = width - FRAME * 2;
  const leafH = height - FRAME;
  const hingeX = leaf.hingeAtStart ? -width / 2 + FRAME : width / 2 - FRAME;
  const handleX = -hingeX * 0.84;
  const handleY = Math.min(HANDLE_FROM_FLOOR - opening.bottom - height / 2, leafH / 2 - 100);
  if (opening.kind === 'sliding') {
    const z = leaf.side * (opening.thickness / 2 + LEAF / 2 + 10);
    return (
      <mesh position={[0, -FRAME / 2, z]}>
        <boxGeometry args={[inner + 60, leafH, LEAF]} />
        <meshStandardMaterial color={leafColor} roughness={0.7} {...ghost} />
      </mesh>
    );
  }
  const z = leaf.side * (opening.thickness / 2 - LEAF / 2);
  const floor = -height / 2 - opening.bottom + 2;
  return (
    <>
      <mesh position={[0, -FRAME / 2, z]}>
        <boxGeometry args={[inner, leafH, LEAF]} />
        <meshStandardMaterial color={leafColor} roughness={0.7} {...ghost} />
      </mesh>
      {([1, -1] as const).map((face) => (
        <mesh key={face} position={[handleX, handleY, z + face * (LEAF / 2 + 25)]} raycast={() => null}>
          <boxGeometry args={[120, 18, 18]} />
          <meshStandardMaterial color="#8a8580" metalness={0.6} roughness={0.35} {...ghost} />
        </mesh>
      ))}
      {isSelected && arc && (
        <mesh geometry={arc} position={[hingeX, floor, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <meshBasicMaterial color="#3D372D" transparent opacity={0.7} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
    </>
  );
}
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
    const passageRise = opening.transom ? Math.max(0, opening.transom.top - top) : 0;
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
        {/* A passage has no foder by default, but one that is given one shows it (Gotlandsgatan: wood foder round the
            living room's openings; the hole drew nothing, so the chosen foder never showed in 3D). With glass over
            it (Gotlandsgatan's kitchen, Carl 15 dec) a post closes the hole's head and the glass sits above, as over
            a door; the foder runs on up the sides. */}
        {passageRise > 0 ? (
          <>
            <mesh position={[0, height / 2 - FRAME / 2, 0]}>
              <boxGeometry args={[width, FRAME, thickness + 10]} />
              <meshStandardMaterial color="#e9e4dc" roughness={0.6} {...ghostMaterial(demolish)} />
            </mesh>
            <Transom width={width} height={height} rise={passageRise} depth={thickness + 10} frameColor="#e9e4dc" ghost={ghostMaterial(demolish)} />
            <group position={[0, passageRise / 2, 0]}>
              <TrimStrips opening={opening} width={width} height={height + passageRise} round={false} head={false} ghost={ghostMaterial(demolish)} />
            </group>
          </>
        ) : (
          <TrimStrips opening={opening} width={width} height={height} round={false} ghost={ghostMaterial(demolish)} />
        )}
      </group>
    );
  }
  // A balcony door is a door-high window: glass in the frame, no sill.
  const isWindow = kind === 'window' || kind === 'balcony_door';
  const frameColor = isSelected ? '#64B5F6' : isWindow ? '#f7f6f3' : '#e9e4dc';
  const depth = thickness + 10;
  // An överljus: how far the glass rises over the door's top, mm.
  const transomRise = opening.transom ? Math.max(0, opening.transom.top - top) : 0;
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
      {!isWindow && <DoorLeaf opening={opening} width={width} height={height} isSelected={!!isSelected} ghost={ghost} />}
      {transomRise > 0 ? (
        <>
          <Transom width={width} height={height} rise={transomRise} depth={depth} frameColor={frameColor} ghost={ghost} />
          {/* The foder runs on up the sides to the ceiling: no head piece above the glass. */}
          <group position={[0, transomRise / 2, 0]}>
            <TrimStrips opening={opening} width={width} height={height + transomRise} round={false} head={false} ghost={ghost} />
          </group>
        </>
      ) : (
        <TrimStrips opening={opening} width={width} height={height} round={kind === 'window'} ghost={ghost} />
      )}
    </group>
  );
}

/**
 * Överljuset (Carl 15 dec): the door frame's head is the post between door and glass; the frame's sides go on up to
 * the ceiling, and a pane fills the rest. Drawn in the door's group: y = 0 is the door's middle.
 */
function Transom({ width, height, rise, depth, frameColor, ghost }: { width: number; height: number; rise: number; depth: number; frameColor: string; ghost: ReturnType<typeof ghostMaterial> }) {
  const y0 = height / 2;
  const paneH = rise - FRAME;
  return (
    <>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (width / 2 - FRAME / 2), y0 + rise / 2, 0]}>
          <boxGeometry args={[FRAME, rise, depth]} />
          <meshStandardMaterial color={frameColor} roughness={0.6} {...ghost} />
        </mesh>
      ))}
      <mesh position={[0, y0 + rise - FRAME / 2, 0]}>
        <boxGeometry args={[width, FRAME, depth]} />
        <meshStandardMaterial color={frameColor} roughness={0.6} {...ghost} />
      </mesh>
      {paneH > 0 && (
        <group position={[0, y0 + paneH / 2, 0]}>
          <Pane width={width - FRAME * 2} height={paneH} glass={undefined} />
        </group>
      )}
    </>
  );
}

/** A foder's thickness on the wall face, mm (12 × 56 is the standard board). */
const TRIM_THICK = 12;

/**
 * Fodret i 3D (dom 8 dec § 3): flat strips on each wall face that has one, at its width round the opening. A door's
 * stop at the floor; a window's go round. Local +z is the wall's front (the plan's normal side).
 */
function TrimStrips({ opening, width, height, round, head = true, ghost }: { opening: ResolvedOpening; width: number; height: number; round: boolean; head?: boolean; ghost: ReturnType<typeof ghostMaterial> }) {
  const sides = (['front', 'back'] as const).flatMap((side) => {
    const t = opening.trim?.[side];
    return t && t.widthMM > 0 ? [{ side, ...t }] : [];
  });
  if (sides.length === 0) return null;
  return (
    <>
      {sides.map(({ side, widthMM: f, color }) => {
        const z = (side === 'front' ? 1 : -1) * (opening.thickness / 2 + TRIM_THICK / 2);
        const pieces: [number, number, number, number][] = [
          [-width / 2 - f / 2, 0, f, height + (round ? 2 * f : 0)],
          [width / 2 + f / 2, 0, f, height + (round ? 2 * f : 0)],
          ...(head ? [[0, height / 2 + f / 2, width + 2 * f, f] as [number, number, number, number]] : []),
          ...(round ? [[0, -height / 2 - f / 2, width + 2 * f, f] as [number, number, number, number]] : []),
        ];
        return pieces.map(([x, y, w, h], i) => (
          <mesh key={`${side}-${i}`} position={[x, y, z]} raycast={() => null}>
            <boxGeometry args={[w, h, TRIM_THICK]} />
            <meshStandardMaterial color={color ?? '#f7f6f3'} roughness={0.55} {...ghost} />
          </mesh>
        ));
      })}
    </>
  );
}
