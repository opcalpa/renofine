/**
 * The line over 3D while a möbel is shown alone: what you see and the way back. While it stands, what is made
 * in 3D (a placed board, a copy, a shelf between) joins the möbel, so it is there when you look again.
 */
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from '../editor/state/uiStore';
import { joinNewParts, showRoomAgain } from './isolate';
import { isCommitting } from '../editor/core/executor';

export function IsolationBar() {
  const { t } = useTranslation();
  const groupId = useEditorUiStore((s) => s.isolatedGroupId);
  const name = useFloorMapStore((s) => {
    if (!groupId) return '';
    const leader = s.shapes.find((x) => x.groupId === groupId && x.isGroupLeader) ?? s.shapes.find((x) => x.groupId === groupId);
    return leader?.name?.trim() ?? '';
  });
  const empty = useFloorMapStore((s) => !!groupId && !s.shapes.some((x) => x.groupId === groupId));

  useEffect(() => {
    if (!groupId) return;
    let known = new Set(useFloorMapStore.getState().shapes.map((s) => s.id));
    return useFloorMapStore.subscribe((state) => {
      // Only what a command makes now joins: a board brought back by Ångra or Gör om, or loaded, stays where it was.
      const fresh = isCommitting() ? joinNewParts(known, state.shapes, groupId, state.currentPlanId) : [];
      known = new Set(state.shapes.map((s) => s.id));
      if (fresh.length) state.updateShapes(fresh.map((id) => ({ id, updates: { groupId, isGroupLeader: false } })));
    });
  }, [groupId]);

  // Everything in it deleted or undone away: nothing left to show alone.
  useEffect(() => {
    if (empty) showRoomAgain();
  }, [empty]);

  if (!groupId) return null;
  return (
    <div
      data-testid="isolation-bar"
      className="absolute left-1/2 top-3 z-20 flex -translate-x-1/2 items-center gap-3 rounded-lg border bg-white/95 px-3 py-1.5 text-sm shadow-sm"
    >
      <span className="text-gray-700">
        {name
          ? t('floormap.isolate.showingNamed', '{{name}} visas för sig. Platsen i planen står kvar.', { name })
          : t('floormap.isolate.showing', 'Bara möbeln visas. Platsen i planen står kvar.')}
      </span>
      <button type="button" data-testid="isolation-exit" className="font-medium text-primary hover:underline" onClick={showRoomAgain}>
        {t('floormap.isolate.exit', 'Visa rummet igen (Esc)')}
      </button>
    </div>
  );
}
