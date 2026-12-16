/**
 * The original of a selected wall or opening in a copy, in 3D: the same dashed hairline as on the plan, drawn on both
 * faces of the wall (an opening) or round the original wall's body (a wall), with the same label. Takes no clicks.
 */
import { Html, Line } from '@react-three/drei';
import { useTranslation } from 'react-i18next';
import { worldToMm } from '../core/units';
import type { Point } from '../geometry/openingGeometry';
import { DEFAULT_WALL_HEIGHT_MM } from '../../3d/utils/sceneModel';
import { useOriginalGhosts } from './useOriginals';
import { useEarlierPreview } from '../earlier/earlierPreview';
import { originalLabel } from './originalLabel';
import type { OriginalGhost } from './originalParts';

const INK = '#4b5563';
type V3 = [number, number, number];

const at = (p: Point, y: number): V3 => [worldToMm(p.x), y, worldToMm(p.y)];

/** A rectangle standing on the plan edge a→b, from `bottom` to `top` (mm). */
const upright = (a: Point, b: Point, bottom: number, top: number): V3[] => [at(a, bottom), at(b, bottom), at(b, top), at(a, top), at(a, bottom)];

/** An opening's outline on both faces of its wall: the plan quad's sides along the wall. */
const bothFaces = (q: Point[], bottom: number, top: number): V3[][] => [upright(q[0], q[1], bottom, top), upright(q[3], q[2], bottom, top)];

function lines(g: OriginalGhost): { points: V3[]; dashed: boolean }[] {
  const q = g.outline;
  // A thing's earlier place: its footprint on the floor.
  if (g.kind === 'object') return [{ points: [...q, q[0]].map((p) => at(p, 1)), dashed: true }];
  if (g.kind === 'opening') {
    const sill = g.original.sillMM ?? 0;
    return bothFaces(q, sill, sill + g.original.heightMM).map((points) => ({ points, dashed: true }));
  }
  const h = g.original.heightMM || DEFAULT_WALL_HEIGHT_MM;
  const ring = (y: number): V3[] => [...q, q[0]].map((p) => at(p, y));
  const posts = q.map((p) => [at(p, 0), at(p, h)]);
  return [
    { points: ring(1), dashed: true },
    { points: ring(h), dashed: true },
    ...posts.map((points) => ({ points, dashed: true })),
    ...g.openings.flatMap((o) => bothFaces(o.outline, o.sillMM, o.sillMM + o.heightMM).map((points) => ({ points, dashed: false }))),
  ];
}

export function OriginalGhost3D() {
  const { t } = useTranslation();
  const originals = useOriginalGhosts();
  const earlier = useEarlierPreview((s) => s.ghosts);
  const ghosts = earlier.length ? earlier : originals;
  if (!ghosts.length) return null;
  return (
    <group name="original-ghosts">
      {ghosts.map((g) => {
        const top = g.kind === 'opening' ? (g.original.sillMM ?? 0) + g.original.heightMM : g.kind === 'object' ? 0 : g.original.heightMM || DEFAULT_WALL_HEIGHT_MM;
        const mid = g.outline.reduce((a, p) => ({ x: a.x + p.x / g.outline.length, y: a.y + p.y / g.outline.length }), { x: 0, y: 0 });
        return (
          <group key={g.id}>
            {lines(g).map((l, i) => (
              <Line key={i} points={l.points} color={INK} lineWidth={1.2} dashed={l.dashed} dashSize={60} gapSize={40} raycast={() => null} />
            ))}
            <Html position={at(mid, top + 120)} center zIndexRange={[15, 5]} style={{ pointerEvents: 'none' }}>
              <div className="whitespace-nowrap rounded bg-white/90 px-1.5 py-0.5 text-[11px] text-gray-600" data-testid="original-ghost-3d">
                {originalLabel(t, g)}
              </div>
            </Html>
          </group>
        );
      })}
    </group>
  );
}
