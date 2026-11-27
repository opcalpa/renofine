/**
 * "Dela väggen här" (beslut verktyg-och-objektmeny § 2): the app never splits a wall on its own, but you may. Both
 * pieces carry `cutByHand`, so "Väggar ritade i bitar" does not offer to join them again; "Slå ihop väggarna" still
 * does when you ask, and Ångra takes the cut back. The piece clicked on is selected, for the next step is nearly
 * always to change or remove it.
 */
import { v4 as uuidv4 } from 'uuid';
import i18n from '@/i18n/config';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { commit } from './core/executor';
import type { Patch } from './core/patches';
import { splitWallPatches } from './geometry/wallSplit';

const marked = (m: FloorMapShape['metadata']) => ({ ...m, cutByHand: true }) as FloorMapShape['metadata'];

export function splitWallByHand(wallId: string, t: number, clickT: number): void {
  const shapes = useFloorMapStore.getState().shapes;
  const wall = shapes.find((s) => s.id === wallId);
  if (!wall) return;
  const { patches, pieces } = splitWallPatches(wall, [t], shapes, uuidv4);
  if (pieces.length < 2) return;
  const cut: Patch[] = patches.map((p) => {
    if (p.op === 'add' && p.shape.type === 'wall') return { ...p, shape: { ...p.shape, metadata: marked(p.shape.metadata) } };
    if (p.op === 'update' && p.id === wall.id) return { ...p, after: { ...p.after, metadata: marked(p.after.metadata ?? wall.metadata) } };
    return p;
  });
  commit(i18n.t('contextMenu.splitWallUndo', 'Dela väggen'), cut);
  useFloorMapStore.getState().setSelectedShapeIds([clickT < t ? pieces[0].id : pieces[1].id]);
}
