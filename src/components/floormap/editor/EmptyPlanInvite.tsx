/**
 * An empty plan says so, in the middle of the board: draw a room or drop a
 * drawing (D1, canvas-surface-design-review + hidden-shapes-survive-delete-all).
 * A dashed outline of a sheet, one line, two quiet buttons; no card, no shadow,
 * nothing filled. It steps aside the moment a tool is out, a file is dragged
 * over or an import is under way, and never catches a click on the board.
 */

import { useTranslation } from 'react-i18next';
import { Square, Upload } from 'lucide-react';
import { useFloorMapStore } from '../store';
import { useDrawingHandoff } from './state/drawingHandoff';
import { useEditorUiStore } from './state/uiStore';
import { planIsEmpty } from './render/boardGeometry';

export function EmptyPlanInvite({ isReadOnly, hidden }: { isReadOnly?: boolean; hidden?: boolean }) {
  const { t } = useTranslation();
  const empty = useFloorMapStore((s) => planIsEmpty(s.shapes, s.currentPlanId));
  const loaded = useFloorMapStore((s) => !s.currentPlanId || s.loadedPlanId === s.currentPlanId);
  const tool = useFloorMapStore((s) => s.activeTool);
  const importing = useDrawingHandoff((s) => s.queue.length > 0 || !!s.folder);
  const importUi = useEditorUiStore((s) => !!s.importStages || !!s.importQuestions);
  if (!empty || !loaded || hidden || importing || importUi || tool !== 'select') return null;

  const btn =
    'pointer-events-auto inline-flex h-9 items-center gap-2 rounded-md border border-[color:var(--rf-invite-line)] bg-transparent px-3.5 text-[13px] text-[color:var(--rf-invite-ink)] transition-colors hover:border-[color:var(--rf-invite-ink)] hover:bg-[color:var(--rf-sheet)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--rf-invite-ink)]';

  return (
    <div className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center p-6" data-testid="empty-plan-invite">
      <div className="flex aspect-[1.414] w-[min(440px,70vw)] flex-col items-center justify-center gap-5 rounded-[2px] border border-dashed border-[color:var(--rf-invite-line)] px-6 text-center">
        <p className="max-w-[30ch] text-[15px] leading-snug text-[color:var(--rf-invite-ink)]">
          {isReadOnly
            ? t('floormap.emptyPlan.viewer', 'Inget är ritat på den här planen än.')
            : t('floormap.emptyPlan.title', 'Rita ett rum, eller släpp en ritning här')}
        </p>
        {!isReadOnly && (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button type="button" className={btn} onClick={() => useFloorMapStore.getState().setActiveTool('room')} data-testid="empty-plan-draw-room">
              <Square className="h-3.5 w-3.5" strokeWidth={1.5} />
              {t('floormap.emptyPlan.drawRoom', 'Rita ett rum')}
            </button>
            <button type="button" className={btn} onClick={() => useDrawingHandoff.getState().askForDrawing()} data-testid="empty-plan-upload">
              <Upload className="h-3.5 w-3.5" strokeWidth={1.5} />
              {t('floormap.emptyPlan.upload', 'Ladda upp en ritning')}
            </button>
          </div>
        )}
        {!isReadOnly && (
          <p className="text-[12px] text-[color:var(--rf-invite-muted)]">
            {t('floormap.emptyPlan.hint', 'PDF eller bild. Du får se vad den innehåller innan något läggs in.')}
          </p>
        )}
      </div>
    </div>
  );
}
