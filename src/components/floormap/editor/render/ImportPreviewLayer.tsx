/**
 * The walls, doors and windows the reader found, hairline grey under the
 * import's rooms stage (beslut L, 19 Oct): the rooms grew out of them, so a
 * room that runs out through a gap in the facade shows the gap. A wall is its
 * two faces, broken where an opening cuts it, with a jamb at each end; glass
 * is one line across. Never listening, never in the store: the walls stage
 * lays the real walls in.
 */
import React from 'react';
import { Group, Line } from 'react-konva';
import { useEditorUiStore } from '../state/uiStore';
import type { ImportPreview } from '../vectorImport';

const INK = '#9ca3af';

function wallLines(w: ImportPreview['walls'][number]): number[][] {
  const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1;
  const nx = (-(w.y2 - w.y1) / len) * (w.thickness / 2), ny = ((w.x2 - w.x1) / len) * (w.thickness / 2);
  const at = (t: number, side: number) => [w.x1 + (w.x2 - w.x1) * t + nx * side, w.y1 + (w.y2 - w.y1) * t + ny * side];
  const jamb = (t: number) => [...at(t, 1), ...at(t, -1)];
  const out: number[][] = [];
  let from = 0;
  for (const g of [...w.gaps, { t0: 1, t1: 1, glazed: false }]) {
    if (g.t0 > from) out.push([...at(from, 1), ...at(g.t0, 1)], [...at(from, -1), ...at(g.t0, -1)], jamb(from), jamb(g.t0));
    if (g.glazed) out.push([...at(g.t0, 0), ...at(g.t1, 0)]);
    from = Math.max(from, g.t1);
  }
  return out;
}

export const ImportPreviewLayer: React.FC<{ zoom: number }> = ({ zoom }) => {
  const preview = useEditorUiStore((s) => s.importPreview);
  if (!preview) return null;
  return (
    <Group listening={false}>
      {preview.walls.flatMap((w, i) =>
        wallLines(w).map((points, k) => <Line key={`${i}-${k}`} points={points} stroke={INK} strokeWidth={1 / zoom} perfectDrawEnabled={false} />)
      )}
    </Group>
  );
};
