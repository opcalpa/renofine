/**
 * Hörnets grepp on the plan (domen 8 dec § 5): a selected board shows a small diamond just inside each corner, as a
 * selected wall does at its corners. Drag it in to round the corner; a click opens Rundade hörn with that corner
 * picked, to type the radius. Filled when the corner is already rounded.
 */
import React from 'react';
import { Rect } from 'react-konva';
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../../types';
import { OBJECT_CORNER_GAP_PX, objectCornerGrips } from '../objects/objectCornerGrip';

const SELECT_COLOR = '#2563eb';

export const ObjectCornerGrips: React.FC<{ shapes: FloorMapShape[]; selectedIds: string[]; zoom: number }> = ({ shapes, selectedIds, zoom }) => {
  const { t } = useTranslation();
  if (selectedIds.length !== 1) return null;
  const shape = shapes.find((s) => s.id === selectedIds[0]);
  if (!shape || shape.locked) return null;
  return (
    <>
      {objectCornerGrips(shape, OBJECT_CORNER_GAP_PX / zoom).map((g) => (
        <Rect
          key={`objcorner-${g.index}`}
          name={`objcorner:${shape.id}:${g.index}`}
          x={g.at.x}
          y={g.at.y}
          width={7 / zoom}
          height={7 / zoom}
          offsetX={3.5 / zoom}
          offsetY={3.5 / zoom}
          rotation={45}
          fill={g.radiusMM > 0 ? SELECT_COLOR : '#ffffff'}
          stroke={SELECT_COLOR}
          strokeWidth={1.25 / zoom}
          hitStrokeWidth={8 / zoom}
          perfectDrawEnabled={false}
          onMouseEnter={(ev) => {
            const container = ev.target.getStage()?.container();
            if (!container) return;
            container.style.cursor = 'move';
            container.title =
              g.radiusMM > 0
                ? t('objectCorner.gripHintRound', 'Rundat hörn r {{mm}} mm. Dra för att ändra, klicka för att skriva måttet', { mm: g.radiusMM.toLocaleString('sv-SE') })
                : t('objectCorner.gripHint', 'Dra in mot mitten för att runda hörnet, klicka för att skriva måttet');
          }}
          onMouseLeave={(ev) => {
            const container = ev.target.getStage()?.container();
            if (!container) return;
            container.style.cursor = '';
            container.title = '';
          }}
        />
      ))}
    </>
  );
};
