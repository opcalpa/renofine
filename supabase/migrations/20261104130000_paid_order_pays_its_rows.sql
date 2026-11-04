-- Samma krona har en källa (beslut 4 nov § 1): a purchase order that is paid makes its rows paid. Inköp counts
-- Betalt from purchase_orders.paid_at, Budget from materials.paid_amount; the app's "Markera betald" writes both,
-- but anything that sets paid_at another way (the demo seed, an import, SQL) left the rows at 0 kr, and the two
-- tabs disagreed (Colorama 4 403 kr betald in Inköp, 0 kr in Budget). Only the paid direction: undoing a payment
-- goes through budgetPaymentService, which restores the rows from its own snapshot. A row that already has an
-- amount, has no price, or was declined, is left as it is.
--
-- Revert:
--   DROP TRIGGER IF EXISTS purchase_order_paid_pays_rows ON public.purchase_orders;
--   DROP TRIGGER IF EXISTS material_on_paid_order_is_paid ON public.materials;
--   DROP FUNCTION IF EXISTS public.tg_purchase_order_paid_pays_rows();
--   DROP FUNCTION IF EXISTS public.tg_material_on_paid_order_is_paid();
--   (the backfill below sets paid_amount = price_total, status 'paid' on rows of paid orders that had no amount)

CREATE OR REPLACE FUNCTION public.tg_purchase_order_paid_pays_rows()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.paid_at IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.paid_at IS NULL) THEN
    UPDATE materials
    SET paid_amount = coalesce(price_total, 0),
        status = 'paid',
        paid_date = coalesce(paid_date, NEW.paid_at::date)
    WHERE purchase_order_id = NEW.id
      AND coalesce(paid_amount, 0) = 0
      AND coalesce(price_total, 0) > 0
      AND status IS DISTINCT FROM 'declined';
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS purchase_order_paid_pays_rows ON public.purchase_orders;
CREATE TRIGGER purchase_order_paid_pays_rows
AFTER INSERT OR UPDATE OF paid_at ON public.purchase_orders
FOR EACH ROW EXECUTE FUNCTION public.tg_purchase_order_paid_pays_rows();

-- A row added to an order that is already paid (the seed inserts the order first, then its rows).
CREATE OR REPLACE FUNCTION public.tg_material_on_paid_order_is_paid()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  order_paid_at timestamptz;
BEGIN
  IF NEW.purchase_order_id IS NULL OR coalesce(NEW.paid_amount, 0) <> 0 OR coalesce(NEW.price_total, 0) <= 0
     OR NEW.status = 'declined' THEN
    RETURN NEW;
  END IF;
  SELECT paid_at INTO order_paid_at FROM purchase_orders WHERE id = NEW.purchase_order_id;
  IF order_paid_at IS NOT NULL THEN
    NEW.paid_amount := coalesce(NEW.price_total, 0);
    NEW.status := 'paid';
    NEW.paid_date := coalesce(NEW.paid_date, order_paid_at::date);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS material_on_paid_order_is_paid ON public.materials;
CREATE TRIGGER material_on_paid_order_is_paid
BEFORE INSERT ON public.materials
FOR EACH ROW EXECUTE FUNCTION public.tg_material_on_paid_order_is_paid();

-- Once, for every project: rows of paid orders that still read 0 kr.
UPDATE materials m
SET paid_amount = coalesce(m.price_total, 0),
    status = 'paid',
    paid_date = coalesce(m.paid_date, po.paid_at::date)
FROM purchase_orders po
WHERE m.purchase_order_id = po.id
  AND po.paid_at IS NOT NULL
  AND coalesce(m.paid_amount, 0) = 0
  AND coalesce(m.price_total, 0) > 0
  AND m.status IS DISTINCT FROM 'declined';
