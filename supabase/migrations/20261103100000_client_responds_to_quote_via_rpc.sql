-- A client answers a quote through respond_to_quote, never through UPDATE.
-- Nattprov 2026-11-03 (BACKLOG nattprov-kunden-kan-skriva-offerter): "Project members can update quotes" let a client
-- with budget_access = 'view' update every column, so she could set total_amount = 1000 and status = 'accepted' on the
-- firm's quote; handle_quote_status_project_sync then made the project active with contract_value 1000.
-- Also: the firm's own view of its quote no longer counts as the customer's (nattprov-agarens-visning-blir-kundens).

DROP POLICY IF EXISTS "Project members can update quotes" ON public.quotes;
DROP POLICY IF EXISTS "Project owners can update quotes" ON public.quotes;

CREATE POLICY "Project owners can update quotes"
ON public.quotes FOR UPDATE TO authenticated
USING (user_owns_project(project_id))
WITH CHECK (user_owns_project(project_id));

CREATE OR REPLACE FUNCTION public.respond_to_quote(p_quote_id uuid, p_response text)
RETURNS public.quotes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  q public.quotes;
  v_me uuid := get_user_profile_id();
  v_owns boolean;
  v_firm_owns boolean;
BEGIN
  IF p_response NOT IN ('accepted', 'rejected', 'viewed') THEN
    RAISE EXCEPTION 'invalid response %', p_response USING ERRCODE = '22023';
  END IF;

  SELECT * INTO q FROM quotes WHERE id = p_quote_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'quote not found' USING ERRCODE = 'P0002';
  END IF;

  v_owns := user_owns_project(q.project_id);
  IF NOT (v_owns OR (user_has_project_access(q.project_id) AND user_can_view_budget(q.project_id))) THEN
    RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
  END IF;

  -- The firm owns the project when the quote's creator is its owner; a homeowner's
  -- RFQ project is owned by the homeowner, who is the recipient.
  v_firm_owns := EXISTS (SELECT 1 FROM projects WHERE id = q.project_id AND owner_id = q.creator_id);

  IF p_response = 'viewed' THEN
    IF q.status = 'draft' OR q.viewed_at IS NOT NULL OR v_me = q.creator_id OR (v_owns AND v_firm_owns) THEN
      RETURN q;
    END IF;
    UPDATE quotes SET viewed_at = now() WHERE id = p_quote_id RETURNING * INTO q;
    RETURN q;
  END IF;

  -- A creator who does not own the project (a builder answering an RFQ) cannot accept his own quote.
  IF v_me = q.creator_id AND NOT v_owns THEN
    RAISE EXCEPTION 'the sender cannot answer their own quote' USING ERRCODE = '42501';
  END IF;
  IF q.status <> 'sent' THEN
    RAISE EXCEPTION 'quote is %, not sent', q.status USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('renofine.quote_response', 'on', true);
  UPDATE quotes SET status = p_response WHERE id = p_quote_id RETURNING * INTO q;
  RETURN q;
END;
$$;

REVOKE ALL ON FUNCTION public.respond_to_quote(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_to_quote(uuid, text) TO authenticated;

-- Only the project owner, or a recipient through respond_to_quote, may accept or reject. Closes the same door for a
-- builder who created a quote in a homeowner's RFQ project ("Creator can update own quotes" still lets him edit it).
CREATE OR REPLACE FUNCTION public.guard_quote_answer()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NEW.status IN ('accepted', 'rejected')
     AND auth.uid() IS NOT NULL
     AND COALESCE(current_setting('renofine.quote_response', true), '') <> 'on'
     AND NOT user_owns_project(NEW.project_id) THEN
    RAISE EXCEPTION 'answer a quote with respond_to_quote' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_quote_answer ON public.quotes;
CREATE TRIGGER guard_quote_answer
BEFORE UPDATE OF status ON public.quotes
FOR EACH ROW EXECUTE FUNCTION public.guard_quote_answer();
