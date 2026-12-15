/**
 * What Översikt's band shows (BACKLOG photos-kept-as-before-2026-12-15, steg 2): the project's drawing, read the
 * way the address page reads it, and the photos kept on its rooms as Före. One query each; the band draws them.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { signRows } from '@/lib/fileUrl';
import { fetchPlanPreviews, type PlanPreview } from '@/services/planInheritance';

export interface BeforePhoto {
  id: string;
  url: string;
  roomId: string;
  sourceUrl: string | null;
}

export interface HomeBandData {
  plan: PlanPreview | null;
  photos: BeforePhoto[];
}

export function useHomeBand(projectId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['home-band', projectId],
    enabled,
    staleTime: 60_000,
    retry: 2,
    queryFn: async (): Promise<HomeBandData> => {
      const plan = (await fetchPlanPreviews([projectId])).get(projectId) ?? null;
      // fetchPlanPreviews says nothing when a read fails; "no drawing" must be true before the band invites one.
      if (!plan) {
        const { count, error } = await supabase.from('floor_map_shapes').select('id', { count: 'exact', head: true }).eq('project_id', projectId).in('shape_type', ['room', 'wall']);
        if (error || count) throw new Error('useHomeBand: drawing not read');
      }
      const roomIds = [...new Set((plan?.rooms ?? []).map((r) => r.roomId).filter((id): id is string => !!id))];
      if (!roomIds.length) return { plan, photos: [] };
      const { data, error } = await supabase
        .from('photos')
        .select('id, url, linked_to_id, source_url')
        .eq('linked_to_type', 'room')
        .eq('kind', 'before')
        .in('linked_to_id', roomIds)
        .order('created_at', { ascending: true });
      if (error) {
        console.error('useHomeBand: photos failed', error);
        return { plan, photos: [] };
      }
      const signed = await signRows<{ id: string; url: string; linked_to_id: string; source_url: string | null }>(data ?? []);
      return { plan, photos: signed.map((p) => ({ id: p.id, url: p.url, roomId: p.linked_to_id, sourceUrl: p.source_url })) };
    },
  });
}
