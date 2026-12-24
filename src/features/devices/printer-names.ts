import { defineMessage, defineMessages } from "react-intl";

export const connectionNames = defineMessages({
  bluetooth: {
    id: "devices.printerNames.bluetooth",
    defaultMessage: "Bluetooth",
  },
  usb: { id: "devices.printerNames.usb", defaultMessage: "USB" },
  network: { id: "devices.printerNames.network", defaultMessage: "Jaringan" },
});

export const paperNames = defineMessages({
  /** As long as nobody knows how wide that is. */
  outlet: {
    id: "devices.printerNames.outlet",
    defaultMessage: "Ikut outlet",
  },
  mm58: { id: "devices.printerNames.mm58", defaultMessage: "58 mm" },
  mm80: { id: "devices.printerNames.mm80", defaultMessage: "80 mm" },
});

export const limitMessage = defineMessage({
  id: "devices.printerNames.limit",
  defaultMessage:
    "Satu tablet paling banyak 5 printer. Hapus satu printer dulu untuk menambah yang baru.",
});
