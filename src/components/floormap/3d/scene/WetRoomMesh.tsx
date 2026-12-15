/**
 * The wet room's objects in 3D as their forms (wetRoomForms.ts): each part a
 * plain extrusion, a bowl or a bar, in the object's tint with the architect's
 * ink on its edges; the bowls white inside, the glass clear. One component for
 * every part kind, so a new fitting is a list of parts, not a new mesh.
 */

import { useEffect, useMemo, type ReactNode } from 'react';
import * as THREE from 'three';
import { Edges } from '@react-three/drei';
import type { Pt, Surface, WetPart } from '../utils/wetRoomForms';
import { OBJECT_STYLE } from '../../objectLibrary/grammar/objectStyle';

/** The glass of a shower screen: barely tinted, see-through. */
const GLASS = '#dfe9ea';
const DARK = '#6b7280';
/** A mirror's glass: a cool grey that reads as glass, not as a white board. */
const MIRROR = '#b9c4c9';
/** A light strip's lit face, as LightMesh lights a lens. */
const GLOW = '#fff6dc';

interface Props {
  parts: WetPart[];
  tint: string;
  ink: string;
  /** Torn out: see-through, dashed edges (Fasning). */
  ghost: Record<string, unknown>;
  dash: Record<string, unknown>;
  /** The wall view's front, for a part that carries it (a built-in tub's tiles). */
  front?: THREE.Texture | null;
}

const shapeOf = (outline: Pt[], holes: Pt[][]) => {
  // Plan z maps to scene +Z: the 2D shape is built with z negated and turned onto the floor, as the footprints are.
  const s = new THREE.Shape(outline.map((p) => new THREE.Vector2(p.x, -p.z)));
  for (const h of holes) s.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p.x, -p.z))));
  return s;
};

function useGeometry(part: WetPart): THREE.BufferGeometry | null {
  const key = JSON.stringify(part);
  const geometry = useMemo(() => {
    switch (part.t) {
      case 'slab': {
        const geo = new THREE.ExtrudeGeometry(shapeOf(part.outline, part.holes), { depth: Math.max(0.5, part.h), bevelEnabled: false, curveSegments: 1 });
        geo.rotateX(-Math.PI / 2);
        geo.translate(0, part.y0, 0);
        return geo;
      }
      case 'bowl': {
        // The lower half of a unit sphere, scaled into the bowl: open at the rim.
        const geo = new THREE.SphereGeometry(1, 40, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
        geo.scale(part.rx, part.depth, part.rz);
        geo.translate(part.x, part.y, part.z);
        return geo;
      }
      case 'tube': {
        const a = new THREE.Vector3(...part.from);
        const b = new THREE.Vector3(...part.to);
        const len = a.distanceTo(b);
        if (len < 0.5) return null;
        const geo = new THREE.CylinderGeometry(part.r, part.r, len, 24);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
        geo.applyQuaternion(q);
        const mid = a.add(b).multiplyScalar(0.5);
        geo.translate(mid.x, mid.y, mid.z);
        return geo;
      }
      case 'block': {
        const geo = new THREE.BoxGeometry(part.w, part.h, part.d);
        geo.translate(part.x, part.y, part.z);
        return geo;
      }
      case 'canopy': {
        const geo = new THREE.BoxGeometry(part.w, part.h, part.d);
        const at = geo.getAttribute('position');
        for (let i = 0; i < at.count; i++) {
          if (at.getY(i) <= 0) continue;
          at.setX(i, (at.getX(i) * part.tw) / part.w);
          if (at.getZ(i) > 0) at.setZ(i, -part.d / 2 + part.td);
        }
        geo.computeVertexNormals();
        geo.translate(0, part.y0 + part.h / 2, 0);
        return geo;
      }
      case 'column': {
        const geo = new THREE.CylinderGeometry(1, part.taper, part.h, 40);
        geo.scale(part.rx, 1, part.rz);
        geo.translate(part.x, part.y0 + part.h / 2, part.z);
        return geo;
      }
      case 'front': {
        const geo = new THREE.PlaneGeometry(part.w, part.h);
        geo.translate(0, part.y0 + part.h / 2, part.z + 0.6);
        return geo;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by value
  }, [key]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  return geometry;
}

function Part({ part, tint, ink, ghost, dash, front }: { part: WetPart } & Omit<Props, 'parts'>) {
  const geometry = useGeometry(part);
  if (!geometry) return null;
  if (part.t === 'front') {
    if (!front) return null;
    return (
      <mesh geometry={geometry} receiveShadow>
        <meshStandardMaterial map={front} color="#ffffff" roughness={0.6} {...ghost} />
      </mesh>
    );
  }
  const surface: Surface = part.t === 'bowl' ? 'inner' : part.surface;
  const color =
    surface === 'inner' || surface === 'glow' ? OBJECT_STYLE.paper : surface === 'dark' ? DARK : surface === 'glass' ? GLASS : surface === 'mirror' ? MIRROR : tint;
  // The mirror's glass catches the room's light; the light strip glows a little, like the lamps.
  const sheen = surface === 'mirror' ? { metalness: 0.7, roughness: 0.12 } : {};
  const lit = surface === 'glow' ? { emissive: GLOW, emissiveIntensity: 0.6 } : {};
  const glass = surface === 'glass' ? { transparent: true, opacity: 0.28, depthWrite: false } : {};
  // A bowl is seen from inside: both sides, and its rim edge only (the slab around it draws it).
  const edges = part.t !== 'bowl' && surface !== 'dark';
  return (
    <mesh geometry={geometry} castShadow={surface !== 'glass'} receiveShadow>
      <meshStandardMaterial
        color={color}
        roughness={surface === 'glass' ? 0.1 : 0.35}
        metalness={part.t === 'tube' ? 0.4 : 0}
        side={part.t === 'bowl' ? THREE.DoubleSide : THREE.FrontSide}
        polygonOffset
        polygonOffsetFactor={1}
        polygonOffsetUnits={1}
        {...sheen}
        {...lit}
        {...glass}
        {...ghost}
      />
      {edges && <Edges threshold={20} color={ink} {...dash} />}
    </mesh>
  );
}

/** The parts of one object, in its own frame (the caller places and turns the group). */
export function WetRoomParts({ parts, ...rest }: Props): ReactNode {
  return parts.map((part, i) => <Part key={i} part={part} {...rest} />);
}
