/**
 * Objektdetaljer for a board (the user's own object, diy-object-is-a-board):
 * its measures as length × width × thickness and how it lies, its holes and
 * cut-outs, and the line a carpenter saws from. The material row above picks
 * the material and with it the usual thickness.
 */

import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Copy, Plus, X } from 'lucide-react';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { MIN_TYPED_MM, objectSizeUpdates, type ObjectSize } from '../editor/objects/objectSize';
import { isSlabMaterial } from '../canvas/utils/slabMaterials';
import {
  BOARD_MOUNTS,
  BOARD_THICKNESSES,
  boardCutLine,
  boardHolesOf,
  boardMeasures,
  boardMountOf,
  sizeForBoard,
  type BoardHole,
  type BoardMount,
} from '../objectLibrary/boards';
import { MmField } from './ObjectDetailsPanel';
import { Choice, Row } from './panelParts';

const mm = (v: number) => Math.round(v).toLocaleString('sv-SE');
/** A shelf goes up on the wall at this height unless told otherwise. */
const SHELF_HEIGHT_MM = 1200;

interface Props {
  shape: FloorMapShape;
  size: ObjectSize;
  disabled?: boolean;
  openId: string | null;
  toggle: (id: string) => void;
  /** The panel just opened on this board: the length is ready to type, like any object's width. */
  autoFocus?: boolean;
}

export function BoardRows({ shape, size, disabled, openId, toggle, autoFocus }: Props) {
  const { t } = useTranslation();
  const dims = { width: size.width, depth: size.depth ?? 0, height: size.height ?? 0, bottom: size.bottom ?? 0 };
  const mount = boardMountOf(shape, dims);
  const b = boardMeasures(mount, dims);
  const material = typeof shape.metadata?.material === 'string' ? (shape.metadata.material as string) : null;
  const holes = boardHolesOf(shape);
  const update = (next: Partial<ObjectSize>, metadata: Record<string, unknown> = {}) => {
    const shapes = useFloorMapStore.getState().shapes;
    const current = shapes.find((s) => s.id === shape.id) ?? shape;
    const updates = objectSizeUpdates(current, next, shapes) ?? {};
    execute('shape.update', { id: shape.id, updates: { ...updates, metadata: { ...current.metadata, ...updates.metadata, ...metadata } } });
  };
  const setMeasure = (patch: Parameters<typeof sizeForBoard>[1]) => update(sizeForBoard(mount, patch));
  const setMount = (next: BoardMount) => {
    const bottom = next === 'wall' ? (dims.bottom > 0 ? dims.bottom : SHELF_HEIGHT_MM) : 0;
    update({ ...sizeForBoard(next, b), bottom }, { boardMount: next });
  };
  const setHoles = (next: BoardHole[]) =>
    execute('shape.update', { id: shape.id, updates: { metadata: { ...shape.metadata, boardHoles: next.length ? next : undefined } } });

  const mountName = (m: BoardMount) => t(`boards.mount.${m}`);
  const holeText = (h: BoardHole) =>
    h.shape === 'circle'
      ? t('boards.holeCircle', 'hål ø{{d}} vid {{x}}/{{y}}', { d: mm(h.wMM), x: mm(h.xMM), y: mm(h.yMM) })
      : t('boards.holeRect', 'urtag {{w}} × {{h}} vid {{x}}/{{y}}', { w: mm(h.wMM), h: mm(h.hMM ?? h.wMM), x: mm(h.xMM), y: mm(h.yMM) });
  const cutLine = boardCutLine(b, material, holes, { material: (m) => t(`objectDetails.materials.${m}`, m).toLowerCase(), hole: holeText });
  const thicknesses = isSlabMaterial(material) ? BOARD_THICKNESSES[material] : null;

  const copy = () =>
    navigator.clipboard.writeText([shape.name?.trim() || t('objects.custom.box', 'Skiva'), cutLine].join('\n')).then(
      () => toast.success(t('groupCutList.copied', 'Kaplistan är kopierad')),
      () => toast.error(t('takeoff.copyFailed', 'Kunde inte kopiera'))
    );

  return (
    <>
      {/* Same row as any object's Mått (and open first like it): only the words are a board's. */}
      <Row
        id="object-size"
        label={t('objectDetails.size', 'Mått')}
        value={`${mm(b.lengthMM)} × ${mm(b.widthMM)} × ${mm(b.thicknessMM)} mm · ${mountName(mount).toLowerCase()}${mount === 'wall' ? ` ${mm(dims.bottom)}` : ''}`}
        open={openId === 'object-size'}
        onToggle={toggle}
      >
        <Choice
          label={t('boards.mountLabel', 'Läge')}
          options={BOARD_MOUNTS.map((m) => ({ value: m, label: mountName(m) }))}
          value={mount}
          onPick={setMount}
          disabled={disabled}
          testPrefix="board-mount"
        />
        <div className="mt-3 grid grid-cols-3 gap-x-2 gap-y-2.5">
          <MmField label={t('boards.length', 'Längd')} value={b.lengthMM} min={MIN_TYPED_MM} disabled={disabled} testId="object-details-width" autoFocus={autoFocus} onCommit={(v) => setMeasure({ lengthMM: v })} />
          <MmField label={t('boards.width', 'Bredd')} value={b.widthMM} min={MIN_TYPED_MM} disabled={disabled} testId="board-width" onCommit={(v) => setMeasure({ widthMM: v })} />
          <MmField label={t('boards.thickness', 'Tjocklek')} value={b.thicknessMM} min={MIN_TYPED_MM} disabled={disabled} testId="board-thickness" onCommit={(v) => setMeasure({ thicknessMM: v })} />
        </div>
        {thicknesses && (
          <Choice
            label={t('boards.soldIn', 'Säljs i')}
            options={[...thicknesses].sort((a, c) => a - c).map((v) => ({ value: String(v), label: `${v} mm` }))}
            value={thicknesses.includes(Math.round(b.thicknessMM)) ? String(Math.round(b.thicknessMM)) : null}
            onPick={(v) => setMeasure({ thicknessMM: Number(v) })}
            disabled={disabled}
            testPrefix="board-thickness-chip"
          />
        )}
        {mount === 'wall' && (
          <div className="mt-3 w-1/2 pr-1">
            <MmField label={t('boards.fromFloor', 'Höjd över golv')} value={dims.bottom} min={0} disabled={disabled} testId="board-bottom" onCommit={(v) => update({ bottom: v })} />
          </div>
        )}
      </Row>

      <Row
        id="board-holes"
        label={t('boards.holesRow', 'Hål och urtag')}
        value={holes.length ? holes.map(holeText).join(' · ') : t('boards.noHoles', 'inga')}
        unset={!holes.length}
        open={openId === 'board-holes'}
        onToggle={toggle}
      >
        <ul className="space-y-2" data-testid="board-holes">
          {holes.map((h, i) => (
            <li key={i} className="rounded-md border p-2">
              <div className="mb-1.5 flex items-center justify-between text-xs text-gray-700">
                <span>{h.shape === 'circle' ? t('boards.circle', 'Runt hål') : t('boards.rect', 'Rektangulärt urtag')}</span>
                {!disabled && (
                  <button type="button" onClick={() => setHoles(holes.filter((_, k) => k !== i))} className="flex h-6 w-6 items-center justify-center rounded text-gray-400 hover:bg-gray-100" aria-label={t('boards.removeHole', 'Ta bort')}>
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-2">
                <MmField label={t('boards.fromLeft', 'Från vänster')} value={h.xMM} min={0} disabled={disabled} testId={`board-hole-${i}-x`} onCommit={(v) => setHoles(holes.map((o, k) => (k === i ? { ...o, xMM: v } : o)))} />
                <MmField label={t('boards.fromTop', 'Från kanten')} value={h.yMM} min={0} disabled={disabled} testId={`board-hole-${i}-y`} onCommit={(v) => setHoles(holes.map((o, k) => (k === i ? { ...o, yMM: v } : o)))} />
                <MmField label={h.shape === 'circle' ? t('boards.diameter', 'Diameter') : t('boards.width', 'Bredd')} value={h.wMM} min={MIN_TYPED_MM} disabled={disabled} testId={`board-hole-${i}-w`} onCommit={(v) => setHoles(holes.map((o, k) => (k === i ? { ...o, wMM: v } : o)))} />
                {h.shape === 'rect' && (
                  <MmField label={t('boards.height', 'Höjd')} value={h.hMM ?? h.wMM} min={MIN_TYPED_MM} disabled={disabled} testId={`board-hole-${i}-h`} onCommit={(v) => setHoles(holes.map((o, k) => (k === i ? { ...o, hMM: v } : o)))} />
                )}
              </div>
            </li>
          ))}
        </ul>
        {!disabled && (
          <div className="mt-2 flex gap-2">
            <button type="button" className="flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs text-gray-700 hover:bg-gray-50" onClick={() => setHoles([...holes, { shape: 'circle', xMM: Math.round(b.lengthMM / 2), yMM: Math.round(b.widthMM / 2), wMM: 60 }])} data-testid="board-hole-add-circle">
              <Plus className="h-3.5 w-3.5" />
              {t('boards.addCircle', 'Runt hål')}
            </button>
            <button type="button" className="flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs text-gray-700 hover:bg-gray-50" onClick={() => setHoles([...holes, { shape: 'rect', xMM: Math.round(b.lengthMM / 2), yMM: Math.round(b.widthMM / 2), wMM: 100, hMM: 60 }])} data-testid="board-hole-add-rect">
              <Plus className="h-3.5 w-3.5" />
              {t('boards.addRect', 'Rektangulärt urtag')}
            </button>
          </div>
        )}
        <p className="mt-2 text-[11px] text-gray-500">{t('boards.holesHint', 'Mitten av hålet, mätt från skivans vänstra ände och från kanten närmast dig. Hamnar i kaplistan.')}</p>
      </Row>

      <Row id="board-cut" label={t('groupCutList.row', 'Kaplista')} value={cutLine} open={openId === 'board-cut'} onToggle={toggle}>
        <p className="text-[12px] tabular-nums text-gray-800" data-testid="board-cut-line">{cutLine}</p>
        <p className="mt-1.5 text-[11px] text-gray-500">{t('groupCutList.order', 'Antal × längd × bredd × tjocklek')}</p>
        <button type="button" onClick={copy} data-testid="board-cut-copy" className="mt-3 flex h-8 w-full items-center justify-center gap-1.5 rounded-md border text-[12px] text-gray-700 hover:bg-gray-50">
          <Copy className="h-3.5 w-3.5" />
          {t('worktopDetails.cut.copy', 'Kopiera kaplistan')}
        </button>
      </Row>
    </>
  );
}
