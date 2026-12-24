import { ChartBarIcon } from "@phosphor-icons/react";
import { defineMessage } from "react-intl";
import { reportTabs } from "../../features/reports/report-tabs.ts";
import type { NavigationItem } from "../-navigation.ts";

export const item: NavigationItem = {
  position: 2,
  to: "/reports",
  icon: ChartBarIcon,
  name: defineMessage({
    id: "app.navigation.reports",
    defaultMessage: "Laporan",
  }),
  permissions: ["outlets.view"],
  anyOf: reportTabs.map(({ permission }) => permission),
};
