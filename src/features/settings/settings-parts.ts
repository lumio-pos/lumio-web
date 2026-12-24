import {
  BankIcon,
  ClockCounterClockwiseIcon,
  MoneyIcon,
  PrinterIcon,
  ReceiptIcon,
} from "@phosphor-icons/react";
import { defineMessage } from "react-intl";
import type { SidebarItem } from "../../components/layout/sidebar.tsx";
import type {
  Permission,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";

type SettingsPart = SidebarItem & {
  /** The role needs all of them to open the part. */
  permissions: Permission[];
};

/** In the order of the navigation. Each part has an address of its own. */
export const settingsParts = {
  business: {
    to: "/settings/business",
    icon: BankIcon,
    name: defineMessage({
      id: "settings.part.business",
      defaultMessage: "Usaha",
    }),
    permissions: [],
  },
  payments: {
    to: "/settings/payments",
    icon: MoneyIcon,
    name: defineMessage({
      id: "settings.part.payments",
      defaultMessage: "Pembayaran",
    }),
    permissions: ["selling-settings.view"],
  },
  tax: {
    to: "/settings/tax",
    icon: ReceiptIcon,
    name: defineMessage({ id: "settings.part.tax", defaultMessage: "Pajak" }),
    permissions: ["selling-settings.view"],
  },
  receipt: {
    to: "/settings/receipt",
    icon: PrinterIcon,
    name: defineMessage({
      id: "settings.part.receipt",
      defaultMessage: "Struk",
    }),
    // All of it belongs to an outlet.
    permissions: ["selling-settings.view", "outlets.view"],
  },
  activity: {
    to: "/settings/activity",
    icon: ClockCounterClockwiseIcon,
    name: defineMessage({
      id: "settings.part.activity",
      defaultMessage: "Riwayat aktivitas",
    }),
    permissions: ["audit.view"],
  },
} satisfies Record<string, SettingsPart>;

export type SettingsPartName = keyof typeof settingsParts;

export function canOpenPart(session: Session, part: SettingsPart): boolean {
  return part.permissions.every((permission) =>
    session.permissions.includes(permission),
  );
}
