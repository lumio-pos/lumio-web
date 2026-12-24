import type { Page } from "@playwright/test";
import type {
  Device,
  Session,
} from "../../src/lib/api/generated/model/index.valibot.ts";
import {
  device,
  frontTill,
  lockedTill,
  tills,
} from "../../src/testing/devices.ts";
import { now } from "../../src/testing/now.ts";
import { kemang, sudirman } from "../../src/testing/outlets.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import {
  mainPrinter,
  receiptSettings,
  sparePrinter,
} from "../../src/testing/printers.ts";
import { session } from "../../src/testing/session.ts";
import { staff } from "../../src/testing/staff.ts";
import { fail, noConnection, ok } from "./answers.ts";
import { expect, keptInBrowser, test } from "./test.ts";

const code = "7KQ4M2XHPD";
const longest = "Kasir".repeat(20);

const owner = (changes: Partial<Session> = {}) =>
  ok(
    session({
      permissions: allPermissions,
      outletIds: [kemang.id, sudirman.id],
      ...changes,
    }),
  );

const readOnly = owner({
  subscriptionStatus: {
    ...session().subscriptionStatus,
    state: "read_only",
    sellingAllowed: false,
  },
});

function codeAnswer(text = code) {
  return ok({
    id: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8f01",
    code: text,
    outletId: sudirman.id,
    deviceId: null,
    // By a clock that is hours away from the one of the browser.
    expiresAt: "2026-12-20T11:42:00.000Z",
  });
}

test.beforeEach(async ({ page, api }) => {
  await page.clock.setFixedTime(now);
  api.answer("getSession", owner());
  api.answer("getStaff", ok(staff()));
  api.answer("listOutlets", ok([kemang, sudirman], { total: 2 }));
  api.answer("listDevices", ok(tills, { total: tills.length }));
  api.answer("getDevice", ok(frontTill));
  api.answer(
    "listDevicePrinters",
    ok([mainPrinter, sparePrinter], { total: 2 }),
  );
  api.answer("getOutletReceiptSettings", ok(receiptSettings));
  api.answer("listAuditEvents", ok([], { hasMore: false }));
  api.answer("createEnrolmentCode", codeAnswer());
});

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const connectButton = (page: Page) =>
  page.getByRole("main").getByRole("button", { name: "Hubungkan perangkat" });
const dialog = (page: Page, name: string) => page.getByRole("dialog", { name });
const drawer = (page: Page) => dialog(page, frontTill.name);
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const outletField = (page: Page) =>
  page.getByRole("dialog").getByRole("button", { name: /Outlet$/ });
const rowMenu = (page: Page, { name }: Device) =>
  button(page, `Aksi untuk ${name}`);
const addressOf = ({ id }: Device) => `/devices?deviceId=${id}`;

/** Of the tooltip. The description of the button has the same words. */
const shownReason = (page: Page) =>
  page
    .getByText("Langganan berhenti. Bayar tagihan untuk mengubah data.")
    .filter({ visible: true });

async function chooseOutlet(page: Page, name: string) {
  await outletField(page).click();
  await page.getByRole("option", { name }).click();
}

test("shows the devices as the design draws them", async ({
  page,
  checkPage,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/devices");

  const table = page.getByRole("table", { name: "Perangkat" });
  await expect(table.getByRole("row")).toHaveText([
    "NamaOutletStatusSinkron terakhirAksi",
    "Kasir barHuruf nota BKopi Senja · SudirmanAktif40 menit laluAksi untuk Kasir bar",
    "Kasir depanHuruf nota AKopi Senja · SudirmanAktif2 menit laluAksi untuk Kasir depan",
    "Kasir lamaHuruf nota CKopi Senja · SudirmanDicabut3 Des, 21.15Aksi untuk Kasir lama",
    "Kasir utamaHuruf nota AKopi Senja · KemangAktifBelum pernahBaru terhubung hari iniAksi untuk Kasir utama",
    "Tablet cadanganHuruf nota BKopi Senja · KemangTerkunci12 Des, 18.40Tidak tersambung 7 hariAksi untuk Tablet cadangan",
  ]);
  await expect(page.getByText("5 perangkat")).toBeVisible();
  await expect(page).toHaveTitle("Perangkat · Lumio");
  await checkPage();
});

test("the keyboard alone makes one code, which is nowhere afterwards", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  await page.goto("/devices");
  // It is off until the outlets are there, and takes no focus before.
  await expect(connectButton(page)).toBeEnabled();
  await connectButton(page).focus();
  await page.keyboard.press("Enter");
  await expect(outletField(page)).toBeFocused();
  await checkPage();

  await page.keyboard.press("Enter");
  await expect(page.getByRole("option", { name: kemang.name })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(outletField(page)).toBeFocused();
  for (let step = 0; step < 2; step++) await page.keyboard.press(tab);
  await expect(button(page, "Buat kode")).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");

  const shown = dialog(page, `Kode untuk ${sudirman.name}`);
  await expect(shown.getByText("7KQ4-M2XHPD")).toBeVisible();
  await expect(shown).toContainText(
    "Berlaku 10.00 lagi · hanya untuk satu perangkat",
  );
  await expect(
    shown.getByRole("group", { name: "7 K Q 4 M 2 X H P D" }),
  ).toBeFocused();
  await checkPage();
  expect(await keptInBrowser(page)).not.toContain(code);

  for (let step = 0; step < 2; step++) await page.keyboard.press(tab);
  await expect(button(page, "Selesai")).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(shown).toBeHidden();
  await expect(title(page)).toBeFocused();
  expect(
    api.requests("createEnrolmentCode").map(({ path, body }) => ({
      path,
      body,
    })),
  ).toEqual([
    { path: `/api/outlets/${sudirman.id}/enrolment-codes`, body: {} },
  ]);
  const kept = `${await keptInBrowser(page)}${await page.content()}`;
  expect(kept).not.toContain(code);
  expect(kept).not.toContain("M2XHPD");
});

test("a double click makes one code and leaves it on the screen", async ({
  page,
  api,
}) => {
  await page.goto("/devices");
  await connectButton(page).click();
  await chooseOutlet(page, sudirman.name);

  await button(page, "Buat kode").dblclick({ delay: 100 });

  await expect(page.getByText("7KQ4-M2XHPD")).toBeVisible();
  await button(page, "Selesai").hover();
  expect(api.requests("createEnrolmentCode")).toHaveLength(1);
});

test("counts down although the clock is wrong and the laptop has slept", async ({
  page,
  api,
  checkPage,
}) => {
  api.answer("listOutlets", ok([sudirman], { total: 1 }));
  api.answer("getSession", owner({ outletIds: [sudirman.id] }));
  api.answer("createEnrolmentCode", [codeAnswer(), codeAnswer("B8TN3WZ5JC")]);
  await page.goto("/devices");
  // With one outlet the press makes the code.
  await connectButton(page).click();
  await expect(page.getByText(/^Berlaku 10\.00 lagi/)).toBeVisible();
  await page.clock.setFixedTime("2026-12-20T07:41:01.000Z");
  await expect(page.getByText(/^Berlaku 0\.59 lagi/)).toBeVisible();
  await page.clock.setFixedTime("2026-12-20T12:00:00.000Z");

  await expect(page.getByRole("alert")).toHaveText(
    "Kode sudah lewat 10 menit. Buat kode baru.",
  );
  await expect(page.getByText("Tidak berlaku lagi")).toBeVisible();
  await expect(page.getByRole("group", { name: /^7 K/ })).toBeFocused();
  await checkPage();

  await button(page, "Buat kode baru").click();
  await expect(page.getByText("B8TN-3WZ5JC")).toBeVisible();
  await expect(page.getByText(/^Berlaku 10\.00 lagi/)).toBeVisible();
  await expect(page.getByText("7KQ4-M2XHPD")).toBeHidden();
});

test("Back takes the code away together with the details", async ({ page }) => {
  await page.goto("/devices");
  await page.getByRole("link", { name: frontTill.name }).click();
  await button(page, "Buat kode hubungkan ulang").click();
  await button(page, "Buat kode").click();
  await expect(page.getByText("7KQ4-M2XHPD")).toBeVisible();

  await page.goBack();

  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL("/devices");
  await expect(title(page)).toBeFocused();
  await page.goForward();
  await expect(drawer(page)).toBeVisible();
  expect(`${await keptInBrowser(page)}${await page.content()}`).not.toContain(
    "7KQ4",
  );
});

test("after a device is revoked the focus stays with its details", async ({
  page,
  api,
  checkPage,
}) => {
  const revoked: Device = {
    ...frontTill,
    state: "revoked",
    revokedAt: now.toISOString(),
  };
  api.answer("revokeDevice", ok(revoked));
  await page.goto(addressOf(frontTill));
  await button(page, "Cabut akses").click();
  const question = page.getByRole("alertdialog", {
    name: `Cabut akses ${frontTill.name}?`,
  });
  await expect(question.getByRole("button", { name: "Batal" })).toBeFocused();
  await checkPage();

  api.answer("getDevice", ok(revoked));
  await question.getByRole("button", { name: "Cabut akses" }).click();

  await expect(question).toBeHidden();
  await expect(page.getByText(`Akses ${frontTill.name} dicabut`)).toBeVisible();
  await expect(
    drawer(page).getByRole("heading", { name: "Perangkat" }),
  ).toBeFocused();
  await expect(
    drawer(page).getByRole("heading", { name: "Akses dicabut" }),
  ).toBeVisible();
  await expect(button(page, "Cabut akses")).toBeHidden();
  await checkPage();

  await page.keyboard.press("Escape");
  await expect(drawer(page)).toBeHidden();
  await expect(page).toHaveURL("/devices");
});

test("a name that could not be saved stays in its field", async ({
  page,
  api,
  checkPage,
}) => {
  const renamed = { ...frontTill, name: "Kasir teras" };
  api.answer("updateDevice", [noConnection, ok(renamed)]);
  await page.goto("/devices");
  await rowMenu(page, frontTill).click();
  await page.getByRole("menuitem", { name: "Ubah nama" }).click();
  const field = page.getByRole("textbox", { name: "Nama perangkat" });
  await expect(field).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(rowMenu(page, frontTill)).toBeFocused();

  await page.keyboard.press("Enter");
  await page.getByRole("menuitem", { name: "Ubah nama" }).click();
  await expect(field).toBeFocused();
  await field.fill(renamed.name);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText(
    "Tidak bisa terhubung ke Lumio.",
  );
  await expect(field).toHaveValue(renamed.name);
  await checkPage();

  api.answer("listDevices", ok([renamed], { total: 1 }));
  await page.keyboard.press("Enter");
  await expect(page.getByText("Nama perangkat disimpan")).toBeVisible();
  await expect(title(page)).toBeFocused();
  await expect(page.getByRole("link", { name: renamed.name })).toBeVisible();
});

test("a device that is gone leaves the focus in its drawer", async ({
  page,
  api,
  checkPage,
}) => {
  await page.goto(addressOf(frontTill));
  await button(page, "Ubah nama").click();
  await page.getByRole("textbox", { name: "Nama perangkat" }).fill("Kasir");
  api.answer("updateDevice", fail(404, "E-170001"));
  api.answer("getDevice", fail(404, "E-170001"));
  await page.keyboard.press("Enter");

  await expect(dialog(page, "Perangkat ini tidak ditemukan")).toBeVisible();
  await expect(button(page, "Lihat semua perangkat")).toBeFocused();
  await checkPage();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/devices");
  await expect(title(page)).toBeFocused();
});

test("a business that may only read sees why, and still connects its devices again", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  api.answer("getSession", readOnly);
  await page.goto(addressOf(frontTill));
  const rename = button(page, "Ubah nama");
  await page.keyboard.press(tab);
  await rename.focus();
  await expect(shownReason(page)).toBeVisible();
  await expect(shownReason(page)).toBeInViewport({ ratio: 1 });
  await checkPage();
  await page.keyboard.press("Enter");
  await expect(dialog(page, "Ubah nama perangkat")).toBeHidden();

  await button(page, "Buat kode hubungkan ulang").click();
  await button(page, "Buat kode").click();
  await expect(page.getByText("7KQ4-M2XHPD")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(button(page, "Buat kode hubungkan ulang")).toBeFocused();
});

test("a refused outlet is marked, in focus and read out", async ({
  page,
  api,
  checkPage,
}) => {
  api.answer("createEnrolmentCode", fail(409, "E-180004"));
  await page.goto(`/devices?outletId=${kemang.id}`);
  await connectButton(page).click();
  await button(page, "Buat kode").click();

  await expect(outletField(page)).toBeFocused();
  await expect(outletField(page)).toHaveAccessibleDescription(
    "Outlet ini tidak bisa dipakai lagi. Pilih outlet lain.",
  );
  await checkPage();
});

test.describe("on a small phone", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 640 } });

  test("a long name and the whole code fit", async ({
    page,
    api,
    checkPage,
  }) => {
    const long = device(sudirman, {
      id: frontTill.id,
      name: longest,
      state: "locked",
      lastContactAt: lockedTill.lastContactAt,
    });
    api.answer("listDevices", ok([long], { total: 1 }));
    api.answer("getDevice", ok(long));
    await page.goto("/devices");
    await expect(page.getByText("1 perangkat")).toBeVisible();
    await checkPage();

    await page.getByRole("link", { name: longest }).tap();
    const reconnect = button(page, "Buat kode hubungkan ulang");
    await reconnect.scrollIntoViewIfNeeded();
    await expect(reconnect).toBeInViewport({ ratio: 1 });
    await checkPage();
    await reconnect.tap();
    await button(page, "Buat kode").tap();

    const shown = page.getByText("7KQ4-M2XHPD");
    await expect(shown).toBeVisible();
    await shown.scrollIntoViewIfNeeded();
    await expect(shown).toBeInViewport({ ratio: 1 });
    const done = button(page, "Selesai");
    await done.scrollIntoViewIfNeeded();
    await expect(done).toBeInViewport({ ratio: 1 });
    await checkPage();
    await done.tap();
    await expect(dialog(page, `Kode hubungkan ulang ${longest}`)).toBeHidden();
  });
});
