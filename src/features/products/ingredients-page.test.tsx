import { act, screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import type { ItemCreate } from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import {
  beans,
  cup,
  ingredient,
  ingredients,
  matchaPowder,
  milk,
} from "../../testing/ingredients.ts";
import {
  findRows,
  openProducts,
  pickAction,
} from "../../testing/open-products.ts";
import { without } from "../../testing/permissions.ts";
import { products } from "../../testing/products.ts";

const url = "/products/ingredients";
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const title = () => screen.getByRole("heading", { level: 1 });
const button = (name: string) => screen.getByRole("button", { name });
const field = (name: string) => screen.getByRole("textbox", { name });
const addLabel = "Tambah bahan baku";
const isStocked = () =>
  screen.getByRole("checkbox", { name: "Lacak stok bahan ini" });

const noConnection =
  "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.";

type Options = Parameters<typeof openProducts>[1];

/** Opens the tab of a business that has products and ingredients. */
const openIngredients = (options: Options = {}, search = "") =>
  openProducts(`${url}${search}`, {
    products: [...products, ...ingredients],
    ...options,
  });

async function retype(user: UserEvent, name: string, value: string) {
  await user.clear(field(name));
  await user.type(field(name), value);
}

/** What a change sends for the milk, when nothing differs. */
const {
  id: _id,
  createdAt: _createdAt,
  updatedAt: _updatedAt,
  currentRecipeVersionId: _recipe,
  photo: _photo,
  ...milkBody
} = milk;

test("shows the ingredients and not the products", async () => {
  const { asked } = openIngredients();

  expect(await findRows()).toEqual([
    ["Biji kopi house blend", "g", "Ya", "Aktif"],
    ["Bubuk matcha", "g", "Ya", "Diarsipkan"],
    ["Cup plastik 16 oz", "pcs", "Ya", "Aktif"],
    ["Es batu", "g", "Tidak", "Aktif"],
    ["Gula aren cair", "ml", "Ya", "Aktif"],
    ["Sirup karamel", "ml", "Ya", "Aktif"],
    ["Susu UHT full cream", "ml", "Ya", "Aktif"],
  ]);
  expect(asked).toContain(
    "/api/items?isIngredient=true&sort=name&page=1&pageSize=50",
  );
  expect(screen.getByRole("table", { name: "Bahan baku" })).toBeInTheDocument();
  expect(screen.getByText("7 bahan baku")).toBeInTheDocument();
  expect(
    screen.getByText(
      "Bahan baku tidak tampil di kasir. Stoknya berkurang lewat resep.",
    ),
  ).toBeInTheDocument();
  expect(document.title).toBe("Bahan baku · Lumio");
});

test("the status and the page stand in the address", async () => {
  const many = Array.from({ length: 60 }, (_, index) =>
    ingredient(`x${index}`, `Bahan ${index}`, "g", { isActive: index !== 55 }),
  );
  const { user, router } = openIngredients({ products: many }, "?page=2");

  expect(await findRows()).toHaveLength(10);
  await user.click(button("Semua status Status"));
  await user.click(await screen.findByRole("option", { name: "Diarsipkan" }));

  await waitFor(async () =>
    expect(await findRows()).toEqual([["Bahan 55", "g", "Ya", "Diarsipkan"]]),
  );
  expect(router.state.location.search).toEqual({ status: "archived" });
});

test("a filter without a result can be taken off", async () => {
  const { user } = openIngredients({ products: [beans] }, "?status=archived");

  await screen.findByRole("heading", { name: "Bahan baku tidak ditemukan" });
  await user.click(button("Hapus filter"));

  expect(await findRows()).toEqual([
    ["Biji kopi house blend", "g", "Ya", "Aktif"],
  ]);
  expect(title()).toHaveFocus();
});

test("a business without ingredients learns what they are for", async () => {
  const { user, sent } = openIngredients({ products });

  await screen.findByRole("heading", { name: "Belum ada bahan baku" });
  expect(
    screen.getByText(
      "Tambahkan bahan seperti biji kopi atau susu, lalu pakai di resep produk.",
    ),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /Semua status/ }),
  ).not.toBeInTheDocument();
  // One, in the card and not beside the title.
  await user.click(button("Tambah bahan baku"));
  await user.type(field("Nama bahan baku"), "Biji kopi");
  await user.type(field("Satuan"), "g{Enter}");

  expect(await findRows()).toEqual([["Biji kopi", "g", "Ya", "Aktif"]]);
  expect(sent).toHaveLength(1);
  await waitFor(() => expect(title()).toHaveFocus());
});

test("a list that failed can be asked for again", async () => {
  const { user } = openIngredients();
  apiServer.use(
    http.get("/api/items", () => fail(403, "E-110011"), { once: true }),
  );

  await screen.findByRole("heading", {
    name: "Daftar bahan baku belum bisa dibuka",
  });
  await user.click(button("Coba lagi"));

  expect(await findRows()).toHaveLength(7);
  expect(title()).toHaveFocus();
});

test("adds an ingredient, whose stock counts from the start", async () => {
  const { user, sent } = openIngredients();
  await findRows();

  await user.click(button("Tambah bahan baku"));
  const dialog = screen.getByRole("dialog", { name: "Tambah bahan baku" });
  await waitFor(() => expect(field("Nama bahan baku")).toHaveFocus());
  await user.keyboard(" Sirup hazelnut ");
  expect(field("Satuan")).toHaveAccessibleDescription(
    "Satuan terkecil yang dipakai di resep dan barang masuk, misalnya g, ml, atau pcs.",
  );
  await user.type(field("Satuan"), "ml");
  expect(isStocked()).toBeChecked();
  await user.click(button("Simpan bahan baku"));

  expect(await screen.findByText("Bahan baku disimpan")).toBeInTheDocument();
  expect(sent).toEqual([
    {
      id: expect.stringMatching(uuid) as string,
      name: "Sirup hazelnut",
      unit: "ml",
      isStocked: true,
      isIngredient: true,
      isActive: true,
      unavailableOutletIds: [],
    },
  ]);
  expect(dialog).not.toBeInTheDocument();
  expect(
    await screen.findByRole("rowheader", { name: "Sirup hazelnut" }),
  ).toBeInTheDocument();
});

/** Fills in the form of a new ingredient and sends it. */
async function addSalt(user: UserEvent) {
  await user.click(await screen.findByRole("button", { name: addLabel }));
  await user.type(field("Nama bahan baku"), "Garam");
  await user.type(field("Satuan"), "g{Enter}");
}

test("a new ingredient shows although a filter was set", async () => {
  const { user, router } = openIngredients({}, "?status=archived");
  await findRows();

  await addSalt(user);

  expect(
    await screen.findByRole("rowheader", { name: "Garam" }),
  ).toBeInTheDocument();
  expect(router.state.location.search).toEqual({});
});

test("a late answer does not move a person who has left", async () => {
  const answer = hold();
  const { user, router, untilIdle } = openProducts("/products", {
    products: [...products, ...ingredients],
  });
  apiServer.use(
    http.post("/api/items", () => answer.released.then(() => undefined)),
  );
  await act(() =>
    router.navigate({
      to: "/products/ingredients",
      search: { status: "archived" },
    }),
  );
  await addSalt(user);

  act(() => router.history.back());
  await screen.findByRole("rowheader", { name: /^Americano/ });
  answer.release();

  await screen.findByText("Bahan baku disimpan");
  await untilIdle();
  expect(router.state.location.pathname).toBe("/products");
});

test("a lost answer never makes a second ingredient", async () => {
  const { user, sent } = openIngredients();
  await findRows();
  const tried: ItemCreate[] = [];
  apiServer.use(
    http.post<never, ItemCreate>(
      "/api/items",
      async ({ request }) => {
        tried.push(await request.json());
        return HttpResponse.error();
      },
      { once: true },
    ),
  );

  await user.click(button("Tambah bahan baku"));
  await user.type(field("Nama bahan baku"), "Es batu");
  await user.type(field("Satuan"), "g");
  await user.click(isStocked());
  await user.click(button("Simpan bahan baku"));
  await screen.findByText(noConnection);
  await user.click(button("Simpan bahan baku"));

  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent).toEqual(tried);
  expect(tried).toMatchObject([{ isStocked: false }]);
});

test("a field that is wrong says so and gets the focus", async () => {
  const { user, sent } = openIngredients();
  await findRows();

  await user.click(button("Tambah bahan baku"));
  await user.click(button("Simpan bahan baku"));
  expect(field("Nama bahan baku")).toHaveAccessibleDescription(
    "Tulis nama bahan baku.",
  );
  expect(field("Satuan")).toHaveAccessibleDescription(
    "Tulis satuannya, misalnya pcs.",
  );
  await waitFor(() => expect(field("Nama bahan baku")).toHaveFocus());

  await user.keyboard("Gula");
  await user.type(field("Satuan"), "sendok makan munjung");
  expect(field("Satuan")).toHaveAccessibleDescription(
    "Pakai maksimal 16 karakter.",
  );
  expect(sent).toEqual([]);
});

test("a text that the API refuses is marked at its field", async () => {
  const { user } = openIngredients();
  apiServer.use(
    http.put("/api/items/:itemId", () =>
      fail(400, "E-100005", { field: "unit" }),
    ),
  );

  await pickAction(user, milk.name, "Ubah bahan baku");
  await retype(user, "Satuan", "m\u200bl{Enter}");

  await waitFor(() => expect(field("Satuan")).toBeInvalid());
  expect(field("Satuan")).toHaveValue("m\u200bl");
});

test("another unit keeps all the rest of the ingredient", async () => {
  const { user, sent } = openIngredients({
    products: [{ ...milk, isTaxed: false }],
  });

  await pickAction(user, milk.name, "Ubah bahan baku");
  expect(
    screen.getByRole("dialog", { name: "Ubah bahan baku" }),
  ).toBeInTheDocument();
  expect(field("Nama bahan baku")).toHaveValue(milk.name);
  await retype(user, "Satuan", "liter");
  expect(field("Satuan")).toHaveAccessibleDescription(
    "Angka di resep dan stok tidak ikut diubah.",
  );
  await user.click(button("Simpan perubahan"));

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toEqual([{ ...milkBody, isTaxed: false, unit: "liter" }]);
  expect(await findRows()).toEqual([
    ["Susu UHT full cream", "liter", "Ya", "Aktif"],
  ]);
});

test("with nothing changed it sends nothing and closes", async () => {
  const { user, sent } = openIngredients();

  await pickAction(user, cup.name, "Ubah bahan baku");
  await user.click(button("Simpan perubahan"));

  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(sent).toEqual([]);
});

test("a change that was stored without an answer can be taken back", async () => {
  const { user, sent, changeElsewhere } = openIngredients();
  apiServer.use(
    http.put(
      "/api/items/:itemId",
      () => {
        changeElsewhere({ ...milk, isStocked: false });
        return HttpResponse.error();
      },
      { once: true },
    ),
  );

  await pickAction(user, milk.name, "Ubah bahan baku");
  await user.click(isStocked());
  await user.click(button("Simpan perubahan"));
  await screen.findByText(noConnection);
  await user.click(isStocked());
  await user.click(button("Simpan perubahan"));

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toEqual([milkBody]);
});

test("an ingredient goes after a question, and comes back without one", async () => {
  const { user, sent } = openIngredients();

  await pickAction(user, milk.name, "Arsipkan");
  const question = screen.getByRole("alertdialog", {
    name: "Arsipkan Susu UHT full cream?",
  });
  expect(question).toHaveTextContent(
    "Bahan ini tidak bisa dipilih lagi. Resep yang memakainya tetap berjalan.",
  );
  await user.click(within(question).getByRole("button", { name: "Arsipkan" }));
  await screen.findByText("Susu UHT full cream diarsipkan");
  await pickAction(user, matchaPowder.name, "Aktifkan lagi");
  await screen.findByText("Bubuk matcha diaktifkan lagi");

  expect(sent).toMatchObject([
    { name: milk.name, isActive: false },
    { name: matchaPowder.name, isActive: true },
  ]);
});

test("a question never opens with the failure of the one before", async () => {
  const { user } = openIngredients();
  apiServer.use(
    http.put("/api/items/:itemId", () => HttpResponse.error(), { once: true }),
  );
  await pickAction(user, matchaPowder.name, "Aktifkan lagi");
  const failed = await screen.findByRole("alertdialog", {
    name: "Aktifkan Bubuk matcha lagi?",
  });
  expect(failed).toHaveTextContent(noConnection);
  await user.click(within(failed).getByRole("button", { name: "Batal" }));

  await pickAction(user, milk.name, "Arsipkan");

  expect(
    screen.getByRole("alertdialog", { name: "Arsipkan Susu UHT full cream?" }),
  ).not.toHaveTextContent(noConnection);
});

test("the focus goes to the title when the row goes away", async () => {
  const { user } = openIngredients({}, "?status=archived");

  await pickAction(user, matchaPowder.name, "Aktifkan lagi");

  await screen.findByRole("heading", { name: "Bahan baku tidak ditemukan" });
  expect(title()).toHaveFocus();
});

test.each([
  [
    "a role that only reads",
    { user: { permissions: without("catalogue.manage") } },
    "Produk yang dijual kasir. Perubahan sampai ke tablet saat sinkron.",
  ],
  [
    "somebody of some outlets",
    { hasAllOutlets: false },
    "Bahan baku berlaku di semua outlet, jadi hanya bisa diubah oleh orang yang mengelola semua outlet.",
  ],
])("%s reads the list and changes nothing", async (_, options, subtitle) => {
  openIngredients(options);

  expect(await findRows()).toHaveLength(7);
  expect(await screen.findByText(subtitle)).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /Tambah bahan baku|Aksi untuk/ }),
  ).not.toBeInTheDocument();
});

test("a business that has not paid learns why nothing can be changed", async () => {
  const { user } = openIngredients({ isReadOnly: true });
  await findRows();
  const reason = "Langganan berhenti. Bayar tagihan untuk mengubah data.";

  await user.click(button("Tambah bahan baku"));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(button("Tambah bahan baku")).toHaveAccessibleDescription(reason);
  await user.click(button(`Aksi untuk ${milk.name}`));
  for (const name of ["Ubah bahan baku", "Arsipkan"]) {
    expect(screen.getByRole("menuitem", { name })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  }
});

test("the table says that its rows are still to come", async () => {
  openIngredients();

  expect(
    await screen.findByRole("table", { name: "Bahan baku" }),
  ).toHaveAttribute("aria-busy", "true");
  expect(await findRows()).toHaveLength(7);
  expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "false");
});
