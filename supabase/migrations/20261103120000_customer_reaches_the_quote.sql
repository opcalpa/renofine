-- Kunden når fram (nattprov 2026-11-03, jobb 1). Four things that each stopped a customer:
-- 1. Quote, ÄTA, invoice and the Team pen write customer_view_access to project_invitations, where the column did not
--    exist (PGRST204 since 2026-04-28): add it.
-- 2. An address typed with a capital letter could not be accepted (policies compared e-mail exactly, auth stores lower
--    case): store invitation addresses in lower case and compare lower() in the three policies.
-- 3. A customer could read the firm's drafts (quotes, invoices and their rows): drafts are for the firm.
-- 4. Every project member could read invoice rows; rows now follow the invoice's own visibility.

ALTER TABLE public.project_invitations ADD COLUMN IF NOT EXISTS customer_view_access text;

CREATE OR REPLACE FUNCTION public.sync_invitation_email()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
  IF NEW.email IS NOT NULL AND NEW.invited_email IS NULL THEN
    NEW.invited_email := NEW.email;
  ELSIF NEW.invited_email IS NOT NULL AND NEW.email IS NULL THEN
    NEW.email := NEW.invited_email;
  END IF;
  NEW.email := lower(btrim(NEW.email));
  NEW.invited_email := lower(btrim(NEW.invited_email));
  RETURN NEW;
END;
$function$;

UPDATE public.project_invitations
SET email = lower(btrim(email)), invited_email = lower(btrim(invited_email))
WHERE email <> lower(btrim(email)) OR invited_email <> lower(btrim(invited_email));

DROP POLICY IF EXISTS "Users can respond to their invitations" ON public.project_invitations;
CREATE POLICY "Users can respond to their invitations"
ON public.project_invitations FOR UPDATE
USING (
  lower(invited_email) = (SELECT lower(profiles.email) FROM profiles WHERE profiles.user_id = auth.uid())
  OR invited_phone = (SELECT profiles.phone FROM profiles WHERE profiles.user_id = auth.uid())
)
WITH CHECK (
  lower(invited_email) = (SELECT lower(profiles.email) FROM profiles WHERE profiles.user_id = auth.uid())
  OR invited_phone = (SELECT profiles.phone FROM profiles WHERE profiles.user_id = auth.uid())
);

DROP POLICY IF EXISTS "Users can view their own invitations" ON public.project_invitations;
CREATE POLICY "Users can view their own invitations"
ON public.project_invitations FOR SELECT
USING (
  lower(invited_email) = (SELECT lower(profiles.email) FROM profiles WHERE profiles.user_id = auth.uid())
  OR invited_phone = (SELECT profiles.phone FROM profiles WHERE profiles.user_id = auth.uid())
);

DROP POLICY IF EXISTS "Invited users can create own share" ON public.project_shares;
CREATE POLICY "Invited users can create own share"
ON public.project_shares FOR INSERT
WITH CHECK (
  shared_with_user_id = get_user_profile_id()
  AND EXISTS (
    SELECT 1 FROM project_invitations pi
    WHERE pi.project_id = project_shares.project_id
      AND pi.status = 'pending'
      AND lower(COALESCE(pi.invited_email, pi.email)) =
          (SELECT lower(profiles.email) FROM profiles WHERE profiles.user_id = auth.uid())
  )
);

-- 3. Drafts stay with the firm.
DROP POLICY IF EXISTS "Project members can view quotes" ON public.quotes;
CREATE POLICY "Project members can view quotes"
ON public.quotes FOR SELECT USING (
  is_system_admin()
  OR user_owns_project(project_id)
  OR (
    user_has_project_access(project_id) AND user_can_view_budget(project_id)
    AND (status <> 'draft' OR NOT user_is_client_on_project(project_id))
  )
);

DROP POLICY IF EXISTS "Client can view received quotes" ON public.quotes;
CREATE POLICY "Client can view received quotes"
ON public.quotes FOR SELECT USING (client_id = get_user_profile_id() AND status <> 'draft');

DROP POLICY IF EXISTS "Users can view invoices for their projects" ON public.invoices;
CREATE POLICY "Users can view invoices for their projects"
ON public.invoices FOR SELECT USING (
  is_system_admin()
  OR creator_id = get_user_profile_id()
  OR (client_id = get_user_profile_id() AND status <> 'draft')
  OR user_owns_project(project_id)
  OR (
    user_has_project_access(project_id) AND user_can_view_budget(project_id)
    AND (status <> 'draft' OR NOT user_is_client_on_project(project_id))
  )
);

-- Rows follow their document: the subquery runs under the caller's RLS on quotes/invoices.
DROP POLICY IF EXISTS "Users can view quote items" ON public.quote_items;
CREATE POLICY "Users can view quote items"
ON public.quote_items FOR SELECT USING (quote_id IN (SELECT q.id FROM public.quotes q));

DROP POLICY IF EXISTS "Users can view invoice items" ON public.invoice_items;
CREATE POLICY "Users can view invoice items"
ON public.invoice_items FOR SELECT USING (
  invoice_id IN (SELECT i.id FROM public.invoices i)
  OR EXISTS (
    SELECT 1 FROM invoices i2
    WHERE i2.id = invoice_items.invoice_id AND i2.project_id IS NOT NULL
      AND user_property_access_on_project(i2.project_id, 'viewer')
  )
);
