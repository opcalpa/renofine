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
import { shapeToRow } from './shapeRow';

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
      return plans;
    } else {
      // Load from localStorage if offline
      const cachedPlans = loadPlansFromLocalStorage(projectId);
      if (cachedPlans) {
        toast.info('Loaded from offline cache');
        return cachedPlans;
      }
      return [];
    }
  } catch (error) {
    console.error('Error loading plans:', error);
    
    // Fallback to localStorage on error
    const cachedPlans = loadPlansFromLocalStorage(projectId);
    if (cachedPlans) {
      toast.warning('Using offline cache due to connection error');
      return cachedPlans;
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
  opts: { quiet?: boolean } = {}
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
 * Set a plan as default
 */
export const setDefaultPlan = async (
  projectId: string,
  planId: string
): Promise<boolean> => {
  try {
    // First, unset all defaults for this project
    await (supabase as any)
      .from('floor_map_plans')
      .update({ is_default: false })
      .eq('project_id', projectId);

    // Then set the new default
    const { error } = await (supabase as any)
      .from('floor_map_plans')
      .update({ is_default: true })
      .eq('id', planId);

    if (error) throw error;

    toast.success(i18n.t('floorPlans.defaultSet', 'Standardplan vald'));
    return true;
  } catch (error) {
    console.error('Error setting default plan:', error);
    toast.error(i18n.t('floorPlans.defaultSetFailed', 'Kunde inte välja standardplan'));
    return false;
  }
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

      const shapes = (data || []).map((dbShape: any) => ({
        id: dbShape.id,
        type: dbShape.shape_type,
        planId: dbShape.plan_id,
        coordinates: dbShape.shape_data?.points || dbShape.shape_data?.coordinates || {},
        color: dbShape.color || dbShape.shape_data?.fillColor,
        strokeColor: dbShape.stroke_color || dbShape.shape_data?.strokeColor,
        fillColor: dbShape.shape_data?.fillColor,
        text: dbShape.shape_data?.text,
        thicknessMM: dbShape.shape_data?.thicknessMM,
        heightMM: dbShape.shape_data?.heightMM,
        name: dbShape.shape_data?.name,
        roomId: dbShape.room_id,
        symbolType: dbShape.shape_data?.symbolType,
        metadata: dbShape.shape_data?.metadata,
        // Image-specific properties
        imageUrl: dbShape.shape_data?.imageUrl,
        imageOpacity: dbShape.shape_data?.imageOpacity,
        locked: dbShape.shape_data?.locked,
        zIndex: dbShape.shape_data?.zIndex,
        // View mode property
        shapeViewMode: dbShape.shape_data?.shapeViewMode,
        // Parent wall reference for elevation shapes
        parentWallId: dbShape.shape_data?.parentWallId,
        // Notes
        notes: dbShape.shape_data?.notes,
        // Material properties
        material: dbShape.shape_data?.material,
        materialSpec: dbShape.shape_data?.materialSpec,
        treatment: dbShape.shape_data?.treatment,
        treatmentColor: dbShape.shape_data?.treatmentColor,
        manufacturer: dbShape.shape_data?.manufacturer,
        productCode: dbShape.shape_data?.productCode,
        // Wall-relative positioning (for elevation objects like outlets, switches)
        wallRelative: dbShape.shape_data?.wallRelative,
        // Rotation + object/opening fields; rotation falls back to the copy
        // in metadata for rows saved while the top-level field was dropped
        rotation: dbShape.shape_data?.rotation ?? dbShape.shape_data?.metadata?.rotation,
        objectCategory: dbShape.shape_data?.objectCategory,
        openingKind: dbShape.shape_data?.openingKind,
        positionOnWall: dbShape.shape_data?.positionOnWall,
        openingDirection: dbShape.shape_data?.openingDirection,
        area: dbShape.shape_data?.area,
        surfaceTint: dbShape.shape_data?.surfaceTint,
        surfaceLabel: dbShape.shape_data?.surfaceLabel,
        surfacePattern: dbShape.shape_data?.surfacePattern,
        wallSurfaceColor: dbShape.shape_data?.wallSurfaceColor,
        wallPaint: dbShape.shape_data?.wallPaint,
        floorState: dbShape.shape_data?.floorState,
        floorHeating: dbShape.shape_data?.floorHeating,
        floorZones: dbShape.shape_data?.floorZones,
        floorLayout: dbShape.shape_data?.floorLayout,
        floorPaint: dbShape.shape_data?.floorPaint,
        sides: dbShape.shape_data?.sides,
      }));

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
  shapes: FloorMapShape[]
): Promise<boolean> => {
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
          .upsert(diff.upsert.map((shape) => shapeToRow(shape, planId, planData.project_id)), { onConflict: 'id', ignoreDuplicates: false });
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

    // Upsert shapes (UPDATE existing or INSERT new) - much safer than DELETE + INSERT
    if (shapes.length > 0) {
      const shapesToUpsert = shapes.map((shape) => shapeToRow(shape, planId, planData.project_id));

      const { error: upsertError } = await (supabase as any)
        .from('floor_map_shapes')
        .upsert(shapesToUpsert, { 
          onConflict: 'id',  // Use ID as unique key
          ignoreDuplicates: false  // Update existing rows
        });

      if (upsertError) {
        console.error('❌ Error upserting shapes:', upsertError);
        throw upsertError;
      }
      // Upserted shapes successfully
      
      // Clean up: Delete shapes that are in DB but not in our current state
      // This handles shapes that were deleted in the UI
      const currentShapeIds = shapes.map(s => s.id);
      // Cleaning up deleted shapes

      // First, get all shapes in DB for this plan (including room_id so we can clear floor_plan_position)
      const { data: dbShapes } = await (supabase as any)
        .from('floor_map_shapes')
        .select('id, room_id')
        .eq('plan_id', planId);

      if (dbShapes && dbShapes.length > 0) {
        const shapesToDelete = dbShapes.filter((s: any) => !currentShapeIds.includes(s.id));

        if (shapesToDelete.length > 0) {
          const idsToDelete = shapesToDelete.map((s: any) => s.id);
          const { error: cleanupError } = await (supabase as any)
            .from('floor_map_shapes')
            .delete()
            .in('id', idsToDelete);

          if (cleanupError) {
            // Non-critical cleanup error - don't throw
          }

          // Clear floor_plan_position on rooms whose shapes were deleted
          const roomIdsToClear = shapesToDelete
            .filter((s: any) => s.room_id)
            .map((s: any) => s.room_id);
          if (roomIdsToClear.length > 0) {
            await (supabase as any)
              .from('rooms')
              .update({ floor_plan_position: null })
              .in('id', roomIdsToClear);
          }
        }
      }
    } else {
      // No shapes = delete all shapes for this plan
      // First get room_ids to clear before deleting
      const { data: remainingShapes } = await (supabase as any)
        .from('floor_map_shapes')
        .select('room_id')
        .eq('plan_id', planId);

      const { error: deleteError } = await (supabase as any)
        .from('floor_map_shapes')
        .delete()
        .eq('plan_id', planId);

      if (deleteError) {
        throw deleteError;
      }

      // Clear floor_plan_position on all affected rooms
      const roomIdsToClear = (remainingShapes || [])
        .filter((s: any) => s.room_id)
        .map((s: any) => s.room_id);
      if (roomIdsToClear.length > 0) {
        await (supabase as any)
          .from('rooms')
          .update({ floor_plan_position: null })
          .in('id', roomIdsToClear);
      }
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
