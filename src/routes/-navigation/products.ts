import { PackageIcon } from "@phosphor-icons/react";
import { defineMessage } from "react-intl";
import type { NavigationItem } from "../-navigation.ts";

export const item: NavigationItem = {
  position: 3,
  to: "/products",
  icon: PackageIcon,
  name: defineMessage({
    id: "app.navigation.products",
    defaultMessage: "Produk",
  }),
  permissions: ["catalogue.view"],
};
