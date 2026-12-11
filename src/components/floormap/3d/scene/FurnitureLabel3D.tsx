/**
 * A whole furniture selected in 3D: its name, its size and the row at the click, as one thing gets (blind review
 * 8 dec: the bed cabinet showed only an outline and a lift arrow, so copy and turn were found by guessing a
 * right-click). Over the middle of the top of the lot, above the lift arrow.
 */
import { Html } from '@react-three/drei';
import type { SceneObject } from '../utils/sceneObjects';
import type { FloorMapShape } from '../../types';
import { SelectionRow3D } from './SelectionRow3D';
import { wholeGroupName } from '../ObjectMenu3D';
import { NameEdit3D } from './NameEdit3D';
import { execute } from '../../editor/core/commands';

const Z_RANGE = [15, 5];

interface Props {
  selectedIds: string[];
  shapes: FloorMapShape[];
  objects: SceneObject[];
  portal: React.MutableRefObject<HTMLElement>;
  onMenu: (x: number, y: number) => void;
  /** Absent when the plan is read-only. */
  renameTitle?: string;
}

/** The furniture's size in its own frame (its parts share one turn), mm. */
function sizeOf(parts: SceneObject[]) {
  const r = ((parts[0]?.rotationDeg ?? 0) * Math.PI) / 180;
  const ax = { x: Math.cos(r), z: Math.sin(r) };
  const az = { x: -Math.sin(r), z: Math.cos(r) };
  let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
  for (const p of parts) {
    const a = p.centerX * ax.x + p.centerY * ax.z;
    const b = p.centerX * az.x + p.centerY * az.z;
    minA = Math.min(minA, a - p.width / 2);
    maxA = Math.max(maxA, a + p.width / 2);
    minB = Math.min(minB, b - p.depth / 2);
    maxB = Math.max(maxB, b + p.depth / 2);
  }
  const bottom = Math.min(...parts.map((p) => p.bottom));
  const top = Math.max(...parts.map((p) => p.bottom + p.height));
  return { width: maxA - minA, depth: maxB - minB, height: top - bottom, top };
}

export function FurnitureLabel3D({ selectedIds, shapes, objects, portal, onMenu, renameTitle }: Props) {
  if (selectedIds.length < 2) return null;
  const picked = shapes.filter((s) => selectedIds.includes(s.id));
  const name = wholeGroupName(picked);
  const groupId = picked[0]?.groupId;
  // Only a whole furniture: every part of one group, and nothing else.
  if (!name || !groupId || shapes.some((s) => s.groupId === groupId && !selectedIds.includes(s.id))) return null;
  const leader = picked.find((s) => s.isGroupLeader);
  const parts = objects.filter((o) => selectedIds.includes(o.id));
  if (!parts.length) return null;
  const size = sizeOf(parts);
  const x = parts.reduce((s, p) => s + p.centerX, 0) / parts.length;
  const z = parts.reduce((s, p) => s + p.centerY, 0) / parts.length;
  return (
    <Html position={[x, size.top, z]} portal={portal} zIndexRange={Z_RANGE} pointerEvents="none">
      <div
        data-testid="3d-furniture-name"
        className="pointer-events-none -translate-x-1/2 -translate-y-[calc(100%+44px)] whitespace-nowrap bg-white/85 px-1 text-center text-[11px] leading-4 text-blue-600"
      >
        <NameEdit3D
          name={name}
          testId="3d-furniture-name"
          title={renameTitle}
          onRename={renameTitle && leader && !leader.locked ? (next) => execute('shape.update', { id: leader.id, updates: { name: next, templateInfo: leader.templateInfo ? { ...leader.templateInfo, templateName: next } : undefined } }) : undefined}
        />
        <div data-testid="3d-furniture-size" className="tabular-nums text-gray-700">
          {Math.round(size.width)} × {Math.round(size.depth)} × {Math.round(size.height)} mm
        </div>
        <SelectionRow3D id={parts[0].id} ids={parts.map((p) => p.id)} canRotate onMenu={onMenu} />
      </div>
    </Html>
  );
}
