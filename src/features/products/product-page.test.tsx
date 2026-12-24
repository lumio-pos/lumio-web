import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import type { ErrorCode } from "../../lib/api/request.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { openProducts, pickAction } from "../../testing/open-products.ts";
import { bintaro, kemang, outlet, sudirman } from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";
import {
  billSettings,
  category,
  croissant,
  food,
  matcha,
  milkCoffee,
  outlets,
  product,
  products,
  seasonal,
  water,
} from "../../testing/products.ts";
import { session } from "../../testing/session.ts";

const field = (name: string) => screen.getByRole("textbox", { name });
const box = (name: string) => screen.getByRole("checkbox", { name });
const button = (name: string) => screen.getByRole("button", { name });
const save = () => button("Simpan perubahan");
const title = () => screen.getByRole("heading", { level: 1 });
const select = (label: string) =>
  screen.getByRole("button", { name: new RegExp(`${label}$`) });

const unknownId = "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b9999";

type Options = Parameters<typeof openProducts>[1];

/** Opens the page of a product, with all that it asks for. */
async function openProduct(
  { id, ...item } = milkCoffee,
  options: Options = {},
) {
  const stored = products.map((each) =>
    each.id === id ? { id, ...item } : each,
  );
  const page = openProducts(`/products/${id}`, {
    products: stored,
    ...options,
  });
  await screen.findByRole("textbox", { name: "Nama produk" });
  await page.untilIdle();
  return page;
}

const inMinutes = (minutes: number) =>
  new Date(Date.now() + minutes * 60_000).toISOString();

async function retype(user: UserEvent, name: string, value: string) {
  await user.clear(field(name));
  await user.type(field(name), value);
}

function refuse(status: number, code: ErrorCode, name?: string) {
  apiServer.use(
    http.put("/api/items/:itemId", () => fail(status, code, { field: name })),
  );
}

/** What a change sends for the coffee, when nothing differs. */
const {
  id: _id,
  createdAt: _createdAt,
  updatedAt: _updatedAt,
  currentRecipeVersionId: _recipe,
  photo: _photo,
  ...coffeeBody
} = milkCoffee;

test("shows a product as it is stored", async () => {
  await openProduct(croissant);

  expect(title()).toHaveTextContent(croissant.name);
  expect(document.title).toBe(`${croissant.name} · Lumio`);
  expect(screen.getByText(/^Terakhir diubah 1 Des 2026/)).toBeInTheDocument();
  expect(field("Nama produk")).toHaveValue(croissant.name);
  expect(select("Kategori")).toHaveTextContent("Roti & kue");
  expect(field("Satuan")).toHaveValue("pcs");
  expect(field("Harga")).toHaveValue("Rp\u00a028.000");
  expect(field("Barcode (opsional)")).toHaveValue("");
  expect(box("Kena PBJT")).toBeChecked();
  expect(box("Lacak stok")).not.toBeChecked();
  expect(box(bintaro.name)).toBeChecked();
  expect(box(sudirman.name)).not.toBeChecked();
});

test("a new price clears nothing else and stays on the page", async () => {
  const { user, sent } = await openProduct();

  await retype(user, "Harga", "24000");
  await user.click(save());

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toEqual([{ ...coffeeBody, price: 24_000 }]);
  expect(field("Harga")).toHaveValue("Rp\u00a024.000");
  expect(screen.getByText(/^Terakhir diubah 20 Des 2026/)).toBeInTheDocument();
});

test("sends every field that the person changed", async () => {
  const { user, sent } = await openProduct(water);

  await retype(user, "Nama produk", "Aqua 1,5 l");
  await user.click(select("Kategori"));
  await user.click(screen.getByRole("option", { name: "Tanpa kategori" }));
  await retype(user, "Satuan", "dus");
  await user.clear(field("Barcode (opsional)"));
  await user.click(box("Kena PBJT"));
  await user.click(box("Lacak stok"));
  await user.click(box(kemang.name));
  await user.click(save());

  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toMatchObject({
    name: "Aqua 1,5 l",
    categoryId: null,
    unit: "dus",
    price: 6_000,
    barcode: null,
    isTaxed: false,
    isStocked: false,
    unavailableOutletIds: [kemang.id],
  });
});

test("keeps what somebody else saved while the page was open", async () => {
  const { user, sent, changeElsewhere } = await openProduct();
  await retype(user, "Harga", "24000");
  const theirs = {
    ...milkCoffee,
    name: "Kopi Susu Aren",
    barcode: "8998866200301",
    modifierGroupIds: [],
    unavailableOutletIds: [sudirman.id],
  };
  changeElsewhere(theirs);

  await user.click(save());

  await screen.findByText("Perubahan disimpan");
  const { name, barcode, modifierGroupIds, unavailableOutletIds } = theirs;
  expect(sent).toEqual([
    {
      ...coffeeBody,
      name,
      barcode,
      modifierGroupIds,
      unavailableOutletIds,
      price: 24_000,
    },
  ]);
  expect(field("Nama produk")).toHaveValue("Kopi Susu Aren");
});

test("a newer answer fills an untouched form and leaves typed input alone", async () => {
  const { user, comeBackAt, changeElsewhere } = await openProduct();

  changeElsewhere({
    ...milkCoffee,
    price: 23_000,
    updatedAt: "2026-12-21T02:00:00.000Z",
  });
  await comeBackAt(inMinutes(1));
  await screen.findByText(/^Terakhir diubah 21 Des 2026/);
  expect(field("Harga")).toHaveValue("Rp\u00a023.000");

  await retype(user, "Satuan", "cup");
  changeElsewhere({
    ...milkCoffee,
    price: 25_000,
    updatedAt: "2026-12-22T02:00:00.000Z",
  });
  await comeBackAt(inMinutes(1));
  await screen.findByText(/^Terakhir diubah 22 Des 2026/);
  expect(field("Harga")).toHaveValue("Rp\u00a023.000");
  expect(field("Satuan")).toHaveValue("cup");
});

test("with nothing changed it sends nothing", async () => {
  const { user, sent } = await openProduct();

  await user.type(field("Nama produk"), " ");
  await user.click(save());

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(field("Nama produk")).toHaveValue(milkCoffee.name);
  expect(sent).toEqual([]);
});

test("a price that was stored without an answer can be put back", async () => {
  const { user, sent, changeElsewhere } = await openProduct();
  apiServer.use(
    http.put(
      "/api/items/:itemId",
      () => {
        changeElsewhere({ ...milkCoffee, price: 24_000 });
        return HttpResponse.error();
      },
      { once: true },
    ),
  );
  await retype(user, "Harga", "24000");
  await user.click(save());
  await screen.findByRole("alert");

  await retype(user, "Harga", "22000");
  await user.click(save());

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toEqual([coffeeBody]);
  expect(field("Harga")).toHaveValue("Rp\u00a022.000");
});

test("without a change a save shows what is stored by now", async () => {
  const { user, sent, changeElsewhere } = await openProduct();
  await retype(user, "Harga", "24000");
  changeElsewhere({ ...milkCoffee, price: 25_000 });
  await retype(user, "Harga", "22000");

  await user.click(save());

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(field("Harga")).toHaveValue("Rp\u00a025.000");
  expect(sent).toEqual([]);
});

test("after a save there is nothing left to lose", async () => {
  const { user, router } = await openProduct();
  await retype(user, "Harga", "24000");
  await user.click(save());
  await screen.findByText("Perubahan disimpan");

  await user.click(
    screen.getByRole("link", { name: "Produk", current: false }),
  );

  await waitFor(() => expect(router.state.location.href).toBe("/products"));
});

test("tells how the price relates to the tax and to the tills", async () => {
  const { user } = await openProduct();
  const price = () => field("Harga");
  expect(price()).toHaveAccessibleDescription(
    "Sudah termasuk PBJT, sesuai Pengaturan › Pajak.",
  );

  await retype(user, "Harga", "24000");
  expect(price()).toHaveAccessibleDescription(
    "Kasir pakai harga lama sampai sinkron.",
  );
  await retype(user, "Harga", "22000");
  expect(price()).toHaveAccessibleDescription(
    "Sudah termasuk PBJT, sesuai Pengaturan › Pajak.",
  );

  await user.click(box("Kena PBJT"));
  expect(price()).toHaveAccessibleDescription("");
});

test("says when the tax comes on top of the price", async () => {
  openProducts(`/products/${water.id}`);
  apiServer.use(
    http.get("/api/bill-settings", () =>
      ok(billSettings({ isTaxInclusive: false })),
    ),
  );

  await waitFor(() =>
    expect(field("Harga")).toHaveAccessibleDescription(
      "Belum termasuk PBJT, sesuai Pengaturan › Pajak.",
    ),
  );
});

test("a role that sees no tax settings gets no hint and asks for none", async () => {
  const { asked } = await openProduct(water, {
    user: { permissions: without("selling-settings.view") },
  });

  expect(field("Harga")).toHaveAccessibleDescription("");
  expect(asked).not.toContain("/api/bill-settings");
});

const recipeVersionId = "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b9300";
const recipeAnswer = (lines: { ingredientId: string; quantity: string }[]) =>
  ok(
    [
      {
        id: recipeVersionId,
        itemId: milkCoffee.id,
        versionNumber: 3,
        validFrom: "2026-12-18T03:12:00.000Z",
        lines,
      },
    ],
    { page: 1, pageSize: 1, total: 3 },
  );

test("a product with a recipe tracks its ingredients and keeps its own setting", async () => {
  apiServer.use(
    http.get("/api/items/:itemId/recipe-versions", () =>
      recipeAnswer([{ ingredientId: water.id, quantity: "0.2" }]),
    ),
  );
  const { user, sent } = await openProduct({
    ...milkCoffee,
    isStocked: true,
    currentRecipeVersionId: recipeVersionId,
  });

  const stock = box("Lacak stok");
  expect(stock).not.toBeChecked();
  expect(stock).toHaveAccessibleDescription(
    "Produk ini memakai resep, jadi stok bahan bakunya yang berkurang saat terjual.",
  );
  await user.click(stock);
  expect(stock).not.toBeChecked();

  await retype(user, "Harga", "24000");
  await user.click(save());
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toMatchObject({ isStocked: true });
});

test("a product whose recipe was taken off tracks its own stock again", async () => {
  apiServer.use(
    http.get("/api/items/:itemId/recipe-versions", () => recipeAnswer([])),
  );
  await openProduct({
    ...milkCoffee,
    isStocked: true,
    currentRecipeVersionId: recipeVersionId,
  });

  expect(box("Lacak stok")).toBeChecked();
  expect(box("Lacak stok")).toHaveAccessibleDescription(/^Stok berkurang/);
});

test("offers the category that the product still has after it was archived", async () => {
  const { user, sent } = await openProduct({
    ...milkCoffee,
    categoryId: seasonal.id,
  });
  expect(select("Kategori")).toHaveTextContent(`${seasonal.name} (diarsipkan)`);

  await user.click(select("Kategori"));
  await user.click(screen.getByRole("option", { name: food.name }));
  await user.click(save());

  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toMatchObject({ categoryId: food.id });
});

test("names a category that is newer than the list that the app holds", async () => {
  const fresh = category("77", "Kopi botolan");
  const { user, untilIdle } = openProducts("/products", {
    products: [{ ...milkCoffee, categoryId: fresh.id }],
  });
  const link = await screen.findByRole("link", { name: milkCoffee.name });
  await untilIdle();
  apiServer.use(http.get("/api/categories", () => ok([fresh], { total: 1 })));

  await user.click(link);

  await screen.findByRole("textbox", { name: "Nama produk" });
  await waitFor(() => expect(select("Kategori")).toHaveTextContent(fresh.name));
});

test("a taken barcode names the product that has it", async () => {
  const { user } = await openProduct();
  refuse(409, "E-210006", "barcode");

  await user.type(field("Barcode (opsional)"), water.barcode ?? "");
  await user.click(save());

  await waitFor(() =>
    expect(field("Barcode (opsional)")).toHaveAccessibleDescription(
      "Sudah dipakai Aqua 600 ml. Pakai barcode lain.",
    ),
  );
});

test("a right that went away keeps the input and says what to do", async () => {
  const { user, untilIdle } = await openProduct();
  await retype(user, "Harga", "24000");
  refuse(403, "E-110011");
  apiServer.use(
    http.get("/api/auth/get-session", () =>
      ok(session({ permissions: without("catalogue.manage") })),
    ),
  );

  await user.click(save());

  const { parentElement: banner } = await screen.findByText(
    "Produk belum tersimpan",
  );
  expect(banner).toHaveTextContent(
    "Peranmu tidak lagi bisa mengubah produk. Isianmu tetap ada di sini. Minta pemilik usaha mengubah peranmu, lalu tekan Simpan perubahan lagi.",
  );
  await untilIdle();
  expect(field("Harga")).toHaveValue("Rp\u00a024.000");
  expect(save()).toBeEnabled();
});

test("archiving asks first, and sends and loses no unsaved input", async () => {
  const { user, sent } = await openProduct();
  await retype(user, "Harga", "24000");

  await user.click(button("Arsipkan"));
  const question = screen.getByRole("alertdialog", {
    name: `Arsipkan ${milkCoffee.name}?`,
  });
  expect(sent).toEqual([]);
  await user.click(within(question).getByRole("button", { name: "Arsipkan" }));

  expect(
    await screen.findByText(`${milkCoffee.name} diarsipkan`),
  ).toBeInTheDocument();
  expect(sent).toEqual([{ ...coffeeBody, isActive: false }]);
  expect(screen.getByText("Diarsipkan")).toBeInTheDocument();
  await waitFor(() => expect(title()).toHaveFocus());
  expect(field("Harga")).toHaveValue("Rp\u00a024.000");

  // The save after it sends the price and does not turn the product on.
  await user.click(save());
  await waitFor(() => expect(sent).toHaveLength(2));
  expect(sent[1]).toEqual({ ...coffeeBody, isActive: false, price: 24_000 });
});

test("an archive during a save waits for it and undoes nothing", async () => {
  const { user, sent, changeElsewhere } = await openProduct();
  const saved = { ...milkCoffee, price: 24_000 };
  const { released, release } = hold();
  apiServer.use(
    http.put(
      "/api/items/:itemId",
      async () => {
        await released;
        changeElsewhere(saved);
        return ok(saved);
      },
      { once: true },
    ),
  );
  await retype(user, "Harga", "24000");
  await user.click(save());

  await user.click(button("Arsipkan"));
  const question = screen.getByRole("alertdialog");
  await user.click(within(question).getByRole("button", { name: "Arsipkan" }));
  release();

  expect(
    await screen.findByText(`${milkCoffee.name} diarsipkan`),
  ).toBeInTheDocument();
  expect(sent).toEqual([{ ...coffeeBody, price: 24_000, isActive: false }]);
});

test("an archive that fails says so in the question", async () => {
  const { user } = await openProduct();
  refuse(403, "E-180002");

  await user.click(button("Arsipkan"));
  const question = screen.getByRole("alertdialog");
  await user.click(within(question).getByRole("button", { name: "Arsipkan" }));

  expect(
    await within(question).findByText("Produk belum diarsipkan"),
  ).toBeInTheDocument();
  expect(question).toHaveTextContent("Produk berlaku di semua outlet");
});

test("an archived product comes back with one press", async () => {
  const { user, sent } = await openProduct(matcha);
  expect(screen.getByText("Diarsipkan")).toBeInTheDocument();

  const toggle = button("Aktifkan lagi");
  await user.click(toggle);

  expect(
    await screen.findByText(`${matcha.name} diaktifkan lagi`),
  ).toBeInTheDocument();
  expect(sent).toMatchObject([{ isActive: true, price: matcha.price }]);
  expect(screen.queryByText("Diarsipkan")).not.toBeInTheDocument();
  expect(toggle).toHaveFocus();
  expect(toggle).toHaveTextContent("Arsipkan");
});

test("says why a product cannot come back, and tries again from there", async () => {
  const { user, sent } = await openProduct({
    ...matcha,
    barcode: water.barcode,
  });
  apiServer.use(
    http.put(
      "/api/items/:itemId",
      () => fail(409, "E-210006", { field: "barcode" }),
      { once: true },
    ),
  );

  await user.click(button("Aktifkan lagi"));

  const dialog = await screen.findByRole("alertdialog", {
    name: `Aktifkan ${matcha.name} lagi?`,
  });
  expect(dialog).toHaveTextContent(
    "Produk belum diaktifkanSudah dipakai Aqua 600 ml. Pakai barcode lain.",
  );
  // The page with the barcode is the one below.
  expect(within(dialog).queryByRole("link")).not.toBeInTheDocument();

  await user.click(
    within(dialog).getByRole("button", { name: "Aktifkan lagi" }),
  );
  await screen.findByText(`${matcha.name} diaktifkan lagi`);
  expect(sent).toHaveLength(1);
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

test.each([
  ["an address without a product", `/products/${unknownId}`],
  ["an address that is no id", "/products/kopi"],
])("%s leads back to the list", async (_, url) => {
  const { user, router, asked } = openProducts(url);

  expect(
    await screen.findByRole("heading", { name: "Produk tidak ditemukan" }),
  ).toBeInTheDocument();
  expect(document.title).toBe("Produk tidak ditemukan · Lumio");
  expect(asked).not.toContain("/api/items/kopi");

  await user.click(screen.getByRole("link", { name: "Ke daftar produk" }));
  await waitFor(() => expect(router.state.location.href).toBe("/products"));
});

test("a product stays unknown while the page asks again", async () => {
  const { asked } = openProducts(`/products/${unknownId}`);
  const heading = await screen.findByRole("heading", {
    name: "Produk tidak ditemukan",
  });
  apiServer.use(http.get("/api/items/:itemId", () => delay("infinite")));

  // The person comes back to the tab.
  window.dispatchEvent(new Event("visibilitychange"));

  const address = `/api/items/${unknownId}`;
  await waitFor(() =>
    expect(asked.filter((each) => each === address)).toHaveLength(2),
  );
  expect(heading).toBeInTheDocument();
});

test("an ingredient is no product", async () => {
  const milk = product("50", "Susu UHT", { isIngredient: true, price: null });
  openProducts(`/products/${milk.id}`, { products: [milk] });

  expect(
    await screen.findByRole("heading", { name: "Produk tidak ditemukan" }),
  ).toBeInTheDocument();
});

test("a role without the right to change it only reads", async () => {
  await openProduct(milkCoffee, {
    user: { permissions: without("catalogue.manage") },
  });

  expect(field("Nama produk")).toHaveAttribute("readonly");
  expect(screen.getByText(/^Terakhir diubah/)).toBeInTheDocument();
  for (const name of ["Simpan perubahan", "Arsipkan"]) {
    expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
  }
});

test("a person of some outlets reads, with the reason", async () => {
  await openProduct(milkCoffee, { hasAllOutlets: false });

  expect(
    screen.getByText(
      "Produk berlaku di semua outlet, jadi hanya bisa diubah oleh orang yang mengelola semua outlet.",
    ),
  ).toBeInTheDocument();
  expect(field("Harga")).toHaveAttribute("readonly");
  expect(screen.queryByRole("button", { name: "Arsipkan" })).toBeNull();
});

test("in a business that does not pay the buttons say why", async () => {
  const { user, sent } = await openProduct(milkCoffee, { isReadOnly: true });

  expect(field("Nama produk")).toHaveAttribute("readonly");
  for (const name of ["Simpan perubahan", "Arsipkan"]) {
    expect(button(name)).toHaveAccessibleDescription(
      "Langganan berhenti. Bayar tagihan untuk mengubah data.",
    );
    await user.click(button(name));
  }
  expect(sent).toEqual([]);
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

test("keeps the outlets that the page does not show", async () => {
  const closed = outlet("9", { isActive: false });
  const { user, sent } = await openProduct(
    { ...milkCoffee, unavailableOutletIds: [closed.id] },
    { outlets: [...outlets, closed] },
  );
  expect(
    screen.queryByRole("checkbox", { name: closed.name }),
  ).not.toBeInTheDocument();

  await user.click(box(kemang.name));
  await user.click(save());

  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toMatchObject({
    unavailableOutletIds: [closed.id, kemang.id].sort(),
  });
});

test("one box ticks many outlets", async () => {
  const many = Array.from({ length: 12 }, (_, index) => outlet(`${index + 1}`));
  const { user, sent } = await openProduct(milkCoffee, { outlets: many });
  const all = box("Semua outlet");
  expect(all).toBeChecked();

  await user.click(box(many[2]?.name ?? ""));
  expect(all).not.toBeChecked();
  await user.click(all);
  expect(box(many[2]?.name ?? "")).toBeChecked();
  await user.click(all);
  await user.click(save());

  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toMatchObject({
    unavailableOutletIds: many.map(({ id }) => id).sort(),
  });
});

test("the outlets can be asked for again without losing input", async () => {
  const page = openProducts(`/products/${milkCoffee.id}`);
  apiServer.use(http.get("/api/outlets", () => fail(403, "E-110011")));
  await screen.findByRole("textbox", { name: "Nama produk" });
  await retype(page.user, "Harga", "24000");
  const card = within(screen.getByRole("region", { name: "Dijual di" }));
  expect(
    await card.findByText("Daftar outlet belum bisa dibuka"),
  ).toBeInTheDocument();

  apiServer.use(
    http.get("/api/outlets", () => ok(outlets, { total: outlets.length })),
  );
  await page.user.click(card.getByRole("button", { name: "Coba lagi" }));

  expect(
    await card.findByRole("checkbox", { name: kemang.name }),
  ).toBeInTheDocument();
  expect(field("Harga")).toHaveValue("Rp\u00a024.000");
});

test("a product that cannot be read can be asked for again", async () => {
  const { user } = openProducts(`/products/${milkCoffee.id}`);
  apiServer.use(
    http.get("/api/items/:itemId", () => fail(403, "E-110011"), {
      once: true,
    }),
  );

  expect(
    await screen.findByRole("heading", {
      name: "Produk ini belum bisa dibuka",
    }),
  ).toBeInTheDocument();
  expect(title()).toHaveTextContent("Produk");
  await user.click(button("Coba lagi"));

  expect(
    await screen.findByRole("textbox", { name: "Nama produk" }),
  ).toHaveValue(milkCoffee.name);
  expect(title()).toHaveFocus();
});

test("opens at the price when the person came to change it", async () => {
  const { user } = openProducts("/products");
  await pickAction(user, milkCoffee.name, "Ubah harga");

  await waitFor(() => expect(field("Harga")).toHaveFocus());
});
