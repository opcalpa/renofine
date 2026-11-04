-- The example showed orders "beställd 5 nov" and rows created 6 nov on 4 nov: reanchor_public_demo()
-- put the first running work 2 days back, but the seed puts it 4 days back (seed_demo_content: v_today-4),
-- so every seeded "yesterday" landed tomorrow. Anchor 5 days back: the seed's day maps to yesterday, so a
-- created_at with a late time of day still lies in the past. Same function otherwise; re-run once now.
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

  shift := (current_date - 5) - anchor;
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

SELECT public.reanchor_public_demo();
