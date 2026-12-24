import { StorefrontIcon } from "@phosphor-icons/react";
import { defineMessage } from "react-intl";
import type { NavigationItem } from "../-navigation.ts";

export const item: NavigationItem = {
  position: 9,
  to: "/outlets",
  icon: StorefrontIcon,
  name: defineMessage({
    id: "app.navigation.outlets",
    defaultMessage: "Outlet",
  }),
  permissions: ["outlets.view"],
};
