import { supabase } from '@/integrations/supabase/client';
import { FloorMapPlan, FloorMapShape } from '../types';
import { toast } from 'sonner';
import i18n from '@/i18n/config';
import {
  saveShapesToLocalStorage,
  loadShapesFromLocalStorage,
  savePlansToLocalStorage,
  loadPlansFromLocalStorage,
  isOnline,
} from './localStorage';

/**
 * The floor_map_shapes row for a shape. Shared by the normal save and the
 * keepalive flush that runs while the page unloads, so both write the same row.
 */
import { planDiff, setPlanBaseline } from './planBaseline';
import { rowToShape, shapeToRow, type ShapeRow } from './shapeRow';
import { writesToProject } from '../editor/sync/projectWrites';

export { shapeToRow } from './shapeRow';


/**
 * Load all plans for a project
 */
export const loadPlansFromDB = async (projectId: string): Promise<FloorMapPlan[]> => {
  try {
    // Try loading from database if online
    if (isOnline()) {
      const { data, error } = await (supabase as any)
        .from('floor_map_plans')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: true });

      if (error) throw error;

      const plans = (data || []).map((dbPlan: any) => ({
        id: dbPlan.id,
        projectId: dbPlan.project_id,
        name: dbPlan.name,
        isDefault: dbPlan.is_default,
        viewSettings: dbPlan.view_settings,
        createdAt: dbPlan.created_at,
        updatedAt: dbPlan.updated_at,
      }));

      // Cache to localStorage
      savePlansToLocalStorage(projectId, plans);
      return pinnedFirst(plans);
    } else {
      // Load from localStorage if offline
      const cachedPlans = loadPlansFromLocalStorage(projectId);
      if (cachedPlans) {
        toast.info('Loaded from offline cache');
        return pinnedFirst(cachedPlans);
      }
      return [];
    }
  } catch (error) {
    console.error('Error loading plans:', error);
    
    // Fallback to localStorage on error
    const cachedPlans = loadPlansFromLocalStorage(projectId);
    if (cachedPlans) {
      toast.warning('Using offline cache due to connection error');
      return pinnedFirst(cachedPlans);
    }
    
    toast.error(i18n.t('floorPlans.loadFailed', 'Kunde inte ladda planritningarna'));
    return [];
  }
};

/**
 * Create a new plan
 */
export const createPlanInDB = async (
  projectId: string,
  name: string,
  /** Quiet when the plan is made for the user, not by them (first open). */
  opts: { quiet?: boolean; silentFailure?: boolean; viewSettings?: Partial<FloorMapPlan['viewSettings']> } = {}
): Promise<FloorMapPlan | null> => {
  try {
    const { data, error } = await (supabase as any)
      .from('floor_map_plans')
      .insert({
        project_id: projectId,
        name,
        is_default: false,
        ...(opts.viewSettings ? { view_settings: opts.viewSettings } : {}),
      })
      .select()
      .single();

    if (error) throw error;

    if (!opts.quiet) toast.success(i18n.t('floorPlans.created', 'Planritning skapad'));
    return {
      id: data.id,
      projectId: data.project_id,
      name: data.name,
      isDefault: data.is_default,
      viewSettings: data.view_settings,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  } catch (error) {
    console.error('Error creating plan:', error);
    // The caller that falls back to something else says so itself.
    if (!opts.silentFailure) toast.error(i18n.t('floorPlans.createFailed', 'Kunde inte skapa planritningen'));
    return null;
  }
};

/**
 * The plan list a project must have, creating the first one when it has none.
 *
 * Concurrency-safe on purpose. Two mounts landing together both saw "no plans"
 * and both created one: a real project ended up with two identical
 * "Floor Plan 1" rows 136 ms apart. Sharing the in-flight promise per project
 * makes the second caller wait for the first one's answer instead of racing it.
 */
const planBootstraps = new Map<string, Promise<FloorMapPlan[]>>();

export const ensurePlansForProject = async (
  projectId: string,
  defaultPlanName: string
): Promise<FloorMapPlan[]> => {
  const inFlight = planBootstraps.get(projectId);
  if (inFlight) return inFlight;

  const run = (async () => {
    const loaded = await loadPlansFromDB(projectId);
    if (loaded.length > 0) return loaded;
    const created = await createPlanInDB(projectId, defaultPlanName, { quiet: true });
    return created ? [created] : [];
  })();

  planBootstraps.set(projectId, run);
  try {
    return await run;
  } finally {
    planBootstraps.delete(projectId);
  }
};

/**
 * Update plan details
 */
export const updatePlanInDB = async (
  planId: string,
  updates: Partial<FloorMapPlan>,
  opts: { quiet?: boolean; silentFailure?: boolean } = {}
): Promise<boolean> => {
  try {
    const dbUpdates: any = {};
    
    if (updates.name !== undefined) dbUpdates.name = updates.name;
    if (updates.isDefault !== undefined) dbUpdates.is_default = updates.isDefault;
    if (updates.viewSettings !== undefined) dbUpdates.view_settings = updates.viewSettings;

    const { error } = await (supabase as any)
      .from('floor_map_plans')
      .update(dbUpdates)
      .eq('id', planId);

    if (error) throw error;

    if (!opts.quiet) toast.success(i18n.t('floorPlans.updated', 'Planritningen uppdaterad'));
    return true;
  } catch (error) {
    if (opts.silentFailure) return false;
    console.error('Error updating plan:', error);
    toast.error(i18n.t('floorPlans.updateFailed', 'Kunde inte uppdatera planritningen'));
    return false;
  }
};

/**
 * Delete a plan
 */
export const deletePlanFromDB = async (planId: string): Promise<boolean> => {
  try {
    const { error } = await (supabase as any)
      .from('floor_map_plans')
      .delete()
      .eq('id', planId);

    if (error) throw error;

    toast.success(i18n.t('floorPlans.deleted', 'Planritningen raderad'));
    return true;
  } catch (error) {
    console.error('Error deleting plan:', error);
    toast.error(i18n.t('floorPlans.deleteFailed', 'Kunde inte radera planritningen'));
    return false;
  }
};

/**
 * The pinned plan first, the rest in the order they were made. The plan menu
 * lists them so and the planner opens the first one.
 */
export const pinnedFirst = (plans: FloorMapPlan[]): FloorMapPlan[] =>
  plans
    .map((plan, i) => ({ plan, i }))
    .sort((a, b) => Number(b.plan.isDefault) - Number(a.plan.isDefault) || a.i - b.i)
    .map(({ plan }) => plan);

/**
 * Pin a plan for the whole project (null unpins): it stands first in the plan
 * menu and is the one the planner opens. At most one plan is pinned.
 */
export const pinPlan = async (projectId: string, planId: string | null): Promise<boolean> => {
  try {
    const { error: unpinError } = await (supabase as any)
      .from('floor_map_plans')
      .update({ is_default: false })
      .eq('project_id', projectId)
      .eq('is_default', true);
    if (unpinError) throw unpinError;

    if (planId) {
      const { error } = await (supabase as any)
        .from('floor_map_plans')
        .update({ is_default: true })
        .eq('id', planId);
      if (error) throw error;
    }
    return true;
  } catch (error) {
    console.error('Error pinning plan:', error);
    toast.error(i18n.t('floormap.planPin.failed', 'Kunde inte fästa planritningen'));
    return false;
  }
};

/**
 * Rows ready to upsert, with every room_id that no longer has a rooms row
 * cleared. A room deleted with "Ta bort ritningen + rummet" and then brought
 * back with Cmd+Z (or an object that sat in it) still carries the dead id in
 * the editor; written as is, the foreign key rejects the save, and every
 * autosave after it fails ("Kunde inte spara") until the page is reloaded.
 */
const rowsWithLiveRoomIds = async (shapes: FloorMapShape[], planId: string, projectId: string) => {
  const rows = shapes.map((shape) => shapeToRow(shape, planId, projectId));
  const roomIds = [...new Set(rows.map((r) => r.room_id).filter((id): id is string => !!id))];
  if (roomIds.length === 0) return rows;
  const { data, error } = await supabase.from('rooms').select('id').in('id', roomIds);
  if (error) throw error;
  const live = new Set((data ?? []).map((r) => r.id));
  return rows.map((r) => (r.room_id && !live.has(r.room_id) ? { ...r, room_id: null } : r));
};

/**
 * Load shapes for a specific plan
 */
export const loadShapesForPlan = async (planId: string): Promise<FloorMapShape[]> => {
  // Loading shapes for plan
  
  try {
    // Try loading from database if online
    if (isOnline()) {
      // Fetching from database
      const { data, error } = await (supabase as any)
        .from('floor_map_shapes')
        .select('*')
        .eq('plan_id', planId);

      if (error) {
        console.error('❌ Error loading shapes from database:', error);
        throw error;
      }

      const shapes = (data || []).map((dbShape: ShapeRow) => rowToShape(dbShape));

      // Mapped shapes successfully

      // Cache to localStorage
      saveShapesToLocalStorage(planId, shapes);
      // What this session now knows is in the database: saves send only changes against it.
      setPlanBaseline(planId, shapes);
      return shapes;
    } else {
      // Load from localStorage if offline
      const cachedShapes = loadShapesFromLocalStorage(planId);
      if (cachedShapes) {
        toast.info('Loaded shapes from offline cache');
        return cachedShapes;
      }
      return [];
    }
  } catch (error) {
    console.error('Error loading shapes for plan:', error);
    
    // Fallback to localStorage on error
    const cachedShapes = loadShapesFromLocalStorage(planId);
    if (cachedShapes) {
      toast.warning('Using offline cache due to connection error');
      return cachedShapes;
    }
    
    return [];
  }
};

/**
 * Save shapes for a specific plan
 */
export const saveShapesForPlan = async (
  planId: string,
  shapes: FloorMapShape[],
  /** The visitor's own drawing copied into her new project ("Spara min ritning"): written while the planner still shows the demo. */
  { intoNewProject = false }: { intoNewProject?: boolean } = {}
): Promise<boolean> => {
  // The demo keeps its drawing in its own draft (demoDraft.ts), never in the project. Saving the
  // visitor's copy happens from that same screen, so it says so: the guard stopped it from 22 Oct to
  // 13 Nov and every "Spara min ritning" failed (ux-rond 13 nov).
  if (!intoNewProject && !writesToProject()) return false;
  // Saving shapes for plan
  
  // Always save to localStorage first (instant feedback)
  saveShapesToLocalStorage(planId, shapes);

  // If offline, inform user and return success
  if (!isOnline()) {
    // Offline mode, skipping database save
    toast.warning(
      i18n.t(
        'floormap.savedOffline',
        'Sparat lokalt. Ändringarna synkas när du är uppkopplad igen.'
      )
    );
    return true;
  }

  try {
    // Get the project_id from the plan first (required for RLS)
    const { data: planData, error: planError } = await (supabase as any)
      .from('floor_map_plans')
      .select('project_id')
      .eq('id', planId)
      .single();

    if (planError) {
      console.error('❌ Error fetching plan:', planError);
      throw planError;
    }
    if (!planData?.project_id) {
      console.error('❌ Plan not found or missing project_id');
      throw new Error('Plan not found or missing project_id');
    }
    
    // Found project_id

    // Only this session's own changes, when it knows what the database held:
    // another tab's new shapes are never deleted, its edits never overwritten
    // by an unchanged stale copy.
    const diff = planDiff(planId, shapes);
    if (diff) {
      if (diff.upsert.length > 0) {
        const { error: upsertError } = await (supabase as any)
          .from('floor_map_shapes')
          .upsert(await rowsWithLiveRoomIds(diff.upsert, planId, planData.project_id), { onConflict: 'id', ignoreDuplicates: false });
        if (upsertError) throw upsertError;
      }
      if (diff.deleteIds.length > 0) {
        const { data: gone } = await (supabase as any)
          .from('floor_map_shapes')
          .select('id, room_id')
          .in('id', diff.deleteIds);
        const { error: deleteError } = await (supabase as any)
          .from('floor_map_shapes')
          .delete()
          .in('id', diff.deleteIds);
        if (deleteError) throw deleteError;
        const roomIdsToClear = (gone || []).filter((s: any) => s.room_id).map((s: any) => s.room_id);
        if (roomIdsToClear.length > 0) {
          await (supabase as any).from('rooms').update({ floor_plan_position: null }).in('id', roomIdsToClear);
        }
      }
      setPlanBaseline(planId, shapes);
      return true;
    }

    // No baseline: this session never saw what the database holds (a new
    // plan, or a load that fell back to the offline cache). Write what we
    // have and delete nothing: a row we have not seen may be someone else's
    // new shape, and an empty state may be a failed load, not an empty plan.
    if (shapes.length > 0) {
      const { error: upsertError } = await (supabase as any)
        .from('floor_map_shapes')
        .upsert(await rowsWithLiveRoomIds(shapes, planId, planData.project_id), { onConflict: 'id', ignoreDuplicates: false });
      if (upsertError) throw upsertError;
    }

    setPlanBaseline(planId, shapes);
    return true;
  } catch (error) {
    console.error('❌ Error saving shapes for plan:', error);
    // Two very different failures used to share one answer. Offline IS a kind
    // of success — the shapes sit in localStorage and sync later. A rejected
    // write is not: it never lands, never syncs, and telling someone their
    // work is "saved offline" while the server refused it is a lie the app
    // keeps repeating every 2.5 seconds. Say which one happened, and let the
    // caller decide what to show for the second.
    if (!isOnline()) {
      toast.warning(
        i18n.t(
          'floormap.savedOffline',
          'Sparat lokalt. Ändringarna synkas när du är uppkopplad igen.'
        )
      );
      return true;
    }
    return false;
  }
};

/**
 * Merge multiple plans into one
 */
export const mergePlans = async (
  projectId: string,
  planIds: string[],
  newName: string
): Promise<FloorMapPlan | null> => {
  try {
    // Load all shapes from all selected plans
    const allShapes: FloorMapShape[] = [];
    
    for (const planId of planIds) {
      const shapes = await loadShapesForPlan(planId);
      allShapes.push(...shapes);
    }

    // Create new plan
    const newPlan = await createPlanInDB(projectId, newName);
    if (!newPlan) return null;

    // Save all merged shapes to the new plan
    await saveShapesForPlan(newPlan.id, allShapes);

    toast.success(`Merged ${planIds.length} plans into "${newName}"`);
    return newPlan;
  } catch (error) {
    console.error('Error merging plans:', error);
    toast.error('Failed to merge plans');
    return null;
  }
};
