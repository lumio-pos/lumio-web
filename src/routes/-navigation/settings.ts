import { GearIcon } from "@phosphor-icons/react";
import { defineMessage } from "react-intl";
import type { NavigationItem } from "../-navigation.ts";

export const item: NavigationItem = {
  position: 10,
  to: "/settings",
  icon: GearIcon,
  name: defineMessage({
    id: "app.navigation.settings",
    defaultMessage: "Pengaturan",
  }),
  permissions: [],
  // Each part of the page has a right of its own.
  anyOf: [
    "selling-settings.view",
    "audit.view",
    "outlets.manage",
    "support-access.manage",
  ],
};
