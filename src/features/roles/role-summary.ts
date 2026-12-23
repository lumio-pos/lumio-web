import { defineMessages, type IntlShape } from "react-intl";
import type { Role } from "../../lib/api/generated/model/index.valibot.ts";
import { areasOf } from "./permissions.ts";

const messages = defineMessages({
  owner: { id: "roles.summary.owner", defaultMessage: "Tidak bisa diubah" },
  everywhere: { id: "roles.summary.everywhere", defaultMessage: "Semua area" },
  everywhereButBilling: {
    id: "roles.summary.everywhereButBilling",
    defaultMessage: "Semua area, kecuali langganan",
  },
  onlyCashier: {
    id: "roles.summary.onlyCashier",
    defaultMessage: "Hanya di kasir",
  },
  nothing: { id: "roles.summary.nothing", defaultMessage: "Belum ada izin" },
});

/** Where a role may do something, for the line under its name. */
export function summarize(intl: IntlShape, role: Role): string {
  if (role.isOwner) return intl.formatMessage(messages.owner);
  if (role.permissions.length === 0)
    return intl.formatMessage(messages.nothing);

  const areas = areasOf(role);
  const open = areas.filter(({ held }) => held.length > 0);
  if (open.length === areas.length) {
    const seesBilling = role.permissions.some(
      (permission) =>
        permission === "billing.view" || permission === "billing.manage",
    );
    return intl.formatMessage(
      seesBilling ? messages.everywhere : messages.everywhereButBilling,
    );
  }
  if (open.length === 1 && open[0].id === "cashier") {
    return intl.formatMessage(messages.onlyCashier);
  }
  return open
    .map(({ name }) => intl.formatMessage(name))
    .map((name, index) => (index === 0 ? name : withSmallStart(name)))
    .join(", ");
}

function withSmallStart(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}
