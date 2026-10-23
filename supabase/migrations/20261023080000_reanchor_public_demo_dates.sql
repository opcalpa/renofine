-- The public example project ("Demo: Renovering Vasastan") is seeded with fixed dates in May–June 2026.
-- By October every visitor met a renovation that had stood still for four months: "8 försenade",
-- "Inget slutdatum satt", work marked done in the past and due in the past (blind review 22 okt).
--
-- reanchor_public_demo() moves every date of the example by the same number of days, so the work in
-- progress always started two days ago and the project reads as running now. One shift for all
-- tables keeps the example consistent with itself (an invoice still follows the work it bills).
-- The project's own start and goal dates follow its work. Runs nightly with pg_cron, and once now.
--
-- Only the public demo project is touched (fixed id). Idempotent: a second run the same day moves
-- nothing. Revert: there is nothing to restore; the dates are relative by design. To stop it:
--   SELECT cron.unschedule('reanchor-public-demo');

CREATE OR REPLACE FUNCTION public.reanchor_public_demo()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  demo CONSTANT uuid := '00000000-0000-0000-0000-000000000001';
  anchor date;
  shift integer;
  span interval;
BEGIN
  SELECT min(start_date) INTO anchor FROM tasks WHERE project_id = demo AND status = 'in_progress';
  IF anchor IS NULL THEN
    SELECT min(start_date) INTO anchor FROM tasks WHERE project_id = demo AND status NOT IN ('completed', 'done');
  END IF;
  IF anchor IS NULL THEN
    RETURN 0;
  END IF;

  shift := (current_date - 2) - anchor;
  IF shift = 0 THEN
    RETURN 0;
  END IF;
  span := make_interval(days => shift);

  UPDATE tasks SET
    start_date = start_date + shift,
    finish_date = finish_date + shift,
    due_date = due_date + shift,
    invoice_due_date = invoice_due_date + shift,
    ata_approved_at = ata_approved_at + span,
    created_at = created_at + span
  WHERE project_id = demo;

  UPDATE invoices SET
    due_date = due_date + shift,
    sent_at = sent_at + span,
    paid_at = paid_at + span,
    viewed_at = viewed_at + span,
    created_at = created_at + span
  WHERE project_id = demo;

  UPDATE quotes SET
    valid_until = valid_until + shift,
    viewed_at = viewed_at + span,
    created_at = created_at + span
  WHERE project_id = demo;

  UPDATE purchase_orders SET
    ordered_at = ordered_at + span,
    delivered_at = delivered_at + span,
    paid_at = paid_at + span,
    invoice_due_date = invoice_due_date + shift,
    created_at = created_at + span
  WHERE project_id = demo;

  UPDATE materials SET paid_date = paid_date + shift, created_at = created_at + span WHERE project_id = demo;
  UPDATE milestones SET date = date + shift WHERE project_id = demo;
  UPDATE time_entries SET date = date + shift, approved_at = approved_at + span, created_at = created_at + span WHERE project_id = demo;
  UPDATE comments SET created_at = created_at + span WHERE project_id = demo;
  UPDATE field_reports SET created_at = created_at + span WHERE project_id = demo;
  UPDATE activity_log SET created_at = created_at + span WHERE project_id = demo;
  UPDATE task_file_links SET invoice_date = invoice_date + shift WHERE project_id = demo;

  -- The project runs from its first work to a week after its last.
  UPDATE projects SET
    start_date = (SELECT min(start_date) FROM tasks WHERE project_id = demo),
    finish_goal_date = (SELECT max(finish_date) + 7 FROM tasks WHERE project_id = demo)
  WHERE id = demo;

  RETURN shift;
END;
$$;

REVOKE ALL ON FUNCTION public.reanchor_public_demo() FROM PUBLIC, anon, authenticated;

-- Nightly, after the anonymous-user cleanup (03:17).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'reanchor-public-demo') THEN
    PERFORM cron.unschedule('reanchor-public-demo');
  END IF;
  PERFORM cron.schedule('reanchor-public-demo', '41 3 * * *', 'SELECT public.reanchor_public_demo()');
END;
$$;
