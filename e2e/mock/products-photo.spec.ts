import { crc32, deflateSync } from "node:zlib";
import type { Page } from "@playwright/test";
import { allPermissions } from "../../src/testing/permissions.ts";
import {
  billSettings,
  categories,
  milkCoffee,
  newPhoto,
  optionGroups,
  outlets,
  products,
  readyPhoto,
} from "../../src/testing/products.ts";
import { session } from "../../src/testing/session.ts";
import { staff } from "../../src/testing/staff.ts";
import { fail, held, ok } from "./answers.ts";
import { expect, test } from "./test.ts";

/** A black picture of this size. */
function png(width: number, height: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const checksum = Buffer.alloc(4);
    checksum.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, checksum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  // One byte of grey for a pixel.
  header.writeUInt8(8, 8);
  return Buffer.concat([
    Buffer.from("\x89PNG\r\n\x1a\n", "latin1"),
    chunk("IHDR", header),
    // Each line begins with a byte for its filter.
    chunk("IDAT", deflateSync(Buffer.alloc((width + 1) * height))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const card = (page: Page) => page.getByRole("region", { name: "Foto" });
const button = (page: Page, name: string) =>
  card(page).getByRole("button", { name });
const field = (page: Page, name: string) =>
  page.getByRole("textbox", { name, exact: true });

/** Chooses a file in the dialog of the browser, by keyboard. */
async function choose(page: Page, label: string, buffer: Buffer) {
  const opened = page.waitForEvent("filechooser");
  await button(page, label).focus();
  await page.keyboard.press("Enter");
  const chooser = await opened;
  await chooser.setFiles({ name: "foto.png", mimeType: "image/png", buffer });
}

/** Whether the browser really shows a picture and not its text. */
const widthOf = (page: Page, name: string) =>
  card(page)
    .getByRole("img", { name })
    .evaluate((image: HTMLImageElement) => image.naturalWidth);

/** Whether the browser would ask before a reload and before the tab closes. */
const asksBeforeReload = (page: Page) =>
  page.evaluate(() => {
    const reload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(reload);
    return reload.defaultPrevented;
  });

test.beforeEach(async ({ page, api }) => {
  await page.route("https://photos.example/**", (route) =>
    route.fulfill({ contentType: "image/png", body: png(320, 240) }),
  );
  api.answer(
    "getSession",
    ok(
      session({
        permissions: allPermissions,
        outletIds: outlets.map(({ id }) => id),
      }),
    ),
  );
  api.answer("getStaff", ok(staff()));
  api.answer("listOutlets", ok(outlets, { total: outlets.length }));
  api.answer("listCategories", ok(categories, { total: categories.length }));
  api.answer("getBillSettings", ok(billSettings()));
  api.answer("listItems", ok(products, { total: products.length }));
  api.answer(
    "listModifierGroups",
    ok(optionGroups, { total: optionGroups.length }),
  );
  api.answer("listRecipeVersions", ok([], { total: 0 }));
});

test("a new product takes the chosen photo along", async ({
  page,
  api,
  checkPage,
  browserName,
}) => {
  const photo = png(640, 480);
  await page.goto("/products/new");
  await choose(page, "Pilih file", photo);
  await expect.poll(() => widthOf(page, "Foto yang dipilih")).toBe(640);
  await expect(button(page, "Ganti foto")).toBeFocused();
  await checkPage();
  await field(page, "Nama produk").fill("Teh Kotak");
  await field(page, "Satuan").fill("pcs");
  await field(page, "Harga").fill("5000");
  expect(api.requests("uploadItemPhoto")).toEqual([]);

  api.answer("createItem", ok(milkCoffee));
  api.answer("uploadItemPhoto", ok(newPhoto));
  await page.getByRole("button", { name: "Simpan produk" }).click();

  await expect(page.getByText("Produk disimpan")).toBeVisible();
  await expect(page).toHaveURL("/products");
  const [created] = api.requests("createItem");
  const [sent, ...more] = api.requests("uploadItemPhoto");
  expect(sent.path).toBe(`/api/items/${created.body.id}/photo`);
  expect(sent.headers["content-type"]).toBe("image/png");
  // Playwright gives no body for a file that WebKit sends.
  if (browserName !== "webkit") expect(sent.body.equals(photo)).toBe(true);
  expect(more).toEqual([]);
});

test("a photo that is too large is refused before it is sent", async ({
  page,
  api,
  checkPage,
}) => {
  api.answer("getItem", ok(milkCoffee));
  await page.goto(`/products/${milkCoffee.id}`);
  const alert = card(page).getByRole("alert");

  await choose(page, "Pilih file", Buffer.alloc(5 * 1024 * 1024 + 1));
  await expect(alert).toContainText(
    "Foto terlalu besar. Pakai file maksimal 5 MB.",
  );
  await expect(alert).toBeInViewport({ ratio: 1 });
  await expect(button(page, "Pilih file")).toBeFocused();
  await checkPage();

  await choose(page, "Pilih file", png(8001, 1));
  await expect(alert).toContainText("Ukuran foto terlalu besar.");
  await choose(page, "Pilih file", Buffer.from("not a picture"));
  await expect(alert).toContainText("File ini bukan foto yang bisa dibaca.");
  expect(api.requests("uploadItemPhoto")).toEqual([]);
});

test("a photo that failed does not lose the product", async ({
  page,
  api,
  checkPage,
}) => {
  await page.goto("/products");
  await page.getByRole("link", { name: "Tambah produk" }).click();
  await choose(page, "Pilih file", png(640, 480));
  await field(page, "Nama produk").fill(milkCoffee.name);
  await field(page, "Satuan").fill("gelas");
  await field(page, "Harga").fill("22000");
  api.answer("createItem", ok(milkCoffee));
  api.answer("uploadItemPhoto", [fail(503, "E-210019"), ok(newPhoto)]);
  api.answer("getItem", ok(milkCoffee));
  await page.getByRole("button", { name: "Simpan produk" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    milkCoffee.name,
  );
  await expect(page.getByText("Produk disimpan")).toBeVisible();
  const alert = card(page).getByRole("alert");
  await expect(alert).toHaveText(
    "Foto belum tersimpanFoto belum bisa disimpan sekarang. Coba lagi nanti.",
  );
  await expect(alert).toBeInViewport({ ratio: 1 });
  await checkPage();

  await choose(page, "Pilih file", png(640, 480));
  await expect(page.getByText("Foto disimpan")).toBeVisible();
  await expect(alert).toBeHidden();
  expect(api.requests("createItem")).toHaveLength(1);

  // Not to the form, which would add the product once more.
  await page.goBack();
  await expect(page).toHaveURL("/products");
});

test("a photo comes and goes by keyboard, also over a slow connection", async ({
  page,
  api,
  checkPage,
}) => {
  await page.clock.install();
  api.answer("getItem", ok(milkCoffee));
  await page.goto(`/products/${milkCoffee.id}`);
  const slow = held(ok(newPhoto));
  api.answer("uploadItemPhoto", slow);

  await choose(page, "Pilih file", png(640, 480));
  await expect(card(page)).toContainText("Foto sedang dikirim");
  await checkPage();
  // Longer than any other request may take.
  await page.clock.runFor(60_000);
  await expect(card(page)).toContainText("Foto sedang dikirim");
  api.answer("getItem", ok({ ...milkCoffee, photo: newPhoto }));
  slow.release();

  await expect(card(page)).toContainText("Foto sedang diproses");
  await expect(button(page, "Ganti foto")).toBeFocused();
  await checkPage();
  api.answer("getItem", ok({ ...milkCoffee, photo: readyPhoto }));
  await page.clock.runFor(20_000);
  await expect.poll(() => widthOf(page, milkCoffee.name)).toBe(320);
  await expect(button(page, "Ganti foto")).toBeFocused();
  await checkPage();

  api.answer("deleteItemPhoto", ok(null));
  api.answer("getItem", ok(milkCoffee));
  await button(page, "Hapus foto").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Foto dihapus")).toBeVisible();
  await expect(button(page, "Pilih file")).toBeFocused();
});

test("a photo goes on when a link leads away, and a reload asks first", async ({
  page,
  api,
}) => {
  api.answer("getItem", ok({ ...milkCoffee, photo: readyPhoto }));
  await page.goto(`/products/${milkCoffee.id}`);
  const removal = held(ok(null));
  const upload = held(ok(newPhoto));
  api.answer("deleteItemPhoto", removal);
  api.answer("uploadItemPhoto", upload);
  await button(page, "Hapus foto").click();
  expect(await asksBeforeReload(page)).toBe(false);

  // It waits until the old photo is gone.
  await choose(page, "Ganti foto", png(640, 480));
  await expect(card(page)).toContainText("Foto sedang dikirim");
  expect(await asksBeforeReload(page)).toBe(true);
  expect(api.requests("uploadItemPhoto")).toHaveLength(0);
  removal.release();
  await expect.poll(() => api.requests("uploadItemPhoto").length).toBe(1);

  await page
    .getByRole("main")
    .getByRole("link", { name: "Produk", exact: true })
    .click();
  await expect(page).toHaveURL("/products");
  expect(await asksBeforeReload(page)).toBe(true);
  upload.release();

  await expect.poll(() => asksBeforeReload(page)).toBe(false);
});
