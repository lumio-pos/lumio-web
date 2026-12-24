import { KeyIcon } from "@phosphor-icons/react";
import { defineMessage } from "react-intl";
import type { NavigationItem } from "../-navigation.ts";

export const item: NavigationItem = {
  position: 7,
  to: "/roles",
  icon: KeyIcon,
  name: defineMessage({ id: "app.navigation.roles", defaultMessage: "Peran" }),
  permissions: ["roles.view"],
};
