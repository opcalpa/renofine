/**
 * ObjectMesh - Renders a placed library object as a box, loose furniture
 * (sofa, table, chair, bed) as its silhouette in blocks, a drawn custom
 * object (L-shaped sofa, corner desk) as its outline extruded to its height,
 * or a stair as its steps.
 *
 * Footprint (width × depth) and rotation come from the plan, height and
 * elevation from the object (wall-mounted cabinets float at their elevation),
 * colour from the user's pick when there is one — otherwise the plan's tone
 * (built in) or paper (loose furniture), with the architect's ink on the
 * edges so the model reads like the drawing.
 */

import { shelfFixingSolids } from '../../objectLibrary/grammar/fixingRules';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { Edges } from '@react-three/drei';
import type { SceneObject } from '../utils/sceneObjects';
import { OBJECT_STYLE } from '../../objectLibrary/grammar/objectStyle';
import { wasDrag } from './clickSlop';
import { frontTexture, hasFront } from './frontTexture';
import { slabLookOf } from '../../canvas/utils/slabPattern';
import { slabFinish } from '../../canvas/utils/slabMaterials';
import { useSlabTextures } from './slabTexture';
import { RAIL_MM, isStairSpec, stairRail, stairSolids } from '../../objectLibrary/grammar/stairRules';
import { railBelow, stairSolidsBelow } from '../utils/stairClip';
import { LightMesh } from './LightMesh';
import { isOverhead, UNDER_LIGHT_STRIP_MM } from '../../objectLibrary/grammar/rules';
import { benchSolids } from '../../objectLibrary/grammar/heatRules';
import { fireplaceCornerOf, hearthOutline } from '../../objectLibrary/grammar/buildingRules';
import type { HearthMaterial } from '../../objectLibrary/grammar/types';
import { furnitureSolids, furnitureSpecWith } from '../../objectLibrary/grammar/furnitureRules';
import { boardFaceOf, holeOutline, holesInside } from '../../objectLibrary/boards';
import { DEMOLISH_INK_3D, EXISTING_TONE_3D, ghostMaterial, type Look3d } from '../utils/phase3d';
import { isBathSpec } from '../../objectLibrary/grammar/bathRules';
import { topWithBasins, wetRoomParts, type WetPart } from '../utils/wetRoomForms';
import { hobParts, hoodParts, sinkParts } from '../utils/kitchenForms';
import { electricalParts } from '../utils/electricalForms';

/** A sink or a hob in a worktop as its form; null for anything else. */
const kitchenParts = (spec: SceneObject['spec'], w: number, d: number, h: number): WetPart[] | null =>
  spec?.kind === 'sink' ? sinkParts(w, d, h, spec.bowls) : spec?.kind === 'hob' ? hobParts(w, d) : null;
import { WetRoomParts } from './WetRoomMesh';
import { FireplaceParts } from './FireplaceMesh';

const SELECTED_INK = '#2563eb';

interface ObjectMeshProps {
  object: SceneObject;
  isSelected?: boolean;
  /** `adding`: Shift was held, the click adds to (or takes from) the selection. */
  /** `at`: where on the thing it was clicked, scene mm (Gå walks onto a rug). */
  onClick?: (adding: boolean, at?: { x: number; z: number }) => void;
  onDoubleClick?: () => void;
  /** The ceiling line a light hangs from, mm. */
  ceilingMM?: number;
  /** A press on the object: it may become a move (useObjectDrag). */
  onPointerDown?: (e: ThreeEvent<PointerEvent>) => void;
  /** A right-click on the object, at this point on the screen. */
  onContextMenu?: (clientX: number, clientY: number) => void;
  /** Fasning: grey when it stays, a ghost when it is torn out. */
  look?: Look3d;
  /** The ceiling is not drawn (orbit with Visa tak off): a recessed light is a mark on its line. */
  ceilingHidden?: boolean;
  /** A sink or a hob set into a worktop: the worktop's top, mm (the bowls go down through it). */
  worktopTopMM?: number;
}

/** How far a plinth stands back from the front, mm: the toe space under a kitchen's fronts. */
const PLINTH_SETBACK_MM = 50;
/** The plinth in shade: the body's tone, darker, so it reads as the recess under the fronts. */
const plinthTone = (tint: string) => `#${new THREE.Color(tint).multiplyScalar(0.62).getHexString()}`;

/** A leg under a unit on legs ("Ben"): this thick, set in this far from the body's edges, mm. */
const LEG_MM = 40;
const LEG_INSET_MM = 50;

/** How far the selection's outline stands off the box, mm: just outside the front's own ink. */
const OUTLINE_PAD_MM = 8;
const noRaycast = () => null;

/** The selection as one hairline just outside the box, so it reads over the front's drawn lines. */
function SelectionOutline({ width, height, depth }: { width: number; height: number; depth: number }) {
  const geometry = useMemo(() => {
    const box = new THREE.BoxGeometry(width + OUTLINE_PAD_MM, height + OUTLINE_PAD_MM, depth + OUTLINE_PAD_MM);
    const edges = new THREE.EdgesGeometry(box);
    box.dispose();
    return edges;
  }, [width, height, depth]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <lineSegments geometry={geometry} raycast={noRaycast}>
      <lineBasicMaterial color={SELECTED_INK} />
    </lineSegments>
  );
}

/**
 * The outline extruded upwards. Plan y maps to scene +Z, so the 2D shape is
 * built with y negated and turned from the XY plane onto the floor.
 */
function useFootprintGeometry(
  footprint: SceneObject['footprint'],
  height: number
): THREE.ExtrudeGeometry | null {
  // Keyed by value: the scene resolver hands a fresh array on every sync.
  const key = footprint ? JSON.stringify(footprint) : '';
  const geometry = useMemo(() => {
    if (!footprint) return null;
    const outline = new THREE.Shape(footprint.map((p) => new THREE.Vector2(p.x, -p.y)));
    const geo = new THREE.ExtrudeGeometry(outline, { depth: height, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    return geo;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, height]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  return geometry;
}

/**
 * A stav (dom 8 dec § 5): its cross-section drawn along its length. The section is built in the XY plane (across, up)
 * and extruded along Z, then turned so the length runs along the object's own x; centred on its middle.
 */
function useRodGeometry(section: SceneObject['section'], length: number): THREE.ExtrudeGeometry | null {
  const key = section ? JSON.stringify([section, Math.round(length)]) : '';
  const geometry = useMemo(() => {
    if (!section) return null;
    // Plan y (across) is scene +Z; after the turn local x becomes −Z, so across is negated.
    const shape = new THREE.Shape(section.outer.map((p) => new THREE.Vector2(-p.a, p.b)));
    if (section.hole) shape.holes.push(new THREE.Path(section.hole.map((p) => new THREE.Vector2(-p.a, p.b))));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false, curveSegments: 24 });
    geo.translate(0, 0, -length / 2);
    geo.rotateY(Math.PI / 2);
    return geo;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  return geometry;
}

/**
 * A stair as its steps (stairRules.ts): each tread and landing extruded from the floor to its
 * level, a spiral's treads thin round the post. Centred like the box, so rotation works the same.
 */
function useStairGeometries(object: SceneObject, ceilingMM: number | undefined): THREE.ExtrudeGeometry[] | null {
  const { spec, width, depth, height, grammarCtx } = object;
  const turn = grammarCtx?.turn;
  const key = spec && isStairSpec(spec) ? JSON.stringify([spec, Math.round(width), Math.round(depth), Math.round(height), turn, ceilingMM]) : '';
  const geometries = useMemo(() => {
    if (!spec || !isStairSpec(spec)) return null;
    return stairSolidsBelow(stairSolids(spec, { w: width, d: depth }, height, turn), ceilingMM).map((solid) => {
      const outline = new THREE.Shape(solid.pts.map((p) => new THREE.Vector2(p.x - width / 2, -(p.y - depth / 2))));
      const geo = new THREE.ExtrudeGeometry(outline, { depth: Math.max(1, solid.top - solid.bottom), bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);
      geo.translate(0, solid.bottom, 0);
      return geo;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => () => geometries?.forEach((g) => g.dispose()), [geometries]);
  return geometries;
}

/** The handrail's and its posts' thickness, mm: a hairline at room scale. */
const RAIL_RADIUS_MM = 15;

/**
 * An L or U stair's handrail on its open side (stairRail): one rail following the flights round
 * the turn, a post at each end and at each corner down to the step under it. Centred like the steps.
 */
function useStairRail(object: SceneObject, ceilingMM: number | undefined): THREE.BufferGeometry[] | null {
  const { spec, width, depth, height, grammarCtx } = object;
  const turn = grammarCtx?.turn;
  const key = spec && isStairSpec(spec) ? JSON.stringify([spec, Math.round(width), Math.round(depth), Math.round(height), turn, ceilingMM]) : '';
  const geometries = useMemo(() => {
    if (!spec || !isStairSpec(spec)) return null;
    const full = stairRail(spec, { w: width, d: depth }, height, turn);
    const rail = full ? railBelow(full, ceilingMM) : null;
    if (!rail || rail.length < 2) return null;
    const at = (p: { x: number; y: number; z: number }) => new THREE.Vector3(p.x - width / 2, p.z, p.y - depth / 2);
    const path = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 1; i < rail.length; i++) path.add(new THREE.LineCurve3(at(rail[i - 1]), at(rail[i])));
    const out: THREE.BufferGeometry[] = [new THREE.TubeGeometry(path, rail.length * 24, RAIL_RADIUS_MM, 8, false)];
    for (const p of rail) {
      const post = new THREE.CylinderGeometry(RAIL_RADIUS_MM, RAIL_RADIUS_MM, RAIL_MM, 8);
      const top = at(p);
      post.translate(top.x, top.y - RAIL_MM / 2, top.z);
      out.push(post);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => () => geometries?.forEach((g) => g.dispose()), [geometries]);
  return geometries;
}

/**
 * A board with holes (boards.ts) as a solid with the holes cut through it: a board lying (or a
 * shelf) is its top face extruded up through its thickness, a board on edge is its front face
 * extruded back through its thickness. Centred like the box; null when it has no hole to cut.
 */
function useBoardGeometry(object: SceneObject): THREE.ExtrudeGeometry | null {
  const { spec, grammarCtx, width, depth, height, footprint } = object;
  const board = spec?.kind === 'box' ? grammarCtx?.board : undefined;
  const key = board ? JSON.stringify([board, Math.round(width), Math.round(depth), Math.round(height), footprint]) : '';
  const geometry = useMemo(() => {
    if (!board) return null;
    const face = boardFaceOf(board.mount);
    if (face === 'plan') {
      const outline = footprint ?? [{ x: -width / 2, y: -depth / 2 }, { x: width / 2, y: -depth / 2 }, { x: width / 2, y: depth / 2 }, { x: -width / 2, y: depth / 2 }];
      const xs = outline.map((p) => p.x), ys = outline.map((p) => p.y);
      const box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
      const holes = holesInside(board.holes, face, box);
      if (!holes.length) return null;
      const shape = new THREE.Shape(outline.map((p) => new THREE.Vector2(p.x, -p.y)));
      for (const hole of holes) shape.holes.push(new THREE.Path(holeOutline(hole, face, box).map((p) => new THREE.Vector2(p.x, -p.y))));
      const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 1 });
      geo.rotateX(-Math.PI / 2);
      return geo;
    }
    const box = { x: -width / 2, y: 0, w: width, h: height };
    const holes = holesInside(board.holes, face, box);
    if (!holes.length) return null;
    // The front seen from the room, y measured down from its top edge; the scene's y runs up from the floor.
    const shape = new THREE.Shape([new THREE.Vector2(-width / 2, 0), new THREE.Vector2(width / 2, 0), new THREE.Vector2(width / 2, height), new THREE.Vector2(-width / 2, height)]);
    for (const hole of holes) shape.holes.push(new THREE.Path(holeOutline(hole, face, box).map((p) => new THREE.Vector2(p.x, height - p.y))));
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 });
    geo.translate(0, 0, -depth / 2);
    return geo;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by value
  }, [key]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  return geometry;
}

/**
 * The wall view's front on the box's +z face (the face toward the room), keyed by what it draws.
 * A unit on a plinth shows only the body's part of it: the plinth is its own set-back block.
 */
function useFront(object: SceneObject): THREE.CanvasTexture | null {
  const { spec, grammarCtx, width, height, color, footprint } = object;
  const plinth = (object.plinthMM ?? 0) || (object.legsMM ?? 0);
  const key = spec && !footprint && hasFront(spec, grammarCtx) ? JSON.stringify([spec, grammarCtx, Math.round(width), Math.round(height), color, plinth]) : '';
  const texture = useMemo(
    () => {
      const tex = key && spec && grammarCtx ? frontTexture(spec, width, height, grammarCtx, color) : null;
      if (tex && plinth > 0 && plinth < height) {
        // The canvas runs top to bottom, the texture's v from the floor up: skip the plinth's strip.
        tex.repeat.set(1, (height - plinth) / height);
        tex.offset.set(0, plinth / height);
      }
      return tex;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key is the drawing's identity
    [key]
  );
  useEffect(() => () => texture?.dispose(), [texture]);
  return texture;
}

/**
 * A box's material look on its faces: top, ends and front each get the
 * pattern at their own size. A drawn outline gets it on its caps only — the
 * caps' UVs are plan millimetres, so the texture is stretched over the
 * outline's bounds.
 */
function useSlabFaces(object: SceneObject, tint: string): { box: (THREE.Texture | null)[]; caps: THREE.Texture | null } {
  const { width, depth, height, footprint, grammarCtx, id } = object;
  const look = slabLookOf(grammarCtx?.material);
  const bounds = useMemo(() => {
    if (!footprint) return null;
    const xs = footprint.map((p) => p.x), vs = footprint.map((p) => -p.y);
    return { minX: Math.min(...xs), minV: Math.min(...vs), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...vs) - Math.min(...vs) };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by value below
  }, [footprint ? JSON.stringify(footprint) : '']);
  const sizes: [number, number][] = bounds ? [[bounds.w, bounds.h]] : [[width, depth], [depth, height], [width, height]];
  const [top, end, front] = useSlabTextures(look, sizes, tint, id);
  if (bounds && top) {
    top.repeat.set(1 / bounds.w, 1 / bounds.h);
    top.offset.set(-bounds.minX / bounds.w, -bounds.minV / bounds.h);
  }
  // Box faces: +x, −x, +y, −y, +z, −z.
  return { box: bounds ? [] : [end, end, top, top, front, front], caps: bounds ? top : null };
}

/** The golvskydd's colour per material. */
const HEARTH_TONE: Record<HearthMaterial, string> = { brick: '#a65a44', stone: '#9c968d', steel: '#5b5f63', glass: '#c9d6d8' };
/** A flush golvskydd still shows: this thick over the floor, mm. */
const FLUSH_MM = 4;

/** The golvskydd in front of a fireplace (dom 7 dec § 2): its outline on the floor, a course high when brick. */
function HearthMesh({ object, ink, ghost }: { object: SceneObject; ink: string; ghost: ReturnType<typeof ghostMaterial> }) {
  const { width, depth, centerX, centerY, bottom, rotationDeg, spec, grammarCtx } = object;
  const hearth = grammarCtx?.hearth;
  const corner = fireplaceCornerOf(spec, grammarCtx?.fireplace);
  const key = hearth ? JSON.stringify([hearth, corner, Math.round(width), Math.round(depth)]) : '';
  const geometry = useMemo(() => {
    if (!hearth) return null;
    const pts = hearthOutline(corner, { w: width, d: depth }, hearth);
    if (pts.length < 3) return null;
    const outline = new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x - width / 2, -(p.y - depth / 2))));
    const geo = new THREE.ExtrudeGeometry(outline, { depth: Math.max(FLUSH_MM, hearth.raisedMM), bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    return geo;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  if (!geometry || !hearth) return null;
  return (
    <mesh geometry={geometry} position={[centerX, bottom, centerY]} rotation={[0, (-rotationDeg * Math.PI) / 180, 0]} receiveShadow>
      <meshStandardMaterial
        color={HEARTH_TONE[hearth.material]}
        roughness={hearth.material === 'steel' || hearth.material === 'glass' ? 0.35 : 0.9}
        metalness={hearth.material === 'steel' ? 0.5 : 0}
        transparent={hearth.material === 'glass'}
        opacity={hearth.material === 'glass' ? 0.6 : 1}
        polygonOffset
        polygonOffsetFactor={1}
        polygonOffsetUnits={1}
        {...ghost}
      />
      <Edges threshold={20} color={ink} />
    </mesh>
  );
}

export function ObjectMesh(props: ObjectMeshProps) {
  const { object, isSelected, look = 'plain' } = props;
  const body = <ObjectBody {...props} />;
  if (!object.grammarCtx?.hearth) return body;
  const ink = isSelected ? SELECTED_INK : look === 'demolish' ? DEMOLISH_INK_3D : OBJECT_STYLE.ink;
  return (
    <>
      {body}
      <HearthMesh object={object} ink={ink} ghost={ghostMaterial(look === 'demolish')} />
    </>
  );
}

function ObjectBody({ object: drawn, isSelected, onClick, onDoubleClick, ceilingMM, onPointerDown, onContextMenu, look = 'plain', ceilingHidden = false, worktopTopMM }: ObjectMeshProps) {
  // What stays is grey while fasning is shown: the front, the top and the plinth in one tone.
  const object = look === 'muted' ? { ...drawn, color: EXISTING_TONE_3D } : drawn;
  const ghost = ghostMaterial(look === 'demolish');
  const ink = isSelected ? SELECTED_INK : look === 'demolish' ? DEMOLISH_INK_3D : OBJECT_STYLE.ink;
  // Torn out: its edges dashed, as the plan draws what goes.
  const dash = look === 'demolish' ? { dashed: true, dashSize: 60, gapSize: 30 } : {};
  const { centerX, centerY, width, depth, height, bottom, rotationDeg, color, surface, footprint } = object;
  const extruded = useFootprintGeometry(footprint, height);
  // A storey taller than the room goes up through the slab: the scene shows the room, up to its ceiling.
  const roomCeiling = object.roomCeilingMM ?? ceilingMM;
  const stairCeiling = roomCeiling === undefined ? undefined : roomCeiling - object.bottom;
  const stair = useStairGeometries(object, stairCeiling);
  const rod = useRodGeometry(object.section, width);
  const rail = useStairRail(object, stairCeiling);
  const holed = useBoardGeometry(object);
  const front = useFront(object);
  const tint = color ?? OBJECT_STYLE[surface];
  const slab = useSlabFaces(object, tint);
  const finish = slabFinish(object.grammarCtx?.material);

  const face = (attach?: string, map?: THREE.Texture | null) => (
    <meshStandardMaterial
      key={attach ?? 'all'}
      attach={attach ?? 'material'}
      color={map ? '#ffffff' : tint}
      map={map ?? null}
      roughness={finish.roughness}
      metalness={finish.metalness}
      // Faces step back a hair so the ink edges never flicker into them.
      polygonOffset
      polygonOffsetFactor={1}
      polygonOffsetUnits={1}
      {...ghost}
    />
  );
  // Box faces: +x, −x, +y, −y, +z (front, toward the room), −z.
  const material = (
    <>
      {front
        ? [0, 1, 2, 3, 4, 5].map((i) => face(`material-${i}`, i === 4 ? front : null))
        : slab.caps
          ? [face('material-0', slab.caps), face('material-1')]
          : slab.box.some(Boolean)
            ? slab.box.map((map, i) => face(`material-${i}`, map))
            : face()}
      <Edges threshold={20} color={ink} {...dash} />
    </>
  );
  // The pointer says what a drag will do before it starts (Carl 7 dec): a hand over what is selected (it moves),
  // the ordinary pointer over the rest (the view turns). Only where a drag can move the object.
  // Selected while the pointer already rests on it (the click that selects it): the hand comes at once.
  const hoveredOn = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = hoveredOn.current;
    if (!el || !onPointerDown) return;
    if (isSelected) el.style.cursor = 'grab';
    else if (el.style.cursor === 'grab') el.style.cursor = '';
  }, [isSelected, onPointerDown]);
  const common = {
    userData: { objectId: object.id },
    rotation: [0, (-rotationDeg * Math.PI) / 180, 0] as [number, number, number],
    onPointerDown,
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      if (!onPointerDown) return;
      e.stopPropagation();
      hoveredOn.current = e.nativeEvent.target as HTMLElement | null;
      if (isSelected && hoveredOn.current) hoveredOn.current.style.cursor = 'grab';
    },
    onPointerOut: () => {
      const el = hoveredOn.current;
      hoveredOn.current = null;
      if (el && el.style.cursor === 'grab') el.style.cursor = '';
    },
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      // Shift or Cmd adds to the selection (dom 15 dec § 1.1: people Cmd-click, as in Finder).
      if (!wasDrag(e)) onClick?.(e.nativeEvent.shiftKey || e.nativeEvent.metaKey, { x: e.point.x, z: e.point.z });
    },
    onContextMenu: (e: ThreeEvent<MouseEvent>) => {
      if (!onContextMenu) return;
      e.stopPropagation();
      e.nativeEvent.preventDefault();
      onContextMenu(e.nativeEvent.clientX, e.nativeEvent.clientY);
    },
    onDoubleClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      // The camera's own double-click (centre/walk there) leaves this one alone.
      e.nativeEvent.preventDefault();
      onDoubleClick?.();
    },
    castShadow: look !== 'demolish',
    receiveShadow: true,
  };

  // The wet room's objects as their forms, not boxes (F121); a vanity with its top cut for the basins.
  // A sink on bare cabinets is still a sink (Carl 10 dec): its rim and tap on the units' top when no worktop holds it.
  const kitchen = !footprint ? kitchenParts(object.spec, width, depth, height) : null;
  // On the wall an extractor is its canopy and duct; in the cabinets it wears their front (frontTexture.ts).
  const onWall = object.spec?.kind === 'hood' && !front ? hoodParts(width, depth, height) : electricalParts(object.electrical, width, depth, height);
  const electrical = !footprint ? onWall : null;
  if (electrical) {
    return (
      <group {...common} position={[centerX, bottom, centerY]}>
        <WetRoomParts parts={electrical} tint={tint} ink={ink} ghost={ghost} dash={dash} front={front} />
        {isSelected && (
          <group position={[0, height / 2, 0]}>
            <SelectionOutline width={width} height={height} depth={depth} />
          </group>
        )}
      </group>
    );
  }
  if (kitchen) {
    return (
      <group {...common} position={[centerX, worktopTopMM ?? bottom, centerY]}>
        <WetRoomParts parts={kitchen} tint={tint} ink={ink} ghost={ghost} dash={dash} front={front} />
        {isSelected && (
          <group position={[0, height / 2, 0]}>
            <SelectionOutline width={width} height={height} depth={depth} />
          </group>
        )}
      </group>
    );
  }
  const wet: WetPart[] | null =
    footprint || !object.spec
      ? null
      : isBathSpec(object.spec)
        ? wetRoomParts(object.spec, width, depth, height, { insetBowlMM: object.insetBowlMM })
        : object.basinsInTop && !(object.plinthMM ?? 0) && !(object.legsMM ?? 0)
          ? [...topWithBasins(width, depth, height, object.basinsInTop.holes, object.basinsInTop.cutMM), { t: 'front', w: width, h: height, y0: 0, z: depth / 2 }]
          : null;
  if (wet) {
    return (
      <group {...common} position={[centerX, bottom, centerY]}>
        <WetRoomParts parts={wet} tint={tint} ink={ink} ghost={ghost} dash={dash} front={front} />
        {isSelected && (
          <group position={[0, height / 2, 0]}>
            <SelectionOutline width={width} height={height} depth={depth} />
          </group>
        )}
      </group>
    );
  }
  if (object.spec?.kind === 'stove' && !footprint) {
    // A stove: its box with the wall view's face (knobs, oven door, drawer), and the hob's dark glass on top.
    return (
      <group {...common} position={[centerX, bottom, centerY]}>
        <mesh position={[0, height / 2, 0]} castShadow={look !== 'demolish'} receiveShadow>
          <boxGeometry args={[width, height, depth]} />
          {material}
        </mesh>
        <group position={[0, height, 0]}>
          <WetRoomParts parts={hobParts(width, depth)} tint={tint} ink={ink} ghost={ghost} dash={dash} front={null} />
        </group>
        {isSelected && (
          <group position={[0, height / 2, 0]}>
            <SelectionOutline width={width} height={height} depth={depth} />
          </group>
        )}
      </group>
    );
  }
  if (object.spec?.kind === 'fireplace') {
    // Its parts, not a box with a picture on it (dom 12 dec, S1): breast, firebox, logs, shelf.
    return (
      <group {...common} position={[centerX, bottom, centerY]}>
        <FireplaceParts object={object} tint={tint} ink={ink} ghost={ghost} />
        {isSelected && (
          <group position={[0, height / 2, 0]}>
            <SelectionOutline width={width} height={height} depth={depth} />
          </group>
        )}
      </group>
    );
  }
  if (object.spec?.kind === 'light') {
    return <LightMesh object={object} form={object.spec.form} ceilingMM={object.ceilingMM ?? ceilingMM ?? object.bottom} isSelected={isSelected} ceilingHidden={ceilingHidden} common={common} />;
  }
  if (rod) {
    return (
      <group {...common} position={[centerX, bottom, centerY]}>
        <mesh geometry={rod} position={[0, height / 2, 0]} castShadow receiveShadow>
          {face()}
          <Edges threshold={20} color={ink} {...dash} />
        </mesh>
        {isSelected && (
          <group position={[0, height / 2, 0]}>
            <SelectionOutline width={width} height={height} depth={depth} />
          </group>
        )}
      </group>
    );
  }
  if (stair) {
    return (
      <group {...common} position={[centerX, bottom, centerY]}>
        {stair.map((geometry, i) => (
          <mesh key={i} geometry={geometry} castShadow receiveShadow>
            {face()}
            <Edges threshold={20} color={ink} {...dash} />
          </mesh>
        ))}
        {rail?.map((geometry, i) => (
          <mesh key={`rail-${i}`} geometry={geometry} castShadow>
            <meshStandardMaterial color={ink} roughness={0.5} metalness={0.3} {...ghost} />
          </mesh>
        ))}
      </group>
    );
  }
  if (object.spec?.kind === 'saunaBench' && !footprint) {
    // Two levels, as the plan and the wall view draw it: the upper bench at the back, the step in front.
    return (
      <group {...common} position={[centerX, bottom, centerY]}>
        {benchSolids({ w: width, d: depth, h: height }).map((b, i) => (
          <mesh key={i} position={[b.x + b.w / 2 - width / 2, b.h / 2, b.y + b.d / 2 - depth / 2]} castShadow receiveShadow>
            <boxGeometry args={[b.w, b.h, b.d]} />
            {face()}
            <Edges threshold={20} color={ink} {...dash} />
          </mesh>
        ))}
        {isSelected && (
          <group position={[0, height / 2, 0]}>
            <SelectionOutline width={width} height={height} depth={depth} />
          </group>
        )}
      </group>
    );
  }
  if (holed) {
    // The holes go right through: the floor (or the wall) is seen in them.
    return (
      <mesh {...common} position={[centerX, bottom, centerY]} geometry={holed}>
        {face()}
        <Edges threshold={20} color={ink} {...dash} />
      </mesh>
    );
  }
  if (extruded) {
    return (
      <mesh {...common} position={[centerX, bottom, centerY]} geometry={extruded}>
        {material}
      </mesh>
    );
  }
  // Loose furniture as its silhouette (Carl 30 nov: a sofa and a table read as boxes), from the plan's own counts.
  // A shelf on visible brackets or rails: the board and what holds it (fixingRules.ts).
  const fixing = object.spec?.kind === 'box' ? object.grammarCtx?.fixing : undefined;
  const figure = fixing && fixing !== 'hidden' ? shelfFixingSolids(fixing, width, depth, height, object.grammarCtx?.rail) : object.spec && !(object.plinthMM ?? 0) && !(object.legsMM ?? 0) ? furnitureSolids(furnitureSpecWith(object.spec, object.grammarCtx ?? {}), { w: width, d: depth, h: height }, object.grammarCtx?.round, object.grammarCtx?.sofa, object.grammarCtx?.tableBase) : null;
  if (figure) {
    return (
      <group {...common} position={[centerX, bottom, centerY]}>
        {figure.map((b, i) => (
          b.poly ? (
            <mesh key={`${i}:poly`} position={[0, b.z + b.h, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow={look !== 'demolish'} receiveShadow>
              <PolyGeometry points={b.poly} height={b.h} dx={-width / 2} dy={-depth / 2} />
              {face()}
              <Edges threshold={20} color={ink} {...dash} />
            </mesh>
          ) : (
          <mesh
            // A new mesh when the form changes: the ink edges were still the box's, scaled by the circle (Carl 16 dec: "suddigt").
            key={`${i}:${b.sphere ? 'sphere' : b.round ? 'round' : 'box'}`}
            position={[b.x + b.w / 2 - width / 2, b.z + b.h / 2, b.y + b.d / 2 - depth / 2]}
            // Never undefined: three keeps the last scale then, and a table turned square stood 1 km wide (Carl 16 dec).
            scale={b.round || b.sphere ? [b.w, b.h, b.d] : [1, 1, 1]}
            castShadow={look !== 'demolish'}
            receiveShadow
          >
            {b.sphere ? <sphereGeometry args={[0.5, 24, 16]} /> : b.round ? <cylinderGeometry args={[0.5, 0.5, 1, 48]} /> : <boxGeometry args={[b.w, b.h, b.d]} />}
            {/* A book's cover, a leaf, a pot: its own colour unless the object has been given one. */}
            {b.color && (!color || b.ownColor) ? (
              <meshStandardMaterial color={b.color} roughness={0.85} metalness={0} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} {...ghost} />
            ) : (
              face()
            )}
            {/* Leaves are soft: no ink round a sphere, its facets would draw a net. */}
            {!b.sphere && <Edges threshold={20} color={ink} {...dash} />}
          </mesh>
          )
        ))}
        {isSelected && (
          <group position={[0, height / 2, 0]}>
            <SelectionOutline width={width} height={height} depth={depth} />
          </group>
        )}
      </group>
    );
  }
  const legs = object.legsMM ?? 0;
  if (legs > 0 && legs < height) {
    // "Ben": the body stands on four small legs, the floor seen under it.
    const body = height - legs;
    const leg = Math.min(LEG_MM, width / 6, depth / 6);
    const inX = width / 2 - Math.min(LEG_INSET_MM, width / 8) - leg / 2;
    const inZ = depth / 2 - Math.min(LEG_INSET_MM, depth / 8) - leg / 2;
    return (
      <group {...common} position={[centerX, bottom, centerY]}>
        <mesh position={[0, legs + body / 2, 0]} castShadow={look !== 'demolish'} receiveShadow>
          <boxGeometry args={[width, body, depth]} />
          {material}
        </mesh>
        {[[-inX, -inZ], [inX, -inZ], [-inX, inZ], [inX, inZ]].map(([x, z]) => (
          <mesh key={`${x}:${z}`} position={[x, legs / 2, z]} receiveShadow>
            <boxGeometry args={[leg, legs, leg]} />
            <meshStandardMaterial color={plinthTone(tint)} roughness={0.6} metalness={0.2} {...ghost} />
          </mesh>
        ))}
        {isSelected && (
          <group position={[0, height / 2, 0]}>
            <SelectionOutline width={width} height={height} depth={depth} />
          </group>
        )}
      </group>
    );
  }
  const plinth = object.plinthMM ?? 0;
  if (plinth > 0 && plinth < height) {
    // The body stands on its plinth; the plinth is set back under the front, in a darker tone.
    const body = height - plinth;
    const back = Math.min(PLINTH_SETBACK_MM, depth / 4);
    return (
      <group {...common} position={[centerX, bottom, centerY]}>
        <mesh position={[0, plinth + body / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[width, body, depth]} />
          {material}
        </mesh>
        <mesh position={[0, plinth / 2, -back / 2]} receiveShadow>
          <boxGeometry args={[width, plinth, depth - back]} />
          <meshStandardMaterial color={plinthTone(tint)} roughness={0.9} metalness={0} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} {...ghost} />
          <Edges threshold={20} color={ink} {...dash} />
        </mesh>
        {isSelected && (
          <group position={[0, height / 2, 0]}>
            <SelectionOutline width={width} height={height} depth={depth} />
          </group>
        )}
      </group>
    );
  }
  if (object.grammarCtx?.underLight && isOverhead(object.grammarCtx)) {
    // Light under a wall cabinet: a lit strip under its bottom, toward the front, over the worktop.
    const strip = UNDER_LIGHT_STRIP_MM;
    const stripDepth = Math.min(40, depth / 4);
    return (
      <group {...common} position={[centerX, bottom + height / 2, centerY]}>
        <mesh castShadow={look !== 'demolish'} receiveShadow>
          <boxGeometry args={[width, height, depth]} />
          {material}
        </mesh>
        <mesh position={[0, -height / 2 - strip / 2, depth / 2 - stripDepth / 2 - 30]}>
          <boxGeometry args={[width * 0.92, strip, stripDepth]} />
          <meshStandardMaterial color={OBJECT_STYLE.paper} emissive="#fff6dc" emissiveIntensity={0.8} roughness={0.6} {...ghost} />
          <Edges threshold={20} color={ink} {...dash} />
        </mesh>
        {isSelected && <SelectionOutline width={width} height={height} depth={depth} />}
      </group>
    );
  }
  return (
    <mesh {...common} position={[centerX, bottom + height / 2, centerY]}>
      <boxGeometry args={[width, height, depth]} />
      {material}
      {isSelected && <SelectionOutline width={width} height={height} depth={depth} />}
    </mesh>
  );
}

/**
 * A board seen from above as a polygon (a Snett corner's 45° part), extruded `height` down from where the mesh stands:
 * laid in the xz plane by the mesh's quarter turn about x, so the plan's y is the scene's z.
 */
function PolyGeometry({ points, height, dx, dy }: { points: [number, number][]; height: number; dx: number; dy: number }) {
  const geometry = useMemo(() => {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x + dx, y + dy)));
    return new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
  }, [points, height, dx, dy]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <primitive object={geometry} attach="geometry" />;
}
