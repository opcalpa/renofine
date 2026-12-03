/**
 * The e-mail that carries a quote or an invoice to the customer. `functions.invoke` does not throw on a failed
 * edge function (it returns `{ error }`), so a 500 used to pass as sent. The document stays sent (the invitation
 * exists, and sending again sends the e-mail again); what failed is said, and the error reaches Sentry instead of only the browser console.
 */
import * as Sentry from "@sentry/react";
import { toast } from "sonner";
import i18n from "@/i18n/config";
import { supabase } from "@/integrations/supabase/client";

export async function sendDocumentEmail(
  fn: "send-quote-email" | "send-invoice-email",
  body: Record<string, unknown>,
): Promise<boolean> {
  let failure: unknown = null;
  try {
    const { error } = await supabase.functions.invoke(fn, { body });
    failure = error ?? null;
  } catch (e) {
    failure = e;
  }
  if (!failure) return true;
  console.error(`${fn} failed:`, failure);
  Sentry.captureException(failure, { tags: { edgeFunction: fn } });
  toast.warning(
    fn === "send-quote-email"
      ? i18n.t("documentEmail.quoteNotSent", "Offerten står som skickad, men mejlet till kunden gick inte iväg. Skicka offerten igen om en stund.")
      : i18n.t("documentEmail.invoiceNotSent", "Fakturan står som skickad, men mejlet till kunden gick inte iväg. Skicka fakturan igen om en stund."),
  );
  return false;
}
