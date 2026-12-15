/**
 * Mottagarens ändringar i databasen (beslut-fable-2026-12-15-foresla-andringar § 5 S2): one row per drawing and
 * person. The visitor saves her edits (save_plan_proposal), the owner reads every row of the project and rejects
 * an edit (reject_plan_edit); approving is an ordinary edit of the owner's drawing.
 */
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import type { ShapeEdit } from '@/components/floormap/editor/proposals/shapeEdits';

export interface PlanProposal {
  id: string;
  planId: string;
  authorName: string;
  edits: ShapeEdit[];
  /** shape id → the fingerprint of the edit that was rejected. */
  rejected: Record<string, string>;
  updatedAt: string;
}

const asRecord = (v: unknown): Record<string, string> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, string>) : {};

/** Saves the visitor's edits; answers what the owner has rejected so far. */
export async function savePlanProposal(planId: string, edits: ShapeEdit[], authorName: string): Promise<{ id: string; rejected: Record<string, string> }> {
  const { data, error } = await supabase.rpc('save_plan_proposal', {
    p_plan_id: planId,
    p_edits: edits as unknown as Json,
    p_author_name: authorName,
  });
  if (error) throw error;
  const answer = (data ?? {}) as Record<string, unknown>;
  return { id: String(answer.id ?? ''), rejected: asRecord(answer.rejected) };
}

/** The owner's view: every proposal for this plan, newest first. */
export async function fetchPlanProposals(planId: string): Promise<PlanProposal[]> {
  const { data, error } = await supabase
    .from('plan_proposals')
    .select('id, plan_id, author_name, edits, rejected, updated_at')
    .eq('plan_id', planId)
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    planId: row.plan_id,
    authorName: row.author_name,
    edits: Array.isArray(row.edits) ? (row.edits as unknown as ShapeEdit[]) : [],
    rejected: asRecord(row.rejected),
    updatedAt: row.updated_at,
  }));
}

/** Rejects one edit; `fingerprint` null takes the rejection back (Ångra). */
export async function rejectPlanEdit(proposalId: string, shapeId: string, fingerprint: string | null): Promise<void> {
  const { error } = await supabase.rpc('reject_plan_edit', { p_proposal_id: proposalId, p_shape_id: shapeId, p_fingerprint: fingerprint });
  if (error) throw error;
}
