/**
 * While the import's dock asks which length of a wall holds (krockfrågan), the wall view shows both on
 * the wall: the plan's wall as it stands, and the view's length dashed over it in the question's red,
 * with its own measure line between the wall and the dimension above. The person sees what differs
 * while reading the question (Carl 22 okt: "samtidigt se visuellt vad som krockar").
 */

import { useTranslation } from 'react-i18next';
import { Group, Line, Rect, Text as KonvaText } from 'react-konva';

/** The question's colour on the plan (the asked-about outline): one colour means "this is what is asked". */
const ASKED = '#dc2626';
const mmText = (mm: number) => Math.round(mm).toLocaleString('sv-SE');

export function LengthCompareLines({
  frame,
  planMm,
  viewMm,
}: {
  frame: { wallX: number; wallY: number; wallWidth: number; wallHeight: number; effectiveScale: number };
  planMm: number;
  viewMm: number;
}) {
  const { t } = useTranslation();
  const { wallX, wallY, wallHeight, effectiveScale } = frame;
  const viewW = viewMm * effectiveScale;
  const planW = planMm * effectiveScale;
  const y = wallY - 18;
  const end = wallX + viewW;
  const label = t('elevationImport.compareView', 'vyn {{mm}}', { mm: mmText(viewMm) });
  return (
    <Group listening={false} name="length-compare">
      {/* The view's wall, dashed over the plan's. */}
      <Rect x={wallX} y={wallY} width={viewW} height={wallHeight} stroke={ASKED} strokeWidth={1.25} dash={[6, 4]} perfectDrawEnabled={false} />
      {/* What differs, faintly filled: the part the view adds, or the part it leaves out. */}
      <Rect
        x={wallX + Math.min(viewW, planW)}
        y={wallY}
        width={Math.abs(viewW - planW)}
        height={wallHeight}
        fill={ASKED}
        opacity={0.08}
        perfectDrawEnabled={false}
      />
      <Line points={[wallX, y, end, y]} stroke={ASKED} strokeWidth={1} dash={[4, 3]} perfectDrawEnabled={false} />
      <Line points={[wallX, y - 5, wallX, y + 5]} stroke={ASKED} strokeWidth={1} perfectDrawEnabled={false} />
      <Line points={[end, y - 5, end, y + 5]} stroke={ASKED} strokeWidth={1} perfectDrawEnabled={false} />
      <KonvaText x={Math.max(end, wallX + planW) + 8} y={y - 6} text={label} fontSize={12} fill={ASKED} />
    </Group>
  );
}
