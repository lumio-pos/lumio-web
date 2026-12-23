import { defineMessages, type IntlShape } from "react-intl";
import { useGetStaff } from "./api/generated/endpoints.ts";
import type { Session } from "./api/generated/model/index.valibot.ts";

const messages = defineMessages({
  payInvoice: {
    id: "app.readOnly.payInvoice",
    defaultMessage: "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  },
  askOwner: {
    id: "app.readOnly.askOwner",
    defaultMessage: "Minta pemilik membayar langganan.",
  },
});

/**
 * Why nobody can change data now. Undefined while the subscription allows it.
 * A role that cannot open the invoices is sent to the owner.
 */
export function readOnlyReason(
  intl: IntlShape,
  { permissions, subscriptionStatus }: Session,
): string | undefined {
  if (subscriptionStatus.sellingAllowed) return undefined;
  return intl.formatMessage(
    permissions.includes("billing.view")
      ? messages.payInvoice
      : messages.askOwner,
  );
}

/**
 * Whether the person works in every outlet, those of later included. Data of
 * the whole business needs it. Undefined while nobody can tell, and for a role
 * that may not see staff. The session does not say it: its outlets look the
 * same when somebody picked all of them one by one.
 */
export function useWorksInAllOutlets(session: Session): boolean | undefined {
  const canViewStaff = session.permissions.includes("staff.view");
  const { data } = useGetStaff(session.staffId, {
    query: { staleTime: 5 * 60_000, enabled: canViewStaff },
  });
  // A role that lost the permission can still have the profile in the cache.
  return canViewStaff ? data?.result.hasAllOutlets : undefined;
}
