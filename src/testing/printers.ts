import type {
  DevicePrinter,
  ReceiptSettings,
} from "../lib/api/generated/model/index.valibot.ts";
import { frontTill } from "./devices.ts";
import { sudirman } from "./outlets.ts";

/** A Bluetooth printer with the paper of the outlet, or as the changes say. */
export function printer(
  idEnd: string,
  changes: Partial<DevicePrinter>,
): DevicePrinter {
  return {
    id: `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8${idEnd}`,
    deviceId: frontTill.id,
    name: "Printer kasir",
    connection: "bluetooth",
    address: "DC:0D:30:7A:41:9E",
    paperWidth: null,
    isDefault: false,
    createdAt: "2026-12-02T02:20:00.000Z",
    updatedAt: "2026-12-02T02:20:00.000Z",
    ...changes,
  };
}

// The printers that the design draws.
export const mainPrinter = printer("f11", { isDefault: true });
export const sparePrinter = printer("f12", {
  name: "Printer cadangan",
  connection: "network",
  address: "192.168.1.50:9100",
  paperWidth: "mm80",
});
/** The oldest first, as the API lists them. No device holds more. */
export const fivePrinters = [
  mainPrinter,
  sparePrinter,
  printer("f13", { name: "Printer genggam", address: "66:22:B3:1C:08:5F" }),
  printer("f14", {
    name: "Printer meja depan",
    connection: "network",
    address: "192.168.1.60:9100",
    paperWidth: "mm80",
  }),
  printer("f15", {
    name: "Printer USB",
    connection: "usb",
    address: "04B8:0202",
  }),
];

export const receiptSettings: ReceiptSettings = {
  outletId: sudirman.id,
  headerText: null,
  footerText: null,
  paperWidth: "mm58",
  orderTicketEnabled: true,
  updatedAt: "2026-12-02T02:20:00.000Z",
};
