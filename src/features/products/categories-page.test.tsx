import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { textOf } from "../../testing/open-home.tsx";
import { openProducts } from "../../testing/open-products.ts";
import { categories, coffee, product } from "../../testing/products.ts";

/** The texts of the rows, once the first one is there. */
async function findRows() {
  const names = await screen.findAllByRole("rowheader");
  return names.map((name) =>
    [...(name.parentElement?.children ?? [])].map(textOf),
  );
}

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

test("somebody of some outlets learns why the categories cannot be changed", async () => {
  openProducts("/products/categories", { hasAllOutlets: false });

  expect(
    await screen.findByText(
      "Kategori berlaku di semua outlet, jadi hanya bisa diubah oleh orang yang mengelola semua outlet.",
    ),
  ).toBeInTheDocument();
});
