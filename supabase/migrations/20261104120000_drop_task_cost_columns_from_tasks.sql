-- Jobb 2 (3 nov, migration 20261103160000) moved the firm's material cost, planned material rows and internal
-- notes from tasks to task_costs, which the customer cannot read, and left a transition trigger that moved any
-- late write across. Checked 4 nov before this: 0 of 485 tasks hold a value in these columns that task_costs
-- lacks, no database function or view reads them from tasks (global_search reads task_costs), no edge function
-- writes them, and the app compiles with the same errors with them removed from the generated types. So the
-- columns go, and with them the customer's last path to the firm's cost (tasks SELECT has no column grant).
--
-- Revert (columns come back empty; the values live in task_costs):
--   ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS material_estimate numeric;
--   ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS material_items jsonb DEFAULT '[]'::jsonb;
--   ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS internal_notes text;
--   -- then re-run the CREATE FUNCTION and CREATE TRIGGER from 20261103160000 (tg_tasks_cost_columns_to_task_costs,
--   -- AFTER INSERT OR UPDATE OF material_estimate, material_items, internal_notes ON public.tasks).

DROP TRIGGER IF EXISTS tasks_cost_columns_to_task_costs ON public.tasks;
DROP FUNCTION IF EXISTS public.tg_tasks_cost_columns_to_task_costs();

ALTER TABLE public.tasks DROP COLUMN IF EXISTS material_estimate;
ALTER TABLE public.tasks DROP COLUMN IF EXISTS material_items;
ALTER TABLE public.tasks DROP COLUMN IF EXISTS internal_notes;
