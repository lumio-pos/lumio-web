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
  refunds: { id: "reports.tabs.refunds", defaultMessage: "Refund" },
  days: { id: "reports.tabs.days", defaultMessage: "Tutup hari" },
  shifts: { id: "reports.tabs.shifts", defaultMessage: "Shift" },
  cash: { id: "reports.tabs.cash", defaultMessage: "Kas" },
  expenses: { id: "reports.tabs.expenses", defaultMessage: "Biaya toko" },
  profit: { id: "reports.tabs.profit", defaultMessage: "Laba" },
});

type ReportTab = {
  id: string;
  to: LinkProps["to"];
  name: MessageDescriptor;
  permission: Permission;
  /** The role needs these as well. */
  alsoNeeds?: Permission[];
};

/** Every tab in its order. The role sees those that it has the permissions for. */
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
    id: "refunds",
    to: "/reports/refunds",
    name: messages.refunds,
    permission: "sales.view",
  },
  {
    id: "days",
    to: "/reports/day-close",
    name: messages.days,
    permission: "day-close-reports.view",
  },
  {
    id: "shifts",
    to: "/reports/shifts",
    name: messages.shifts,
    permission: "shifts.view",
  },
  {
    id: "cash",
    to: "/reports/cash",
    name: messages.cash,
    permission: "reports.view",
  },
  {
    id: "expenses",
    to: "/reports/expenses",
    name: messages.expenses,
    permission: "expenses.manage",
  },
  {
    id: "profit",
    to: "/reports/profit",
    name: messages.profit,
    permission: "reports.view",
    alsoNeeds: ["costs.view", "expenses.manage"],
  },
];

export function tabsFor({ permissions }: Session): ReportTab[] {
  return reportTabs.filter(({ permission, alsoNeeds = [] }) =>
    [permission, ...alsoNeeds].every((each) => permissions.includes(each)),
  );
}
