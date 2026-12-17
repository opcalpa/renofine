/**
 * "?" on the plan: the keys the editor actually listens to (ToolController and
 * the tools), in the reader's language. Opened from the keyboard only, so it
 * never takes room on the toolbar.
 */
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useEditorUiStore } from './state/uiStore';

const MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';

export function KeyboardShortcutsDialog() {
  const { t } = useTranslation();
  const open = useEditorUiStore((s) => s.shortcutsOpen);
  const setOpen = useEditorUiStore((s) => s.setShortcutsOpen);

  // The planner listens to Esc on the window too; the dialog closes on it whichever handler runs first.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, setOpen]);

  const groups: { title: string; rows: [string, string][] }[] = [
    {
      title: t('floormap.shortcuts.tools', 'Verktyg'),
      rows: [
        ['V  /  M', t('floormap.shortcuts.select', 'Markera och flytta')],
        ['W', t('floormap.shortcuts.wall', 'Rita väggar')],
        ['R', t('floormap.shortcuts.room', 'Rita ett rum')],
        ['D', t('floormap.shortcuts.door', 'Sätt in en dörr')],
        ['O', t('floormap.shortcuts.objects', 'Öppna objekten: skåp, vitvaror, el, möbler')],
        ['T', t('floormap.shortcuts.measure', 'Mät en sträcka')],
        ['K', t('floormap.shortcuts.calibrate', 'Sätt skalan på en ritning')],
        ['Esc', t('floormap.shortcuts.escape', 'Avsluta det du ritar och gå tillbaka till markera')],
      ],
    },
    {
      title: t('floormap.shortcuts.view', 'Se planen'),
      rows: [
        [t('floormap.shortcuts.spaceKey', 'Mellanslag + dra'), t('floormap.shortcuts.pan', 'Flytta planen')],
        [t('floormap.shortcuts.middleKey', 'Mittknappen + dra'), t('floormap.shortcuts.pan', 'Flytta planen')],
        [t('floormap.shortcuts.wheelKey', 'Scrollhjulet'), t('floormap.shortcuts.wheelPan', 'Flytta planen')],
        [`${MOD} + ${t('floormap.shortcuts.wheelKey', 'Scrollhjulet')}`, t('floormap.shortcuts.wheel', 'Zooma där pekaren är')],
        ['+  −', t('floormap.shortcuts.zoom', 'Zooma in och ut')],
        ['0', t('floormap.shortcuts.fit', 'Visa hela planen')],
      ],
    },
    {
      title: t('floormap.shortcuts.edit', 'Ändra'),
      rows: [
        [`${MOD} Z`, t('floormap.shortcuts.undo', 'Ångra')],
        [`${MOD} ⇧ Z`, t('floormap.shortcuts.redo', 'Gör om')],
        [`${MOD} C  /  ${MOD} V`, t('floormap.shortcuts.copy', 'Kopiera och klistra in')],
        [`${MOD} D`, t('floormap.shortcuts.duplicate', 'Lägg en kopia bredvid')],
        [`${MOD} A`, t('floormap.shortcuts.selectAll', 'Markera allt på planen')],
        [`${MOD} ⇧ H`, t('floormap.shortcuts.hide', 'Dölj det markerade')],
        [t('floormap.shortcuts.deleteKey', 'Delete'), t('floormap.shortcuts.delete', 'Ta bort det markerade')],
        [t('floormap.shortcuts.dragRight', 'Dra en ruta åt höger'), t('floormap.shortcuts.window', 'Markera det som ligger helt inuti')],
        [t('floormap.shortcuts.dragLeft', 'Dra en ruta åt vänster'), t('floormap.shortcuts.crossing', 'Markera allt rutan rör (streckad)')],
        [t('floormap.shortcuts.shiftDragKey', 'Shift + dra'), t('floormap.shortcuts.boxSelect3d', 'I 3D: markera saker i en ruta, aldrig väggen bakom')],
        [t('floormap.shortcuts.altLiftKey', '⌥ + dra pilen ↕'), t('floormap.shortcuts.altLift', 'Lyft en kopia rakt upp eller ner')],
        ['Shift', t('floormap.shortcuts.shift', 'Håll när du ritar: raka vinklar')],
      ],
    },
  ];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent size="md" className="max-h-[85dvh] overflow-y-auto md:max-h-[calc(100vh-14rem)]" data-testid="shortcuts-dialog">
        <DialogHeader>
          <DialogTitle>{t('floormap.shortcuts.title', 'Kortkommandon')}</DialogTitle>
          <DialogDescription>{t('floormap.shortcuts.hint', 'Tryck ? på planen för att visa dem igen.')}</DialogDescription>
        </DialogHeader>
        {groups.map((g) => (
          <section key={g.title} className="space-y-1">
            <h4 className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">{g.title}</h4>
            {g.rows.map(([key, what]) => (
              <div key={`${g.title}:${key}:${what}`} className="flex items-center justify-between gap-3 border-b border-gray-100 py-1.5 last:border-0">
                <span className="text-sm text-gray-700">{what}</span>
                <kbd className="shrink-0 rounded border bg-gray-50 px-1.5 py-0.5 font-mono text-[11px] text-gray-700">{key}</kbd>
              </div>
            ))}
          </section>
        ))}
      </DialogContent>
    </Dialog>
  );
}
