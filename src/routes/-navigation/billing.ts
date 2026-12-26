import { CreditCardIcon } from "@phosphor-icons/react";
import { defineMessage } from "react-intl";
import type { NavigationItem } from "../-navigation.ts";

export const item: NavigationItem = {
  position: 11,
  to: "/billing",
  icon: CreditCardIcon,
  name: defineMessage({
    id: "app.navigation.billing",
    defaultMessage: "Langganan",
  }),
  permissions: ["billing.view"],
};
