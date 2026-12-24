import { act, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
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
  bakery,
  categories,
  category,
  coffee,
  food,
  product,
  seasonal,
  tea,
} from "../../testing/products.ts";
import { session } from "../../testing/session.ts";

const url = "/products/categories";
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const title = () => screen.getByRole("heading", { level: 1 });
const button = (name: string) => screen.getByRole("button", { name });
const nameField = () => screen.getByRole("textbox", { name: "Nama kategori" });
const names = () =>
  screen.getAllByRole("rowheader").map((header) => header.textContent);
const hint =
  "Naikkan atau turunkan baris untuk mengubah urutan tab kategori di kasir.";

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
  // One, in the card and not beside the title.
  expect(
    within(screen.getByRole("table")).getByRole("button", {
      name: "Tambah kategori",
    }),
  ).toBeInTheDocument();
  expect(button("Tambah kategori")).toBeInTheDocument();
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

test("a category moves at once, and the till gets the new order", async () => {
  const { user, sent, untilIdle } = openProducts(url);
  await findRows();

  await user.click(button("Turunkan Kopi"));

  const newOrder = [
    "Teh & non-kopi",
    "Kopi",
    "Makanan",
    "Roti & kue",
    "Minuman kemasan",
    "Menu Lebaran",
  ];
  expect(names()).toEqual(newOrder);
  expect(button("Turunkan Kopi")).toHaveFocus();
  expect(
    screen.getByRole("img", { name: "Kopi sekarang urutan 2 dari 6." }),
  ).toBeInTheDocument();
  await waitFor(() =>
    expect(sent).toEqual([
      { name: "Teh & non-kopi", sortOrder: 0, isActive: true },
      { name: "Kopi", sortOrder: 1, isActive: true },
    ]),
  );
  await untilIdle();
  expect(names()).toEqual(newOrder);
});

test("a new order leaves alone what somebody else has changed", async () => {
  // Those with the same place stand by name.
  const seen = [coffee, food, tea].map((each) => ({ ...each, sortOrder: 4 }));
  const { user, sent } = openProducts(url, {
    categories: [
      ...seen.map((each) =>
        each.id === food.id ? { ...each, name: "Makanan berat" } : each,
      ),
      { ...bakery, sortOrder: 9 },
    ],
  });
  apiServer.use(
    http.get("/api/categories", () => ok(seen, { total: 3 }), { once: true }),
  );
  await findRows();

  await user.click(button("Naikkan Makanan"));

  await waitFor(() =>
    expect(sent).toEqual([
      { name: "Makanan berat", sortOrder: 0, isActive: true },
      { name: "Kopi", sortOrder: 1, isActive: true },
      { name: "Teh & non-kopi", sortOrder: 2, isActive: true },
      { name: "Roti & kue", sortOrder: 3, isActive: true },
    ]),
  );
});

test("quick presses store the last order only", async () => {
  const { user, sent, untilIdle } = openProducts(url, {
    categories: [coffee, tea, food, bakery],
  });
  await findRows();
  const { released, release } = hold();
  apiServer.use(
    http.put("/api/categories/:categoryId", () => released, { once: true }),
  );

  for (const _ of [1, 2, 3]) await user.click(button("Turunkan Kopi"));
  const newOrder = ["Teh & non-kopi", "Makanan", "Roti & kue", "Kopi"];
  expect(names()).toEqual(newOrder);
  // At the end of the list the other button is off.
  expect(button("Naikkan Kopi")).toHaveFocus();
  release();

  await waitFor(() => expect(sent.at(-1)).toMatchObject({ sortOrder: 3 }));
  await untilIdle();
  expect(names()).toEqual(newOrder);
  // Not the second place, which it passed.
  expect(sent.filter((body) => "name" in body && body.name === "Kopi")).toEqual(
    [
      { name: "Kopi", sortOrder: 1, isActive: true },
      { name: "Kopi", sortOrder: 3, isActive: true },
    ],
  );
});

test("an order that was not stored goes back and says so", async () => {
  const { user, sent, untilIdle } = openProducts(url, {
    categories: [coffee, tea],
  });
  await findRows();
  apiServer.use(
    http.put("/api/categories/:categoryId", () => fail(403, "E-180002"), {
      once: true,
    }),
  );

  await user.click(button("Turunkan Kopi"));

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Urutan belum tersimpan semua");
  expect(alert).toHaveTextContent("Kategori berlaku di semua outlet");
  expect(names()).toEqual(["Kopi", "Teh & non-kopi"]);

  await user.click(button("Turunkan Kopi"));
  expect(alert).not.toBeInTheDocument();
  await waitFor(() => expect(sent).toHaveLength(2));
  await untilIdle();
  expect(names()).toEqual(["Teh & non-kopi", "Kopi"]);
});

test("a filter hides the buttons for the order", async () => {
  openProducts("/products/categories?status=active");

  expect(await findRows()).toHaveLength(5);
  expect(
    screen.queryByRole("button", { name: /^(Naikkan|Turunkan)/ }),
  ).not.toBeInTheDocument();
  expect(screen.queryByText(hint)).not.toBeInTheDocument();
});

test("adds a category as the last tab of the till", async () => {
  const { user, sent } = openProducts(url);
  await findRows();

  await user.click(button("Tambah kategori"));
  const dialog = screen.getByRole("dialog", { name: "Tambah kategori" });
  await waitFor(() => expect(nameField()).toHaveFocus());
  expect(nameField()).toHaveAccessibleDescription(
    "Jadi tab baru di kasir, paling akhir. Maks. 60 karakter.",
  );
  await user.keyboard("  Menu Natal {Enter}");

  expect(await screen.findByText("Kategori disimpan")).toBeInTheDocument();
  expect(sent).toEqual([
    {
      id: expect.stringMatching(uuid) as string,
      name: "Menu Natal",
      // After the archived one, which has 5.
      sortOrder: 6,
      isActive: true,
    },
  ]);
  expect(dialog).not.toBeInTheDocument();
  expect(
    await screen.findByRole("rowheader", { name: "Menu Natal" }),
  ).toBeInTheDocument();
  await waitFor(() => expect(title()).toHaveFocus());
});

test("a new category takes off the filter that could hide it", async () => {
  const { user, router } = openProducts(`${url}?status=archived`);
  await screen.findByRole("rowheader", { name: seasonal.name });

  await user.click(button("Tambah kategori"));
  await user.type(nameField(), "Menu Natal{Enter}");

  expect(
    await screen.findByRole("rowheader", { name: "Menu Natal" }),
  ).toBeInTheDocument();
  expect(names()).toHaveLength(categories.length + 1);
  expect(router.state.location.search).toEqual({});
  await waitFor(() => expect(title()).toHaveFocus());
});

test("a late answer does not move a person who has left", async () => {
  const answer = hold();
  const { user, router, untilIdle } = openProducts("/products");
  apiServer.use(
    http.post("/api/categories", () => answer.released.then(() => undefined)),
  );
  await act(() => router.navigate({ to: url, search: { status: "archived" } }));
  await user.click(
    await screen.findByRole("button", { name: "Tambah kategori" }),
  );
  await user.type(nameField(), "Menu Natal{Enter}");

  act(() => router.history.back());
  await screen.findByRole("rowheader", { name: /^Americano/ });
  answer.release();

  await screen.findByText("Kategori disimpan");
  await untilIdle();
  expect(router.state.location.pathname).toBe("/products");
});

test("the first category takes the first place", async () => {
  const { user, sent } = openProducts(url, { categories: [], products: [] });

  await screen.findByRole("heading", { name: "Belum ada kategori" });
  await user.click(button("Tambah kategori"));
  await user.type(nameField(), "Kopi{Enter}");

  await waitFor(() => expect(sent).toMatchObject([{ sortOrder: 0 }]));
  expect(await screen.findByRole("rowheader", { name: "Kopi" })).toBeVisible();
  await waitFor(() => expect(title()).toHaveFocus());
});

test("a lost answer never makes a second category", async () => {
  const { user, sent } = openProducts(url);
  await findRows();
  const tried: unknown[] = [];
  apiServer.use(
    http.post(
      "/api/categories",
      async ({ request }) => {
        tried.push(await request.json());
        return HttpResponse.error();
      },
      { once: true },
    ),
    // The category is there, although nobody could say so.
    http.get("/api/categories", () => {
      const lost = category("06", "Menu Natal");
      return ok([...categories, lost], { total: categories.length + 1 });
    }),
  );

  await user.click(button("Tambah kategori"));
  await user.type(nameField(), "Menu Natal{Enter}");
  expect(
    await screen.findByText(
      "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
    ),
  ).toBeInTheDocument();
  await screen.findByRole("rowheader", { name: "Menu Natal", hidden: true });
  await user.click(button("Simpan kategori"));

  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent).toEqual(tried);
});

test("gives a category another name and nothing else", async () => {
  const { user, sent } = openProducts(url);

  await pickAction(user, tea.name, "Ubah nama");
  expect(
    screen.getByRole("dialog", { name: "Ubah kategori" }),
  ).toBeInTheDocument();
  expect(nameField()).toHaveValue(tea.name);
  await user.clear(nameField());
  await user.type(nameField(), "Teh");
  await user.click(button("Simpan perubahan"));

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toEqual([
    { name: "Teh", sortOrder: tea.sortOrder, isActive: true },
  ]);
  expect(await screen.findByRole("rowheader", { name: "Teh" })).toBeVisible();
});

test("a name that was stored without an answer can be put back", async () => {
  const { user, sent } = openProducts(url);
  apiServer.use(
    http.put("/api/categories/:categoryId", () => HttpResponse.error(), {
      once: true,
    }),
  );
  await pickAction(user, coffee.name, "Ubah nama");
  await user.type(nameField(), " Baru{Enter}");
  await screen.findByRole("alert");

  await user.clear(nameField());
  await user.type(nameField(), `${coffee.name}{Enter}`);

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toEqual([
    { name: coffee.name, sortOrder: coffee.sortOrder, isActive: true },
  ]);
});

test("a name that did not change sends nothing", async () => {
  const { user, sent } = openProducts(url);

  await pickAction(user, tea.name, "Ubah nama");
  await user.click(button("Simpan perubahan"));

  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(sent).toEqual([]);
});

test.each([
  ["", "Tulis nama kategori."],
  ["x".repeat(61), "Nama terlalu panjang. Pakai maksimal 60 karakter."],
])("a name of %j is refused at its field", async (typed, message) => {
  const { user, sent } = openProducts(url);
  await findRows();

  await user.click(button("Tambah kategori"));
  if (typed) await user.type(nameField(), typed);
  await user.click(button("Simpan kategori"));

  expect(nameField()).toHaveAccessibleDescription(message);
  await waitFor(() => expect(nameField()).toHaveFocus());
  expect(sent).toEqual([]);
});

test.each([
  ["KOPI", "Nama ini sudah dipakai kategori Kopi."],
  [
    "menu lebaran",
    "Nama ini sudah dipakai kategori Menu Lebaran yang diarsipkan.",
  ],
  ["Nasi", "Nama ini sudah dipakai kategori lain."],
])("%s is taken, and the field says by whom", async (typed, message) => {
  const { user } = openProducts(url);
  await findRows();
  apiServer.use(
    http.post("/api/categories", () =>
      fail(409, "E-210003", { field: "name" }),
    ),
  );

  await user.click(button("Tambah kategori"));
  await user.type(nameField(), `${typed}{Enter}`);

  await waitFor(() => expect(nameField()).toHaveAccessibleDescription(message));
  expect(nameField()).toHaveValue(typed);
});

test("a right that went away keeps the name and says why", async () => {
  const { user, untilIdle } = openProducts(url);
  await findRows();
  await user.click(button("Tambah kategori"));
  apiServer.use(
    http.post("/api/categories", () => fail(403, "E-110011")),
    http.get("/api/auth/get-session", () =>
      ok(session({ permissions: without("catalogue.manage") })),
    ),
  );
  await user.type(nameField(), "Menu Natal{Enter}");

  expect(
    await screen.findByText("Kategori belum tersimpan"),
  ).toBeInTheDocument();
  await untilIdle();
  expect(nameField()).toHaveValue("Menu Natal");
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
  expect(
    screen.queryByRole("button", {
      name: /^(Tambah kategori|Naikkan|Turunkan)/,
    }),
  ).not.toBeInTheDocument();
  expect(screen.queryByText(hint)).not.toBeInTheDocument();

  await user.click(button("Aksi untuk Kopi"));

  expect(
    screen.getAllByRole("menuitem").map(({ textContent }) => textContent),
  ).toEqual(["Lihat produk"]);
});

test("in a business that does not pay the actions say why", async () => {
  const { user } = openProducts(url, { isReadOnly: true });
  const reason = "Langganan berhenti. Bayar tagihan untuk mengubah data.";
  await findRows();

  expect(button("Turunkan Kopi")).toBeDisabled();
  expect(button("Tambah kategori")).toHaveAccessibleDescription(reason);
  await user.click(button("Tambah kategori"));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await user.click(button("Aksi untuk Kopi"));

  for (const name of [/^Ubah nama/, /^Arsipkan/]) {
    expect(screen.getByRole("menuitem", { name })).toHaveTextContent(reason);
  }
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
