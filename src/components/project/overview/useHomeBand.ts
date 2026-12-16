/**
 * The drawing Översikt's band shows (BACKLOG photos-kept-as-before-2026-12-15), read the way the address page reads
 * it, and the project's phase, which picks the kind of picture the band starts on. The pictures themselves come from
 * the photo section's own data (useInspirationData), so the band and "Alla bilder" show the same thing.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fetchPlanPreviews, type PlanPreview } from '@/services/planInheritance';

export interface HomeBandData {
  plan: PlanPreview | null;
  /** projects.status: planning, active, completed … */
  status: string | null;
}

export function useHomeBand(projectId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['home-band', projectId],
    enabled,
    // Read again each time Översikt shows: a drawing saved a moment ago must replace "Börja med bostaden" at once.
    staleTime: 0,
    retry: 2,
    queryFn: async (): Promise<HomeBandData> => {
      const [previews, project] = await Promise.all([
        fetchPlanPreviews([projectId]),
        supabase.from('projects').select('status').eq('id', projectId).maybeSingle(),
      ]);
      const plan = previews.get(projectId) ?? null;
      // fetchPlanPreviews says nothing when a read fails; "no drawing" must be true before the band invites one.
      if (!plan) {
        const { count, error } = await supabase.from('floor_map_shapes').select('id', { count: 'exact', head: true }).eq('project_id', projectId).in('shape_type', ['room', 'wall']);
        if (error || count) throw new Error('useHomeBand: drawing not read');
      }
      return { plan, status: project.data?.status ?? null };
    },
  });
}
