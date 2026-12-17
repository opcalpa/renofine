/**
 * The selection's own layer in 3D: one object gets its name, grips and row; several get ONE lift arrow on the top of
 * the lot; a whole furniture gets its name, size and row. It reads the selection itself, so the scene only places it.
 */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { execute } from '../../editor/core/commands';
import { useFloorMapStore } from '../../store';
import { getObjectDef, liesOnFloor } from '../../editor/objects/objectModel';
import { isSizedObject } from '../../editor/objects/objectSize';
import { isStraightFireplace } from '../../editor/objects/hearth';
import { shownObjectName } from '../../editor/objects/objectName';
import { DEFAULT_WALL_HEIGHT_MM } from '../utils/sceneModel';
import type { SceneObject } from '../utils/sceneObjects';
import { ObjectGrips3D } from './ObjectGrips3D';
import { PendantGrip3D } from './PendantGrip3D';
import { hangsOnCord } from '../utils/pendantDrop';
import { SelectionRow3D } from './SelectionRow3D';
import { ShelfGaps3D } from './ShelfGaps3D';
import { PairGap3D } from './PairGap3D';
import { FurnitureLabel3D } from './FurnitureLabel3D';

interface Props {
  objects: SceneObject[];
  bounds: { maxY: number } | null;
  overlay: React.MutableRefObject<HTMLElement>;
  readOnly: boolean;
  placingId: string | null;
  mode: 'orbit' | 'walk';
  onMenu: (x: number, y: number) => void;
}

export function ObjectSelection3D({ objects, bounds, overlay, readOnly, placingId, mode, onMenu }: Props) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const selectedIds = useFloorMapStore((s) => s.selectedShapeIds);
  const single = selectedIds.length === 1 ? objects.find((o) => o.id === selectedIds[0]) : undefined;
  const singleShape = single ? shapes.find((s) => s.id === single.id) : undefined;
  // What lies on the floor (a rug) has nothing to lift.
  const liftless = useMemo(() => new Set(shapes.filter((s) => selectedIds.includes(s.id) && liesOnFloor(s)).map((s) => s.id)), [shapes, selectedIds]);
  const singleDef = singleShape ? getObjectDef(singleShape) : undefined;
  const singleName = shownObjectName(singleShape?.name, singleDef, t, singleShape ?? undefined);
  const fireplace = !!singleShape && isStraightFireplace(singleShape);
  const gripWords = useMemo(
    () => ({
      width: t('floormap.3dGrip.width', 'Bredd'),
      depth: fireplace ? t('fireplace.out', 'Går ut i rummet') : t('floormap.3dGrip.depth', 'Djup'),
      height: t('floormap.3dGrip.height', 'Höjd'),
      aboveFloor: t('floormap.3dGrip.aboveFloor', 'över golvet'),
      lift: t('floormap.3dGrip.lift', 'Dra för att lyfta eller sänka. Landar på det som står under. ⌥ + dra = en kopia rakt upp eller ner.'),
      turn: t('floormap.3dGrip.turn', 'Dra runt för att vrida. Fäster vid var 45°, Shift = steg om 15°.'),
      typeSize: t('floormap.3dGrip.typeSize', 'Klicka för att skriva in exakta mått'),
    }),
    [t, fireplace]
  );

  return (
    <>
  {single && singleShape && (
    <ObjectGrips3D
      key={single.id}
      object={single}
      onWall={!!singleShape.wallRelative?.wallId}
      name={singleName}
      grips={!readOnly && !placingId && isSizedObject(singleShape) && single.spec?.kind !== 'light' ? 'all' : 'none'}
      ceilingMM={bounds?.maxY ?? DEFAULT_WALL_HEIGHT_MM}
      portal={overlay}
      words={gripWords}
      lift={!liesOnFloor(singleShape)}
      turn={!!getObjectDef(singleShape)?.wallBehavior.canRotate}
      sized={isSizedObject(singleShape)}
      onRename={readOnly || singleShape.locked ? undefined : (next) => execute('shape.update', { id: single.id, updates: { name: next } })}
      renameTitle={t('floormap.3dGrip.rename', 'Klicka för att byta namn')}
      row={!readOnly && !placingId && mode !== 'walk' ? (
        <SelectionRow3D id={single.id} canRotate={!!getObjectDef(singleShape)?.wallBehavior.canRotate} onMenu={onMenu} />
      ) : undefined}
    />
  )}
  {/* A pendant: a grip under its shade sets how far it hangs (Carl 16 dec). */}
  {single && singleShape && !readOnly && !placingId && !singleShape.locked && hangsOnCord(single) && (
    <PendantGrip3D key={`pendant-${single.id}`} object={single} ceilingMM={bounds?.maxY ?? DEFAULT_WALL_HEIGHT_MM} portal={overlay} />
  )}
  {/* A shelf in its compartment: the openings over and under it, face to face (Carl 1 dec). */}
  {single && singleShape && !readOnly && !placingId && (
    <ShelfGaps3D object={single} portal={overlay} title={t('floormap.3dGrip.typeGap', 'Fritt mått till nästa yta. Klicka för att skriva in det.')} />
  )}
  {/* Two selected: the free gap between them (Carl 10 dec). */}
  {selectedIds.length === 2 && !placingId && (
    <PairGap3D portal={overlay} title={t('floormap.3dGrip.typePairGap', 'Fritt mått mellan de två. Klicka för att skriva in det; den senast markerade flyttas.')} />
  )}
  {/* Several selected: ONE lift arrow lifts them all (one grip per action, beslut 2 dec kväll), on the top of the lot. */}
  {!single && !readOnly && !placingId && selectedIds.length > 1 && (() => {
    const o = liftCarrier(objects.filter((x) => selectedIds.includes(x.id) && x.spec?.kind !== 'light' && !x.footprint && !liftless.has(x.id)));
    return o ? (
      <ObjectGrips3D
        key={o.id}
        object={o}
        onWall={!!o.wallId}
        name=""
        grips="lift"
        ceilingMM={bounds?.maxY ?? DEFAULT_WALL_HEIGHT_MM}
        portal={overlay}
        words={gripWords}
      />
    ) : null;
  })()}

  {/* Several selected: the height grip on the one clicked last drags them all (dom 15 dec § 1.1). */}
  {!single && !readOnly && !placingId && selectedIds.length > 1 && (() => {
    const lastId = [...selectedIds].reverse().find((id) => {
      const o = objects.find((x) => x.id === id);
      const s = shapes.find((x) => x.id === id);
      return !!o && !!s && o.spec?.kind !== 'light' && !o.footprint && isSizedObject(s) && !liesOnFloor(s) && !s.locked;
    });
    const o = lastId ? objects.find((x) => x.id === lastId) : undefined;
    const s = lastId ? shapes.find((x) => x.id === lastId) : undefined;
    return o && s ? (
      <ObjectGrips3D
        key={`height-${o.id}`}
        object={o}
        onWall={!!s.wallRelative?.wallId}
        name=""
        grips="height"
        ceilingMM={bounds?.maxY ?? DEFAULT_WALL_HEIGHT_MM}
        portal={overlay}
        words={gripWords}
      />
    ) : null;
  })()}

  {/* A whole furniture selected: its name, size and row, as one thing gets (blind review 8 dec). */}
  {!single && !readOnly && !placingId && mode !== 'walk' && <FurnitureLabel3D selectedIds={selectedIds} shapes={shapes} objects={objects} portal={overlay} onMenu={onMenu} renameTitle={readOnly ? undefined : t('floormap.3dGrip.rename', 'Klicka för att byta namn')} />}
    </>
  );
}

/** The one that carries the lift arrow for several: the highest top, then the nearest the middle of them all. */
function liftCarrier<T extends { centerX: number; centerY: number; height: number; bottom: number }>(things: T[]): T | null {
  if (!things.length) return null;
  const mx = things.reduce((a, o) => a + o.centerX, 0) / things.length;
  const my = things.reduce((a, o) => a + o.centerY, 0) / things.length;
  const top = Math.max(...things.map((o) => o.bottom + o.height));
  const high = things.filter((o) => o.bottom + o.height >= top - 1);
  return high.reduce((best, o) => (Math.hypot(o.centerX - mx, o.centerY - my) < Math.hypot(best.centerX - mx, best.centerY - my) ? o : best));
}
