import type { Page } from "@playwright/test";
import type { LegalEntity } from "../../src/lib/api/generated/model/index.valibot.ts";
import { now } from "../../src/testing/now.ts";
import {
  legalEntity,
  nusantara,
  outletsAsListed,
  senjaBali,
} from "../../src/testing/outlets.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import { session } from "../../src/testing/session.ts";
import { staff } from "../../src/testing/staff.ts";
import { ok } from "./answers.ts";
import { expect, test } from "./test.ts";

const lombok = legalEntity(
  "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8cb3",
  "CV Senja Lombok",
);

const list = (...legalEntities: LegalEntity[]) =>
  ok(legalEntities, { total: legalEntities.length });

test.beforeEach(async ({ page, api }) => {
  await page.clock.setFixedTime(now);
  api.answer(
    "getSession",
    ok(
      session({
        permissions: allPermissions,
        outletIds: outletsAsListed.map(({ id }) => id),
      }),
    ),
  );
  api.answer("getStaff", ok(staff()));
  api.answer("listOutlets", ok(outletsAsListed, { total: 4 }));
  api.answer("listLegalEntities", list(senjaBali, nusantara));
});

const opener = (page: Page) =>
  page.getByRole("button", { name: "Badan usaha", exact: true });
const drawer = (page: Page) =>
  page.getByRole("dialog", { name: "Badan usaha", exact: true });
const renameDialog = (page: Page) =>
  page.getByRole("dialog", { name: "Ubah nama badan usaha" });
const newName = (page: Page) =>
  page.getByRole("textbox", { name: "Tambah badan usaha" });
const nameField = (page: Page) =>
  page.getByRole("textbox", { name: "Nama badan usaha" });
const names = (page: Page) =>
  drawer(page).getByRole("rowheader").locator("[title]:first-child");
const rowMenu = (page: Page, { name }: LegalEntity) =>
  page.getByRole("button", { name: `Aksi untuk ${name}` });
const renameItem = (page: Page) =>
  page.getByRole("menuitem", { name: "Ubah nama" });

test("the keyboard alone adds a legal entity and renames one, which shows at once in the list of outlets", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  await page.goto("/outlets");
  await opener(page).focus();
  await page.keyboard.press("Enter");
  await expect(names(page)).toHaveText([senjaBali.name, nusantara.name]);
  await checkPage();

  api.answer("createLegalEntity", ok(lombok));
  api.answer("listLegalEntities", list(senjaBali, lombok, nusantara));
  await newName(page).focus();
  await page.keyboard.type(lombok.name);
  await page.keyboard.press("Enter");
  await expect(page.getByText("Badan usaha ditambahkan")).toBeVisible();
  await expect(names(page)).toHaveText([
    senjaBali.name,
    lombok.name,
    nusantara.name,
  ]);
  await expect(newName(page)).toBeFocused();
  await expect(newName(page)).toHaveValue("");

  await page.keyboard.press(`Shift+${tab}`);
  await expect(rowMenu(page, nusantara)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(renameItem(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(nameField(page)).toBeFocused();
  await checkPage();
  // The new name moves the row to the start of the list.
  const renamed = { ...nusantara, name: "CV Kopi Senja" };
  api.answer("updateLegalEntity", ok(renamed));
  api.answer("listLegalEntities", list(renamed, senjaBali, lombok));
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type(renamed.name);
  await page.keyboard.press("Enter");

  await expect(page.getByText("Nama badan usaha disimpan")).toBeVisible();
  await expect(renameDialog(page)).toBeHidden();
  await expect(names(page)).toHaveText([
    renamed.name,
    senjaBali.name,
    lombok.name,
  ]);
  await expect(rowMenu(page, renamed)).toBeFocused();
  expect(api.requests("updateLegalEntity")).toMatchObject([
    {
      path: `/api/legal-entities/${nusantara.id}`,
      body: { name: renamed.name },
    },
  ]);

  await page.keyboard.press("Escape");
  await expect(drawer(page)).toBeHidden();
  await expect(opener(page)).toBeFocused();
  const outlets = page.getByRole("table", { name: "Outlet" });
  await expect(outlets.getByText(renamed.name)).toHaveCount(3);
  await expect(outlets.getByText(nusantara.name)).toHaveCount(0);
  await checkPage();
});

test("the dialog closes above the drawer, and the drawer asks before a typed name is lost", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Outlet" }).click();
  await opener(page).click();
  await expect(drawer(page)).toBeFocused();
  // Half a second later it takes the focus once more when nothing else has it,
  // as for a moment after a dialog has closed.
  await page.clock.fastForward(500);
  await newName(page).fill(lombok.name);
  await rowMenu(page, senjaBali).click();
  await renameItem(page).click();
  await expect(nameField(page)).toHaveValue(senjaBali.name);

  await page.keyboard.press("Escape");
  await expect(renameDialog(page)).toBeHidden();
  await expect(rowMenu(page, senjaBali)).toBeFocused();
  await expect(newName(page)).toHaveValue(lombok.name);

  await page.goBack();
  const question = page.getByRole("alertdialog", { name: "Buang perubahan?" });
  await question.getByRole("button", { name: "Lanjut mengisi" }).click();
  await expect(drawer(page)).toBeVisible();
  await page.getByRole("button", { name: "Selesai" }).click();
  await question.getByRole("button", { name: "Buang" }).click();
  await expect(drawer(page)).toBeHidden();
  await expect(opener(page)).toBeFocused();
});

test("on a small phone long names leave room for the menu, and all can be reached", async ({
  page,
  api,
  checkPage,
}) => {
  const many = Array.from({ length: 12 }, (_, index) =>
    legalEntity(
      `0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8d${String(index).padStart(2, "0")}`,
      `PT${index}${"Senja".repeat(39)}`,
    ),
  );
  api.answer("listLegalEntities", list(...many));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/outlets");
  await opener(page).click();
  await expect(names(page)).toHaveCount(12);
  await checkPage();

  const last = rowMenu(page, many[11]);
  for (const part of [
    last,
    newName(page),
    page.getByRole("button", { name: "Tambah", exact: true }),
    page.getByText("Badan usaha tidak bisa dihapus."),
    page.getByRole("button", { name: "Selesai" }),
  ]) {
    await part.scrollIntoViewIfNeeded();
    await expect(part).toBeInViewport({ ratio: 1 });
  }
  await last.click();
  await expect(renameItem(page)).toBeInViewport({ ratio: 1 });
  await renameItem(page).click();
  await expect(nameField(page)).toBeFocused();
  for (const name of ["Batal", "Simpan nama"]) {
    const answer = renameDialog(page).getByRole("button", { name });
    await answer.scrollIntoViewIfNeeded();
    await expect(answer).toBeInViewport({ ratio: 1 });
  }
  await checkPage();
});

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 812 } });

  test("taps open the menu of a row and its dialog, and close them", async ({
    page,
  }) => {
    await page.goto("/outlets");
    await opener(page).tap();
    await rowMenu(page, nusantara).tap();
    await renameItem(page).tap();
    await expect(nameField(page)).toHaveValue(nusantara.name);
    await page.getByRole("button", { name: "Batal" }).tap();
    await expect(renameDialog(page)).toBeHidden();
    await page.getByRole("button", { name: "Selesai" }).tap();
    await expect(drawer(page)).toBeHidden();
  });
});
