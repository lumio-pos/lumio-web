import type { Locator, Page } from "@playwright/test";
import type { Session } from "../../src/lib/api/generated/model/index.valibot.ts";
import {
  discount,
  discounts,
  happyHour,
  openingDiscount,
} from "../../src/testing/discounts.ts";
import { now } from "../../src/testing/now.ts";
import { kemang } from "../../src/testing/outlets.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import {
  americano,
  listProducts,
  matcha,
  milkCoffee,
  products,
} from "../../src/testing/products.ts";
import { session } from "../../src/testing/session.ts";
import { fail, noConnection, ok } from "./answers.ts";
import { expect, test } from "./test.ts";

const student = discount("0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8d05", {
  name: "Diskon pelajar",
  kind: "amount",
  percent: null,
  amount: 7500,
  scope: "order",
});

const owner = (changes: Partial<Session> = {}) =>
  ok(session({ permissions: allPermissions, ...changes }));

test.beforeEach(async ({ page, api }) => {
  await page.clock.setFixedTime(now);
  api.answer("getSession", owner());
  api.answer("listDiscounts", ok(discounts, { total: 5 }));
});

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const createButton = (page: Page) =>
  page.getByRole("main").getByRole("button", { name: "Buat diskon" });
const drawer = (page: Page, name = "Buat diskon") =>
  page.getByRole("dialog", { name });
const field = (page: Page, name: string) =>
  page.getByRole("textbox", { name, exact: true });
const card = (page: Page, name: string) =>
  page.getByRole("radio", { name, exact: true });
const rowMenu = (page: Page, name: string) =>
  page.getByRole("button", { name: `Aksi untuk ${name}` });
const discardQuestion = (page: Page) =>
  page.getByRole("alertdialog", { name: "Buang perubahan?" });

test("shows the discounts as the design draws them", async ({
  page,
  checkPage,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/discounts");

  const table = page.getByRole("table", { name: "Diskon" });
  await expect(table.getByRole("row")).toHaveText([
    "NamaBerlaku untukNilaiStatusAksi",
    "Diskon karyawanKasir memilih staf penerimaPer pesanan30%AktifAksi untuk Diskon karyawan",
    "Gratis croissant ulang tahunPer produk100%AktifAksi untuk Gratis croissant ulang tahun",
    "Happy hourPer produk20%AktifAksi untuk Happy hour",
    "Member Kopi SenjaPer pesananRp 5.000AktifAksi untuk Member Kopi Senja",
    "Promo pembukaan KemangPer pesanan15%NonaktifAksi untuk Promo pembukaan Kemang",
  ]);
  await expect(page.getByText("5 diskon")).toBeVisible();
  await expect(page).toHaveTitle("Diskon · Lumio");
  await checkPage();
});

test("fits a phone, from the list to the end of the form", async ({
  page,
  checkPage,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/discounts");
  await expect(page.getByRole("rowheader")).toHaveCount(5);
  await checkPage();

  // It is outside the frame of the table at first.
  const menu = rowMenu(page, openingDiscount.name);
  await menu.scrollIntoViewIfNeeded();
  await expect(menu).toBeInViewport({ ratio: 1 });
  await menu.click();
  await page.getByRole("menuitem", { name: "Ubah diskon" }).click();

  const form = drawer(page, openingDiscount.name);
  for (const name of ["Aktifkan lagi", "Batal", "Simpan"]) {
    await expect(form.getByRole("button", { name })).toBeInViewport({
      ratio: 1,
    });
  }
  const last = form.getByText(
    "Kasir harus memilih staf yang menerima diskon ini.",
  );
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 1 });
  await checkPage();
});

test("the keyboard alone creates a discount, once, although the first answer got lost", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  await page.goto("/discounts");
  await createButton(page).focus();
  await page.keyboard.press("Enter");
  await expect(field(page, "Nama diskon")).toBeFocused();
  await checkPage();

  await page.keyboard.type(student.name);
  await page.keyboard.press(tab);
  await expect(card(page, "Persen")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(card(page, "Potongan harga")).toBeChecked();
  await page.keyboard.press(tab);
  await expect(field(page, "Besar potongan (Rp)")).toBeFocused();
  await page.keyboard.type("7500");
  await page.keyboard.press(tab);
  await expect(field(page, "Besar potongan (Rp)")).toHaveValue("7.500");
  await page.keyboard.press("ArrowRight");
  await expect(card(page, "Per pesanan")).toBeChecked();

  api.answer("createDiscount", [noConnection, ok(student)]);
  await field(page, "Nama diskon").focus();
  await page.keyboard.press("Enter");
  const alert = drawer(page).getByRole("alert");
  await expect(alert).toContainText("Tidak bisa terhubung ke Lumio.");
  await expect(alert).toBeInViewport({ ratio: 1 });
  await expect(field(page, "Nama diskon")).toHaveValue(student.name);
  await checkPage();

  api.answer("listDiscounts", ok([...discounts, student], { total: 6 }));
  await page.keyboard.press("Enter");

  const toast = page.getByText("Diskon dibuat");
  await expect(toast).toBeInViewport({ ratio: 1 });
  await expect(drawer(page)).toBeHidden();
  await expect(title(page)).toBeFocused();
  await expect(
    page.getByRole("rowheader", { name: student.name }),
  ).toBeVisible();
  await checkPage();
  const [first, second, ...more] = api.requests("createDiscount");
  expect(first.body).toEqual({
    id: first.body.id,
    name: student.name,
    kind: "amount",
    amount: 7500,
    scope: "order",
    requiresBeneficiary: false,
  });
  expect(second.body).toEqual(first.body);
  expect(more).toEqual([]);
});

test("150 percent stays as it was typed and is refused, 7.5 is not 75, and a taken name is told on its field", async ({
  page,
  api,
  checkPage,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/discounts");
  await createButton(page).click();
  await field(page, "Nama diskon").fill(openingDiscount.name);
  const percent = field(page, "Besar diskon (%)");
  await percent.fill("150");
  await percent.blur();
  await expect(percent).toHaveValue("150");

  const save = drawer(page).getByRole("button", { name: "Buat diskon" });
  await save.click();
  await expect(percent).toBeFocused();
  await expect(percent).toHaveValue("150");
  await expect(percent).toHaveAccessibleDescription(
    "Isi angka 1 sampai 100, misalnya 10 atau 7,5.",
  );
  await checkPage();
  expect(api.requests("createDiscount")).toEqual([]);

  api.answer("createDiscount", fail(409, "E-140007", { field: "name" }));
  await percent.fill("7.5");
  await save.click();

  const name = field(page, "Nama diskon");
  await expect(name).toBeFocused();
  await expect(name).toBeInViewport({ ratio: 1 });
  await expect(name).toHaveAccessibleDescription(
    "Nama ini sudah dipakai diskon lain. Diskon itu sedang nonaktif.",
  );
  await expect(percent).toHaveValue("7,5");
  expect(
    api.requests("createDiscount").map(({ body }) => body.percent),
  ).toEqual(["7.5"]);
  await checkPage();
});

test("Back leaves an open form, and asks first when something is typed", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Diskon" }).click();
  await createButton(page).click();
  await expect(field(page, "Nama diskon")).toBeFocused();
  await page.goBack();
  await expect(page).toHaveURL("/");
  await expect(drawer(page)).toBeHidden();

  await page.goForward();
  await rowMenu(page, happyHour.name).click();
  await page.getByRole("menuitem", { name: "Ubah diskon" }).click();
  await field(page, "Nama diskon").fill("Happy hour sore");
  await page.goBack();
  await discardQuestion(page)
    .getByRole("button", { name: "Lanjut mengisi" })
    .click();
  await expect(page).toHaveURL("/discounts");
  await expect(field(page, "Nama diskon")).toHaveValue("Happy hour sore");

  await page.goBack();
  await discardQuestion(page).getByRole("button", { name: "Buang" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("the keyboard and a press can read why nothing can be changed", async ({
  page,
  api,
  checkPage,
}) => {
  api.answer(
    "getSession",
    owner({
      subscriptionStatus: {
        state: "read_only",
        sellingAllowed: false,
        stateEndsAt: null,
        changedAt: "2026-12-19T02:00:00.000Z",
      },
    }),
  );
  // Of the tooltip. The description of the button has the same words.
  const reason = page
    .getByText("Langganan berhenti. Bayar tagihan untuk mengubah data.")
    .filter({ visible: true });
  await page.goto("/discounts");
  // Playwright waits for a button that says it is disabled.
  await createButton(page).click({ force: true });
  await expect(reason).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Escape");
  await expect(reason).toBeHidden();

  await rowMenu(page, happyHour.name).focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("menuitem", { name: "Ubah diskon" }),
  ).toBeFocused();
  await expect(reason).toBeInViewport({ ratio: 1 });
  await checkPage();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("menuitem", { name: "Nonaktifkan" }),
  ).toBeFocused();
  // The one of the first item has gone.
  await expect(reason).toHaveCount(1);
  await expect(reason).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
});

test("a person of some outlets reads the list, and why it cannot be changed", async ({
  page,
  api,
  checkPage,
}) => {
  api.answer("getSession", owner({ hasAllOutlets: false }));
  await page.goto("/discounts");

  await expect(
    page.getByText(
      "Diskon berlaku di semua outlet, jadi hanya bisa diubah oleh orang yang mengelola semua outlet.",
    ),
  ).toBeVisible();
  await expect(page.getByRole("rowheader")).toHaveCount(5);
  await expect(page.getByRole("main").getByRole("button")).toHaveText([
    "Semua jenis",
    "Semua status",
  ]);
  await checkPage();
});

test("the list says when a discount starts and ends, and the days can be changed on a phone", async ({
  page,
  api,
  checkPage,
}) => {
  const yearEnd = discount("0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8d06", {
    name: "Akhir tahun",
    startsOn: "2026-12-21",
    endsOn: "2026-12-31",
  });
  const independence = discount("0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8d07", {
    name: "Kemerdekaan",
    endsOn: "2026-08-17",
  });
  api.answer("listOutlets", ok([kemang], { total: 1 }));
  api.answer("listDiscounts", ok([yearEnd, independence], { total: 2 }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/discounts");
  await expect(page.getByRole("row").nth(1)).toContainText(
    "Akhir tahun21–31 Des 2026",
  );
  await expect(page.getByRole("row").nth(1)).toContainText("Belum mulai");
  await expect(page.getByRole("row").nth(2)).toContainText("Berakhir");
  await checkPage();

  await rowMenu(page, yearEnd.name).click();
  await page.getByRole("menuitem", { name: "Ubah diskon" }).click();
  const form = drawer(page, yearEnd.name);
  const days = form.getByRole("button", { name: /Masa berlaku$/ });
  const panel = page.getByRole("dialog", { name: "Masa berlaku" });
  await days.click();
  await expect(panel).toBeInViewport({ ratio: 1 });
  await checkPage();
  const lastDay = panel.getByRole("group", { name: "Sampai" });
  await lastDay.getByRole("spinbutton").first().click();
  await page.keyboard.type("20122026");
  await panel.getByRole("button", { name: "Terapkan" }).click();
  await expect(
    panel.getByText("Hari terakhir tidak boleh sebelum hari pertama."),
  ).toBeInViewport({ ratio: 1 });
  await expect(lastDay.getByRole("spinbutton").first()).toBeFocused();
  await checkPage();

  await panel.getByText("Langsung berlaku").click();
  await panel.getByRole("button", { name: "Terapkan" }).click();
  await expect(panel).toBeHidden();
  await expect(days).toHaveText("Sampai 20 Des 2026");
  await expect(days).toBeFocused();

  const save = form.getByRole("button", { name: "Simpan" });
  api.answer("updateDiscount", fail(400, "E-100005", { field: "endsOn" }));
  await save.click();
  await expect(
    form.getByText("Hari terakhir tidak boleh sebelum hari pertama."),
  ).toBeInViewport({ ratio: 1 });
  await expect(days).toBeFocused();
  await checkPage();

  api.answer("updateDiscount", ok({ ...yearEnd, startsOn: null }));
  await save.click();
  await expect(form).toBeHidden();
  expect(api.requests("updateDiscount").at(-1)?.body).toEqual({
    startsOn: null,
    endsOn: "2026-12-20",
  });
});

test("the keyboard picks the days, and the panel fits the narrowest phone", async ({
  page,
  api,
  tab,
  checkPage,
}) => {
  const yearEnd = discount("0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8d06", {
    name: "Akhir tahun",
    startsOn: "2026-12-21",
    endsOn: "2026-12-31",
  });
  api.answer("listOutlets", ok([kemang], { total: 1 }));
  api.answer("listDiscounts", ok([yearEnd], { total: 1 }));
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/discounts");
  await rowMenu(page, yearEnd.name).click();
  await page.getByRole("menuitem", { name: "Ubah diskon" }).click();
  const form = drawer(page, yearEnd.name);
  const days = form.getByRole("button", { name: /Masa berlaku$/ });
  const panel = page.getByRole("dialog", { name: "Masa berlaku" });
  await days.press("Enter");
  const day = (date: string) =>
    panel.getByRole("button", { name: new RegExp(` ${date}`) });
  await expect(day("21 Desember 2026")).toBeFocused();
  await expect(panel).toBeInViewport({ ratio: 1 });
  await expect(panel.getByRole("button", { name: "Terapkan" })).toBeInViewport({
    ratio: 1,
  });
  const { width } = (await day("21 Desember 2026").boundingBox())!;
  expect(width).toBeGreaterThanOrEqual(44);
  await checkPage();

  // React Aria moves on to the next day after the first one is picked.
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(panel.getByRole("group", { name: "Sampai" })).toContainText(
    "29",
  );
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(form).toBeVisible();
  await expect(days).toHaveText("21–31 Des 2026");
  await expect(days).toBeFocused();

  const firstDay = panel
    .getByRole("group", { name: "Dari" })
    .getByRole("spinbutton")
    .first();
  await page.keyboard.press("Enter");
  await expect(day("21 Desember 2026")).toBeFocused();
  // One press alone, and the field keeps the focus that it then gets.
  await page.keyboard.press("Enter");
  await page.keyboard.press(tab);
  await expect(firstDay).toBeFocused();
  await page.keyboard.type("22");
  await expect(firstDay).toHaveText("22");
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(days).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(day("21 Desember 2026")).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.keyboard.press(tab);
  await expect(firstDay).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(panel).toBeHidden();
  await expect(days).toHaveText("21–29 Des 2026");
});

test("the days beside the field stay in reach when the window gets narrow", async ({
  page,
  api,
}) => {
  api.answer("listOutlets", ok([kemang], { total: 1 }));
  api.answer("listDiscounts", ok([happyHour], { total: 1 }));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/discounts");
  await rowMenu(page, happyHour.name).click();
  await page.getByRole("menuitem", { name: "Ubah diskon" }).click();
  await page.getByRole("button", { name: /Masa berlaku$/ }).click();
  const panel = page.getByRole("dialog", { name: "Masa berlaku" });
  await expect(panel).toBeVisible();
  await page.setViewportSize({ width: 320, height: 900 });
  await expect(panel).toBeInViewport({ ratio: 1 });
  const apply = panel.getByRole("button", { name: "Terapkan" });
  await expect(apply).toBeInViewport({ ratio: 1 });
  await apply.click();
  await expect(panel).toBeHidden();
});

test.describe("the days on a touch screen", () => {
  test.use({ hasTouch: true });

  const promo = discount("0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8d06", {
    name: "Promo",
    startsOn: "2027-01-01",
    endsOn: "2027-01-07",
  });
  const daysPanel = (page: Page) =>
    page.getByRole("dialog", { name: "Masa berlaku" });

  async function openDays(page: Page, press = (days: Locator) => days.tap()) {
    await page.goto("/discounts");
    await rowMenu(page, promo.name).tap();
    await page.getByRole("menuitem", { name: "Ubah diskon" }).tap();
    await expect(field(page, "Nama diskon")).toBeFocused();
    // The drawer lets no press through in its first half second.
    await page.waitForTimeout(600);
    const days = page.getByRole("button", { name: /Masa berlaku$/ });
    await days.scrollIntoViewIfNeeded();
    await press(days);
    await expect(daysPanel(page)).toBeVisible();
  }

  /** Puts a finger on a day of the calendar. */
  async function touch(page: Page, name: RegExp) {
    const day = daysPanel(page).getByRole("button", { name }).last();
    // Waits until the panel lets a press through.
    await day.tap({ trial: true });
    const box = (await day.boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const devTools = await page.context().newCDPSession(page);
    await devTools.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });
    return {
      moveUp: (by: number) =>
        devTools.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [{ x, y: y - by }],
        }),
      lift: () =>
        devTools.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [],
        }),
    };
  }

  test.beforeEach(({ api }) => {
    api.answer("listOutlets", ok([kemang], { total: 1 }));
    api.answer("listDiscounts", ok([promo], { total: 1 }));
  });

  /**
   * No browser here has a keyboard on the screen. It leaves the page as high as
   * it was, and makes the visual viewport lower.
   */
  async function mockKeyboard(page: Page, visible: number) {
    await page.addInitScript((left) => {
      let isOpen = false;
      const viewport = Object.defineProperties(new EventTarget(), {
        width: { get: () => window.innerWidth },
        height: { get: () => (isOpen ? left : window.innerHeight) },
        scale: { value: 1 },
        offsetTop: { value: 0 },
        offsetLeft: { value: 0 },
        pageTop: { value: 0 },
        pageLeft: { value: 0 },
      });
      Object.defineProperty(window, "visualViewport", { value: viewport });
      window.addEventListener("keyboard", (event) => {
        isOpen = (event as CustomEvent<boolean>).detail;
        viewport.dispatchEvent(new Event("resize"));
      });
    }, visible);
  }
  const bottomOf = async (locator: Locator) => {
    const box = (await locator.boundingBox())!;
    return box.y + box.height;
  };
  const setKeyboard = (page: Page, isOpen: boolean) =>
    page.evaluate(
      (detail) => window.dispatchEvent(new CustomEvent("keyboard", { detail })),
      isOpen,
    );

  test("only the day that was picked is marked as one", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openDays(page);
    const day = (name: RegExp) => daysPanel(page).getByRole("button", { name });
    const colorOf = (locator: Locator) =>
      locator.evaluate((element) => getComputedStyle(element).backgroundColor);
    const plain = await colorOf(day(/ 20 Januari 2027/));
    await day(/ 5 Januari 2027/).tap();
    expect(await colorOf(day(/ 5 Januari 2027/))).not.toBe(plain);
    // React Aria goes to the same day of the month and marks the days up to it.
    await daysPanel(page)
      .getByRole("button", { name: "Bulan berikutnya" })
      .first()
      .tap();
    await expect(day(/ 5 Februari 2027/)).toBeVisible();
    expect(await colorOf(day(/ 5 Februari 2027/))).toBe(plain);
    expect(await colorOf(day(/ 3 Februari 2027/))).toBe(plain);

    await day(/ 9 Februari 2027/).tap();
    await daysPanel(page).getByRole("button", { name: "Terapkan" }).tap();
    await expect(
      page.getByRole("button", { name: /Masa berlaku$/ }),
    ).toHaveText("5 Jan – 9 Feb 2027");
  });

  test("the picked days can be seen when Windows sets the colours", async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await page.setViewportSize({ width: 390, height: 844 });
    await openDays(page);
    const day = (name: RegExp) => daysPanel(page).getByRole("button", { name });
    await day(/ 12 Januari 2027/).tap();
    const between = day(/ 13 Januari 2027/);
    const plain = await between.screenshot();
    await day(/ 14 Januari 2027/).tap();
    await expect(between).toHaveAttribute("data-selected");
    expect(plain.equals(await between.screenshot())).toBe(false);
  });

  test("a double tap on Terapkan does not save the discount", async ({
    page,
    api,
  }) => {
    api.answer("updateDiscount", ok(promo));
    // So low that "Simpan" lies under "Terapkan".
    await page.setViewportSize({ width: 375, height: 550 });
    await openDays(page);
    await daysPanel(page).getByText("Tanpa batas").tap();
    const apply = daysPanel(page).getByRole("button", { name: "Terapkan" });
    const box = (await apply.boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.touchscreen.tap(x, y);
    await page.touchscreen.tap(x, y);
    await expect(daysPanel(page)).toBeHidden();
    await expect(
      page.getByRole("button", { name: /Masa berlaku$/ }),
    ).toHaveText("Mulai 1 Jan 2027");
    await page.waitForTimeout(300);
    expect(api.requests("updateDiscount")).toHaveLength(0);

    await page.getByRole("button", { name: "Simpan" }).tap();
    await expect.poll(() => api.requests("updateDiscount")).toHaveLength(1);
  });

  test("a swipe from the last day scrolls and does not change it", async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== "chromium", "Only Chromium can hold a touch");
    await page.setViewportSize({ width: 390, height: 480 });
    await openDays(page);
    // The first day names the last one too.
    const last = daysPanel(page)
      .getByRole("button", { name: / 7 Januari 2027/ })
      .last();
    const before = (await last.boundingBox())!.y;
    const finger = await touch(page, / 7 Januari 2027/);
    for (const by of [10, 20, 30, 40, 50]) await finger.moveUp(by);
    await finger.lift();
    await expect
      .poll(async () => (await last.boundingBox())!.y)
      .toBeLessThan(before - 20);
    await expect(
      daysPanel(page).getByRole("group", { name: "Dari" }),
    ).toHaveText("1/1/2027");
    await expect(
      daysPanel(page).getByRole("group", { name: "Sampai" }),
    ).toHaveText("7/1/2027");
  });

  /** A page that is zoomed in to twice its size, on its lower right. */
  async function mockZoom(page: Page) {
    await page.addInitScript(() => {
      const { innerHeight } = window;
      let zoom = 1;
      let offsetTop = 0;
      let offsetLeft = 0;
      const viewport = Object.defineProperties(new EventTarget(), {
        width: { get: () => window.innerWidth / zoom },
        // Not a whole number after a zoom, as in a browser.
        height: { get: () => innerHeight / zoom + (zoom - 1) / 1000 },
        scale: { get: () => zoom },
        offsetTop: { get: () => offsetTop },
        offsetLeft: { get: () => offsetLeft },
        pageTop: { get: () => offsetTop },
        pageLeft: { get: () => offsetLeft },
      });
      Object.defineProperty(window, "visualViewport", { value: viewport });
      window.addEventListener("zoom", () => {
        zoom = zoom === 1 ? 2 : 1;
        offsetTop = zoom === 1 ? 0 : innerHeight / 2;
        offsetLeft = zoom === 1 ? 0 : window.innerWidth / 2;
        viewport.dispatchEvent(new Event("resize"));
      });
    });
  }
  const toggleZoom = (page: Page) =>
    page.evaluate(() => window.dispatchEvent(new Event("zoom")));

  test("on a page that is zoomed in the panel opens in view", async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== "chromium", "Only Chromium can zoom in a test");
    await page.setViewportSize({ width: 390, height: 664 });
    const devTools = await page.context().newCDPSession(page);
    await devTools.send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 664,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await openDays(page, async (days) => {
      await devTools.send("Emulation.setPageScaleFactor", {
        pageScaleFactor: 2,
      });
      // On the lower half, where the panel does not start.
      await days.evaluate((element: HTMLElement) => {
        element.scrollIntoView({ block: "center" });
        element.click();
      });
    });
    const day = daysPanel(page).getByRole("button", {
      name: / 1 Januari 2027/,
    });
    await expect(day.first()).toBeFocused();
    const view = await page.evaluate(() => ({
      top: window.visualViewport?.offsetTop ?? 0,
      height: window.visualViewport?.height ?? 0,
    }));
    const box = (await day.first().boundingBox())!;
    expect(view.height).toBeLessThan(400);
    expect(box.y).toBeGreaterThanOrEqual(view.top);
    expect(box.y + box.height).toBeLessThanOrEqual(view.top + view.height);
  });

  test("on a phone that is zoomed out again the whole panel can be seen", async ({
    page,
  }) => {
    await mockZoom(page);
    await page.setViewportSize({ width: 390, height: 664 });
    await openDays(page, async (days) => {
      await toggleZoom(page);
      await days.tap();
    });
    await toggleZoom(page);
    await expect(daysPanel(page)).toBeInViewport({ ratio: 1 });
  });

  test("a low panel scrolls as a whole", async ({ page }) => {
    await mockZoom(page);
    await page.setViewportSize({ width: 390, height: 400 });
    await openDays(page, async (days) => {
      await toggleZoom(page);
      await days.tap();
    });
    const lastDay = daysPanel(page).getByRole("group", { name: "Sampai" });
    await lastDay.scrollIntoViewIfNeeded();
    await expect(lastDay).toBeInViewport({ ratio: 1 });
  });

  test("a page that is zoomed in moves past the panel", async ({ page }) => {
    await mockZoom(page);
    await page.setViewportSize({ width: 390, height: 480 });
    await openDays(page);
    await daysPanel(page).getByRole("spinbutton").first().tap();
    const month = daysPanel(page).getByRole("button", {
      name: "Bulan sebelumnya",
    });
    // Back to the calendar, away from the field that has the focus.
    await month.scrollIntoViewIfNeeded();
    const before = await month.boundingBox();
    await toggleZoom(page);
    await page.waitForTimeout(300);
    expect(await month.boundingBox()).toEqual(before);
  });

  test("a double tap on the field picks no day", async ({ page }) => {
    // So low that a day of the calendar lies over the field.
    await page.setViewportSize({ width: 390, height: 480 });
    await openDays(page, async (days) => {
      await days.evaluate((element) =>
        element.scrollIntoView({ block: "center" }),
      );
      const box = (await days.boundingBox())!;
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await page.touchscreen.tap(x, y);
      await page.touchscreen.tap(x, y);
    });
    // Waits until the panel lets a press through.
    await daysPanel(page)
      .getByRole("button", { name: "Terapkan" })
      .tap({ trial: true });
    await expect(
      daysPanel(page).getByRole("group", { name: "Dari" }),
    ).toHaveText("1/1/2027");
    await expect(
      daysPanel(page).getByRole("group", { name: "Sampai" }),
    ).toHaveText("7/1/2027");
  });

  for (const { width, height, visible, day, text } of [
    { width: 390, height: 664, visible: 380, day: 26, text: "26/1/2027" },
    // A press on an end moves the focus at once and picks at the click.
    { width: 390, height: 664, visible: 380, day: 7, text: "7/1/2027" },
    // There the whole panel scrolls.
    { width: 844, height: 390, visible: 200, day: 26, text: "26/1/2027" },
  ]) {
    test(`at ${width}x${height} a keyboard that goes away does not move day ${day} under the finger`, async ({
      page,
      browserName,
    }) => {
      test.skip(browserName !== "chromium", "Only Chromium can hold a touch");
      await mockKeyboard(page, visible);
      await page.setViewportSize({ width, height });
      await openDays(page);
      await daysPanel(page).getByRole("spinbutton").first().tap();
      await setKeyboard(page, true);
      await expect
        .poll(() => bottomOf(daysPanel(page)))
        .toBeLessThanOrEqual(visible);
      const finger = await touch(page, new RegExp(` ${day} Januari 2027`));
      await page.waitForTimeout(300);
      await setKeyboard(page, false);
      await page.waitForTimeout(100);
      await finger.lift();

      await expect(
        daysPanel(page).getByRole("group", { name: "Dari" }),
      ).toHaveText(text);
      await expect(
        daysPanel(page).getByRole("group", { name: "Sampai" }),
      ).toHaveText("hh/bb/tttt");
      await expect
        .poll(() => bottomOf(daysPanel(page)))
        .toBeGreaterThan(visible);
    });
  }

  for (const { width, height, visible } of [
    { width: 390, height: 664, visible: 380 },
    { width: 360, height: 640, visible: 320 },
  ]) {
    test(`a keyboard that leaves ${width}x${visible} hides neither the field nor the buttons`, async ({
      page,
    }) => {
      await mockKeyboard(page, visible);
      await page.setViewportSize({ width, height });
      await openDays(page);
      const lastDay = daysPanel(page).getByRole("group", { name: "Sampai" });
      const part = lastDay.getByRole("spinbutton").first();
      await part.tap();
      await setKeyboard(page, true);

      const apply = daysPanel(page).getByRole("button", { name: "Terapkan" });
      await expect
        .poll(() => bottomOf(daysPanel(page)))
        .toBeLessThanOrEqual(visible);
      await expect
        .poll(() => bottomOf(lastDay))
        .toBeLessThanOrEqual((await apply.boundingBox())!.y);
      await expect(lastDay).toBeInViewport({ ratio: 1 });
      await expect(part).toBeFocused();

      await page.keyboard.type("09012027");
      await apply.tap();
      await expect(
        page.getByRole("button", { name: /Masa berlaku$/ }),
      ).toHaveText("1–9 Jan 2027");
    });
  }

  test("a keyboard does not hide the field of the drawer that has the focus", async ({
    page,
  }) => {
    await mockKeyboard(page, 320);
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto("/discounts");
    await rowMenu(page, promo.name).tap();
    await page.getByRole("menuitem", { name: "Ubah diskon" }).tap();
    const amount = field(page, "Besar diskon (%)");
    await amount.focus();
    await setKeyboard(page, true);

    const save = page.getByRole("button", { name: "Simpan" });
    await expect.poll(() => bottomOf(save)).toBeLessThan(320);
    await expect
      .poll(() => bottomOf(amount))
      .toBeLessThanOrEqual((await save.boundingBox())!.y);
    await expect(amount).toBeInViewport({ ratio: 1 });
    await expect(amount).toBeFocused();

    // Somebody who has scrolled on stays there when the keyboard goes away.
    const name = field(page, "Nama diskon");
    await name.focus();
    await page
      .getByRole("dialog", { name: promo.name })
      .evaluate((drawer) => drawer.scrollTo(0, drawer.scrollHeight));
    await expect(name).not.toBeInViewport();
    await setKeyboard(page, false);
    await expect.poll(() => bottomOf(save)).toBeGreaterThan(320);
    await page.waitForTimeout(200);
    await expect(name).not.toBeInViewport();
  });

  test("nor in a drawer that was opened on a page that is zoomed in", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const view = { height: window.innerHeight / 2, scale: 2 };
      const viewport = Object.defineProperties(new EventTarget(), {
        width: { get: () => window.innerWidth / view.scale },
        height: { get: () => view.height },
        scale: { get: () => view.scale },
        offsetTop: { value: 0 },
        offsetLeft: { value: 0 },
        pageTop: { value: 0 },
        pageLeft: { value: 0 },
      });
      Object.defineProperty(window, "visualViewport", { value: viewport });
      window.addEventListener("zoom-out-with-keyboard", () => {
        Object.assign(view, { height: 350, scale: 1 });
        viewport.dispatchEvent(new Event("resize"));
      });
    });
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto("/discounts");
    await rowMenu(page, promo.name).tap();
    await page.getByRole("menuitem", { name: "Ubah diskon" }).tap();
    const amount = field(page, "Besar diskon (%)");
    await amount.focus();
    await page.evaluate(() =>
      window.dispatchEvent(new Event("zoom-out-with-keyboard")),
    );

    const save = page.getByRole("button", { name: "Simpan" });
    await expect.poll(() => bottomOf(save)).toBeLessThan(350);
    await expect
      .poll(() => bottomOf(amount))
      .toBeLessThanOrEqual((await save.boundingBox())!.y);
  });

  for (const held of [150, 200, 250, 400]) {
    test(`a day that is held for ${held} ms is the one that is applied`, async ({
      page,
      browserName,
    }) => {
      test.skip(browserName !== "chromium", "Only Chromium can hold a touch");
      await page.setViewportSize({ width: 390, height: 844 });
      await openDays(page);
      const finger = await touch(page, / 5 Januari 2027/);
      await page.waitForTimeout(held);
      await finger.lift();

      await expect(
        daysPanel(page).getByRole("group", { name: "Dari" }),
      ).toHaveText("5/1/2027");
      await daysPanel(page).getByText("Tanpa batas").tap();
      await daysPanel(page).getByRole("button", { name: "Terapkan" }).tap();
      await expect(
        page.getByRole("button", { name: /Masa berlaku$/ }),
      ).toHaveText("Mulai 5 Jan 2027");
    });
  }
});

const answerItems = (url: URL) => {
  const { result, meta } = listProducts(products, url);
  return ok(result, meta);
};
const search = (page: Page) =>
  page.getByRole("combobox", { name: "Produk", exact: true });

test("the keyboard makes an offer, and picks its products by name", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  api.answer("listItems", answerItems);
  await page.goto("/discounts");
  await createButton(page).click();
  await page.keyboard.type("Beli 2 gratis 1");
  await page.keyboard.press(tab);
  await page.keyboard.press("ArrowLeft");
  await expect(card(page, "Beli dan gratis")).toBeChecked();
  await page.keyboard.press(tab);
  await expect(field(page, "Jumlah beli")).toBeFocused();
  await page.keyboard.press(tab);
  await page.keyboard.press(tab);
  await expect(search(page)).toBeFocused();
  // The focus scrolls the drawer, and a menu that is open by then closes again.
  await expect(search(page)).toBeInViewport({ ratio: 1 });

  for (const { name } of [milkCoffee, americano]) {
    await page.keyboard.type(name.slice(0, 5));
    await expect(page.getByRole("option")).toHaveText([name]);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    // The menu goes and the field is free for the next one.
    await expect(page.getByRole("listbox")).toBeHidden();
    await expect(search(page)).toHaveValue("");
    await expect(search(page)).toBeFocused();
  }
  const chosen = page.getByRole("list", { name: "Produk yang dipilih" });
  await expect(chosen.getByRole("button")).toHaveText([
    `Hapus ${americano.name}`,
    `Hapus ${milkCoffee.name}`,
  ]);
  await checkPage();

  api.answer("createDiscount", ok(discounts[0]));
  await drawer(page).getByRole("button", { name: "Buat diskon" }).click();
  await expect(drawer(page)).toBeHidden();
  const [{ body }] = api.requests("createDiscount");
  expect(body).toEqual({
    id: body.id,
    name: "Beli 2 gratis 1",
    kind: "buy_get",
    scope: "line",
    requiresBeneficiary: false,
    buyQuantity: 2,
    getQuantity: 1,
    itemIds: [milkCoffee.id, americano.id],
  });
});

test("an offer can be changed on a phone, and a refused product is named", async ({
  page,
  api,
  checkPage,
}) => {
  const offer = discount("0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8d08", {
    name: "Beli 2 gratis 1",
    kind: "buy_get",
    percent: null,
    buyQuantity: 2,
    getQuantity: 1,
    itemIds: [americano.id, milkCoffee.id, matcha.id],
  });
  api.answer("listItems", answerItems);
  api.answer("listDiscounts", ok([offer], { total: 1 }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/discounts");
  await expect(page.getByRole("row").nth(1)).toContainText("3 produk");
  await rowMenu(page, offer.name).click();
  await page.getByRole("menuitem", { name: "Ubah diskon" }).click();
  const form = drawer(page, offer.name);
  await expect(form.getByText("Diarsipkan")).toBeVisible();
  await checkPage();

  await form.getByRole("button", { name: `Hapus ${americano.name}` }).click();
  api.answer("updateDiscount", fail(400, "E-210007", { field: "itemIds.1" }));
  const save = form.getByRole("button", { name: "Simpan" });
  await save.click();
  await expect(search(page)).toBeFocused();
  await expect(
    form.getByText(
      `${matcha.name} tidak bisa ikut diskon ini. Hapus dari pilihan.`,
    ),
  ).toBeInViewport({ ratio: 1 });
  await checkPage();

  await form.getByRole("button", { name: `Hapus ${matcha.name}` }).click();
  api.answer("updateDiscount", ok({ ...offer, itemIds: [milkCoffee.id] }));
  await save.click();
  await expect(form).toBeHidden();
  expect(api.requests("updateDiscount").map(({ body }) => body)).toEqual([
    { itemIds: [milkCoffee.id, matcha.id] },
    { itemIds: [milkCoffee.id] },
  ]);
});
