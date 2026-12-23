import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import {
  findRows,
  openProducts,
  pickAction,
} from "../../testing/open-products.ts";
import { without } from "../../testing/permissions.ts";
import {
  categories,
  coffee,
  product,
  seasonal,
  tea,
} from "../../testing/products.ts";

const url = "/products/categories";

const title = () => screen.getByRole("heading", { level: 1 });
const button = (name: string) => screen.getByRole("button", { name });

test("shows the categories in the order of the till", async () => {
  const { asked, untilIdle } = openProducts("/products/categories");
  await findRows();
  await untilIdle();

  expect(await findRows()).toEqual([
    ["Kopi", "2", "Aktif"],
    ["Teh & non-kopi", "0", "Aktif"],
    ["Makanan", "1", "Aktif"],
    ["Roti & kue", "1", "Aktif"],
    ["Minuman kemasan", "2", "Aktif"],
    ["Menu Lebaran", "0", "Diarsipkan"],
  ]);
  expect(screen.getByRole("table", { name: "Kategori" })).toBeInTheDocument();
  expect(screen.getByText("6 kategori")).toBeInTheDocument();
  expect(document.title).toBe("Kategori · Lumio");
  expect(asked).toContain(
    "/api/items?isIngredient=false&isActive=true&sort=createdAt&page=1&pageSize=200",
  );
});

test("the tabs lead from one part to the other", async () => {
  const findTab = async (name: string) => {
    const tabs = await screen.findByRole("navigation", {
      name: "Bagian produk",
    });
    return within(tabs).getByRole("link", { name });
  };
  const { user, router } = openProducts("/products?status=active");

  await user.click(await findTab("Kategori"));
  expect(await screen.findByRole("rowheader", { name: "Kopi" })).toBeVisible();
  expect(router.state.location.href).toBe("/products/categories");
  expect(await findTab("Kategori")).toHaveAttribute("aria-current", "page");
  expect(await findTab("Produk")).not.toHaveAttribute("aria-current");
});

test("the filter for the status asks the API for nothing", async () => {
  const { user, router, asked, untilIdle } = openProducts(
    "/products/categories",
  );
  await findRows();
  await untilIdle();
  asked.length = 0;

  await user.click(screen.getByRole("button", { name: /Semua status/ }));
  await user.click(await screen.findByRole("option", { name: "Diarsipkan" }));

  await waitFor(async () =>
    expect(await findRows()).toEqual([["Menu Lebaran", "0", "Diarsipkan"]]),
  );
  expect(screen.getByText("1 kategori")).toBeInTheDocument();
  expect(router.state.location.search).toEqual({ status: "archived" });
  expect(asked).toEqual([]);
});

test("a filter without a result can be taken off", async () => {
  const { user, router } = openProducts(
    "/products/categories?status=archived",
    { categories: [coffee] },
  );

  expect(
    await screen.findByRole("heading", { name: "Kategori tidak ditemukan" }),
  ).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Hapus filter" }));

  expect(await screen.findByRole("rowheader", { name: "Kopi" })).toBeVisible();
  expect(router.state.location.search).toEqual({});
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});

test("a business without categories learns what they are for", async () => {
  openProducts("/products/categories", { categories: [], products: [] });

  expect(
    await screen.findByRole("heading", { name: "Belum ada kategori" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "Kategori jadi tab di kasir, misalnya Kopi, Makanan, atau Minuman kemasan. Produk tanpa kategori tetap bisa dijual.",
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("columnheader", { name: "Produk aktif" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /Semua status/ }),
  ).not.toBeInTheDocument();
});

test("counts the products of all pages", async () => {
  openProducts("/products/categories", {
    categories: [coffee],
    products: Array.from({ length: 430 }, (_, index) =>
      product(`x${index}`, `Kopi ${index}`, { categoryId: coffee.id }),
    ),
  });

  await waitFor(async () =>
    expect(await findRows()).toEqual([["Kopi", "430", "Aktif"]]),
  );
});

test("does not count more products than it reads", async () => {
  const { asked, untilIdle } = openProducts("/products/categories");
  apiServer.use(http.get("/api/items", () => ok([], { page: 1, total: 1001 })));
  await findRows();
  await untilIdle();

  expect(await findRows()).toContainEqual(["Kopi", "–", "Aktif"]);
  expect(
    asked.filter((address) => address.startsWith("/api/items")),
  ).toHaveLength(1);
});

test("the categories stay when the products cannot be counted", async () => {
  openProducts("/products/categories", { categories: [coffee] });
  apiServer.use(http.get("/api/items", () => fail(403, "E-110011")));

  await waitFor(async () =>
    expect(await findRows()).toEqual([["Kopi", "–", "Aktif"]]),
  );
});

test("a list that failed can be asked for again", async () => {
  const { user } = openProducts("/products/categories");
  apiServer.use(http.get("/api/categories", () => fail(403, "E-110011")));

  expect(
    await screen.findByRole("heading", {
      name: "Daftar kategori belum bisa dibuka",
    }),
  ).toBeInTheDocument();
  apiServer.use(
    http.get("/api/categories", () =>
      ok(categories, { total: categories.length }),
    ),
  );
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  expect(await screen.findByRole("rowheader", { name: "Kopi" })).toBeVisible();
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});

test("a category without active products is archived after a question", async () => {
  const { user, sent } = openProducts(url);

  await pickAction(user, tea.name, "Arsipkan");
  const question = screen.getByRole("alertdialog", {
    name: "Arsipkan Teh & non-kopi?",
  });
  expect(question).toHaveTextContent(
    "Tab ini hilang dari kasir setelah tablet sinkron. Kamu bisa mengaktifkannya lagi.",
  );
  await user.click(within(question).getByRole("button", { name: "Arsipkan" }));

  expect(
    await screen.findByText("Teh & non-kopi diarsipkan"),
  ).toBeInTheDocument();
  expect(sent).toEqual([
    { name: tea.name, sortOrder: tea.sortOrder, isActive: false },
  ]);
  await waitFor(() => expect(title()).toHaveFocus());
});

test("a category with active products says what to do first", async () => {
  const { user, router, sent } = openProducts(url);
  // Its number has to be there.
  await waitFor(async () =>
    expect(await findRows()).toContainEqual(["Kopi", "2", "Aktif"]),
  );

  await pickAction(user, coffee.name, "Arsipkan");
  const dialog = screen.getByRole("dialog", {
    name: "Kopi masih punya 2 produk aktif",
  });
  expect(dialog).toHaveTextContent(
    "Pindahkan produknya ke kategori lain atau arsipkan dulu. Setelah itu kategori ini bisa diarsipkan.",
  );
  await user.click(within(dialog).getByRole("link", { name: "Lihat produk" }));

  await waitFor(() =>
    expect(router.state.location.search).toEqual({
      categoryId: coffee.id,
      status: "active",
    }),
  );
  expect(sent).toEqual([]);
});

test.each([
  ["Kopi masih punya 2 produk aktif", undefined],
  ["Kopi masih punya produk aktif", () => fail(403, "E-110011")],
])("a refused archive becomes: %s", async (name, answer) => {
  const { user, untilIdle } = openProducts(url, { categories: [coffee] });
  // The list knows of no product yet.
  apiServer.use(
    http.get("/api/items", () => ok([], { total: 0 }), { once: true }),
  );
  await findRows();
  await untilIdle();
  if (answer) apiServer.use(http.get("/api/items", answer));
  apiServer.use(
    http.put("/api/categories/:categoryId", () =>
      fail(409, "E-210005", { field: "isActive" }),
    ),
  );

  await pickAction(user, coffee.name, "Arsipkan");
  await user.click(
    within(screen.getByRole("alertdialog")).getByRole("button", {
      name: "Arsipkan",
    }),
  );

  const dialog = await screen.findByRole("dialog", { name });
  await user.click(within(dialog).getByRole("button", { name: "Tutup" }));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  await waitFor(() => expect(button("Aksi untuk Kopi")).toHaveFocus());
});

test("an archived category comes back with one press", async () => {
  const { user, sent } = openProducts(url);

  await pickAction(user, seasonal.name, "Aktifkan lagi");

  expect(
    await screen.findByText("Menu Lebaran diaktifkan lagi"),
  ).toBeInTheDocument();
  await waitFor(() => expect(button("Aksi untuk Menu Lebaran")).toHaveFocus());
  expect(sent).toEqual([
    { name: seasonal.name, sortOrder: seasonal.sortOrder, isActive: true },
  ]);
});

test("the focus goes to the title when the row of a category goes away", async () => {
  const { user } = openProducts(`${url}?status=archived`);

  await pickAction(user, seasonal.name, "Aktifkan lagi");

  expect(
    await screen.findByRole("heading", { name: "Kategori tidak ditemukan" }),
  ).toBeInTheDocument();
  expect(title()).toHaveFocus();
});

test("the menu leads to the products of a category", async () => {
  const { user, router } = openProducts(url);

  await pickAction(user, coffee.name, "Lihat produk");

  await waitFor(() =>
    expect(router.state.location.href).toBe(
      `/products?categoryId=${coffee.id}`,
    ),
  );
});

test.each([
  [
    "a role that only reads",
    { user: { permissions: without("catalogue.manage") } },
  ],
  ["somebody of some outlets", { hasAllOutlets: false }],
])("%s can look at the products and change nothing", async (_, options) => {
  const { user, untilIdle } = openProducts(url, options);
  await findRows();
  await untilIdle();

  await user.click(button("Aksi untuk Kopi"));

  expect(
    screen.getAllByRole("menuitem").map(({ textContent }) => textContent),
  ).toEqual(["Lihat produk"]);
});

test("in a business that does not pay the actions say why", async () => {
  const { user } = openProducts(url, { isReadOnly: true });
  const reason = "Langganan berhenti. Bayar tagihan untuk mengubah data.";
  await findRows();

  await user.click(button("Aksi untuk Kopi"));

  expect(screen.getByRole("menuitem", { name: /^Arsipkan/ })).toHaveTextContent(
    reason,
  );
  expect(
    screen.getByRole("menuitem", { name: "Lihat produk" }),
  ).toHaveAttribute("href", `/products?categoryId=${coffee.id}`);
});

test("somebody of some outlets learns why the categories cannot be changed", async () => {
  openProducts("/products/categories", { hasAllOutlets: false });

  expect(
    await screen.findByText(
      "Kategori berlaku di semua outlet, jadi hanya bisa diubah oleh orang yang mengelola semua outlet.",
    ),
  ).toBeInTheDocument();
});
