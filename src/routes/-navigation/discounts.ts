import { PercentIcon } from "@phosphor-icons/react";
import { defineMessage } from "react-intl";
import type { NavigationItem } from "../-navigation.ts";

export const item: NavigationItem = {
  position: 4,
  to: "/discounts",
  icon: PercentIcon,
  name: defineMessage({
    id: "app.navigation.discounts",
    defaultMessage: "Diskon",
  }),
  permissions: ["selling-settings.view"],
};
