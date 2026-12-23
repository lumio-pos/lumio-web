import { HouseIcon } from "@phosphor-icons/react";
import { defineMessages } from "react-intl";
import type { SidebarItem } from "../components/layout/sidebar.tsx";
import type { Session } from "../lib/api/generated/model/index.valibot.ts";

const messages = defineMessages({
  home: { id: "app.navigation.home", defaultMessage: "Beranda" },
});

type NavigationItem = SidebarItem & {
  /** The role needs all of them. The API checks every request by itself. */
  permissions: Session["permissions"];
};

/** The pages of the sidebar in its order. Each new page adds its own line. */
export const navigation: NavigationItem[] = [
  {
    to: "/",
    icon: HouseIcon,
    name: messages.home,
    permissions: ["reports.view", "outlets.view"],
  },
];
