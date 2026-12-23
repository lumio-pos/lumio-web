import { UsersIcon } from "@phosphor-icons/react";
import { defineMessage } from "react-intl";
import type { NavigationItem } from "../-navigation.ts";

export const item: NavigationItem = {
  position: 6,
  to: "/staff",
  icon: UsersIcon,
  name: defineMessage({ id: "app.navigation.staff", defaultMessage: "Staf" }),
  permissions: ["staff.view"],
};
