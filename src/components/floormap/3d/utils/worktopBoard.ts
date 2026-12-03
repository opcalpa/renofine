/** A worktop copied (⌘C, dom 3 dec § 2.3) becomes an ordinary loose board: the same thing one could draw by hand. */

import { mmToWorld } from '../../editor/core/units';
import { buildObjectShape } from '../../editor/objects/objectModel';
import { CUSTOM_BOX } from '../../objectLibrary/definitions/custom';
import { useFloorMapStore } from '../../store';
import type { SceneWorktop } from './sceneWorktops';
/** A loose board with the worktop's length, depth, thickness and material, where the worktop lies. */
export function worktopAsBoard(w: SceneWorktop) {
  const { currentPlanId } = useFloorMapStore.getState();
  const center = { x: mmToWorld(w.centerX), y: mmToWorld(w.centerY) };
  const board = buildObjectShape(CUSTOM_BOX, center, w.rotationDeg, currentPlanId ?? undefined, null, 0);
  return {
    ...board,
    name: CUSTOM_BOX.name,
    ...(w.color ? { color: w.color } : {}),
    metadata: {
      ...board.metadata,
      customWidthMM: Math.round(w.length),
      customDepthMM: Math.round(w.depth),
      elevationHeight: Math.round(w.thickness),
      elevationBottom: Math.round(w.bottom),
      ...(w.spec?.material ? { material: w.spec.material } : {}),
    },
  };
}
