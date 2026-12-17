/**
 * "Exportera som ritning" and "Rumsblad" (BACKLOG sheet-export-with-title-block,
 * room-sheet): the sheet shown as the paper it becomes, and downloaded as a
 * PDF in scale with its title block. One dialog for every sheet, opened from
 * the Visa menu (the sheet on screen) or from a room (its Rumsblad).
 *
 * What you see is what is sent: the preview and the PDF are drawn from the
 * same items (`buildDrawingSheet`), the preview as SVG, the PDF as lines.
 */

import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { useFloorMapStore } from '../../store';
import { useEditorUiStore } from '../state/uiStore';
import { buildDrawingSheet, roomsOnPlan, sheetName, type DrawingSheetChoice } from './sheetSpec';
import { planCutLists } from './cutListView';
import { SheetSvg } from './SheetSvg';
import { scaleLabel, SCALES, type PaperSize } from './sheetLayout';
import { pdfFileName, sheetsToPdf } from './sheetPdf';
import { defaultSheetClouds, sheetRevisions } from './sheetRevisions';
import type { SheetClouds } from './cloudView';
import { useShownChanges, useVersionsStore } from '../versions/versionsStore';
import { Checkbox } from '@/components/ui/checkbox';
import type { FloorMapShape } from '../../types';
import { instructionsOf } from '../instructions/callouts';
import { instructionLabel, useInstructionsShown } from '../instructions/InstructionCallouts';

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const choiceKey = (c: DrawingSheetChoice) => (c.kind === 'room' ? `room:${c.roomId}` : c.kind);
const choiceOf = (key: string): DrawingSheetChoice => (key.startsWith('room:') ? { kind: 'room', roomId: key.slice(5) } : { kind: key as DrawingSheetChoice['kind'] });

/** The project's name and address and who is drawing, read once when the dialog opens. */
function useTitleFields(projectId: string, projectName: string | undefined, open: boolean) {
  const [address, setAddress] = useState('');
  const [drawnBy, setDrawnBy] = useState('');
  const [project, setProject] = useState(projectName ?? '');
  useEffect(() => {
    if (!open) return;
    let active = true;
    (async () => {
      const [{ data: proj }, { data: auth }] = await Promise.all([
        supabase.from('projects').select('name, address, city').eq('id', projectId).maybeSingle(),
        supabase.auth.getUser(),
      ]);
      if (!active) return;
      if (proj) {
        if (!projectName && proj.name) setProject(proj.name);
        setAddress((a) => a || [proj.address, proj.city].filter(Boolean).join(', '));
      }
      const userId = auth.user?.id;
      if (!userId) return;
      const { data: profile } = await supabase.from('profiles').select('name').eq('user_id', userId).maybeSingle();
      if (active && profile?.name) setDrawnBy((d) => d || profile.name);
    })();
    return () => {
      active = false;
    };
  }, [open, projectId, projectName]);
  return { project, setProject, address, setAddress, drawnBy, setDrawnBy };
}

/**
 * The title block's revision rows from the plan's saved versions, whether the plan has moved on
 * from the newest, and the clouds the sheet can carry: the planner's own when they are on,
 * otherwise what this revision changed.
 */
function useSheetRevisions(open: boolean, shapes: FloorMapShape[], planId: string | null, date: string) {
  const { t } = useTranslation();
  const versions = useVersionsStore((s) => s.versions);
  const versionsPlan = useVersionsStore((s) => s.planId);
  const shown = useShownChanges();
  return useMemo(() => {
    const own = open && versionsPlan === planId ? versions : [];
    const now = shapes.filter((s) => !s.planId || s.planId === planId);
    const revisions = sheetRevisions({
      versions: own,
      now,
      today: date,
      firstIssue: t('drawingSheet.firstIssue', 'Första utgåvan'),
      t: t as unknown as Parameters<typeof sheetRevisions>[0]['t'],
    });
    const clouds: SheetClouds | null = shown?.changes.length
      ? { rev: shown.rev, fromRev: shown.from.rev, before: shown.before, after: shown.after, changes: shown.changes }
      : open
        ? defaultSheetClouds(own, now)
        : null;
    return { ...revisions, clouds };
  }, [open, versions, versionsPlan, planId, shapes, date, shown, t]);
}

const Segmented =<T extends string | number>({ value, options, onChange, testid }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; testid: string }) => (
  <div className="inline-flex h-9 items-center rounded-md border bg-white p-0.5" role="radiogroup" data-testid={testid}>
    {options.map((o) => (
      <button
        key={String(o.value)}
        type="button"
        role="radio"
        aria-checked={o.value === value}
        onClick={() => onChange(o.value)}
        className={`h-8 rounded px-3 text-sm transition-colors ${o.value === value ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
        data-testid={`${testid}-${o.value}`}
      >
        {o.label}
      </button>
    ))}
  </div>
);

export function DrawingSheetDialog({ projectId, projectName }: { projectId: string; projectName?: string }) {
  const { t } = useTranslation();
  const request = useEditorUiStore((s) => s.drawingSheet);
  const close = () => useEditorUiStore.getState().setDrawingSheet(null);
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const pxPerMm = useFloorMapStore((s) => s.scaleSettings.pixelsPerMm || 0.1);
  const open = !!request;
  // The sheet shows what the screen shows (blind designer 31 okt: Mått and Instruktioner were on, the PDF had neither).
  const lengths = useFloorMapStore((s) => (s.projectSettings.showDimensions ? s.projectSettings.dimensionReference : null));
  const hiddenCategories = useFloorMapStore((s) => s.projectSettings.hiddenObjectCategories);
  const instructionsShown = useInstructionsShown();

  const [choice, setChoice] = useState<DrawingSheetChoice>({ kind: 'plan' });
  const [paper, setPaper] = useState<PaperSize>('A3');
  const [scale, setScale] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const fields = useTitleFields(projectId, projectName, open);

  // Each opening starts from what was asked for, at the most detailed scale that fits.
  useEffect(() => {
    if (request) {
      setChoice(request);
      setScale(null);
    }
  }, [request]);

  const rooms = useMemo(() => roomsOnPlan(shapes, planId), [shapes, planId]);
  const hasWorktop = useMemo(() => open && planCutLists(shapes, planId, pxPerMm).length > 0, [open, shapes, planId, pxPerMm]);
  const date = today();
  const revs = useSheetRevisions(open, shapes, planId, date);
  const [revInput, setRevInput] = useState('');
  const [cloudsOn, setCloudsOn] = useState(true);
  useEffect(() => {
    if (!request) return;
    setRevInput('');
    setCloudsOn(true);
  }, [request]);
  const rev = revInput.trim().toLocaleUpperCase('sv-SE') || revs.rows[0].rev;
  const revRows = useMemo(() => revs.rows.map((r, i) => (i === 0 ? { ...r, rev } : r)), [revs.rows, rev]);
  const title = { project: fields.project, address: fields.address, drawnBy: fields.drawnBy, date, rev, revRows };
  const clouds = cloudsOn ? revs.clouds : null;

  const instructions = useMemo(
    () => (open && instructionsShown ? instructionsOf(shapes, planId, (s) => instructionLabel(s, t), hiddenCategories ?? []) : []),
    [open, instructionsShown, shapes, planId, hiddenCategories, t],
  );
  const page = useMemo(
    () => (open ? buildDrawingSheet({ ...choice, shapes, planId, pxPerMm, paper, scale, title, clouds, lengths, instructions, t }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [open, choice, shapes, planId, pxPerMm, paper, scale, title.project, title.address, title.drawnBy, revRows, clouds, lengths, instructions, t],
  );
  const name = sheetName(choice, shapes, t);

  const download = async () => {
    if (!page) return;
    setBusy(true);
    try {
      const doc = await sheetsToPdf(page.pages, { title: name, author: fields.drawnBy });
      const file = pdfFileName(name, date);
      doc.save(file);
      toast.success(t('drawingSheet.downloaded', 'Ritningen är nedladdad: {{file}}', { file }));
    } catch (error) {
      console.error('Drawing PDF failed:', error);
      toast.error(t('drawingSheet.downloadFailed', 'Kunde inte göra PDF:en. Försök igen.'));
    } finally {
      setBusy(false);
    }
  };

  const sheetOptions = [
    { key: 'plan', label: t('sheets.plan', 'Planritning') },
    { key: 'floor', label: t('sheets.floor', 'Golv') },
    { key: 'electrical', label: t('sheets.electrical', 'El & tak') },
    ...rooms.map((r) => ({ key: `room:${r.id}`, label: t('drawingSheet.roomSheetOf', 'Rumsblad {{room}}', { room: r.name ?? '' }) })),
    ...(hasWorktop || choice.kind === 'worktop' ? [{ key: 'worktop', label: t('drawingSheet.worktopSheet', 'Bänkskivans kaplista') }] : []),
  ];

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent size="7xl" className="flex h-[92dvh] max-h-[92dvh] flex-col gap-3 overflow-hidden md:mt-6 md:h-[calc(100vh-11rem)] md:max-h-[calc(100vh-11rem)]" data-testid="drawing-sheet-dialog">
        <DialogHeader>
          <DialogTitle>{t('drawingSheet.title', 'Ritning i skala, att skriva ut eller skicka')}</DialogTitle>
          <DialogDescription>
            {t('drawingSheet.description', 'Så här blir bladet på papper. Skriv ut det i 100 % så stämmer måtten med linjal i vald skala.')}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
          <label className="flex min-w-[12rem] flex-col gap-1 text-xs text-gray-500">
            {t('drawingSheet.sheetLabel', 'Blad')}
            <Select value={choiceKey(choice)} onValueChange={(k) => { setChoice(choiceOf(k)); setScale(null); }}>
              <SelectTrigger className="h-9 text-sm text-gray-900" data-testid="drawing-sheet-choice">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="z-[80]">
                {sheetOptions.map((o) => (
                  <SelectItem key={o.key} value={o.key} data-testid={`drawing-sheet-option-${o.key.split(':')[0]}`}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
          <div className="flex flex-col gap-1 text-xs text-gray-500">
            {t('drawingSheet.paperLabel', 'Papper')}
            <Segmented value={paper} onChange={(p) => { setPaper(p); setScale(null); }} testid="drawing-sheet-paper" options={[{ value: 'A3', label: 'A3' }, { value: 'A4', label: 'A4' }]} />
          </div>
          <div className="flex flex-col gap-1 text-xs text-gray-500">
            {t('drawingSheet.scaleLabel', 'Skala')}
            <Segmented
              value={scale ?? 0}
              onChange={(s) => setScale(s || null)}
              testid="drawing-sheet-scale"
              options={[
                { value: 0, label: page && !scale ? t('drawingSheet.scaleAuto', 'Störst som får plats ({{scale}})', { scale: scaleLabel(page.scale) }) : t('drawingSheet.scaleAutoShort', 'Störst som får plats') },
                ...SCALES.map((s) => ({ value: s, label: scaleLabel(s) })),
              ]}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_1fr_6rem]">
          <Input value={fields.project} onChange={(e) => fields.setProject(e.target.value)} placeholder={t('drawingSheet.project', 'Projekt')} aria-label={t('drawingSheet.project', 'Projekt')} className="h-8 text-sm" />
          <Input value={fields.address} onChange={(e) => fields.setAddress(e.target.value)} placeholder={t('drawingSheet.addressPlaceholder', 'Adress (skrivs i ritningshuvudet)')} aria-label={t('drawingSheet.address', 'Adress')} className="h-8 text-sm" />
          <Input value={fields.drawnBy} onChange={(e) => fields.setDrawnBy(e.target.value)} placeholder={t('drawingSheet.drawnByPlaceholder', 'Ritad av (ditt namn)')} aria-label={t('drawingSheet.drawnBy', 'Ritad av')} className="h-8 text-sm" />
          <Input
            value={revInput}
            onChange={(e) => setRevInput(e.target.value.slice(0, 3))}
            placeholder={t('drawingSheet.revPlaceholder', 'Rev {{rev}}', { rev: revs.rows[0].rev })}
            aria-label={t('drawingSheet.revLabel', 'Revision (bokstaven i ritningshuvudet)')}
            className="h-8 text-sm"
            data-testid="drawing-sheet-rev"
          />
        </div>

        {revs.clouds && choice.kind !== 'worktop' && (
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <Checkbox checked={cloudsOn} onCheckedChange={(v) => setCloudsOn(v === true)} data-testid="drawing-sheet-clouds" />
            {t('drawingSheet.cloudsToggle', 'Rita moln runt det som ändrats sedan rev {{from}}, märkta {{rev}}, så snickaren ser ändringarna', {
              from: revs.clouds.fromRev,
              rev: revs.clouds.rev,
            })}
          </label>
        )}

        {revs.changedSince && (
          <p className="text-xs text-gray-600" data-testid="drawing-sheet-rev-hint">
            {t('drawingSheet.revChanged', 'Ritningen har ändrats sedan rev {{from}}, så bladet går ut som rev {{rev}} med raden "{{changes}}". Spara den som rev {{rev}} under Versioner, så kan byggaren jämföra med den senare.', {
              from: revs.changedSince.rev,
              rev: revs.rows[0].rev,
              changes: revs.rows[0].text,
            })}
          </p>
        )}

        <div className="min-h-0 flex-1 rounded-md bg-[#eceae4] p-2 md:p-4">
          {page && !page.empty ? (
            <div className={`flex h-full gap-3 ${page.pages.length > 1 ? 'flex-col overflow-y-auto md:flex-row md:overflow-hidden' : ''}`}>
              {page.pages.map((p, i) => (
                <SheetSvg key={i} page={p} testid={i === 0 ? 'drawing-sheet-svg' : `drawing-sheet-svg-page-${i + 1}`} className={`block w-full min-w-0 flex-1 ${page.pages.length > 1 ? 'min-h-[40dvh] md:min-h-0' : ''} h-full`} />
              ))}
            </div>
          ) : (
            <p className="py-16 text-center text-sm text-gray-500" data-testid="drawing-sheet-empty">
              {choice.kind === 'worktop'
                ? t('drawingSheet.noWorktop', 'Det finns ingen bänkskiva på planen än. Ställ underskåp i rad, så blir det en.')
                : t('drawingSheet.nothing', 'Det finns inget att rita på det här bladet än.')}
            </p>
          )}
        </div>

        {page && !page.empty && choice.kind === 'room' && page.fits && (
          <p className="text-xs text-gray-600" data-testid="drawing-sheet-pages">
            {page.pages.length > 1
              ? t('drawingSheet.twoPages', 'Rummet ryms inte på ett blad i {{scale}}, så Rumsbladet går på två sidor: väggarna på den första, planen och taket på den andra.', { scale: scaleLabel(page.scale) })
              : t('drawingSheet.onePage', 'Hela rummet ryms på ett blad i {{scale}}.', { scale: scaleLabel(page.scale) })}
          </p>
        )}

        {page && !page.empty && !page.fits && (
          <p className="text-xs text-amber-700" data-testid="drawing-sheet-too-big">
            {t('drawingSheet.tooBig', 'Ritningen får inte plats på {{paper}} i {{scale}}. Välj större papper eller {{next}}, annars hamnar en del utanför bladet.', {
              paper,
              scale: scaleLabel(page.scale),
              next: paper === 'A4' ? 'A3' : scaleLabel(SCALES.find((x) => x > page.scale) ?? 100),
            })}
          </p>
        )}

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={close}>
            {t('common.close', 'Stäng')}
          </Button>
          <Button onClick={download} disabled={!page || page.empty || busy} data-testid="drawing-sheet-download">
            <Download className="mr-1.5 h-4 w-4" />
            {busy ? t('drawingSheet.downloading', 'Gör PDF …') : page && page.pages.length > 1
                ? t('drawingSheet.downloadPages', 'Ladda ner PDF i {{scale}} ({{n}} sidor)', { scale: scaleLabel(page.scale), n: page.pages.length })
                : t('drawingSheet.download', 'Ladda ner PDF i {{scale}}', { scale: page ? scaleLabel(page.scale) : '' })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
