import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http } from "msw";
import { expect, test } from "vitest";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import {
  findRows,
  openProducts,
  pickAction,
} from "../../testing/open-products.ts";
import { without } from "../../testing/permissions.ts";
import {
  bottled,
  coffee,
  listProducts,
  matcha,
  milkCoffee,
  product,
  products,
  seasonal,
  water,
} from "../../testing/products.ts";

const hundreds = Array.from({ length: 312 }, (_, index) =>
  product(`x${index}`, `Produk ${index + 1}`),
);

const lists = (asked: string[]) =>
  asked.filter((address) => address.startsWith("/api/items?"));

async function openMenu(user: UserEvent, name: string) {
  await user.click(
    await screen.findByRole("button", { name: `Aksi untuk ${name}` }),
  );
}

const findTable = () => screen.findByRole("table", { name: "Produk" });
const queryNames = () =>
  screen.queryAllByRole("rowheader").map(({ textContent }) => textContent);

test("shows the products as the till sells them", async () => {
  const { asked, untilIdle } = openProducts("/products");
  await findRows();
  await untilIdle();

  expect(await findRows()).toEqual([
    [
      "Es Kopi Susu Gula Aren2 grup pilihan",
      "Kopi",
      "Rp 22.000",
      "Semua outlet",
      "Aktif",
    ],
    ["Americano2 grup pilihan", "Kopi", "Rp 18.000", "Semua outlet", "Aktif"],
    [
      "Croissant Cokelat Almond dengan Taburan Gula Halus",
      "Roti & kue",
      "Rp 28.000",
      "2 dari 3 outlet",
      "Aktif",
    ],
    [
      "Nasi Goreng Kampung Telur Mata Sapi1 grup pilihan",
      "Makanan",
      "Rp 32.000",
      "Kopi Senja · Kemang saja",
      "Aktif",
    ],
    [
      "Aqua 600 mlBarcode 8886008101053",
      "Minuman kemasan",
      "Rp 6.000",
      "Semua outlet",
      "Aktif",
    ],
    [
      "Teh Botol Sosro 450 mlBarcode 8996001600146",
      "Minuman kemasan",
      "Rp 8.000",
      "Semua outlet",
      "Aktif",
    ],
    [
      "Matcha Latte Musim Hujan2 grup pilihan",
      "Tanpa kategori",
      "Rp 26.000",
      "Semua outlet",
      "Diarsipkan",
    ],
  ]);
  expect(screen.getByText("7 produk")).toBeInTheDocument();
  expect(document.title).toBe("Produk · Lumio");
  expect(lists(asked)).toEqual([
    "/api/items?isIngredient=false&sort=name&page=1&pageSize=50",
  ]);
});

test("asks the API for what stands in the address", async () => {
  const { asked, untilIdle } = openProducts(
    `/products?search=8886008101053&categoryId=${bottled.id}&status=active`,
  );
  await findRows();
  await untilIdle();

  expect(queryNames()).toEqual(["Aqua 600 mlBarcode 8886008101053"]);
  expect(screen.getByRole("searchbox")).toHaveValue("8886008101053");
  expect(
    screen.getByRole("button", { name: /Minuman kemasan Kategori/ }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: /Aktif Status/ }),
  ).toBeInTheDocument();
  expect(lists(asked)).toEqual([
    `/api/items?isIngredient=false&search=8886008101053&categoryId=${bottled.id}&isActive=true&sort=name&page=1&pageSize=50`,
  ]);
});

test("a filter goes to the address and starts at the first page", async () => {
  const { user, router, asked, untilIdle } = openProducts("/products?page=3", {
    products: [...hundreds, matcha],
  });
  await findRows();

  await user.click(screen.getByRole("button", { name: /Semua status/ }));
  await user.click(await screen.findByRole("option", { name: "Diarsipkan" }));
  await waitFor(() =>
    expect(router.state.location.search).toEqual({ status: "archived" }),
  );
  await untilIdle();

  expect(queryNames()).toEqual(["Matcha Latte Musim Hujan2 grup pilihan"]);
  expect(lists(asked).at(-1)).toBe(
    "/api/items?isIngredient=false&isActive=false&sort=name&page=1&pageSize=50",
  );
});

test("a filter with many pages also starts at the first", async () => {
  const { user, router } = openProducts("/products?page=3", {
    products: hundreds,
  });
  await findRows();

  await user.click(screen.getByRole("button", { name: /Semua status/ }));
  await user.click(await screen.findByRole("option", { name: "Aktif" }));

  await waitFor(() =>
    expect(router.state.location.search).toEqual({ status: "active" }),
  );
});

test("archived categories can be picked and say so", async () => {
  const { user, router } = openProducts("/products", {
    products: [product("20", "Kue Nastar", { categoryId: seasonal.id })],
  });
  await findRows();

  await user.click(screen.getByRole("button", { name: /Semua kategori/ }));
  const options = await screen.findAllByRole("option");
  expect(options.map(({ textContent }) => textContent)).toEqual([
    "Semua kategori",
    "Kopi",
    "Teh & non-kopi",
    "Makanan",
    "Roti & kue",
    "Minuman kemasan",
    "Menu Lebaran (diarsipkan)",
  ]);
  await user.click(options[6]);

  await waitFor(() =>
    expect(router.state.location.search).toEqual({ categoryId: seasonal.id }),
  );
});

test("the pager asks for one page of hundreds of products", async () => {
  const { user, router, asked } = openProducts("/products?page=6", {
    products: hundreds,
  });
  await findRows();
  expect(
    screen.getByText("Menampilkan 251–300 dari 312 produk"),
  ).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Halaman berikutnya" }));
  await screen.findByText("Menampilkan 301–312 dari 312 produk");
  await screen.findByRole("rowheader", { name: "Produk 312" });

  expect(queryNames()).toHaveLength(12);
  expect(router.state.location.search).toEqual({ page: 7 });
  expect(lists(asked).at(-1)).toBe(
    "/api/items?isIngredient=false&sort=name&page=7&pageSize=50",
  );
});

test("a page after the last one leads to the last one", async () => {
  const { router } = openProducts("/products?page=40", { products: hundreds });

  expect(
    await screen.findByRole("rowheader", { name: "Produk 312" }),
  ).toBeInTheDocument();
  expect(router.state.location.search).toEqual({ page: 7 });
  expect(screen.queryByText("Produk tidak ditemukan")).not.toBeInTheDocument();
});

test("the rows stay until the next ones are there", async () => {
  const { user } = openProducts("/products");
  await findRows();
  const { released, release } = hold();
  apiServer.use(
    http.get("/api/items", async () => {
      await released;
      return ok([matcha], { total: 1 });
    }),
  );

  await user.type(screen.getByRole("searchbox"), "matcha{Enter}");
  await waitFor(async () =>
    expect(await findTable()).toHaveAttribute("aria-busy", "true"),
  );
  expect(queryNames()).toHaveLength(products.length);
  release();

  await waitFor(() => expect(queryNames()).toHaveLength(1));
  expect(await findTable()).toHaveAttribute("aria-busy", "false");
});

test("a search without a result says what was searched for", async () => {
  const { user, router } = openProducts("/products?search=kopi+pandan");

  expect(
    await screen.findByRole("heading", { name: "Produk tidak ditemukan" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "Tidak ada produk dengan nama atau barcode “kopi pandan”. Coba kata lain.",
    ),
  ).toBeInTheDocument();
  expect(screen.getByText("0 produk")).toBeInTheDocument();
  const table = within(await findTable());
  await user.click(table.getByRole("button", { name: "Hapus pencarian" }));

  await waitFor(() => expect(queryNames()).toHaveLength(products.length));
  expect(router.state.location.search).toEqual({});
  expect(screen.getByRole("searchbox")).toHaveValue("");
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});

test.each([
  `?categoryId=${coffee.id}&status=archived`,
  "?search=es&status=archived",
])("%s without a result takes all filters off at once", async (search) => {
  const { user, router } = openProducts(`/products${search}`);

  expect(
    await screen.findByText("Tidak ada produk dengan filter ini."),
  ).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Hapus filter" }));

  await waitFor(() => expect(queryNames()).toHaveLength(products.length));
  expect(router.state.location.search).toEqual({});
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});

test("says nothing about a search before its answer", async () => {
  const { user } = openProducts("/products?search=pandan");
  await screen.findByText(/“pandan”/);
  const { released, release } = hold();
  apiServer.use(
    http.get("/api/items", async ({ request }) => {
      await released;
      const { result, meta } = listProducts(products, new URL(request.url));
      return ok(result, meta);
    }),
  );

  await user.type(screen.getByRole("searchbox"), " wangi{Enter}");
  await waitFor(() =>
    expect(screen.queryByText("Produk tidak ditemukan")).toBeNull(),
  );
  expect(screen.queryByText("0 produk")).not.toBeInTheDocument();
  release();

  expect(await screen.findByText(/“pandan wangi”/)).toBeInTheDocument();
});

test("a business without products learns how to start", async () => {
  const { user, router } = openProducts("/products", { products: [] });

  const card = await screen.findByRole("region", {
    name: "Tambahkan produk pertamamu",
  });
  expect(
    within(card)
      .getAllByRole("listitem")
      .map(({ textContent }) => textContent),
  ).toEqual([
    "1Buat kategoriJadi tab di kasir, misalnya Kopi atau Makanan.",
    "2Tambah produkNama, harga, dan foto. Barcode untuk barang kemasan.",
    "3Pasang grup pilihanUntuk ukuran, suhu, atau level gula.",
  ]);
  // No list, nothing to filter, and one button for each way to add.
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
  expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Tambah produk" })).toHaveAttribute(
    "href",
    "/products/new",
  );
  expect(screen.getByRole("link", { name: "Impor produk" })).toHaveAttribute(
    "href",
    "/products/import",
  );

  await user.click(screen.getByRole("link", { name: "Buat kategori dulu" }));
  await waitFor(() =>
    expect(router.state.location.href).toBe("/products/categories"),
  );
});

test("a role that only reads finds no products and nothing to filter", async () => {
  openProducts("/products", {
    products: [],
    user: { permissions: without("catalogue.manage") },
  });

  expect(
    await screen.findByRole("heading", { name: "Belum ada produk" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
  expect(screen.queryByText("0 produk")).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Tambah produk" })).toBeNull();
});

test("an archived product is no reason to start from the beginning", async () => {
  openProducts("/products", { products: [matcha] });

  expect(await findRows()).toHaveLength(1);
  expect(screen.queryByText("Tambahkan produk pertamamu")).toBeNull();
});

test("a row leads to its product, and Back to the list as it was", async () => {
  const { user, router } = openProducts("/products?status=active");

  await user.click(await screen.findByRole("link", { name: milkCoffee.name }));
  await screen.findByRole("heading", { level: 1, name: milkCoffee.name });
  expect(router.state.location.href).toBe(`/products/${milkCoffee.id}`);

  await user.click(
    within(screen.getByRole("main")).getByRole("link", { name: "Produk" }),
  );
  await findRows();
  expect(router.state.location.href).toBe("/products?status=active");
});

test("a product is archived from its row after a question", async () => {
  const { user, sent } = openProducts("/products?status=active");

  await openMenu(user, water.name);
  expect(
    screen.getAllByRole("menuitem").map(({ textContent }) => textContent),
  ).toEqual(["Ubah produk", "Ubah harga", "Arsipkan"]);
  await user.click(screen.getByRole("menuitem", { name: "Arsipkan" }));
  const question = await screen.findByRole("alertdialog", {
    name: "Arsipkan Aqua 600 ml?",
  });
  expect(question).toHaveTextContent(
    "Produk hilang dari kasir setelah tablet sinkron. Riwayat penjualan dan laporan tetap ada, dan kamu bisa mengaktifkannya lagi.",
  );
  await user.click(within(question).getByRole("button", { name: "Arsipkan" }));

  expect(await screen.findByText("Aqua 600 ml diarsipkan")).toBeInTheDocument();
  expect(sent).toMatchObject([
    { isActive: false, barcode: water.barcode, price: water.price },
  ]);
  // Its row went away, and the button that asked with it.
  await waitFor(() =>
    expect(screen.queryByRole("rowheader", { name: /Aqua/ })).toBeNull(),
  );
  await waitFor(() =>
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus(),
  );
});

test("an archived product comes back from its row", async () => {
  const { user, sent } = openProducts("/products?status=archived");

  await pickAction(user, matcha.name, "Aktifkan lagi");

  expect(
    await screen.findByText(`${matcha.name} diaktifkan lagi`),
  ).toBeInTheDocument();
  expect(sent).toMatchObject([{ isActive: true }]);
  await waitFor(() => expect(queryNames()).toEqual([]));
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});

test("a row whose product cannot come back leads to what is in the way", async () => {
  const { user, router } = openProducts("/products");
  apiServer.use(
    http.put("/api/items/:itemId", () =>
      fail(409, "E-210005", { field: "categoryId" }),
    ),
  );

  await pickAction(user, matcha.name, "Aktifkan lagi");
  const dialog = await screen.findByRole("alertdialog", {
    name: `Aktifkan ${matcha.name} lagi?`,
  });
  expect(dialog).toHaveTextContent(
    "Produk belum diaktifkanKategori ini diarsipkan. Pilih kategori lain.",
  );
  await user.click(within(dialog).getByRole("link", { name: "Ubah produk" }));

  await waitFor(() =>
    expect(router.state.location.pathname).toBe(`/products/${matcha.id}`),
  );
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

test("in a business that does not pay the actions say why", async () => {
  const { user, router, sent } = openProducts("/products", {
    isReadOnly: true,
  });
  const reason = "Langganan berhenti. Bayar tagihan untuk mengubah data.";
  await findRows();
  for (const name of ["Impor produk", "Tambah produk"]) {
    const add = screen.getByRole("button", { name });
    expect(add).toHaveAccessibleDescription(reason);
    await user.click(add);
  }

  await openMenu(user, water.name);
  for (const name of ["Ubah produk", "Ubah harga", "Arsipkan"]) {
    const item = screen.getByRole("menuitem", { name: new RegExp(`^${name}`) });
    expect(item).toHaveTextContent(reason);
    expect(item).toHaveAttribute("aria-disabled", "true");
  }
  expect(router.state.location.pathname).toBe("/products");
  await user.click(screen.getByRole("menuitem", { name: "Lihat detail" }));

  await waitFor(() =>
    expect(router.state.location.pathname).toBe(`/products/${water.id}`),
  );
  expect(sent).toEqual([]);
});

test("a list that failed can be asked for again", async () => {
  const { user } = openProducts("/products");
  apiServer.use(http.get("/api/items", () => fail(403, "E-110011")));

  expect(
    await screen.findByRole("heading", {
      name: "Daftar produk belum bisa dibuka",
    }),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Kategori" })).toBeInTheDocument();
  apiServer.use(http.get("/api/items", () => ok([water], { total: 1 })));
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  expect(
    await screen.findByRole("rowheader", { name: /Aqua/ }),
  ).toBeInTheDocument();
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});

test("a role without outlets.view gets no column for them and asks for none", async () => {
  const { asked, untilIdle } = openProducts("/products", {
    user: { permissions: ["catalogue.view"] },
  });
  await findRows();
  await untilIdle();

  expect(
    screen.getAllByRole("columnheader").map(({ textContent }) => textContent),
  ).toEqual(["Produk", "Kategori", "Harga", "Status"]);
  expect(asked.filter((address) => address.includes("/outlets"))).toEqual([]);
});

test("names that cannot be read leave a dash", async () => {
  openProducts("/products", { products: [milkCoffee] });
  apiServer.use(
    http.get("/api/categories", () => fail(403, "E-110011")),
    http.get("/api/outlets", () => fail(403, "E-110011")),
  );

  await waitFor(async () =>
    expect(await findRows()).toEqual([
      ["Es Kopi Susu Gula Aren2 grup pilihan", "–", "Rp 22.000", "–", "Aktif"],
    ]),
  );
});

test("somebody of some outlets learns why the products cannot be changed", async () => {
  openProducts("/products", { hasAllOutlets: false });

  expect(
    await screen.findByText(
      "Produk berlaku di semua outlet, jadi hanya bisa diubah oleh orang yang mengelola semua outlet.",
    ),
  ).toBeInTheDocument();
  expect(await findRows()).toHaveLength(products.length);
  expect(screen.queryByRole("button", { name: /^Aksi untuk/ })).toBeNull();
  expect(screen.queryByRole("link", { name: "Tambah produk" })).toBeNull();
});

test("a role that only reads has no actions and hears nothing about outlets", async () => {
  const { untilIdle } = openProducts("/products", {
    hasAllOutlets: false,
    user: { permissions: ["catalogue.view", "outlets.view", "staff.view"] },
  });
  await findRows();
  await untilIdle();

  expect(
    screen.getByText(
      "Produk yang dijual kasir. Perubahan sampai ke tablet saat sinkron.",
    ),
  ).toBeInTheDocument();
  expect(screen.queryByRole("columnheader", { name: "Aksi" })).toBeNull();
  expect(
    screen.queryByRole("link", { name: /^(Impor|Tambah) produk$/ }),
  ).toBeNull();
});

test("a role without catalogue.view does not get to the products", async () => {
  const { asked, untilIdle } = openProducts("/products", {
    user: { permissions: ["outlets.view"] },
  });

  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke Produk",
    }),
  ).toBeInTheDocument();
  await untilIdle();
  expect(
    screen.queryByRole("link", { name: "Produk" }),
  ).not.toBeInTheDocument();
  expect(lists(asked)).toEqual([]);
});
