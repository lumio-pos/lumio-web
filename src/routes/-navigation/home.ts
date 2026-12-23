import { HouseIcon } from "@phosphor-icons/react";
import { defineMessage } from "react-intl";
import type { NavigationItem } from "../-navigation.ts";

export const item: NavigationItem = {
  position: 1,
  to: "/",
  icon: HouseIcon,
  name: defineMessage({ id: "app.navigation.home", defaultMessage: "Beranda" }),
  permissions: ["reports.view", "outlets.view"],
};
