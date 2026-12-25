import type { Page } from "@playwright/test";
import {
  expense,
  expensesFor,
  weekExpenses,
} from "../../src/testing/expenses.ts";
import { now } from "../../src/testing/now.ts";
import { bintaro, kemang } from "../../src/testing/outlets.ts";
import { session } from "../../src/testing/session.ts";
import { fail, held, noConnection, ok } from "./answers.ts";
import { cutTexts, expect, test } from "./test.ts";

const outlets = [bintaro, kemang];

test.beforeEach(async ({ page, api }) => {
  await page.clock.setFixedTime(now);
  api.answer(
    "getSession",
    ok(
      session({
        permissions: ["outlets.view", "expenses.manage"],
        outletIds: outlets.map(({ id }) => id),
      }),
    ),
  );
  api.answer("listOutlets", ok(outlets, { total: outlets.length }));
  api.answer("listExpenses", (url) => {
    const { rows, total } = expensesFor(url, weekExpenses);
    return ok(rows, { total });
  });
});

const drawer = (page: Page) =>
  page.getByRole("dialog", { name: "Catat biaya" });
const saveButton = (page: Page) =>
  page.getByRole("button", { name: "Simpan biaya" });

async function choose(page: Page, field: RegExp, option: string) {
  await drawer(page).getByRole("button", { name: field }).click();
  await page.getByRole("option", { name: option }).click();
}

async function fillIn(page: Page) {
  await page.getByRole("button", { name: "Catat biaya" }).click();
  await choose(page, /Untuk$/, "Seluruh usaha");
  await choose(page, /Jenis$/, "Sewa");
  await drawer(page).getByRole("textbox", { name: "Jumlah" }).fill("4500000");
}

for (const width of [1440, 320]) {
  test(`the list and the form fit a window ${width} wide`, async ({
    page,
    checkPage,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/reports/expenses");
    await expect(page.getByRole("rowheader")).toHaveText([
      "Lainnya",
      "Listrik, air, internet",
      "Sewa",
    ]);
    await checkPage();

    await page.getByRole("button", { name: "Catat biaya" }).click();
    await saveButton(page).click();
    await expect(page.getByText("Pilih jenis biaya.")).toBeVisible();
    await checkPage();
  });
}

test("an amount of eleven digits stays whole on a phone", async ({
  page,
  api,
}) => {
  const long = expense("09", { amount: 98_765_432_100 });
  api.answer("listExpenses", ok([long], { total: 1 }));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/reports/expenses");

  await expect(
    page.getByRole("cell", { name: "Rp 98.765.432.100" }),
  ).toBeVisible();
  expect(await cutTexts(page)).toEqual([]);
});

test("a double click sends the cost once", async ({ page, api }) => {
  const answer = held(ok(expense("09")));
  api.answer("createExpense", answer);
  await page.goto("/reports/expenses");
  await fillIn(page);

  await saveButton(page).dblclick();
  answer.release();

  await expect(page.getByText("Biaya dicatat")).toBeVisible();
  await expect(drawer(page)).toBeHidden();
  expect(api.requests("createExpense")).toHaveLength(1);
});

test("a cost that the filters would hide widens them", async ({
  page,
  api,
}) => {
  api.answer("createExpense", ok(expense("09")));
  await page.goto(`/reports/expenses?outletId=${bintaro.id}`);
  await fillIn(page);
  const date = drawer(page).getByRole("group", { name: "Tanggal" });
  await date.getByRole("spinbutton").first().click();
  await page.keyboard.type("01122026");

  await saveButton(page).click();

  await expect(page).toHaveURL(
    /\/reports\/expenses\?from=2026-12-01&to=2026-12-20$/,
  );
  await expect(page.getByRole("rowheader")).toHaveCount(3);
  expect(api.requests("createExpense")[0].body).toMatchObject({
    outletId: null,
    businessDate: "2026-12-01",
  });
});

test("a cost that an earlier try stored comes into the list", async ({
  page,
  api,
}) => {
  api.answer("createExpense", [noConnection, fail(409, "E-100009")]);
  await page.goto(`/reports/expenses?outletId=${bintaro.id}`);
  await fillIn(page);
  await saveButton(page).click();
  await expect(drawer(page).getByRole("alert")).toBeVisible();
  await drawer(page).getByRole("textbox", { name: "Jumlah" }).fill("5000000");

  await saveButton(page).click();

  await expect(
    drawer(page).getByText(/sudah tersimpan dengan isian sebelumnya/),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/reports\/expenses$/);
});

test("a try after a lost answer sends the same cost with the same id", async ({
  page,
  api,
}) => {
  api.answer("createExpense", [noConnection, ok(expense("09"))]);
  await page.goto("/reports/expenses");
  await fillIn(page);

  await saveButton(page).click();
  await expect(drawer(page).getByRole("alert")).toBeVisible();
  await saveButton(page).click();

  await expect(drawer(page)).toBeHidden();
  const [first, second] = api.requests("createExpense");
  expect(second.body).toEqual(first.body);
  expect(first.body).toMatchObject({
    outletId: null,
    businessDate: "2026-12-20",
    kind: "rent",
    amount: 4_500_000,
  });
});

test("a cost is deleted after a question", async ({ page, api, checkPage }) => {
  api.answer("deleteExpense", ok(null));
  await page.goto("/reports/expenses");
  await page
    .getByRole("button", { name: "Aksi untuk Sewa, 18 Des 2026" })
    .click();
  await page.getByRole("menuitem", { name: "Hapus biaya" }).click();
  const question = page.getByRole("alertdialog", { name: "Hapus biaya ini?" });
  await expect(question).toBeVisible();
  await checkPage();

  await question.getByRole("button", { name: "Hapus" }).click();

  await expect(page.getByText("Biaya dihapus")).toBeVisible();
  expect(api.requests("deleteExpense")[0].path).toBe(
    `/api/expenses/${weekExpenses[2].id}`,
  );
});
