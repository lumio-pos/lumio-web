import { DeviceTabletIcon } from "@phosphor-icons/react";
import { defineMessage } from "react-intl";
import type { NavigationItem } from "../-navigation.ts";

export const item: NavigationItem = {
  position: 8,
  to: "/devices",
  icon: DeviceTabletIcon,
  name: defineMessage({
    id: "app.navigation.devices",
    defaultMessage: "Perangkat",
  }),
  // A device knows its outlet by the id only.
  permissions: ["devices.view", "outlets.view"],
};
