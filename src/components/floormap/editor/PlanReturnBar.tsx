/**
 * The line after a plan-only tool took you here from 3D or the wall view (beslut-fable-2026-11-30 § 4):
 * why the view changed, and the way back. It stays while the tool is in hand and until the first click after.
 */
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import { useFloorMapStore } from '../store';
import { goBack, useViewJump, type JumpReason } from './viewJump';

const WHY: Record<JumpReason, [string, string]> = {
  wall: ['floormap.planReturn.wall', 'Väggar ritas uppifrån'],
  room: ['floormap.planReturn.room', 'Rum ritas uppifrån'],
  opening: ['floormap.planReturn.opening', 'Dörrar och fönster sätts ut uppifrån'],
  measure: ['floormap.planReturn.measure', 'Du mäter uppifrån'],
  text: ['floormap.planReturn.text', 'Text skrivs i planen'],
  shapes: ['floormap.planReturn.shapes', 'Former ritas uppifrån'],
  import: ['floormap.planReturn.import', 'Ritningar läggs in i planen'],
};

export function PlanReturnBar() {
  const { t } = useTranslation();
  const back = useViewJump((s) => s.back);
  const activeTool = useFloorMapStore((s) => s.activeTool);
  const viewMode = useFloorMapStore((s) => s.viewMode);
  const barRef = useRef<HTMLDivElement>(null);
  const hadTool = useRef(false);

  // The tool put down (Esc, or done): the first click after that ends the line.
  useEffect(() => {
    if (!back) {
      hadTool.current = false;
      return;
    }
    if (activeTool !== 'select') {
      hadTool.current = true;
      return;
    }
    if (!hadTool.current && back.reason !== 'import') return;
    const onDown = (e: PointerEvent) => {
      if (barRef.current?.contains(e.target as Node)) return;
      useViewJump.getState().setBack(null);
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, [back, activeTool]);

  if (!back || viewMode !== 'floor') return null;
  const [key, fallback] = WHY[back.reason];
  return (
    <div
      ref={barRef}
      data-testid="plan-return-bar"
      className="absolute left-1/2 top-3 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border bg-white py-1 pl-3 pr-1 text-xs text-gray-700 shadow-md"
    >
      <span>{t(key, fallback)}</span>
      <button
        type="button"
        data-testid="plan-return-back"
        onClick={goBack}
        className="flex items-center gap-1 rounded-full px-2 py-1 font-medium text-primary transition-colors hover:bg-primary/10"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        {back.view === '3d' ? t('floormap.planReturn.back3d', 'Tillbaka till 3D') : t('floormap.planReturn.backWall', 'Tillbaka till väggvyn')}
      </button>
    </div>
  );
}
