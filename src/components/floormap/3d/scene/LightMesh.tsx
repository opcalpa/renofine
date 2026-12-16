/**
 * A light fitting in 3D (plan-ceiling-lamps-cover-fixtures (1)): one plain
 * shape per kind, hung from the ceiling the way the wall view hangs it, in
 * the paper of the plan with the architect's ink on its edges. No textures,
 * no light sources: the fitting is a design object you place, not a render.
 *
 * Units are mm; the group stands at the fitting's centre on the ceiling line
 * (a wall lamp at its own height on the wall), y up.
 */

import type { ReactNode } from 'react';
import { DoubleSide, Vector2 } from 'three';
import { Edges } from '@react-three/drei';
import type { SceneObject } from '../utils/sceneObjects';
import { OBJECT_STYLE } from '../../objectLibrary/grammar/objectStyle';
import { bellHalf, puckHeads, spotHeads, spotsOnTrack } from '../../objectLibrary/grammar/lightRules';
import type { LightForm } from '../../objectLibrary/grammar/types';

const SELECTED_INK = '#2563eb';
/** The lit face of a lens or shade: paper, glowing a little so it reads as a light. */
const GLOW = '#fff6dc';
/** A recessed light's ring while the ceiling is hidden: the plan's grey, not the ink, so it reads as a mark. */
const CEILING_MARK = '#9ca3af';

interface Props {
  object: SceneObject;
  form: LightForm;
  ceilingMM: number;
  isSelected?: boolean;
  /** The ceiling is not drawn: a recessed light would be a disc floating in the air. */
  ceilingHidden?: boolean;
  /** Pointer handlers and shadows from ObjectMesh, shared with every object. */
  common: Record<string, unknown>;
}

function Part({ children, position, glow, ink }: { children: ReactNode; position: [number, number, number]; glow?: boolean; ink: string }) {
  return (
    <mesh position={position} castShadow>
      {children}
      <meshStandardMaterial color={OBJECT_STYLE.paper} emissive={glow ? GLOW : '#000000'} emissiveIntensity={glow ? 0.6 : 0} roughness={0.6} />
      <Edges threshold={20} color={ink} />
    </mesh>
  );
}

/** A bell's side as the lathe turns it, from the rim (`h` down) up to the neck at the cord, so its faces look out. */
function bellProfile(r: number, h: number): Vector2[] {
  return Array.from({ length: 13 }, (_, i) => {
    const f = 1 - i / 12;
    return new Vector2(2 * r * bellHalf(f), -h * f);
  });
}

export function LightMesh({ object, form, ceilingMM, isSelected, ceilingHidden, common }: Props) {
  const { centerX, centerY, width: w, depth: d, height: h, bottom, rotationDeg } = object;
  const ink = isSelected ? SELECTED_INK : OBJECT_STYLE.ink;
  const r = Math.min(w, d) / 2;
  const drop = object.grammarCtx?.pendantMM ?? 0;
  const rotation: [number, number, number] = [0, (-rotationDeg * Math.PI) / 180, 0];

  if (form === 'strip') {
    // A light bar on the wall (over a mirror): the bar, its lit face toward the room, on a thin back plate.
    return (
      <group {...common} position={[centerX, bottom + h / 2, centerY]} rotation={rotation}>
        <Part position={[0, 0, -d / 2 + 4]} ink={ink}>
          <boxGeometry args={[w * 0.9, h * 0.6, 8]} />
        </Part>
        <Part position={[0, 0, 4]} glow ink={ink}>
          <boxGeometry args={[w, h, d - 8]} />
        </Part>
      </group>
    );
  }
  if (form === 'wall') {
    return (
      <group {...common} position={[centerX, bottom + h / 2, centerY]} rotation={rotation}>
        <Part position={[0, 0, -d / 2 + 6]} ink={ink}>
          <boxGeometry args={[Math.min(w * 0.5, 80), h, 12]} />
        </Part>
        <Part position={[0, -h * 0.05, 0]} glow ink={ink}>
          <cylinderGeometry args={[w * 0.3, w / 2, h * 0.6, 24]} />
        </Part>
      </group>
    );
  }

  const parts: ReactNode[] = [];
  if (form === 'downlight' && ceilingHidden) {
    // No ceiling to sit in: a flat toned ring on the ceiling's line, as the plan's ceiling sheet marks
    // it, instead of a white disc hanging in the air (våg 4). Seen from below it is the same ring.
    parts.push(
      <mesh key="mark" rotation={[-Math.PI / 2, 0, 0]} position={[0, -1, 0]}>
        <ringGeometry args={[r * 0.55, r, 32]} />
        <meshBasicMaterial color={isSelected ? SELECTED_INK : CEILING_MARK} side={DoubleSide} />
      </mesh>,
      <mesh key="lens" rotation={[-Math.PI / 2, 0, 0]} position={[0, -1, 0]}>
        <circleGeometry args={[r * 0.55, 32]} />
        <meshBasicMaterial color={GLOW} side={DoubleSide} />
      </mesh>,
    );
  } else if (form === 'downlight') {
    // Recessed: only the trim and the lens show, flush under the ceiling.
    parts.push(
      <Part key="trim" position={[0, -4, 0]} ink={ink}>
        <cylinderGeometry args={[r, r, 8, 32]} />
      </Part>,
      <Part key="lens" position={[0, -8.5, 0]} glow ink={ink}>
        <cylinderGeometry args={[r * 0.6, r * 0.6, 1, 32]} />
      </Part>,
    );
  } else if (form === 'surface') {
    // Utanpåliggande: the whole low body under the ceiling, its lens the bottom face.
    parts.push(
      <Part key="body" position={[0, -h / 2, 0]} ink={ink}>
        <cylinderGeometry args={[r, r, h, 32]} />
      </Part>,
      <Part key="lens" position={[0, -h - 0.5, 0]} glow ink={ink}>
        <cylinderGeometry args={[r * 0.8, r * 0.8, 1, 32]} />
      </Part>,
    );
  } else if (form === 'spot' && spotHeads(object.grammarCtx?.spots) > 1) {
    // A puck: a round plate flat under the ceiling, its spots set in a ring under it.
    const plate = Math.min(30, h * 0.25);
    const { heads, headR } = puckHeads(spotHeads(object.grammarCtx?.spots));
    parts.push(
      <Part key="plate" position={[0, -plate / 2, 0]} ink={ink}>
        <cylinderGeometry args={[r, r, plate, 40]} />
      </Part>,
      ...heads.map((p, i) => (
        <Part key={`head-${i}`} position={[p.x * r, -plate - (h - plate) / 2, p.y * r]} glow ink={ink}>
          <cylinderGeometry args={[r * headR, r * headR, h - plate, 24]} />
        </Part>
      )),
    );
  } else if (form === 'spot') {
    const head = h * 0.55;
    parts.push(
      <Part key="plate" position={[0, -6, 0]} ink={ink}>
        <cylinderGeometry args={[r * 0.6, r * 0.6, 12, 24]} />
      </Part>,
      <Part key="stem" position={[0, -12 - (h - head - 12) / 2, 0]} ink={ink}>
        <cylinderGeometry args={[4, 4, Math.max(1, h - head - 12), 8]} />
      </Part>,
      <Part key="head" position={[0, -h + head / 2, 0]} glow ink={ink}>
        <cylinderGeometry args={[r, r, head, 24]} />
      </Part>,
    );
  } else if (form === 'track') {
    const rail = Math.min(30, h * 0.2);
    const n = spotsOnTrack(w, object.grammarCtx?.spots);
    const head = Math.min(35, d * 0.7, w / n / 2.5);
    parts.push(
      <Part key="rail" position={[0, -rail / 2, 0]} ink={ink}>
        <boxGeometry args={[w, rail, d]} />
      </Part>,
    );
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (w * (i + 0.5)) / n;
      const len = (h - rail) * 0.7;
      parts.push(
        <Part key={`spot-${i}`} position={[x, -rail - (h - rail) * 0.3 - len / 2, 0]} glow ink={ink}>
          <cylinderGeometry args={[head, head, len, 20]} />
        </Part>,
      );
    }
  } else if (object.grammarCtx?.lampShade === 'plafond') {
    // A plafond: an opal disc flat under the ceiling, no cord.
    const disc = Math.min(h, 120);
    parts.push(
      <Part key="plafond" position={[0, -disc / 2, 0]} glow ink={ink}>
        <cylinderGeometry args={[r * 0.92, r, disc, 40]} />
      </Part>,
    );
  } else {
    // A pendant on its cord, or a ceiling lamp close under the ceiling: canopy, cord, shade.
    const canopy = 15;
    const cord = drop + h * 0.3;
    const shadeH = h * 0.7;
    const look = object.grammarCtx?.lampShade ?? 'cone';
    parts.push(
      <Part key="canopy" position={[0, -canopy / 2, 0]} ink={ink}>
        <cylinderGeometry args={[Math.min(60, r * 0.4), Math.min(60, r * 0.4), canopy, 24]} />
      </Part>,
      // A long bar hangs on two wires near its ends; every other shade on one cord.
      ...(look === 'linear' ? [-w * 0.35, w * 0.35] : [0]).map((x) => (
        <mesh key={`cord-${x}`} position={[x, -canopy - (cord - canopy) / 2, 0]}>
          <cylinderGeometry args={[look === 'linear' ? 1 : 2, look === 'linear' ? 1 : 2, Math.max(1, cord - canopy), 6]} />
          <meshStandardMaterial color={ink} />
        </mesh>
      )),
      look === 'globe' ? (
        <Part key="shade" position={[0, -cord - shadeH / 2, 0]} glow ink={ink}>
          <sphereGeometry args={[Math.min(r, shadeH / 2), 32, 20]} />
        </Part>
      ) : look === 'dome' ? (
        <Part key="shade" position={[0, -cord - shadeH, 0]} glow ink={ink}>
          <sphereGeometry args={[r, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </Part>
      ) : look === 'drum' ? (
        <Part key="shade" position={[0, -cord - shadeH / 2, 0]} glow ink={ink}>
          <cylinderGeometry args={[r, r, shadeH * 0.7, 40]} />
        </Part>
      ) : look === 'triangle' ? (
        <Part key="shade" position={[0, -cord - shadeH / 2, 0]} glow ink={ink}>
          <cylinderGeometry args={[Math.min(15, r * 0.08), r, shadeH, 40]} />
        </Part>
      ) : look === 'bell' ? (
        <Part key="shade" position={[0, -cord, 0]} glow ink={ink}>
          <latheGeometry args={[bellProfile(r, shadeH), 40]} />
        </Part>
      ) : look === 'saucer' ? (
        <Part key="shade" position={[0, -cord - shadeH + (shadeH * 0.4) / 2, 0]} glow ink={ink}>
          <cylinderGeometry args={[r * 0.3, r, shadeH * 0.4, 48]} />
        </Part>
      ) : look === 'tube' ? (
        <Part key="shade" position={[0, -cord - shadeH / 2, 0]} glow ink={ink}>
          <cylinderGeometry args={[Math.min(r, 70), Math.min(r, 70), shadeH, 32]} />
        </Part>
      ) : look === 'linear' ? (
        <Part key="shade" position={[0, -cord - shadeH / 2, 0]} glow ink={ink}>
          <boxGeometry args={[w, shadeH, d]} />
        </Part>
      ) : (
        <Part key="shade" position={[0, -cord - shadeH / 2, 0]} glow ink={ink}>
          <cylinderGeometry args={[r * 0.4, r, shadeH, 32]} />
        </Part>
      ),
    );
  }
  return (
    <group {...common} position={[centerX, ceilingMM, centerY]} rotation={rotation}>
      {parts}
    </group>
  );
}
