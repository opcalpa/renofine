/**
 * "Sitter i" on what is in or on another object (the oven in its housing, the
 * lamp on the mirror), "Innehåller" on the host. The relation is made by
 * placing the object there and undone by moving it out
 * (editor/objects/objectHost.ts), so the row only names and opens.
 */

import { useTranslation } from 'react-i18next';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { useEditorUiStore } from '../editor/state/uiStore';
import { getObjectDef } from '../editor/objects/objectModel';
import { objectChildren, objectHostOf } from '../editor/objects/objectHost';
import { ceilingHostOf } from '../editor/objects/ceilingHost';
import { roomDrawnMetrics } from '../editor/sync/roomDrawnMetrics';
import { getAdminDefaults } from '../canvas/constants';
import { Row } from './panelParts';
import type { TFunction } from 'i18next';

/** "Högskåp 600": the name and the width, as a joiner says it. */
export const hostLabel = (s: FloorMapShape, t: TFunction) => {
  const def = getObjectDef(s);
  const name = s.name?.trim() || (def ? t(def.nameKey, def.name) : t('objectDetails.object', 'Objekt'));
  const width = s.wallRelative?.width ?? def?.dimensions.width;
  return width ? `${name} ${Math.round(width)}` : name;
};

export const HostRow = ({ shape, open, onToggle }: { shape: FloorMapShape; open: boolean; onToggle: (id: string) => void }) => {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const hostId = objectHostOf(shape)?.id;
  const host = hostId ? shapes.find((s) => s.id === hostId) : undefined;
  const children = objectChildren(shape.id, shapes);
  const ceiling = !host ? ceilingHostOf(shape, shapes) : null;
  if (ceiling?.kind === 'ceiling') return <CeilingRow room={ceiling.room} shapes={shapes} open={open} onToggle={onToggle} />;
  if (!host && children.length === 0) return null;

  const nameOf = (s: FloorMapShape) => hostLabel(s, t);
  const openShape = (id: string) => {
    useFloorMapStore.getState().setSelectedShapeIds([id]);
    useEditorUiStore.getState().setObjectDetailsId(id);
  };
  const link = (s: FloorMapShape) => (
    <button
      key={s.id}
      type="button"
      onClick={() => openShape(s.id)}
      className="block w-full truncate rounded-md px-2 py-1.5 text-left text-xs text-gray-700 hover:bg-gray-50"
      data-testid="object-host-link"
    >
      {nameOf(s)} →
    </button>
  );

  if (host) {
    return (
      <Row id="object-host" label={t('objectDetails.host.in', 'Sitter i')} value={nameOf(host)} open={open} onToggle={onToggle}>
        {link(host)}
        <p className="mt-1.5 text-[11px] text-gray-500">
          {t('objectDetails.host.hint', 'Följer med när {{host}} flyttas, kopieras eller tas bort. Flytta ut det för att lossa det.', { host: nameOf(host) })}
        </p>
      </Row>
    );
  }
  return (
    <Row
      id="object-host"
      label={t('objectDetails.host.holds', 'Innehåller')}
      value={children.map(nameOf).join(' · ')}
      open={open}
      onToggle={onToggle}
    >
      {children.map(link)}
    </Row>
  );
};

/** A ceiling fitting in its room's ceiling: which room, at what height, and that it follows. */
function CeilingRow({ room, shapes, open, onToggle }: { room: FloorMapShape; shapes: FloorMapShape[]; open: boolean; onToggle: (id: string) => void }) {
  const { t } = useTranslation();
  const fallback = getAdminDefaults().wallHeightMM;
  const heightMM = roomDrawnMetrics(room, shapes, fallback).ceilingHeightMm || fallback;
  const name = room.name?.trim() || t('objectDetails.host.room', 'rummet');
  const value = t('objectDetails.host.ceilingOf', 'Taket i {{room}} · {{mm}}', { room: name, mm: Math.round(heightMM).toLocaleString('sv-SE') });
  return (
    <Row id="object-host" label={t('objectDetails.host.in', 'Sitter i')} value={value} open={open} onToggle={onToggle}>
      <button
        type="button"
        onClick={() => {
          useFloorMapStore.getState().setSelectedShapeIds([room.id]);
          useEditorUiStore.getState().setRoomPanelId(room.id, null);
        }}
        className="block w-full truncate rounded-md px-2 py-1.5 text-left text-xs text-gray-700 hover:bg-gray-50"
        data-testid="object-host-room-link"
      >
        {t('objectDetails.host.openRoom', 'Visa {{room}} (där takhöjden ändras) →', { room: name })}
      </button>
      <p className="mt-1.5 text-[11px] text-gray-500" data-testid="object-host-ceiling-hint">
        {t('objectDetails.host.ceilingHint', 'Hänger i taket. Ändras takhöjden eller flyttas rummet följer den med. I ett sänkt tak hänger den från det sänkta taket.')}
      </p>
    </Row>
  );
}
