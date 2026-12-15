/**
 * EditorToolbar — the single v2 left rail (replaces SimpleToolbar/
 * HomeownerToolbar when the v2 editor is active).
 *
 * Industry-consensus layout (Floorplanner/RoomSketcher/Figma research):
 * max 8 slots — Välj, Vägg, Rum, Öppning (flyout: dörr/fönster/skjut/passage),
 * Objekt (library panel), Mät, Text, and "Ladda upp en ritning" (one door in
 * for every drawing; tracing, scale and AI are offered on the picture it lays
 * down) — plus undo/redo at the bottom. Everything object- or
 * plan-specific lives in contextual UI (floating selection toolbar, top-bar
 * view settings), never in the rail.
 */

import { forwardRef, useEffect, useRef, useState } from 'react';
import {
  Armchair,
  BrickWall,
  Circle,
  DoorOpen,
  FileInput,
  Minus,
  MousePointer2,
  Redo2,
  Ruler,
  Search,
  Shapes,
  Square,
  Type,
  Undo2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useFloorMapStore } from '../store';
import { Tool } from '../types';
import { ObjectLibraryPanel } from '../objectLibrary/ObjectLibraryPanel';
import { OwnTemplatesShelf } from './OwnTemplates';
import { undo, redo } from './core/executor';
import { useEditorUiStore } from './state/uiStore';
import { DrawingImport } from './DrawingImport';
import { useGuestProposal } from './proposals/guestProposal';
import type { UnifiedObjectDefinition } from '../objectLibrary/types';
import { toPlanWith, useViewJump, type JumpReason, type PlanReturn } from './viewJump';

const OPENING_TOOLS: Array<{ tool: Tool; labelKey: string; fallback: string }> = [
  { tool: 'door_line', labelKey: 'floormap.tools.door', fallback: 'Dörr' },
  { tool: 'window_line', labelKey: 'floormap.tools.window', fallback: 'Fönster' },
  { tool: 'sliding_door_line', labelKey: 'floormap.tools.slidingDoor', fallback: 'Skjutdörr' },
  { tool: 'opening_line', labelKey: 'floormap.tools.passage', fallback: 'Öppning' },
  { tool: 'niche_line', labelKey: 'floormap.tools.niche', fallback: 'Nisch' },
];

const SHAPE_TOOLS: Array<{ tool: Tool; icon: typeof Minus; labelKey: string; fallback: string }> = [
  { tool: 'line', icon: Minus, labelKey: 'floormap.tools.line', fallback: 'Linje' },
  { tool: 'rectangle', icon: Square, labelKey: 'floormap.tools.rectangle', fallback: 'Rektangel' },
  { tool: 'circle', icon: Circle, labelKey: 'floormap.tools.circle', fallback: 'Cirkel' },
];

const RAIL_BUTTON =
  'flex h-10 w-10 items-center justify-center rounded-lg transition-colors';
/** A tool with its name under the icon (dom 6 dec, Carl: "kör med liten text"): the word says more than any icon. */
// 44 px high, not 48: with the words the rail must still fit under the planner's bars on a screen 720 px high
// (golden 6 dec: at 48 Markera slid under the demo bar and its first click landed on the bar).
const RAIL_WORD_BUTTON = 'flex h-11 w-14 flex-col items-center justify-center gap-0.5 rounded-lg transition-colors';

/** Rum: four walls with a door's gap and swing, in the plan's own line language (dom 6 dec). */
const RoomIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M10 20H4V4h16v16h-2" />
    <path d="M10 20a8 8 0 0 1 8-8" strokeWidth={1.25} />
    <path d="M18 12v8" strokeWidth={1.25} />
  </svg>
);

const MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+';

/**
 * Name, key and what happens (F104, C-F26: half the rail had no name, and an
 * icon alone says nothing). A focused button does not open its tip: after a
 * click the old tip stayed up over the next button ("Markera (V)" over Vägg).
 */
const RailTip = ({ label, shortcut, hint, note, children }: { label: string; shortcut?: string; hint?: string; note?: string; children: React.ReactNode }) => (
  <Tooltip disableHoverableContent>
    {children}
    <TooltipContent side="right" className="max-w-64" data-testid="rail-tooltip">
      <p className="font-medium">
        {label}
        {shortcut ? <span className="ml-1.5 font-normal text-gray-400">{shortcut}</span> : null}
      </p>
      {hint ? <p className="mt-0.5 text-xs font-normal text-gray-500">{hint}</p> : null}
      {note ? <p className="mt-1 text-xs font-medium text-primary" data-testid="rail-tooltip-note">{note}</p> : null}
    </TooltipContent>
  </Tooltip>
);

/** A rail button that is also a tooltip trigger (forwardRef: Popover and Tooltip both slot onto it). */
const RailIcon = forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean; testId?: string; word?: string }>(
  ({ active, testId, className, word, children, ...rest }, ref) => (
    <button
      ref={ref}
      data-testid={testId}
      {...rest}
      className={cn(word ? RAIL_WORD_BUTTON : RAIL_BUTTON, active ? 'bg-primary text-primary-foreground' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900', className)}
    >
      {children}
      {word && <span className="max-w-full truncate px-0.5 text-[10px] font-medium leading-[14px]">{word}</span>}
    </button>
  )
);
RailIcon.displayName = 'RailIcon';

const noFocusTip = (e: React.FocusEvent) => e.preventDefault();

const RailButton = ({
  active,
  label,
  shortcut,
  hint,
  note,
  onClick,
  children,
  testId,
  word,
}: {
  active?: boolean;
  /** The tool's name under its icon; Ångra and Gör om have none. */
  word?: string;
  label: string;
  shortcut?: string;
  hint?: string;
  note?: string;
  onClick: () => void;
  children: React.ReactNode;
  testId?: string;
}) => (
  <RailTip label={label} shortcut={shortcut} hint={hint} note={note}>
    <TooltipTrigger asChild onFocus={noFocusTip}>
      <RailIcon active={active} testId={testId} word={word} onClick={onClick} aria-label={shortcut ? `${label} (${shortcut})` : label}>
        {children}
      </RailIcon>
    </TooltipTrigger>
  </RailTip>
);

/**
 * The rail outside the plan (wall view, 3D): what that view does itself. A slot left out takes its tool to the plan
 * (viewJump), so the rail has the same buttons in the same order in every view and nothing is hidden.
 */
export interface RailHere {
  /** Where "Tillbaka" goes: this view, at this room. */
  from: () => Omit<PlanReturn, 'reason'>;
  selectActive: boolean;
  onSelect: () => void;
  objects: { active: boolean; selectedId?: string; viewMode: 'floorplan' | 'elevation'; onPick: (def: UnifiedObjectDefinition) => void };
  openings?: { items: { key: string; label: string }[]; active: string | null; onPick: (key: string) => void };
  measure?: { active: boolean; onToggle: () => void };
  /** The wall tool drawn in this view (3D, beslut 3 dec); left out, Vägg takes you to the plan. */
  wall?: { active: boolean; onToggle: () => void };
  text?: { active: boolean; onToggle: () => void };
  /** A view's own extra after Text (the wall view's chains). */
  extra?: React.ReactNode;
  /** Over a view's own layers (the wall view's sit high). */
  popoverClassName?: string;
}

interface EditorToolbarProps {
  projectId: string;
  /** Set outside the plan: see RailHere. */
  here?: RailHere;
}

export const EditorToolbar = ({ projectId, here }: EditorToolbarProps) => {
  const { t } = useTranslation();
  const activeTool = useFloorMapStore((s) => s.activeTool);
  const setActiveTool = useFloorMapStore((s) => s.setActiveTool);
  // Dropping where the palette lies placed nothing (CW-F13); while dragging it lets the drop through.
  const paletteDragging = useEditorUiStore((s) => s.paletteDragging);
  const pendingObjectId = useFloorMapStore((s) => s.pendingObjectId);
  const setPendingObjectId = useFloorMapStore((s) => s.setPendingObjectId);
  const canUndo = useEditorUiStore((s) => s.canUndo);
  const canRedo = useEditorUiStore((s) => s.canRedo);

  const [openingOpen, setOpeningOpen] = useState(false);
  const [shapesOpen, setShapesOpen] = useState(false);
  const [objectsOpen, setObjectsOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const guestDraws = useGuestProposal((s) => s.active);
  const [searchOpen, setSearchOpen] = useState(false);

  // ⌘K in the planner opens Sök (what to draw), not the app's project search: the planner is where the hand is.
  // Capture on window runs before GlobalSearch's listener, and stopping here keeps it from opening too.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'k' || e.shiftKey || e.altKey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setSearchOpen(true);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  // O on the plan (or the wall view's chain button with no units) opens the object palette. A rail that
  // appears later (another view) does not open it for a request made before it was there.
  const paletteRequest = useEditorUiStore((s) => s.paletteRequest);
  const seenPalette = useRef(paletteRequest);
  useEffect(() => {
    if (paletteRequest === seenPalette.current) return;
    seenPalette.current = paletteRequest;
    setObjectsOpen(true);
  }, [paletteRequest]);

  // "Lägg in" from another view: the plan's rail opens it once the plan is there.
  const importRequest = useViewJump((s) => s.importRequest);
  // A request made before the plan opened (Översikt's band) is not seen as old: it opens Lägg in once.
  const seenImport = useRef(useViewJump.getState().pendingLink !== null ? -1 : importRequest);
  useEffect(() => {
    if (here || importRequest === seenImport.current) return;
    seenImport.current = importRequest;
    setImportOpen(true);
    // Opened without a link: nothing more waits (a link is taken by the link row).
    if (useViewJump.getState().pendingLink === '') useViewJump.setState({ pendingLink: null });
  }, [importRequest, here]);

  // Outside the plan the plan's tools are never shown as in hand.
  const isOpeningActive = here ? !!here.openings?.active : OPENING_TOOLS.some((o) => o.tool === activeTool);
  const isShapeActive = !here && SHAPE_TOOLS.some((s) => s.tool === activeTool);
  const onPlan = (tool: Tool) => !here && activeTool === tool;
  /** Pick a tool: in hand here on the plan, or taken to the plan from another view. */
  const pick = (tool: Tool | null, reason: JumpReason) => {
    if (here) toPlanWith(tool, { ...here.from(), reason } as PlanReturn);
    else if (tool) setActiveTool(tool);
  };
  const toPlanNote = here ? t('floormap.tools.takesYouToPlan', 'Byter till planen, där det ritas uppifrån.') : undefined;

  const viewCenter = () => {
    const { viewState } = useFloorMapStore.getState();
    return {
      x: (window.innerWidth / 2 - viewState.panX) / viewState.zoom,
      y: (window.innerHeight / 2 - viewState.panY) / viewState.zoom,
    };
  };


  return (
    <div
      className="absolute left-[calc(var(--rf-dock-w,0px)+var(--rf-left-w,0px)+0.75rem)] top-1/2 z-30 flex -translate-y-1/2 flex-col items-center gap-0.5 rounded-xl border bg-white p-1 shadow-lg"
      data-testid="editor-v2-toolbar"
    >
      {/* Sök: everything the rail can make, by the name one uses oneself (BACKLOG toolbar-search-everything). */}
      <Popover open={searchOpen} onOpenChange={setSearchOpen}>
        <RailTip label={t('floormap.tools.search', 'Sök')} shortcut={`${MOD}K`} hint={t('floormap.tools.searchHint', 'Skriv vad du vill rita: verktyg, dörrar och fönster, saker och former.')}>
          <TooltipTrigger asChild onFocus={noFocusTip}>
            <PopoverTrigger asChild>
              <RailIcon testId="tool-search" word={t('floormap.tools.search', 'Sök')} active={searchOpen} aria-label={`${t('floormap.tools.search', 'Sök')} (${MOD}K)`}>
                <Search className="h-5 w-5" />
              </RailIcon>
            </PopoverTrigger>
          </TooltipTrigger>
        </RailTip>
        <PopoverContent
          side="right"
          align="start"
          className={cn('ml-2 flex h-96 w-80 flex-col p-0 transition-opacity', paletteDragging && 'palette-dragging pointer-events-none opacity-30', here?.popoverClassName)}
          data-testid="search-all"
        >
          <div className="min-h-0 flex-1">
            <ObjectLibraryPanel
              searchAll
              onSelectObject={(def) => {
                if (here) here.objects.onPick(def);
                else setPendingObjectId(def.id);
                setSearchOpen(false);
              }}
              selectedObjectId={here ? here.objects.selectedId : pendingObjectId || undefined}
              viewMode={here ? here.objects.viewMode : 'floorplan'}
              autoFocusSearch
              onFeature={here ? undefined : () => setSearchOpen(false)}
            />
          </div>
        </PopoverContent>
      </Popover>

      <div className="my-0.5 h-px w-8 bg-gray-200" />

      <RailButton
        active={here ? here.selectActive : activeTool === 'select'}
        label={t('floormap.tools.select', 'Välj')}
        word={t('floormap.tools.select', 'Välj')}
        shortcut="V · M"
        hint={t('floormap.tools.selectHint', 'Klicka på något för att markera det, dra för att flytta det. Shift + dra = markera flera.')}
        onClick={() => (here ? here.onSelect() : setActiveTool('select'))}
        testId="tool-select"
      >
        <MousePointer2 className="h-5 w-5" />
      </RailButton>

      <RailButton
        active={here?.wall ? here.wall.active : onPlan('wall')}
        label={t('floormap.tools.wall', 'Vägg')}
        word={t('floormap.tools.wall', 'Vägg')}
        shortcut="W"
        hint={t('floormap.tools.wallHint', 'Klicka punkt för punkt. Skriv en längd och tryck Enter för exakt mått. Esc avslutar.')}
        note={here?.wall ? undefined : toPlanNote}
        onClick={() => (here?.wall ? here.wall.onToggle() : pick('wall', 'wall'))}
        testId="tool-wall"
      >
        <BrickWall className="h-5 w-5" />
      </RailButton>

      <RailButton
        active={onPlan('room')}
        label={t('floormap.tools.room', 'Rum')}
        word={t('floormap.tools.room', 'Rum')}
        shortcut="R"
        hint={t('floormap.tools.roomHint', 'Klicka två hörn eller dra upp ett rum. Skriv bredd, Tab, djup och Enter: måtten blir rummets insida.')}
        note={toPlanNote}
        onClick={() => pick('room', 'room')}
        testId="tool-room"
      >
        <RoomIcon className="h-5 w-5" />
      </RailButton>

      {/* Öppning flyout — one slot, four subtypes, last used becomes the face */}
      <Popover open={openingOpen} onOpenChange={setOpeningOpen}>
        <RailTip label={t('floormap.tools.opening', 'Öppning')} shortcut="D" hint={t('floormap.tools.openingHint', 'Dörr, fönster, skjutdörr, passage eller nisch. Välj sort, klicka sedan på en vägg.')} note={here?.openings ? undefined : toPlanNote}>
          <TooltipTrigger asChild onFocus={noFocusTip}>
            <PopoverTrigger asChild>
              <RailIcon testId="tool-opening" word={t('floormap.tools.opening', 'Öppning')} active={isOpeningActive} aria-label={`${t('floormap.tools.opening', 'Öppning')} (D)`}>
                <DoorOpen className="h-5 w-5" />
              </RailIcon>
            </PopoverTrigger>
          </TooltipTrigger>
        </RailTip>
        <PopoverContent side="right" align="start" className={cn('w-40 p-1 ml-2', here?.popoverClassName)}>
          {here?.openings
            ? here.openings.items.map((o) => (
                <button
                  key={o.key}
                  data-testid={`tool-opening-${o.key}`}
                  className={cn(
                    'flex w-full items-center rounded-md px-2 py-1.5 text-sm transition-colors',
                    here.openings?.active === o.key ? 'bg-primary/10 text-primary' : 'hover:bg-gray-100'
                  )}
                  onClick={() => {
                    here.openings?.onPick(o.key);
                    setOpeningOpen(false);
                  }}
                >
                  {o.label}
                </button>
              ))
            : OPENING_TOOLS.map((o) => (
                <button
                  key={o.tool}
                  data-testid={`tool-opening-${o.tool}`}
                  className={cn(
                    'flex w-full items-center rounded-md px-2 py-1.5 text-sm transition-colors',
                    onPlan(o.tool) ? 'bg-primary/10 text-primary' : 'hover:bg-gray-100'
                  )}
                  onClick={() => {
                    pick(o.tool, 'opening');
                    setOpeningOpen(false);
                  }}
                >
                  {t(o.labelKey, o.fallback)}
                </button>
              ))}
        </PopoverContent>
      </Popover>

      {/* Objekt library panel */}
      <Popover open={objectsOpen} onOpenChange={setObjectsOpen}>
        <RailTip label={t('floormap.tools.objects', 'Objekt')} shortcut="O" hint={t('floormap.tools.objectsHint', 'Skåp, vitvaror, el, VVS och möbler. Sök, klicka och klicka sedan i planen, eller dra in.')}>
          <TooltipTrigger asChild onFocus={noFocusTip}>
            <PopoverTrigger asChild>
              <RailIcon testId="tool-objects" word={t('floormap.tools.objects', 'Objekt')} active={here ? here.objects.active : activeTool === 'object'} aria-label={`${t('floormap.tools.objects', 'Objekt')} (O)`}>
                <Armchair className="h-5 w-5" />
              </RailIcon>
            </PopoverTrigger>
          </TooltipTrigger>
        </RailTip>
        <PopoverContent
          side="right"
          align="start"
          className={cn(
            'ml-2 flex h-96 w-72 flex-col p-0 transition-opacity',
            paletteDragging && 'palette-dragging pointer-events-none opacity-30',
            here?.popoverClassName
          )}
        >
          <div className="min-h-0 flex-1">
            {here ? (
              <ObjectLibraryPanel
                onSelectObject={(def) => {
                  here.objects.onPick(def);
                  setObjectsOpen(false);
                }}
                selectedObjectId={here.objects.selectedId}
                viewMode={here.objects.viewMode}
                autoFocusSearch
              />
            ) : (
              <ObjectLibraryPanel
                onSelectObject={(def) => {
                  setPendingObjectId(def.id);
                  setObjectsOpen(false);
                }}
                selectedObjectId={pendingObjectId || undefined}
                viewMode="floorplan"
                autoFocusSearch
                onFeature={() => setObjectsOpen(false)}
                lastShelf={(query) => <OwnTemplatesShelf query={query} onPlaced={() => setObjectsOpen(false)} />}
              />
            )}
          </div>
        </PopoverContent>
      </Popover>

      <RailButton
        active={here ? !!here.measure?.active : activeTool === 'measure'}
        label={t('floormap.tools.measure', 'Mät')}
        word={t('floormap.tools.measure', 'Mät')}
        shortcut="T"
        hint={t('floormap.tools.measureHint', 'Klicka två punkter så visas avståndet. Ritar inget.')}
        note={here?.measure ? undefined : toPlanNote}
        onClick={() => (here?.measure ? here.measure.onToggle() : pick('measure', 'measure'))}
        testId="tool-measure"
      >
        <Ruler className="h-5 w-5" />
      </RailButton>

      <RailButton
        active={here ? !!here.text?.active : activeTool === 'text'}
        label={t('floormap.tools.text', 'Text')}
        word={t('floormap.tools.text', 'Text')}
        hint={t('floormap.tools.textHint', 'Klicka där texten ska stå och skriv.')}
        note={here?.text ? undefined : toPlanNote}
        onClick={() => (here?.text ? here.text.onToggle() : pick('text', 'text'))}
        testId="tool-text"
      >
        <Type className="h-5 w-5" />
      </RailButton>

      {here?.extra}

      {/* Former flyout — DIY sketch primitives: line / rectangle / circle */}
      <Popover open={shapesOpen} onOpenChange={setShapesOpen}>
        <RailTip label={t('floormap.tools.shapes', 'Former (linje, rektangel, cirkel)')} hint={t('floormap.tools.shapesHint', 'Egna skisser som inte är väggar: en linje, en rektangel eller en cirkel.')} note={toPlanNote}>
          <TooltipTrigger asChild onFocus={noFocusTip}>
            <PopoverTrigger asChild>
              <RailIcon testId="tool-shapes" word={t('floormap.tools.shapesWord', 'Former')} active={isShapeActive} aria-label={t('floormap.tools.shapes', 'Former (linje, rektangel, cirkel)')}>
                <Shapes className="h-5 w-5" />
              </RailIcon>
            </PopoverTrigger>
          </TooltipTrigger>
        </RailTip>
        <PopoverContent side="right" align="start" className={cn('w-40 p-1 ml-2', here?.popoverClassName)}>
          {SHAPE_TOOLS.map((s) => (
            <button
              key={s.tool}
              data-testid={`tool-shape-${s.tool}`}
              className={cn(
                'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors',
                onPlan(s.tool) ? 'bg-primary/10 text-primary' : 'hover:bg-gray-100'
              )}
              onClick={() => {
                pick(s.tool, 'shapes');
                setShapesOpen(false);
              }}
            >
              <s.icon className="h-4 w-4 text-gray-500" />
              {t(s.labelKey, s.fallback)}
            </button>
          ))}
        </PopoverContent>
      </Popover>

      <div className="my-0.5 h-px w-8 bg-gray-200" />

      {/* One door in for every drawing: it says what the file is and offers what fits. Not for a link visitor: a file
          would be stored in the owner's project. */}
      {!guestDraws && <RailButton
        label={t('addSheet.title', 'Lägg in')}
        word={t('addSheet.title', 'Lägg in')}
        hint={t('addSheet.toolHint', 'Ritningar, foton av rum, kvitton. Du ser vad som händer innan något läggs in.')}
        note={toPlanNote}
        onClick={() => (here ? pick(null, 'import') : setImportOpen(true))}
        testId="tool-import-drawing"
      >
        <FileInput className="h-5 w-5" />
      </RailButton>}

      <div className="my-0.5 h-px w-10 bg-gray-200" />

      {/* Ångra and Gör om side by side: the rail got Sök and must still fit a screen 720 px high. */}
      <div className="flex gap-0.5">
        <RailTip label={t('floormap.undo', 'Ångra')} shortcut={`${MOD}Z`}>
          <TooltipTrigger asChild onFocus={noFocusTip}>
            <RailIcon className="h-9 w-[26px]" testId="tool-undo" onClick={() => undo()} aria-label={`${t('floormap.undo', 'Ångra')} (${MOD}Z)`}>
              <Undo2 className={cn('h-4 w-4', !canUndo && 'opacity-30')} />
            </RailIcon>
          </TooltipTrigger>
        </RailTip>
        <RailTip label={t('floormap.redo', 'Gör om')} shortcut={`${MOD}⇧Z`}>
          <TooltipTrigger asChild onFocus={noFocusTip}>
            <RailIcon className="h-9 w-[26px]" testId="tool-redo" onClick={() => redo()} aria-label={`${t('floormap.redo', 'Gör om')} (${MOD}⇧Z)`}>
              <Redo2 className={cn('h-4 w-4', !canRedo && 'opacity-30')} />
            </RailIcon>
          </TooltipTrigger>
        </RailTip>
      </div>

      {!here && <DrawingImport projectId={projectId} open={importOpen} onOpenChange={setImportOpen} viewCenter={viewCenter} />}
    </div>
  );
};
