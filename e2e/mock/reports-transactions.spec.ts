import type { Locator, Page } from "@playwright/test";
import { device } from "../../src/testing/devices.ts";
import { now } from "../../src/testing/now.ts";
import { bintaro, kemang } from "../../src/testing/outlets.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import { session } from "../../src/testing/session.ts";
import {
  card,
  cashier,
  coffee,
  croissant,
  otherCashier,
  otherTill,
  outletTenders,
  refund,
  sale,
  saleLine,
  saleShift,
  saturdaySales,
  serviceLines,
  till,
  topUp,
} from "../../src/testing/transactions.ts";
import { product } from "../../src/testing/products.ts";
import { noConnection, ok } from "./answers.ts";
import { expect, test } from "./test.ts";

const outlets = [bintaro, kemang];
const list = `/reports/transactions?outletId=${bintaro.id}&from=2026-12-19&to=2026-12-19`;

const paidBackBefore = refund([
  {
    saleLineId: croissant.id,
    itemName: croissant.itemName,
    quantity: 1,
    amount: 28_000,
    stockAction: "waste",
    costAmount: null,
  },
]);
/** The receipt of the design, which one refund stands on already. */
const receipt = sale({
  status: "partially_refunded",
  lines: [
    coffee,
    { ...croissant, refundedQuantity: 1, refundedAmount: 28_000 },
  ],
  refunds: [paidBackBefore],
});
const receiptPath = `/reports/transactions/${receipt.id}`;

test.beforeEach(async ({ page, api }) => {
  await page.clock.setFixedTime(now);
  api.answer(
    "getSession",
    ok(
      session({
        permissions: allPermissions,
        outletIds: outlets.map(({ id }) => id),
      }),
    ),
  );
  api.answer("listOutlets", ok(outlets, { total: outlets.length }));
  api.answer("listStaff", ok([cashier, otherCashier], { total: 2 }));
  api.answer(
    "listDevices",
    ok([device(bintaro, otherTill), device(bintaro, till)], { total: 2 }),
  );
  api.answer("listSales", ok(saturdaySales, { hasMore: false }));
  api.answer("getSale", ok(receipt));
  api.answer("getRefund", ok(paidBackBefore));
  api.answer(
    "listOutletTenders",
    ok(outletTenders, { total: outletTenders.length }),
  );
  api.answer("listShifts", ok([saleShift], { hasMore: false }));
});

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const drawer = (page: Page) => page.getByRole("dialog", { name: /^Refund/ });
const field = (page: Page, label: string) =>
  drawer(page).getByRole("button", { name: new RegExp(`${label}$`) });
const quantity = (page: Page) =>
  drawer(page).getByRole("textbox", { name: /^Jumlah/ });
const submit = (page: Page) =>
  drawer(page).getByRole("button", { name: /Refund\sRp/ });

async function choose(page: Page, label: string, option: string) {
  await field(page, label).click();
  await page.getByRole("option", { name: option }).click();
  await expect(field(page, label)).toHaveText(option);
}

/** What a table or a field shows with an ellipsis. */
const cutTexts = (part: Locator) =>
  part
    .locator("*")
    .evaluateAll((elements) =>
      elements
        .filter(
          (element) =>
            getComputedStyle(element).textOverflow === "ellipsis" &&
            element.scrollWidth > element.clientWidth,
        )
        .map(({ textContent }) => textContent),
    );

test("shows the list, a receipt and its refund as the design draws them", async ({
  page,
  checkPage,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(list);

  await expect(page.getByRole("row")).toHaveText([
    "WaktuNo. strukKasirMetodeStatusTotalBuka",
    /^21\.32BTR-B-000486Pesanan 51Sari LestariKasir BQRIS di mesin EDCLunasRp\s44\.000$/,
    /^21\.05BTR-B-000481Pesanan 49Sari LestariKasir BKartu di mesin EDCLunasRp\s68\.000$/,
    /^20\.47BTR-B-000477Pesanan 46Sari LestariKasir BQRIS statisLunasRp\s26\.000$/,
    /^20\.12BTR-B-000472Pesanan 44 · total tidak cocokSari LestariKasir BTunaiPerlu dicekRp\s57\.000$/,
    /^19\.42BTR-B-000470Pesanan 38Sari LestariKasir BKartu di mesin EDCRefund sebagianRp\s82\.000$/,
    /^18\.12BTR-B-000455Pesanan 30Sari LestariKasir BTransfer bankLunasRp\s96\.000$/,
    /^14\.51BTR-A-000402Pesanan 22Budi SantosoKasir ATunai \+ QRIS statisDirefundRp\s64\.000$/,
  ]);
  expect(await cutTexts(page.getByRole("main"))).toEqual([]);
  await checkPage();

  // The whole row leads to the receipt.
  await page.getByRole("cell", { name: "Refund sebagian" }).click();

  await expect(page).toHaveURL(receiptPath);
  await expect(title(page)).toHaveText("Struk BTR-B-000470");
  await expect(page.getByRole("definition")).toHaveText([
    /^Rp\s82\.000$/,
    /^Rp\s0$/,
    /^Rp\s7\.455$/,
    /^Rp\s82\.000$/,
    /^Rp\s82\.000$/,
    "771140",
    /^Rp\s0$/,
    /^Rp\s28\.000$/,
    /^Rp\s54\.000$/,
  ]);
  await expect(page.getByRole("row").last()).toHaveText(
    /^19 Des, 19\.58Croissant .* × 1Dibuang, stok tidak kembaliKartu di mesin EDCRef\. 771188Kualitas burukRina WijayaBack office-Rp\s28\.000$/,
  );
  // The mouse shows all of it.
  expect(await cutTexts(page.getByRole("main"))).toEqual([croissant.itemName]);
  await checkPage();

  await page.getByRole("button", { name: "Refund" }).click();

  const coffeeField = drawer(page).getByRole("checkbox", { name: /^Es Kopi/ });
  await expect(coffeeField).toBeChecked();
  await expect(coffeeField).toBeFocused();
  await expect(quantity(page)).toHaveValue("2");
  await choose(page, "Stok", "Buang, sudah dibuat");
  await choose(page, "Alasan", "Item salah");
  await choose(page, "Bayar kembali lewat", "Tunai");
  await expect(field(page, "Shift")).toHaveText("Sari Lestari · Kasir B");
  await expect(submit(page)).toHaveText(/^Refund\sRp\s54\.000$/);
  expect((await quantity(page).boundingBox())?.height).toBe(40);
  expect((await field(page, "Stok").boundingBox())?.height).toBe(40);
  expect(await cutTexts(drawer(page))).toEqual([]);
  await checkPage();
});

test("a refund that has to be checked says why, with its whole note", async ({
  page,
  api,
  checkPage,
}) => {
  const note =
    "Pelanggan pesan croissant polos, kasir salah tekan, lalu uangnya dikembalikan penuh";
  const odd = refund(paidBackBefore.lines, {
    reason: "other",
    note,
    flags: ["quantity_exceeded", "totals_mismatch"],
  });
  api.answer("getSale", ok({ ...receipt, refunds: [odd] }));
  api.answer("getRefund", ok(odd));
  await page.setViewportSize({ width: 1440, height: 1000 });

  await page.goto(receiptPath);

  await expect(page.getByRole("row").last()).toContainText(
    `Lainnya${note}Perlu dicekjumlah item melebihi sisanya dan total tidak cocok`,
  );
  expect(await cutTexts(page.getByRole("main"))).toEqual([croissant.itemName]);
  await checkPage();
});

/** The amounts that a table shows only after it is scrolled to the side. */
const hiddenAmounts = (amounts: Locator) =>
  amounts.evaluateAll((cells) =>
    cells
      .filter((cell) => {
        const text = document.createRange();
        text.selectNodeContents(cell);
        const frame = cell.closest("table")?.parentElement ?? cell;
        return (
          text.getBoundingClientRect().right >
          frame.getBoundingClientRect().right
        );
      })
      .map(({ textContent }) => textContent),
  );

test("no amount is out of sight in a window of 1280", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const amounts = page.getByRole("cell", { name: /Rp/ });

  await page.goto(list);
  await expect(amounts).toHaveCount(7);
  expect(await hiddenAmounts(amounts)).toEqual([]);

  await page.goto(receiptPath);
  await expect(page.getByText("Ref. 771188")).toBeVisible();
  await expect(amounts).toHaveCount(6);
  expect(await hiddenAmounts(amounts)).toEqual([]);
});

test("a top-up asks where the money went, and a cash withdrawal is for the till", async ({
  page,
  api,
  checkPage,
}) => {
  const withdrawal = serviceLines(5, "Tarik tunai", 200_000, 5_000);
  api.answer("getSale", ok(sale({ lines: [...topUp, ...withdrawal] })));
  api.answer("getItem", ({ pathname }) => {
    const isTopUp = pathname.endsWith(topUp[0].itemId);
    return ok(
      product("0001", isTopUp ? "Isi saldo" : "Tarik tunai", {
        id: (isTopUp ? topUp : withdrawal)[0].itemId,
        saleKind: isTopUp ? "pass_through" : "cash_withdrawal",
        updatedAt: "2026-12-19T03:00:00.000Z",
      }),
    );
  });
  await page.goto(receiptPath);
  await page.getByRole("button", { name: "Refund" }).click();

  const onTill = drawer(page).getByText(/^Refund tarik tunai di kasir/);
  await expect(onTill).toHaveCount(2);
  await drawer(page).getByText("Isi saldo, uang titipan").click();
  await choose(page, "Uang titipan", "Kembali ke toko");
  await drawer(page).getByText("Isi saldo, biaya").click();
  await choose(page, "Potongan supplier", "Tidak ada");
  const withdrawalFee = drawer(page).getByRole("checkbox", {
    name: /^Tarik tunai, biaya/,
  });
  // Without force the click waits until the checkbox is enabled.
  await drawer(page).getByText("Tarik tunai, biaya").click({ force: true });
  await expect(withdrawalFee).not.toBeChecked();

  await expect(submit(page)).toHaveText(/^Refund\sRp\s102\.500$/);
  expect(await cutTexts(drawer(page))).toEqual([]);
  await checkPage();
});

test("a long receipt shows that no item is chosen", async ({ page, api }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const lines = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((position) =>
    saleLine(position, `Donat ${position}`, 1, 10_000),
  );
  api.answer("getSale", ok(sale({ lines })));
  await page.goto(receiptPath);
  await page.getByRole("button", { name: "Refund" }).click();

  await submit(page).click();

  await expect(
    drawer(page).getByText("Pilih item yang direfund."),
  ).toBeInViewport({ ratio: 1 });
  await expect(
    drawer(page).getByRole("checkbox", { name: /^Donat 1/ }),
  ).toBeFocused();
});

test.describe("with a finger", () => {
  test.use({ hasTouch: true });

  for (const { width, height } of [
    { width: 768, height: 1024 },
    { width: 320, height: 640 },
  ]) {
    test(`everything can be reached in a window ${width} wide`, async ({
      page,
      checkPage,
    }) => {
      await page.setViewportSize({ width, height });
      await page.goto(list);
      const total = page.getByRole("cell", { name: /^Rp\s64\.000$/ });
      await expect(total).toBeVisible();
      await checkPage();
      await total.scrollIntoViewIfNeeded();
      await expect(total).toBeInViewport({ ratio: 1 });

      await page.getByRole("link", { name: "BTR-B-000470" }).tap();
      const paidBack = page.getByRole("cell", { name: /^-Rp\s28\.000$/ });
      await expect(paidBack).toBeVisible();
      await checkPage();
      await paidBack.scrollIntoViewIfNeeded();
      await expect(paidBack).toBeInViewport({ ratio: 1 });

      await page.getByRole("button", { name: "Refund" }).tap();
      await expect(submit(page)).toBeInViewport({ ratio: 1 });
      const quantityBox = await quantity(page).boundingBox();
      const stockBox = await field(page, "Stok").boundingBox();
      expect(stockBox?.height).toBe(quantityBox?.height);
      await drawer(page).getByText("Total refund").scrollIntoViewIfNeeded();
      await expect(drawer(page).getByText("Total refund")).toBeInViewport();
      expect(await cutTexts(drawer(page))).toEqual([]);
      await checkPage();
    });
  }
});

test("the keyboard alone pays an item back, once, although the first answer got lost", async ({
  page,
  api,
  checkPage,
  tab,
}) => {
  const paid = refund(
    [
      {
        saleLineId: coffee.id,
        itemName: coffee.itemName,
        quantity: 1,
        amount: 27_000,
        stockAction: "return_to_stock",
        costAmount: null,
      },
    ],
    { reason: "customer_returned", referenceNumber: "771203" },
  );
  let current = sale();
  api.answer("getSale", () => ok(current));
  api.answer("getRefund", ok(paid));
  await page.goto(list);
  await page.getByRole("link", { name: "BTR-B-000470" }).focus();
  await page.keyboard.press("Enter");
  await expect(title(page)).toHaveText("Struk BTR-B-000470");
  await page.getByRole("button", { name: "Refund" }).focus();
  await page.keyboard.press("Enter");

  const coffeeField = drawer(page).getByRole("checkbox", { name: /^Es Kopi/ });
  await expect(coffeeField).toBeFocused();
  await expect(coffeeField).not.toBeChecked();
  // Half a second after a drawer has opened, React Aria focuses it once more
  // when nothing has the focus, as in the moment after a choice. Only a test is
  // that fast.
  await page.waitForTimeout(500);
  await page.keyboard.press("Space");
  await expect(quantity(page)).toHaveValue("2");
  await page.keyboard.press(tab);
  await expect(quantity(page)).toBeFocused();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("1");
  await page.keyboard.press(tab);
  await expect(field(page, "Stok")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("option", { name: "Buang, sudah dibuat" }),
  ).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(field(page, "Stok")).toHaveText("Kembali ke stok");
  await expect(field(page, "Stok")).toBeFocused();
  await page.keyboard.press(tab);
  await page.keyboard.press(tab);
  await expect(field(page, "Alasan")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("option", { name: "Pelanggan mengembalikan" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(field(page, "Alasan")).toBeFocused();
  await page.keyboard.press(tab);
  await page.keyboard.press(tab);
  const reference = drawer(page).getByRole("textbox", { name: /referensi/ });
  await expect(reference).toBeFocused();
  await page.keyboard.type("771203");
  await expect(submit(page)).toHaveText(/^Refund\sRp\s27\.000$/);

  // The API stores it, and the answer does not arrive.
  api.answer("createRefund", [noConnection, ok(paid)]);
  current = sale({
    status: "partially_refunded",
    lines: [
      { ...coffee, refundedQuantity: 1, refundedAmount: 27_000 },
      croissant,
    ],
    refunds: [paid],
  });
  await page.keyboard.press("Enter");

  const alert = drawer(page).getByRole("alert");
  await expect(alert).toContainText("Tidak bisa terhubung ke Lumio.");
  await expect(alert).toBeInViewport({ ratio: 1 });
  // The receipt behind the form knows of the refund by now.
  await expect(page.getByText("Refund sebagian")).toBeAttached();
  await checkPage();
  await page.goBack();
  const question = page.getByRole("alertdialog", { name: "Buang perubahan?" });
  await expect(
    question.getByRole("button", { name: "Lanjut mengisi" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(question).toBeHidden();
  await expect(reference).toHaveValue("771203");
  await expect(submit(page)).toHaveText(/^Refund\sRp\s27\.000$/);
  await reference.focus();
  await page.keyboard.press("Enter");

  const toast = page.getByText(/^Refund\sRp\s27\.000\stersimpan$/);
  await expect(toast).toBeVisible();
  await expect(toast).toBeInViewport({ ratio: 1 });
  await expect(drawer(page)).toBeHidden();
  await expect(title(page)).toBeFocused();
  await expect(page.getByRole("row").last()).toContainText("Ref. 771203");
  await checkPage();
  const [first, second, ...more] = api.requests("createRefund");
  expect(first.body).toMatchObject({
    lines: [
      { saleLineId: coffee.id, quantity: 1, stockAction: "return_to_stock" },
    ],
    reason: "customer_returned",
    tenderId: card.tenderId,
    shiftId: null,
    referenceNumber: "771203",
  });
  expect(second.body).toEqual(first.body);
  expect(more).toEqual([]);
});
