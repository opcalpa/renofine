/**
 * The rows a site-built group adds to the panel for several selected: its
 * outer measure and its boards as a cut list to copy (see groupCutList.ts).
 */

import { useTranslation } from 'react-i18next';
import { Copy, Maximize2 } from 'lucide-react';
import { toast } from 'sonner';
import type { FloorMapShape } from '../types';
import { rodLine } from '../editor/objects/rodForm';
import { groupCutList, MAX_BOARD_MM } from '../editor/objects/groupCutList';
import { Row } from './panelParts';
import { useFurnitureFocus } from '../furniture/focusStore';

const mm = (v: number) => Math.round(v).toLocaleString('sv-SE');

export function GroupCutListRows({
  members,
  name,
  openId,
  toggle,
  focusable = false,
}: {
  members: FloorMapShape[];
  name: string;
  /** In the plan's panel: a button that opens the furniture on its own (not inside the focus itself). */
  focusable?: boolean;
  openId: string | null;
  toggle: (id: string) => void;
}) {
  const { t } = useTranslation();
  const list = groupCutList(members);
  if (!list) return null;
  const material = (m: string | null) => (m ? t(`objectDetails.materials.${m}`, m).toLowerCase() : '');
  const corners = (radii: number[]) =>
    radii.length
      ? ` · ${t('groupCutList.corners', '{{count}} rundade hörn r {{mm}}', { count: radii.length, mm: [...new Set(radii)].map(mm).join('/') })}`
      : '';
  const lines = list.boards.map((b) =>
    b.rod
      ? `${b.count} × ${rodLine(b.rod.form, b.rod.acrossMM, b.rod.upMM, b.lengthMM, b.material, (k, f) => t(k, f))}`
      : b.isBlock
      ? `${b.count} × ${t('groupCutList.block', 'kropp')} ${mm(b.lengthMM)} × ${mm(b.widthMM)} × ${mm(b.thicknessMM)} mm${b.material ? ` ${material(b.material)}` : ''}${corners(b.cornerRadiiMM)}`
      : `${b.count} × ${mm(b.lengthMM)} × ${mm(b.widthMM)} × ${mm(b.thicknessMM)} mm${b.material ? ` ${material(b.material)}` : ''}${corners(b.cornerRadiiMM)}`
  );
  const hasBlocks = list.boards.some((b) => b.isBlock);
  const outer = `${mm(list.widthMM)} × ${mm(list.depthMM)} × ${mm(list.heightMM)} mm`;

  const copy = () => {
    const text = [name, `${t('groupCutList.outer', 'Yttermått')} ${outer}`, ...lines].join('\n');
    navigator.clipboard.writeText(text).then(
      () => toast.success(t('groupCutList.copied', 'Kaplistan är kopierad')),
      () => toast.error(t('takeoff.copyFailed', 'Kunde inte kopiera'))
    );
  };

  const groupId = members[0]?.groupId;
  return (
    <>
      {focusable && groupId && (
        <div className="px-4 py-3">
          <button
            type="button"
            onClick={() => useFurnitureFocus.getState().open(groupId)}
            data-testid="group-open-focus"
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md border text-[13px] font-medium text-gray-800 hover:bg-gray-50"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            {t('furniture.open', 'Rita möbeln för sig')}
          </button>
          <p className="mt-1.5 text-[11px] text-gray-500">{t('furniture.openHelp', 'Framifrån, från sidan och ovanifrån, med mått. Rummet syns grått runt om.')}</p>
        </div>
      )}
      <Row info id="group-outer" label={t('groupCutList.outer', 'Yttermått')} value={outer} open={openId === 'group-outer'} onToggle={toggle}>
        <p className="text-[12px] text-gray-600">
          {t('groupCutList.outerHelp', 'Bredd × djup × höjd över alla delar. Underkant {{mm}} mm från golvet.', { mm: mm(list.bottomMM) })}
        </p>
      </Row>
      <Row
        info
        id="group-cut-list"
        label={t('groupCutList.row', 'Kaplista')}
        value={t('groupCutList.count', '{{count}} skivor', { count: list.boardCount })}
        open={openId === 'group-cut-list'}
        onToggle={toggle}
      >
        <ul className="space-y-1 text-[12px] tabular-nums text-gray-800" data-testid="group-cut-list">
          {lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        <p className="mt-1.5 text-[11px] text-gray-500">{t('groupCutList.order', 'Antal × längd × bredd × tjocklek')}</p>
        {hasBlocks && (
          <p className="mt-1 text-[11px] text-gray-500">
            {t('groupCutList.blockHelp', 'En kropp är tjockare än en skiva ({{mm}} mm). Rita den som skivor för att få dem i kaplistan.', { mm: MAX_BOARD_MM })}
          </p>
        )}
        <button
          type="button"
          onClick={copy}
          data-testid="group-cut-list-copy"
          className="mt-3 flex h-8 w-full items-center justify-center gap-1.5 rounded-md border text-[12px] text-gray-700 hover:bg-gray-50"
        >
          <Copy className="h-3.5 w-3.5" />
          {t('groupCutList.copy', 'Kopiera kaplistan')}
        </button>
      </Row>
    </>
  );
}
