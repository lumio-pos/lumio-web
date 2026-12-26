import type { Locator, Page } from "@playwright/test";
import type {
  Invitation,
  Session,
  Staff,
} from "../../src/lib/api/generated/model/index.valibot.ts";
import { kemang, sudirman } from "../../src/testing/outlets.ts";
import {
  andi,
  budi,
  budisInvitation,
  dewi,
  everybody,
  listed,
  sari,
  yoga,
} from "../../src/testing/people.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import { cashierRole, ownerRole, roles } from "../../src/testing/roles.ts";
import { session } from "../../src/testing/session.ts";
import { staff } from "../../src/testing/staff.ts";
import { fail, held, noConnection, ok } from "./answers.ts";
import { expect, keptInBrowser, test } from "./test.ts";

const bayu = staff({
  id: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8cd9",
  name: "Bayu Aji",
  roleId: cashierRole.id,
  hasAllOutlets: false,
  outletIds: [kemang.id],
  hasBackOfficeAccess: false,
});
const longest = "Kusuma".repeat(16) + "wati";
/** Whom the API knows. */
let people: Staff[];
/** Which of them are invited. */
let invitations: Invitation[];

function owner(changes: Partial<Session> = {}) {
  return ok(
    session({
      role: ownerRole,
      permissions: allPermissions,
      outletIds: [kemang.id, sudirman.id],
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

test.beforeEach(({ api }) => {
  people = [...everybody];
  invitations = [budisInvitation];
  api.answer("getSession", owner());
  api.answer("listOutlets", ok([kemang, sudirman], { total: 2 }));
  api.answer("listRoles", ok(roles, { total: roles.length }));
  api.answer("listStaff", ({ searchParams }) => {
    const { rows, total } = listed(people, searchParams);
    return ok(rows, { total });
  });
  api.answer("getStaff", ({ pathname }) => {
    const person = people.find(({ id }) => pathname.endsWith(id));
    return person ? ok(person) : fail(404, "E-160001");
  });
  api.answer("listInvitations", () =>
    ok(invitations, { total: invitations.length }),
  );
});

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const addButton = (page: Page) =>
  page.getByRole("button", { name: "Tambah staf" });
const layer = (page: Page, name: string) =>
  page.getByRole("dialog", { name, exact: true });
const nameField = (page: Page) => page.getByRole("textbox", { name: "Nama" });
const row = (page: Page, name: string) =>
  page.getByRole("row", { name: new RegExp(`^${name}`) });
const rowMenu = (page: Page, name: string) =>
  page.getByRole("button", { name: `Aksi untuk ${name}` });
const discardQuestion = (page: Page) =>
  page.getByRole("alertdialog", { name: "Buang perubahan?" });

/** Of the tooltip. The description of the button has the same words. */
const shownReason = (page: Page) =>
  page
    .getByText("Langganan berhenti. Bayar tagihan untuk mengubah data.")
    .filter({ visible: true });

test("shows the people as the design draws them, and one of them beside the list", async ({
  page,
  checkPage,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/staff");

  const table = page.getByRole("table", { name: "Staf" });
  await expect(table.getByRole("row")).toHaveText([
    "NamaPeranOutletPINBack officeAksi",
    "APAndi PratamaKasirKopi Senja · Kemang, Kopi Senja · SudirmanTerkunci—Aksi untuk Andi Pratama",
    "BSBudi SantosoManajerKopi Senja · SudirmanSudah diaturDiundangAksi untuk Budi Santoso",
    "DLDewi LestariKasirKopi Senja · KemangBelum diatur—Aksi untuk Dewi Lestari",
    "RWRina WijayaKamuPemilikSemua outletSudah diaturPunya aksesAksi untuk Rina Wijaya",
    "SDSari DewiKasirKopi Senja · SudirmanSudah diatur—Aksi untuk Sari Dewi",
    "YSYoga SaputraKasir seniorKopi Senja · KemangSudah diatur—Aksi untuk Yoga Saputra",
  ]);
  await expect(page).toHaveTitle("Staf · Lumio");
  await checkPage();

  // Anywhere in the row, for the mouse.
  await page.getByRole("cell", { name: "Kasir senior" }).click();
  await expect(layer(page, "Yoga Saputra")).toBeVisible();
  await expect(page).toHaveURL(`/staff?staffId=${yoga.id}`);
  await checkPage();

  await page.reload();
  await expect(layer(page, "Yoga Saputra")).toBeVisible();
  await page.goBack();
  await expect(layer(page, "Yoga Saputra")).toBeHidden();
  await expect(page).toHaveURL("/staff");
});

test("the keyboard alone adds a person with a PIN, once, although the first answer got lost", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  await page.goto("/staff");
  await expect(row(page, "Rina")).toBeVisible();
  await addButton(page).focus();
  await page.keyboard.press("Enter");
  await expect(nameField(page)).toBeFocused();
  await checkPage();
  await page.keyboard.type(bayu.name);
  await page.keyboard.press(tab);
  await expect(page.getByRole("button", { name: /Peran$/ })).toBeFocused();
  for (let step = 0; step < 2; step++) await page.keyboard.press(tab);
  const outletBox = page.getByRole("checkbox", { name: kemang.name });
  await expect(outletBox).toBeFocused();
  await page.keyboard.press("Space");
  await expect(outletBox).toBeChecked();

  api.answer("createStaff", [noConnection, ok(bayu)]);
  await nameField(page).focus();
  await page.keyboard.press("Enter");
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("Tidak bisa terhubung ke Lumio.");
  await expect(alert).toBeInViewport({ ratio: 1 });
  await expect(nameField(page)).toHaveValue(bayu.name);

  people.push(bayu);
  await page.keyboard.press("Enter");
  const pinDialog = layer(page, `PIN untuk ${bayu.name}`);
  await expect(pinDialog).toBeFocused();
  await expect(page.getByText("Staf ditambahkan")).toBeInViewport({ ratio: 1 });
  await checkPage();
  const [first, second, ...more] = api.requests("createStaff");
  expect(second.body).toEqual(first.body);
  expect(first.body).toMatchObject({
    name: bayu.name,
    roleId: cashierRole.id,
    hasAllOutlets: false,
    outletIds: [kemang.id],
  });
  expect(more).toEqual([]);

  api.answer("setStaffPin", ok(null));
  people = people.map((each) =>
    each.id === bayu.id ? { ...each, isPinSet: true } : each,
  );
  await pinDialog.getByRole("button", { name: "Simpan PIN" }).focus();
  await page.keyboard.press("Enter");
  await expect(pinDialog).toBeHidden();
  await expect(page.getByText(`PIN untuk ${bayu.name} disimpan`)).toBeVisible();
  await expect(title(page)).toBeFocused();
  await expect(row(page, bayu.name)).toContainText("Sudah diatur");
  await checkPage();

  // Nothing knows the PIN any more.
  const [{ body }] = api.requests("setStaffPin");
  expect(body.pin).toMatch(/^\d{6}$/);
  expect(await page.content()).not.toContain(body.pin);
  expect(await keptInBrowser(page)).not.toContain(body.pin);
});

test("a typed PIN that is too easy can be typed anew, and stays nowhere", async ({
  page,
  api,
  checkPage,
}) => {
  await page.goto(`/staff?staffId=${andi.id}`);
  const details = layer(page, andi.name);
  await details.getByRole("button", { name: "Atur PIN baru" }).click();
  await page.getByRole("button", { name: "Ketik sendiri" }).click();
  const pinField = page.getByRole("textbox", { name: "PIN" });
  await expect(pinField).toBeFocused();

  api.answer("setStaffPin", [fail(400, "E-160003"), ok(null)]);
  await page.keyboard.type("123456");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toHaveText(
    "PIN terlalu mudah ditebak. Pilih angka lain.",
  );
  await expect(pinField).toBeFocused();
  await checkPage();

  // The digits are marked, so the new ones take their place.
  await page.keyboard.type("482916");
  await expect(pinField).toHaveValue("482916");
  await page.keyboard.press("Enter");
  await expect(details).toBeVisible();
  await expect(details.locator(":focus")).toHaveCount(1);
  await expect(page.getByText("PIN untuk Andi Pratama disimpan")).toBeVisible();
  expect(api.requests("setStaffPin").map(({ body }) => body.pin)).toEqual([
    "123456",
    "482916",
  ]);
  expect(await page.content()).not.toContain("482916");
  expect(await keptInBrowser(page)).not.toContain("482916");
});

test("Back leaves the details, and asks first when something is typed", async ({
  page,
}) => {
  await page.goto("/staff");
  await page.getByRole("link", { name: sari.name }).click();
  await page.getByRole("button", { name: "Ubah profil" }).click();
  await expect(nameField(page)).toBeFocused();
  await page.keyboard.type(" S.");

  await page.goBack();
  await discardQuestion(page)
    .getByRole("button", { name: "Lanjut mengisi" })
    .click();
  await expect(discardQuestion(page)).toBeHidden();
  await expect(page).toHaveURL(`/staff?staffId=${sari.id}`);
  await expect(nameField(page)).toHaveValue("Sari Dewi S.");

  await page.goBack();
  await discardQuestion(page).getByRole("button", { name: "Buang" }).click();
  await expect(page).toHaveURL("/staff");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(row(page, sari.name)).toBeVisible();
});

test("after the profile form the way out of the details leads back to the row", async ({
  page,
}) => {
  await page.goto("/staff");
  const link = page.getByRole("link", { name: sari.name });
  // In WebKit a click does not focus a link.
  await link.press("Enter");
  await page.getByRole("button", { name: "Ubah profil" }).click();
  await expect(nameField(page)).toBeFocused();

  await page.keyboard.press("Escape");
  const details = layer(page, sari.name);
  await expect(details.getByRole("heading", { name: "Profil" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(link).toBeFocused();
});

test("outlets that the API refuses are marked, in focus and in view", async ({
  page,
  api,
  checkPage,
}) => {
  const text = "Salah satu outlet sudah diarsipkan. Pilih lagi.";
  api.answer("updateStaff", fail(409, "E-180004"));
  await page.setViewportSize({ width: 320, height: 480 });
  await page.goto(`/staff?staffId=${sari.id}`);
  await page.getByRole("button", { name: "Ubah profil" }).click();
  const form = layer(page, "Ubah profil");
  await form.getByText(kemang.name).click();
  await form.getByRole("button", { name: "Simpan" }).click();

  const group = form.getByRole("group", { name: "Outlet" });
  await expect(group).toHaveAccessibleDescription(text);
  await expect(group.getByRole("checkbox").first()).toBeFocused();
  await expect(form.getByRole("checkbox", { name: kemang.name })).toBeChecked();
  await form.getByText(text).scrollIntoViewIfNeeded();
  await expect(form.getByText(text)).toBeInViewport({ ratio: 1 });
  await checkPage();
});

test("who is shut out from the row leaves the list, and the title gets the focus", async ({
  page,
  api,
  checkPage,
}) => {
  await page.goto("/staff");
  await rowMenu(page, sari.name).click();
  await page.getByRole("menuitem", { name: "Nonaktifkan staf" }).click();
  const question = page.getByRole("alertdialog", {
    name: "Nonaktifkan Sari Dewi?",
  });
  await expect(question.getByRole("button", { name: "Batal" })).toBeFocused();
  await checkPage();
  await page.keyboard.press("Escape");
  await expect(rowMenu(page, sari.name)).toBeFocused();

  const gone = { ...sari, isActive: false };
  api.answer("deactivateStaff", ok(gone));
  await rowMenu(page, sari.name).click();
  await page.getByRole("menuitem", { name: "Nonaktifkan staf" }).click();
  people = people.map((each) => (each === sari ? gone : each));
  await question.getByRole("button", { name: "Nonaktifkan" }).click();

  await expect(page.getByText("Sari Dewi dinonaktifkan")).toBeVisible();
  await expect(row(page, sari.name)).toBeHidden();
  await expect(title(page)).toBeFocused();
});

test("a business that may only read sees why, and can still shut somebody out", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  api.answer("getSession", readOnly);
  await page.goto("/staff");
  await expect(row(page, sari.name)).toBeVisible();
  // React Aria shows a tooltip on focus only after it has seen the keyboard.
  await page.keyboard.press(tab);
  await addButton(page).focus();
  await expect(shownReason(page)).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await checkPage();

  await page.getByRole("link", { name: sari.name }).click();
  const details = layer(page, sari.name);
  for (const name of ["Ubah profil", "Atur ulang PIN"]) {
    await details.getByRole("button", { name }).hover();
    await expect(shownReason(page)).toHaveCount(1);
    await expect(shownReason(page)).toBeInViewport({ ratio: 1 });
  }
  await checkPage();
  await details.getByRole("button", { name: "Nonaktifkan staf" }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
});

test("a lost answer sends no second invitation, and the focus stays in the details", async ({
  page,
  api,
  checkPage,
}) => {
  const email = "sari.dewi@gmail.com";
  await page.goto(`/staff?staffId=${sari.id}`);
  const details = layer(page, sari.name);
  await details.getByRole("button", { name: "Undang" }).focus();
  await page.keyboard.press("Enter");
  const emailField = page.getByRole("textbox", { name: "Email" });
  await expect(emailField).toBeFocused();
  await page.keyboard.type("sari.dewi@gmail");
  await page.keyboard.press("Enter");
  await expect(emailField).toHaveAccessibleDescription(
    /Tulis email lengkap, misalnya nama@gmail\.com\./,
  );
  await expect(emailField).toBeFocused();
  await page.keyboard.type(".com");
  await checkPage();

  const invitation = { ...budisInvitation, staffId: sari.id, email };
  api.answer("createInvitation", [noConnection, ok(invitation)]);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toHaveText(
    "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  );
  await expect(emailField).toHaveValue(email);
  invitations = [budisInvitation, invitation];
  await emailField.focus();
  await page.keyboard.press("Enter");

  await expect(
    details.getByText(`Undangan dikirim ke ${email}, berlaku sampai`),
  ).toBeVisible();
  await expect(details).toBeVisible();
  await expect(details.locator(":focus")).toHaveCount(1);
  const [first, second, ...others] = api.requests("createInvitation");
  expect(first?.body).toMatchObject({ staffId: sari.id, email });
  expect(second?.body).toEqual(first?.body);
  expect(others).toEqual([]);
});

test("an invitation that could not be replaced says so, and the next try goes on", async ({
  page,
  api,
  checkPage,
}) => {
  const answer = held(noConnection);
  api.answer(
    "cancelInvitation",
    ok({ ...budisInvitation, status: "cancelled" }),
  );
  api.answer("createInvitation", [
    fail(409, "E-110016"),
    answer,
    ok(budisInvitation),
  ]);
  await page.goto("/staff");
  await page.getByRole("link", { name: budi.name }).click();
  const details = layer(page, budi.name);
  await details.getByRole("button", { name: "Kirim ulang" }).click();
  await expect.poll(() => api.requests("createInvitation").length).toBe(2);

  // Nobody leaves without the answer, or the invitation would be gone unseen.
  await page.goBack();
  await expect(page).toHaveURL(`/staff?staffId=${budi.id}`);
  await expect(details).toBeVisible();
  invitations = [];
  answer.release();

  const dialog = layer(page, "Undang Budi ke back office");
  await expect(dialog).toHaveAccessibleDescription(
    "Undangan lama sudah dibatalkan. Kirim undangan baru supaya Budi bisa membuat kata sandi.",
  );
  await expect(dialog.getByRole("textbox", { name: "Email" })).toHaveValue(
    budisInvitation.email,
  );
  await checkPage();
  invitations = [budisInvitation];
  await dialog.getByRole("button", { name: "Kirim undangan" }).click();

  await expect(
    page.getByText("Undangan untuk Budi Santoso dikirim"),
  ).toBeVisible();
  await expect(
    details.getByRole("button", { name: "Kirim ulang" }),
  ).toBeVisible();
  await expect(details.locator(":focus")).toHaveCount(1);
  expect(api.requests("cancelInvitation")).toHaveLength(1);
  const [first, second, third] = api.requests("createInvitation");
  expect(second?.body).toEqual(first?.body);
  expect(third?.body).toEqual(first?.body);
});

test("a refused delete offers something else, and one that works takes the person away", async ({
  page,
  api,
  checkPage,
}) => {
  api.answer("deleteStaff", [fail(409, "E-160004"), ok(null)]);
  await page.goto("/staff");
  await page.getByRole("link", { name: dewi.name }).click();
  const details = layer(page, dewi.name);
  await details.getByRole("button", { name: "Hapus staf" }).click();
  const question = page.getByRole("alertdialog", {
    name: "Hapus Dewi Lestari?",
  });
  await expect(question.getByRole("button", { name: "Batal" })).toBeFocused();
  await checkPage();
  await question.getByRole("button", { name: "Hapus" }).click();

  const refusal = page.getByRole("alertdialog", {
    name: "Dewi Lestari tidak bisa dihapus",
  });
  await expect(refusal.getByRole("button", { name: "Batal" })).toBeFocused();
  await checkPage();
  await page.keyboard.press("Escape");
  await expect(refusal).toBeHidden();
  await expect(details.locator(":focus")).toHaveCount(1);

  const profileReads = () =>
    api.requests("getStaff").filter(({ path }) => path.endsWith(dewi.id));
  const { length: readsBefore } = profileReads();
  await details.getByRole("button", { name: "Hapus staf" }).click();
  people = people.filter((each) => each !== dewi);
  await question.getByRole("button", { name: "Hapus" }).click();
  await expect(page.getByText("Dewi Lestari dihapus")).toBeVisible();
  await expect(page).toHaveURL("/staff");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(row(page, dewi.name)).toBeHidden();
  await expect(title(page)).toBeFocused();
  // Otherwise the details would say for a moment that they found nobody.
  expect(profileReads()).toHaveLength(readsBefore);
});

test("after the profile form a delete leads to the title, not to the row that goes", async ({
  page,
  api,
}) => {
  api.answer("deleteStaff", ok(null));
  await page.goto("/staff");
  await page.getByRole("link", { name: dewi.name }).press("Enter");
  await page.getByRole("button", { name: "Ubah profil" }).click();
  await expect(nameField(page)).toBeFocused();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Hapus staf" }).click();
  people = people.filter((each) => each !== dewi);
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Hapus" })
    .click();
  await expect(row(page, dewi.name)).toBeHidden();
  await expect(title(page)).toBeFocused();
});

test("a person who is gone is not found, and what says so takes the focus", async ({
  page,
  api,
}) => {
  api.answer("cancelInvitation", fail(404, "E-110015"));
  await page.goto("/staff");
  await page.getByRole("link", { name: budi.name }).click();
  const cancel = page.getByRole("button", { name: "Batalkan undangan" });
  await expect(cancel).toBeVisible();
  people = people.filter((each) => each !== budi);
  await cancel.click();

  await expect(layer(page, "Profil staf ini tidak ditemukan")).toBeFocused();
  await expect(row(page, budi.name)).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(title(page)).toBeFocused();
});

test("a double click on a row opens the details, and leaves them and their buttons alone", async ({
  page,
  api,
}) => {
  // As far down as the button for the invitation.
  const others = Array.from({ length: 6 }, (_, index) =>
    staff({ id: `${bayu.id.slice(0, -2)}f${index}`, name: `Aji ${index}` }),
  );
  people = [...others, budi];
  await page.goto("/staff");
  await page.getByRole("link", { name: budi.name }).click();
  const cancel = page.getByRole("button", { name: "Batalkan undangan" });
  const place = (await cancel.boundingBox())!;
  await page.keyboard.press("Escape");
  await expect(cancel).toHaveCount(0);

  await page.mouse.dblclick(place.x + 20, place.y + 20);
  await cancel.hover();
  expect(api.requests("cancelInvitation")).toHaveLength(0);
  await page.keyboard.press("Escape");
  await expect(cancel).toHaveCount(0);

  // Beside the details, where a press closes them.
  await row(page, budi.name).getByRole("cell").first().dblclick();
  await cancel.hover();
});

test.describe("on a small touch screen", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 640 } });

  test("a tap opens a person, and the longest name fits everywhere", async ({
    page,
    checkPage,
  }) => {
    people = [{ ...sari, name: longest }];
    await page.goto("/staff");
    await page.getByRole("cell", { name: "Kasir" }).tap();
    const fits = async (name: string) => {
      const open = layer(page, name).or(
        page.getByRole("alertdialog", { name }),
      );
      await expect(open).toBeVisible();
      expect(
        await open.evaluate(
          ({ scrollWidth, clientWidth }) => scrollWidth - clientWidth,
        ),
      ).toBe(0);
      await checkPage();
    };
    await fits(longest);

    await page.getByRole("button", { name: "Atur ulang PIN" }).tap();
    await fits(`PIN untuk ${longest}`);
    await page.getByRole("button", { name: "Nanti saja" }).tap();
    await page.getByRole("button", { name: "Nonaktifkan staf" }).tap();
    await fits(`Nonaktifkan ${longest}?`);
    await page.getByRole("button", { name: "Batal" }).tap();
    await page.getByRole("button", { name: "Ubah profil" }).tap();
    await expect(nameField(page)).toBeFocused();
    await fits("Ubah profil");
  });

  test("the longest name and email fit in all that is about an invitation", async ({
    page,
    checkPage,
  }) => {
    const email = `${"kusuma".repeat(10)}@${"wijaya".repeat(10)}.co.id`;
    people = [{ ...budi, name: longest }];
    invitations = [{ ...budisInvitation, email }];
    const fits = async (open: Locator) => {
      await expect(open).toBeVisible();
      expect(
        await open.evaluate(
          ({ scrollWidth, clientWidth }) => scrollWidth - clientWidth,
        ),
      ).toBe(0);
      await checkPage();
    };
    await page.goto(`/staff?staffId=${budi.id}`);
    await expect(page.getByText(email)).toBeVisible();
    await fits(layer(page, longest));

    await page.getByRole("button", { name: "Ubah profil" }).tap();
    await page.getByRole("button", { name: /Peran$/ }).tap();
    await page.getByRole("option", { name: "Kasir", exact: true }).tap();
    await expect(page.getByRole("alert")).toContainText("akan dibatalkan");
    await fits(layer(page, "Ubah profil"));
    await page.getByRole("button", { name: "Batal", exact: true }).tap();
    await discardQuestion(page).getByRole("button", { name: "Buang" }).tap();

    invitations = [];
    people = [{ ...dewi, name: longest }];
    await page.goto(`/staff?staffId=${dewi.id}`);
    await page.getByRole("button", { name: "Undang" }).tap();
    await fits(layer(page, `Undang ${longest} ke back office`));
    await page.getByRole("button", { name: "Batal", exact: true }).tap();
    await page.getByRole("button", { name: "Hapus staf" }).tap();
    await fits(page.getByRole("alertdialog", { name: `Hapus ${longest}?` }));
  });
});
