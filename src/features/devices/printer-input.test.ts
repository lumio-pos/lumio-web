import { createIntl } from "react-intl";
import * as v from "valibot";
import { expect, test } from "vitest";
import { mainPrinter, sparePrinter } from "../../testing/printers.ts";
import {
  changesTo,
  type PrinterInput,
  printerSchema,
  toPrinterInput,
} from "./printer-input.ts";

const intl = createIntl({ locale: "id", defaultLocale: "id" });

/** The address that goes to the API, or what stands below the field. */
function check(
  changes: Partial<PrinterInput>,
  printer?: Parameters<typeof printerSchema>[1],
) {
  const input = { ...toPrinterInput(printer), name: "Printer", ...changes };
  const checked = v.safeParse(printerSchema(intl, printer), input);
  return checked.success ? checked.output.address : checked.issues[0].message;
}

const incomplete = "Alamat Bluetooth belum lengkap. Contoh: 66:22:B3:1C:08:5F.";
test.each([
  ["66:22:B3:1C:08:5F", "66:22:B3:1C:08:5F"],
  [" 66-22-b3-1c-08-5f ", "66:22:B3:1C:08:5F"],
  ["66 22 b3 1c 08 5f", "66:22:B3:1C:08:5F"],
  ["6622b31c085f", "66:22:B3:1C:08:5F"],
  ["  ", "Tulis alamat Bluetooth."],
  ["66:22:B3:1C:08", incomplete],
  ["66:22:B3:1C:08:5F:01", incomplete],
  ["66:22:B3:1C:08:5G", incomplete],
  ["192.168.1.60:9100", incomplete],
])("reads the Bluetooth address %j", (typed, expected) => {
  expect(check({ connection: "bluetooth", address: typed })).toBe(expected);
});

const wrongHost = "Alamat IP belum benar. Contoh: 192.168.1.60:9100.";
const wrongPort = "Port harus angka 1 sampai 65535.";
const noPort =
  "Port belum ada. Tulis IP, titik dua, lalu port. Contoh: 192.168.1.60:9100.";
test.each([
  ["192.168.1.60:9100", "192.168.1.60:9100"],
  [" 192.168.1.60 : 09100 ", "192.168.1.60:9100"],
  ["printer-dapur.local:1", "printer-dapur.local:1"],
  ["XP-80C:9100", "XP-80C:9100"],
  ["192.168.1.60:65535", "192.168.1.60:65535"],
  ["", "Tulis alamat IP dan port printer."],
  ["192.168.1.60", noPort],
  ["192.168.1.60:", noPort],
  ["192.168.1.60:0", wrongPort],
  ["192.168.1.60:65536", wrongPort],
  ["192.168.1.60:91a0", wrongPort],
  [":9100", wrongHost],
  ["9100", wrongHost],
  ["192.168.1:9100", wrongHost],
  ["192.168.1.256:9100", wrongHost],
  ["192.168.1.6O:9100", wrongHost],
  ["http://192.168.1.60:9100", wrongHost],
  ["66:22:B3:1C:08:5F", wrongHost],
])("reads the network address %j", (typed, expected) => {
  expect(check({ connection: "network", address: typed })).toBe(expected);
});

test("takes the id of a USB printer as it is", () => {
  const read = (address: string) => check({ connection: "usb", address });
  expect(read(" 04b8:0202 ")).toBe("04b8:0202");
  expect(read("Epson TM-T82")).toBe("Epson TM-T82");
  expect(read(" ")).toBe("Tulis ID USB printer.");
});

test("an address that a tablet wrote in another shape passes, and no other", () => {
  const stored = { ...sparePrinter, address: "192.168.1.87" };
  expect(check({}, stored)).toBe("192.168.1.87");
  expect(check({ address: "192.168.1.88" }, stored)).toBe(noPort);
  expect(check({ connection: "bluetooth" }, stored)).toBe(incomplete);
});

test("sends what differs, and once more what an earlier try sent", () => {
  const read = (changes: Partial<PrinterInput>) =>
    v.parse(printerSchema(intl, mainPrinter), {
      ...toPrinterInput(mainPrinter),
      ...changes,
    });
  expect(changesTo(mainPrinter, read({}))).toEqual({});
  expect(changesTo(mainPrinter, read({ paperWidth: "mm80" }))).toEqual({
    paperWidth: "mm80",
  });
  // The one says how to read the other.
  expect(
    changesTo(mainPrinter, read({ address: "66:22:B3:1C:08:5F" })),
  ).toEqual({ connection: "bluetooth", address: "66:22:B3:1C:08:5F" });

  const sentBefore = { name: "Printer bar", address: "x", paperWidth: null };
  expect(changesTo(mainPrinter, read({}), sentBefore)).toEqual({
    name: "Printer kasir",
    connection: "bluetooth",
    address: "DC:0D:30:7A:41:9E",
    paperWidth: null,
  });
});
