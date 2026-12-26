import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import type { ItemInput } from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail } from "../../testing/api-server.ts";
import { openProducts } from "../../testing/open-products.ts";
import { without } from "../../testing/permissions.ts";
import {
  americano,
  extras,
  heat,
  milkCoffee,
  optionGroup,
  optionGroups,
  product,
  sizes,
  sugar,
  temperature,
  toppings,
} from "../../testing/products.ts";

type Options = Parameters<typeof openProducts>[1];

const button = (name: string) => screen.getByRole("button", { name });
const addButton = () => button("Tambah grup pilihan");
const save = () => button("Simpan perubahan");
const names = () =>
  screen.getAllByRole("rowheader").map((header) => header.textContent);

/** Opens the page of a product, with all that it asks for. */
async function openProduct(item = milkCoffee, options: Options = {}) {
  const page = openProducts(`/products/${item.id}`, {
    products: [item, americano],
    ...options,
  });
  await screen.findByRole("textbox", { name: "Nama produk" });
  await page.untilIdle();
  return page;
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

test("lists the groups of a product in the order of the till", async () => {
  await openProduct();

  const table = screen.getByRole("table", { name: "Grup pilihan" });
  const rows = within(table)
    .getAllByRole("row")
    .slice(1)
    .map((row) => row.textContent);
  expect(rows).toEqual([
    expect.stringContaining(
      "UkuranRegular, Large +Rp\u00a05.000Wajib, pilih 1",
    ),
    expect.stringContaining(
      "Level gulaNormal, Kurang manis, Tanpa gulaWajib, pilih 1",
    ),
  ]);
});

test("adds a group at the end and clears nothing else", async () => {
  const { user, sent } = await openProduct();

  await user.click(addButton());
  // Not those that the product has, and not the archived one.
  const items = await screen.findAllByRole("menuitem");
  expect(items.map((item) => item.textContent)).toEqual([
    "Level pedasTidak pedas, Sedang, Pedas, Extra pedas",
    "SuhuPanas, Dingin",
    "TambahanExtra shot +Rp\u00a06.000, Oat milk +Rp\u00a08.000, Sirup karamel +Rp\u00a05.000",
  ]);
  await user.click(screen.getByRole("menuitem", { name: /^Suhu/ }));

  expect(await screen.findAllByRole("rowheader")).toHaveLength(3);
  await waitFor(() => expect(addButton()).toHaveFocus());

  await user.click(save());
  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toEqual([
    {
      ...coffeeBody,
      modifierGroupIds: [...coffeeBody.modifierGroupIds, temperature.id],
    },
  ]);
});

test("moves a group with its buttons", async () => {
  const { user, sent } = await openProduct();

  await user.click(button("Turunkan Ukuran"));

  expect(names()).toEqual([
    expect.stringContaining("Level gula"),
    expect.stringContaining("Ukuran"),
  ]);
  await user.click(save());
  await waitFor(() =>
    expect(sent).toEqual([
      { ...coffeeBody, modifierGroupIds: [sugar.id, sizes.id] },
    ]),
  );
});

test("removes the groups and keeps the focus in the card", async () => {
  const { user, sent } = await openProduct();

  await user.click(button("Hapus Ukuran"));
  expect(button("Hapus Level gula")).toHaveFocus();
  await user.click(button("Hapus Level gula"));
  expect(addButton()).toHaveFocus();
  expect(
    screen.getByText(
      "Belum ada grup pilihan. Barang kemasan biasanya tidak perlu.",
    ),
  ).toBeInTheDocument();

  await user.click(save());
  await waitFor(() =>
    expect(sent).toEqual([{ ...coffeeBody, modifierGroupIds: [] }]),
  );
});

test("an archived group stays until somebody removes it", async () => {
  const { user, sent } = await openProduct({
    ...milkCoffee,
    modifierGroupIds: [toppings.id, sizes.id],
  });
  const [first] = screen.getAllByRole("rowheader");
  expect(first).toHaveTextContent("Topping Lebaran");
  expect(first).toHaveTextContent("Diarsipkan");

  await user.click(button("Hapus Topping Lebaran"));
  await user.click(addButton());
  await screen.findByRole("menu");
  expect(
    screen.queryByRole("menuitem", { name: /^Topping Lebaran/ }),
  ).not.toBeInTheDocument();
  await user.keyboard("{Escape}");

  await user.click(save());
  await waitFor(() =>
    expect(sent).toEqual([{ ...coffeeBody, modifierGroupIds: [sizes.id] }]),
  );
});

test("groups are not saved over those of somebody else", async () => {
  const { user, sent, changeElsewhere } = await openProduct();
  const theirs = [...milkCoffee.modifierGroupIds, heat.id];
  changeElsewhere({ ...milkCoffee, modifierGroupIds: theirs });

  const price = screen.getByRole("textbox", { name: "Harga" });
  await user.clear(price);
  await user.type(price, "24000");
  await user.click(button("Turunkan Ukuran"));
  await user.click(save());

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Produk belum tersimpanGrup pilihan produk ini sudah berubah sejak kamu membukanya. Muat ulang halaman ini, lalu ubah lagi.",
  );
  expect(sent).toEqual([]);
  expect(price).toHaveValue("Rp\u00a024.000");

  // Without a change of the groups the rest can be saved.
  await user.click(button("Naikkan Ukuran"));
  await user.click(save());
  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toEqual([
    { ...coffeeBody, modifierGroupIds: theirs, price: 24_000 },
  ]);
  expect(names()).toHaveLength(theirs.length);
});

test("groups that were stored without an answer can be changed again", async () => {
  const { user, sent, changeElsewhere } = await openProduct();
  apiServer.use(
    http.put<never, ItemInput>(
      "/api/items/:itemId",
      async ({ request }) => {
        changeElsewhere({ ...milkCoffee, ...(await request.json()) });
        return HttpResponse.error();
      },
      { once: true },
    ),
  );
  await user.click(button("Turunkan Ukuran"));
  await user.click(save());
  await screen.findByRole("alert");

  await user.click(button("Hapus Level gula"));
  await user.click(save());

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toEqual([{ ...coffeeBody, modifierGroupIds: [sizes.id] }]);
});

test("takes 20 groups at most", async () => {
  const groups = Array.from({ length: 21 }, (_, index) =>
    optionGroup(`${index + 10}`, `Grup ${index + 1}`, []),
  );
  const { user } = await openProduct(
    {
      ...milkCoffee,
      modifierGroupIds: groups.slice(0, 19).map(({ id }) => id),
    },
    { optionGroups: groups },
  );

  await user.click(addButton());
  await user.click(await screen.findByRole("menuitem", { name: "Grup 20" }));
  await waitFor(() => expect(addButton()).toHaveFocus());

  expect(addButton()).toHaveAccessibleDescription(
    "Satu produk paling banyak 20 grup pilihan.",
  );
  await user.click(addButton());
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  expect(names()).toHaveLength(20);
});

test("says that every active group is on the product", async () => {
  const { user } = await openProduct(milkCoffee, {
    optionGroups: [sizes, sugar, toppings],
  });

  await user.click(addButton());

  expect(addButton()).toHaveAccessibleDescription(
    "Tidak ada grup pilihan lain yang aktif.",
  );
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
});

test("a business without groups finds the way to its first one", async () => {
  const { user, router } = await openProduct(
    { ...milkCoffee, modifierGroupIds: [] },
    { optionGroups: [] },
  );
  expect(
    screen.queryByRole("button", { name: "Tambah grup pilihan" }),
  ).not.toBeInTheDocument();

  await user.click(screen.getByRole("link", { name: "Buat grup pilihan" }));

  await waitFor(() =>
    expect(router.state.location.pathname).toBe("/products/option-groups"),
  );
});

test("a list that fails costs the product none of its groups", async () => {
  const page = openProducts(`/products/${milkCoffee.id}`);
  apiServer.use(
    http.get("/api/modifier-groups", () => fail(403, "E-110011"), {
      once: true,
    }),
  );
  const { user, sent } = page;
  expect(
    await screen.findByText("Daftar grup pilihan belum bisa dibuka"),
  ).toBeInTheDocument();
  await page.untilIdle();

  const price = screen.getByRole("textbox", { name: "Harga" });
  await user.clear(price);
  await user.type(price, "24000");
  await user.click(save());
  await waitFor(() => expect(sent).toEqual([{ ...coffeeBody, price: 24_000 }]));

  await user.click(button("Coba lagi"));
  expect(await screen.findAllByRole("rowheader")).toHaveLength(2);
  expect(screen.getByRole("heading", { name: "Grup pilihan" })).toHaveFocus();
});

test("a business that has not paid sees its groups and changes none", async () => {
  await openProduct(milkCoffee, { isReadOnly: true });

  for (const name of [
    "Turunkan Ukuran",
    "Naikkan Level gula",
    "Hapus Ukuran",
    "Tambah grup pilihan",
  ]) {
    expect(button(name)).toBeDisabled();
  }
});

test("a person who may only look finds no buttons", async () => {
  await openProduct(milkCoffee, {
    user: { permissions: without("catalogue.manage") },
  });

  const card = screen.getByRole("table", { name: "Grup pilihan" });
  expect(within(card).getAllByRole("row")).toHaveLength(3);
  expect(within(card).queryByRole("button")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Tambah grup pilihan" }),
  ).not.toBeInTheDocument();
});

test("a new product takes its groups along", async () => {
  const { user, sent } = openProducts("/products/new", {
    products: [product("01", "Americano")],
    optionGroups,
  });
  await user.type(
    await screen.findByRole("textbox", { name: "Nama produk" }),
    "Teh Tarik",
  );
  await user.type(screen.getByRole("textbox", { name: "Satuan" }), "gelas");
  await user.type(screen.getByRole("textbox", { name: "Harga" }), "15000");
  for (const { name } of [heat, extras]) {
    await waitFor(() => expect(addButton()).toBeEnabled());
    await user.click(addButton());
    await user.click(
      await screen.findByRole("menuitem", { name: new RegExp(`^${name}`) }),
    );
    await waitFor(() => expect(addButton()).toHaveFocus());
  }

  await user.click(button("Simpan produk"));

  await waitFor(() =>
    expect(sent).toEqual([
      expect.objectContaining({
        name: "Teh Tarik",
        modifierGroupIds: [heat.id, extras.id],
      }),
    ]),
  );
});
