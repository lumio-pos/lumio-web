import {
  defineMessages,
  type IntlShape,
  type MessageDescriptor,
} from "react-intl";
import * as v from "valibot";
import type {
  DevicePrinter,
  DevicePrinterUpdate,
} from "../../lib/api/generated/model/index.valibot.ts";

const messages = defineMessages({
  nameEmpty: {
    id: "devices.printerInput.nameEmpty",
    defaultMessage: "Tulis nama printer.",
  },
  nameTooLong: {
    id: "devices.printerInput.nameTooLong",
    defaultMessage: "Nama printer terlalu panjang. Pakai maksimal 40 karakter.",
  },
  bluetoothEmpty: {
    id: "devices.printerInput.bluetoothEmpty",
    defaultMessage: "Tulis alamat Bluetooth.",
  },
  bluetoothWrong: {
    id: "devices.printerInput.bluetoothWrong",
    defaultMessage:
      "Alamat Bluetooth belum lengkap. Contoh: 66:22:B3:1C:08:5F.",
  },
  networkEmpty: {
    id: "devices.printerInput.networkEmpty",
    defaultMessage: "Tulis alamat IP dan port printer.",
  },
  hostWrong: {
    id: "devices.printerInput.hostWrong",
    defaultMessage: "Alamat IP belum benar. Contoh: 192.168.1.60:9100.",
  },
  portEmpty: {
    id: "devices.printerInput.portEmpty",
    defaultMessage:
      "Port belum ada. Tulis IP, titik dua, lalu port. Contoh: 192.168.1.60:9100.",
  },
  portWrong: {
    id: "devices.printerInput.portWrong",
    defaultMessage: "Port harus angka 1 sampai 65535.",
  },
  usbEmpty: {
    id: "devices.printerInput.usbEmpty",
    defaultMessage: "Tulis ID USB printer.",
  },
});

type Connection = DevicePrinter["connection"];
export const connections: Connection[] = ["bluetooth", "usb", "network"];

/** The API writes the one of the outlet as null. */
export const papers = ["outlet", "mm58", "mm80"] as const;

/** What the fields of a printer hold. */
export type PrinterInput = {
  name: string;
  connection: Connection;
  address: string;
  paperWidth: (typeof papers)[number];
  isDefault: boolean;
};

export function toPrinterInput(printer?: DevicePrinter): PrinterInput {
  return {
    name: printer?.name ?? "",
    connection: printer?.connection ?? "bluetooth",
    address: printer?.address ?? "",
    paperWidth: printer?.paperWidth ?? "outlet",
    isDefault: false,
  };
}

/**
 * Turns the input into what the API takes. The address that the printer has
 * already passes as it is, because a tablet writes it in a shape of its own.
 */
export function printerSchema(intl: IntlShape, printer?: DevicePrinter) {
  const shared = {
    name: v.pipe(
      v.string(),
      v.trim(),
      v.nonEmpty(intl.formatMessage(messages.nameEmpty)),
      v.maxCodePoints(40, intl.formatMessage(messages.nameTooLong)),
    ),
    paperWidth: v.pipe(
      v.picklist(papers),
      v.transform((paper) => (paper === "outlet" ? null : paper)),
    ),
    // Left out and not false, which the API refuses for the main printer.
    isDefault: v.pipe(
      v.boolean(),
      v.transform((isChosen) => isChosen || undefined),
    ),
  };
  const address = (connection: Connection) =>
    v.pipe(
      v.string(),
      v.trim(),
      v.rawTransform(({ dataset: { value }, addIssue, NEVER }) => {
        const isStored =
          printer?.connection === connection && printer.address === value;
        const found = isStored ? value : findAddress[connection](value);
        if (typeof found === "string") return found;
        addIssue({ message: intl.formatMessage(found) });
        return NEVER;
      }),
    );
  return v.variant("connection", [
    v.object({
      ...shared,
      connection: v.literal("bluetooth"),
      address: address("bluetooth"),
    }),
    v.object({
      ...shared,
      connection: v.literal("usb"),
      address: address("usb"),
    }),
    v.object({
      ...shared,
      connection: v.literal("network"),
      address: address("network"),
    }),
  ]);
}

export type PrinterValues = v.InferOutput<ReturnType<typeof printerSchema>>;

/** The address in what was typed, or what is wrong with it. */
const findAddress: Record<
  Connection,
  (typed: string) => string | MessageDescriptor
> = {
  bluetooth: (typed) => {
    if (typed === "") return messages.bluetoothEmpty;
    const isWhole = /^(?:[\da-f]{2}[:\-\s]?){5}[\da-f]{2}$/i.test(typed);
    if (!isWhole) return messages.bluetoothWrong;
    const digits = typed.toUpperCase().replaceAll(/[:\-\s]/g, "");
    return digits.replaceAll(/..(?=.)/g, "$&:");
  },
  usb: (typed) => typed || messages.usbEmpty,
  network: (typed) => {
    if (typed === "") return messages.networkEmpty;
    const [host = "", port, ...rest] = typed.replaceAll(/\s/g, "").split(":");
    // A printer can also have a name in the network. The last part of a name
    // starts with a letter, so 192.168.1.6O is a slip and not a name.
    const isHost =
      v.IPV4_REGEX.test(host) || /^(?:[\w-]+\.)*[a-z][\w-]*$/i.test(host);
    if (!isHost || rest.length > 0) return messages.hostWrong;
    if (!port) return messages.portEmpty;
    const isPort =
      /^\d+$/.test(port) && Number(port) >= 1 && Number(port) <= 65_535;
    return isPort ? `${host}:${Number(port)}` : messages.portWrong;
  },
};

/**
 * What differs from the printer as it was. The rest stays out of the request,
 * or it would undo what the tablet has saved since. What an earlier try has sent
 * goes out again, because it can be stored although no answer came.
 */
export function changesTo(
  printer: DevicePrinter,
  { name, connection, address, paperWidth, isDefault }: PrinterValues,
  sentBefore: DevicePrinterUpdate = {},
): DevicePrinterUpdate {
  const hasSameAddress =
    connection === printer.connection && address === printer.address;
  return {
    ...((name !== printer.name || "name" in sentBefore) && { name }),
    // Both, because the one says how to read the other.
    ...((!hasSameAddress || "address" in sentBefore) && {
      connection,
      address,
    }),
    ...((paperWidth !== printer.paperWidth || "paperWidth" in sentBefore) && {
      paperWidth,
    }),
    ...(isDefault && { isDefault }),
  };
}
