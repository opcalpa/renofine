/**
 * The project's "Från fältet" as the planner holds it: one load shared by the
 * marks on the plan and the task panel, so an answer in the panel clears its
 * mark at once (beslut-fable-2026-11-06 § 2). Null where nobody answers the
 * field: the demo, a read-only member, a customer.
 */
import { createContext, useContext } from 'react';
import type { FieldInbox } from '@/hooks/useFieldInbox';

export const PlanFieldInboxContext = createContext<{ projectId: string; inbox: FieldInbox } | null>(null);
export const usePlanFieldInbox = () => useContext(PlanFieldInboxContext);
