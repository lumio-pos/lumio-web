import type { Page } from "@playwright/test";
import type { DevicePrinter } from "../../src/lib/api/generated/model/index.valibot.ts";
import { frontTill } from "../../src/testing/devices.ts";
import { now } from "../../src/testing/now.ts";
import { sudirman } from "../../src/testing/outlets.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import {
  fivePrinters,
  mainPrinter,
  printer,
  receiptSettings,
  sparePrinter,
} from "../../src/testing/printers.ts";
import { session } from "../../src/testing/session.ts";
import { staff } from "../../src/testing/staff.ts";
import { ok } from "./answers.ts";
import { expect, test } from "./test.ts";

const listOf = (...printers: DevicePrinter[]) =>
  ok(printers, { total: printers.length });

test.beforeEach(async ({ page, api }) => {
  await page.clock.setFixedTime(now);
  api.answer(
    "getSession",
    ok(session({ permissions: allPermissions, outletIds: [sudirman.id] })),
  );
  api.answer("getStaff", ok(staff()));
  api.answer("listOutlets", ok([sudirman], { total: 1 }));
  api.answer("listDevices", ok([frontTill], { total: 1 }));
  api.answer("getDevice", ok(frontTill));
  api.answer("listDevicePrinters", listOf(mainPrinter, sparePrinter));
  api.answer("getOutletReceiptSettings", ok(receiptSettings));
});

const address = `/devices?deviceId=${frontTill.id}`;
const drawer = (page: Page, name = frontTill.name) =>
  page.getByRole("dialog", { name });
const sectionTitle = (page: Page) =>
  drawer(page).getByRole("heading", { name: "Printer", exact: true });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const field = (page: Page, name: string) => page.getByRole("textbox", { name });

test("shows the printers of a device as the design draws them", async ({
  page,
  checkPage,
}) => {
  await page.setViewportSize({ width: 1440, height: 1240 });
  await page.goto(address);

  await expect(drawer(page).getByRole("listitem")).toHaveText([
    "Printer kasirUtamaBluetooth · 58 mm (ikut outlet)DC:0D:30:7A:41:9EUbah",
    "Printer cadanganJaringan · 80 mm192.168.1.50:9100Ubah",
  ]);
  await expect(drawer(page).getByText("2 dari 5")).toBeVisible();
  await checkPage();
});

test("the keyboard alone adds a printer, and a wrong address stops it", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  const added = printer("f13", { name: "Printer bar", address: "x" });
  api.answer("createDevicePrinter", ok(added));
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto(address);
  await button(page, "Tambah printer").focus();
  await page.keyboard.press("Enter");

  await expect(field(page, "Nama")).toBeFocused();
  await page.keyboard.type("Printer bar");
  await page.keyboard.press(tab);
  // The letters of an option choose it.
  await page.keyboard.type("Jar");
  const network = field(page, "Alamat IP dan port");
  await page.keyboard.press(tab);
  await expect(network).toBeFocused();
  await page.keyboard.type("192.168.1.60");
  await page.keyboard.press("Enter");

  await expect(network).toBeFocused();
  await expect(network).toHaveAccessibleDescription(/^.*Port belum ada\./);
  await expect(
    page.getByText("Kebanyakan printer struk memakai port 9100."),
  ).toBeVisible();
  await checkPage();

  api.answer("listDevicePrinters", listOf(mainPrinter, sparePrinter, added));
  await page.keyboard.type(":9100");
  await page.keyboard.press("Enter");

  await expect(page.getByText("Printer ditambahkan")).toBeVisible();
  await expect(sectionTitle(page)).toBeFocused();
  // Below the fold of this window when the drawer starts at its top.
  await expect(sectionTitle(page)).toBeInViewport({ ratio: 1 });
  await expect(drawer(page).getByText("3 dari 5")).toBeVisible();
  expect(api.requests("createDevicePrinter")).toMatchObject([
    {
      path: `/api/devices/${frontTill.id}/printers`,
      body: {
        name: "Printer bar",
        connection: "network",
        address: "192.168.1.60:9100",
        paperWidth: null,
      },
    },
  ]);
  await checkPage();
});

test("after a printer is deleted the focus stays in the drawer", async ({
  page,
  api,
  checkPage,
}) => {
  api.answer("deleteDevicePrinter", ok(null));
  await page.goto(address);
  await button(page, "Ubah").first().click();
  await expect(drawer(page, "Ubah printer")).toBeVisible();
  await checkPage();
  await button(page, "Hapus printer").click();

  const question = page.getByRole("alertdialog", {
    name: "Hapus Printer kasir?",
  });
  await expect(question).toContainText(
    "Printer cadangan jadi printer utama untuk struk dan tiket pesanan.",
  );
  await expect(question.getByRole("button", { name: "Batal" })).toBeFocused();
  await checkPage();
  await page.keyboard.press("Escape");
  await expect(button(page, "Hapus printer")).toBeFocused();

  await page.keyboard.press("Enter");
  api.answer(
    "listDevicePrinters",
    listOf({ ...sparePrinter, isDefault: true }),
  );
  await question.getByRole("button", { name: "Hapus printer" }).click();

  await expect(page.getByText("Printer dihapus")).toBeVisible();
  await expect(sectionTitle(page)).toBeFocused();
  await expect(drawer(page).getByRole("listitem")).toHaveText([
    "Printer cadanganUtamaJaringan · 80 mm192.168.1.50:9100Ubah",
  ]);
  await checkPage();

  await page.keyboard.press("Escape");
  await expect(drawer(page)).toBeHidden();
  await expect(page).toHaveURL("/devices");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
});

test("Back asks before typed input is lost", async ({ page, checkPage }) => {
  await page.goto("/devices");
  const row = page.getByRole("link", { name: frontTill.name });
  // In WebKit a click does not focus a link.
  await row.press("Enter");
  await button(page, "Ubah").first().click();
  await field(page, "Nama").fill("Printer bar");

  await page.goBack();
  const question = page.getByRole("alertdialog", { name: "Buang perubahan?" });
  await expect(question).toBeVisible();
  await checkPage();
  await question.getByRole("button", { name: "Lanjut mengisi" }).click();
  await expect(field(page, "Nama")).toHaveValue("Printer bar");
  await expect(page).toHaveURL(address);

  await page.keyboard.press("Escape");
  await question.getByRole("button", { name: "Buang" }).click();
  await expect(sectionTitle(page)).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(row).toBeFocused();
});

test.describe("on a small phone", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 640 } });

  test("five printers with long names fit, and so does the form", async ({
    page,
    api,
    checkPage,
  }) => {
    const long = fivePrinters.map((each) => ({
      ...each,
      name: "Printer".repeat(6).slice(0, 40),
      address: `${"printer-dapur-".repeat(6)}lokal:9100`,
      connection: "network" as const,
    }));
    api.answer("listDevicePrinters", listOf(...long));
    await page.goto(address);
    await expect(drawer(page).getByText("5 dari 5")).toBeVisible();
    await expect(button(page, "Tambah printer")).toBeDisabled();
    await checkPage();

    const change = button(page, "Ubah").last();
    await change.scrollIntoViewIfNeeded();
    await expect(change).toBeInViewport({ ratio: 1 });
    await change.tap();
    const remove = button(page, "Hapus printer");
    await remove.scrollIntoViewIfNeeded();
    await expect(remove).toBeInViewport({ ratio: 1 });
    await checkPage();
    await remove.tap();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await checkPage();
  });
});
