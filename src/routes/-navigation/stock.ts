import { StackIcon } from "@phosphor-icons/react";
import { defineMessage } from "react-intl";
import type { NavigationItem } from "../-navigation.ts";

export const item: NavigationItem = {
  position: 5,
  to: "/stock",
  icon: StackIcon,
  name: defineMessage({ id: "app.navigation.stock", defaultMessage: "Stok" }),
  // Every part of it is for one outlet, which has to be read first.
  permissions: ["stock.view", "outlets.view"],
};
