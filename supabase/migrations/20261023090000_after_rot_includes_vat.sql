-- total_after_rot is what the customer pays: price + VAT − ROT. The app stored price − ROT (VAT left out),
-- and the customer's budget and the documents card show it as the amount to pay: the demo's accepted
-- quote read 112 880 kr where the customer pays 146 380 (quality round 22–23 okt, Carl's ok 23 okt).
-- recalculateQuoteTotals now stores price + VAT − ROT; this recomputes every stored quote and invoice the
-- same way, with VAT per line as the document view reads it (vat_amount, else total_price × vat_rate, 25 %).
--
-- Revert (the old value was always price − ROT):
--   UPDATE public.quotes   SET total_after_rot = total_amount - coalesce(total_rot_deduction, 0);
--   UPDATE public.invoices SET total_after_rot = total_amount - coalesce(total_rot_deduction, 0);

UPDATE public.quotes d SET
  vat_total = v.vat,
  total_after_rot = round((d.total_amount + v.vat - coalesce(d.total_rot_deduction, 0))::numeric, 2)
FROM (
  SELECT q.id, coalesce(
    (SELECT sum(coalesce(i.vat_amount, i.total_price * coalesce(i.vat_rate, 25) / 100)) FROM public.quote_items i WHERE i.quote_id = q.id),
    q.total_amount * 0.25
  ) AS vat
  FROM public.quotes q
) v
WHERE v.id = d.id
  AND abs(coalesce(d.total_after_rot, 0) - (d.total_amount + v.vat - coalesce(d.total_rot_deduction, 0))) > 0.005;

UPDATE public.invoices d SET
  vat_total = v.vat,
  total_after_rot = round((d.total_amount + v.vat - coalesce(d.total_rot_deduction, 0))::numeric, 2)
FROM (
  SELECT n.id, coalesce(
    (SELECT sum(coalesce(i.vat_amount, i.total_price * coalesce(i.vat_rate, 25) / 100)) FROM public.invoice_items i WHERE i.invoice_id = n.id),
    n.total_amount * 0.25
  ) AS vat
  FROM public.invoices n
) v
WHERE v.id = d.id
  AND abs(coalesce(d.total_after_rot, 0) - (d.total_amount + v.vat - coalesce(d.total_rot_deduction, 0))) > 0.005;
