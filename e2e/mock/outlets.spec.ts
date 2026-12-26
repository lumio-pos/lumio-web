import type { Locator, Page } from "@playwright/test";
import type { Session } from "../../src/lib/api/generated/model/index.valibot.ts";
import { planPrice, subscription } from "../../src/testing/billing.ts";
import { device } from "../../src/testing/devices.ts";
import { now } from "../../src/testing/now.ts";
import {
  kemang,
  nusantara,
  outlet,
  outletsAsListed,
  senjaBali,
  sudirman,
} from "../../src/testing/outlets.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import { session } from "../../src/testing/session.ts";
import { staff } from "../../src/testing/staff.ts";
import { fail, noConnection, ok } from "./answers.ts";
import { expect, test } from "./test.ts";

const makassar = outlet("0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8ca4", {
  name: "Kopi Senja · Makassar",
  timeZone: "Asia/Makassar",
});
const longest = "Kedai".repeat(20);

function owner(changes: Partial<Session> = {}) {
  return ok(
    session({
      permissions: allPermissions,
      outletIds: outletsAsListed.map(({ id }) => id),
      subscriptionStatus: subscription().status,
      ...changes,
    }),
  );
}

const readOnly = owner({
  subscriptionStatus: {
    state: "read_only",
    sellingAllowed: false,
    stateEndsAt: null,
    changedAt: "2026-12-19T02:00:00.000Z",
    suspendedAt: null,
  },
});

test.beforeEach(async ({ page, api }) => {
  await page.clock.setFixedTime(now);
  api.answer("getSession", owner());
  api.answer("getStaff", ok(staff()));
  api.answer("listOutlets", ok(outletsAsListed, { total: 4 }));
  api.answer("listLegalEntities", ok([senjaBali, nusantara], { total: 2 }));
  api.answer("getBillingPlan", ok(planPrice));
  api.answer("getSubscription", ok(subscription()));
});

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const addButton = (page: Page) =>
  page.getByRole("main").getByRole("button", { name: "Tambah outlet" });
const drawer = (page: Page, name = "Tambah outlet") =>
  page.getByRole("dialog", { name });
const nameField = (page: Page) =>
  page.getByRole("textbox", { name: "Nama outlet" });
const discardQuestion = (page: Page) =>
  page.getByRole("alertdialog", { name: "Buang perubahan?" });
const archiveQuestion = (page: Page) =>
  page.getByRole("alertdialog", { name: `Arsipkan ${sudirman.name}?` });
const rowMenu = (page: Page, name = sudirman.name) =>
  page.getByRole("button", { name: `Aksi untuk ${name}` });

async function openFromRow(page: Page, action: "Ubah" | "Arsipkan") {
  await rowMenu(page).click();
  await page.getByRole("menuitem", { name: action }).click();
}

/** Beside the drawer or dialog, where the page shows through. */
async function pressOutside(page: Page) {
  // Earlier it can be the second press of a double click.
  await page.waitForTimeout(500);
  await page.mouse.click(20, 400);
}

/** Of the tooltip. The description of the button has the same words. */
const shownReason = (page: Page) =>
  page
    .getByText("Langganan berhenti. Bayar tagihan untuk mengubah data.")
    .filter({ visible: true });

/** Whether a screen reader gets to it while a layer covers the page. */
const isReachable = (part: Locator) =>
  part.evaluate((element) => !element.closest("[inert], [aria-hidden=true]"));

test("shows the outlets as the design draws them", async ({
  page,
  checkPage,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/outlets");

  const table = page.getByRole("table", { name: "Outlet" });
  await expect(table.getByRole("row")).toHaveText([
    "NamaZona waktuPergantian hariBadan usahaStatusAksi",
    "Kopi Senja · BintaroJl. Bintaro Utama 3A No. 21, Tangerang SelatanWIB00.00PT Kopi Senja NusantaraDiarsipkan",
    "Kopi Senja · DenpasarJl. Teuku Umar No. 45, DenpasarWITA03.00Berlaku mulai 21 Des—AktifAksi untuk Kopi Senja · Denpasar",
    "Kopi Senja · KemangJl. Kemang Raya No. 8, Jakarta SelatanWIB02.00PT Kopi Senja NusantaraAktifAksi untuk Kopi Senja · Kemang",
    "Kopi Senja · SudirmanJl. Jend. Sudirman No. 12, Jakarta PusatWIB00.00PT Kopi Senja NusantaraAktifAksi untuk Kopi Senja · Sudirman",
  ]);
  await expect(page.getByText("4 outlet")).toBeVisible();
  await expect(page).toHaveTitle("Outlet · Lumio");
  await checkPage();
});

test("a tablet shows whole names and the button on one line", async ({
  page,
  checkPage,
}) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto("/outlets");

  const names = page.getByTitle(/^Kopi Senja · /);
  await expect(names).toHaveCount(4);
  const cutNames = await names.evaluateAll((all) =>
    all
      .filter(({ scrollWidth, clientWidth }) => scrollWidth > clientWidth)
      .map(({ textContent }) => textContent),
  );
  expect(cutNames).toEqual([]);
  expect((await addButton(page).boundingBox())?.height).toBe(48);
  await checkPage();
});

test("the keyboard alone adds an outlet, once, although the first answer got lost", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  await page.goto("/outlets");
  await addButton(page).focus();
  await page.keyboard.press("Enter");

  await expect(nameField(page)).toBeFocused();
  await expect(page.getByText("Rp 199.000 per bulan")).toBeVisible();
  await checkPage();
  await page.keyboard.type(makassar.name);
  for (let step = 0; step < 3; step++) await page.keyboard.press(tab);
  const zone = page.getByRole("button", { name: /Zona waktu$/ });
  await expect(zone).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("option", { name: /^WIB/ })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(zone).toBeFocused();
  await expect(zone).toHaveText("WITA · Waktu Indonesia Tengah");

  api.answer("createOutlet", [noConnection, ok(makassar)]);
  await nameField(page).focus();
  await page.keyboard.press("Enter");
  const alert = drawer(page).getByRole("alert");
  await expect(alert).toContainText("Tidak bisa terhubung ke Lumio.");
  await expect(alert).toBeInViewport({ ratio: 1 });
  await expect(nameField(page)).toHaveValue(makassar.name);
  await checkPage();

  // From here on the API knows the outlet.
  const all = [...outletsAsListed, makassar];
  api.answer("listOutlets", ok(all, { total: 5 }));
  api.answer("getSession", owner({ outletIds: all.map(({ id }) => id) }));
  await page.keyboard.press("Enter");

  const toast = page.getByText("Outlet ditambahkan");
  await expect(toast).toBeVisible();
  await expect(toast).toBeInViewport({ ratio: 1 });
  await expect(drawer(page)).toBeHidden();
  await expect(title(page)).toBeFocused();
  await expect(page.getByRole("rowheader", { name: /Makassar/ })).toBeVisible();
  await checkPage();
  const [first, second, ...more] = api.requests("createOutlet");
  expect(second.body).toEqual(first.body);
  expect(first.body).toMatchObject({
    name: makassar.name,
    timeZone: "Asia/Makassar",
  });
  expect(more).toEqual([]);

  // Beranda opens only the outlets of the session, so that was read again.
  await page.getByRole("link", { name: "Beranda" }).click();
  await page.getByRole("button", { name: /Outlet$/ }).click();
  await page.getByRole("option", { name: makassar.name }).click();
  await expect(page).toHaveURL(`/?outletId=${makassar.id}`);
  await expect(title(page)).toHaveText(/^Selamat/);
  await expect(
    page.getByRole("heading", { name: /tidak punya akses/ }),
  ).toBeHidden();
});

const waysToClose: { way: string; close: (page: Page) => Promise<void> }[] = [
  { way: "Escape", close: (page) => page.keyboard.press("Escape") },
  {
    way: "the close button",
    close: (page) => page.getByRole("button", { name: "Tutup" }).click(),
  },
  {
    way: "Batal",
    close: (page) =>
      drawer(page).getByRole("button", { name: "Batal" }).click(),
  },
  { way: "a press outside", close: pressOutside },
];

for (const { way, close } of waysToClose) {
  test(`${way} closes the form, and asks first when something is typed`, async ({
    page,
  }) => {
    await page.goto("/outlets");
    await addButton(page).click();
    await expect(nameField(page)).toBeFocused();

    await close(page);
    await expect(drawer(page)).toBeHidden();
    await expect(addButton(page)).toBeFocused();

    await addButton(page).click();
    await expect(nameField(page)).toBeFocused();
    await page.keyboard.type("Makassar");
    await close(page);
    const keep = discardQuestion(page).getByRole("button", {
      name: "Lanjut mengisi",
    });
    await expect(keep).toBeFocused();
    // Neither a press outside nor Escape takes the input.
    await pressOutside(page);
    await expect(discardQuestion(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(discardQuestion(page)).toBeHidden();
    await expect(drawer(page).locator(":focus")).toHaveCount(1);
    await expect(nameField(page)).toHaveValue("Makassar");

    await close(page);
    await discardQuestion(page).getByRole("button", { name: "Buang" }).click();
    await expect(drawer(page)).toBeHidden();
    await expect(addButton(page)).toBeFocused();
  });
}

test("Back leaves an open form, and asks first when something is typed", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Outlet" }).click();
  await addButton(page).click();
  await expect(nameField(page)).toBeFocused();
  await page.goBack();
  await expect(page).toHaveURL("/");
  await expect(title(page)).toBeFocused();
  await expect(drawer(page)).toBeHidden();

  await page.goForward();
  await openFromRow(page, "Ubah");
  await expect(nameField(page)).toBeFocused();
  await page.keyboard.type(" 2");
  await page.goBack();
  await discardQuestion(page)
    .getByRole("button", { name: "Lanjut mengisi" })
    .click();
  await expect(page).toHaveURL("/outlets");
  await expect(nameField(page)).toHaveValue(`${sudirman.name} 2`);

  // With a question above the form it asks above both.
  await page.getByRole("button", { name: "Arsipkan outlet" }).click();
  await expect(archiveQuestion(page)).toBeVisible();
  await page.goBack();
  await discardQuestion(page)
    .getByRole("button", { name: "Lanjut mengisi" })
    .click();
  await expect(archiveQuestion(page)).toBeVisible();
  // The browser puts the address back a moment after the answer, and a Back
  // before that is lost.
  await expect(page).toHaveURL("/outlets");
  await page.goBack();
  await discardQuestion(page).getByRole("button", { name: "Buang" }).click();

  await expect(page).toHaveURL("/");
  await expect(title(page)).toBeFocused();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
});

test("a field that the API refuses is marked, in focus and read out", async ({
  page,
  api,
  checkPage,
}) => {
  const text = "Tulisan ini tidak bisa dipakai. Tulis ulang.";
  api.answer("updateOutlet", fail(400, "E-100005", { field: "name" }));
  await page.goto("/outlets");
  await openFromRow(page, "Ubah");
  await expect(nameField(page)).toBeFocused();
  await page.keyboard.type(" 2");

  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(nameField(page)).toBeFocused();
  await expect(nameField(page)).toHaveAttribute("aria-invalid", "true");
  await expect(nameField(page)).toHaveAccessibleDescription(text);
  await checkPage();

  // The focus is there already, so nothing but this text tells a screen reader.
  await page.keyboard.press("Enter");
  const spoken = page.getByRole("status").getByRole("img", { name: text });
  await expect(spoken).toBeAttached();
  expect(await isReachable(spoken)).toBe(true);
  await expect(nameField(page)).toBeFocused();
  await expect(nameField(page)).toHaveValue(`${sudirman.name} 2`);
  expect(api.requests("updateOutlet").map(({ body }) => body)).toEqual([
    { name: `${sudirman.name} 2` },
    { name: `${sudirman.name} 2` },
  ]);
});

for (const width of [1440, 390]) {
  test(`at ${width} wide the front of receipt numbers shows in capitals, and the cursor stays where it is`, async ({
    page,
    api,
    checkPage,
  }) => {
    const own = { ...sudirman, receiptPrefix: "SDR" };
    const other = { ...kemang, receiptPrefix: "KOPI1" };
    api.answer("listOutlets", ok([other, own], { total: 2 }));
    api.answer("updateOutlet", ok({ ...sudirman, receiptPrefix: "KOPI1" }));
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/outlets");
    await openFromRow(page, "Ubah");
    const prefix = page.getByRole("textbox", { name: "Awalan nomor nota" });
    const note = page.getByText(
      `${kemang.name} juga memakai awalan ini, jadi dua nota bisa bernomor sama.`,
    );

    await prefix.fill("ki1");
    await expect(prefix).toHaveCSS("text-transform", "uppercase");
    await expect(page.getByText(/^Contoh: KI1-A-000001\./)).toBeVisible();
    await expect(note).toBeHidden();
    await prefix.press("Home");
    await prefix.press("ArrowRight");
    await page.keyboard.type("op");
    await expect(prefix).toHaveValue("kopi1");
    await expect(note).toBeVisible();
    await note.scrollIntoViewIfNeeded();
    await checkPage();

    await prefix.press("Enter");
    await expect(page.getByText("Perubahan disimpan")).toBeVisible();
    expect(api.requests("updateOutlet").map(({ body }) => body)).toEqual([
      { receiptPrefix: "KOPI1" },
    ]);
  });
}

test("the question from a row leads the focus back to the row, and to the title when that has no menu any more", async ({
  page,
  api,
  checkPage,
}) => {
  await page.goto("/outlets");
  await openFromRow(page, "Arsipkan");
  const cancel = archiveQuestion(page).getByRole("button", { name: "Batal" });
  await expect(cancel).toBeFocused();
  await checkPage();
  await pressOutside(page);
  await expect(archiveQuestion(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(archiveQuestion(page)).toBeHidden();
  await expect(rowMenu(page)).toBeFocused();

  api.answer("archiveOutlet", [
    fail(409, "E-180003"),
    ok({ ...sudirman, isActive: false }),
  ]);
  api.answer(
    "listDevices",
    ok(
      [
        device(sudirman, { name: "Kasir depan" }),
        device(sudirman, { name: longest, deviceLetter: "B", state: "locked" }),
      ],
      { total: 2 },
    ),
  );
  await openFromRow(page, "Arsipkan");
  await page.getByRole("button", { name: "Arsipkan" }).click();
  const refusal = drawer(page, `${sudirman.name} masih punya 2 tablet`);
  await expect(refusal).toBeFocused();
  await expect(refusal.getByRole("row")).toHaveCount(2);
  await checkPage();
  await pressOutside(page);
  await expect(refusal).toBeVisible();
  await refusal.getByRole("button", { name: "Tutup" }).click();
  await expect(refusal).toBeHidden();
  await expect(rowMenu(page)).toBeFocused();

  api.answer(
    "listOutlets",
    ok(
      outletsAsListed.map((each) =>
        each === sudirman ? { ...each, isActive: false } : each,
      ),
      { total: 4 },
    ),
  );
  await openFromRow(page, "Arsipkan");
  await page.getByRole("button", { name: "Arsipkan" }).click();
  await expect(page.getByText("Outlet diarsipkan")).toBeVisible();
  await expect(rowMenu(page)).toBeHidden();
  await expect(title(page)).toBeFocused();
});

for (const viewport of [
  { width: 1440, height: 800 },
  { width: 320, height: 640 },
]) {
  test(`at ${viewport.width} wide many tablets scroll in their frame, and the way out stays in view`, async ({
    page,
    api,
    checkPage,
    tab,
  }) => {
    const tablets = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((deviceLetter) =>
      device(sudirman, { name: `Kasir ${deviceLetter}`, deviceLetter }),
    );
    api.answer("archiveOutlet", fail(409, "E-180003"));
    api.answer("listDevices", ok(tablets, { total: 26 }));
    await page.setViewportSize(viewport);
    await page.goto("/outlets");
    await openFromRow(page, "Arsipkan");
    await page.getByRole("button", { name: "Arsipkan" }).click();
    const name = `${sudirman.name} masih punya 26 tablet`;
    const refusal = drawer(page, name);
    const close = refusal.getByRole("button", { name: "Tutup" });
    const last = refusal.getByRole("row").last();

    await expect(close).toBeInViewport({ ratio: 1 });
    await expect(last).not.toBeInViewport();
    await checkPage();
    await page.keyboard.press(tab);
    await expect(refusal.getByRole("region", { name })).toBeFocused();
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ ratio: 1 });
    await expect(close).toBeInViewport({ ratio: 1 });
  });
}

test("the question above a form leaves the form as it is", async ({
  page,
  api,
}) => {
  api.answer("archiveOutlet", fail(409, "E-180003"));
  api.answer("listDevices", ok([device(sudirman)], { total: 1 }));
  await page.goto("/outlets");
  await openFromRow(page, "Ubah");
  await expect(nameField(page)).toBeFocused();
  await page.keyboard.type(" 2");
  const archive = page.getByRole("button", { name: "Arsipkan outlet" });

  await archive.click();
  await expect(archiveQuestion(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(archiveQuestion(page)).toBeHidden();
  await expect(archive).toBeFocused();

  await archive.click();
  await page.getByRole("button", { name: "Arsipkan", exact: true }).click();
  await page
    .getByRole("dialog", { name: /masih punya 1 tablet$/ })
    .getByRole("button", { name: "Tutup" })
    .click();
  await expect(archive).toBeFocused();
  await expect(nameField(page)).toHaveValue(`${sudirman.name} 2`);
});

test("what has to go first is one press away, and typed input asks before it goes", async ({
  page,
  api,
}) => {
  api.answer("archiveOutlet", fail(409, "E-180003"));
  api.answer("listDevices", ok([device(sudirman)], { total: 1 }));
  await page.goto("/outlets");
  await openFromRow(page, "Ubah");
  await expect(nameField(page)).toBeFocused();
  await page.keyboard.type(" 2");
  await page.getByRole("button", { name: "Arsipkan outlet" }).click();
  await page.getByRole("button", { name: "Arsipkan", exact: true }).click();
  const devices = page.getByRole("link", { name: "Buka Perangkat" });

  await devices.press("Enter");
  await expect(discardQuestion(page)).toBeVisible();
  await page.getByRole("button", { name: "Lanjut mengisi" }).press("Enter");
  await expect(discardQuestion(page)).toBeHidden();
  await expect(devices).toBeFocused();

  await devices.press("Enter");
  await page.getByRole("button", { name: "Buang" }).press("Enter");
  await expect(page).toHaveURL(`/devices?outletId=${sudirman.id}`);
  await expect(title(page)).toHaveText("Perangkat");
  await expect(title(page)).toBeFocused();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Outlet$/ })).toContainText(
    sudirman.name,
  );
});

test("a tenant that may only read sees why the buttons do nothing", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  api.answer("getSession", readOnly);
  await page.goto("/outlets");
  const reason = shownReason(page);

  // React Aria counts a hover only after it has seen the mouse move.
  await title(page).hover();
  await addButton(page).hover();
  await expect(reason).toBeVisible();
  await expect(reason).toBeInViewport({ ratio: 1 });
  await checkPage();
  await page.mouse.move(0, 0);
  await expect(reason).toBeHidden();

  await page.keyboard.press(tab);
  await addButton(page).focus();
  await expect(reason).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(reason).toBeVisible();
  await expect(drawer(page)).toBeHidden();

  await rowMenu(page).focus();
  await page.keyboard.press("Enter");
  for (const name of ["Ubah", "Arsipkan"]) {
    await expect(page.getByRole("menuitem", { name })).toBeFocused();
    await expect(reason).toHaveCount(1);
    await expect(reason).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowDown");
  }
  await page.keyboard.press("Escape");
  await expect(rowMenu(page)).toBeFocused();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a double click beside the form does not answer the question that it opens", async ({
  page,
}) => {
  await page.goto("/outlets");
  await openFromRow(page, "Ubah");
  await nameField(page).fill("Kopi Senja · Blok M");
  await pressOutside(page);
  const discard = discardQuestion(page).getByRole("button", { name: "Buang" });
  const place = (await discard.boundingBox())!;
  await page.keyboard.press("Escape");
  await expect(discardQuestion(page)).toHaveCount(0);

  await page.mouse.dblclick(place.x + 10, place.y + 10);

  await expect(discardQuestion(page)).toBeVisible();
  await expect(nameField(page)).toHaveValue("Kopi Senja · Blok M");
  await discard.click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a double click on the button that opens the form leaves it open, with the focus in it", async ({
  page,
}) => {
  await page.goto("/outlets");
  // Where the button to close the form comes.
  const { width, height } = (await addButton(page).boundingBox())!;
  await addButton(page).dblclick({
    position: { x: width - 10, y: height / 2 },
  });

  await page.keyboard.type("Makassar");
  await expect(nameField(page)).toHaveValue("Makassar");
});

test("a field takes a press as soon as the form opens", async ({ page }) => {
  await page.goto("/outlets");
  await addButton(page).click();
  const address = drawer(page).getByRole("textbox", { name: "Alamat" });
  const place = (await address.boundingBox())!;
  await page.keyboard.press("Escape");
  await expect(drawer(page)).toHaveCount(0);

  await addButton(page).click();
  await page.mouse.click(place.x + 40, place.y + 20);
  await page.keyboard.type("Jalan Pettarani");

  await expect(address).toHaveValue("Jalan Pettarani");
});

test("on a small phone everything of a long form can be reached", async ({
  page,
  api,
  checkPage,
}) => {
  const long = { ...sudirman, name: longest, address: `Jl. ${longest}` };
  api.answer("listOutlets", ok([long], { total: 1 }));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/outlets");
  await expect(page.getByText("1 outlet")).toBeVisible();
  await checkPage();

  await rowMenu(page, longest).scrollIntoViewIfNeeded();
  await rowMenu(page, longest).click();
  await page.getByRole("menuitem", { name: "Ubah" }).click();
  await expect(nameField(page)).toBeFocused();
  expect(await drawer(page, longest).boundingBox()).toEqual({
    x: 0,
    y: 0,
    width: 320,
    height: 640,
  });
  await page.getByRole("button", { name: /Zona waktu$/ }).click();
  await page.getByRole("option", { name: /^WITA/ }).click();
  const start = page.getByText(/^Berlaku mulai 22 Des 2026 pukul 00\.00/);
  const last = drawer(page, longest).getByRole("button", {
    name: /Badan usaha$/,
  });
  for (const part of [start, last]) {
    await part.scrollIntoViewIfNeeded();
    await expect(part).toBeInViewport({ ratio: 1 });
  }
  for (const name of ["Arsipkan outlet", "Batal", "Simpan"]) {
    await expect(page.getByRole("button", { name })).toBeInViewport({
      ratio: 1,
    });
  }
  await checkPage();

  await page.getByRole("button", { name: "Arsipkan outlet" }).click();
  const question = page.getByRole("alertdialog");
  for (const name of ["Batal", "Arsipkan"]) {
    const answer = question.getByRole("button", { name });
    await answer.scrollIntoViewIfNeeded();
    await expect(answer).toBeInViewport({ ratio: 1 });
  }
  await checkPage();
});

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 812 } });

  test("a tap opens and closes the form, or tells why it cannot", async ({
    page,
    api,
    checkPage,
  }) => {
    await page.goto("/outlets");
    await addButton(page).tap();
    await expect(nameField(page)).toBeFocused();
    await page.getByRole("button", { name: "Tutup" }).tap();
    await expect(drawer(page)).toBeHidden();
    await expect(addButton(page)).toBeFocused();

    api.answer("getSession", readOnly);
    await page.reload();
    // Playwright would wait until they can be used.
    const isUnavailable = { force: true };
    await addButton(page).tap(isUnavailable);
    await expect(shownReason(page)).toBeVisible();
    await expect(shownReason(page)).toBeInViewport({ ratio: 1 });
    await expect(drawer(page)).toBeHidden();
    await checkPage();

    await rowMenu(page).tap();
    const archive = page.getByRole("menuitem", { name: "Arsipkan" });
    // A forced tap does not wait until the menu has taken its place.
    await archive.hover({ trial: true });
    await archive.tap(isUnavailable);
    await expect(shownReason(page)).toHaveCount(1);
    await expect(shownReason(page)).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
  });
});

test("the menu of a row shows where the keyboard is when Windows sets the colours", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/outlets");
  await rowMenu(page).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Ubah" })).toBeFocused();
  const menu = page.getByRole("menu");
  const picture = await menu.screenshot();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "Arsipkan" })).toBeFocused();
  expect(picture.equals(await menu.screenshot())).toBe(false);
});
