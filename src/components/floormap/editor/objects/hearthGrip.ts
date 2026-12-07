/**
 * Dragging the golvskydd's front edge in the plan (Carl 7 dec: "dra ut golvskyddet"): the hand says where the edge
 * goes, the golvskydd's reach follows in 10 mm steps (Cmd: to the millimetre), and the figure reads at the hand.
 */
import i18n from '@/i18n/config';
import { useFloorMapStore } from '../../store';
import { execute } from '../core/commands';
import { useEditorUiStore } from '../state/uiStore';
import { hearthFrontFromWorld, hearthOf, hearthWith } from './hearth';

export function dragHearthFront(id: string, at: { x: number; y: number }, free: boolean): void {
  const shape = useFloorMapStore.getState().shapes.find((s) => s.id === id);
  if (!shape) return;
  const frontMM = hearthFrontFromWorld(shape, at, free);
  if (frontMM === null) return;
  if (frontMM !== hearthOf(shape)?.frontMM) execute('shape.update', { id, updates: { metadata: hearthWith(shape, { frontMM }) } });
  const label = i18n.t('hearth.dragLabel', 'Golvskydd {{front}} mm ut', { front: frontMM.toLocaleString('sv-SE') }) as string;
  useEditorUiStore.getState().setDraft([], at, label);
}
