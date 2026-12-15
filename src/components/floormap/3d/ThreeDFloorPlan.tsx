/**
 * ThreeDFloorPlan - Main 3D canvas component
 *
 * Renders the floor plan in 3D using React Three Fiber.
 * Syncs with the Zustand store for bidirectional editing.
 */

import { showRoomAgain } from './isolate';
import { IsolationBar } from './IsolationBar';
import { useScene3DKeys } from './hooks/useScene3DKeys';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { TONE_MAPPING } from './utils/lighting';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from '../editor/state/uiStore';
import { SurfaceInspector3D } from './SurfaceInspector3D';
import { placeAt, type FloorPick } from './scene/PlaceObject3D';
import { clickSwallowed } from './scene/clickSlop';
import { ThreeDToolbar } from './ThreeDToolbar';
import { EditorToolbar } from '../editor/EditorToolbar';
import { roomInView3d } from '../editor/viewJump';
import { useArrangeShortcuts } from '../editor/ArrangeMenu';
import { type OpeningKind } from './utils/openingGhost';
import { ObjectMenu3D } from './ObjectMenu3D';
import { WallMenu3D, type WallMenuAt } from './WallMenu3D';
import { Instructions3DOverlay } from '../editor/instructions/Instructions3D';
import { SceneContent, type ViewMode } from './SceneContent';
import { useWalkHint } from './controls/walkTo';

/** A finger: the hint says tap, a mouse: click. */
const coarsePointer = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

interface ThreeDFloorPlanProps {
  projectId: string;
  /** Read-only or a phone: look, never change (the phone reviews, the computer draws). */
  isReadOnly?: boolean;
  /** In a frame (the landing page's scene): a quieter toolbar, see ThreeDToolbar. */
  bare?: boolean;
}

/** Mounted with the scene: once everything in it has loaded and drawn twice, the scene is up. */
function SceneReady({ onReady }: { onReady: () => void }) {
  useEffect(() => {
    let second = 0;
    const first = requestAnimationFrame(() => { second = requestAnimationFrame(onReady); });
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
  }, [onReady]);
  return null;
}

export function ThreeDFloorPlan({ projectId, isReadOnly = false, bare = false }: ThreeDFloorPlanProps) {
  const { t } = useTranslation();
  const currentPlanId = useFloorMapStore((state) => state.currentPlanId);
  const [fitRequest, setFitRequest] = useState(0);
  // Held in the store so the top bar's switcher shows Gå runt as the view you are in; 3D starts from outside.
  const mode: ViewMode = useEditorUiStore((s) => s.mode3d);
  const setMode = useEditorUiStore((s) => s.setMode3d);
  useEffect(() => () => useEditorUiStore.getState().setMode3d('orbit'), []);
  const [ready, setReady] = useState(false);
  const [placingId, setPlacingId] = useState<string | null>(null);
  const [drawingWall, setDrawingWall] = useState(false);
  const wallDrawn = useCallback(() => setDrawingWall(false), []);
  const [measuring, setMeasuring] = useState(false);
  const measured = useCallback(() => setMeasuring(false), []);
  const toggleMeasuring = useCallback(() => {
    setPlacingId(null);
    setPlacingOpening(null);
    setDrawingWall(false);
    setMode('orbit');
    // The selection's row and grips would lie over the corners one measures between.
    useFloorMapStore.getState().setSelectedShapeIds([]);
    setMeasuring((on) => !on);
  }, []);
  const drawOn = useCallback(() => {
    showRoomAgain();
    setPlacingId(null);
    setPlacingOpening(null);
    setMeasuring(false);
    setDrawingWall(true);
  }, []);
  const [placingOpening, setPlacingOpening] = useState<OpeningKind | null>(null);
  const openingPlaced = useCallback(() => setPlacingOpening(null), []);
  // What is in hand, read by the keys without re-binding them on every change.
  const tools = useRef({ placingId: null as string | null, placingOpening: null as OpeningKind | null, drawingWall: false });
  // Set from the Visa menu in the top bar (or the bare scene's own button): one place per setting.
  const showCeiling = useEditorUiStore((s) => s.showCeiling3d);
  // The room menu's requests, taken once: the store is cleared, so the next 3D opens as usual.
  const focusRequest = useEditorUiStore((s) => s.focusRoomId);
  const walkRequest = useEditorUiStore((s) => s.walkRoomId);
  const mouseLook = useEditorUiStore((s) => s.walkMouseLook);
  const walked = useWalkHint((s) => s.walked);
  const [focusRoomId, setFocusRoomId] = useState<string | null>(null);
  const [walkRoomId, setWalkRoomId] = useState<string | null>(null);
  const [focusWallId, setFocusWallId] = useState<string | null>(null);
  useEffect(() => {
    if (!focusRequest) return;
    setMode('orbit');
    setWalkRoomId(null);
    setFocusRoomId(focusRequest);
    // From the wall view, the wall you looked at is the one marked: the camera faces it.
    const { shapes, selectedShapeIds } = useFloorMapStore.getState();
    const marked = selectedShapeIds.length === 1 ? shapes.find((s) => s.id === selectedShapeIds[0]) : undefined;
    setFocusWallId(marked?.type === 'wall' ? marked.id : null);
    // ...and is not painted selection blue: you came to see its paint, tiles and cabinets.
    if (marked?.type === 'wall') useFloorMapStore.getState().setSelectedShapeIds([]);
    useEditorUiStore.getState().setFocusRoomId(null);
  }, [focusRequest]);
  useEffect(() => {
    if (!walkRequest) return;
    setWalkRoomId(walkRequest);
    setMode('walk');
    useEditorUiStore.getState().setWalkRoomId(null);
  }, [walkRequest]);
  const pickRef = useRef<FloorPick | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [wallMenu, setWallMenu] = useState<WallMenuAt | null>(null);
  const onMenu = useCallback((x: number, y: number) => {
    setWallMenu(null);
    setMenu({ x, y });
  }, []);
  const onWallMenu = useCallback((m: WallMenuAt) => {
    setMenu(null);
    setWallMenu(m);
  }, []);
  const closeMenu = useCallback(() => setMenu(null), []);
  const closeWallMenu = useCallback(() => setWallMenu(null), []);
  useArrangeShortcuts(!isReadOnly);
  const onReady = useCallback(() => setReady(true), []);
  // The möbel shown alone belongs to this visit to 3D: the plan and the next 3D show everything.
  useEffect(() => showRoomAgain, []);
  const onPlaced = useCallback(() => setPlacingId(null), []);
  tools.current = { placingId, placingOpening, drawingWall };

  useScene3DKeys({ isReadOnly, mode, tools, setPlacingId, setPlacingOpening, setDrawingWall, toggleMeasuring });

  return (
    <div
      className="w-full h-full bg-gradient-to-b from-sky-100 to-sky-50"
      onDragOver={(e) => {
        if (isReadOnly || !e.dataTransfer.types.includes('application/x-renofine-object')) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={(e) => {
        const id = e.dataTransfer.getData('application/x-renofine-object');
        if (isReadOnly || !id) return;
        e.preventDefault();
        useEditorUiStore.getState().setPaletteDragging(false);
        const world = pickRef.current?.(e.clientX, e.clientY, id);
        if (world) placeAt(id, world);
        setPlacingId(null);
      }}
    >
      <Canvas
        shadows
        gl={{
          antialias: true,
          preserveDrawingBuffer: true,
          powerPreference: 'high-performance',
          // The light is set so a wall shows its own colour; a curve would bend it (utils/lighting.ts).
          toneMapping: TONE_MAPPING.curve === 'neutral' ? THREE.NeutralToneMapping : THREE.NoToneMapping,
        }}
        onPointerMissed={() => {
          // A click on the sky deselects; the click ending a drag or a placement does not.
          if (!clickSwallowed()) useFloorMapStore.getState().setSelectedShapeId(null);
        }}
      >
        <Suspense fallback={null}>
          <SceneContent
            planId={currentPlanId}
            drawingWall={drawingWall}
            measuring={measuring}
            onMeasured={measured}
            onWallDrawn={wallDrawn}
            onDrawOn={drawOn}
            placingOpening={placingOpening}
            onOpeningPlaced={openingPlaced}
            fitRequest={fitRequest}
            mode={mode}
            readOnly={isReadOnly}
            placingId={placingId}
            onPlaced={onPlaced}
            pickRef={pickRef}
            focusRoomId={focusRoomId}
            walkRoomId={walkRoomId}
            focusWallId={focusWallId}
            overlay={overlayRef as React.MutableRefObject<HTMLElement>}
            onMenu={onMenu}
            onWallMenu={onWallMenu}
            showCeiling={showCeiling}
            wheelScrollsPage={bare}
          />
          <SceneReady onReady={onReady} />
        </Suspense>
      </Canvas>

      {/* The selection's name and grips, over the canvas but outside its events. Its own layer, under the fixed bars
          (the room's row at the bottom), so a wall's row at its foot never covers them. */}
      <div ref={overlayRef} className="pointer-events-none absolute inset-0 z-[5] overflow-hidden" />
      <Instructions3DOverlay />
      {menu && !isReadOnly && <ObjectMenu3D x={menu.x} y={menu.y} onClose={closeMenu} />}
      {wallMenu && !isReadOnly && <WallMenu3D menu={wallMenu} onClose={closeWallMenu} />}
      <IsolationBar />

      {!ready && (
        <div data-testid="3d-loading" className="absolute inset-0 flex items-center justify-center bg-gradient-to-b from-sky-100 to-sky-50">
          <div className="text-center">
            <Loader2 className="w-12 h-12 mx-auto mb-4 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">{t('floormap.3dBuilding')}</p>
          </div>
        </div>
      )}

      {/* Picking a floor or wall colour changes the drawing: never in read mode (a link visitor changed the kitchen floor, blind review 15 dec). */}
      {!isReadOnly && <SurfaceInspector3D />}
      {placingOpening && (
        <div data-testid="3d-opening-place-hint" className="pointer-events-none absolute bottom-6 left-1/2 z-30 -translate-x-1/2 rounded-lg bg-gray-900/85 px-3 py-1.5 text-[12px] text-white">
          {t('floormap.openingPlace3d.hint', 'Klicka på en vägg där den ska sitta. Den hamnar i steg om 50 mm, Cmd för fritt. Esc avslutar.')}
        </div>
      )}
      {measuring && (
        <div data-testid="3d-measure-hint" className="pointer-events-none absolute bottom-6 left-1/2 z-30 -translate-x-1/2 rounded-lg bg-gray-900/85 px-3 py-1.5 text-[12px] text-white">
          {t('floormap.measure3d.hint', 'Klicka två punkter så visas avståndet. Punkten fäster i hörn, kanter och mitten · Cmd = var som helst · Shift = rakt åt ett håll · Esc avslutar.')}
        </div>
      )}
      {drawingWall && (
        <div data-testid="3d-wall-draw-hint" className="pointer-events-none absolute bottom-6 left-1/2 z-30 -translate-x-1/2 rounded-lg bg-gray-900/85 px-3 py-1.5 text-[12px] text-white">
          {t('floormap.wallDraw3d.hint', 'Klicka där väggen börjar och där den slutar, på en vägg eller på golvet. Skriv en längd och tryck Enter för exakt mått. Esc avslutar.')}
        </div>
      )}

      {/* The plan's rail, here too (vyn är en vinkel): Objekt places in 3D, Vägg and Rum take you to the plan. */}
      {!isReadOnly && !bare && (
        <EditorToolbar
          projectId={projectId}
          here={{
            from: () => ({ view: '3d', roomId: roomInView3d() }),
            selectActive: !placingId && !drawingWall && !placingOpening && !measuring,
            onSelect: () => {
              setMeasuring(false);
              setPlacingId(null);
              setDrawingWall(false);
              setPlacingOpening(null);
            },
            openings: {
              items: [
                { key: 'door', label: t('floormap.tools.door', 'Dörr') },
                { key: 'window', label: t('floormap.tools.window', 'Fönster') },
                { key: 'sliding', label: t('floormap.tools.slidingDoor', 'Skjutdörr') },
                { key: 'passage', label: t('floormap.tools.passage', 'Öppning') },
                { key: 'niche', label: t('floormap.tools.niche', 'Nisch') },
              ],
              active: placingOpening,
              onPick: (key) => {
                // Walls and doors belong to the room: drawn while a möbel is shown alone they were saved but hidden.
                showRoomAgain();
                setPlacingId(null);
                setDrawingWall(false);
                setMode('orbit');
                setMeasuring(false);
                setPlacingOpening(key as OpeningKind);
              },
            },
            objects: {
              active: !!placingId,
              selectedId: placingId ?? undefined,
              viewMode: 'floorplan',
              onPick: (def) => {
                setDrawingWall(false);
                setPlacingOpening(null);
                setMeasuring(false);
                setPlacingId(def.id);
              },
            },
            measure: { active: measuring, onToggle: toggleMeasuring },
            wall: {
              active: drawingWall,
              onToggle: () => {
                setMeasuring(false);
                if (!drawingWall) showRoomAgain();
                setPlacingId(null);
                setPlacingOpening(null);
                setMode('orbit');
                setDrawingWall((on) => !on);
              },
            },
          }}
        />
      )}

      {/* Gå, the first time: one line saying how, gone after the first step (dom 15 dec § 2.2). */}
      {mode === 'walk' && !walked && !mouseLook && (
        <div className="pointer-events-none absolute inset-x-0 bottom-20 flex justify-center px-4" data-testid="3d-walk-hint">
          <p className="rounded-full bg-white/95 px-4 py-2 text-center text-sm text-gray-800 shadow-md">
            {coarsePointer ? t('floormap.3dWalkHintTouch', 'Tryck på golvet för att gå dit. Dra för att se dig omkring.') : t('floormap.3dWalkHintMouse', 'Klicka på golvet för att gå dit. Dra för att se dig omkring.')}
          </p>
        </div>
      )}

      {/* Titta med musen hides the cursor: a hairline cross marks where you look. */}
      {mode === 'walk' && mouseLook && (
        <div data-testid="3d-mouse-look-cross" className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
          <div className="relative h-4 w-4">
            <span className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-foreground/60" />
            <span className="absolute top-1/2 left-0 h-px w-full -translate-y-1/2 bg-foreground/60" />
          </div>
        </div>
      )}

      <ThreeDToolbar
        mode={mode}
        onToggleMode={() => {
          setWalkRoomId(null);
          setMode(mode === 'walk' ? 'orbit' : 'walk');
        }}
        onResetView={() => {
          setFocusRoomId(null);
          setFocusWallId(null);
          setWalkRoomId(null);
          setMode('orbit');
          setFitRequest((n) => n + 1);
        }}
        readOnly={isReadOnly}
        placingId={placingId}
        onPlace={setPlacingId}
        showCeiling={showCeiling}
        onToggleCeiling={() => useEditorUiStore.getState().setShowCeiling3d(!useEditorUiStore.getState().showCeiling3d)}
        bare={bare}
      />
    </div>
  );
}

export default ThreeDFloorPlan;
