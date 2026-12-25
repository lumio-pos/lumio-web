import type { LinkProps } from "@tanstack/react-router";
import { defineMessages, type MessageDescriptor } from "react-intl";
import type {
  Permission,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";

const messages = defineMessages({
  sales: { id: "reports.tabs.sales", defaultMessage: "Penjualan" },
  items: { id: "reports.tabs.items", defaultMessage: "Per produk" },
  transactions: {
    id: "reports.tabs.transactions",
    defaultMessage: "Transaksi",
  },
  days: { id: "reports.tabs.days", defaultMessage: "Tutup hari" },
  cash: { id: "reports.tabs.cash", defaultMessage: "Kas" },
});

type ReportTab = {
  id: string;
  to: LinkProps["to"];
  name: MessageDescriptor;
  permission: Permission;
};

/** Every tab in its order. The role sees those that it has the permission for. */
export const reportTabs: ReportTab[] = [
  {
    id: "sales",
    to: "/reports",
    name: messages.sales,
    permission: "reports.view",
  },
  {
    id: "items",
    to: "/reports/items",
    name: messages.items,
    permission: "reports.view",
  },
  {
    id: "transactions",
    to: "/reports/transactions",
    name: messages.transactions,
    permission: "sales.view",
  },
  {
    id: "days",
    to: "/reports/day-close",
    name: messages.days,
    permission: "day-close-reports.view",
  },
  {
    id: "cash",
    to: "/reports/cash",
    name: messages.cash,
    permission: "reports.view",
  },
];

export function tabsFor({ permissions }: Session): ReportTab[] {
  return reportTabs.filter(({ permission }) =>
    permissions.includes(permission),
  );
}
