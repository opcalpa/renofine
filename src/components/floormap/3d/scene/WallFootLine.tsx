/**
 * Möbelvyn (beslut 2 dec kväll): the wall a möbel's parts hang on is a hairline where its foot stands, not a body.
 * The parts keep their place on it; the wall neither hides half the turn round the möbel nor takes clicks.
 */
import { Line } from '@react-three/drei';
import type { FloorMapShape, LineCoordinates } from '../../types';
import { OBJECT_STYLE } from '../../objectLibrary/grammar/objectStyle';

const LIFT_MM = 1;

/** `color`: Visa bara rummet draws the rest of the home fainter than the möbel view's walls. */
export function WallFootLine({ wall, color = OBJECT_STYLE.ink }: { wall: FloorMapShape; color?: string }) {
  const c = wall.coordinates as LineCoordinates | undefined;
  if (!c || typeof c.x1 !== 'number') return null;
  const len = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  if (len < 1) return null;
  const half = (wall.thicknessMM || 150) / 2;
  const nx = (-(c.y2 - c.y1) / len) * half, ny = ((c.x2 - c.x1) / len) * half;
  const at = (x: number, y: number): [number, number, number] => [x, LIFT_MM, y];
  const points = [at(c.x1 + nx, c.y1 + ny), at(c.x2 + nx, c.y2 + ny), at(c.x2 - nx, c.y2 - ny), at(c.x1 - nx, c.y1 - ny), at(c.x1 + nx, c.y1 + ny)];
  return <Line points={points} color={color} lineWidth={1} raycast={() => null} />;
}
