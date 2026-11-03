// ---------------------------------------------------------------------------
// RFQ Clone — a builder's yes to a homeowner's quote request
// ---------------------------------------------------------------------------

import { supabase } from "@/integrations/supabase/client";
import { linkNewProjectToProperty } from "@/services/propertyService";

/**
 * Accept a quote request: the scope (project, rooms, tasks, no prices) is copied into a project of
 * the builder's own and the invitation is marked accepted, in one database call
 * (`accept_rfq_invitation`). It runs there because the builder has no share on the homeowner's
 * project by design, so he cannot read it from here (nattprovet 3 nov). A second call returns the
 * same project. The homeowner is added later, when the builder sends the quote.
 */
export async function acceptRfqInvitation(token: string, builderProfileId: string): Promise<string> {
  const { data: projectId, error } = await supabase.rpc("accept_rfq_invitation", { p_token: token });
  if (error || !projectId) throw new Error(error?.message ?? "No project");

  const { data: project } = await supabase
    .from("projects")
    .select("name, address, postal_code, city, property_designation, property_id")
    .eq("id", projectId)
    .single();
  // The clone is a project at the customer's address: give it its own property in the builder's
  // account (best effort, and only once).
  if (project && !project.property_id) {
    await linkNewProjectToProperty(projectId, {
      ownerProfileId: builderProfileId,
      address: project.address,
      postalCode: project.postal_code,
      city: project.city,
      propertyDesignation: project.property_designation,
      fallbackName: project.name,
    });
  }
  return projectId;
}
