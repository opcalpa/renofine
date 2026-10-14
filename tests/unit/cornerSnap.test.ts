/**
 * A dragged corner keeps its walls straight (Carl 14 Oct 2026): after an
 * import the wall ends sit off the grid, so a corner dropped on the grid left
 * the wall a hair crooked and nothing could pull it straight again.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { snap } from '@/components/floormap/editor/snapping/SnapEngine';

const PX_PER_MM = 0.1;
const st = useFloorMapStore.getState();
useFloorMapStore.setState({
  scaleSettings: { ...st.scaleSettings, pixelsPerMm: PX_PER_MM },
  viewState: { ...st.viewState, zoom: 1 },
  projectSettings: { ...st.projectSettings, snapEnabled: true, gridInterval: 100 },
});

const w = (xMm: number, yMm: number) => ({ x: xMm * PX_PER_MM, y: yMm * PX_PER_MM });
const mm = (p: { x: number; y: number }) => [Math.round(p.x / PX_PER_MM), Math.round(p.y / PX_PER_MM)];

test('a corner between two off-grid walls lands where both are straight', () => {
  // Wall 1 runs right from (13, 7); wall 2 runs up from (3017, 2411).
  const r = snap({ point: w(3060, 40), anchors: [w(13, 7), w(3017, 2411)] });
  assert.deepEqual(mm(r.point), [3017, 7]);
});

test('one wall nearly square keeps that wall straight', () => {
  // Only the first wall is near 0°; the second is far off any square angle.
  const r = snap({ point: w(3060, 40), anchors: [w(13, 7), w(1000, 3000)] });
  assert.equal(mm(r.point)[1], 7);
});

test('Cmd/Ctrl drags freely', () => {
  const r = snap({ point: w(3060, 40), anchors: [w(13, 7), w(3017, 2411)], disabled: true });
  assert.deepEqual(mm(r.point), [3060, 40]);
});
