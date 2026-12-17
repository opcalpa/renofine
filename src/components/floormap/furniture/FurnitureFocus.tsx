/**
 * Möbelläget (BACKLOG furniture-focus-mode-2026-11-23, steps 1–2): a group of
 * boards opened on its own. Three straight views to draw in, the room around
 * it grey, the chosen board's measures and place in mm, and the cut list.
 * "Klar" goes back to the plan with the furniture where it stands: nothing is
 * copied, the group in the room is what changes.
 *
 * Phone: the views, measures and cut list to look at; nothing moves.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RotateCw } from 'lucide-react';
import { toast } from 'sonner';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { commit } from '../editor/core/executor';
import { makeUpdatePatch } from '../editor/core/patches';
import { getObjectDef } from '../editor/objects/objectModel';
import { shownObjectName } from '../editor/objects/objectName';
import { MIN_TYPED_MM, objectSize } from '../editor/objects/objectSize';
import { boardMeasures, boardMountOf, isBoardId, sizeForBoard } from '../objectLibrary/boards';
import { MmField } from '../details/ObjectDetailsPanel';
import { GroupCutListRows } from '../details/GroupCutListRow';
import { useFurnitureFocus } from './focusStore';
import { FurnitureView } from './FurnitureView';
import {
  baseRotation,
  boardRole,
  boundsOf,
  boxOf,
  defaultTurn,
  FOCUS_VIEWS,
  frameOf,
  moveBox,
  placeUpdates,
  resizeUpdates,
  roomBoxes,
  type Box,
  type FocusView,
} from './furnitureGeometry';

const mm = (v: number) => Math.round(v).toLocaleString('sv-SE');

export function FurnitureFocus({ readOnly, className = '' }: { readOnly: boolean; className?: string }) {
  const groupId = useFurnitureFocus((s) => s.groupId);
  if (!groupId) return null;
  return <FocusBody key={groupId} groupId={groupId} readOnly={readOnly} className={className} />;
}

function FocusBody({ groupId, readOnly, className }: { groupId: string; readOnly: boolean; className: string }) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const { close, turn, turnFront } = useFurnitureFocus();
  const [view, setView] = useState<FocusView>('front');
  const [selId, setSelId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>('group-cut-list');

  const members = useMemo(() => shapes.filter((s) => s.groupId === groupId && s.metadata?.isUnifiedObject), [shapes, groupId]);
  // The front is chosen once, when the furniture opens: its back to the nearest wall.
  const [startTurn] = useState(() => defaultTurn(members, shapes.filter((s) => s.type === 'wall' && (!members[0]?.planId || s.planId === members[0].planId))));
  const frame = useMemo(() => frameOf(baseRotation(members) + 90 * (startTurn + turn)), [members, startTurn, turn]);
  const boxes = useMemo(() => members.flatMap((s) => boxOf(s, frame) ?? []), [members, frame]);
  const room = useMemo(() => roomBoxes(shapes, members, frame), [shapes, members, frame]);

  useEffect(() => {
    if (members.length === 0) close();
  }, [members.length, close]);

  const leader = members.find((s) => s.isGroupLeader);
  const name = leader?.name?.trim() || t('groupCutList.untitled', 'Eget objekt');
  const bb = boundsOf(boxes);
  const sel = members.find((s) => s.id === selId) ?? null;
  const selBox = boxes.find((b) => b.id === selId) ?? null;

  const boardName = useCallback(
    (s: FloorMapShape) => {
      const typed = s.name?.trim();
      const def = getObjectDef(s);
      const own = shownObjectName(typed, def, (k, f) => t(k, f));
      const box = boxes.find((b) => b.id === s.id);
      // The leader carries the group's name ("Nattduksbord"), not its own: it is named by where it sits.
      if (typed && def && typed !== def.name && !s.isGroupLeader) return own;
      return box ? t(`furniture.role.${boardRole(box, boxes)}`, own) : own;
    },
    [boxes, t]
  );

  const roomName = useCallback(
    (id: string) => {
      const s = shapes.find((x) => x.id === id);
      return s ? shownObjectName(s.name, getObjectDef(s), (k, f) => t(k, f), s) : '';
    },
    [shapes, t]
  );

  const [changes, setChanges] = useState(0);
  // Back in the room, a word that the furniture kept what was done to it (blind review: "Klar" said nothing).
  const done = useCallback(() => {
    if (changes > 0) toast.success(t('furniture.saved', '{{name}} står kvar i rummet med dina ändringar', { name }));
    close();
  }, [changes, close, name, t]);

  const place = useCallback(
    (id: string, next: Box) => {
      const all = useFloorMapStore.getState().shapes;
      const shape = all.find((s) => s.id === id);
      const from = shape && boxOf(shape, frame);
      const updates = shape && from ? placeUpdates(shape, from, next, frame) : null;
      if (shape && updates) {
        commit(t('furniture.moveBoard', 'Flytta skiva'), [makeUpdatePatch(shape, updates)]);
        setChanges((n) => n + 1);
      }
    },
    [frame, t]
  );

  // Arrows move the chosen board a millimetre in the view (Shift: ten); Esc goes back to the room.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        done();
        return;
      }
      const step = e.shiftKey ? 10 : 1;
      const arrows: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      const d = arrows[e.key];
      if (d || e.key === 'Delete' || e.key === 'Backspace') {
        // The plan behind must not move or lose what is selected there while the furniture is open.
        e.preventDefault();
        e.stopPropagation();
      }
      if (d && selBox && !readOnly) place(selBox.id, moveBox(selBox, view, d[0], d[1]));
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [done, place, selBox, view, readOnly]);

  const viewName: Record<FocusView, string> = {
    front: t('furniture.view.front', 'Framifrån'),
    side: t('furniture.view.side', 'Från sidan'),
    top: t('furniture.view.top', 'Ovanifrån'),
  };

  return (
    <div className={`rf-paper absolute z-[60] flex flex-col max-md:z-[230] ${className}`} data-testid="furniture-focus">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--rf-hairline)] bg-[var(--rf-surface)] px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] uppercase tracking-wide text-[var(--rf-fg-subtle)]">{t('furniture.eyebrow', 'Möbeln för sig')}</p>
          <h2 className="truncate text-base font-semibold" data-testid="furniture-focus-title">{name}</h2>
          <p className="text-xs text-[var(--rf-fg-muted)]">
            {t('furniture.summary', '{{count}} skivor', { count: members.length })}
            {bb && ` · ${t('groupCutList.outer', 'Yttermått')} ${mm(bb.a1 - bb.a0)} × ${mm(bb.b1 - bb.b0)} × ${mm(bb.z1 - bb.z0)} mm`}
          </p>
        </div>
        <button
          type="button"
          onClick={turnFront}
          data-testid="furniture-turn"
          className="flex h-9 items-center gap-1.5 rounded-md border border-[var(--rf-hairline)] px-3 text-sm text-[var(--rf-fg-muted)] hover:bg-[var(--rf-surface-2)]"
          title={t('furniture.turnHelp', 'Framifrån visar nästa sida av möbeln. Möbeln står kvar i rummet.')}
        >
          <RotateCw className="h-4 w-4" />
          {t('furniture.turn', 'Byt framsida')}
        </button>
        <button
          type="button"
          onClick={done}
          data-testid="furniture-done"
          className="h-9 rounded-md bg-[var(--rf-green)] px-4 text-sm font-medium text-white hover:opacity-90"
        >
          {t('furniture.done', 'Klar, visa i rummet')}
        </button>
      </header>

      <div className="flex min-h-0 flex-1 max-md:flex-col">
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-3 px-4 pt-3">
            <div className="inline-flex rounded-md border border-[var(--rf-hairline)] bg-[var(--rf-surface)] p-0.5" role="tablist">
              {FOCUS_VIEWS.map((v) => (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={view === v}
                  onClick={() => setView(v)}
                  data-testid={`furniture-view-${v}`}
                  className={`h-8 rounded px-3 text-sm ${view === v ? 'bg-[var(--rf-green-soft)] font-medium text-[var(--rf-green-soft-fg)]' : 'text-[var(--rf-fg-muted)] hover:text-[var(--rf-ink)]'}`}
                >
                  {viewName[v]}
                </button>
              ))}
            </div>
            <p className="truncate text-[11px] text-[var(--rf-fg-subtle)]">{t('furniture.roomHint', 'Rummet runt omkring syns grått och går inte att råka flytta.')}</p>
          </div>
          <div className="min-h-[320px] flex-1 p-2">
            {boxes.length > 0 && (
              <FurnitureView view={view} boxes={boxes} room={room} roomName={roomName} selId={selId} readOnly={readOnly} onSelect={setSelId} onPlace={place} />
            )}
          </div>
        </main>

        <aside className="w-80 shrink-0 overflow-y-auto border-l border-[var(--rf-hairline)] bg-[var(--rf-surface)] max-md:w-auto max-md:border-l-0 max-md:border-t">
          {sel && selBox && bb ? (
            <BoardPanel
              key={sel.id}
              shape={sel}
              box={selBox}
              others={boxes.filter((b) => b.id !== sel.id)}
              name={boardName(sel)}
              readOnly={readOnly}
              onPlace={(next) => place(sel.id, next)}
              onSize={(next) => {
                const all = useFloorMapStore.getState().shapes;
                const current = all.find((s) => s.id === sel.id);
                const updates = current ? resizeUpdates(current, next, all, frame) : null;
                if (current && updates) {
                  commit(t('furniture.resizeBoard', 'Ändra skivans mått'), [makeUpdatePatch(current, updates)]);
                  setChanges((n) => n + 1);
                }
              }}
            />
          ) : (
            <p className="px-4 py-4 text-[12px] text-[var(--rf-fg-muted)]">{t('furniture.pickHint', 'Klicka på en skiva för att se och ändra dess mått och plats.')}</p>
          )}

          <section className="border-t border-[var(--rf-hairline)] px-4 py-3">
            <h3 className="mb-1.5 text-[12px] font-semibold">{t('furniture.parts', 'Möbelns skivor (klicka = markera)')}</h3>
            <ul className="space-y-0.5" data-testid="furniture-parts">
              {members.map((s) => {
                const b = boxes.find((x) => x.id === s.id);
                const dims = b ? [b.a1 - b.a0, b.b1 - b.b0, b.z1 - b.z0].sort((p, q) => q - p).map(mm).join(' × ') : '';
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => setSelId(s.id)}
                      className={`flex w-full justify-between gap-2 rounded px-2 py-1 text-left text-[12px] ${s.id === selId ? 'bg-[var(--rf-green-soft)] text-[var(--rf-green-soft-fg)]' : 'hover:bg-[var(--rf-surface-2)]'}`}
                    >
                      <span className="truncate">{boardName(s)}</span>
                      <span className="shrink-0 tabular-nums text-[var(--rf-fg-muted)]">{dims}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          <div className="divide-y divide-gray-100 border-t border-[var(--rf-hairline)]">
            <GroupCutListRows members={members} name={name} openId={openId} toggle={(id) => setOpenId((o) => (o === id ? null : id))} />
          </div>
        </aside>
      </div>
    </div>
  );
}

function BoardPanel({
  shape,
  box,
  others,
  name,
  readOnly,
  onPlace,
  onSize,
}: {
  shape: FloorMapShape;
  box: Box;
  others: Box[];
  name: string;
  readOnly: boolean;
  onPlace: (next: Box) => void;
  onSize: (next: { width?: number; depth?: number; height?: number }) => void;
}) {
  const { t } = useTranslation();
  const size = objectSize(shape);
  const ref = boundsOf(others);
  if (!size) return null;
  const dims = { width: size.width, depth: size.depth ?? 0, height: size.height ?? 0, bottom: size.bottom ?? 0 };
  const isBoard = isBoardId(getObjectDef(shape)?.id);
  const mount = boardMountOf(shape, dims);
  const b = boardMeasures(mount, dims);
  const at = (dx: number, db: number, dz: number) => onPlace({ ...box, a0: box.a0 + dx, a1: box.a1 + dx, b0: box.b0 + db, b1: box.b1 + db, z0: box.z0 + dz, z1: box.z1 + dz });

  return (
    <section className="px-4 py-3" data-testid="furniture-board-panel">
      <p className="text-[11px] uppercase tracking-wide text-[var(--rf-fg-subtle)]">{t('furniture.chosen', 'Markerad skiva')}</p>
      <h3 className="mb-3 truncate text-sm font-semibold">{name}</h3>
      <div className="grid grid-cols-3 gap-x-2 gap-y-2.5">
        {isBoard ? (
          <>
            <MmField label={t('boards.length', 'Längd')} value={b.lengthMM} min={MIN_TYPED_MM} disabled={readOnly} testId="furniture-length" onCommit={(v) => onSize(sizeForBoard(mount, { lengthMM: v }))} />
            <MmField label={t('boards.width', 'Bredd')} value={b.widthMM} min={MIN_TYPED_MM} disabled={readOnly} testId="furniture-width" onCommit={(v) => onSize(sizeForBoard(mount, { widthMM: v }))} />
            <MmField label={t('boards.thickness', 'Tjocklek')} value={b.thicknessMM} min={MIN_TYPED_MM} disabled={readOnly} testId="furniture-thickness" onCommit={(v) => onSize(sizeForBoard(mount, { thicknessMM: v }))} />
          </>
        ) : (
          <>
            <MmField label={t('objectDetails.width', 'Bredd')} value={dims.width} min={MIN_TYPED_MM} disabled={readOnly} testId="furniture-length" onCommit={(v) => onSize({ width: v })} />
            <MmField label={t('objectDetails.depth', 'Djup')} value={dims.depth} min={MIN_TYPED_MM} disabled={readOnly} testId="furniture-width" onCommit={(v) => onSize({ depth: v })} />
            <MmField label={t('objectDetails.height', 'Höjd')} value={dims.height} min={MIN_TYPED_MM} disabled={readOnly} testId="furniture-thickness" onCommit={(v) => onSize({ height: v })} />
          </>
        )}
        {ref && (
          <>
            <MmField label={t('furniture.fromLeft', 'Från vänster')} value={box.a0 - ref.a0} min={-5000} disabled={readOnly} testId="furniture-from-left" onCommit={(v) => at(v - (box.a0 - ref.a0), 0, 0)} />
            <MmField label={t('furniture.fromBack', 'Från bakkant')} value={box.b0 - ref.b0} min={-5000} disabled={readOnly} testId="furniture-from-back" onCommit={(v) => at(0, v - (box.b0 - ref.b0), 0)} />
          </>
        )}
        <MmField label={t('furniture.fromFloor', 'Underkant')} value={box.z0} min={0} disabled={readOnly} testId="furniture-from-floor" onCommit={(v) => at(0, 0, v - box.z0)} />
      </div>
      {ref && <p className="mt-2 text-[11px] text-[var(--rf-fg-subtle)]">{t('furniture.placeHelp', 'Till skivans närmaste kant: vänsterkant, bakkant och underkant. Vänster och bak räknas från de andra skivornas yttersta kant, sett framifrån.')}</p>}
    </section>
  );
}
