/**
 * The hover row: in read mode, one line beside the pointer says what is under it: a room's name,
 * floor area, jobs and their sum; a wall's length and height; a door's or window's width; an
 * object's name and size. A click still opens the full panel. Read mode only (a share, the landing
 * page's scene), and only for a mouse: a finger has no hover.
 */
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import { formatCurrency } from '@/lib/currency';
import { useFloorMapStore } from '../store';
import type { FloorMapShape, LineCoordinates, PolygonCoordinates } from '../types';
import { useEditorUiStore } from './state/uiStore';
import { worldToMm } from './core/units';
import { polygonAreaM2 } from '../utils/floorZones';
import { formatSqm } from '../utils/units';
import { objectSize } from './objects/objectSize';
import { objectLabel, openingLabel, roomLabel } from './layersTree/homeTree';

type RoomJobs = Map<string, { count: number; sum: number }>;

const mm = (value: number) => `${Math.round(value).toLocaleString('sv-SE')} mm`;

/** Jobs and their price per room, read once for the project shown. */
function useRoomJobs(projectId: string | null): RoomJobs {
  const [jobs, setJobs] = useState<RoomJobs>(new Map());
  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    supabase
      .from('tasks')
      .select('room_id, budget')
      .eq('project_id', projectId)
      .not('room_id', 'is', null)
      .then(({ data, error }) => {
        if (cancelled || error || !data) return;
        const next: RoomJobs = new Map();
        for (const row of data) {
          if (!row.room_id) continue;
          const entry = next.get(row.room_id) ?? { count: 0, sum: 0 };
          entry.count += 1;
          entry.sum += Number(row.budget) || 0;
          next.set(row.room_id, entry);
        }
        setJobs(next);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);
  return jobs;
}

function describe(shape: FloorMapShape, jobs: RoomJobs, t: ReturnType<typeof useTranslation>['t']): string[] {
  if (shape.type === 'room') {
    const points = (shape.coordinates as PolygonCoordinates).points ?? [];
    const area = shape.area ?? (points.length >= 3 ? polygonAreaM2(points) : 0);
    const parts = [roomLabel(shape, t)];
    if (area > 0) parts.push(formatSqm(area));
    const roomJobs = shape.roomId ? jobs.get(shape.roomId) : undefined;
    if (roomJobs && roomJobs.count > 0) {
      parts.push(t('floormap.hoverRow.jobs', { count: roomJobs.count, defaultValue: '{{count}} arbeten' }));
      if (roomJobs.sum > 0) parts.push(formatCurrency(roomJobs.sum, 'SEK'));
    }
    return parts;
  }
  if (shape.type === 'wall') {
    const c = shape.coordinates as LineCoordinates;
    // The hover knows no side to measure from, so it gives the centreline and says so (a wall's length is the
    // inside on the side you look from; every other number names what it is).
    const length = mm(worldToMm(Math.hypot(c.x2 - c.x1, c.y2 - c.y1)));
    const parts = [t('floormap.hoverRow.wall', 'Vägg'), t('floormap.hoverRow.centerline', { value: length, defaultValue: '{{value}} väggmitt' })];
    if (shape.heightMM) parts.push(t('floormap.hoverRow.height', { value: mm(shape.heightMM), defaultValue: 'höjd {{value}}' }));
    return parts;
  }
  if (shape.type === 'opening') {
    const width = shape.wallRelative?.width;
    return width ? [openingLabel(shape, t), mm(width)] : [openingLabel(shape, t)];
  }
  const size = objectSize(shape);
  if (!size) return [];
  const dims = [size.width, size.depth].filter((v): v is number => !!v).map((v) => Math.round(v).toLocaleString('sv-SE'));
  return [objectLabel(shape, t), dims.length ? `${dims.join(' × ')} mm` : ''].filter(Boolean);
}

export function HoverRow({ container }: { container: React.RefObject<HTMLDivElement> }) {
  const { t } = useTranslation();
  const hoverId = useEditorUiStore((s) => s.hoverShapeId);
  const shapes = useFloorMapStore((s) => s.shapes);
  const projectId = useFloorMapStore((s) => s.currentProjectId);
  const jobs = useRoomJobs(projectId);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const rect = el.getBoundingClientRect();
      setAt({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    };
    const leave = () => {
      setAt(null);
      useEditorUiStore.getState().setHoverShapeId(null);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
    };
  }, [container]);

  const parts = useMemo(() => {
    const shape = hoverId ? shapes.find((s) => s.id === hoverId) : undefined;
    return shape ? describe(shape, jobs, t) : [];
  }, [hoverId, shapes, jobs, t]);

  if (!at || parts.length === 0) return null;
  const width = container.current?.clientWidth ?? 0;
  const flip = at.x > width - 280;

  return (
    <div
      role="status"
      data-testid="hover-row"
      className="pointer-events-none absolute z-30 flex items-baseline gap-3 whitespace-nowrap rounded-md bg-foreground px-3 py-1.5 text-[13px] text-background shadow-sm"
      style={{ left: flip ? undefined : at.x + 16, right: flip ? width - at.x + 16 : undefined, top: at.y + 18 }}
    >
      {parts.map((part, i) => (
        <span key={i} className={i === 0 ? '' : 'font-mono text-[12px] tabular-nums opacity-80'}>
          {part}
        </span>
      ))}
    </div>
  );
}
