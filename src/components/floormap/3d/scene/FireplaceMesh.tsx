/**
 * An open fireplace in 3D as its parts (dom 12 dec "Spisen sitter i väggen", S1): the breast in its surface with the
 * firebox cut into it, the firebox a dark brick room seen through the opening, logs on an iron, the shelf on top.
 * It looks built, not lit: no glow, no shadows of its own (§ 3). Geometry from fireplaceForm.ts.
 */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { Edges } from '@react-three/drei';
import type { SceneObject } from '../utils/sceneObjects';
import { fireplaceForm, type P3, type Pt } from '../utils/fireplaceForm';
import { parseFireplaceLook, FIREPLACE_SHELF_MM } from '../../objectLibrary/grammar/buildingRules';
import type { FireplaceSurface } from '../../objectLibrary/grammar/types';

const SURFACE_TONE: Record<Exclude<FireplaceSurface, 'plaster'>, string> = { brick: '#a85a40', stone: '#a7a49c', concrete: '#bebab2' };
const SHELF_TONE = { stone: '#b9b6ae', wood: '#c39a6b' } as const;
const FIREBOX_TONE = '#3a2a22';
const BARK = '#6e4a2d';
const LOG_END = '#d2ae7e';
const IRON = '#1d1c1b';

/** Brick in courses, a tile 250 × 130 mm (two courses, the second offset half a brick); UVs are in mm. */
const bricks = new Map<string, THREE.CanvasTexture>();
function brickTexture(face: string, joint: string): THREE.CanvasTexture | null {
  const key = face + joint;
  const had = bricks.get(key);
  if (had) return had;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 250;
  c.height = 130;
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = joint;
  g.fillRect(0, 0, 250, 130);
  g.fillStyle = face;
  const J = 10;
  g.fillRect(0, J / 2, 250 - J, 65 - J);
  g.fillRect(125 + J / 2, 65 + J / 2, 250, 65 - J);
  g.fillRect(-1, 65 + J / 2, 125 - J / 2, 65 - J);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1 / 250, 1 / 130);
  tex.colorSpace = THREE.SRGBColorSpace;
  bricks.set(key, tex);
  return tex;
}

interface Props {
  object: SceneObject;
  tint: string;
  ink: string;
  ghost: Record<string, unknown>;
}

export function FireplaceParts({ object, tint, ink, ghost }: Props) {
  const { width: w, depth: d, height: h, spec, grammarCtx } = object;
  const corner = spec?.kind === 'fireplace' && spec.corner === true;
  const look = grammarCtx?.fireplace ?? parseFireplaceLook(undefined);
  const wallBehind = grammarCtx?.wallBehindMM;
  const key = JSON.stringify([corner, Math.round(w), Math.round(d), Math.round(h), look, wallBehind]);

  const parts = useMemo(() => {
    const form = fireplaceForm(corner, w, d, h, look, wallBehind);
    // The plan's y runs into the room; the scene's +Z does too. A shape is built with y negated, then laid flat.
    const prism = (pts: Pt[], z0: number, z1: number) => {
      const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x - w / 2, -(p.y - d / 2))));
      const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(1, z1 - z0), bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);
      geo.translate(0, z0, 0);
      return geo;
    };
    const scene = (p: P3) => [p[0] - w / 2, p[2], p[1] - d / 2];
    const inkGeo = new THREE.BufferGeometry();
    inkGeo.setAttribute('position', new THREE.Float32BufferAttribute(form.ink.flatMap(([a, b]) => [...scene(a), ...scene(b)]), 3));
    return {
      form,
      body: [prism(form.outline, 0, form.openBottom), ...form.notched.map((p) => prism(p, form.openBottom, form.openTop)), prism(form.outline, form.openTop, form.bodyMM)],
      firebox: prism(form.firebox, form.openBottom, form.openTop),
      shelf: form.shelf ? prism(form.shelf, form.bodyMM, form.bodyMM + FIREPLACE_SHELF_MM) : null,
      ink: inkGeo,
      scene,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(
    () => () => {
      parts.body.forEach((g) => g.dispose());
      parts.firebox.dispose();
      parts.shelf?.dispose();
      parts.ink.dispose();
    },
    [parts]
  );

  const surfaceMap = look.surface === 'brick' ? brickTexture(SURFACE_TONE.brick, '#cfc6b8') : null;
  const bodyColor = look.surface === 'plaster' ? tint : surfaceMap ? '#ffffff' : SURFACE_TONE[look.surface];
  const fireboxMap = brickTexture('#4a2e24', '#22170f');
  const { form, scene } = parts;

  return (
    <group>
      {parts.body.map((geo, i) => (
        <mesh key={i} geometry={geo} castShadow receiveShadow>
          <meshStandardMaterial color={bodyColor} map={surfaceMap} roughness={0.9} metalness={0} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} {...ghost} />
        </mesh>
      ))}
      {/* The firebox's inside: its walls seen from within, pulled in front of the breast's cut faces. */}
      <mesh geometry={parts.firebox}>
        <meshStandardMaterial
          color={fireboxMap ? '#ffffff' : FIREBOX_TONE}
          map={fireboxMap}
          side={THREE.BackSide}
          roughness={1}
          metalness={0}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
          {...ghost}
        />
      </mesh>
      <mesh position={scene(form.iron[0]).map((v, i) => (v + scene(form.iron[1])[i]) / 2) as [number, number, number]} rotation={[0, -Math.atan2(form.iron[1][1] - form.iron[0][1], form.iron[1][0] - form.iron[0][0]), 0]}>
        <boxGeometry args={[Math.hypot(form.iron[1][0] - form.iron[0][0], form.iron[1][1] - form.iron[0][1]), 14, 14]} />
        <meshStandardMaterial color={IRON} roughness={0.6} metalness={0.4} {...ghost} />
      </mesh>
      {form.logs.map((log, i) => (
        <group key={i} position={scene(log.at) as [number, number, number]} rotation={[0, -log.turn, 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[log.radius, log.radius * 0.94, log.length, 14]} />
            <meshStandardMaterial attach="material-0" color={BARK} roughness={1} {...ghost} />
            <meshStandardMaterial attach="material-1" color={LOG_END} roughness={0.9} {...ghost} />
            <meshStandardMaterial attach="material-2" color={LOG_END} roughness={0.9} {...ghost} />
          </mesh>
        </group>
      ))}
      {parts.shelf && look.shelf !== 'none' && (
        <mesh geometry={parts.shelf} castShadow receiveShadow>
          <meshStandardMaterial color={SHELF_TONE[look.shelf]} roughness={look.shelf === 'stone' ? 0.55 : 0.8} metalness={0} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} {...ghost} />
          <Edges threshold={20} color={ink} />
        </mesh>
      )}
      <lineSegments geometry={parts.ink} raycast={() => null}>
        <lineBasicMaterial color={ink} {...ghost} />
      </lineSegments>
    </group>
  );
}
